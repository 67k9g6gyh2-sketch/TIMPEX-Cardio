# Third audit, V1.2.1, 9 December 2026

Aimed at what the first two did not cover: the settings and layouts the ECG reader had never been run on, whether ECG findings reach the rest of the app, number handling, and phone limits.

## Found and fixed (each has a regression test named "BUG v1.2")
| # | Severity | Problem | Fix |
|---|---|---|---|
| 1 | High | 50 mm/s paper read at double scale: rate halved, QRS and ST doubled, a false "LBBB with Sgarbossa change" | Grid scale no longer depends on speed |
| 2 | High | A wide-complex tachycardia also printed "no ST, T or Q abnormality found" | No all-clear in WCT or beside any critical finding |
| 3 | High | STEMI equivalents shown on the ECG screen were missing from the header alerts and diagnosis suggestions | Added to both |
| 4 | Medium | Measured ST was rounded up to the limit (0.85 mm became 1 mm) | Kept to 0.1 mm; near-limit warning |
| 5 | Medium | Wide QRS >100/min typed as sinus tachycardia: no warning on the ECG screen | Critical warning, listed first |
| 6 | Medium | ST elevation with LVH dropped from the header alerts | Shown with the LVH caveat |
| 7 | Medium | Sgarbossa ignored the physician's edit of ST | Uses the recorded value |
| 8 | Medium | ECG rate <50 or >150 with an unnamed rhythm: no warning | Warning; critical below 40 or above 150 |
| 9 | Low | QRS end, T end and QT drifted at 50 mm/s | Slopes measured over fixed times |
| 10 | Low | QTc limit was 460 ms when sex was missing | 450 ms, with a note |
| 11 | Low | QTc ≥500 ms was critical on the ECG screen but a warning in the alerts | Warning in both |

## Checked, no problem found
- Gain 5 and 20 mm/mV; layouts 6×2 + strip, 3×4 + 3 strips, 12 rows.
- A 12-megapixel photo with the processor slowed 4× and 6×: opened in 1.2–1.6 s, read in 4.3–6.8 s, no errors, about 72 MB of memory.
- Dark mode of the photo screens; accessible names and touch targets on the photo screen.
- 4,000 random patients with photo-style ECGs; 3,600 random taps.

## Not checked
Real iPhone and Safari (Chromium only); real patient tracings; VoiceOver use of the box corners (drag only).
