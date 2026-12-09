# Clinical rules

Generated from `src/engine/registry.ts`. **No rule is clinically approved.**

| ID | Rule | Logic | Output | Limits | Sources | Tests | Status |
|---|---|---|---|---|---|---|---|
| SAFE-001 | Not assessed is not absent | No entry = not assessed; excluded from reports and rules | None | None | – | safety.test: empty encounter | Clinical review pending |
| SAFE-002 | Critical flags | Any red flag; SBP <90; MAP <65; SpO₂ <90; HR ≥150 or <40; lactate ≥4; K ≥6.5 or <2.5; ST threshold; wide-complex tachycardia; VT/VF; CHB/Mobitz II | Alert with pathway link | Screening thresholds chosen for this build; confirm locally | – | scenarios 2, 13, 14, 15 | Clinical review pending |
| SAFE-003 | Contradiction detection | See safety.ts | Warning; never blocks | Physician may keep the entry | – | scenarios 26–28 | Clinical review pending |
| ECG-001 | ST elevation threshold | Two contiguous leads ≥1 mm (V2–V3 by age and sex; V7–V9 and right-sided ≥0.5 mm) | Alert and territory | Off in LBBB/paced; unreliable in LVH. Right/posterior limits from the 4th UDMI | udmi5 | ecg.test | Clinical review pending |
| ECG-002 | Wide-complex tachycardia | Rate >100 and QRS ≥120 ms | Treat as VT until proven otherwise | Depends on physician-entered QRS | als25 | scenario 13 | Clinical review pending |
| MI-001 | Myocardial injury classification | 5th UDMI. No universal delta applied | Injury status | A correction to the 5th UDMI exists and was not read | udmi5 | scenarios 4, 5, 6, 28 | Clinical review pending |
| HF-001 | EF phenotype | AHA/ACC/HFSA 2022 or ESC 2026, chosen in Settings | Phenotype or undetermined | Frameworks disagree at LVEF 41–49% | hf22, eschf26, udhf2 | scenarios 7–9 | Clinical review pending |
| HF-002 | Congestion/perfusion profile | Wet: one strong or two weak signs. Dry: JVP, orthopnea, crackles, edema all absent. Cold: one strong sign or two soft. Warm: warm extremities and no cold sign | Profile or undetermined | Grouping of strong/weak signs is an implementation choice and needs review | nohria | scenarios 7, 15 | Clinical review pending |
| SHOCK-001 | Shock differentiation | Cardiogenic only with hypoperfusion AND a cardiac contribution | Shock state | Suggestion only | scai26 | scenarios 15, 16 | Clinical review pending |
| SHOCK-002 | SCAI stage aid | SCAI 2026 bedside checklist: E lactate >8 or arrest; D hypoperfusion with lactate not falling on support; C hypoperfusion; B low BP/tachycardia without hypoperfusion; A at risk | Suggestion; physician selects | Needs a cardiac context and an assessed perfusion exam | scai26 | scores.test | Clinical review pending |
| HTN-001 | Hypertensive emergency | BP ≥180 systolic or ≥110 diastolic prompts an organ-damage check; emergency only WITH acute organ damage | Suggestion | Pregnancy has lower thresholds | hbp25 | scenarios 23, 24 | Clinical review pending |
| PE-001 | Pulmonary embolism prompt | One risk factor and one symptom, or physician suspicion | Suggestion | Not a probability score. A–E categories are Phase 3 | pe26 | scenario 17 | Clinical review pending |
| AO-001 | Acute aortic syndrome prompt | Tearing pain, suspicion, or two features | Critical alert if ACS is also selected | Not ADD-RS | ao22 | scenario 18 | Clinical review pending |
| PERI-001 | Effusion versus tamponade | Tamponade prompt needs hemodynamic evidence | Suggestion | Physician diagnosis | – | scenarios 19, 20 | Draft |
| DX-001 | Complete cardiac diagnosis sentence | Etiology + anatomy; physiology; rhythm; function; hemodynamics; precipitant; complication | Editable text | Never adds or upgrades a diagnosis | – | diagnosis.test | Clinical review pending |
| LYS-001 | Fibrinolysis contraindication review | Any absolute = stop. Any unreviewed = incomplete | Text; never "eligible" | Checked against Table 14 of the 2025 ACC/AHA ACS guideline; the streptokinase item is an addition for local use | acs25 | safety.test: lysis | Clinical review pending |
| PLAN-001 | Proposed management | Items per problem and phase, each checked against the patient. Treatment never pre-ticked | Plan items | Proposal only. Doses hidden until switched on by the physician | acs25, hf22, eschf26, af23, pe26, ao22, als25, hbp25, scai26 | plan.test | Clinical review pending |
| SCORE-001 | Automatic scores | Relevance rule per score; no total until complete | Scores | Relevance rules need review | – | scores.test | Clinical review pending |
