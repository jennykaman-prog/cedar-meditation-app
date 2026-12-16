# Architecture

## Principles
1. **Portable by construction**: one `cedar` schema, logical storage keys, configuration only through environment variables and `app_settings`.
2. **Works before anything is provisioned**: with no Supabase configured the app serves the bundled snapshot of the real articles ("static mode").
3. **Server-side authority**: authorisation is checked in server components/actions *and* by RLS. The service-role key never reaches a browser.
4. **Honest features**: audio shows "coming soon" until approved narration exists; recommendations return nothing rather than guess; donations are clicks, not confirmed gifts.

## Stack
Next.js 16 (App Router, Turbopack) · TypeScript · React 19 · Tailwind v4 + shadcn/ui · Lucide · Recharts · Supabase (Postgres, Auth, Storage) · Vitest · Playwright.
`next` 16 renamed *middleware* to **`proxy.ts`**; here it only guards `/admin` and `/account` and refreshes the auth cookie.

## Module map
```
src/lib/config/       env.ts  (the ONLY place that reads process.env; validates & defaults)
src/lib/supabase/     clients.ts (public anon, cookie-less) · server.ts (per-user, RLS) · service.ts (server-only, service role) · browser.ts
src/lib/content/      types · logic (pure: search/recs/daily/related) · static.ts · supabase.ts · index.ts (getContent() picks the repository)
src/lib/import/       zod schema · CSV parser · runImport() (transport-agnostic)
src/lib/analytics/    ingest.ts (server validation) · range.ts (HK-time ranges, CSV)
src/lib/client/       prefs · library (favourites/progress: local-first, synced when signed in) · analytics (browser)
src/lib/donations/    prompt.ts (frequency-cap policy)
src/lib/media/url.ts  resolveMediaUrl(bucket,key) for the active environment
src/lib/i18n/         messages (zh-Hant, en) · server/client helpers
src/components/       shell · meditation (reader, cards) · audio (provider, controls, mini-player) · donations · admin · auth
src/app/              public pages · /admin/* · /api/{events,cards,recommend,account/delete} · manifest, icons, robots, sitemap
db/cedar/             migrations · seed · operator SQL      scripts/   operator CLI (db, content, auth, admin)
```
Content access goes through the `ContentRepository` interface: static and Supabase implementations share the same pure logic (`logic.ts`), and a unit test keeps the static reference data identical to the SQL seed.

## Data flow
* **Reading (public)**: server component → `getContent()` → anon Supabase client (RLS = published only) → HTML. No login needed.
* **Favourites / progress**: written to `localStorage` first (guests), mirrored to `cedar.favorites/meditation_progress` when signed in; on sign-in local items are merged up. Sign-out clears the local copy.
* **Analytics**: browser `track()` → `POST /api/events` → validation/rate-limit → service-role insert into `content_events` (clients have no insert policy).
* **Recommendations**: `POST /api/recommend` (body, not URL) → `cedar.recommend_meditations()`; nothing stored.
* **Admin**: server component checks `is_admin/is_editor` → server actions write with the *user's* session (RLS enforces again); audio uses signed upload URLs straight to Storage (the 4.5 MB function body limit never applies).
* **Audio**: one global `<audio>` (continues across navigation) + Media Session API; listening time counts only played media seconds.

## Language
UI strings are localisable (`zh-Hant` default, `en`). Articles are **never auto-translated**; a translation is a separate `meditation_translations` row entered/approved by an editor. Audio is per language (`zh-HK` = Cantonese).

## Future AI-assisted recommendations
Rules are data (`recommendation_rules`). A later semantic layer can add embeddings (pgvector is available on Supabase) behind the same `recommend_meditations` contract, or as a second function that re-ranks the rule results. Nothing in the MVP needs an LLM.

## Key decisions
| Decision | Why |
|---|---|
| Own migration runner + ledger, not `supabase db push` | `db push` targets the shared project's global history; CEDAR's runner only touches `cedar.*`, lints SQL, and works on any Postgres/Supabase |
| `auth_user_id` without FK; CEDAR user id separate from auth id | CEDAR data restores without auth users present; only one column changes when auth ids change |
| `request.jwt.claims` instead of `auth.uid()` | removes the SQL dependency on the `auth` schema |
| No triggers/policies on `auth.*` or `storage.objects` | cannot disturb other applications in a shared project |
| Static mode | the app (and E2E tests) run with the real articles before any infrastructure exists |
| Visitor ids are browser-local random UUIDs | usage statistics without linking to people |
| `NEXT_PUBLIC_*` inlined at build | standard Next.js behaviour: changing the app URL / Supabase URL = redeploy |
