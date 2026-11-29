# Build 1 · 5-inch 6S FPV quad

Finish this build and pass its gate before starting Build 2.

## Exact parts

- TBS Source One V5.1 frame, four T-Motor Velox V2207 V3 1950KV motors, GEPRC TAKER F405 BLS 65A V2 FC+ESC stack and HQProp 5x4.3x3 props.
- Caddx Ratel 2, SpeedyBee TX800 VTX, RadioMaster RP1 V2 ELRS receiver, buzzer, antenna and wiring.
- Two CNHL Black V2.0 1300 mAh 6S packs. One flies and the second is a spare.
- Bench includes RadioMaster Pocket ELRS, Eachine EV800D goggles and SkyRC B6neo.

## Controller and missions

Use Betaflight-like acro and angle modes, arming-disable flags, motor test, failsafe, rates and filtered PID. In the top view for default props-in, M1 is rear-right CW, M2 front-right CCW, M3 rear-left CCW and M4 front-left CW.

1. Mount motors and stack.
2. Wire power and ESC.
3. Wire the receiver and bind it.
4. Wire the camera and VTX, then match the goggle channel.
5. Verify motor order and direction with props removed, then fit the props.
6. Charge with the correct cell count and current, then arm and hover.

Apply the common gate and all applicable fault rows, including the video and antenna case.

## Integration checks

- The assembled aircraft and bench models together budget 240 draw calls and 36,000 triangles. The complete workshop view, including its floor, budgets 320 draw calls and 60,000 triangles. Expose the rendered counts on the viewer as `data-draw-calls` and `data-triangles`.
- Use accessible comparison cells with wheelbase in mm, cm or m, motor rating in KV, mass in g or kg, thrust-to-weight with ×, hover current in A and endurance in s or min. Calculate thrust-to-weight from static thrust divided by weight in newtons.
- Expose the quiz target's catalog ID as `data-part-id` on the quiz prompt. Answer through the same part controls used for inspection. Those controls show catalog names, functions and connections. Use the workbench tray, mount and pin controls for drag-and-snap assembly and wiring.
- The plant reports inertial readings in the FC's local axes. The controller's alignment setting rotates sensor readings into body axes, so a correctly matched setting uses the same local-to-body quaternion as the FC mount pose.
