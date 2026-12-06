// Module worker: runs simulate() off the main thread so runaway user controller code cannot freeze the tab.
import { simulate } from './engine.js';

self.onmessage = (e) => {
  const { id, project, opts } = e.data || {};
  try {
    self.postMessage({ id, result: simulate(project, opts || {}) });
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
