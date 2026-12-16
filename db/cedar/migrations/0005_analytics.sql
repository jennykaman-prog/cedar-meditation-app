-- =====================================================================
-- CEDAR Moments — 0005 analytics
-- First-party, privacy-conscious event log + admin-only aggregate functions.
-- See ANALYTICS.md for the metric definitions.
-- =====================================================================

-- visitor_id: random UUID kept in the visitor's browser (not linked to an account or email).
-- session_id: random UUID per browser tab session.
-- No mood / feeling selections are ever recorded here.
create table cedar.content_events (
  id                uuid primary key default gen_random_uuid(),
  occurred_at       timestamptz not null default now(),
  event_type        text not null check (event_type in (
                      'app_open', 'view', 'engaged_read', 'audio_play', 'audio_listen',
                      'read_complete', 'audio_complete', 'favorite_add', 'share',
                      'donation_prompt_shown', 'donation_prompt_dismissed', 'donation_click')),
  meditation_id     uuid references cedar.meditations(id) on delete set null,
  visitor_id        uuid not null,
  session_id        uuid not null,
  is_authenticated  boolean not null default false,
  language          cedar.lang_code,
  mode              text check (mode in ('read', 'listen')),
  duration_seconds  integer check (duration_seconds between 0 and 900),
  properties        jsonb not null default '{}'::jsonb check (pg_column_size(properties) < 1024)
);
create index content_events_time_idx   on cedar.content_events(occurred_at);
create index content_events_med_idx    on cedar.content_events(meditation_id, occurred_at);
create index content_events_type_idx   on cedar.content_events(event_type, occurred_at);
create index content_events_visitor_idx on cedar.content_events(visitor_id, occurred_at);

create function cedar.content_events_stats() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.meditation_id is not null and new.event_type in ('view', 'share') then
    insert into cedar.meditation_stats (meditation_id, view_count, share_count)
    values (new.meditation_id, (new.event_type = 'view')::int, (new.event_type = 'share')::int)
    on conflict (meditation_id) do update
      set view_count  = cedar.meditation_stats.view_count  + (new.event_type = 'view')::int,
          share_count = cedar.meditation_stats.share_count + (new.event_type = 'share')::int,
          updated_at  = now();
  end if;
  return null;
end $$;
create trigger trg_content_events_stats after insert on cedar.content_events
  for each row execute function cedar.content_events_stats();

create function cedar.require_analytics_access() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (cedar.is_admin() or cedar.is_service()) then
    raise exception 'analytics access denied' using errcode = '42501';
  end if;
end $$;

-- Shared filter: events in [p_from, p_to) matching optional category / language / mode.
create function cedar.analytics_events(
  p_from timestamptz, p_to timestamptz,
  p_category uuid default null, p_language text default null, p_mode text default null
) returns setof cedar.content_events
language sql stable security definer set search_path = '' as $$
  select e.* from cedar.content_events e
   where e.occurred_at >= p_from and e.occurred_at < p_to
     and (p_language is null or e.language = p_language)
     and (p_mode is null or e.mode = p_mode)
     and (p_category is null or exists (
            select 1 from cedar.meditation_category_links l
             where l.meditation_id = e.meditation_id and l.category_id = p_category))
$$;

create function cedar.analytics_overview(
  p_from timestamptz, p_to timestamptz,
  p_category uuid default null, p_language text default null, p_mode text default null,
  p_tz text default 'Asia/Hong_Kong'
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform cedar.require_analytics_access();
  with ev as (select * from cedar.analytics_events(p_from, p_to, p_category, p_language, p_mode)),
  days as (
    select visitor_id, count(distinct (occurred_at at time zone p_tz)::date) as d from ev group by visitor_id
  ),
  agg as (
    select
      count(distinct visitor_id)                                                         as active_visitors,
      count(*) filter (where event_type = 'view')                                         as views,
      count(distinct visitor_id) filter (where event_type = 'view')                       as unique_viewers,
      count(distinct session_id::text || ':' || meditation_id::text) filter (where event_type = 'view') as meditation_sessions,
      coalesce(sum(duration_seconds) filter (where event_type = 'engaged_read'), 0)       as reading_seconds,
      count(distinct session_id::text || ':' || meditation_id::text) filter (where event_type = 'engaged_read') as reading_sessions,
      coalesce(sum(duration_seconds) filter (where event_type = 'audio_listen'), 0)       as listening_seconds,
      count(distinct session_id::text || ':' || meditation_id::text) filter (where event_type = 'audio_listen') as listening_sessions,
      count(*) filter (where event_type = 'audio_complete')                               as audio_completions,
      count(*) filter (where event_type = 'read_complete')                                as reading_completions,
      count(*) filter (where event_type = 'favorite_add')                                 as favorite_actions,
      count(*) filter (where event_type = 'share')                                        as share_actions,
      count(*) filter (where event_type = 'donation_click')                               as donation_link_clicks
    from ev
  )
  select jsonb_build_object(
    'range', jsonb_build_object('from', p_from, 'to', p_to),
    'active_visitors', a.active_visitors,
    'new_visitors', (
      select count(*) from (
        select e.visitor_id from cedar.content_events e
         group by e.visitor_id
        having min(e.occurred_at) >= p_from and min(e.occurred_at) < p_to
           and e.visitor_id in (select visitor_id from ev)) n),
    'new_registered_users', (select count(*) from cedar.user_profiles where created_at >= p_from and created_at < p_to),
    'return_visitors', (select count(*) from days where d >= 2),
    'meditation_sessions', a.meditation_sessions,
    'views', a.views,
    'unique_viewers', a.unique_viewers,
    'avg_engaged_reading_seconds', case when a.reading_sessions = 0 then 0 else round(a.reading_seconds::numeric / a.reading_sessions, 1) end,
    'avg_listening_seconds', case when a.listening_sessions = 0 then 0 else round(a.listening_seconds::numeric / a.listening_sessions, 1) end,
    'total_reading_seconds', a.reading_seconds,
    'total_listening_seconds', a.listening_seconds,
    'audio_completions', a.audio_completions,
    'reading_completions', a.reading_completions,
    'favorite_actions', a.favorite_actions,
    'share_actions', a.share_actions,
    'donation_link_clicks', a.donation_link_clicks   -- clicks, NOT confirmed donations
  ) into r from agg a;
  return r;
end $$;

create function cedar.analytics_timeseries(
  p_from timestamptz, p_to timestamptz,
  p_category uuid default null, p_language text default null, p_mode text default null,
  p_tz text default 'Asia/Hong_Kong'
) returns table (
  day date, views bigint, unique_viewers bigint, reading_seconds bigint, listening_seconds bigint,
  audio_completions bigint, reading_completions bigint, favorite_actions bigint, share_actions bigint,
  donation_link_clicks bigint, active_visitors bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cedar.require_analytics_access();
  return query
  with ev as (
    select *, (occurred_at at time zone p_tz)::date as d
      from cedar.analytics_events(p_from, p_to, p_category, p_language, p_mode)
  ),
  series as (
    select generate_series((p_from at time zone p_tz)::date, ((p_to - interval '1 second') at time zone p_tz)::date, interval '1 day')::date as d
  )
  select s.d,
    count(*) filter (where ev.event_type = 'view'),
    count(distinct ev.visitor_id) filter (where ev.event_type = 'view'),
    coalesce(sum(ev.duration_seconds) filter (where ev.event_type = 'engaged_read'), 0)::bigint,
    coalesce(sum(ev.duration_seconds) filter (where ev.event_type = 'audio_listen'), 0)::bigint,
    count(*) filter (where ev.event_type = 'audio_complete'),
    count(*) filter (where ev.event_type = 'read_complete'),
    count(*) filter (where ev.event_type = 'favorite_add'),
    count(*) filter (where ev.event_type = 'share'),
    count(*) filter (where ev.event_type = 'donation_click'),
    count(distinct ev.visitor_id)
  from series s left join ev on ev.d = s.d
  group by s.d order by s.d;
end $$;

create function cedar.analytics_by_meditation(
  p_from timestamptz, p_to timestamptz,
  p_category uuid default null, p_language text default null, p_mode text default null
) returns table (
  meditation_id uuid, slug text, title text, status cedar.content_status,
  views bigint, unique_viewers bigint,
  avg_reading_seconds numeric, avg_listening_seconds numeric,
  completion_rate numeric, favorite_actions bigint, share_actions bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cedar.require_analytics_access();
  return query
  with ev as (select ae.* from cedar.analytics_events(p_from, p_to, p_category, p_language, p_mode) ae where ae.meditation_id is not null),
  per as (
    select e.meditation_id as mid,
      count(*) filter (where e.event_type = 'view') as v,
      count(distinct e.visitor_id) filter (where e.event_type = 'view') as uv,
      coalesce(sum(e.duration_seconds) filter (where e.event_type = 'engaged_read'), 0) as rs,
      count(distinct e.session_id) filter (where e.event_type = 'engaged_read') as rn,
      coalesce(sum(e.duration_seconds) filter (where e.event_type = 'audio_listen'), 0) as ls,
      count(distinct e.session_id) filter (where e.event_type = 'audio_listen') as ln,
      count(distinct e.session_id) filter (where e.event_type in ('read_complete', 'audio_complete')) as done,
      count(distinct e.session_id) filter (where e.event_type = 'view') as vs,
      count(*) filter (where e.event_type = 'favorite_add') as fav,
      count(*) filter (where e.event_type = 'share') as sh
    from ev e group by e.meditation_id
  )
  select m.id, m.slug,
         coalesce((select t.title from cedar.meditation_translations t where t.meditation_id = m.id order by t.is_original desc, t.language limit 1), m.slug),
         m.status,
         coalesce(p.v, 0), coalesce(p.uv, 0),
         case when coalesce(p.rn, 0) = 0 then 0 else round(p.rs::numeric / p.rn, 1) end,
         case when coalesce(p.ln, 0) = 0 then 0 else round(p.ls::numeric / p.ln, 1) end,
         case when coalesce(p.vs, 0) = 0 then 0 else round(least(p.done::numeric / p.vs, 1), 3) end,
         coalesce(p.fav, 0), coalesce(p.sh, 0)
    from cedar.meditations m left join per p on p.mid = m.id
   where p_category is null or exists (select 1 from cedar.meditation_category_links l where l.meditation_id = m.id and l.category_id = p_category)
   order by coalesce(p.v, 0) desc, m.slug;
end $$;

create function cedar.analytics_by_category(
  p_from timestamptz, p_to timestamptz,
  p_language text default null, p_mode text default null
) returns table (category_id uuid, slug text, name jsonb, views bigint, unique_viewers bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform cedar.require_analytics_access();
  return query
  select c.id, c.slug, c.name,
         count(*) filter (where e.event_type = 'view'),
         count(distinct e.visitor_id) filter (where e.event_type = 'view')
    from cedar.categories c
    left join cedar.meditation_category_links l on l.category_id = c.id
    left join cedar.analytics_events(p_from, p_to, null, p_language, p_mode) e on e.meditation_id = l.meditation_id
   group by c.id, c.slug, c.name
   order by 4 desc, c.slug;
end $$;

-- Retention helper: delete raw events older than the given interval (service role / admin only).
create function cedar.prune_events(p_older_than interval) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_n bigint;
begin
  perform cedar.require_analytics_access();
  if p_older_than < interval '30 days' then
    raise exception 'refusing to prune events newer than 30 days';
  end if;
  delete from cedar.content_events where occurred_at < now() - p_older_than;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
