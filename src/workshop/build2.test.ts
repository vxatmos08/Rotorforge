import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { build, releaseChannel } from '../data/build2';
import { rules } from '../rules/build2';
import { comparisonCells } from './index';
import { BenchChecks, stepComplete } from './workbench';

test('comparison shows both Build 2 sizes and derives values from the loaded aircraft profile', () => {
  const [size, wheelbase, kv, prop, pack, mass, ratio, current, endurance, controller, autonomy] = comparisonCells(build);
  expect(size).toBe('7-inch frame / 5-inch props');
  expect(wheelbase).toBe(`${build.wheelbaseM.value * 1000} mm`);
  expect(kv).toBe('1700 KV');
  expect([prop, pack, controller, autonomy]).toEqual(Object.values(build.comparison));
  expect(parseFloat(mass ?? '') / 1000).toBeCloseTo(build.reference.weight.nominal.value, 5);
  expect(parseFloat(ratio ?? '')).toBeCloseTo(build.reference.thrust.nominal.value / (9.80665 * build.reference.weight.nominal.value), 2);
  expect(current).toBe(`${build.reference.hoverCurrent.nominal.value} A`);
  expect(endurance).toBe(`${build.reference.flightTime.nominal.value} s`);
});

test('the simulated latch check guides receiver binding and exposes only rules-confirmed feedback', () => {
  const release = build.assemblySteps.find(({ action }) => action.type === 'test-release');
  if (release?.action.type !== 'test-release') throw new Error('Missing Build 2 latch check.');
  let assembly = rules.createAssembly('guided');
  const bench = () => renderToStaticMarkup(createElement(BenchChecks, { definition: build, assembly, onAction: () => undefined }));
  expect(bench()).toContain('Bind both ELRS receivers');
  expect(bench()).toContain('Check the latch with props removed');
  expect(bench()).toContain('With the cradle empty');
  expect(bench()).not.toContain('Latch check passed');
  expect(rules.applyAction(assembly, release.action).ok).toBe(false);

  const completed = new Set<string>();
  function completeStep(id: string) {
    if (completed.has(id)) return;
    const step = build.assemblySteps.find((candidate) => candidate.id === id);
    if (!step) throw new Error(`Missing Build 2 bench prerequisite ${id}`);
    step.prerequisites.forEach(completeStep);
    const result = rules.applyAction(assembly, step.action);
    if (!result.ok) throw new Error(`Unexpected bench failure at ${id}`);
    assembly = result.state;
    completed.add(id);
  }
  completeStep(release.id);
  expect(stepComplete(release, assembly)).toBe(true);
  expect(bench()).toContain(`CH${releaseChannel} moved the simulated latch. Latch check passed.`);

  const pwmWire = build.expectedConnections.find(({ to }) => to.partId === 'servo' && to.portId === 'signal');
  if (!pwmWire) throw new Error('Missing Build 2 servo signal wire.');
  const disconnected = rules.applyAction(assembly, { type: 'disconnect', connection: pwmWire });
  if (!disconnected.ok) throw new Error('Unable to disconnect the servo signal wire.');
  assembly = disconnected.state;
  expect(stepComplete(release, assembly)).toBe(false);
  expect(bench()).not.toContain('Latch check passed');
});
