import { expect, test } from 'vitest';
import { build } from '../data/build1';
import { rules } from '../rules/build1';
import { comparisonCells, updateQuiz } from './index';
import { samePin, stepComplete } from './workbench';

test('comparison formats Build 1 catalog values and frozen references in the displayed units', () => {
  const [size, wheelbase, kv, prop, pack, mass, ratio, current, endurance, controller, autonomy] = comparisonCells(build);
  expect(size).toBe(build.sizeClass);
  expect(parseFloat(wheelbase ?? '') / 1000).toBeCloseTo(build.wheelbaseM.value, 4);
  expect(kv).toBe('1950 KV');
  expect([prop, pack, controller, autonomy]).toEqual(Object.values(build.comparison));
  expect(parseFloat(mass ?? '') / 1000).toBeCloseTo(build.reference.weight.nominal.value, 5);
  expect(parseFloat(ratio ?? '')).toBeCloseTo(build.reference.thrust.nominal.value / (9.80665 * build.reference.weight.nominal.value), 2);
  expect(current).toBe(`${build.reference.hoverCurrent.nominal.value} A`);
  expect(endurance).toBe(`${build.reference.flightTime.nominal.value} s`);
});

test('only unassisted first answers earn points, and hint or miss eligibility resets on advance', () => {
  const first = { index: 0, points: 0, hinted: false, missed: false, feedback: '' };
  const scored = updateQuiz(first, 'correct', 3);
  expect(scored).toMatchObject({ index: 1, points: 1 });
  const hinted = updateQuiz(scored, 'hint', 3);
  expect(updateQuiz(hinted, 'correct', 3)).toMatchObject({ index: 2, points: 1, hinted: false });
  const missed = updateQuiz(first, 'wrong', 3);
  expect(updateQuiz(missed, 'correct', 3)).toMatchObject({ index: 1, points: 0, missed: false });
  expect(updateQuiz(missed, 'skip', 3)).toMatchObject({ index: 1, points: 0, missed: false });
  expect(updateQuiz({ ...scored, index: 2 }, 'skip', 3)).toMatchObject({ index: 0, points: 1 });
});

test('the mission tracks rules-driven placement and unoriented wires by exact endpoint', () => {
  const place = build.assemblySteps.find(({ id }) => id === 'place-frame');
  if (!place) throw new Error('The frame placement is missing from Build 1.');
  const initial = rules.createAssembly('guided');
  expect(stepComplete(place, initial)).toBe(false);
  const placed = rules.applyAction(initial, place.action);
  if (!placed.ok) throw new Error('Frame placement failed.');
  expect(stepComplete(place, placed.state)).toBe(true);

  const wire = build.assemblySteps.find(({ action }) => action.type === 'connect');
  if (!wire || wire.action.type !== 'connect') throw new Error('No wiring step found.');
  const { from, to } = wire.action.connection;
  expect(samePin(from, to)).toBe(false);
  expect(stepComplete(wire, { ...initial, connections: [{ from: to, to: from }] })).toBe(true);
  expect(stepComplete(wire, { ...initial, connections: [{ from, to: from }] })).toBe(false);
});
