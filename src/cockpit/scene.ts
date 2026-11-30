import {
  BoxGeometry, CircleGeometry, Color, DirectionalLight, DoubleSide, Fog, GridHelper, Group,
  HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, Vector3, WebGLRenderer,
} from 'three';
import { toThreePose } from '../contracts';
import type { AssemblyState, BuildRuntime, PartId, Pose, SimState } from '../contracts';
import { practiceTarget } from '../data/build2';

export type View = 'chase' | 'fpv';

export function setPose(object: Group, pose: Pose) {
  const { positionM, orientation } = toThreePose(pose);
  object.position.set(...positionM);
  object.quaternion.set(...orientation);
}

function practiceMarker() {
  const marker = new Group();
  setPose(marker, { positionM: practiceTarget.centerWorldM, orientation: [0, 0, 0, 1] });
  const { radiusM } = practiceTarget;
  const backing = new Mesh(new CircleGeometry(radiusM, 48), new MeshStandardMaterial({ color: '#334c55' }));
  const paint = new MeshStandardMaterial({ color: '#f5cf7b' });
  for (const [inner, outer] of [[radiusM - 0.045, radiusM], [0.28, 0.31], [0, 0.055]] as const) {
    const ring = new Mesh(new RingGeometry(inner, outer, 48), paint);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.004;
    marker.add(ring);
  }
  backing.rotation.x = -Math.PI / 2;
  backing.position.y = 0.002;
  marker.add(backing);
  return marker;
}

export function createFlightScene(canvas: HTMLCanvasElement, build: BuildRuntime, assembly: AssemblyState, payloadId?: PartId) {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const scene = new Scene();
  scene.background = new Color('#abcbd9');
  scene.fog = new Fog('#abcbd9', 28, 110);
  scene.add(new HemisphereLight('#ecf9ff', '#556143', 2.2));
  const sun = new DirectionalLight('#fff0dc', 2.1);
  sun.position.set(-5, 10, 3);
  scene.add(sun);

  const ground = new Mesh(new PlaneGeometry(300, 300), new MeshStandardMaterial({ color: '#667e5b' }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.004;
  scene.add(ground, new GridHelper(80, 80, '#78916b', '#708662'));
  const pad = new Mesh(new CircleGeometry(0.55, 32), new MeshStandardMaterial({ color: '#38474c', side: DoubleSide }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.002;
  scene.add(pad);
  const virtualFpv = build.definition.id === 'build2';
  if (virtualFpv) scene.add(practiceMarker());
  const marking = new MeshStandardMaterial({ color: '#e8d39e' });
  for (const [width, depth, x, z] of [[0.04, 0.34, -0.11, 0], [0.04, 0.34, 0.11, 0], [0.23, 0.04, 0, 0]] as const) {
    const stripe = new Mesh(new BoxGeometry(width, 0.002, depth), marking);
    stripe.position.set(x, 0.004, z);
    scene.add(stripe);
  }
  const pylon = new BoxGeometry(0.33, 1, 0.33);
  const pylonMaterial = new MeshStandardMaterial({ color: '#b97445' });
  for (const [x, z] of [[-3, -5], [3, -5], [-3, -12], [3, -12], [-6, 2], [6, 2]] as const) {
    const marker = new Mesh(pylon, pylonMaterial);
    marker.position.set(x, 0.5, z);
    scene.add(marker);
  }

  const drone = new Group();
  scene.add(drone);
  let payloadSocket: Group | undefined;
  for (const placement of assembly.placements) {
    const part = build.definition.parts.find(({ id }) => id === placement.partId);
    if (!part) continue;
    const socket = new Group();
    setPose(socket, placement.poseBody);
    socket.add(build.createPartModel(part).root);
    drone.add(socket);
    if (part.id === payloadId) payloadSocket = socket;
  }
  const latch = drone.getObjectByName('release-latch');
  const pilotMount = new Group();
  const cameraPart = assembly.placements.find(({ partId }) => partId === 'camera');
  if (cameraPart) setPose(pilotMount, cameraPart.poseBody);
  const pilot = new PerspectiveCamera(88, 1, 0.005, 140);
  pilot.position.z = -0.01;
  if (virtualFpv) pilot.rotation.x = -Math.PI / 10;
  pilotMount.add(pilot);
  drone.add(pilotMount);

  const chase = new PerspectiveCamera(56, 1, 0.015, 140);
  const center = new Vector3();
  const bearing = new Vector3();
  let width = 0;
  let height = 0;
  return {
    draw(state: SimState | undefined, view: View) {
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
        width = Math.max(1, canvas.clientWidth);
        height = Math.max(1, canvas.clientHeight);
        renderer.setSize(width, height, false);
        pilot.aspect = chase.aspect = width / height;
        pilot.updateProjectionMatrix();
        chase.updateProjectionMatrix();
      }
      if (state) setPose(drone, state.poseWorld);
      if (latch) latch.rotation.x = (state?.payload.servoTravel ?? 0) * Math.PI / 2;
      if (payloadSocket && state?.payload.released && state.payload.poseWorld) {
        if (payloadSocket.parent === drone) scene.add(payloadSocket);
        setPose(payloadSocket, state.payload.poseWorld);
      }
      const fpv = view === 'fpv';
      drone.visible = !fpv;
      if (fpv && !virtualFpv && !state?.videoAvailable) {
        renderer.setClearColor('#091218');
        renderer.clear();
        return;
      }
      if (!fpv) {
        center.copy(drone.position);
        bearing.set(0, 0, 1).applyQuaternion(drone.quaternion);
        bearing.y = 0;
        if (bearing.lengthSq() < 0.01) bearing.set(0, 0, 1);
        chase.position.copy(center).addScaledVector(bearing.normalize(), 1.65);
        chase.position.y += 0.82;
        chase.lookAt(center);
      }
      renderer.render(scene, fpv ? pilot : chase);
    },
    dispose() {
      scene.traverse((object) => {
        if (object instanceof Mesh || object instanceof GridHelper) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) material.dispose();
        }
      });
      renderer.dispose();
    },
  };
}
