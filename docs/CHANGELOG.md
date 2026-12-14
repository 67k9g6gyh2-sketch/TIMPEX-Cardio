# Changelog

## 1.2.2 (14 December 2026), fourth audit
**Clinical**
- STEMI plan, anticoagulant: the fibrinolysis heparin dose (UFH 60 IU/kg, max 4,000) was shown without saying so. Now: primary PCI UFH 70–100 IU/kg at the cath lab; fibrinolysis UFH 60 IU/kg or enoxaparin, with the caps on the first two enoxaparin doses (100 mg under 75 years, 75 mg from 75).

**App**
- One faulty screen no longer blanks the app: the error is contained, entries are kept, Home and Try again work.
- If the alert check itself fails, a red "Alert check failed" strip says so instead of showing no alerts.
- Damaged saved data is kept as a copy instead of being overwritten, and the app says so. Malformed or older records are repaired on loading; unknown codes and wrong-type values are dropped.
- Fits screens down to 214 px wide (iPhone page zoom about 175%) and 200% text: long words wrap, the tab bar shows icons only on very narrow screens, ECG buttons no longer hide off-screen.

## 1.2.1 (9 December 2026), third audit
**Clinical**
- Fixed: 50 mm/s paper was read at double scale (rate halved, QRS and ST doubled, false LBBB).
- Fixed: measured ST was rounded up to the STEMI limit. Values are now kept to 0.1 mm; elevation within 0.3 mm of the limit gives a "measure it by hand" warning.
- Fixed: a wide-complex tachycardia also said "no ST, T or Q abnormality found".
- Fixed: a wide QRS above 100/min typed in as sinus (or another narrow) rhythm got no warning in the interpretation.
- Fixed: STEMI equivalents (posterior, de Winter, aVR pattern, Sgarbossa, ST elevation beside an unreadable lead) did not reach the header alerts or the diagnosis suggestions. New suggestion: "STEMI-equivalent ECG pattern".
- Fixed: ST elevation with LVH was left out of the header alerts. It now shows, with the LVH caveat.
- Fixed: Sgarbossa used the machine value after the physician edited the ST.
- Fixed: an ECG rate under 50 or over 150 gave no warning when the rhythm could not be named.
- QTc ≥500 ms is now a warning in the interpretation, as in the alert rules. Without sex, the 450 ms limit is used.
- QRS onset, end and T end are measured over fixed times, so 50 mm/s behaves like 25 mm/s.

**App**
- Photo screen states the speed, gain and layout it read with, and frees picture memory between photos.

## 1.2.0 (9 December 2026)
**Clinical**
- **ECG photo reader** (ECG-004) and **systematic ECG interpretation** (ECG-003). The photo is read on the device; nothing counts until the physician confirms it. Accuracy: `ECG_ACCURACY.md`.
- This replaces the V1.0 rule that the app must not read ECG images, at the owner's request. Physician confirmation and the no-upload rule still apply.
- Fixed: expected ST depression in LBBB, paced rhythm or LVH was suggested as NSTE-ACS with no supporting reason.

**App**
- ECG report now gives the full ordered interpretation and compares with the previous ECG.
- Content-Security-Policy: `img-src` now allows `blob:` so a chosen photo can be opened on the device. No outside address was added.

Saved encounters from 1.0 and 1.1 carry over.

## 1.1.0 (9 December 2026)
**Clinical**
- Proposed management plans, checked against the patient; doses hidden until turned on.
- Scores appear by themselves, only when their data were entered and they apply.
- Added Wells, PERC, sPESI, PE category (AHA/ACC 2026), ADD-RS, H₂FPEF, Canadian Syncope; SCAI 2026 stage aid.
- Severe-hypertension prompt from diastolic 110 (was 120).
- Fixed: same-time readings showed the older value; dismissed suggestions hid a worsening patient. See `AUDIT_V1.1.md`.

**App**
- One-tap findings, step bar, all labs on one screen, autosave of vital signs, editable emergency times.

Saved encounters from 1.0 carry over (tested).

## 1.0.0-phase1 (9 December 2026)
First build: encounters, Rapid ER, full assessment, 7 symptom pathways, diagnosis engine, ECG lead map, labs, echo, hemodynamics, trends, calculators, 13 emergency pathways (no doses), 8 report types, offline use, light and dark.

Fixed before release: double negatives in reports; red flags missing from the endorsement; diffuse crackles counted as a cardiac cause of shock; hypoxemia linked only to pulmonary edema.

Rollback: host the previous commit; phones ask to update. Encounters are kept while the data schema stays at version 1.
