# OMS Compass — home-screen app

Offline web app version of OMS Compass. This repo is the canonical copy; the "OMS Compass" artifact mirrors it. Changes: see CHANGELOG.md.

Clinical information stays in memory and is lost on reload or **New patient**. Saved on the device (v3.40.0): settings (practice mode, high contrast, practice site, on-call switch), the recent-module list, the staff-view switch, the office phone and address, the SOS event log until it is cleared, and office records: drill logbook, crash-cart list and checks, SOS protocol review dates and clinical review queue decisions. No patient data, no tracking, no third-party requests; the full list is in AGENTS.md. v3.23.0 added audit corrections and a draft gate for source-unverified content; its consultation workspace was removed in v3.23.1.

See [docs/reviews/IMPLEMENTATION-REVIEW.md](docs/reviews/IMPLEMENTATION-REVIEW.md) for corrections, feature preservation, source limits and remaining clinical review (the every-node audit ledger is kept privately). Software checks do not establish clinical validity.

## Files
- `index.html` — the app
- `manifest.webmanifest` — name, icon, full-screen mode
- `sw.js` — offline cache
- `CHANGELOG.md` — dated change log
- `handouts/v2.js` — v2 patient-journey codes, link rules, composition and draft content (shared by app and patient page)
- `handouts/data.js` — the one copy of patient handout text (post-op instructions, FAQs, option grids) in four languages, used by the app's Patient tab and the patient page. Edit patient text here only.
- `handouts/index.html` — standalone patient page: post-op instructions and FAQs, from `handouts/data.js`
- `handouts/qr/` — front-desk QR sheets (PDF, Dr. Young and Bayside; English, Spanish, Kriolu and 中文, two pages each). Regenerate after adding or renaming topics: `python3 handouts/qr/make_qr_sheets.py`
- `*.png` — app icons
- `tests/run.cjs` — automated checks (software behavior, not clinical validation). Run: `npm i -D playwright && npx playwright install chromium && node tests/run.cjs`
- `tests/graph.cjs` — all graph paths/Unknown stops, audit regressions, draft gate and v3.22.0 feature-preservation checks (no dependencies)

## Publish
GitHub Pages serves `main` from the repo root at https://gnuoyevets.github.io/oms-compass/. Every change goes through a pull request; see AGENTS.md §3 for version sync and pre-flight. A public repo makes the site public; it contains no patient data.

## Install on iPhone
1. Open the site in **Safari**.
2. Tap **Share → Add to Home Screen → Add**.
3. Open it once while online so it caches for offline use.

## Validation

Run `node tests/preflight.cjs` for a single-command preflight check (version sync across `index.html`, `sw.js`, and `CHANGELOG.md`, Service Worker asset checks, plus all five dependency-free suites). Contributor and AI safety rules live in `AGENTS.md`.
See `docs/reviews/RECONCILIATION-REVIEW.md` for scope, source checks and limitations.
The existing browser suite remains `node tests/run.cjs` (requires Playwright Chromium).
Pull requests also get advisory AI reviews (Gemini CLI via `.github/workflows/gemini-review.yml`; comment `@gemini-cli /review` to re-run). AI reviews are software feedback only.
Software tests do not establish clinical validity.

## v3.16.0 clinical workflow repair

See `docs/reviews/CLINICAL-WORKFLOW-REVIEW.md` for the approved changes, primary sources and validation. Run `node tests/clinical-workflow.cjs` in addition to the existing suites. Set `COMPASS_REVIEW_OUTPUT` to an artifact directory to save the two mobile review screenshots during the browser suite. No patient data is included.

## v3.28.0 patient journey (v2, draft)

`handouts/v2.js` holds the v2 codes, link rules, `composeProtocol()` and the English draft content (procedures `ext3`, `imp`, `aox`; 7 modifier chips). The app's Patient tab composer (Author mode while in draft) and `handouts/index.html` both load it. Link format: `handouts/?site=bayside#v-ext3-r-sed.grf-en`; add `-d` for the draft preview. Only `?site=` or `?ph=` are allowed in the query string.

To go live after clinical review: set `last_reviewed` in each module, set `V2_LIVE = true` in `handouts/v2.js`, bump `VERSION` in `sw.js`, update the `V2_LIVE` guard check in `tests/v2.cjs`, and run it plus the browser suite. Until then, QR codes open the approved handouts.
