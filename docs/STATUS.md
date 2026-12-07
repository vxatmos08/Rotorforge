# Rotorforge status

## Done

- Phase 0 scaffold, locked dependencies, contracts, four specs and eight Codex specialist definitions are in place.
- Phase 0 strict typecheck, coordinate conversion test, production build and TOML validation passed.
- Build 1 Wave 1 delivered typed parts, mounts, wiring, guided assembly and missions in `src/data/build1/` with evidence in `docs/sources.md`.
- `reference.ts` freezes one-pack estimates at 549.84 g, 56.5 N and 146 A static full throttle, and 25.5% throttle, 5.1 A and 870 s in still-air hover. The named Wave 1 unit suite passed all four tests.
- Build 1 Wave 2 delivered procedural aircraft and bench models with pin and mount anchors and exploded poses. Board layouts, cable routing and frame contours are approximated.
- SENTRY froze numeric acceptance criteria and added 34 headless cases and five discoverable browser smoke tests. Build 1 spec records both rendering budgets and browser integration requirements.
- Strict typecheck, all 10 unit tests and the production scaffold build passed after Wave 2.
- Build 1 Wave 3 delivered guided and free assembly, wiring and bench checks, assembly-derived mass and inertia, and the deterministic 6DOF plant with battery sag, cutoff, contact, damage and seeded sensors.
- Strict typecheck, the production scaffold build, all 25 unit tests and all 12 Wave 3 acceptance cases passed. The static test stand now restrains translation and rotation while preserving the original reference bands and nominal mass geometry.
- Build 1 Wave 4 delivered sensor-only Angle and Acro control, arming and failsafe, and the workshop viewer, assembly, wiring, missions, comparison and quiz.
- Receiver binding and VTX tuning now survive temporary power and wiring interruptions. Strict typecheck, the production scaffold build, all 37 unit tests and all 34 headless acceptance checks passed.
- Build 1 Wave 5 delivered chase and FPV views, telemetry and OSD, arming and mode controls, keyboard and on-screen sticks, plus Gamepad mapping and calibration. Strict typecheck, the production scaffold build, all 40 unit tests and all 34 headless acceptance checks passed.
- Build 1 Wave 6 connected the production workshop, cockpit and simulator worker. The workshop retains its assembly when returning from flight.
- The Build 1 automated gate passed `npm run verify`: strict typecheck, 40 unit tests, 34 acceptance checks, production build and six Chromium smoke tests. Browser smoke covers native drag and wiring, viewer budgets and part details, comparison, quiz and guided assembly through worker-backed takeoff and return.
- Build 2 Wave 1 defines the 295 mm Mark4-7 with 5-inch props, one flight pack and one bench spare, dual receivers, the CH7 simulator latch and a practice marker. Reference bands are frozen before physics work.
- Build 2 one-pack estimates with the 100 g training package are 716.2 g, 63.1 N and 104.8 A at static full command, and 29.9% throttle, 5.11 A and 1,005 s in still-air hover. The thrust and current fit uses an EMAX bench test with a comparable propeller.
- Build 2 Wave 2 froze headless acceptance conditions and rendering budgets. The procedural models include landing feet and a hinged latch. Aircraft and bench meshes total 234 draw calls and 18,432 triangles. All six model tests and three acceptance input checks passed.
- Build 2 Wave 3 connected both receiver paths and the props-off bench test. The fixed-step plant preserves the aircraft pose and point velocity through release while changing mass, center of gravity and inertia together. Build 2 rules and physics tests and their Build 1 regressions passed.
- Build 2 Wave 4 added Angle and Acro settings, validated loaded hover through release and landing, and demonstrated the CH7 latch test in the workshop. All 15 named flight-controller and workshop checks across both builds passed.
- Build 2 Wave 5 added the manual cockpit switch, gamepad release mapping, virtual FPV, the landing marker, payload motion and mass telemetry. Build 2 and Build 1 cockpit suites passed all seven tests.
- The Build 2 automated gate passed `npm run verify`: strict typecheck, 68 unit tests, 71 acceptance checks and eight Chromium smoke tests against the production build. Headless acceptance verified an on-target drop and controlled landing. Chromium exercised the guided bench and worker-backed manual release.
- Build 2's heavier aircraft uses a 40 mm aft-pack displacement and a 0.050 N·m torque pulse in the fault and recovery tests. The reference bands and outcome thresholds stayed fixed.
- The intro (camera swing, inside-out explode, wire-by-wire harness; Skip, Escape, replay; reduced motion) now opens the integrated RotorForge dashboard in `src/dashboard` (projects, catalog, 3D build, compatibility, worker-sandboxed simulation, learn, export). The original workshop and cockpit are its Flight lab at #workshop (`src/app/lab.tsx`); its bench starts empty and Build sends a 5- or 7-inch quad design onto it (`src/dashboard/js/labmatch.js`). A design pass (PRODUCT.md, DESIGN.md, `.impeccable/`) rebuilt the dashboard around the current build: real-state progress, labelled estimates, part-drawn thumbnails, a five-tab phone bar and readable badges. `npm run verify` passed: 68 unit, 71 acceptance, build and 13 smoke tests.

## Next

- Wait for the user's five-minute Build 2 manual check and direction. Use a new session for Build 3 Wave 1.

## Open issues

- No user measurements were supplied. The T-Motor and EMAX bench sources use comparable propellers.
- Manual 1080p FPS and physical USB-radio calibration await verification.
- The entry is split into app (37 kB gzip), React (69 kB) and three (139 kB) chunks; the workshop and cockpit load on demand. Vite still warns about the 546 kB three chunk.
- Component inertia uses uniform cuboid estimates. Airframe drag, ground contact and vibration are also estimated.
- Flight-controller default gains are simulation estimates.
- For Windows smoke runs, set `PLAYWRIGHT_BROWSERS_PATH` to the existing user-level `ms-playwright` cache. The preview server required running outside the sandbox. Set `ROTORFORGE_PREVIEW_PORT` if port 4173 is occupied. Build 2's full gate passed on port 43173.
