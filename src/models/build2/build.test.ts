import { Box3, Group, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { toThreePose } from '../../contracts';
import type { PartModel } from '../../contracts';
import { build } from '../../data/build2';
import { createPartModel } from './index';

function modelFor(id: string): PartModel {
  const part = build.parts.find((candidate) => candidate.id === id);
  if (!part) throw new Error(`Missing Build 2 part ${id}`);
  return createPartModel(part);
}

function meshes(model: PartModel): Mesh[] {
  const result: Mesh[] = [];
  model.root.traverse((node) => { if (node instanceof Mesh) result.push(node); });
  return result;
}

describe('Build 2 procedural models', () => {
  it('creates fresh selectable geometry with a distinct exploded position for every item', () => {
    const exploded = new Set<string>();
    for (const part of build.parts) {
      const model = createPartModel(part);
      const items = meshes(model);
      expect(items.length, part.id).toBeGreaterThan(0);
      expect(model.root.name).toBe(part.id);
      expect(items.every((mesh) => mesh.userData['partId'] === part.id)).toBe(true);
      expect(items[0]?.geometry).not.toBe(meshes(createPartModel(part))[0]?.geometry);
      const bounds = new Box3().setFromObject(model.root);
      expect(bounds.isEmpty()).toBe(false);
      expect([...bounds.min, ...bounds.max].every(Number.isFinite)).toBe(true);
      expect(model.explodedPoseBody.positionM.every(Number.isFinite)).toBe(true);
      exploded.add(model.explodedPoseBody.positionM.join(','));
    }
    expect(exploded.size).toBe(build.parts.length);
  });

  it('renders each catalog pin with its local center, polarity and selection metadata', () => {
    for (const part of build.parts) {
      const model = createPartModel(part);
      expect(Object.keys(model.ports).sort()).toEqual(part.ports.map(({ id }) => id).sort());
      for (const port of part.ports) {
        const pin = model.root.getObjectByName(`port:${port.id}`);
        const anchor = model.ports[port.id];
        if (!pin || !anchor) throw new Error(`Missing visual pin ${part.id}.${port.id}`);
        const center = new Box3().setFromObject(pin).getCenter(new Vector3());
        expect(center.distanceTo(new Vector3(...toThreePose(anchor).positionM))).toBeLessThan(1e-8);
        expect(pin.userData['portId']).toBe(port.id);
        expect(pin.userData['polarity']).toBe(port.polarity);
      }
    }
  });

  it('exposes frame and child mounts, including the release equipment', () => {
    const frame = modelFor('frame');
    for (const { id, poseBody } of build.mounts) {
      expect(frame.mounts[id]).toEqual(poseBody);
      expect(modelFor(id).mounts[id]?.positionM).toEqual([0, 0, 0]);
    }
    const cradle = modelFor('cradle');
    const bodyAnchor = frame.mounts['cradle'];
    if (!bodyAnchor) throw new Error('Missing frame cradle mount');
    for (const id of ['servo', 'payload']) {
      const child = cradle.mounts[id];
      if (!child) throw new Error(`Missing local cradle mount ${id}`);
      const atBody = child.positionM.map((component, index) => component + (bodyAnchor.positionM[index] ?? 0));
      expect(atBody).toEqual(frame.mounts[id]?.positionM);
    }
    expect(modelFor('motor-fr').mounts['prop-fr']?.positionM[2]).toBeCloseTo(-0.018);
  });

  it('renders handed propellers inside the guard and leaves ground clearance under the inert package', () => {
    const cw = new Box3().setFromObject(modelFor('prop-fl').root);
    const ccw = new Box3().setFromObject(modelFor('prop-fr').root);
    expect(cw.max.x).toBeCloseTo(-ccw.min.x, 7);
    expect(cw.min.x).toBeCloseTo(-ccw.max.x, 7);
    expect(cw.max.x).not.toBeCloseTo(ccw.max.x, 5);
    const guard = new Box3().setFromObject(modelFor('guard-fr').root);
    expect(guard.getSize(new Vector3()).x).toBeGreaterThan(cw.getSize(new Vector3()).x);

    const frame = modelFor('frame');
    const cradle = modelFor('cradle');
    const cradleBase = frame.mounts['cradle']?.positionM[2] ?? 0;
    const payloadBase = frame.mounts['payload']?.positionM[2] ?? 0;
    const sole = cradleBase - new Box3().setFromObject(cradle.root).min.y;
    const loadBottom = payloadBase - new Box3().setFromObject(modelFor('payload').root).min.y;
    expect(sole).toBeCloseTo(0.075, 5);
    expect(sole - loadBottom).toBeGreaterThan(0.009);
  });

  it('keeps a fresh pivot that opens downwards and can be driven by servo travel', () => {
    const cradle = modelFor('cradle');
    const latch = cradle.root.getObjectByName('release-latch');
    expect(latch).toBeInstanceOf(Group);
    if (!latch) throw new Error('No release latch pivot');
    const initial = new Box3().setFromObject(latch);
    latch.rotation.x = Math.PI / 2;
    const open = new Box3().setFromObject(latch);
    expect(open.min.y).toBeLessThan(initial.min.y - 0.008);
    expect(modelFor('cradle').root.getObjectByName('release-latch')?.rotation.x).toBe(0);
  });

  it('keeps all aircraft and bench meshes within their rendering budget', () => {
    const renderables = build.parts.flatMap((part) => meshes(createPartModel(part)));
    const triangles = renderables.reduce((count, { geometry }) =>
      count + (geometry.index?.count ?? geometry.getAttribute('position').count) / 3, 0);
    expect(renderables.length).toBeLessThanOrEqual(250);
    expect(triangles).toBeLessThanOrEqual(40_000);
  });
});
