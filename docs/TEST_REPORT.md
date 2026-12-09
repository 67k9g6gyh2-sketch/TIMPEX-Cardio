# Test report, 9 December 2026

| Check | Command | Result |
|---|---|---|
| Type check | `tsc -p tsconfig.json` | no errors |
| Unit, 30 scenarios, safety | `tsx --test tests/*.test.ts` | 90 passed, 0 failed |
| Browser, 390×844, Chromium | `node tools/e2e.mjs` | 35/35 passed |
| Deliberate clinical errors inserted | 12 mutations | 12 of 12 caught |

Expected calculator values were worked out separately in Python or by hand. All patients are synthetic.

**Not done:** real iPhone, Safari, VoiceOver, usability timing, independent clinical review, security audit.
