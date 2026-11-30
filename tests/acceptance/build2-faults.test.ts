import { describe, expect, test } from 'vitest';
import type { FcSettings, PhysicalConfig, SimState } from '../../src/contracts';
import { build, releaseChannel } from '../../src/data/build2';
import { options, positions, yaw90 } from './build1-fixtures';
import { altitude, attitude, makeHoverPilot, mean, neutralRc, startFlight, stepsFor, totalThrust, uniformMotors } from './build1-flight';
import { alterWires, apply, assemble, changeMount, faultConfig, modules, placement } from './build2-fixtures';
import type { AssemblyFault } from './build2-fixtures';

const trim = build.reference.hoverThrottle.nominal.value;
const remove = (partId: string): AssemblyFault => (rules, state) => apply(rules, state, { type: 'remove', partId });
const fit = (partId: string, changes: Parameters<typeof changeMount>[3]): AssemblyFault =>
  (rules, state) => changeMount(rules, state, partId, changes);
const swappedProps = (pairs: readonly (readonly [string, string])[]): AssemblyFault => (rules, state) => {
  let next = state;
  for (const [a, b] of pairs) {
    const first = `prop-${a}`;
    const second = `prop-${b}`;
    next = remove(first)(rules, next);
    next = remove(second)(rules, next);
    next = apply(rules, next, { type: 'place', placement: { ...placement(first), partId: second } });
    next = apply(rules, next, { type: 'place', placement: { ...placement(second), partId: first } });
  }
  return next;
};
const rotatedFc = fit('fc', { poseBody: { ...placement('fc').poseBody, orientation: yaw90 } });
const nominal = () => modules.rules.toPhysicalConfig(assemble(modules.rules));

function takeoff(config: PhysicalConfig, overrides: Partial<FcSettings> = {}) {
  const flight = startFlight(modules, config, overrides);
  expect(flight.arm()?.output.armed).toBe(true);
  const pilot = makeHoverPilot(flight, trim);
  return Array.from({ length: stepsFor(2) }, (_, i) => pilot(1.25, {}, { externalTorqueBodyNm: [i < stepsFor(0.14) ? 0.032 : 0, 0, 0] }).state);
}

function controlled(states: readonly SimState[]) {
  expect(states.some(({ crashed }) => crashed)).toBe(false);
  expect(Math.max(...states.map((state) => attitude(state).tilt))).toBeLessThan(35);
  expect(Math.max(...states.map(({ angularVelocityBodyRadPerS }) => Math.abs(angularVelocityBodyRadPerS[2])))).toBeLessThan(2.5);
  const last = states.at(-1);
  if (!last) throw new Error('No samples during takeoff.');
  expect(altitude(last)).toBeGreaterThan(0.6);
}

describe('Build 2 common flight faults', () => {
  const flips: { label: string; fault: AssemblyFault; divergence?: true }[] = [
    { label: 'wrong-handed right props', fault: swappedProps([['fr', 'rr']]) },
    { label: 'one reversed motor', fault: (rules, state) => apply(rules, state, { type: 'set-motor-direction', position: 'FR', spin: 'cw' }) },
    { label: 'crossed ESC outputs', fault: (rules, state) => alterWires(rules, state, ['fc-m1-esc-m1', 'fc-m2-esc-m2'], true), divergence: true },
    { label: 'rotated FC with default alignment', fault: rotatedFc },
  ];
  test.each(flips)('$label loses attitude within 2 s', ({ fault, divergence }) => {
    const states = takeoff(faultConfig(fault));
    expect(states.some((state) => attitude(state).tilt > 90 ||
      (divergence === true && attitude(state).tilt >= 60 && Math.hypot(...state.angularVelocityBodyRadPerS) >= 4))).toBe(true);
  });

  test('mirrored props and motors spin with default mixing and fly with matched mixing', () => {
    const config = faultConfig((rules, state) => {
      let next = swappedProps([['fr', 'rr'], ['fl', 'rl']])(rules, state);
      for (const position of positions) {
        const spin = build.motorDirections[position] === 'cw' ? 'ccw' : 'cw';
        next = apply(rules, next, { type: 'set-motor-direction', position, spin });
      }
      return next;
    });
    const wrong = takeoff(config, { propsOut: false });
    const yaw = wrong.map(({ angularVelocityBodyRadPerS }) => angularVelocityBodyRadPerS[2]);
    expect(Math.abs(yaw.reduce((sum, rate) => sum + rate * options.fixedStepS, 0))).toBeGreaterThan(Math.PI);
    expect(Math.max(...yaw.map(Math.abs))).toBeGreaterThan(3);
    controlled(takeoff(config, { propsOut: true }));
  });

  test('matching sensor alignment recovers flight with a rotated FC', () => {
    controlled(takeoff(faultConfig(rotatedFc), { alignment: yaw90 }));
  });

  test.each(['motor-fr', 'prop-fr'])('missing %s cannot hold attitude', (part) => {
    expect(takeoff(faultConfig(remove(part))).some((state) => attitude(state).tilt > 35 || state.crashed)).toBe(true);
  });

  const receiverFaults: { label: string; fault: AssemblyFault }[] = [
    { label: 'missing RP1', fault: remove('receiver') },
    { label: 'unpowered RP1', fault: (rules, state) => alterWires(rules, state, ['fc-rx-5v-receiver-5v']) },
    { label: 'uncrossed UART', fault: (rules, state) => {
      let next = alterWires(rules, state, ['fc-t2-receiver-rx', 'receiver-tx-fc-r2']);
      for (const [fc, rx] of [['t2', 'tx'], ['r2', 'rx']] as const) {
        next = apply(rules, next, { type: 'connect', connection: { from: { partId: 'fc', portId: fc }, to: { partId: 'receiver', portId: rx } } });
      }
      return next;
    } },
  ];
  test.each(receiverFaults)('$label refuses arming even if ER4 remains present', ({ fault }) => {
    const flight = startFlight(modules, faultConfig(fault));
    expect(flight.arm()?.output).toMatchObject({ armed: false, armingIssues: expect.arrayContaining(['no-receiver']) });
  });

  test('high throttle and a 35° tilt each give their arming reason', () => {
    const flight = startFlight(modules, nominal());
    flight.advance(0.3, neutralRc);
    expect(flight.advance(0.3, { arm: true, throttle: 0.5 }).at(-1)?.output).toMatchObject({ armed: false, armingIssues: expect.arrayContaining(['throttle-high']) });
    const controller = modules.createController('build2', options.fixedStepS);
    const sensed = flight.plant.readSensors();
    const roll = 35 * Math.PI / 180;
    const tilted = { ...sensed, accelMPerS2: [0, -9.80665 * Math.sin(roll), -9.80665 * Math.cos(roll)] as const,
      gyroRadPerS: [0, 0, 0] as const, receiver: neutralRc };
    for (let i = 0; i < stepsFor(1); i++) controller.step({ ...tilted, timeS: i * options.fixedStepS }, modules.defaults);
    expect(controller.step({ ...tilted, timeS: 1, receiver: { ...neutralRc, arm: true } }, modules.defaults)).toMatchObject({
      armed: false, armingIssues: expect.arrayContaining(['not-level']),
    });
  });

  const vibrationFaults: { label: string; fault: AssemblyFault }[] = [
    { label: 'hard FC mount', fault: fit('fc', { attachment: 'hard' }) },
    { label: 'loose FC mount', fault: fit('fc', { attachment: 'loose' }) },
    { label: 'loose prop', fault: fit('prop-fr', { attachment: 'loose' }) },
  ];
  test.each(vibrationFaults)('$label oscillates relative to the normal mount', ({ fault }) => {
    function measure(config: PhysicalConfig) {
      const flight = startFlight(modules, config);
      expect(flight.arm()?.output.armed).toBe(true);
      const pilot = makeHoverPilot(flight, trim);
      const samples = Array.from({ length: stepsFor(3) }, () => pilot(1.25).state).slice(stepsFor(1));
      expect(Math.max(...samples.map(altitude))).toBeGreaterThan(0.4);
      const crossings = ([0, 1] as const).map((axis) => {
        const signs = samples.map(({ angularVelocityBodyRadPerS }) => angularVelocityBodyRadPerS[axis])
          .filter((rate) => Math.abs(rate) >= 0.06).map(Math.sign);
        return signs.slice(1).filter((sign, i) => sign !== signs[i]).length;
      });
      return { crossings: Math.max(...crossings), rms: Math.sqrt(mean(samples.map(({ angularVelocityBodyRadPerS: [x, y] }) => x * x + y * y))) };
    }
    const baseline = measure(nominal());
    const faulty = measure(faultConfig(fault));
    expect(faulty.rms).toBeGreaterThan(Math.max(0.20, 2 * baseline.rms));
    expect(faulty.crossings).toBeGreaterThanOrEqual(6);
  });

  test('a pack mounted 40 mm aft shifts CG and causes excess drift or saturation', () => {
    const normal = nominal();
    const base = placement('battery').poseBody;
    const [x, y, z] = base.positionM;
    // The pack is a smaller share of Build 2's loaded mass, so the fixture moves it farther.
    const faulty = faultConfig(fit('battery', { poseBody: { ...base, positionM: [x - 0.040, y, z] } }));
    expect(faulty.mass.attached.centerOfMassBodyM[0]).toBeLessThan(normal.mass.attached.centerOfMassBodyM[0] - 0.012);
    function measure(config: PhysicalConfig) {
      const flight = startFlight(modules, config);
      expect(flight.arm()?.output.armed).toBe(true);
      const pilot = makeHoverPilot(flight, trim);
      const samples = Array.from({ length: stepsFor(4) }, () => pilot(1.25));
      const distance = Math.max(...samples.map(({ state: { poseWorld: { positionM: [north, east] } } }) => Math.hypot(north, east)));
      const saturated = samples.filter(({ state, output }) => altitude(state) > 0.25 &&
        Object.values(output.actuators.motors).some((motor) => motor >= 0.97 || motor <= 0.03)).length;
      return { distance, saturated };
    }
    const baseline = measure(normal);
    const shifted = measure(faulty);
    expect(shifted.distance > baseline.distance + 0.75 || shifted.saturated - baseline.saturated >= stepsFor(0.2)).toBe(true);
  });

  test('reversed polarity causes power damage and prevents arming, thrust and release', () => {
    const config = faultConfig((rules, state) => alterWires(rules, state, ['battery-xt60-positive-esc-vbat', 'battery-xt60-negative-esc-gnd'], true));
    expect(config.battery?.polarity).toBe('reversed');
    const flight = startFlight(modules, config);
    expect(flight.arm()?.output.armed).toBe(false);
    const rc = { ...neutralRc, arm: true, channels: Array.from({ length: releaseChannel }, (_, i) => Number(i === releaseChannel - 1)) };
    flight.plant.step({ rc, actuators: uniformMotors(1) });
    expect(flight.plant.readState()).toMatchObject({ damage: ['power-system'], payload: { released: false, servoTravel: 0 } });
    expect(totalThrust(flight.plant.readState())).toBe(0);
  });
});

describe('Build 2 flight controls', () => {
  test('Angle responds to roll, pitch, yaw and throttle, then recovers from a disturbance', () => {
    const flight = startFlight(modules, nominal());
    expect(flight.arm()?.output.armed).toBe(true);
    const pilot = makeHoverPilot(flight, trim);
    for (let i = 0; i < stepsFor(8); i++) pilot(1.25);
    let state = flight.plant.readState();
    expect(altitude(state)).toBeGreaterThan(0.9);
    expect(altitude(state)).toBeLessThan(1.6);
    expect(Math.abs(state.velocityWorldMPerS[2])).toBeLessThan(0.25);
    expect(attitude(state).tilt).toBeLessThan(12);
    for (const axis of ['roll', 'pitch', 'yaw'] as const) {
      const before = attitude(flight.plant.readState())[axis];
      for (let i = 0; i < stepsFor(0.45); i++) pilot(1.25, { [axis]: 0.38 });
      const after = attitude(flight.plant.readState())[axis];
      expect(Math.abs((after - before + 540) % 360 - 180), axis).toBeGreaterThan(5);
      for (let i = 0; i < stepsFor(0.6); i++) pilot(1.25);
    }
    for (let i = 0; i < stepsFor(1.6); i++) pilot(1.9);
    expect(altitude(flight.plant.readState())).toBeGreaterThan(1.55);
    // A stronger pulse excites Build 2's heavier frame while keeping the same recovery criteria.
    const rates = Array.from({ length: stepsFor(0.18) }, () => Math.abs(pilot(1.9, {}, { externalTorqueBodyNm: [0.050, 0, 0] }).state.angularVelocityBodyRadPerS[0]));
    const peak = Math.max(...rates);
    expect(peak).toBeGreaterThan(0.25);
    for (let i = 0; i < stepsFor(2); i++) pilot(1.9);
    state = flight.plant.readState();
    expect(attitude(state).tilt).toBeLessThan(12);
    expect(Math.abs(state.angularVelocityBodyRadPerS[0])).toBeLessThan(peak / 2);
  });

  test('Acro responds to a rate command and failsafe disarms the motors and prevents release', () => {
    const flight = startFlight(modules, nominal(), { mode: 'acro' });
    expect(flight.arm()?.output).toMatchObject({ mode: 'acro', armed: true });
    const pilot = makeHoverPilot(flight, trim);
    for (let i = 0; i < stepsFor(1.4); i++) pilot(1.25);
    const rates = Array.from({ length: stepsFor(0.12) }, () => Math.abs(pilot(1.25, { roll: 0.42 }).state.angularVelocityBodyRadPerS[0]));
    expect(Math.max(...rates)).toBeGreaterThan(0.25);
    const channels = Array.from({ length: releaseChannel }, (_, i) => Number(i === releaseChannel - 1));
    const afterLoss = flight.advance(1, { arm: true, throttle: 0.27, signalPresent: false, channels }).at(-1);
    expect(afterLoss?.output).toMatchObject({ failsafeActive: true, armed: false, actuators: uniformMotors(0) });
    expect(afterLoss?.state.payload).toMatchObject({ released: false, servoTravel: 0 });
  });
});
