import type { Quaternion, Vec3 } from '../contracts';

const earthGravity = 9.80665;

export const levelDown: Vec3 = [0, 0, 1];

export function cross([ax, ay, az]: Vec3, [bx, by, bz]: Vec3): Vec3 {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function unit(vector: Vec3): Vec3 {
  const length = Math.hypot(...vector);
  return length > 1e-9 ? [vector[0] / length, vector[1] / length, vector[2] / length] : levelDown;
}

export function alignSensor(vector: Vec3, [x, y, z, w]: Quaternion): Vec3 {
  const length = Math.hypot(x, y, z, w);
  if (!(length > 0 && Number.isFinite(length))) return vector;
  const rotation: Vec3 = [x / length, y / length, z / length];
  const [cx, cy, cz] = cross(rotation, vector);
  const [tx, ty, tz] = [2 * cx, 2 * cy, 2 * cz] as const;
  const offset = cross(rotation, [tx, ty, tz]);
  const scalar = w / length;
  return [
    vector[0] + scalar * tx + offset[0],
    vector[1] + scalar * ty + offset[1],
    vector[2] + scalar * tz + offset[2],
  ];
}

export function updateDown(previous: Vec3 | null, gyro: Vec3, accel: Vec3 | null, dt: number, inFlight: boolean): Vec3 {
  const acceleration = accel && Math.hypot(...accel);
  if (previous === null) {
    return accel && acceleration !== null && acceleration > earthGravity / 2
      ? unit([-accel[0], -accel[1], -accel[2]])
      : levelDown;
  }

  // The world down vector rotates opposite the aircraft when viewed in FRD.
  const delta = cross(previous, gyro);
  const prediction = unit([
    previous[0] + dt * delta[0],
    previous[1] + dt * delta[1],
    previous[2] + dt * delta[2],
  ]);
  if (!accel || acceleration === null || acceleration < earthGravity / 2) return prediction;
  const trust = Math.max(0, 1 - Math.abs(acceleration - earthGravity) / (0.25 * earthGravity));
  // ESTIMATED: acceleration gravity correction is slow in flight, when the
  // accelerometer also measures the aircraft's own thrust and translation.
  const weight = trust * -Math.expm1(-(inFlight ? 0.055 : 10) * dt);
  return unit([
    prediction[0] - weight * (prediction[0] + accel[0] / acceleration),
    prediction[1] - weight * (prediction[1] + accel[1] / acceleration),
    prediction[2] - weight * (prediction[2] + accel[2] / acceleration),
  ]);
}
