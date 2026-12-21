# CEDAR Moments

A calm, mobile-first **Christian meditation PWA** for [CEDAR Fund (施達基金會)](https://www.cedarfund.org/), built on **real CEDAR devotional articles**
(Traditional Chinese, with author credits, Scripture, reflection questions and source links). Installable on iOS and Android. Working product name; name, colours,
donation links and organisation details are configuration, not code.

> Designed to be handed over: all data lives in one Postgres schema (`cedar`), media is referenced by bucket+key, and every environment value is an env var.
> See [ORGANIZATION_HANDOFF.md](ORGANIZATION_HANDOFF.md) and [MIGRATION_RUNBOOK.md](MIGRATION_RUNBOOK.md).

## Quick start (no accounts required)
```bash
npm install
npm run dev              # http://localhost:3000, serves the 8 imported articles (static mode)
```
With no Supabase configured the app runs on the bundled snapshot (guest features: read, search, For Me, favourites on-device, share, PWA). To enable accounts, admin, analytics and audio, set the Supabase variables (see [DEPLOYMENT.md](DEPLOYMENT.md)).

## What works (verified)
| Area | State |
|---|---|
| Real content | 8 CEDAR articles across all 4 CEDAR categories, original Chinese preserved, attribution + source URL on each |
| Reader | serif Traditional Chinese typography, font size, light/dark, Read/Listen switch, Scripture, questions, weekly practice, favourites, share (Web Share / copy / WhatsApp / email), progress + resume, related passages |
| Discovery | Home, Explore (search title/text/Scripture, category, length, language, audio, sort), For Me (rules-based mood matching; honest "no match") |
| Audio | player, mini-player, Media Session, listening-time accounting, upload/approve workflow, "Audio coming soon" when none |
| Accounts | register/login/reset, profile, preferences, favourites/progress sync, data export, account deletion (RLS-protected) |
| Admin | content CRUD, translations, preview, publish/unpublish, taxonomy, CSV/JSON import with preview, featured meditation, mood rules, donation links, impact stories (admin-verified), settings, roles, audit log |
| Analytics | database-backed dashboard (KPIs, charts, filters, per-article metrics, CSV export), documented definitions |
| Donations | configurable external links, capped & dismissible post-session invitation, "Your Support in Action" |
| PWA | manifest, generated icons, service worker, offline fallback, iOS/Android install guidance |
| Portability | migrations, backup/restore, auth migration tooling, schema fingerprint, setup bundle, rehearsal tests |

Test status at the last run: **149 unit/DB tests** (migrations, RLS, privilege escalation, import idempotency, search, recommendations, analytics definitions, portability rehearsal, auth-migration logic) and **42 Playwright E2E tests** (desktop Chrome + Pixel 7 emulation, offline, PWA, share, a11y-relevant touch targets, API safety). Run `npm test` and `npm run test:e2e`.

## Limitations (please read)
* **Applied to the shared Supabase project** (checked 2026-12-21): the `cedar` schema and tables, the exposed-schema setting, the `cedar-audio`/`cedar-media` buckets, the 8 imported articles (now published) and a first admin are in place. Account registration has been used against it. Admin editing, audio upload/approval and analytics have **not** yet been exercised against the real project: that logic was verified on an in-process Postgres (PGlite) with emulated Supabase roles/JWT claims. The scoped procedure for a fresh project is in [DEPLOYMENT.md §B](DEPLOYMENT.md).
* No narration is published yet (a local draft generator exists: `npm run narration`, see [AUDIO_SETUP.md](AUDIO_SETUP.md)); **audio/lock-screen playback is untested on real devices** ([AUDIO_SETUP.md](AUDIO_SETUP.md)). iOS PWA behaviour is likewise untested on hardware.
* Permission: text republication relies on CEDAR's site notice; CEDAR must confirm it. Audio adaptation is **not** covered.
* Only 8 of the 27 articles seen on the site were imported (by design). The site blocks automated fetches (HTTP 403); text was captured in a browser ([CONTENT_IMPORT.md](CONTENT_IMPORT.md)).
* Auth migration cannot move passwords/sessions. In a shared project, `auth.users` is shared with other apps (see [SECURITY.md](SECURITY.md)).
* English UI exists; **no English translations of the articles** exist (never auto-translated). Cantonese narration: none yet.
* Privacy notice is an editable **draft** needing legal review. Accessibility targets WCAG 2.2 AA but has had no formal audit/screen-reader session.
* Excel (.xlsx) import is designed-for but not implemented (CSV/JSON are).

## Commands
| | |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm test` · `npm run typecheck` · `npm run test:e2e` | tests |
| `npm run migration:check` | lint all SQL: confined to `cedar`; (live checks if `DATABASE_URL` set) |
| `npm run db:status` / `db:migrate [-- --apply]` / `db:seed` | CEDAR's own migration runner (dry-run by default) |
| `npm run db:bundle` | single pasteable SQL setup file |
| `npm run db:backup` / `db:restore` / `db:verify` / `db:fingerprint` | export/restore/verify **only the cedar schema** |
| `npm run content:import -- --file …` | idempotent article import (CSV/JSON, `--dry-run`) |
| `npm run admin:grant -- --email … --role admin` | secure admin bootstrap |
| `npm run auth:export` / `auth:import` | Supabase Auth migration helpers |

## Documentation
[ARCHITECTURE](ARCHITECTURE.md) · [DATABASE_SCHEMA](DATABASE_SCHEMA.md) · [CONTENT_IMPORT](CONTENT_IMPORT.md) · [ANALYTICS](ANALYTICS.md) · [AUDIO_SETUP](AUDIO_SETUP.md) ·
[DEPLOYMENT](DEPLOYMENT.md) · [SECURITY](SECURITY.md) · [ORGANIZATION_HANDOFF](ORGANIZATION_HANDOFF.md) · [MIGRATION_RUNBOOK](MIGRATION_RUNBOOK.md)

## Safety rules for the shared Supabase project
Every operator command is scoped to `cedar.*`. Never run `supabase db reset`, a whole-project dump, or `DROP SCHEMA` on the shared project; do not change global auth settings. The migration lint and tests enforce this for CEDAR's own SQL.
