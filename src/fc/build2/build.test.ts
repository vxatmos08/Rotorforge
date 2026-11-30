import { describe, expect, test } from 'vitest';
import { apply } from '../../../tests/acceptance/build1-fixtures';
import { assemble, changeMount, placement, stepAction } from '../../../tests/acceptance/build2-fixtures';
import type { FcSettings, RcFrame, SimOptions, SimState, Vec3 } from '../../contracts';
import { build, releaseChannel } from '../../data/build2';
import { createPlant } from '../../physics';
import { rules } from '../../rules/build2';
import { createFlightController } from '../index';
import { defaultFcSettings } from './index';

const options: SimOptions = { seed: 827, fixedStepS: 0.005, windWorldMPerS: [0, 0, 0] };
const idle: RcFrame = { roll: 0, pitch: 0, yaw: 0, throttle: 0, channels: [], signalPresent: true, arm: false, safetyOff: true };
const stopped = { 1: 0, 2: 0, 3: 0, 4: 0 };
const yaw90 = [0, 0, Math.SQRT1_2, Math.SQRT1_2] as const;
const steps = (seconds: number) => Math.round(seconds / options.fixedStepS);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const altitude = (state: SimState) => -state.poseWorld.positionM[2];

function tiltDegrees(state: SimState): number {
  const [x, y] = state.poseWorld.orientation;
  return Math.acos(clamp(1 - 2 * (x * x + y * y), -1, 1)) * 180 / Math.PI;
}

function flight(state = assemble(rules, { power: false }), overrides: Partial<FcSettings> = {}) {
  const powered = apply(rules, state, { type: 'power', enabled: true });
  const plant = createPlant(rules.toPhysicalConfig(powered), options);
  const controller = createFlightController('build2', options.fixedStepS);
  const settings = { ...defaultFcSettings, ...overrides };
  function step(controls: Partial<RcFrame> = {}, externalTorqueBodyNm?: Vec3) {
    const rc: RcFrame = { ...idle, ...controls };
    const output = controller.step(plant.readSensors(), settings);
    plant.step({ rc, actuators: output.actuators, ...(externalTorqueBodyNm && { externalTorqueBodyNm }) });
    return output;
  }

  for (let tick = 0; tick < steps(0.3); tick += 1) step();
  for (let tick = 0; tick < steps(0.3); tick += 1) step({ arm: true });
  expect(step({ arm: true }).armed).toBe(true);

  // This test pilot uses state for repeatable stick inputs. Only sensors reach the FC.
  let trim = build.reference.hoverThrottle.nominal.value;
  function pilot(seconds: number, height: number, controls: Partial<RcFrame> = {}, disturbance?: Vec3) {
    const states: SimState[] = [];
    for (let tick = 0; tick < steps(seconds); tick += 1) {
      const current = plant.readState();
      const error = height - altitude(current);
      trim = clamp(trim + 0.075 * error * options.fixedStepS, 0.08, 0.65);
      const throttle = clamp(trim + 0.18 * error + 0.15 * current.velocityWorldMPerS[2], 0.02, 0.8);
      const output = step({ arm: true, throttle, ...controls }, tick < steps(0.14) ? disturbance : undefined);
      expect(output.armed).toBe(true);
      states.push(plant.readState());
    }
    return states;
  }

  return { plant, step, pilot };
}

function expectControlled(states: readonly SimState[]) {
  expect(states.some(({ crashed }) => crashed)).toBe(false);
  expect(Math.max(...states.map(tiltDegrees))).toBeLessThan(35);
  expect(Math.max(...states.map(({ angularVelocityBodyRadPerS }) => Math.abs(angularVelocityBodyRadPerS[2])))).toBeLessThan(2.5);
  expect(altitude(states[states.length - 1]!)).toBeGreaterThan(0.6);
}

describe('Build 2 flight controller', () => {
  test('takes off loaded, recovers after a direct CH7 drop and lands', () => {
    const { plant, pilot, step } = flight();
    expect(defaultFcSettings.releaseChannel).toBe(releaseChannel);
    expectControlled(pilot(8, 1.25));
    const hover = plant.readState();
    expect(altitude(hover)).toBeGreaterThan(0.9);
    expect(altitude(hover)).toBeLessThan(1.6);
    expect(Math.abs(hover.velocityWorldMPerS[2])).toBeLessThan(0.25);
    expect(tiltDegrees(hover)).toBeLessThan(12);

    const channels = Array.from({ length: releaseChannel }, (_, index) => Number(index === releaseChannel - 1));
    expectControlled(pilot(0.25, 1.25, { channels }));
    const released = plant.readState();
    expect(released.payload.released).toBe(true);
    expect(hover.mass.massKg - released.mass.massKg).toBeCloseTo(0.1, 5);
    expectControlled(pilot(2, 1.25, {}, [0.032, 0, 0]));
    expect(tiltDegrees(plant.readState())).toBeLessThan(12);
    expect(plant.readState().payload.groundPositionWorldM?.[2]).toBe(0);

    pilot(7, -0.1);
    expect(plant.readState()).toMatchObject({ grounded: true, crashed: false });
    step();
    expect(step()).toMatchObject({ armed: false, actuators: { motors: stopped, servoChannels: {} } });
  });

  test('flies with a corrected FC mounting alignment', () => {
    const nominal = assemble(rules, { mode: 'free', power: false });
    let rotated = changeMount(rules, nominal, 'fc', { poseBody: { ...placement('fc').poseBody, orientation: yaw90 } });
    rotated = apply(rules, rotated, stepAction('bind-receiver'));
    expect(Math.max(...flight(rotated).pilot(2, 1.25, {}, [0.032, 0, 0]).map(tiltDegrees))).toBeGreaterThan(90);
    expectControlled(flight(rotated, { alignment: yaw90 }).pilot(2, 1.25, {}, [0.032, 0, 0]));
  });

  test('flies when the yaw mixer matches mirrored motors and props', () => {
    const nominal = assemble(rules, { mode: 'free', power: false });
    const props = nominal.placements.filter(({ partId }) => partId.startsWith('prop-'));
    const mirrors = { FR: 'RR', FL: 'RL', RR: 'FR', RL: 'FL' } as const;
    let mirrored = props.reduce((state, { partId }) => apply(rules, state, { type: 'remove', partId }), nominal);
    for (const position of ['FR', 'FL', 'RR', 'RL'] as const) {
      const prop = placement(`prop-${position.toLowerCase()}`);
      const opposite = mirrors[position].toLowerCase();
      mirrored = apply(rules, mirrored, { type: 'place', placement: { ...prop, partId: `prop-${opposite}` } });
      const spin = build.motorDirections[position] === 'cw' ? 'ccw' : 'cw';
      mirrored = apply(rules, mirrored, { type: 'set-motor-direction', position, spin });
    }
    const wrongYawRates = flight(mirrored).pilot(2, 1.25, {}, [0.032, 0, 0]).map(({ angularVelocityBodyRadPerS }) => angularVelocityBodyRadPerS[2]);
    expect(Math.abs(wrongYawRates.reduce((total, rate) => total + rate * options.fixedStepS, 0))).toBeGreaterThan(Math.PI);
    expect(Math.max(...wrongYawRates.map(Math.abs))).toBeGreaterThan(3);
    expectControlled(flight(mirrored, { propsOut: true }).pilot(2, 1.25, {}, [0.032, 0, 0]));
  });

  test('responds in Acro and disarms on loss of the flight receiver', () => {
    const { pilot, step } = flight(assemble(rules, { power: false }), { mode: 'acro' });
    pilot(1.25, 1.25);
    const rates = pilot(0.12, 1.25, { roll: 0.42 }).map(({ angularVelocityBodyRadPerS }) => angularVelocityBodyRadPerS[0]);
    expect(Math.max(...rates.map(Math.abs))).toBeGreaterThan(0.25);
    step({ arm: true, throttle: 0.3, signalPresent: false });
    expect(step({ arm: true, throttle: 0.3, signalPresent: false })).toMatchObject({
      mode: 'acro', armed: false, failsafeActive: true, actuators: { motors: stopped, servoChannels: {} },
    });
  });
});
