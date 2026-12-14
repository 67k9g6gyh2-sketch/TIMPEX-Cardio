# ECG photo reader: measured accuracy, V1.2.1, 9 December 2026

**These are computer-drawn tracings, not patients.** Real ECGs are messier, so real accuracy will be lower. The reader has not been validated and must not be relied on. The physician reads the ECG.

## 1. Held-out check (the fairer number)
150 random tracings the reader was not tuned on: random rate, wave size, intervals and ST shift; pink, green, orange or gray grid; three layouts; random tilt, curl, shadow, blur, noise and JPEG quality. `tsx tools/ecg-heldout.ts 75 5000` and `75 6000`.

| Result | Count |
|---|---|
| Refused | 2 of 150 |
| ST elevation meeting the STEMI limit, caught | 57 of 57 |
| False STEMI calls | 0 of 66 (V1.2.0: 2, from rounding ST up; fixed) |
| Wide QRS recognized | 25 of 25; false wide 0 of 123 |
| Sinus rhythm named | 116 of 120 (the rest: "P waves could not be checked") |
| Atrial fibrillation named | 25 of 28 (missed: 2 called regular, 1 fast AF with RBBB called wide-complex tachycardia) |

| Measurement | Median error | 95% within |
|---|---|---|
| Rate | 0.3 /min | 0.5 /min |
| PR | 3–5 ms | 12 ms |
| QRS | 4–5 ms | 12 ms |
| QT | 9–12 ms (usually short) | 29 ms |
| ST, per lead | 0.1 mm | 0.3 mm |

## 1b. 50 mm/s paper
All 25 patterns at 50 mm/s (V1.2.0 read these at double scale; fixed in V1.2.1). 24 read, 1 refused (slow sinus rhythm: too few beats per lead). STEMI, posterior, aVR pattern, AF, bundle branch blocks and VT were named correctly. QRS median 4 ms short (up to 15 ms short); QT median 20 ms short; the WPW pattern was missed (read as conduction delay). Prefer 25 mm/s tracings.

## 2. Development set
25 patterns (sinus, bradycardia, tachycardia, AF, RBBB, LBBB, anterior and inferior STEMI, posterior, LVH, first-degree block, long QT, left and right axis, tall T, VT, Wellens, diffuse ST depression, old inferior infarct, SVT, flutter, complete block, low voltage, PVCs, WPW) at four image qualities, 150 images. Main finding right in 150 of 150. **The reader was tuned on these, so this is optimistic.**

## 3. Real tracings
Four 12-lead figures in the PHA ACLS manual (not included here):
- anterolateral STEMI with reciprocal change: read correctly;
- ST elevation in aVR with widespread ST depression: read correctly;
- widespread T-wave inversion: read correctly, QRS about 15 ms too wide;
- a teaching figure with colored blocks over the leads: refused, correctly.

Four figures prove nothing about accuracy in patients.

## 4. Attempts to fool it
Refused: blank page, noise, wrong layout, upside down, mirrored, rotated, half the page, badly misplaced corners, QRS lost to blur. **Not refused:** wrong gain or speed setting (cannot be detected); one misplaced box, with the top row cut off, was read and its precordial leads were partly wrong.

## Not tested
Real patients; faded, folded or thermal-darkened paper; handwriting across leads; overlapping leads; paced rhythm; 50 mm/s; second-degree block; torsades; dextrocardia; electrolyte patterns other than tall T waves; real iPhone camera.
