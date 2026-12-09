# Audit, V1.0 to V1.1 (9 December 2026)

## Safety defects found and fixed
| # | Defect in V1.0 | Fix |
|---|---|---|
| 1 | Two readings with the same time: the older entry was used, so re-entering a typo had no effect | The last one entered wins |
| 2 | Dismissing a suggestion hid it even if the patient got worse (low BP, then shock) | It returns when the urgency or title changes |
| 3 | Tapping "Symptom onset" or "Arrival" stamped the current time with no way to correct it | Times can be edited; door-to-ECG and similar intervals are worked out |
| 4 | Typed vital signs were lost if the user moved on without pressing Save | Saved on leaving the screen |
| 5 | Two open tabs could erase each other's patients | A tab writes only its own changes and picks up the other's |
| 6 | Scores in the report were frozen when added and went out of date | Recalculated every time |
| 7 | A calculator kept a typed value after a newer result arrived | Shows the difference, with "Use it" |
| 8 | Clearing an edited diagnosis removed the buttons, with no way back | Fixed |
| 9 | Units for creatinine, Hb, Mg and others were preselected | Chosen once, then remembered on that device |

## Usability
| Screen | V1.0 | V1.1 |
|---|---|---|
| Rapid ER, length on an iPhone-size screen | 3.6 screens | 2.8 |
| Full assessment, everything open | 14.2 screens | 8.8 |
| Enter 10 labs | 10 saves | 1 save |

Also new: step bar (Assess to Endorse), "Next" on Home, one-tap findings, find-a-diagnosis box, edits to a report kept while moving around.

## Clinical changes to review
- **Proposed management** (PLAN-001): 19 plans (18 diagnoses and syncope). Nothing pre-ticked. Treatment shown only for a working diagnosis (or recorded hypoperfusion). Doses off until you turn them on.
- **Automatic scores** (SCORE-001). New: Wells, PERC, sPESI, AHA/ACC 2026 PE category, ADD-RS, H₂FPEF, Canadian Syncope.
- **SCAI stage aid** now on, from the 2026 bedside checklist. You still choose the stage.
- **Hypertension prompt** now at diastolic 110 (was 120), following the AHA acute-care statement.
- **Fibrinolysis list** checked against Table 14 of the 2025 ACS guideline.
