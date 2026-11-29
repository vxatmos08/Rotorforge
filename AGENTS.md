# Rotorforge

TOWER sequences the work and integrates the static browser app. Each path has one owner.

| Owner | Paths | Responsibility |
| --- | --- | --- |
| TOWER | AGENTS.md, .codex/**, docs/spec/**, docs/STATUS.md, src/contracts/**, src/app/**, scripts/**, index.html, root config and lockfile | Scaffold, contracts, dependencies, registry, worker and integration |
| DATUM | src/data/**, docs/sources.md | Sourced part data and reference bands |
| SENTRY | tests/** | Acceptance and browser tests |
| FORGE | src/models/** | Procedural meshes and anchors |
| SPLICE | src/rules/** | Assembly, wiring and physical configuration |
| THRUST | src/physics/** | Plant and sensors |
| GYRO | src/fc/**, src/autonomy/** | Flight control and autonomy |
| HANGAR | src/workshop/** | Assembly, viewer, quiz and comparison |
| COCKPIT | src/cockpit/** | Flight screens and input |

## Working rules

1. Use docs/spec/**, src/contracts/** and docs/STATUS.md for project memory.
2. Specialists read AGENTS.md, common.md, the current build spec, contracts, their own folder and their role inputs. Scope searches to these paths.
3. Assign one outcome, one owner and one named test per task. Aim for at most five files and split larger tasks.
4. Give agents a short task card with the goal, files, inputs and done-when command. Refer to specs by path.
5. Specialist replies use at most eight lines with STATUS (done/blocked), FILES, TESTS, ESTIMATES or RISKS, and CONTRACT-REQUEST. Omit code, diffs and full logs.
6. A passing named test replaces re-review. Skip review agents and unrelated refactors.
7. Only TOWER edits contracts, installs packages and runs Git. Specialists request contract changes for TOWER to make between waves.
8. Specialists run their own named tests with quiet output. TOWER runs full typecheck and build at integration.
9. Report blocked with the cause after two failed fix attempts.
10. Specialists never spawn agents.
11. After each wave, TOWER checks Git status for ownership, updates docs/STATUS.md and commits. Keep status under 40 lines with done, next and open issues. Suggest a new session after each gate.

## Sequence

Finish Build 1 before starting Build 2, then complete Build 3. Add build-specific files and keep earlier tests passing. Shared changes are additive.

Phase 0 is TOWER alone. Commit the scaffold and ask the user to restart Codex. Then run one wave at a time, with at most two specialists per wave. Wait for everyone in the current wave before starting the next.

1. DATUM
2. SENTRY and FORGE
3. SPLICE and THRUST
4. GYRO and HANGAR
5. COCKPIT
6. TOWER integrates alone, then SENTRY checks the gate

Skip specialists with no changes for the build. Fix gate failures one owner at a time and rerun the affected tests before a single full gate rerun. Give the user a five-minute manual checklist and wait for their direction at each build gate.

## Commands

- `npm ci` installs the locked dependencies. TOWER runs `npx playwright install chromium` for browser testing.
- `npm run dev` starts Vite. `npm run preview` serves the production output.
- `npm run test:unit -- src/<owner>/<file>.test.ts` runs a named colocated unit test.
- `npm run test:acceptance -- tests/acceptance/<file>.test.ts` runs a named acceptance test.
- `npm run typecheck` checks strict TypeScript, and `npm run build` builds the static app.
- `npm run test:smoke -- <file>` runs a named Playwright test against the production build.
- `npm run verify` runs typecheck, unit tests, acceptance tests, production build and Playwright smoke. Build gates require every stage.
