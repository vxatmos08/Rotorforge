import type { AssemblyAction, AssemblyRules, AssemblyState, BuildId } from '../contracts';

/**
 * Workshop progress is saved as the list of accepted actions and replayed through the build's own rules on load.
 * Replaying (rather than storing raw state) keeps a save valid only as far as the current rules accept it: if a rule
 * changes, restoring stops at the first action the rules now refuse instead of loading an impossible bench.
 */
export type SavedEntry = AssemblyAction | { readonly type: 'mode'; readonly mode: AssemblyState['mode'] };
interface SaveFile { readonly v: 1; readonly log: readonly SavedEntry[]; readonly savedAt?: number }
/** A save and when it was made (ms since epoch; 0 when unknown). */
export interface StampedSave { readonly log: readonly SavedEntry[]; readonly savedAt: number }
type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const version = 1;
/** Far above any real build (Build 2 has ~70 steps); guards storage against runaway logs. */
export const maxLogLength = 2000;
export const saveKey = (buildId: BuildId) => `rotorforge.workshop.v${version}.${buildId}`;

function browserStore(): KeyValueStore | undefined {
  try { return globalThis.localStorage; } catch { return undefined; }
}

export function readSave(buildId: BuildId, store: KeyValueStore | undefined = browserStore()): StampedSave {
  try {
    const raw = store?.getItem(saveKey(buildId));
    if (!raw) return { log: [], savedAt: 0 };
    const file = JSON.parse(raw) as Partial<SaveFile> | null;
    if (file?.v !== version || !Array.isArray(file.log)) return { log: [], savedAt: 0 };
    return { log: file.log, savedAt: typeof file.savedAt === 'number' ? file.savedAt : 0 };
  } catch {
    return { log: [], savedAt: 0 };
  }
}

export const readLog = (buildId: BuildId, store: KeyValueStore | undefined = browserStore()) => readSave(buildId, store).log;

export function writeLog(buildId: BuildId, log: readonly SavedEntry[], store: KeyValueStore | undefined = browserStore(),
  savedAt = Date.now()): void {
  try {
    if (log.length > maxLogLength) return;
    // An empty log is kept (not deleted) so "Start over" carries a timestamp that beats an older cloud copy.
    const file: SaveFile = { v: version, log, savedAt };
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

export type SyncDecision = 'use-remote' | 'push-local' | 'in-sync';

/** Latest save wins. Equal logs need nothing; with no remote copy, local progress is uploaded. */
export function chooseSave(local: StampedSave, remote: StampedSave | null): SyncDecision {
  if (remote && JSON.stringify(remote.log) === JSON.stringify(local.log)) return 'in-sync';
  if (!remote) return local.log.length ? 'push-local' : 'in-sync';
  return remote.savedAt > local.savedAt ? 'use-remote' : 'push-local';
}
