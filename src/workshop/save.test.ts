import { expect, test } from 'vitest';
import { build } from '../data/build1';
import { build as build2 } from '../data/build2';
import { rules } from '../rules/build1';
import { rules as rules2 } from '../rules/build2';
import type { AssemblyRules, AssemblyState, BuildDefinition } from '../contracts';
import { readLog, replay, saveKey, writeLog } from './save';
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

test('corrupt, foreign-version or empty saves load as a fresh bench and an empty log clears the key', () => {
  const store = memoryStore();
  store.setItem(saveKey(build.id), '{not json');
  expect(readLog(build.id, store)).toEqual([]);
  store.setItem(saveKey(build.id), JSON.stringify({ v: 99, log: [{ type: 'bind-receiver' }] }));
  expect(readLog(build.id, store)).toEqual([]);
  writeLog(build.id, [{ type: 'mode', mode: 'free' }], store);
  expect(store.data.has(saveKey(build.id))).toBe(true);
  writeLog(build.id, [], store);
  expect(store.data.has(saveKey(build.id))).toBe(false);
  expect(replay(rules, []).state).toEqual(rules.createAssembly('guided'));
});

test('a missing store never throws', () => {
  expect(readLog(build.id, undefined)).toEqual([]);
  expect(() => writeLog(build.id, [{ type: 'mode', mode: 'free' }], undefined)).not.toThrow();
});
