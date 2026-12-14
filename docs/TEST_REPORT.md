# Test report, V1.2.2, 14 December 2026

| Check | Command | Result |
|---|---|---|
| Type check | `tsc -p tsconfig.json` | no errors |
| Unit, scenarios, safety, scores, plans, ECG, random patients | `tsx --test tests/*.test.ts` | 167 passed, 0 failed (also run with 4,000 random patients) |
| Browser, 390×844, Chromium | `node tools/e2e.mjs` | 51 of 51 passed |
| Random taps | 3,600 actions | 0 errors, 0 blank screens |
| Damaged data, full storage, screen errors, 300 encounters, markup in text | `node tools/robust.mjs` | 6 of 6 passed |
| Small screens and large text | 22 screens at 214, 260 and 320 px; 160% and 200% text | no overflow |
| Deliberate errors in the ECG code | 24 mutations (14 in V1.2, 10 re-inserting the V1.2.1 bugs) | 24 of 24 caught |
| Slow phone | 12-megapixel photo, processor slowed 4× and 6× | read in 4.3 and 6.8 s, no errors |
| ECG photo accuracy | `tools/ecg-heldout.ts`, `tools/ecg-accuracy.ts` | see `ECG_ACCURACY.md` |

All patients and tracings are synthetic.

**Not done:** real iPhone, Safari, VoiceOver, usability timing, independent clinical review, security audit, any test on patient ECGs.
