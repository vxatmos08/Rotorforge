import { describe, expect, test } from 'vitest';
import type { AssemblyAction, AssemblyState, Connection, Placement } from '../../contracts';
import { build } from '../../data/build1';
import { rules } from './index';

function apply(state: AssemblyState, action: AssemblyAction): AssemblyState {
  const result = rules.applyAction(state, action);
  if (!result.ok) throw new Error(`${action.type}: ${result.issues.map(({ message }) => message).join(' ')}`);
  return result.state;
}

function placement(id: string): Placement {
  const action = build.assemblySteps.find((step) => step.id === `place-${id}`)?.action;
  if (action?.type !== 'place') throw new Error(`Missing placement for ${id}`);
  return action.placement;
}

function connection(from: string, pin: string): Connection {
  const expected = build.expectedConnections.find((wire) => wire.from.partId === from && wire.from.portId === pin);
  if (!expected) throw new Error(`Missing wire from ${from}.${pin}`);
  return expected;
}

function assemble(mode: AssemblyState['mode'], reverse = false): AssemblyState {
  const pending = [...build.assemblySteps];
  if (reverse) pending.reverse();
  const done = new Set<string>();
  let state = rules.createAssembly(mode);
  while (pending.length) {
    const index = pending.findIndex((step) => step.prerequisites.every((dependency) => done.has(dependency)));
    const step = pending[index];
    if (!step || index < 0) throw new Error('Build 1 assembly graph has an unresolved dependency');
    pending.splice(index, 1);
    if (step.action.type !== 'power') state = apply(state, step.action);
    done.add(step.id);
  }
  return state;
}

function power(state: AssemblyState): AssemblyState {
  return apply(state, { type: 'power', enabled: true });
}

function exchangeWireEnds(state: AssemblyState, a: Connection, b: Connection): AssemblyState {
  let changed = apply(state, { type: 'disconnect', connection: a });
  changed = apply(changed, { type: 'disconnect', connection: b });
  changed = apply(changed, { type: 'connect', connection: { from: a.from, to: b.to } });
  return apply(changed, { type: 'connect', connection: { from: b.from, to: a.to } });
}

describe('Build 1 assembly rules', () => {
  test.each([false, true])('fits every dependency and powers nominal assembly with reversed priority %s', (reverse) => {
    const ready = assemble('guided', reverse);
    expect(rules.prePowerChecks(ready)).toEqual([]);
    const config = rules.toPhysicalConfig(power(ready));
    expect(ready.powered).toBe(false);
    expect(config.battery).toMatchObject({ initialChargeFraction: 1, polarity: 'normal' });
    expect(config.receiver).toMatchObject({ powered: true, signalConnected: true });
    expect(config.vtx).toMatchObject({ mount: { powered: true, signalConnected: true }, antennaConnected: true });
    expect(config.rotors.FR).toMatchObject({ wiredOutput: 2, spin: 'ccw', powered: true });
    expect(config.mass.attached.massKg).toBeCloseTo(build.reference.weight.nominal.value, 5);
    expect(config.mass.released).toEqual(config.mass.attached);
  });

  test('requires guided prerequisites and prevents editing an energized workbench', () => {
    const initial = rules.createAssembly('guided');
    expect(rules.applyAction(initial, { type: 'place', placement: placement('motor-rr') })).toMatchObject({ ok: false, issues: [{ code: 'wrong-order' }] });
    const ready = assemble('guided');
    expect(rules.applyAction(ready, { type: 'motor-test', output: 1 })).toMatchObject({ ok: false, issues: [{ code: 'props-installed' }] });
    expect(rules.applyAction(ready, { type: 'charge', cells: 6, currentA: 2 })).toMatchObject({ ok: false, issues: [{ code: 'invalid-bench-setting' }] });
    expect(rules.applyAction(power(ready), { type: 'remove', partId: 'fc' })).toMatchObject({ ok: false, issues: [{ code: 'powered-workbench' }] });
  });

  test('allows reversed pin selection and stores the canonical guided wire once', () => {
    const expected = connection('battery', 'xt60-positive');
    const before = apply(assemble('guided'), { type: 'disconnect', connection: expected });
    const action = { type: 'connect', connection: { from: expected.to, to: expected.from } } as const;
    const connected = apply(before, action);
    expect(connected.connections.at(-1)).toEqual(expected);
    expect(apply(connected, action)).toBe(connected);
  });

  test('keeps crossed ESC commands distinct from reversed motor phases', () => {
    const nominal = assemble('free');
    const crossed = exchangeWireEnds(nominal, connection('fc', 'm1'), connection('fc', 'm2'));
    const withReversedPhases = exchangeWireEnds(crossed, connection('esc', 'm2-a'), connection('esc', 'm2-b'));
    const { rotors } = rules.toPhysicalConfig(power(withReversedPhases));
    expect(rotors.FR).toMatchObject({ wiredOutput: 1, spin: 'cw', powered: true });
    expect(rotors.RR).toMatchObject({ wiredOutput: 2, spin: 'cw', powered: true });
  });

  test('preserves reversed battery polarity and distinguishes it from a disconnected pack', () => {
    const nominal = assemble('free');
    const positive = connection('battery', 'xt60-positive');
    const negative = connection('battery', 'xt60-negative');
    const reversed = exchangeWireEnds(nominal, positive, negative);
    expect(rules.prePowerChecks(reversed).map(({ code }) => code)).toContain('wrong-polarity');
    const config = rules.toPhysicalConfig(power(reversed));
    expect(config.battery?.polarity).toBe('reversed');
    expect(config.flightController?.powered).toBe(false);
    const disconnected = apply(nominal, { type: 'disconnect', connection: positive });
    expect(rules.toPhysicalConfig(power(disconnected)).battery).toBeNull();
  });

  test('keeps a powered transmitter and missing antenna separate from loss of camera signal', () => {
    const antennaWire = connection('vtx', 'mmcx');
    const before = apply(assemble('free'), { type: 'disconnect', connection: antennaWire });
    const result = rules.applyAction(before, { type: 'power', enabled: true });
    const after = power(before);
    expect(result).toMatchObject({ ok: true, warnings: expect.arrayContaining([expect.objectContaining({ code: 'no-antenna', severity: 'warning' })]) });
    expect(rules.toPhysicalConfig(after).vtx).toMatchObject({ mount: { powered: true }, antennaConnected: false });
  });

  test('retains receiver pairing and video tuning when the pack and signal cables are reconnected', () => {
    const ready = assemble('free');
    const removed = apply(ready, { type: 'remove', partId: 'battery' });
    const unpowered = rules.toPhysicalConfig(power(removed));
    expect(unpowered.receiver?.powered).toBe(false);
    expect(unpowered.vtx?.mount.powered).toBe(false);

    let restored = apply(removed, { type: 'place', placement: placement('battery') });
    for (const pin of ['xt60-positive', 'xt60-negative']) {
      restored = apply(restored, { type: 'connect', connection: connection('battery', pin) });
    }
    for (const [from, pin] of [['receiver', 'tx'], ['camera', 'video']] as const) {
      const wire = connection(from, pin);
      const disconnected = apply(restored, { type: 'disconnect', connection: wire });
      const config = rules.toPhysicalConfig(power(disconnected));
      const mount = from === 'receiver' ? config.receiver : config.vtx?.mount;
      expect(mount).toMatchObject({ powered: true, signalConnected: false });
      restored = apply(disconnected, { type: 'connect', connection: wire });
    }

    const config = rules.toPhysicalConfig(power(restored));
    expect(config.receiver).toMatchObject({ powered: true, signalConnected: true });
    expect(config.vtx?.mount).toMatchObject({ powered: true, signalConnected: true });
  });

  test.each([['receiver', 'bind-receiver'], ['vtx', 'set-video-channel']])('requires setup after removing the %s', (partId, setting) => {
    const ready = assemble('free');
    const removed = apply(ready, { type: 'remove', partId });
    expect(ready.benchChecks).toContain(setting);
    expect(removed.benchChecks).not.toContain(setting);
  });

  test('passes prop inversion and looseness through with an unchanged thrust axis', () => {
    const before = apply(assemble('free'), { type: 'remove', partId: 'prop-fr' });
    const prop = placement('prop-fr');
    const modified = apply(before, { type: 'place', placement: { ...prop, poseBody: { ...prop.poseBody, orientation: [1, 0, 0, 0] }, attachment: 'loose' } });
    const rotor = rules.toPhysicalConfig(power(modified)).rotors.FR;
    expect(rotor).toMatchObject({ propInverted: true, propLoose: true, poseBody: { orientation: [0, 0, 0, 1] } });
  });

  test('rotates and translates installed mass about the combined center of gravity', () => {
    const nominal = assemble('free');
    const pack = placement('battery');
    const rotated = apply(apply(nominal, { type: 'remove', partId: 'battery' }), {
      type: 'place',
      placement: { ...pack, poseBody: { positionM: [-0.045, 0, -0.049], orientation: [0, 0, Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)] } },
    });
    const normalMass = rules.toPhysicalConfig(nominal).mass.attached;
    const rotatedMass = rules.toPhysicalConfig(rotated).mass.attached;
    expect(rotatedMass.massKg).toBeCloseTo(normalMass.massKg, 12);
    expect(rotatedMass.centerOfMassBodyM[0]).toBeLessThan(normalMass.centerOfMassBodyM[0] - 0.012);
    const inertia = rotatedMass.inertiaAboutCenterKgM2;
    expect(inertia[0][1]).toBeCloseTo(inertia[1][0], 12);
    expect(Math.abs(inertia[0][1] - normalMass.inertiaAboutCenterKgM2[0][1])).toBeGreaterThan(1e-5);
    expect(inertia[1][1]).toBeGreaterThan(normalMass.inertiaAboutCenterKgM2[1][1]);
  });
});
