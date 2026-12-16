-- =====================================================================
-- CEDAR Moments — 0007 Row Level Security + grants
-- Principle: deny by default. Every table has RLS enabled. Privileged writes
-- (analytics ingest, uploads, imports) go through server-side code using the service role.
-- Anonymous visitors can read PUBLISHED content only.
-- =====================================================================

-- Start from a clean slate regardless of any project-wide default privileges.
revoke all on all tables    in schema cedar from public, anon, authenticated;
revoke all on all functions in schema cedar from public, anon, authenticated;

grant usage on schema cedar to anon, authenticated, service_role;

-- ---------- enable RLS everywhere ------------------------------------
alter table cedar.user_profiles           enable row level security;
alter table cedar.user_roles              enable row level security;
alter table cedar.audit_log               enable row level security;
alter table cedar.categories              enable row level security;
alter table cedar.tags                    enable row level security;
alter table cedar.meditations             enable row level security;
alter table cedar.meditation_translations enable row level security;
alter table cedar.meditation_category_links enable row level security;
alter table cedar.meditation_tag_links    enable row level security;
alter table cedar.audio_assets            enable row level security;
alter table cedar.featured_content        enable row level security;
alter table cedar.feelings                enable row level security;
alter table cedar.recommendation_rules    enable row level security;
alter table cedar.content_revisions       enable row level security;
alter table cedar.import_runs             enable row level security;
alter table cedar.meditation_stats        enable row level security;
alter table cedar.favorites               enable row level security;
alter table cedar.meditation_progress     enable row level security;
alter table cedar.content_events          enable row level security;
alter table cedar.app_settings            enable row level security;
alter table cedar.donation_links          enable row level security;
alter table cedar.impact_stories          enable row level security;

-- ---------- profiles & roles -----------------------------------------
create policy profiles_select_own on cedar.user_profiles for select to authenticated
  using (auth_user_id = cedar.auth_uid() or cedar.is_admin());
create policy profiles_update_own on cedar.user_profiles for update to authenticated
  using (auth_user_id = cedar.auth_uid()) with check (auth_user_id = cedar.auth_uid());
grant select on cedar.user_profiles to authenticated;
-- column-level grant: a user can never change auth_user_id (which would allow account takeover)
grant update (display_name, preferred_language, audio_settings, reader_settings, saved_feeling_keys)
  on cedar.user_profiles to authenticated;

-- Roles are readable by their owner and admins; written ONLY via cedar.grant_role/revoke_role.
create policy roles_select on cedar.user_roles for select to authenticated
  using (profile_id = cedar.current_profile_id() or cedar.is_admin());
grant select on cedar.user_roles to authenticated;

create policy audit_select_admin on cedar.audit_log for select to authenticated using (cedar.is_admin());
grant select on cedar.audit_log to authenticated;

-- ---------- public content (read) / editors (write) -------------------
create policy categories_read on cedar.categories for select to anon, authenticated using (is_active or cedar.is_editor());
create policy categories_write on cedar.categories for all to authenticated using (cedar.is_editor()) with check (cedar.is_editor());

create policy tags_read on cedar.tags for select to anon, authenticated using (is_active or cedar.is_editor());
create policy tags_write on cedar.tags for all to authenticated using (cedar.is_editor()) with check (cedar.is_editor());

create policy meditations_read on cedar.meditations for select to anon, authenticated
  using (status = 'published' or cedar.is_editor());
create policy meditations_write on cedar.meditations for all to authenticated
  using (cedar.is_editor()) with check (cedar.is_editor());

create policy translations_read on cedar.meditation_translations for select to anon, authenticated
  using ((status = 'published' and exists (select 1 from cedar.meditations m where m.id = meditation_id and m.status = 'published'))
         or cedar.is_editor());
create policy translations_write on cedar.meditation_translations for all to authenticated
  using (cedar.is_editor()) with check (cedar.is_editor());

create policy cat_links_read on cedar.meditation_category_links for select to anon, authenticated
  using (exists (select 1 from cedar.meditations m where m.id = meditation_id));
create policy cat_links_write on cedar.meditation_category_links for all to authenticated
  using (cedar.is_editor()) with check (cedar.is_editor());

create policy tag_links_read on cedar.meditation_tag_links for select to anon, authenticated
  using (exists (select 1 from cedar.meditations m where m.id = meditation_id));
create policy tag_links_write on cedar.meditation_tag_links for all to authenticated
  using (cedar.is_editor()) with check (cedar.is_editor());

create policy audio_read on cedar.audio_assets for select to anon, authenticated
  using ((status = 'approved' and exists (select 1 from cedar.meditations m where m.id = meditation_id))
         or cedar.is_editor());
create policy audio_write on cedar.audio_assets for all to authenticated
  using (cedar.is_editor()) with check (cedar.is_editor());

create policy featured_read on cedar.featured_content for select to anon, authenticated
  using (exists (select 1 from cedar.meditations m where m.id = meditation_id));
create policy featured_write on cedar.featured_content for all to authenticated
  using (cedar.is_editor()) with check (cedar.is_editor());

create policy feelings_read on cedar.feelings for select to anon, authenticated using (is_active or cedar.is_editor());
create policy feelings_write on cedar.feelings for all to authenticated using (cedar.is_editor()) with check (cedar.is_editor());

create policy rules_editors on cedar.recommendation_rules for all to authenticated
  using (cedar.is_editor()) with check (cedar.is_editor());

create policy revisions_select on cedar.content_revisions for select to authenticated using (cedar.is_editor());
create policy import_runs_editors on cedar.import_runs for all to authenticated
  using (cedar.is_editor()) with check (cedar.is_editor());

create policy stats_read on cedar.meditation_stats for select to anon, authenticated
  using (exists (select 1 from cedar.meditations m where m.id = meditation_id));

grant select on cedar.categories, cedar.tags, cedar.meditations, cedar.meditation_translations,
  cedar.meditation_category_links, cedar.meditation_tag_links, cedar.audio_assets, cedar.featured_content,
  cedar.feelings, cedar.meditation_stats to anon, authenticated;
grant insert, update, delete on cedar.categories, cedar.tags, cedar.meditations, cedar.meditation_translations,
  cedar.meditation_category_links, cedar.meditation_tag_links, cedar.audio_assets, cedar.featured_content,
  cedar.feelings, cedar.recommendation_rules to authenticated;
grant select on cedar.recommendation_rules, cedar.content_revisions to authenticated;
grant select, insert, update, delete on cedar.import_runs to authenticated;

-- ---------- user-owned data -------------------------------------------
create policy favorites_owner on cedar.favorites for all to authenticated
  using (profile_id = cedar.current_profile_id()) with check (profile_id = cedar.current_profile_id());
create policy progress_owner on cedar.meditation_progress for all to authenticated
  using (profile_id = cedar.current_profile_id()) with check (profile_id = cedar.current_profile_id());
grant select, insert, update, delete on cedar.favorites, cedar.meditation_progress to authenticated;

-- ---------- analytics: NO client write policy; ingest uses the service role -----
create policy events_select_admin on cedar.content_events for select to authenticated using (cedar.is_admin());
grant select on cedar.content_events to authenticated;

-- ---------- settings, donations, impact stories ----------------------
create policy settings_read on cedar.app_settings for select to anon, authenticated
  using (is_public or cedar.is_admin());
create policy settings_write on cedar.app_settings for all to authenticated
  using (cedar.is_admin()) with check (cedar.is_admin());
grant select on cedar.app_settings to anon, authenticated;
grant insert, update, delete on cedar.app_settings to authenticated;

create policy donations_read on cedar.donation_links for select to anon, authenticated
  using (is_active or cedar.is_editor());
create policy donations_write on cedar.donation_links for all to authenticated
  using (cedar.is_admin()) with check (cedar.is_admin());
grant select on cedar.donation_links to anon, authenticated;
grant insert, update, delete on cedar.donation_links to authenticated;

create policy impact_read on cedar.impact_stories for select to anon, authenticated
  using ((status = 'published' and verified) or cedar.is_editor());
create policy impact_write on cedar.impact_stories for all to authenticated
  using (cedar.is_editor()) with check (cedar.is_editor());
grant select on cedar.impact_stories to anon, authenticated;
grant insert, update, delete on cedar.impact_stories to authenticated;

-- Only admins (or the service role) may mark a story verified.
create function cedar.impact_verify_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.verified and (tg_op = 'INSERT' or not old.verified) then
    if not (cedar.is_admin() or cedar.is_service()) then
      raise exception 'only an administrator can verify an impact story' using errcode = '42501';
    end if;
    new.verified_at := coalesce(new.verified_at, now());
    new.verified_by := coalesce(new.verified_by, cedar.current_profile_id());
  end if;
  if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
  return new;
end $$;
create trigger trg_impact_verify before insert or update on cedar.impact_stories
  for each row execute function cedar.impact_verify_guard();

-- ---------- service role ----------------------------------------------
grant all on all tables in schema cedar to service_role;

-- ---------- function privileges ---------------------------------------
-- helpers used inside policies need to be callable by the roles that evaluate them
grant execute on function
  cedar.jwt_claims(), cedar.auth_uid(), cedar.jwt_role(), cedar.current_profile_id(),
  cedar.has_role(cedar.app_role), cedar.is_admin(), cedar.is_editor(), cedar.is_service(),
  cedar.slugify(text), cedar.estimate_reading_minutes(text, text)
  to anon, authenticated, service_role;

-- public read helpers
grant execute on function
  cedar.search_meditations(text, text),
  cedar.recommend_meditations(text[], text, integer),
  cedar.daily_meditation(date)
  to anon, authenticated, service_role;

-- signed-in users (each function re-checks authorization internally)
grant execute on function
  cedar.ensure_profile(), cedar.export_my_data(), cedar.delete_my_data(),
  cedar.grant_role(uuid, cedar.app_role), cedar.revoke_role(uuid, cedar.app_role),
  cedar.import_meditation(jsonb, boolean, boolean),
  cedar.analytics_overview(timestamptz, timestamptz, uuid, text, text, text),
  cedar.analytics_timeseries(timestamptz, timestamptz, uuid, text, text, text),
  cedar.analytics_by_meditation(timestamptz, timestamptz, uuid, text, text),
  cedar.analytics_by_category(timestamptz, timestamptz, text, text),
  cedar.prune_events(interval)
  to authenticated, service_role;

-- service role only
grant execute on all functions in schema cedar to service_role;
