# Fourth audit, V1.2.2, 14 December 2026

Aimed at what earlier rounds had not covered: drug doses checked line by line, damaged or full storage, errors inside a screen, very small screens and large text.

## Found and fixed
| # | Severity | Problem | Fix | Test |
|---|---|---|---|---|
| 1 | High | STEMI anticoagulant line showed the fibrinolysis UFH dose (60 IU/kg) without saying it does not apply to primary PCI (70–100 IU/kg); enoxaparin first-dose caps missing | Text corrected | plan.test |
| 2 | High | Any error inside a screen would blank the whole app | Errors contained per screen and for the whole app | tools/robust.mjs |
| 3 | High | If the alert check failed, the header would show nothing, as if no alerts | "Alert check failed" strip | tools/robust.mjs |
| 4 | Medium | Damaged saved data was overwritten by the next save without notice | Copy kept under a separate key; message shown | tools/robust.mjs |
| 5 | Medium | A malformed or older record could break a screen (an unknown complaint code did) | Records repaired on loading | repair.test, tools/robust.mjs |
| 6 | Low | At page zoom or very narrow widths, the tab bar, long reference titles, ECG buttons and lab units ran off screen | Layout fixes | checked at 214, 260, 320 px, 160% and 200% text |

## Checked, no problem found
- Every dose and energy in the plans and pathways against the 2021 PHA ACLS manual and current guidelines: aspirin, P2Y12 loading, tenecteplase bands, enoxaparin and fondaparinux in NSTE-ACS, statins, furosemide, adenosine, amiodarone, atropine, cardioversion energies.
- Storage full: work continues and a warning is shown.
- 300 encounters (2.4 MB): reload in about 0.15 s.
- Markup typed into text fields is shown as text, never run.

## Not checked
Real iPhone and Safari; VoiceOver; independent clinical review of the changed dose text.
