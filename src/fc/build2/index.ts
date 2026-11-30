import type { DefaultFcSettings } from '../../contracts';
import { releaseChannel } from '../../data/build2';

// ESTIMATED: rate gains for the higher inertia of the guarded frame and
// attached package. Channel metadata is for the pilot control; the ER4 PWM
// receiver drives the simulated latch directly.
export const defaultFcSettings: DefaultFcSettings = {
  mode: 'angle',
  ratesRadPerS: [7.3, 7.3, 5.2],
  pid: {
    roll: [0.046, 0.15, 0.00065],
    pitch: [0.046, 0.15, 0.00065],
    yaw: [0.052, 0.115, 0],
  },
  gyroFilterHz: 45,
  alignment: [0, 0, 0, 1],
  propsOut: false,
  failsafe: 'disarm',
  waypoints: [],
  releaseChannel,
};
