import { Box3, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { toThreePose } from '../../contracts';
import type { PartModel } from '../../contracts';
import { build } from '../../data/build1';
import { createPartModel } from './index';

function modelFor(id: string): PartModel {
  const part = build.parts.find((candidate) => candidate.id === id);
  if (!part) throw new Error(`Missing Build 1 part ${id}`);
  return createPartModel(part);
}

function meshes(model: PartModel): Mesh[] {
  const result: Mesh[] = [];
  model.root.traverse((node) => {
    if (node instanceof Mesh) result.push(node);
  });
  return result;
}

describe('Build 1 procedural models', () => {
  it('provides a fresh selectable root and finite renderable geometry for every part and bench item', () => {
    for (const part of build.parts) {
      const first = createPartModel(part);
      const second = createPartModel(part);
      const [firstMesh] = meshes(first);
      const [secondMesh] = meshes(second);
      expect(firstMesh, part.id).toBeDefined();
      expect(first.root.name).toBe(part.id);
      expect(first.root.userData['partId']).toBe(part.id);
      expect(first.root).not.toBe(second.root);
      expect(firstMesh?.geometry).not.toBe(secondMesh?.geometry);
      expect(firstMesh?.material).not.toBe(secondMesh?.material);
      const box = new Box3().setFromObject(first.root);
      expect(box.isEmpty(), part.id).toBe(false);
      expect([...box.min, ...box.max].every(Number.isFinite), part.id).toBe(true);
      for (const mesh of meshes(first)) expect(mesh.userData['partId']).toBe(part.id);
    }
  });

  it('places every pin at its published local anchor with matching polarity and selection metadata', () => {
    for (const part of build.parts) {
      const model = createPartModel(part);
      expect(Object.keys(model.ports).sort()).toEqual(part.ports.map(({ id }) => id).sort());
      for (const port of part.ports) {
        const pin = model.root.getObjectByName(`port:${port.id}`);
        const anchor = model.ports[port.id];
        if (!pin || !anchor) throw new Error(`Missing test pin ${part.id}.${port.id}`);
        expect(pin.userData['portId']).toBe(port.id);
        expect(pin.userData['polarity']).toBe(port.polarity);
        const center = new Box3().setFromObject(pin).getCenter(new Vector3());
        expect(center.distanceTo(new Vector3(...toThreePose(anchor).positionM))).toBeLessThan(1e-8);
      }
    }
  });

  it('offers the canonical mount targets and model-local child mounts', () => {
    const frame = modelFor('frame');
    for (const { id, poseBody } of build.mounts) {
      expect(frame.mounts[id]).toEqual(poseBody);
      expect(modelFor(id).mounts[id]?.positionM).toEqual([0, 0, 0]);
    }
    const stackAnchor = modelFor('esc').mounts['fc'];
    const motorAnchor = modelFor('motor-rr').mounts['prop-rr'];
    expect(stackAnchor?.positionM[2]).toBeCloseTo(-0.012);
    expect(motorAnchor?.positionM[2]).toBeCloseTo(-0.013);
  });

  it('shows opposite blade sweep and gives each item a distinct exploded pose', () => {
    const ccw = modelFor('prop-fr');
    const cw = modelFor('prop-fl');
    const boxes = [new Box3().setFromObject(ccw.root), new Box3().setFromObject(cw.root)];
    const counterclockwise = boxes[0];
    const clockwise = boxes[1];
    if (!counterclockwise || !clockwise) throw new Error('Missing propeller bounds');
    expect(clockwise.max.x).toBeCloseTo(-counterclockwise.min.x, 7);
    expect(clockwise.min.x).toBeCloseTo(-counterclockwise.max.x, 7);
    expect(clockwise.max.x).not.toBeCloseTo(counterclockwise.max.x, 5);
    const positions = build.parts.map(({ id }) => modelFor(id).explodedPoseBody.positionM);
    expect(positions.every((point) => point.every(Number.isFinite))).toBe(true);
    expect(new Set(positions.map((point) => point.join(','))).size).toBe(build.parts.length);
    expect(ccw.explodedPoseBody.positionM[2]).toBeLessThan(modelFor('motor-fr').explodedPoseBody.positionM[2]);
  });

  it('keeps all aircraft and bench meshes within their rendering budget', () => {
    const allMeshes = build.parts.flatMap((part) => meshes(createPartModel(part)));
    const triangles = allMeshes.reduce((count, { geometry }) => count + (geometry.index?.count ?? geometry.getAttribute('position').count) / 3, 0);
    expect(allMeshes.length).toBeLessThanOrEqual(240);
    expect(triangles).toBeLessThanOrEqual(36_000);
  });
});
