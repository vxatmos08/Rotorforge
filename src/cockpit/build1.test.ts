import { expect, test } from 'vitest';
import type { RcFrame, SimClient, SimWorkerRequest, SimWorkerResponse } from '../contracts';
import { defaultFcSettings } from '../fc/build1';
import { rules } from '../rules/build1';
import { startFlightSession } from './index';
import { defaultMapping, mapAxis } from './input';

test('calibrated axis ranges use different slopes about the measured center and clamp at the endpoints', () => {
  const axis = { axis: 3, reverse: false, min: -0.8, center: 0.2, max: 0.9 };
  expect(mapAxis(0.2, axis)).toBe(0);
  expect(mapAxis(-0.3, axis)).toBeCloseTo(-mapAxis(0.55, axis), 10);
  expect(mapAxis(-1, axis)).toBe(-1);
  expect(mapAxis(1, { ...axis, reverse: true })).toBe(-1);
  expect(mapAxis(0, { ...axis, max: -1 })).toBe(0);
});

test('USB throttle uses a unipolar range and rejects nonfinite input', () => {
  const throttle = defaultMapping().throttle;
  expect(mapAxis(1, throttle, true)).toBe(0);
  expect(mapAxis(-1, throttle, true)).toBe(1);
  expect(mapAxis(0, throttle, true)).toBe(0.5);
  expect(mapAxis(NaN, throttle, true)).toBe(0);
});

test('cockpit keeps the latest input until ready, limits pending steps, and disposes the transport session', () => {
  const sent: SimWorkerRequest[] = [];
  let listener: ((response: SimWorkerResponse) => void) | undefined;
  const sim: SimClient = {
    send(request) { sent.push(request); },
    subscribe(next) {
      listener = next;
      return () => { listener = undefined; };
    },
  };
  const config = rules.toPhysicalConfig(rules.createAssembly('free'));
  const session = startFlightSession(sim, config, defaultFcSettings, () => {}, () => {});
  const disconnected: RcFrame = {
    roll: 0, pitch: 0, yaw: 0, throttle: 0, channels: [], arm: false, safetyOff: false, signalPresent: false,
  };
  session.input(disconnected);
  session.advance(0.05);
  expect(sent.map(({ type }) => type)).toEqual(['init']);
  listener?.({ type: 'ready' });
  expect(sent.at(-1)).toEqual({ type: 'input', rc: disconnected });
  session.advance(0.5);
  session.advance(0.5);
  expect(sent.filter(({ type }) => type === 'advance')).toEqual([{ type: 'advance', steps: 15 }]);
  listener?.({ type: 'error', message: 'Simulation stopped.' });
  session.advance(0.1);
  expect(sent.filter(({ type }) => type === 'advance')).toHaveLength(1);
  session.dispose();
  expect(listener).toBeUndefined();
  expect(sent.at(-1)).toEqual({ type: 'dispose' });
});
