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
| Wrong ECG reading typed in | App never reads images; shows what was entered | High, inherent |
| Outdated guideline | Content date shown; registry lists every check | Medium |

## Release status
Blocked for clinical use until: (1) a physician reviews every rule in `CLINICAL_RULES.md`; (2) the unverified items in `KNOWN_LIMITATIONS.md` are settled; (3) it is checked on a real iPhone; (4) the institution approves.
