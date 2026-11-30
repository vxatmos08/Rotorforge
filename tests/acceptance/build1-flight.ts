import type { FcOutput, FcSettings, PlantInput, RcFrame, SimState, Vec3 } from '../../src/contracts';
import { reference } from '../../src/data/build1/reference';
import { options, positions } from './build1-fixtures';
import type { loadFlight } from './build1-fixtures';

type FlightModules = Awaited<ReturnType<typeof loadFlight>>;
type PhysicalConfig = Parameters<FlightModules['createPlant']>[0];

export const neutralRc: RcFrame = {
  roll: 0, pitch: 0, yaw: 0, throttle: 0, arm: false, safetyOff: true, signalPresent: true, channels: [],
};
export const uniformMotors = (command: number) => ({ motors: { 1: command, 2: command, 3: command, 4: command }, servoChannels: {} });
export const stepsFor = (seconds: number) => Math.round(seconds / options.fixedStepS);
const degrees = (radians: number) => radians * 180 / Math.PI;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export const altitude = (state: SimState) => -state.poseWorld.positionM[2];

export function attitude(state: SimState) {
  const [x, y, z, w] = state.poseWorld.orientation;
  return {
    tilt: degrees(Math.acos(clamp(1 - 2 * (x * x + y * y), -1, 1))),
    roll: degrees(Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y))),
    pitch: degrees(Math.asin(clamp(2 * (w * y - z * x), -1, 1))),
    yaw: degrees(Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z))),
  };
}

export function startFlight(modules: FlightModules, config: PhysicalConfig, overrides: Partial<FcSettings> = {}) {
  const plant = modules.createPlant(config, options);
  const controller = modules.createController(config.buildId, options.fixedStepS);
  const settings: FcSettings = { ...modules.defaults, mode: 'angle', failsafe: 'disarm', ...overrides };
  const tick = (input: Partial<RcFrame>, external?: Pick<PlantInput, 'externalTorqueBodyNm' | 'externalForceWorldN'>) => {
    const rc = { ...neutralRc, ...input };
    const output = controller.step(plant.readSensors(), settings);
    plant.step({ rc, actuators: output.actuators, ...external });
    return { output, state: plant.readState() };
  };
  const advance = (seconds: number, input: Partial<RcFrame>) => {
    const samples = [];
    for (let i = 0; i < stepsFor(seconds); i += 1) samples.push(tick(input));
    return samples;
  };
  const arm = () => {
    advance(0.3, neutralRc);
    return advance(0.3, { arm: true }).at(-1);
  };
  return { plant, tick, advance, arm };
}

export type FlightSample = ReturnType<ReturnType<typeof startFlight>['tick']>;

export function makeHoverPilot(aircraft: Pick<ReturnType<typeof startFlight>, 'plant' | 'tick'>, trim = reference.hoverThrottle.nominal.value) {
  return (targetAltitudeM: number, controls: Partial<RcFrame> = {}, external?: Pick<PlantInput, 'externalTorqueBodyNm'>) => {
    const state = aircraft.plant.readState();
    const error = targetAltitudeM - altitude(state);
    trim = clamp(trim + 0.075 * error * options.fixedStepS, 0.08, 0.65);
    const throttle = clamp(trim + 0.18 * error + 0.15 * state.velocityWorldMPerS[2], 0.02, 0.8);
    return aircraft.tick({ arm: true, throttle, ...controls }, external);
  };
}

export const averageMotorCommand = (output: FcOutput) => Object.values(output.actuators.motors).reduce((sum, motor) => sum + motor, 0) / 4;
export const totalThrust = (state: SimState) => Object.values(state.motorThrustN).reduce((sum, thrust) => sum + Math.abs(thrust), 0);
export const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export function hoverSamples(modules: FlightModules, config: PhysicalConfig, trim = reference.hoverThrottle.nominal.value) {
  const aircraft = startFlight(modules, config);
  if (!aircraft.arm()?.output.armed) throw new Error('Hover reference requires an armed and correctly configured aircraft');
  const pilot = makeHoverPilot(aircraft, trim);
  const samples: FlightSample[] = [];
  for (let i = 0; i < stepsFor(12); i += 1) {
    const sample = pilot(1.25);
    if (i >= stepsFor(10)) samples.push(sample);
  }
  return samples;
}

export function staticBench(createPlant: FlightModules['createPlant'], config: PhysicalConfig) {
  const battery = config.battery;
  const fullCell = battery?.spec.openCircuitCurve.at(-1)?.perCellV;
  if (!battery || !fullCell) throw new Error('Static bench requires the full flight pack');
  // The reference specifies constant fresh OCV. Keep pack sag and all motor/prop hardware active.
  const plant = createPlant({ ...config, battery: { ...battery, initialChargeFraction: 1, spec: {
    ...battery.spec, openCircuitCurve: battery.spec.openCircuitCurve.map((point) => ({ ...point, perCellV: fullCell })),
  } } }, options);
  const [anchorX, anchorY, anchorZ] = plant.readState().poseWorld.positionM;
  const commands = uniformMotors(1);
  const samples: SimState[] = [];
  for (let i = 0; i < stepsFor(0.75); i += 1) {
    const current = plant.readState();
    const { massKg, centerOfMassBodyM: [comX, comY], inertiaAboutCenterKgM2: inertia } = current.mass;
    const [x, y, z, w] = current.poseWorld.orientation;
    const [px, py, pz] = current.poseWorld.positionM;
    const [vx, vy, vz] = current.velocityWorldMPerS;
    const thrust = totalThrust(current);

    // The stand reacts the prior sample's weight and thrust, with a damped spring on each world axis.
    const translation = (displacement: number, speed: number) => massKg * (30 ** 2 * displacement - 2 * 30 * speed);
    const externalForceWorldN: Vec3 = [
      thrust * 2 * (x * z + w * y) + translation(anchorX - px, vx),
      thrust * 2 * (y * z - w * x) + translation(anchorY - py, vy),
      thrust * (1 - 2 * (x * x + y * y)) - 9.80665 * massKg + translation(anchorZ - pz, vz),
    ];

    // React the moment from the measured upright rotor forces about the real center of mass.
    // Damping and a restoring couple hold all three axes near level across the one-step reaction delay.
    let reactionRoll = 0;
    let reactionPitch = 0;
    for (const position of positions) {
      const [rotorX, rotorY] = config.rotors[position].poseBody.positionM;
      const force = current.motorThrustN[position];
      reactionRoll += (rotorY - comY) * force;
      reactionPitch -= (rotorX - comX) * force;
    }
    const rotation = (axis: 0 | 1 | 2, quaternionComponent: number) => {
      const angleError = -2 * (w < 0 ? -1 : 1) * quaternionComponent;
      const rate = current.angularVelocityBodyRadPerS[axis];
      return inertia[axis][axis] * (55 ** 2 * angleError - 2 * 55 * rate);
    };
    const externalTorqueBodyNm: Vec3 = [reactionRoll + rotation(0, x), reactionPitch + rotation(1, y), rotation(2, z)];
    plant.step({ rc: neutralRc, actuators: commands, externalForceWorldN, externalTorqueBodyNm });
    if (i >= stepsFor(0.5)) samples.push(plant.readState());
  }
  return samples;
}

export function holdEndurance(
  modules: FlightModules, config: PhysicalConfig, maximumS = reference.flightTime.max, trim = reference.hoverThrottle.nominal.value,
) {
  const aircraft = startFlight(modules, config);
  if (!aircraft.arm()?.output.armed) throw new Error('Endurance reference requires an armed and correctly configured aircraft');
  const pilot = makeHoverPilot(aircraft, trim);
  const battery = config.battery;
  if (!battery) throw new Error('Endurance reference requires a battery');
  const cutoff = battery.spec.cutoffPerCellV.value * battery.spec.cells.value;
  let belowCutoff = 0;
  for (let i = 0; i < stepsFor(maximumS + 2); i += 1) {
    // Visible pilot correction maintains the same test volume without giving the FC plant truth.
    const state = aircraft.plant.readState();
    const [north, east] = state.poseWorld.positionM;
    const [northSpeed, eastSpeed] = state.velocityWorldMPerS;
    const yaw = attitude(state).yaw * Math.PI / 180;
    const northCorrection = -0.035 * north - 0.12 * northSpeed;
    const eastCorrection = -0.035 * east - 0.12 * eastSpeed;
    const sample = pilot(1.25, {
      roll: clamp(eastCorrection * Math.cos(yaw) - northCorrection * Math.sin(yaw), -0.2, 0.2),
      pitch: clamp(-northCorrection * Math.cos(yaw) - eastCorrection * Math.sin(yaw), -0.2, 0.2),
    });
    if (sample.state.crashed) throw new Error(`Aircraft crashed ${sample.state.timeS.toFixed(1)} s into endurance hover`);
    belowCutoff = sample.state.battery.voltageV <= cutoff ? belowCutoff + 1 : 0;
    if (belowCutoff >= stepsFor(1)) return (i + 1) * options.fixedStepS - 1;
    if (i >= stepsFor(12) && belowCutoff === 0 && altitude(sample.state) < 0.7) {
      throw new Error(`Aircraft lost hover above the pack cutoff at ${sample.state.timeS.toFixed(1)} s`);
    }
  }
  throw new Error(`Aircraft never reached the sustained loaded-voltage cutoff by ${maximumS + 2} s`);
}
