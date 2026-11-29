import type { MountDef, Vec3 } from '../../contracts';
import { type ModelGeometry, paint, row, sideRow } from './geometry';

export function frame(model: ModelGeometry, mounts: readonly MountDef[]): void {
  const [length, width, height] = model.size;
  const deckLength = length * 0.60;
  const deckWidth = width * 0.24;
  const deck = ([[-0.56, -0.29], [-0.39, -0.50], [0.34, -0.50], [0.54, -0.32],
    [0.54, 0.32], [0.34, 0.50], [-0.39, 0.50], [-0.56, 0.29]] as const)
    .map(([x, y]) => [x * deckLength, y * deckWidth] as const);
  model.prism(deck, 0.004, 0.004, paint.carbon, 0.00045);
  model.prism(deck, -height * 0.86, 0.0025, paint.carbon, 0.00045);
  for (const mount of mounts.filter(({ id }) => id.startsWith('motor-'))) {
    const [x, y] = mount.poseBody.positionM;
    const startX = x * 0.23;
    const startY = y * 0.13;
    const dx = x - startX;
    const dy = y - startY;
    const offsetX = dy / Math.hypot(dx, dy) * 0.006;
    const offsetY = -dx / Math.hypot(dx, dy) * 0.006;
    model.prism([
      [startX - offsetX * 1.35, startY - offsetY * 1.35],
      [x - offsetX, y - offsetY], [x + offsetX, y + offsetY],
      [startX + offsetX * 1.35, startY + offsetY * 1.35],
    ], 0.0025, 0.005, paint.carbon, 0.00045);
    model.column(0.014, 0.014, 0.005, [x, y, 0], paint.carbon, 16);
    model.column(0.003, 0.003, 0.0005, [x, y, -0.0028], paint.black);
    for (const bx of [-0.008, 0.008]) for (const by of [-0.008, 0.008]) {
      model.column(0.0015, 0.0015, 0.00045, [x + bx, y + by, -0.0028], paint.steel, 8);
    }
  }
  for (const x of [-0.43, -0.16, 0.34]) for (const y of [-0.39, 0.39]) {
    model.column(0.0025, 0.0025, height * 0.86, [x * deckLength, y * deckWidth, -height * 0.43], paint.alloy, 8);
    model.column(0.0022, 0.0022, 0.0012, [x * deckLength, y * deckWidth, -height * 0.95], paint.steel, 8);
  }
  for (const y of [-0.35, 0.35]) {
    model.box([deckLength * 0.20, 0.002, height * 0.56], [deckLength * 0.40, y * deckWidth, -height * 0.39], paint.carbon);
    model.column(0.0022, 0.0022, 0.0004, [deckLength * 0.47, y * deckWidth, -height * 0.96], paint.steel, 8);
  }
  for (const y of [-0.29, 0.29]) {
    model.box([deckLength * 0.54, 0.003, 0.0005], [0, y * deckWidth, -height * 0.95], paint.rubber);
  }
  model.arrow([deckLength * 0.39, 0, -height * 0.95], 0.012, paint.lime);
}

export function motor(model: ModelGeometry, clockwise: boolean): void {
  const [length, , height] = model.size;
  const radius = length / 2;
  const baseZ = height * 0.26;
  const bellHeight = height * 0.50;
  model.column(radius * 0.92, radius * 0.88, height * 0.10, [0, 0, baseZ], paint.dark, 16);
  model.column(radius * 0.88, radius * 0.88, height * 0.15, [0, 0, height * 0.16], paint.copper, 16);
  model.column(radius, radius, bellHeight, [0, 0, -height * 0.11], paint.black, 20);
  model.column(radius * 0.98, radius, height * 0.077, [0, 0, -height * 0.32], paint.violet, 20);
  model.column(radius * 0.39, radius * 0.45, height * 0.06, [0, 0, -height * 0.38], paint.alloy);
  model.column(radius * 0.18, radius * 0.18, height * 0.32, [0, 0, -height * 0.53], paint.steel);
  model.column(radius * 0.31, radius * 0.31, height * 0.10, [0, 0, -height * 0.66], paint.steel, 6);
  for (let step = 0; step < 6; step += 1) {
    const angle = step * Math.PI / 3;
    model.column(radius * 0.10, radius * 0.10, 0.0006, [Math.cos(angle) * radius * 0.69, Math.sin(angle) * radius * 0.69, -height * 0.36], paint.dark, 8);
  }
  spinArrow(model, radius * 0.54, -height * 0.37, clockwise, 0.0016);
  const pinRow = row(['phase-a', 'phase-b', 'phase-c'], -radius * 1.34, radius * 0.73, height * 0.18);
  for (const [index, port] of model.part.ports.entries()) {
    const tip = pinRow[port.id];
    if (!tip) throw new Error(`Missing phase anchor ${port.id}`);
    const gap = (index - 1) * radius * 0.22;
    model.cable([[-radius * 0.69, gap, height * 0.19], [-radius * 1.12, gap, height * 0.19], tip], 0.0006, paint.dark);
    model.pin(port, tip, 0.0016);
  }
}

function spinArrow(model: ModelGeometry, radius: number, z: number, clockwise: boolean, width: number): void {
  // Increasing angle moves from forward to right, clockwise as seen from above.
  const sign = clockwise ? 1 : -1;
  const point = (angle: number, r: number) => [Math.cos(angle * sign) * r, Math.sin(angle * sign) * r] as const;
  const steps = Array.from({ length: 7 }, (_, index) => -0.9 + index * 0.24);
  const stemEnd = steps[steps.length - 1] ?? 0;
  model.prism([
    ...steps.map((angle) => point(angle, radius + width / 2)),
    point(stemEnd, radius + width), point(stemEnd + 0.30, radius), point(stemEnd, radius - width),
    ...steps.reverse().map((angle) => point(angle, radius - width / 2)),
  ], z, 0.00022, paint.white);
}

export function propeller(model: ModelGeometry): void {
  const details = model.part.details;
  if (details.kind !== 'prop') throw new Error(`Missing propeller specification for ${model.part.id}`);
  const { diameterM, blades, handedness, pitchM } = details.spec;
  const radius = diameterM.value / 2;
  const hubHeight = model.size[2];
  const hubCenter = -hubHeight * 0.28;
  const direction = handedness === 'cw' ? 1 : -1;
  model.column(radius * 0.129, radius * 0.125, hubHeight, [0, 0, hubCenter], paint.violet, 16);
  model.column(radius * 0.042, radius * 0.042, 0.00035, [0, 0, hubCenter - hubHeight * 0.50], paint.dark);
  const outline = [[0.08, -0.03], [0.30, -0.09], [0.59, -0.15], [0.85, -0.145], [0.97, -0.10], [0.99, -0.053],
    [0.95, -0.018], [0.78, 0.018], [0.48, 0.048], [0.13, 0.06]] as const;
  for (let blade = 0; blade < blades.value; blade += 1) {
    const angle = blade * 2 * Math.PI / blades.value;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    model.prism(outline.map(([r, chord]) => [radius * (r * cos - chord * direction * sin), radius * (r * sin + chord * direction * cos)]),
      0.0006, 0.0008, paint.violet, 0.00025, (x, y) => {
        const station = Math.max(radius * 0.24, x * cos + y * sin);
        const chord = (-x * sin + y * cos) * direction;
        const slope = pitchM.value / (2 * Math.PI * station);
        return Math.min(1, station / (radius * 0.44)) * chord * slope * 0.64;
      });
  }
  spinArrow(model, radius * 0.092, hubCenter - hubHeight * 0.51, direction === 1, radius * 0.019);
}

export function stack(model: ModelGeometry, isEsc: boolean): void {
  const [length, width, height] = model.size;
  const boardColor = isEsc ? paint.carbon : paint.pcb;
  model.box([length, width, height * 0.23], [0, 0, height * 0.25], boardColor);
  // Both boards share a set of stack fasteners.
  const halfStackSpacing = 0.01525;
  for (const x of [-halfStackSpacing, halfStackSpacing]) for (const y of [-halfStackSpacing, halfStackSpacing]) {
    model.column(0.0028, 0.0028, height * 0.65, [x, y, height * 0.20], paint.rubber);
    model.column(0.0012, 0.0012, 0.0002, [x, y, -height * 0.14], paint.steel, 8);
  }
  if (isEsc) {
    for (const x of [-0.25, 0, 0.25]) for (const y of [-0.26, -0.09, 0.09, 0.26]) {
      model.box([length * 0.135, width * 0.115, height * 0.29], [x * length, y * width, 0], paint.dark);
      model.box([length * 0.085, width * 0.098, 0.00022], [x * length, y * width, -height * 0.16], paint.alloy);
    }
    const phases = (channel: number) => ['a', 'b', 'c'].map((phase) => `m${channel}-${phase}`);
    model.pins({
      ...sideRow([1, 2].flatMap(phases), width * 0.45, length * 0.72, height * 0.04),
      ...sideRow([3, 4].flatMap(phases), -width * 0.45, length * 0.72, height * 0.04),
      ...row(['vbat', 'gnd'], -length * 0.43, width * 0.43, height * 0.04),
      ...row(['fc-vbat', 'fc-gnd', 'm1', 'm2', 'm3', 'm4'], length * 0.43, width * 0.61, height * 0.04),
    }, 0.0026);
    return;
  }
  model.box([length * 0.30, width * 0.30, height * 0.44], [0, 0, -height * 0.08], paint.dark);
  model.box([length * 0.13, width * 0.17, height * 0.30], [-length * 0.23, width * 0.15, -height * 0.02], paint.black);
  model.box([length * 0.16, width * 0.24, height * 0.61], [-length * 0.25, -width * 0.18, -height * 0.1], paint.steel);
  model.arrow([0, 0, -height * 0.31], length * 0.20, paint.lime);
  for (const y of [-0.17, -0.06, 0.05]) model.box([length * 0.073, width * 0.055, height * 0.23], [length * 0.25, y * width, height * 0.02], paint.copper);
  model.pins({
    ...row(['vbat', 'gnd', 'm1', 'm2', 'm3', 'm4'], -length * 0.44, width * 0.69, height * 0.02),
    ...row(['cam-5v', 'cam-gnd', 'cam', 'bz-5v', 'bz-negative'], length * 0.43, width * 0.65, height * 0.02),
    ...sideRow(['rx-5v', 'rx-gnd', 'r2', 't2'], -width * 0.44, length * 0.59, height * 0.02),
    ...sideRow(['vtx-5v', 'vtx-gnd', 'vtx-12v', 'vtx', 't1'], width * 0.44, length * 0.73, height * 0.02),
    usb: [-length * 0.25, -width * 0.18, -height * 0.48],
  }, 0.00225);
}

export function wiring(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  for (const [index, color] of [paint.red, paint.dark, paint.azure, paint.gold].entries()) {
    const y = (index - 1.5) * width * 0.16;
    const path: Vec3[] = [[length * 0.40, y, 0], [length * 0.11, y * 1.45, -height * 0.25], [-length * 0.18, y * 1.15, height * 0.1], [-length * 0.43, y, 0]];
    model.cable(path, index < 2 ? 0.00095 : 0.00055, color);
  }
  model.box([length * 0.12, width * 0.72, height * 0.36], [length * 0.41, 0, 0], paint.gold);
  model.box([length * 0.12, width * 0.64, height * 0.35], [-length * 0.42, 0, 0], paint.white);
  model.column(width * 0.30, width * 0.30, height * 0.87, [0, -width * 0.24, -height * 0.07], paint.alloy);
  model.column(width * 0.31, width * 0.31, height * 0.52, [0, -width * 0.24, -height * 0.01], paint.black);
  model.box([length * 0.08, width * 1.08, height * 0.09], [length * 0.19, 0, -height * 0.33], paint.rubber);
}
