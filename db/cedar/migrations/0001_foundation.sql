-- =====================================================================
-- CEDAR Moments — 0001 foundation
-- Everything lives in the dedicated "cedar" schema. Nothing here touches
-- the public, auth or storage schemas (storage buckets: see 0008).
--
-- Dependencies on Supabase-managed objects (documented in DATABASE_SCHEMA.md):
--   * roles anon / authenticated / service_role (granted in 0007)
--   * request.jwt.claims GUC set by PostgREST (read by cedar.auth_uid())
--   * storage.buckets (0008, guarded)    * auth.users (cedar.purge_orphan_profiles, guarded)
-- =====================================================================

create schema if not exists cedar;
comment on schema cedar is 'CEDAR Moments application data. Self-contained and portable: export/restore only this schema.';

-- ---------- types ----------------------------------------------------
create domain cedar.lang_code as text
  check (value ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$');

create type cedar.app_role as enum ('admin', 'editor');
create type cedar.content_status as enum ('draft', 'published', 'archived');
-- text_only: CEDAR confirmed the text may be published. text_and_audio: audio adaptation also confirmed.
create type cedar.permission_status as enum ('unconfirmed', 'text_only', 'text_and_audio', 'denied');
create type cedar.audio_status as enum ('pending', 'approved', 'rejected');
create type cedar.voice_kind as enum ('human', 'synthetic');
create type cedar.donation_kind as enum ('one_time', 'recurring', 'general');

-- ---------- generic helpers -----------------------------------------
create function cedar.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Reads the caller's JWT claims exactly as Supabase's auth.uid()/auth.role() do,
-- without depending on the auth schema.
create function cedar.jwt_claims() returns jsonb
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb,
    jsonb_strip_nulls(jsonb_build_object(
      'sub',  nullif(current_setting('request.jwt.claim.sub', true), ''),
      'role', nullif(current_setting('request.jwt.claim.role', true), '')
    ))
  )
$$;

create function cedar.auth_uid() returns uuid
language sql stable as $$
  select nullif(cedar.jwt_claims() ->> 'sub', '')::uuid
$$;

create function cedar.jwt_role() returns text
language sql stable as $$
  select cedar.jwt_claims() ->> 'role'
$$;

-- ---------- profiles & roles ----------------------------------------
-- cedar.user_profiles.id is the STABLE CEDAR user id used by every user-owned table.
-- auth_user_id is the only link to Supabase Auth. If CEDAR moves to a new Supabase project
-- and auth ids change, only this one column needs to be remapped (see MIGRATION_RUNBOOK.md).
-- Deliberately NO foreign key to auth.users, so the cedar schema restores on its own.
create table cedar.user_profiles (
  id                  uuid primary key default gen_random_uuid(),
  auth_user_id        uuid not null unique,
  display_name        text check (char_length(display_name) <= 80),
  preferred_language  cedar.lang_code not null default 'zh-Hant',
  audio_settings      jsonb not null default '{}'::jsonb check (pg_column_size(audio_settings) < 2048),
  reader_settings     jsonb not null default '{}'::jsonb check (pg_column_size(reader_settings) < 2048),
  saved_feeling_keys  text[] not null default '{}',   -- only written when the user explicitly opts to save
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create trigger trg_user_profiles_updated before update on cedar.user_profiles
  for each row execute function cedar.set_updated_at();

create table cedar.user_roles (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references cedar.user_profiles(id) on delete cascade,
  role        cedar.app_role not null,
  granted_by  uuid references cedar.user_profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (profile_id, role)
);
create index user_roles_profile_idx on cedar.user_roles(profile_id);

create function cedar.current_profile_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from cedar.user_profiles where auth_user_id = cedar.auth_uid()
$$;

create function cedar.has_role(p_role cedar.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from cedar.user_roles ur
    join cedar.user_profiles up on up.id = ur.profile_id
    where up.auth_user_id = cedar.auth_uid() and ur.role = p_role
  )
$$;

create function cedar.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select cedar.has_role('admin')
$$;

-- editors include admins
create function cedar.is_editor() returns boolean
language sql stable security definer set search_path = '' as $$
  select cedar.has_role('admin') or cedar.has_role('editor')
$$;

-- True for the Supabase service-role key, or for a direct operator connection (SQL editor / migration
-- runner) that carries no JWT at all. NEVER use current_user here: inside SECURITY DEFINER functions
-- it is always the function owner. session_user is the real connection login.
create function cedar.is_service() returns boolean
language sql stable as $$
  select coalesce(cedar.jwt_role(), '') = 'service_role'
      or (cedar.auth_uid() is null and coalesce(cedar.jwt_role(), '') = ''
          and session_user in ('postgres', 'supabase_admin'))
$$;

-- Lazily creates the caller's profile (called by the app right after sign-in).
create function cedar.ensure_profile() returns cedar.user_profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := cedar.auth_uid();
  v_profile cedar.user_profiles;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  insert into cedar.user_profiles (auth_user_id) values (v_uid)
    on conflict (auth_user_id) do nothing;
  select * into v_profile from cedar.user_profiles where auth_user_id = v_uid;
  return v_profile;
end $$;

-- Admin bootstrap / role management for operators (service role or SQL editor only).
create function cedar.grant_role(p_auth_user_id uuid, p_role cedar.app_role) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_profile uuid;
begin
  if not cedar.is_service() and not cedar.is_admin() then
    raise exception 'only an administrator or the service role may grant roles' using errcode = '42501';
  end if;
  insert into cedar.user_profiles (auth_user_id) values (p_auth_user_id)
    on conflict (auth_user_id) do nothing;
  select id into v_profile from cedar.user_profiles where auth_user_id = p_auth_user_id;
  insert into cedar.user_roles (profile_id, role, granted_by)
    values (v_profile, p_role, cedar.current_profile_id())
    on conflict (profile_id, role) do nothing;
  return v_profile;
end $$;

create function cedar.revoke_role(p_profile_id uuid, p_role cedar.app_role) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not cedar.is_service() and not cedar.is_admin() then
    raise exception 'only an administrator or the service role may revoke roles' using errcode = '42501';
  end if;
  if p_role = 'admin' and (select count(*) from cedar.user_roles where role = 'admin') <= 1 then
    raise exception 'cannot remove the last administrator';
  end if;
  delete from cedar.user_roles where profile_id = p_profile_id and role = p_role;
end $$;

-- ---------- audit log -------------------------------------------------
create table cedar.audit_log (
  id                uuid primary key default gen_random_uuid(),
  occurred_at       timestamptz not null default now(),
  actor_profile_id  uuid,                -- no FK: history must survive profile deletion
  actor_role        text,
  action            text not null,
  entity_type       text not null,
  entity_key        text,
  details           jsonb not null default '{}'::jsonb
);
create index audit_log_time_idx on cedar.audit_log(occurred_at desc);
create index audit_log_entity_idx on cedar.audit_log(entity_type, entity_key);

create function cedar.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  v_details jsonb := '{}'::jsonb;
begin
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(n.key, jsonb_build_object('from', o.value, 'to', n.value)), '{}'::jsonb)
      into v_details
      from jsonb_each(to_jsonb(new)) n
      left join jsonb_each(to_jsonb(old)) o on o.key = n.key
     where n.value is distinct from o.value and n.key <> 'updated_at';
    if v_details = '{}'::jsonb then return new; end if;
  else
    v_details := v_row;
  end if;
  insert into cedar.audit_log (actor_profile_id, actor_role, action, entity_type, entity_key, details)
  values (cedar.current_profile_id(), cedar.jwt_role(), lower(tg_op), tg_table_name,
          coalesce(v_row ->> 'id', v_row ->> 'key'), v_details);
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger trg_audit_user_roles after insert or update or delete on cedar.user_roles
  for each row execute function cedar.audit_row();
