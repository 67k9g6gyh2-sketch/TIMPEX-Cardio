# Clinical safety

## Risk register
| Risk | Control | Residual |
|---|---|---|
| Empty field read as negative | No entry = not assessed, everywhere | Low |
| Incomplete score acted on | No total until complete | Low |
| Raised troponin labelled MI | Needs serial values, physician-judged rise/fall and ischemia | Low |
| Preserved EF labelled HFpEF | Needs HF evidence; warning if selected without | Low |
| All shock called cardiogenic | Needs hypoperfusion and a cardiac cause | Medium: grouping of signs needs review |
| ACS treated with a missed dissection | Critical alert when both are present | Medium: depends on entry |
| Data crossing between patients | Separate encounters; drafts cleared on switch; tested | Low |
| Suspected becomes confirmed | Certainty changes only by the physician | Low |
| False reassurance from "no critical finding" | Wording says it does not mean stable | Medium |
| Alert thresholds not local | Listed in SAFE-002 | **Needs review** |
| Wrong ECG reading typed in | Photo reading is labeled unconfirmed until the physician checks it against the tracing; refused when the limb leads do not add up; every value can be edited | High, inherent |
| Proposed plan followed without thought | Nothing pre-ticked; warnings per item; contraindicated items ask first and say so in the report | **High until reviewed** |
| Missing warning read as clearance | Screen says an item without a warning is not cleared; missing data shown as "Check first" | Medium |
| Drug or allergy missed in free text | Stated as a limitation | Medium |
| Wrong dose used | Doses off by default; from named guidelines; notice before showing | Medium |
| Outdated guideline | Content date shown; registry lists every check | Medium |

## Release status
Blocked for clinical use until: (1) a physician reviews every rule in `CLINICAL_RULES.md`; (2) the unverified items in `KNOWN_LIMITATIONS.md` are settled; (3) it is checked on a real iPhone; (4) the institution approves.
