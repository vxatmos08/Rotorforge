import type { PhysicalConfig, RcFrame, SensorFrame, SimState, Vec3 } from '../contracts';
import { add, cross, gravity, rotate, scale, subtract, unrotate } from './math';

function randomStream(seed: number) {
  let state = seed >>> 0;
  return () => {
    // Mulberry32, with unsigned 32-bit arithmetic for identical results across runs.
    state = (state + 0x6D2B79F5) >>> 0;
    let word = Math.imul(state ^ (state >>> 15), state | 1);
    word ^= word + Math.imul(word ^ (word >>> 7), word | 61);
    return ((word ^ (word >>> 14)) >>> 0) / 0x100000000;
  };
}

export function createSensors(config: PhysicalConfig, seed: number) {
  const rand = randomStream(seed);
  const phase = rand() * 2 * Math.PI;
  const noise = (amplitude: number) => (2 * rand() - 1) * amplitude;
  const noiseVector = (amplitude: number): Vec3 => [noise(amplitude), noise(amplitude), noise(amplitude)];

  return function sample(
    state: SimState, centerAccelerationWorld: Vec3, angularAccelerationBody: Vec3, rc: RcFrame | null,
  ): SensorFrame {
    const { orientation, positionM } = state.poseWorld;
    const rate = state.angularVelocityBodyRadPerS;
    const busPowered = state.battery.voltageV > 0;
    const fc = config.flightController;
    const mast = config.gpsCompass;
    let gyroRadPerS = null;
    let accelMPerS2 = null;
    let baroAltitudeM = null;
    let magnetometerT = null;
    let gps = null;

    if (busPowered && fc?.powered) {
      const offset = subtract(fc.poseBody.positionM, state.mass.centerOfMassBodyM);
      const bodySpecificForce = unrotate(orientation, subtract(centerAccelerationWorld, [0, 0, gravity]));
      const leverAcceleration = add(cross(angularAccelerationBody, offset), cross(rate, cross(rate, offset)));
      const specificForce = unrotate(fc.poseBody.orientation, add(bodySpecificForce, leverAcceleration));

      // ESTIMATED: shaft loading excites low-frequency mount resonances. Soft grommets isolate
      // the IMU; hard and slack mounts couple more motion into its local axes.
      const { FR, FL, RR, RL } = state.motorRpm;
      const excitation = Math.min(1.8, (FR + FL + RR + RL) / (4 * 10_500));
      const mounting = { normal: 0.009, hard: 0.78, loose: 1.1 }[fc.attachment];
      const frequencyHz = { normal: 14, hard: 9, loose: 6 }[fc.attachment];
      const angle = 2 * Math.PI * frequencyHz * state.timeS + phase;
      const vibration = scale([Math.sin(angle), 0.68 * Math.cos(angle), 0.20 * Math.sin(2 * angle)], excitation * mounting);
      gyroRadPerS = add(add(unrotate(fc.poseBody.orientation, rate), vibration), noiseVector(0.004));
      accelMPerS2 = add(add(specificForce, scale(vibration, 0.6)), noiseVector(0.045));
      baroAltitudeM = -add(positionM, rotate(orientation, fc.poseBody.positionM))[2] + noise(0.025);
    }

    if (busPowered && mast?.powered && mast.signalConnected) {
      // ESTIMATED: representative magnetic field (NED teslas), position/velocity noise and mast play.
      const mastField = unrotate(mast.poseBody.orientation, unrotate(orientation, [23e-6, 3e-6, 40e-6]));
      const flex = mast.attachment === 'loose' ? 0.25 * Math.sin(9 * state.timeS + phase) : 0;
      magnetometerT = add(rotate([0, 0, Math.sin(flex / 2), Math.cos(flex / 2)], mastField), noiseVector(0.5e-6));
      gps = {
        positionWorldM: add(add(positionM, rotate(orientation, mast.poseBody.positionM)), noiseVector(0.20)),
        velocityWorldMPerS: add(add(state.velocityWorldMPerS, rotate(orientation, cross(rate, mast.poseBody.positionM))), noiseVector(0.05)),
      };
    }

    if (!busPowered || !config.receiver?.powered || !config.receiver.signalConnected) rc = null;
    return { timeS: state.timeS, gyroRadPerS, accelMPerS2, baroAltitudeM, magnetometerT, gps,
      receiver: rc, batteryVoltageV: state.battery.voltageV, camera: null };
  };
}
