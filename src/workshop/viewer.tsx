import { useEffect, useRef, useState } from 'react';
import {
  AmbientLight, BufferAttribute, BufferGeometry, Color, DirectionalLight, GridHelper, LineBasicMaterial, LineSegments,
  Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import type { Material, Object3D } from 'three';
import type { ReactNode } from 'react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { testIds, toThreePose } from '../contracts';
import type { AssemblyState, BuildRuntime, PartId, PortRef, Pose } from '../contracts';

export type DisplayMode = 'catalog' | 'exploded' | 'workbench';
const views = {
  '¾ view': [0.69, 0.56, -0.70], Top: [0, 1, 0.001], Bottom: [0, -1, 0.001], Front: [0, 0, -1], Flip: [-0.69, -0.56, -0.70],
} as const;

interface ViewerProps {
  build: BuildRuntime;
  assembly: AssemblyState;
  mode: DisplayMode;
  selectedId: PartId;
  latchCheckTime: number | null;
  onPick: (partId: PartId, port?: PortRef) => void;
  displayBar?: ReactNode;
}

function applyPose(root: Object3D, pose: Pose) {
  const { positionM, orientation } = toThreePose(pose);
  root.position.set(...positionM);
  root.quaternion.set(...orientation);
}

function makeScene(canvas: HTMLCanvasElement, build: BuildRuntime) {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const scene = new Scene();
  scene.background = new Color('#1d242c');
  scene.add(new AmbientLight('#e3edff', 1.55));
  const key = new DirectionalLight('#ffecda', 2.3);
  key.position.set(-0.42, 1, -0.69);
  const fill = new DirectionalLight('#a5dbf0', 1.35);
  fill.position.set(0.45, 0.24, 0.37);
  const grid = new GridHelper(4, 80, '#4b5866', '#2b343e');
  const cradlePart = build.definition.parts.find(({ id }) => id === 'cradle');
  const cradleMount = build.definition.mounts.find(({ id }) => id === 'cradle');
  const cradleBottomM = cradlePart && cradleMount
    ? cradleMount.poseBody.positionM[2] + cradlePart.dimensionsM[2].value / 2
    : 0;
  const bench = toThreePose({ positionM: [0, 0, Math.max(0.044, cradleBottomM + 0.004)], orientation: [0, 0, 0, 1] });
  grid.position.y = bench.positionM[1];
  const surface = new Mesh(new PlaneGeometry(8, 8), new MeshStandardMaterial({ color: '#222a33', roughness: 1 }));
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = grid.position.y - 0.001;
  scene.add(key, fill, surface, grid);

  const camera = new PerspectiveCamera(44, 1, 0.005, 12);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0.035, 0);
  controls.minDistance = 0.14;
  controls.maxDistance = 3;
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.autoRotateSpeed = 1.1;
  const models = new Map(build.definition.parts.map((part) => [part.id, build.createPartModel(part)]));
  const mounts = new Map(build.definition.mounts.map(({ id, poseBody }) => [id, poseBody]));
  for (const { root } of models.values()) scene.add(root);
  const wire = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: '#ffd080' }));
  scene.add(wire);

  function setView(view: keyof typeof views) {
    const distance = view === '¾ view' ? 1.04 : camera.position.distanceTo(controls.target);
    const [x, y, z] = views[view];
    camera.position.set(x, y, z).normalize().multiplyScalar(distance).add(controls.target);
    controls.update();
  }
  function zoom(factor: number) {
    const offset = camera.position.clone().sub(controls.target);
    camera.position.copy(offset.setLength(Math.min(controls.maxDistance, Math.max(controls.minDistance, offset.length() * factor))).add(controls.target));
    controls.update();
  }
  function portPosition({ partId, portId }: PortRef) {
    const model = models.get(partId);
    const port = model?.ports[portId];
    if (!model || !port || !model.root.visible) return null;
    return model.root.localToWorld(new Vector3(...toThreePose(port).positionM));
  }
  function updateAssembly(assembly: AssemblyState, mode: DisplayMode) {
    const placed = new Map(assembly.placements.map((placement) => [placement.partId, placement.poseBody]));
    for (const [id, model] of models) {
      const mount = mounts.get(id);
      const assembled = mode === 'catalog' ? mount : placed.get(id);
      model.root.visible = mode !== 'workbench' || !mount || Boolean(assembled);
      applyPose(model.root, mode === 'exploded' ? model.explodedPoseBody : assembled ?? model.explodedPoseBody);
    }
    const segments: number[] = [];
    for (const { from, to } of assembly.connections) {
      const start = portPosition(from);
      const end = portPosition(to);
      if (start && end) segments.push(...start, ...end);
    }
    wire.geometry.dispose();
    wire.geometry = new BufferGeometry();
    if (segments.length) wire.geometry.setAttribute('position', new BufferAttribute(new Float32Array(segments), 3));
    wire.visible = segments.length > 0;
  }
  function dispose() {
    controls.dispose();
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();
    scene.traverse((object) => {
      if (!(object instanceof Mesh || object instanceof LineSegments)) return;
      geometries.add(object.geometry);
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    renderer.dispose();
  }
  setView('¾ view');
  return { renderer, scene, camera, controls, models, updateAssembly, setView, zoom, dispose };
}

export function Viewer({ build, assembly, mode, selectedId, latchCheckTime, onPick, displayBar }: ViewerProps) {
  const area = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fps = useRef<HTMLOutputElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const view = useRef<ReturnType<typeof makeScene> | null>(null);
  const latchStart = useRef<number | null>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const [showLabels, setShowLabels] = useState(false);
  const [rotate, setRotate] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const target = canvas.current;
    const container = area.current;
    if (!target || !container) return;
    let display: ReturnType<typeof makeScene>;
    try {
      display = makeScene(target, build);
    } catch {
      setError('The 3D viewer needs WebGL 2. You can still use the workbench controls.');
      return;
    }
    view.current = display;
    const { renderer, scene, controls, camera, models } = display;
    const latch = models.get('cradle')?.root.getObjectByName('release-latch');
    const screenPosition = new Vector3();
    let frame = 0;
    let frameCount = 0;
    let sampleTime = performance.now();
    let width = 0;
    let height = 0;
    const resize = new ResizeObserver(() => {
      width = container.clientWidth;
      height = container.clientHeight;
      if (width && height) {
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }
    });
    resize.observe(container);
    function render(now: number) {
      frame = requestAnimationFrame(render);
      if (!container || !width || !height) return;
      controls.update();
      if (latch) {
        const elapsed = latchStart.current === null ? Infinity : now - latchStart.current;
        // Open and close with the simulated 120 ms sweep, holding open so it is easy to see on the bench.
        const travel = Math.max(0, Math.min(1, elapsed / 120, (1000 - elapsed) / 120));
        latch.rotation.x = travel * Math.PI / 2;
      }
      renderer.render(scene, camera);
      frameCount += 1;
      const { calls, triangles } = renderer.info.render;
      if (container.dataset.drawCalls !== String(calls)) container.dataset.drawCalls = String(calls);
      if (container.dataset.triangles !== String(triangles)) container.dataset.triangles = String(triangles);
      if (now - sampleTime >= 500) {
        if (fps.current) fps.current.textContent = `${Math.round(1000 * frameCount / (now - sampleTime))} fps`;
        frameCount = 0;
        sampleTime = now;
      }
      if (!labels.current) return;
      for (const label of labels.current.children) {
        if (!(label instanceof HTMLElement)) continue;
        const root = models.get(label.dataset.partId ?? '')?.root;
        if (!root?.visible) { label.hidden = true; continue; }
        root.getWorldPosition(screenPosition).project(camera);
        const { x, y, z } = screenPosition;
        label.hidden = Math.abs(x) > 1 || Math.abs(y) > 1 || Math.abs(z) > 1;
        label.style.transform = `translate(${width * (x + 1) / 2}px, ${height * (1 - y) / 2}px) translate(-50%, -100%)`;
      }
    }
    frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      display.dispose();
      view.current = null;
    };
  }, [build]);

  useEffect(() => { view.current?.updateAssembly(assembly, mode); }, [assembly, build, mode]);
  useEffect(() => { if (view.current) view.current.controls.autoRotate = rotate; }, [build, rotate]);
  useEffect(() => { latchStart.current = latchCheckTime; }, [latchCheckTime]);

  return <div className="rf-viewer">
    <div className="rf-viewbar" aria-label="Camera controls">
      {displayBar}
      <div className="rf-viewtools">
        <label className="rf-inline">View <select aria-label="Camera angle" defaultValue="" onChange={(event) => {
          const name = event.currentTarget.value;
          if (name in views) view.current?.setView(name as keyof typeof views);
          event.currentTarget.value = '';
        }}>
          <option value="" disabled>Snap to…</option>
          {Object.keys(views).map((name) => <option key={name} value={name}>{name}</option>)}
        </select></label>
        <button type="button" className="rf-icon" aria-label="Zoom in" onClick={() => view.current?.zoom(0.8)}>+</button>
        <button type="button" className="rf-icon" aria-label="Zoom out" onClick={() => view.current?.zoom(1.25)}>−</button>
        <button type="button" aria-pressed={rotate} onClick={() => setRotate(!rotate)}>Auto-rotate</button>
        <button type="button" aria-pressed={showLabels} onClick={() => setShowLabels(!showLabels)}>Labels</button>
        <button type="button" onClick={() => {
          const target = area.current?.parentElement;
          if (!target) return;
          const request = document.fullscreenElement === target ? document.exitFullscreen() : target.requestFullscreen();
          void request.catch(() => setError('Fullscreen is unavailable in this browser.'));
        }}>Full screen</button>
      </div>
    </div>
    <div className="rf-stage" ref={area} data-testid={testIds.viewer}>
      <canvas ref={canvas} aria-label="Interactive aircraft model" onPointerDown={(event) => {
        dragStart.current = { x: event.clientX, y: event.clientY };
      }} onClick={(event) => {
        const start = dragStart.current;
        const active = view.current;
        if (!active || !start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const raycaster = new Raycaster();
        raycaster.setFromCamera(new Vector2(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height), active.camera);
        const roots = [...active.models.values()].map(({ root }) => root).filter(({ visible }) => visible);
        for (const { object } of raycaster.intersectObjects(roots)) {
          const { partId, portId } = object.userData;
          if (typeof partId !== 'string') continue;
          onPick(partId, typeof portId === 'string' && mode === 'workbench' ? { partId, portId } : undefined);
          break;
        }
      }} />
      {showLabels && <div className="rf-overlay" ref={labels} aria-hidden="true">
        {build.definition.parts.map(({ id }) => <span key={id} data-part-id={id} data-selected={id === selectedId}>{id}</span>)}
      </div>}
      <p className="rf-stagehint" aria-hidden="true">Drag to turn, scroll to zoom, click a part to see what it does</p>
      <output className="rf-fps" ref={fps} data-testid={testIds.fps} aria-label="Frames per second">— fps</output>
      {error && <p className="rf-viewerror" role="status">{error}</p>}
    </div>
  </div>;
}
