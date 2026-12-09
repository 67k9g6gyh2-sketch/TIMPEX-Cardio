# Known limitations

## Needs your clinical decision
1. **Proposed plans and doses.** No clinician has reviewed them. Read each plan in `src/engine/plan.ts` or on screen before relying on it.
2. **HFmrEF.** AHA/ACC/HFSA 2022 keeps it; ESC 2026 removed it. Default is AHA 2022; switch in Settings.
3. **Alert thresholds** (SAFE-002) and the strong/weak sign grouping for wet/cold (HF-002) are implementation choices.
4. **5th UDMI correction** was published and not read.

## Needs a legal decision
The ESC website states that using ESC guideline content in software tools needs a licence from ESC. This app cites and summarizes some ESC content (EF classes, CHA₂DS₂-VA, diuretic response). Ask ESC, or have that content removed, before sharing the app beyond yourself.

## How the plan checks patients
Medicines and allergies are free text, matched by name. A brand name or misspelling will be missed. An item without a warning is **not** cleared.

## Sources not verified
Score papers were cited, not re-opened (results were checked by independent arithmetic). The 2026 PE guideline itself could not be opened; a published summary was used. The 2025 ESC valve guideline and Philippine ACS guidance were not opened. Adenosine, amiodarone and atropine doses are from the 2021 PHA manual. Streptokinase has no dose here. GRACE 2.0 is disabled.

## Not tested
Real iPhone or Safari (tests used Chromium at iPhone size). Home-screen install on iOS. VoiceOver. Timed use in the ER. Independent clinical review.

## Not built yet
Diuretic-response tracking, detailed valve measurements, auscultation assistant, full drug-interaction engine, ECG photo attachment, link to Gas & Vent and Drips.
