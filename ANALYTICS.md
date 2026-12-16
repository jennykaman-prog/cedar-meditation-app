# Analytics

First-party, database-backed, portable. No third-party analytics scripts, no advertising SDKs, nothing shared with ad platforms.

## What is collected (`cedar.content_events`)
| Column | Meaning |
|---|---|
| `event_type` | one of the types below (database `CHECK`; unknown types are rejected, e.g. there is **no** mood/feeling event) |
| `visitor_id` | random UUID stored in the visitor's browser; **not** linked to an account, name or email |
| `session_id` | random UUID per browser tab session |
| `meditation_id`, `language`, `mode` (`read`/`listen`) | what was used |
| `duration_seconds` | engaged/played seconds (0–900 per event) |
| `is_authenticated` | boolean only |
| `properties` | allow-listed: `channel` (share), `link`/`placement` (donation) |
| `occurred_at` | server-validated time |

Honoured automatically: `DNT: 1`, Global Privacy Control, and the in-app toggle (Account → "Share anonymous usage statistics"). Admin previews are excluded.

## Event definitions
| Event | Fired when |
|---|---|
| `app_open` | first page of a browser session |
| `view` | a passage page is opened |
| `engaged_read` | batch of **active reading** seconds (page visible **and** user interaction within the last 30 s; **not** while audio plays; flushed every 30 s/hide) |
| `audio_play` | playback starts for a passage |
| `audio_listen` | batch of **media seconds actually played** (pauses, buffering, and seek jumps are excluded: only `timeupdate` deltas of 0–2.5 s while not paused/seeking count) |
| `read_complete` | scrolled ≥92% **and** engaged ≥ max(15 s, 25% of the estimated reading time) |
| `audio_complete` | played to the end or ≥95% |
| `favorite_add`, `share` | user actions (`share.channel`: native/copy/whatsapp/email) |
| `donation_prompt_shown/dismissed`, `donation_click` | prompt lifecycle and **link clicks**. **A click is not a confirmed donation.** |

## Metrics (SQL functions, admin only: `cedar.analytics_*`)
* **Active visitors**: distinct `visitor_id` with any event in range. **New visitors**: first-ever event falls in range. **Return visitors**: active on ≥2 Hong Kong days in range.
* **New accounts**: `user_profiles` created in range (not affected by filters).
* **Meditation sessions**: distinct (session, passage) with a `view`. **Views / unique viewers**: count / distinct visitors of `view`.
* **Avg engaged reading** = Σ`engaged_read` seconds ÷ distinct (session, passage) with engaged reading. **Avg listening** likewise for `audio_listen`.
* **Completion rate (per article)** = sessions with `read_complete` or `audio_complete` ÷ sessions with `view` (capped at 1).
* Days are **Hong Kong calendar days** (UTC+8). Filters: last 7/30/90 days, custom range, category, language, reading vs listening (`mode`).

Limitations (be honest when reading the numbers): visitor ids reset if the browser clears storage or the person uses another device; blockers can drop events; `engaged_read` is an estimate of attention, not proof of reading; shared devices look like one visitor.

## Dashboard & exports
/admin shows KPIs, daily views/unique viewers, reading-vs-listening minutes, views by category and a per-article table
(title, views, unique viewers, avg reading, avg listening, completion rate, favourites, shares). **Export daily CSV / per-article CSV** from the same page
(aggregates only, formula-injection-safe, UTF-8 BOM for Excel). Raw events can be exported with `npm run db:backup -- --include-analytics`.

## Retention
`app_settings.analytics.retention_days` (default 365, private). Prune with `select cedar.prune_events(interval '365 days');` (refuses < 30 days). Schedule it with Supabase `pg_cron` (free) or run it from the operator machine.

## Portability
Events are plain rows in the `cedar` schema: restored by `db:restore --include-analytics`. The aggregate CSVs import anywhere. Event/metric definitions above are the contract; if CEDAR adds a new event type, add it to the `CHECK` (new migration), `src/lib/analytics/ingest.ts`, and this file.

## Not collected
Mood/feeling selections, names, emails, IP addresses (rate limiting uses the IP in memory only), precise location, device fingerprints.
