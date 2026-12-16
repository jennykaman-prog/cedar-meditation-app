# Content import

CEDAR Moments contains **real CEDAR devotional articles**, not generated text. This document records where they came
from, what was (and was not) done, and how to add more without changing code.

## What was imported (MVP library: 8 articles)

Source: <https://www.cedarfund.org/devotion> (施予達仁), captured on **2026-11-20**.

CEDAR's real structure (not assumed): **4 categories** and **8 series** (27 articles seen in the series pages).

| Category (CEDAR) | Slug | Series |
|---|---|---|
| 整全使命 | `integral-mission` | 「整全教會」 (+ `devotion-im-context`, not opened) |
| 和平與復和 | `peace-reconciliation` | 「公義與和平」, 「羣體合一」 |
| 關愛創造 | `creation-care` | 「氣候公義」, 「管家職份」(一)(二) |
| 反人口販賣 | `anti-trafficking` | 「尊嚴的維護」, 「結構性罪惡」 |

(The 「公義與和平」 series appears on all four category pages on the site; it is filed here under 和平與復和 by its title. Editors can add more categories to an article in /admin.)

Imported (all `zh-Hant`, original text, author credit, Scripture, reflection questions, weekly practice where present, source URL, publication date):

| Slug (`/m/…`) | Title | Author | Category |
|---|---|---|---|
| `devotion-peace-justice-2` | 公義和平安彼此相親 | 陳念聰醫生 | 和平與復和 |
| `devotion-peace-justice-4` | 轉化衝突 | 陳念聰醫生 | 和平與復和 |
| `devotion-peace-community-1` | 欣賞差異的羣體 | 黃國維博士 | 和平與復和 |
| `devotion-cc-justice-1` | 大地向人類反撲 | 趙汝圖傳道 | 關愛創造 |
| `devotion-cc-stewards1-1` | 一個人不能事奉兩個主 | 盧智榮傳道 | 關愛創造 |
| `devotion-aht-structuralsin-1` | 不再是奴隸 | 葉漢浩博士 | 反人口販賣 |
| `devotion-aht-dignity-1` | 人口販賣與貧窮 | 梁榮光牧師 | 反人口販賣 |
| `devotion-im-church-1` | 整全教會 | 莫陳詠恩 | 整全使命 |

Raw capture: `content/source/cedar-devotions-raw.json` · importer format: `content/import/cedar-devotions.json`
(both committed, so the library is reproducible).

## How the text was obtained (and a limit to know about)

* Automated HTTP fetches of `cedarfund.org` returned **HTTP 403**. We did **not** attempt to bypass that.
* The pages open normally in a regular browser, so the text was read **in Chrome as an ordinary visitor** (one request at a time,
  ≥1.2 s apart, 8 articles, no bulk crawl) using `scripts/browser-capture.js`, and then structured by `scripts/transform-capture.ts`.
* **Verbatim**: titles, paragraphs, Scripture text, questions and credits are copied exactly; the transform only maps sections
  (經文選讀→scripture, 信息分享→body, 思想問題→questions, 本週實踐→practice, 作者→author/bio).
* **Editorial metadata that is ours, not CEDAR's**: category assignment by series, and the thematic tags (e.g. `peace`, `choices`).
  They drive related passages and mood rules. CEDAR editors should review them in /admin → Categories & tags.
* Not imported: the other 19 articles, anything outside `/devotion*`, images, the older 施予達仁 app articles.
* Search-engine results also showed other pages (`/devotion-how`, `/lent2025`, `/2021-02-26-app-article/`, …) which were **not** opened or imported.

## Permission

The devotion pages state: 「歡迎轉載此平台的靈修文章，轉載時請說明「靈修文章版權屬施達基金會」」 (republication welcome with that attribution).
Every article is therefore stored with `permission_status = text_only`, `attribution = 靈修文章版權屬施達基金會 · 原文：<url>` and a note
recording the basis. **Audio adaptation is NOT covered** by that notice: audio cannot be approved until an administrator sets
`text_and_audio` (enforced by a database trigger). **A CEDAR administrator should confirm the text permission before launch.**

## Adding more articles (no code changes)

### A. Admin UI (recommended)
/admin → **Import**: upload a CSV or JSON, click **Preview & validate** (nothing is written), then **Import**.

### B. Command line
```bash
npm run content:import -- --file content/import/cedar-devotions.json --dry-run   # validate + show what would happen
npm run content:import -- --file content/import/cedar-devotions.json             # apply
npm run content:import -- --file more.csv --format csv [--force]
```
Needs `DATABASE_URL` (see `.env.example`). It only calls `cedar.import_meditation()`.

### C. A person captures more CEDAR articles
1. Open cedarfund.org in Chrome, paste `scripts/browser-capture.js` into the console, run `await captureCedar(['/devotion-cc-justice-2', …])`.
2. Save the download as `content/source/cedar-devotions-raw.json`, then `npm run content:transform` and import as above.
   (Update `CATEGORY_BY_SERIES_PREFIX`, `SERIES_TAG`, `THEME_TAGS` in `scripts/transform-capture.ts` for new series.)

## Idempotency rules

Matching key = **(`source_system`, `source_id`)**; if `source_id` is missing it is derived from the last segment of `source_url`.

| Situation | Result |
|---|---|
| New key | created (draft unless `status=published` **and** permission confirmed) |
| Same key, identical content | `unchanged` (no write) |
| Same key, source text changed | `updated` (a revision snapshot of the old text is kept) |
| Passage edited in /admin since the last import | `skipped_edited` unless `--force`/“force” |
| Same key, new `language` | added as a translation of the same meditation |
| Unknown category/tag | created, with a warning (rename in /admin) |
| `status=published` without text permission | rejected |

Status/permission on an *existing* article are only changed with `--force`, so a re-import never silently unpublishes or republishes.

## CSV columns
`source_system, source_id, source_url, language, title, subtitle, summary, body, author, author_bio, categories, tags,
scripture_references, reflection_questions, practice, original_published_at, attribution, permission_status, permission_note, status`.
List columns use `|`. UTF-8 (BOM ok). Paragraph breaks in `body` are blank lines; `## ` starts a heading. A template is available in the Import page.
Excel (.xlsx) import is a planned extension: add a parser that produces the same records and pass them to `validateArticles()` (`src/lib/import/`).

## If the source cannot be read
Never invent articles. Provide CSV/JSON or enter them manually in /admin. `is_dev_fixture` exists to flag any placeholder
text; the MVP ships **no** fixtures. Without a Supabase project the app serves the bundled snapshot above (static mode).
