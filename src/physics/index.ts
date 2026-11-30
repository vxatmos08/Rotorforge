import type { CreatePlant, MassProperties, Mat3, Pose, Quaternion, SimState, Vec3 } from '../contracts';
import {
  add, airDensity, cross, dot, gravity, identity, integrateOrientation, inverseMatrix, matrixVector, rotate, scale, subtract, unrotate, zero,
} from './math';
import { createPowertrain, mapRotors, positions } from './powertrain';
import { createRelease } from './release';
import { createSensors } from './sensors';

// ESTIMATED: effective drag area in FRD and aerodynamic angular damping of the 5-inch platform.
const airframeDrag = scale([0.013, 0.016, 0.037], 0.5 * airDensity);
const angularDamping: Vec3 = [0.00055, 0.00055, 0.00115];
const angularDrag: Vec3 = [0.000065, 0.000065, 0.00011];
// ESTIMATED: rigid skid approximation for the carbon deck and upper equipment on flat ground.
const deckClearanceM = 0.003;
const topEnvelopeM = 0.068;
const contactFriction = 0.64;
const crashVerticalSpeedMPerS = 3.5;
const rolloverCosine = Math.cos(96 * Math.PI / 180);

function drag(velocity: Vec3, linear: Vec3, quadratic: Vec3): Vec3 {
  const component = (axis: 0 | 1 | 2) => -velocity[axis] * (linear[axis] + quadratic[axis] * Math.abs(velocity[axis]));
  return [component(0), component(1), component(2)];
}

type Motion = {
  centerWorld: Vec3;
  orientation: Quaternion;
  centerVelocityWorld: Vec3;
  rateBody: Vec3;
};

function groundSolver(bodyPoints: readonly Vec3[], inverseInertia: Mat3, inverseMass: number, dt: number) {
  const reach = Math.max(...bodyPoints.map((point) => Math.hypot(...point)));
  const up: Vec3 = [0, 0, -1];

  return function settle(motion: Motion) {
    const predictedCenter = add(motion.centerWorld, scale(motion.centerVelocityWorld, dt));
    if (predictedCenter[2] < -reach - 0.001) return { grounded: false, hitSpeed: 0 };

    const predictedOrientation = integrateOrientation(motion.orientation, motion.rateBody, dt);
    const worldOffsets = bodyPoints.map((point) => rotate(predictedOrientation, point));
    const maxDepth = Math.max(...worldOffsets.map((offset) => predictedCenter[2] + offset[2]));
    if (maxDepth < -0.00005) return { grounded: false, hitSpeed: 0 };

    const worldRate = rotate(predictedOrientation, motion.rateBody);
    const contacts = worldOffsets.filter((offset) => predictedCenter[2] + offset[2] >= -0.00005).map((offset) => {
      const speed = add(motion.centerVelocityWorld, cross(worldRate, offset))[2];
      return { offset, speed, normal: 0, friction: zero };
    });
    const hitSpeed = Math.max(0, ...contacts.map(({ speed }) => speed));

    function inverseEffectiveMass(offset: Vec3, axis: Vec3) {
      const momentBody = unrotate(predictedOrientation, cross(offset, axis));
      return inverseMass + dot(momentBody, matrixVector(inverseInertia, momentBody));
    }

    function applyImpulse(offset: Vec3, worldImpulse: Vec3) {
      motion.centerVelocityWorld = add(motion.centerVelocityWorld, scale(worldImpulse, inverseMass));
      const momentBody = unrotate(predictedOrientation, cross(offset, worldImpulse));
      motion.rateBody = add(motion.rateBody, matrixVector(inverseInertia, momentBody));
    }

    for (let pass = 0; pass < 6; pass += 1) {
      for (const contact of contacts) {
        const pointSpeed = () => add(motion.centerVelocityWorld, cross(rotate(predictedOrientation, motion.rateBody), contact.offset));
        const relativeDownSpeed = pointSpeed()[2];
        // ESTIMATED: approximately inelastic contact, with slight rebound on hard landings.
        const rebound = contact.speed > 0.9 ? 0.08 * contact.speed : 0;
        const nextNormal = Math.max(0, contact.normal + (relativeDownSpeed + rebound) / inverseEffectiveMass(contact.offset, up));
        applyImpulse(contact.offset, scale(up, nextNormal - contact.normal));
        contact.normal = nextNormal;

        const [north, east] = pointSpeed();
        const slip = Math.hypot(north, east);
        if (slip < 1e-8) continue;
        const direction: Vec3 = [north / slip, east / slip, 0];
        const candidate = subtract(contact.friction, scale(direction, slip / inverseEffectiveMass(contact.offset, direction)));
        const frictionLimit = contactFriction * contact.normal;
        const magnitude = Math.hypot(candidate[0], candidate[1]);
        const nextFriction = magnitude > frictionLimit ? scale(candidate, frictionLimit / magnitude) : candidate;
        applyImpulse(contact.offset, subtract(nextFriction, contact.friction));
        contact.friction = nextFriction;
      }
    }

    return { grounded: true, hitSpeed };
  };
}

export const createPlant: CreatePlant = (config, options) => {
  const dt = options.fixedStepS;
  if (!(dt > 0 && Number.isFinite(dt))) throw new RangeError('Plant fixed timestep must be positive and finite');
  const contactPointsBody = positions.map((position): Vec3 => {
    const [x, y] = config.rotors[position].poseBody.positionM;
    return [x, y, deckClearanceM];
  });
  contactPointsBody.push([0, 0, -topEnvelopeM], ...(config.landingFeetBodyM ?? []));

  function massGeometry(mass: MassProperties) {
    if (!(mass.massKg > 0 && Number.isFinite(mass.massKg))) throw new RangeError('Plant mass must be positive and finite');
    const inverseMass = 1 / mass.massKg;
    const inverseInertia = inverseMatrix(mass.inertiaAboutCenterKgM2);
    const centerBody = mass.centerOfMassBodyM;
    const contactPoints = contactPointsBody.map((point) => subtract(point, centerBody));
    const settle = groundSolver(contactPoints, inverseInertia, inverseMass, dt);
    const rotorArms = mapRotors((position) => subtract(config.rotors[position].poseBody.positionM, centerBody));
    return { mass, centerBody, contactPoints, settle, inverseMass, inverseInertia, rotorArms };
  }

  let geometry = massGeometry(config.mass.attached);
  const separation = config.release && {
    geometry: massGeometry(config.mass.released),
    offsetBodyM: config.release.payloadPoseBody.positionM,
    latch: createRelease(config.release, dt),
  };
  const powertrain = createPowertrain(config, dt);
  const sampleSensors = createSensors(config, options.seed);
  const damage: SimState['damage'] = config.battery?.polarity === 'reversed' ? ['power-system']
    : powertrain.battery().voltageV > 0 && config.vtx?.mount.powered && !config.vtx.antennaConnected ? ['vtx'] : [];
  const canSendVideo = Boolean(config.vtx?.mount.powered && config.vtx.mount.signalConnected && config.vtx.antennaConnected);

  let tick = 0;
  let crashed = false;
  const restHeightM = Math.max(...contactPointsBody.map((point) => point[2]));
  const restPose: Pose = { positionM: [0, 0, -restHeightM], orientation: identity };
  const motion: Motion = { centerWorld: add(restPose.positionM, geometry.centerBody), orientation: identity, centerVelocityWorld: zero, rateBody: zero };
  let state: SimState = {
    timeS: 0,
    poseWorld: restPose,
    velocityWorldMPerS: zero,
    angularVelocityBodyRadPerS: zero,
    mass: geometry.mass,
    motorRpm: powertrain.rpm(),
    motorThrustN: { FR: 0, FL: 0, RR: 0, RL: 0 },
    battery: powertrain.battery(),
    payload: separation?.latch.read(restPose) ?? { released: false, groundPositionWorldM: null },
    damage,
    videoAvailable: canSendVideo && powertrain.battery().voltageV > 0,
    grounded: true,
    crashed,
  };
  let sensors = sampleSensors(state, zero, zero, null);

  return {
    readState: () => state,
    readSensors: () => sensors,
    step(input) {
      tick += 1;
      const { mass, centerBody, contactPoints, settle, inverseMass, inverseInertia, rotorArms } = geometry;
      const { orientation } = motion;
      const priorVelocity = motion.centerVelocityWorld;
      const priorRate = motion.rateBody;
      const relativeAirBody = unrotate(orientation, subtract(priorVelocity, options.windWorldMPerS));
      const loads = powertrain.step(input.actuators, relativeAirBody, tick * dt, !crashed);
      let forceBody = drag(relativeAirBody, zero, airframeDrag);
      let torqueBody = add(input.externalTorqueBodyNm ?? zero, drag(priorRate, angularDamping, angularDrag));
      for (const position of positions) {
        const { forceBodyN, torqueBodyNm } = loads[position];
        forceBody = add(forceBody, forceBodyN);
        torqueBody = add(torqueBody, add(torqueBodyNm, cross(rotorArms[position], forceBodyN)));
      }
      // A supplied external force acts through the center of mass; callers can add a separate moment.
      const forceWorld = add(rotate(orientation, forceBody), input.externalForceWorldN ?? zero);
      const acceleration = add([0, 0, gravity], scale(forceWorld, inverseMass));
      const angularMomentum = matrixVector(mass.inertiaAboutCenterKgM2, priorRate);
      const angularAccel = matrixVector(inverseInertia, subtract(torqueBody, cross(priorRate, angularMomentum)));
      motion.centerVelocityWorld = add(priorVelocity, scale(acceleration, dt));
      motion.rateBody = add(priorRate, scale(angularAccel, dt));

      const contact = settle(motion);
      motion.orientation = integrateOrientation(orientation, motion.rateBody, dt);
      motion.centerWorld = add(motion.centerWorld, scale(motion.centerVelocityWorld, dt));
      let grounded = false;
      if (contact.grounded) {
        const depth = Math.max(...contactPoints.map((point) => motion.centerWorld[2] + rotate(motion.orientation, point)[2]));
        grounded = depth >= -0.0005;
        if (depth > 0) motion.centerWorld = subtract(motion.centerWorld, [0, 0, depth]);
      }
      if (contact.hitSpeed > crashVerticalSpeedMPerS && !state.grounded) crashed = true;
      if (contact.grounded && rotate(motion.orientation, [0, 0, 1])[2] < rolloverCosine) crashed = true;

      const battery = powertrain.battery();
      const poseWorld = { positionM: subtract(motion.centerWorld, rotate(motion.orientation, centerBody)), orientation: motion.orientation };
      const velocityWorldMPerS = subtract(motion.centerVelocityWorld, rotate(motion.orientation, cross(motion.rateBody, centerBody)));
      let centerAccelerationWorld = scale(subtract(motion.centerVelocityWorld, priorVelocity), 1 / dt);
      const angularAccelerationBody = scale(subtract(motion.rateBody, priorRate), 1 / dt);
      if (separation) {
        separation.latch.advance();
        const canRelease = !grounded && !crashed && battery.voltageV > 0 && positions.some((position) => {
          const { wiredOutput, powered, motor } = config.rotors[position];
          return powered && motor !== null && wiredOutput !== null && input.actuators.motors[wiredOutput] > 0;
        });
        if (separation.latch.stepLatch(input.rc, canRelease)) {
          const payloadVelocityWorld = add(velocityWorldMPerS, rotate(motion.orientation, cross(motion.rateBody, separation.offsetBodyM)));
          separation.latch.detach(poseWorld, payloadVelocityWorld, motion.rateBody);

          // Change the center reference without an impulse or a jump in the frame origin.
          const offset = subtract(separation.geometry.centerBody, centerBody);
          const tangential = cross(motion.rateBody, offset);
          motion.centerWorld = add(motion.centerWorld, rotate(motion.orientation, offset));
          motion.centerVelocityWorld = add(motion.centerVelocityWorld, rotate(motion.orientation, tangential));
          centerAccelerationWorld = add(centerAccelerationWorld, rotate(motion.orientation,
            add(cross(angularAccelerationBody, offset), cross(motion.rateBody, tangential))));
          geometry = separation.geometry;
        }
      }
      state = {
        ...state,
        timeS: tick * dt,
        poseWorld,
        velocityWorldMPerS,
        angularVelocityBodyRadPerS: motion.rateBody,
        mass: geometry.mass,
        motorRpm: powertrain.rpm(),
        motorThrustN: mapRotors((position) => loads[position].thrustN),
        battery,
        payload: separation?.latch.read(poseWorld) ?? state.payload,
        videoAvailable: canSendVideo && battery.voltageV > 0,
        grounded,
        crashed,
      };
      sensors = sampleSensors(state, centerAccelerationWorld, angularAccelerationBody, input.rc);
    },
  };
};
