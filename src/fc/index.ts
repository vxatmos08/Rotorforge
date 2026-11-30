import type { ArmingIssue, CreateFlightController, FcOutput, MotorOutputs, Vec3 } from '../contracts';
import { alignSensor, cross, updateDown } from './attitude';

const axes = [0, 1, 2] as const;
const idleMotors: MotorOutputs<number> = { 1: 0, 2: 0, 3: 0, 4: 0 };

// ESTIMATED: simulated pilot/arming policy. Plant handles the pack's sustained
// loaded cutoff, while this threshold prevents arming on a near-empty 6S pack.
const armThrottleMax = 0.05;
const armDownMin = Math.cos(25 * Math.PI / 180);
const armVoltageMin = 18;
const maxTilt = 49 * Math.PI / 180;
const angleGain = 7;
const integralLimit: Vec3 = [0.025, 0.025, 0.065];
const torqueLimit: Vec3 = [0.55, 0.55, 0.30];

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

function stick(value: number): number {
  return Number.isFinite(value) ? clamp(value, -1, 1) : 0;
}

function mix(throttle: number, [roll, pitch, yaw]: Vec3, propsOut: boolean) {
  const spin = propsOut ? -yaw : yaw;
  // Numbered outputs 1 RR, 2 FR, 3 RL and 4 FL. Positive roll lifts
  // the left motors, and positive pitch lifts the front motors.
  const correction = [
    -roll - pitch - spin,
    -roll + pitch + spin,
    roll - pitch + spin,
    roll + pitch - spin,
  ] as const;
  const low = Math.min(...correction);
  const high = Math.max(...correction);
  const scale = 1 / Math.max(1, high - low);
  const common = clamp(throttle, -low * scale, 1 - high * scale);
  return {
    motors: {
      1: clamp(common + correction[0] * scale, 0, 1),
      2: clamp(common + correction[1] * scale, 0, 1),
      3: clamp(common + correction[2] * scale, 0, 1),
      4: clamp(common + correction[3] * scale, 0, 1),
    },
    saturated: scale < 1 || common !== throttle,
  };
}

export const createFlightController: CreateFlightController = (buildId, dt) => {
  if (buildId !== 'build1' && buildId !== 'build2') throw new RangeError(`Flight controller unavailable for ${buildId}`);
  if (!(dt > 0 && Number.isFinite(dt))) throw new RangeError('Controller timestep must be positive and finite');

  let armed = false;
  let armReady = false;
  let failsafeActive = false;
  let previousMode: FcOutput['mode'] | null = null;
  let down: Vec3 | null = null;
  let filteredGyro: Vec3 | null = null;
  const integral: [number, number, number] = [0, 0, 0];

  return {
    step(sensors, settings) {
      const mode = settings.mode === 'acro' ? 'acro' : 'angle';
      const receiver = sensors.receiver?.signalPresent ? sensors.receiver : null;
      const gyro = sensors.gyroRadPerS?.every(Number.isFinite) ? alignSensor(sensors.gyroRadPerS, settings.alignment) : null;
      const accel = sensors.accelMPerS2?.every(Number.isFinite) ? alignSensor(sensors.accelMPerS2, settings.alignment) : null;
      const throttle = receiver && Number.isFinite(receiver.throttle) ? clamp(receiver.throttle, 0, 1) : 1;
      const hasPower = sensors.batteryVoltageV > 0 && Number.isFinite(sensors.batteryVoltageV);
      const hasInertialData = gyro !== null && (mode === 'acro' || accel !== null);
      if (gyro) down = updateDown(down, gyro, accel, dt, armed && throttle > 0.06);
      else down = null;

      const issues: ArmingIssue[] = [];
      if (!receiver) issues.push('no-receiver');
      if (receiver && throttle > armThrottleMax && !armed) issues.push('throttle-high');
      if (receiver && !receiver.safetyOff) issues.push('safety-on');
      if (!hasInertialData || (!armed && !accel)) issues.push('sensor-unavailable');
      if (!armed && accel && (down?.[2] ?? 0) < armDownMin) issues.push('not-level');
      if (!hasPower || (!armed && sensors.batteryVoltageV < armVoltageMin)) issues.push('low-battery');

      if (armed && (!receiver || !hasPower || !hasInertialData)) {
        armed = false;
        failsafeActive = true;
        armReady = false;
      }
      if (receiver && !receiver.arm) {
        armed = false;
        failsafeActive = false;
        armReady = true;
      }
      if (receiver && receiver.arm) {
        if (!receiver.safetyOff) armed = false;
        if (armReady && !failsafeActive && issues.length === 0) armed = true;
        armReady = false;
      }
      if (failsafeActive) issues.push('failsafe');

      const lastGyro = filteredGyro;
      if (gyro && lastGyro) {
        const blend = settings.gyroFilterHz > 0 ? -Math.expm1(-2 * Math.PI * settings.gyroFilterHz * dt) : 1;
        filteredGyro = [
          lastGyro[0] + blend * (gyro[0] - lastGyro[0]),
          lastGyro[1] + blend * (gyro[1] - lastGyro[1]),
          lastGyro[2] + blend * (gyro[2] - lastGyro[2]),
        ];
      } else filteredGyro = gyro;

      if (!armed || throttle <= 0.04 || previousMode !== mode) integral.fill(0);
      previousMode = mode;
      let motors = idleMotors;
      if (armed && receiver && filteredGyro) {
        const { ratesRadPerS: limits, pid } = settings;
        const roll = stick(receiver.roll);
        const pitch = stick(receiver.pitch);
        const yawRate = stick(receiver.yaw) * limits[2];
        let setpoint: Vec3 = [roll * limits[0], pitch * limits[1], yawRate];
        if (mode === 'angle' && down) {
          const targetRoll = roll * maxTilt;
          const targetPitch = pitch * maxTilt;
          const targetDown: Vec3 = [
            -Math.sin(targetPitch),
            Math.cos(targetPitch) * Math.sin(targetRoll),
            Math.cos(targetPitch) * Math.cos(targetRoll),
          ];
          const error = cross(targetDown, down);
          setpoint = [
            clamp(angleGain * error[0], -limits[0], limits[0]),
            clamp(angleGain * error[1], -limits[1], limits[1]),
            yawRate,
          ];
        }

        const gains = [pid.roll, pid.pitch, pid.yaw] as const;
        const rate = filteredGyro;
        const authority = clamp((throttle - 0.04) / 0.08, 0, 1);
        const requested: [number, number, number] = [0, 0, 0];
        const pending: [number, number, number] = [0, 0, 0];
        for (const axis of axes) {
          const [p, i, d] = gains[axis];
          const error = setpoint[axis] - rate[axis];
          const derivative = lastGyro ? (lastGyro[axis] - rate[axis]) / dt : 0;
          pending[axis] = clamp(integral[axis] + i * error * dt * authority, -integralLimit[axis], integralLimit[axis]);
          requested[axis] = clamp(p * error + pending[axis] + d * derivative, -torqueLimit[axis], torqueLimit[axis]) * authority;
        }
        const mixed = mix(throttle, requested, settings.propsOut);
        motors = mixed.motors;
        for (const axis of axes) {
          if (!mixed.saturated || Math.abs(pending[axis]) < Math.abs(integral[axis])) integral[axis] = pending[axis];
        }
      }

      return { actuators: { motors, servoChannels: {} }, armed, mode, armingIssues: issues, failsafeActive, waypointIndex: null, marker: null };
    },
  };
};
