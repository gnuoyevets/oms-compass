# OMS Compass — Change log

Newest first. Every change is reviewed by Steven before publishing. The app shows the same list under the version number (top right).

## v3.93.0 — Jan 1, 2027 (wording approved by Dr. Young, Jan 1, 2027) — Evaluation plan, and who needs a letter

Ideas 1 and 2 from the Jan 1, 2027 shortlist. Both give existing tools their own link, so an outside office can use one without setup. No clinical rule, dose, threshold or card text changed. **Automated software checks do not establish clinical validity.**

- **Evaluation plan (`#evaluation`).** Enter the office anesthesia evaluation date. The inspection packet's open items become 23 short tasks that tick themselves from the office records on the phone, with days left, a daily pace and the next task. When every task is done, the packet has nothing open except the yearly drill count and the evaluation date itself. Opens in Staff view too.
- **What it does not say.** It never calls an office ready or compliant. It shows the true drill count, and says a plan cannot make up missed drills and that state rules may ask for more.
- **Calendar.** One file with a reminder a day until the day before, then the evaluation. Short on time, tasks double up.
- **New saved item.** The planned evaluation date, kept with the team certifications and included in the office backup. Recording the evaluation as done saves its month and clears the plan. Approved by Dr. Young on Jan 1, 2027 (AGENTS.md storage list).
- **Who needs a letter? (`#letters`).** Type a case or tap a condition. It shows the Assessment's own consult answers, most urgent first, asks for what is missing and prints the fax pages. The findings with letter rules have buttons and the rest are named as not covered. Words it could not read are listed. Not shown in Staff view.
- **"No letter" is not clearance.** The page says so, and says the rules are the app's own, not a published standard.
- **Ways in.** Home has a Who needs a letter? row, an Evaluation plan line once a date is set, and a button in the office setup checklist.
- **Tests.** `tests/acceptance-eval-letters.cjs`.

## v3.92.0 — Dec 31, 2026 (wording approved by Dr. Young, Dec 31, 2026) — Clinical gaps after v3.91.0

Gaps chosen by Dr. Young on Dec 31, 2026. He approved the wording on Dec 31, 2026.

- **Xarelto or Savaysa, higher-bleeding surgery, morning dose already taken.** Elective: reschedule (Dr. Young's rule, labeled as author's practice; SDCEP gives no instruction for this case). Urgent: delay until later in the day where possible (SDCEP 2022, section 5.2, which covers any DOAC). "Next dose as usual the following morning" is inferred from SDCEP's advice on a delayed dose. Urgency not stated: Verify first. Evening dosing and simple extractions are unchanged.
- **Heart event 3 to 12 months ago, no stent.** When "Was a stent placed?" is answered No, the plan is the same as past the full window. Yes, not answered, or a stent recorded on the antiplatelet finding keeps the wait, and not answered asks.
- **Scanned severe aortic stenosis.** "Severe AS" alone is Verify first with only the aortic stenosis caution, as when typed. It stays unstable when the text also has a symptom, critical or symptomatic AS, heart failure, a low EF, an undated or recent heart event, another unstable condition, or BP at or above 180/110. Typed and scanned text now use one rule, and it also keeps defer for recent bypass or valve surgery, shock, fluid overload, ventricular tachycardia, other severe valve disease, exertional symptoms and recent admission. Pre-op clearance step 1 stays ticked because its text names severe AS, so that screen and the scan preview still say defer.
- **Names.** HOCM, hypertrophic obstructive cardiomyopathy and aortic or mitral valve stenosis are read, typed and scanned. Valve stenosis alone no longer ticks the endocarditis finding.
- **Typed severe AS with a mixed denial.** In "denies chest pain, syncope yesterday", a symptom with its own time after a comma counts as present, so the case defers.
- **Source check, no change.** The AASLD 2022 NSAID and acetaminophen statements (30 and 31) were read in the published paper and match the cirrhosis card.

**Automated software checks do not establish clinical validity.** `tests/acceptance-clinical-gaps.cjs` covers this release.

## v3.91.0 — Dec 30, 2026 (wording and merge approved by Dr. Young, Dec 30, 2026) — Seven clinical rule changes

Directed by Dr. Young, who approved the wording on Dec 30, 2026. **Automated software checks do not establish clinical validity.**

- **Severe aortic stenosis, typed.** "Severe AS" no longer counts as unstable by itself. The result is Verify first and asks about symptoms, an echo within the past year, the procedure and the anesthesia (2024 AHA/ACC). It still defers when the text also has a symptom, critical or symptomatic AS, heart failure, an undated or recent heart event, another unstable condition, or BP at or above 180/110. Scanned charts are unchanged: "severe AS" on a scan still defers.
- **Unstable heart condition.** A new optional question names the condition, and only that condition's caution prints. Left blank, every caution stays.
- **Stable heart disease.** Verify first until the symptom question is answered. It used to read "proceed with changes".
- **Cancer-dose antiresorptives (Xgeva, Zometa).** Still deferred, still no elective implants. Adds the plan for a tooth that cannot be restored: crown removal and endodontic treatment of the remaining roots, extraction only if necessary (AAOMS 2022).
- **Cirrhosis entered, then answered No.** Verify first. The card says the two disagree and keeps the NSAID caution, and the consult result is no longer "No letter".
- **Eliquis or Pradaxa, higher-bleeding surgery, morning dose already taken.** Elective: reschedule (Dr. Young's rule, labeled as author's practice). Urgent: delay until later in the day where possible (SDCEP 2022). Urgency not stated: Verify first.
- **Prolia and stent wording.** The denosumab timing advice shows only for Prolia. The dual antiplatelet warning shows only when a stent is recorded. If either is not known, the app asks.

Limits: Xarelto or Savaysa already taken that morning has no rule of its own. Three to twelve months after an event, the stent waiting windows still show without a recorded stent.

**Automated software checks do not establish clinical validity.**

## v3.90.0 — Dec 30, 2026 (merge approved Dec 30, wording approved Dec 31, 2026, by Dr. Young) — Short chart note and safer typed cases

- **Short chart note.** Assessment opens with the decision, then a short note with its own Copy button: every finding and its action, conflicts, do-not steps, open items and 911/ED/SOS lines, in the cards' own words. Drug names come only from the app's word list, never from typed or scanned text. The full note is unchanged below it.
- **Typed cases.** Only names that are really in the text are ticked. A misspelling is offered unticked as a spelling guess and the typed word is shown. "Stent 4 months ago" fills in the event and its window.
- **Events and timing.** MI, NSTEMI, STEMI, PE and DES are read by their full names. An event with its own date ("PE 5 weeks ago") answers the timing question; the shortest window wins, and a year or more is left for the clinician. BP at or above 180/110 ticks the cardiovascular finding with a "repeat and confirm" note. In v3.89.0 a typed "MI" or "PE" was dropped without a warning on the note.
- **Nothing typed is lost silently.** Every word or number the app did not read is listed above the short note as "Not in this note". Until Checked is tapped, the copied note carries a count of missing items, never the typed words. Held in memory only; New patient clears it.
- **Denials, stopped drugs, family history.** A denial covers the names listed after it, up to something stated ("on Eliquis"). Stopped, finished and family items are offered without a tick. A family history of malignant hyperthermia, hereditary angioedema, a bleeding disorder or sickle cell disease still counts. Finished chemotherapy is no longer read as active.
- **Shorthand.** "local", "ext x3", "ext #19" (counted, tooth number not stored) and "90 kg".
- **Note details.** INR, platelets, A1c, eGFR and the event window appear beside the finding. The Copy button is above the note.
- **Scan.** A line that is only an INR, platelet, A1c or eGFR result under Allergies or Family history is read as a lab.
- **Pre-op clearance.** After any Yes, the result reads "Proceed only with these addressed" and lists them, and a finished screen links to the Assessment.
- **Provisional plan.** With sedation or general anesthesia planned, the plan stays provisional until the pre-op screen is run. The decision itself is unchanged.
- **Stent or event 3–12 months ago, simple local surgery.** "Will any anticoagulant or antiplatelet be stopped?" is listed as plan-changing until answered.
- Copied notes no longer drop symbols such as β and ².

No clinical rule, dose or threshold changed. **Automated software checks do not establish clinical validity.**

## v3.89.0 — Dec 30, 2026 (approved by Dr. Young, Dec 31, 2026) — Pre-op scan accuracy for screenshot text

Parser changes in `preop-scan.js` only. No drug doses, card content or storage behavior changed. Dr. Young confirmed the normal-lab cutoffs on Dec 29, 2026. **Automated software checks do not establish clinical validity.**

A rule that drops or unticks something matches one complete line. If anything else is on that line, it reads as it did in v3.88.0. The character and unit repairs work inside a line, but skip lines about a cutoff, a goal or a relative. `tests/acceptance-scan-same-as-before.cjs` pins 265 look-alike charts.

- **Misread characters and lab units.** `5 rng` → `5 mg`, `Sp02`/`Sa02` → `SpO2`/`SaO2`, `02 sat` → `O2 sat`, `HbAlc` → `HbA1c`, `lNR`/`1NR` → `INR`. Platelet counts such as `42,000 /uL`, `142 x10E3/uL`, `K/mcL` and `Thousand/uL` are read as numbers. A1c, INR and platelets are repaired only when the chart has one result of that kind.
- **Normal labs.** Hgb 13.5–17.9 g/dL, ANC ≥1,500 /uL, creatinine ≤1.2 mg/dL and eGFR written as > or ≥ 60 or higher no longer tick anemia or kidney disease. This applies only when every line naming that kind of lab or organ, anywhere in the pasted text, is a plain normal result, and the lines beside it are plain labs or headings. A flag, repeat, baseline, arrow or reference range anywhere near it, a BUN above 20, a hematocrit outside 36–49%, a patient under 18 or a pregnancy turns it off.
- **Lines that name a disease the patient may not have.** A vaccine, an HIV or hepatitis C screen marked non-reactive, a hydrocortisone, triamcinolone or dexamethasone cream or drop, and dosed APAP, each alone on its line, no longer tick a finding.
- **Finished problems.** Asthma, influenza, COVID, RSV and hepatitis C marked resolved or cured, DVT marked resolved or inactive, and a dosed prednisone course marked inactive or completed on a past date are listed without a tick. A resolved DVT stays ticked when the chart mentions an IVC filter, a clotting disorder or recurrence. No other problem or drug is affected.
- **Paired boxes.** `Asthma [ ] Yes [X] No` reads as No only when the label is exactly one known problem name, the next line is blank, a heading or another box, and nothing else on the chart mentions the problem. Pregnancy never reads as No this way.
- **Split lines and tables.** Joins atrial fibrillation, congestive heart failure, obstructive sleep apnea and chronic kidney disease when split over two lines, and a lone drug name followed by its dose. Allergy tables with a severity column no longer list the headings or severity as allergies when they sit directly under an Allergies heading.
- **Unrecognized words.** Section wording such as "review of systems" and "immunizations", and symptoms on a line that only denies them, are no longer listed as terms to look up.
- **Known limits.** Arrowed or repeated Hgb drops, `INR >8`, most other status tags, and several allergy sentence patterns read as they did in v3.88.0. Check allergies, blood thinners and labs against the chart.

## v3.88.0 — Dec 27, 2026 (approved by Dr. Young, Dec 31, 2026) — Transfer summary, I-PASS shift handoff & 5 Cs consult

Shared memory-only summary tool (`S.hf`) for ED/hospital transfers (#3), resident shift handoffs (I-PASS) and consult presentations (5 Cs) (#4). No card's clinical content changed. **Automated software checks do not establish clinical validity.**

- **ED / Hospital transfer summary (#3).** Appears on every result and Unknown of `infection`, `dns`, `pedinf`, `salivary` and `bleed`, and on urgent results of `ods`, `jawom`, `mucran`, `trauma`, `mandfx`, `lac`, `dentotrauma`, `lacx` and `htn` (On-call off or on). Copies each card's answered questions, result and plan word for word with blank Name/DOB lines, saved office phone/fax, single/multi-tap transfer facts (skipped items print "not recorded"), and a printable ED transfer sheet via `rdPrintRun()`.
- **Shift handoff (I-PASS) & 5 Cs consult (#4).** Available while Hospital on-call is on via the 3-mode switcher strictly on the 9 on-call cards (`trauma`, `lac`, `mandfx`, `dentotrauma`, `infection`, `dns`, `bleed`, `pedinf`, `salivary`; urgent-only non-on-call cards stay transfer-only) and from Home's On-call quick access row (`Handoff & consult`). Pulls active encounter cards (`soapMods()`, withholding gated pediatric sedation results and preserving `Screen result:` limits), `Assessment` findings, card red-flag boxes verbatim (with no invented fallback text), and seeds unset `where`/`air`/`img`/`npo` taps from `Call your attending` (`S.ca`). Follows Starmer et al. (`NEJM 2014`, PMID `25372088`; `Pediatrics 2012`, PMID `22232313`) and Kessler et al. (`Acad Emerg Med 2012`, PMID `22905961`) with zero Name, DOB or MRN fields on phone/sign-out copies.
- **Airway-first & Unknown safety.** Unified trigger across `Airway: Threatened`, live `Call your attending` airway concern (flagging conflicts with `No concern`), `Unstable` severity, airway exam signs (`stridor`, `drooling`, `voice change`, `elevated floor of mouth`), 19 urgent outcomes (`jawom.oED`, `lacx.oLast`, `lac.oBig`, `trauma.oCanth`, `ods.oED` and `calltri.o911` added), and `Unknown` on airway/life-threat questions. Transfer mode shows the 911/EMS warning and disables/clears `Private car with escort` (copy and print); in-hospital I-PASS / 5 Cs show in-hospital airway wording. Urgent instructions stay on screen above the button; changing card, answer or entered data closes an open panel (keeping taps); `#handoff` and `#callatt` are mutually exclusive. Unfinished or blocked (`invalid`/`conflict`) cards print clear reasons and populate `Action list` / `Collaboration`, never inventing a plan.
- **Privacy.** Held in memory only (`S.hf`); zero writes to storage, cookies or URL query strings. `New patient` clears `S.hf` and `#rd-print`; a reload clears `S.hf`.

## v3.87.0 — Dec 27, 2026 (approved by Dr. Young, Dec 31, 2026) — Call your attending

Residents alone on call had a plan on the card but no prompt for when to call or what to say. No card's clinical content changed. **Automated software checks do not establish clinical validity.**

- **Where.** Facial trauma, laceration, mandible fracture, dentoalveolar trauma, odontogenic infection and deep neck cards, only while the Hospital on-call switch is on.
- **When to call.** Every result shows one line. Urgent: "Call now. Don't delay emergency care to make the call." Permanent tooth to replant, dry under 60 minutes: "Replant first, then call." Everything else: "Call before you treat, admit or discharge." Tapping an airway concern changes any result to "Call now".
- **Open or Unknown questions.** "Can't answer this? Call now". The script names the question and gives no plan.
- **Call script.** What I need, the result, the findings, the card's plan, what I've done and what I'm unsure about, in the card's own words. One-tap facts; anything skipped prints "not recorded".
- **After the call.** Reached, No answer and Plan changed add a timed line naming the result. No answer says to use the program's backup call list.
- **Also call for any of these.** A published list quoted word for word from AHRQ PSNet, labeled as written for patients admitted to surgical services.
- **Privacy.** Held in memory only; New patient or a reload clears it. No name in the script.

## v3.86.0 — Dec 27, 2026 (approved by Dr. Young, Dec 31, 2026) — Post-op call note and call-back reminder

After-hours calls were triaged on the card but written up from memory. No clinical content changed. **Automated software checks do not establish clinical validity.**

- **Call note.** Every result of Post-op phone call triage has a Call note button: each question asked with its answer, and the card's own result and advice word for word. It replaces the generic Copy note on this card.
- **One-tap facts.** Procedure, days since surgery, sedation, who took the call, whether the surgeon or attending was told, and follow-up. Anything skipped prints "not recorded".
- **Unfinished calls.** An Unknown answer gives "Triage not finished" with the open question, never a result.
- **Text to surgeon.** A short copy with the result, procedure, day, sedation and "yes" answers. No name, birth date or call time.
- **Call-back reminder.** A calendar file for the time the user picks, titled "Post-op call-back due", with no call details. The app suggests no time.
- **Privacy.** Held in memory only; New patient or a reload clears it. The name and birth date are blanks to fill in on the chart.
- **Tests.** `tests/acceptance-callnote.cjs`.

## v3.85.0 — Dec 27, 2026 (merge approved by Dr. Young, Dec 27, 2026) — Two-minute huddle drill

Emergencies are rare, so practice fades. This is short practice for the morning huddle that anyone can lead. It reuses the SOS cards word for word; no clinical content changed. **Automated software checks do not establish clinical validity.** No trial in oral surgery offices was found, so the weekly interval is a working default, not a standard.

- **Huddle drill.** One tap on Home, Staff view or SOS. It shows the scenario, what you see and the four roles, then the card's own steps as adult doses. Nothing to type. All 20 cards come up before one repeats.
- **Misses come back.** A step marked missed returns at the next huddle until the team gets it. If that SOS card changes, its old misses are dropped.
- **Find it.** Names one item from the office's own crash-cart list, with a timer.
- **Records.** Saves times, card, missed step numbers and whether the item was found. No names. Included in the office backup, and can be cleared in Readiness.
- **Reminders (changed behavior).** Home reminds a week after the last huddle, and 90 days after the last full drill (was 30). Huddles never count toward the AAOMS four a year.
- **Safety.** Every screen says DRILL and has a Real emergency button. A huddle does not start while a real emergency timer is running.
- **Tests.** `tests/acceptance-huddle.cjs`.

## v3.84.0 — Dec 27, 2026 (merge approved by Dr. Young, Dec 27, 2026) — Medical consults: when to ask, and a fax page

Shows when a patient needs a letter to another doctor, and says so when the evidence is unclear. One rule covers every finding: ask only when a condition is unstable or its control is unknown, only that doctor has a needed fact, a drug they manage must change, or something must be set up before surgery. This rule is the app's own summary, not a published standard. **Automated software checks do not establish clinical validity.**

- **Consult panel in Assessment.** Each finding gets No letter, Ask, Stop first, Unclear or Answer needed, with a reason and source. A missing answer never becomes No letter, and neither does a card that still says verify, refer or defer. Findings without a reviewed rule say so.
- **Fax pages.** One page per office with the plan and tick-box questions. A question states a plan (continue, stop, fast) only when the answers give one. The patient's name, birth date and the other office's fax number are written in by hand. Nothing about the patient is stored.
- **Heart.** The 6- and 12-month stent waits apply when an antiplatelet or anticoagulant will be stopped, or the work is more than simple surgery under local. Under 3 months still defers. Severe aortic stenosis without symptoms depends on an echo from the past year (2024 AHA/ACC, class 2a). The 60 days after MI is credited to the 2014 guideline. 180/110 is unchanged.
- **Cancer and immune drugs.** Finished chemotherapy is its own choice. Stable kidney transplant and simple surgery under local needs no routine letter (one small controlled study and one records review). Biologics: ask only for a dose change, steroids or larger work. HIV: CD4 count alone is not a reason to wait. The neutrophil and platelet numbers are credited to AAFP 2021.
- **Steroids.** At-risk dose, well, non-major surgery under local: usual daily dose. The card shows that a 2023 trial and the 2024 ESE/Endocrine Society guideline disagree. Sedation, general anesthesia, major surgery or being unwell keep steroid cover; the pathway asks about sedation separately.
- **Liver.** INR 2.5 or higher together with platelets 40 or lower goes to hepatology.
- **Pathways.** ASA III: optimize only what is uncontrolled or unknown. A sleep referral can run alongside surgery planning.
- **Your practice.** Office fax number, saved on this device and included in backups.
- **Tests.** `tests/acceptance-consult.cjs`.

## v3.83.1 — Dec 27, 2026 (approved by Steven Dec 27, 2026; scan privacy & history parsing fixes, no clinical rules or doses changed) — Codex PR #105 (P1) & PR #107 (P2) fixes

- **AI handoff privacy (`index.html`, `preop-scan.js`):** `scanFactLines()` now passes every `SCAN_FACTS` bucket through `scanScrub()`; `doseDrug()` and `doseFacts()` redact unrecognized tokens before a strength via `aiDrugName()`; added `detectStrengthNames()` / `redactStrengthNames()` (preserving multi-word drugs such as `MS Contin 15 mg BID`); `upd()`, `[data-ask-share]`, and `[data-ask-go]` now validate the full composed prompt via `askPromptPhi()` and block or redact person names before strengths (e.g., `Smith 5 mg`).
- **Smoking cessation vs. event date scoping (`preop-scan.js`):** scoped both the `quit`/`stopped` guard and smoking-cessation block in `historyFacts()` to the same sentence/clause as the time token (`sameClause()`), keeping `Quit smoking. Had MI in 2020.` separate from `Quit smoking in 2020.`.
- **Tests (`tests/acceptance-codex-105-107.cjs`, `tests/run.cjs`, `tests/acceptance-scan-misreads.cjs`):** added locked acceptance tests and browser regression cases covering all 9 buckets, `Smith 5 mg` outbound Copy/Share blocking, 111-screen zero-false-positive validation, 25-surname sweep, and clause-scoped quit/event date parsing.

## v3.83.0 — Dec 26, 2026 (reviewed and merge approved by Dr. Young, Dec 26, 2026) — Pre-op scan false findings

Fixes findings the Pre-op scan ticked that the chart did not support. No dose, threshold or clinical rule changed, but fewer items are ticked. **Automated software checks do not establish clinical validity.**

- **Look-alike words:** an ordinary word or a known drug is no longer read as a misspelling of something else ("sites" as ascites, "Fosamax" as Topamax). Real misspellings and camera errors are still matched.
- **Tests, differentials and denials:** a lab that is only named or ordered, a condition listed in a differential, and exposed bone that is only being considered are shown but not selected. A "denies" list covers the whole sentence, also when it wraps to the next line. It also covers misspelled and hyphenated names ("denies astma", "no GLP-1") and "denies history of …" lists.
- **Check on the on-device AI:** when the scanned text is present, anything only the AI wrote is shown, not selected, and marked "not found in the scanned text".
- **Family bleeding disorder (changed behavior):** a bleeding disorder found only in family history is now shown but not selected. Family malignant hyperthermia, hereditary angioedema and sickle cell disease are still selected.
- **Labs:** the same result in the AI text and the scanned text counts once. Different results still ask which one is current.
- **Shortcuts:** the on-device prompt is rewritten and both AI Shortcuts are rebuilt and signed, so they must be downloaded and added again. The manual setup now adds a Text step that passes the scanned text along with the AI answer. The Instant Shortcut is unchanged.

## v3.82.0 — Dec 26, 2026 (reviewed and merge approved by Dr. Young, Dec 26, 2026) — Pre-op scan reads real chart layouts

Fixes wrong and missing details in the Pre-op scan and its AI handoff when text comes from real EHR layouts. No clinical rule, dose or threshold changed, but some items are now ticked, or no longer ticked, because the chart is read correctly. **Automated software checks do not establish clinical validity.**

- **Misreadings corrected (these change what the scan ticks):** BMI (kg/m²) is never a weight; one weight printed in kg and lb counts once, and two different weights tick neither; an amount lost or gained is not a weight; "caries" is not liver disease; "every evening" is not Evenity; conditions under a Past Medical History heading are current unless marked resolved, prior or former; "STOP taking" marks a drug stopped; a lab reference range printed before the result is not the result.
- **AI handoff, medications and allergies:** full EHR lines send drug, dose and directions. Directions with more than one amount say to check the chart. Allergy tables send the allergen with its reaction, not column headings.
- **AI handoff, labs and history:** every recognized lab table result is sent with the lab's own high/low flag, and lab names Compass does not know are counted in the notes. New **History details** line: event timing, exercise tolerance, smoking, alcohol, past difficult intubation. It is rebuilt from fixed words plus the chart's numbers; dates are sent only as time elapsed.
- **Columns:** a single value under its label is read. Drugs and doses, or labels and values, scanned as separate columns are never paired; the prompt says to check the chart.
- **Clipboard:** closing or applying the scan no longer erases the copied prompt. Pasted chart text is still cleared.
- **Validate with AI** also appears when the scan found details but ticked nothing.
- **Privacy:** "Steroid dose" and similar wording is no longer cut by the date-of-service filter. Names, record numbers, dates and phone numbers still never go out.

## v3.81.0 — Dec 26, 2026 (reviewed by Dr. Young, Dec 26, 2026) — Complete scan-to-AI handoff

Fixes the incomplete prompt sent when **Validate with AI** is opened from the Pre-op scan. No clinical rule, dose or threshold changed. **Automated software checks do not establish clinical validity.**

- **What the prompt now includes:** vitals, labs, drug doses and frequencies (also for drugs without a Compass entry; stopped drugs marked), planned procedure and tooth numbers, procedure/anesthesia choices, family history labelled "not the patient" with the relative, unticked items, the full "still to confirm" list and the scan notes. Values are marked unverified, with "unit not stated" when the chart gave none.
- **Blank question:** asks for a check of errors, missed risks and missing information. A typed question replaces it.
- **After Apply:** the Assessment and Pre-op AI prompts keep the scan details, in memory only. Copied notes do not include them. **Clear** and **New patient** remove them.
- **Privacy:** details are rebuilt from fixed labels plus the chart's own numbers, units and frequencies. A word read from the chart as a drug, allergy or unrecognized term is sent only if it is on a built-in list of drug, allergy and condition words, so a stray surname cannot go out in that slot. Anything else is marked "withheld, check the chart" (the dose still goes) and stays on the scan screen. This also closes the same gap in the Allergies and Unrecognized terms lines, present since v3.75.0. Limit: a rare, new or misspelled drug name is withheld too. Links still carry nothing.

## v3.80.1 — Dec 26, 2026 (approved by Steven Dec 26, 2026; pure CSS modularization refactor, no clinical content changed) — Extract styles.css from index.html

- **Modularization (`styles.css`, `index.html`):** extracted the 688-line (`74 KB`) main stylesheet from `index.html` into standalone `styles.css` loaded via `<link rel="stylesheet" href="styles.css">`, keeping the minimal inline safe-area/`[hidden]` bootstrap block and dropping `index.html` below 1 MB (`1.02 MB → 941 KB`). Zero visual, behavioral, or clinical changes.
- **Offline cache (`sw.js`, `index.html`):** added `./styles.css` to `sw.js` `CORE` and `index.html` `SW_CORE` (`13` precached core files; fetched network-first with 2.5s timeout and cache fallback).
- **Preflight & test hygiene (`tests/preflight.cjs`, `tests/run.cjs`, `tests/acceptance-batch22-ref-calc.cjs`):** added preflight checks ensuring `styles.css` is linked, precached in `sw.js`, and kept in sync with `SW_CORE`; updated the offline-readiness check to `13 of 13 core files cached`; aligned `tests/acceptance-batch22-ref-calc.cjs` test 7 with Batches 18–21 so version-sync checks stay valid on future releases.

## v3.80.0 — Dec 26, 2026 (Batch 22 — lock approved by Steven Dec 26, 2026) — Public primary-source audit of all 25 Ref cards, Calc, Intraop & undated SRC keys

Audits all 25 `Ref` cards (removing all private Drive/Readwise refs so **25/25 cards are publicly readable in Colleague mode** with `chk: '2026-12-26'`), `Calc`, the Intraop checklist (`IO`), and the 8 formerly undated public `SRC` keys. **Automated software checks do not establish clinical validity; no independent external clinician peer review is recorded yet.**

- **P1 safety fixes (`REF[1]–[3]`, `Calc`).**
  - `REF[1]` moves `adult-only` to the first bullet; adds the succinylcholine FDA Boxed Warning (hyperkalemic cardiac arrest / skeletal muscle myopathy) and atropine `0.5 mg` cap; updates cuffed ETT to `age/4 + 3.5 (>1 yr)`; distinguishes solo IM ketamine (`4–5 mg/kg`) from combined IM ketamine `3 mg/kg` + midazolam + glycopyrrolate (`Pruitt 1995`).
  - `REF[2]` scopes WPW to **pre-excited AF** and adds **amiodarone**; warns against ondansetron in congenital long QT; notes hypoxia must be ruled out first for paradoxical midazolam agitation.
  - `REF[3]` warns botulinum toxin units are **not interchangeable**; corrects Dysport reconstituted stability (`24 h` refrigerated, not `4 h`); clarifies only **unopened** Xeomin vials are room-temp stable; advises treating glabella with frontalis; adds Kybella `1–1.5 cm` inferior mandibular border no-injection zone and dysphagia caution.
  - **`Calc`:** corrects PADSS pain scale to Chung 1995 Table II (`2` minimal / `1` moderate / `0` severe — severe pain caps the score at `8/10` and blocks discharge readiness); lowers pediatric mepivacaine cap from `300 → 270 mg` (FDA Carbocaine label); adds `OSA` options to ASA II/III.
- **P2/P3 updates (`REF[0]–[24]`, `Calc`, `IO`).** Harmonizes `2-week` biopsy rule (`REF[4]`, `REF[6]`), unilateral PDL widening, histologic `≥5 mm` margin, AJCC 8th ENE, smoking/URI/steroid `>2 wk`, denosumab rebound hypercalcemia, CPAP single case-report caveat, `iti18g1` + `shortsr` (replacing `iti18` Group 2 & `perio6`), `patzi` + `14.2%` sinusitis, `96%/93%/79%` implant survival, Steiner `82°/80°/2°` (`StatPearls 37603663`), cleft `8.9%/15.0%` + `8–12 y` (drops inverted `~25%`), congenital hemangioma exception + KHE, parotid FNA `78%/98%`, Hyalgan avian-allergy caution (removes unsourced `47%/70%`), `hyalsr26` `150–1,500 U` as distributed micro-injections (replaces single-case `fillervo`), myxoma `19%/6%`, CEOT `12.6%`, GOC `21.6%`, softened posterior narrow implants + ITI `11–14 mm` zirconia + bruxism OR `2.19`, EAN TN (`oxcarbazepine`, MRI for every new TN) / EULAR GCA (immediate steroids) / EAN cluster (`≥12 L/min`), Cochrane 2026 implant prophylaxis (`CD004152.pub5`, `10` studies / `1,919` / NNT `~19`, no bone augmentation). Fixes RCRI `7%/11%`, flags an implausible height (outside `120–230 cm`, e.g. inches typed as cm) in the sedation card instead of silently dosing on full body weight, replaces `malamed`/`epicat` with FDA LA labels + `epi14`, adds FDA DOAC label links, adds WHO `IO` gaps (site marking, airway/aspiration, blood loss, sterility, surgical antibiotic timing (`60 min`; `120 min` for vancomycin or a fluoroquinolone, ASHP/IDSA/SIS/SHEA 2013, PMID 23327981), equipment, recovery; labels `All-on-X` `author’s draft`), and fixes `320 px` `.ioit` text overflow.
- **Pre-PR review fixes.** Credits the `>2 weeks in 6 months` steroid rule to GINA 2024 and states the longer ESE/Endocrine Society threshold beside it; adds the botulinum toxin Boxed Warning (distant spread) and the full Kybella mandibular-border warning; names sufentanil as the drug Bennett 1997 studied; labels pediatric lidocaine `300 mg` and articaine `500 mg` as app ceilings, not label caps; restores the studied `2 g` implant regimen (Cochrane 2026); sources ridge-width loss to Tan 2012 (`~3.8 mm`); drops the unsourced `~60%` parotid-stone figure; restores the approved nasopalatine duct cyst wording.
- **Decided by Dr. Young, Dec 26, 2026:** the `120–230 cm` height-entry limits, showing both steroid rules on the asthma card, and the `120 min` vancomycin/fluoroquinolone note.
- **Primary `SRC` additions & upgrades.** Adds 91 NCBI-verified PubMed PMIDs + 18 DailyMed FDA labels (`chk:'2026-12-26'`), updates `sux` to DailyMed Anectine and `cochimp` to Cochrane 2026 (`42677885`), stamps `dcscore` (`Version: June 6, 2016`), removes dead `bontnhs` from `tmd.refs` (baseline keys stay defined in `SRC`), and registers 34 guideline/label keys in `SRC_GL`. `ada16` remains 2026 pending full-text review of the 2027 edition.

## v3.79.1 — Dec 26, 2026 — Home Screen PWA Shortcut variant (no Safari launch)

Adds a signed Shortcut tailored for clinicians running OMS Compass as a pinned iPhone Home Screen web app. No clinical content, doses, or storage keys changed.

- **`shortcuts/Compass-Scan-PWA.shortcut` (`index.html`).** Ships a native `AEA1`-signed Hybrid AI+OCR (`Apple Intelligence on Device` + `---RAW---`) multi-tab & Share Sheet Shortcut with `Local Only` clipboard that omits `Open URLs`, so running it via Action Button, Control Center, Back Tap, or Siri returns directly to your foreground Home Screen PWA without spawning a Safari tab.

## v3.79.0 — Dec 26, 2026 (Batch 21 review approved by Steven Dec 26, 2026) — Final primary-source audit of 13 surgical, implant, infection & pathology modules (50/50 modules signed)

Final primary-source audit and sign-off of the remaining 13 modules (`extraction`, `implant`, `graft`, `sinus`, `arch`, `periimpl`, `infection`, `dns`, `biopsy`, `lesion`, `rl`, `mronj`, `jaw`; `SIGNED`: **37/50 → 50/50**), completing **50/50 modules, 20/20 SOS emergency cards, and 36/36 clinical finding cards**. Audited in parallel by two **Claude Opus 5.6 (`claudeAgent`)** reviews with all cited PubMed PMIDs independently cross-verified. **Automated software checks do not establish clinical validity; no independent external clinician peer review is recorded yet.**

- **P1 & P2 clinical safety fixes (`infection`, `dns`, `mronj`, `biopsy`, `jaw`, `lesion`).**
  - **`infection` & `ABX_TIERS`:** `oAbx` gates failure amoxicillin-clavulanate to **no penicillin allergy** (explicitly forbidding it in penicillin-allergic patients); `oNoSC` narrows immediate antibiotics to acute apical abscess / systemic involvement and notes ADA 2019 exceptions (symptomatic irreversible pulpitis; delayed Rx for necrosis with symptomatic apical periodontitis); `look` replaces `"think lymphoma, biopsy"` with ultrasound-guided FNA/core biopsy first (`esmo22`); `oER` leads with `ludwig` (drops `lect`/`board`); `ABX_TIERS` corrects `Bridwell 2021` (not `Long 2021`) and `Pöschl 2010` (`18%` aerobes / `11%` anaerobes).
  - **`dns`:** `nWork` adds CT-alone (`95%/53%`, `Miller 1999`); `nAbx` adds vancomycin `20 mg/kg IV loading dose, then per pharmacy protocol and levels`; `oNec` cites `endo99` + `prado16` (Endo Type I / IIA subxiphoid / IIB thoracotomy); `oMed` cites `edetan18`; `look` cites `Estrera 1983` (~42%) and `Prado-Calleros 2016` (17.5%); drops `lect`/`board`/`dnmrad`.
  - **`mronj`:** `c` prevents fracture/fistula/extension without infection from falling through to Stage 1; `a.h` + `oRisk.ex` flag exposed bone `<8 weeks` for close follow-up/restaging; `caveat` adds AAOMS 2022 early-operative guidance for failed nonoperative care / advanced disease; drops `board`.
  - **`biopsy`, `jaw`, `lesion`:** `biopsy.d.q` requires **clinically benign** and `~1 cm`; removes suspicious orientation suture from `oExc`; leads `oInc`/`oExc`/`oVB` with `aaomsLes` (`gilvetti19` `src2` on `oVB`). `jaw` populates `refs`, cites `aaomsLes`+`javm` on `o1`, adds intrabony imaging-before-aspiration pearl in `look`, and labels `3–6 months` post-extraction as author’s practice. `lesion.caveat` adds vital staining (toluidine blue) and research-only salivary tests; `o1` adds `src2:'aaomsLes'`.
- **Implant, surgical, and UI fixes (`extraction`, `implant`, `graft`, `sinus`, `arch`, `periimpl`, `REF`, CSS).**
  - **`extraction`:** `oCor` cites `coro22`+`coro25` (~4% reintervention; OR 0.14 vs 5.38), `oRem` cites `third`, `d.q` adds `roots not mobile`, `oRemN` adds `su17`.
  - **`implant` & `graft`:** qualifies ITI 2018 immediate-loading criteria (conservative screen), notes smoking/diabetes evidence less conclusive (`efps3`), notes late placement is ITI’s least preferred timing, adds `jt09`/`pass06`/`syrev` to `graft.refs`, labels choice as author’s planning logic.
  - **`sinus`:** drops `perio` blog from `sinus.refs`/nodes (`o1`: `testori`+`odsTx`, `o2`: `gcm2`, `o5`: `lyu`+`danesh17`); uses Testori 2023 thickening thresholds (`≤3 mm` patent OMC vs `>4 mm`/blocked → ENT); splits `nLat` (`testori`) → `nLat2` (`pjet`); updates `look` with `Henriques 2022` (~33.2% septa), `Radmand 2023` (~9 mm floor / ~17 mm crest), `GCCG Group 3` (>10 mm stage/abort), `Raghoebar 2019` + `Starch-Jensen 2021` (removing `"DBBM holds volume best"`), and `Sammartino 2011` (~3% BPPV / Epley).
  - **`arch` & `periimpl`:** splits `nBx` (`brux` Häggman-Henrikson 2024) → `nBx2` (`mijir`, noting both failures in one control patient, 8–10 max / 6 mand implants), drops unverified `99% of experts` and unused `bont`, labels `board`/`fa6`/mandible lines as author’s practice; `periimpl` adds **line or profuse bleeding** (`EFP S3 2023`) and `aoaap25` permissive note while keeping `oExp` & `c.h` verbatim.
  - **`REF` & layout:** rewords torque/ISQ lines as typical study criteria (no single validated cutoff) and fixes a **17 px CSS grid overflow** in `.fsec.bx` at `320 px` (`grid-template-columns:minmax(0,1fr)`).
- **Primary `SRC` additions & upgrades.** Adds 13 primary PubMed keys (`chk:'2026-12-26'`): `edetan18` (`29886486`), `miller99` (`10569425`), `endo99` (`10077888`), `estrera83` (`6648776`), `prado16` (`26829352`), `poeschl10` (`20346713`), `gilvetti19` (`30580462`), `danesh17` (`27534916`), `radmand23` (`37799745`), `raghoeb19` (`30624789`), `starch21` (`33959236`), `sammart11` (`21054553`), `henriq22` (`34742634`). Upgrades `ludwig`, `adaAbx`, `oralca`, `dysp`, `ese23`, `usc`, `ceot25`, `who22`, `su17`, `joms08`, `coro22`, `aparicio14`, `pass06`, `iti13`, `iti18`, `brux`, `mijir`, `efp`, `efps3`, `testori`, and `gcm3`; registers `schwarz` and `aoaap25` in `SRC_GL`; refreshes `chk` dates to `2026-12-26`.
- **NSAID-contraindicated analgesia (Dr. Young directive).** Updates `pain.oApap` (also surfaced in Pre-op Today’s plan) and Assessment `RULES` NSAID avoidance alerts to recommend acetaminophen first-line (`≤1000 mg/dose`, recommend `≤3000 mg/day`, ceiling `4000 mg/day`; cirrhosis `500 mg q6h`, max `2 g/day` per AASLD 2022) with opioids strictly for breakthrough pain after reassessing the cause, reconciling all acetaminophen-containing products, and confirming opioid eligibility separately. Patient handouts (`handouts/data.js`, `handouts/v2.js`) remain unchanged — they already withhold generic dosing and refer patients with NSAID precautions to their individual written medication plan.
- **Pre-PR review fixes (Claude Opus 5.6).** Adds `mronj.aShort`/`oShort` (exposed bone `<8 wk` follow-up/restage) and `mronj.cExt`/`oS3NoInf` (uninfected fracture/fistula/extension → urgent OMS referral; `CZ.mronj.cExt=1`); auto-flags `sinus` membrane `>4 mm` to `o1` (ENT) at step `a`, clarifies `>3–4 mm` OMC verification, and cites GCCG Group 3 resorbable-membrane repair (`94.8%`) for `≤5 mm` perforations; adds explicit penicillin/severe β-lactam allergy branches on `infection.oER`, `dns.oNoCT`, and `dns.nAbx`, restores `ludwig` as `src2` on `infection.oNoSC`/`oAbx` (`Evidence-informed` badge) with Tier 3 metronidazole-failure escalation; adds `au:1` gating on `arch.nBx2` so the off-label BoNT-A adjunct folds behind the Author disclosure in Colleague mode and stays omitted from Colleague copied/SOAP notes; fixes `danesh17` (*J Periodontal Res* 2017;52(3):301–312), `iti18` (Morton et al., Group 2 ITI Consensus Report), `dns.oMed` (`src2:'ludwig'`), `extraction.oCor` comparator wording, `periimpl.oHealth` bleeding wording, and adds `aaomsLes` to `SRC_GL`.

## v3.78.0 — Dec 26, 2026 (Batch 20 review approved by Steven Dec 26, 2026) — Primary-source audit of 14 medical, post-op, trauma, and LA-complication modules + FIND.cardiac DES deferral

Primary-source audit and sign-off of 14 modules (`dm`, `htn`, `renal`, `liver`, `preg`, `steroid`, `pain`, `calltri`, `ao`, `bleed`, `nerve`, `trauma`, `dentotrauma`, `lacx`; `SIGNED`: **23/50 → 37/50**) plus Steven’s `FIND.cardiac` `cvWin` update adding a `"Past full window"` (`cvWin='past'`) exit path and enforcing the full 2024 AHA/ACC DES elective deferral window without `cvDes`. Reviewed pre-PR by Claude Opus 5.5 via Antigravity (all P2/P3 source and wording catches resolved before release). **Automated software checks do not establish clinical validity; no independent external clinician peer review is recorded yet.**

- **Clinical safety & guideline updates.**
  - **`FIND.cardiac`:** removes `cvDes` from `qs` and adds a 4th `cvWin='past'` option (`Past full window`: `≥6 mo CCD DES / ≥12 mo ACS DES; or ≥60 d MI / ≥3 mo stroke/VTE without DES` → `modify`). For `cvType='recent'` and `cvWin='m3p'` (`>3 months`, unconfirmed), non-urgent cases (`urg !== 'urg'`) return `defer` (`prov=true`) pending DES indication and exact date (`≥6 mo CCD / ≥12 mo ACS`), and `urg==='urg'` returns `modify` with cardiology timing/antithrombotic confirmation.
  - **`dentotrauma` (IADT 2020):** keeps `oRep` aligned with Fouad 2020 / AAPD 2025 (**passive, flexible splint** 2 weeks for isolated avulsion; **more rigid splint ~4 weeks** with associated alveolar or jaw fracture) and updates systemic antibiotics to amoxicillin or penicillin first choice (7 days), with doxycycline as an alternative at **≥12 y only** (avoid `<12 y` due to permanent tooth discoloration; penicillin-allergic `<12 y`: age-appropriate non-tetracycline alternative). Keeps `oAlv` (isolated alveolar fracture) as a passive, flexible splint for 4 weeks per Bourguignon 2020 (`iadtfx`). Removes secondary `oep` references.
  - **`dm.oOk`:** removes the unsupported textbook routine-antibiotic suggestion (`Filippi`) in favor of optimizing glycemic control and individualizing infection prevention and healing follow-up with the team.
  - **`nerve`, `lacx`, `htn`, `liver`, `renal`, `trauma`, `calltri`, `bleed`:** cites `calaNerve` + `meyer11` on `nerve.oOne` (1-month early-assessment checkpoint for complete anesthesia) and `nerve.oObs`, and `suhaym21` (50(6):820–829; **2-, 3-, and 6-month** cutoffs) + `meyer11` on `nerve.oThree`; adds `jenyon20` (immediate parotid facial palsy) with `tzermp12` (`src2`) on `lacx.oPalsy`; cites `garisto10`+`kodsi` (`lacx.oPar`), `asraLast` (`lacx.oLast`), `ahaHbp25` (`htn.oEr`), `aasldPal` (`liver.oDec`), `proctor05`/`nkfpain` (`renal`), and `fxabx` (`trauma.oFace` `src2`); aligns `calltri` (`mcgill`, `hsdm`) and `bleed` (`mcgill`, `txa`, `cochTxa`, `sdcepFull`, `chest`) citations.
- **Primary `SRC` additions & upgrades.** Adds `iadtPrim` (Day et al., *Dent Traumatol* 2020;36:343–359, PMID `32458553`; registered in `SRC_GL`), `suhaym21` (Suhaym & Miloro, *IJOMS* 2021;50(6):820–829, PMID `33168370`), `meyer11` (Meyer & Bagheri, *Atlas OMFS Clin North Am* 2011, PMID `21277501`), `septHem25` (Jackson, Jia & Edafe, *J Laryngol Otol* 2025;139(3):153–159, PMID `39434415`), `garisto10` (Garisto et al., *JADA* 2010, PMID `20592403`), `jenyon20` (Jenyon, Panthagani & Green, *BMJ Case Rep* 2020, PMID `32900723`), and `tzermp12` (Tzermpos et al., *Anesth Prog* 2012, PMID `22428971`). Upgrades `ada24` (PMID `38325969`), `aotx` (PMID `36156769`), `aoprev` (PMID `23235637`), `canth` (PMID `32491408`), `fxabx` (PMID `37309842`), `iadtfx` (Bourguignon et al., PMID `32475015`), `needle` (PMID `24471054`), and `aapdav` (Fouad et al., PMID `32460393`, keeping AAPD 2025 flowsheet URL); marks `aae26` as newsroom notice checked (full guideline text not yet reviewed). Removes private Drive/Readwise and secondary `oep`/`steroid`/`dialysis` citations from all 14 audited modules (keys remain defined in `SRC` for `tests/feature-baseline.json` compatibility); refreshes `chk` dates to `2026-12-26`.

## v3.77.0 — Dec 26, 2026 (Batch 19 review approved by Steven Dec 26, 2026) — Primary-source audit of v3.75.0, preop/sed, and all 36 FIND cards

Primary-source audit and sign-off of `v3.75.0`, the `preop` and `sed` modules (`SIGNED`: **21/50 → 23/50**), and all 36 clinical finding cards (`SIGNED_FIND`: **0/36 → 36/36**), upgrading private/summary citations to public primary sources and fixing CHEST 2022, 2024 AHA/ACC, and SGLT2 wording. **Automated software checks do not establish clinical validity; no independent external clinician peer review is recorded yet; `sed.n3` remains explicitly labeled Author’s practice.**

- **Clinical safety & guideline fixes.** Corrects CHEST 2022 dabigatran interruption (`preop.nBleed`, `FIND.doac`) to `CrCl <50 mL/min: 2 days` (low/moderate-risk) and `4 days` (high-risk), replacing `eGFR <50: 3 days`. Updates 2024 AHA/ACC deferral windows (`preop.look`, `FIND.cardiac`) to `MI ≥60 d`, `DES` elective `≥6 mo` (CCD) / `≥12 mo` (ACS), and time-sensitive `≥3 mo`. Adds `bexagliflozin`/`Brenzavvy` and `sotagliflozin`/`Inpefa` to `FIND.sglt2` `sgAg:'std'` (3-day hold; generic 3-day still asks to identify the agent). Preserves `sed.n3` `mysed` Author’s practice label.
- **Primary `SRC` upgrades & `SIGNED_FIND`.** Adds `nciOnc` (NCI PDQ Oral Complications of Cancer Therapies), `proctor05` (PMID 15723858), `yagiela99` (PMID 10332135), and `cochTxa` (PMID 29963686). Upgrades `chest` (PMID 35964703), `fast` (PMID 36629465), `asamon` (ASA URL), `stopbang` (PMID 26378880), `rood` (PMID 2322523), `aaoms` (PMID 35300956), `giai` (PMID 38724043), `aha` (PMID 33853363), and `sglt2` (`Brenzavvy`/`Inpefa` labels). Replaces `filippi` on `tx` (`onc`), `rad`, and `anemia` with `nciOnc`; `andersson`/`dialysis` on `renal` with `proctor05`/`nkfpain`; `malamed` on `epix` with `yagiela99`. Registers `nciOnc`, `fdaOpBz`, `fdaGaba`, `mtxLbl`, `paxSpc`, `tramLbl` in `SRC_GL` and refreshes `chk` dates to `2026-12-26`.
- **UI & review transparency.** Adds `SIGNED_FIND` (36/36), updates `#fwhy` and `about-view` (`23 of 50 modules, 20 of 20 emergency cards and 36 of 36 clinical finding cards`), and fixes a 4 px header right-edge overflow (`.top .vbtn:last-child`). Approves `v3.75.0` clinical category distinctions under Batch 19.

## v3.76.0 — Dec 25, 2026 (Batch 18 SOS review approved by Steven Dec 25, 2026) — All 20 SOS emergency cards primary-source audited

Primary-source audit and sign-off of the remaining 16 SOS emergency cards and 7 pediatric algorithms (`SIGNED_EM`: **4/20 → 20/20**), clearing all SOS `[verify]` tags and replacing the obsolete `binder` source on `seizure`. **Automated software checks do not establish clinical validity.**

- **Safety caps & boundary fixes.** Caps `PEDS.hypo` D10 bolus at `25 g / 250 mL` (adds ISPAD `0.3 g/kg` max `15 g` oral carb); caps `PEDS.arrest` defibrillation at `200 J` (adds AHA 2025 pediatric AED pads `<8 y or <25 kg`); caps adrenal crisis NS bolus at `1,000 mL` (adult & child, Bornstein et al. 2016); fixes LAST `≥70 kg` vs `<70 kg` boundary and propofol cardiovascular-instability warning (`asraLast`); caps adult full IV succinylcholine at `150 mg` and adds FDA Boxed Warning / MH-myopathy exclusion notes (`lspasm`, `PEDS.lspasm`).
- **Guideline updates & primary sources.** AHA 2025 adult cardiac arrest (`5–6 cm` depth, IV before IO); GINA 2024/2025 bronchospasm (`4–10 puffs`, `2–6 puffs ≤5 y`, `SpO₂ 92–95%`, 911 `<92%`, resolving the prior `≤94%` conflict); ACC/AHA 2025 ACS (`162–325 mg` aspirin, `SpO₂ <90%`, PDE-5 `12/24/48 h` washout); AHA/ACC 2025 HBP (`MAP ≤25%` first hour); WAO/EAACI 2021 HAE on-demand agents (`IV C1-INH, SC icatibant, SC ecallantide`); ESGE 2016 sharp-object endoscopy windows (esophageal preferably within 2 h, at most 6 h; gastric `<24 h`); FDA pediatric naloxone titration (`0.005–0.01 mg/kg`, max `0.2 mg` IV q2–3 min); adult D10 `100–250 mL` alternative (`Moore & Woollard 2005`); anaphylaxis `<15 kg` ampule/`0.1 mg` and adolescent `<18 y` `0.3 mg` JTFPP notes + low-start adult IV infusion; `seizure` single initial IM midazolam dose; `brady` wide-QRS AV block pearl; `mh` non-DHP CCB (verapamil/diltiazem) warning.
- **Primary `SRC` additions:** `asraLast` (PMID 33148630), `gina25`, `born16` (PMID 26760044), `accAcs25` (DOI 10.1161/CIR.0000000000001309), `ahaHbp25` (DOI 10.1161/CIR.0000000000001356), `esgeFb` (PMID 26862844), `ispad22` (PMID 36537534), `d10Hypo` (PMID 15983093); refreshed `chk` dates to `2026-12-25` across audited SOS sources.

## v3.75.0 — Dec 25, 2026 (Batch 19 review approved by Steven Dec 26, 2026) — Clinical category distinctions & AI validation handoff

Fixes clinical-category conflations across decision trees, finding cards, and the on-device Pre-op scanner (triggered by lung cancer + immunosuppressant/chemotherapy being treated as solid-organ transplant) and adds bottom-of-screen zero-PHI AI validation handoff controls. **Automated software checks do not establish clinical validity.**

- **Three-way immunosuppression split (`tx`, `index.html`, `preop-scan.js`).** Distinguishes solid-organ transplant (`sot`), cancer therapy (`onc`: chemotherapy, immunotherapy, targeted agents — CBC/ANC/platelet & irAE guidance), autoimmune biologic/DMARD (`imid`: rheumatology/prescriber coordination, no transplant calcineurin-inhibitor NSAID ban), and other (`oth`: HIV, primary immunodeficiency, HSCT/BMT). Leaves bare `immunosuppressed` and shared agents (`mycophenolate`, `azathioprine`, `rituximab`, `everolimus`) unguessed (`investigate`).
- **Radiation, antiangiogenics & oncology updates (`rad`, `antires`, `preop`, `onc`).** Removes bare `chemotherapy`/`chemo` from `rad.syn`, adds `rtWhen: 'none'`, gates jaw-radiation `RULES` conflicts, excludes distant-site radiation (`chest`, `breast`, `pelvic`, `prostate`) from `f:rad`/`step:preop:d`, narrows `antires`/`preop.d` to VEGF/antiangiogenic agents (not blanket TKIs), and removes bare `everolimus` oncology auto-preset (`Afinitor` vs `Zortress`).
- **Audited false-positive conflations (`index.html`, `preop-scan.js`).** Tightens `anemia` (Hgb/ANC unit thresholds & leukemia remission), `pulm` (active SpO₂/URI/pneumonia/COVID recency), `cardiac`/`antiplatelet` (non-coronary stent filter, negated `without RVR`), `ie` (negated endocarditis), `steroid` (excludes topical creams, eye drops, nasal sprays, Dosepaks/short bursts, chemo-day antiemetics), `liver` (non-cirrhotic `lvDec:'n', lvAct:'n'` branch, HBV vaccine/immune filter), `bleeddx` (drops generic coagulopathy mapping; `oth` → hematology), `allergy` (skips active Peridex, planned LA, `latex-free`), `scd` (hydroxyurea without sickle-cell context → `anemia` CBC check), `substance` (drops bare `slurred speech`), `preg` (non-pregnancy `expecting` and historical `gravida/para`), `seizure` (`szCtrl:'none'` non-epilepsy use), and `rxint` (adds `linezolid`/`rasagiline`, updates methotrexate prescriber note).
- **Bottom-of-screen AI validation handoff (`index.html`).** Adds prominent AI validation buttons on Home, Assessment, Finding, Module (`.fx-hdbar .fx-ai`), and parsed Scan results (`#scan-results`, hidden when empty) opening `#asksheet` (`z-index: 100`) with exact zero-PHI Universal Links (`https://claude.ai/new`, `https://chatgpt.com/`), native Share Sheet handoff to installed AI apps with clipboard fallback, structured-only scan context (never raw `#scan-in`), live PHI detection + 1-tap scrub in `#askq`, and Escape handling that closes only `#asksheet`.

## v3.74.1 — Dec 25, 2026 (merge approved by Steven Dec 25, 2026) — Direct signed .shortcut download fix

Fixes the `"The shortcut URL provided was invalid."` alert when installing a signed `.shortcut` file on iPhone.

- **Direct `.shortcut` download (`index.html`).** Removes the `shortcuts://import-shortcut?url=` redirect (which iOS `WorkflowUI` restricts to `icloud.com/shortcuts/...` links), downloads the signed `.shortcut` file directly (`Files › Downloads` → long-press → `Share › Shortcuts` → `Add Shortcut`), and hands off to Safari when tapped inside a standalone Home-Screen PWA.

## v3.74.0 — Dec 25, 2026 (merge approved by Steven Dec 25, 2026) — Multi-tab EHR scan, Hybrid AI+OCR recall, zero-PHI lab recency & deep presets

Takes Compass Scan further for multi-tab desktop EHR monitors (Meds, History, Vitals/Labs across 2–3 screens) with zero backend, zero telemetry, and zero PHI persistence. **Automated software checks do not establish clinical validity.**

- **Multi-tab stacking (`Paste next tab`) & Domain Coverage Strip (`#scan-coverage`).** Merges 2–3 desktop EHR tabs (`--- TAB ---`) without resetting earlier findings, displays tab count and captured domain pills (`Meds`, `History`, `Vitals/Labs`, `Allergies`, `Plan`), isolates competing weights as unselected conflicts, and resets section context between tabs so headers never leak.
- **Hybrid AI + raw OCR recall (`---RAW---`).** Parses `OMS-SCAN` alongside raw Vision OCR so rare drugs missed by Apple's 3B On-Device model (*Evenity, Mestinon, Brenzavvy, Firazyr*, etc.) are still caught deterministically without duplication while keeping `source: 'ai'`.
- **Zero-PHI in-memory relative lab recency.** Computes `inrAge`, `pltAge`, and `a1cAge` from relative phrases or calendar dates before Safe Harbor date scrubbing, preserves only the zero-PHI bucket across **Scrub 18 HIPAA identifiers** and Apply, and never leaks calendar dates.
- **Deep explicit-only auto-presets (~20 sub-questions).** Pre-fills unambiguous follow-up fields (`doac` `ap`/`doacTime`, `antires` `arInd`/`exposed`/`arSteroid`, `steroid` `stRisk`, `antiplatelet` `stent`, `cardiac` `cvWin`, `rad` `rtWhen`/`rtDose`/`rtChemo`, `cied` `cdType`/`cdDep`, `bleeddx`, `renal` `dial`, `plt` trend/cause, `dmrx` `dmT1`/`dmHypo`, `epix`, `rxint`, `mh`, `hae`, `glp1`, `pulm` `osa`, `cnsdep` `cdResp`) while keeping bare `denosumab` and bare `asthma` unguessed.
- **In-scanner context quick-chips (`#scan-quick-ctx`) & `v2` staging.** Offers 1-tap `proc` and `anes` chips when absent (live preview, zero mutation before Apply), sets `step:preop:e`, and pre-stages `S.v2` modifiers (`ant`, `sed`, `proc`, `grf`, `sin`) on Apply.
- **1-tap signed iPhone Shortcuts (`shortcuts/`).** Ships native `AEA1`-signed `Compass-Scan.shortcut` (Multi-Tab Hybrid AI+OCR) and `Compass-Scan-Instant.shortcut` (Instant `<0.5s` OCR), both supporting Share Sheet PDFs/images, multi-tab camera capture in RAM (never saved to Photos), and `Local Only` clipboard privacy.

## v3.73.0 — Dec 25, 2026 (merge approved by Steven Dec 25, 2026) — Pre-op scan: fewer wrong deferral suggestions

Proposal-only parser changes in `preop-scan.js`. Nothing else changes: no doses, pathway steps, SOS cards or patient handouts.

- **Past or resolved events go to Investigate, not Unstable (step a).** A history-of, past, resolved or dated (2 years or more) mention of DVT/PE, hypertensive urgency or crisis, intoxication or withdrawal, or a resected pheochromocytoma no longer pre-selects step a.
- **AV block.** Only high-grade block (Mobitz II, third-degree, complete, high-grade) pre-selects step a; first-degree and unqualified AV block route to Investigate.
- **Liver.** Newborn jaundice and a bare “decompensated” with no liver context no longer pre-select step a. Decompensated cirrhosis still does, even when the mention is historical.
- **PE.** “New”, “acute” or “recent” PE is now recognized and pre-selects step a.
- **Rules Steven approved on Dec 25, 2026:** the 2-year cutoff for “dated”, the AV block threshold, and keeping historical decompensated cirrhosis at step a.

## v3.72.0 — Dec 24, 2026 (merge approved by Steven Dec 25, 2026) — Focused iPhone On-Device Apple Intelligence & Siri Shortcut scan

Simplifies the screen scanner around **iPhone On-Device Apple Intelligence + Siri** (`"Hey Siri, Compass Scan"`), sending Apple's local model every OMS Compass decision parameter plus HIPAA Safe Harbor de-identification rules, removing Consumer Claude / Claude API / BAA clutter from `#scansheet`, and making the Shortcut setup guide as easy as possible. **Automated software checks do not establish clinical validity.**

- **On-Device Apple Intelligence / Siri prompt (`PREOP_SCAN.SIRI_PROMPT`).** Sized cleanly for iOS 26's local model budget; explicitly instructs de-identification (names, DOBs, dates, addresses, ZIPs, phones, emails, MRNs, providers/clinics; ages `>89` capped to `90+`), explicit units, family-history and past-med rules, never assuming unseen items negative, and structured `OMS-SCAN` output across `Age/Sex`, `Weight`, `Plan`, `Meds`, `Conditions`, `Vitals`, `Labs`, `Allergies`, `Airway`, and `STOP-Bang` (plus `OMS-SCAN: none`).
- **`OMS-SCAN` extraction & backwards-compatible `CT2;`.** Parses markdown-formatted `OMS-SCAN` blocks into `On-device AI — verify` proposals (leaving `S` untouched before Apply, never auto-finalizing Pre-op, never emitting `No` for risk steps), normalizes `90+` and leaked ages `≥90` to `90` with a Safe Harbor note, drops `N/A` placeholders from unrecognized terms, and keeps `CT2;` parsing compatible.
- **Dead-simple 5-step Siri Shortcut guide (`#scan-shortcut`).** Removes `#scan-claude` and all Claude/BAA controls; places **1. Copy On-Device AI prompt** and **2. Copy `#scan` link** at the top above a clear 5-step iOS 26 recipe (`Shortcuts` → `Compass Scan` → `Take Photo` in memory → `Extract Text from Image` → `Use Model [On-Device]` → `Copy to Clipboard` → `Open URLs #scan`) plus the 4-action OCR fallback for older iPhones.
- **Retained Safe Harbor scrubber & smart Paste.** Keeps all 18-identifier HIPAA Safe Harbor scrubbing, strict unit checks, prototype/XSS hardening, and automatic clipboard wipe; `OMS-SCAN` / `CT2;` Paste replaces `#scan-in` cleanly while plain Paste still appends.
- **Tests & zero bloat.** Replaces `tests/acceptance-ct2-ai-scan.cjs` with `tests/acceptance-ondevice-siri-scan.cjs`. Zero new dependencies, zero backend, zero storage writes.

## v3.71.0 — Dec 24, 2026 (merge approved by Steven Dec 24, 2026) — Unified `CT2` AI extraction & HIPAA Safe Harbor de-identification

Adds one shared, strictly validated **`CT2;`** AI-extraction format, an upgraded **HIPAA Safe Harbor (18-identifier)** scrubber, and a **Safe-Harbor-gated Claude handoff** inside `#scansheet`, supporting all three chairside capture paths (iOS 26 `Use Model` On-Device, Consumer Claude Pro/Max after visual Safe Harbor verification, and HIPAA-BAA Claude API). **Automated software checks do not establish clinical validity.**

- **Unified `CT2` AI extraction importer (`preop-scan.js`).** Auto-detected on Paste (standalone or prose-wrapped), clearly badged **`AI-extracted — verify`** on proposals and `#scan-ai-note`. Imports `ctx`, all 36 finding IDs + validated presets, unit-checked labs, STOP-Bang clues (without `sbTouched`), positive-only Pre-op steps, and allergies; caps `age=90+` safely. Never emits `No` for Pre-op risk steps, never auto-finalizes Pre-op, refuses unitless weight/platelets/A1c, comma decimals, and CrCl, and hardens against prototype pollution and DOM injection.
- **Upgraded HIPAA Safe Harbor (18-identifier) scrubber.** Detects and strips unlabeled ALL-CAPS EHR banners, titled/provider/clinic names, street addresses & `City, ST ZIP+4`, spelled-out and numeric calendar dates (keeping clinical years like `MI 2018` and relative durations like `3 weeks ago`), caps ages `>89` to `90+`, and strips phone/fax, email, URLs/IPs, SSNs, and MRN/account/policy/Rx/device IDs while avoiding false positives on clean clinical acronyms (`SAVR, TKA, TAVR, HTN`).
- **Safe-Harbor-gated Claude handoff (`#scan-claude`) & smart `CT2` Paste.** Starts collapsed; blocks Copy/Open until text is scrubbed and visually confirmed (`[data-scan-sh-ok]`), automatically resets confirmation on any edit, and reminds clinicians that consumer Claude has no HIPAA BAA. `CT2` Paste cleanly replaces `#scan-in` and Apply wipes the clipboard (plain non-`CT2` Paste still appends).
- **Unified 3-path iPhone Shortcut guide (`#scan-shortcut`).** Preserves the 4-action Apple Vision OCR recipe (no Camera Roll/Photos save) and adds Path 1 (`Use Model → On-Device`, zero cloud/BAA), Path 2 (Consumer Claude Safe Harbor), and Path 3 (HIPAA-BAA Claude API) with 1-tap **Copy `#scan` link** and **Copy AI `CT2` prompt**.
- **Offline & zero bloat.** Zero new dependencies, zero backend, zero storage writes, and works offline after one visit via the existing Service Worker precache.

## v3.70.0 — Dec 24, 2026 (merge approved by Steven Dec 24, 2026) — Full-page EHR capture via `#scan` & iPhone Shortcut

Works around iOS keyboard **AutoFill › Scan Text** limiting capture to a few lines by adding a zero-PHI `#scan` deep link and a 1-tap Apple Vision Shortcut workflow that reads an entire EHR monitor or printed page on-device in under a second without saving photos to Camera Roll or iCloud Photos. **Automated software checks do not establish clinical validity.**

- **Zero-PHI `#scan` deep link.** Opens the full-screen scanner on cold boot, after fresh first-use acknowledgment, and on warm navigation (re-focusing **Paste full page** without closing if already open). Immediately wipes `#scan` and any accidental `#scan=...` / `#scan?...` payload unread; blocked in Staff and SOS-only views and safe if `preop-scan.js` fails to load. Closes cleanly on Back, Escape, or Close.
- **Prominent Paste & automatic clipboard wipe.** Adds a top **Paste full page / screen** button above `#scan-in` with graceful fallback when clipboard access is denied, and best-effort clears the clipboard (`writeText('')`) on Apply and Close when text came from the clipboard.
- **iPhone Full-Page Shortcut setup guide (`#scan-shortcut`).** Collapsed by default inside the scanner; documents the 4-action Apple Shortcut (`Take Photo` in memory → `Extract Text from Image` → `Copy to Clipboard` → `Open URLs` `#scan`, noting photos never save to Photos/Camera Roll) with a 1-tap **Copy `#scan` link** button.
- **Offline & zero bloat.** Zero new dependencies, zero backend, zero storage writes, and works offline after one visit via the existing Service Worker precache.

## v3.69.0 — Dec 24, 2026 (merge approved by Steven Dec 24, 2026) — Comprehensive pre-op clearance, 13 systemic assessments & streamlined EHR screen-capture scan

Expands **Pre-op clearance**, **Assessment**, cross-finding reconciliation and on-device **preop-scan.js** to catch high-lethality systemic, organ-disease, allergy/HAE, hematologic, endocrine, neuromuscular and anesthesia-risk conditions before surgery, and streamlines the EHR screen-capture-to-decision workflow. **Automated software checks do not establish clinical validity.**

- **Expanded Pre-op pathway (`a → b → c → d → d2 → org → e → sedFit → f → g`).** Sharpens Step 1 across cardiac, airway/lung, endocrine/heme/organ and neuro/acute triggers; adds step `org` (`nOrg`) for organ disease, chronic steroids, pregnancy, severe allergy/HAE, sickle cell, MG, epilepsy, CIED and high-risk meds; adds step `sedFit` (`oSedRisk`) for office-sedation exclusions (ASA IV, age <13 y / weight <40 kg, MH susceptibility, active URI/asthma flare, non-NPO and escort); updates the healthy-adult shortcut to “No to all 7” and enriches the 10-system “What to look for” checklist and `Office sedation plan` hints.
- **13 new primary-source-backed Assessment finding cards (23 → 36 total).** Adds `cardiac`, `pulm`, `liver`, `preg`, `thyroid`, `scd`, `anemia`, `hae`, `mh`, `mg`, `seizure`, `allergy` and `substance`, plus biologic/immunosuppressant matching on `tx` (`Humira`/`adalimumab`, `rituximab`, TNF/JAK inhibitors) and `cilostazol`/`cangrelor` on `antiplatelet`. Every new card preserves `Unknown` ≠ `Proceed` and cites verified public primary sources (no `[verify]` tags, zero draft-gate gaps).
- **Cross-finding safety reconciliation & handout protection.** Suppresses routine ibuprofen and generic pain handouts (`en`/`es`/`kea`/`zh`) in liver disease, pregnancy and heart failure; warns on `mg + ie` (avoid macrolides/fluoroquinolones) and `mh + sedation` (no succinylcholine/volatiles); defers elective oral surgery in HAE without confirmed IV pdC1-INH short-term prophylaxis; detects Pre-op screen contradictions for `a`, `org` and `sedFit`.
- **Upgraded on-device `preop-scan.js` & streamlined screen-capture workflow.** Adds a 1-tap Home scan button, live read-only Decision Preview (`#scan-preview`, never resolving to `Proceed`), **Paste** and **＋ Next screen** multi-screen capture buttons, dental/EHR checkbox (`[x]`/`☑`/`[ ]`/`☐`) and questionnaire negation handling, `Family History` isolation (retaining MH/HAE/bleeding/sickle cell), remote vs recent MI/stroke filtering, explicit-only auto-presets, broader abbreviations/lay terms, table-pipe normalization, height+weight BMI calculation, and strictly unit-checked critical vitals/labs (`SpO₂ <92%`, `HR <45` or `>120`, `Temp ≥100.4°F / 38.0°C`, `Hgb <8 g/dL` with bare `Hgb` refused, `ANC <1,000/µL`, `K⁺ <3.0` or `≥5.5 mEq/L`, `glucose <70` or `≥300 mg/dL`, `BMI ≥40` + sedation, pediatric sedation `<13 y / <40 kg`, `INR ≥4.0`, `platelets <50 k/µL`). Requires `severe`/`critical`/`symptomatic` AS/MS/PH and explicit uncontrolled/thyrotoxic evidence before raising `step:preop:a`, and keeps zero AI/network/PHI storage.
- **Primary sources added / updated.** Adds `hae21` (WAO/EAACI 2021), `mhausSafe` (MHAUS), `ashScd` (ASH 2020), `mgfa20` (MGFA 2020), `aabb23` (AABB 2023), `asraCan` (ASRA 2023), `thyPeriop`, `pulmPeriop`, `uriPeriop` and `epil25`, and updates `acc` to the 2024 AHA/ACC *Circulation* DOI.

## v3.68.0 — Dec 23, 2026 (merge approved by Steven Dec 23, 2026) — On-device Pre-op med-list & history scan

Adds an optional **Scan med list** button in **Pre-op clearance** and **Assessment** (hidden in Staff and SOS-only views) that opens a full-screen dialog using iPhone/iPad **AutoFill › Scan Text** (Apple's on-device camera OCR) or pasted EHR text. Pure deterministic rules in the new `preop-scan.js` run in memory only: zero AI calls, zero network, zero storage writes, and zero raw text saved or copied into notes.

- **Clinician-confirmed proposals only.** Extracts medications, multi-drug combinations (aspirin + another antiplatelet → DAPT; multiple CNS depressants → multi; multiple `rxint` drugs keep every flag), labs (strict units; comma decimals and missing units rejected or left unrecorded; competing results never auto-selected), weights (explicit `kg`/`lb`), BP `≥180/110`, high-risk IE conditions, STOP-Bang clues, allergies and unrecognized drugs.
- **Safety invariants preserved.** Never emits `No` for unseen Pre-op risk steps; hides the “No to all 6” shortcut when scan flags are loaded; pauses on every suggested step with its evidence (never auto-skipping via `sbTouched`); flags common identifiers (name labels, DOB/dates, MRNs, SSNs, phones, emails) with one-tap **Strip identifiers**.
- **Offline & graceful fallback.** Precached by `sw.js` (now 12 core files). If `preop-scan.js` fails to load, the scan buttons disappear and Pre-op clearance works in full. No doses, clinical rules or patient handouts change.

## v3.67.0 — Dec 23, 2026 (merge approved by Steven Dec 23, 2026) — “Show me” pictures

Steven chose all five pictures and both wording changes on the diagram review page, and the acceptance checklist, on Dec 23, 2026. No dose, other SOS step, pathway or patient handout changes.

- **Five original drawings**, opened full screen by a “Show me” button and kept in the new `diagrams.js`. Larson maneuver (Laryngospasm); jaw thrust and mask seal (Laryngospasm, Oversedation / apnea); seven nerve-risk signs (Third molars); where jaw lesions tend to sit, and normal finding or lesion (Jaw radiolucency differential, Jaw lesion). The two airway pictures also open in drills.
- **Laryngospasm wording, adult and child.** Says where to press: “behind both earlobes, as high as you can go, in toward the skull base”. Replaces “behind the ramus at the styloid notch” on the adult card; the child card gave no location.
- **Nerve-risk note.** Drops “any one raises the risk about five-fold”. A 2026 meta-analysis gives diversion about 5% to 25% and darkening about 6% to 15%; interruption is less certain.
- **Sources.** 19 new entries. Larson 1998 is labeled as read in a reproduction, not in the journal; two case papers are labeled “Abstract only”.
- **Using it.** A running emergency or drill timer stays in view over the picture. Close, Escape and the phone’s back close only the picture. Nothing is saved. If `diagrams.js` does not load, the buttons are absent and every card keeps its full text.
- **Tests.** `tests/acceptance-diagrams.cjs` covers the above and pins every drawing; it runs in CI.

## v3.66.0 — Dec 22, 2026 (merge approved by Steven Dec 22, 2026) — Review batch 17: published sources replace private notes

Steven approved all 12 sheets on the batch 17 review page on Dec 22, 2026, with no notes. Nine recommendations cited only his private lecture or board notes. Gemini read the sources separately before he saw them and changed several drafts. Papers read only as abstracts are labeled that way in the source list. No pathway step moves, and no SOS card, dose or patient handout changes.

- **Possible vascular lesion (Biopsy).** Stop applies to biopsy, aspiration and extraction. Soft tissue: Doppler, then MRI/MRA. In bone: contrast CT or CTA. Suspected high flow: refer for catheter angiography.
- **Jaw radiolucency.** The banner adds a vascular warning. Brown tumor: check calcium, PTH and kidney function; a high PTH raises suspicion even if calcium is not high (the app said to look for high values of both). Periapical lesions: test the pulp, re-image after treatment, biopsy if persistent, enlarging or atypical. Nasopalatine cyst: 6 mm raises suspicion but a normal canal can be wider. Stafne: lingual opening on CBCT, periodic radiographs. OKC is "formerly KCOT"; CEOT and ameloblastic fibroma are marked less common.
- **Mandible fracture.** ORIF: at least 3 (preferably 4) screws per side, at least 7 mm from the fracture; marginal mandibular nerve sometimes more than 2 cm below the border (was "1 cm"); incision 2–3 cm below. Removed for lack of a usable source: "~3.8% complications" and "≥7° divergence". Closed treatment: minimally displaced comminution only; significantly displaced comminution goes to ORIF. Condyle: adults short elastic MMF, children early function without MMF, with a follow-up schedule. Pregnancy is no longer an automatic reason to choose ORIF.
- **Peri-implantitis.** Implant fracture is a removal trigger. A note separates "remove" (mobile or fractured) from "decide with the patient", with replacement survival (about 86% in one review).
- **Matching lines, approved with the acceptance checklist.** The Jaw lesion banner and the "Next" line under each radiolucency result add extraction; the Ref lines on nasopalatine cyst and giant cell granuloma match; "from board-review notes" is removed under the radiolucency list.
- **Side effect.** These outcomes now show in full in Colleague mode instead of behind the author section, and the vascular stop joins the Resident flashcards, because both follow the source type.
- **Review dates.** No module's review date changes: this batch reviewed single recommendations, not whole modules.
- **Tests.** `tests/acceptance-batch17.cjs` covers the above and runs in CI.

## v3.65.0 — Dec 22, 2026 (merge approved by Steven Dec 22, 2026) — Trust release: About page, accurate review status, honest source links, SOS-only view

No doses, thresholds, clinical steps or patient instructions change.

- **About page.** An About button replaces "DRAFT" at the top of Home and every tab; modules and finding cards link to it at the bottom. The page says who writes Compass, how content is reviewed, what has not been done (no independent clinician review is recorded), how AI is used, conflicts of interest, and a named contact. Counts of reviewed modules, SOS cards and checked sources are computed from the app itself. Problem reports now go to that contact instead of a relay address.
- **Accurate review status.** Every module and SOS card shows either "Reviewed by S. Young, DDS" with the date of its recorded item-by-item review (21 modules, 4 SOS cards) or "No item-by-item review recorded". Outdated draft wording is removed.
- **Private sources.** Colleague mode no longer links to private Drive or Readwise pages. The sources stay listed as "not publicly available" ("no public link" for textbooks). Author mode keeps the links. The AAOMS dysplasia paper now links to its DOI.
- **Patient links name their practice.** App links always carry the practice. Colleague mode with no office phone offers no patient link or QR code. A damaged practice code shows no phone number rather than another practice's. Links with no code still open as Dr. Young's, so printed QR sheets keep working.
- **SOS-only view.** Offered on the first-use screen and in Settings: the emergency cards, unchanged, and nothing else. One tap opens full Compass, which stays the default. It is stored in the existing staff-view setting.
- **Links into an open app.** Following a tab link such as `#about` while Compass is already open now opens that screen; before, it was read as Back, which could remove the last answer in a decision.
- **Tests.** `tests/acceptance-trust.cjs` covers the above and runs in CI.

## v3.64.0 — Dec 22, 2026 (merge approved by Steven Dec 22, 2026) — SOS accessibility, stress-proof layout, and clean-install offline resilience

An accessibility, readability, emergency-ergonomics and offline-reliability pass across the SOS tab, Service Worker and patient handouts page. Zero clinical content, doses, SOS card wording or storage rules change (zero new `localStorage` keys).

- **SOS contrast and readability.** Added dedicated `--sos-sub` subtitle color across Light, Dark and High-Contrast themes, bumped dark-mode `--accent` from `#4fb8a5` to `#56c4b0` for AAA contrast on cards, strengthened focus rings to 3 px, added numbered red step badges (`16 px` body steps) and distinct `vol-warn` / `vol-exp` callouts for multi-strength, missing-strength and expired cart vials, plus a quick **High contrast** toggle beside the SOS filter (with matching light `theme-color`).
- **44 px touch targets and phone layout.** Lifted every interactive SOS element to at least 44 px tall (header version button, collapsed event-log summary, source links, vial-note link, filter clear button and per-card **Close card** / **All cards ↑** controls). Compacted the weight bar on SOS and removed double-stacking of sticky bars when an emergency timer is active.
- **Stress-proof emergency ergonomics.** Added a quick-filter search bar (`Filter cards: dantrolene, stridor…`) with polite match announcements, **Collapse open cards**, in-place jump chips that keep typed `#sr-note` text, move focus to the card summary, scroll cleanly below sticky headers and never reopen a closed card on weight edit. Added a fixed live emergency dock (`#sr-dock`) when scrolling down during a running timer or drill (showing elapsed time, weight/pediatric status, `Log ↑`, and 911 — never a `tel:` link in drill mode). Preset log chips show checkmarks and repeat counts, with polite live-region announcements.
- **Clean-install iPhone offline and lie-fi resilience.** `sw.js` precaches with cache-busting reloads, adds bounded network-first timeouts (2.5 s) when a cached copy exists so weak/stalled cellular falls back cleanly, reads its own versioned cache first to prevent version skew while an update waits, wraps cache writes in `e.waitUntil` for iOS WebKit, handles missing trailing slashes on `/handouts`, and supports clinician-triggered `SKIP_WAITING` updates. `handouts/index.html` adds light/dark `theme-color`, safe-area top inset for the sticky call button, and registers the Service Worker on HTTPS and localhost.
- **Settings Offline readiness card.** Shows live online/offline state, cached core-file count (`10 of 10`), Home Screen install hint, **Check offline readiness**, and a safe **Apply waiting update** button hidden whenever patient data or an active SOS timer is open. Live `#offl` badge switches to `Offline · cached` when offline.
- Codex review fix: allow applying a waiting Service Worker update after an SOS timer has ended (blocking only while a timer is actively running so ended incident logs are not forced to be erased first).
- Browser suite section 57 (contrast, semantics, tap targets, overflow, stress-proof interactions, clean-install offline without reload, lie-fi recovery, `handouts/` cold install and safe waiting update).

## v3.63.0 — Dec 21, 2026 (merge approved by Steven Dec 21, 2026) — Drill rotation and Resident mode

Builds on the AAOMS-mapped Readiness records and SOS/Decide teaching content to add drill rotation and an in-memory Resident study mode. Office and study state only: no clinical content, doses, SOS cards or storage rules change (zero new `localStorage` keys).

- **Drill rotation.** Inside `SOS › Readiness › Drill logbook`, suggests the never-drilled or longest-ago SOS scenario (excluding future-dated backup rows), shows scenarios drilled (`N of 20`), reports undrilled office rooms from debriefs and unlogged team roles, cycles suggestions in place, and starts a timed drill on the chosen card (refusing to interrupt an active emergency timer or overwrite an un-cleared ended run). Inspection packet Section 4 adds a concise drill-rotation summary line.
- **Resident mode.** Reachable from Settings (collapsed on Home), the card below Readiness on SOS (hidden in Staff view), or `#resident`. Blocked in Staff view. Three tabs, all built live from Compass's reviewed content with zero invented questions or doses:
  - **Quiz:** 20 SOS recognition + 12 pediatric SOS safety questions (`All`, `SOS recognition`, `Pediatric SOS` decks), live score, deterministic shuffle, and full vetted protocol reveal (keeping clinical `S.wt`/`S.pf` untouched).
  - **Flashcards:** 20 SOS cards with 5 isolated practice-patient presets (`Adult · mg/kg`, `Adult · 70 kg`, `Adult · 100 kg`, `Child · 6 y, 20 kg`, `Child · 10 y, 35 kg`) plus 16 guideline/evidence urgent-triage cards from Decide, with Reveal / Got it / Review again / Reset deck.
  - **Drill practice:** rotation coverage, next-in-rotation or random scenario picker, practice-patient presets, optional Blind mode (hides the title and starts the SOS drill with cards collapsed), and a shortcut to office setup for graduating residents.
- Codex review fix: aligned the Pediatric SOS quiz prompt with the SOS pediatric rule (`age <12 y, or <18 y / age unknown and <40 kg`).
- Browser suite section 56 (34 checks).

## v3.62.0 — Dec 20, 2026 (merge approved by Steven Dec 20, 2026) — One-click inspection packet

Builds on the AAOMS-mapped Readiness records from v3.58.0–v3.61.0 to assemble one print-ready inspection binder packet. Office data only: no clinical content, doses, SOS cards or storage rules change.

- **One-click inspection packet.** Under SOS › Readiness › Inspection packet · for the binder (and at the top of the guided setup actions), **Print inspection packet (PDF)** formats a cover sheet and five paginated, AAOMS-mapped sections: (1) personnel and certifications with standing team roles and 911 details, (2) equipment checklist and dated equipment checks, (3) crash cart, AAOMS drug categories and MHAUS dantrolene notes, (4) full mock-drill logbook (no 12-drill cap) with team and debrief columns, and (5) yearly SOS protocol review with signature lines.
- **Cover summary and pre-inspection check.** Displays the practice header/logo, 911 response profile, a section status table, an open-items checklist derived from the app's existing thresholds (never flagging optional DAANCE, PALS or simulation training as missing), and Surgeon/Medical Director plus Evaluator/Reviewer sign-off lines.
- **Optional SOS wall posters.** An **Include 20 SOS wall posters in packet** toggle button (touch-friendly, `aria-pressed`) appends all 20 adult wall posters after Section 5; leaving SOS resets the toggle. **Print wall posters only** remains available.
- **Print polish and safety.** Uses a sanitized dated PDF filename (`document.title`), restores it and cleans up `rd-printing` on `afterprint` (no 1-second timeout clipping open print sheets), repeats table headers across page breaks, avoids splitting rows/boxes across pages, and runs a patient-detail screen across every typed field printed in the packet before printing.
- **Copy as text.** Adds `OFFICE & 911 DETAILS`, `OPEN ITEMS BEFORE INSPECTION`, `EQUIPMENT CHECKS`, and applicable MHAUS warning/stock lines while keeping existing headings intact.
- Codex review fixes: missing required ACLS/BLS certifications are flagged even when other certifications (such as optional DAANCE) are entered; future-dated drills are excluded from the 12-month drill count and 90-day reminder in both the packet and `drillFreq()`.
- Browser suite section 55 (20 checks).

## v3.61.0 — Dec 20, 2026 (merge approved by Steven Dec 20, 2026) — Review batch 16: a starter crash-cart list

Steven approved all seven sheets on the batch 16 review page on Dec 20, 2026. His one note, on the antihypertensive sheet, was "Hydralazine in asthmatics", so that item reads "Labetalol (hydralazine if asthmatic)". Gemini cross-checked every source before he saw it and changed three things in the first draft: ephedrine fills the vasopressor slot (state rules list it separately from epinephrine), no vial strengths are pre-filled (a guessed strength would put wrong volumes on the SOS cards), and sterile water joins dantrolene.

- **Start from a list.** An empty crash-cart list offers one button that adds 15 items, each tagged with its AAOMS inspection category (13 of 13 tagged at once): ephedrine; epinephrine for IM use (anaphylaxis); hydrocortisone (Solu-Cortef); albuterol inhaler with spacer; succinylcholine; epinephrine for IV use (cardiac arrest); naloxone; flumazenil; diphenhydramine; amiodarone; atropine; nitroglycerin, sublingual; labetalol (hydralazine if asthmatic); dantrolene; sterile water, no preservative (for dantrolene). No strengths, expiry months or quantities. Text: one drug for each AAOMS inspection category, chosen from the drugs Compass's SOS cards use; not an official AAOMS list; state rules vary.
- **Add the other drugs the SOS cards use.** A second button, shown after the starter list, adds 11 more names: EpiPen 0.3 mg and Jr 0.15 mg auto-injectors, glucagon, dextrose 50%, oral glucose gel, aspirin (chewable), midazolam, lipid emulsion 20%, adenosine, phenylephrine, dexamethasone. Names already on the list are skipped.
- **Succinylcholine and dantrolene (MHAUS 2018).** The N/A button now reads "no triggering agents used, including succinylcholine". Marking N/A while succinylcholine is on the list shows MHAUS's 10-minute recommendation; the office still decides. A dantrolene item shows the MHAUS minimum stock (36 Dantrium or Revonto 20 mg vials, or 3 Ryanodex 250 mg vials), the first quantity Compass shows.
- The cart's intro now says "The starter list is a suggestion; edit it to match your cart" instead of "Compass adds no items or quantities". No doses, SOS cards or storage rules change.
- Sources: AAOMS OAE Manual 10th ed. sample inspection form, section D; Florida Admin. Code R. 64B5-14.008(5); Becker DE, Anesth Prog 2014;61(4):171–179; MHAUS 2018 dantrolene statement.
- Browser suite section 54 (21 checks).

## v3.60.0 — Dec 20, 2026 (merge approved by Steven Dec 20, 2026) — Guided office setup and calendar reminders

Steven chose this slice on Dec 20, 2026 (ideas 1 and 3 from the improvement brainstorm). Office data only: no clinical content, doses or cards change. The one new saved item is the switch that hides the Home setup line; Steven approved that storage-list change on Dec 20, 2026 (AGENTS.md and README updated).

- **Set up your office.** A 7-step checklist at the top of SOS › Readiness: practice name, 911 address and call-back phone, team roles, crash-cart list, team certifications, equipment checklist (every row marked) and a first drill. Each step's Done or To do comes from records the device already keeps; Go opens the section and focuses its field. When all steps are done it shrinks to "Office setup complete", with the poster, calendar and sign-up actions still there.
- **Home line.** "Set up your office for emergencies · N of 7 steps" until setup is done. Not now hides it until the app is reopened (memory only, like the Readiness due line). Don't show again hides it on this device, for associates who don't run the office; a button in the checklist brings it back. The switch is a device setting and is not in the backup file. Never shown in Staff view.
- **Add reminders to calendar.** One .ics file made on the device: each cart item on the 1st of the month before it expires, each certification and the next office anesthesia evaluation 60 days ahead, SOS protocol reviews 30 days ahead (cards due the same day share one reminder), a drill every 90 days (8 reminders) from the last drill, and a "Crash cart and equipment check" on the 1st of each month for two years. Steven approved the monthly check on Dec 20, 2026; it is labeled a suggested office routine, not an AAOMS requirement. These are the warning windows the app already shows. Dates already past move to today. Text that looks like a patient detail, including in the practice name, blocks the file. Gemini's code review (10 points, 9 fixed) is noted in the PR.
- Browser suite section 53 (30 checks).

## v3.59.0 — Dec 20, 2026 (merge approved by Steven Dec 20, 2026) — Review batch 15: crash-cart vial strengths shown as mL on the SOS cards

Steven approved all nine sheets on the batch 15 review page (Dec 20, 2026), with no notes. That includes the storage-list change, the IM split thresholds (over 3 mL adult, over 2 mL child) and leaving 503B compounded syringes off the list. Gemini checked every quote against the full DailyMed labels and found two wrong example labels (lidocaine, glucagon) and six safety gaps in the first draft; all were fixed and re-checked in the label text before the review.

- **Vial strengths.** A crash-cart item can be linked to one strength from a fixed list built from FDA label packaging data (DailyMed, Dec 20, 2026): epinephrine, atropine, naloxone, flumazenil, midazolam, lorazepam, diazepam, succinylcholine, propofol, amiodarone, cardiac IV lidocaine, adenosine, the glucagon emergency kit, Solu-Cortef Act-O-Vials, dexamethasone, Dantrium/Revonto, Ryanodex, ephedrine and phenylephrine. Nobody types a concentration. Stored as a fixed ID with the cart item and carried in the backup.
- **Volumes on the SOS cards.** A step that uses a linked drug adds "(= X mL of your Y)". Under 1 mL rounds to 0.01 mL, 1–10 mL to 0.1 mL, over 10 mL to whole mL; no trailing zeros. The mL is calculated from the mg the card shows. Under 1 mL adds "use a 1 mL syringe". No weight: mL/kg. Each card with a volume adds "Volumes use the strength on your cart list. Read the vial label before drawing up." With nothing linked, the cards are unchanged. No dose changes.
- **Route and age rules.** Epinephrine IM from 1 mg/mL and IV/IO from 0.1 mg/mL only; a missing strength is named and no volume is shown. Midazolam IM and intranasal from 5 mg/mL only. Atropine 0.05 mg/mL on pediatric steps only; 1 mg/mL never on pediatric steps ("Use the 0.1 mg/mL syringe"). Two strengths fit one step: no volume. Expired linked items are flagged. IM over 3 mL (adult) or 2 mL (child): "split between two sites"; intranasal: "split between nostrils".
- **Dilution.** Ephedrine 50 mg/mL and phenylephrine 10 mg/mL keep the label recipe and give mL of the diluted solution; ready-to-use 5 mg/mL and 100 mcg/mL say "do not dilute". Amiodarone 150 mg (fast rhythm): in 100 mL D5W over 10 min. Lorazepam IV: dilute with an equal volume. Diazepam: do not dilute.
- **Malignant hyperthermia.** With Ryanodex linked: vial count, 5 mL preservative-free sterile water, orange suspension that never clears, push into a running line then flush, 6 h, extravasation, no extra mannitol (MHAUS). Otherwise the Dantrium text as before. Every version adds a vial check line. Dose unchanged (2.5 mg/kg, MHAUS).
- **Posters and printouts.** Wall posters show fixed-dose volumes only, with "reprint if your cart stock changes". The binder printout lists each item's linked strength.
- **Small pediatric doses.** Diazepam, propofol, succinylcholine and dantrolene show one decimal under 10 mg (for example 1.5 mg, not 2 mg), so the mg and the mL agree.
- Linking a vial never resets an SOS protocol review: volumes are left out of the card fingerprint. This release's step-text changes do reset reviews once, as any protocol edit does.
- AGENTS.md and README storage lists updated. Browser suite section 52 (32 checks).

## v3.58.0 — Dec 19, 2026 (merge approved by Steven Dec 19, 2026) — Review batch 14: readiness mapped to the AAOMS Office Anesthesia Evaluation

Steven approved all six sheets on the batch 14 review page (Dec 19, 2026), with no notes. That includes the storage-list changes for drill debriefs and team certifications, and the 60-day certification warning. Sources:
- AAOMS Office Anesthesia Evaluation Manual, 10th ed., sample inspection form, pp. 8–10.
- AAOMS white paper "Office-based Anesthesia Provided by the Oral and Maxillofacial Surgeon" (2022).

Gemini checked every quote against both PDFs. Wording is paraphrased and cited, because the white paper forbids reproduction without consent. Printouts say "office readiness tool informed by AAOMS guidance, not an official AAOMS form". Office data only; no clinical content, doses or SOS cards changed.

- **Drill count:** "N of 4 in 12 months (AAOMS minimum)" (white paper p. 31), with a reminder after 90 days without a drill. It does not flag calendar quarters; "quarterly" appears only in the executive summary.
- **Drill debrief (optional):** scenario and room, one line for what each role did, a critique and what to improve (white paper p. 37). Screened for patient details; shown in the logbook, the printout's debrief column and the copied text.
- **Drug categories:** each cart item can be tagged with one of the 13 categories in section D of the inspection form. The printout lists each category as tagged or "no item tagged". Dantrolene can be marked "N/A: no triggering agents used".
- **Equipment checklist:** 24 rows grouped as monitors, airway, suction, oxygen, battery backup lighting, IV, room, and "if it applies" (inspection form section C; white paper p. 27). Each row is present, N/A or not checked, and checks are dated.
- **Team certifications:** name or role, with ACLS, BLS, PALS or DAANCE and an expiry month (inspection form section A; white paper p. 2). The office can also record its last OAE date (5-year cycle, p. 28) and AAOMS simulation training (p. 36).
  - Expired certifications, those expiring within 60 days, and an OAE due within 60 days appear on the Home readiness line.
  - DAANCE is never flagged as missing.
- **EMS entry note:** which door or elevator EMS should use, per site (white paper pp. 30, 33; inspection form C.6.c). It appears in the 911 script and on the wall posters, which also name who meets EMS from the "911 and door" role.
- **Office backup** carries all of the above. Older files still restore. A restore fills in missing equipment rows, check dates and drug categories without overwriting what the device already has (Codex review).
- **Fix:** editing a team role no longer redraws the SOS panel when the field loses focus. Before, the redraw could swallow a tap on "Start drill".
- Gemini code review fixes: the scenario field accepts only SOS card titles; months are validated strictly; category, OAE-date and team-role changes update in place instead of redrawing the panel; an open debrief keeps typed text through redraws; the restore preview counts debriefs and dates it adds.
- Tests: 27 new browser checks (1,042 total). The drill summary text changed, and its existing check was updated to match.

## v3.57.0 — Dec 19, 2026 (merge approved by Steven Dec 19, 2026) — Practice setup, drill team roles, SOS wall posters

First slice of the adoption plan Steven chose on Dec 19, 2026: solo and small OMS practices, starting with emergency readiness, under their own name. Office data only; no clinical content changed. Steven approved adding the practice name, logo and team roles to the on-device storage list (AGENTS.md).
- **Practice setup** (SOS › Readiness › Your practice): practice name, logo (scaled to 240 px on the device; PNG or JPEG), office phone (Colleague mode) and 911 address. Names are screened for patient-like details. In Author mode the site name is used when no name is typed.
- **Opt-in sign-up:** a "Tell Dr. Young" email link carrying the practice name. Nothing is sent unless the user sends the email.
- **Team roles for drills:** airway, drugs and IV, 911 and door, recorder (name or role). Shown while a drill runs, saved with each ended drill, and listed in the logbook, copied text and binder printout (new Team column).
- **SOS wall posters:** one printed page per SOS card with the practice name and logo, the 911 script line with address and call-back number, the team and the card's office review status. Steps are the app's adult card text with no weight entered (doses per kg); the footer points to the app's pediatric cards and the crash-cart concentrations.
- **Office backup** includes the practice name, logo, team roles and each drill's team; older backup files still restore.
- Posters always render the adult cards: no weight and no patient age are used, even if a child's details are entered (Codex review). The sign-up link never carries a name the patient-detail screen rejects.
- Tests: 19 new browser checks (1,016 total).

## v3.56.0 — Dec 19, 2026 (merge approved by Steven Dec 19, 2026) — Review batch 13: translation back-check

Steven's decisions on the batch 13 review page (Dec 19, 2026). Instead of a native-speaker check, all 318 translated patient lines (handouts, FAQs, option grids, page labels) were back-translated to English: Spanish and Chinese by Google Translate, Kriolu by Gemini (Google Translate has no Kriolu). Lines that read back with a different meaning are fixed. English text and instructions are unchanged.
- **Español (8):** "adormecimiento al día siguiente" (read as drowsiness) → "entumecimiento (falta de sensibilidad)"; "seno" (read as breast) → "seno maxilar"; "granitos" (read as pimples) → "gránulos" ×4; MRONJ FAQ "No la deje por su cuenta" → "No deje de tomarla por su cuenta"; missing-tooth grid "No se tocan" → "No se les hace nada" ×2; medication-hold notice now says "una precaución con un medicamento"; canine FAQ "Lo descubrimos" → "Lo dejamos al descubierto … guíe el diente"; "zona dormida" → "zona adormecida".
- **中文 (4):** "術後前24–48小時" (could read as before surgery) → "術後最初24–48小時" in all three pain blocks; before-sedation medicines line asks about *your* usual medicines; "不動它們" → "鄰牙不需處理" ×2; option-grid note says surgeon (外科醫師).
- **Kriolu (Gemini):** prison → preson; "tanpa di kikatrizason mole" → "tanpa di sikatrizason froxu"; bridge "mole, rakadu" → "froxu, raxadu"; implant crown "moli" → "froxu o ki ta mexe"; "ofisina" → "klínika" (also the Kriolu call button, "Txoma klínika", on the patient page and in exported text); "na kes purmeru dia"; "na kes purmeru mês"; "denti opostu (di riba o di baxu)"; sedation FAQ heading "Kuze ki bu debe fla-nu"; "presan" → "preson"; "bebe txeu álkool" ×3; "Fuma o uza vape" ×2; "Nóziu/nóziu" → "Enjou (vontadi di vomita)"; "garganta dodu" → "dor di garganta". Gemini called "pesku" (neck) and "pextu" (chest) non-words; that can't be confirmed, so they keep the current word with Gemini's in brackets: "pesku (piskós)" ×5, "pextu (petu)".
- **Translation notice** (all three languages): "Machine translation, checked by back-translation. Ask us if anything is unclear." replaces "Translation draft — clinician and fluent-speaker review required." The app's handout tab notes how each language was checked. Kriolu notice: "Traduson automátiku, verifikadu ku traduson di volta. Purgunta-nu si algun kuza ka sta klaru."

**Tests.** `node tests/preflight.cjs` passes (two new clinical-workflow checks that none of the misread wording returns); browser suite 997/997 locally. Gemini code review: Kriolu call button also said "ofisina" (fixed), notice and "first few months" wording made more natural (fixed). Software checks only; they do not establish clinical validity.

## v3.55.0 — Dec 19, 2026 (merge approved by Steven Dec 19, 2026) — Review batch 12: NSAID wording

Steven's decisions on the batch 12 review page (Dec 19, 2026). Extraction, implant/graft and full-arch handouts, in English, Español, Kriolu and 中文 (clinician app, patient page and the live English v2 dose line).
- **Skip ibuprofen** now lists heart failure and liver cirrhosis, matching the Post-op analgesia module. Heart failure leaves the ask-us-first line. Sources: 2022 AHA/ACC/HFSA heart failure guideline §7.3.7 (NSAIDs in HFrEF, Class 3: Harm); AASLD 2022 decompensated-cirrhosis guidance ("Systemic NSAIDs should be avoided in patients with cirrhosis"). This is stricter than the Rx label ("severe heart failure") and the OTC label (ask a doctor), on purpose: patients rarely know their ejection fraction or cirrhosis stage.
- **New line after the Tylenol line:** "If you have to skip both, call us for a pain plan." Gemini's check found that a patient with cirrhosis would otherwise read "skip ibuprofen" next to "Skip Tylenol with liver disease" and have no painkiller.
- **Ibuprofen daily maximum:** "1,600 mg (8 tablets) because we are directing it; the box says 6 tablets unless a doctor directs." Same 1,600 mg cap as Steven's Dec 13 wording; it now explains the Advil box ("do not exceed 6 tablets in 24 hours, unless directed by a doctor"). The Rx label's mild-to-moderate pain dosing (400 mg every 4 to 6 hours) supports both 1,600 mg here and the clinician side's 2,400 mg.
- **Post-op analgesia, acetaminophen outcome:** "Cirrhosis: AASLD 2022 prefers acetaminophen 500 mg every 6 h, maximum 2 g/day." New source `aasldPal` (Rogal et al., Hepatology 2022;76(3):819–53).
- **Translations:** checked by Google Translate back-translation, per Steven (Dec 19, 2026), instead of a native speaker. Spanish and Chinese read back correctly (one Chinese line was reworded after its first back-translation read "if neither medicine works"). Google Translate does not support Kriolu, so the new Kriolu lines are unchecked [verify].

**Tests.** `node tests/preflight.cjs` passes (two new clinical-workflow checks); browser suite 997/997 locally. Software checks only; they do not establish clinical validity.

## v3.54.0 — Dec 18, 2026 (merge approved by Steven Dec 18, 2026) — Review batch 11: three new pediatric modules

Built from review batch 11 (https://claude.ai/code/artifact/aee48d8c-1234-49a7-a353-0119d23e6530), the last content-gap batch. Steven approved all three sheets with no notes: ship ungated; office care for facial swelling without systemic signs as same-day care with AAPD triage factors for hospital; red box in AAPD wording; RCS 2016 incisor advice left out (Gemini-read only); new Pediatric group. Gemini independently checked every source before he saw the sheets; it found 12 errors in the draft, all fixed before review.

- **New group: Pediatric** (after Preprosthetic & soft tissue).
- **Supernumerary teeth and delayed eruption** (`supnum`; AAPD pediatric oral surgery best practice): primary mesiodens usually left; unerupted permanent mesiodens extracted in the mixed dentition, ideally once adjacent incisors have two-thirds root development (about 75% then erupt; exposure and orthodontics if not within 6–12 months); other supernumeraries planned with the orthodontist (author routing); eruption failure worked up with the orthodontist (links to the canine module).
- **Mucocele and ranula** (`mucran`; 2025 ranula network meta-analysis; pediatric ranula systematic review; pediatric mucocele series): airway check first; plunging ranula → imaging and OMS or ENT referral; oral ranula → options from marsupialization to sublingual gland excision, no treatment proven superior; mucocele → excision with overlying mucosa and minor glands to muscle, histopathology; otherwise Oral mucosal lesion.
- **Pediatric odontogenic infection** (`pedinf`; AAPD antibiotic and oral surgery best practices): systemic involvement or spreading swelling → emergency surgery with IV antibiotics and hospital care; facial swelling without those signs → same-day source control with adjunctive antibiotics (amoxicillin first, cephalosporin alternative), or hospital by AAPD triage factors; confined infection → source control alone. No doses.
- New sources: `aapdOs`, `aapdAbx` (guideline basis); `ranNma`, `ranPed`, `mucoPed` (evidence basis). Unknown assumes Yes on the ranula airway question and the infection systemic-signs question.
- Tests updated for 50 modules and the new group; new browser checks walk each module.

## v3.53.0 — Dec 18, 2026 (merge approved by Steven Dec 18, 2026) — Review batch 10: three new preprosthetic and soft-tissue modules

Built from review batch 10 (https://claude.ai/code/artifact/538b0cc9-95a1-4769-af5d-241c72863d4a). Steven approved all three sheets on Dec 18, 2026, with no notes: ship ungated, keep the labeled author lines (atypical-torus routing, timing torus removal with the prosthetic plan, histopathology of excised epulis tissue), and add the new group. Gemini independently checked every source before he saw the sheets; it found 15 errors in the draft, all fixed before review.

- **New group: Preprosthetic & soft tissue** (after TMJ & orthognathic).
- **Tori and exostoses** (`tori`; narrative reviews: JUMMEC 2023, Clin Med Health Res J 2025; AAOMS MRONJ and ISOO-MASCC-ASCO ORN already in the app): atypical features first → image and consider biopsy (author routing, links to Jaw lesion); antiresorptive or antiangiogenic drugs → defer elective removal (links to MRONJ); head and neck radiation → same, via the radiation pathway (links to Radiation & chemotherapy; split after Codex review); prosthetic interference, repeated ulceration, food trapping, speech or chewing → remove, with palatal torus precautions (CBCT or CT, sectioning, palatine vessels, irrigation, splint); otherwise no treatment.
- **Frenum and tongue-tie** (`frenum`; AAP 2024 clinical report; AAPD frenulum policy; Huang & Creath 1995): breastfeeding infants → red flags to the pediatrician first (a separate question, added after Codex review), then full feeding assessment and lactation support, frenotomy only for symptomatic tongue-tie by an operator experienced with newborns; upper lip frenum → wait for the permanent canines, then frenectomy with the orthodontist for a frenum-caused gap over 2 mm or a blanching papilla; speech → speech-language pathologist first; recession → plaque control first.
- **Denture sore spots and overgrowth** (`denture`; ACP 2011 complete-denture guideline; epulis fissuratum systematic review and case series; ADA oral cancer guideline via the Oral mucosal lesion rules): suspicious features → biopsy now; epulis fissuratum → relieve, reline, excise longstanding folds and remake (author line: histopathology); sore spot with a clear cause → adjust, recheck at 10–14 days; no clear cause → biopsy or documented short review; denture stomatitis → ACP care.
- New sources: `aap24`, `aapd25`, `acp11` (guideline basis); `toriRev`, `toriPal`, `huang95`, `efsr`, `efcase` (evidence basis). Unknown assumes Yes on the tori atypical, bone-drug and radiation questions and on the denture suspicious-feature question.
- Tests updated for 47 modules and the new group; new browser checks walk each module.

## v3.52.0 — Dec 18, 2026 (merge approved by Steven Dec 18, 2026) — Review batch 9: three new TMJ and orthognathic modules

Built from review batch 9 (https://claude.ai/code/artifact/c3caa330-41aa-40b1-a7b0-8d56a59cc932), the first of the content-gap batches. Steven approved all three sheets on Dec 18, 2026, with no notes: ship ungated, show the AAOMS and BMJ views side by side, add the new group with TMD moved into it, and no growth-timing line. Gemini independently checked every source before he saw the sheets; it confirmed every quote and found 17 errors in the draft, all fixed before review.

- **New group: TMJ & orthognathic** (after Pathology & pain). TMD & orofacial pain moves into it.
- **TMJ dislocation (open lock)** (`tmjdx`; Prechel et al., German S3 guideline, Dtsch Arztebl Int 2018): image first after trauma or an atypical picture (panoramic or CBCT for fracture, MRI for planning; links to Facial trauma triage); 3–4 weeks or longer → OMS for surgical reduction; extraoral reduction considered first when unilateral or with bite or infection risk; otherwise Hippocratic or wrist pivot with gloves and bite blocks; escalation to medication, sedation or general anesthesia; non-rigid aftercare; recurrent dislocation → OMS (botulinum toxin, autologous blood, prolotherapy, eminectomy).
- **Orthognathic referral** (`orthoref`; AAOMS Indications for Orthognathic Surgery, 2025; condylar resorption scoping review, J Clin Med 2024): progressive bite change first → TMJ evaluation before orthodontics or surgery; AAOMS skeletal thresholds → combined orthodontic–OMS opinion; documented dysfunction (sleep apnea, TMJ, speech, psychological) → evaluation with the relevant specialist (names Adult OSA referral for sleep apnea); below thresholds → case by case, with an author routing line for orthodontic assessment.
- **TMJ surgical referral** (`tmjsurg`; Bouloux et al., AAOMS position paper, JOMS 2024): progressive bite change or asymmetry → OMS (RCS red flag); muscle-dominant pain → TMD module; nonsurgical care and panoramic first; persistent joint pain → arthrocentesis or arthroscopy, or minimally invasive only with widespread pain or high distress; BMJ 2023 shown alongside.
- New sources: `tmjdx18` and `aaomsOrtho` (guideline basis), `aaomsTmj` and `pcr24` (evidence basis). Unknown assumes Yes (safer side) on the TMJ dislocation trauma question and on the progressive bite-change question in both referral modules; "Jaw dislocated now?" has no default.
- Tests updated for 44 modules and the new group; new browser checks walk each module.

## v3.51.0 — Dec 18, 2026 (merge approved by Steven Dec 18, 2026) — Review batch 8: the last three gates; review queue empty

Built from review batch 8 (https://claude.ai/code/artifact/a14b63ac-c88c-47c7-b972-e595e1e371f7). Steven approved all three sheets on Dec 18, 2026, choosing to lift the jaw osteomyelitis gate with the rebuild. Gemini independently checked every source before he saw the sheets: it judged the 2025 jaw osteomyelitis review too weak to carry drug choice and duration as evidence, corrected my summary of the bisphosphonate evidence, found the ORN guideline's warning against biopsy, limited FNA-first to major salivary glands, and caught three overstatements in the atrophic-mandible checklist.

- **No module is draft-gated now** (`CW_DRAFT_MODULES` is empty) and the clinical review queue is empty. The gate machinery stays in place; tests exercise it by re-gating modules temporarily.
- **Jaw osteomyelitis** (rebuilt; Chronic osteomyelitis of the jaw, J Clin Exp Dent 2025; Abukhder 2024 DSO systematic review; ISOO-MASCC-ASCO 2024):
  - Caveat: chronic suppurative osteomyelitis (>4 weeks), mostly odontogenic or post-traumatic; MRONJ has its own pathway; evidence is weak and several lines are author content.
  - Emergency outcome is an author routing step; the numb-lip/mass outcome adds the squamous-cell-carcinoma distinction and the ORN guideline's caution against routine biopsy of irradiated bone.
  - New branch: diffuse sclerosing (non-suppurative) osteomyelitis, a diagnosis of exclusion → refer to OMS; antibiotics, steroids and analgesics generally fail; bisphosphonates: 9 case series and 1 small RCT (no difference from placebo at 12 months), relapses common; dental assessment before bisphosphonates; fever and low calcium after infusion.
  - Workup outcome: treat the source and drain; debride necrotic bone when there is necrotic bone, fistula or sequestrum or conservative care fails; biopsy for histopathology; CBCT or CT for extent, MRI for soft tissue; causative implants often removed; rule out SCC if not improving; manage with infectious disease and radiology. Sampling before antibiotics, antibiotic choice and 4–6 week duration, and the unstable-patient line are labeled author's practice.
  - The Debs 2024 (non-jaw) source is no longer cited; the ORN link now points to the JCO guideline (doi 10.1200/JCO.23.02750).
- **Salivary and submandibular swelling** (ESMO–EURACAN 2022): mass outcome adds ultrasound-guided FNA first (core biopsy if non-diagnostic) and no open biopsy for parotid or submandibular masses (except skin-ulcerating tumors); incisional biopsy for minor-gland masses; MRI if malignancy is suspected, including both sides of the neck. The Biopsy and mucosal-lesion How lists and the Biopsy module's incisional and excisional outcomes now carve out major-gland masses.
- **Mandible fracture** (Bera & Tiwari 2023 PRISMA-SWiM review; retrospective series only): atrophic-mandible checklist rewritten (complications up to 20% in older series, modern infection 4–7%, nerve injury common; ORIF consensus; larger plates for greater atrophy, two miniplates if miniplates; periosteal debate open; bone graft; closed-reduction limits). "Minimize stripping" and "Antibiotic prophylaxis" removed; exam items, "no screws near the fracture line" and the CT caveat labeled author's practice.

## v3.50.0 — Dec 17, 2026 (merge approved by Steven Dec 17, 2026) — Review batch 7: Consent talking lists approved

Built from review batch 7 (https://claude.ai/code/artifact/99e6044b-6abf-4119-9d39-2a983694c789). Steven approved all five sheets on Dec 17, 2026, keeping the 2015-only soft-tissue graft line and approving the six lists with no current form as author content (option 1 on both). The lists were compared with his blank practice consent templates in Drive (Tooth extraction rev. 2025, Tooth extraction with grafting rev. 2025, Dental implant rev. 2022, Tooth extraction and fixed hybrid 2022); only their risk sections went to Gemini, which compared them line by line and found the softened phrases.

- **Consent lists go live.** A new `CONSENT_OK` set (including `_base`) names the approved lists; they show in Colleague mode without "DRAFT [verify]" and leave the review queue. A list not in the set stays draft-gated. Each list names its source: the current practice forms, or the 2015 OMSNIC copies approved as author content.
- **Anesthesia**: removes "rare" (heart and breathing complications) and "rarely lasting" (IV-site numbness), neither of which is in the form; adds allergic reactions, IV-site swelling, redness and irritation, disorientation and lack of coordination, at least 6 hours nothing to eat or drink (doing otherwise may be life-threatening), regular medications with sips of water, the escort driving both ways and staying until recovery, and no machinery or signing documents for 24 hours.
- **Common to every form**: restores tooth loss from damage to other teeth, loose teeth, retained material, cracking of the mouth corners and cuts inside the mouth (was "small cuts"), TMJ "stress or damage" (was "strain"), allergic or adverse reactions, numbness and face in the nerve-injury line with "may need further treatment", the full patient duties, and authority to modify the procedure under sedation or general anesthesia.
- **Extraction**: "may need more surgery" for sharp ridges; adds failure of the bone to heal and that extraction is irreversible; grafting points to the grafting list.
- **Implant**: bone volume or quality; functional as well as cosmetic results; irreversible bone loss; graft rejection; second-stage surgery or immediate teeth (higher failure risk in some cases) and the plan changing during surgery; failure risk with tobacco, health factors and poor maintenance; diet changes, other providers, and no guaranteed timeline.
- **Grafting and sinus lift**: unchanged (they match the forms); the soft-tissue dressing line is labeled as an author note from the 2015 form.
- **Sinus surgery, canine exposure, biopsy (×2), cysts or tumors, incision and drainage**: 2015 lists labeled as approved author content; "sneeze with the mouth open", "difficulty breathing through the nose", "(may be permanent)" and "the need for nasal packing" on the cysts or tumors list, and "bone biopsy heals more slowly and results take longer".
- Review queue: 3 items remain (jaw osteomyelitis, salivary swelling and mandible fracture, each needing new sources). Test floors lowered to match.

## v3.49.0 — Dec 17, 2026 (merge approved by Steven Dec 17, 2026) — Review batch 6: How · technique lists approved

Built from review batch 6 (https://claude.ai/code/artifact/55f529a6-d1dd-4767-9d7e-2f30b4cbda1a). Steven approved all five sheets on Dec 17, 2026 (in chat), choosing option 1 for the graft, sinus and implant lists: go live with his notes labeled. Gemini independently checked every source before he saw the sheets; it caught a dropped "deep enough" in my first incision rewrite, an overstated culture rule, two full-arch phrases miscited to Aparicio 2014, and safety points the lists omitted.

- **How lists go live.** A new `HOW_OK` set names the approved lists; they show in Colleague mode without the "DRAFT [verify]" label and leave the review queue. A list not in the set stays draft-gated. Author items keep their source label (Your surgical journal pearls, Readwise notes, or author sign-off).
- **Biopsy** (AAOMS oral lesion paper): screening-adjunct line reworded to what AAOMS says; adds vascular, red/purple/blue or pulsatile lesions (may be contraindicated or need more expertise), floor-of-mouth anatomy, and bleeding disorders or anticoagulants.
- **Mucosal lesion**: adds AAOMS's follow-on sentence (masses, chronic ulceration and new or enlarging pigmented lesions should be considered for biopsy; AAOMS names masses in both sentences), and Michel's solution for immunofluorescence.
- **Abscess drainage** (MSD Manual): nerve block or sedation, no needle through infected tissue; incision at least 1–2 cm, away from necrotic tissue, deep enough, avoiding the infraorbital and mental nerves; gentle irrigation with passive outflow; nonabsorbable suture for the drain; culture of a localized abscess usually only if immunocompromised, recurrent or after failed treatment; reassess in 1–2 days; skin spread needs extraoral drainage.
- **Canine** (Cochrane 2017): scoped to palatally displaced canines; low- to very low-certainty evidence.
- **Full-arch**: the immediate-loading line moves to its own item citing Pala 2026 (Global Consensus Group 2, Rec 6); MRONJ screening for any antiresorptive becomes its own author item; pterygoid item adds low- to very low-certainty evidence.
- **Graft and sinus**: the PASS item is trimmed to the four principles in the Wang & Boyapati abstract; the sinus "stable, contained graft and tension-free closure" line is labeled author content (PASS extrapolated from ridge regeneration).
- Review queue: 15 items remain (3 gated modules, 12 Consent drafts). Test floors lowered to match.

## v3.48.0 — Dec 17, 2026 (merge approved by Steven Dec 17, 2026) — Review batch 5: radiation, TMD and dysplasia gates; mandible fracture corrections

Built from review batch 5 (https://claude.ai/code/artifact/df1eefbd-fe0a-4b91-bfe7-3b52e68e17b6). Steven approved all four sheets on Dec 17, 2026, kept mandible fracture gated, and chose the most-cited condyle cutoffs (≥2 mm or ≥10°). Gemini independently checked every source before he saw the sheets; it corrected my reading of the AAOMS algorithm, a misattribution in the condylar review's abstract, my BMJ summary, and found that the Botox outcome would not have folded as author content.

- **Radiation & chemotherapy** is no longer draft-gated (ISOO-MASCC-ASCO 2024):
  - High-dose field: extract only for recurrent infection, intractable pain or symptoms that can't be relieved otherwise.
  - Weak recommendations labeled as such: antibiotics before and after; pentoxifylline 400 mg BID + tocopherol 1,000 IU daily from ≥1 week before to ≥4 weeks after (preferably until the socket heals), cancer-free patients only, not with bleeding risk, severe CKD, severe coronary disease or cirrhosis; chlorhexidine or povidone-iodine rinse twice daily for delayed healing; HBO not routine.
  - "Atraumatic, smooth bone, primary closure" labeled as author's practice.
  - Dose question hint: anterior mandible risk and cumulative dose after re-irradiation. Pre-RT outcome: early dental assessment with field, jaw dose and start date.
  - Chemotherapy outcome stays textbook-sourced (Filippi).
- **TMD & orofacial pain** is no longer draft-gated (RCS 2025, BMJ 2023):
  - Red box adds persistent nosebleeds or purulent nasal discharge, and fever with or without swelling or trismus.
  - Severe joint limitation is now two questions with separate outcomes: urgent referral for early unlocking ± arthrocentesis (closed lock affecting eating; under 25 with opening <25 mm) and a non-urgent early referral for surgical assessment (CPI >50, diet restriction, opening <30 mm). The TMD inputs answer each one automatically. BMJ's advice against arthrocentesis is scoped to chronic pain.
  - BMJ strong recommendations listed in full, including CBT alone and usual care.
  - PHQ-4 3–8 no longer triggers physiotherapy plus CBT; both self-management outcomes carry RCS's talking-therapies advice.
  - "Not TMD by DC/TMD criteria" → "Doesn't meet DC/TMD criteria for painful TMD"; hint adds side-to-side and forward movement.
  - Botulinum toxin outcome tagged as author content, so it folds in Colleague mode; protocol unchanged.
- **Dysplasia branch** is no longer draft-gated (AAOMS 2023): the low-risk outcome lists the four-tier algorithm; the high-grade transformation figures move to the severe outcome, labeled retrospective and conflicting.
- **Mandible fracture** (still gated): condyle hint ≥2 mm shortening or ≥10° angulation (most cited; weak evidence, 2025 systematic review); unsourced "Cochrane" line replaced; antibiotic note matches Harryman 2023 and now also shows for comminuted fractures.

## v3.47.0 — Dec 17, 2026 (merge approved by Steven Dec 17, 2026) — Review batch 4: odontogenic sinusitis and canine gates, canine rebuild, salivary red flags

Built from review batch 4 (https://claude.ai/code/artifact/a244cfb2-5a6c-4283-8261-7d4a23923e0e). Steven approved the odontogenic sinusitis and canine sheets, chose option 2 for salivary swelling, and kept jaw osteomyelitis on hold. Gemini independently checked every source before he saw the sheets.

- **Suspected odontogenic sinusitis** is no longer draft-gated (Craig 2022 review, PMC9126162):
  - Emergency question adds periorbital swelling or proptosis, and forehead or facial bone swelling.
  - Both coordinate outcomes: antibiotics are a temporizing measure, not a cure, when a treatable dental source is present.
  - Implant-related: primary sinus surgery has the better track record (small case series); remove the implant only if it is mobile or has peri-implantitis.
  - Foreign material in the sinus with no oroantral fistula: no dental treatment is needed; ENT weighs medical therapy against endoscopic or transoral removal. Replaces "ENT first or combined when … foreign material is in the sinus".
- **Impacted canine → Palatally ectopic maxillary canine** (RCS England 2022, revised 2023). No longer draft-gated: Steven approved the built tree on Dec 17, 2026 ("merge and lift the canine gate"):
  - Interceptive extraction at about 10–13 years, with counselling and 12-month review.
  - New incisor-resorption split: early resorption → consider removing the canine; severe resorption needing incisor extraction → expose and align the canine.
  - Transplantation is now reachable when alignment is impractical or the patient won't wear appliances; root canal treatment within 10 days if more than ¾ of the root is formed.
  - Open vs closed exposure: no clear evidence either is better; repeat surgery more common with closed. CBCT in selected cases only.
  - Incisor resorption is asked first, before interceptive extraction. Observation only when the patient declines treatment and there is no resorption or other pathology.
  - Buccal flap rules kept as author content (Kademani atlas).
- **Salivary and submandibular swelling** (still draft-gated): adds the NSW emergency red flags (severe pain on swallowing, unable to manage secretions, trismus, neck abscess or Ludwig's angina) to the emergency question and red banner, and an adult-pathway label. The viral/systemic branch and the suppurative sialadenitis outcome are relabeled author content.
- **Jaw osteomyelitis**: unchanged and still gated; to be rebuilt from jaw-specific sources.

## v3.46.0 — Dec 17, 2026 (merge approved by Steven Dec 17, 2026) — Review batch 3: oroantral and displaced-root gates, 8 outcomes sourced

Built from review batch 3 (https://claude.ai/code/artifact/f4264c6c-6836-452b-95a1-b81f080df9a9). Steven approved all 10 sheets on Dec 17, 2026, and chose antibiotics and decongestants for every oroantral communication. Before he saw the sheets, Gemini independently checked every source. It removed the full-arch consensus numbers (Italian 2026: ≥35 Ncm, ISQ ≥70, ≤2 mm, HbA1c <7.5%, ≤10 cigarettes/day) that my draft had applied to single-implant and grafting flows. Nothing here is clinically validated by the tests.

- **Oroantral communication** (Dipalma et al., Diagnostics 2025):
  - New question after ruling out a displaced root or tooth: "Active sinus infection?" Yes → treat it first; close surgically only after it resolves.
  - Surgical threshold >5 mm (was >6 mm). Close early, before the tract epithelializes; buccal fat pad for larger or recurrent defects.
  - 2–5 mm: figure-of-eight suture. A hemostatic sponge laid in the socket may help; nothing is packed into the communication. The old "avoid gelatin sponge" line is removed.
  - Antibiotics and decongestants for every communication (Steven's choice; the review describes routine use).
  - The figure-of-eight suture and the 2–5 mm tier are labelled clinical convention in the module caveat.
  - Draft gate lifted.
- **Displaced tooth or root** (Lall 2025; Seigneur 2020 and Guégan 2023, abstracts only):
  - Debride and irrigate the socket to see before retrieving; localize on CBCT, or medical CT for deep spaces.
  - Early retrieval from the sinus or the submandibular/sublingual space (was a routine 4–6 week re-attempt).
  - Infratemporal or temporal fossa: refer; 3–6 weeks suggested.
  - Lateral pharyngeal, airway or deep-neck symptoms: same-day hospital evaluation.
  - A declined removal is documented as informed refusal (was "asymptomatic patients may decline").
  - Draft gate lifted.
- **Implants:** risk-factor control cites the EFP S3 2023 guideline. "Augment first or simultaneously if contained" is a routing step.
- **Ridge augmentation:** the simultaneous and staged outcomes cite Jensen & Terheyden 2009 (ITI Consensus 4), with PASS for tension-free closure. The alternatives outcome cites Dr. Young.
- **Third molars:** "Removal" cites Dr. Young.
- **Jaw lesion:**
  - "Treat the tooth" cites the ESE S3 2023 guideline. Follow-up after root canal treatment (1 year, up to 4) is now separate from follow-up after extraction (histology; re-image sooner, e.g. 3–6 months), with the biopsy line as Dr. Young's content.
  - "Diagnosis-specific treatment" cites Dr. Young.
- **Code review (Gemini):** removed two lines that weren't on the approved sheet (a sinus-symptom hint and an ENT note), fixed a test that had gone vacuous, and added a test that Unknown on the new sinus question pauses. Not taken: labelling the figure-of-eight outcome as author content, which would fold its sinus precautions and antibiotics behind the Author protocol in Colleague mode; the module caveat names it as clinical convention instead.
- **Code review (Codex):** the staged-grafting and treat-the-tooth outcomes cite only their guideline source, so Colleague mode shows them in full instead of folding them behind the Author protocol. Their unsourced lines (re-entry criteria; extraction follow-up and biopsy) are covered by each module's existing "author-created flow" caveat.
- New sources: dip25, lall25, seig20, gueg23, efps3, jt09, ese23.

## v3.45.0 — Dec 16, 2026 (merge approved by Steven Dec 16, 2026) — Four new SOS cards; full-arch atrophic-maxilla planning

Built from review batch 2 (https://claude.ai/code/artifact/63f9e88b-5c20-42bd-9ae2-774394073bbf). Dr. Young approved all 8 sheets on Dec 16, 2026. Before he saw them, Gemini independently re-fetched every source and checked each quote; its corrections were applied, and each sheet records them. Nothing here is clinically validated by the tests.

- **New SOS cards** (never draft-gated):
  - Vomiting / aspiration under sedation (King, WFSA Update in Anaesthesia 2010, adapted to office sedation; any sign of aspiration → ED).
  - Fast heart rhythm (AHA 2025 adult tachyarrhythmia algorithm; amiodarone 150 mg IV over 10 min for stable wide QRS, which Steven asked for because the office stocks it).
  - Low blood pressure under sedation (Steven's threshold: systolic under 90 or signs of poor perfusion; ephedrine 5–10 mg IV, total ≤50 mg, or phenylephrine 40–100 mcg IV, total ≤200 mcg, chosen by heart rate, with dilution; doses from the FDA labels).
  - Fire in the surgical field (ASA 2013 operating room fire advisory, including nitrous oxide and the 1–3 min wait).
  - Office steps with no source (911 triggers, rule-outs, positioning and fluids, drug choice by heart rate, extinguisher types) cite Dr. Young's author sign-off.
  - Fast heart rhythm and Low blood pressure are adult-only; children see referral guidance.
- **Full-arch:**
  - New question "Maxilla: not enough bone for standard implants in one or more zones?" with an options note by bone pattern (Pala et al., Group 2 Global Consensus 2026, Rec. 1–6; Bedrossian zones via Aparicio 2014; pterygoid evidence from Gianfreda 2026).
  - New checklist steps "1b · Selection" (Group 4 Rec. 1, 4, 5; Group 2 survey) and "1c · Records" (Group 4 Rec. 2, 3, 6, 7; Group 3 Rec. 1; Group 2 sinus assessment), plus Steven's facial photos for profile and smile line.
  - How · technique notes for tilted, zygomatic and pterygoid implants (Aparicio 2014; Gianfreda 2026). The How list stays draft-gated, as every How list is.
- **Code review fixes (Gemini):** a child no longer sees the adult cutoffs in the collapsed headers of adult-only cards; short jump-chip labels for the new cards; the pediatric banner says the other cards are weight-based or apply to all ages.
- New sources: aspwfsa, aha25t, ephlbl, phelbl (single-dose vial label), asafire, gcm2, gcm3, gcm4, aparicio14, gianf26.

## v3.44.0 — Dec 16, 2026 (merge approved by Steven Dec 16, 2026) — Review batch 1: laceration and OSA gates, routing steps

Dr. Young decided the 15 queue items in review batch 1 on Dec 16, 2026, using source packets that put the app text beside quoted source passages. This release makes the edits he chose. Nothing here is clinically validated by the tests.

- **Adult OSA referral:** approved as written (matches AASM 2017, Kapur et al., Rec. 1, 3 and 4). Draft gate lifted.
- **Facial laceration:** lines that match AAFP 2017 approved. Edits:
  - Contaminated or late wound: "otherwise pack and close in 3–5 days" → "otherwise leave open, recheck within 24 h, and close once clean" (AAFP Figure 4).
  - Simple wound: "close in layers … Deep absorbable, then 5-0 or 6-0 nylon skin" → "close … A single layer of 5-0 or 6-0 nylon is usually enough, with deep absorbable sutures for depth or tension" (AAFP).
  - Bites: now cite IDSA 2014 (Stevens et al., Rec. 40–44, Table 5); "about 3–7 days" → "3–5 days"; penicillin allergy split: animal bite → doxycycline, or moxifloxacin alone (clindamycin alone misses Pasteurella, Table 5); human bite → ciprofloxacin or levofloxacin plus metronidazole, or moxifloxacin alone (IDSA evidence summary). The sheet had first placed the fluoroquinolone-plus-metronidazole option under animal bites; the full text puts it under human bites, and Steven chose the split.
  - Facial nerve and parotid: removed the four unsourced lines (lateral-canthus rule, "graft can wait 9–12 months", epineurial repair under magnification, Stensen cannulation test). The 72-hour and nerve-stimulator line now cites Lam et al., Cureus 2022. The PubMed 11951222 source label is corrected (cadaver study; abstract says repair within the first 72 hours, nothing on graft timing).
  - Draft gate lifted.
- **Routing steps:** new `route:1` outcome flag, treated like a screen result: no source needed, no Unverified-draft label, not queued. Applied to nine outcomes: trauma → mandible pathway, extraction → pre-op clearance, implant prosthetic plan first, graft restorative position first, full-arch endpoint first and delayed-loading fallback, OAC displaced fragment first, dentoalveolar trauma → facial triage first, post-op bleeding airway/911.
- **Do not replant:** cites IADT 2020 (Fouad et al., via the AAPD flowsheet); the contraindication list adds severe cardiac condition.
- **Author content:** flail-mandible "pull the segment forward" and the jaw-lesion workup and aspiration outcomes cite a new author source (Dr. Young's Dec 16, 2026 sign-off; no citable primary text was found).
- **Colleague mode:** an urgent outcome is never folded behind “Show Author’s Clinical Protocol”, even when its source is the author's (Gemini review caught that the new author label would have hidden the flail-mandible airway step and the jaw-lesion vascularity step).
- **Laceration hints (Codex review; Steven chose the rewording Dec 16, 2026):** the "Deep-structure injury suspected?" hint "Facial weakness with a wound lateral to a vertical line through the lateral canthus" → "Facial weakness with a cheek or temple wound"; the before-anesthetic look-for "Parotid: probe or cannulate Stensen's duct for cheek wounds" → "Parotid: look for saliva in cheek wounds". Both came from the same unsourced teaching as the removed lines. Steven also chose to drop the "tragus–mid-upper-lip line" parotid landmark: the red banner now reads "…facial weakness, saliva in a cheek wound, medial lower lid, lid margin" and the question hint reads "Cheek wound with saliva (clear fluid) in the wound → parotid duct".

## v3.43.0 — Dec 13, 2026 (merge approved by Steven Dec 13, 2026) — [verify] sign-off; v2 patient journey live in English

Steven's direction (Dec 13, 2026): "Turn on V2 live … the V2 English review, and … I have verified the 58 items." On how to remove the tags he chose: keep each caveat, drop the tag.

**[verify] sign-off.** All 53 `[verify]` tags in the app text are removed (the in-app review queue showed them as about 58 entries; it now shows 0 tagged items, and 52 items in total). Removing a tag lifts the draft gate on that line or card (in Colleague mode the 5 Ref cards that were gated now show; findings and modules re-grade from their recorded sources). Where a tag carried a caveat, the caveat text stays, in parentheses. The lacerations module caveat "Lines tagged [verify] are author-drafted or from secondary sources." now reads "Some lines are author-drafted or from secondary sources; reviewed by Dr. Young, Dec 13, 2026." The module itself stays draft-gated, as do the other specialty pathways (including OSA referral), outcomes with no recorded source, and the How · technique and Consent · discuss drafts: those were not part of the 58 and remain in the queue. Two tidy-ups from review: where a caveat followed a sentence's full stop, the stop now follows the caveat (4 lines); "[verify: flow and duration]" on cluster headache was a to-check note rather than a caveat, so it is removed like the other "verify against…" notes. Unchanged: UI labels "DRAFT [verify]" on the How/Consent lists, the OMSNIC "[verify against the current OMSNIC edition]" label (never a queue item), and translations (still pending a native-speaker check).

| # | Text before the tag | Tag | Now |
|---|---|---|---|
| 1 | … is not named in the 2024 guideline; treat a long or deep sedation case as moderate stress | `[verify]` | removed |
| 2 | …Heart failure or cirrhosis: NSAIDs risk fluid retention, renal failure and GI bleeding | `[verify]` | removed |
| 3 | … 9–12 months). Weakness medial to the lateral-canthus line usually recovers without repair | `[verify]` | removed |
| 4 | …ct injury → repair over a stent; gland-only injury → layered closure and pressure dressing | `[verify]` | removed |
| 5 | … and for primarily closed bites: amoxicillin-clavulanate 875/125 mg PO BID, about 3–7 days | `[verify]` | removed |
| 6 | … health department; owned dog or cat → 10-day observation. Report the bite per local rules | `[verify]` | removed |
| 7 | …Face usually still tolerates primary closure after debridement given its blood supply | `[verify]` | removed |
| 8 | …lon (lid margin/tarsus → ophthalmology). Nose through-and-through: mucosa, cartilage, skin | `[verify]` | removed |
| 9 | …s/avulsion: conserve tissue, minimal debridement; local flap or plastics for large defects | `[verify]` | removed |
| 10 | …biotics for clean non-bite wounds; topical antibiotic ointment. Sun protection on the scar | `[verify]` | removed |
| 11 | …before surgery, so the effect peaks (~5–8 weeks; Chen 2023) through early osseointegration | `[verify: no full-arch trial tests this timing]` | kept as “(no full-arch trial tests this timing)” |
| 12 | …er space, carotid sheath or low neck, or with chest pain, dyspnea or a widened mediastinum | `[verify: threshold is consensus practice, not a guideline]` | kept as “(threshold is consensus practice, not a guideline)” |
| 13 | …Immunocompetent: ampicillin-sulbactam 3 g q6h; or ceftriaxone 2 g q12h | `[verify: CNS-level dose; non-CNS dosing is often 1–2 g q24h]` | kept as “(CNS-level dose; non-CNS dosing is often 1–2 g q24h)” |
| 14 | …fepime 2 g q8h + metronidazole, or piperacillin-tazobactam 4.5 g q6h, or meropenem 2 g q8h | `[verify: CNS-level dose; non-CNS dosing is often 1 g q8h]` | kept as “(CNS-level dose; non-CNS dosing is often 1 g q8h)” |
| 15 | …ded (>30% resistance). Dexamethasone 10 mg IV is commonly used for edema; evidence limited | `[verify]` | removed |
| 16 | …hest CT (Endo type I above the carina, II below) guides cervical vs transthoracic drainage | `[verify]` | removed |
| 17 | …t least daily. Drain if no improvement in 24–48 h, new fluctuance, or abscess on repeat CT | `[verify: timing is practice-based]` | kept as “(timing is practice-based)” |
| 18 | …formed; ENT first or combined when symptoms are severe or foreign material is in the sinus | `[verify against the management consensus]` | removed |
| 19 | …formed; ENT first or combined when symptoms are severe or foreign material is in the sinus | `[verify against the management consensus]` | removed |
| 20 | … Consent: chewing weakness, smile asymmetry (keep depots posterior, away from the risorius | `[verify]` | removed |
| 21 | …Notes cite AJCC 7th edition; current staging (AJCC 8th) adds depth of invasion | `[verify]` | removed |
| 22 | …epeat until capillary refill returns. Published doses run from ≥200 U to ~1,500 U per area | `[verify: no agreed dose]` | kept as “(no agreed dose)” |
| 23 | …Buccal bone <1.8 mm after placement tends to resorb → augment | `[verify: single-source threshold]` | kept as “(single-source threshold)” |
| 24 | …headache: young male, periorbital, tearing and rhinorrhea; high-flow oxygen aborts attacks | `[verify: flow and duration]` | removed (a to-check note, not a caveat) |
| 25 | …us grafting. Comments closed Nov 27; final expected spring 2027. Not final: no change yet. | `[verify when published]` | removed |
| 26 | …afting, placing into infected sites, for long procedures or medically compromised patients | `[verify: practice consensus, not trial-tested]` | kept as “(practice consensus, not trial-tested)” |
| 27 | …+r0(100*Math.pow(.5,hr/HL[1]))}% of the drug left) | `[verify half-lives against the label]` | removed |
| 28 | …s discharge with a responsible escort. Item wording not checked against the original paper | `[verify]` | removed |
| 29 | …restart once hemostasis is adequate. The label does not say which dental procedures count. | `[verify]` | removed |
| 30 | …Analgesia: acetaminophen rather than NSAIDs | `[verify: carried over from the DOAC finding, not from this label]` | kept as “(carried over from the DOAC finding, not from this label)” |
| 31 | …Active bleeding, head injury or very high INR with symptoms: emergency department. | `[verify: reversal thresholds per CHEST VKA guidance]` | kept as “(reversal thresholds per CHEST VKA guidance)” |
| 32 | …INR ≥5: contact the prescriber today (dose review). | `[verify]` | removed |
| 33 | …e, coordinate with oncology; atraumatic technique, primary closure and documented consent. | `[verify]` | removed |
| 34 | …ise or fast breathing → check ketones even if glucose is normal; ED if positive or unwell. | `[verify]` | removed |
| 35 | …26 multidisciplinary consensus (SPAQI) reportedly suggests continuing for small procedures | `[verify: consensus abstract only; full text not opened]` | kept as “(consensus abstract only; full text not opened)” |
| 36 | …Ketoacidosis can still occur after a hold: same post-op warning signs apply. | `[verify]` | removed |
| 37 | …Check blood ketones before sedation or GA if the hold was not completed | `[verify: Australian multisociety guidance, secondary summary]` | kept as “(Australian multisociety guidance, secondary summary)” |
| 38 | …Below 50 Gy at the site: standard care with atraumatic technique. Risk is lower, not zero. | `[verify]` | removed |
| 39 | …INR does not measure DOAC effect. | `[verify]` | removed |
| 40 | …INR doesn’t guide DOAC management. Use the DOAC finding. | `[verify]` | removed |
| 41 | …Consider liver disease, nutrition/vitamin K, lab error. | `[verify]` | removed |
| 42 | …nct, dose and duration per the hemophilia treatment center (WFH 2020 gives no dental dose) | `[verify]` | removed |
| 43 | …asonic scalers, apex locators and pulp testers are generally low risk with modern devices. | `[verify]` | removed |
| 44 | …epines or propofol — capnography, titrate slowly. Reversal may need higher naloxone doses. | `[verify]` | removed |
| 45 | …Methamphetamine: same caution. | `[verify]` | removed |
| 46 | …fective epinephrine dose; avoid levonordefrin. Aspirate, inject slowly, recheck BP and HR. | `[verify: no validated dose limit]` | kept as “(no validated dose limit)” |
| 47 | …ntinoids are tapered, not stopped (FDA 2019). Benzodiazepine withdrawal can cause seizures | `[verify]` | removed |
| 48 | …zolam; IV midazolam only with close monitoring and a lower dose. Ask when the course ended | `[verify against the US label]` | removed |
| 49 | …nly, slow titration, capnography; consider a monitored or hospital setting with anesthesia | `[verify: judgment, no dental-specific guideline]` | kept as “(judgment, no dental-specific guideline)” |
| 50 | …Mealtime insulin: not taken while fasting | `[verify against ADA 2026 text]` | removed |
| 51 | …Defer elective surgery; treat only urgent problems, with the transplant team. | `[verify: 6-month window is common practice, not a guideline]` | kept as “(6-month window is common practice, not a guideline)” |
| 52 | …limus levels; NSAIDs add kidney injury with calcineurin inhibitors — prefer acetaminophen. | `[verify: check a drug-interaction reference]` | kept as “(check a drug-interaction reference)” |
| 53 | …es on your read (hyoid, triticeous cartilage, calcified stylohyoid ligament, lymph nodes). | `[verify]` | removed |

**v2 live (English).** `V2_LIVE = true`, `V2_VERSION` 2.0.0, `last_reviewed` 2026-12-13 on all three procedure modules. English QR codes and links open the reviewed Options · Risks · Recovery page; the composer shows in Colleague mode too. Spanish, Kriolu and 中文 have no v2 content, so their links keep opening the approved handout with the medication hold (v3.40.0 fix). The "Preview patient view" link now opens the live page instead of the draft-bannered "-d" view when the content is live. AGENTS.md and README updated.

**Tests.** `tests/v2.cjs` checks v2 is live with review dates and English-only. Browser tests: draft-mode checks now pin `V2_LIVE=false` (the rules still apply to any future unreviewed v2 content); new checks cover live English QR and preview, Spanish falling back to the approved handout, and the live English page with no draft banner. Tag-dependent checks updated (Ref gating, queue size and areas, Paxlovid, fasting insulin, DOAC timer). Full browser suite run locally: 967 passed, 0 failed.

## v3.42.0 — Dec 13, 2026 (merge approved by Steven Dec 13, 2026) — Antibiotic line on the full-arch handout

Steven's direction (Dec 13): "add antibiotic line for the full-arch handout" (open question from v3.39.0/v3.39.1; P7-05 had reached only the extraction and implant handouts).
- **Full-arch handout, all four languages:** new item 8, word for word the implant handout's antibiotic line: "Finish any antibiotic; if you get a rash, stop it and call us. Hives with swelling of the lips, face or tongue, or trouble breathing: call 911." Spanish, Kriolu and 中文 reuse the implant handout's wording (translations still pending a native-speaker check [verify]). 💊 pictogram.
- **Placement:** after the ibuprofen rules, as in the other handouts; it stays in place rather than joining the red warning block (Steven's v3.39.0 layout call). The full-arch Call-us and 911 lines are unchanged and still lead.
- **Test:** `clinical-workflow.cjs` checks the line matches the implant handout in all four languages, stays out of the red block, and that the pictogram list still matches the item count.
- No QR sheet change (topics and titles unchanged).

## v3.41.0 — Dec 13, 2026 (merge approved by Steven Dec 13, 2026) — One shared file for patient handout text

Steven's call (Dec 13): do the audit's handout deduplication. No wording change: every handout, FAQ and option-grid string is byte-for-byte what both pages showed before.
- **`handouts/data.js`** now holds the only copy of `HO`, `FAQ`, `FAQ_LANGS`, `OG`, `OG_UI`, `PATIENT_UI`, `HO_WARN`, `HO_ICON` and `HO_PAIN_INDEX`. `index.html` and `handouts/index.html` load it (after `v2.js`, before their own script) and no longer carry their own copies: about 108 KB removed from each (`index.html` 742 → 634 KB; `handouts/index.html` 128 → 21 KB). The patient page's `isWarn` and `ICON` are now the shared `HO_WARN` and `HO_ICON`, so the red-flag rule cannot drift. The patient page now also has the clinician source lists on FAQs (not displayed).
- **Offline:** `sw.js` precaches `handouts/data.js`; like `v2.js` it is fetched network-first, so it updates in lockstep with the pages.
- **Review queue:** it read tags from the page's inline script only, so a `[verify]` added to handout text in the new file would have been missed. It now scans `HO`, `FAQ`, `OG`, `PATIENT_UI` and `OG_UI` directly and lists any tag under "Patient handouts" (none today). Item IDs are the line's place in the data (item, language, line), so an edited line shows "Text changed · review again" instead of a new item.
- **Interrupted update:** if a phone gets the new page but loses signal before `data.js` arrives (an old service worker can serve that mix), the app keeps SOS, Decide and Calc working and shows "Patient handouts did not finish updating. Connect to the internet and reload."; the patient page shows that message with the office phone and "Emergency: call 911." instead of a blank page.
- **Guards:** pre-flight checks that `data.js` defines every shared constant, that neither page declares or assigns one (comma-chained too), that both pages load `v2.js` then `data.js` before any inline script, that the patient page binds `isWarn`/`ICON` to the shared rule and pictograms, and that `sw.js` precaches `data.js`. Browser tests cover the missing-file messages and the patient page's shared rule; the offline/update test server now serves `data.js`. The Node suites now also run files named by `<script src>`, in page order, as a browser does. `make_qr_sheets.py` reads topics from `data.js`.

## v3.40.0 — Dec 13, 2026 (merge approved by Steven Dec 13, 2026; 中文 wording not yet checked by a native speaker [verify]) — Fixes from the Gemini audit against Steven's goals

Steven's calls (Dec 13): draft-gate the adult OSA referral; drop Google Fonts; implement the recommended non-clinical fixes. No dose, cutoff, drug-hold, triage-threshold or English patient-instruction changes.
- **OSA referral draft gate:** `CW_DRAFT_MODULES` listed `'osa'`, which names no module, so `osaref` was ungated in Colleague mode and missing from the review queue. Now `'osaref'`. `tests/graph.cjs` no longer skips unknown IDs; a new check fails on any draft-gate ID that names no module.
- **No third-party requests:** Google Fonts removed (`--display` / `--sans` use the system font stack, as the patient page already did); the service worker no longer caches font hosts. A browser test fails on any outside request at load.
- **Page head:** `</head><body>` had closed the head before `<title>`, the manifest, `apple-touch-icon`, `theme-color` and the main stylesheet; they now sit in `<head>`. `<html lang="en">`, `charset="utf-8"`; dropped a stray `claude:viewport-fit-sides` meta.
- **Service worker:** app and patient-page paths come from the worker's scope instead of a hard-coded `/oms-compass/`; an offline miss on a static file returns a 504 instead of an unhandled rejection.
- **v2 draft (not live, `V2_LIVE` still false):** `v2Export` keeps the approved handout and its medication hold for any language without v2 content (all but English), even once v2 is live; `v2line(V2.DOSE)` now always adds the skip / ask-us-first item (`ext` item 8, same approved English) after the dose schedule. Where the warnings sit in v2 is for Steven's v2 review.
- **Dark mode contrast:** `.fx-all` text uses `--accent-ink`; the armed intraop Reset uses `--bg` (both were white on a light fill in dark mode). Browser test checks 4.5:1.
- **Review notes vs office backup:** a review-queue edit note is screened with the backup's patient-detail check at save and refused with the reason, instead of later blocking Save backup. The check now ignores PMID/PMCID/doi citations, "PT/INR" and "patient handout/page/instructions…".
- **New patient bar:** `hasPatient()` counts Calc (`S.cx`), biopsy follow-up (`S.bx`) and a changed v2 composer (`S.v2`).
- **Routing:** a `#review` link opens the review queue on cold start.
- **Accessibility:** section tabs are `role="navigation"` with `aria-current="page"` (they switch views, not tab panels); the app container is the main landmark (focus mode's inner `<main>` became a `<div>`); the patient page uses `<main>`. Labels under 12 px raised to 12 px (`.pedtag`, `.unv`, `.dtag.sm`, `.foot`, `.nact`); `.fx-chip`, Home button, gate buttons, `.fx-crit` and Sources summaries are at least 44 px.
- **中文 (zh-Hant-TW) wording [verify]:** 反饋→回饋, 主頁→首頁, 復查→回診追蹤 / 追蹤, 種植時→植牙時. Stale "FAQ only in English and Spanish" notes (kea, zh) blanked; FAQs exist in all four languages.
- **Tests:** the four Node suites run the page's script blocks one at a time, as a browser does. New browser checks cover the items above.
- **Docs and tooling:** AGENTS.md and README list every device setting stored (adds high contrast and practice site); `.gemini/commands/oms-review.toml` checks PRs against the OMS Compass safety rules; `handouts/qr/make_qr_sheets.py` finds fonts on macOS as well as Linux.

## v3.39.1 — Dec 13, 2026 (merge approved by Steven Dec 13, 2026; translations not yet checked by a native speaker [verify]) — Fixes from the Gemini review of v3.38.1 and v3.39.0

Wording fixes only; no dose, cutoff or instruction changes. English is unchanged except for line breaks.
- **Kriolu, ibuprofen ask-us-first:** adds heart failure ("o insufisiénsia kardíaka"), which English, Spanish and Chinese already list; "AVC (trombozi)" for stroke; "isteróidi (kortizona)" for a steroid. [verify]
- **Kriolu, antibiotic 911 line:** "bdjus" (not a word) → "lábiu" (lips), matching the rest of the Kriolu handouts; "Urtikária" for hives, so hives read differently from a rash ("manxa"). [verify]
- **中文:** 利尿劑 gains the plain gloss （排尿藥）, like "water pill" in English and Spanish. [verify]
- **All languages:** the ibuprofen paragraph (skip ibuprofen / ask us first / skip Tylenol) is split onto three lines. Same words.
- **Correction to the v3.39.0 note:** the antibiotic hives → 911 line went into the extraction and implant handouts only; the full-arch handout has no antibiotic line. Whether it needs one is Steven's call.
- **Patient page version stamp:** `CONTENT_VERSION` in `handouts/index.html` showed v3.22.1; it now follows VER, and pre-flight fails if they drift.
- **Code (no visible change):** `view()` clears the armed "Clear reviews" state before routing to the review queue; `planText` no longer repeats the Unknown and pediatric-sedation guard that `czProvText` already applies line for line.
- **Tests:** red-flag lines must sit at the same positions in every language, not just the same count; pre-flight checks the patient page uses the same red-flag rule as the app; the browser suite opens each tab directly from a link (`#emergency`, `#calc`, `#ref`, `#new`, `#handouts`) on a fresh device and fails on any page error.

## v3.39.0 — Dec 13, 2026 (merge approved by Steven Dec 13, 2026; translations not yet checked by a native speaker [verify]) — Handout wording from the evidence audit

Steven chose these in the Dec 13 audit (P7-03, P7-04, P7-05; his call on the ibuprofen wording). Extraction, implant and full-arch handouts, in English, Español, Kriolu and 中文 (clinician app and patient page).
- **Ibuprofen daily maximum:** "1,600 mg (no more than this sheet says unless we tell you)" replaces "2,400 mg (only if your surgeon directs)". 2,400 mg is a prescriber ceiling (ADA 2024); the sheet's schedule is 400 mg every 6 h. The clinician caveat keeps 2,400 mg.
- **Ask us first before ibuprofen:** heart disease or heart failure, past heart attack or stroke, high blood pressure, past stomach bleeding, asthma, age over 60, steroid or diuretic (FDA OTC ibuprofen Drug Facts warnings).
- **Antibiotics:** hives with lip, face or tongue swelling, or trouble breathing → call 911.
- **Layout:** the antibiotic line stays in its place (not promoted to the red warning block); the Call-us and main 911 lines stay first.
- **Translations:** Spanish, Kriolu and Chinese wording is new and needs a native-speaker check before merge, Kriolu above all.

**Tests.** `node tests/preflight.cjs` passes; browser suite 950/950 locally (handout order and daily-maximum checks updated). Software checks only; they do not establish clinical validity.
## v3.38.1 — Dec 13, 2026 (merge approved by Steven Dec 13, 2026) — Code fold, no visible change

Item 9 of the Dec 13 subtraction list.

- All 33 runtime patches (`const old=f; f=function(){…old()…}`) folded: each screen function (view, open, openFind, home, staffHome, tabsHTML, pinsHTML, pmodeHTML, emHTML, flowHTML, planText, refHTML, sedHTML, decisionToolsHTML, baseFindingPlan, srRender, rdSummary/rdHTML/rdText/rdPrintHTML/rdRender, emFoot) is now one declaration that calls its `…Core` base in a fixed, commented order.
- The first screen is drawn once at the end of the last script, after every feature has loaded. Removed the three "drawn before this section loads" catch-up hacks (Recent/Staff redraw, due line, review-queue Settings button).
- No clinical text, dose, cutoff, patient instruction, storage key or UI change.

## v3.38.0 — Dec 13, 2026 (merge approved by Steven Dec 13, 2026) — Streamline: fewer taps, fewer repeats

From the Dec 13 subtraction brainstorm; Steven asked for all ten items. The wrapper-layer refactor ships separately.

- Pre-op clearance: the "Healthy adult 18+ · No to all 6" shortcut now shows in Colleague mode too (Steven's call, Dec 13, 2026). Same rules as Author: only before the first answer, never overrides entered data or photo triage, ASA I and the one-tap adult line only when every step ended No; age <18 or weight <50 kg still withholds the adult analgesic plan. Home → Pre-op → shortcut → Copy is 3 taps.
- Plan card: one Copy button. With more than one decision used it copies the whole-encounter SOAP note. Removed "Close this decision", the second "Copy SOAP note · whole encounter" button and the in-plan Ask Claude button.
- Home: Pre-op clearance shown once (pinned row); removed the Start here section, the Photo triage pin and the Post-op handouts pin (the Patient tab does the same). On-call, mode and high-contrast switches are in Settings only; Author mode shows an AUTHOR badge in the header. Footer cut from five sentences to two (draft status, not a standard of care, nothing clinical saved except the anonymous SOS log, no identifiers).
- Decision screens: the Ask Claude and Photo triage chips left the header; each appears once in the Reference drawer (a "Triage loaded" chip still shows when a code is loaded). The drawer no longer repeats the current question ("This step"), and the chairside quick reference no longer links to the module you are in. High contrast moved to Settings.
- Removed the Author-mode outcomes registry button and its CR1 line.
- What's new keeps the last 5 releases and links the full CHANGELOG.
- Repo: review records moved to docs/reviews/; README publish/update steps replaced by a pointer to AGENTS.md.
- Baseline contract (tests/feature-baseline.json): removed pins `tri` and `ho` and the functions `regLine`, `regCopy`, `critHTML` (Steven asked for these cuts Dec 13, 2026). No clinical text, dose, cutoff or patient instruction changed.

## v3.37.0 — Dec 13, 2026 (merge approved by Steven Dec 13, 2026, with threshold changes removed) — Evidence audit fixes

From the Dec 13 evidence audit (private artifact "OMS Compass evidence audit"). Steven chose: all S1 items, all S2 items, and his six judgment calls (DOAC split shown, prosthetic-joint immunocompromised note, articaine label note, adult sedation 13+ (the sedation card already gates at 13), TXA one 5% strength; ibuprofen handout wording goes in a later handout PR). Every change cites a primary source re-opened on Dec 13, 2026 unless tagged [verify].

**Safety-critical (S1)**
- SOS Anaphylaxis, child: repeat IM epinephrine max **0.3 mg** (AAAAI/ACAAI 2023 parameter: 0.01 mg/kg, max 0.3 mg children and teenagers). The adult 5–20 mcg/min infusion is hidden for children (weight-based infusion left to EMS/hospital). Glucagon for β-blocker patients: **20–30 mcg/kg IV, max 1 mg** (AHA 2025 Part 10). Pediatric bronchospasm card uses the same 0.3 mg cap.
- SOS Dropped object: infants (age <1) get **5 back blows alternating with 5 chest thrusts, no abdominal thrusts** (AHA 2025 infant FBAO algorithm). A child with no age entered sees both lines.
- Full-arch patient handout: added the 911 line (reuses the infection FAQ's existing wording in all four languages); 🚑 icon added.
- Post-op prescribing check: new questions for MAOIs (tramadol contraindicated, label §4) and tricyclics/triptans (§5.9–5.10); lithium now warns against metronidazole (lithium label Table 4) and tramadol (§5.6).

**Important (S2)**
- Pre-op: Bridging criteria widened to CHEST 2022 Table 2. US DOAC option (CHEST 2022: hold day −1, restart day +1 for low/moderate risk; 2024 AHA/ACC places complex dental there) shown beside the SDCEP one-dose retime; Author protocol unchanged.
- Endocarditis: ventricular assist device added to the high-risk question (ESC 2023 Class I). Prosthetic joints: severely immunocompromised = "may be appropriate" (AAOS AUC 06/06/2025); the orthopedic surgeon prescribes; 3-month delay is opinion (ADA CSA, JADA Apr 2026).
- Sedation card (Author): ASA III midazolam start ≤1.5 mg over ≥2 min, ≥50% less with other CNS depressants; ASA I–II note ≤2.5 mg (midazolam label). Continuous ECG for deep sedation.
- Local anesthetic: reduce maximums when sedating (AAPD); articaine label has no absolute total.
- Methylene blue: 1 mg/kg over 5–30 min, repeat after 1 h if MetHb >30%; boxed serotonin warning; G6PD contraindication (ProvayBlue label 2024).
- SGLT2: bexagliflozin and sotagliflozin now reach the hold logic (both labels: withhold ≥3 days).
- Radiation + chemotherapy: the chemotherapy answer no longer hides the radiation (≥50 Gy) advice.
- NSAID avoid-list adds heart failure or cirrhosis [verify].
- Bleeding: one TXA strength (5%, pharmacy-compounded); post-op bleed labs split warfarin INR vs DOAC; hemophilia cites WFH 2020 3rd ed., adds PSA block, antifibrinolytic dose per hemophilia center [verify].
- Antibiotics: moxifloxacin boxed-warning caveat (FDA 2016/2018); deep-neck ceftriaxone 2 g q12h and meropenem 2 g q8h tagged [verify] (CNS-level doses).
- Call triage: bleeding with fainting, dizziness on standing or clammy skin → 911.
- SOS Seizure under 13 kg: intranasal midazolam 0.2 mg/kg, max 10 mg (AES 2016), replacing an unsourced IM figure.
- Ref: IM succinylcholine max 150 mg; frontalis ≥2 cm above the brow (Botox label). Denosumab timing now cites AAOMS 2022 directly.
- Pediatric amiodarone "max 150 mg later doses" checked against the AHA 2025 PALS algorithm: correct, unchanged.

**Threshold changes left out at Steven's request (Dec 13):** 2024 AHA/ACC deferral windows, condylar angle ≥10°, pediatric lockout 13, LA caps and 1.8 mL carps, renal amoxicillin/tramadol table.

**Not changed (no primary source opened or already decided):** cuffed ETT formula, WPW pearl, Gvoke glucagon cut-off, nasal seizure products, Ryanodex (removed earlier as not stocked), canthotomy window, nerve-injury timelines, chemotherapy count thresholds.

**Tests.** `node tests/preflight.cjs` passes; browser suite section for the new pediatric SOS and prescribing checks added. Software checks only; they do not establish clinical validity.
## v3.36.0 — Dec 13, 2026 (merge approved by Steven Dec 13, 2026; no clinical content added or changed) — Readiness due line on Home

Top pick #3 from the Dec 13 brainstorm (Steven approved building it). The readiness records get used without anyone opening Readiness.
- **When it shows.** Only when something the office already tracks is due: a cart item **expired** or **expiring this month** (items without a month and next month's do not trigger it), the **last logged drill more than 30 days ago**, or an SOS protocol review **overdue** or **reset by a card update**. No records, no line.
- **Where.** Home, below the pinned row (and on Staff view Home); hidden while searching. Never above search or the pins, so the 30-second path is unchanged. One tap opens SOS with Readiness open. **Not now** hides it until the app is reopened (memory only, nothing stored).
- **Cost.** Reads the device's cart and drill records (well under 1 ms); the SOS review check runs only when reviews exist. No redraw of Home at launch.
- **Tests.** Node (5): empty for an office with no records; cart, drill and review thresholds; Not now stores nothing. Browser (section 45): shows at launch, placement below search and pins, hidden while searching, opens Readiness, Not now for the session, back after reopening, Staff view, gone when nothing is due, 320 px and 44 px.
- **Also:** Home top bar at phones ≤400 px puts Offline Ready on its own line, so DRAFT · version is never cut off at 320 px once the app is installed (found by the new 320 px check).
- **Thresholds:** 30-day drill interval; cart trigger at expired + this month. Steven, Dec 13, 2026: merge with these defaults (no further threshold review).

## v3.35.0 — Dec 13, 2026 (merge approved by Steven Dec 13, 2026; no clinical content added or changed) — Office backup and restore

Top pick #2 from the Dec 13 brainstorm (Steven approved building it). A lost or new phone no longer wipes the office's binder trail.
- **Where.** SOS › Readiness (collapsed) › **Backup · this office's records**: **Save backup file** and **Restore from file**. Not on the 30-second path.
- **What the file holds.** Drill logbook, crash-cart items and checks, SOS protocol reviews, clinical review decisions, and the office's 911 address(es), site and call-back phone. Never: the SOS event log (typed entries could hold a name), recents, switches or anything clinical. JSON, named `oms-compass-office-backup-YYYY-MM-DD.json`.
- **No-PHI check.** Restore parses the whole file before writing anything. Unknown fields, wrong types, oversize values, unknown SOS card ids or non-Compass files are rejected. Typed text (cart items, reviewer names, edit notes) that mentions patient/pt/DOB/MRN/chart/SSN/birth, a name with Mr/Mrs/Ms, a calendar date, an SSN pattern, an email or a 7+ digit number blocks the file. Save is refused by the same screen. Deliberately broad: a false alarm costs one edit.
- **Merge, never erase.** A preview lists what the file adds; **Restore these records** adds new drills, cart items and checks, keeps the newer of two reviews or decisions, and fills office phone/address only where this phone has none.
- **Tests.** Node: screen flags patient-like text and passes office items; strict parse rejects other files, extra fields and patient details; merge keeps device records; the SOS event log is never in the file. Browser (section 44): download, round trip to a second page, preview before write, merge, PHI-blocked and unknown-field files write nothing, save refused on patient-like text, allowlisted keys only, 320 px and 44 px targets.
- **Storage:** no new keys; restore writes only the existing allowlisted ones.

## v3.34.0 — Dec 13, 2026 (merge approved by Steven Dec 13, 2026; no clinical content added or changed) — Clinical review queue

Top pick #1 from the Dec 13 brainstorm (Steven approved building it). One place to clear the verification backlog.
- **Where.** Home › Settings (collapsed, bottom of Home) › **Clinical review queue · N to review**. Not on the 30-second path. Hidden in Staff view.
- **What it lists (computed from the app's own content, never typed twice).** Every `[verify]` tag in Decide modules, findings (plan rules and text), Ref cards, SOS cards and other screens (Calc DOAC half-lives, PADSS); module outcomes the app labels Unverified draft (no source or binder-only); the 10 specialty modules behind the draft gate; the draft How · technique lists (7) and Consent · discuss lists (12). Currently 98 items. Each shows where it is, why it is listed, its sources (with links) and an **Open ›** button.
- **Decisions.** Reviewer name or role (required), then **Approve as written** or **Request edit** (a short note, no patient details). Filters: To review, Edit requested, Approved, All. **Copy review list** gives approved, edit-requested and not-yet-reviewed items as text. **Clear decisions** needs two taps.
- **Safety.** A decision never changes, adds or un-gates clinical content: approved wording goes live only in a tested release. Each decision stores a fingerprint of the item's text and resets to *Text changed · review again* if a later release edits it.
- **Tests.** Node: every `[verify]` literal in the app (excluding the change log, section labels and code) is on the list; ids are unique and stable; every draft-gated module, How and Consent list is covered; decisions write only their own key. Browser (section 43): reviewer required, approve/edit/notes/filters/copy, decisions leave all plan, Ref, How and Consent output unchanged, reset on text change, two-tap clear, reload, storage allowlist, escaping, Staff view, 320 px layout and 44 px targets.
- **Storage:** one new device-only key, `oms_compass_content_review` (`{by, r:{itemId:{s, d, by, h, n}}}`; s = ok or edit, h = item fingerprint, n = edit note). AGENTS.md's storage allowlist names it. No patient data.
## v3.33.1 — Dec 13, 2026 (merge approved by Steven Dec 13, 2026; no clinical content changed) — Back keeps the right address

- Codex review of PR 43 (P2): system back inside a decision re-armed history with the restored previous-tab URL, so a reload could open that tab instead of the visible decision. History is now re-armed with the visible screen's own hash.

## v3.33.0 — Dec 10, 2026 (merge approved by Steven Dec 10, 2026; no clinical content added) — Yearly SOS protocol review sign-off

Roadmap phase 1 (readiness wedge), annual "protocol reviewed by" attestation per SOS card. Design choices confirmed by Steven Dec 10, 2026: keep the 30-day due-soon warning, no "Mark all" shortcut, reset a review when the card's text changes.
- **Card footer.** Every SOS card ends with one muted line: `Protocol reviewed YYYY-MM-DD by <name or role> · next due YYYY-MM-DD`, `Review due …` (last 30 days, amber), `Review overdue since …` (12 months or more, red), or `Office review not recorded`. It sits below the sources, so the steps and the 30-second flow do not move.
- **Readiness › Yearly protocol review.** A reviewer name-or-role field (saved on this device), one **Reviewed today** button per card (no review-all shortcut) and **Clear reviews** (two taps). Recording needs a reviewer. The Readiness summary line adds `Protocol review: N of 16 current, X overdue, Y due soon, Z updated since review`.
- **Due rule.** A review is due 12 calendar months after the date it was recorded (date arithmetic only). Recording a review never changes card content. **Reset on change:** each review stores a fingerprint of the card (title, summary, sources, step source and the step text as shown with no weight entered, adult and pediatric; so a change to a shared dose helper counts too). If a later Compass release changes that card, its review no longer counts and the footer reads `Card updated since the review on … · review again` (amber).
- **For the binder.** Print and Copy as text add an SOS protocol review table (card, last reviewed, reviewer, next due, blank signature column).
- **Storage:** one new device-only key, `oms_compass_sos_review` (`{by, r:{cardId:{d, by, h}}}`, h = card fingerprint). AGENTS.md's storage allowlist names it. No patient data.

## v3.32.0 — Dec 8, 2026 (merge approved by Steven Dec 9, 2026; draft consent and How content stays draft-gated and [verify] pending clinical review) — Back to the previous screen; plan-step resources

- **Visible back.** SOS, Calc, Ref, Patient, Assessment and finding screens show **‹** next to **⌂** whenever there is a previous screen. Inside a decision the existing ‹ still undoes one answer; with no answers left it now returns to the screen you came from (e.g., Assessment) instead of always Home.
- **Swipe and system back.** A right swipe, Android back, or the browser back button returns to the previous screen. In the installed home-screen app (no browser edge swipe), a swipe from the left edge counts too. Swipes starting on a sideways-scrolling table or chip row are ignored.
- **Privacy.** The back trail is a memory-only list of screen names (module or tab ids), capped at 20, cleared on Home. Nothing is written to storage. One history entry at most is added, so back from Home still leaves the app.
- **Plan-step resources** (Steven's picks Dec 9, 2026: how + links, inline per step, all modules from existing sources). Each plan step has a collapsed **▸ How & sources**. The outcome step shows the module's existing *What to look for* checklist as How; every step lists its sources in full (citation, basis label, check date, link) and up to 3 other modules citing the same source. Not included in the copied note. **No new clinical text**: content is reused from existing modules and the source list. Consent forms: none exist in Compass yet, so none are linked.
- **DRAFT consent talking list** (Steven's pick Dec 9, 2026: risk checklist from his OMSNIC consent forms). Under the outcome step's expander, **Consent · discuss · DRAFT [verify]** lists procedure-specific risks for extraction, implant, ridge grafting, sinus lift, oroantral closure, canine exposure, biopsy, mucosal lesion, cysts/tumors and I&D, plus a collapsed list common to every form; Office sedation plan shows the anesthesia section. **Paraphrased, not copied**, from OMSNIC-format procedure consent forms (2015 office copies); not checked against the current OMSNIC edition. **Draft-gated**: hidden in Colleague mode unless draft mode is chosen; visible in Author mode. Not in the copied note. No storage, no links to the forms.
- **DRAFT How · technique** (Steven Dec 9, 2026: reputable web sources plus his Drive). Same draft gate and `[verify]`. Canine exposure: Parkin 2017 Cochrane CD006966 (open vs closed, no difference, low certainty). Ridge graft / sinus lift: Wang & Boyapati 2006 PASS (citation confirmed via a secondary source). Biopsy / mucosal lesion: AAOMS oral lesion position paper (© 2023). I&D: Powers, MSD Manual Professional (reviewed May 2025). Author pearls from Steven's Drive journal notes (Apr–Jul 2026) are labelled author's notes. No doses. Extraction has no new How yet (no adequate primary technique source found this pass).

## v3.31.0 — Dec 7, 2026 (merge approved by Steven Dec 7, 2026; no clinical content added) — Readiness: drill logbook and crash-cart check

Roadmap phase 1 (readiness wedge), first slice, chosen by Steven Dec 7, 2026. It sits behind a closed panel at the bottom of SOS, so the emergency cards and the 30-second note path do not change.
- **Drill logbook.** When a drill started with **Start drill** is ended, it is saved on this device: date, start time, duration, number of entries, time to the simulated 911 call, and the SOS cards opened (matched to SOS card titles). **Typed log entries are never copied into the logbook**, so a name typed during a drill is not kept after the run is cleared. Up to 60 drills; the newest 12 show on screen. Real (non-drill) runs are not saved to the logbook. No names.
- **Crash cart and drug expiry.** The office types its own items and an expiry month (`YYYY-MM`). **Compass supplies no items, quantities, concentrations or required list.** Status is calendar arithmetic only: Expired (before this month), Expires this month, Expires next month, or No expiry entered (flagged, not passed). **Cart checked today** logs a dated check. Remove an item with two taps.
- **For the binder.** **Print or save PDF** prints only the readiness record: a drill table with a blank Debrief / initials column, the cart list with status, and the check dates. **Copy as text** gives the same in plain text. Each list clears with two taps.
- **Storage:** two new device-only keys, `oms_compass_drill_log` and `oms_compass_cart`. AGENTS.md's storage allowlist is updated to name them. Neither holds patient data.
- **Not built yet (later slices):** scored drill scenarios and debriefs (need Steven's scenario steps and scoring), annual "protocol reviewed by" attestation per SOS card.
- Tests: browser section 39 covers drill archiving (metadata only, no typed text), the logbook, cart add/expiry status/remove, checks, copy, print view, clearing, staff view, storage keys and no sideways scroll at 320 px. Software checks only; they do not establish clinical validity.

## v3.30.0 — Dec 6, 2026 (push approved by Steven Dec 6, 2026; monthly guideline review) — asundexian finding; ADA implant antibiotic draft noted

- **New finding: Factor XIa inhibitor (asundexian · Sunharbo).** FDA approved Nov 9, 2026; taken once daily with antiplatelet therapy after a recent non-cardioembolic ischemic stroke or high-risk TIA. From the FDA label (revised Nov 2026): interrupt at least 24 h before elective surgery or an invasive procedure, restart once hemostasis is adequate; no specific reversal therapy. From the FDA release: major bleeding higher over age 75 and in the first 90 days. The label does not say which dental procedures count, so that line is tagged [verify]. Plan for procedures likely to bleed: plan any interruption with the prescriber; local hemostatic bundle; anticoagulant + antiplatelet bleeding note; acetaminophen rather than NSAIDs [verify: carried over from the DOAC finding]. **Author protocol left blank** for Steven to decide.
- **Pre-op clearance → Antithrombotic plan:** added "Factor XIa inhibitor (asundexian): label says interrupt at least 24 h before elective invasive procedures; plan with the prescriber."
- **Wiring:** asundexian is in the antithrombotic list (assessment cross-checks) and the patient-handout NSAID guard, like DOACs.
- **Implant antibiotic prophylaxis Ref card:** new line on the ADA living-guideline draft (Nov 18, 2026) for healthy patients having implants placed without same-day ridge or sinus grafting; comments closed Nov 27, final expected spring 2027. Not final: no change yet [verify when published].
- **Sources added (checked Dec 6, 2026):** FDA label (DailyMed), FDA press release Nov 9, 2026, ADA News Nov 18, 2026.
- **Guideline sweep since Nov 1:** AAOMS and ITI posted nothing that changes Compass.
- Tests: finding-count check updated to 23. Software checks only; they do not establish clinical validity.

## v3.29.3 — Dec 2, 2026 (merge approved by Steven Dec 2, 2026; layout only, no clinical content changed) — SOS fits a phone; header fits small phones

- **Fix: SOS dose ran off the screen.** Dose chips were set never to wrap. With the LAST card open, "250 mL over 15–20 min if >70 kg; 0.25 mL/kg/min if ≤70 kg" ran 87 px past the right edge on an iPhone 13 and 156 px on an iPhone SE, so the page scrolled sideways. Dose chips now wrap inside the chip when they don't fit (`white-space:normal; max-width:100%`); short doses still stay on one line.
- **SOS emergency buttons 36 → 44 px tall** (the jump row: Cardiac arrest, Anaphylaxis, LAST, …), matching the 44 px used elsewhere for gloved, chairside taps. The row gets about 50 px taller.
- **Fix: header text overlap on small phones.** At 320–340 px wide (first-generation iPhone SE, some small Androids), on every screen with a Home button, "OMS Compass" ran under "DRAFT · v…". On screens 360 px wide or less, the title is 20 px and "DRAFT · version" stacks on two lines, so the full title shows; at any width, if the title would still reach the right side (a wider backup font before the app font loads, or the offline badge), it is cut with "…" rather than overlapping.
- **Text-overlap audit:** every screen and state (1,800 combinations: 6 widths, both modes, sections closed and open, the drawer, the Ask Claude sheet, SOS with a weight, and the handout pages in all four languages) was checked for text drawn on top of other text, and for text left hidden under the bottom bar. The header was the only real overlap.
- **Found by** a crawl of all 69 screens at 320, 390, 430, 768, 1280 and 1920 px in Colleague and Author modes, plus the handout pages. No script errors or other overflow at any size.
- **Not changed (for review):** module chips (Gate, Data inputs, Ask Claude ↗) are 36 px, "Run pre-op screen ›" and Home are 40 px.
- Tests: browser section 38 opens every SOS card at 320 and 390 px and fails on sideways scroll or SOS buttons under 44 px, and checks that the header title never runs into DRAFT · version from 320 to 430 px.

## v3.29.2 — Dec 1, 2026 (approved by Steven Dec 1, 2026) — search index holds no patient data

- **Fix: stale patient doses in search.** SOS steps fill in the entered weight. The search indexes (`idx`, `lineIdx`) were built once with whatever weight was entered at the first search and were not cleared by New patient, so keyword snippets could show the previous patient's weight-based doses (e.g. the 70-kg lipid bolus). The indexes are now built with the weight blanked (`idxNoPt`), so they contain content only, in per-kg wording.
- **Faster first search:** the indexes are prebuilt in idle time after launch (`requestIdleCallback`, else a 1.5 s timeout). Build time is about 3–6 ms in Node; not measured on device.
- **Not added: an IndexedDB cache.** Rebuilding is cheaper than an IndexedDB read is likely to be on iPhone, and persisting the index would conflict with AGENTS.md's zero-PHI storage rule. Nothing new is stored on the device.
- Tests: graph regression checks for patient-free indexes and New-patient isolation.

## v3.29.1 — Nov 21, 2026 (approved by Steven Nov 21, 2026; engineering guardrails only, no clinical content changed) — Service Worker JS/CSS lockstep, AGENTS.md, preflight check

- **Offline Service Worker (`sw.js`):** same-origin `.js` and `.css` assets (such as `handouts/v2.js` and future extracted modules) now use **network-first with cache fallback**, preventing version skew between a newly fetched `index.html` and an older cached script while a Service Worker update is waiting. Icons, manifest, and Google Fonts remain cache-first.
- **Contributor & AI handbook (`AGENTS.md`):** documents OMS Compass's non-negotiable clinical-safety invariants, zero-PHI rules, zero-build architecture, version-sync rules, and PR workflow so every future session starts aligned.
- **One-command preflight (`tests/preflight.cjs`):** verifies version sync across `index.html` (`VER` and `CHANGES[0]`), `sw.js` (`VERSION`), and `CHANGELOG.md`, checks that every `sw.js` `CORE` precache file exists on disk, guards against Service Worker JS/CSS cache regressions, and runs all four dependency-free test suites in one command. Wired into GitHub Actions (`.github/workflows/tests.yml`).
- **Tests:** added a Service Worker version-lockstep check for `handouts/v2.js` in `tests/run.cjs` (both while an update is waiting and offline after activation).

## v3.29.0 — Nov 19, 2026 (approved by Steven Nov 19, 2026; draft checklist steps still author's draft) — chairside/on-call spec: gate labels, on-call drawer, docked intraop bar

From the Nov 19 chairside PWA spec. These are updates to the existing app, as decided: the spec's 56 px header, stacked 48 px+ targets, swipe and system back, reference drawer, AAA contrast, sub-100 ms transitions, QR handoff and client-only state were already in place (v3.6, v3.22, v3.28) and are unchanged.
- **Buttons stay Yes / No / Unknown** (Oct 23 and Nov 19 decision). Only the **medical gate result** is labelled:
  - **Proceed · screen result, not a clearance**: the screen is complete with no hit.
  - **Address first**: there are hits to deal with.
  - **Verify first**: an answer is Unknown or the screen is incomplete; this never reads as Proceed.
  - **Defer elective**: an unstable condition, with a "Defer because" line listing the criteria.
  - **Escalate · monitored or hospital setting**: the same, with an urgent need.
- **On-call mode adapts:**
  - The reference drawer leads with red flags from Facial trauma and Odontogenic infection, reused verbatim from those modules (no new clinical text), plus links to Mandible fracture (it has no red-flag text), SOS and Bleeding.
  - In outpatient mode, the drawer leads with chairside quick reference instead: local anesthetic maximum (Calc), Pre-op clearance, Office sedation.
  - On-call Home adds a quick row: Facial trauma, Mandible fracture, Infection, Bleeding, SOS protocols, Copy SOAP note.
- **Docked intraop checklist:** once any checklist step is set, a slim bar stays on every screen, above the bottom bar or drawer handle. It reads "Time-out x/7 · done/total · Sign-out x/7". Tap it to open the checklist; it hides on the checklist itself. **Next patient** (two taps) clears the checklist; New patient also clears it. Memory only.
- **New checklist steps (author's draft, adapted from WHO 2009):**
  - If extraction: roots matched to the image; socket debrided and irrigated; sinus checked for upper posterior teeth.
  - If graft: graft contained, membrane stable; patient told about granules.
  - If implant: position against plan or guide; torque or stability recorded with cover screw or healing abutment to match; radiograph if planned.
  - These fold away when the procedure is "no bleeding expected". Sign-out "Hemostasis confirmed" now links to Bleeding.
- **Colleague mode on first start:** already the behavior when no choice is stored; now tested.
- Tests: browser section 37 covers colleague default, gate labels (Unknown never Proceed), defer criteria, on-call quick row, drawer switching and persistence, SOAP copy, dock position, reset, New patient and storage privacy.

## v3.28.1 — Nov 19, 2026 (approved by Steven Nov 19, 2026) — Home on every screen

- **Audit:** every app screen was opened in a phone-size browser: Decide, SOS, Calc, Ref, Patient, What's new, all modules, all findings, Assessment and Intraop. All already had Home, except Home itself and Staff view, which are home screens.
- **Ask Claude sheet:** now has **⌂ Home** next to Close.
- **v2 patient-journey page:** "‹ All topics" now sits at the top, as on the other patient pages.
- **Not changed:** the first-use "Before you use Compass" screen still has no Home, because the notice must be accepted first.
- Tests: browser section 36 opens every screen and fails if one lacks Home.

## v3.28.0 — Nov 19, 2026 (merge approved by Steven Nov 19, 2026; v2 content still a draft, not live) — v2 patient journey engine (content draft)

Built from the "OMS Compass v2" handoff, as decided on Nov 19, 2026. The engine is live; the new clinical text is held back until you review it.
- **`handouts/v2.js`**: one source for codes, link rules and content, shared by the app and the patient page. It holds procedures (`ext3`, `imp`, `aox`), stages (`c` consult, `r` post-op, `a` full journey), modifier chips (`sed grf sin ner ant prf imm`, plus `nd`) and languages (`en es kea zh`). `composeProtocol()` is pure and deterministic. Modifiers merge in a fixed order and add to "Applies to your surgery", to the right day window (day 0, days 1–2, 3–5, 6–14) and to the call-office or emergency lists. Modifier FAQs come first and are deduplicated by id. A missing translation falls back to English and is flagged.
- **Link:** `/handouts/?site=…#v-ext3-r-sed.grf-zh`, plus `-d` for a draft preview. It extends the existing hash format and the `?site=`/`?ph=` practice parameter, so the brief's `/p/` route was not used. Codes only; no names, dates, tooth numbers or free text. Parsing is strict. The patient page removes any query parameter other than `site` or `ph` from the address bar. The longest possible link is 110 characters, and every combination is tested to stay under 150. The QR uses error correction M.
- **Pain doses:** a bleeding precaution (`ant`) or a recorded medication precaution or age/weight limit (`nd`, added automatically) replaces the general dose line with "use your written plan". This applies once v2 is live; while it's a draft, the QR for the approved handout is still withheld as before.
- **Composer:** sits at the top of the Patient tab, in Author mode only while v2 is a draft. You choose procedure, stage, chips and language (the existing toggles). It shows the existing Send-to-patient card and QR, plus a character count and "Preview patient view". **While v2 is a draft, the QR and front-desk text open the approved handout for that procedure** (ext, imp or arch), in the chosen language. Only Preview opens the draft. New patient clears it.
- **Patient page:** sticky call bar; Options, Risks and Recovery tabs (the stage decides which); an expectation strip; option cards with good points and trade-offs; an "Applies to your surgery" callout; and an education-only note ("does not replace the talk with your surgeon or the consent form you sign"). Recovery has emergency, call-office and normal-healing banners, day cards with Normal/Do/Don't, and up to 8 "Common questions". All touch targets are at least 48 px. A draft link shows a red banner. A non-draft link opens the approved handout until `V2_LIVE` is set to true.
- **Offline:** the service worker precaches `handouts/` and `v2.js`, and the patient page registers it, so it works offline after its first visit.
- **Content:** **an unverified English draft** for 3 procedures and 7 modifiers. It's written from the approved handouts, FAQs and option grids, and cites existing source keys. Items new in this draft: the expectation-strip times, decision options, risk wording, the white-layer-in-socket and sharp-edge FAQs, the PRF and same-day temporary tooth chips, and the bleeding-precaution thresholds (30 min call us; 1 h, or feeling faint, emergency room). es/zh/kea come later, with back-translation, once you approve the English.
- **To go live:** review the English (Preview, or read `handouts/v2.js`), set `last_reviewed`, and set `V2_LIVE = true`.
- Tests: new `tests/v2.cjs` (427 checks: 73,728 links, strict parsing, the zero-PHI query validator, composition windows, FAQ dedup, dose withholding, readability) and browser section 35. CI runs `tests/v2.cjs`.

## v3.27.2 — Nov 19, 2026 (approved by Steven Nov 19, 2026; fluent-speaker review still pending) — 繁體中文 handouts

- **Chinese handouts converted from Simplified to Traditional (Taiwan).** This covers every 中文 handout, FAQ, option grid and patient-page UI string, in both the app and `/handouts/`, plus the PDF QR sheets (regenerated). The language button now reads 繁體中文, and the page language is `zh-Hant-TW`. The `#…-zh` links and printed QR codes are unchanged.
- **Method:** OpenCC `s2twp`, then manual corrections for clinical terms. OpenCC made errors that would have misled patients: 乾槽症 had become 幹槽症 (dry socket); 只 had become 隻 ("only"); 局部麻醉 had become 區域性麻醉; and 第3天後 had come out as 第3天后. Mainland terms were changed to Taiwan usage: 乙醯胺酚 (acetaminophen), 非類固醇消炎藥 (NSAID), 阿斯匹靈, 鴉片類, 上顎竇, 顳顎關節, 植牙/植體, 切片檢查, 齒顎矯正醫師, 醫師, 沖牙機, 洋芋片, QR Code and 週. Advil and Tylenol now appear by their English brand names, followed by the generic drug name.
- **Needs review:** a fluent Taiwanese Mandarin speaker should still review the translation. The existing "translation draft" notice stays.
- Tests: Chinese string expectations updated; all suites pass.

## v3.27.1 — Nov 19, 2026 (approved by Steven Nov 19, 2026) — source citation fixes

Checked against the source page on Nov 19, 2026 (`chk` added; display only, no gating change):
- **boneDx:** Debs et al., *Radiology* 2024;311(1):e231348 (SABR, percutaneous bone biopsy in adult chronic nonspinal osteomyelitis). Still not jaw-specific.
- **osaDx:** Kapur et al., *J Clin Sleep Med* 2017;13(3):479–504.
- **cacRev:** Schiroli et al., *Cureus* 2025;17(10):e94585. Single-case review.
- **odsDx / odsTx:** Craig et al., *IFAR* 2021;11(8):1235–48 and 2020;10(7):901–12 (PubMed via NCBI E-utilities).
- **saltri:** NSW page "current as at Mar 23, 2026".
- **fdaGaba:** the old URL was dead (404). It now points to the FDA safety page (posted 12/19/2019), and COPD was added to the risk factors.
- **fdaOpBz:** `fda.gov/media/99679` returned 404 without `www`, so the host was corrected. The document is FDA's 2016 template safety labeling change notice for opioid analgesics, and the source is relabeled to say so.
- **paxSpc:** now the US label (DailyMed, rev. 02/2026). It agrees with the UK SPC on oral and parenteral midazolam.
- **tramLbl:** US label on DailyMed (rev. 10/2026), §5.9 and §5.10.
- **mtxLbl:** US methotrexate tablet label on DailyMed (Oct 2026), §7. Penicillins and NSAIDs may increase exposure.

Partly checked:
- **padss:** the old PMID 8519409 was an unrelated orthopedic paper. It now cites Chung, *Can J Anaesth* 1995;42(11):1056–8, which defines the modified PADSS, and names the original (Chung, Chan & Ong, *J Clin Anesth* 1995;7(6):500–6). Item wording is still not checked because the table isn't in the abstract.
- **spaqi:** now cites the primary paper, Oprea et al., *BJA* 2026;136(6):1776–99. The BJA full text returned 403 and the abstract doesn't state the minor-procedure recommendation, so it stays [verify]. The note was reworded.

Clinical changes (approved by Steven, Nov 19, 2026):
- **Salivary pathway, first question:** now also asks about sialadenitis that is unresponsive to treatment, occurs in an immunocompromised patient, or comes with facial nerve palsy. Yes → emergency assessment, matching the NSW emergency criteria. Still unchanged: the oMed and oDental branches cite saltri but have no NSW counterpart.
- **Methotrexate prescribing check:** adds "avoid nitrous oxide sedation" (US label §7: "Avoid nitrous oxide anesthesia in patients receiving methotrexate"; it potentiates the drug's effect on folate-dependent pathways). Corrected before merge from a softer "confirm with the prescriber" wording, which an automated review caught. The NSAID/penicillin wording now follows the label ("raise methotrexate levels"). The `[verify against the US label]` tag is removed now that the label has been checked, so the methotrexate plan is no longer draft-gated.
- Tests: 2 new graph checks.

## v3.27.0 — Nov 18, 2026 (approved by Steven Nov 18, 2026) — provisional safer assumption, SOAP note

- **Unknown → provisional safer assumption.** `walk()` is unchanged: Unknown still halts and no plan is finalized. The pending panel now adds “What this answer decides” (where Yes and where No lead) and, for 124 of 180 questions with a curated safer answer (`CZ`), continues the path on that answer as **Provisional · not a plan**, with the next question or the provisional outcome and the list of assumptions. The 56 measurement, exam and treatment-choice questions have no default and stay paused. Draft-gated and sedation-age-gated content stays withheld in the provisional view. The copied note adds the provisional lines and a “Verify before finalizing” list.
- The safer answers are the author's clinical-safety judgement (e.g. NSAID contraindicated? → assume Yes; fasting met? → assume No; call-triage red flags → assume Yes), not a source recommendation. A tone-based automatic rule was rejected because it chose unsafe branches (e.g. NSAID contraindicated → No).
- **Copy SOAP note · whole encounter.** One plain-ASCII, de-identified note: S (context, pre-op screen, medical modules, phone triage), O (weight, ASA, exam/procedure module answers), A (findings, overall disposition, each module's outcome or pending/provisional status), P (anesthetic limits, plan and alerts, module plans, Verify before finalizing). Built from the existing Assessment note plus every decision module used. Nothing is stored or sent.
- Fixed before merge (found by automated review, verified): the Yes/No branch preview now applies the age/weight/medication reconciliation, so a child no longer sees the adult acetaminophen dose; the SOAP note now reports modules blocked by a data/answer conflict or invalid measurement.
- Tests: 12 new graph checks for the assumption map, non-mutation of answers, gating, reconciled previews and the SOAP note.
## v3.26.0 — Nov 12, 2026 (approved by Steven Nov 12, 2026) — Recent row, Staff view, SOS run mode, Ref card dates

Steven's choices, Nov 12, 2026: staff see call triage, handouts and SOS only; the SOS log stays on the device until cleared; Call 911 dials and shows a script; home gets a Recent row and nothing else moves.

- Home: one-line Recent row above Pinned with the last four modules opened that are not already pinned. Module order is unchanged. Stored on the device as module ids only.
- Staff view: a switch in Settings. Shows Post-op phone call triage, patient handouts/QR and SOS. Search, decision modules, findings, Calc, Ref, What's new, Assessment, Intraop and Ask Claude are blocked or hidden, including when the app launches on a saved link to one of them. "Clinician view" switches back; there is no passcode. Practice mode (Author or Colleague) is unchanged underneath, so handouts keep the office details.
- SOS run mode: Start emergency timer, or Start drill (no dialing). A sticky bar shows elapsed time and time since the last entry. One-tap entries (O₂ on, Monitors on, IV access, Epinephrine IM, AED attached, CPR started, Reversal given, Glucose given, EMS arrived), a typed entry for drug, dose and route, and automatic "Opened card" entries. Copy record gives a timestamped text record. End and Clear each need a second tap. The log is saved on the device until cleared; New patient and reload do not clear it. It holds no patient fields; typed entries are the user's responsibility ("No names").
- Call 911: a tel:911 link that also starts the timer and logs the call, plus a script: nature of the emergency, office address, patient status, call-back number, stay on the line and send someone to the door. In a drill the button shows the script and does not dial. Both office addresses are built in (Johnston: 1414 Atwood Ave, Suite 340, Johnston, RI 02919, given by Steven Nov 12, 2026); either can be overridden on the device. Colleague mode uses the user's own saved phone and typed address.
- Ref: each card shows "Last checked against sources" or "Not yet checked against sources", with a count at the top (0 of 25 today). No card has been given a date; a date is added only after that card is checked.
- Saved-data wording updated on the first-use screen and home footer: nothing clinical is saved except the SOS event log.
- Launch: the first screen is drawn before this section loads, so home is redrawn once at launch when there is a Recent row or Staff view to show.
- Tests: browser 756 (36 new in section 34, served over local http so storage persists across reloads; three storage checks now allow the recent-module list); graph 29; reconciliation 78; clinical workflow 39. Software behavior only, not clinical validation. Not tested on a real iPhone or the installed app: tel: dialing, clipboard and storage there are unverified.

## v3.25.0 — Nov 12, 2026 (approved by Steven Nov 12, 2026) — Author-mode gate, healthy-adult shortcut, Ask-Claude handoff

From the Nov 12 audit. Steven's choices: optimize for himself and office staff; remove the draft gate in Author mode; build the Ask-Claude handoff first; include the "No to all six" shortcut.

- Author mode: source-unverified content shows without the "Enable draft material" tap (module plans, finding plans, the 5 Unverified-draft Ref cards). The Unverified draft label stays, and the copied note carries one line: "Draft content: source not independently verified." Colleague mode is unchanged: same gate, same withheld note.
- Pre-op clearance, Author mode, first question only: "Healthy adult 18+ · No to all 6" answers the six screen questions No in one tap and lists them on the button. It answers only steps waiting for a manual answer; a data input that auto-answers a step, or a loaded photo triage, is never overridden (the button is hidden once triage is loaded or anything is answered). When all six end No it records ASA I and treats the patient as an adult for the analgesia age hold. An entered age under 18 or weight under 50 kg still withholds the adult plan. Changing any answer to Yes clears the ASA I and the adult assertion. The note records "Clinician confirmed in one tap".
- Not changed: the analgesic contraindication and interaction screen. After the shortcut the analgesia line still asks for that screen; no regimen is chosen for the clinician.
- Ask Claude: a chip on module screens and a button on plan, finding and Ref card screens. It opens a sheet for the question and copies a prompt holding the module, answers, open question and criteria, age and weight if entered, the Compass text shown, and answer rules (answer first, cite primary sources, do not recalculate doses). Links are https://claude.ai/new and https://chatgpt.com/ with no query string; clinical text travels by clipboard only. Not on SOS.
- Copied note: the "LA maximum: weight not entered" line is omitted when no weight is entered.
- Fix (v3.24.0 regression): the module top bar had three grid columns for four buttons after Home was added, so SOS dropped onto the chip row and covered the first chip. Now four columns.
- Label: the two Pre-op results "No exclusion found by this screen" (local anesthesia; office sedation) carried "Unverified draft" only because no source key is attached. They are now labelled Screen result with no draft chip, gate or note line, in both modes (Steven, Nov 12, 2026). Any [verify] text or cited source restores the normal label.
- Kept at Steven's choice: the analgesic contraindication screen guard after the shortcut.
- Tests: browser 720 (26 new or changed: section 33 plus one Ref-gate check split into Author and Colleague; the service-worker update check failed once in four runs and passed on rerun); graph 29; reconciliation 78; clinical workflow 39. Software behavior only, not clinical validation. Not tested on a real iPhone or installed PWA.

## v3.24.0 — Nov 12, 2026 (approved by Steven Nov 12, 2026) — obese sedation scaling

- Sedation card: when weight >120% of ideal or BMI ≥30 (height and sex from the Body weight card), Precedex load, re-bolus and fast load use adjusted body weight; ASA I–II ketamine uses ideal body weight. Midazolam, propofol touches, Decadron and glycopyrrolate stay fixed. Never above actual weight. Steven's choices, Nov 12, 2026.
- Actual-weight doses kept under "More", plus a 1:1 ketofol line (propofol 10 mg/mL 10 mL + ketamine 50 mg/mL 2 mL = 12 mL, ≈8.3 mg/mL each).
- Without height or sex, the card shows actual-weight doses and a one-line prompt. Typing height updates the table live.
- New source: dexmedetomidine on adjusted weight in obese ICU patients (Atyia 2023; Robertson 2025) — infusion data, not office bolus; ketamine on ideal weight is convention. Tagged verify.
- Height in cm or feet + inches (Body weight card); the fields mirror each other and feed BMI, ideal/lean weight and the sedation table. Weight already takes kg or lb.
- Home button (⌂) on every page: top bar of SOS, Calc, Ref, Patient and What's new; module, finding and assessment headers (finding/assessment ‹ now shows ⌂ — same action). The standalone patient page already returns to its topic list on every page.
- Before-sedation handout: no smoking or vaping for at least 2 days before (was 12 hours); cannabis 3 days unchanged. EN/ES/Kriolu/中文, app and standalone page. Translations pending native-speaker review, as before.
- Tests: browser 694 (23 new, sections 31–32); graph 29; reconciliation 78; clinical workflow 39.

## v3.23.1 — Nov 6, 2026 (approved by Steven Nov 6, 2026)

- Consultation workspace removed at Steven's request: the Consult tab, its Home card, “Return to consultation” and “Review all symptom groups” buttons, `consultation.js`, `consultation.css` and the consultation browser suite. The original post-op call triage is unchanged.
- Kept from v3.23.0: all audit corrections, the draft gate (now inline in `index.html`), office sedation from age 13 and every earlier feature. The graph/preservation suite is now `tests/graph.cjs` (29 checks; the 29 workspace-only checks were removed with the workspace).

## v3.23.0 — Nov 6, 2026 (approved by Steven Nov 6, 2026) — consultation workspace and audit corrections

- Add an EMR-neutral consultation workspace for initial evaluation, before-booking readiness and surgery-day confirmation, with reviewed structured/text intake and a concise note/task handoff.
- Separate implant/full-arch planning, mucosal/jaw pathology, specific cancer/immunosuppressive therapies and anesthesia suitability. Add surgeon-selected medical/prosthetic requests and a full postoperative symptom review; retain the original quick tools and all v3.22.0 feature IDs.
- Correct airway/imaging order, analgesic reconciliation, adult sedation scope, unanswered exports, ongoing implant nerve injury, jaw differential/biopsy routing, MRONJ eligibility, avulsion dry time, BMJ attribution, qualifying IE procedure, dialysis scheduling, numeric conflicts and off-anticoagulant INR currency. Keep detailed source-unverified recommendations behind explicit encounter draft selection.
- Add distinct NY/CT/RI/MA/NH source/verification prompts without claiming compliance. Keep clinical data session-only and EMR continuity vendor-neutral.
- Preserve current handouts, languages, sharing, QR assets, calculations, SOS, intraoperative records and exports. Version and cache the additive assets; wait for existing clients to close before worker activation.
- Add full graph/preservation and browser acceptance checks. See docs/reviews/IMPLEMENTATION-REVIEW.md for evidence, exact scope and pending independent source/clinical/state/device review. No full-text or clinical validation of all cited books/apps is claimed.

Independent validation before merge (Claude, Nov 6, 2026):
- **Draft gate narrowed (defect fixed).** As delivered, the gate hid content whenever a cited source had no “checked” date in the source list. That hid 37 of 39 modules by default, all 25 Ref cards and 10 of 22 findings, including the ADA 2024 analgesic guidance, AHA 2021, ITI consensus content and the call-triage 911 script. Now gated: the 12 listed specialty modules, the dysplasia branch, and content the app already labels “Unverified draft” ([verify] text, binder source, or none). Default now: 5 Ref cards, 3 findings and some non-urgent outcomes in those modules.
- **Urgent outcomes always shown in full**, with the source warning above them (previously replaced by a generic “prompt assessment” line).
- **Author content keeps its existing handling.** Your sedation card and author Ref cards show in Author mode; Colleague mode folds them behind “Show Author’s Clinical Protocol”, as before. They are not draft-gated.
- **Office sedation from age 13** (Steven, Nov 6, 2026; was ≥18 in the delivered patch, <12 lockout before). An entered weight under 40 kg still closes the gate. Ages 13–17 show an adolescent note (AAP/AAPD guidance; check fixed doses against weight-based limits).
- Audit docs (docs/audit-2026-11-06) kept out of the public repo at Steven's request: they hold interview answers and practice context. Inherited public content (office phones, binder link, personal-note Ref cards) approved by Steven to remain.
- Tests: reconciliation 78; clinical workflow 39; consultation 55 (3 new, 1 retargeted from age 15 to 12); browser 671 (8 new, section 30); consultation browser 31.

## v3.22.1 — Nov 6, 2026 (approved by Steven Nov 6, 2026)

Patient handouts condensed without losing information.

- Post-op and sedation handouts: English 1,433 → 1,306 words (9%); Español 6%, Kriolu 5%, 中文 5% (characters). The handouts were already cut 22% in v2.13.1, so the remaining savings are mostly wording.
- **Pain Medication Instructions** (extraction, implant/graft, full-arch; all four languages) about a third shorter. Kept: Advil 400 mg (two 200 mg) + Tylenol 500 mg (one Extra Strength) together every 6 hours for the first 24–48 hours, with food or a snack, ideally before the numbness wears off; then as needed; daily maximums ibuprofen 2,400 mg (only if directed) and acetaminophen 3,000 mg; no other ibuprofen/NSAID/acetaminophen products without asking; call if pain worsens after improving or relief is inadequate. Dropped only “(conservative limit)”.
- English lines tightened (contractions, merged sentences); same content. Spanish, Kriolu and 中文 changed only in the pain block and the Spanish/中文 bleeding line.
- Checked by script: every number in each shortened line is still present; every “Call us” and 911 line keeps its flag; item order unchanged (pictograms and medication-precaution swap still line up). Compass and the patient page carry identical text.
- **Added:** “Trouble breathing or swallowing: call 911” to the implant, bone graft and sinus lift handout (EN/ES/Kriolu/中文, same wording as the extraction handout), shown first with the call-us line. Steven approved Nov 6, 2026.

## v3.22.0 — Nov 6, 2026 (approved by Steven Nov 6, 2026)

Send to patient without exposing your number; office phone always; new pain-medication wording.

- **QR on the share card.** The patient scans it chairside; it opens that handout in their language on the patient page (`/handouts/`). No phone number or account is exchanged. The link holds only the practice (`?site=bayside` or a colleague's `?ph=` office number), the handout id and the language; never patient data.
- **Short text for the front desk.** “Copy text for front desk” copies: title, “📞 Call the office: (number)”, the call-us and 911 lines, and “All instructions and FAQs: link”. About 400 characters. “Share from my phone” remains and is labelled as sending from your own number.
- **Rendered card instead of a text box.** Big tappable Call button, warning lines, QR; full text folded under “Show full text”.
- **Medication precaution or age/weight limit:** no QR or link, because the patient page shows the general pain doses. Copy/share use the full text, which withholds them.
- **Office phone always.** Colleague mode asks once for the office phone (Settings or the card), saved on this device only; until set, the card asks for it and offers no send button. Shared full text now ends with “📞 Phone: (number)” in both modes.
- **Review request** removed from post-op text and the patient page's post-op view; it stays in the day-7 message and on the patient page home.
- **Patient page:** sticky “Call the office” bar at the top; “All instructions and FAQs” link at the bottom of each page; `?ph=` support for colleagues.
- **Pain instructions** (extraction, implant/graft, full-arch; EN/ES/Kriolu/中文) replaced with Steven's wording: “Pain Medication Instructions” — Advil (ibuprofen) 400 mg (two 200 mg tablets) plus Tylenol (acetaminophen) 500 mg (one Extra Strength) together every 6 hours for the first 24–48 hours, with food, before the local wears off; then as needed. Daily maximums: ibuprofen 2,400 mg (only if directed), acetaminophen 3,000 mg (conservative). No extra ibuprofen/NSAID/acetaminophen products without checking. Call if pain worsens after improving or relief is inadequate. Removed from the old line: Tylenol 500–1,000 mg, “never exceed 4,000 mg from all medicines”, “for 2–3 days”, “use a prescribed opioid only if needed”. The separate “Skip ibuprofen with kidney disease…” line is unchanged. Translations machine-drafted, pending native-speaker review.
- QR codes are made in the app (offline; no library). Output checked module-for-module against the reportlab QR encoder: 112 matrices, all 8 masks, versions 1–10, 0 differences.
- Tests: 662 browser checks (17 new, section 29); clinical workflow 39 (5 new, 3 updated for the new pain text); reconciliation 78.

## v3.21.1 — Nov 4, 2026 (approved by Steven Nov 4, 2026)

Fix for "some calculators don't work" (ideal body weight, maintenance fluids, creatinine clearance: result never appeared).

- **Cause:** every keystroke in the age/weight bar redrew the whole Calc tab, including the field being typed in. On a phone that closes the keyboard. Typing the first digit of a weight (e.g. "8" of 80 kg) also briefly met the under-40 kg pediatric lockout, which changed the layout and forced a full redraw. Weight often never registered, so these calculators kept waiting for it. The same applied to the SOS weight bar.
- **Fix:** redraws now keep the block being typed in and replace everything around it; the kg/lb pair and the weight line still update live.
- Comma decimals accepted for weight and calculator numbers (80,5; 1,0). Missing-input messages now say "bar at top" for age and weight.
- Tests: 645 browser checks (8 new, section 28); reconciliation 78; clinical workflow 34.

## v3.21.0 — Nov 4, 2026 (approved by Steven Nov 4, 2026)

- **Pathology & pain, 8 → 6 entries.** No clinical rule changed; the nodes are copied from the original pathways, so each answer gives the same plan as before.
  - *Oral mucosal lesion & dysplasia:* new first question "Biopsy report already shows epithelial dysplasia or carcinoma in situ?" No → the mucosal-lesion steps; Yes → the dysplasia steps.
  - *Jaw lesion & radiolucency:* aggressive signs → established diagnosis → non-vital tooth, then the radiolucency differential, whose outcomes now add "Next: aspirate, then incisional biopsy (or excisional if small)".
  - The old Jaw radiolucency and Dysplasia pathways still open from old links but no longer appear on Home or in search.
- **Pinned row:** Photo triage (opens Claude with the triage prompt) replaces Sedation plan, which stays under Anesthesia & medical.
- Tests: 637 browser checks (9 new, section 27); reconciliation 78; clinical workflow 34.

## v3.20.0 — Nov 4, 2026 (approved by Steven Nov 4, 2026)

- **Keyword search:** a new "Keyword matches" list shows the sentence that matched (module questions, plans and notes; SOS steps; Ref items; handouts) with the words highlighted, each opening its topic. Topic results and the "No Compass entry" message are unchanged.
- **Starts on Decide:** opening the app with a leftover module address (#extraction etc.) goes to Decide and clears it. Deliberate tab links (#handouts, #emergency, #calc, #ref) and old triage links still work.
- **Photo triage prompt:** asks for red flags, ASA, recommendations and a proceed read, in that order, and requires the CT1 code as the last line even when a triage skill is used, nothing is found, or the photo is unreadable. Your Claude "preop-triage" skill itself was not edited.
- **Intraop checklist, All-on-X group** (folds for no-bleeding or simple procedures): prosthetic plan; fiducials and pre-op scans; bone reduction and restorative space, with your low-sinus technique; guide seating; insertion torque (bury or delay if inadequate; posterior ≥4 mm diameter); multi-unit abutments; conversion (passive fit, sealed channels, no cantilever contact); post-placement scan, PRF/grafts, masseter toxin if planned; records, soft diet and no clenching. From your Bayside All-on-X protocol, Implant Ninja notes and journal; not a cited guideline.
- **Ref, 8 new cards** from your Drive notes (OMS Lecture Pearls; Surgical pearls exported from Apple Notes; Oral pathology & imaging) and Readwise (All-on-X, micromotion): asthma & COPD; pediatric & geriatric anesthesia; sedation pharmacology; neuromodulators & Kybella; radiograph interpretation; non-odontogenic jaw lesions; oral cancer workup & neck (notes cite AJCC 7th edition — flagged); full-arch & digital workflow. Labeled as your notes; doses not label-verified.
- **Calc, 6 new calculators:** creatinine clearance (Cockcroft-Gault, with adjusted weight when >120% of ideal); BMI, ideal, lean and adjusted body weight; modified PADSS (item wording [verify]); DOAC time since last dose (half-lives [verify]; the timing rule stays in the DOAC finding); ASA class helper (suggestion from ASA examples); fasting insulin dose (ADA 2026 ranges already in the app).
- **Translations:** Google Translate could not be used from this environment (Google returned its automated-traffic page; no API credentials). Instead, every number was compared across English, Spanish, Kriolu and Chinese handouts and FAQs: no dose, time or temperature differs; the only differences are words written as digits.
- Tests: 628 browser checks (16 new, section 26); reconciliation 78; clinical workflow 34. Software checks only; not clinical validation.

## v3.19.0 — Nov 3, 2026 (approved by Steven Nov 3, 2026)

Four new decision pathways (41 total), from an external patch built on v3.16.0 and reconciled onto v3.18.1. Topic selection informed by the Laskin & Abubaker table of contents; chapters not consulted.

- **Salivary and submandibular swelling:** airway/deep-space/systemic → emergency (EMS for threatened airway); discrete or persistent mass, fixation or facial weakness → expedited head-and-neck assessment and imaging; dental source → Odontogenic infection pathway (linked); acute tender gland with duct pus → same-day assessment for suppurative sialadenitis; meal-related recurrent swelling → evaluate for duct obstruction, consider ultrasound and specialist referral; otherwise focused evaluation. Source: NSW Health adult salivary referral criteria.
- **Suspected jaw osteomyelitis:** deep-space spread, airway or instability → emergency; prior radiation or antiresorptive exposure → evaluate for ORN/MRONJ (MRONJ pathway linked); unexplained sensory loss, mass or atypical destructive lesion → expedited lesion workup with imaging and tissue diagnosis; drainage, nonhealing socket or bone changes → dental source and extent of bone involvement, cross-sectional imaging, deep tissue or bone for culture and histopathology when indicated. Sources: SABR adult chronic nonspinal osteomyelitis consensus (general, not jaw-specific), AAOMS 2022, ISOO-MASCC-ASCO 2024.
- **Suspected odontogenic sinusitis:** vision change, diplopia, painful eye movement or neurologic signs → emergency; ENT-confirmed sinusitis + confirmed ipsilateral dental source → coordinated source control and sinus management; unilateral purulence, foul smell or maxillary symptoms with a plausible dental source → dental evaluation and ENT confirmation (typically nasal endoscopy); otherwise other causes (mucosal thickening alone is insufficient). Sources: international consensus statements on diagnosis and management.
- **Adult OSA referral:** known OSA → obtain study and treatment history; suspected → sleep referral; prior negative/inadequate home study or complicating condition → in-lab polysomnography. Kept separate from Office sedation plan. Source: AASM adult diagnostic testing guideline.
- **Steven's review answers (Nov 3, 2026), applied:**
  - Osteomyelitis: the atypical-lesion question (numb lip/chin, mass, destructive lesion) now comes before radiation/antiresorptive history, so possible recurrence or malignancy is never routed to ORN/MRONJ first. It shows as an expedited action (amber), not the emergency box.
  - Osteomyelitis: antiresorptive exposure defined (any current or past bisphosphonate, denosumab or antiangiogenic). Workup adds a jaw imaging sequence labeled author's practice in the text (panoramic → CBCT/CT → MRI as needed; kept visible in Colleague mode), host factors, and antibiotic timing (stable: sample before antibiotics where feasible; unstable/spreading: empiric antibiotics without waiting).
  - Salivary: new branch for bilateral or diffuse swelling with fever/viral prodrome or systemic disease → medical evaluation. Source relabeled as referral criteria, not a clinical guideline.
  - Odontogenic sinusitis: new branch for a recent sinus opening, graft or implant → Oroantral communication. Dental-first sequencing allowed when the source is clear and symptoms mild, ENT first when severe or foreign material is present [verify].
  - Sources: citation details added (AASM 2017; sinusitis consensus 2020 and 2021); all five marked not checked from this environment, with no check date.
- Reconciliation: test counts updated to 41 pathways and 22 findings; links to Odontogenic infection, MRONJ staging and Oroantral communication.
- Tests: 612 browser checks (29 new, section 25); reconciliation 78; clinical workflow 34. Software checks only; not clinical validation.

## v3.18.1 — Nov 3, 2026 (approved by Steven Nov 3, 2026)

Safety fix found by the code review of v3.18.0 after merge.

- **Top open question, number entry:** each keystroke re-rendered the panel, so the field vanished after the first digit. Typing an INR of 3.6 recorded 3 (in Author mode: Proceed instead of Defer). The field now stays while typing; the panel advances when the entry is finished. The overall chip still updates live.
- Tests: 2 new browser checks.

## v3.18.0 — Nov 3, 2026 (approved by Steven Nov 3, 2026)

Handoff items: one chairside decision, fewer taps.

- **One disposition everywhere.** The pre-op screen is now a disposition source like any finding. Assessment, the procedure view (chip and gate box) and the copied note show the same overall disposition, the reason ("most restrictive source") and a "Next action" line.
  - Unstable or unoptimized condition + elective → Defer elective care. + urgent → Refer / change setting (monitored or hospital setting; do not defer). Urgency unknown → Defer, provisional, with the urgency question listed.
  - Unknown or incomplete pre-op screen → Verify first. Gate findings (IE prophylaxis, antithrombotic, airway) → Proceed with changes, with the items named.
  - Fixed: with no findings, a STOP on the pre-op screen gave no disposition on Assessment; urgent cases were told to defer.
- **SGLT2 readiness.** New inputs: fasting under local; dose-free days before the procedure day (an interval, not a date); timing confirmed.
  - Hold needed for sedation/GA, major surgery or fasting: confirmed ≥3 dose-free days (≥4 ertugliflozin) → Proceed (ADA 2026, FDA labeling).
  - Missed hold, elective → Defer and reschedule; any exception agreed with anesthesia and the prescriber (missed-hold handling is not settled: APSF 2025).
  - Missed hold, urgent → Proceed; monitor closely for ketoacidosis after surgery, including with normal glucose (ADA 2026). Pre-op ketone check marked [verify].
  - Unconfirmed or unknown timing → Verify first. Agent unknown with exactly 3 days → identify the agent.
  - Local anesthesia with normal eating: ADA 2026 and FDA labeling address scheduled surgery, not minor local-only care; stated as a guidance gap (SPAQI 2026 consensus reportedly suggests continuing; [verify]).
- **Top open question in the procedure view.** One line ("Changes the plan: …") that expands to answer the highest-ranked open question in place, with what each answer changes. Reuses the existing ranking.
- **Biopsy result follow-up.** Copy-ready EHR block: result owner (role), expected turnaround in days, overdue action (suggested workflow), patient told, discordant-result step. Unset fields are flagged. New patient clears it.
- Tests: 579 browser checks (19 new); reconciliation 78. Software checks only; not clinical validation.

## v3.17.0 — Nov 3, 2026 (approved by Steven Nov 3, 2026)

Wider drug coverage, chosen by how common a drug is and how much harm it can do in oral surgery. Three new findings (22 total).

- **Sedation interactions:** daily opioids, benzodiazepines and gabapentin/pregabalin stack with sedation (FDA 2016 boxed warning; FDA 2019 gabapentinoid warning). Unknown breathing risk keeps the plan unresolved. Paxlovid or another strong CYP3A4 inhibitor: no oral midazolam; IV midazolam only with close monitoring and a lower dose (UK label; US label marked [verify]).
- **Post-op prescribing check:** SSRI/SNRI → no tramadol (serotonin syndrome, seizures; label). Lithium → no NSAIDs (NHS safety notice). Methotrexate → NSAIDs and penicillins only with the prescriber (label; [verify] US wording). Lithium or methotrexate now suppresses routine ibuprofen advice from other findings and raises a conflict; patient handouts also withhold NSAID dosing unless both are answered No. All three answered No resolves the check.
- **Insulin & sulfonylureas:** local with normal eating → usual doses; fasting → written plan from the diabetes prescriber, with the ADA 2026 dose ranges already in the Diabetes module. Pump, premixed/concentrated insulin or recurrent hypoglycemia → individualized plan first. "Mealtime insulin not taken while fasting" is marked [verify].
- **Post-op analgesia pathway:** lithium/methotrexate added to "NSAID contraindicated?"; tramadol caution with SSRIs/SNRIs.
- **Source limits:** this environment could not open DailyMed, FDA, PubMed or ADA journal pages. New sources record that in their check note. Please review every [verify] line before approving.
- Tests: 560 browser checks (20 new); reconciliation 78. Software checks only; not clinical validation.

## v3.16.1 — Nov 3, 2026 (approved by Steven Nov 3, 2026)

Layout fixes from an audit against a page-design checklist, limited to what helps at the chair. No clinical content or rule changed.

- **Finding header:** the title wraps to two lines and the status pill wraps, instead of both being cut off at phone width.
- **Unresolved panel:** each answer's outcome is its own row with a colored disposition pill, replacing one run-on line. The panel note is shortened to "Provisional until these are answered. Unknown is never read as normal." Copied notes keep the same outcome text.
- **Practice-mode bar:** shown on a finding or the assessment only when switching Author/Colleague changes a plan or a question there. Home keeps the switch.
- Not changed, on purpose: the many small type sizes, the all-caps badges (each carries distinct safety information), the module subtitles on Home and the app's own colors.
- Tests: 540 browser checks (8 new); reconciliation 78. Software checks only; not clinical validation.

## v3.16.0 — Nov 2, 2026 (approved by Steven Nov 2, 2026)

- Acetaminophen: recommend 3,000 mg/day; absolute adult ceiling 4,000 mg/day from all products, lower individual limits apply. All four patient languages and standalone page synchronized.
- Fasting insulin guidance now separates basal analogs from NPH, retains type 1 basal safeguards and avoids automatic fasting reductions under local anesthesia with normal eating. Primary ADA 2026 source review recorded.
- GLP-1 escalation, GI symptoms and maintenance risk use consistent policy text across pre-op, sedation and findings; unknown risk remains unresolved.
- Case parser leaves negated/past context unticked and presents competing lab values for explicit single-result selection with date verification.
- First acknowledgment no longer changes Colleague to Author on reload; explicit saved modes remain intact.
- Patient exports preview current text, carry medication precautions/version/translation status, and withhold generic adult analgesic schedules when recorded risks apply.
- Decision criteria shown inline; redundant criteria control removed. Sedation instructions use elapsed 24 hours; unreachable opioid-step wording removed.
- Validation: 78 reconciliation checks (720 combined cases), 34 clinical-workflow checks, 532 browser checks; all passed. Software checks, not clinical validation. See docs/reviews/CLINICAL-WORKFLOW-REVIEW.md for sources, limits and remaining review.

## v3.15.0 — Nov 2, 2026 (approved by Steven Nov 2, 2026; merged to main)

Two bridges prompted by a market comparison: free-text input and imaging AI output.

- **Read as a case.** Type or paste a short history in search, e.g. "72M on Eliquis, INR 2.6, 3 simple extractions under IV sedation". Compass proposes each finding, lab and context item as a tick box. Nothing is recorded until you tap Add, and only ticked items are recorded.
  - Fixed rules on the phone, not AI: nothing is sent anywhere. The typed text is never stored in the assessment or copied into notes.
  - Negated drugs ("denies blood thinners") and held drugs ("stopped Plavix") start unticked. Past antiresorptive or radiation exposure stays ticked, because it still counts.
  - Lab units are never assumed; a platelet count without a unit is not recorded. Replacing a lab clears answers about the old result, as in v3.10.
  - An existing answer is never overwritten unless you tick the replacement. An extraction count without "simple" is not ticked.
  - Unrecognized drugs are listed ("No Compass entry for: metformin"), not silently ignored. Dates and long numbers trigger an identifier warning.
- **Free-text questions.** When no module matches every word, the closest modules are shown instead of "no entry".
- **Imaging AI flag finding.** Record what radiograph or CBCT software flagged: periapical radiolucency, impaction, IAN proximity, sinus change, possible carotid calcification, TMJ change or other lesion.
  - The plan waits for your own read: "I see it too", "I do not see it" or "Unsure".
  - Each flag links to the matching module (Third molars panoramic-sign step, Odontogenic infection, Jaw radiolucency, Sinus lift, TMD and others).
  - Compass does not read images and connects to no vendor; vendor names are search terms only.
  - Carotid: refer to the physician with the image; panoramic films are not vascular screening tools. Source: a case-based review (PMC12614913). The look-alike list is marked [verify].
  - Other flag types are labelled Unverified draft until reviewed.
- **Automated tests on GitHub.** A GitHub Actions workflow (`.github/workflows/tests.yml`) runs both suites on every pull request and push to main, so a failing change can be blocked from merging.
- Tests: 515 browser checks (35 new); reconciliation 78 (3 new), with the 720 combined cases now including the imaging finding. Software checks only; not clinical validation.

## v3.14.1 — Nov 2, 2026 (approved by Steven Nov 2, 2026; merged to main)

- **Bottom bar fits narrow phones.** At 400 px and below the three buttons use 14 px text and tighter padding, so “Assessment” is no longer cut off at 320 px. A count (e.g. “· 12”) wraps to a second line instead of clipping. Layout only; no clinical content changed.

## v3.14.0 — Oct 31, 2026 (approved by Steven Oct 31, 2026; merged to main)

Two features prompted by DSN (AI phone agent; nerve detection), adapted to Compass: no server, no patient data.

- **New module: Post-op phone call triage** (Post-op & complications; also under Hospital on-call). For the person answering the phone. Emergencies first, then in order: bleeding (with pressure coaching; blood thinner or heavy → come in now), infection signs (same day; surgeon reviews before antibiotics), dry socket (within 24 h), numbness next day (call back today; exam this week), sinus signs (1–2 days; sinus precautions), full-arch bridge problems (1–2 days), rash or vomiting (call back today), otherwise reassure with the handout. Each outcome links the matching module; thresholds match the post-op handouts (fever over 100.4°F). Author's draft built from the handouts and textbooks already cited; clinician review needed.
- **Third molars & extractions: Nerve-risk X-ray signs** (Rood & Shehab's seven panoramic signs, plus "overlap, no sign"). Any of the three strongest (darkening of the root, interruption of the white line, diversion of the canal; Su 2017 meta-analysis: one sign ≈ five-fold risk) answers the panoramic-sign step Yes and suggests CBCT if it would change the approach. Weaker signs or overlap alone never auto-answer; overlap without a sign does not rule out contact (JOMS 2008).
- **Post-op call triage pinned** on Decide, between Extractions and Post-op handouts (six pins, two columns).
- Tests: 480 browser checks (10 new; module count 36 → 37); reconciliation 75. Software checks only; not clinical validation.

## v3.13.1 — Oct 31, 2026 (approved by Steven Oct 31, 2026; merged to main)

- **Fix:** "Log to outcomes registry" did nothing when tapped (the click check read the button's empty data value as "no"). It now copies the CR1 line and shows the registry link. The v3.12 test only checked that the button existed; two new tests tap it.

## v3.13.0 — Oct 31, 2026 (approved by Steven Oct 31, 2026; merged to main)

- **Option grids translated** into Español, Kriolu and 中文 (machine-drafted by Claude; pending native-speaker review, like the other translations). Same rows, numbers and sources as English. On the Patient tab they follow the selected language, and Share sends that language.
- **Patient page:** new 4th section, "Choosing a treatment", with the three grids in all four languages. Direct links work (e.g. `#ogimp-es`, `#oggraft-zh`). The caveat ("numbers are averages from studies, not a promise for you") shows on every grid.
- Front-desk QR sheets unchanged (they list post-op instructions and FAQs only).
- Tests: 464 browser checks (4 new; the patient-page mirror test now also compares option-grid text); reconciliation 75. Software checks only; not clinical validation.

## v3.12.0 — Oct 31, 2026 (approved by Steven Oct 31, 2026; merged to main)

Patient side, from the Oct 30–31 audit.

- **Red flags first.** In every post-op handout, the "call us" and 911 lines now come first and are highlighted, on the Patient tab, in shared text and on the patient page, in all four languages. No wording changed.
- **Pictograms.** One icon per handout line (bleeding, ice, no straws, no smoking, diet, pain medicines, phone, 911…). Hidden from screen readers.
- **Teach-back.** Three questions under each post-op handout for the clinician ("I want to be sure I explained it well. Can you tell me…"). Not in shared text. AHRQ Health Literacy Toolkit, Tool 5.
- **Option grids (English).** One-page, side-by-side answers to patients' common questions, Option Grid format:
  - Lower wisdom tooth near the nerve: remove the whole tooth vs coronectomy (Peixoto 2023 meta-analysis via Dental Elf; Di Spirito 2025).
  - Missing tooth: implant vs bridge vs leave the space (Pjetursson 2007; BDJ 2005 correspondence on over-eruption).
  - After extraction: socket graft vs healing on its own (Tan 2012; Avila-Ortiz 2019; Couso-Queiruga 2022).
  - On the Patient tab with a Share button; linked from the Extractions, Implants and Ridge augmentation plans. Each grid says numbers are averages, not a promise.
- **Day-7 check-in message** (English, Español) with the selected site's phone and Google review link; Copy or Share. Author mode only.
- **Patient page:** the Google review request is now a small link at the very bottom, below the note.
- **Registry link (Author mode).** "Log to outcomes registry" on plan cards copies a CR1 line: procedure (from the module), anesthesia and anticoagulant flag (from Pre-op answers), ASA (from Today's plan), age band and the plan. No identifiers or dates. The Surgical Outcomes Registry has a new "From Compass" box that fills the form from it; sex, date and outcome stay manual.
- Tests: 460 browser checks (21 new in section 19); reconciliation suite 75. Software checks only; not clinical validation.
- Not yet: option grids in Español/Kriolu/中文 and on the patient page; teach-back in other languages.

## v3.11.0 — Oct 31, 2026 (approved by Steven Oct 31, 2026; merged to main)

Fast path and clean-up from the Oct 30–31 audit. Goal: a healthy patient to a copied note in about 30 seconds.

- **Pinned row** on Decide: Pre-op clearance, Sedation plan, Implants, Extractions, Post-op handouts (Steven's five most-opened). Hidden while searching. Settings moved below the module list.
- **Today's plan** on Pre-op clearance. Every non-urgent pre-op result (local, sedation, airway plan) ends on one panel:
  - ASA class, one tap (I–IV). III and IV show the existing Office sedation plan wording. Choosing I–III also sets the Calc sedation card's ASA toggle.
  - Local anesthetic maximum for the weight typed there (same table and AAPD/age rules as Calc).
  - Analgesia, reused from the Post-op analgesia module: NSAID first, or acetaminophen when an anticoagulant or antiplatelet was answered Yes (SDCEP).
  - Handout buttons: extraction, implant/graft, and before/after sedation when sedation is planned.
  - Copy note now includes ASA class, LA maximum and analgesia.
  - No new dose, threshold or disposition rule. Held in memory only; New patient clears it.
- **Yes and No carry equal weight.** Yes was a filled button, No outlined; No is the usual answer.
- **Photo triage and Data inputs chips** show on the first question only, unless triage is loaded, inputs are set, or the current step reads entered data (e.g., STOP-Bang). Both stay in the drawer.
- **Plan cards:** source links and the review-status line are folded under "More · sources and review status".
- Healthy local pre-op: 10 interactions from the home screen to a copied note (pin, 6 answers, ASA, weight, Copy).
- Tests: 439 browser checks (25 new in section 18); reconciliation suite 75 checks. Software checks only; not clinical validation.
- Not in this build (next): option grids (extraction vs coronectomy; implant vs bridge vs nothing; graft vs no graft), teach-back prompts, pictograms and red flags first in handouts, a small review link plus a day-7 message, the registry link.

## v3.10.0 — Oct 27, 2026 (approved by Steven Oct 28, 2026; merged to main)

- **Actionable uncertainty.** Assessment and finding screens show one "Before finalizing · unresolved" panel. Each open question appears once per encounter, even when several findings ask it (e.g., "Also on an antiplatelet" for DOAC, warfarin and INR; "INR value and date" no longer repeats "Most recent INR"). Two groups: **Changes the plan** and **Also needed to finalize**. Each item names the next action: Ask patient, Examine, Check records, Obtain result, Contact clinician (radiation oncology, cardiology/device clinic, transplant team where specific) or Decide plan. Where existing branches differ, the item shows what each answer leads to for its own finding (e.g., "Hemodialysis / Not on dialysis → Proceed with changes · Peritoneal dialysis → Verify first"). Facts that wait on a missing result (e.g., INR date before the INR value) are kept under "Changes the plan" and labelled with what they wait on. The separate "Next decisive question" card is merged into this panel; the first decisive question can still be answered inline.
- **Provisional plans stay visible.** No finding defers or refers because inputs are empty (tested across all 18). Copied notes list each open item as `OPEN (changes plan) - <action>: <item>` and say the plan is provisional.
- **Confirmed lab capture from search.** Typing "INR 2.6", "eGFR 28", "platelets 45 k" or "A1c 8.2 %" shows a confirm card; nothing is recorded until "Record … and open". Units are taken only when typed explicitly or chosen on the card (platelets and A1C cannot be recorded without one). Result date and trend are never read from text ("INR 2.6 today" does not set the date). Replacing a value clears the answers about the old result (INR: date, stability, reference range; platelets: date, trend; A1C: date) and the change notice lists what was cleared. The same rule applies when an entered INR, platelet or A1C value is edited on its finding. Commas are rejected rather than misread ("45,000").
- **eGFR.** New optional field on the Kidney disease finding. Documented in the plan and note with its unit and "date not recorded"; below 60 it repeats the existing NKF NSAID line. It never changes the disposition, never relaxes NSAID avoidance, and is never used as CrCl: DOAC interruption still asks for CrCl, with a line saying eGFR is not substituted. "CrCl 40" in search is acknowledged but not stored or converted.
- **Encounter checklist (Intraop).** Each item: Done, Pending or N/A. Sedation checks fold when Local only is entered; implant/graft lot checks fold at no/low bleeding-risk tiers; imaging, fragment and specimen checks fold when no procedure is entered. Folded items stay one tap away; with procedure or anesthesia unset, everything shows and the screen says so. One check per assessment finding ("Warfarin: plan steps from the assessment ready or done", with Open finding). Unresolved questions are listed read-only with Answer buttons. Each status remembers the plan facts it covered and resets when they change (anesthesia → monitors, IV, discharge; plan or findings → consent, medical gate, hemostasis, instructions; weight/age → LA total); the screen names what was reset. Checklist statuses never feed the clinical model (tested).
- **Practice mode.** New users start in Colleague. Existing users keep their stored mode; anyone who used the app before without choosing (disclaimer already accepted) is kept on Author, the previous default. A one-line mode bar on finding and assessment screens switches mode in place; entered facts are kept, including answers only shown in the other mode (the Colleague DOAC dose-time question), and the change notice records the switch. Copied assessment notes and consultation drafts name the mode and list departures from guidelines (Author protocols applied, or "none flagged"); module plan notes name the mode and flag author's-practice content.
- Pre-existing fix: platelet units in copied notes lost the "³" ("x10/mcL"); now "x10^3/mcL".
- Assessment renders faster than v3.9.2 (one ranking pass instead of two): 18 findings 139 ms vs 168 ms at 4× CPU throttle.
- Tests: 414 browser checks (41 new in section 17; two existing assertions updated for the new wording and the migrated mode key); reconciliation suite 75 checks (6 new). Software checks only; not clinical validation.
- Source check (Oct 27, 2026): FDA and NKF pages were not reachable from the build environment. Search results for the Eliquis prescribing guides confirm apixaban dose reduction uses age, weight and serum creatinine, not CrCl, so the DOAC line avoids claiming all DOAC labels use CrCl. No dose, threshold or disposition rule was added.

## v3.9.2 — Oct 27, 2026 (approved by Steven Oct 27, 2026; merged to main)

- **Search box examples:** the placeholder now reads "Drug, lab or topic: Eliquis, INR, dry socket" (was "· e.g. Eliquis"). Fits a 375 px phone screen without cutting off.

## v3.9.1 — Oct 27, 2026 (approved by Steven Oct 27, 2026; merged to main)

- **TMJ arthrocentesis Ref card** revised after feedback from a senior OMS faculty reviewer (email, Oct 27, 2026):
  - The old line "finish with steroid or hyaluronic acid" is now three lines. Steroid: use sparingly, one or two injections per joint. Hyaluronic acid: not FDA-approved for the TMJ (off-label) and causes significant inflammation at first; the avian-allergy caution stays. PRP: an alternative, often given at arthroscopy.
  - Reviewer practice noted on the card: arthroscopy with PRP.
  - New source: Haddad et al., J Oral Rehabil 2023, a systematic review of PRP for TMJ disorders (small, heterogeneous trials). Search now finds the card under "PRP", "platelet-rich plasma", "hyaluronic acid" and "steroid".
- The reviewer is not named in the app.

## v3.9.0 — Oct 27, 2026 (approved by Steven Oct 27, 2026; merged to main)

- **Kriolu and 中文 patient FAQs:** all 15 FAQs translated, on the Compass Patient tab and /handouts/ (links like `#fao-kea`, `#finf-zh`). The "English shown" fallback no longer appears. Machine-drafted by Claude (Kriolu: Santiago variant, same spelling as the handouts); pending native-speaker review.
- **QR sheets rebuilt** after reports of the wrong code scanning: 4 codes per row (was 5), each in its own outlined box, ~0.8 in clear space between codes, codes slightly larger (1.05 in). Two pages per language (post-op + procedures; diagnoses) and Kriolu and 中文 pages added: 8 pages per practice. Each page says to hold the phone close so one code fills the screen. All 168 codes decoded and matched to their pages.
- Tests: 373 browser checks (FAQ translations complete, question counts match English, Kriolu/中文 links on /handouts/); reconciliation suite passes.

## v3.8.0 — Oct 26, 2026 (approved by Steven Oct 26, 2026; merged to main)

- **Seven new Ref cards** (Ref now has 17):
  - Filler complications & vision loss: hyaluronidase on hand; arterial vs venous occlusion; published hyaluronidase doses as a range (≥200 to ~1,500 U per area, tagged verify); nitroglycerin paste optional (weak evidence); vision change = immediate ED/ophthalmology transfer; retrobulbar hyaluronidase unproven.
  - Oral pathology chairside framework (from the Oral Pathology Pearls deck): Rule of 7s (labelled a heuristic), 10–14 day biopsy rule, gauze test, diascopy, Michel's for DIF, MACHO + malignancy, Vincent's sign.
  - Odontogenic cysts & tumors: decompression protocol, Gorlin workup, ameloblastoma/myxoma/CEOT margins, AOT, cementoblastoma, WHO 2022 note.
  - GBR & narrow ridge (Readwise GBR protocol and Dr. Cho lecture); 1.8 mm buccal threshold tagged verify.
  - Implant biomechanics & restorative space (Lecture Pearls Videos 10–12).
  - Orofacial pain red flags: trigeminal neuralgia, giant cell arteritis, atypical odontalgia, burning mouth, cluster (oxygen flow tagged verify), splints.
  - Implant antibiotic prophylaxis: Cochrane 2 g amoxicillin (NNT 25) alongside the EAO 2015 consensus against routine use.
- New sources: Oral Pathology Pearls deck, Readwise Quick Passages, WHO 2022 summary, filler occlusion review, filler vision-loss consensus (2021), Cochrane CD004152, EAO summary. "Your OMS Lecture Pearls" source renamed (no longer limited to infections and fractures).
- Ref cards containing a verify line now show the Unverified draft label (same rule as plans).
- Left out on purpose: the 2015 complications deck's bisphosphonate drug holiday (superseded by AAOMS 2022); AJCC 7th-edition staging from Lecture Pearls (outdated).
- Tests: 370 browser checks (9 new); reconciliation suite passes.

## v3.7.0 — Oct 26, 2026 (approved by Steven Oct 26, 2026; merged to main)

- **Tab renamed** "Post-op" → "Patient" (Decide · SOS · Calc · Ref · Patient). Post-op instructions unchanged, now under a "Post-op instructions" heading.
- **Procedure FAQs (8):** wisdom teeth removal, dental implants, bone grafting/socket preservation, sinus lift, full-arch (teeth in a day), IV sedation, biopsy, exposure of an impacted canine.
- **Diagnosis FAQs (7):** dry socket, tooth infection/facial swelling, numbness after surgery, sinus opening after upper extraction, TMD, MRONJ (bone medicines), peri-implantitis.
- English and Español (drafted by Claude; Spanish pending review). Kriolu and 中文 show English with a note. Share by text like the handouts: practice phone appended, no review link; Colleague mode uses the neutral header. Each FAQ cites existing Compass sources. Search finds them.
- **Patient page (/handouts/)** renamed "Patient information"; home lists After surgery · About your procedure · About your diagnosis. Each FAQ has its own link for texting or QR codes (e.g. `#fwis-en`, `#fao-es`); `?site=bayside` works as before. Kriolu/中文 show English FAQs with a note (section labels and note machine-drafted, pending native review). Emergency answers highlighted in red. No review request on FAQ pages.
- **Patient FAQ button** on the plan screen of 16 modules (third molars, impacted canine, implants, ridge augmentation, sinus lift, full-arch, office sedation, biopsy, oral mucosal lesion, dry socket, odontogenic infection, nerve injury, oroantral communication, TMD, MRONJ, peri-implantitis); opens the matching FAQ on the Patient tab, next to the existing Patient handout button.
- Tests: 361 browser checks (14 new), including a check that post-op and FAQ text on /handouts/ is identical to Compass; reconciliation suite passes.

## v3.6.0 — Oct 25, 2026 (approved by Steven Oct 25, 2026; merged to main)

- **Chairside focus mode** (all 36 decision modules). One question per screen; question 20 px bold (18 px when long); Yes = filled, No = outlined, both full width, stacked, 56 px tall, in the thumb zone. Unknown kept as a smaller third button (Unknown is never read as No — Oct 23 decision).
- **Fixed 56 px header:** back one step · title · step counter · red SOS badge. Counter shows a range ("Step 2 of 3–5") because branches differ in length. SOS from a module shows "‹ Back to <module>" with answers kept.
- **Back one node:** header arrow, swipe right on the screen (edge strip left to the browser), or the system back gesture/button (popstate). Undoes the last answer you gave; auto-answered steps recompute. On the first question, back returns to the module list.
- **Reference drawer** (tap or swipe up the bottom handle): this step's criteria, your answers (tap to change), medical gate, red flags, photo triage paste, data inputs (CBCT, STOP-Bang, TMD scores), look-fors, sources, caveat, reset, Assessment/Intraop/New patient, high contrast. On-screen chips (gate, red flags, triage, inputs) open the matching section. The bottom Assessment bar is hidden inside modules; the drawer replaces it.
- **Plan screen:** high-contrast card; long plans scroll inside the card; Copy note and End session (clears this decision, returns to the list) pinned at the bottom.
- **High-contrast mode (WCAG AAA):** black on white; every text token ≥7:1 (tested); SOS badge 8.8:1. Toggle in Settings and the drawer; follows the phone's "Increase contrast" setting unless switched off. Stored as a setting (`omsCompassContrast`), not patient data.
- Column capped at 430 px; laid out for 360–430 px phones.
- Tests: 347 browser checks (30 new: header, one question per screen, all 142 question screens fit one viewport at 360/390/430 px with no page scroll, back arrow/swipe/system back, node update <100 ms with no reload, drawer, SOS return, AAA contrast). Two older tests updated to open the drawer (Intraop button, triage paste).

## v3.5.1 — Oct 25, 2026 (branch `fix/min-font-12px`, pending Steven's review)

- **Readability.** Smallest text — verify tags, source badges, section labels, table headers, offline badge — raised from 10–11 px to 12 px (8 CSS rules) for chairside glare. No content or logic changes.
- Contrast audit: all text/background tokens pass WCAG AA (≥5.2:1 light, ≥6.7:1 dark).
- Tests: 317 browser checks and reconciliation suite pass.

## v3.5.0 — Oct 25, 2026 (branch `feat/facial-laceration`, pending Steven's review)

- **New module: Facial laceration** (Trauma; listed under Hospital on-call, hidden when on-call is off like trauma triage and mandible fracture; search always finds it). Bigger injury first → deep structures (facial nerve, parotid duct, canaliculus, lid margin/globe) → bites (antibiotics, rabies, facial closure) → contaminated/late wounds → lip, ear, eyelid, nose → simple layered closure. Tetanus look-fors per CDC (reviewed Sep 8, 2026). Sources: AAFP 2017 laceration repair, CDC tetanus, facial nerve review (abstract), WikEM bites summary. Author-drafted or secondary-source lines tagged verify.
- Tests: 317 browser checks (3 new); reconciliation suite updated to 36 modules.

## v3.4.0 — Oct 24, 2026 (approved by Steven after independent review; INR recency and NSAID suppression kept as is)

- Reconcile combined findings into one grouped plan; disclose suppressed conflicting instructions and unresolved alternatives.
- Keep missing/unknown INR and age-dependent precautions provisional; flag pre-op screen contradictions.
- Rank unanswered questions using existing branches; preview approach changes in isolated state with explicit Apply.
- Add in-memory change explanations and a de-identified, copy-only consultation draft.
- Preserve Author/Colleague protocols, existing modules, calculations, handouts and offline support.
- Add deterministic software checks; see docs/reviews/RECONCILIATION-REVIEW.md for clinical scope and limitations.
- Independent review fixes: age-restricted LA advice withholds only the restricted drug (hemophilia intraligamentary alternative and buprenorphine acetaminophen kept); missing age no longer escalates; age field keeps focus; no duplicate IDs; Author protocol visible in the reconciled plan; Context panel no longer collapses on New patient; INR recency window off anticoagulants tagged verify. Browser suite 314/314 including new offline/update, accessibility and phone-width checks.

## v3.3.3 — Oct 24, 2026 (approved by Steven after the Oct 24 audit)
- **Dose fixes.** Adult laryngospasm IM succinylcholine capped at 150 mg total (Anectine label). LAST lipid emulsion split at 70 kg per ASRA (>70 kg: 100 mL bolus over 2–3 min, then 250 mL over 15–20 min; ≤70 kg: 1.5 mL/kg, then 0.25 mL/kg/min). Seizure IM midazolam under 13 kg: 0.2 mg/kg, max 10 mg (tagged verify). Under-18 local anesthetic maximums now use AAPD absolute caps (lidocaine and mepivacaine 300 mg, articaine 500 mg, bupivacaine 90 mg) instead of adult caps.
- **Six new findings.** Inherited bleeding disorders (WFH dental guideline: HTC planning, factor cover before IAN block or lingual infiltration, TXA, acetaminophen); heart valve / endocarditis risk / prosthetic joint (AHA 2021, ADA); pacemaker or ICD (APSF 2020 summary of ASA advisory); buprenorphine (Kohan 2021 multisociety panel: continue, multimodal analgesia); epinephrine interactions (TCAs, nonselective β-blockers, cocaine/methamphetamine; Malamed); organ transplant and immunosuppressants (Cobo-Vázquez 2024 review; interaction and timing lines tagged verify).
- **Faster home and SOS.** Hospital on-call and Mode moved into one collapsed Settings row that shows current state. SOS has jump chips to every card. Shorter search placeholder.
- Tests: updated for the Settings row; new checks for the dose fixes, findings and search.

## v3.3.2 — Oct 24, 2026 (branch `feat/universal-triage-prompt`, pending review)
- **Photo triage without the skill.** The “Photo triage in Claude” hand-off (link and clipboard) now sends a self-contained prompt: report sections (red flags, ASA, optimization, advisory read — not a clearance), de-identification, unknown ≠ normal, and the exact `CT1;…` format with every Pre-op clearance and Office sedation step defined. If the reader’s account has a pre-op triage skill, Claude uses it; otherwise the prompt alone produces the code. Step ids are checked against the modules by tests, so the prompt cannot drift from the app.
- **Paste the whole report.** The paste box is now multi-line and pulls the `CT1;…` line out of any surrounding text or code block. `CT1;none` explains nothing was readable.
- Tests: 248 checks (6 new).

## v3.3.1 — Oct 24, 2026 (branch `fix/v3.3.1-audit`, pending Steven's review — not merged)
Audit of reported v3.3.0 defects. Each was reproduced on main before editing (tests section 13).
- **Pediatric SOS.** Child = age <12; or age <18 and weight <40 kg; or no age and weight <40 kg. Adult cardiac-arrest doses and shock energies are no longer shown to children. Pediatric algorithms: cardiac arrest (AHA PALS 2025: CPR ≥⅓ chest depth, 15:2 two-rescuer pre-puberty, 2 J/kg → 4 J/kg → ≥4 J/kg max 10 J/kg or adult dose, epinephrine 0.01 mg/kg max 1 mg q3–5 min, amiodarone 5 mg/kg max 300 mg up to 3 doses or lidocaine 1 mg/kg), bradycardia (PALS 2025: CPR if HR <60 with compromise, epinephrine 0.01 mg/kg, atropine 0.02 mg/kg min 0.1 mg max 0.5 mg), oversedation (naloxone 0.1 mg/kg if <20 kg/<5 y, else 2 mg; flumazenil 0.01 mg/kg max 0.2 mg, total ≤0.05 mg/kg or 1 mg), hypoglycemia (glucagon 0.5/1 mg by weight, nasal 3 mg ≥4 y, dextrose 0.5–1 g/kg as D10), adrenal crisis (hydrocortisone 25/50/100 mg by age band — verify), laryngospasm (succinylcholine 1–2 mg/kg IV / 4 mg/kg IM — verify), bronchospasm (puff count by age — verify). Chest pain, stroke and hypertensive crisis: adult card suppressed, pediatric referral guidance shown.
- **LA age limits.** Articaine blocked under 4 y (AAPD/label); dental bupivacaine blocked under 12 y (Vivacaine label). Missing age with pediatric weight → row asks for age. Copied note says NOT RECOMMENDED.
- **Diabetes.** A1C-alone deferral removed (module and finding). A1C ≥8% (unrounded) flags risk and prompts optimization when timing allows; day-of glucose, symptoms, procedure size and urgency decide. ADA 2026 Section 16 full text could not be retrieved — wording tagged verify.
- **Chronic steroids.** Automatic “no extra cover” replaced with adrenal-risk assessment per ESE/Endocrine Society 2024 (Beuschlein, JCEM): risk with ≥3–4 weeks above ~15–25 mg/day hydrocortisone-equivalent, or other routes; untested at-risk patients get cover — oral for minor stress, parenteral for GA/regional/major/unwell (R3.1A/B); unknown history = at risk; documented recovery = usual dose. Primary AI: cover before and 24 h after oral surgery (NHS SPS). IV sedation not named in the guideline (tagged verify). No fixed stress doses — prescriber sets them.
- **Labs.** Unit must be chosen (A1C, platelets); every numeric field has Unknown; Unknown and missing values never read as normal. Comparisons unrounded (platelets 30.4 > 30; 64 mmol/mol = 8.01% ≥ 8). INR ≥10 on warfarin, or ≥5 off warfarin: “possibly real — verify urgently today, no surgery” instead of “invalid”; only non-numeric or <0.5 entries are entry errors.
- **Assessment.** Decision-changing conflicts raise the overall action (antithrombotic + other bleeding risk, antiresorptive + radiation, GLP-1 + SGLT2 under sedation, lookup conflicts, existing medication-list mismatches) and stay listed as “Resolve conflict” until inputs change. Each finding shows steps and follow-up/escalation on screen; the note carries UNRESOLVED lines, steps and escalation.
- **Practice modes.** Mode label now “Author”. Author applies INR <3.5 and uninterrupted DOACs for dentoalveolar surgery, showing applicability and the guideline difference on the finding, the pre-op note and the copied note. Colleague applies SDCEP rules (INR <4; one-dose DOAC retiming with the dose-time question) and states that author-only content without a guideline equivalent (sedation card, personal Ref notes) is folded, not replaced.
- **Search/mobile.** Preset conflicts (e.g., Xarelto after apixaban) keep the earlier choice and show an unresolved conflict with Use/Keep buttons. Aspirin aliases: ASA, ASA 81, acetylsalicylic acid, Ecotrin, Bayer aspirin, Bufferin, low-dose/81 mg aspirin. “Add to assessment” moved under the recommendation. Link buttons raised to 44 px.
- Tests: 242 checks (66 new). Software checks only; not clinical validation.

## v3.3.0 — Oct 24, 2026
- **Age + weight bar** on Calc and SOS (age · kg · lb), synced with the Assessment Context drawer. kg = lb ÷ 2.20462, rounded to 1 decimal (154 lb → 69.9 kg); both units shown.
- **Pediatric lockout.** Age <12, or no age and weight <40 kg: Calc hides the adult no-pump IV sedation table and shows the PEDIATRIC LOCKOUT card (AAP/AAPD 2019, PALS sizing); the Office sedation module is locked too. LA maximums, 4-2-1 fluids and SOS stay on. SOS shows a pediatric banner listing fixed adult doses that do not apply. Under 18, LA maximums switch to the AAPD pediatric table (lidocaine/mepivacaine 4.4 mg/kg, articaine 7, bupivacaine 1.3; prilocaine not listed — label value kept and flagged; articaine not under age 4).
- **Practice mode** on Home next to Hospital on-call, stored as `oms_compass_practice_mode` (default `author`). Colleague: no Dr. Young/Bayside pills; handouts carry a neutral header and no phone or review link; author's-practice content (Calc sedation protocol, author Ref cards, author notes and plans in Decide) folds behind "+ Show Author's Clinical Protocol".
- **Copy de-identified note** → four plain-ASCII blocks: HISTORY · FINDINGS & RISK · ANESTHESIA & LIMITS · PLAN & ALERTS. Includes pre-op screen answers, medical gate, LA mg and carpule limits by weight, maintenance fluids when sedating, pediatric lockout line, and an NSAID–anticoagulant ALERT. Copy is available with context alone (no findings needed).
- **Content (Task 4):**
  - IE prophylaxis: pediatric doses added (amoxicillin/cephalexin 50 mg/kg, azithro/clarithro 15 mg/kg, doxycycline 2.2 mg/kg <45 kg); clindamycin removed (C. difficile); prosthetic joints alone — no routine prophylaxis. AHA 2021.
  - GLP-1 RA (Office sedation + finding): day-of GI symptoms → defer elective sedation; higher-risk features (escalation, high dose, weekly, gastroparesis) without symptoms → 24 h clear liquids or local ± N₂O; no routine 1-week hold. Source added: Kindel et al., Surg Obes Relat Dis 2024.
  - Antithrombotics: shared local hemostatic bundle (oxidized cellulose/collagen plug, figure-of-8 sutures, 30 min pressure, TXA 4.8–5% rinse/gauze; 500 mg tab in 10 mL ≈ 5%). Warfarin: proceed only if INR <3.5 (author's threshold; SDCEP allows <4). DOACs: no interruption for extractions, alveoloplasty or routine implants (author's practice; CHEST 2022 covers minor dental work; SDCEP one-dose retiming noted as reference). Both labeled Author's practice in the app.
  - MRONJ: incidence by regimen (bisphosphonate ~0.02–0.05%, denosumab ~0.3%, oncologic ~1%+), ≥4 y and steroids raise risk, denosumab timing 3–4 mo after last dose / resume 6–8 wk (tagged verify), CTX not indicated, bisphosphonate holidays unproven.
  - Odontogenic infection: three-tier outpatient empiric box. Checked against the ADA 2019 chairside guide on Oct 24, 2026: amoxicillin, penicillin VK, cephalexin, azithromycin and clindamycin are ADA regimens; cefuroxime, amoxicillin-clavulanate 875/125 BID, up-front metronidazole, azithromycin + metronidazole and moxifloxacin are not, and are labeled so. Warning against oral clindamycin alone.
- **Offline Ready** badge in the header once the service worker controls the page. `sw.js` VERSION → `compass-2026-10-24-v3.3.0`.
- Small controls (`.tg` toggles) raised to 44 px.
- Tests: 176 checks.
- Reviewed by Steven, Oct 24, 2026: AAPD pediatric LA table and SOS pediatric banner approved; warfarin INR <3.5 and uninterrupted DOACs chosen; denosumab timing per literature (6–8 weeks, still tagged verify); AAOMS incidence figures approved; Kindel 2024 cited in Surg Obes Relat Dis; non-ADA antibiotics labeled. Approved for merge.

## v3.2.0 — Oct 23, 2026
- New module: **Deep neck space infection** (hospital consult flow). Airway first → can lie supine for CT → workup (CT neck ± chest, labs, cultures) → empiric IV antibiotics by host → necrotizing/septic/mediastinal → abscess or multispace → single low-risk space medical trial. Look-fors: spread routes, Lemierre, mediastinitis, cavernous sinus thrombosis, non-improvement, discharge.
- Listed under Hospital on-call; Odontogenic infection's emergency outcome links to it.
- Sources: Long et al., Am J Emerg Med 2021 (Ludwig's angina evidence-based review); UNC Radiology teaching file (DNM, Endo classification); your lecture pearls and board notes. Chest-CT threshold, dexamethasone and medical-trial timing tagged verify.
- Odontogenic infection emergency outcome: IV clindamycin now paired with levofloxacin 750 mg q24h; clindamycin alone not recommended (>30% resistance, Long et al. 2021). Approved by Steven.
- Reviewed and approved for merge by Steven, Oct 23, 2026.

## v3.1.0 — Oct 23, 2026
- **Medical gate.** Colour-coded block at the top of procedure modules (sedation, extractions, canine, implants, grafting, sinus, full-arch, peri-implantitis, biopsy, infection, mandible fracture, dentoalveolar trauma, displaced root, oroantral) summarizing Pre-op clearance answers. Red = unstable condition, defer elective. Amber = item to address (IE prophylaxis, antithrombotic, MRONJ/ORN, SGLT2/GLP-1, airway) or any Unknown or incomplete screen. Green only when the screen is complete with no hit, labelled "not a clearance". Links to Pre-op clearance and, when findings exist, the Assessment.
- **Hospital on-call switch** on Home, remembered on the device (preference only, no patient data). On: Facial trauma triage, Mandible fracture, Dentoalveolar trauma and Odontogenic infection listed first under "Hospital on-call". Off: the first two are hidden from the list; dentoalveolar trauma moves to Dentoalveolar & acute. All 30+ modules kept; search reaches everything.
- **Intraop checklist** as a second tab of the Assessment drawer, plus an Intraop button in the bottom bar (bar now also shows inside any module). Time-out, if sedated, pause points (with jumps to Bleeding, Displaced root, Oroantral, Nerve, Calc, SOS) and sign-out. Adapted from the WHO Surgical Safety Checklist (2009); author's draft. Memory only; New patient clears it.
- Yes / No / ? step buttons raised to 44 px.
- Decisions kept from review: Yes / No / Unknown buttons instead of swipe (Unknown stays; swipes misfire with gloves); no "proceed = cleared" wording.
- Tests: 132 checks (25 new for gate tones, on-call grouping and persistence, checklist state, storage privacy, tap targets).

## v3.0.0 — Oct 23, 2026
- **Findings layer.** Search a medication (brand or generic), lab, or prior treatment → what changes, provisional action, what it depends on, targeted questions, next steps, escalation triggers, and an expandable Why (linked module text, sources with publication and check dates). 12 findings: DOACs, warfarin, antiplatelets, antiresorptives/antiangiogenics, GLP-1 RA, SGLT2 inhibitors, chronic steroids, head & neck radiation/chemotherapy, INR, platelets, HbA1c, kidney disease/dialysis. Findings reuse existing module nodes and sources (one source of truth).
- **Search fix.** Root cause of "Eliquis → No match": literal substring search over module text that never named brands. Now: synonym tables, prefix match, typo tolerance (transposition-aware). A miss says "No Compass entry — not the same as no surgical implications."
- **Unknown everywhere.** Every yes/no step has Unknown (?). Unknown halts the path at "Plan pending · verify first"; it is never read as No. Finding actions stay "provisional" while any visible question is unanswered or Unknown.
- **Screens are not clearances.** Outcomes reworded: preop oLocal/oSed, sed oGo, dm oOk, htn oGo, renal oHd/oCkd, liver oComp, onc oGo, steroid oNo, preg oRoutine. Each now shows "Screen result · not a clearance" and what the screen did not cover.
- **Basis labels** on every plan and finding: Guideline / label, Evidence-informed, Author's practice, Unverified draft (descriptive, not evidence grades). Review line shows source-check dates; independent clinician review shown as "not recorded".
- **Assessment (memory only).** Add findings; shared context (age, weight, procedure bleeding-risk tier, anesthesia, urgency) is reused and editable; overall = most restrictive item, raised to "verify first" by listed conflicts; unresolved items; curated conflicts only (anticoagulant + antiplatelet, compounding bleeding risks, NSAID analgesia, steroids + antiresorptive, radiation + antiresorptive, GLP-1 + SGLT2 under sedation, contradictory entries); de-identified copy. Stale answers are dropped when context makes a question irrelevant.
- **New patient** (bottom bar and Assessment header; two taps) clears all patient-specific inputs, module answers, triage import, weight, calculator entries, findings and search. Language/site preferences and the disclaimer acknowledgement are kept.
- **Phone.** Bottom bar hides while a field has focus (keyboard open); numeric fields use decimal keypads with explicit units; live action chip in the header while typing; 44 px tap targets.
- **Photo triage:** URL import removed (no clinical data in URLs). Old `#triage=` links are wiped unread with a message; paste the CT1 code instead. Follow-up: the preop-triage skill should stop emitting the link.
- **Content changes:** Post-op analgesia "NSAID contraindicated?" adds anticoagulant/antiplatelet (SDCEP advises acetaminophen). AAOMS MRONJ source now links the 2022 PDF. New sources: SDCEP full guidance and DOAC companion page, FDA SGLT2 labeling change (via Drug Topics), van Dijk 2021 (ITP platelet thresholds). Copied notes no longer include the date.
- **Tests:** `tests/run.cjs` (Playwright, phone emulation): 107 checks — search, branching, Unknown, units/validation, context changes, conflicts, reset, URL/storage privacy, all modules/tabs render, basis/review display, phone controls. Software checks only; not clinical validation.

## v2.14.0 — Oct 23, 2026
- Photo triage → Pre-op clearance. The pre-op triage report ends with an "Open in Compass" link and a `CT1;…` code. The link (or the code pasted into the new "Paste triage code" box on Pre-op clearance) pre-fills Pre-op clearance and Office sedation, including ASA class (sed steps a/b) and STOP-Bang (preop f, sed c).
- Pre-filled answers are suggestions tagged verify. The path stops on each one until the clinician taps Yes or No; no plan appears from triage alone. Unreadable items stay blank. Copied plan notes mark each step "photo triage, confirmed" or "changed from photo triage".
- Code format: `CT1;preop:a0,b1,…;sed:…;asa:3;sb:4` — node id + 1/0. Yes/no flags and scores only; no identifiers in the URL.

## v2.13.1 + Handouts app v1.7 — Oct 23, 2026
- Streamlined all five handouts in EN/ES/Kriolu/中文 (~22% fewer words): merged related lines; extraction 18→13 items, implant 14→13, full-arch 11→10, before sedation 10→7, after sedation 8→7. No instruction removed. Dry socket folded into the extraction "Call us" line. Compass Post-op tab and /handouts/ (both ?site versions) checked identical by script.

## v2.13.0 + Handouts app v1.6 — Oct 23, 2026
- New handout: Before IV sedation (4 languages). No solid food/milk/gum 8 h; clear liquids until 2 h (ASA 2023 fasting update); ask which usual meds to take; disclose weekly GLP-1 injections (2024 multisociety guidance) and blood thinners; no smoking 12 h; no cannabis 3 days; escort stays and drives; loose sleeves, flat shoes; remove contacts/jewelry/dentures, no nail polish; call if sick. Note: Bayside website still says no water for 8 h — align office instructions.
- Extraction handout: added tea-bag pressure, ice 36 h then moist heat, sit 1 min before standing, high-protein/no skipped meals, salt water 4–6×/day after meals and bedtime, nausea steps, normal findings, dissolving stitches/socket fills ~1 month, dry socket signs, antibiotic reaction.
- OTC pain regimen (extraction, implant, full-arch): ibuprofen 400 mg q6h with food 2–3 days + Tylenol 500–1,000 mg q6h, together OK, Tylenol max 3,000 mg/day, contraindications, no duplicate acetaminophen, opioid only if insufficient. Doses unverified against full ADA 2024 guideline text.
- Implant handout: ice 36 h then heat; no rinse day of surgery, then Peridex BID + salt water after meals; no chewing on implant side 3–4 weeks (soft diet 3–4 weeks if bilateral); denture out as much as possible, no eating with it until adjusted.
- Source: Bayside Oral & Facial Surgery surgical instructions page, reviewed and approved row by row by Steven.

## Fix — Oct 23, 2026
- Offline cache: opening /handouts/ on a phone with Compass installed no longer overwrites Compass's offline copy (and offline Compass no longer opens the handouts page). Compass page always revalidates with the server when online.
- Handouts page description lists all four languages.

## v2.12.2 + Handouts app v1.5 — Oct 23, 2026
- Bayside review link changed from the Google Maps profile to the direct review form: https://g.page/r/CVPfUjdMh6k6EBM/review

## v2.12.1 + Handouts app v1.4 — Oct 23, 2026
- Bayside version (handouts/?site=bayside and the Compass Bayside switch) now shows and dials the Bayside office: (508) 422-5007. Dr. Young version unchanged at (401) 273-7802.

## v2.12.0 + Handouts app v1.3 — Oct 23, 2026
- Review request: "LLC" removed — now "Steven H. Young, DDS, OMS".
- Bayside version: gnuoyevets.github.io/oms-compass/handouts/?site=bayside names Bayside Oral & Facial Surgery and links its Google Maps profile (Seekonk). Default (no ?site) stays Steven H. Young, DDS, OMS. Compass Post-op tab has a Dr. Young / Bayside switch for shared text. Office phone is the same on both for now.

## v2.11.1 + Handouts app v1.2 — Oct 23, 2026
- Google review request ("Steven H. Young, DDS, OMS, LLC would love your feedback…", g.page review link) added in EN/ES/Kriolu/中文: on the handouts page home screen and below each handout, and appended to handout text shared from the Compass Post-op tab. Printed handouts show the link URL. Kriolu/中文 wording pending native-speaker review.

## v2.11.0 + Handouts app v1.1 — Oct 23, 2026
- Handouts (Compass Post-op tab and /handouts/): added Kriolu (Cape Verdean Creole, Santiago variant) and Mandarin (Simplified Chinese) for all four handouts. Machine-drafted by Claude; pending native-speaker review. Handouts app auto-detects Chinese phones (zh) and pt-CV/kea; direct links e.g. #ext-kea, #ext-zh.
- No smoking or vaping: extraction ≥72 h, ideally 1 week (dry socket); implant/graft/sinus and full-arch ≥2 weeks, quitting best. Full-arch previously had no smoking line. Steven's protocol.
- Extraction handout: soft foods 2 weeks; no hard, crunchy or seedy food 3 weeks (was 3 and 5 days). Steven's protocol.

## Handouts app v1.0 — Oct 23, 2026
- New standalone patient page at /handouts/ (gnuoyevets.github.io/oms-compass/handouts/). Same four approved handouts as the Compass Post-op tab, EN/ES (auto-detects Spanish phones), one link per handout (e.g. #ext-es) for texting or QR codes, tap-to-call office, Share and Print. No clinician content or sources shown. Text is copied from Compass; edit both together.

## v2.10.3 — Oct 23, 2026
- Botulinum toxin, TMD and Full-arch: replaced literature ranges with Steven's protocol. Botox 100 U in 2.5 mL (4 U/0.1 mL); masseter only, 4 posterior-inferior points per side; 25 U per side if toxin-naive, titrate to 40 U per side at the 4–6 week recheck; no temporalis or lateral pterygoid; every 3–4 months after reassessment; full-arch dose 2–3 weeks before surgery. Literature context: 10–75 U per muscle (Gkioka 2024, Balkan J Dent Med); dose-response, peak 5–8 weeks, up to 24 weeks (Chen 2023, Aesthetic Plast Surg, doi:10.1007/s00266-023-03256-8). Verify tags remain on full-arch timing and on the risorius-spread rationale for posterior depots.
- Plan text can now show inline amber verify tags.

## v2.10.2 — Oct 23, 2026
- Handouts: no salt-water rinse when Augma Shield was used for grafting — added to the implant/graft handout and to the extraction handout (socket grafts), EN/ES. Steven’s protocol.

## v2.10.1 — Oct 23, 2026
- Handouts moved to a fifth tab labelled “Post-op” (Decide · SOS · Calc · Ref · Post-op); bottom-of-home entry removed.

## v2.10.0 — Oct 23, 2026
- Handouts approved by Steven and made live: home-screen “Post-op handouts” entry, “Patient handout” button on Extractions, Dry socket, Implants, Ridge augmentation, Sinus lift, Full-arch and Office sedation plans; included in search.

## v2.9.1 — Oct 23, 2026
- Feedback link live on every screen (mailto zeniths-raised-7a@icloud.com, pre-filled with module and version).
- Handouts: full-arch liquids 2 weeks, fork-tender food ~3 months, water flosser lowest setting from ~day 7 (from Steven's Drive post-op sheet); office phone (401) 273-7802. Still gated pending final approval.

## v2.9.0 — Oct 23, 2026
- Search box on the home screen across modules, SOS cards and Ref cards.
- New modules: Peri-implantitis (EFP S3 2023, Herrera et al.), Biopsy & specimens (USC Ostrow; ADA oral cancer guideline), Local anesthetic complications (broken needle, methemoglobinemia, LAST pointer, facial palsy, hematoma, paresthesia; Kodsi 2012, emDocs, Kim & Moon 2013).
- Post-op handouts drafted in English and Spanish (extractions, implants/grafts/sinus lift, full-arch, IV sedation), shareable by text. Gated: HANDOUTS_LIVE=false until Steven approves; preview at #handouts. Blanks to fill: full-arch diet and cleaning timing, office phone.
- Feedback button built (mailto with module and version); hidden until FEEDBACK address is set.

## v2.8.0 — Oct 23, 2026
- New Trauma module: Dentoalveolar trauma. Avulsion by dry time and apex stage, replant contraindications, alveolar fracture, extrusion/lateral luxation, intrusion by depth, root fracture, crown fracture with pulp exposure (Cvek), minor injuries; primary teeth never replanted. Base: IADT 2020 via AAPD 2025 flowsheet and published summaries. AAE Apr 2026 guidelines noted; full text not yet reviewed.

## v2.7.1 — Oct 23, 2026
- Full-arch: new bruxism question. Yes adds a load-control note to the plan (splint, flat occlusion, short cantilevers, extra implant, night guard) and botulinum toxin A as an optional pre-surgical adjunct. Evidence: J Oral Rehabil 2023 meta-analysis (OR 2.19 for failure in bruxers); Mijiritsky 2016 retrospective series (n=26). Timing "~1–2 weeks before" tagged verify.

## v2.7.0 — Oct 23, 2026
- TMD: botulinum toxin step for muscle pain still significant after adequate conservative care. Plan card lists consent points, literature dose ranges (no standard dose), contraindications and repeat-dose cautions. Sources: Ferrillo et al., Toxins 2026; RCS England (not first line); NHS Humber & North Yorkshire policy 2025.

## v2.6.1 — Oct 23, 2026
- Adrenal crisis: dexamethasone (Decadron) 4 mg IV as the alternative when Solu-Cortef is unavailable or the diagnosis is unknown. Source: emDocs/CoreEM 2017.
- "OMS Compass Draft" artifact deleted.

## v2.6.0 — Oct 23, 2026
- SOS: six new cards. Angioedema, bronchospasm/asthma, dropped object/aspiration, adrenal crisis, stroke, hypertensive crisis.
- Anaphylaxis: EpiPen for the first dose; repeat doses drawn from the 1 mg/mL ampule (0.01 mg/kg, max 0.5 mg).
- Malignant hyperthermia: Dantrium (20 mg vial) count from weight, 60 mL sterile water per vial, mannitol note. Ryanodex line removed (office stocks Dantrium).
- Disclaimer screen on first open, remembered per phone.
- "What's new" page in the app; this file added.
- Merged the Oct 22 "OMS Compass Draft" artifact (content identical to v2.5.0).
- Items still tagged *verify*: Magill retrieval line, sharp swallowed object → GI, hereditary angioedema on-demand drug.

Sources added: Australian Asthma Handbook; 2025 AHA choking update; Dionysopoulos 2017 (dental aspiration); AAEM ACE-I angioedema statement (2020); AHA/ASA 2026 acute ischemic stroke guideline; Merck Manual hypertensive emergencies (updated Apr 2026); Tennessee EMS adrenal insufficiency protocol; Dantrium IV and EpiPen prescribing information.

## v2.5.0 — Oct 22, 2026
- Sedation protocol added to Calc.
- Earlier changes were not logged.
