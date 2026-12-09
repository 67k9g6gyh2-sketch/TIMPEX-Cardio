# Test report, V1.2, 9 December 2026

| Check | Command | Result |
|---|---|---|
| Type check | `tsc -p tsconfig.json` | no errors |
| Unit, scenarios, safety, scores, plans, ECG, 1,500 random patients | `tsx --test tests/*.test.ts` | 154 passed, 0 failed |
| Browser, 390×844, Chromium | `node tools/e2e.mjs` | 51 of 51 passed |
| Random taps | 3,600 actions | 0 errors, 0 blank screens |
| Deliberate errors inserted in the ECG code | 14 mutations | 14 of 14 caught |
| ECG photo accuracy | `tools/ecg-heldout.ts`, `tools/ecg-accuracy.ts` | see `ECG_ACCURACY.md` |

All patients and tracings are synthetic.

**Not done:** real iPhone, Safari, VoiceOver, usability timing, independent clinical review, security audit, any test on patient ECGs.
