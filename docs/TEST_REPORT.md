# Test report, V1.1, 9 December 2026

| Check | Command | Result |
|---|---|---|
| Type check | `tsc -p tsconfig.json` | no errors |
| Unit, 30 scenarios, safety, scores, plans | `tsx --test tests/*.test.ts` | 131 passed, 0 failed (8 runs) |
| Browser, 390×844, Chromium | `node tools/e2e.mjs` | 48/48 passed |
| Deliberate clinical errors inserted | 31 mutations | 31 of 31 caught |

Includes: upgrade from 1.0, two open tabs, offline start, patient switching, no outside requests. All patients are synthetic.

**Not done:** real iPhone, Safari, VoiceOver, usability timing, independent clinical review, security audit.
