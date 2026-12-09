# Privacy

- Encounters use an alias. There is no name or hospital-number field. A name typed into the report preview is not stored.
- Data is kept in this browser's local storage, **unencrypted**. Anyone who can unlock the phone can read it. Other sites on the same github.io address (your other TIMPEX apps) could technically read it too.
- Encounters not edited for 3 days are erased when the app next opens (1, 3 or 7 days, or keep nothing).
- No analytics, no accounts, no outside requests (tested; enforced by Content-Security-Policy). The offline cache holds application files only (tested).
- Deleting: one encounter, or all. Deletion is ordinary browser deletion, not forensic erasure.
- **ECG photos** are opened, read and discarded on the device. They are not uploaded, saved or cached (tested). Only the confirmed numbers are kept. The phone's own photo library may still hold the picture; crop or cover the name.
- Copied text goes to the phone clipboard and whatever app it is pasted into.

Before clinical use: review under the Data Privacy Act (RA 10173) with the hospital's data protection officer, and check whether FDA Philippines treats this as medical device software. **Reading ECG images makes that more likely.** Neither has been done; no compliance is claimed.
