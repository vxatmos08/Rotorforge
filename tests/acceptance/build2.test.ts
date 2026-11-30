import { describe, expect, test } from 'vitest';
import type { AssemblyAction, AssemblyIssueCode, AssemblyState, PhysicalConfig } from '../../src/contracts';
import { build, practiceTarget, releaseChannel, releasePwmOutput } from '../../src/data/build2';
import { reference } from '../../src/data/build2/reference';
import { options, yaw90 } from './build1-fixtures';
import { altitude, attitude, averageMotorCommand, holdEndurance, hoverSamples, makeHoverPilot, mean, neutralRc, startFlight, staticBench, stepsFor, totalThrust, uniformMotors } from './build1-flight';
import { apply, assemble, assemblyOrder, faultConfig, modules, placement, stepAction, wire } from './build2-fixtures';

const { rules, createPlant } = modules;
const trim = reference.hoverThrottle.nominal.value;
const switchHigh = (channel: number) => Array.from({ length: channel }, (_, i) => Number(i === channel - 1));

describe('Build 2 acceptance inputs', () => {
  test('two distinct complete guided orders honor the empty-cradle, props-off latch check', () => {
    const orders = [assemblyOrder(), assemblyOrder(true)];
    expect(orders[0]?.map(({ id }) => id)).not.toEqual(orders[1]?.map(({ id }) => id));
    for (const order of orders) {
      expect(order).toHaveLength(build.assemblySteps.length);
      const release = order.findIndex(({ id }) => id === 'test-release');
      expect(release).toBeGreaterThan(0);
      for (const [index, { action }] of order.entries()) {
        if (action.type === 'place' && (action.placement.partId === 'payload' || action.placement.partId.startsWith('prop-'))) {
          expect(index).toBeGreaterThan(release);
        }
      }
      expect(order.at(-1)?.action).toEqual({ type: 'power', enabled: true });
    }
    for (const preferLast of [false, true]) {
      const state = assemble(rules, { preferLast });
      expect(state.powered).toBe(true);
      expect(state.placements.map(({ partId }) => partId).sort()).toEqual(build.mounts.map(({ id }) => id).sort());
      expect(state.connections).toHaveLength(build.expectedConnections.length);
      expect(state.connections).toEqual(expect.arrayContaining([...build.expectedConnections]));
      const config = rules.toPhysicalConfig(state);
      for (const [output, position] of Object.entries(build.motorOrder)) {
        expect(config.rotors[position]).toMatchObject({ wiredOutput: Number(output), spin: build.motorDirections[position] });
      }
      expect(config.release).toMatchObject({ channel: releaseChannel, mount: { powered: true, signalConnected: true } });
    }
  });

  test('the release exercise uses direct ER4 PWM, one flight pack and a ground marker', () => {
    expect(releaseChannel).toBe(7);
    expect(releasePwmOutput).toBe('pwm1');
    expect(stepAction('test-release')).toEqual({ type: 'test-release', channel: 7 });
    expect(build.expectedConnections).toContainEqual(wire('receiver-pwm-pwm1-servo-signal'));
    expect(build.expectedConnections.filter(({ to }) => to.partId === 'servo' && to.portId === 'signal')).toEqual([
      { from: { partId: 'receiver-pwm', portId: 'pwm1' }, to: { partId: 'servo', portId: 'signal' } },
    ]);
    const fitted = new Set(build.mounts.map(({ id }) => id));
    expect(build.parts.filter(({ details, id }) => details.kind === 'battery' && fitted.has(id))).toHaveLength(1);
    expect(build.parts.find(({ id }) => id === 'payload')?.massKg.value).toBe(0.100);
    expect(practiceTarget.centerWorldM).toEqual([1.5, 0, 0]);
    expect(practiceTarget.radiusM).toBe(0.75);
  });

  test('static and still-air loaded-flight reference intervals match the frozen values', () => {
    const frozen = {
      weight: [0.7162, 0.05], thrust: [63.1, 0.10], fullThrottleCurrent: [104.8, 0.15],
      hoverThrottle: [0.299, 0.20], hoverCurrent: [5.11, 0.15], flightTime: [1005, 0.20],
    } as const;
    for (const metric of Object.keys(frozen) as (keyof typeof frozen)[]) {
      const [nominal, limit] = frozen[metric];
      expect(reference[metric].nominal.value).toBe(nominal);
      expect(reference[metric].min).toBeCloseTo(nominal * (1 - limit), 8);
      expect(reference[metric].max).toBeCloseTo(nominal * (1 + limit), 8);
    }
  });
});

describe('Build 2 guided and bench faults', () => {
  const cases: { label: string; setup: string[]; action: AssemblyAction; code: AssemblyIssueCode }[] = [
    { label: 'motor ahead of frame', setup: [], action: stepAction('place-motor-fr'), code: 'wrong-order' },
    { label: 'rotated controller', setup: ['place-frame', 'place-esc'], action: {
      type: 'place', placement: { ...placement('fc'), poseBody: { ...placement('fc').poseBody, orientation: yaw90 } },
    }, code: 'wrong-orientation' },
    { label: 'wire to missing receiver', setup: ['place-frame', 'place-esc', 'place-fc', 'place-wiring'],
      action: stepAction('wire-fc-t2-receiver-rx'), code: 'missing-part' },
    { label: 'TX to TX', setup: ['place-frame', 'place-esc', 'place-fc', 'place-wiring', 'place-receiver'], action: {
      type: 'connect', connection: { from: { partId: 'fc', portId: 't2' }, to: { partId: 'receiver', portId: 'tx' } },
    }, code: 'wrong-wire' },
    { label: 'reversed battery lead', setup: ['place-frame', 'place-esc', 'place-battery', 'place-wiring'], action: {
      type: 'connect', connection: { from: { partId: 'battery', portId: 'xt60-positive' }, to: { partId: 'esc', portId: 'gnd' } },
    }, code: 'wrong-polarity' },
  ];
  test.each(cases)('refuses $label with the matching error', ({ setup, action, code }) => {
    const state = setup.reduce((state, id) => apply(rules, state, stepAction(id)), rules.createAssembly('guided'));
    expect(rules.applyAction(state, action)).toMatchObject({ ok: false, issues: [expect.objectContaining({ code, severity: 'error' })] });
  });

  test('bench latch check requires the assigned channel and an empty cradle with all props removed', () => {
    const bench = assemblyOrder().reduce((state, { action }) => {
      if (action.type === 'test-release' || action.type === 'power' || (action.type === 'place' &&
        (action.placement.partId === 'payload' || action.placement.partId.startsWith('prop-')))) return state;
      return apply(rules, state, action);
    }, rules.createAssembly('free'));
    const check = stepAction('test-release');
    expect(rules.applyAction(bench, { type: 'test-release', channel: releaseChannel - 1 }).ok).toBe(false);
    expect(apply(rules, bench, check).benchChecks).toContain('test-release');
    for (const part of ['prop-fr', 'payload']) {
      expect(rules.applyAction(apply(rules, bench, stepAction(`place-${part}`)), check).ok).toBe(false);
    }
  });
});

describe('Build 2 performance and reproducibility', () => {
  const nominal = () => rules.toPhysicalConfig(assemble(rules));
  function inBand(metric: keyof typeof reference, actual: number) {
    const { condition, min, max } = reference[metric];
    expect(actual, condition).toBeGreaterThanOrEqual(min);
    expect(actual, condition).toBeLessThanOrEqual(max);
  }
  function withCharge(config: PhysicalConfig, initialChargeFraction: number): PhysicalConfig {
    if (!config.battery) throw new Error('Build 2 aircraft requires a battery.');
    return { ...config, battery: { ...config.battery, initialChargeFraction } };
  }

  test('assembled one-pack mass and fresh-pack static thrust and current meet the frozen bands', () => {
    const config = nominal();
    inBand('weight', config.mass.attached.massKg);
    const samples = staticBench(createPlant, config);
    inBand('thrust', mean(samples.map(totalThrust)));
    inBand('fullThrottleCurrent', mean(samples.map(({ battery }) => battery.currentA)));
    expect(Math.max(...samples.map(({ velocityWorldMPerS }) => Math.hypot(...velocityWorldMPerS)))).toBeLessThan(0.15);
    expect(Math.max(...samples.map((state) => attitude(state).tilt))).toBeLessThan(1);
  });

  test('loaded hover meets the command and current bands and draws more current than unloaded hover', () => {
    const config = withCharge(nominal(), 0.75);
    const loaded = hoverSamples(modules, config, trim);
    const unloaded = hoverSamples(modules, withCharge(faultConfig((rules, state) => apply(rules, state, { type: 'remove', partId: 'payload' })), 0.75), trim);
    for (const hover of [loaded, unloaded]) {
      expect(Math.min(...hover.map(({ state }) => altitude(state)))).toBeGreaterThan(0.75);
      expect(Math.max(...hover.map(({ state }) => Math.abs(state.velocityWorldMPerS[2])))).toBeLessThan(0.25);
    }
    const current = mean(loaded.map(({ state }) => state.battery.currentA));
    inBand('hoverThrottle', mean(loaded.map(({ output }) => averageMotorCommand(output))));
    inBand('hoverCurrent', current);
    expect(current).toBeGreaterThan(mean(unloaded.map(({ state }) => state.battery.currentA)));
  });

  test('full charge meets the endurance band and outlasts a 60% charge', () => {
    const config = nominal();
    const full = holdEndurance(modules, config, reference.flightTime.max, trim);
    inBand('flightTime', full);
    expect(holdEndurance(modules, withCharge(config, 0.60), reference.flightTime.max, trim)).toBeLessThan(full);
  }, 40_000);

  test('seed and commands reproduce state and sensors while current integrates to charge and energy', () => {
    const config = nominal();
    const run = () => {
      const plant = createPlant(config, options);
      const initial = plant.readState().battery;
      let charge = 0;
      let energy = 0;
      const trace = [];
      for (let i = 0; i < stepsFor(3); i++) {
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
      return trace;
    };
    expect(run()).toEqual(run());
  });
});

describe('Build 2 manual training release', () => {
  const powered = (state: AssemblyState) => rules.toPhysicalConfig(apply(rules, state, { type: 'power', enabled: true }));
  const pwm = wire('receiver-pwm-pwm1-servo-signal');

  test.each(['unpowered ER4', 'unbound ER4', 'disconnected PWM', 'CH6'])('%s leaves the latch closed while RP1 flight continues', (fault) => {
    const config = faultConfig((rules, state) => {
      if (fault === 'CH6') return state;
      if (fault === 'disconnected PWM') return apply(rules, state, { type: 'disconnect', connection: pwm });
      if (fault === 'unpowered ER4') return apply(rules, state, { type: 'disconnect', connection: wire('fc-pwm-5v-receiver-pwm-5v') });
      const removed = apply(rules, state, { type: 'remove', partId: 'receiver-pwm' });
      let next = apply(rules, removed, stepAction('place-receiver-pwm'));
      for (const connection of state.connections) {
        if (connection.from.partId === 'receiver-pwm' || connection.to.partId === 'receiver-pwm') {
          next = apply(rules, next, { type: 'connect', connection });
        }
      }
      return next;
    });
    const flight = startFlight(modules, config);
    expect(flight.arm()?.output.armed).toBe(true);
    const pilot = makeHoverPilot(flight, trim);
    for (let i = 0; i < stepsFor(2); i++) pilot(1.25);
    expect(altitude(flight.plant.readState())).toBeGreaterThan(0.75);
    for (let i = 0; i < stepsFor(0.35); i++) pilot(1.25, { channels: switchHigh(fault === 'CH6' ? 6 : releaseChannel) });
    expect(flight.plant.readState().payload).toMatchObject({ released: false, servoTravel: 0, groundPositionWorldM: null });
    expect(flight.plant.readState().mass).toEqual(config.mass.attached);
  });

  test('CH7 moves the latch, releases one package onto the marker and preserves controlled flight', () => {
    const assembly = assemble(rules, { mode: 'free', power: false });
    const config = powered(assembly);
    const unloaded = powered(apply(rules, assembly, { type: 'remove', partId: 'payload' })).mass.attached;
    const flight = startFlight(modules, config);
    expect(flight.arm()?.output.armed).toBe(true);
    const pilot = makeHoverPilot(flight, trim);
    for (let i = 0; i < stepsFor(2); i++) pilot(1.25);
    // A fixed pair of pilot-stick pulses moves toward the nearby practice marker and brakes.
    for (const pitch of [-0.20, 0.20]) {
      for (let i = 0; i < stepsFor(1); i++) pilot(1.25, { pitch });
    }
    const before = flight.plant.readState();
    expect(before.grounded).toBe(false);
    expect(before.mass).toEqual(config.mass.attached);
    const channels = switchHigh(releaseChannel);
    const sweeping = pilot(1.25, { channels }).state;
    expect(sweeping.payload.servoTravel).toBeGreaterThan(0);
    expect(sweeping.payload.released).toBe(false);
    let released = sweeping;
    for (let i = 0; i < stepsFor(0.25) && !released.payload.released; i++) released = pilot(1.25, { channels }).state;
    expect(released.payload).toMatchObject({ released: true, servoTravel: 1, groundPositionWorldM: null });
    expect(released.mass).toEqual(unloaded);
    expect(before.mass.massKg - released.mass.massKg).toBeCloseTo(0.100, 8);
    expect(Math.hypot(...before.mass.centerOfMassBodyM.map((value, i) => value - (unloaded.centerOfMassBodyM[i] ?? 0)))).toBeGreaterThan(0.005);
    expect(Math.abs(before.mass.inertiaAboutCenterKgM2[0][0] - unloaded.inertiaAboutCenterKgM2[0][0])).toBeGreaterThan(0.0001);
    expect(released.payload.poseWorld?.positionM[2]).toBeLessThan(-0.5);

    const recovery = Array.from({ length: stepsFor(2) }, () => pilot(1.25));
    expect(recovery.every(({ state, output }) => !state.crashed && output.armed)).toBe(true);
    expect(Math.max(...recovery.map(({ state }) => attitude(state).tilt))).toBeLessThan(35);
    const landed = flight.plant.readState();
    expect(attitude(landed).tilt).toBeLessThan(12);
    const impact = landed.payload.groundPositionWorldM;
    if (!impact) throw new Error('The package did not touch the ground within the observation period.');
    expect(impact[2]).toBe(0);
    expect(Math.hypot(impact[0] - practiceTarget.centerWorldM[0], impact[1] - practiceTarget.centerWorldM[1])).toBeLessThanOrEqual(practiceTarget.radiusM);
    for (let i = 0; i < stepsFor(0.25); i++) pilot(1.25, { channels });
    expect(flight.plant.readState().mass).toEqual(unloaded);
    expect(flight.plant.readState().payload.groundPositionWorldM).toEqual(impact);
    for (let i = 0; i < stepsFor(7); i++) pilot(-0.10);
    expect(flight.plant.readState()).toMatchObject({ grounded: true, crashed: false });
    expect(flight.advance(0.15, { arm: false }).at(-1)?.output).toMatchObject({ armed: false, actuators: uniformMotors(0) });
  });
});
