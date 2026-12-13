# OMS Compass — home-screen app

Offline web app version of OMS Compass. This repo is the canonical copy; the "OMS Compass" artifact mirrors it. Changes: see CHANGELOG.md.

Clinical information stays in memory and is lost on reload. Saved on the device (v3.26.0): settings, the recent-module list, the staff-view switch, a typed office address, and the SOS event log until it is cleared. v3.23.0 added audit corrections and a draft gate for source-unverified content; its consultation workspace was removed in v3.23.1.

See [IMPLEMENTATION-REVIEW.md](IMPLEMENTATION-REVIEW.md) for corrections, feature preservation, source limits and remaining clinical review (the every-node audit ledger is kept privately). Software checks do not establish clinical validity.

## Files
- `index.html` — the app
- `manifest.webmanifest` — name, icon, full-screen mode
- `sw.js` — offline cache
- `CHANGELOG.md` — dated change log
- `handouts/v2.js` — v2 patient-journey codes, link rules, composition and draft content (shared by app and patient page)
- `handouts/index.html` — standalone patient page: post-op instructions and FAQs; text mirrors the Compass Patient tab (a test checks they match)
- `handouts/qr/` — front-desk QR sheets (PDF, Dr. Young and Bayside; English, Spanish, Kriolu and 中文, two pages each). Regenerate after adding or renaming topics: `python3 handouts/qr/make_qr_sheets.py`
- `*.png` — app icons
- `tests/run.cjs` — automated checks (software behavior, not clinical validation). Run: `npm i -D playwright && npx playwright install chromium && node tests/run.cjs`
- `tests/graph.cjs` — all graph paths/Unknown stops, audit regressions, draft gate and v3.22.0 feature-preservation checks (no dependencies)

## Publish (GitHub Pages, free)
1. Sign in at github.com and create a repo named `oms-compass`.
2. Choose **Add file → Upload files** and drop in every file from this folder.
3. Open **Settings → Pages**. Set Source to `main` branch, root folder. Save.
4. Wait 1–2 minutes. The site appears at `https://<username>.github.io/oms-compass/`.

Note: a public repo makes the site public. It contains no patient data.

## Install on iPhone
1. Open the site in **Safari**.
2. Tap **Share → Add to Home Screen → Add**.
3. Open it once while online so it caches for offline use.

## Update later
1. Replace `index.html` with the new version.
2. In `sw.js`, change `VERSION` (e.g., `compass-2026-11-01a`).
3. Upload both. Phones refresh on the next open while online.

## Validation

Run `node tests/preflight.cjs` for a single-command preflight check (version sync across `index.html`, `sw.js`, and `CHANGELOG.md`, Service Worker asset checks, plus all five dependency-free suites). Contributor and AI safety rules live in `AGENTS.md`.
See `RECONCILIATION-REVIEW.md` for scope, source checks and limitations.
The existing browser suite remains `node tests/run.cjs` (requires Playwright Chromium).
Pull requests also get advisory AI reviews (Gemini CLI via `.github/workflows/gemini-review.yml`; comment `@gemini-cli /review` to re-run). AI reviews are software feedback only.
Software tests do not establish clinical validity.

## v3.16.0 clinical workflow repair

See `CLINICAL-WORKFLOW-REVIEW.md` for the approved changes, primary sources and validation. Run `node tests/clinical-workflow.cjs` in addition to the existing suites. Set `COMPASS_REVIEW_OUTPUT` to an artifact directory to save the two mobile review screenshots during the browser suite. No patient data is included.

## v3.28.0 patient journey (v2, draft)

`handouts/v2.js` holds the v2 codes, link rules, `composeProtocol()` and the English draft content (procedures `ext3`, `imp`, `aox`; 7 modifier chips). The app's Patient tab composer (Author mode while in draft) and `handouts/index.html` both load it. Link format: `handouts/?site=bayside#v-ext3-r-sed.grf-en`; add `-d` for the draft preview. Only `?site=` or `?ph=` are allowed in the query string.

To go live after clinical review: set `last_reviewed` in each module, set `V2_LIVE = true` in `handouts/v2.js`, bump `VERSION` in `sw.js`, update the `V2_LIVE` guard check in `tests/v2.cjs`, and run it plus the browser suite. Until then, QR codes open the approved handouts.
