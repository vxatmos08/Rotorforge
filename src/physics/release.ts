import type { PhysicalConfig, Pose, RcFrame, SimState, Vec3 } from '../contracts';
import { add, clamp, gravity, integrateOrientation, multiply, rotate, scale, unrotate } from './math';

// ESTIMATED: a 120 ms end-to-end sweep for the simulated latch under its bench load.
const travelTimeS = 0.120;
const releaseSwitchHigh = 0.5;
const down: Vec3 = [0, 0, 1];
const gravityWorld = scale(down, gravity);

// ESTIMATED: half extents of the Build 2 practice package from src/data/build2/parts.ts.
const packageHalfExtentsM: Vec3 = [0.026, 0.020, 0.015];

function supportDepth(pose: Pose) {
  const [x, y, z] = unrotate(pose.orientation, down);
  return pose.positionM[2] + Math.abs(x) * packageHalfExtentsM[0]
    + Math.abs(y) * packageHalfExtentsM[1] + Math.abs(z) * packageHalfExtentsM[2];
}

function attachedPose(aircraft: Pose, mount: Pose): Pose {
  return {
    positionM: add(aircraft.positionM, rotate(aircraft.orientation, mount.positionM)),
    orientation: multiply(aircraft.orientation, mount.orientation),
  };
}

type FallingPackage = { readonly pose: Pose; readonly velocityWorld: Vec3; readonly rateLocal: Vec3 };

export function createRelease(config: NonNullable<PhysicalConfig['release']>, dt: number) {
  const mount = config.payloadPoseBody;
  const connected = config.mount.powered && config.mount.signalConnected;
  const sweepSteps = Math.ceil(travelTimeS / dt);
  let servoStep = 0;
  let detached: FallingPackage | undefined;
  let groundPositionWorldM: Vec3 | null = null;

  return {
    stepLatch(rc: RcFrame, canRelease: boolean) {
      const value = rc.channels[config.channel - 1] ?? 0;
      const opening = canRelease && connected && rc.signalPresent && rc.arm && rc.safetyOff
        && Number.isFinite(value) && value > releaseSwitchHigh;
      servoStep = clamp(servoStep + (opening ? 1 : -1), 0, sweepSteps);
      return opening && servoStep === sweepSteps && !detached;
    },
    detach(aircraft: Pose, velocityWorld: Vec3, rateBody: Vec3) {
      detached = { pose: attachedPose(aircraft, mount), velocityWorld, rateLocal: unrotate(mount.orientation, rateBody) };
    },
    advance() {
      if (!detached || groundPositionWorldM) return;
      const { pose, velocityWorld, rateLocal } = detached;
      const poseAfter = (elapsed: number): Pose => ({
        positionM: add(pose.positionM, add(scale(velocityWorld, elapsed), scale(gravityWorld, 0.5 * elapsed ** 2))),
        orientation: integrateOrientation(pose.orientation, rateLocal, elapsed),
      });
      const nextPose = poseAfter(dt);
      const nextDepth = supportDepth(nextPose);
      if (nextDepth < 0) {
        detached = { pose: nextPose, velocityWorld: add(velocityWorld, scale(gravityWorld, dt)), rateLocal };
        return;
      }

      // ESTIMATED: inelastic ground contact. Interpolate the contact time within the fixed step.
      const depth = Math.min(0, supportDepth(pose));
      const contact = poseAfter(nextDepth > depth ? dt * -depth / (nextDepth - depth) : 0);
      const [north, east, downM] = contact.positionM;
      groundPositionWorldM = [north, east, 0];
      detached = { ...detached, pose: { positionM: [north, east, downM - supportDepth(contact)], orientation: contact.orientation } };
    },
    read(aircraft: Pose): SimState['payload'] {
      return { released: Boolean(detached), groundPositionWorldM, poseWorld: detached?.pose ?? attachedPose(aircraft, mount), servoTravel: servoStep / sweepSteps };
    },
  };
}
