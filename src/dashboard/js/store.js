// Global state store, persisted to localStorage (demo backend). Shared by all views.
const KEY = 'rotorforge.v1';
const listeners = new Set();
const uid = () => Math.random().toString(36).slice(2, 10);

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
const defaults = () => ({
  user: null,              // {id, name, email, level:'beginner'|'maker'}
  onboarded: false,
  projects: [],            // see CONTRACT.md "Project"
  currentId: null,
  learned: [],             // part ids / topic ids the user opened "Learn more" on
  labProjectId: null,      // project currently on the Flight lab bench (null = empty bench)
});

let state = Object.assign(defaults(), load() || {});

function persist() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }
function emit() { persist(); listeners.forEach(fn => { try { fn(state); } catch (e) { console.error(e); } }); }

export const store = {
  uid,
  get: () => state,
  set(patch) { state = { ...state, ...patch }; emit(); },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  reset() { state = defaults(); emit(); },

  project(id = state.currentId) { return state.projects.find(p => p.id === id) || null; },
  setCurrent(id) { this.set({ currentId: id }); },

  createProject({ name = 'Untitled build', category = 'drone', parts = {}, payloadG = 0, template = null } = {}) {
    const p = {
      id: uid(), name, category, template,
      createdAt: Date.now(), updatedAt: Date.now(),
      owner: state.user?.id || 'guest', members: [state.user?.id || 'guest'],
      shareCode: uid().toUpperCase().slice(0, 6),
      parts: { sensors: [], ...parts }, payloadG,
      code: null,            // custom controller source (null = default)
      simRuns: [],           // [{at, scenario, summary}]
      notes: '',
    };
    state = { ...state, projects: [p, ...state.projects], currentId: p.id };
    emit();
    return p;
  },
  // fn receives a draft copy of the project and mutates it
  updateProject(fn, id = state.currentId) {
    const projects = state.projects.map(p => {
      if (p.id !== id) return p;
      const d = structuredClone(p); fn(d); d.updatedAt = Date.now(); return d;
    });
    state = { ...state, projects }; emit();
  },
  deleteProject(id) {
    const projects = state.projects.filter(p => p.id !== id);
    state = { ...state, projects, currentId: state.currentId === id ? (projects[0]?.id || null) : state.currentId, labProjectId: state.labProjectId === id ? null : state.labProjectId };
    emit();
  },
  duplicateProject(id) {
    const src = this.project(id); if (!src) return;
    const p = { ...structuredClone(src), id: uid(), name: src.name + ' (copy)', createdAt: Date.now(), updatedAt: Date.now(), shareCode: uid().toUpperCase().slice(0, 6) };
    state = { ...state, projects: [p, ...state.projects], currentId: p.id }; emit(); return p;
  },
  joinByCode(code) { // demo: only finds projects in this browser
    const p = state.projects.find(x => x.shareCode === String(code).trim().toUpperCase());
    if (p) this.setCurrent(p.id);
    return p || null;
  },
  // Records an export without touching updatedAt, so open views do not redraw mid-download.
  markExported(id = state.currentId) {
    const projects = state.projects.map(p => (p.id === id ? { ...p, exportedAt: Date.now() } : p));
    state = { ...state, projects }; emit();
  },
  // Put a project on the Flight lab bench (and make it the current project).
  sendToLab(id) { this.set({ labProjectId: id, currentId: id }); },
  markLearned(id) { if (!state.learned.includes(id)) this.set({ learned: [...state.learned, id] }); },
};
