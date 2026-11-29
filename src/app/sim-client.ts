import type { SimClient, SimWorkerResponse } from '../contracts';

export function createSimClient(): SimClient {
  const listeners = new Set<(response: SimWorkerResponse) => void>();
  let worker: Worker | undefined;

  function publish(response: SimWorkerResponse) {
    for (const listener of listeners) listener(response);
  }

  function close() {
    worker?.terminate();
    worker = undefined;
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    send(request) {
      if (request.type === 'dispose') {
        close();
        return;
      }
      try {
        if (request.type === 'init') {
          close();
          const session = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module', name: 'Rotorforge simulator' });
          worker = session;
          session.onmessage = ({ data }: MessageEvent<SimWorkerResponse>) => {
            if (session === worker) publish(data);
          };
          session.onerror = (event) => {
            if (session !== worker) return;
            close();
            publish({ type: 'error', message: event.message || 'Simulator worker failed.' });
          };
          session.onmessageerror = () => {
            if (session !== worker) return;
            close();
            publish({ type: 'error', message: 'Simulator worker response could not be read.' });
          };
        }
        worker?.postMessage(request);
      } catch (error) {
        close();
        publish({ type: 'error', message: error instanceof Error ? error.message : 'Simulator worker failed.' });
      }
    },
  };
}
