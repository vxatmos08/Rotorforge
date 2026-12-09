import type { AssemblyAction, AssemblyRules, AssemblyState, BuildId } from '../contracts';

/**
 * Workshop progress is saved as the list of accepted actions and replayed through the build's own rules on load.
 * Replaying (rather than storing raw state) keeps a save valid only as far as the current rules accept it: if a rule
 * changes, restoring stops at the first action the rules now refuse instead of loading an impossible bench.
 */
export type SavedEntry = AssemblyAction | { readonly type: 'mode'; readonly mode: AssemblyState['mode'] };
interface SaveFile { readonly v: 1; readonly log: readonly SavedEntry[] }
type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const version = 1;
/** Far above any real build (Build 2 has ~70 steps); guards storage against runaway logs. */
export const maxLogLength = 2000;
export const saveKey = (buildId: BuildId) => `rotorforge.workshop.v${version}.${buildId}`;

function browserStore(): KeyValueStore | undefined {
  try { return globalThis.localStorage; } catch { return undefined; }
}

export function readLog(buildId: BuildId, store: KeyValueStore | undefined = browserStore()): readonly SavedEntry[] {
  try {
    const raw = store?.getItem(saveKey(buildId));
    if (!raw) return [];
    const file = JSON.parse(raw) as Partial<SaveFile> | null;
    return file?.v === version && Array.isArray(file.log) ? file.log : [];
  } catch {
    return [];
  }
}

export function writeLog(buildId: BuildId, log: readonly SavedEntry[], store: KeyValueStore | undefined = browserStore()): void {
  try {
    if (!log.length) { store?.removeItem(saveKey(buildId)); return; }
    if (log.length > maxLogLength) return;
    const file: SaveFile = { v: version, log };
    store?.setItem(saveKey(buildId), JSON.stringify(file));
  } catch {
    // Private mode or a full quota: the workshop keeps working, it just isn't saved.
  }
}

export interface Restored { readonly state: AssemblyState; readonly log: readonly SavedEntry[] }

/** Rebuilds the bench from a log, keeping only the prefix the rules still accept. */
export function replay(rules: AssemblyRules, log: readonly SavedEntry[]): Restored {
  let state = rules.createAssembly('guided');
  const kept: SavedEntry[] = [];
  for (const entry of log) {
    if (entry.type === 'mode') {
      if (entry.mode !== 'guided' && entry.mode !== 'free') break;
      state = { ...state, mode: entry.mode };
    } else {
      const result = rules.applyAction(state, entry);
      if (!result.ok) break;
      state = result.state;
    }
    kept.push(entry);
  }
  return { state, log: kept };
}
