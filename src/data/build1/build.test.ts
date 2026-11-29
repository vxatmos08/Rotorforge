import { describe, expect, it } from 'vitest';
import type { PerformanceMetric } from '../../contracts';
import { benchPartIds, build } from './index';
import { reference } from './reference';

describe('Build 1 data', () => {
  it('has distinct flight and bench inventory and four correctly handed rotors', () => {
    const parts = new Map(build.parts.map((part) => [part.id, part]));
    const mounts = new Map(build.mounts.map((mount) => [mount.id, mount]));
    expect(parts.size).toBe(build.parts.length);
    expect(mounts.size).toBe(build.mounts.length);
    expect(benchPartIds).toEqual(['battery-spare', 'radio', 'goggles', 'charger']);
    expect([...parts.keys()].filter((id) => !mounts.has(id))).toEqual(benchPartIds);
    expect([...mounts.keys()].every((id) => parts.has(id))).toBe(true);
    expect(parts.get('battery')?.details).toEqual(parts.get('battery-spare')?.details);
    expect(build.motorOrder).toEqual({ 1: 'RR', 2: 'FR', 3: 'RL', 4: 'FL' });
    expect(build.motorDirections).toEqual({ RR: 'cw', FR: 'ccw', RL: 'ccw', FL: 'cw' });
    for (const position of Object.values(build.motorOrder)) {
      const suffix = position.toLowerCase();
      const prop = parts.get(`prop-${suffix}`)?.details;
      expect(prop).toMatchObject({ kind: 'prop', spec: { handedness: build.motorDirections[position] } });
      const rotor = mounts.get(`motor-${suffix}`);
      expect(rotor?.identifiedMotorPosition).toBe(position);
      if (!rotor) throw new Error(`Missing rotor ${position}`);
      expect(Math.hypot(...rotor.poseBody.positionM.slice(0, 2)) * 2).toBeCloseTo(build.wheelbaseM.value, 10);
    }
  });

  it('uses valid matching endpoints and crosses the receiver data lines', () => {
    const parts = new Map(build.parts.map((part) => [part.id, part]));
    const endpoints = build.expectedConnections.map(({ from, to }) => `${from.partId}.${from.portId} → ${to.partId}.${to.portId}`);
    expect(new Set(endpoints).size).toBe(endpoints.length);
    expect(endpoints).toEqual(expect.arrayContaining([
      'battery.xt60-positive → esc.vbat', 'battery.xt60-negative → esc.gnd',
      'fc.t2 → receiver.rx', 'receiver.tx → fc.r2',
      'camera.video → fc.cam', 'fc.vtx → vtx.video', 'vtx.mmcx → antenna.mmcx',
    ]));
    expect(build.expectedConnections.filter(({ from }) => from.partId === 'esc' && from.portId.startsWith('m'))).toHaveLength(12);
    for (const part of build.parts) expect(new Set(part.ports.map(({ id }) => id)).size).toBe(part.ports.length);
    for (const { from, to } of build.expectedConnections) {
      const output = parts.get(from.partId)?.ports.find(({ id }) => id === from.portId);
      const input = parts.get(to.partId)?.ports.find(({ id }) => id === to.portId);
      if (!output || !input) throw new Error(`Missing endpoint from ${from.partId}.${from.portId} to ${to.partId}.${to.portId}`);
      expect(output.signal).toBe(input.signal);
      expect(output.polarity).toBe(input.polarity);
      expect(output.direction).not.toBe('input');
      expect(input.direction).not.toBe('output');
      expect(output.nominalVoltageV?.value).toBe(input.nominalVoltageV?.value);
    }
  });

  it('lists a complete topological assembly order and checks all motors before fitting props', () => {
    const completed = new Set<string>();
    const missionSteps = build.missions.flatMap(({ steps }) => steps);
    expect(build.missions).toHaveLength(6);
    expect(missionSteps).toHaveLength(build.assemblySteps.length);
    expect(new Set(missionSteps)).toEqual(new Set(build.assemblySteps.map(({ id }) => id)));
    for (const step of build.assemblySteps) {
      expect(completed.has(step.id)).toBe(false);
      expect(step.prerequisites.every((prerequisite) => completed.has(prerequisite))).toBe(true);
      if (step.id.startsWith('place-prop-')) {
        expect(step.prerequisites).toEqual(['motor-test-1', 'motor-test-2', 'motor-test-3', 'motor-test-4']);
      }
      completed.add(step.id);
    }
    expect(build.assemblySteps.at(-1)?.action).toEqual({ type: 'power', enabled: true });
  });

  it('freezes evidence-labelled bands within the specified deviations', () => {
    const tolerance: Readonly<Record<PerformanceMetric, number>> = {
      weight: 0.05, thrust: 0.10, fullThrottleCurrent: 0.15, hoverThrottle: 0.20, hoverCurrent: 0.15, flightTime: 0.20,
    };
    expect(build.reference).toBe(reference);
    for (const metric of Object.keys(tolerance) as PerformanceMetric[]) {
      const band = reference[metric];
      expect(band.nominal.value).toBeGreaterThan(0);
      expect(band.min).toBeCloseTo(band.nominal.value * (1 - tolerance[metric]), 10);
      expect(band.max).toBeCloseTo(band.nominal.value * (1 + tolerance[metric]), 10);
      expect(band.nominal.evidence.kind).toBe('estimated');
      expect(band.condition.length).toBeGreaterThan(20);
    }
    const flightMass = build.parts.filter(({ id }) => build.mounts.some((mount) => mount.id === id))
      .reduce((sum, { massKg }) => sum + massKg.value, 0);
    expect(flightMass).toBeCloseTo(reference.weight.nominal.value, 10);
  });
});
