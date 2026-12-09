import type { SupabaseClient } from '@supabase/supabase-js';
import type { BuildId } from '../contracts';
import type { SavedEntry } from '../workshop/save';

/**
 * Optional cloud saves (Supabase). Guests never load the Supabase library: it is imported only when someone signs in,
 * returns from a sign-in link, or already has a stored session. Without the env vars every call is a quiet no-op.
 */
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const cloudEnabled = Boolean(url && key);

const table = 'workshop_saves';
const returnKey = 'rotorforge.auth.return';
export interface CloudUser { readonly id: string; readonly email: string }
export interface CloudSave { readonly log: readonly SavedEntry[]; readonly updatedAt: number }

let client: Promise<SupabaseClient> | null = null;
function getClient(): Promise<SupabaseClient> {
  if (!url || !key) return Promise.reject(new Error('Cloud saves are not configured.'));
  client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(url, key, {
    auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
  }));
  return client;
}

/** True when this browser holds a Supabase session, checked without loading the library. */
export function hasStoredSession(): boolean {
  if (!cloudEnabled) return false;
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const name = localStorage.key(index);
      if (name?.startsWith('sb-') && name.endsWith('-auth-token')) return true;
    }
  } catch { /* storage blocked */ }
  return false;
}

/** True when the page was opened from a sign-in email (PKCE `?code=`). */
export function isAuthReturn(): boolean {
  return cloudEnabled && new URLSearchParams(window.location.search).has('code');
}

/** Finishes a sign-in-link return: exchanges the code, cleans the URL and restores the page the user came from. */
export async function completeSignIn(): Promise<void> {
  try {
    const supabase = await getClient();
    await supabase.auth.getSession();
  } catch (error) {
    console.warn('Sign-in could not be completed.', error);
  }
  let hash = '#workshop';
  try { hash = localStorage.getItem(returnKey) ?? hash; localStorage.removeItem(returnKey); } catch { /* ignore */ }
  window.history.replaceState(null, '', `${window.location.pathname}${hash}`);
}

function toUser(user: { id: string; email?: string | undefined } | null | undefined): CloudUser | null {
  return user ? { id: user.id, email: user.email ?? '' } : null;
}

export async function currentUser(): Promise<CloudUser | null> {
  if (!hasStoredSession()) return null;
  const supabase = await getClient();
  const { data } = await supabase.auth.getSession();
  return toUser(data.session?.user);
}

/** Calls back on every sign-in or sign-out. Returns an unsubscribe function. */
export function onUserChange(callback: (user: CloudUser | null) => void): () => void {
  if (!cloudEnabled) return () => undefined;
  let unsubscribe = () => undefined as void;
  let active = true;
  // Load the library only if a session exists; sendSignInLink loads it otherwise.
  if (hasStoredSession() || client) {
    void getClient().then((supabase) => {
      if (!active) return;
      const { data } = supabase.auth.onAuthStateChange((_, session) => callback(toUser(session?.user)));
      unsubscribe = () => data.subscription.unsubscribe();
    });
  }
  return () => { active = false; unsubscribe(); };
}

export async function sendSignInLink(email: string): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const supabase = await getClient();
    try { localStorage.setItem(returnKey, window.location.hash || '#workshop'); } catch { /* ignore */ }
    const { error } = await supabase.auth.signInWithOtp({
      email, options: { emailRedirectTo: `${window.location.origin}${window.location.pathname}`, shouldCreateUser: true },
    });
    return error ? { ok: false, message: error.message } : { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Could not reach the sign-in service.' };
  }
}

export async function signOut(): Promise<void> {
  if (!client) return;
  await (await client).auth.signOut();
}

function parseLog(value: unknown): readonly SavedEntry[] | null {
  return Array.isArray(value) ? value as readonly SavedEntry[] : null;
}

export async function pullSave(buildId: BuildId): Promise<CloudSave | null> {
  const supabase = await getClient();
  const { data, error } = await supabase.from(table).select('log, updated_at').eq('build_id', buildId).maybeSingle();
  if (error) throw error;
  const row = data as { log: unknown; updated_at: string } | null;
  const log = parseLog(row?.log);
  return row && log ? { log, updatedAt: Date.parse(row.updated_at) } : null;
}

export async function pushSave(buildId: BuildId, log: readonly SavedEntry[]): Promise<number> {
  const supabase = await getClient();
  const { data, error } = await supabase.from(table).upsert({ build_id: buildId, log }, { onConflict: 'user_id,build_id' })
    .select('updated_at').single();
  if (error) throw error;
  return Date.parse((data as { updated_at: string }).updated_at);
}
