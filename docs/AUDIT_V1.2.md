# Second audit, V1.2, 9 December 2026

## Method
- 8,000 random patients through every engine, checked against fixed safety rules (now `tests/fuzz.test.ts`, 1,500 per run). Rules include: no crash or garbled text; nothing unassessed reported; no treatment offered for a problem that is only being considered; nitrate flagged when SBP <90 or sildenafil is listed; MRA flagged when K >5; antithrombotics flagged with aortic features; beta-blocker flagged when cold; no diltiazem with LVEF ≤40; wide-complex tachycardia always critical.
- 3,600 random taps and entries at phone size: 0 errors, 0 blank screens.

## Found and fixed
| # | Problem | Fix |
|---|---|---|
| 1 | In LBBB, paced rhythm or LVH, the expected ST depression alone raised "possible NSTE-ACS" with no supporting reason | Not suggested from ST depression alone when ST limits do not apply. Regression test added |
| 2 | ECG entries were only checked for ST elevation, QTc and tachycardia; posterior, de Winter, left main, Wellens, hyperkalemia and bifascicular patterns were not named | New ordered interpretation (ECG-003) |
| 3 | `AUDIT_V1.1.md` said 18 plans; there are 19 | Corrected |

## Found while building the ECG reader, fixed before release
| Problem | Fix |
|---|---|
| A wide-complex tachycardia was measured as narrow (74 ms for 160 ms) | QRS limits reworked; unclear QRS end in tachycardia is treated as possibly wide. Test added |
| A blurred STEMI lost its QRS and was misread | Refused when the QRS cannot be separated |
| A clearly elevated V2 was rejected as noisy, which broke the neighboring-lead rule | Noise limit scaled to the lead; a raised lead beside an unreadable one is flagged as critical |
| Low-resolution tracing was labeled LBBB at 120 ms | LBBB is offered only from 130 ms |
