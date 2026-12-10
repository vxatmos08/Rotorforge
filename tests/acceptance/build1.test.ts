import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { AssemblyAction, AssemblyIssueCode, AssemblyRules, AssemblyState, PhysicalConfig, SimState } from '../../src/contracts';
import { build } from '../../src/data/build1';
import { reference } from '../../src/data/build1/reference';
import {
  apply, assemble, assemblyOrder, changeMount, faultConfig, loadFlight, loadPlant, loadRules, options, placement,
  positions, stepAction, swapProps, wire, yaw90,
} from './build1-fixtures';
import type { AssemblyFault } from './build1-fixtures';
import {
  altitude, attitude, averageMotorCommand, holdEndurance, hoverSamples, makeHoverPilot, mean, neutralRc, startFlight,
  staticBench, stepsFor, totalThrust, uniformMotors,
} from './build1-flight';

type FlightModules = Awaited<ReturnType<typeof loadFlight>>;

function withCharge(config: PhysicalConfig, initialChargeFraction: number): PhysicalConfig {
  if (!config.battery) throw new Error('Build 1 fixture requires a battery');
  return { ...config, battery: { ...config.battery, initialChargeFraction } };
}

function remove(id: string): AssemblyFault {
  return (rules, state) => apply(rules, state, { type: 'remove', partId: id });
}

function fit(id: string, changes: Parameters<typeof changeMount>[3]): AssemblyFault {
  return (rules, state) => changeMount(rules, state, id, changes);
}

function alterWires(rules: AssemblyRules, initial: AssemblyState, ids: readonly string[], exchange: boolean): AssemblyState {
  const connections = ids.map(wire);
  let state = initial;
  for (const connection of connections) state = apply(rules, state, { type: 'disconnect', connection });
  if (exchange) {
    for (const [index, connection] of connections.entries()) {
      const next = connections[(index + 1) % connections.length];
      if (!next) throw new Error('No alternate wire endpoint');
      state = apply(rules, state, { type: 'connect', connection: { from: connection.from, to: next.to } });
    }
  }
  return state;
}

const reversedPower: AssemblyFault = (rules, state) => alterWires(rules, state,
  ['battery-xt60-positive-esc-vbat', 'battery-xt60-negative-esc-gnd'], true);
const reversedOne: AssemblyFault = (rules, state) => apply(rules, state, { type: 'set-motor-direction', position: 'FR', spin: 'cw' });
const mirrored: AssemblyFault = (rules, state) => {
  let next = swapProps(rules, state, [['FR', 'RR'], ['FL', 'RL']]);
  for (const position of positions) {
    const spin = build.motorDirections[position] === 'cw' ? 'ccw' : 'cw';
    next = apply(rules, next, { type: 'set-motor-direction', position, spin });
  }
  return next;
};
const rotatedFc = fit('fc', { poseBody: { ...placement('fc').poseBody, orientation: yaw90 } });

describe('Build 1 assembly', () => {
  test('assembles and wires the complete aircraft in two distinct legal orders', async () => {
    const rules = await loadRules();
    expect(assemblyOrder(false).map(({ id }) => id)).not.toEqual(assemblyOrder(true).map(({ id }) => id));
    for (const preferLast of [false, true]) {
      const state = assemble(rules, 'guided', preferLast);
      expect(state.powered).toBe(true);
      expect(state.placements.map(({ partId }) => partId).sort()).toEqual(build.mounts.map(({ id }) => id).sort());
      expect(state.connections).toHaveLength(build.expectedConnections.length);
      expect(state.connections).toEqual(expect.arrayContaining([...build.expectedConnections]));
      const config = rules.toPhysicalConfig(state);
      for (const [output, position] of Object.entries(build.motorOrder)) {
        expect(config.rotors[position].wiredOutput).toBe(Number(output));
        expect(config.rotors[position].spin).toBe(build.motorDirections[position]);
      }
    }
  });

  const rejections: readonly { label: string; setup: readonly string[]; action: () => AssemblyAction; code: AssemblyIssueCode }[] = [
    { label: 'motor before frame', setup: [], action: () => stepAction('place-motor-fr'), code: 'wrong-order' },
    { label: 'sideways FC', setup: ['place-frame', 'place-esc'], action: () => ({
      type: 'place', placement: { ...placement('fc'), poseBody: { ...placement('fc').poseBody, orientation: yaw90 } },
    }), code: 'wrong-orientation' },
    { label: 'wire to unmounted receiver', setup: ['place-frame', 'place-esc', 'place-fc', 'place-wiring'],
      action: () => stepAction('wire-fc-t2-receiver-rx'), code: 'missing-part' },
    { label: 'TX to TX', setup: ['place-frame', 'place-esc', 'place-fc', 'place-receiver', 'place-wiring'], action: () => ({
      type: 'connect', connection: { from: { partId: 'fc', portId: 't2' }, to: { partId: 'receiver', portId: 'tx' } },
    }), code: 'wrong-wire' },
    { label: 'positive battery lead to ground', setup: ['place-frame', 'place-esc', 'place-battery', 'place-wiring'], action: () => ({
      type: 'connect', connection: { from: { partId: 'battery', portId: 'xt60-positive' }, to: { partId: 'esc', portId: 'gnd' } },
    }), code: 'wrong-polarity' },
  ];

  test.each(rejections)('guided mode refuses $label', async ({ setup, action, code }) => {
    const rules = await loadRules();
    const initial = setup.reduce((state, id) => apply(rules, state, stepAction(id)), rules.createAssembly('guided'));
    const result = rules.applyAction(initial, action());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues).toContainEqual(expect.objectContaining({ code, severity: 'error' }));
  });

  test.each([4, 7])('rejects a %iS charging setting for the 6S pack', async (cells) => {
    const rules = await loadRules();
    const ready = assemble(rules, 'guided', false, false);
    const result = rules.applyAction(ready, { type: 'charge', cells, currentA: 1.3 });
    expect(result).toMatchObject({ ok: false, issues: expect.arrayContaining([expect.objectContaining({ code: 'invalid-bench-setting' })]) });
  });

  test('rejects a charge current above the Build 1 bench setting', async () => {
    const rules = await loadRules();
    const ready = assemble(rules, 'guided', false, false);
    const result = rules.applyAction(ready, { type: 'charge', cells: 6, currentA: 10 });
    expect(result).toMatchObject({ ok: false, issues: expect.arrayContaining([expect.objectContaining({ code: 'invalid-bench-setting' })]) });
  });
});

describe('Build 1 performance references', () => {
  function inBand(metric: keyof typeof reference, value: number) {
    const band = reference[metric];
    expect(value, band.condition).toBeGreaterThanOrEqual(band.min);
    expect(value, band.condition).toBeLessThanOrEqual(band.max);
  }

  test('one-pack mass and settled static full-throttle thrust and current match the frozen bands', async () => {
    const [rules, createPlant] = await Promise.all([loadRules(), loadPlant()]);
    const config = rules.toPhysicalConfig(assemble(rules));
    inBand('weight', config.mass.attached.massKg);
    const samples = staticBench(createPlant, config);
    inBand('thrust', mean(samples.map(totalThrust)));
    inBand('fullThrottleCurrent', mean(samples.map(({ battery }) => battery.currentA)));
    expect(Math.max(...samples.map(({ velocityWorldMPerS }) => Math.hypot(...velocityWorldMPerS)))).toBeLessThan(0.15);
    expect(Math.max(...samples.map((state) => attitude(state).tilt))).toBeLessThan(1);
    expect(Math.max(...samples.map(({ angularVelocityBodyRadPerS }) => Math.hypot(...angularVelocityBodyRadPerS)))).toBeLessThan(0.1);
  });

  test('settled hover matches command and current bands, and extra test mass increases hover current', async () => {
    const modules = await loadFlight();
    const config = withCharge(modules.rules.toPhysicalConfig(assemble(modules.rules)), 0.75);
    const hover = hoverSamples(modules, config);
    expect(Math.min(...hover.map(({ state }) => altitude(state)))).toBeGreaterThan(0.75);
    expect(Math.max(...hover.map(({ state }) => Math.abs(state.velocityWorldMPerS[2])))).toBeLessThan(0.25);
    inBand('hoverThrottle', mean(hover.map(({ output }) => averageMotorCommand(output))));
    const hoverCurrent = mean(hover.map(({ state }) => state.battery.currentA));
    inBand('hoverCurrent', hoverCurrent);
    // Simulate a centered test weight for the mass/current comparison. Build 1 has no payload mount.
    const addedMass = { ...config.mass.attached, massKg: 1.25 * config.mass.attached.massKg };
    const heavy = hoverSamples(modules, { ...config, mass: { attached: addedMass, released: addedMass } });
    expect(Math.min(...heavy.map(({ state }) => altitude(state)))).toBeGreaterThan(0.75);
    expect(mean(heavy.map(({ state }) => state.battery.currentA))).toBeGreaterThan(1.08 * hoverCurrent);
  });

  test('still-air full charge meets the frozen endurance band and outlasts a 60% charge', async () => {
    const modules = await loadFlight();
    const config = modules.rules.toPhysicalConfig(assemble(modules.rules));
    const fullCharge = holdEndurance(modules, withCharge(config, 1));
    inBand('flightTime', fullCharge);
    expect(holdEndurance(modules, withCharge(config, 0.6))).toBeLessThan(fullCharge);
  }, 40_000);

  test('a repeated seed and sequence reproduce plant state and sensors, and current integrates to charge and energy', async () => {
    const [rules, createPlant] = await Promise.all([loadRules(), loadPlant()]);
    const config = rules.toPhysicalConfig(assemble(rules));
    const run = () => {
      const plant = createPlant(config, options);
      const initial = plant.readState().battery;
      let charge = 0;
      let energy = 0;
      const trace = [];
      for (let i = 0; i < stepsFor(3); i += 1) {
        plant.step({ rc: neutralRc, actuators: uniformMotors(i < stepsFor(1) ? 0.17 : 0.29) });
        const state = plant.readState();
        charge += state.battery.currentA * options.fixedStepS;
        energy += state.battery.voltageV * state.battery.currentA * options.fixedStepS;
        if (i % stepsFor(0.1) === 0) trace.push({ state, sensors: plant.readSensors() });
      }
      const final = plant.readState();
      expect(final.timeS).toBeCloseTo(3, 8);
      expect(charge).toBeGreaterThan(1);
      expect(energy).toBeGreaterThan(10);
      expect(Math.abs(final.battery.chargeUsedC - initial.chargeUsedC - charge)).toBeLessThanOrEqual(Math.max(0.05, charge * 0.002));
      expect(Math.abs(final.battery.energyUsedJ - initial.energyUsedJ - energy)).toBeLessThanOrEqual(Math.max(1, energy * 0.002));
      const capacity = config.battery?.spec.capacityC.value ?? 0;
      expect(capacity).toBeGreaterThan(0);
      expect(initial.chargeFraction - final.battery.chargeFraction).toBeCloseTo(charge / capacity, 5);
      return { trace, final };
    };
    expect(run()).toEqual(run());
  });
});

// Every flight fault is constructed through the free assembly actions. All runs use 200 Hz and still air.
describe('Build 1 flight faults', () => {
  function takeoff(modules: FlightModules, config: PhysicalConfig, overrides: Parameters<typeof startFlight>[2] = {}) {
    const aircraft = startFlight(modules, config, overrides);
    expect(aircraft.arm()?.output.armed).toBe(true);
    const states: SimState[] = [];
    const pilot = makeHoverPilot(aircraft);
    for (let i = 0; i < stepsFor(2); i += 1) {
      const externalTorqueBodyNm = [i < stepsFor(0.14) ? 0.032 : 0, 0, 0] as const;
      states.push(pilot(1.25, {}, { externalTorqueBodyNm }).state);
    }
    return states;
  }

  function controlled(states: readonly SimState[]) {
    expect(states.some(({ crashed }) => crashed)).toBe(false);
    expect(Math.max(...states.map((state) => attitude(state).tilt))).toBeLessThan(35);
    expect(Math.max(...states.map((state) => Math.abs(state.angularVelocityBodyRadPerS[2])))).toBeLessThan(2.5);
    expect(altitude(states.at(-1)!)).toBeGreaterThan(0.6);
  }

  const flipCases: readonly { label: string; fault: AssemblyFault; divergence: boolean }[] = [
    { label: 'wrong-handed propellers on the right side', fault: (rules, state) => swapProps(rules, state, [['FR', 'RR']]), divergence: false },
    { label: 'one reversed motor', fault: reversedOne, divergence: false },
    { label: 'crossed ESC outputs', fault: (rules, state) => alterWires(rules, state, ['fc-m1-esc-m1', 'fc-m2-esc-m2'], true), divergence: true },
    { label: 'FC rotated without sensor alignment', fault: rotatedFc, divergence: false },
  ];

  test.each(flipCases)('$label loses attitude at takeoff within 2 s', async ({ fault, divergence }) => {
    const modules = await loadFlight();
    const states = takeoff(modules, faultConfig(modules.rules, fault));
    const failed = states.some((state) => {
      const { tilt } = attitude(state);
      return tilt > 90 || (divergence && tilt >= 60 && Math.hypot(...state.angularVelocityBodyRadPerS) >= 4);
    });
    expect(failed).toBe(true);
  });

  test('mirrored motors and props spin with default mixing and fly with the matched setting', async () => {
    const modules = await loadFlight();
    const config = faultConfig(modules.rules, mirrored);
    const wrong = takeoff(modules, config, { propsOut: false });
    const cumulativeYaw = wrong.reduce((sum, state) => sum + state.angularVelocityBodyRadPerS[2] * options.fixedStepS, 0);
    expect(Math.abs(cumulativeYaw)).toBeGreaterThan(Math.PI);
    expect(Math.max(...wrong.map((state) => Math.abs(state.angularVelocityBodyRadPerS[2])))).toBeGreaterThan(3);
    controlled(takeoff(modules, config, { propsOut: true }));
  });

  test('rotated FC flies after applying the matching sensor-to-body alignment', async () => {
    const modules = await loadFlight();
    const config = faultConfig(modules.rules, rotatedFc);
    controlled(takeoff(modules, config, { alignment: yaw90 }));
  });

  test.each(['motor-fr', 'prop-fr'])('missing %s cannot hold attitude', async (id) => {
    const modules = await loadFlight();
    const config = faultConfig(modules.rules, remove(id));
    const states = takeoff(modules, config);
    expect(states.some((state) => attitude(state).tilt > 35 || state.crashed)).toBe(true);
  });

  const receiverFaults: readonly { label: string; fault: AssemblyFault }[] = [
    { label: 'missing receiver', fault: remove('receiver') },
    { label: 'unpowered receiver', fault: (rules, state) => alterWires(rules, state, ['fc-rx-5v-receiver-5v'], false) },
    { label: 'uncrossed TX/RX', fault: (rules, state) => {
      let next = alterWires(rules, state, ['fc-t2-receiver-rx', 'receiver-tx-fc-r2'], false);
      next = apply(rules, next, { type: 'connect', connection: { from: { partId: 'fc', portId: 't2' }, to: { partId: 'receiver', portId: 'tx' } } });
      return apply(rules, next, { type: 'connect', connection: { from: { partId: 'receiver', portId: 'rx' }, to: { partId: 'fc', portId: 'r2' } } });
    } },
  ];

  test.each(receiverFaults)('$label prevents arming', async ({ fault }) => {
    const modules = await loadFlight();
    const aircraft = startFlight(modules, faultConfig(modules.rules, fault));
    expect(aircraft.arm()?.output).toMatchObject({ armed: false, armingIssues: expect.arrayContaining(['no-receiver']) });
  });

  test('high throttle and a 35° static roll refuse arming with the respective reason', async () => {
    const modules = await loadFlight();
    const config = faultConfig(modules.rules, (_rules, state) => state);
    const aircraft = startFlight(modules, config);
    aircraft.advance(0.3, neutralRc);
    const high = aircraft.advance(0.3, { arm: true, throttle: 0.5 }).at(-1);
    expect(high?.output).toMatchObject({ armed: false, armingIssues: expect.arrayContaining(['throttle-high']) });

    const controller = modules.createController('build1', options.fixedStepS);
    const sensed = aircraft.plant.readSensors();
    if (!sensed.receiver) throw new Error('Nonlevel arming fixture needs the connected receiver');
    const roll = 35 * Math.PI / 180;
    const staticTilt = [0, -9.80665 * Math.sin(roll), -9.80665 * Math.cos(roll)] as const;
    const settings = { ...modules.defaults, mode: 'angle' } as const;
    for (let i = 0; i < stepsFor(1); i += 1) {
      controller.step({ ...sensed, timeS: i * options.fixedStepS, accelMPerS2: staticTilt, gyroRadPerS: [0, 0, 0], receiver: neutralRc }, settings);
    }
    const blocked = controller.step({ ...sensed, timeS: 1, accelMPerS2: staticTilt, gyroRadPerS: [0, 0, 0], receiver: { ...neutralRc, arm: true } }, settings);
    expect(blocked).toMatchObject({ armed: false, armingIssues: expect.arrayContaining(['not-level']) });
  });

  const vibrationFaults: readonly { label: string; fault: AssemblyFault }[] = [
    { label: 'hard-mounted FC', fault: fit('fc', { attachment: 'hard' }) },
    { label: 'loose FC', fault: fit('fc', { attachment: 'loose' }) },
    { label: 'loose prop', fault: fit('prop-fr', { attachment: 'loose' }) },
  ];

  test.each(vibrationFaults)('$label oscillates at hover relative to the normal mount', async ({ fault }) => {
    const modules = await loadFlight();
    function vibrations(config: PhysicalConfig) {
      const aircraft = startFlight(modules, config);
      expect(aircraft.arm()?.output.armed).toBe(true);
      const pilot = makeHoverPilot(aircraft);
      const samples: SimState[] = [];
      for (let i = 0; i < stepsFor(3); i += 1) {
        const { state } = pilot(1.25);
        if (i >= stepsFor(1)) samples.push(state);
      }
      expect(Math.max(...samples.map(altitude))).toBeGreaterThan(0.4);
      const crossings = (axis: 0 | 1) => {
        let previousSign = 0;
        let changes = 0;
        for (const state of samples) {
          const rate = state.angularVelocityBodyRadPerS[axis];
          if (Math.abs(rate) < 0.06) continue;
          const sign = Math.sign(rate);
          if (previousSign && sign !== previousSign) changes += 1;
          previousSign = sign;
        }
        return changes;
      };
      return {
        rms: Math.sqrt(mean(samples.map(({ angularVelocityBodyRadPerS: [roll, pitch] }) => roll ** 2 + pitch ** 2))),
        crossings: Math.max(crossings(0), crossings(1)),
      };
    }
    const normal = vibrations(faultConfig(modules.rules, (_rules, state) => state));
    const loose = vibrations(faultConfig(modules.rules, fault));
    expect(loose.rms).toBeGreaterThan(Math.max(0.20, 2 * normal.rms));
    expect(loose.crossings).toBeGreaterThanOrEqual(6);
  });

  test('an aft-mounted pack shifts CG and produces excess drift or output saturation', async () => {
    const modules = await loadFlight();
    const normal = faultConfig(modules.rules, (_rules, state) => state);
    const faulty = faultConfig(modules.rules, fit('battery', { poseBody: { ...placement('battery').poseBody, positionM: [-0.045, 0, -0.049] } }));
    expect(faulty.mass.attached.centerOfMassBodyM[0]).toBeLessThan(normal.mass.attached.centerOfMassBodyM[0] - 0.012);
    const fly = (config: PhysicalConfig) => {
      const aircraft = startFlight(modules, config);
      expect(aircraft.arm()?.output.armed).toBe(true);
      const pilot = makeHoverPilot(aircraft);
      let distance = 0;
      let saturated = 0;
      for (let i = 0; i < stepsFor(4); i += 1) {
        const { state, output } = pilot(1.25);
        const [x, y] = state.poseWorld.positionM;
        distance = Math.max(distance, Math.hypot(x, y));
        const commands = Object.values(output.actuators.motors);
        if (altitude(state) > 0.25 && commands.some((motor) => motor >= 0.97 || motor <= 0.03)) saturated += 1;
      }
      return { distance, saturated };
    };
    const baseline = fly(normal);
    const shifted = fly(faulty);
    expect(shifted.distance > baseline.distance + 0.75 || shifted.saturated - baseline.saturated >= stepsFor(0.2)).toBe(true);
  });

  test('reversed battery polarity causes power-system damage and prevents arming and thrust', async () => {
    const modules = await loadFlight();
    const config = faultConfig(modules.rules, reversedPower);
    expect(config.battery?.polarity).toBe('reversed');
    const aircraft = startFlight(modules, config);
    expect(aircraft.arm()?.output.armed).toBe(false);
    expect(aircraft.plant.readState().damage).toContain('power-system');
    aircraft.plant.step({ rc: neutralRc, actuators: uniformMotors(1) });
    expect(totalThrust(aircraft.plant.readState())).toBe(0);
  });

  test('powering the VTX without its antenna warns, causes VTX damage and removes the goggles feed', async () => {
    const [rules, createPlant] = await Promise.all([loadRules(), loadPlant()]);
    const ready = assemble(rules, 'free', false, false);
    const normal = apply(rules, ready, { type: 'power', enabled: true });
    const faulty = alterWires(rules, ready, ['vtx-mmcx-antenna-mmcx'], false);
    const powered = rules.applyAction(faulty, { type: 'power', enabled: true });
    expect(powered.ok).toBe(true);
    if (!powered.ok) throw new Error('Free assembly should simulate unsafe VTX power-up');
    expect([...rules.prePowerChecks(faulty), ...powered.warnings]).toContainEqual(expect.objectContaining({ code: 'no-antenna', severity: 'warning' }));
    const nominalPlant = createPlant(rules.toPhysicalConfig(normal), options);
    const damagedPlant = createPlant(rules.toPhysicalConfig(powered.state), options);
    for (const plant of [nominalPlant, damagedPlant]) {
      plant.step({ rc: neutralRc, actuators: uniformMotors(0) });
    }
    expect(nominalPlant.readState()).toMatchObject({ damage: [], videoAvailable: true });
    expect(damagedPlant.readState()).toMatchObject({ damage: expect.arrayContaining(['vtx']), videoAvailable: false });
  });
});

describe('Build 1 piloting', () => {
  test('assemble, precheck, arm, take off, hover, maneuver, recover, land and disarm', async () => {
    const modules = await loadFlight();
    const aircraft = startFlight(modules, modules.rules.toPhysicalConfig(assemble(modules.rules)));
    expect(aircraft.arm()?.output.armed).toBe(true);
    const pilot = makeHoverPilot(aircraft);
    for (let i = 0; i < stepsFor(8); i += 1) pilot(1.25);
    const hover = aircraft.plant.readState();
    expect(altitude(hover)).toBeGreaterThan(0.9);
    expect(altitude(hover)).toBeLessThan(1.6);
    expect(Math.abs(hover.velocityWorldMPerS[2])).toBeLessThan(0.25);
    expect(attitude(hover).tilt).toBeLessThan(12);

    for (const axis of ['roll', 'pitch', 'yaw'] as const) {
      const before = attitude(aircraft.plant.readState())[axis];
      for (let i = 0; i < stepsFor(0.45); i += 1) pilot(1.25, { [axis]: 0.38 });
      const after = attitude(aircraft.plant.readState())[axis];
      const wrappedChange = (after - before + 540) % 360 - 180;
      expect(Math.abs(wrappedChange), axis).toBeGreaterThan(5);
      for (let i = 0; i < stepsFor(0.6); i += 1) pilot(1.25);
    }
    for (let i = 0; i < stepsFor(1.6); i += 1) pilot(1.9);
    expect(altitude(aircraft.plant.readState())).toBeGreaterThan(1.55);
    let disturbed = 0;
    for (let i = 0; i < stepsFor(0.18); i += 1) {
      const sample = pilot(1.9, {}, { externalTorqueBodyNm: [0.035, 0, 0] });
      disturbed = Math.max(disturbed, Math.abs(sample.state.angularVelocityBodyRadPerS[0]));
    }
    expect(disturbed).toBeGreaterThan(0.25);
    for (let i = 0; i < stepsFor(2); i += 1) pilot(1.9);
    expect(attitude(aircraft.plant.readState()).tilt).toBeLessThan(12);
    expect(Math.abs(aircraft.plant.readState().angularVelocityBodyRadPerS[0])).toBeLessThan(disturbed / 2);

    for (let i = 0; i < stepsFor(7); i += 1) pilot(-0.10);
    expect(aircraft.plant.readState()).toMatchObject({ grounded: true, crashed: false });
    const disarmed = aircraft.advance(0.15, { arm: false }).at(-1)?.output;
    expect(disarmed).toMatchObject({ armed: false, actuators: uniformMotors(0) });
  });

  test('acro responds to a rate command and signal-loss failsafe disarms all outputs', async () => {
    const modules = await loadFlight();
    const aircraft = startFlight(modules, modules.rules.toPhysicalConfig(assemble(modules.rules)), { mode: 'acro' });
    expect(aircraft.arm()?.output).toMatchObject({ armed: true, mode: 'acro' });
    const pilot = makeHoverPilot(aircraft);
    for (let i = 0; i < stepsFor(1.4); i += 1) pilot(1.25);
    const rates = [];
    for (let i = 0; i < stepsFor(0.12); i += 1) rates.push(pilot(1.25, { roll: 0.42 }).state.angularVelocityBodyRadPerS[0]);
    expect(Math.max(...rates.map(Math.abs))).toBeGreaterThan(0.25);
    const afterLoss = aircraft.advance(1, { arm: true, throttle: 0.27, signalPresent: false }).at(-1)?.output;
    expect(afterLoss).toMatchObject({ failsafeActive: true, armed: false, actuators: uniformMotors(0) });
  });
});

test('app source and public directories contain no image or model asset files', () => {
  const prohibited = /\.(avif|bmp|gif|ico|jpe?g|png|svg|tiff?|webp|bin|dae|fbx|glb|gltf|obj|ply|stl|usd[az]?)$/i;
  // The launch page's screenshots of the running app are marketing images, not app assets.
  const exempt = new URL('../../public/launch/img/', import.meta.url).href;
  function assets(directory: URL): string[] {
    if (!existsSync(directory) || directory.href === exempt) return [];
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => entry.isDirectory()
      ? assets(new URL(`${entry.name}/`, directory))
      : prohibited.test(entry.name) ? [new URL(entry.name, directory).pathname] : []);
  }
  expect([...assets(new URL('../../src/', import.meta.url)), ...assets(new URL('../../public/', import.meta.url))]).toEqual([]);
});
