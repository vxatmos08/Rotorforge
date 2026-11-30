import type { CreatePartModel, PartDef, Pose, Vec3 } from '../../contracts';
import { build } from '../../data/build2';
import { motor, propeller } from '../build1/airframe';
import { battery, charger, radio, receiver } from '../build1/equipment';
import { ModelGeometry, pose } from '../build1/geometry';
import { frame, guard, powerLead, stack } from './airframe';
import { capacitor, cradle, pwmReceiver, servo, trainingPackage } from './equipment';

const assembled = new Map(build.mounts.map(({ id, poseBody }) => [id, poseBody]));
const fixedModels = new Map<string, (model: ModelGeometry) => void>([
  ['frame', (model) => frame(model, build.mounts)],
  ['esc', (model) => stack(model, true)], ['fc', (model) => stack(model, false)],
  ['receiver', receiver], ['receiver-pwm', pwmReceiver],
  ['servo', servo], ['cradle', cradle], ['payload', trainingPackage],
  ['wiring', powerLead], ['capacitor', capacitor],
  ['battery', battery], ['battery-spare', battery], ['radio', radio], ['charger', charger],
]);

const explodedOffsets: Readonly<Record<string, Vec3>> = {
  frame: [0, 0, 0], esc: [0, 0, -0.034], fc: [0, 0, -0.070],
  receiver: [-0.041, -0.056, -0.033], 'receiver-pwm': [-0.040, 0.053, -0.028],
  servo: [0.099, 0.044, 0.033], cradle: [0.019, 0, 0.044], payload: [0.070, 0, 0.092],
  wiring: [-0.065, 0.015, -0.070], capacitor: [-0.043, -0.030, -0.002], battery: [0, 0, -0.115],
};

const benchPositions: Readonly<Record<string, Vec3>> = {
  'battery-spare': [-0.190, 0.234, -0.025], radio: [0.075, 0.286, -0.038], charger: [-0.165, -0.236, -0.026],
};

function explodedPose(id: string): Pose {
  const base = assembled.get(id);
  if (!base) {
    const benchPosition = benchPositions[id];
    if (!benchPosition) throw new Error(`Missing exploded position for Build 2 part ${id}`);
    return pose(benchPosition);
  }
  const [x, y, z] = base.positionM;
  if (id.startsWith('prop-')) return pose([x * 1.31, y * 1.29, z - 0.135]);
  if (id.startsWith('motor-')) return pose([x * 1.10, y * 1.10, z - 0.059]);
  if (id.startsWith('guard-')) return pose([x * 1.43, y * 1.43, z - 0.088]);
  const offset = explodedOffsets[id];
  if (!offset) throw new Error(`Missing exploded offset for Build 2 part ${id}`);
  return pose([x + offset[0], y + offset[1], z + offset[2]]);
}

function partMounts(part: PartDef): Readonly<Record<string, Pose>> {
  if (part.id === 'frame') return Object.fromEntries(assembled);
  const parent = assembled.get(part.id);
  if (!parent) return {};
  const children = part.details.kind === 'motor' ? [part.id.replace('motor-', 'prop-')]
    : part.id === 'esc' ? ['fc']
    : part.id === 'cradle' ? ['servo', 'payload'] : [];
  const [px, py, pz] = parent.positionM;
  const anchors: Record<string, Pose> = { [part.id]: pose([0, 0, 0]) };
  for (const id of children) {
    const child = assembled.get(id);
    if (!child) throw new Error(`Missing ${id} mount on ${part.id}`);
    const [x, y, z] = child.positionM;
    anchors[id] = pose([x - px, y - py, z - pz]);
  }
  return anchors;
}

export const createPartModel: CreatePartModel = (part) => {
  const model = new ModelGeometry(part);
  if (part.details.kind === 'motor') {
    const position = build.mounts.find(({ id }) => id === part.id)?.identifiedMotorPosition;
    if (!position) throw new Error(`Missing rotor position for ${part.id}`);
    motor(model, build.motorDirections[position] === 'cw');
  } else if (part.details.kind === 'prop') {
    propeller(model);
  } else if (part.id.startsWith('guard-')) {
    guard(model);
  } else {
    const create = fixedModels.get(part.id);
    if (!create) throw new Error(`Unknown Build 2 part ${part.id}`);
    create(model);
  }
  return { root: model.finish(), ports: model.ports, mounts: partMounts(part), explodedPoseBody: explodedPose(part.id) };
};
