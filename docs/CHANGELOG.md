# Changelog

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
