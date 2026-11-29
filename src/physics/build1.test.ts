import { describe, expect, test } from 'vitest';
import type { PhysicalConfig, RcFrame, RotorConfig, SimOptions, Vec3 } from '../contracts';
import { build } from '../data/build1';
import { createPlant } from './index';
import { gravity } from './math';

const options: SimOptions = { fixedStepS: 0.005, seed: 827, windWorldMPerS: [0, 0, 0] };
const rc: RcFrame = { roll: 0, pitch: 0, yaw: 0, throttle: 0, channels: [], signalPresent: true, arm: false, safetyOff: true };
const mounted = { poseBody: { positionM: [0, 0, 0], orientation: [0, 0, 0, 1] },
  attachment: 'normal', powered: true, signalConnected: true } as const;

function buildConfig(charge = 1): PhysicalConfig {
  const pack = build.parts.find(({ id }) => id === 'battery')?.details;
  const motor = build.parts.find(({ id }) => id === 'motor-fr')?.details;
  const esc = build.parts.find(({ id }) => id === 'esc')?.details;
  if (pack?.kind !== 'battery' || motor?.kind !== 'motor' || esc?.kind !== 'esc') throw new Error('Missing bench hardware');

  function rotor(position: keyof PhysicalConfig['rotors'], output: RotorConfig['wiredOutput']): RotorConfig {
    const id = `prop-${position.toLowerCase()}`;
    const part = build.parts.find((candidate) => candidate.id === id)?.details;
    const mount = build.mounts.find((candidate) => candidate.id === id);
    if (!mount || part?.kind !== 'prop' || motor?.kind !== 'motor' || esc?.kind !== 'esc') throw new Error(`Missing ${id} data`);
    return { poseBody: mount.poseBody, powered: true, motor: motor.spec, prop: part.spec, spin: build.motorDirections[position],
      propInverted: false, propLoose: false, escCurrentLimitA: esc.currentLimitA.value, wiredOutput: output };
  }

  const mass = {
    massKg: build.reference.weight.nominal.value,
    centerOfMassBodyM: [0, 0, -0.023],
    inertiaAboutCenterKgM2: [[0.0014, 0, 0], [0, 0.0017, 0], [0, 0, 0.0026]],
  } as const;
  return { buildId: 'build1', mass: { attached: mass, released: mass }, battery: { spec: pack.spec, polarity: 'normal', initialChargeFraction: charge },
    rotors: { FR: rotor('FR', 2), FL: rotor('FL', 4), RR: rotor('RR', 1), RL: rotor('RL', 3) }, flightController: mounted, receiver: mounted,
    gpsCompass: null, downwardCamera: null, vtx: { mount: mounted, antennaConnected: true }, release: null };
}

function plantInput(duty: number, externalForceWorldN?: Vec3) {
  return { rc, actuators: { motors: { 1: duty, 2: duty, 3: duty, 4: duty }, servoChannels: {} },
    ...(externalForceWorldN && { externalForceWorldN }) };
}

const thrust = (plant: ReturnType<typeof createPlant>) => Object.values(plant.readState().motorThrustN).reduce((sum, n) => sum + n, 0);

describe('Build 1 fixed-step plant', () => {
  test('matches static full-throttle thrust and current bands with pack sag', () => {
    const config = buildConfig();
    const plant = createPlant(config, options);
    const wetWeight = gravity * config.mass.attached.massKg;
    for (let i = 0; i < 150; i += 1) {
      const state = plant.readState();
      const restraint = thrust(plant) - wetWeight - 32 * state.velocityWorldMPerS[2] + 25 * (-0.003 - state.poseWorld.positionM[2]);
      plant.step(plantInput(1, [0, 0, restraint]));
    }
    const { fullThrottleCurrent, thrust: staticThrust } = build.reference;
    const { currentA, voltageV } = plant.readState().battery;
    expect(thrust(plant)).toBeGreaterThan(staticThrust.min);
    expect(thrust(plant)).toBeLessThan(staticThrust.max);
    expect(currentA).toBeGreaterThan(fullThrottleCurrent.min);
    expect(currentA).toBeLessThan(fullThrottleCurrent.max);
    expect(voltageV).toBeCloseTo(25.2 - currentA * 0.016, 0);
  });

  test('generates hover thrust and current near the frozen duty at 75% charge', () => {
    const config = buildConfig(0.75);
    const plant = createPlant(config, options);
    const { hoverCurrent, hoverThrottle } = build.reference;
    const weight = gravity * config.mass.attached.massKg;
    for (let i = 0; i < 120; i += 1) {
      const state = plant.readState();
      plant.step(plantInput(hoverThrottle.nominal.value, [0, 0, thrust(plant) - weight - 25 * state.velocityWorldMPerS[2]]));
    }
    expect(thrust(plant)).toBeCloseTo(weight, 1);
    expect(plant.readState().battery.currentA).toBeGreaterThan(hoverCurrent.min);
    expect(plant.readState().battery.currentA).toBeLessThan(hoverCurrent.max);
  });

  test('keeps numbered outputs, actual spin and prop handedness independent', () => {
    const config = buildConfig();
    const nominal = createPlant(config, options);
    const wrong = createPlant({ ...config, rotors: { ...config.rotors, FR: { ...config.rotors.FR, spin: 'cw' } } }, options);
    const input = { ...plantInput(0), actuators: { motors: { 1: 0, 2: 0.3, 3: 0, 4: 0 }, servoChannels: {} } };
    for (const plant of [nominal, wrong]) plant.step(input);
    expect(nominal.readState().motorRpm).toMatchObject({ FL: 0, RR: 0, RL: 0 });
    expect(nominal.readState().motorThrustN.FR).toBeGreaterThan(0);
    expect(wrong.readState().motorThrustN.FR).toBeLessThan(0);
  });

  test('integrates reported current and voltage and repeats a seeded sensor trace', () => {
    function run(seed: number) {
      const plant = createPlant(buildConfig(), { ...options, seed });
      let charge = 0;
      let energy = 0;
      for (let i = 0; i < 600; i += 1) {
        plant.step(plantInput(i < 150 ? 0.1 : 0.28));
        const battery = plant.readState().battery;
        charge += battery.currentA * options.fixedStepS;
        energy += battery.voltageV * battery.currentA * options.fixedStepS;
      }
      const state = plant.readState();
      expect(state.timeS).toBe(3);
      expect(state.battery.chargeUsedC).toBeCloseTo(charge, 10);
      expect(state.battery.energyUsedJ).toBeCloseTo(energy, 10);
      expect(state.battery.chargeFraction).toBeCloseTo(1 - charge / 4680, 10);
      expect(Math.hypot(...state.poseWorld.orientation)).toBeCloseTo(1, 10);
      const sensors = plant.readSensors();
      expect(plant.readSensors()).toBe(sensors);
      return { state, sensors };
    }
    const result = run(827);
    expect(run(827)).toEqual(result);
    expect(run(828).sensors.gyroRadPerS).not.toEqual(result.sensors.gyroRadPerS);
  });

  test('uses FC local axes and gates GPS, receiver and video on connection', () => {
    const config = buildConfig();
    const yaw90 = [0, 0, Math.SQRT1_2, Math.SQRT1_2] as const;
    const plant = createPlant({ ...config, flightController: { ...mounted, poseBody: { ...mounted.poseBody, orientation: yaw90 } },
      receiver: { ...mounted, signalConnected: false }, vtx: { mount: mounted, antennaConnected: false } }, options);
    for (let i = 0; i < 70; i += 1) {
      plant.step({ ...plantInput(0.48), externalTorqueBodyNm: [i > 60 ? 0.04 : 0, 0, 0] });
    }
    const { gyroRadPerS, receiver, gps } = plant.readSensors();
    const [rollRate, pitchRate] = plant.readState().angularVelocityBodyRadPerS;
    expect(rollRate).toBeGreaterThan(0.5);
    expect(gyroRadPerS?.[1]).toBeCloseTo(-rollRate, 1);
    expect(gyroRadPerS?.[0]).toBeCloseTo(pitchRate, 1);
    expect(receiver).toBeNull();
    expect(gps).toBeNull();
    expect(plant.readState()).toMatchObject({ damage: ['vtx'], videoAvailable: false });
  });

  test('disconnects the output bus after sustained undervoltage and detects reversed power', () => {
    const config = buildConfig(0.02);
    if (!config.battery) throw new Error('Missing pack');
    const reversed = createPlant({ ...config, battery: { ...config.battery, polarity: 'reversed' } }, options);
    reversed.step(plantInput(1));
    expect(reversed.readState()).toMatchObject({ damage: ['power-system'], videoAvailable: false });
    expect(thrust(reversed)).toBe(0);
    expect(reversed.readSensors().gyroRadPerS).toBeNull();

    const low = createPlant(config, options);
    const cutoff = config.battery.spec.cutoffPerCellV.value * config.battery.spec.cells.value;
    for (let i = 0; i < 190; i += 1) low.step(plantInput(0));
    expect(low.readState().battery.voltageV).toBeGreaterThan(0);
    expect(low.readState().battery.voltageV).toBeLessThan(cutoff);
    for (let i = 0; i < 15; i += 1) low.step(plantInput(0));
    expect(low.readState().battery).toMatchObject({ voltageV: 0, currentA: 0 });
    expect(low.readSensors().receiver).toBeNull();
  });
});
