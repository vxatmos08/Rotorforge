import type { AssemblyAction, AssemblyRules, AssemblyState, Connection, PhysicalConfig, Placement } from '../../src/contracts';
import { build } from '../../src/data/build2';
import { createFlightController } from '../../src/fc';
import { defaultFcSettings } from '../../src/fc/build2';
import { createPlant } from '../../src/physics';
import { rules } from '../../src/rules/build2';

export const modules = { rules, createPlant, createController: createFlightController, defaults: defaultFcSettings };
export type AssemblyFault = (rules: AssemblyRules, state: AssemblyState) => AssemblyState;

export function apply(rules: AssemblyRules, state: AssemblyState, action: AssemblyAction): AssemblyState {
  const result = rules.applyAction(state, action);
  if (result.ok) return result.state;
  throw new Error(`${action.type}: ${result.issues.map(({ code, message }) => `${code}: ${message}`).join(', ')}`);
}

export function assemblyOrder(preferLast = false) {
  const pending = [...build.assemblySteps];
  if (preferLast) pending.reverse();
  const ordered: typeof pending = [];
  const complete = new Set<string>();
  while (pending.length > 0) {
    const index = pending.findIndex(({ prerequisites }) => prerequisites.every((id) => complete.has(id)));
    const step = pending[index];
    if (!step) throw new Error('Build 2 guided sequence has an unresolved prerequisite.');
    pending.splice(index, 1);
    ordered.push(step);
    complete.add(step.id);
  }
  return ordered;
}

export function stepAction(id: string): AssemblyAction {
  const step = build.assemblySteps.find((candidate) => candidate.id === id);
  if (!step) throw new Error(`Missing Build 2 assembly step ${id}`);
  return step.action;
}

export function placement(id: string): Placement {
  const action = stepAction(`place-${id}`);
  if (action.type !== 'place') throw new Error(`Missing placement for ${id}`);
  return action.placement;
}

export function wire(id: string): Connection {
  const action = stepAction(`wire-${id}`);
  if (action.type !== 'connect') throw new Error(`Missing wire for ${id}`);
  return action.connection;
}

export function assemble(
  rules: AssemblyRules,
  { mode = 'guided', preferLast = false, power = true }: { mode?: AssemblyState['mode']; preferLast?: boolean; power?: boolean } = {},
) {
  let state = rules.createAssembly(mode);
  for (const { action } of assemblyOrder(preferLast)) {
    if (action.type === 'power') {
      const errors = rules.prePowerChecks(state).filter(({ severity }) => severity === 'error');
      if (errors.length) throw new Error(errors.map(({ message }) => message).join(', '));
      if (!power) continue;
    }
    state = apply(rules, state, action);
  }
  return state;
}

export function changeMount(rules: AssemblyRules, state: AssemblyState, id: string, change: Partial<Omit<Placement, 'partId'>>) {
  let next = apply(rules, state, { type: 'remove', partId: id });
  next = apply(rules, next, { type: 'place', placement: { ...placement(id), ...change } });
  for (const connection of state.connections) {
    if (connection.from.partId === id || connection.to.partId === id) next = apply(rules, next, { type: 'connect', connection });
  }
  return next;
}

export function alterWires(rules: AssemblyRules, state: AssemblyState, ids: readonly string[], exchange = false) {
  const connections = ids.map(wire);
  let next = state;
  for (const connection of connections) next = apply(rules, next, { type: 'disconnect', connection });
  if (exchange) {
    for (const [index, connection] of connections.entries()) {
      const replacement = connections[(index + 1) % connections.length];
      if (!replacement) throw new Error(`Missing alternate wire for ${connection.from.partId}`);
      next = apply(rules, next, { type: 'connect', connection: { from: connection.from, to: replacement.to } });
    }
  }
  return next;
}

export function faultConfig(fault: AssemblyFault): PhysicalConfig {
  const state = assemble(rules, { mode: 'free', power: false });
  return rules.toPhysicalConfig(apply(rules, fault(rules, state), { type: 'power', enabled: true }));
}
