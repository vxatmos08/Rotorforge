# Drone Lab

Build a static browser-only 3D lab with original visuals and copy, using Vite, strict TypeScript, Three.js, React for panels, Vitest and Playwright. Generate meshes, materials, markings, decals and ground markers in code. The source and rendered app stay free of model/image asset files and price or currency content. Target 60 fps at 1080p on integrated graphics, with a 30 fps minimum. Show an on-screen FPS counter for the user's manual check.

## Workshop and flight

- Provide orbit, zoom, flip, 3/4, top, bottom and front views, auto-rotate and a labels toggle. Explode or reassemble the aircraft, with a parts tray, drag-and-snap workbench and full screen. Every part and bench item is selectable and shows its name, function and connections. Model mount anchors, pins, orientation marks, polarity, handedness and explode offsets.
- The find-the-part quiz offers hints and skips. Only first-try answers without hints score.
- Guided assembly accepts every topological order in the dependency graph and explains rejected steps. Free build accepts physically possible mistakes. Select two pins to wire them and run checks before power-up. Guided missions cover assembly, bench checks and flying.
- Compare size, wheelbase, KV, prop, battery, all-up weight, thrust-to-weight, hover current, flight time, flight controller and autonomy. Selecting a row loads the build. Derive displayed values from data.
- Support keyboard, on-screen sticks and the Gamepad API, including radios in USB joystick mode, with mapping and calibration. Surface arming messages, telemetry, FPV and OSD. Build 3 also has a ground station and waypoint map.

## Simulation and evidence

Assembly and wiring produce `PhysicalConfig`. The plant steps in pure TypeScript at a fixed timestep with a deterministic seed, headless or in a Web Worker. The controller receives sensors and receiver data plus its settings, and emits actuator commands. It has no access to plant truth or `PhysicalConfig`.

- Use SI with body and part-local axes x forward, y right, z down, and north/east/down for world coordinates. Exceptions are conventional display/source quantities such as RPM and KV, converted at the physics boundary. Use `toThreePose` as the sole FRD/NED-to-Three conversion. Store rotor positions FR, FL, RR and RL separately from numbered FC outputs. Spin is viewed from above.
- Motors model winding resistance, no-load current, back-EMF and torque constants from KV, rotor inertia, spool lag and ESC current limits. Props model thrust and torque from diameter, pitch, blade count and RPM. Fit CT/CP to published bench data where available. Spin relative to handedness sets thrust direction. Mounting a prop upside down reduces efficiency.
- Model battery cell count, capacity, open-circuit voltage versus charge, internal resistance, sag and cutoff. Model 6DOF quaternion rigid-body dynamics, gravity, drag, optional light wind, ground contact and crash detection. Sum mass, center of gravity and inertia from placed parts. Recompute on release.
- Model gyro, accelerometer, barometer, compass and GPS with noise, vibration and mounting orientations. Power and signal connectivity determine whether devices work. Derive each fault's result from the assembly, wiring, plant and controller.
- Tag each numeric datum with a source URL or ESTIMATED and a rationale. User measurements override published performance figures. No user measurements are available for Phase 0. Freeze `reference.ts` bands before physics implementation and record conditions for all-up weight, full throttle thrust and current, hover throttle and current, and flight time. Maximum deviations from nominal are weight 5%, thrust 10%, current 15%, hover throttle and flight time 20%. Ask the user before using a wider band. Never tune acceptance bands to pass. DATUM stops for the user to enable web access if research cannot proceed.

## Fault acceptance

SENTRY fixes numeric criteria and conditions before writing implementation, then runs each applicable case headless with a faulty free build. A possible flip threshold is tilt exceeding 90° within two seconds. Keep a correctly configured control case wherever the table specifies a correction.

| Assembly or settings | Expected behavior |
| --- | --- |
| Wrong-handed prop or one reversed motor | Flip at takeoff |
| Wrong ESC output order | Flip or violent divergence |
| All motors and props mirrored, default FC setting | Uncontrolled yaw spin |
| All motors and props mirrored, matched FC setting | Controlled flight |
| Rotated FC without alignment setting | Flip |
| Rotated FC with correct alignment setting | Controlled flight |
| Missing motor or prop | Cannot hold attitude |
| Missing or unpowered receiver, or uncrossed TX/RX | Arming refused |
| High throttle or nonlevel at arming | Arming refused with corresponding reason |
| Hard-mounted or loose FC, or loose prop | Oscillation |
| Loose or rotated GPS/compass mast | Heading error and toilet-bowl drift during GPS hold |
| Poor battery or payload placement | Drift or actuator saturation |
| Reversed battery polarity | Damage at power-up and flight unavailable |
| VTX powered without antenna | Damage warning and loss of video |

## Build gates

`npm run verify` must pass for each build gate. It runs strict typecheck without explicit `any` escapes, unit tests, acceptance tests, production build and Playwright smoke.

1. Accept the complete assembly in two distinct valid orders. Reject table-driven wrong order, wrong orientation, missing part, wrong wire and polarity cases with the correct reasons.
2. Run every applicable fault row using the numeric criteria. Validate mass, thrust, current, hover throttle and flight time against reference bands. Full charge lasts longer than partial charge. Added mass raises hover current. Check charge from integrated current and energy from integrated voltage × current. A repeated seed and input sequence yield the same result.
3. Verify arming, hover, roll, pitch, yaw, throttle, disturbance recovery, disarming and signal-loss failsafe.
4. Run assembly and wiring actions, pass pre-power checks, arm, take off, hover, maneuver and land in one test. Derive the physical configuration from the assembled state.
5. Apply build-specific release and autonomy checks. Test part click details, quiz scoring, comparison table values, absence of prohibited assets and content, absence of console errors, and draw-call and triangle budgets. FORGE and SENTRY establish the rendering budgets before acceptance testing.
6. Report each check, estimated values that affect the result, known differences from the real aircraft and hand checks in at most 15 lines. Mark unrun checks accordingly. Ask the user to spend five minutes checking models, assembly, flight, an intentional mistake and the FPS counter. Wait for the user to continue.
