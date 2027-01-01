# OMS Compass — AI Partner & Contributor Guide (`AGENTS.md`)

OMS Compass is an offline-first, zero-backend clinical decision-support and patient-handout PWA for Oral & Maxillofacial Surgery (OMS), hosted on GitHub Pages at `https://gnuoyevets.github.io/oms-compass/`.

This file defines the non-negotiable rules every AI coding partner and contributor must follow.

---

## 1. Non-Negotiable Clinical Safety & Privacy Rules

1. **Software checks never establish clinical validity.** Never claim a change is clinically validated just because automated tests pass.
2. **Never invent or silently alter clinical content.** Doses, age/weight cutoffs, drug-hold windows, triage thresholds, and patient instructions must come from explicit clinician direction (`Dr. Steven Young, DDS`) and/or verified primary sources. Unverified content stays tagged `[verify]` or draft-gated.
3. **Never write "approved by Steven" on a PR or changelog entry ahead of time.** Mark draft PRs/changelogs as pending review until Steven explicitly approves them.
4. **Preserve safety invariants:**
   - `Unknown` never resolves to `Proceed` and never finalizes a clinical plan.
   - Urgent/emergency outcomes (`SOS`, threatened airway, 911 scripts) are never hidden behind the draft gate.
   - `Colleague` (guideline) mode is the first-use default; `Author` protocols remain explicitly labeled.
   - `V2_LIVE = true` in `handouts/v2.js` since Dec 13, 2026, when Steven approved the English v2 content for publication. Only English v2 is live; other languages keep opening the approved handouts (with the medication hold) until their v2 translations are written and Steven approves them. Any new or changed v2 content needs his review before it ships.
5. **Zero PHI & zero telemetry:**
   - Clinical encounter data stays in memory only and resets on reload or **New patient**.
   - Never persist patient facts to `localStorage`, `sessionStorage`, cookies, URLs, or QR codes. Only device settings (acknowledgment, practice mode, on-call switch, high-contrast display, chosen practice site, recent module IDs, staff view or SOS-only view, the switch that hides the Home office-setup line, office address/phone/fax, practice name and logo, drill team roles (name or role for airway, drugs, 911 and recorder, also saved with each drill), the EMS entry note, team certifications (name or role, certification type and expiry month, last office anesthesia evaluation and simulation-training months, and the planned evaluation date), the equipment checklist with check dates, anonymous SOS event log, anonymous drill logbook with optional debriefs (scenario, room, what each role did, critique and improvement plan, screened for patient details), huddle drill records (times, SOS card ID and text fingerprint, missed step numbers, a hash of the cart item's name and whether it was found; no names), the office-entered crash-cart list with expiry months, drug categories, a vial strength picked from the app's list (stored as a fixed ID, never typed) and check dates, the per-SOS-card protocol review dates with the reviewer's name or role, and the clinical review queue decisions: item ID, approve or edit request, date, reviewer name or role and a short edit note) may be stored locally.
   - Patient page links (`handouts/`) allow only `?site=` or `?ph=` in the query string and strictly coded hashes (`#...`).

---

## 2. Architecture & Zero-Build Discipline

- **Pure static web app:** Plain HTML, CSS, and JavaScript with **zero runtime npm dependencies** and **no build step**. GitHub Pages serves the repository root directly.
- **Key files:**
  - `index.html` — Clinician PWA (`Decide`, `SOS`, `Calc`, `Ref`, `Patient`, `Assessment`, `Intraop`, SOAP note).
  - `styles.css` — Shared clinician app stylesheet (extracted from `index.html`, precached by `sw.js`, fetched network-first with cache fallback).
  - `handouts/v2.js` — Shared deterministic v2 patient-journey engine, link parser, and English content (loaded by both `index.html` and `handouts/index.html`).
  - `handouts/data.js` — The one copy of patient handout text (post-op instructions, FAQs, option grids, red-flag rule, pictograms) in all four languages, loaded by both `index.html` and `handouts/index.html`. Edit patient text here only; pre-flight fails if either page keeps its own copy.
  - Medical consults (`CONSULT`, `consultModel()` in `index.html`) — verdict per finding and the printed fax pages. Clinical content: any rule change needs Steven's review. A missing answer must never give “No letter”. `tests/acceptance-consult.cjs` covers it.
  - Evaluation plan (`#evaluation`, `ev*()` in `index.html`) — the inspection packet's open items (`pktGaps()`) as short tasks that tick from office records. A new packet item needs a matching task. Never say an office is ready or compliant. Who needs a letter (`#letters`, `lt*()`) — the Assessment's `consultModel()` with its own link; it must give the same answers, and “No letter” is never shown as clearance. `tests/acceptance-eval-letters.cjs` covers both.
  - Huddle drill (`HD_KEY`, `hd*()` in `index.html`) — two-minute team practice that reprints the SOS cards' own steps. Never add clinical text to it, and never count it as a full drill. `tests/acceptance-huddle.cjs` covers it.
  - Call note (`CN`, `cn*()` in `index.html`) — copies the `calltri` answers, result and advice word for word, plus one-tap facts and a call-back calendar file. Memory only (`S.cn`); never add clinical wording, or call details to the calendar file. `tests/acceptance-callnote.cjs` covers it.
  - Call your attending (`CA`, `ca*()` in `index.html`) — when to call and a call script on the six `CA_MODS` cards, only with the Hospital on-call switch on. The script uses the card's own words. Memory only (`S.ca`). The call lines and the quoted trigger list (`CA_TRIG`) need Steven's review to change, and it must never say a call is not needed. `tests/acceptance-callattending.cjs` covers it.
  - Transfer & handoff (`HF_*`, `hf*()` in `index.html`) — ED/hospital transfer summary (copy + printable sheet on `HF_TR_ALL` / urgent `HF_TR_URG`), I-PASS shift handoff (Starmer 2012/2014) and 5 Cs consult presentation (Kessler 2012) when Hospital on-call is on (`HF_OC_MODS` + Home `#ocq`). Reuses card questions, results, plans and red-flag boxes verbatim; zero Name/DOB/MRN on I-PASS/5 Cs copies; memory only (`S.hf`). `tests/acceptance-handoff.cjs` covers it.
  - Short chart note (`quickNote()`, `S.fnames` in `index.html`) — the Assessment decision in the cards' own sentences, most restrictive first. Never leave out a finding, conflict, do-not step, open item or 911/ED/SOS line, and never add clinical wording. `S.fnames` holds only names from a finding's own `syn` list, in memory. In the typed line (`caseParse()`), never tick a name that was not really typed, and never drop typed text: what is not read goes to `S.unread` (memory only), is listed above the note, and the copied note carries only its count. `tests/acceptance-fast-note.cjs`, `tests/acceptance-typed-case.cjs`, `tests/acceptance-clinical-seven.cjs` (typed severe AS, unstable-heart cautions, bone-drug, cirrhosis, DOAC morning-dose and stent rules) and `tests/acceptance-clinical-gaps.cjs` (v3.92.0 follow-ups, including scanned severe AS) cover it.
  - `diagrams.js` — The “Show me” pictures (drawings, captions, words, source keys) opened from SOS cards and modules in `index.html`. Clinical content: any change needs Steven's review. `tests/acceptance-diagrams.cjs` pins the text and drawings.
  - `preop-scan.js` — On-device, zero-storage deterministic parser for scanned/pasted Pre-op med lists and histories (`Pre-op clearance`, `Assessment`, 1-tap Home scan, and `#scan` deep link for full-page iPhone Shortcut capture, covering 10 organ systems, multi-tab EHR stacking & Hybrid `OMS-SCAN`+`---RAW---` AI+OCR recall, zero-PHI relative lab recency, ~20 explicit-only deep sub-question presets, in-scanner context quick-chips & `v2` staging, family-history isolation, read-only Decision Preview, strictly unit-checked critical vitals/labs, backwards-compatible `CT2;` support, 18-identifier HIPAA Safe Harbor scrubber, and whitelist-only `facts` for the AI handoff (chart words leave only if on the `AI_DRUGS`/`AI_ALLERGY`/`AI_CONDITION` lists; check additions against surname lists), kept after Apply in memory as `S.scanAI` and never written to notes). Proposals only; never emits `No` for unseen risk steps. `tests/acceptance-preop-scan.cjs`, `tests/acceptance-preop-comprehensive.cjs`, `tests/acceptance-scan-capture.cjs`, `tests/acceptance-scan-fullpage.cjs`, `tests/acceptance-ondevice-siri-scan.cjs`, `tests/acceptance-multitab-deep-scan.cjs`, `tests/acceptance-clinical-distinctions-ai.cjs`, `tests/acceptance-scan-handoff.cjs`, `tests/acceptance-scan-layouts.cjs` (EHR table and column layouts, `facts.history`), `tests/acceptance-scan-misreads.cjs`, `tests/acceptance-scan-false-findings.cjs` (look-alike words, tests and differentials, AI-only items), `tests/acceptance-scan-ocr-accuracy.cjs` (the v3.89.0 exact line shapes) and `tests/acceptance-scan-same-as-before.cjs` (look-alikes that must read as they did in v3.88.0) cover it. Never let a new rule drop or untick a finding from part of a line: match the complete line, and add its look-alikes to that last file.
  - `handouts/index.html` — Standalone patient handout & FAQ page.
  - `handouts/qr/make_qr_sheets.py` — Regenerates front-desk PDF QR sheets (`handouts/qr/*.pdf`) whenever handout topics or languages change.
  - `sw.js` — Offline Service Worker. HTML pages and same-origin `.js`/`.css` files are **network-first with cache fallback** so code stays in lockstep during updates; icons and manifest are cache-first; no third-party requests.
  - `tests/preflight.cjs` — One-command local & CI verifier (version sync, Service Worker checks, plus all 5 dependency-free test suites).
  - `tests/run.cjs` — Playwright iPhone 13 browser suite (runs in GitHub Actions on every PR).
  - `tests/feature-baseline.json` — Baseline preservation contract; do not modify unless removing/renaming a baseline feature with explicit approval.

---

## 3. Release & Pull Request Workflow

1. **Always work on a feature branch and open a Pull Request** so GitHub Actions (`.github/workflows/tests.yml`) runs the full suite — including iPhone 13 Playwright checks — before merging to `main`.
2. **Keep versions in sync on every user-facing release:**
   - `index.html`: bump `const VER = 'X.Y.Z'` and add a matching top entry in `CHANGES`.
   - `sw.js`: bump `const VERSION = 'compass-YYYY-MM-DD-vX.Y.Z'` (must end with `-v<VER>` so phones refresh their offline cache).
   - `CHANGELOG.md`: add a matching top `## vX.Y.Z — ...` heading.
   - `handouts/index.html`: set `const CONTENT_VERSION` to the same `X.Y.Z` (shown on every patient handout).
3. **Run pre-flight before pushing:**
   ```bash
   node tests/preflight.cjs
   ```
   Every check must pass with zero warnings before opening or updating a PR.
