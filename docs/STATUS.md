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

## Next

- Wait for the user's Build 1 manual check and direction before starting Build 2. Use a new session for Build 2 Wave 1.

## Open issues

- No user measurements were supplied. Exact HQProp bench data was unavailable. Prop performance estimates use T-Motor data for the same motor with a comparable propeller.
- Manual 1080p FPS and physical USB-radio calibration await verification.
- Vite reports an 849 kB minified app chunk (238 kB gzip).
- Component inertia uses uniform cuboid estimates. Airframe drag, ground contact and vibration are also estimated.
- Flight-controller default gains are simulation estimates.
- For Windows smoke runs, set `PLAYWRIGHT_BROWSERS_PATH` to the existing user-level `ms-playwright` cache. Headless WebGL 2 worked inside the sandbox. The Playwright preview server required running outside it.
