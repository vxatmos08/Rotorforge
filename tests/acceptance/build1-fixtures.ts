/// <reference types="vite/client" />

import { expect } from 'vitest';
import type {
  AssemblyAction, AssemblyRules, AssemblyState, CreateFlightController, CreatePlant, FcSettings,
  MotorPosition, PhysicalConfig, Placement, SimOptions,
} from '../../src/contracts';
import { build } from '../../src/data/build1';

export const options: SimOptions = { seed: 827, fixedStepS: 0.005, windWorldMPerS: [0, 0, 0] };
export const positions: readonly MotorPosition[] = ['FR', 'FL', 'RR', 'RL'];
export const yaw90 = [0, 0, Math.SQRT1_2, Math.SQRT1_2] as const;

// Globs let typecheck run before later waves land, and provide a pointed failure until each export exists.
const ruleModules = import.meta.glob<{ rules: AssemblyRules }>('../../src/rules/build1/index.ts');
const plantModules = import.meta.glob<{ createPlant: CreatePlant }>('../../src/physics/index.ts');
const fcModules = import.meta.glob<{ createFlightController: CreateFlightController }>('../../src/fc/index.ts');
const settingsModules = import.meta.glob<{ defaultFcSettings: FcSettings }>('../../src/fc/build1/index.ts');

async function required<T, K extends keyof T>(modules: Record<string, () => Promise<T>>, path: string, key: K): Promise<T[K]> {
  const load = modules[path];
  if (!load) throw new Error(`Build 1 acceptance requires ${path} to export ${String(key)}`);
  const value = (await load())[key];
  if (!value) throw new Error(`Missing ${String(key)} export in ${path}`);
  return value;
}

export const loadRules = () => required(ruleModules, '../../src/rules/build1/index.ts', 'rules');
export const loadPlant = () => required(plantModules, '../../src/physics/index.ts', 'createPlant');
export async function loadFlight() {
  const [createPlant, createController, defaults, rules] = await Promise.all([
    loadPlant(), required(fcModules, '../../src/fc/index.ts', 'createFlightController'),
    required(settingsModules, '../../src/fc/build1/index.ts', 'defaultFcSettings'), loadRules(),
  ]);
  return { createPlant, createController, defaults, rules };
}

export function stepAction(id: string): AssemblyAction {
  const step = build.assemblySteps.find((candidate) => candidate.id === id);
  if (!step) throw new Error(`Missing Build 1 assembly step ${id}`);
  return step.action;
}

export function placement(id: string): Placement {
  const action = stepAction(`place-${id}`);
  if (action.type !== 'place') throw new Error(`Missing placement for ${id}`);
  return action.placement;
}

export function wire(id: string) {
  const action = stepAction(`wire-${id}`);
  if (action.type !== 'connect') throw new Error(`Missing wire for ${id}`);
  return action.connection;
}

export function apply(rules: AssemblyRules, state: AssemblyState, action: AssemblyAction): AssemblyState {
  const result = rules.applyAction(state, action);
  if (!result.ok) throw new Error(`${action.type} ${JSON.stringify(action)}: ${result.issues.map((issue) => `${issue.code}: ${issue.message}`).join(', ')}`);
  return result.state;
}

export function assemblyOrder(preferLast: boolean) {
  const pending = [...build.assemblySteps];
  if (preferLast) pending.reverse();
  const order: typeof pending = [];
  const completed = new Set<string>();
  while (pending.length > 0) {
    const index = pending.findIndex((step) => step.prerequisites.every((dependency) => completed.has(dependency)));
    const step = pending[index];
    if (!step) throw new Error('The Build 1 assembly steps contain a cyclic or absent prerequisite');
    pending.splice(index, 1);
    order.push(step);
    completed.add(step.id);
  }
  return order;
}

export function assemble(rules: AssemblyRules, mode: AssemblyState['mode'] = 'guided', preferLast = false, powerOn = true): AssemblyState {
  let state = rules.createAssembly(mode);
  for (const { action } of assemblyOrder(preferLast)) {
    if (action.type === 'power') {
      expect(rules.prePowerChecks(state).filter((issue) => issue.severity === 'error')).toEqual([]);
      if (!powerOn) continue;
    }
    state = apply(rules, state, action);
  }
  return state;
}

export function moved(rules: AssemblyRules, state: AssemblyState, id: string, changes: Partial<Omit<Placement, 'partId'>>): AssemblyState {
  const removed = apply(rules, state, { type: 'remove', partId: id });
  return apply(rules, removed, { type: 'place', placement: { ...placement(id), ...changes } });
}

export function changeMount(rules: AssemblyRules, state: AssemblyState, id: string, changes: Partial<Omit<Placement, 'partId'>>): AssemblyState {
  let next = moved(rules, state, id, changes);
  // Removing a component may also remove its wiring. Restore only the displaced, originally attached wires.
  for (const connection of state.connections) {
    const same = next.connections.some(({ from, to }) =>
      from.partId === connection.from.partId && from.portId === connection.from.portId &&
      to.partId === connection.to.partId && to.portId === connection.to.portId);
    if (!same) next = apply(rules, next, { type: 'connect', connection });
  }
  if (id === 'fc') {
    next = apply(rules, next, stepAction('bind-receiver'));
    next = apply(rules, next, stepAction('set-video-channel'));
  }
  return next;
}

export function swapProps(rules: AssemblyRules, state: AssemblyState, pairs: readonly (readonly [MotorPosition, MotorPosition])[]): AssemblyState {
  let next = state;
  for (const [first, second] of pairs) {
    const a = `prop-${first.toLowerCase()}`;
    const b = `prop-${second.toLowerCase()}`;
    next = apply(rules, next, { type: 'remove', partId: a });
    next = apply(rules, next, { type: 'remove', partId: b });
    next = apply(rules, next, { type: 'place', placement: { ...placement(b), partId: a } });
    next = apply(rules, next, { type: 'place', placement: { ...placement(a), partId: b } });
  }
  return next;
}

export type AssemblyFault = (rules: AssemblyRules, state: AssemblyState) => AssemblyState;

export function faultConfig(rules: AssemblyRules, fault: AssemblyFault): PhysicalConfig {
  const ready = assemble(rules, 'free', false, false);
  const faulty = fault(rules, ready);
  const powered = apply(rules, faulty, { type: 'power', enabled: true });
  expect(powered.powered).toBe(true);
  return rules.toPhysicalConfig(powered);
}
