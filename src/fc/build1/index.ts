import type { DefaultFcSettings } from '../../contracts';

// ESTIMATED: simulation defaults for a 5-inch Quad X. Gains act on radians per
// second and produce motor duty; they are not Betaflight CLI gain values.
export const defaultFcSettings: DefaultFcSettings = {
  mode: 'angle',
  ratesRadPerS: [7.3, 7.3, 5.2],
  pid: {
    roll: [0.038, 0.13, 0.0005],
    pitch: [0.038, 0.13, 0.0005],
    yaw: [0.045, 0.11, 0],
  },
  gyroFilterHz: 45,
  alignment: [0, 0, 0, 1],
  propsOut: false,
  failsafe: 'disarm',
  waypoints: [],
  releaseChannel: null,
};
