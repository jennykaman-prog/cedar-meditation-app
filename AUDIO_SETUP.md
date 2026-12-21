# Audio setup

**Status: no audio is published.** The MVP ships the complete player, upload and approval workflow, but no narration exists yet, so every passage honestly shows
**「音頻即將推出 / Audio coming soon」** while the text stays fully readable. Browser speech synthesis is **never** used as a substitute for production narration.

## Principles
* Prefer **human-recorded** narration (Hong Kong Cantonese `zh-HK`, English `en`). Synthetic voices are allowed only if CEDAR approves a vendor and they are labelled (`voice_kind = synthetic`).
* Generate/record **once**, store, reuse. The app never calls a paid TTS API at read time.
* Audio adaptation needs **explicit permission** (`permission_status = text_and_audio`); the database refuses to approve audio otherwise.
* Background music must be **rights-cleared**. Use a **pre-mixed** voice+music file (flag `has_background_music`); the reader then offers a "with soft background music" toggle if both variants exist. Mixing in the browser is not used, because locked-screen playback of two simultaneous sources is unreliable on iPhone.

## Workflow (editors)
1. /admin → Meditations → open the passage → set **Permission = text_and_audio** (CEDAR administrator confirms the audio rights).
2. **Audio narration** panel → choose the file (mp3/m4a, ≤ 50 MB on the Free plan), language (`zh-HK`), narrator credit, rights note → **Upload**. It goes straight to Storage with a one-time signed URL and is saved as **pending**.
3. Listen to it in the panel, then **Approve** (or Reject). Only approved audio is visible to readers (RLS) and counted as "has audio" in Explore.
4. Storage keys look like `cedar-audio/meditations/<meditation-id>/<lang>/<uuid>.mp3` (unguessable). The DB stores bucket + key only; see MIGRATION_RUNBOOK.md §6 to copy them to another project.

Recommended encoding: mono, 64–96 kbps mp3 or AAC (≈0.5–0.7 MB/min), −16 LUFS, no clipping. 8 five-minute articles ≈ 20–30 MB: well inside the 1 GB Free storage.

## Player features
Play/pause · seek slider · ±15 s · speed 0.75–2× · resume position (per device, synced to the account) · persistent **mini-player** while navigating ·
**Media Session API** metadata + lock-screen/notification controls where the browser supports them · accessible labels and keyboard use.

## What has NOT been verified
Lock-screen/background playback, interruption handling (calls), and AirPods/Bluetooth controls **have not been tested on real iPhone or Android devices** in this repository, and are not claimed to work.
Checklist before announcing audio (use two real phones: iOS Safari + installed PWA, Android Chrome + installed PWA):
- [ ] Play, lock the screen: audio continues; lock-screen shows title/author and play/pause/±15.
- [ ] Switch apps and return; the mini-player and position are intact.
- [ ] Incoming call / alarm interrupts and resumes correctly.
- [ ] Seek and speed changes work; listening-time events show seconds *played*, not seeked-over.
- [ ] Pre-mixed music variant plays on the lock screen the same way.
- [ ] Airplane mode: streamed audio is **not** available offline (the service worker deliberately never caches audio; offline download is a future feature).

## Optional: generated narration later
If CEDAR approves a TTS vendor: store the key in server env (`TTS_PROVIDER`, `TTS_API_KEY`, `TTS_VOICE_ID` in `.env.local`; never in Vercel), generate each file **once**, listen and correct (Cantonese pronunciation of names/Scripture), upload through the same admin panel as `synthetic`, approve after human review.
`npm run narration -- --id <source_id> --draft` does the ElevenLabs step for **one** article per run and writes `audio-out/<id>.zh-HK.mp3` (gitignored). It skips passages without `text_and_audio` permission unless `--draft` is given, never overwrites an existing file without `--force`, and never uploads or approves anything. The web app itself still never calls a TTS API.

## Free-tier limits
50 MB per object, 1 GB storage, 5 GB/month egress (≈ 7,000 five-minute plays at 0.7 MB). If audio becomes popular, serve through a CDN (`NEXT_PUBLIC_MEDIA_BASE_URL`) or move to CEDAR's paid plan.
