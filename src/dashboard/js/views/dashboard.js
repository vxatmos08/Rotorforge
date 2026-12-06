import { esc, css, icon, fmt } from '../ui.js';
import { newProjectModal } from './library.js';
import { TEMPLATES } from '../data/parts.js';

const STEPS = [
  ['Discover', 'catalog', 'grid'], ['Build', 'build', 'cube'], ['Check', 'build', 'shield'], ['Simulate', 'simulate', 'wind'],
  ['Learn', 'learn', 'book'], ['Refine', 'build', 'swap'], ['Export', 'export', 'download'],
];

const partCount = p => Object.entries(p.parts || {}).reduce((n, [k, v]) => n + (k === 'sensors' ? (v || []).length : v ? 1 : 0), 0);

export async function render(root, ctx) {
  const { store } = ctx;
  const [calc, compat] = await Promise.all([import('../sim/calc.js').catch(() => null), import('../compat.js').catch(() => null)]);
  css('dashboard', `
.v-dash .hero{position:relative;overflow:hidden;border-radius:calc(var(--r) + 6px);padding:clamp(22px,4vw,40px);background:var(--grad);border:1px solid var(--line);margin-bottom:24px}
.v-dash .hero::after{content:"";position:absolute;right:-60px;top:-60px;width:260px;height:260px;border-radius:50%;background:radial-gradient(circle,rgba(31,94,255,.22),transparent 70%);pointer-events:none}
.v-dash .hero h1{margin-bottom:8px}
.v-dash .hero h1 span{background:linear-gradient(90deg,var(--blue),#6c4cff);-webkit-background-clip:text;background-clip:text;color:transparent}
.v-dash .hero p{color:var(--muted);max-width:56ch;margin-bottom:18px}
.v-dash .acts{display:flex;flex-wrap:wrap;gap:10px}
.v-dash .flow{list-style:none;margin:0 0 24px;padding:0;display:grid;grid-template-columns:repeat(7,1fr);gap:8px}
.v-dash .flow a{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px 6px;min-height:44px;border-radius:var(--r);border:1px solid var(--line);background:var(--card);color:var(--ink);text-decoration:none;font:600 .82rem var(--font-b);text-align:center;transition:transform .15s,border-color .15s}
.v-dash .flow a:hover{transform:translateY(-2px);border-color:var(--blue)}
.v-dash .flow .n{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:var(--blue-50);color:var(--blue)}
.v-dash .flow .done .n{background:var(--ok);color:#fff}
.v-dash .flow .done{border-color:color-mix(in srgb,var(--ok) 40%,var(--line))}
.v-dash .cols{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:16px;margin-bottom:24px}
.v-dash h2.sec{margin:28px 0 14px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.v-dash .cur-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:16px}
.v-dash .cur-head h2{margin:0 0 6px}
.v-dash .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:16px;padding:16px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);margin-bottom:16px}
.v-dash .qa{display:grid;gap:10px}
.v-dash .qa .btn{justify-content:flex-start;width:100%}
.v-dash .tpl{display:flex;flex-direction:column;gap:8px}
.v-dash .tpl p{color:var(--muted);font-size:.88rem;margin:0;flex:1}
.v-dash .tpl .row{display:flex;gap:6px;flex-wrap:wrap}
.v-dash .rec{display:flex;flex-direction:column;gap:8px;list-style:none;margin:0;padding:0}
.v-dash .rec a{display:flex;justify-content:space-between;gap:12px;align-items:center;min-height:44px;padding:8px 14px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--card);color:var(--ink);text-decoration:none;font-weight:500;cursor:pointer;width:100%;text-align:left;font-family:inherit;font-size:.95rem}
.v-dash .rec a:hover{border-color:var(--blue)}
.v-dash .safe{display:flex;gap:16px;align-items:flex-start}
.v-dash .safe ul{margin:8px 0 0;padding-left:1.1em;color:var(--muted);font-size:.9rem}
.v-dash .safe li{margin-bottom:4px}
@media (max-width:900px){.v-dash .cols{grid-template-columns:1fr}.v-dash .flow{grid-template-columns:repeat(4,1fr)}}
@media (max-width:480px){.v-dash .flow{grid-template-columns:repeat(2,1fr)}}
`);
  root.innerHTML = '<div class="v-dash"></div>';
  const el = root.firstElementChild;

  function analyze(p) {
    let stats = null, issues = [], sc = null;
    if (!p) return { stats, issues, sc };
    try { stats = calc?.computeStats(p) || null; } catch {}
    try { issues = compat?.checkCompat(p) || []; sc = partCount(p) ? compat.score(issues) : null; } catch {}
    return { stats, issues, sc };
  }

  function newFrom(t) {
    store.createProject(t ? { name: t.name, category: t.category, parts: structuredClone(t.parts), payloadG: t.payloadG || 0, template: t.id } : {});
    ctx.go('build');
  }

  function draw() {
    const s = store.get(), p = store.project(), u = s.user;
    const { stats, issues, sc } = analyze(p);
    const hr = new Date().getHours();
    const greet = hr < 5 ? 'Still up' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    const n = p ? partCount(p) : 0;
    const done = [n > 0, n > 0, sc != null && !issues.some(i => i.level === 'error') && !!stats?.complete, !!p?.simRuns?.length, s.learned.length > 0, !!p && (p.simRuns.length > 1 || !!p.code), false];
    const errs = issues.filter(i => i.level === 'error').length, warns = issues.filter(i => i.level === 'warn').length;
    const scBadge = sc == null ? '' : `<span class="badge ${sc >= 80 ? 'badge-ok' : sc >= 50 ? 'badge-warn' : 'badge-err'}">Compat ${sc}/100</span>`;
    const statCells = !stats || !p ? [] : p.category === 'drone'
      ? [['Weight', fmt.g(stats.massG)], ['Thrust-to-weight', stats.twr ? fmt.n(stats.twr, 1) + ':1' : '—'], ['Hover time', stats.flightMin ? fmt.min(stats.flightMin) : '—'], ['Est. cost', '$' + Math.round(stats.priceUsd || 0)]]
      : [['Weight', fmt.g(stats.massG)], ['Range', stats.rangeKm ? fmt.n(stats.rangeKm, 1) + ' km' : '—'], ['Top speed', stats.topSpeedKmh ? Math.round(stats.topSpeedKmh) + ' km/h' : '—'], ['Est. cost', '$' + Math.round(stats.priceUsd || 0)]];
    const recent = s.projects.filter(x => x.id !== p?.id).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4);

    el.innerHTML = `
<section class="hero" aria-labelledby="dh">
  <h1 id="dh">${greet}${u ? ', <span>' + esc(u.name.split(' ')[0]) + '</span>' : ''}</h1>
  <p>${p ? 'Pick up where you left off, or start something new. Every step below is optional and in any order.' : 'Design, check and simulate a drone or ground vehicle in minutes. Start from a template or build from scratch.'}</p>
  <div class="acts"><button class="btn btn-primary" data-new>${icon('plus', 18)}New project</button>${p ? `<button class="btn" data-go="build">${icon('cube', 18)}Continue building</button>` : `<button class="btn" data-go="catalog">${icon('grid', 18)}Browse parts</button>`}</div>
</section>

<h2 class="sr-only">Workflow</h2>
<ol class="flow" aria-label="Workflow progress">${STEPS.map(([l, r, ic], i) => `<li><a href="#${r}" class="${done[i] ? 'done' : ''}"><span class="n">${done[i] ? icon('check', 16) : icon(ic, 16)}</span><span>${i + 1}. ${l}</span>${done[i] ? '<span class="sr-only">(done)</span>' : ''}</a></li>`).join('')}</ol>

<div class="cols">
  <section class="card" aria-labelledby="cp">
    ${p ? `<div class="cur-head"><div><h2 id="cp">${esc(p.name)}</h2><span class="badge">${esc(p.category)}</span> ${scBadge} <span class="muted">${n} parts</span></div>
      <button class="btn btn-sm" data-go="build">Open in builder ${icon('arrow', 16)}</button></div>
      ${statCells.length ? `<div class="stats">${statCells.map(([l, v]) => `<div class="stat"><span class="stat-v">${esc(v)}</span><span class="stat-l">${l}</span></div>`).join('')}</div>` : ''}
      ${stats && !stats.complete ? `<div class="notice notice-warn">${icon('alert')}<span>Still missing: ${esc((stats.missing || []).join(', ') || 'parts')}. Add them in the builder to see full numbers.</span></div>`
        : errs || warns ? `<div class="notice notice-warn">${icon('alert')}<span>${errs} problem${errs === 1 ? '' : 's'} and ${warns} warning${warns === 1 ? '' : 's'} found. Open the builder to see how to fix them.</span></div>`
        : sc != null ? `<div class="notice">${icon('check')}<span>No compatibility problems found. Try a simulation next.</span></div>` : ''}`
      : `<h2 id="cp">No project yet</h2><p class="muted">Create your first project to see weight, thrust and flight-time estimates here.</p><button class="btn btn-primary" data-new>${icon('plus', 18)}Create a project</button>`}
  </section>
  <section class="card" aria-labelledby="qa"><h2 id="qa">Quick actions</h2><div class="qa">
    <button class="btn" data-new>${icon('plus', 18)}New project</button>
    <button class="btn" data-go="catalog">${icon('grid', 18)}Browse parts</button>
    <button class="btn" data-go="simulate">${icon('play', 18)}Run a simulation</button>
    <button class="btn" data-go="export">${icon('download', 18)}Export</button>
  </div></section>
</div>

<h2 class="sec">Start from a template</h2>
<div class="grid-auto">${TEMPLATES.map(t => `<article class="card tpl"><div><span class="badge">${esc(t.category)}</span> <span class="badge ${t.level === 'beginner' ? 'badge-ok' : 'badge-warn'}">${esc(t.level)}</span></div><h3 style="margin:0">${esc(t.name)}</h3><p>${esc(t.blurb)}</p><div class="row"><button class="btn btn-sm btn-primary" data-tpl="${esc(t.id)}">Use template</button></div></article>`).join('')}</div>

${recent.length ? `<h2 class="sec">Recent projects <button class="btn btn-ghost btn-sm" data-go="library">All projects</button></h2>
<ul class="rec">${recent.map(x => `<li><a role="button" tabindex="0" data-open="${esc(x.id)}"><span><b>${esc(x.name)}</b> <span class="badge">${esc(x.category)}</span></span><span class="muted">${fmt.date(x.updatedAt)}</span></a></li>`).join('')}</ul>` : ''}

<section class="card safe" style="margin-top:28px" aria-labelledby="fs"><span style="color:var(--blue)">${icon('shield', 32)}</span><div><h2 id="fs" style="margin-bottom:0">Fly safe</h2>
<p class="muted" style="margin:4px 0 0">Designing is the easy part. Before any real-world test:</p>
<ul><li>Learn and follow your local drone and vehicle laws; register your aircraft where required.</li><li>Keep your drone in visual line of sight and away from people, roads and crowds.</li><li>Check for no-fly zones, airports and restricted areas first.</li><li>Test in a wide open space, with a charged battery and props checked.</li><li>Simulations here are estimates. Real builds can behave differently.</li></ul></div></section>`;
  }

  const onClick = e => {
    const b = e.target.closest('[data-new],[data-go],[data-tpl],[data-open]');
    if (!b) return;
    if (b.dataset.go) ctx.go(b.dataset.go);
    else if ('new' in b.dataset) newProjectModal(ctx);
    else if (b.dataset.tpl) newFrom(TEMPLATES.find(t => t.id === b.dataset.tpl));
    else if (b.dataset.open) { store.setCurrent(b.dataset.open); ctx.go('build'); }
  };
  const onKey = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-open]')) { e.preventDefault(); e.target.click(); } };
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKey);
  draw();
  const off = store.on(() => { if (el.isConnected && !document.querySelector('dialog.modal[open]')) draw(); });
  return () => off();
}
