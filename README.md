# OMS Compass — home-screen app

Offline-first, zero-backend web app for Oral & Maxillofacial Surgery (OMS) chairside decision support, emergency protocols, and patient handouts. This repo is the canonical copy; hosted on GitHub Pages at https://gnuoyevets.github.io/oms-compass/. Changes: see [CHANGELOG.md](CHANGELOG.md).

Clinical information stays in memory and is lost on reload or **New patient**. Saved on the device (settings and office readiness only — zero patient data, zero tracking, zero third-party requests): practice mode, high-contrast display, practice site, on-call switch, recent module IDs, staff view / SOS-only view, Home office-setup toggle, office phone/address, practice name/logo, drill team roles, EMS entry note, team certifications, planned evaluation date, equipment checklist, anonymous SOS event log, anonymous drill logbook/debriefs, crash-cart list/vial strengths/checks, per-SOS-card review dates, and clinical review queue decisions. See [AGENTS.md](AGENTS.md) for the complete storage allowlist and contributor safety rules.

**Review status (`v3.80.1`):** Primary-source audits (Batches 1–22) are recorded for **50/50** decision modules, **20/20** SOS emergency cards (+ 12 pediatric algorithms), **36/36** clinical finding cards, and **25/25** Reference cards (0 open items in the built-in review queue). Software checks do not establish clinical validity; no independent external clinician peer review is recorded yet. Historical audit notes live in [docs/reviews/](docs/reviews/).

## Files
- `index.html` — Clinician PWA (`Decide`, `SOS`, `Calc`, `Ref`, `Patient`, `Assessment`, `Intraop`, SOAP note)
- `styles.css` — Shared clinician app stylesheet (extracted from `index.html`, precached by `sw.js`)
- `handouts/v2.js` — v2 patient-journey codes, zero-PHI link rules, composition, and approved English content (shared by app and patient page)
- `handouts/data.js` — Single copy of legacy patient handout text (post-op instructions, FAQs, option grids) in four languages (`en`, `es`, `kea`, `zh-Hant-TW`), loaded by both `index.html` and `handouts/index.html`. Edit patient text here only.
- `handouts/index.html` — Standalone patient page: post-op instructions, FAQs, option grids, and v2 journeys
- `handouts/qr/` — Front-desk QR sheets (PDF, Dr. Young and Bayside; English, Spanish, Kriolu, and 繁體中文). Regenerate after adding or renaming topics: `python3 handouts/qr/make_qr_sheets.py`
- `diagrams.js` — “Show me” clinical diagrams opened from SOS cards and modules
- `preop-scan.js` — On-device deterministic parser for scanned/pasted Pre-op med lists & histories (10 organ systems, multi-tab EHR stacking, Hybrid `OMS-SCAN` + `---RAW---` Apple Intelligence/OCR recall, zero-PHI relative lab recency, ~20 explicit-only sub-question presets, strictly unit-checked critical vitals/labs, and 18-identifier HIPAA Safe Harbor scrubber; memory only, zero backend, zero storage)
- `shortcuts/` — Native `AEA1`-signed iOS Shortcuts (`Compass-Scan.shortcut`, `Compass-Scan-Instant.shortcut`, and `Compass-Scan-PWA.shortcut` for pinned Home Screen PWAs without Safari launch)
- `sw.js` — Offline Service Worker (`13` core precached files; bounded 2.5s network-first with cache fallback for HTML/JS/CSS; cache-first for icons/manifest; zero third-party requests)
- `manifest.webmanifest` & `*.png` — PWA manifest and app icons
- `AGENTS.md` — Non-negotiable clinical safety, zero-PHI, version-sync, and PR rules for AI partners and contributors
- `CHANGELOG.md` — Dated change log (newest first)
- `tests/` — Preflight (`tests/preflight.cjs`), deterministic unit/graph/reconciliation/v2/search suites, core iPhone 13 browser suite (`tests/run.cjs`), auto-sharded acceptance runner (`tests/run-acceptance-shard.cjs`), and feature acceptance suites (`tests/acceptance-*.cjs`)

## Publish
GitHub Pages serves `main` from the repo root at https://gnuoyevets.github.io/oms-compass/. Every change goes through a pull request; see [AGENTS.md](AGENTS.md) §3 for version sync and pre-flight. A public repo makes the site public; it contains no patient data.

## Install on iPhone
1. Open the site in **Safari**.
2. Tap **Share → Add to Home Screen → Add**.
3. Open it once while online so `sw.js` caches all 13 core files for offline use.

## Validation

Run `node tests/preflight.cjs` for a single-command zero-dependency check (version sync across `index.html`, `handouts/index.html`, `sw.js`, and `CHANGELOG.md`, Service Worker precache sync, plus all five dependency-free suites).

GitHub Actions (`.github/workflows/tests.yml`) runs **in parallel** on every PR and push to `main`:
- `preflight` — `node tests/preflight.cjs` + `node tests/acceptance-ci-sharding.cjs`
- `browser-core` — `node tests/run.cjs` (Playwright iPhone 13 emulation)
- `acceptance` (shards `1/2` & `2/2`) — `node tests/run-acceptance-shard.cjs`, which auto-discovers every `tests/acceptance-*.cjs` file
- `tests` — Aggregate gate check requiring all parallel jobs to pass

Pull requests also receive advisory AI reviews (Gemini CLI via `.github/workflows/gemini-review.yml`; comment `@gemini-cli /review` to re-run). AI reviews and software tests are engineering checks only and do not establish clinical validity.

## Patient Journey (v2 — English live since v3.43.0)

`handouts/v2.js` holds the v2 codes, strict zero-PHI link rules, `composeProtocol()`, and English content (procedures `ext3`, `imp`, `aox`; 7 modifier chips + `nd`). Link format: `handouts/?site=bayside#v-ext3-r-sed.grf-en`; add `-d` for draft previews. Only `?site=` or `?ph=` are allowed in the query string.

English v2 has been live since `v3.43.0` (approved by Dr. Young Dec 13, 2026). English QR codes open v2; `es`, `kea`, and `zh` continue opening the approved legacy handouts (preserving the medication-precaution QR hold) until their v2 translations are written and reviewed.
