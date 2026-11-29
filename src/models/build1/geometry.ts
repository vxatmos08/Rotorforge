import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Group, Mesh,
  MeshStandardMaterial, Quaternion, Shape, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toThreePose } from '../../contracts';
import type { PartDef, Port, Pose, Vec3 } from '../../contracts';

export const paint = {
  carbon: 0x292c32, black: 0x12161d, dark: 0x202634, rubber: 0x363b44,
  steel: 0xb8c3cd, alloy: 0x7a869b, copper: 0xbc621f, gold: 0xf0b74e,
  white: 0xecf0eb, red: 0xf54a3d, lime: 0xb1ed67, ink: 0x314652,
  azure: 0x68d6ec, glass: 0x1f537c, violet: 0x9a6dec, pcb: 0x163a36,
} as const;

export const pose = (positionM: Vec3): Pose => ({ positionM, orientation: [0, 0, 0, 1] });
const relative = (point: Vec3): Vector3 => new Vector3(...toThreePose(pose(point)).positionM);

export type PositionMap = Readonly<Record<string, Vec3>>;
type Point2 = readonly [forward: number, right: number];

export class ModelGeometry {
  readonly root = new Group();
  readonly size: Vec3;
  readonly ports: Record<string, Pose> = {};
  private readonly batches = new Map<number, BufferGeometry[]>();
  private readonly materials = new Map<number, MeshStandardMaterial>();

  constructor(readonly part: PartDef) {
    this.root.name = part.id;
    this.root.userData['partId'] = part.id;
    const [length, width, height] = part.dimensionsM;
    this.size = [length.value, width.value, height.value];
  }

  private material(color: number): MeshStandardMaterial {
    let material = this.materials.get(color);
    if (!material) {
      const metal = color === paint.steel || color === paint.alloy || color === paint.gold || color === paint.copper;
      material = new MeshStandardMaterial({ color, metalness: metal ? 0.45 : 0.05, roughness: metal ? 0.43 : 0.68 });
      this.materials.set(color, material);
    }
    return material;
  }

  shape(geometry: BufferGeometry, color: number, point: Vec3 = [0, 0, 0], port?: Port): void {
    const translation = relative(point);
    geometry.translate(translation.x, translation.y, translation.z);
    if (port) {
      const mesh = new Mesh(geometry, this.material(color));
      mesh.name = `port:${port.id}`;
      mesh.userData['partId'] = this.part.id;
      mesh.userData['portId'] = port.id;
      mesh.userData['polarity'] = port.polarity;
      this.root.add(mesh);
      return;
    }
    const batch = this.batches.get(color) ?? [];
    // The mixed primitive geometries need the same index and attribute layout.
    if (geometry.index) {
      batch.push(geometry.toNonIndexed());
      geometry.dispose();
    } else {
      batch.push(geometry);
    }
    this.batches.set(color, batch);
  }

  box(size: Vec3, point: Vec3, color: number): void {
    this.shape(new BoxGeometry(size[1], size[2], size[0]), color, point);
  }

  column(topRadius: number, bottomRadius: number, height: number, point: Vec3, color: number, sides = 12): void {
    this.shape(new CylinderGeometry(topRadius, bottomRadius, height, sides), color, point);
  }

  rod(from: Vec3, to: Vec3, radius: number, color: number, sides = 8): void {
    const start = relative(from);
    const tip = relative(to);
    const axis = tip.clone().sub(start);
    const middle = start.addScaledVector(axis, 0.5);
    const cylinder = new CylinderGeometry(radius, radius, axis.length(), sides);
    cylinder.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize()));
    cylinder.translate(middle.x, middle.y, middle.z);
    this.shape(cylinder, color);
  }

  cable(points: readonly Vec3[], radius: number, color: number): void {
    const path = new CatmullRomCurve3(points.map(relative));
    this.shape(new TubeGeometry(path, points.length * 4, radius, 6, false), color);
  }

  prism(contour: readonly Point2[], baseDown: number, thickness: number, color: number, corner = 0, lift?: (x: number, y: number) => number): void {
    const shape = new Shape();
    contour.forEach(([forward, right], index) => {
      if (index === 0) shape.moveTo(right, forward);
      else shape.lineTo(right, forward);
    });
    shape.closePath();
    const geometry = new ExtrudeGeometry(shape, {
      depth: thickness, steps: 1, bevelEnabled: corner > 0, bevelThickness: corner, bevelSize: corner, bevelSegments: 1,
    });
    geometry.rotateX(-Math.PI / 2);
    if (lift) {
      const positions = geometry.getAttribute('position');
      for (let index = 0; index < positions.count; index += 1) {
        positions.setY(index, positions.getY(index) + lift(-positions.getZ(index), positions.getX(index)));
      }
      geometry.computeVertexNormals();
    }
    this.shape(geometry, color, [0, 0, baseDown]);
  }

  arrow(point: Vec3, length: number, color: number = paint.white): void {
    const [x, y, z] = point;
    const polygon: Point2[] = [[0.5, 0], [-0.1, 0.4], [-0.1, 0.16], [-0.5, 0.16], [-0.5, -0.16], [-0.1, -0.16], [-0.1, -0.4]];
    this.prism(polygon.map(([dx, dy]) => [x + dx * length, y + dy * length]), z, 0.00015, color);
  }

  pin(port: Port, position: Vec3, size: number): void {
    this.ports[port.id] = pose(position);
    const color = port.polarity === 'positive' ? paint.red : port.polarity === 'negative' ? paint.black
      : port.signal === 'video' ? paint.gold : port.signal === 'uart' || port.signal === 'dshot' ? paint.azure : paint.steel;
    const depth = size * 0.30;
    const geometry = port.signal === 'rf'
      ? new CylinderGeometry(size / 2, size / 2, depth, 10)
      : new BoxGeometry(port.signal === 'usb' ? size * 1.6 : size, depth, size);
    this.shape(geometry, color, position, port);
    if (port.polarity) {
      const [x, y, z] = position;
      const upper = z - depth / 2 - size * 0.04;
      this.box([size * 0.60, size * 0.16, size * 0.08], [x, y, upper], paint.white);
      if (port.polarity === 'positive') this.box([size * 0.16, size * 0.60, size * 0.08], [x, y, upper], paint.white);
    }
  }

  pins(positions: PositionMap, size: number | ((port: Port) => number)): void {
    for (const port of this.part.ports) {
      const position = positions[port.id];
      if (!position) throw new Error(`Missing visual pin for ${this.part.id}.${port.id}`);
      this.pin(port, position, typeof size === 'number' ? size : size(port));
    }
  }

  finish(): Group {
    for (const [color, batch] of this.batches) {
      const geometry = batch.length === 1 ? batch[0] : mergeGeometries(batch);
      if (!geometry) throw new Error(`Could not batch geometry for ${this.part.id}`);
      if (batch.length > 1) for (const primitive of batch) primitive.dispose();
      const mesh = new Mesh(geometry, this.material(color));
      mesh.userData['partId'] = this.part.id;
      this.root.add(mesh);
    }
    this.batches.clear();
    return this.root;
  }
}

export function row(ids: readonly string[], x: number, width: number, z: number): PositionMap {
  return Object.fromEntries(ids.map((id, index) => [id, [x, (index + 0.5) * width / ids.length - width / 2, z]]));
}

export function sideRow(ids: readonly string[], y: number, length: number, z: number): PositionMap {
  return Object.fromEntries(ids.map((id, index) => [id, [(index + 0.5) * length / ids.length - length / 2, y, z]]));
}
