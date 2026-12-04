import { useEffect, useRef, useState } from 'react';
import { Box3, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { toThreePose } from '../contracts';
import type { BuildRuntime, PartModel } from '../contracts';
import { wireKind, wireKinds } from './labels';
import { addFloor, buildHarness, createStudio } from './stage';
import { benchHeight } from './viewer';

const turn = Math.PI * 2;
const spinRate = turn / 14;
const explodeMs = 1700;
const holdMs = 650;
const finalDirection = new Vector3(0.69, 0.56, -0.70).normalize();
const startDirection = new Vector3(0.62, 0.30, -0.72).normalize();
const ease = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

interface Rigged { model: PartModel; from: { p: Vector3; q: Quaternion }; to: { p: Vector3; q: Quaternion } }

function poseOf(pose: PartModel['explodedPoseBody']) {
  const { positionM, orientation } = toThreePose(pose);
  return { p: new Vector3(...positionM), q: new Quaternion(...orientation) };
}

/** Opening screen: the finished aircraft turns on a studio floor until the visitor explodes it into parts. */
export function Intro({ build, onEnter, onDone }: { build: BuildRuntime; onEnter: () => void; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const explode = useRef<number | null>(null);
  const [phase, setPhase] = useState<'spin' | 'explode' | 'leave'>('spin');
  const enter = useRef(onEnter);
  enter.current = onEnter;
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    let studio: ReturnType<typeof createStudio>;
    try { studio = createStudio(target); } catch { enter.current(); done.current(); return; }
    const { renderer, scene, camera, controls } = studio;
    controls.enabled = false;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const { definition } = build;
    const mounts = new Map(definition.mounts.map(({ id, poseBody }) => [id, poseBody]));
    const rig = new Group();
    const parts: Rigged[] = [];
    for (const part of definition.parts) {
      const mount = mounts.get(part.id);
      if (!mount) continue;
      const model = build.createPartModel(part);
      parts.push({ model, from: poseOf(mount), to: poseOf(model.explodedPoseBody) });
      rig.add(model.root);
    }
    const harness = new Mesh(undefined, new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, transparent: true, opacity: 0 }));
    rig.add(harness);
    scene.add(rig);
    addFloor(scene, benchHeight(build), 0.34);

    const place = (t: number) => {
      for (const { model, from, to } of parts) {
        model.root.position.lerpVectors(from.p, to.p, t);
        model.root.quaternion.slerpQuaternions(from.q, to.q, t);
      }
      rig.updateMatrixWorld(true);
    };
    const bounds = (t: number) => {
      const saved = rig.rotation.y;
      rig.rotation.y = 0;
      place(t);
      const box = new Box3();
      for (const { model } of parts) box.expandByObject(model.root);
      rig.rotation.y = saved;
      return { center: box.getCenter(new Vector3()), radius: box.getSize(new Vector3()).length() / 2 };
    };
    const closed = bounds(0);
    const open = bounds(1);
    place(0);
    const fit = (radius: number) => radius / Math.sin((camera.fov * Math.PI / 180) / 2) * 1.12;

    function wires() {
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
      harness.geometry.dispose();
      const geometry = buildHarness(tubes);
      if (geometry) harness.geometry = geometry;
    }

    let width = 0;
    let height = 0;
    const resize = new ResizeObserver(() => {
      width = target.clientWidth;
      height = target.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    });
    resize.observe(target);

    let angle = still ? 0.6 : 0;
    let previous = performance.now();
    let spinFrom = 0;
    let spinTo = 0;
    let left = false;
    let frame = 0;
    const lookAt = new Vector3();
    const direction = new Vector3();
    function render(now: number) {
      frame = requestAnimationFrame(render);
      const dt = Math.min(0.05, (now - previous) / 1000);
      previous = now;
      const started = explode.current;
      let t = 0;
      if (started === null) {
        if (!still) angle += spinRate * dt;
      } else {
        if (spinTo === 0) {
          spinFrom = angle;
          spinTo = Math.ceil(angle / turn) * turn + (Math.ceil(angle / turn) * turn - angle < Math.PI ? turn : 0);
        }
        const raw = still ? 1 : Math.min(1, (now - started) / explodeMs);
        t = ease(raw);
        angle = spinFrom + (spinTo - spinFrom) * (1 - (1 - raw) ** 3);
        place(t);
        if (t > 0.45) {
          wires();
          harness.material.opacity = Math.min(1, (t - 0.45) / 0.4);
        }
        if (!left && now - started >= (still ? 0 : explodeMs) + holdMs) {
          left = true;
          setPhase('leave');
          enter.current();
          window.setTimeout(() => done.current(), still ? 0 : 700);
        }
      }
      rig.rotation.y = angle;
      const aspect = Math.max(0.6, Math.min(1, camera.aspect));
      lookAt.lerpVectors(closed.center, open.center, t);
      direction.lerpVectors(startDirection, finalDirection, t).normalize();
      const distance = (fit(closed.radius) * (1 - t) + fit(open.radius) * t) / aspect;
      camera.position.copy(lookAt).addScaledVector(direction, distance);
      camera.lookAt(lookAt.x, lookAt.y - 0.012 * (1 - t), lookAt.z);
      if (width && height) renderer.render(scene, camera);
    }
    frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      studio.dispose();
    };
  }, [build]);

  return <section className="rf-intro-screen" data-phase={phase} aria-label="Rotorforge">
    <h1 className="rf-wordmark">Rotorforge</h1>
    <canvas ref={canvas} className="rf-intro-canvas" aria-label={`3D model of the ${build.definition.title}, turning`} />
    <button type="button" className="rf-explode" disabled={phase !== 'spin'} onClick={() => {
      explode.current = performance.now();
      setPhase('explode');
    }}>Explode</button>
  </section>;
}
