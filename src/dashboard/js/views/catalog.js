// Parts catalogue: search, filter, sort, detail modal, compare.
import { $, $$, esc, css, toast, modal, fmt, icon } from '../ui.js';
import { PARTS, SLOTS, getPart } from '../data/parts.js';
import { checkCompat } from '../compat.js';

const CATS = [['drone', 'Drone'], ['atv', 'ATV'], ['utv', 'UTV']];
const SPEC = {
  armCount: ['Arms'], wheelbaseMm: ['Wheelbase', 'mm'], maxPropIn: ['Max prop', 'in'], stackMm: ['Stack size', 'mm'], armThickMm: ['Arm thickness', 'mm'],
  stator: ['Stator size'], kv: ['KV', 'rpm/V'], maxThrustG: ['Max thrust', 'g'], maxCurrentA: ['Max current', 'A'], cellsMin: ['Min cells', 'S'], cellsMax: ['Max cells', 'S'],
  propMinIn: ['Min prop', 'in'], propMaxIn: ['Max prop', 'in'], diameterIn: ['Diameter', 'in'], pitchIn: ['Pitch', 'in'], blades: ['Blades'], gyro: ['Gyro'], firmware: ['Firmware'],
  hasBaro: ['Barometer'], cells: ['Cells', 'S'], capacityMah: ['Capacity', 'mAh'], cRating: ['C-rating', 'C'], chemistry: ['Chemistry'], type: ['Type'], resolution: ['Resolution'],
  provides: ['Provides'], ranges: ['Range'], wheelCount: ['Wheels'], maxWheelIn: ['Max wheel', 'in'], seats: ['Seats'], powerW: ['Power', 'W'], torqueNm: ['Torque', 'Nm'], voltage: ['Voltage', 'V'],
  widthIn: ['Width', 'in'], tread: ['Tread'], travelMm: ['Travel', 'mm'],
};
const KEY = {
  frame: ['wheelbaseMm', 'maxPropIn', 'armCount'], motor: ['kv', 'maxThrustG', 'maxCurrentA'], prop: ['diameterIn', 'pitchIn', 'blades'], esc: ['maxCurrentA', 'cellsMax', 'stackMm'],
  fc: ['firmware', 'stackMm', 'hasBaro'], battery: ['cells', 'capacityMah', 'cRating'], camera: ['type', 'resolution'], sensors: ['provides', 'ranges'],
  chassis: ['wheelbaseMm', 'wheelCount', 'seats'], drive: ['powerW', 'torqueNm', 'voltage'], wheel: ['diameterIn', 'widthIn', 'tread'], suspension: ['travelMm', 'type'], controller: ['maxCurrentA', 'voltage'],
};
const label = k => (SPEC[k] ? SPEC[k][0] : k);
const val = (k, v) => (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : esc(v) + (SPEC[k]?.[1] ? ' ' + SPEC[k][1] : ''));
const slotLabel = (slot, cat) => (SLOTS[cat] || SLOTS.drone).find(s => s.key === slot)?.label || slot;

const G = {
  frame: '<path d="M10 10l28 28M38 10L10 38" stroke="C" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="24" r="6" fill="C"/>',
  motor: '<circle cx="24" cy="24" r="15" fill="none" stroke="C" stroke-width="4"/><circle cx="24" cy="24" r="7" fill="C"/>',
  prop: '<ellipse cx="24" cy="12" rx="5" ry="11" fill="C"/><ellipse cx="24" cy="36" rx="5" ry="11" fill="C" opacity=".7"/><circle cx="24" cy="24" r="3" fill="#fff"/>',
  esc: '<rect x="8" y="12" width="32" height="24" rx="3" fill="C"/><rect x="13" y="17" width="9" height="9" rx="1" fill="#fff" opacity=".7"/><rect x="26" y="17" width="9" height="4" fill="#fff" opacity=".5"/><rect x="26" y="25" width="9" height="4" fill="#fff" opacity=".5"/>',
  fc: '<rect x="9" y="9" width="30" height="30" rx="3" fill="C"/><g fill="#fff"><circle cx="14" cy="14" r="2"/><circle cx="34" cy="14" r="2"/><circle cx="14" cy="34" r="2"/><circle cx="34" cy="34" r="2"/></g><rect x="19" y="19" width="10" height="10" fill="#fff" opacity=".6"/>',
  battery: '<rect x="6" y="14" width="32" height="20" rx="3" fill="C"/><rect x="38" y="20" width="4" height="8" rx="1" fill="C"/><path d="M24 17l-6 8h5l-2 6 7-9h-5z" fill="#fff"/>',
  camera: '<rect x="7" y="13" width="34" height="23" rx="4" fill="C"/><circle cx="24" cy="25" r="8" fill="#fff" opacity=".85"/><circle cx="24" cy="25" r="4" fill="C"/>',
  sensors: '<circle cx="24" cy="32" r="4" fill="C"/><path d="M14 24a14 14 0 0 1 20 0M8 18a22 22 0 0 1 32 0" fill="none" stroke="C" stroke-width="3.5" stroke-linecap="round"/>',
  chassis: '<rect x="8" y="16" width="32" height="12" rx="3" fill="C"/><circle cx="14" cy="32" r="6" fill="none" stroke="C" stroke-width="4"/><circle cx="34" cy="32" r="6" fill="none" stroke="C" stroke-width="4"/>',
  drive: '<circle cx="24" cy="24" r="16" fill="C"/><circle cx="24" cy="24" r="6" fill="#fff"/><path d="M25 12l-5 8h4l-1 6 5-8h-4z" fill="#fff" opacity=".0"/>',
  wheel: '<circle cx="24" cy="24" r="17" fill="none" stroke="C" stroke-width="7" stroke-dasharray="6 2"/><circle cx="24" cy="24" r="6" fill="C"/>',
  suspension: '<path d="M24 6v6l-8 4 16 6-16 6 16 6-8 4v4" fill="none" stroke="C" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
  controller: '<rect x="7" y="12" width="34" height="24" rx="3" fill="C"/><circle cx="17" cy="24" r="5" fill="#fff" opacity=".85"/><rect x="26" y="19" width="10" height="3" fill="#fff"/><rect x="26" y="26" width="10" height="3" fill="#fff"/>',
};
const glyph = (slot, color, s = 56) => `<svg viewBox="0 0 48 48" width="${s}" height="${s}" aria-hidden="true">${(G[slot] || G.frame).replaceAll('C', esc(color))}</svg>`;

const hay = new Map();
const haystack = p => { let h = hay.get(p.id); if (!h) { h = [p.name, p.slot, p.summary, ...p.tags, ...Object.entries(p.specs).map(([k, v]) => `${label(k)} ${k} ${v}`)].join(' ').toLowerCase(); hay.set(p.id, h); } return h; };

export function render(root, ctx) {
  const { store } = ctx;
  css('catalog', `
.v-catalog{max-width:1200px;margin:0 auto;padding:0 4px 90px}
.v-catalog .cat-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:14px 0 10px}
.v-catalog .cat-search{position:relative;flex:1 1 260px;min-width:200px}
.v-catalog .cat-search .ic{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--muted);pointer-events:none}
.v-catalog .cat-search input{width:100%;padding-left:40px;min-height:44px}
.v-catalog .cat-bar select{min-height:44px;width:auto}
.v-catalog .cat-chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}
.v-catalog .cat-chips .chip{min-height:44px}
.v-catalog .cat-count{color:var(--muted);font-size:.9rem;margin:6px 0 12px}
.v-catalog .grid-auto{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.v-catalog .pc{display:flex;flex-direction:column;gap:8px;padding:14px;position:relative}
.v-catalog .pc-top{display:flex;gap:12px;align-items:center}
.v-catalog .pc-ic{flex:none;width:64px;height:64px;border-radius:var(--r-sm);display:grid;place-items:center;background:var(--blue-50)}
.v-catalog .pc-open{all:unset;cursor:pointer;font-weight:700;font-family:"Plus Jakarta Sans",sans-serif;line-height:1.25}
.v-catalog .pc-open:focus-visible{outline:2px solid var(--blue);outline-offset:2px;border-radius:4px}
.v-catalog .pc-open::after{content:"";position:absolute;inset:0;border-radius:var(--r)}
.v-catalog .pc-slot{font-size:.78rem;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
.v-catalog .pc-sum{font-size:.88rem;color:var(--muted);margin:0}
.v-catalog .pc-specs{display:flex;flex-wrap:wrap;gap:6px}
.v-catalog .pc-specs span{font-size:.78rem;background:var(--blue-50);color:var(--ink);padding:3px 8px;border-radius:99px}
.v-catalog .pc-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto;position:relative;z-index:1}
.v-catalog .pc-price{font-weight:700}
.v-catalog .pc-cmp{min-height:44px;min-width:44px}
.v-catalog .pc.on-cmp{outline:2px solid var(--blue)}
.v-catalog .pc-inst{position:absolute;top:10px;right:10px}
.v-catalog .cmpbar{position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:30;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 14px;max-width:calc(100vw - 24px);box-shadow:var(--sh)}
.v-catalog .cmpbar[hidden]{display:none}
.v-catalog .tbl{width:100%;border-collapse:collapse;font-size:.92rem}
.v-catalog .tbl th,.v-catalog .tbl td{text-align:left;padding:7px 10px;border-bottom:1px solid var(--line);vertical-align:top}
.v-catalog .tbl th{font-weight:600;color:var(--muted);width:38%}
.v-catalog .diff td{background:var(--blue-50)}
.v-catalog .dt-head{display:flex;gap:14px;align-items:center;margin-bottom:12px}
.v-catalog .iss .badge{flex:none;align-self:flex-start}
.v-catalog .iss{display:flex;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)}
.v-catalog .iss p{margin:2px 0}
.v-catalog details.learn{border:1px solid var(--line);border-radius:var(--r-sm);padding:10px 14px;margin:12px 0}
.v-catalog details.learn summary{cursor:pointer;font-weight:600;min-height:28px}
.v-catalog .cmp-scroll{overflow-x:auto}
@media (max-width:760px){.v-catalog .grid-auto{grid-template-columns:1fr}.v-catalog .cmpbar{left:12px;right:12px;transform:none}}
`);

  const cur = store.project();
  const st = { cat: cur?.category || 'drone', q: '', slot: 'all', sort: 'name', cmp: [] };
  root.innerHTML = `<div class="v-catalog">
    <div class="page-head"><h1>Parts catalog</h1><p class="lead">Browse generic parts with plain-language explanations. Open a part to see how it fits your current build.</p></div>
    <div class="cat-bar">
      <label class="cat-search"><span class="sr-only">Search parts</span>${icon('search', 18)}<input class="input" type="search" placeholder="Search name, tag or spec (e.g. 6S, 2207, gps)" data-q autocomplete="off"></label>
      <div class="tabs" role="tablist" aria-label="Category">${CATS.map(([k, l]) => `<button role="tab" data-cat="${k}">${l}</button>`).join('')}</div>
      <label class="sr-only" for="cat-sort">Sort</label>
      <select class="input" id="cat-sort" data-sort><option value="name">Name A-Z</option><option value="price-asc">Price low-high</option><option value="price-desc">Price high-low</option><option value="mass-asc">Mass light-heavy</option><option value="mass-desc">Mass heavy-light</option></select>
    </div>
    <div class="cat-chips" role="group" aria-label="Filter by slot"></div>
    <div class="cat-count" aria-live="polite"></div>
    <div class="grid-auto"></div>
    <div class="cmpbar card" hidden></div>
  </div>`;
  const top = $('.v-catalog', root), grid = $('.grid-auto', top), chips = $('.cat-chips', top), count = $('.cat-count', top), bar = $('.cmpbar', top);

  const installed = part => {
    const p = store.project(); if (!p || !p.parts) return false;
    return part.slot === 'sensors' ? (p.parts.sensors || []).includes(part.id) : p.parts[part.slot] === part.id;
  };
  const visible = () => {
    const toks = st.q.toLowerCase().split(/\s+/).filter(Boolean);
    const [k, dir] = st.sort.split('-'), m = dir === 'desc' ? -1 : 1;
    return PARTS.filter(p => p.categories.includes(st.cat) && (st.slot === 'all' || p.slot === st.slot) && toks.every(t => haystack(p).includes(t)))
      .sort((a, b) => k === 'name' ? a.name.localeCompare(b.name) : m * ((k === 'price' ? a.price - b.price : a.massG - b.massG) || a.name.localeCompare(b.name)));
  };

  function drawChips() {
    $$('[data-cat]', top).forEach(b => b.setAttribute('aria-selected', b.dataset.cat === st.cat));
    chips.innerHTML = [['all', 'All parts'], ...SLOTS[st.cat].map(s => [s.key, s.label])]
      .map(([k, l]) => `<button class="chip${st.slot === k ? ' on' : ''}" data-slot="${k}" aria-pressed="${st.slot === k}">${esc(l)}</button>`).join('');
  }
  function drawGrid() {
    const list = visible();
    count.textContent = `${list.length} part${list.length === 1 ? '' : 's'}`;
    grid.innerHTML = list.length ? list.map(p => {
      const on = st.cmp.includes(p.id), inst = installed(p);
      return `<article class="card pc${on ? ' on-cmp' : ''}" data-id="${esc(p.id)}">
        ${inst ? '<span class="badge badge-ok pc-inst">Installed</span>' : ''}
        <div class="pc-top"><div class="pc-ic">${glyph(p.slot, p.color)}</div>
          <div><div class="pc-slot">${esc(slotLabel(p.slot, st.cat))}</div><button class="pc-open" data-open="${esc(p.id)}">${esc(p.name)}</button></div></div>
        <p class="pc-sum">${esc(p.summary)}</p>
        <div class="pc-specs">${(KEY[p.slot] || []).map(k => `<span>${esc(label(k))}: ${val(k, p.specs[k])}</span>`).join('')}<span>${fmt.g(p.massG)}</span></div>
        <div class="pc-foot"><span class="pc-price">$${esc(p.price)}</span>
          <button class="btn btn-ghost btn-sm pc-cmp" data-cmp="${esc(p.id)}" aria-pressed="${on}" aria-label="${on ? 'Remove from' : 'Add to'} compare: ${esc(p.name)}">${on ? 'Comparing' : 'Compare'}</button></div>
      </article>`;
    }).join('') : `<div class="empty" style="grid-column:1/-1"><p>No parts match your search.</p><button class="btn btn-ghost" data-reset>Clear filters</button></div>`;
    drawBar();
  }
  function drawBar() {
    bar.hidden = !st.cmp.length;
    bar.innerHTML = st.cmp.length ? `<strong>Compare ${esc(slotLabel(getPart(st.cmp[0]).slot, st.cat))}:</strong>
      ${st.cmp.map(id => `<span class="chip on">${esc(getPart(id).name)} <button class="icon-btn" style="color:inherit" data-cmp="${esc(id)}" aria-label="Remove ${esc(getPart(id).name)}">${icon('x', 14)}</button></span>`).join('')}
      <button class="btn btn-primary btn-sm" data-compare ${st.cmp.length < 2 ? 'disabled' : ''}>Compare (${st.cmp.length}/3)</button>
      <button class="btn btn-ghost btn-sm" data-clear>Clear</button>` : '';
  }

  const addIn = (d, part) => {
    d.parts = d.parts || {};
    if (part.slot === 'sensors') { d.parts.sensors = d.parts.sensors || []; if (!d.parts.sensors.includes(part.id)) d.parts.sensors.push(part.id); } else d.parts[part.slot] = part.id;
  };
  function applyToProject(part) {
    const p = store.project();
    if (p && part.categories.includes(p.category)) {
      const was = installed(part);
      store.updateProject(d => {
        if (part.slot === 'sensors') { d.parts.sensors = d.parts.sensors || []; const i = d.parts.sensors.indexOf(part.id); i >= 0 ? d.parts.sensors.splice(i, 1) : d.parts.sensors.push(part.id); } else addIn(d, part);
      });
      toast(part.slot === 'sensors' && was ? `Removed ${part.name}` : `${was ? 'Replaced with' : 'Added'} ${part.name}`, 'ok');
    } else {
      const cat = part.categories.includes(st.cat) ? st.cat : part.categories[0];
      const np = store.createProject({ name: `New ${cat.toUpperCase()} build`, category: cat, parts: { sensors: [] } });
      store.updateProject(d => addIn(d, part), np.id);
      toast(`Started a new ${cat} project with ${part.name}`, 'ok');
    }
  }

  function compatHtml(part) {
    const p = store.project();
    if (!p || !p.parts || !part.categories.includes(p.category)) return `<p class="muted">No ${esc(part.categories[0])} project is open, so adding this part will start a new one.</p>`;
    const draft = structuredClone(p); addIn(draft, part);
    const before = checkCompat(p), after = checkCompat(draft);
    const rel = after.filter(i => i.slot === part.slot || !before.some(b => b.level === i.level && b.title === i.title));
    const bad = rel.filter(i => i.level !== 'ok'), good = rel.filter(i => i.level === 'ok' && i.slot === part.slot);
    const row = i => `<div class="iss"><span class="badge badge-${i.level}">${i.level === 'ok' ? 'OK' : i.level === 'warn' ? 'Warning' : 'Problem'}</span><div><strong>${esc(i.title)}</strong><p>${esc(i.detail)}</p>${i.fix ? `<p class="muted"><strong>Fix:</strong> ${esc(i.fix)}</p>` : ''}</div></div>`;
    return `<p class="muted">Checked against <strong>${esc(p.name)}</strong> with this part in place.</p>` + (bad.length || good.length ? [...bad, ...good].map(row).join('') : '<p>No issues found.</p>');
  }

  function openPart(id) {
    const part = getPart(id); if (!part) return;
    const p = store.project(), cat = p && part.categories.includes(p.category) ? p.category : (part.categories.includes(st.cat) ? st.cat : part.categories[0]);
    const slotDef = SLOTS[cat].find(s => s.key === part.slot);
    const cp = p && part.categories.includes(p.category) && !slotDef?.multi ? getPart(p.parts?.[part.slot]) : null;
    const inst = installed(part);
    const body = `<div class="v-catalog"><div class="dt-head"><div class="pc-ic">${glyph(part.slot, part.color, 48)}</div>
      <div><div class="pc-slot">${esc(slotLabel(part.slot, cat))} &middot; ${part.categories.map(esc).join(', ')}</div><p style="margin:2px 0"><strong>$${esc(part.price)}</strong> &middot; ${fmt.g(part.massG)}</p><p class="muted" style="margin:0">${esc(part.summary)}</p></div></div>
      ${cp && cp.id !== part.id ? `<div class="notice"><span>Currently installed: <strong>${esc(cp.name)}</strong> ($${esc(cp.price)}, ${fmt.g(cp.massG)})</span></div>` : inst ? '<div class="notice">This part is installed in your current project.</div>' : ''}
      <h3>Specifications</h3><table class="tbl"><tbody>${Object.entries(part.specs).map(([k, v]) => `<tr><th scope="row">${esc(label(k))}</th><td>${val(k, v)}</td></tr>`).join('')}</tbody></table>
      <h3>What it does</h3><p>${esc(part.purpose)}</p>
      <h3>Fit with your project</h3>${compatHtml(part)}
      <details class="learn"><summary>Learn more</summary><p>${esc(part.learn)}</p></details></div>`;
    const m = modal({ title: part.name, body, wide: true, actions: [
      { label: 'Close', kind: 'ghost' },
      { label: part.slot === 'sensors' && inst ? 'Remove from project' : inst ? 'Already installed' : cp ? 'Replace in current project' : p && part.categories.includes(p.category) ? 'Add to current project' : 'Start new project with part', kind: 'primary',
        onClick: close => { if (inst && part.slot !== 'sensors') return close(); applyToProject(part); close(); } },
    ] });
    m.el.addEventListener('toggle', e => { if (e.target.open) store.markLearned(part.id); }, true);
  }

  function openCompare() {
    const ps = st.cmp.map(getPart).filter(Boolean); if (ps.length < 2) return;
    const keys = [...new Set(ps.flatMap(p => Object.keys(p.specs)))];
    const row = (l, f, raw) => { const cells = ps.map(f), d = new Set(cells.map(c => String(c))).size > 1; return `<tr class="${d ? 'diff' : ''}"><th scope="row">${esc(l)}</th>${cells.map(c => `<td>${raw ? c : esc(c)}</td>`).join('')}</tr>`; };
    modal({ title: `Compare ${slotLabel(ps[0].slot, st.cat)}`, wide: true, body: `<div class="v-catalog cmp-scroll"><table class="tbl"><thead><tr><th scope="col"></th>${ps.map(p => `<th scope="col" style="color:var(--ink)">${esc(p.name)}</th>`).join('')}</tr></thead><tbody>
      ${row('Price', p => '$' + p.price)}${row('Mass', p => fmt.g(p.massG))}${row('Installed', p => (installed(p) ? 'Yes' : 'No'))}
      ${keys.map(k => row(label(k), p => (p.specs[k] === undefined ? '-' : typeof p.specs[k] === 'boolean' ? (p.specs[k] ? 'Yes' : 'No') : p.specs[k] + (SPEC[k]?.[1] ? ' ' + SPEC[k][1] : '')))).join('')}
      </tbody></table><p class="muted">Highlighted rows differ between parts.</p></div>` });
  }

  top.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset;
    if (d.cat) { st.cat = d.cat; st.slot = 'all'; st.cmp = []; drawChips(); drawGrid(); }
    else if (d.slot) { st.slot = d.slot; drawChips(); drawGrid(); }
    else if (d.open) openPart(d.open);
    else if (d.cmp) {
      const part = getPart(d.cmp);
      if (st.cmp.includes(d.cmp)) st.cmp = st.cmp.filter(x => x !== d.cmp);
      else {
        if (st.cmp.length && getPart(st.cmp[0]).slot !== part.slot) { st.cmp = []; toast('Compare works within one slot, so the list was restarted.'); }
        if (st.cmp.length >= 3) return toast('You can compare up to 3 parts.', 'warn');
        st.cmp.push(d.cmp);
      }
      drawGrid();
    }
    else if (d.compare !== undefined) openCompare();
    else if (d.clear !== undefined) { st.cmp = []; drawGrid(); }
    else if (d.reset !== undefined) { st.q = ''; st.slot = 'all'; $('[data-q]', top).value = ''; drawChips(); drawGrid(); }
  });
  $('[data-q]', top).addEventListener('input', e => { st.q = e.target.value; drawGrid(); });
  $('[data-sort]', top).addEventListener('change', e => { st.sort = e.target.value; drawGrid(); });

  drawChips(); drawGrid();
  return store.on(() => drawGrid());
}
