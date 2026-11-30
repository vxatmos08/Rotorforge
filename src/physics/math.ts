import type { Mat3, Quaternion, Vec3 } from '../contracts';

export const zero: Vec3 = [0, 0, 0];
export const identity: Quaternion = [0, 0, 0, 1];
export const gravity = 9.80665;
export const airDensity = 1.225; // Reference still-air density in kg/m³.

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function scale(vector: Vec3, factor: number): Vec3 {
  return [vector[0] * factor, vector[1] * factor, vector[2] * factor];
}

export function dot(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function matrixVector(matrix: Mat3, vector: Vec3): Vec3 {
  return [dot(matrix[0], vector), dot(matrix[1], vector), dot(matrix[2], vector)];
}

export function inverseMatrix(matrix: Mat3): Mat3 {
  const first = cross(matrix[1], matrix[2]);
  const second = cross(matrix[2], matrix[0]);
  const third = cross(matrix[0], matrix[1]);
  const determinant = dot(matrix[0], first);
  if (!(determinant > 0)) throw new RangeError('Plant requires positive, invertible body inertia');
  const factor = 1 / determinant;
  return [scale([first[0], second[0], third[0]], factor), scale([first[1], second[1], third[1]], factor),
    scale([first[2], second[2], third[2]], factor)];
}

export function multiply(a: Quaternion, b: Quaternion): Quaternion {
  const [x, y, z, w] = a;
  const [u, v, s, t] = b;
  return [w * u + x * t + y * s - z * v, w * v - x * s + y * t + z * u,
    w * s + x * v - y * u + z * t, w * t - x * u - y * v - z * s];
}

export function rotate(orientation: Quaternion, vector: Vec3): Vec3 {
  const [x, y, z, w] = orientation;
  const axis: Vec3 = [x, y, z];
  const halfOffset = cross(axis, vector);
  return add(vector, scale(add(scale(halfOffset, w), cross(axis, halfOffset)), 2));
}

export function unrotate([x, y, z, w]: Quaternion, vector: Vec3): Vec3 {
  return rotate([-x, -y, -z, w], vector);
}

export function integrateOrientation(orientation: Quaternion, rateBody: Vec3, dt: number): Quaternion {
  const speed = Math.sqrt(dot(rateBody, rateBody));
  if (speed === 0) return orientation;
  const halfAngle = speed * dt / 2;
  const [dx, dy, dz] = scale(rateBody, Math.sin(halfAngle) / speed);
  const [x, y, z, w] = multiply(orientation, [dx, dy, dz, Math.cos(halfAngle)]);
  const length = Math.hypot(x, y, z, w);
  return [x / length, y / length, z / length, w / length];
}
