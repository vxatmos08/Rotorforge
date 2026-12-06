import { useEffect, useRef, useState } from 'react';
import { Box3, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { toThreePose } from '../contracts';
import type { BuildRuntime, PartModel } from '../contracts';
import { wireKind, wireKinds } from './labels';
import { addFloor, buildHarness, createStudio } from './stage';
import { benchHeight } from './viewer';

const turn = Math.PI * 2;
const spinRate = turn / 14;
const arriveMs = 1400;
const explodeMs = 1900;
const staggerMs = 520;
const wiresMs = 900;
const holdMs = 380;
/** Matches the CSS fade on `.rf-intro-screen[data-phase="leave"]`. */
export const introLeaveMs = 760;
const finalDirection = new Vector3(0.69, 0.56, -0.70).normalize();
const startDirection = new Vector3(0.62, 0.30, -0.72).normalize();
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeInOut = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** Ease-out with a small overshoot so each part settles into its exploded pose. */
const settle = (t: number) => { const c = 1.25; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };

interface Rigged { model: PartModel; from: { p: Vector3; q: Quaternion }; to: { p: Vector3; q: Quaternion }; delay: number }

function poseOf(pose: PartModel['explodedPoseBody']) {
  const { positionM, orientation } = toThreePose(pose);
  return { p: new Vector3(...positionM), q: new Quaternion(...orientation) };
}

export interface IntroProps {
  readonly build: BuildRuntime;
  /** True once the app is ready to show the dashboard; the intro then fades out. */
  readonly leaving: boolean;
  /** The visitor exploded the aircraft (or skipped) and wants the dashboard. */
  readonly onEnter: () => void;
  /** The fade-out finished; unmount the intro. */
  readonly onDone: () => void;
}

/** Opening screen: the finished aircraft turns on a studio floor until the visitor explodes it into parts. */
export function Intro({ build, leaving, onEnter, onDone }: IntroProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const explode = useRef<number | null>(null);
  const kick = useRef<() => void>(() => undefined);
  const [phase, setPhase] = useState<'arrive' | 'spin' | 'explode' | 'wait' | 'leave'>('arrive');
  const enter = useRef(onEnter);
  enter.current = onEnter;
  const done = useRef(onDone);
  done.current = onDone;
  const still = typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

  const phaseNow = useRef(phase);
  phaseNow.current = phase;
  const requestEnter = useRef(() => {
    if (phaseNow.current === 'wait' || phaseNow.current === 'leave') return;
    phaseNow.current = 'wait';
    setPhase('wait');
    enter.current();
  }).current;
  const startExplode = () => {
    if (explode.current !== null) return;
    explode.current = performance.now();
    setPhase('explode');
    kick.current();
  };

  useEffect(() => {
    if (!leaving) return;
    setPhase('leave');
    const timer = window.setTimeout(() => done.current(), still ? 0 : introLeaveMs);
    return () => window.clearTimeout(timer);
  }, [leaving, still]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); requestEnter(); } };
    window.addEventListener('keydown', onKey);
    button.current?.focus({ preventScroll: true });
    return () => window.removeEventListener('keydown', onKey);
  }, [requestEnter]);

  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    let studio: ReturnType<typeof createStudio>;
    try { studio = createStudio(target); } catch { requestEnter(); return; }
    const { renderer, scene, camera, controls } = studio;
    controls.enabled = false;
    // Phones and high-density laptops: a lighter backbuffer keeps the spin smooth.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 760 ? 1.5 : 2));
    const { definition } = build;
    const mounts = new Map(definition.mounts.map(({ id, poseBody }) => [id, poseBody]));
    const rig = new Group();
    const parts: Rigged[] = [];
    for (const part of definition.parts) {
      const mount = mounts.get(part.id);
      if (!mount) continue;
      const model = build.createPartModel(part);
      parts.push({ model, from: poseOf(mount), to: poseOf(model.explodedPoseBody), delay: 0 });
      rig.add(model.root);
    }
    // Parts nearest the core lift first, outer parts follow: the aircraft opens from the inside out.
    const reach = parts.map(({ from, to }) => to.p.distanceTo(from.p));
    const far = Math.max(1e-6, ...reach);
    parts.forEach((part, index) => { part.delay = still ? 0 : ((reach[index] ?? 0) / far) * staggerMs; });
    const partMs = explodeMs - staggerMs;

    const harness = new Mesh(undefined, new MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }));
    harness.visible = false;
    rig.add(harness);
    scene.add(rig);
    addFloor(scene, benchHeight(build), 0.34);

    const place = (elapsed: number | null) => {
      for (const { model, from, to, delay } of parts) {
        const raw = elapsed === null ? 0 : still ? 1 : clamp01((elapsed - delay) / partMs);
        const t = settle(raw);
        model.root.position.lerpVectors(from.p, to.p, t);
        model.root.quaternion.slerpQuaternions(from.q, to.q, clamp01(t));
      }
      rig.updateMatrixWorld(true);
    };
    const bounds = (open: boolean) => {
      rig.rotation.y = 0;
      place(open ? Number.POSITIVE_INFINITY : null);
      const box = new Box3();
      for (const { model } of parts) box.expandByObject(model.root);
      return { center: box.getCenter(new Vector3()), radius: box.getSize(new Vector3()).length() / 2 };
    };
    const open = bounds(true);
    const closed = bounds(false);
    const fit = (radius: number) => radius / Math.sin((camera.fov * Math.PI / 180) / 2) * 1.12;

    /** Built once, after every part has come to rest, then revealed wire by wire with the draw range. */
    let wireCount = 0;
    function buildWires() {
      const byPart = new Map(parts.map(({ model }) => [model.root.userData['partId'] as string, model]));
      const tubes = definition.expectedConnections.flatMap((wire) => {
        const ends = [wire.from, wire.to].map(({ partId, portId }) => {
          const model = byPart.get(partId);
          const port = model?.ports[portId];
          if (!model || !port) return null;
          return rig.worldToLocal(model.root.localToWorld(new Vector3(...toThreePose(port).positionM)));
        });
        const [start, end] = ends;
        return start && end ? [{ start, end, color: wireKinds[wireKind(definition, wire)].color }] : [];
      });
      const geometry = buildHarness(tubes);
      if (!geometry) return;
      harness.geometry.dispose();
      harness.geometry = geometry;
      wireCount = geometry.index ? geometry.index.count : geometry.getAttribute('position').count;
      geometry.setDrawRange(0, 0);
      harness.visible = true;
    }

    let width = 0;
    let height = 0;
    let frame = 0;
    const resize = new ResizeObserver(() => {
      width = target.clientWidth;
      height = target.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (!frame) frame = requestAnimationFrame(render);
    });
    resize.observe(target);

    const born = performance.now();
    let angle = still ? 0.6 : -0.9;
    let previous = born;
    let spinFrom = 0;
    let spinTo = 0;
    let wired = false;
    let finished = false;
    let shown = false;
    const lookAt = new Vector3();
    const direction = new Vector3();
    function render(now: number) {
      frame = 0;
      const dt = Math.min(0.05, (now - previous) / 1000);
      previous = now;
      const started = explode.current;
      let t = 0;
      let animating = !still;
      const arrive = still ? 1 : easeOut(clamp01((now - born) / arriveMs));
      if (started === null) {
        // Arrival: the aircraft swings in from a low, wide angle and slows into its idle turn.
        if (!still) angle += spinRate * dt * (0.35 + 0.65 * arrive) + (1 - arrive) * dt * 1.6;
      } else {
        const elapsed = now - started;
        if (spinTo === 0) {
          spinFrom = angle;
          const next = Math.ceil(angle / turn) * turn;
          spinTo = next + (next - angle < Math.PI ? turn : 0);
        }
        const raw = still ? 1 : clamp01(elapsed / explodeMs);
        t = easeInOut(raw);
        angle = spinFrom + (spinTo - spinFrom) * easeOut(raw);
        place(elapsed);
        if (raw >= 1 && !wired) { wired = true; buildWires(); }
        if (wired) {
          const w = still ? 1 : clamp01((elapsed - explodeMs) / wiresMs);
          harness.geometry.setDrawRange(0, Math.floor((wireCount * easeOut(w)) / 3) * 3);
          if (!finished && w >= 1 && elapsed >= explodeMs + wiresMs + (still ? 0 : holdMs)) {
            finished = true;
            requestEnter();
          }
        }
        animating = !finished || !still;
      }
      rig.rotation.y = angle;
      const aspect = Math.max(0.6, Math.min(1, camera.aspect));
      lookAt.lerpVectors(closed.center, open.center, t);
      direction.lerpVectors(startDirection, finalDirection, t).normalize();
      const pull = 1 + (1 - arrive) * 0.55;
      const distance = (fit(closed.radius) * (1 - t) + fit(open.radius) * t) / aspect * pull;
      camera.position.copy(lookAt).addScaledVector(direction, distance);
      camera.lookAt(lookAt.x, lookAt.y - 0.012 * (1 - t), lookAt.z);
      if (width && height) {
        renderer.render(scene, camera);
        if (!shown) { shown = true; renderer.domElement.dataset['ready'] = 'true'; setPhase((p) => p === 'arrive' ? 'spin' : p); }
      }
      if (animating || !shown) frame = requestAnimationFrame(render);
    }
    kick.current = () => { previous = performance.now(); if (!frame) frame = requestAnimationFrame(render); };
    frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame);
      kick.current = () => undefined;
      resize.disconnect();
      studio.dispose();
    };
  }, [build, still, requestEnter]);

  const busy = phase === 'wait' || phase === 'leave';
  return <section className="rf-intro-screen" data-phase={phase} aria-label="Rotorforge introduction">
    <h1 className="rf-wordmark">Rotorforge</h1>
    <p className="rf-intro-tag">Build a real FPV drone part by part, then fly it.</p>
    <canvas ref={canvas} className="rf-intro-canvas" aria-hidden="true" />
    <p className="sr-only">A 3D model of the {build.definition.title} turns on a studio floor. Explode it, or skip the intro, to open RotorForge.</p>
    <button type="button" className="rf-intro-skip" onClick={requestEnter} disabled={busy}>Skip intro</button>
    {phase !== 'wait' && phase !== 'leave' && <button ref={button} type="button" className="rf-explode" disabled={phase === 'explode'} onClick={startExplode}>Explode</button>}
    <p className="rf-intro-status" role="status" aria-live="polite">{phase === 'wait' ? 'Opening RotorForge…' : ''}</p>
  </section>;
}
