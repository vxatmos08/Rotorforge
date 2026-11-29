import { type ModelGeometry, paint, row, sideRow } from './geometry';

export function camera(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  const radius = height * 0.38;
  const lensCenter = -height * 0.06;
  model.box([length * 0.62, width, height], [-length * 0.18, 0, 0], paint.carbon);
  model.box([0.0008, width * 0.82, height * 0.79], [length * 0.12, 0, 0], paint.pcb);
  model.rod([length * 0.12, 0, lensCenter], [length * 0.37, 0, lensCenter], radius, paint.black, 18);
  model.rod([length * 0.35, 0, lensCenter], [length * 0.48, 0, lensCenter], radius * 0.89, paint.alloy, 18);
  model.rod([length * 0.47, 0, lensCenter], [length * 0.502, 0, lensCenter], radius * 0.71, paint.glass, 20);
  model.rod([length * 0.501, radius * 0.28, lensCenter - radius * 0.31], [length * 0.506, radius * 0.28, lensCenter - radius * 0.31], radius * 0.13, paint.azure, 8);
  model.arrow([-length * 0.22, 0, -height * 0.505], width * 0.39);
  model.pins(row(['5v', 'gnd', 'video'], -length * 0.49, width * 0.69, -height * 0.42), 0.0025);
}

export function videoTransmitter(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  model.box([length, width, height * 0.20], [0, 0, height * 0.27], paint.carbon);
  model.box([length * 0.61, width * 0.78, height * 0.21], [0, 0, height * 0.06], paint.alloy);
  for (const x of [-0.25, -0.15, -0.05, 0.05, 0.15, 0.25]) {
    model.box([length * 0.061, width * 0.78, height * 0.39], [x * length, 0, -height * 0.21], paint.alloy);
  }
  for (const y of [-0.36, 0, 0.36]) {
    model.box([length * 0.045, width * 0.06, height * 0.13], [length * 0.39, y * width, height * 0.10], paint.lime);
  }
  model.column(0.0021, 0.0021, height * 0.31, [-length * 0.40, 0, -height * 0.12], paint.gold, 12);
  model.pins({
    ...sideRow(['5v-in', 'pgnd', 'irc', 'video', 'gnd', '5v-out'], width * 0.46, length * 0.79, height * 0.06),
    mmcx: [-length * 0.40, 0, -height * 0.31],
  }, 0.0021);
}

export function receiver(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  model.box([length, width, height * 0.28], [0, 0, height * 0.20], paint.pcb);
  model.box([length * 0.36, width * 0.51, height * 0.44], [length * 0.06, 0, -height * 0.12], paint.black);
  model.box([length * 0.14, width * 0.15, height * 0.12], [length * 0.36, -width * 0.32, -height * 0.03], paint.lime);
  const base = [-length * 0.32, 0, -height * 0.22] as const;
  const junction = [-length * 1.53, -width * 0.15, -height * 2.2] as const;
  model.cable([base, [-length * 0.64, width * 0.20, -height * 1.1], junction], 0.00036, paint.black);
  model.rod([junction[0], -width * 0.92, junction[2]], [junction[0], width * 0.70, junction[2]], 0.0007, paint.rubber);
  model.pins({ ...row(['5v', 'gnd', 'tx', 'rx'], length * 0.41, width * 0.82, -height * 0.06), ufl: base }, 0.0015);
}

export function buzzer(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  model.column(length * 0.50, width * 0.50, height, [0, 0, 0], paint.black, 16);
  model.column(length * 0.37, width * 0.37, height * 0.055, [0, 0, -height * 0.51], paint.steel, 12);
  model.column(length * 0.12, width * 0.12, height * 0.06, [0, 0, -height * 0.54], paint.dark, 10);
  const positions = row(['positive', 'negative'], -length * 0.94, width * 0.66, height * 0.33);
  for (const port of model.part.ports) {
    const tip = positions[port.id];
    if (!tip) throw new Error(`Missing buzzer lead ${port.id}`);
    model.cable([[-length * 0.27, tip[1] * 0.6, height * 0.39], [-length * 0.57, tip[1], height * 0.67], tip], 0.00048,
      port.polarity === 'positive' ? paint.red : paint.black);
    model.pin(port, tip, 0.00165);
  }
}

export function antenna(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  // The mount lies near the foot, leaving the radiator above the frame.
  model.cable([[length * 0.82, 0, height * 0.11], [0, 0, height * 0.06], [-length * 0.26, 0, -height * 0.24]], width * 0.14, paint.black);
  model.rod([-length * 0.26, 0, -height * 0.23], [-length * 0.56, 0, -height * 0.88], width * 0.32, paint.rubber, 12);
  model.rod([-length * 0.50, 0, -height * 0.76], [-length * 0.57, 0, -height * 0.91], width * 0.34, paint.azure, 12);
  model.pins({ mmcx: [length * 0.84, 0, height * 0.11] }, width * 0.64);
}

export function battery(model: ModelGeometry): void {
  const details = model.part.details;
  if (details.kind !== 'battery') throw new Error(`Missing battery specification for ${model.part.id}`);
  const cells = details.spec.cells.value;
  const [length, width, height] = model.size;
  const wrap = ([[-0.46, -0.50], [0.45, -0.50], [0.50, -0.41], [0.50, 0.41], [0.45, 0.50],
    [-0.46, 0.50], [-0.50, 0.41], [-0.50, -0.41]] as const).map(([x, y]) => [x * length, y * width] as const);
  model.prism(wrap, height * 0.46, height * 0.92, paint.black, height * 0.04);
  model.box([length * 0.80, width * 0.88, 0.00032], [0, 0, -height * 0.505], paint.carbon);
  model.box([length * 0.11, width * 0.87, 0.00039], [length * 0.32, 0, -height * 0.51], paint.lime);
  model.box([length * 0.14, width * 0.87, 0.00039], [-length * 0.30, 0, -height * 0.51], paint.azure);
  for (let cell = 0; cell < cells; cell += 1) {
    model.box([length * 0.042, width * 0.41, 0.00034], [(cell - (cells - 1) / 2) * length * 0.069, 0, -height * 0.52], paint.white);
  }
  const [powerX, powerY] = [-length * 0.85, width * 0.47];
  const [balanceX, balanceY] = [-length * 0.84, -width * 0.38];
  for (const [direction, color] of [[1, paint.red], [-1, paint.dark]] as const) {
    model.cable([[-length * 0.45, width * 0.12 * direction, -height * 0.23],
      [-length * 0.66, powerY + direction * 0.004, -height * 0.30], [powerX, powerY + direction * 0.004, -height * 0.24]], 0.00165, color);
  }
  model.cable([[-length * 0.46, -width * 0.27, height * 0.13],
    [-length * 0.66, balanceY, height * 0.065], [balanceX, balanceY, height * 0.055]], 0.0018, paint.rubber);
  model.box([0.010, 0.016, 0.008], [powerX, powerY, -height * 0.21], paint.gold);
  model.box([0.006, 0.016, 0.004], [balanceX, balanceY, height * 0.07], paint.white);
  for (const port of model.part.ports) {
    if (port.id.startsWith('xt60-')) {
      model.pin(port, [powerX, powerY + (port.polarity === 'positive' ? 0.004 : -0.004), -height * 0.21 - 0.004], 0.0044);
    } else {
      const cell = Number(port.id.slice('balance-'.length));
      model.pin(port, [balanceX, balanceY + (cell - cells / 2) * 0.0021, height * 0.07 - 0.002], 0.00155);
    }
  }
}

export function radio(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  const outline = ([[-0.43, -0.26], [-0.42, -0.45], [-0.29, -0.50], [0.33, -0.50], [0.44, -0.37], [0.44, 0.37],
    [0.33, 0.50], [-0.29, 0.50], [-0.42, 0.45], [-0.43, 0.26], [-0.27, 0.20], [-0.27, -0.20]] as const)
    .map(([x, y]) => [x * height, y * width] as const);
  model.prism(outline, length * 0.31, length * 0.52, paint.carbon, length * 0.04);
  model.box([height * 0.38, width * 0.31, 0.0028], [-height * 0.05, 0, -length * 0.26], paint.black);
  model.box([height * 0.30, width * 0.27, 0.0034], [-height * 0.05, 0, -length * 0.28], paint.glass);
  model.box([height * 0.030, width * 0.23, 0.001], [height * 0.06, 0, -length * 0.31], paint.azure);
  for (const y of [-width * 0.32, width * 0.32]) {
    model.column(0.016, 0.018, 0.0032, [height * 0.13, y, -length * 0.265], paint.black, 20);
    model.column(0.010, 0.012, 0.0044, [height * 0.13, y, -length * 0.29], paint.alloy, 16);
    model.rod([height * 0.13, y, -length * 0.30], [height * 0.155, y, -length * 0.47], 0.0025, paint.steel);
    model.column(0.005, 0.004, 0.0048, [height * 0.155, y, -length * 0.49], paint.rubber);
    for (const x of [0.31, 0.38]) {
      model.column(0.0035, 0.0035, 0.003, [height * x, y, -length * 0.265], paint.black);
      model.rod([height * x, y, -length * 0.28], [height * (x + 0.027), y, -length * 0.39], 0.00115, paint.steel);
    }
  }
  for (const y of [-0.17, -0.09, 0, 0.09, 0.17]) model.box([height * 0.044, width * 0.050, 0.002], [-height * 0.24, y * width, -length * 0.265], paint.rubber);
  model.rod([height * 0.38, 0, -length * 0.12], [height * 0.57, 0, -length * 0.11], 0.0034, paint.black, 12);
  model.pins({ elrs: [height * 0.53, 0, -length * 0.165], 'usb-data': [height * 0.40, width * 0.12, -length * 0.24],
    'usb-charge': [-height * 0.25, width * 0.11, length * 0.317] }, 0.0047);
}

export function goggles(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  const casing = ([[-0.43, -0.36], [-0.38, -0.47], [-0.12, -0.50], [0.27, -0.46], [0.33, -0.39], [0.33, 0.39],
    [0.27, 0.46], [-0.12, 0.50], [-0.38, 0.47], [-0.43, 0.36]] as const).map(([x, y]) => [x * length, y * width] as const);
  model.prism(casing, height * 0.39, height * 0.69, paint.black, height * 0.052);
  model.box([length * 0.15, width * 0.82, height * 0.65], [length * 0.34, 0, 0], paint.carbon);
  model.box([0.003, width * 0.69, height * 0.51], [length * 0.42, 0, 0], paint.alloy);
  model.box([length * 0.045, width * 0.81, height * 0.54], [-length * 0.43, 0, 0], paint.rubber);
  model.box([0.003, width * 0.59, height * 0.39], [-length * 0.458, 0, 0], paint.glass);
  model.rod([-length * 0.32, -width * 0.43, 0], [-length * 0.51, -width * 0.36, 0], 0.004, paint.rubber);
  model.rod([-length * 0.32, width * 0.43, 0], [-length * 0.51, width * 0.36, 0], 0.004, paint.rubber);
  for (const y of [-0.24, -0.14, -0.04, 0.06, 0.16]) {
    model.column(0.0034, 0.0034, 0.0013, [length * 0.23, width * y, -height * 0.37], paint.rubber, 8);
  }
  const rfA = [length * 0.14, -width * 0.33, -height * 0.43] as const;
  const rfB = [length * 0.14, width * 0.33, -height * 0.43] as const;
  model.rod(rfA, [length * 0.05, -width * 0.39, -height * 0.88], 0.0027, paint.black);
  model.rod(rfB, [length * 0.25, width * 0.39, -height * 0.69], 0.0037, paint.black);
  model.box([length * 0.18, width * 0.20, height * 0.08], [length * 0.28, width * 0.40, -height * 0.75], paint.rubber);
  model.pins({ 'rf-a': rfA, 'rf-b': rfB, 'dc-in': [-length * 0.29, width * 0.45, -height * 0.36] }, 0.0049);
}

export function charger(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  model.box([length, width, height * 0.91], [0, 0, height * 0.02], paint.rubber);
  model.box([length * 0.96, width * 0.96, height * 0.18], [0, 0, -height * 0.42], paint.azure);
  model.box([length * 0.47, width * 0.82, height * 0.07], [length * 0.11, 0, -height * 0.52], paint.black);
  model.box([length * 0.35, width * 0.69, height * 0.07], [length * 0.12, 0, -height * 0.55], paint.glass);
  model.box([length * 0.042, width * 0.58, 0.0004], [length * 0.23, 0, -height * 0.60], paint.lime);
  for (const y of [-0.25, 0, 0.25]) model.column(0.0033, 0.0033, 0.002, [-length * 0.29, width * y, -height * 0.53], paint.dark);
  for (const [x, y] of [[0.44, -0.29], [-0.44, 0.25]] as const) {
    model.box([length * 0.11, width * 0.29, height * 0.26], [length * x, width * y, -height * 0.41], paint.gold);
  }
  const balance = model.part.ports.filter(({ id }) => id.startsWith('balance-')).map(({ id }) => id);
  model.box([length * 0.20, width * 0.10, height * 0.10], [0, -width * 0.46, -height * 0.52], paint.white);
  model.pins({
    'dc-positive': [length * 0.44, -width * 0.22, -height * 0.55], 'dc-negative': [length * 0.44, -width * 0.36, -height * 0.55],
    'xt60-positive': [-length * 0.44, width * 0.32, -height * 0.55], 'xt60-negative': [-length * 0.44, width * 0.18, -height * 0.55],
    'usb-pd': [length * 0.43, width * 0.25, -height * 0.51],
    ...sideRow(balance, -width * 0.47, length * 0.19, -height * 0.58),
  }, (port) => port.id.startsWith('balance-') ? 0.00135 : 0.0035);
}
