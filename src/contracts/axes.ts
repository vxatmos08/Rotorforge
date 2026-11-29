import type { Pose } from './build';

/** Convert FRD/NED coordinates and orientation to Three.js (+X right, +Y up, −Z forward). */
export function toThreePose(pose: Pose): Pose {
  const [x, y, z] = pose.positionM;
  const [qx, qy, qz, qw] = pose.orientation;
  return { positionM: [y, -z, -x], orientation: [qy, -qz, -qx, qw] };
}
