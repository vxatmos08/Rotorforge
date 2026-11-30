import { describe, expect, test } from 'vitest';
import type { AssemblyAction, AssemblyState, Connection, Placement } from '../../contracts';
import { build, releaseChannel } from '../../data/build2';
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

function wire(from: string, port: string): Connection {
  const connection = build.expectedConnections.find(({ from: ref }) => ref.partId === from && ref.portId === port);
  if (!connection) throw new Error(`Missing wire from ${from}.${port}`);
  return connection;
}

const power = (state: AssemblyState) => apply(state, { type: 'power', enabled: true });
const releaseCheck = { type: 'test-release', channel: releaseChannel } as const;

function assemble(mode: AssemblyState['mode'], reverse = false, stopAt = 'power-on'): AssemblyState {
  const pending = [...build.assemblySteps];
  if (reverse) pending.reverse();
  const done = new Set<string>();
  let state = rules.createAssembly(mode);
  while (pending.length) {
    const index = pending.findIndex(({ prerequisites }) => prerequisites.every((dependency) => done.has(dependency)));
    const step = pending[index];
    if (!step) throw new Error('Build 2 assembly dependency failed');
    if (step.id === stopAt) return state;
    pending.splice(index, 1);
    state = apply(state, step.action);
    done.add(step.id);
  }
  throw new Error(`Missing stop step ${stopAt}`);
}

describe('Build 2 assembly and independent receiver paths', () => {
  test.each([false, true])('completes guided assembly using reverse priority %s', (reverse) => {
    const ready = assemble('guided', reverse);
    expect(rules.prePowerChecks(ready)).toEqual([]);
    const config = rules.toPhysicalConfig(power(ready));
    expect(config.receiver).toMatchObject({ powered: true, signalConnected: true });
    expect(config.release).toMatchObject({
      channel: releaseChannel, payloadPartId: 'payload', payloadPoseBody: placement('payload').poseBody,
      mount: { powered: true, signalConnected: true },
    });
    expect(config.landingFeetBodyM).toHaveLength(4);
    expect(config.landingFeetBodyM?.every((point) => Math.abs(point[2] - 0.075) < 1e-9)).toBe(true);
    expect(config.mass.attached.massKg).toBeCloseTo(build.reference.weight.nominal.value, 5);
    expect(config.vtx).toBeNull();
  });

  test('requires the wired and paired assigned channel with props removed and an empty cradle', () => {
    const nominal = assemble('guided', false, 'test-release');
    expect(rules.applyAction(nominal, { ...releaseCheck, channel: releaseChannel - 1 }))
      .toMatchObject({ ok: false, issues: [{ code: 'invalid-bench-setting' }] });
    expect(apply(nominal, releaseCheck).benchChecks).toContain('test-release');

    const free = { ...nominal, mode: 'free' } as const;
    const open = apply(free, { type: 'disconnect', connection: wire('receiver-pwm', 'pwm1') });
    expect(rules.applyAction(open, releaseCheck)).toMatchObject({ ok: false, issues: [{ code: 'incomplete-check' }] });
    const unbound = { ...free, benchChecks: [] };
    expect(rules.applyAction(unbound, releaseCheck)).toMatchObject({ ok: false, issues: [{ code: 'incomplete-check' }] });
    const loaded = apply(free, { type: 'place', placement: placement('payload') });
    expect(rules.applyAction(loaded, releaseCheck)).toMatchObject({ ok: false, issues: [{ code: 'invalid-bench-setting' }] });
    const propFitted = apply(free, { type: 'place', placement: placement('prop-fl') });
    expect(rules.applyAction(propFitted, releaseCheck)).toMatchObject({ ok: false, issues: [{ code: 'props-installed' }] });
  });

  test('keeps independent pairing and isolates altered servo wiring from flight control', () => {
    const nominal = assemble('free');
    const removedFlightReceiver = apply(nominal, { type: 'remove', partId: 'receiver' });
    const withoutFlightReceiver = rules.toPhysicalConfig(power(removedFlightReceiver));
    expect(withoutFlightReceiver.receiver).toBeNull();
    expect(withoutFlightReceiver.release?.mount).toMatchObject({ powered: true, signalConnected: true });

    const removedEr4 = apply(nominal, { type: 'remove', partId: 'receiver-pwm' });
    const withoutEr4 = rules.toPhysicalConfig(power(removedEr4));
    expect(withoutEr4.receiver).toMatchObject({ powered: true, signalConnected: true });
    expect(withoutEr4.release?.mount).toMatchObject({ powered: false, signalConnected: false });

    const pwm = wire('receiver-pwm', 'pwm1');
    const disconnected = apply(nominal, { type: 'disconnect', connection: pwm });
    const wrongOutput = apply(disconnected, { type: 'connect', connection: { ...pwm, from: { ...pwm.from, portId: 'pwm2' } } });
    const wrongOutputConfig = rules.toPhysicalConfig(power(wrongOutput));
    expect(wrongOutputConfig.receiver).toMatchObject({ powered: true, signalConnected: true });
    expect(wrongOutputConfig.release?.mount).toMatchObject({ powered: true, signalConnected: false });
    expect(wrongOutput.benchChecks).toContain('bind-receiver');
    expect(wrongOutput.benchChecks).not.toContain('test-release');
    const restored = apply(disconnected, { type: 'connect', connection: pwm });
    expect(rules.toPhysicalConfig(power(restored)).release?.mount.signalConnected).toBe(true);
    expect(restored.benchChecks).not.toContain('test-release');

    const removedFc = apply(nominal, { type: 'remove', partId: 'fc' });
    expect(removedFc.benchChecks).toContain('bind-receiver');
    expect(removedFc.benchChecks).not.toContain('test-release');
  });

  test('derives unloaded center and tensor from actual assembly and keeps the moved payload pose', () => {
    const nominal = assemble('free');
    const unloaded = apply(nominal, { type: 'remove', partId: 'payload' });
    const payload = placement('payload');
    const moved = { ...payload, poseBody: { ...payload.poseBody, positionM: [0.04, -0.018, 0.05] as const } };
    const loaded = apply(unloaded, { type: 'place', placement: moved });
    const attached = rules.toPhysicalConfig(loaded);
    const empty = rules.toPhysicalConfig(unloaded);
    expect(attached.release?.payloadPoseBody).toBe(moved.poseBody);
    expect(attached.mass.released).toEqual(empty.mass.attached);
    expect(attached.mass.attached.massKg - empty.mass.attached.massKg).toBeCloseTo(0.1, 10);
    expect(attached.mass.attached.centerOfMassBodyM).not.toEqual(empty.mass.attached.centerOfMassBodyM);
    expect(attached.mass.attached.inertiaAboutCenterKgM2).not.toEqual(empty.mass.attached.inertiaAboutCenterKgM2);
    expect(empty.release).toBeNull();
  });
});
