import { expect, test } from 'vitest';
import { build } from '../data/build1';
import { build as build2 } from '../data/build2';
import { rules } from '../rules/build1';
import { rules as rules2 } from '../rules/build2';
import type { AssemblyRules, AssemblyState, BuildDefinition } from '../contracts';
import { chooseSave, readLog, readSave, replay, saveKey, writeLog } from './save';
import type { SavedEntry } from './save';

function memoryStore() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
}

function runGuided(definition: BuildDefinition, buildRules: AssemblyRules, count: number) {
  let state: AssemblyState = buildRules.createAssembly('guided');
  const log: SavedEntry[] = [];
  // Steps are listed by phase; follow prerequisites the way a learner must.
  const pending = [...definition.assemblySteps];
  const done = new Set<string>();
  const ordered: typeof pending = [];
  while (pending.length) {
    const index = pending.findIndex(({ prerequisites }) => prerequisites.every((id) => done.has(id)));
    const next = pending.splice(index, 1)[0];
    if (index < 0 || !next) throw new Error('Unresolved prerequisite');
    ordered.push(next);
    done.add(next.id);
  }
  for (const step of ordered.slice(0, count)) {
    const result = buildRules.applyAction(state, step.action);
    if (!result.ok) throw new Error(`Guided step ${step.id} was refused`);
    state = result.state;
    log.push(step.action);
  }
  return { state, log };
}

test.each([
  ['build1', build, rules],
  ['build2', build2, rules2],
] as const)('a saved %s guided build restores to the identical bench state through storage', (_, definition, buildRules) => {
  const store = memoryStore();
  const { state, log } = runGuided(definition, buildRules, definition.assemblySteps.length);
  writeLog(definition.id, log, store);
  const restored = replay(buildRules, readLog(definition.id, store));
  expect(restored.state).toEqual(state);
  expect(restored.log).toHaveLength(log.length);
  expect(restored.state.powered).toBe(state.powered);
});

test('replay keeps only the prefix the rules still accept', () => {
  const { log } = runGuided(build, rules, 5);
  // Fitting the same part twice is refused, so everything from the duplicate on is dropped.
  const broken: SavedEntry[] = [...log.slice(0, 2), log[0] as SavedEntry, ...log.slice(2)];
  const restored = replay(rules, broken);
  expect(restored.log).toEqual(log.slice(0, 2));
  expect(restored.state).toEqual(runGuided(build, rules, 2).state);
});

test('mode switches are replayed in order', () => {
  const restored = replay(rules, [{ type: 'mode', mode: 'free' }]);
  expect(restored.state.mode).toBe('free');
});

test('corrupt or foreign-version saves load as a fresh bench and an empty log is kept with its timestamp', () => {
  const store = memoryStore();
  store.setItem(saveKey(build.id), '{not json');
  expect(readLog(build.id, store)).toEqual([]);
  store.setItem(saveKey(build.id), JSON.stringify({ v: 99, log: [{ type: 'bind-receiver' }] }));
  expect(readLog(build.id, store)).toEqual([]);
  writeLog(build.id, [{ type: 'mode', mode: 'free' }], store);
  expect(store.data.has(saveKey(build.id))).toBe(true);
  writeLog(build.id, [], store, 42);
  expect(readSave(build.id, store)).toEqual({ log: [], savedAt: 42 });
  expect(replay(rules, []).state).toEqual(rules.createAssembly('guided'));
});

test('a missing store never throws', () => {
  expect(readLog(build.id, undefined)).toEqual([]);
  expect(() => writeLog(build.id, [{ type: 'mode', mode: 'free' }], undefined)).not.toThrow();
});

test('sync keeps the latest save and uploads local-only progress', () => {
  const a: SavedEntry[] = [{ type: 'mode', mode: 'free' }];
  const b: SavedEntry[] = [{ type: 'mode', mode: 'guided' }];
  expect(chooseSave({ log: a, savedAt: 10 }, null)).toBe('push-local');
  expect(chooseSave({ log: [], savedAt: 0 }, null)).toBe('in-sync');
  expect(chooseSave({ log: a, savedAt: 10 }, { log: a, savedAt: 99 })).toBe('in-sync');
  expect(chooseSave({ log: a, savedAt: 10 }, { log: b, savedAt: 20 })).toBe('use-remote');
  expect(chooseSave({ log: a, savedAt: 30 }, { log: b, savedAt: 20 })).toBe('push-local');
  // Start over on this device (empty log, newer) beats older cloud progress.
  expect(chooseSave({ log: [], savedAt: 30 }, { log: b, savedAt: 20 })).toBe('push-local');
});
