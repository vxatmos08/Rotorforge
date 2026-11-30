import { describe, expect, test } from 'vitest';
import type { PhysicalConfig, Plant, PlantInput, RcFrame, RotorConfig, SimOptions, Vec3 } from '../contracts';
import { build, releaseChannel } from '../data/build2';
import { createPlant } from './index';
import { add, cross, gravity, rotate, scale, subtract } from './math';

const options: SimOptions = { seed: 827, fixedStepS: 0.005, windWorldMPerS: [0, 0, 0] };
const neutral: RcFrame = { roll: 0, pitch: 0, yaw: 0, throttle: 0, channels: [], signalPresent: true, arm: true, safetyOff: true };
const switchOn = (channel: number): RcFrame => ({ ...neutral, channels: Array.from({ length: channel }, (_, index) => Number(index === channel - 1)) });
const releaseOn = switchOn(releaseChannel);
const landingFeet: readonly Vec3[] = [[0.045, 0.027, 0.075], [0.045, -0.027, 0.075], [-0.033, 0.027, 0.075], [-0.033, -0.027, 0.075]];

function config(): PhysicalConfig {
  const battery = build.parts.find((part) => part.id === 'battery')?.details;
  const motor = build.parts.find((part) => part.id === 'motor-fr')?.details;
  const esc = build.parts.find((part) => part.id === 'esc')?.details;
  const servo = build.mounts.find((mount) => mount.id === 'servo');
  const payload = build.mounts.find((mount) => mount.id === 'payload');
  const fc = build.mounts.find((mount) => mount.id === 'fc');
  if (battery?.kind !== 'battery' || motor?.kind !== 'motor' || esc?.kind !== 'esc' || !servo || !payload || !fc) {
    throw new Error('Incomplete Build 2 test configuration');
  }

  function rotor(position: keyof PhysicalConfig['rotors'], output: RotorConfig['wiredOutput']): RotorConfig {
    const id = `prop-${position.toLowerCase()}`;
    const prop = build.parts.find((part) => part.id === id)?.details;
    const mount = build.mounts.find((candidate) => candidate.id === id);
    if (prop?.kind !== 'prop' || !mount || motor?.kind !== 'motor' || esc?.kind !== 'esc') throw new Error(`Missing ${id}`);
    return { poseBody: mount.poseBody, motor: motor.spec, prop: prop.spec, spin: build.motorDirections[position],
      propInverted: false, propLoose: false, escCurrentLimitA: esc.currentLimitA.value, wiredOutput: output, powered: true };
  }

  const installed = { poseBody: fc.poseBody, attachment: 'normal', powered: true, signalConnected: true } as const;
  return {
    buildId: 'build2', battery: { spec: battery.spec, polarity: 'normal', initialChargeFraction: 1 },
    mass: {
      attached: { massKg: 0.7162, centerOfMassBodyM: [0, 0, 0], inertiaAboutCenterKgM2: [[0.003, 0, 0], [0, 0.0031, 0], [0, 0, 0.0048]] },
      released: { massKg: 0.6162, centerOfMassBodyM: [-0.0042, 0, -0.0081], inertiaAboutCenterKgM2: [[0.0027, 0, 0], [0, 0.0027, -0.0001], [0, -0.0001, 0.0047]] },
    },
    rotors: { FR: rotor('FR', 2), FL: rotor('FL', 4), RR: rotor('RR', 1), RL: rotor('RL', 3) },
    flightController: installed, receiver: installed, gpsCompass: null, downwardCamera: null, vtx: null, landingFeetBodyM: landingFeet,
    release: { mount: { ...installed, poseBody: servo.poseBody }, channel: releaseChannel, payloadPartId: 'payload', payloadPoseBody: payload.poseBody },
  };
}

function command(rc: RcFrame, duty: number, externalTorqueBodyNm?: Vec3): PlantInput {
  return { rc: { ...rc, throttle: duty }, actuators: { motors: { 1: duty, 2: duty, 3: duty, 4: duty }, servoChannels: {} },
    ...(externalTorqueBodyNm && { externalTorqueBodyNm }) };
}

function step(plant: Plant, input: PlantInput, count: number) {
  for (let i = 0; i < count; i += 1) plant.step(input);
}

describe('Build 2 fixed-step training release', () => {
  test('transfers mass, CG and inertia atomically while the airframe pose, velocity and IMU stay continuous', () => {
    const physical = config();
    if (!physical.release) throw new Error('Missing package');
    const plant = createPlant(physical, options);
    const control = createPlant(physical, options);
    expect(plant.readState().poseWorld.positionM).toEqual([0, 0, -0.075]);
    const torque: Vec3 = [0.003, 0.002, -0.002];
    const climb = command(neutral, 0.36, torque);
    for (const instance of [plant, control]) step(instance, climb, 125);
    expect(plant.readState()).toMatchObject({ grounded: false, crashed: false });
    const release = command(releaseOn, 0.36, torque);
    step(plant, release, 23);
    step(control, climb, 23);
    expect(plant.readState().mass).toEqual(physical.mass.attached);
    expect(plant.readState().payload.servoTravel).toBeCloseTo(23 / 24, 10);
    expect(plant.readState().payload.released).toBe(false);
    plant.step(release);
    control.step(climb);

    const detached = plant.readState();
    const retained = control.readState();
    expect(detached.payload).toMatchObject({ released: true, groundPositionWorldM: null, servoTravel: 1 });
    expect(detached.mass).toEqual(physical.mass.released);
    expect(detached.poseWorld).toEqual(retained.poseWorld);
    expect(detached.velocityWorldMPerS).toEqual(retained.velocityWorldMPerS);
    expect(detached.angularVelocityBodyRadPerS).toEqual(retained.angularVelocityBodyRadPerS);
    expect(plant.readSensors().gyroRadPerS).toEqual(control.readSensors().gyroRadPerS);
    const imu = plant.readSensors().accelMPerS2;
    const controlImu = control.readSensors().accelMPerS2;
    expect(imu && controlImu && Math.hypot(...subtract(imu, controlImu))).toBeLessThan(1e-10);

    const { poseWorld, angularVelocityBodyRadPerS: rateBody, velocityWorldMPerS: airframeVelocity } = detached;
    const offsetBody = physical.release.payloadPoseBody.positionM;
    const initial = add(poseWorld.positionM, rotate(poseWorld.orientation, offsetBody));
    const initialVelocity = add(airframeVelocity, rotate(poseWorld.orientation, cross(rateBody, offsetBody)));
    expect(detached.payload.poseWorld?.positionM).toEqual(initial);
    const dt = options.fixedStepS;
    const falling = add(initial, add(scale(initialVelocity, dt), [0, 0, 0.5 * gravity * dt ** 2]));
    plant.step(release);
    expect(plant.readState().payload.poseWorld?.positionM).toEqual(falling);

    step(plant, command(releaseOn, 0), 250);
    const landed = plant.readState().payload;
    expect(landed.groundPositionWorldM?.[2]).toBe(0);
    expect(landed.poseWorld?.positionM[2]).toBeLessThan(0);
    expect(landed.servoTravel).toBe(0);
    step(plant, release, 100);
    expect(plant.readState().mass).toEqual(physical.mass.released);
    expect(plant.readState().payload.groundPositionWorldM).toEqual(landed.groundPositionWorldM);
    expect(plant.readState().payload.poseWorld).toEqual(landed.poseWorld);
  });

  test('keeps the latch shut on the ground, with no propulsion, or without the matching live transmitter switch', () => {
    const ground = createPlant(config(), options);
    step(ground, { ...command(releaseOn, 0.12), actuators: { ...command(releaseOn, 0.12).actuators, servoChannels: { [releaseChannel]: 1 } } }, 80);
    expect(ground.readState()).toMatchObject({ grounded: true, payload: { released: false, servoTravel: 0 } });

    const plant = createPlant(config(), options);
    step(plant, command(neutral, 0.42), 130);
    expect(plant.readState().grounded).toBe(false);
    for (const [rc, duty] of [[switchOn(releaseChannel - 1), 0.36], [{ ...releaseOn, signalPresent: false }, 0.36],
      [{ ...releaseOn, arm: false }, 0.36], [{ ...releaseOn, safetyOff: false }, 0.36], [releaseOn, 0]] as const) {
      const input = command(rc, duty);
      step(plant, { ...input, actuators: { ...input.actuators, servoChannels: { [releaseChannel]: 1 } } }, 24);
      expect(plant.readState().payload).toMatchObject({ released: false, servoTravel: 0 });
    }
  });

  test('requires ER4 power and signal independently of the flight-control receiver', () => {
    const physical = config();
    const mechanism = physical.release;
    if (!mechanism) throw new Error('Missing package');
    for (const changes of [{ powered: false }, { signalConnected: false }]) {
      const plant = createPlant({ ...physical, release: { ...mechanism, mount: { ...mechanism.mount, ...changes } } }, options);
      step(plant, command(releaseOn, 0.36), 125);
      expect(plant.readState()).toMatchObject({ grounded: false, payload: { released: false, servoTravel: 0 } });
      expect(plant.readSensors().receiver).not.toBeNull();
    }
    const plant = createPlant({ ...physical, receiver: null }, options);
    step(plant, command(neutral, 0.36), 125);
    step(plant, command(releaseOn, 0.36), 24);
    expect(plant.readSensors().receiver).toBeNull();
    expect(plant.readState().payload.released).toBe(true);
  });
});
