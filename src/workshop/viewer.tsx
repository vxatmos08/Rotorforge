import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Box3, Mesh, MeshStandardMaterial, Raycaster, Vector2, Vector3 } from 'three';
import type { Object3D } from 'three';
import { testIds, toThreePose } from '../contracts';
import type { AssemblyState, BuildRuntime, Connection, PartId, PortRef, Pose } from '../contracts';
import { partLabel, sameWire, wireKind, wireKinds, wireName } from './labels';
import { addFloor, buildHarness, createStudio, createTrace, highlight, wireTriangles } from './stage';

export type DisplayMode = 'catalog' | 'exploded' | 'workbench';
const views = {
  '¾ view': [0.69, 0.56, -0.70], Top: [0, 1, 0.001], Bottom: [0, -1, 0.001], Front: [0, 0.12, -1], Side: [1, 0.12, 0], Flip: [-0.69, -0.56, -0.70],
} as const;
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

interface ViewerProps {
  build: BuildRuntime;
  assembly: AssemblyState;
  mode: DisplayMode;
  selectedId: PartId;
  latchCheckTime: number | null;
  wires: readonly Connection[];
  trace: Connection | null;
  focusRequest: number;
  onPick: (partId: PartId, port?: PortRef) => void;
  onTrace: (wire: Connection | null) => void;
  toolbar?: ReactNode;
  children?: ReactNode;
}

function applyPose(root: Object3D, pose: Pose) {
  const { positionM, orientation } = toThreePose(pose);
  root.position.set(...positionM);
  root.quaternion.set(...orientation);
}

export function benchHeight(build: BuildRuntime) {
  const cradlePart = build.definition.parts.find(({ id }) => id === 'cradle');
  const cradleMount = build.definition.mounts.find(({ id }) => id === 'cradle');
  const cradleBottomM = cradlePart && cradleMount ? cradleMount.poseBody.positionM[2] + cradlePart.dimensionsM[2].value / 2 : 0;
  return toThreePose({ positionM: [0, 0, Math.max(0.044, cradleBottomM + 0.004)], orientation: [0, 0, 0, 1] }).positionM[1];
}

function makeScene(canvas: HTMLCanvasElement, build: BuildRuntime) {
  const studio = createStudio(canvas);
  const { scene, camera, controls } = studio;
  addFloor(scene, benchHeight(build), 0.42);
  controls.target.set(0, 0.045, 0);
  controls.autoRotateSpeed = 1.1;
  const definition = build.definition;
  const models = new Map(definition.parts.map((part) => [part.id, build.createPartModel(part)]));
  const mounts = new Map(definition.mounts.map(({ id, poseBody }) => [id, poseBody]));
  for (const { root } of models.values()) scene.add(root);
  const harness = new Mesh(undefined, new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05, transparent: true }));
  harness.visible = false;
  const trace = createTrace();
  scene.add(harness, trace.group);
  let shownWires: readonly Connection[] = [];
  let goal: { target: Vector3; position: Vector3 } | null = null;

  function setView(view: keyof typeof views) {
    const distance = view === '¾ view' ? 0.74 : camera.position.distanceTo(controls.target);
    if (view === '¾ view') controls.target.set(0, 0.045, 0);
    const [x, y, z] = views[view];
    camera.position.set(x, y, z).normalize().multiplyScalar(distance).add(controls.target);
    goal = null;
    controls.update();
  }
  function zoom(factor: number) {
    const offset = camera.position.clone().sub(controls.target);
    camera.position.copy(offset.setLength(Math.min(controls.maxDistance, Math.max(controls.minDistance, offset.length() * factor))).add(controls.target));
    goal = null;
    controls.update();
  }
  function focus(partId: PartId) {
    const root = models.get(partId)?.root;
    if (!root?.visible) return;
    const box = new Box3().setFromObject(root);
    const center = box.getCenter(new Vector3());
    const radius = Math.max(0.02, box.getSize(new Vector3()).length() / 2);
    const direction = camera.position.clone().sub(controls.target).normalize();
    const position = center.clone().add(direction.multiplyScalar(Math.max(controls.minDistance, radius * 3.4)));
    if (reducedMotion()) {
      controls.target.copy(center);
      camera.position.copy(position);
      controls.update();
    } else {
      goal = { target: center, position };
    }
  }
  function stepCamera() {
    if (!goal) return;
    controls.target.lerp(goal.target, 0.16);
    camera.position.lerp(goal.position, 0.16);
    if (camera.position.distanceTo(goal.position) < 0.0005) goal = null;
  }
  function portPosition({ partId, portId }: PortRef) {
    const model = models.get(partId);
    const port = model?.ports[portId];
    if (!model || !port || !model.root.visible) return null;
    model.root.updateMatrixWorld(true);
    return model.root.localToWorld(new Vector3(...toThreePose(port).positionM));
  }
  function wireColor(wire: Connection) {
    return wireKinds[wireKind(definition, wire)].color;
  }
  function updateAssembly(assembly: AssemblyState, mode: DisplayMode, wires: readonly Connection[], selectedId: PartId) {
    const placed = new Map(assembly.placements.map((placement) => [placement.partId, placement.poseBody]));
    for (const [id, model] of models) {
      const mount = mounts.get(id);
      const assembled = mode === 'catalog' ? mount : placed.get(id);
      // Bench equipment (radio, goggles, charger) stays off the stage until it is selected, so the aircraft fills the view.
      model.root.visible = mount ? mode !== 'workbench' || Boolean(assembled) : id === selectedId;
      applyPose(model.root, mode === 'exploded' ? model.explodedPoseBody : assembled ?? model.explodedPoseBody);
    }
    const drawn: Connection[] = [];
    const tubes: { start: Vector3; end: Vector3; color: string }[] = [];
    for (const wire of wires) {
      const start = portPosition(wire.from);
      const end = portPosition(wire.to);
      if (!start || !end) continue;
      drawn.push(wire);
      tubes.push({ start, end, color: wireColor(wire) });
    }
    shownWires = drawn;
    harness.geometry.dispose();
    const geometry = buildHarness(tubes);
    if (geometry) harness.geometry = geometry;
    harness.visible = Boolean(geometry);
  }
  function showTrace(wire: Connection | null) {
    if (!wire) { trace.hide(); harness.material.opacity = 1; return; }
    trace.show(portPosition(wire.from), portPosition(wire.to), wireColor(wire));
    harness.material.opacity = trace.group.visible ? 0.35 : 1;
  }
  function pick(ray: Raycaster): { partId?: PartId; portId?: string; wire?: Connection } | null {
    const roots = [...models.values()].map(({ root }) => root).filter(({ visible }) => visible);
    const targets: Object3D[] = harness.visible ? [harness, ...roots] : roots;
    for (const hit of ray.intersectObjects(targets)) {
      if (hit.object === harness) {
        const wire = shownWires[Math.floor((hit.faceIndex ?? 0) / wireTriangles)];
        if (wire) return { wire };
        continue;
      }
      const { partId, portId } = hit.object.userData;
      if (typeof partId === 'string') return { partId, ...(typeof portId === 'string' ? { portId } : {}) };
    }
    return null;
  }
  setView('¾ view');
  const refreshHighlights: () => void = () => {};
  return { ...studio, models, updateAssembly, setView, zoom, focus, stepCamera, showTrace, pick, refreshHighlights };
}

export function Viewer(props: ViewerProps) {
  const { build, assembly, mode, selectedId, latchCheckTime, wires, trace, focusRequest, onPick, onTrace, toolbar, children } = props;
  const area = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fps = useRef<HTMLOutputElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const view = useRef<ReturnType<typeof makeScene> | null>(null);
  const latchStart = useRef<number | null>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const pointer = useRef<{ x: number; y: number; dirty: boolean } | null>(null);
  const live = useRef({ selectedId, trace, onPick, onTrace, mode });
  live.current = { selectedId, trace, onPick, onTrace, mode };
  const [showLabels, setShowLabels] = useState(mode === 'exploded');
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
      setError('The 3D view needs WebGL 2. You can still build with the panel on the left.');
      return;
    }
    view.current = display;
    const { renderer, scene, controls, camera, models } = display;
    const latch = models.get('cradle')?.root.getObjectByName('release-latch');
    const screenPosition = new Vector3();
    const ray = new Raycaster();
    let hovered: string | null = null;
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

    function hover() {
      const state = pointer.current;
      if (!state?.dirty || !tip.current) return;
      state.dirty = false;
      ray.setFromCamera(new Vector2(2 * state.x / width - 1, 1 - 2 * state.y / height), camera);
      const hit = display.pick(ray);
      const partId = hit?.partId ?? null;
      if (partId !== hovered) {
        hovered = partId;
        refreshHighlights();
      }
      const text = hit?.wire ? wireName(build.definition, hit.wire)
        : partId ? build.definition.parts.find(({ id }) => id === partId)?.name ?? partLabel(partId) : '';
      tip.current.textContent = text;
      tip.current.hidden = !text;
      tip.current.style.transform = `translate(${state.x + 14}px, ${state.y + 14}px)`;
      target!.style.cursor = text ? 'pointer' : '';
    }
    function refreshHighlights() {
      const { selectedId: selected, trace: traced } = live.current;
      const ends = new Set(traced ? [traced.from.partId, traced.to.partId] : []);
      for (const [id, { root }] of models) {
        highlight(root, id === selected ? 'select' : ends.has(id) ? 'trace' : id === hovered ? 'hover' : 'none');
      }
    }
    display.refreshHighlights = refreshHighlights;
    refreshHighlights();

    function render(now: number) {
      frame = requestAnimationFrame(render);
      if (!container || !width || !height) return;
      display.stepCamera();
      controls.update();
      hover();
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
        label.style.transform = `translate(${width * (x + 1) / 2}px, ${height * (1 - y) / 2}px) translate(-50%, -130%)`;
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

  useEffect(() => {
    view.current?.updateAssembly(assembly, mode, wires, selectedId);
    view.current?.showTrace(trace);
  }, [assembly, build, mode, wires, trace, selectedId]);
  const benchSelected = useRef(false);
  useEffect(() => {
    const bench = !build.definition.mounts.some(({ id }) => id === selectedId);
    if (bench) view.current?.focus(selectedId);
    else if (benchSelected.current) view.current?.setView('¾ view');
    benchSelected.current = bench;
  }, [build, selectedId]);
  useEffect(() => { view.current?.refreshHighlights(); }, [selectedId, trace, build]);
  useEffect(() => { if (focusRequest) view.current?.focus(selectedId); }, [focusRequest]);
  useEffect(() => { if (view.current) view.current.controls.autoRotate = rotate; }, [build, rotate]);
  useEffect(() => { latchStart.current = latchCheckTime; }, [latchCheckTime]);
  useEffect(() => { setShowLabels(mode === 'exploded'); }, [mode]);

  const legend = [...new Set(wires.map((wire) => wireKind(build.definition, wire)))];

  return <div className="rf-viewer">
    <div className="rf-stage" ref={area} data-testid={testIds.viewer}>
      <canvas ref={canvas} aria-label="Interactive 3D model. Drag to turn, scroll to zoom, click a part or wire."
        onPointerDown={(event) => { dragStart.current = { x: event.clientX, y: event.clientY }; }}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          pointer.current = { x: event.clientX - rect.left, y: event.clientY - rect.top, dirty: true };
        }}
        onPointerLeave={() => { pointer.current = null; if (tip.current) tip.current.hidden = true; }}
        onDoubleClick={() => view.current?.focus(selectedId)}
        onClick={(event) => {
          const start = dragStart.current;
          const active = view.current;
          if (!active || !start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return;
          const rect = event.currentTarget.getBoundingClientRect();
          const ray = new Raycaster();
          ray.setFromCamera(new Vector2(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height), active.camera);
          const hit = active.pick(ray);
          if (hit?.wire) { onTrace(sameWire(hit.wire, trace) ? null : hit.wire); return; }
          if (hit?.partId) {
            onPick(hit.partId, hit.portId && mode === 'workbench' ? { partId: hit.partId, portId: hit.portId } : undefined);
            return;
          }
          if (trace) onTrace(null);
        }} />
      {showLabels && <div className="rf-overlay" ref={labels} aria-hidden="true">
        {build.definition.parts.map(({ id }) => <span key={id} data-part-id={id} data-selected={id === selectedId}>{partLabel(id)}</span>)}
      </div>}
      <div className="rf-tip" ref={tip} hidden aria-hidden="true" />
      <div className="rf-stagebar rf-stagebar-top">
        {toolbar}
        <div className="rf-viewtools" aria-label="Camera controls">
          <select aria-label="Camera angle" defaultValue="" onChange={(event) => {
            const name = event.currentTarget.value;
            if (name in views) view.current?.setView(name as keyof typeof views);
            event.currentTarget.value = '';
          }}>
            <option value="" disabled>Camera</option>
            {Object.keys(views).map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <button type="button" className="rf-icon" aria-label="Zoom in" onClick={() => view.current?.zoom(0.8)}>+</button>
          <button type="button" className="rf-icon" aria-label="Zoom out" onClick={() => view.current?.zoom(1.25)}>−</button>
          <button type="button" aria-pressed={rotate} onClick={() => setRotate(!rotate)}>Spin</button>
          <button type="button" aria-pressed={showLabels} onClick={() => setShowLabels(!showLabels)}>Labels</button>
          <button type="button" onClick={() => {
            const stage = area.current;
            if (!stage) return;
            const request = document.fullscreenElement === stage ? document.exitFullscreen() : stage.requestFullscreen();
            void request.catch(() => setError('Full screen is unavailable in this browser.'));
          }}>Full screen</button>
        </div>
      </div>
      {children}
      <div className="rf-stagebar rf-stagebar-bottom">
        <p className="rf-stagehint">Drag to turn. Scroll to zoom. Click a part or wire; double-click to zoom in on it.</p>
        {legend.length > 0 && <ul className="rf-legend" aria-label="Wire colours">
          {legend.map((kind) => <li key={kind}><i style={{ background: wireKinds[kind].color }} />{wireKinds[kind].label}</li>)}
        </ul>}
        <output className="rf-fps" ref={fps} data-testid={testIds.fps} aria-label="Frames per second">— fps</output>
      </div>
      {error && <p className="rf-viewerror" role="status">{error}</p>}
    </div>
  </div>;
}
