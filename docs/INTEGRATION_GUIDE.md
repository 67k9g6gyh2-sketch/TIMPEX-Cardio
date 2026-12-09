# Integration guide

**Nothing is integrated.** `src/engine/adapters.ts` defines shapes only.

- Gas & Vent: `exportForGasVent()` offers SpO₂, FiO₂, RR and BP under 60 minutes old, with unit, time and encounter ID, marked unverified.
- Drips: `DripIn` describes an infusion. Cardio does not calculate infusions.
- `acceptShared()` refuses values from another encounter or older than 60 minutes.

To join TIMPEX One: approve a phase, add `docs/clinical-specs/cardio.md`, move `src/engine` to `modules/cardio/src/engine`, map `Measurement` to the shared contract, alias React to Preact, run `npm run verify`.
