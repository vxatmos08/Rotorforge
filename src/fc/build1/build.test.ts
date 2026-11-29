import { describe, expect, test } from 'vitest';
import type { FcSettings, RcFrame, SensorFrame, Vec3 } from '../../contracts';
import { createFlightController } from '../index';
import { defaultFcSettings } from './index';

const readyRc: RcFrame = {
  roll: 0, pitch: 0, yaw: 0, throttle: 0, channels: [], signalPresent: true, safetyOff: true, arm: false,
};
const level: SensorFrame = {
  timeS: 0, gyroRadPerS: [0, 0, 0], accelMPerS2: [0, 0, -9.80665],
  baroAltitudeM: null, gps: null, magnetometerT: null, camera: null, batteryVoltageV: 23, receiver: readyRc,
};
const stopped = { 1: 0, 2: 0, 3: 0, 4: 0 };

function bench(overrides: Partial<FcSettings> = {}) {
  const controller = createFlightController('build1', 0.005);
  const settings = { ...defaultFcSettings, ...overrides };
  const step = (receiver: Partial<RcFrame> = {}, sensors: Partial<SensorFrame> = {}) =>
    controller.step({ ...level, receiver: { ...readyRc, ...receiver }, ...sensors }, settings);
  const arm = () => {
    step();
    return step({ arm: true });
  };
  return { step, arm };
}

describe('Build 1 flight controller', () => {
  test('blocks arming for throttle, safety, missing receiver or sensors, low voltage and bad attitude', () => {
    const blocked = [
      [{ throttle: 0.5 }, {}, 'throttle-high'],
      [{ safetyOff: false }, {}, 'safety-on'],
      [{}, { receiver: null }, 'no-receiver'],
      [{}, { gyroRadPerS: null }, 'sensor-unavailable'],
      [{}, { batteryVoltageV: 17 }, 'low-battery'],
      [{}, { accelMPerS2: [0, -9.80665, 0] }, 'not-level'],
    ] as const;
    for (const [receiver, sensors, issue] of blocked) {
      const { step } = bench();
      step({}, sensors);
      const output = step({ ...receiver, arm: true }, sensors);
      expect(output.armed).toBe(false);
      expect(output.armingIssues).toContain(issue);
      expect(output.actuators.motors).toEqual(stopped);
    }
  });

  test('requires the pilot to lower the arm switch after failsafe or a refused arm', () => {
    const { arm, step } = bench();
    expect(step({ arm: true }).armed).toBe(false);
    expect(arm().armed).toBe(true);
    const lost = step({ arm: true, signalPresent: false });
    expect(lost).toMatchObject({ armed: false, failsafeActive: true, actuators: { motors: stopped } });
    expect(step({ arm: true }).armed).toBe(false);
    expect(arm()).toMatchObject({ armed: true, failsafeActive: false });
    expect(step().actuators.motors).toEqual(stopped);
    expect(step({ arm: true, throttle: 0.6 }).armed).toBe(false);
    expect(step({ arm: true }).armed).toBe(false);
    expect(arm().armed).toBe(true);
  });

  test('maps independent FRD roll, pitch and yaw commands to numbered Quad X outputs', () => {
    function motors(axis: 'roll' | 'pitch' | 'yaw', propsOut = false) {
      const { arm, step } = bench({ mode: 'acro', propsOut });
      expect(arm().armed).toBe(true);
      return step({ arm: true, throttle: 0.4, [axis]: 0.4 }).actuators.motors;
    }
    const roll = motors('roll');
    expect(roll[1]).toBeCloseTo(roll[2]);
    expect(roll[3]).toBeCloseTo(roll[4]);
    expect(roll[1]).toBeLessThan(roll[3]);
    const pitch = motors('pitch');
    expect(pitch[1]).toBeCloseTo(pitch[3]);
    expect(pitch[2]).toBeCloseTo(pitch[4]);
    expect(pitch[1]).toBeLessThan(pitch[2]);
    const yawIn = motors('yaw');
    const yawOut = motors('yaw', true);
    expect(yawIn[1]).toBeLessThan(yawIn[2]);
    expect(yawIn[1]).toBeCloseTo(yawOut[2]);
    expect(yawIn[1]).toBeCloseTo(yawIn[4]);
    expect(yawIn[2]).toBeCloseTo(yawIn[3]);
  });

  test('transforms sensor axes before filtering and control', () => {
    const nominal = bench({ mode: 'acro' });
    const rotated = bench({ mode: 'acro', alignment: [0, 0, Math.SQRT1_2, Math.SQRT1_2] });
    nominal.arm();
    rotated.arm();
    const rc = { arm: true, throttle: 0.4 };
    const measurement: Vec3 = [1.2, 0.3, -0.1];
    const mounted = rotated.step(rc, { gyroRadPerS: [measurement[1], -measurement[0], measurement[2]] });
    const standard = nominal.step(rc, { gyroRadPerS: measurement });
    expect(Object.values(mounted.actuators.motors)).toEqual(
      Object.values(standard.actuators.motors).map((command) => expect.closeTo(command, 10)),
    );
  });

  test('Angle mode holds level after rotation stops, while Acro damps body rate', () => {
    const angle = bench();
    const acro = bench({ mode: 'acro' });
    for (const controller of [angle, acro]) {
      controller.arm();
      for (let i = 0; i < 20; i += 1) {
        controller.step({ arm: true, throttle: 0.4 }, { gyroRadPerS: [1.5, 0, 0] });
      }
      for (let i = 0; i < 60; i += 1) {
        controller.step({ arm: true, throttle: 0.4 });
      }
    }
    const rc = { arm: true, throttle: 0.4 };
    const angleMotors = angle.step(rc).actuators.motors;
    const acroMotors = acro.step(rc).actuators.motors;
    expect(angleMotors[1] - angleMotors[3]).toBeGreaterThan(acroMotors[1] - acroMotors[3]);
  });

  test('preserves bounded motor commands under a saturated combined maneuver', () => {
    const { arm, step } = bench({ mode: 'acro' });
    arm();
    const output = step({ arm: true, throttle: 0.95, roll: 1, pitch: 1, yaw: 1 });
    const motors = Object.values(output.actuators.motors);
    expect(Math.min(...motors)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...motors)).toBeLessThanOrEqual(1);
    expect(Math.max(...motors) - Math.min(...motors)).toBeGreaterThan(0.1);
  });
});
