import { $, $$, esc, css, icon, fmt, modal, toast, copyText } from '../ui.js';
import { TEMPLATES } from '../data/parts.js';

const partCount = p => Object.entries(p.parts || {}).reduce((n, [k, v]) => n + (k === 'sensors' ? (v || []).length : v ? 1 : 0), 0);

export function newProjectModal(ctx) {
  const { store } = ctx;
  const m = modal({
    title: 'New project',
    body: `<form id="npf" novalidate>
      <label class="field"><span>Project name</span><input class="input" name="name" maxlength="60" placeholder="My first quad" autocomplete="off"></label>
      <label class="field"><span>Category</span><select class="input" name="category"><option value="drone">Drone</option><option value="atv">ATV</option><option value="utv">UTV</option></select></label>
      <label class="field"><span>Start from</span><select class="input" name="tpl"></select><small>Templates are fully compatible, a great way to learn.</small></label>
      <button type="submit" class="sr-only">Create</button></form>`,
    actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Create project', kind: 'primary', onClick: () => create() }],
  });
  const f = $('#npf', m.el), cat = f.category, tpl = f.tpl;
  const fill = () => { tpl.innerHTML = '<option value="">Blank project</option>' + TEMPLATES.filter(t => t.category === cat.value).map(t => `<option value="${esc(t.id)}">${esc(t.name)} (${esc(t.level)})</option>`).join(''); };
  fill();
  cat.addEventListener('change', fill);
  f.addEventListener('submit', e => { e.preventDefault(); create(); });
  function create() {
    const t = TEMPLATES.find(x => x.id === tpl.value);
    const name = f.name.value.trim() || t?.name || 'Untitled build';
    store.createProject({ name, category: cat.value, parts: t ? structuredClone(t.parts) : {}, payloadG: t?.payloadG || 0, template: t?.id || null });
    m.close(); toast('Project created', 'ok'); ctx.go('build');
  }
  setTimeout(() => f.name.focus(), 30);
}

export async function render(root, ctx) {
  const { store } = ctx;
  const compat = await import('../compat.js').catch(() => null);
  css('library', `
.v-lib .bar{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-bottom:20px}
.v-lib .search{position:relative;flex:1 1 240px}
.v-lib .search .ic{position:absolute;left:14px;top:50%;transform:translateY(-50%);color:var(--muted);pointer-events:none}
.v-lib .search input{padding-left:42px}
.v-lib .chips{display:flex;gap:8px;flex-wrap:wrap}
.v-lib .head-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}
.v-lib .pcard{display:flex;flex-direction:column;gap:12px;transition:transform .15s,border-color .15s}
.v-lib .pcard:hover{transform:translateY(-2px);border-color:var(--blue)}
.v-lib .pcard h3{margin:0;overflow-wrap:anywhere}
.v-lib .pcard .top{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}
.v-lib .meta{display:flex;flex-wrap:wrap;gap:6px 14px;color:var(--muted);font-size:.85rem}
.v-lib .share{display:flex;align-items:center;gap:8px;padding:4px 4px 4px 12px;border:1px dashed var(--line);border-radius:var(--r-sm);font-size:.82rem;color:var(--muted)}
.v-lib .share code{font:600 .9rem ui-monospace,Consolas,monospace;letter-spacing:.1em;color:var(--ink);flex:1}
.v-lib .pacts{display:flex;flex-wrap:wrap;gap:4px;margin-top:auto}
.v-lib .cur{box-shadow:0 0 0 2px var(--blue),var(--sh)}
.v-lib select.input{width:auto}
`);
  root.innerHTML = `<div class="v-lib"><div class="page-head"><h1>Projects</h1><p class="lead">Everything you have designed lives here, saved in this browser.</p>
  <div class="head-actions"><button class="btn btn-primary" data-newproj>${icon('plus', 18)}New project</button><button class="btn" data-join>${icon('user', 18)}Join project</button></div></div>
  <div class="bar"><div class="search"><span class="sr-only" id="lbl-q">Search projects</span>${icon('search', 18)}<input class="input" type="search" id="q" placeholder="Search projects" aria-labelledby="lbl-q"></div>
  <div class="chips" role="group" aria-label="Filter by category">${[['all', 'All'], ['drone', 'Drone'], ['atv', 'ATV'], ['utv', 'UTV']].map(([k, l]) => `<button class="chip" type="button" data-cat="${k}" aria-pressed="false">${l}</button>`).join('')}</div>
  <label class="sr-only" for="sort">Sort</label><select class="input" id="sort"><option value="recent">Recent first</option><option value="name">Name A-Z</option></select></div>
  <div id="list" aria-live="polite"></div></div>`;
  const st = { q: '', cat: 'all', sort: 'recent' };
  const list = $('#list', root);

  const score = p => { try { return partCount(p) && compat ? compat.score(compat.checkCompat(p)) : null; } catch { return null; } };

  function drawList() {
    const s = store.get();
    $$('[data-cat]', root).forEach(b => { const on = b.dataset.cat === st.cat; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    let ps = s.projects.filter(p => (st.cat === 'all' || p.category === st.cat) && p.name.toLowerCase().includes(st.q.toLowerCase()));
    ps = ps.sort(st.sort === 'name' ? (a, b) => a.name.localeCompare(b.name) : (a, b) => b.updatedAt - a.updatedAt);
    if (!s.projects.length) { list.innerHTML = `<div class="empty">${icon('folder', 40)}<h2>No projects yet</h2><p>Start from a ready-made template or a blank build. Everything is saved automatically in this browser.</p><button class="btn btn-primary" data-newproj>${icon('plus', 18)}Create your first project</button></div>`; return; }
    if (!ps.length) { list.innerHTML = `<div class="empty">${icon('search', 40)}<h2>No matches</h2><p>Try a different search or filter.</p></div>`; return; }
    list.innerHTML = `<div class="grid-auto">${ps.map(p => {
      const sc = score(p);
      return `<article class="card pcard ${p.id === s.currentId ? 'cur' : ''}" data-id="${esc(p.id)}">
        <div class="top"><h3>${esc(p.name)}</h3><span class="badge">${esc(p.category)}</span></div>
        <div class="meta"><span>${partCount(p)} parts</span><span>Updated ${fmt.date(p.updatedAt)}</span>${sc == null ? '<span>Not checked</span>' : `<span class="badge ${sc >= 80 ? 'badge-ok' : sc >= 50 ? 'badge-warn' : 'badge-err'}">Compat ${sc}</span>`}${p.id === s.currentId ? '<span class="badge badge-ok">Current</span>' : ''}</div>
        <div class="share"><span>Share code</span><code>${esc(p.shareCode)}</code><button class="icon-btn" data-copy="${esc(p.shareCode)}" aria-label="Copy share code for ${esc(p.name)}">${icon('copy', 18)}</button></div>
        <div class="pacts"><button class="btn btn-primary btn-sm" data-act="open">Open</button><button class="btn btn-sm" data-act="rename">Rename</button><button class="btn btn-sm" data-act="dup">Duplicate</button><button class="btn btn-sm btn-ghost btn-danger" data-act="del" aria-label="Delete ${esc(p.name)}">${icon('trash', 18)}</button></div></article>`;
    }).join('')}</div>`;
  }

  function rename(p) {
    const m = modal({ title: 'Rename project', body: `<form id="rf"><label class="field"><span>Project name</span><input class="input" name="name" maxlength="60" value="${esc(p.name)}"></label><button type="submit" class="sr-only">Save</button></form>`,
      actions: [{ label: 'Cancel' }, { label: 'Save', kind: 'primary', onClick: () => save() }] });
    const f = $('#rf', m.el);
    const save = () => { const n = f.name.value.trim(); if (!n) return f.name.focus(); store.updateProject(d => { d.name = n; }, p.id); m.close(); toast('Renamed', 'ok'); };
    f.addEventListener('submit', e => { e.preventDefault(); save(); });
    setTimeout(() => { f.name.focus(); f.name.select(); }, 30);
  }
  function del(p) {
    modal({ title: 'Delete project?', body: `<p>"<b>${esc(p.name)}</b>" will be removed from this browser. This cannot be undone.</p>`,
      actions: [{ label: 'Keep it' }, { label: 'Delete', kind: 'primary', onClick: c => { store.deleteProject(p.id); c(); toast('Project deleted', 'info'); } }] });
  }
  function join() {
    const m = modal({ title: 'Join a project', body: `<div class="notice" style="margin-bottom:16px">${icon('info')}<span>In this demo, joining only works for projects stored in this browser. Real-time collaboration with other people needs a backend.</span></div>
      <form id="jf"><label class="field"><span>Share code</span><input class="input" name="code" maxlength="12" autocomplete="off" placeholder="e.g. 4F9K2A" style="text-transform:uppercase;letter-spacing:.1em"></label><p id="jerr" role="alert" style="color:var(--err);margin:0"></p><button type="submit" class="sr-only">Join</button></form>`,
      actions: [{ label: 'Cancel' }, { label: 'Join', kind: 'primary', onClick: () => go() }] });
    const f = $('#jf', m.el);
    const go = () => {
      const p = store.joinByCode(f.code.value);
      if (!p) { $('#jerr', m.el).textContent = 'No project with that code was found in this browser.'; return; }
      m.close(); toast(`Joined "${p.name}"`, 'ok'); ctx.go('build');
    };
    f.addEventListener('submit', e => { e.preventDefault(); go(); });
    setTimeout(() => f.code.focus(), 30);
  }

  root.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-newproj]')) return newProjectModal(ctx);
    if (t.closest('[data-join]')) return join();
    const cat = t.closest('[data-cat]'); if (cat) { st.cat = cat.dataset.cat; return drawList(); }
    const cp = t.closest('[data-copy]'); if (cp) return copyText(cp.dataset.copy);
    const a = t.closest('[data-act]'); if (!a) return;
    const id = a.closest('[data-id]').dataset.id, p = store.project(id); if (!p) return;
    if (a.dataset.act === 'open') { store.setCurrent(id); ctx.go('build'); }
    else if (a.dataset.act === 'rename') rename(p);
    else if (a.dataset.act === 'dup') { store.duplicateProject(id); toast('Project duplicated', 'ok'); }
    else if (a.dataset.act === 'del') del(p);
  });
  $('#q', root).addEventListener('input', e => { st.q = e.target.value; drawList(); });
  $('#sort', root).addEventListener('change', e => { st.sort = e.target.value; drawList(); });
  drawList();
  return store.on(() => { if (list.isConnected) drawList(); });
}
