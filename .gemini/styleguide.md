# OMS Compass review style guide

OMS Compass is an offline-first, zero-backend clinical decision-support and patient-handout PWA for oral and maxillofacial surgery, served from this repository's root by GitHub Pages. `AGENTS.md` is the source of truth; this guide tells reviewers what to flag. Clinical safety and privacy findings outrank everything else.

## 1. Clinical content (flag as HIGH or CRITICAL)

- **Never invented or silently altered.** Any added or changed dose, concentration, max dose, age or weight cutoff, drug-hold window, triage threshold, vital-sign limit or patient instruction must cite a primary source with a date (guideline, label, paper, with year or "checked" date) or be explicitly directed by Dr. Steven Young, DDS, in the PR. If neither is present, flag it.
- **`[verify]` and the draft gate.** Unverified clinical text must carry a `[verify]` tag or sit behind the draft gate (hidden in Colleague mode). Flag new unverified content that is visible by default, and flag removal of a `[verify]` tag without a cited source or Steven's stated approval.
- **Do not suggest clinical values.** Reviewers must not propose new doses, cutoffs or instructions themselves; point out the gap and ask for a source instead.
- **Passing tests are not clinical validation.** Flag PR text, changelog entries or comments that claim clinical validity from tests.

## 2. Safety invariants (CRITICAL if broken)

- `Unknown` never resolves to `Proceed` and never finalizes a clinical plan.
- Urgent and emergency outcomes (`SOS`, threatened airway, 911 scripts) are never hidden behind the draft gate, a setting, or a collapsed "More" layer.
- `Colleague` (guideline) mode stays the first-use default; `Author` protocols stay explicitly labeled.
- `V2_LIVE = false` in `handouts/v2.js` until Steven approves English v2 content for publication.

## 3. Zero PHI and zero telemetry (CRITICAL)

- Encounter data lives in memory only and resets on reload or **New patient**.
- Flag any write of patient facts to `localStorage`, `sessionStorage`, IndexedDB, cookies, URLs, query strings, hashes, QR codes, console logs or any other persisted copy.
- New storage keys are allowed only for device settings listed in the `AGENTS.md` allowlist. A new key must be added to that allowlist in the same PR; flag it otherwise.
- Patient handout links (`handouts/`) accept only `?site=` or `?ph=` and strictly coded `#...` hashes.
- No analytics, trackers, remote fonts or scripts, or network calls that send data off the device.
- Flag real-looking patient names, dates of birth, MRNs or other identifiers in code, tests, fixtures, commit messages or PR text. Examples must be de-identified (age/sex plus needed clinical facts).

## 4. Architecture

- Plain HTML, CSS and JavaScript: **no runtime npm dependencies, no build step, no CDN imports.** Flag any.
- `sw.js`: HTML and same-origin `.js`/`.css` stay network-first with cache fallback; icons, manifest and fonts stay cache-first. Flag changes that could serve stale code after an update.
- `tests/feature-baseline.json` is a preservation contract; flag edits unless the PR states Steven approved removing or renaming that feature.
- If handout topics or languages change, `handouts/qr/*.pdf` must be regenerated with `handouts/qr/make_qr_sheets.py`.

## 5. Release hygiene

On every user-facing change, check all four move together and match:
- `index.html`: `const VER = 'X.Y.Z'` and a matching top entry in `CHANGES`.
- `sw.js`: `const VERSION = 'compass-YYYY-MM-DD-vX.Y.Z'`, ending in `-v<VER>`.
- `CHANGELOG.md`: matching top `## vX.Y.Z — ...` heading.
Repository tooling only (CI, `.gemini/`, docs not shown in the app) needs no bump.

Flag PRs or changelog entries that say "approved by Steven" (or similar) unless the approval is recorded in the PR conversation; drafts must read as pending review.

## 6. Speed is the product

The core path is a healthy patient to a copied note in about 30 seconds on an iPhone.
- Flag changes that add taps, prompts, modals or scrolling to that path, or that block first paint.
- New layers, options and reference detail belong behind **More** or a collapsed expander, not on the main path.
- Flag touch targets under 44 px, text that breaks at iPhone 13 width, and new work on every keystroke or render that could cause visible lag.

## 7. General code review

- Prefer small, readable functions in the existing style over new abstractions; no unrelated refactors in a feature PR.
- Escape any user-entered or stored text before inserting it as HTML.
- Keep the app working offline: no feature may require the network to load.
- Severity guide: clinical, safety-invariant or PHI issues are CRITICAL/HIGH; correctness bugs are HIGH/MEDIUM; style and naming are LOW (not reported under the current threshold).
