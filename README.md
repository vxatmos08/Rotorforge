# RotorForge

Design drones (and ATVs/UTVs) in 3D, check compatibility, simulate, learn and export, then assemble and fly the detailed reference builds in the Flight lab.

- Opening screen: rotating aircraft with exploded-view intro (`src/workshop/intro.tsx`). Explode or Skip opens the dashboard; the dashboard's "Replay intro" plays it again.
- Dashboard: `src/dashboard/` (vanilla ES modules). Routes `#dashboard #library #catalog #build #simulate #workshop #export #learn`.
- Flight lab (`#workshop`): guided assembly, wiring, bench tests and the worker-backed 6DOF flight simulator (`src/app/lab.tsx`, `src/workshop`, `src/cockpit`).

`npm ci`, `npm run dev`, `npm run verify` (typecheck, unit, acceptance, build, Playwright smoke). Simulated results are estimates, not guarantees.
