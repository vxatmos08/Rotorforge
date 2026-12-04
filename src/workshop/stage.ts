import {
  AmbientLight, BufferAttribute, CanvasTexture, Color, DirectionalLight, GridHelper, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator, QuadraticBezierCurve3, Scene,
  SphereGeometry, SRGBColorSpace, TubeGeometry, Vector3, WebGLRenderer,
} from 'three';
import type { BufferGeometry, Material, Object3D } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Group } from 'three';

/** A bright product-studio stage: dark carbon parts read clearly against it. */
export function createStudio(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.55;
  room.dispose();
  pmrem.dispose();
  const key = new DirectionalLight('#fff4e6', 2.1);
  key.position.set(-0.5, 1.1, -0.6);
  const rim = new DirectionalLight('#dceaff', 1.1);
  rim.position.set(0.6, 0.5, 0.8);
  scene.add(new HemisphereLight('#ffffff', '#c9ced6', 1.1), new AmbientLight('#ffffff', 0.25), key, rim);

  const camera = new PerspectiveCamera(38, 1, 0.005, 12);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.enablePan = false;
  controls.minDistance = 0.12;
  controls.maxDistance = 3;

  function dispose() {
    controls.dispose();
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();
    scene.traverse((object) => {
      if (!(object instanceof Mesh || object instanceof GridHelper)) return;
      geometries.add(object.geometry);
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) {
      if ('map' in material && material.map instanceof CanvasTexture) material.map.dispose();
      material.dispose();
    }
    scene.environment?.dispose();
    renderer.dispose();
  }
  return { renderer, scene, camera, controls, dispose };
}

/** Soft contact shadow and a faint measuring grid at bench height. */
export function addFloor(scene: Scene, heightY: number, radiusM: number) {
  const size = 128;
  const paint = document.createElement('canvas');
  paint.width = size;
  paint.height = size;
  const context = paint.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(22,28,36,0.34)');
    gradient.addColorStop(0.55, 'rgba(22,28,36,0.12)');
    gradient.addColorStop(1, 'rgba(22,28,36,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const shadow = new Mesh(new PlaneGeometry(radiusM * 2, radiusM * 2),
    new MeshBasicMaterial({ map: new CanvasTexture(paint), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = heightY - 0.0005;
  const grid = new GridHelper(1.6, 64, '#aab3bd', '#c9d0d7');
  grid.position.y = heightY - 0.001;
  for (const material of Array.isArray(grid.material) ? grid.material : [grid.material]) {
    material.transparent = true;
    material.opacity = 0.45;
    material.depthWrite = false;
  }
  scene.add(grid, shadow);
  return { shadow, grid };
}

const emissive = { none: [0x000000, 0], hover: [0xffffff, 0.14], select: [0xf0a81c, 0.26], trace: [0x2f6fdf, 0.38] } as const;
export type Highlight = keyof typeof emissive;

export function highlight(root: Object3D, kind: Highlight) {
  const [color, intensity] = emissive[kind];
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!(material instanceof MeshStandardMaterial)) continue;
      material.emissive.setHex(color);
      material.emissiveIntensity = intensity;
    }
  });
}

function wireCurve(start: Vector3, end: Vector3) {
  const span = start.distanceTo(end);
  const middle = start.clone().add(end).multiplyScalar(0.5);
  middle.y += Math.min(0.05, 0.12 * span + 0.006);
  return new QuadraticBezierCurve3(start, middle, end);
}

const segments = 18;
const sides = 5;
/** Triangles in one tube, used to map a ray hit back to its wire. */
export const wireTriangles = segments * sides * 2;

/** All wires merge into one mesh so a full harness costs one draw call. */
export function buildHarness(wires: readonly { start: Vector3; end: Vector3; color: string }[]) {
  const parts = wires.map(({ start, end, color }) => {
    const tube = new TubeGeometry(wireCurve(start, end), segments, 0.0011, sides, false);
    const tint = new Color(color);
    const colors = new Float32Array(tube.getAttribute('position').count * 3);
    for (let index = 0; index < colors.length; index += 3) colors.set([tint.r, tint.g, tint.b], index);
    tube.setAttribute('color', new BufferAttribute(colors, 3));
    return tube;
  });
  const geometry = parts.length ? mergeGeometries(parts) : null;
  for (const part of parts) part.dispose();
  return geometry;
}

/** A thick, always-on-top copy of one wire with its two end pins marked. */
export function createTrace() {
  const group = new Group();
  const material = new MeshBasicMaterial({ color: '#2f6fdf', depthTest: false, transparent: true });
  const tube = new Mesh(undefined, material);
  const ends = [0, 1].map(() => new Mesh(new SphereGeometry(0.0042, 16, 12), new MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true })));
  const cores = [0, 1].map(() => new Mesh(new SphereGeometry(0.0026, 16, 12), material));
  for (const mesh of [tube, ...ends, ...cores]) { mesh.renderOrder = 10; group.add(mesh); }
  group.visible = false;
  return {
    group,
    show(start: Vector3 | null, end: Vector3 | null, color: string) {
      if (!start || !end) { group.visible = false; return; }
      tube.geometry.dispose();
      tube.geometry = new TubeGeometry(wireCurve(start, end), 40, 0.0019, 8, false);
      material.color.set(color);
      ends[0]?.position.copy(start); ends[1]?.position.copy(end);
      cores[0]?.position.copy(start); cores[1]?.position.copy(end);
      group.visible = true;
    },
    hide() { group.visible = false; },
  };
}
