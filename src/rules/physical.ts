import type {
  AssemblyState, BuildDefinition, DeviceMount, MassProperties, Mat3, MotorPosition, PartDef, PhysicalConfig, Placement,
  Quaternion, RotorConfig, Spin, Vec3,
} from '../contracts';
import { catalogParts, inspectWiring } from './wiring';

export const catalogMounts = (build: BuildDefinition) => new Map(build.mounts.map((mount) => [mount.id, mount]));

export interface ReleaseSetup {
  readonly channel: number;
  readonly pwmOutput: string;
  readonly landingFeetLocalM: readonly Vec3[];
}

export const flightReceiverPairing = 'pair-flight-receiver';
export const releaseReceiverPairing = 'pair-release-receiver';

export function placementAt(state: AssemblyState, mountId: string): Placement | undefined {
  return state.placements.find((placement) => placement.mountId === mountId);
}

function rotationMatrix([x, y, z, w]: Quaternion): Mat3 {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}

function verticalAxis(orientation: Quaternion): Vec3 {
  const [a, b, c] = rotationMatrix(orientation);
  return [a[2], b[2], c[2]];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function massProperties(placements: readonly Placement[], partsById: ReadonlyMap<string, PartDef>): MassProperties {
  const parts = placements.flatMap(({ partId, poseBody }) => {
    const part = partsById.get(partId);
    return part ? [{ part, poseBody }] : [];
  });
  const axes = [0, 1, 2] as const;
  const massKg = parts.reduce((sum, { part }) => sum + part.massKg.value, 0);
  const firstMoment = (axis: 0 | 1 | 2) => parts.reduce((sum, { part, poseBody }) => sum + part.massKg.value * poseBody.positionM[axis], 0);
  const centerOfMassBodyM: Vec3 = massKg > 0 ? [firstMoment(0) / massKg, firstMoment(1) / massKg, firstMoment(2) / massKg] : [0, 0, 0];
  const inertia = parts.reduce<Mat3>((total, { part, poseBody }) => {
    const mass = part.massKg.value;
    const [{ value: length }, { value: width }, { value: height }] = part.dimensionsM;
    // Approximate each component as a uniform cuboid over its catalog envelope.
    const localMoments: Vec3 = [mass * (width ** 2 + height ** 2) / 12, mass * (length ** 2 + height ** 2) / 12, mass * (length ** 2 + width ** 2) / 12];
    const rotation = rotationMatrix(poseBody.orientation);
    const offset: Vec3 = [
      poseBody.positionM[0] - centerOfMassBodyM[0], poseBody.positionM[1] - centerOfMassBodyM[1], poseBody.positionM[2] - centerOfMassBodyM[2],
    ];
    const distanceSquared = dot(offset, offset);

    function element(row: 0 | 1 | 2, column: 0 | 1 | 2): number {
      const rotated = axes.reduce<number>((sum, axis) => sum + rotation[row][axis] * localMoments[axis] * rotation[column][axis], 0);
      const parallelAxis = mass * ((row === column ? distanceSquared : 0) - offset[row] * offset[column]);
      return total[row][column] + rotated + parallelAxis;
    }

    return [[element(0, 0), element(0, 1), element(0, 2)], [element(1, 0), element(1, 1), element(1, 2)], [element(2, 0), element(2, 1), element(2, 2)]];
  }, [[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
  return { massKg, centerOfMassBodyM, inertiaAboutCenterKgM2: inertia };
}

function flipSpin(spin: Spin): Spin {
  return spin === 'cw' ? 'ccw' : 'cw';
}

export function createPhysicalConfig(build: BuildDefinition, releaseSetup?: ReleaseSetup) {
  const mountsById = catalogMounts(build);
  const partsById = catalogParts(build);
  return (state: AssemblyState): PhysicalConfig => toPhysicalConfig(state, build, mountsById, partsById, releaseSetup);
}

function toPhysicalConfig(
  state: AssemblyState, build: BuildDefinition, mountsById: ReturnType<typeof catalogMounts>,
  partsById: ReadonlyMap<string, PartDef>, releaseSetup: ReleaseSetup | undefined,
): PhysicalConfig {
  const wiring = inspectWiring(state, partsById, releaseSetup?.pwmOutput);
  const batteryDetails = partsById.get('battery')?.details;
  const battery = state.powered && batteryDetails?.kind === 'battery' && (wiring.escPowered || wiring.batteryReversed) ? {
    spec: batteryDetails.spec,
    initialChargeFraction: state.batteryChargeFraction,
    polarity: wiring.batteryReversed ? 'reversed' : 'normal',
  } as const : null;
  const esc = partsById.get('esc')?.details;
  const mass = massProperties(state.placements, partsById);

  function rotor(position: MotorPosition): RotorConfig {
    const suffix = position.toLowerCase();
    const canonicalMotor = mountsById.get(`motor-${suffix}`);
    if (!canonicalMotor) throw new Error(`Missing ${build.id} motor mount for ${position}`);
    const motorPlacement = placementAt(state, canonicalMotor.id);
    const propPlacement = placementAt(state, `prop-${suffix}`);
    const motor = motorPlacement && partsById.get(motorPlacement.partId)?.details;
    const prop = propPlacement && partsById.get(propPlacement.partId)?.details;
    const route = motorPlacement && wiring.motorRoute(motorPlacement.partId);
    const configuredSpin = state.motorDirections[position] ?? build.motorDirections[position];
    const axis = motorPlacement?.poseBody.orientation ?? canonicalMotor.poseBody.orientation;
    const propAxis = propPlacement && verticalAxis(propPlacement.poseBody.orientation);
    return {
      poseBody: { positionM: propPlacement?.poseBody.positionM ?? motorPlacement?.poseBody.positionM ?? canonicalMotor.poseBody.positionM, orientation: axis },
      motor: motor?.kind === 'motor' ? motor.spec : null,
      prop: prop?.kind === 'prop' ? prop.spec : null,
      spin: route?.reversedPhases ? flipSpin(configuredSpin) : configuredSpin,
      propInverted: propAxis ? dot(verticalAxis(axis), propAxis) < 0 : false,
      propLoose: propPlacement?.attachment === 'loose',
      escCurrentLimitA: esc?.kind === 'esc' ? esc.currentLimitA.value : 0,
      wiredOutput: route?.fcOutput ?? null,
      powered: state.powered && wiring.escPowered && wiring.fcPowered && route?.fcOutput != null,
    };
  }

  function device(partId: string, powered: boolean, signalConnected: boolean): DeviceMount | null {
    const placement = state.placements.find((item) => item.partId === partId);
    return placement ? { poseBody: placement.poseBody, attachment: placement.attachment, powered: state.powered && powered, signalConnected } : null;
  }

  const vtx = device('vtx', wiring.vtxPowered, wiring.videoSignal && state.benchChecks.includes('set-video-channel'));
  const flightReceiverBound = state.benchChecks.includes(releaseSetup ? flightReceiverPairing : 'bind-receiver');
  const servo = device('servo', wiring.servoPowered, wiring.servoSignal && state.benchChecks.includes(releaseReceiverPairing));
  const cradle = placementAt(state, 'cradle');
  const payload = placementAt(state, 'payload');
  const release = releaseSetup && servo && cradle && payload ? {
    mount: servo, channel: releaseSetup.channel, payloadPartId: payload.partId, payloadPoseBody: payload.poseBody,
  } : null;
  const releasedMass = release ? massProperties(state.placements.filter(({ partId }) => partId !== release.payloadPartId), partsById) : mass;
  const landingFeetBodyM = releaseSetup && cradle ? transformPoints(cradle, releaseSetup.landingFeetLocalM) : undefined;
  return {
    buildId: build.id,
    mass: { attached: mass, released: releasedMass },
    battery,
    rotors: { FR: rotor('FR'), FL: rotor('FL'), RR: rotor('RR'), RL: rotor('RL') },
    flightController: device('fc', wiring.fcPowered, wiring.fcPowered),
    receiver: device('receiver', wiring.receiverPowered, wiring.receiverSignal && flightReceiverBound),
    gpsCompass: null,
    downwardCamera: null,
    vtx: vtx ? { mount: vtx, antennaConnected: wiring.antennaConnected } : null,
    ...(landingFeetBodyM ? { landingFeetBodyM } : {}),
    release,
  };
}

function transformPoints({ poseBody }: Placement, points: readonly Vec3[]): Vec3[] {
  const [x, y, z] = poseBody.positionM;
  const [forward, right, down] = rotationMatrix(poseBody.orientation);
  return points.map((point) => [x + dot(forward, point), y + dot(right, point), z + dot(down, point)]);
}
