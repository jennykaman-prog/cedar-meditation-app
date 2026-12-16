-- =====================================================================
-- CEDAR Moments — reference seed (idempotent; safe to re-run)
-- Deterministic UUIDs: md5('cedar:<kind>:<key>')::uuid  -> identical in every environment.
-- Category names mirror CEDAR's own devotion categories at https://www.cedarfund.org/devotion
-- (整全使命 / 和平與復和 / 關愛創造 / 反人口販賣). English labels are UI labels and editable in /admin.
-- No articles are seeded here: content arrives through the importer (see CONTENT_IMPORT.md).
-- =====================================================================

-- ---- categories ----
insert into cedar.categories (id, slug, name, sort_order) values
  (md5('cedar:category:integral-mission')::uuid,    'integral-mission',    '{"zh-Hant":"整全使命","en":"Integral Mission"}', 10),
  (md5('cedar:category:peace-reconciliation')::uuid,'peace-reconciliation','{"zh-Hant":"和平與復和","en":"Peace and Reconciliation"}', 20),
  (md5('cedar:category:creation-care')::uuid,       'creation-care',       '{"zh-Hant":"關愛創造","en":"Creation Care"}', 30),
  (md5('cedar:category:anti-trafficking')::uuid,    'anti-trafficking',    '{"zh-Hant":"反人口販賣","en":"Anti-Human Trafficking"}', 40)
on conflict (slug) do nothing;

-- ---- series tags (names are CEDAR's own series titles) ----
insert into cedar.tags (id, slug, name) values
  (md5('cedar:tag:series-peace-justice')::uuid,    'series-peace-justice',    '{"zh-Hant":"「公義與和平」系列"}'),
  (md5('cedar:tag:series-peace-community')::uuid,  'series-peace-community',  '{"zh-Hant":"「羣體合一」系列"}'),
  (md5('cedar:tag:series-cc-justice')::uuid,       'series-cc-justice',       '{"zh-Hant":"「氣候公義」系列"}'),
  (md5('cedar:tag:series-cc-stewards1')::uuid,     'series-cc-stewards1',     '{"zh-Hant":"「管家職份」系列（一）"}'),
  (md5('cedar:tag:series-cc-stewards2')::uuid,     'series-cc-stewards2',     '{"zh-Hant":"「管家職份」系列（二）"}'),
  (md5('cedar:tag:series-aht-dignity')::uuid,      'series-aht-dignity',      '{"zh-Hant":"「尊嚴的維護」系列"}'),
  (md5('cedar:tag:series-aht-structuralsin')::uuid,'series-aht-structuralsin','{"zh-Hant":"「結構性罪惡」系列"}'),
  (md5('cedar:tag:series-im-church')::uuid,        'series-im-church',        '{"zh-Hant":"「整全教會」系列"}')
on conflict (slug) do nothing;

-- ---- thematic tags (editorial metadata used by recommendation rules; editors may change them) ----
insert into cedar.tags (id, slug, name) values
  (md5('cedar:tag:justice')::uuid,       'justice',       '{"zh-Hant":"公義","en":"Justice"}'),
  (md5('cedar:tag:peace')::uuid,         'peace',         '{"zh-Hant":"平安","en":"Peace"}'),
  (md5('cedar:tag:reconciliation')::uuid,'reconciliation','{"zh-Hant":"復和","en":"Reconciliation"}'),
  (md5('cedar:tag:community')::uuid,     'community',     '{"zh-Hant":"羣體","en":"Community"}'),
  (md5('cedar:tag:climate')::uuid,       'climate',       '{"zh-Hant":"氣候","en":"Climate"}'),
  (md5('cedar:tag:stewardship')::uuid,   'stewardship',   '{"zh-Hant":"管家職份","en":"Stewardship"}'),
  (md5('cedar:tag:choices')::uuid,       'choices',       '{"zh-Hant":"選擇","en":"Choices"}'),
  (md5('cedar:tag:poverty')::uuid,       'poverty',       '{"zh-Hant":"貧窮","en":"Poverty"}'),
  (md5('cedar:tag:trafficking')::uuid,   'trafficking',   '{"zh-Hant":"人口販賣","en":"Trafficking"}'),
  (md5('cedar:tag:church')::uuid,        'church',        '{"zh-Hant":"教會","en":"Church"}')
on conflict (slug) do nothing;

-- ---- feelings ("How are you feeling today?") ----
insert into cedar.feelings (id, key, label, sort_order) values
  (md5('cedar:feeling:anxious')::uuid,           'anxious',           '{"zh-Hant":"焦慮","en":"Anxious"}', 10),
  (md5('cedar:feeling:overwhelmed')::uuid,       'overwhelmed',       '{"zh-Hant":"不堪重負","en":"Overwhelmed"}', 20),
  (md5('cedar:feeling:grateful')::uuid,          'grateful',          '{"zh-Hant":"感恩","en":"Grateful"}', 30),
  (md5('cedar:feeling:lonely')::uuid,            'lonely',            '{"zh-Hant":"孤單","en":"Lonely"}', 40),
  (md5('cedar:feeling:hopeful')::uuid,           'hopeful',           '{"zh-Hant":"懷着盼望","en":"Hopeful"}', 50),
  (md5('cedar:feeling:seeking_guidance')::uuid,  'seeking_guidance',  '{"zh-Hant":"尋求指引","en":"Seeking guidance"}', 60),
  (md5('cedar:feeling:looking_for_peace')::uuid, 'looking_for_peace', '{"zh-Hant":"渴望平安","en":"Looking for peace"}', 70),
  (md5('cedar:feeling:wanting_encouragement')::uuid,'wanting_encouragement','{"zh-Hant":"需要鼓勵","en":"Wanting encouragement"}', 80),
  (md5('cedar:feeling:wanting_to_serve')::uuid,  'wanting_to_serve',  '{"zh-Hant":"想服事他人","en":"Wanting to serve others"}', 90)
on conflict (key) do nothing;

-- ---- starter recommendation rules ----
-- Deliberately conservative: a feeling with no honest thematic match has NO rule, and the app then
-- says so instead of guessing. Editors extend these in /admin as the library grows.
insert into cedar.recommendation_rules (id, feeling_id, target_type, category_id, tag_id, weight)
select md5('cedar:rule:' || r.feeling || ':' || r.kind || ':' || r.target)::uuid,
       f.id, r.kind,
       case when r.kind = 'category' then (select id from cedar.categories where slug = r.target) end,
       case when r.kind = 'tag'      then (select id from cedar.tags where slug = r.target) end,
       r.weight
  from (values
    ('looking_for_peace', 'category', 'peace-reconciliation', 3),
    ('looking_for_peace', 'tag',      'peace',                2),
    ('wanting_to_serve',  'category', 'integral-mission',     2),
    ('wanting_to_serve',  'category', 'anti-trafficking',     2),
    ('grateful',          'category', 'creation-care',        2),
    ('seeking_guidance',  'tag',      'choices',              3),
    ('lonely',            'tag',      'community',            2)
  ) as r(feeling, kind, target, weight)
  join cedar.feelings f on f.key = r.feeling
on conflict (id) do nothing;

-- ---- settings (public = readable by visitors) ----
insert into cedar.app_settings (key, value, description, is_public) values
  ('org.name',            '{"zh-Hant":"施達基金會","en":"CEDAR Fund"}', 'Organisation display name', true),
  ('org.website',         '"https://www.cedarfund.org/"',               'Organisation website', true),
  ('org.mission',         '{"zh-Hant":"施達基金會是一間基督教救援及發展機構，實踐整全使命。","en":"CEDAR Fund is a Christian relief and development organisation practising integral mission."}',
                          'Short mission statement shown on About (edit as needed; sourced from the CEDAR devotion site footer)', true),
  ('app.name',            '"CEDAR Moments"',                             'Working product name', true),
  ('content.attribution_notice', '{"zh-Hant":"靈修文章版權屬施達基金會","en":"Devotional articles are copyright CEDAR Fund (施達基金會)"}',
                          'Attribution wording CEDAR asks republishers to use', true),
  ('donation.prompt',     '{"enabled":true,"min_completions_before_first":3,"min_days_between":14,"max_per_month":2,"dismiss_cooldown_days":60}',
                          'Frequency caps for the post-session donation invitation', true),
  ('analytics.retention_days', '365',                                    'Raw analytics events older than this may be pruned', false),
  ('features.background_music', 'false',                                'Enable optional background music (requires rights-cleared audio)', true)
on conflict (key) do nothing;

-- ---- donation link (CEDAR's public donation page; editable in /admin) ----
insert into cedar.donation_links (id, key, kind, label, description, url, sort_order) values
  (md5('cedar:donation:donate_page')::uuid, 'donate_page', 'general',
   '{"zh-Hant":"支持施達的工作","en":"Support CEDAR''s work"}',
   '{"en":"Opens CEDAR Fund''s donation page in a new tab."}',
   'https://www.cedarfund.org/en/homepage/donate/', 10)
on conflict (key) do nothing;
