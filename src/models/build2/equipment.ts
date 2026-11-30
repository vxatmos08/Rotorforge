import { toThreePose } from '../../contracts';
import { ModelGeometry, paint, pose, row, sideRow } from '../build1/geometry';

export function pwmReceiver(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  model.box([length, width, 0.0012], [0, 0, 0.0017], paint.pcb);
  model.box([length * 0.52, width * 0.77, height * 0.58], [-length * 0.10, 0, -height * 0.14], paint.carbon);
  model.box([length * 0.16, width * 0.22, 0.0004], [-length * 0.12, width * 0.22, -height * 0.47], paint.azure);
  model.box([length * 0.30, width * 0.93, height * 0.48], [length * 0.36, 0, -height * 0.07], paint.black);
  const antennaBase = [-length * 0.38, width * 0.19, -height * 0.34] as const;
  model.cable([antennaBase, [-length * 0.74, width * 0.40, -height * 0.8],
    [-length * 1.18, width * 0.46, -height * 1.4]], 0.00049, paint.black);
  model.rod([-length * 1.10, width * 0.46, -height * 1.4], [-length * 1.48, width * 0.38, -height * 1.4], 0.0010, paint.rubber);
  model.pins({
    ...row(['pwm1', 'pwm2', 'pwm3', 'pwm4'], length * 0.44, width * 0.84, -height * 0.37),
    ...sideRow(['5v', 'gnd'], -width * 0.43, length * 0.38, height * 0.13),
    ...sideRow(['servo-5v', 'servo-gnd'], width * 0.43, length * 0.38, height * 0.13),
    antenna: antennaBase,
  }, 0.00175);
}

export function servo(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  model.box([length, width, height * 0.70], [0, 0, height * 0.05], paint.black);
  model.box([length * 0.9, width, height * 0.25], [0, 0, -height * 0.34], paint.alloy);
  model.box([length * 1.25, width * 0.86, 0.0012], [0, 0, height * 0.21], paint.dark);
  model.column(width * 0.34, width * 0.38, height * 0.18, [-length * 0.29, 0, height * 0.42], paint.alloy, 12);
  model.box([length * 0.67, width * 0.29, 0.0015], [-length * 0.08, 0, height * 0.51], paint.white);
  for (const [portId, color] of [['gnd', paint.black], ['5v', paint.red], ['signal', paint.gold]] as const) {
    const port = model.part.ports.find(({ id }) => id === portId);
    if (!port) throw new Error(`Missing release servo port ${portId}`);
    const y = portId === 'gnd' ? -0.0025 : portId === 'signal' ? 0.0025 : 0;
    const tip = [-length * 1.05, y, -height * 0.17] as const;
    model.cable([[-length * 0.50, y, height * 0.04], [-length * 0.76, y, 0], tip], 0.00055, color);
    model.pin(port, tip, 0.00155);
  }
  model.box([0.004, 0.008, 0.003], [-length * 0.99, 0, -height * 0.115], paint.rubber);
}

export function capacitor(model: ModelGeometry): void {
  const [length, width] = model.size;
  const radius = width / 2;
  model.rod([-length * 0.46, 0, 0], [length * 0.45, 0, 0], radius, paint.black, 16);
  model.rod([-length * 0.50, 0, 0], [-length * 0.46, 0, 0], radius * 0.93, paint.alloy, 16);
  model.rod([length * 0.38, 0, 0], [length * 0.54, 0, 0], radius * 0.96, paint.rubber, 16);
  model.box([length * 0.74, 0.0014, 0.0005], [0, -radius * 0.55, -radius * 0.84], paint.white);
  for (const port of model.part.ports) {
    const y = port.polarity === 'positive' ? 0.002 : -0.002;
    const tip = [length * 0.66, y * 1.65, 0.0011] as const;
    model.rod([length * 0.51, y, 0], tip, 0.00045, paint.steel, 6);
    model.pin(port, tip, 0.0019);
  }
}

export function cradle(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  const top = -height * 0.5;
  const sole = height * 0.5;
  const footHeight = sole * 0.17;
  // The neutral soles match the bottom of the catalog cradle envelope.
  for (const y of [-width * 0.43, width * 0.43]) {
    model.box([length * 0.76, width * 0.14, footHeight], [0, y, sole - footHeight / 2], paint.rubber);
    for (const direction of [-1, 1]) {
      model.rod([length * 0.27 * direction, y * 0.65, top + 0.004],
        [length * 0.35 * direction, y, sole - footHeight], 0.0027, paint.alloy, 10);
    }
    model.box([length * 0.76, width * 0.065, 0.004], [0, y * 0.63, top + 0.002], paint.carbon);
  }
  for (const x of [-length * 0.27, length * 0.27]) {
    model.box([0.004, width * 0.63, 0.005], [x, 0, top + 0.0025], paint.dark);
  }

  // A visual pivot on the training cradle can be driven from the simulated latch travel.
  const hinge = [length * 0.39, 0, height * 0.29] as const;
  model.rod([length * 0.35, -width * 0.23, top + 0.005], [hinge[0], -width * 0.23, hinge[2]], 0.0025, paint.carbon);
  model.rod([length * 0.35, width * 0.23, top + 0.005], [hinge[0], width * 0.23, hinge[2]], 0.0025, paint.carbon);
  const latch = new ModelGeometry(model.part);
  latch.rod([0, -width * 0.25, 0], [0, width * 0.25, 0], 0.002, paint.steel);
  latch.box([length * 0.23, width * 0.24, 0.0036], [-length * 0.115, 0, 0.006], paint.gold);
  latch.box([0.003, width * 0.24, 0.007], [0, 0, 0.003], paint.gold);
  const pivot = latch.finish();
  pivot.name = 'release-latch';
  pivot.position.set(...toThreePose(pose(hinge)).positionM);
  model.root.add(pivot);
}

export function trainingPackage(model: ModelGeometry): void {
  const [length, width, height] = model.size;
  const corners = ([[-0.44, -0.5], [0.44, -0.5], [0.50, -0.44], [0.50, 0.44],
    [0.44, 0.50], [-0.44, 0.50], [-0.50, 0.44], [-0.50, -0.44]] as const)
    .map(([x, y]) => [x * length, y * width] as const);
  const orange = 0xe58342;
  model.prism(corners, height * 0.48, height * 0.96, orange, height * 0.02);
  for (const x of [-length * 0.24, length * 0.24]) {
    model.box([length * 0.15, width * 0.98, 0.0004], [x, 0, -height * 0.503], paint.black);
    model.box([length * 0.15, width * 0.98, 0.0004], [x, 0, height * 0.503], paint.black);
    for (const y of [-width * 0.50, width * 0.50]) {
      model.box([length * 0.15, 0.0004, height * 0.96], [x, y, 0], paint.black);
    }
  }
  // Small white chevrons make the practice load visible from below.
  for (const x of [-length * 0.09, length * 0.09]) {
    model.arrow([x, 0, height * 0.522], length * 0.14, paint.white);
  }
}
