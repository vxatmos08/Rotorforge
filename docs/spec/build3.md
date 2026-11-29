# Build 3 · S500 autonomous quad

## Exact parts

- S500 V2, four Holybro 2216 920KV motors (two CW and two CCW), four 40A ESCs, four 10x4.5 props (two CW and two CCW), PDB and 4S 4000 mAh battery.
- Pixhawk 6C with PM02, Holybro M10 GPS/compass mast, telemetry pair and damper. Use FlySky FS-i6X and FS-iA6B, with PPM into Pixhawk RC IN.
- Raspberry Pi 5 16GB, Google Coral USB, Arducam 16MP for marker detection, gimbal camera, 4S regulator for the Pi, MG996 servo, first-aid carrier with latch and B6AC charger.

Power the Pi through its own regulator and the servo rail from its own supply. Place PM02 between the battery and PDB.

## Control, missions and acceptance

Use ArduPilot-like pre-arm checks, safety switch, stabilize, altitude hold, GPS hold (loiter), waypoints, land, return, failsafes and a simple telemetry ground station. In top view, M1 is front-right CCW, M2 rear-left CCW, M3 front-left CW and M4 rear-right CW.

THRUST generates a simulated down-facing camera frame in pure TypeScript from the code-drawn ground marker. GYRO detects the marker using only that frame and models detection rate and latency. COCKPIT displays the frame and states that Coral behavior is simulated. The aircraft centers over the simulated marker and releases the first-aid carrier. Keep the entire image and detection pipeline headless-capable and generate it in code.

In addition to the common gate, fix wind conditions, a GPS-hold radius, a waypoint completion condition, and a drop tolerance before implementation. Verify the hold, complete the waypoint route, detect the marker and land the carrier within the tolerance. A loose GPS/compass mast must cause GPS hold to fail the fixed criterion.
