-- =====================================================================
-- CEDAR Moments — 0003 user-owned data (favorites, progress)
-- Owned via cedar.user_profiles.id (NOT auth.users.id) so it survives auth migration.
-- =====================================================================

create table cedar.favorites (
  profile_id     uuid not null references cedar.user_profiles(id) on delete cascade,
  meditation_id  uuid not null references cedar.meditations(id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (profile_id, meditation_id)
);
create index favorites_meditation_idx on cedar.favorites(meditation_id);

create table cedar.meditation_progress (
  profile_id              uuid not null references cedar.user_profiles(id) on delete cascade,
  meditation_id           uuid not null references cedar.meditations(id) on delete cascade,
  language                cedar.lang_code not null default 'zh-Hant',
  last_mode               text not null default 'read' check (last_mode in ('read', 'listen')),
  read_fraction           numeric(4,3) not null default 0 check (read_fraction between 0 and 1),
  audio_position_seconds  integer not null default 0 check (audio_position_seconds >= 0),
  read_completed          boolean not null default false,
  listen_completed        boolean not null default false,
  last_viewed_at          timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  primary key (profile_id, meditation_id)
);
create index meditation_progress_recent_idx on cedar.meditation_progress(profile_id, last_viewed_at desc);
create trigger trg_progress_updated before update on cedar.meditation_progress
  for each row execute function cedar.set_updated_at();

-- favorite counters (aggregate only)
create function cedar.favorites_stats() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into cedar.meditation_stats (meditation_id, favorite_count) values (new.meditation_id, 1)
      on conflict (meditation_id) do update
      set favorite_count = cedar.meditation_stats.favorite_count + 1, updated_at = now();
  else
    update cedar.meditation_stats
       set favorite_count = greatest(favorite_count - 1, 0), updated_at = now()
     where meditation_id = old.meditation_id;
  end if;
  return null;
end $$;
create trigger trg_favorites_stats after insert or delete on cedar.favorites
  for each row execute function cedar.favorites_stats();

-- Data subject rights ---------------------------------------------------
create function cedar.export_my_data() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'profile',   (select to_jsonb(p) - 'auth_user_id' from cedar.user_profiles p where p.id = cedar.current_profile_id()),
    'favorites', coalesce((select jsonb_agg(to_jsonb(f)) from cedar.favorites f where f.profile_id = cedar.current_profile_id()), '[]'::jsonb),
    'progress',  coalesce((select jsonb_agg(to_jsonb(g)) from cedar.meditation_progress g where g.profile_id = cedar.current_profile_id()), '[]'::jsonb),
    'roles',     coalesce((select jsonb_agg(r.role) from cedar.user_roles r where r.profile_id = cedar.current_profile_id()), '[]'::jsonb)
  )
$$;

-- Deletes ALL cedar data owned by the caller. The app then deletes the auth user via the admin API.
create function cedar.delete_my_data() returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := cedar.current_profile_id();
begin
  if v_id is null then return; end if;
  if exists (select 1 from cedar.user_roles where profile_id = v_id and role = 'admin')
     and (select count(*) from cedar.user_roles where role = 'admin') <= 1 then
    raise exception 'the last administrator cannot delete their account; grant another admin first';
  end if;
  delete from cedar.user_profiles where id = v_id;   -- cascades to favorites, progress, roles
end $$;
