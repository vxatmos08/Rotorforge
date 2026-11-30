import { describe, expect, test } from 'vitest';
import { build, practiceTarget, releaseChannel, releasePwmOutput } from '../../src/data/build2';
import { reference } from '../../src/data/build2/reference';
import { assemblyOrder, stepAction, wire } from './build2-fixtures';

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
