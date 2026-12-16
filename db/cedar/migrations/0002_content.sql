-- =====================================================================
-- CEDAR Moments — 0002 content model
-- =====================================================================

-- ---------- taxonomy --------------------------------------------------
-- name is a jsonb map of language -> label, e.g. {"zh-Hant":"創造關懷","en":"Creation Care"}
create table cedar.categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  name        jsonb not null check (jsonb_typeof(name) = 'object' and name <> '{}'::jsonb),
  description jsonb not null default '{}'::jsonb,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger trg_categories_updated before update on cedar.categories
  for each row execute function cedar.set_updated_at();

create table cedar.tags (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  name        jsonb not null check (jsonb_typeof(name) = 'object' and name <> '{}'::jsonb),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger trg_tags_updated before update on cedar.tags
  for each row execute function cedar.set_updated_at();

-- ---------- meditations ----------------------------------------------
-- One row per passage. Language-specific text lives in meditation_translations.
-- (source_system, source_id) is the idempotency key for imports.
create table cedar.meditations (
  id                       uuid primary key default gen_random_uuid(),
  slug                     text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),   -- stable public URL: /m/<slug>
  original_language        cedar.lang_code not null default 'zh-Hant',
  status                   cedar.content_status not null default 'draft',
  published_at             timestamptz,
  original_published_at    date,
  source_system            text not null default 'manual',
  source_id                text,
  source_url               text check (source_url is null or source_url ~* '^https?://'),
  attribution              text,
  permission_status        cedar.permission_status not null default 'unconfirmed',
  permission_note          text,
  permission_confirmed_by  uuid references cedar.user_profiles(id) on delete set null,
  permission_confirmed_at  timestamptz,
  is_dev_fixture           boolean not null default false,   -- clearly labelled development placeholders
  estimated_reading_minutes integer not null default 1 check (estimated_reading_minutes between 1 and 120),
  created_by               uuid references cedar.user_profiles(id) on delete set null,
  updated_by               uuid references cedar.user_profiles(id) on delete set null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint meditations_published_needs_permission
    check (status <> 'published' or permission_status in ('text_only', 'text_and_audio'))
);
create unique index meditations_source_uq on cedar.meditations(source_system, source_id) where source_id is not null;
create index meditations_status_idx on cedar.meditations(status, published_at desc);
create trigger trg_meditations_updated before update on cedar.meditations
  for each row execute function cedar.set_updated_at();

create function cedar.meditations_publish_stamp() returns trigger
language plpgsql as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end $$;
create trigger trg_meditations_publish before insert or update on cedar.meditations
  for each row execute function cedar.meditations_publish_stamp();
create trigger trg_audit_meditations after insert or update or delete on cedar.meditations
  for each row execute function cedar.audit_row();

create table cedar.meditation_translations (
  id                    uuid primary key default gen_random_uuid(),
  meditation_id         uuid not null references cedar.meditations(id) on delete cascade,
  language              cedar.lang_code not null,
  is_original           boolean not null default false,
  title                 text not null check (btrim(title) <> ''),
  subtitle              text,
  summary               text,
  body                  text not null check (btrim(body) <> ''),   -- paragraphs separated by blank lines; "## " starts a heading
  author                text,
  author_bio            text,
  translator            text,
  scripture_references  text[] not null default '{}',
  scripture_passage     text,                         -- quoted passage exactly as in the source ("經文選讀")
  reflection_questions  text[] not null default '{}',
  practice              text,                         -- "本週實踐" weekly practice, when the source has one
  closing_reflection    text,   -- only when present in the source material
  excerpt               text generated always as (left(regexp_replace(body, '\s+', ' ', 'g'), 140)) stored,   -- for list views
  status                cedar.content_status not null default 'draft',
  reviewed_by           uuid references cedar.user_profiles(id) on delete set null,
  reviewed_at           timestamptz,
  source_hash           text,   -- md5 of the imported payload; detects changed source on re-import
  edited_since_import   boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (meditation_id, language)
);
create unique index meditation_translations_one_original on cedar.meditation_translations(meditation_id) where is_original;
create index meditation_translations_lang_idx on cedar.meditation_translations(language, status);
create trigger trg_translations_updated before update on cedar.meditation_translations
  for each row execute function cedar.set_updated_at();

-- Marks hand-edited content so a later import never silently overwrites editorial work.
create function cedar.translations_mark_edited() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('cedar.importing', true), '') <> '1'
     and (new.title, new.subtitle, new.summary, new.body, new.author, new.author_bio, new.scripture_references,
          new.scripture_passage, new.reflection_questions, new.practice, new.closing_reflection)
         is distinct from
         (old.title, old.subtitle, old.summary, old.body, old.author, old.author_bio, old.scripture_references,
          old.scripture_passage, old.reflection_questions, old.practice, old.closing_reflection) then
    new.edited_since_import := true;
  end if;
  return new;
end $$;
create trigger trg_translations_edited before update on cedar.meditation_translations
  for each row execute function cedar.translations_mark_edited();

create table cedar.meditation_category_links (
  meditation_id uuid not null references cedar.meditations(id) on delete cascade,
  category_id   uuid not null references cedar.categories(id) on delete cascade,
  primary key (meditation_id, category_id)
);
create index meditation_category_links_cat_idx on cedar.meditation_category_links(category_id);

create table cedar.meditation_tag_links (
  meditation_id uuid not null references cedar.meditations(id) on delete cascade,
  tag_id        uuid not null references cedar.tags(id) on delete cascade,
  primary key (meditation_id, tag_id)
);
create index meditation_tag_links_tag_idx on cedar.meditation_tag_links(tag_id);

-- ---------- audio ------------------------------------------------------
-- Stores LOGICAL storage coordinates (bucket + object key), never a project URL.
-- The app resolves them with the active environment's media base URL.
create table cedar.audio_assets (
  id                    uuid primary key default gen_random_uuid(),
  meditation_id         uuid not null references cedar.meditations(id) on delete cascade,
  language              cedar.lang_code not null,       -- e.g. zh-HK (Cantonese), en
  voice_kind            cedar.voice_kind not null default 'human',
  narrator_credit       text,
  storage_bucket        text not null default 'cedar-audio',
  object_key            text not null check (object_key !~ '^[a-z]+://' and object_key !~ '^/'),
  mime_type             text not null default 'audio/mpeg',
  size_bytes            bigint check (size_bytes is null or size_bytes >= 0),
  duration_seconds      integer check (duration_seconds is null or duration_seconds > 0),
  has_background_music  boolean not null default false,
  rights_note           text,
  status                cedar.audio_status not null default 'pending',
  approved_by           uuid references cedar.user_profiles(id) on delete set null,
  approved_at           timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (storage_bucket, object_key)
);
create index audio_assets_meditation_idx on cedar.audio_assets(meditation_id, status);
create trigger trg_audio_updated before update on cedar.audio_assets
  for each row execute function cedar.set_updated_at();

create function cedar.audio_assets_guard() returns trigger
language plpgsql as $$
declare v_perm cedar.permission_status;
begin
  if new.status = 'approved' then
    select permission_status into v_perm from cedar.meditations where id = new.meditation_id;
    if v_perm is distinct from 'text_and_audio' then
      raise exception 'audio cannot be approved until audio-adaptation permission is confirmed for this meditation'
        using errcode = '23514';
    end if;
    if new.approved_at is null then new.approved_at := now(); end if;
  end if;
  return new;
end $$;
create trigger trg_audio_guard before insert or update on cedar.audio_assets
  for each row execute function cedar.audio_assets_guard();
create trigger trg_audit_audio after insert or update or delete on cedar.audio_assets
  for each row execute function cedar.audit_row();

-- ---------- featured / recommendations --------------------------------
create table cedar.featured_content (
  id             uuid primary key default gen_random_uuid(),
  meditation_id  uuid not null references cedar.meditations(id) on delete cascade,
  slot           text not null default 'daily' check (slot in ('daily', 'home_hero')),
  feature_date   date,
  starts_at      timestamptz,
  ends_at        timestamptz,
  sort_order     integer not null default 0,
  created_by     uuid references cedar.user_profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  constraint featured_daily_needs_date check (slot <> 'daily' or feature_date is not null)
);
create unique index featured_daily_date_uq on cedar.featured_content(feature_date) where slot = 'daily';

create table cedar.feelings (
  id          uuid primary key default gen_random_uuid(),
  key         text not null unique check (key ~ '^[a-z0-9_]+$'),
  label       jsonb not null check (jsonb_typeof(label) = 'object'),
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table cedar.recommendation_rules (
  id             uuid primary key default gen_random_uuid(),
  feeling_id     uuid not null references cedar.feelings(id) on delete cascade,
  target_type    text not null check (target_type in ('category', 'tag', 'meditation')),
  category_id    uuid references cedar.categories(id) on delete cascade,
  tag_id         uuid references cedar.tags(id) on delete cascade,
  meditation_id  uuid references cedar.meditations(id) on delete cascade,
  weight         integer not null default 1 check (weight between 1 and 10),
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint rule_single_target check (
    (target_type = 'category'   and category_id is not null and tag_id is null and meditation_id is null) or
    (target_type = 'tag'        and tag_id is not null and category_id is null and meditation_id is null) or
    (target_type = 'meditation' and meditation_id is not null and category_id is null and tag_id is null)
  )
);
create index recommendation_rules_feeling_idx on cedar.recommendation_rules(feeling_id) where is_active;
create trigger trg_rules_updated before update on cedar.recommendation_rules
  for each row execute function cedar.set_updated_at();
create trigger trg_audit_rules after insert or update or delete on cedar.recommendation_rules
  for each row execute function cedar.audit_row();

-- ---------- revisions & imports ---------------------------------------
create table cedar.content_revisions (
  id            uuid primary key default gen_random_uuid(),
  entity_type   text not null,
  entity_id     uuid not null,
  revision_no   integer not null,
  snapshot      jsonb not null,
  change_kind   text not null,
  changed_by    uuid,          -- cedar profile id at the time; no FK so history survives
  created_at    timestamptz not null default now(),
  unique (entity_type, entity_id, revision_no)
);

create function cedar.snapshot_revision() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_old jsonb := to_jsonb(old); v_no integer;
begin
  select coalesce(max(revision_no), 0) + 1 into v_no
    from cedar.content_revisions where entity_type = tg_table_name and entity_id = old.id;
  insert into cedar.content_revisions (entity_type, entity_id, revision_no, snapshot, change_kind, changed_by)
  values (tg_table_name, old.id, v_no, v_old, lower(tg_op), cedar.current_profile_id());
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger trg_revision_translations before update or delete on cedar.meditation_translations
  for each row execute function cedar.snapshot_revision();

create table cedar.import_runs (
  id           uuid primary key default gen_random_uuid(),
  source       text not null,
  dry_run      boolean not null default false,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  created      integer not null default 0,
  updated      integer not null default 0,
  unchanged    integer not null default 0,
  skipped      integer not null default 0,
  failed       integer not null default 0,
  report       jsonb not null default '[]'::jsonb,
  started_by   uuid
);

-- ---------- public aggregate counters ---------------------------------
-- Maintained by triggers (0005, 0003). Aggregates only; safe to expose publicly.
create table cedar.meditation_stats (
  meditation_id   uuid primary key references cedar.meditations(id) on delete cascade,
  view_count      bigint not null default 0,
  favorite_count  bigint not null default 0,
  share_count     bigint not null default 0,
  updated_at      timestamptz not null default now()
);
