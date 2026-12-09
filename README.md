# TIMPEX Cardio V1.0 (Phase 1, Cardio Core)

Cardiovascular assessment, diagnosis and documentation for physicians. Adults only. Works offline.

**Not clinically validated. Not approved by any hospital or regulator. Every clinical rule is awaiting physician review.**

## Put it on an iPhone
1. GitHub: Settings > Pages > Deploy from a branch > `main`, `/ (root)`. (This makes the app public.)
2. Open the page in Safari > Share > Add to Home Screen.
3. Open it once while online. After that it works without signal.

The repository root is the ready-built site; no build step is needed to host it.

## Develop
`npm install`, then `npm run verify` (type check, tests, build, browser tests). Source is in `src/engine` (clinical logic, no UI) and `src/ui`.

## Try it
Settings > Try a simulated case.

Documents: `docs/`.
