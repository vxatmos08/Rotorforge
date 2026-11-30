import { LatheGeometry, Vector2 } from 'three';
import type { MountDef } from '../../contracts';
import { type ModelGeometry, paint, row, sideRow } from '../build1/geometry';

export function frame(model: ModelGeometry, mounts: readonly MountDef[]): void {
  const [length, width, height] = model.size;
  const deckLength = length * 0.71;
  const deckWidth = width * 0.22;
  const deck = ([[-0.5, -0.30], [-0.39, -0.5], [0.32, -0.5], [0.5, -0.31],
    [0.5, 0.31], [0.32, 0.5], [-0.39, 0.5], [-0.5, 0.30]] as const)
    .map(([x, y]) => [x * deckLength, y * deckWidth] as const);
  model.prism(deck, 0.003, 0.0035, paint.carbon, 0.0004);
  model.prism(deck, -height * 0.75, 0.0024, paint.carbon, 0.0004);

  for (const mount of mounts.filter(({ id }) => id.startsWith('motor-'))) {
    const [x, y] = mount.poseBody.positionM;
    const rootX = x * 0.32;
    const rootY = y * 0.15;
    const leg = Math.hypot(x - rootX, y - rootY);
    const sideX = 0.008 * (y - rootY) / leg;
    const sideY = 0.008 * (rootX - x) / leg;
    model.prism([
      [rootX - sideX * 1.2, rootY - sideY * 1.2], [x - sideX, y - sideY],
      [x + sideX, y + sideY], [rootX + sideX * 1.2, rootY + sideY * 1.2],
    ], 0.003, 0.005, paint.carbon, 0.0005);
    model.column(0.017, 0.017, 0.005, [x, y, 0.0005], paint.carbon, 16);
    for (const dx of [-0.008, 0.008]) for (const dy of [-0.008, 0.008]) {
      model.column(0.0015, 0.0015, 0.0006, [x + dx, y + dy, 0.0032], paint.steel, 8);
    }
    model.rod([x * 0.51, y * 0.49, -0.0028], [x * 0.68, y * 0.67, -0.0028], 0.0018, paint.gold, 6);
  }

  for (const x of [-0.37, -0.12, 0.14, 0.38]) for (const y of [-0.38, 0.38]) {
    const at = [x * deckLength, y * deckWidth] as const;
    model.column(0.00225, 0.00225, height * 0.74, [...at, -height * 0.37], paint.alloy, 8);
    model.column(0.0028, 0.0028, 0.0014, [...at, -height * 0.83], paint.steel, 8);
  }
  for (const y of [-0.26, 0.26]) {
    model.box([deckLength * 0.53, 0.004, 0.001], [0, y * deckWidth, -height * 0.84], paint.rubber);
    model.box([deckLength * 0.18, 0.0025, height * 0.47], [deckLength * 0.38, y * deckWidth, -height * 0.38], paint.carbon);
  }
  model.arrow([deckLength * 0.38, 0, -height * 0.84], 0.013, paint.gold);
}

export function guard(model: ModelGeometry): void {
  const [diameter, , height] = model.size;
  const outer = diameter / 2;
  const inner = outer - 0.003;
  const profile: readonly (readonly [number, number])[] = [
    [inner, -height * 0.12], [outer - 0.0007, -height * 0.12], [outer, -height * 0.05],
    [outer, height * 0.05], [outer - 0.0007, height * 0.12], [inner, height * 0.12], [inner, -height * 0.12],
  ];
  model.shape(new LatheGeometry(profile.map(([radius, up]) => new Vector2(radius, up)), 36), paint.dark, [0, 0, -height * 0.23]);
  for (const angle of [0.25, 2.34, 4.44]) {
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    model.rod([0.013 * x, 0.013 * y, height * 0.35], [inner * x, inner * y, height * 0.35], 0.00135, paint.dark);
    model.rod([inner * x, inner * y, height * 0.35], [inner * x, inner * y, -height * 0.23], 0.00155, paint.dark);
    model.column(0.0024, 0.0024, 0.001, [inner * x, inner * y, -height * 0.37], paint.gold, 8);
  }
}

export function stack(model: ModelGeometry, isEsc: boolean): void {
  const [length, width, height] = model.size;
  model.box([length, width, 0.0013], [0, 0, height * 0.24], isEsc ? paint.carbon : paint.pcb);
  const halfMountSpacing = 0.01525;
  for (const x of [-halfMountSpacing, halfMountSpacing]) for (const y of [-halfMountSpacing, halfMountSpacing]) {
    model.column(0.0026, 0.0026, height * 0.74, [x, y, height * 0.10], paint.rubber, 8);
    model.column(0.00135, 0.00135, 0.00035, [x, y, -height * 0.30], paint.steel, 8);
  }

  if (isEsc) {
    for (const x of [-0.26, -0.09, 0.09, 0.26]) for (const y of [-0.24, 0, 0.24]) {
      model.box([length * 0.12, width * 0.13, height * 0.28], [x * length, y * width, 0], paint.dark);
      model.box([length * 0.082, width * 0.091, 0.0002], [x * length, y * width, -height * 0.15], paint.alloy);
    }
    const phases = (channel: number) => ['a', 'b', 'c'].map((phase) => `m${channel}-${phase}`);
    model.pins({
      ...sideRow([1, 2].flatMap(phases), width * 0.45, length * 0.70, height * 0.08),
      ...sideRow([3, 4].flatMap(phases), -width * 0.45, length * 0.70, height * 0.08),
      ...row(['cap-gnd', 'gnd', 'vbat', 'cap-vbat'], -length * 0.43, width * 0.72, height * 0.08),
      ...row(['fc-vbat', 'fc-gnd', 'm1', 'm2', 'm3', 'm4'], length * 0.43, width * 0.67, height * 0.08),
    }, 0.00245);
  } else {
    model.box([length * 0.32, width * 0.29, height * 0.45], [0.004, 0, -height * 0.10], paint.dark);
    model.box([length * 0.19, width * 0.24, height * 0.56], [-length * 0.33, 0, -height * 0.08], paint.steel);
    model.box([length * 0.17, width * 0.28, height * 0.35], [-length * 0.13, width * 0.30, 0], paint.black);
    model.arrow([length * 0.08, 0, -height * 0.34], length * 0.20, paint.lime);
    model.pins({
      ...row(['vbat', 'gnd', 'm1', 'm2', 'm3', 'm4'], length * 0.44, width * 0.73, height * 0.08),
      ...sideRow(['rx-5v', 'rx-gnd', 'r2', 't2'], -width * 0.45, length * 0.64, height * 0.08),
      ...sideRow(['pwm-5v', 'pwm-gnd'], width * 0.45, length * 0.39, height * 0.08),
      usb: [-length * 0.40, 0, -height * 0.39],
    }, 0.00225);
  }
}

export function powerLead(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  for (const [side, color] of [[1, paint.red], [-1, paint.black]] as const) {
    model.cable([[length * 0.36, side * width * 0.19, 0], [length * 0.15, side * width * 0.36, height * 0.23],
      [-length * 0.17, side * width * 0.23, height * 0.27], [-length * 0.47, side * width * 0.18, height * 0.05]], 0.00165, color);
  }
  model.box([length * 0.21, width * 0.90, height * 0.63], [length * 0.41, 0, 0], paint.gold);
  model.box([length * 0.07, width * 0.85, height * 0.25], [length * 0.28, 0, 0], paint.rubber);
  model.arrow([length * 0.41, 0, -height * 0.33], length * 0.10, paint.black);
}
