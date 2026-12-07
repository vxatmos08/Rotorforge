import { esc, css, icon, fmt, toast } from '../ui.js';
import { newProjectModal } from './library.js';
import { TEMPLATES, getPart } from '../data/parts.js';
import { aircraft, thumbCss } from '../thumb.js';
import { labMatch } from '../labmatch.js';

const partCount = p => Object.entries(p.parts || {}).reduce((n, [k, v]) => n + (k === 'sensors' ? (v || []).length : v ? 1 : 0), 0);
const partIds = p => new Set(Object.values(p.parts || {}).flat().filter(Boolean));
const LEVEL = { beginner: 'Beginner', maker: 'Some experience' };
const CATEGORY = { drone: 'Drone', atv: 'ATV', utv: 'UTV' };
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

// What each build number means, in plain words. Bands are rules of thumb, not guarantees.
const meaning = {
  weight: g => g < 250 ? 'Under 250 g: lighter rules apply in many countries. Check yours.' : 'Over 250 g: many countries require registration. Check local rules.',
  twr: r => r < 2 ? 'Too little power to fly safely. Aim for at least 2:1.' : r < 4 ? 'Enough power for smooth, steady flying.' : r < 8 ? 'Plenty of power for fast, acrobatic flying.' : 'Very powerful. Go gently on the throttle.',
  hover: m => m < 3 ? 'Short flights, normal for racing quads.' : m < 8 ? 'Typical for FPV quads. Real flying uses more.' : m < 20 ? 'Long flights for a multirotor.' : 'Very long endurance for a multirotor.',
  range: () => 'At steady speed on flat ground. Hills and loads cut this.',
  speed: () => 'On flat ground, with no load.',
  cost: () => 'Parts only, approximate prices.',
};

// Lower-case a sentence's first word for use mid-sentence, but keep acronyms (ESC, GPS) and proper nouns later on.
const lowerFirst = t => /^[A-Z]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1);

export async function render(root, ctx) {
  const { store } = ctx;
  const [calc, compat] = await Promise.all([import('../sim/calc.js').catch(() => null), import('../compat.js').catch(() => null)]);
  css('dashboard', thumbCss + `
.v-dash{display:grid;gap:32px}
.v-dash h2{margin:0}
.v-dash .hero{display:grid;grid-template-columns:auto minmax(0,1fr);gap:clamp(16px,3vw,32px);align-items:start;padding:clamp(20px,3.5vw,32px)}
.v-dash .hero-pic{display:grid;place-items:center;width:clamp(96px,14vw,168px);aspect-ratio:1;border-radius:var(--r);background:var(--blue-50)}
.v-dash .hero-pic .thumb{width:86%;height:auto}
.v-dash .hero-empty{padding:clamp(8px,2vw,16px) 0 0}
.v-dash .hero h1{margin:0 0 6px;overflow-wrap:anywhere}
.v-dash .meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:0 0 4px;color:var(--muted);font-size:.875rem}
.v-dash .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:18px 24px;margin:20px 0 6px;padding:18px 0 0;border-top:1px solid var(--line)}
.v-dash .stat-m{font-size:.875rem;color:var(--muted);line-height:1.4;margin-top:4px}
.v-dash .est{font-size:.8rem;color:var(--muted);margin:10px 0 0}
.v-dash .notice{margin-top:16px}
.v-dash .notice b{display:block}
.v-dash .acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}
.v-dash .sec-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:12px}
.v-dash .sec-head p{margin:0;color:var(--muted);font-size:.875rem}
.v-dash .prog{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
.v-dash .prog a{display:flex;align-items:center;gap:10px;min-height:56px;padding:10px 12px;border-radius:var(--r-sm);border:1px solid var(--line);background:var(--card);color:var(--ink);text-decoration:none;font:500 .875rem var(--font-b);transition:border-color .15s,background .15s}
.v-dash .prog a:hover{border-color:var(--blue)}
.v-dash .prog .dot{display:grid;place-items:center;flex:none;width:28px;height:28px;border-radius:50%;background:var(--bg);color:var(--muted);border:1px solid var(--line)}
.v-dash .prog .done .dot{background:var(--ok-bg);border-color:transparent;color:var(--ok)}
.v-dash .prog .next a{border-color:var(--blue);background:var(--blue-50);font-weight:600}
.v-dash .prog .next .dot{background:var(--blue);border-color:transparent;color:#fff}
.v-dash .prog small{display:block;font-weight:500;color:var(--muted);font-size:.8rem}
.v-dash .prog-count{display:none;color:var(--muted);font-size:.875rem;margin:0 0 8px}
.v-dash .lab{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px 24px;align-items:center}
.v-dash .lab p{margin:6px 0 0;color:var(--muted);max-width:60ch}
.v-dash .lab .acts{margin:0}
.v-dash .lab .lab-miss{display:flex;gap:8px;align-items:flex-start;font-size:.875rem}
.v-dash .lab .lab-miss .ic{flex:none;margin-top:2px}
.v-dash .tpls{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:14px}
.v-dash .tpl{position:relative;display:grid;grid-template-columns:72px minmax(0,1fr);grid-template-rows:auto auto 1fr;gap:4px 14px;padding:16px;border:1px solid var(--line);border-radius:var(--r);background:var(--card);transition:border-color .15s,box-shadow .15s}
.v-dash .tpl:hover{border-color:var(--blue);box-shadow:var(--sh)}
.v-dash .tpl:focus-within{border-color:var(--blue)}
.v-dash .tpl .thumb{grid-row:span 3;width:72px;height:72px;padding:6px;border-radius:var(--r-sm);background:var(--blue-50)}
.v-dash .tpl h2,.v-dash .tpl h3,.v-dash .tpl h4{margin:0;font-size:1.05rem}
.v-dash .tpl p{margin:0;color:var(--muted);font-size:.875rem;line-height:1.45}
.v-dash .tpl .row{display:flex;flex-wrap:wrap;align-items:center;align-self:end;gap:6px;margin-top:6px}
.v-dash .tpl .use{margin-left:auto}
.v-dash .tpl .use::after{content:"";position:absolute;inset:0;border-radius:inherit}
.v-dash .more{margin-top:14px}
.v-dash .more>summary{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 4px;color:var(--link);font-weight:600;cursor:pointer;list-style:none}
.v-dash .more>summary::-webkit-details-marker{display:none}
.v-dash .more>summary .ic{transition:transform .15s}
.v-dash .more[open]>summary .ic{transform:rotate(90deg)}
.v-dash .more h3{margin:18px 0 10px;font-size:1.05rem;color:var(--muted)}
.v-dash .hero .tpls{margin-top:20px}
.v-dash .rec{display:grid;gap:8px;list-style:none;margin:0;padding:0}
.v-dash .rec button{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:12px;align-items:center;width:100%;min-height:56px;padding:8px 14px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--card);color:var(--ink);font:inherit;text-align:left;cursor:pointer;transition:border-color .15s}
.v-dash .rec button:hover{border-color:var(--blue)}
.v-dash .rec .thumb{width:40px;height:40px}
.v-dash .rec b{display:block;overflow-wrap:anywhere}
.v-dash .rec small{color:var(--muted);font-size:.8rem}
.v-dash .safe{padding:0}
.v-dash .safe>summary{display:flex;align-items:center;gap:12px;min-height:56px;padding:12px 20px;cursor:pointer;list-style:none;font:700 1.05rem var(--font-h)}
.v-dash .safe>summary::-webkit-details-marker{display:none}
.v-dash .safe>summary .ic:first-child{color:var(--blue)}
.v-dash .safe>summary .chev{margin-left:auto;transition:transform .15s}
.v-dash .safe[open]>summary .chev{transform:rotate(90deg)}
.v-dash .safe .body{padding:0 20px 18px 56px;color:var(--muted);font-size:.875rem}
.v-dash .safe ul{margin:0 0 10px;padding-left:1.1em}
.v-dash .safe li{margin-bottom:4px}
@media (max-width:900px){.v-dash .prog{grid-template-columns:repeat(auto-fill,minmax(190px,1fr))}.v-dash .lab{grid-template-columns:1fr}}
@media (max-width:640px){
  .v-dash{gap:24px}
  .v-dash .hero{grid-template-columns:72px minmax(0,1fr);gap:14px}
  .v-dash .hero-pic{width:72px}
  .v-dash .hero>div:last-child{display:contents}
  .v-dash .hero>div:last-child>:not(h1){grid-column:1/-1}
  .v-dash .hero h1{align-self:center;margin:0}
  .v-dash .prog li:not(.next){display:none}
  .v-dash .prog-count{display:block}
  .v-dash .safe .body{padding-left:20px}
  .v-dash .sec-head{flex-direction:column;align-items:flex-start;gap:4px}
  .v-dash .stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
}
@media (prefers-reduced-motion:reduce){.v-dash *{transition:none!important}}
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

  // Template names stay unique, so repeated clicks never make two identical projects.
  function uniqueName(base) {
    const names = new Set(store.get().projects.map(x => x.name));
    if (!names.has(base)) return base;
    let i = 2; while (names.has(`${base} (${i})`)) i++;
    return `${base} (${i})`;
  }

  function newFrom(t) {
    const prev = store.get().currentId;
    const p = store.createProject({ name: uniqueName(t.name), category: t.category, parts: structuredClone(t.parts), payloadG: t.payloadG || 0, template: t.id });
    toast(`Created “${p.name}”`, 'ok', { label: 'Undo', onClick: () => { store.deleteProject(p.id); if (prev) store.setCurrent(prev); ctx.go('dashboard'); } });
    ctx.go('build');
  }

  const fitBadge = (sc, errs, warns) => sc == null ? ''
    : errs ? `<span class="badge badge-err">${plural(errs, 'problem')}</span>`
    : warns ? `<span class="badge badge-warn">${plural(warns, 'thing')} to check</span>`
    : '<span class="badge badge-ok">All parts fit</span>';

  const tplCard = (t, h = 'h3') => `<article class="tpl">${aircraft(t, { size: 72 })}
    <${h}>${esc(t.name)}</${h}><p>${esc(t.blurb)}</p>
    <div class="row"><span class="badge badge-level">${esc(LEVEL[t.level] || t.level)}</span>${t.category !== 'drone' ? `<span class="badge badge-level">${esc(CATEGORY[t.category] || t.category)}</span>` : ''}
    <button type="button" class="btn btn-sm use" data-tpl="${esc(t.id)}" aria-label="Use this build: ${esc(t.name)}">Use this build</button></div></article>`;

  function templates(withRecommended) {
    const rec = TEMPLATES.filter(t => t.recommended).sort((a, b) => (a.id === 'tpl-whoop' ? -1 : b.id === 'tpl-whoop' ? 1 : 0));
    const rest = TEMPLATES.filter(t => !t.recommended);
    const drones = rest.filter(t => t.category === 'drone'), groundV = rest.filter(t => t.category !== 'drone');
    return `${withRecommended ? `<div class="tpls">${rec.map(t => tplCard(t)).join('')}</div>` : ''}
      <details class="more"><summary>${icon('arrow', 16)}More starter builds (${rest.length})</summary>
        ${drones.length ? `<h3>Drones</h3><div class="tpls">${drones.map(t => tplCard(t, 'h4')).join('')}</div>` : ''}
        ${groundV.length ? `<h3>Ground vehicles</h3><div class="tpls">${groundV.map(t => tplCard(t, 'h4')).join('')}</div>` : ''}
      </details>`;
  }

  function steps(p, stats, errs) {
    const ids = partIds(p), learned = store.get().learned || [];
    return [
      { key: 'parts', label: 'Parts chosen', hint: 'Every required part picked', done: !!stats?.complete, go: 'build', icon: 'cube' },
      { key: 'fit', label: 'Parts fit together', hint: 'No compatibility problems', done: !!stats?.complete && errs === 0, go: 'build', icon: 'shield' },
      { key: 'sim', label: 'Simulated', hint: 'Tried in wind, low battery and more', done: !!p.simRuns?.length, go: 'simulate', icon: 'wind' },
      { key: 'learn', label: 'Read up on it', hint: 'Opened a guide or a part explainer', done: learned.some(id => ids.has(id) || !getPart(id)), go: 'learn', icon: 'book' },
      { key: 'export', label: 'Exported', hint: 'Saved for Blender, Fusion or printing', done: !!p.exportedAt, go: 'export', icon: 'download' },
    ];
  }

  function nextAction(next, issues, stats) {
    if (!next) return { label: 'Run another simulation', go: 'simulate', icon: 'play' };
    if (next.key === 'parts') return { label: stats?.missing?.length ? `Add the ${lowerFirst(stats.missing[0])}` : 'Add parts', go: 'build', icon: 'plus' };
    if (next.key === 'fit') { const top = issues.find(i => i.level === 'error'); return { label: top ? `Fix: ${top.title}` : 'Check the parts', go: 'build', icon: 'shield' }; }
    if (next.key === 'sim') return { label: 'Run a simulation', go: 'simulate', icon: 'play' };
    if (next.key === 'learn') return { label: 'Learn how your parts work', go: 'learn', icon: 'book' };
    return { label: 'Export your design', go: 'export', icon: 'download' };
  }

  function statCells(p, stats) {
    if (!stats || !p) return [];
    const est = '<span class="sr-only"> (estimate)</span>';
    if (p.category === 'drone') return [
      ['Weight', fmt.g(stats.massG), meaning.weight(stats.massG)],
      [`Thrust-to-weight${est}`, stats.twr ? '~' + fmt.n(stats.twr, 1) + ':1' : '—', stats.twr ? meaning.twr(stats.twr) : 'Needs motors, props and a battery.'],
      [`Hover time${est}`, stats.flightMin ? '~' + fmt.min(stats.flightMin) : '—', stats.flightMin ? meaning.hover(stats.flightMin) : 'Needs a battery and motors.'],
      [`Cost${est}`, '~' + fmt.usd(stats.priceUsd), meaning.cost()],
    ];
    return [
      ['Weight', fmt.g(stats.massG), 'Vehicle without rider or cargo.'],
      [`Range${est}`, stats.rangeKm ? '~' + fmt.n(stats.rangeKm, 1) + ' km' : '—', meaning.range()],
      [`Top speed${est}`, stats.topSpeedKmh ? '~' + Math.round(stats.topSpeedKmh) + ' km/h' : '—', meaning.speed()],
      [`Cost${est}`, '~' + fmt.usd(stats.priceUsd), meaning.cost()],
    ];
  }

  function notice(stats, issues, errs, warns) {
    if (stats && !stats.complete) return `<div class="notice notice-warn">${icon('alert')}<span><b>Still missing: ${esc((stats.missing || []).join(', ') || 'parts')}</b>Add them in the builder to see full numbers.</span></div>`;
    const top = issues.find(i => i.level === 'error') || issues.find(i => i.level === 'warn');
    if (top) {
      const more = errs + warns - 1;
      return `<div class="notice notice-warn">${icon('alert')}<span><b>${esc(top.title)}</b>${esc(top.detail)}${top.fix ? ' ' + esc(top.fix) : ''}${more > 0 ? ` <span class="muted">(${plural(more, 'more item')} in the builder.)</span>` : ''}</span></div>`;
    }
    return '';
  }

  function heroFor(p) {
    const { stats, issues, sc } = analyze(p);
    const errs = issues.filter(i => i.level === 'error').length, warns = issues.filter(i => i.level === 'warn').length;
    const list = steps(p, stats, errs), next = list.find(s => !s.done), act = nextAction(next, issues, stats);
    const cells = statCells(p, stats);
    const doneCount = list.filter(s => s.done).length;
    return `
<section class="card hero" aria-labelledby="dh">
  <div class="hero-pic">${aircraft(p, { size: 150 })}</div>
  <div>
    <h1 id="dh">${esc(p.name)}</h1>
    <p class="meta"><span>${esc(CATEGORY[p.category] || p.category)}</span><span aria-hidden="true">·</span><span>${plural(partCount(p), 'part')}</span>${fitBadge(sc, errs, warns)}</p>
    ${cells.length ? `<div class="stats">${cells.map(([l, v, m]) => `<div class="stat"><span class="stat-v">${esc(v)}</span><span class="stat-l">${l}</span><span class="stat-m">${esc(m)}</span></div>`).join('')}</div>
    <p class="est">“~” marks estimates from catalogue specs and a simple model. <a href="#learn">How we calculate</a></p>` : ''}
    ${notice(stats, issues, errs, warns)}
    <div class="acts">
      <button type="button" class="btn btn-primary" data-go="${act.go}">${icon(act.icon, 18)}${esc(act.label)}</button>
      ${act.go !== 'build' ? `<button type="button" class="btn" data-go="build">${icon('cube', 18)}Open in builder</button>` : ''}
      <button type="button" class="btn btn-ghost" data-dup>${icon('copy', 18)}Duplicate</button>
      <button type="button" class="btn btn-ghost" data-new>${icon('plus', 18)}New project</button>
    </div>
  </div>
</section>

<section aria-labelledby="ph">
  <div class="sec-head"><h2 id="ph">Your build so far</h2><p>Suggested order. Do these in any order you like.</p></div>
  <p class="prog-count">${doneCount === list.length ? 'All 5 done. Nice work.' : `${doneCount} of 5 done. Next:`}</p>
  <ol class="prog">${list.map(s => `<li class="${s.done ? 'done' : ''}${s === next ? ' next' : ''}"><a href="#${s.go}"${s === next ? ' aria-current="step"' : ''}><span class="dot">${icon(s.done ? 'check' : s.icon, 16)}</span><span>${s.label}<small>${s.done ? 'Done' : s === next ? 'Next: ' + lowerFirst(s.hint) : s.hint}</small></span>${s.done ? '<span class="sr-only">(done)</span>' : ''}</a></li>`).join('')}</ol>
</section>`;
  }

  function emptyHero() {
    const rec = TEMPLATES.filter(t => t.recommended).sort((a, b) => (a.id === 'tpl-whoop' ? -1 : b.id === 'tpl-whoop' ? 1 : 0));
    return `
<section class="hero hero-empty" aria-labelledby="dh">
  <div class="hero-pic">${aircraft({ category: 'drone', parts: { frame: 'frame-fs5', prop: 'prop-5x3' } }, { size: 150, ghost: true })}</div>
  <div>
    <h1 id="dh">Design your first drone</h1>
    <p class="muted" style="max-width:60ch">Pick a starter build to see its weight, power and flight time straight away. Every part is real and swappable. You can also begin from a blank project.</p>
    <div class="tpls">${rec.map(t => tplCard(t, 'h2')).join('')}</div>
    <div class="acts"><button type="button" class="btn" data-new>${icon('plus', 18)}Start a blank project</button><button type="button" class="btn btn-ghost" data-go="catalog">${icon('grid', 18)}Browse parts</button></div>
  </div>
</section>`;
  }

  function recentRows(list) {
    return list.map(x => {
      const { stats, issues, sc } = analyze(x);
      const errs = issues.filter(i => i.level === 'error').length, warns = issues.filter(i => i.level === 'warn').length;
      const key = x.category === 'drone' ? (stats?.flightMin ? `~${fmt.min(stats.flightMin)} hover` : '') : (stats?.rangeKm ? `~${fmt.n(stats.rangeKm, 1)} km range` : '');
      return `<li><button type="button" data-open="${esc(x.id)}">${aircraft(x, { size: 40 })}<span><b>${esc(x.name)}</b><small>${esc(CATEGORY[x.category] || x.category)}${key ? ' · ' + esc(key) : ''} · edited ${esc(fmt.date(x.updatedAt))}</small></span>${fitBadge(sc, errs, warns)}</button></li>`;
    }).join('');
  }

  function draw() {
    const s = store.get(), p = store.project();
    const recent = s.projects.filter(x => x.id !== p?.id).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4);
    const flownSafe = !!p?.simRuns?.length && !p.exportedAt;

    const labFit = labMatch(p);
    el.innerHTML = `
${p ? heroFor(p) : emptyHero()}

<section class="card lab" aria-labelledby="lh">
  <div><h2 id="lh">Then put it together in the Flight lab</h2>
  <p>Build is where you design. The Flight lab is where you assemble that design on a 3D workbench: fit each part, wire it, bench-test it, then fly it. Every step explains why.</p>
  ${p && !labFit.ok ? `<p class="lab-miss">${icon('info', 16)}<span>${esc(labFit.reason)}</span></p>` : ''}</div>
  <div class="acts">${p && labFit.ok
    ? `<button type="button" class="btn" data-lab>${icon('rotor', 18)}Assemble ${esc(p.name.length > 24 ? 'this build' : p.name)}</button>`
    : `<button type="button" class="btn" data-go="workshop">${icon('rotor', 18)}Open the Flight lab</button>`}<button type="button" class="btn btn-ghost" data-go="learn">${icon('book', 18)}Read the guides</button></div>
</section>

<section aria-labelledby="th">
  <div class="sec-head"><h2 id="th">Starter builds</h2><p>Proven combinations of real parts. Swap anything later.</p></div>
  ${templates(!!p)}
</section>

${recent.length ? `<section aria-labelledby="rh"><div class="sec-head"><h2 id="rh">Other projects</h2><button type="button" class="btn btn-ghost btn-sm" data-go="library">All projects ${icon('arrow', 16)}</button></div>
<ul class="rec">${recentRows(recent)}</ul></section>` : ''}

<details class="card safe"${flownSafe ? ' open' : ''}>
  <summary>${icon('shield', 22)}Before you fly a real build${icon('arrow', 18).replace('class="ic"', 'class="ic chev"')}</summary>
  <div class="body">
    <ul><li>Learn and follow your local drone and vehicle laws, and register where required.</li><li>Keep it in sight, away from people, roads and crowds.</li><li>Check for no-fly zones, airports and restricted areas first.</li><li>Test in a wide open space, with a charged battery and checked props.</li><li>Simulations here are estimates. Real builds can behave differently.</li></ul>
    <a href="#learn">Safety guides in Learn</a>
  </div>
</details>`;
  }

  const onClick = e => {
    const b = e.target.closest('[data-new],[data-go],[data-tpl],[data-open],[data-dup],[data-lab]');
    if (!b) return;
    if (b.dataset.go) ctx.go(b.dataset.go);
    else if (b.hasAttribute('data-lab') && store.get().currentId) { store.sendToLab(store.get().currentId); ctx.go('workshop'); }
    else if ('new' in b.dataset) newProjectModal(ctx);
    else if ('dup' in b.dataset) { const c = store.duplicateProject(store.get().currentId); if (c) toast(`Duplicated as “${c.name}”`, 'ok'); }
    else if (b.dataset.tpl) { const t = TEMPLATES.find(x => x.id === b.dataset.tpl); if (t) newFrom(t); }
    else if (b.dataset.open) { store.setCurrent(b.dataset.open); ctx.go('build'); }
  };
  el.addEventListener('click', onClick);
  draw();
  const off = store.on(() => { if (el.isConnected && !document.querySelector('dialog.modal[open]')) draw(); });
  return () => off();
}
