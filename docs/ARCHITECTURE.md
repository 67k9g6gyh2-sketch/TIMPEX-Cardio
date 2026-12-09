# Architecture

| Layer | Where |
|---|---|
| Data model | `engine/types.ts`, `encounter.ts` |
| Validation, units, trends | `engine/measures.ts` |
| Checklists and symptom pathways | `engine/findings.ts` |
| Classification (profile, EF, injury, shock) | `engine/assess.ts`, `ecg.ts` |
| ECG photo to measurements (pixels only, no network or storage) | `engine/ecgread/` |
| ECG interpretation, typed or from a confirmed photo | `engine/ecginterp.ts` |
| Reasoning (suggestions) | `engine/reasoning.ts` |
| Diagnosis engine | `engine/diagnosis.ts` |
| Calculators | `engine/calculators.ts` |
| Safety (alerts, contradictions) | `engine/safety.ts` |
| Emergency pathways | `engine/emergency.ts` |
| Reports | `engine/reports.ts` |
| Rule and reference registry | `engine/registry.ts`, `references.ts` |
| Integration adapters | `engine/adapters.ts` (interfaces only) |
| Storage | `ui/store.ts` (the only file that stores encounters) |
| Screens | `ui/*.tsx` |

Rules: `engine/` imports no UI, network or storage (tested). A finding with no entry is *not assessed*. A score with a missing part has no total. Suggestions never change the diagnosis.

## Assumptions
- Built standalone. `TIMPEX-ONE` was read (commit b2a159d) and not changed: its AGENTS.md requires owner approval and a clinical specification before a new module.
- React 19, not the Preact used in TIMPEX One, because package downloads were unavailable during the build. Only standard hooks are used, so an alias to `preact/compat` should work; not tested.
- TypeScript strict. React types are a minimal local file for the same reason. No lockfile could be generated.
