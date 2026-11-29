# Build 2 · Payload-drop multirotor

## Exact parts

- GEPRC Mark4-7, a 7-inch, 295 mm frame flown here with 5-inch HQProp DP 5x4.3x3 V2S props. Show both sizes in the UI.
- Four Emax ECO II 2207 1700KV motors, GEPRC Taker F405 BLS 60A V2 stack, prop guards, 12AWG wiring, XT60 lead and capacitor.
- RadioMaster RP1 V2 TCXO and ER4 PWM receivers bound to one transmitter. Only one receiver sends telemetry.
- ES9052MD release servo on a transmitter channel, payload cradle with latch and an inert training package.
- Two CNHL MiniStar 1500 mAh 6S packs. One flies and the second is a spare. Reuse RadioMaster Pocket ELRS and SkyRC B6neo at the bench.

Use the Betaflight-like quad X mapping and applicable common requirements. Wire the release, verify the latch with props removed and drop the training package on a simulated ground target. Acceptance verifies the assigned channel moves the release servo, mass, center of gravity and inertia update together, and the simulated aircraft remains controlled.
