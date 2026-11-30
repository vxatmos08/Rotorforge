import type { ActuatorFrame, BatterySpec, MotorPosition, PhysicalConfig, Quad, SimState, Vec3 } from '../contracts';
import { airDensity, clamp, dot, rotate, scale } from './math';

export const positions = ['FR', 'FL', 'RR', 'RL'] as const satisfies readonly MotorPosition[];
const turn = 2 * Math.PI;
const cutoffDelayS = 1; // Sustained loaded-voltage duration in the Build 1 endurance condition.

export function mapRotors<T>(map: (position: MotorPosition) => T): Quad<T> {
  return { FR: map('FR'), FL: map('FL'), RR: map('RR'), RL: map('RL') };
}

function fullPackVoltage(battery: BatterySpec, fraction: number) {
  const { openCircuitCurve: curve } = battery;
  let previous = curve[0];
  if (!previous) return 0;
  if (fraction <= previous.chargeFraction.value) return battery.cells.value * previous.perCellV.value;
  for (const point of curve) {
    if (fraction <= point.chargeFraction.value) {
      const ratio = (fraction - previous.chargeFraction.value) / (point.chargeFraction.value - previous.chargeFraction.value);
      return battery.cells.value * (previous.perCellV.value + ratio * (point.perCellV.value - previous.perCellV.value));
    }
    previous = point;
  }
  return battery.cells.value * previous.perCellV.value;
}

function motorChannel(rotor: PhysicalConfig['rotors'][MotorPosition], positionIndex: number) {
  const { motor, prop } = rotor;
  const diameter = prop?.diameterM.value ?? 0;
  const downAxis = rotate(rotor.poseBody.orientation, [0, 0, 1]);
  return {
    rotor,
    downAxis,
    imbalancePhase: positionIndex * Math.PI / 2,
    yawSign: rotor.spin === 'cw' ? -1 : 1,
    thrustSign: prop?.handedness === rotor.spin ? 1 : -1,
    torqueConstant: motor ? 60 / (turn * motor.kvRpmPerV.value) : 0,
    dragPerOmegaSquared: prop ? airDensity * prop.powerCoefficient.value * diameter ** 5 / turn ** 3 : 0,
    thrustPerOmegaSquared: prop ? airDensity * prop.thrustCoefficient.value * diameter ** 4 / turn ** 2 : 0,
    efficiency: rotor.propInverted ? prop?.invertedEfficiency.value ?? 0 : 1,
    // ESTIMATED: blade wake overlap changes the sensitivity to advance in axial flow.
    axialFlowScale: prop ? 0.30 * Math.PI * diameter / (prop.pitchM.value * prop.blades.value) : 0,
    speed: 0,
    duty: 0,
  };
}

type Channel = ReturnType<typeof motorChannel>;
const windingCurrent = (channel: Channel, voltage: number) => {
  const { rotor, speed, duty, torqueConstant } = channel;
  if (!rotor.motor || duty === 0) return 0;
  const amps = (duty * voltage - torqueConstant * speed) / rotor.motor.resistanceOhm.value;
  return clamp(amps, 0, rotor.escCurrentLimitA);
};

export type RotorLoad = Readonly<{ thrustN: number; torqueBodyNm: Vec3; forceBodyN: Vec3 }>;

export function createPowertrain(config: PhysicalConfig, dt: number) {
  const battery = config.battery;
  const channelAtPosition = mapRotors((position) => motorChannel(config.rotors[position], positions.indexOf(position)));
  const channels = positions.map((position) => channelAtPosition[position]);
  // ESTIMATED pack-side shares of the 0.35 A avionics load in docs/sources.md.
  const avionicsA = (config.flightController?.powered ? 0.10 : 0) + (config.receiver?.powered ? 0.04 : 0)
    + (config.vtx?.mount.powered ? 0.21 : 0) + (config.release?.mount.powered ? 0.21 : 0);
  const sourceConnected = battery?.polarity === 'normal';
  let cutOff = false;
  let belowCutoffS = 0;
  let pack: SimState['battery'] = {
    voltageV: sourceConnected ? fullPackVoltage(battery.spec, battery.initialChargeFraction) : 0,
    currentA: 0,
    chargeFraction: clamp(battery?.initialChargeFraction ?? 0, 0, 1),
    chargeUsedC: 0,
    energyUsedJ: 0,
  };

  function loadAmps(voltage: number) {
    let current = avionicsA;
    // Ideal PWM bucks pack-side current by the duty ratio.
    for (const channel of channels) current += channel.duty * windingCurrent(channel, voltage);
    return current;
  }

  function updatePack() {
    if (!battery || !sourceConnected || cutOff) {
      pack = { ...pack, voltageV: 0, currentA: 0 };
      return;
    }

    const { spec } = battery;
    const openVoltage = fullPackVoltage(spec, pack.chargeFraction);
    const resistance = spec.resistanceOhm.value;
    let voltage = Math.max(0, openVoltage - resistance * avionicsA);
    if (channels.some(({ duty }) => duty > 0) && resistance > 0) {
      // V + R * I(V) - OCV is monotone even at the winding current limits.
      let low = Math.max(0, openVoltage - resistance * loadAmps(openVoltage));
      let high = voltage;
      for (let iteration = 0; iteration < 13; iteration += 1) {
        voltage = (low + high) / 2;
        if (voltage + resistance * loadAmps(voltage) > openVoltage) high = voltage;
        else low = voltage;
      }
      voltage = (low + high) / 2;
    }
    const current = loadAmps(voltage);
    const coulombs = current * dt;
    pack = {
      voltageV: voltage,
      currentA: current,
      chargeFraction: Math.max(0, pack.chargeFraction - coulombs / spec.capacityC.value),
      chargeUsedC: pack.chargeUsedC + coulombs,
      energyUsedJ: pack.energyUsedJ + voltage * coulombs,
    };
    belowCutoffS = voltage <= spec.cells.value * spec.cutoffPerCellV.value ? belowCutoffS + dt : 0;
    // Report the loaded voltage for the cutoff interval. On the next step the disconnected bus reads zero.
    cutOff = belowCutoffS >= cutoffDelayS || pack.chargeFraction === 0;
  }

  function step(input: ActuatorFrame, relativeVelocityBody: Vec3, timeS: number, motorsEnabled: boolean): Quad<RotorLoad> {
    for (const channel of channels) {
      const { powered, wiredOutput } = channel.rotor;
      channel.duty = sourceConnected && !cutOff && motorsEnabled && powered && wiredOutput
        ? clamp(input.motors[wiredOutput], 0, 1) : 0;
    }
    updatePack();

    function load(channel: Channel): RotorLoad {
      const { rotor, speed, torqueConstant, dragPerOmegaSquared, downAxis } = channel;
      if (!rotor.motor) return { thrustN: 0, torqueBodyNm: [0, 0, 0], forceBodyN: [0, 0, 0] };

      const motor = rotor.motor;
      const axialSpeed = -dot(downAxis, relativeVelocityBody) * channel.thrustSign;
      const pitchSpeed = speed / turn * (rotor.prop?.pitchM.value ?? 0);
      const advance = pitchSpeed > 0.25 ? axialSpeed / pitchSpeed : 0;
      const flowFactor = clamp(1 - channel.axialFlowScale * advance, 0.4, 1.5);
      const aeroDrag = dragPerOmegaSquared * flowFactor * speed ** 2;
      const driveTorque = torqueConstant * (windingCurrent(channel, pack.voltageV) - motor.noLoadCurrentA.value);
      const inertia = motor.rotorInertiaKgM2.value;
      const speedSlope = torqueConstant ** 2 / motor.resistanceOhm.value + 2 * dragPerOmegaSquared * speed;
      const responseS = Math.max(motor.spoolTimeS.value, inertia / speedSlope);
      const effectiveDt = responseS * (1 - Math.exp(-dt / responseS));
      channel.speed = Math.max(0, speed + (driveTorque - aeroDrag) / inertia * effectiveDt);

      // ESTIMATED: play at the hub reduces the mean thrust and modulates each blade's angle of attack.
      const looseFactor = rotor.propLoose ? 0.92 + 0.38 * Math.sin(turn * 7 * timeS + channel.imbalancePhase) : 1;
      const thrustN = channel.thrustSign * channel.thrustPerOmegaSquared * channel.speed ** 2
        * channel.efficiency * flowFactor * looseFactor;
      const reactionNm = channel.yawSign * (inertia * (channel.speed - speed) / dt + aeroDrag);
      return { thrustN, forceBodyN: scale(downAxis, -thrustN), torqueBodyNm: scale(downAxis, reactionNm) };
    }

    return mapRotors((position) => load(channelAtPosition[position]));
  }

  return {
    step,
    battery: () => pack,
    rpm: () => mapRotors((position) => channelAtPosition[position].speed * 60 / turn),
  };
}
