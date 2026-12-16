-- =====================================================================
-- CEDAR Moments — 0006 application functions
-- import, search, recommendations, daily pick, maintenance
-- =====================================================================

create function cedar.slugify(p text) returns text
language sql immutable as $$
  select btrim(regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]+', '-', 'g'), '-')
$$;

-- ~300 Chinese characters/minute, ~180 English words/minute (slow, contemplative pace).
create function cedar.estimate_reading_minutes(p_text text, p_lang text) returns integer
language sql immutable as $$
  select least(120, greatest(1, ceil(
    case when p_lang like 'zh%'
         then char_length(regexp_replace(coalesce(p_text, ''), '\s', '', 'g')) / 300.0
         else coalesce(array_length(regexp_split_to_array(btrim(coalesce(p_text, '')), '\s+'), 1), 0) / 180.0
    end))::int)
$$;

-- ---------------------------------------------------------------------
-- Idempotent import of ONE passage (one language version).
-- Key: (source_system, source_id). Re-running with identical content is a no-op ('unchanged');
-- content that was hand-edited since import is never overwritten unless p_force.
-- p_dry_run validates and reports what WOULD happen without writing.
-- ---------------------------------------------------------------------
create function cedar.import_meditation(p jsonb, p_dry_run boolean default false, p_force boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_sys    text := coalesce(nullif(btrim(p ->> 'source_system'), ''), 'manual');
  v_url    text := nullif(btrim(p ->> 'source_url'), '');
  v_lang   text := coalesce(nullif(btrim(p ->> 'language'), ''), 'zh-Hant');
  v_title  text := nullif(btrim(p ->> 'title'), '');
  v_body   text := nullif(btrim(p ->> 'body'), '');
  v_sid    text;
  v_slug   text;
  v_base   text;
  v_i      integer := 1;
  v_status cedar.content_status := 'draft';
  v_perm   cedar.permission_status := 'unconfirmed';
  v_cats   text[];
  v_tags   text[];
  v_scr    text[];
  v_q      text[];
  v_hash   text;
  v_med    cedar.meditations;
  v_tr     cedar.meditation_translations;
  v_action text;
  v_warn   text[] := '{}';
  v_err    text[] := '{}';
  v_item   text;
  v_id     uuid;
  v_trstatus cedar.content_status;
begin
  if not cedar.is_service() and not cedar.is_editor() then
    raise exception 'import requires an editor, administrator or the service role' using errcode = '42501';
  end if;

  -- ---- validation ----
  if v_title is null then v_err := v_err || 'title is required'::text; end if;
  if v_body is null  then v_err := v_err || 'body is required'::text; end if;
  if v_lang !~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$' then v_err := v_err || ('invalid language code: ' || v_lang); end if;
  begin
    v_status := coalesce(nullif(p ->> 'status', ''), 'draft')::cedar.content_status;
  exception when invalid_text_representation then v_err := v_err || ('invalid status: ' || (p ->> 'status')); end;
  begin
    v_perm := coalesce(nullif(p ->> 'permission_status', ''), 'unconfirmed')::cedar.permission_status;
  exception when invalid_text_representation then v_err := v_err || ('invalid permission_status: ' || (p ->> 'permission_status')); end;
  if v_status = 'published' and v_perm not in ('text_only', 'text_and_audio') then
    v_err := v_err || 'cannot publish: text publication permission is not confirmed'::text;
  end if;
  if v_url is not null and v_url !~* '^https?://' then v_err := v_err || 'source_url must be http(s)'::text; end if;
  if nullif(p ->> 'original_published_at', '') is not null and (p ->> 'original_published_at') !~ '^\d{4}-\d{2}-\d{2}' then
    v_err := v_err || 'original_published_at must be YYYY-MM-DD'::text;
  end if;
  if array_length(v_err, 1) is not null then
    return jsonb_build_object('action', 'error', 'source_id', p ->> 'source_id', 'errors', to_jsonb(v_err), 'warnings', to_jsonb(v_warn));
  end if;

  v_sid := coalesce(
    nullif(btrim(p ->> 'source_id'), ''),
    nullif(regexp_replace(coalesce(v_url, ''), '^.*/([^/?#]+)/?(\?.*)?$', '\1'), ''),
    'md5-' || md5(v_lang || v_title));

  select coalesce(array_agg(x order by x), '{}') into v_cats from (select distinct btrim(value) x from jsonb_array_elements_text(coalesce(p -> 'categories', '[]'::jsonb)) where btrim(value) <> '') s;
  select coalesce(array_agg(x order by x), '{}') into v_tags from (select distinct btrim(value) x from jsonb_array_elements_text(coalesce(p -> 'tags', '[]'::jsonb)) where btrim(value) <> '') s;
  select coalesce(array_agg(btrim(value)), '{}') into v_scr  from jsonb_array_elements_text(coalesce(p -> 'scripture_references', '[]'::jsonb)) where btrim(value) <> '';
  select coalesce(array_agg(btrim(value)), '{}') into v_q    from jsonb_array_elements_text(coalesce(p -> 'reflection_questions', '[]'::jsonb)) where btrim(value) <> '';

  v_hash := md5(jsonb_build_object(
    'language', v_lang, 'title', v_title, 'body', v_body,
    'subtitle', p ->> 'subtitle', 'summary', p ->> 'summary',
    'author', p ->> 'author', 'author_bio', p ->> 'author_bio',
    'scripture_references', v_scr, 'scripture_passage', p ->> 'scripture_passage',
    'reflection_questions', v_q, 'practice', p ->> 'practice',
    'closing_reflection', p ->> 'closing_reflection',
    'source_url', v_url, 'original_published_at', p ->> 'original_published_at',
    'categories', v_cats, 'tags', v_tags)::text);

  select * into v_med from cedar.meditations where source_system = v_sys and source_id = v_sid;
  if v_med.id is null then
    v_action := 'created';
  else
    select * into v_tr from cedar.meditation_translations where meditation_id = v_med.id and language = v_lang;
    if v_tr.id is null then v_action := 'translation_added';
    elsif v_tr.source_hash = v_hash then v_action := 'unchanged';
    elsif v_tr.edited_since_import and not p_force then
      v_action := 'skipped_edited';
      v_warn := v_warn || 'content was edited after import; re-run with force to overwrite'::text;
    else v_action := 'updated';
    end if;
  end if;

  -- unknown taxonomy -> warn (dry run) / create (real run)
  for v_item in select unnest(v_cats) loop
    if not exists (select 1 from cedar.categories where slug = cedar.slugify(v_item) or name ->> 'zh-Hant' = v_item or lower(name ->> 'en') = lower(v_item)) then
      v_warn := v_warn || ('category will be created: ' || v_item);
    end if;
  end loop;
  for v_item in select unnest(v_tags) loop
    if not exists (select 1 from cedar.tags where slug = cedar.slugify(v_item) or name ->> 'zh-Hant' = v_item or lower(name ->> 'en') = lower(v_item)) then
      v_warn := v_warn || ('tag will be created: ' || v_item);
    end if;
  end loop;

  if p_dry_run or v_action in ('unchanged', 'skipped_edited') then
    return jsonb_build_object('action', v_action, 'dry_run', p_dry_run, 'source_id', v_sid,
                              'meditation_id', v_med.id, 'slug', v_med.slug, 'warnings', to_jsonb(v_warn), 'errors', '[]'::jsonb);
  end if;

  -- ---- writes ----
  perform set_config('cedar.importing', '1', true);

  if v_med.id is null then
    v_base := coalesce(nullif(cedar.slugify(p ->> 'slug'), ''), nullif(cedar.slugify(v_sid), ''), 'm-' || substr(md5(v_sid), 1, 10));
    v_slug := v_base;
    while exists (select 1 from cedar.meditations where slug = v_slug) loop
      v_i := v_i + 1; v_slug := v_base || '-' || v_i;
    end loop;
    insert into cedar.meditations (
      slug, original_language, status, source_system, source_id, source_url, attribution,
      permission_status, permission_note, permission_confirmed_at, original_published_at,
      is_dev_fixture, estimated_reading_minutes)
    values (
      v_slug, v_lang, v_status, v_sys, v_sid, v_url, nullif(p ->> 'attribution', ''),
      v_perm, nullif(p ->> 'permission_note', ''),
      case when v_perm in ('text_only', 'text_and_audio') then now() end,
      nullif(p ->> 'original_published_at', '')::date,
      coalesce((p ->> 'is_dev_fixture')::boolean, false),
      cedar.estimate_reading_minutes(v_body, v_lang))
    returning * into v_med;
  else
    update cedar.meditations set
      source_url = coalesce(v_url, source_url),
      attribution = coalesce(nullif(p ->> 'attribution', ''), attribution),
      original_published_at = coalesce(nullif(p ->> 'original_published_at', '')::date, original_published_at),
      estimated_reading_minutes = case when v_lang = original_language then cedar.estimate_reading_minutes(v_body, v_lang) else estimated_reading_minutes end,
      status = case when p_force then v_status else status end,
      permission_status = case when p_force then v_perm else permission_status end,
      permission_note = case when p_force and nullif(p ->> 'permission_note', '') is not null then p ->> 'permission_note' else permission_note end
    where id = v_med.id
    returning * into v_med;
  end if;

  v_trstatus := case when v_med.status = 'published' then 'published'::cedar.content_status else 'draft'::cedar.content_status end;

  if v_tr.id is null then
    insert into cedar.meditation_translations (
      meditation_id, language, is_original, title, subtitle, summary, body, author, author_bio,
      scripture_references, scripture_passage, reflection_questions, practice, closing_reflection,
      status, source_hash)
    values (
      v_med.id, v_lang, v_lang = v_med.original_language, v_title, nullif(p ->> 'subtitle', ''), nullif(p ->> 'summary', ''), v_body,
      nullif(p ->> 'author', ''), nullif(p ->> 'author_bio', ''),
      v_scr, nullif(p ->> 'scripture_passage', ''), v_q, nullif(p ->> 'practice', ''), nullif(p ->> 'closing_reflection', ''),
      v_trstatus, v_hash);
  else
    update cedar.meditation_translations set
      title = v_title, subtitle = nullif(p ->> 'subtitle', ''), summary = nullif(p ->> 'summary', ''), body = v_body,
      author = nullif(p ->> 'author', ''), author_bio = nullif(p ->> 'author_bio', ''),
      scripture_references = v_scr, scripture_passage = nullif(p ->> 'scripture_passage', ''),
      reflection_questions = v_q, practice = nullif(p ->> 'practice', ''),
      closing_reflection = nullif(p ->> 'closing_reflection', ''),
      source_hash = v_hash, edited_since_import = false,
      status = case when p_force then v_trstatus else status end
    where id = v_tr.id;
  end if;

  for v_item in select unnest(v_cats) loop
    select id into v_id from cedar.categories
     where slug = cedar.slugify(v_item) or name ->> 'zh-Hant' = v_item or lower(name ->> 'en') = lower(v_item)
     order by (slug = cedar.slugify(v_item)) desc limit 1;
    if v_id is null then
      insert into cedar.categories (slug, name)
      values (coalesce(nullif(cedar.slugify(v_item), ''), 'cat-' || substr(md5(v_item), 1, 8)), jsonb_build_object(v_lang, v_item))
      on conflict (slug) do update set slug = excluded.slug returning id into v_id;
    end if;
    insert into cedar.meditation_category_links (meditation_id, category_id) values (v_med.id, v_id) on conflict do nothing;
  end loop;

  for v_item in select unnest(v_tags) loop
    select id into v_id from cedar.tags
     where slug = cedar.slugify(v_item) or name ->> 'zh-Hant' = v_item or lower(name ->> 'en') = lower(v_item)
     order by (slug = cedar.slugify(v_item)) desc limit 1;
    if v_id is null then
      insert into cedar.tags (slug, name)
      values (coalesce(nullif(cedar.slugify(v_item), ''), 'tag-' || substr(md5(v_item), 1, 8)), jsonb_build_object(v_lang, v_item))
      on conflict (slug) do update set slug = excluded.slug returning id into v_id;
    end if;
    insert into cedar.meditation_tag_links (meditation_id, tag_id) values (v_med.id, v_id) on conflict do nothing;
  end loop;

  return jsonb_build_object('action', v_action, 'dry_run', false, 'source_id', v_sid,
                            'meditation_id', v_med.id, 'slug', v_med.slug, 'warnings', to_jsonb(v_warn), 'errors', '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------
-- Search: title, author, scripture reference and body (substring match; works for Chinese).
-- SECURITY INVOKER: row-level security limits results to what the caller may see (published only).
-- ---------------------------------------------------------------------
create function cedar.search_meditations(p_query text, p_language text default null)
returns table (meditation_id uuid, score integer)
language sql stable set search_path = '' as $$
  with q as (
    select lower(btrim(coalesce(p_query, ''))) as s,
           regexp_replace(lower(btrim(coalesce(p_query, ''))), '\s', '', 'g') as c
  ), scored as (
    select t.meditation_id,
      max(
        (strpos(lower(t.title), q.s) > 0)::int * 5
        + (strpos(regexp_replace(lower(array_to_string(t.scripture_references, ' ')), '\s', '', 'g'), q.c) > 0)::int * 3
        + (strpos(lower(coalesce(t.author, '')), q.s) > 0)::int * 2
        + (strpos(lower(t.body), q.s) > 0)::int
      ) as score
    from cedar.meditation_translations t, q
    where q.s <> '' and (p_language is null or t.language = p_language)
    group by t.meditation_id
  )
  select s.meditation_id, s.score from scored s where s.score > 0 order by s.score desc
$$;

-- ---------------------------------------------------------------------
-- Rules-based "How are you feeling?" recommendations. No LLM, no personal data stored.
-- Returns at most p_limit published passages; returns NOTHING when no rule matches (never fabricates).
-- SECURITY DEFINER so rules stay private, hence explicit published filters below.
-- ---------------------------------------------------------------------
create function cedar.recommend_meditations(p_feeling_keys text[], p_language text default null, p_limit integer default 3)
returns table (meditation_id uuid, score integer)
language sql stable security definer set search_path = '' as $$
  with rules as (
    select r.* from cedar.recommendation_rules r
      join cedar.feelings f on f.id = r.feeling_id
     where r.is_active and f.is_active and f.key = any (p_feeling_keys)
  ), hits as (
    select cl.meditation_id, r.weight from rules r
      join cedar.meditation_category_links cl on r.target_type = 'category' and cl.category_id = r.category_id
    union all
    select tl.meditation_id, r.weight from rules r
      join cedar.meditation_tag_links tl on r.target_type = 'tag' and tl.tag_id = r.tag_id
    union all
    select r.meditation_id, r.weight from rules r where r.target_type = 'meditation'
  )
  select m.id, sum(h.weight)::int as score
    from hits h
    join cedar.meditations m on m.id = h.meditation_id and m.status = 'published'
   where exists (
           select 1 from cedar.meditation_translations t
            where t.meditation_id = m.id and t.status = 'published'
              and (p_language is null or t.language = p_language))
   group by m.id, m.published_at, m.slug
   order by score desc, m.published_at desc nulls last, m.slug
   limit greatest(1, least(coalesce(p_limit, 3), 10))
$$;

-- Deterministic "daily meditation": an editor-set featured row wins; otherwise rotate through published passages.
create function cedar.daily_meditation(p_date date default (now() at time zone 'Asia/Hong_Kong')::date)
returns uuid
language sql stable set search_path = '' as $$
  select coalesce(
    (select f.meditation_id from cedar.featured_content f
      where f.slot = 'daily' and f.feature_date = p_date limit 1),
    (select x.id from (
        select m.id, row_number() over (order by m.slug) - 1 as rn, count(*) over () as n
          from cedar.meditations m where m.status = 'published') x
      where x.rn = (p_date - date '2000-01-01') % x.n)
  )
$$;

-- ---------------------------------------------------------------------
-- Maintenance
-- ---------------------------------------------------------------------
-- Finds (and optionally deletes) cedar profiles whose Supabase auth user no longer exists.
-- DEFAULT IS DRY RUN. Never run with p_dry_run=false right after moving to a new project before
-- the auth users have been re-created, or every profile would look orphaned.
create function cedar.purge_orphan_profiles(p_dry_run boolean default true) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if not cedar.is_service() then
    raise exception 'service role only' using errcode = '42501';
  end if;
  if to_regclass('auth.users') is null then
    raise exception 'auth.users not found in this database';
  end if;
  if p_dry_run then
    execute 'select count(*) from cedar.user_profiles p where not exists (select 1 from auth.users u where u.id = p.auth_user_id)' into v_n;
  else
    execute 'with d as (delete from cedar.user_profiles p where not exists (select 1 from auth.users u where u.id = p.auth_user_id) returning 1) select count(*) from d' into v_n;
  end if;
  return v_n;
end $$;

-- Remaps a profile to a different auth user (used after Supabase Auth migration).
create function cedar.remap_auth_user(p_old_auth_user_id uuid, p_new_auth_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not cedar.is_service() then
    raise exception 'service role only' using errcode = '42501';
  end if;
  update cedar.user_profiles set auth_user_id = p_new_auth_user_id where auth_user_id = p_old_auth_user_id;
  if not found then
    raise exception 'no cedar profile for auth user %', p_old_auth_user_id;
  end if;
end $$;
