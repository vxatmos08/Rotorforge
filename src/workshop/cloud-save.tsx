import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { BuildId } from '../contracts';
import * as cloud from '../app/cloud';
import type { CloudUser } from '../app/cloud';
import { chooseSave, readSave, writeLog } from './save';
import type { SavedEntry } from './save';

export type CloudStatus = 'off' | 'guest' | 'syncing' | 'saved' | 'error';

/**
 * Keeps this build's browser save in step with the signed-in user's cloud copy. Latest save wins on load; later
 * changes upload after a short pause. `onRemote` receives a newer cloud log to load onto the bench.
 */
export function useCloudSync(buildId: BuildId, onRemote: (log: readonly SavedEntry[]) => void) {
  const [user, setUser] = useState<CloudUser | null>(null);
  const [status, setStatus] = useState<CloudStatus>(cloud.cloudEnabled ? 'guest' : 'off');
  const timer = useRef<number | undefined>(undefined);
  const dirty = useRef(false);
  const remoteHandler = useRef(onRemote);
  remoteHandler.current = onRemote;

  useEffect(() => {
    if (!cloud.cloudEnabled) return;
    let live = true;
    cloud.currentUser().then((next) => { if (live) setUser(next); }, () => undefined);
    const stop = cloud.onUserChange((next) => setUser((current) => current?.id === next?.id ? current : next));
    return () => { live = false; stop(); };
  }, []);

  useEffect(() => {
    if (!user) { setStatus(cloud.cloudEnabled ? 'guest' : 'off'); return; }
    let live = true;
    setStatus('syncing');
    (async () => {
      const remote = await cloud.pullSave(buildId);
      if (!live) return;
      const local = readSave(buildId);
      // Changes made while the pull was in flight always win.
      const decision = dirty.current ? 'push-local' : chooseSave(local, remote && { log: remote.log, savedAt: remote.updatedAt });
      if (decision === 'use-remote' && remote) {
        writeLog(buildId, remote.log, undefined, remote.updatedAt);
        remoteHandler.current(remote.log);
      } else if (decision === 'push-local') {
        await cloud.pushSave(buildId, readSave(buildId).log);
      }
      if (live) setStatus('saved');
    })().catch(() => { if (live) setStatus('error'); });
    return () => { live = false; };
  }, [user, buildId]);

  /** Queue an upload of the latest log (called after every local save). */
  function push(log: readonly SavedEntry[]) {
    dirty.current = true;
    if (!user) return;
    window.clearTimeout(timer.current);
    setStatus('syncing');
    timer.current = window.setTimeout(() => {
      cloud.pushSave(buildId, log).then(() => setStatus('saved'), () => setStatus('error'));
    }, 800);
  }

  return { user, status, push };
}

const statusText: Record<CloudStatus, string> = {
  off: '', guest: '', syncing: 'Syncing…', saved: 'Synced to your account', error: 'Not synced. Will retry on your next change.',
};

export function CloudSave({ user, status }: { user: CloudUser | null; status: CloudStatus }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  if (status === 'off') return null;

  if (user) {
    return <p className="rf-cloud rf-muted" data-testid="cloud-status" data-state={status}>
      {statusText[status]} <span title={user.email}>({user.email})</span> · <button type="button" className="rf-link"
        onClick={() => { void cloud.signOut(); }}>Sign out</button>
    </p>;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    const result = await cloud.sendSignInLink(email.trim());
    setSending(false);
    setMessage(result.ok ? `Check ${email.trim()} for a sign-in link. Open it in this browser.` : result.message);
  }

  if (!open) {
    return <p className="rf-cloud rf-muted"><button type="button" className="rf-link" data-testid="cloud-signin"
      onClick={() => setOpen(true)}>Sign in</button> to keep your progress across devices.</p>;
  }
  return <form className="rf-cloud rf-cloudform" onSubmit={(event) => { void submit(event); }}>
    <label htmlFor="rf-cloud-email">Email for a sign-in link</label>
    <div>
      <input id="rf-cloud-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.currentTarget.value)} />
      <button type="submit" disabled={sending}>{sending ? 'Sending…' : 'Send link'}</button>
    </div>
    {message && <p className="rf-muted" role="status">{message}</p>}
  </form>;
}
