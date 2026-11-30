import { expect, test, vi } from 'vitest';
import type { PhysicalConfig, RcFrame, SimClient, SimSnapshot, SimWorkerRequest, SimWorkerResponse } from '../contracts';
import { practiceTarget, releaseChannel } from '../data/build2';
import { defaultFcSettings } from '../fc/build2';
import { rules } from '../rules/build2';
import { releaseStatus, startFlightSession } from './index';
import { createRcInput } from './input';

const pose = { positionM: [0, 0, -1], orientation: [0, 0, 0, 1] } as const;
const armedRc: RcFrame = {
  roll: 0, pitch: 0, yaw: 0, throttle: 0.3, channels: [-1], signalPresent: true, arm: true, safetyOff: true,
};
const release = {
  channel: releaseChannel, payloadPartId: 'payload', payloadPoseBody: pose,
  mount: { attachment: 'normal', powered: true, signalConnected: true, poseBody: pose },
} as const satisfies NonNullable<PhysicalConfig['release']>;

const sample: SimSnapshot = {
  state: {
    timeS: 2, poseWorld: pose, velocityWorldMPerS: [0, 0, 0], angularVelocityBodyRadPerS: [0, 0, 0],
    mass: { massKg: 0.7162, centerOfMassBodyM: [0, 0, 0], inertiaAboutCenterKgM2: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] },
    motorRpm: { FR: 0, FL: 0, RR: 0, RL: 0 }, motorThrustN: { FR: 0, FL: 0, RR: 0, RL: 0 },
    battery: { voltageV: 24, currentA: 0, chargeFraction: 1, chargeUsedC: 0, energyUsedJ: 0 },
    payload: { released: false, groundPositionWorldM: null, servoTravel: 0 }, damage: [], videoAvailable: false,
    grounded: false, crashed: false,
  },
  sensors: {
    timeS: 2, gyroRadPerS: null, accelMPerS2: null, baroAltitudeM: null, magnetometerT: null, gps: null,
    receiver: armedRc, batteryVoltageV: 24, camera: null,
  },
  controller: {
    actuators: { motors: { 1: 0.3, 2: 0.3, 3: 0.3, 4: 0.3 }, servoChannels: {} },
    armed: true, mode: 'angle', armingIssues: [], failsafeActive: false, waypointIndex: null, marker: null,
  },
};

function cockpitSession(path: PhysicalConfig['release'] = release) {
  const sent: SimWorkerRequest[] = [];
  let listener: ((response: SimWorkerResponse) => void) | undefined;
  const sim: SimClient = {
    send: (request) => { sent.push(request); },
    subscribe: (next) => { listener = next; return () => { listener = undefined; }; },
  };
  const config = { ...rules.toPhysicalConfig(rules.createAssembly('free')), release: path };
  const session = startFlightSession(sim, config, defaultFcSettings, () => {}, () => {});
  listener?.({ type: 'ready' });
  return {
    session,
    latestInput: () => [...sent].reverse().find((request) => request.type === 'input'),
    sendState: (state: SimSnapshot['state']) => listener?.({ type: 'snapshot', snapshot: { ...sample, state } }),
  };
}

test('an airborne manual release sends CH7 across the simulated sweep and preserves other transmitter input', () => {
  const { session, latestInput, sendState } = cockpitSession();
  session.input(armedRc);
  sendState(sample.state);
  session.release();
  expect(latestInput()?.rc.channels[releaseChannel - 1]).toBe(1);
  expect(latestInput()?.rc.channels[0]).toBe(-1);

  sendState({ ...sample.state, timeS: 2.1 });
  session.input({ ...armedRc, roll: 0.2 });
  expect(latestInput()?.rc.roll).toBe(0.2);
  expect(latestInput()?.rc.channels[releaseChannel - 1]).toBe(1);

  sendState({ ...sample.state, timeS: 2.12, payload: { released: true, groundPositionWorldM: null } });
  expect(latestInput()?.rc.channels).toEqual(armedRc.channels);
  session.release();
  expect(latestInput()?.rc.channels).toEqual(armedRc.channels);
  session.dispose();
});

test('manual release requires an airborne armed craft with its link and clears on timeout or signal loss', () => {
  const { session, latestInput, sendState } = cockpitSession();
  session.input(armedRc);
  sendState({ ...sample.state, grounded: true });
  session.release();
  expect(latestInput()?.rc.channels).toEqual(armedRc.channels);

  sendState(sample.state);
  session.release();
  sendState({ ...sample.state, timeS: 2.25 });
  expect(latestInput()?.rc.channels).toEqual(armedRc.channels);

  session.release();
  expect(latestInput()?.rc.channels[releaseChannel - 1]).toBe(1);
  session.input({ ...armedRc, signalPresent: false });
  expect(latestInput()?.rc.channels).toEqual(armedRc.channels);
  session.input(armedRc);
  expect(latestInput()?.rc.channels).toEqual(armedRc.channels);
  session.dispose();

  const disconnected = cockpitSession({ ...release, mount: { ...release.mount, signalConnected: false } });
  disconnected.session.input(armedRc);
  disconnected.sendState(sample.state);
  disconnected.session.release();
  expect(disconnected.latestInput()?.rc.channels).toEqual(armedRc.channels);
  disconnected.session.dispose();
});

test('release status distinguishes servo movement, free fall, and contact inside or outside the mark', () => {
  const status = (payload: SimSnapshot['state']['payload']) => releaseStatus({ ...sample, state: { ...sample.state, payload } }, armedRc, release);
  expect(status({ released: false, groundPositionWorldM: null, servoTravel: 0.5 })).toBe('Latch opening.');
  expect(status({ released: true, groundPositionWorldM: null })).toBe('Package released.');
  expect(status({ released: true, groundPositionWorldM: practiceTarget.centerWorldM })).toBe('Package landed on the practice marker.');
  expect(status({ released: true, groundPositionWorldM: [0, 0, 0] })).toBe('Package landed outside the practice marker.');
});

test('a mapped gamepad button submits one manual request per fresh press', () => {
  const pad = { connected: true, axes: [0, 1, 0, 0], buttons: [{ pressed: true }] };
  const document = Object.assign(new EventTarget(), { hidden: false });
  let frame: FrameRequestCallback | undefined;
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', document);
  vi.stubGlobal('navigator', { getGamepads: () => [pad] });
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => { frame = next; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  const onRelease = vi.fn();
  const input = createRcInput(() => {}, onRelease);
  try {
    input.selectGamepad(0);
    input.setReleaseButton(0);
    frame?.(performance.now());
    expect(onRelease).not.toHaveBeenCalled();
    pad.buttons = [{ pressed: false }];
    frame?.(performance.now());
    pad.buttons = [{ pressed: true }];
    frame?.(performance.now());
    frame?.(performance.now());
    expect(onRelease).toHaveBeenCalledTimes(1);
    pad.connected = false;
    frame?.(performance.now());
    pad.connected = true;
    frame?.(performance.now());
    expect(onRelease).toHaveBeenCalledTimes(1);
  } finally {
    input.dispose();
    vi.unstubAllGlobals();
  }
});
