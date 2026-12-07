import { store } from './store.js';
import { $, $$, esc, modal, toast, icon } from './ui.js';

const ROUTES = [
  ['dashboard', 'Dashboard', 'home'], ['library', 'Projects', 'folder'], ['catalog', 'Parts', 'grid'],
  ['build', 'Build', 'cube'], ['simulate', 'Simulate', 'wind'], ['workshop', 'Flight lab', 'rotor'], ['export', 'Export', 'download'], ['learn', 'Learn', 'book'],
];
const names = ROUTES.map(r => r[0]);
const ACC_KEY = 'rotorforge.accounts';
const THEME_KEY = 'rotorforge.theme';
const ctx = { store, go: n => { location.hash = n; } };
let cleanup = null, token = 0, menuOpen = false, focusSearch = false;

const rotorSvg = s => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 10C11 6 8 4 4.5 5M14 12c4-1 6-4 5.500-7.500M12 14c1 4 4 6 7.500 5.500M10 12c-4 1-6 4-5.500 7.500"/></svg>`;

// RotorForge is blue on white: one fixed light theme, never toggled by clicks or the OS setting.
function applyTheme() { document.documentElement.dataset.theme = 'light'; try { localStorage.removeItem(THEME_KEY); } catch {} }

// Phones get four primary tabs plus "More"; the sidebar keeps every route.
const TABS = ['dashboard', 'library', 'build', 'simulate'];
const MORE = ['catalog', 'workshop', 'export', 'learn'];
const TAB_LABEL = { dashboard: 'Home' };
let moreOpen = false;

function buildNav() {
  $$('[data-brand-mark]').forEach(e => { e.innerHTML = rotorSvg(22); });
  $$('[data-icon]').forEach(e => { e.insertAdjacentHTML('afterbegin', icon(e.dataset.icon, 18)); e.removeAttribute('data-icon'); });
  const r = k => ROUTES.find(x => x[0] === k);
  $('#nav-side').innerHTML = ROUTES.map(([k, l, i]) => k === 'catalog'
    ? `<a href="#${k}" data-route="${k}" aria-keyshortcuts="/" title="Parts (press / to search)">${icon(i)}<span>${l}</span><kbd class="nav-kbd" aria-hidden="true">/</kbd></a>`
    : `<a href="#${k}" data-route="${k}">${icon(i)}<span>${l}</span></a>`).join('');
  const tab = k => { const [, l, i] = r(k); const t = TAB_LABEL[k]; return `<a href="#${k}" data-route="${k}">${icon(i, 22)}<span>${t || l}</span>${t ? `<span class="sr-only"> (${l})</span>` : ''}</a>`; };
  $('#nav-bottom').innerHTML = TABS.map(tab).join('')
    + `<button type="button" class="tab-more" data-more aria-expanded="false" aria-controls="more-sheet">${icon('menu', 22)}<span>More</span></button>
    <div class="more-sheet" id="more-sheet" hidden>
      <ul class="more-list">${MORE.map(k => { const [, l, i] = r(k); return `<li><a href="#${k}" data-route="${k}">${icon(i)}<span>${l}</span></a></li>`; }).join('')}</ul>
      <p class="more-h" id="more-help-h">Help</p>
      <ul class="more-list" aria-labelledby="more-help-h">
        <li><button type="button" data-tour>${icon('info')}<span>Replay tour</span></button></li>
        <li><button type="button" data-intro>${icon('play')}<span>Replay intro</span></button></li>
        <li><a href="https://github.com/vxatmos08/Rotorforge" target="_blank" rel="noopener">${icon('github')}<span>Source on GitHub</span><span class="sr-only"> (opens in a new tab)</span></a></li>
      </ul>
    </div>`;
}
function setMore(open, refocus = false) {
  moreOpen = open;
  const b = $('[data-more]'), sheet = $('#more-sheet');
  if (!b || !sheet) return;
  b.setAttribute('aria-expanded', String(open));
  sheet.hidden = !open;
  if (open) sheet.querySelector('a,button')?.focus();
  else if (refocus) b.focus();
}
function setActive(name) {
  $$('[data-route]').forEach(a => { if (a.dataset.route === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('[data-more]')?.classList.toggle('on', MORE.includes(name));
}

async function route() {
  const h = location.hash.slice(1);
  const name = names.includes(h) ? h : 'dashboard';
  const my = ++token;
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  const main = $('#view');
  const label = ROUTES.find(r => r[0] === name)[1];
  setActive(name);
  document.documentElement.dataset.view = name;
  document.title = `${label} · RotorForge`;
  main.innerHTML = '<p class="loading" role="status">Loading…</p>';
  try {
    const mod = await import(`./views/${name}.js`);
    if (my !== token) return;
    main.innerHTML = '';
    const c = await mod.render(main, ctx);
    if (my !== token) { if (typeof c === 'function') c(); return; }
    cleanup = typeof c === 'function' ? c : null;
  } catch (e) {
    console.error(e);
    if (my !== token) return;
    main.innerHTML = `<div class="card err-card"><h2>This screen could not load</h2><p class="muted">Something went wrong while opening ${esc(label)}. It may still be loading or temporarily unavailable. Your projects are safe.</p><pre>${esc(e?.message || e)}</pre><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary" data-retry type="button">Try again</button><a class="btn" href="#dashboard">Go to dashboard</a></div></div>`;
    $('[data-retry]', main)?.addEventListener('click', route);
  }
  if (my === token) {
    main.focus({ preventScroll: true }); window.scrollTo(0, 0);
    if (focusSearch && name === 'catalog') $('input[data-q]', main)?.focus();
    focusSearch = false;
  }
}

const initials = n => (String(n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('') || '?').toUpperCase();
const accounts = () => { try { return JSON.parse(localStorage.getItem(ACC_KEY)) || []; } catch { return []; } };
const saveAccounts = a => { try { localStorage.setItem(ACC_KEY, JSON.stringify(a)); } catch {} };

function renderHeader() {
  const u = store.get().user;
  const html = u
    ? `<div class="acct"><button class="acct-btn" type="button" data-menu aria-haspopup="true" aria-expanded="${menuOpen}"><span class="avatar" aria-hidden="true">${esc(initials(u.name))}</span><span class="acct-name">${esc(u.name)}</span><span class="sr-only">Account menu</span></button>
      <div class="menu" role="menu" ${menuOpen ? '' : 'hidden'}><div class="menu-head"><b>${esc(u.name)}</b><span class="muted">${esc(u.email)} · ${esc(u.level)}</span></div>
      <button type="button" role="menuitem" data-tour>${icon('info')}Replay tour</button>
      <button type="button" role="menuitem" data-intro>${icon('play')}Replay intro</button>
      <button type="button" role="menuitem" data-signout>${icon('x')}Sign out</button></div></div>`
    : `<div class="acct"><button class="btn btn-sm acct-add" type="button" data-signin>${icon('user', 18)}<span class="acct-add-l">Add your name</span></button><small class="acct-note">Saved in this browser only</small></div>`;
  $$('[data-acct]').forEach(e => { e.innerHTML = html; });
}

function authModal() {
  let mode = 'create';
  const m = modal({
    title: 'Add your name',
    body: `<div class="notice" style="margin-bottom:16px">${icon('info')}<span>Saved in this browser only. RotorForge has no online accounts, so nothing is sent anywhere.</span></div>
      <div class="tabs" role="tablist" style="margin-bottom:16px"><button role="tab" type="button" data-mode="create" aria-selected="true">Create account</button><button role="tab" type="button" data-mode="in" aria-selected="false">Sign in</button></div>
      <form id="authf" novalidate>
        <label class="field" data-create><span>Name</span><input class="input" name="name" autocomplete="name" placeholder="Alex Rivera"></label>
        <label class="field"><span>Email</span><input class="input" name="email" type="email" autocomplete="email" placeholder="you@example.com" required></label>
        <label class="field" data-create><span>Experience level</span><select class="input" name="level"><option value="beginner">Beginner - I am new to this</option><option value="maker">Maker - I have built before</option></select></label>
        <p class="muted" id="autherr" role="alert" style="color:var(--err);margin:0"></p>
        <button type="submit" class="sr-only">Submit</button>
      </form>`,
    actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Continue', kind: 'primary', onClick: () => submit() }],
  });
  const f = $('#authf', m.el), err = $('#autherr', m.el);
  const sync = () => {
    $$('[data-mode]', m.el).forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === mode)));
    $$('[data-create]', m.el).forEach(e => { e.hidden = mode !== 'create'; });
    err.textContent = '';
  };
  m.el.addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) { mode = b.dataset.mode; sync(); } });
  f.addEventListener('submit', e => { e.preventDefault(); submit(); });
  function submit() {
    const d = Object.fromEntries(new FormData(f));
    const email = String(d.email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'Enter a valid email address.'; return; }
    const list = accounts();
    let user = list.find(a => a.email === email);
    if (mode === 'in') {
      if (!user) { err.textContent = 'No demo account with that email in this browser. Create one instead.'; return; }
    } else {
      const name = String(d.name || '').trim();
      if (!name) { err.textContent = 'Please enter your name.'; return; }
      user = { id: user?.id || store.uid(), name, email, level: d.level === 'maker' ? 'maker' : 'beginner' };
      saveAccounts([...list.filter(a => a.email !== email), user]);
    }
    store.set({ user });
    m.close();
    toast(`Welcome, ${user.name.split(' ')[0]}`, 'ok');
  }
  setTimeout(() => $('input[name=name]', m.el)?.focus(), 30);
}

const TOUR = [
  { t: 'Welcome to RotorForge', art: 'rotor', p: 'Design a drone, ATV or UTV from real-world-style parts, see it in 3D, check that everything fits together, and test it in a simulator, all in your browser. No experience needed.' },
  { t: 'One simple workflow', art: 'arrow', p: 'Every project follows the same path. You can jump to any step at any time.', flow: ['Discover', 'Build', 'Check', 'Simulate', 'Learn', 'Refine', 'Export'] },
  { t: 'Discover, build and check', art: 'cube', p: 'Browse the parts catalog to find motors, frames and batteries, and read plain-language explanations. Pick parts in the Build screen and watch the 3D model update. The compatibility checker flags mismatches and tells you how to fix them.' },
  { t: 'Simulate, learn, refine, export', art: 'wind', p: 'Run scenarios like gusty wind or a low battery to see how your design copes. Learn why with short explainers, tweak your parts, then export 3D files and a parts list. Simulations are estimates, not guarantees.' },
  { t: 'Start your first build', art: 'play', p: 'Pick a ready-made template that already works, or start blank and explore.', pick: true },
];

async function tour() {
  let tpls = [];
  try { tpls = (await import('./data/parts.js')).TEMPLATES || []; } catch {}
  let i = 0, sel = null, done = false;
  const finish = () => { if (done) return; done = true; store.set({ onboarded: true }); };
  const m = modal({ title: 'Quick tour', body: '', actions: [], wide: false });
  m.el.addEventListener('close', finish);
  const body = $('.modal-body', m.el);
  const draw = () => {
    const s = TOUR[i], last = i === TOUR.length - 1;
    body.innerHTML = `<div class="tour"><ol class="steps" aria-label="Step ${i + 1} of ${TOUR.length}">${TOUR.map((_, k) => `<li class="${k <= i ? 'on' : ''}"></li>`).join('')}</ol>
      <div class="tour-art">${icon(s.art, 56)}</div><h3>${esc(s.t)}</h3><p class="muted">${esc(s.p)}</p>
      ${s.flow ? `<ul class="tour-flow">${s.flow.map((f, k) => `<li>${k + 1}. ${f}</li>`).join('')}</ul>` : ''}
      ${s.pick ? `<div class="tour-opts" role="group" aria-label="Templates">${tpls.map(t => `<button type="button" class="tour-opt" data-t="${esc(t.id)}" aria-pressed="${sel === t.id}">${esc(t.name)}<small>${esc(t.category)} · ${esc(t.level)} · ${esc(t.blurb)}</small></button>`).join('') || '<p class="muted">Templates are not available right now. You can start blank.</p>'}</div>` : ''}
      <div class="tour-nav"><button class="btn btn-ghost" type="button" data-skip>Skip</button><span style="display:flex;gap:8px">
        ${i ? '<button class="btn" type="button" data-back>Back</button>' : ''}
        ${last ? `<button class="btn btn-primary" type="button" data-start>${sel ? 'Start from template' : 'Start blank'}</button>` : '<button class="btn btn-primary" type="button" data-next>Next</button>'}</span></div></div>`;
    (body.querySelector('[data-next],[data-start]'))?.focus();
  };
  m.el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !body.contains(b)) return;
    if (b.matches('[data-next]')) { i++; draw(); }
    else if (b.matches('[data-back]')) { i--; draw(); }
    else if (b.matches('[data-skip]')) m.close();
    else if (b.matches('[data-t]')) { sel = sel === b.dataset.t ? null : b.dataset.t; draw(); body.querySelector(`[data-t="${CSS.escape(b.dataset.t)}"]`)?.focus(); }
    else if (b.matches('[data-start]')) {
      const t = tpls.find(x => x.id === sel);
      m.close();
      if (t) { store.createProject({ name: t.name, category: t.category, parts: structuredClone(t.parts), payloadG: t.payloadG || 0, template: t.id }); ctx.go('build'); }
      else ctx.go('catalog');
    }
  });
  draw();
}

document.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('[data-more]')) return setMore(!moreOpen);
  if (moreOpen && (!t.closest('#more-sheet') || t.closest('a,button'))) setMore(false);
  if (t.closest('[data-signin]')) return authModal();
  if (t.closest('[data-intro]')) { menuOpen = false; renderHeader(); return window.dispatchEvent(new CustomEvent('rf:replay-intro')); }
  if (t.closest('[data-tour]')) { menuOpen = false; renderHeader(); return tour(); }
  if (t.closest('[data-signout]')) { menuOpen = false; store.set({ user: null }); return toast('Signed out', 'info'); }
  const mb = t.closest('[data-menu]');
  if (mb) { menuOpen = !menuOpen; renderHeader(); if (menuOpen) $$('[data-acct]').find(a => a.offsetParent)?.querySelector('.menu button')?.focus(); return; }
  if (menuOpen && !t.closest('.menu')) { menuOpen = false; renderHeader(); }
});
const typing = el => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && moreOpen) { setMore(false, true); return; }
  // "/" jumps to the parts catalog search, unless the user is typing, a dialog is open or the intro is showing.
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(document.activeElement)
    && !document.querySelector('dialog[open]') && !document.querySelector('.rf-dash')?.inert && $('#view')) {
    e.preventDefault();
    if (moreOpen) setMore(false);
    const q = location.hash.slice(1) === 'catalog' && $('#view input[data-q]');
    if (q) q.focus(); else { focusSearch = true; ctx.go('catalog'); }
    return;
  }
  if (e.key === 'Escape' && menuOpen) { menuOpen = false; renderHeader(); $$('[data-acct]').find(a => a.offsetParent)?.querySelector('[data-menu]')?.focus(); }
});

let started = false;
/** Boots the dashboard into the shell markup that mount.js injected. Safe to call once. */
export function start() {
  if (started) return; started = true;
  applyTheme();
  buildNav();
  renderHeader();
  store.on(renderHeader);
  window.addEventListener('hashchange', route);
  route();
}
/** Offers the first-visit welcome tour once the dashboard is actually on screen (after any intro). */
export function welcome() {
  // The welcome tour is for the dashboard itself, not deep links into the flight lab.
  if (!store.get().onboarded && (location.hash.slice(1) || 'dashboard') !== 'workshop') setTimeout(tour, 250);
}
