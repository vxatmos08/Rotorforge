import { describe, expect, it } from 'vitest';
import type { AssemblyStep } from '../../contracts';
import { benchPartIds, build, practiceTarget, releaseChannel, releasePwmOutput } from './index';

const benchIds: ReadonlySet<string> = new Set(benchPartIds);
const stepById = new Map(build.assemblySteps.map((step) => [step.id, step]));

function completedSteps(reverse: boolean): readonly string[] {
  const completed = new Set<string>();
  const remaining = [...build.assemblySteps];
  if (reverse) remaining.reverse();
  while (remaining.length > 0) {
    const index = remaining.findIndex((step) => step.prerequisites.every((id) => completed.has(id)));
    if (index < 0) throw new Error('Incomplete or cyclic Build 2 prerequisites');
    const [step] = remaining.splice(index, 1);
    if (!step) throw new Error('Missing Build 2 step');
    completed.add(step.id);
  }
  return [...completed];
}

describe('Build 2 catalog and guided plan', () => {
  it('pairs all installed parts with mounts, and excludes the spare pack and shared bench gear', () => {
    const installed = build.parts.filter(({ id }) => !benchIds.has(id));
    expect(build.mounts.map(({ id }) => id).sort()).toEqual(installed.map(({ id }) => id).sort());
    expect(new Set(build.parts.map(({ id }) => id)).size).toBe(build.parts.length);
    expect(build.parts.filter(({ details }) => details.kind === 'motor')).toHaveLength(4);
    expect(build.parts.filter(({ id }) => id.startsWith('guard-'))).toHaveLength(4);
    expect(build.parts.filter(({ details }) => details.kind === 'prop')).toHaveLength(4);
    expect(build.parts.filter(({ details }) => details.kind === 'battery')).toHaveLength(2);
    expect(installed.reduce((total, part) => total + part.massKg.value, 0)).toBeCloseTo(build.reference.weight.nominal.value, 8);
    expect(build.sizeClass).toBe('7-inch frame / 5-inch props');
    expect(build.wheelbaseM.value).toBeCloseTo(0.295);
  });

  it('defines unique wiring endpoints with compatible signals and separates PWM release from CRSF controls', () => {
    const endpoints = new Set<string>();
    for (const { from, to } of build.expectedConnections) {
      const source = build.parts.find(({ id }) => id === from.partId)?.ports.find(({ id }) => id === from.portId);
      const destination = build.parts.find(({ id }) => id === to.partId)?.ports.find(({ id }) => id === to.portId);
      expect(source).toBeDefined();
      expect(destination).toBeDefined();
      expect(source?.signal).toBe(destination?.signal);
      expect(source?.polarity).toBe(destination?.polarity);
      endpoints.add(`${from.partId}.${from.portId}>${to.partId}.${to.portId}`);
    }
    expect(endpoints.size).toBe(build.expectedConnections.length);
    expect(endpoints).toContain('receiver.tx>fc.r2');
    expect(endpoints).toContain('fc.t2>receiver.rx');
    expect(endpoints).toContain(`receiver-pwm.${releasePwmOutput}>servo.signal`);
    expect(build.parts.find(({ id }) => id === 'receiver-pwm')?.function).toContain('telemetry disabled');
  });

  it('accepts distinct topological orders with the empty cradle check before loading or fitting props', () => {
    const forward = completedSteps(false);
    const reverse = completedSteps(true);
    expect(forward).toHaveLength(build.assemblySteps.length);
    expect(reverse).not.toEqual(forward);
    expect(reverse.at(-1)).toBe('power-on');
    for (const order of [forward, reverse]) {
      const releaseIndex = order.indexOf('test-release');
      expect(releaseIndex).toBeGreaterThan(order.indexOf('bind-receiver'));
      expect(releaseIndex).toBeLessThan(order.indexOf('place-payload'));
      const propSteps = order.filter((id) => id.startsWith('place-prop-'));
      expect(propSteps).toHaveLength(4);
      propSteps.forEach((step) => expect(order.indexOf(step)).toBeGreaterThan(releaseIndex));
    }
    expect(stepById.get('test-release')?.action).toEqual({ type: 'test-release', channel: releaseChannel });
    const missionSteps = build.missions.flatMap(({ steps }) => steps);
    expect(new Set(missionSteps)).toEqual(new Set(stepById.keys()));
    expect(missionSteps).toHaveLength(stepById.size);
    const seen = new Set<string>();
    for (const id of missionSteps) {
      const step: AssemblyStep | undefined = stepById.get(id);
      expect(step?.prerequisites.every((prerequisite) => seen.has(prerequisite))).toBe(true);
      seen.add(id);
    }
  });

  it('freezes the performance bands and places the practice marker on the simulated ground', () => {
    const bands = build.reference;
    expect(Object.values(bands).map(({ nominal }) => nominal.value)).toEqual([0.7162, 63.1, 104.8, 0.299, 5.11, 1005]);
    const tolerances = {
      weight: 0.05, thrust: 0.10, fullThrottleCurrent: 0.15, hoverThrottle: 0.20, hoverCurrent: 0.15, flightTime: 0.20,
    } as const;
    for (const metric of Object.keys(tolerances) as (keyof typeof tolerances)[]) {
      const { min, max, nominal, condition } = bands[metric];
      expect(nominal.evidence.kind).toBe('estimated');
      expect(condition.length).toBeGreaterThan(0);
      expect(min).toBeCloseTo(nominal.value * (1 - tolerances[metric]), 8);
      expect(max).toBeCloseTo(nominal.value * (1 + tolerances[metric]), 8);
    }
    expect(practiceTarget.centerWorldM[2]).toBe(0);
    expect(practiceTarget.radiusM).toBeGreaterThan(0);
  });
});
