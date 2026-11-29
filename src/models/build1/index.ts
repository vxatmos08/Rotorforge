import type { CreatePartModel, PartDef, Pose, Vec3 } from '../../contracts';
import { build } from '../../data/build1';
import { frame, motor, propeller, stack, wiring } from './airframe';
import { antenna, battery, buzzer, camera, charger, goggles, radio, receiver, videoTransmitter } from './equipment';
import { ModelGeometry, pose } from './geometry';

const fixedModels = new Map<string, (model: ModelGeometry) => void>([
  ['frame', (model) => frame(model, build.mounts)],
  ['esc', (model) => stack(model, true)], ['fc', (model) => stack(model, false)],
  ['camera', camera], ['vtx', videoTransmitter], ['receiver', receiver], ['buzzer', buzzer],
  ['antenna', antenna], ['wiring', wiring], ['battery', battery], ['battery-spare', battery],
  ['radio', radio], ['goggles', goggles], ['charger', charger],
]);

const assembled = new Map(build.mounts.map((mount) => [mount.id, mount.poseBody]));

// Display offsets keep the vertical stack readable and pull peripheral parts out of its footprint.
const offsets: Readonly<Record<string, Vec3>> = {
  frame: [0, 0, 0], esc: [0, 0, -0.032], fc: [0, 0, -0.069], camera: [0.058, 0, -0.034],
  vtx: [-0.034, 0, -0.053], receiver: [0, -0.064, -0.042], buzzer: [-0.048, -0.034, -0.066],
  antenna: [-0.056, 0.040, -0.071], wiring: [0.006, 0.070, -0.072], battery: [0, 0, -0.105],
};

const benchPoses: Readonly<Record<string, Vec3>> = {
  'battery-spare': [-0.145, 0.235, -0.025], radio: [0.110, 0.290, -0.045],
  goggles: [0.105, -0.273, -0.045], charger: [-0.140, -0.245, -0.022],
};

function explodedPose(id: string): Pose {
  const base = assembled.get(id);
  if (!base) {
    const benchPose = benchPoses[id];
    if (!benchPose) throw new Error(`Missing exploded pose for Build 1 part ${id}`);
    return pose(benchPose);
  }
  const [x, y, z] = base.positionM;
  if (id.startsWith('prop-')) return pose([x * 1.42, y * 1.30, z - 0.123]);
  if (id.startsWith('motor-')) return pose([x * 1.16, y * 1.14, z - 0.054]);
  const offset = offsets[id];
  if (!offset) throw new Error(`Missing exploded offset for Build 1 part ${id}`);
  return pose([x + offset[0], y + offset[1], z + offset[2]]);
}

function partMounts(part: PartDef): Readonly<Record<string, Pose>> {
  if (part.id === 'frame') return Object.fromEntries(assembled);
  const parent = assembled.get(part.id);
  if (!parent) return {};
  const self = { [part.id]: pose([0, 0, 0]) };
  const childId = part.details.kind === 'motor' ? part.id.replace('motor-', 'prop-') : part.id === 'esc' ? 'fc' : null;
  if (!childId) return self;
  const child = assembled.get(childId);
  if (!child) throw new Error(`Missing ${childId} mount on ${part.id}`);
  const [x, y, z] = child.positionM;
  return { ...self, [childId]: pose([x - parent.positionM[0], y - parent.positionM[1], z - parent.positionM[2]]) };
}

export const createPartModel: CreatePartModel = (part) => {
  const model = new ModelGeometry(part);
  if (part.details.kind === 'motor') {
    const position = build.mounts.find(({ id }) => id === part.id)?.identifiedMotorPosition;
    if (!position) throw new Error(`Missing rotor position for ${part.id}`);
    motor(model, build.motorDirections[position] === 'cw');
  } else if (part.details.kind === 'prop') {
    propeller(model);
  } else {
    const create = fixedModels.get(part.id);
    if (!create) throw new Error(`Unknown Build 1 part ${part.id}`);
    create(model);
  }
  return { root: model.finish(), ports: model.ports, mounts: partMounts(part), explodedPoseBody: explodedPose(part.id) };
};
