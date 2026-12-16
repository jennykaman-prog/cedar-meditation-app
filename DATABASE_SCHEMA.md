# Database schema (`cedar`)

All CEDAR objects live in the **`cedar` schema** (migrations in `db/cedar/migrations/`, seed in `db/cedar/seed/`).
Nothing is created in `public`, `auth` or `storage` (except two CEDAR-only storage buckets). Primary keys are UUIDs.
CEDAR keeps its **own migration ledger** (`cedar.schema_migrations`), so it never touches the shared project's `supabase_migrations` history.

## Dependencies on Supabase-managed objects
| Object | Used by | Notes |
|---|---|---|
| Roles `anon`, `authenticated`, `service_role` | grants + RLS (0007) | exist in every Supabase project |
| GUC `request.jwt.claims` | `cedar.auth_uid()`, `jwt_role()` | set by PostgREST; replaces `auth.uid()` so there is no SQL dependency on the `auth` schema |
| `storage.buckets` | 0008 (guarded: skipped if absent) | inserts only `cedar-audio`, `cedar-media` |
| `auth.users` | `cedar.purge_orphan_profiles()` only (dynamic SQL, service role, dry-run by default) | no foreign key, no trigger on `auth.*` |

## Tables
**Identity & access**
| Table | Purpose |
|---|---|
| `user_profiles` | `id` = stable CEDAR user id; `auth_user_id` = the single link to Supabase Auth (unique, **no FK**); display name, language, audio/reader settings, `saved_feeling_keys` (only if the user opts in) |
| `user_roles` | `admin` / `editor` per profile; written only via `cedar.grant_role/revoke_role` |
| `audit_log` | who changed what (meditations, audio, roles, settings, donation links, rules, impact stories) |

**Content**
| Table | Purpose |
|---|---|
| `meditations` | one passage; stable `slug` (public URL), `status`, source (`source_system`,`source_id`,`source_url`), attribution, **permission** (`unconfirmed/text_only/text_and_audio/denied`), reading minutes. Check: published ⇒ text permission |
| `meditation_translations` | one row per language: title, body, author, scripture refs/passage, questions, practice, status, `source_hash`, `edited_since_import`, generated `excerpt`. One `is_original` per meditation |
| `categories`, `tags` | taxonomy; `name` is jsonb `{lang: label}` |
| `meditation_category_links`, `meditation_tag_links` | many-to-many |
| `audio_assets` | **logical** `storage_bucket` + `object_key` (never URLs), language, voice kind, narrator, music flag, `status` (`pending/approved/rejected`). Approval requires `text_and_audio` (trigger) |
| `featured_content` | scheduled "today's meditation" |
| `feelings`, `recommendation_rules` | rules-based mood matching (category/tag/passage → weight) |
| `content_revisions` | snapshot of every translation before it is changed/deleted |
| `import_runs` | log of imports |
| `meditation_stats` | aggregate counters (views, favourites, shares) kept by triggers; safe to expose |

**User-owned** (owner = `user_profiles.id`): `favorites`, `meditation_progress`.
**Analytics**: `content_events` (see ANALYTICS.md). **Site**: `app_settings`, `donation_links`, `impact_stories`.

## Row Level Security (every table has RLS enabled)
| Who | Can |
|---|---|
| anonymous | read **published** meditations/translations/links/stats, **approved** audio, active categories/tags/feelings, active donation links, **public** settings, **verified+published** impact stories |
| signed-in user | the above + full CRUD on **own** favourites/progress, read/update **own** profile (column grant: cannot change `auth_user_id`), read own roles |
| editor | create/edit all content, taxonomy, rules, featured, impact stories (cannot verify), import |
| admin | everything above + settings, donation links, roles, analytics, audit log, delete |
| service role | bypasses RLS; used only server-side (analytics ingest, upload URLs, user lookup) |

Nobody (not even admins) can read another user's favourites or progress. Clients cannot insert analytics events (no policy). Users cannot assign roles.
All SECURITY DEFINER functions set `search_path = ''` and re-check authorisation; execute is revoked from `PUBLIC` and granted explicitly (0007).

## Key functions
`import_meditation(jsonb, dry_run, force)` idempotent import · `search_meditations` · `recommend_meditations` · `daily_meditation` ·
`ensure_profile` · `grant_role/revoke_role` · `export_my_data` / `delete_my_data` · `analytics_overview/timeseries/by_meditation/by_category` (admin only) ·
`prune_events` · `purge_orphan_profiles` / `remap_auth_user` (service only).

## Reproducing the schema
```bash
npm run db:migrate -- --apply     # or: npm run db:bundle  (single SQL file for the SQL editor)
npm run db:fingerprint            # hash of columns/constraints/indexes/functions/policies
```
Migrations are immutable once applied (checksums are verified); change the schema by adding `0009_*.sql`.

## Free-tier notes
500 MB database, 1 GB storage (50 MB/file), 5 GB egress. Content is tiny; `content_events` is the only growth table: use `prune_events()` (≥30 days) per `analytics.retention_days`.
PostgREST statement timeout on the API roles is short (≈8 s); analytics functions are aggregates over indexed columns and are fine at MVP scale.
