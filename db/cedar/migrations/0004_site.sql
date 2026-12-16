-- =====================================================================
-- CEDAR Moments — 0004 site configuration, donations, impact stories
-- =====================================================================

create table cedar.app_settings (
  key          text primary key check (key ~ '^[a-z0-9_.]+$'),
  value        jsonb not null,
  description  text,
  is_public    boolean not null default false,   -- public settings are readable by anonymous visitors
  updated_by   uuid,
  updated_at   timestamptz not null default now()
);
create trigger trg_app_settings_updated before update on cedar.app_settings
  for each row execute function cedar.set_updated_at();
create trigger trg_audit_app_settings after insert or update or delete on cedar.app_settings
  for each row execute function cedar.audit_row();

-- Donation links are plain external URLs editable in /admin; never hardcoded in the app.
create table cedar.donation_links (
  id           uuid primary key default gen_random_uuid(),
  key          text not null unique check (key ~ '^[a-z0-9_]+$'),
  kind         cedar.donation_kind not null default 'general',
  label        jsonb not null check (jsonb_typeof(label) = 'object'),
  description  jsonb not null default '{}'::jsonb,
  url          text not null check (url ~* '^https://'),
  is_active    boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger trg_donation_links_updated before update on cedar.donation_links
  for each row execute function cedar.set_updated_at();
create trigger trg_audit_donation_links after insert or update or delete on cedar.donation_links
  for each row execute function cedar.audit_row();

-- Verified CEDAR impact stories ("Your Support in Action"). Nothing is shown until verified AND published.
create table cedar.impact_stories (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  language             cedar.lang_code not null default 'zh-Hant',
  title                text not null check (btrim(title) <> ''),
  summary              text,
  body                 text not null,
  image_bucket         text,
  image_key            text,
  source_url           text check (source_url is null or source_url ~* '^https?://'),
  verified             boolean not null default false,
  verification_note    text,
  verified_by          uuid references cedar.user_profiles(id) on delete set null,
  verified_at          timestamptz,
  donation_link_id     uuid references cedar.donation_links(id) on delete set null,
  status               cedar.content_status not null default 'draft',
  published_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint impact_story_published_requires_verified check (status <> 'published' or verified),
  constraint impact_story_image_pair check ((image_bucket is null) = (image_key is null))
);
create trigger trg_impact_updated before update on cedar.impact_stories
  for each row execute function cedar.set_updated_at();
create trigger trg_audit_impact after insert or update or delete on cedar.impact_stories
  for each row execute function cedar.audit_row();
