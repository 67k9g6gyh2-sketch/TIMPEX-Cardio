# Known limitations

## Needs your clinical decision
1. **Proposed plans and doses.** No clinician has reviewed them. Read each plan in `src/engine/plan.ts` or on screen before relying on it.
2. **HFmrEF.** AHA/ACC/HFSA 2022 keeps it; ESC 2026 removed it. Default is AHA 2022; switch in Settings.
3. **Alert thresholds** (SAFE-002) and the strong/weak sign grouping for wet/cold (HF-002) are implementation choices.
4. **5th UDMI correction** was published and not read.

5. **ECG photo reader.** Not tested on a single patient tracing. Compare it with cardiologist readings (for example 50–100 de-identified ECGs, including infarctions) before anyone relies on it.

## ECG photo reader
Adults, 12 leads, printed grid, 25 or 50 mm/s. At 50 mm/s each lead shows about 1 s: one odd beat can change a lead, QRS reads up to about 15 ms short, and slow rhythms may be refused. A wrong speed or gain setting cannot be detected; the screen shows the setting used. It will miss or misread: pacing spikes, subtle or early ST change, Mobitz I and II, delta and epsilon waves, small Q waves, right-sided and posterior leads (enter these by hand), overlapping leads, faded or creased paper, handwriting over a lead, and the wrong gain or speed setting. QT is measured about 10–20 ms short on simulated pages. A wrong box or layout is usually refused, not always.

Why it is rule-based: in published tests, general AI chatbots read ST-T changes on ECG images poorly. No AI service is used and no image leaves the phone.

## Display
The app uses fixed text sizes, so the iPhone's system text size setting does not enlarge it; use Safari page zoom (aA) instead, which was tested to about 175%.

## Needs a legal decision
The ESC website states that using ESC guideline content in software tools needs a licence from ESC. This app cites and summarizes some ESC content (EF classes, CHA₂DS₂-VA, diuretic response). Ask ESC, or have that content removed, before sharing the app beyond yourself.

## How the plan checks patients
Medicines and allergies are free text, matched by name. A brand name or misspelling will be missed. An item without a warning is **not** cleared.

## Sources not verified
Score papers were cited, not re-opened (results were checked by independent arithmetic). The 2026 PE guideline itself could not be opened; a published summary was used. The 2025 ESC valve guideline and Philippine ACS guidance were not opened. Adenosine, amiodarone and atropine doses are from the 2021 PHA manual. Streptokinase has no dose here. GRACE 2.0 is disabled.

## Not tested
Real iPhone or Safari (tests used Chromium at iPhone size). Home-screen install on iOS. VoiceOver. Timed use in the ER. Independent clinical review.

## Not built yet
Diuretic-response tracking, detailed valve measurements, auscultation assistant, full drug-interaction engine, link to Gas & Vent and Drips.
