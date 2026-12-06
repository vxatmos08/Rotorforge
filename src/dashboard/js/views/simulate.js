import { $, $$, esc, css, toast, icon, fmt } from '../ui.js';
import { SCENARIOS, simulate, DEFAULT_CONTROLLER, DEFAULT_GAINS } from '../sim/engine.js';
import { computeStats } from '../sim/calc.js';

const COL = { alt: '#1f5eff', speed: '#0f766e', tilt: '#c2410c', battery: '#12a150', throttle: '#7e3af2' };
const OUT = {
  stable: { cls: 'badge-ok', ic: 'check', label: 'Stable', say: 'Everything stayed under control.' },
  degraded: { cls: 'badge-warn', ic: 'alert', label: 'Degraded', say: 'It survived, but with thin margins or a cut-short mission.' },
  failed: { cls: 'badge-err', ic: 'x', label: 'Failed', say: 'The simulated vehicle did not complete this scenario.' },
};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

css('simulate', `
.v-simulate{display:grid;gap:18px;max-width:1180px;margin:0 auto;padding:20px}
.v-simulate .vs-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
.v-simulate .vs-card{text-align:left;cursor:pointer;display:grid;gap:6px;min-height:44px;padding:14px;border:2px solid var(--line);background:var(--card);border-radius:var(--r);color:var(--ink);font:inherit}
.v-simulate .vs-card[aria-checked=true]{border-color:var(--blue);background:var(--blue-50)}
.v-simulate .vs-card:focus-visible,.v-simulate .vs-code:focus-visible{outline:3px solid var(--blue);outline-offset:2px}
.v-simulate .vs-card b{display:flex;gap:8px;align-items:center;font-family:"Plus Jakarta Sans",sans-serif}
.v-simulate .vs-card span{font-size:.85rem;color:var(--muted)}
.v-simulate .vs-row{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.v-simulate .vs-sl{display:grid;gap:4px;margin-bottom:12px}
.v-simulate .vs-sl>span{display:flex;justify-content:space-between;font-weight:600;font-size:.9rem}
.v-simulate .vs-sl output{color:var(--blue);font-variant-numeric:tabular-nums}
.v-simulate input[type=range]{width:100%;min-height:44px;accent-color:var(--blue)}
.v-simulate .vs-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.v-simulate .vs-res-head{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.v-simulate .vs-figs{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.v-simulate .vs-charts{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.v-simulate .vs-chart{border:1px solid var(--line);border-radius:var(--r-sm);padding:10px;background:var(--card);min-width:0}
.v-simulate .vs-ch-h{display:flex;justify-content:space-between;font-size:.85rem;margin-bottom:4px}
.v-simulate .vs-ch-b{position:relative}
.v-simulate .vs-ch-b svg{display:block;width:100%;height:auto;touch-action:pan-y}
.v-simulate .vs-ch-b svg:focus-visible{outline:2px solid var(--blue)}
.v-simulate .vs-tip{position:absolute;top:4px;pointer-events:none;background:var(--navy);color:#fff;font-size:.75rem;padding:6px 8px;border-radius:8px;white-space:nowrap;z-index:2}
.v-simulate .vs-tip i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px}
.v-simulate .vs-ev{list-style:none;margin:0;padding:0;display:grid;gap:6px;max-height:260px;overflow:auto}
.v-simulate .vs-ev li{display:flex;gap:10px;align-items:baseline;font-size:.9rem}
.v-simulate .vs-ev time{font-variant-numeric:tabular-nums;color:var(--muted);min-width:56px}
.v-simulate .vs-ev .l-err{color:var(--err)}.v-simulate .vs-ev .l-warn{color:var(--warn)}.v-simulate .vs-ev .l-ok{color:var(--ok)}
.v-simulate .vs-edit{display:grid;grid-template-columns:44px 1fr;border:1px solid var(--line);border-radius:var(--r-sm);overflow:hidden;background:var(--card)}
.v-simulate .vs-gut,.v-simulate .vs-code{font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;padding:10px 8px;margin:0;height:380px;overflow:auto;tab-size:2;white-space:pre}
.v-simulate .vs-gut{background:var(--blue-50);color:var(--muted);text-align:right;overflow:hidden;user-select:none}
.v-simulate .vs-code{border:0;resize:vertical;background:transparent;color:var(--ink);width:100%;box-sizing:border-box}
.v-simulate .vs-err{color:var(--err);font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.85rem;white-space:pre-wrap}
.v-simulate canvas{width:100%;height:220px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--card);display:block}
.v-simulate .vs-rp{display:flex;gap:10px;align-items:center;margin-top:8px}
.v-simulate .vs-rp input{flex:1}
.v-simulate ul.vs-tips{margin:0;padding-left:20px;display:grid;gap:6px}
@media(max-width:760px){.v-simulate{padding:12px}.v-simulate .vs-row,.v-simulate .vs-charts{grid-template-columns:1fr}.v-simulate .vs-figs{grid-template-columns:1fr 1fr}}
`);

// ---------- worker-backed simulation with hard timeout ----------
const SIM_TIMEOUT_MS = 3000;
const TIMEOUT_MSG = 'Your controller took too long — check for infinite loops';
const TIMEOUT_MSG_BUILTIN = 'The simulation took too long on this device. Try a shorter run or fewer changes.';
const NO_WORKER_MSG = 'Custom controller code runs in a background worker, which this browser blocked. The built-in controller still works.';
let simWorker = null, simSeq = 0;
function getWorker() {
  if (simWorker) return simWorker;
  try { simWorker = new Worker(new URL('../sim/sim.worker.js', import.meta.url), { type: 'module' }); }
  catch { simWorker = null; }
  return simWorker;
}
function killWorker() { if (simWorker) { simWorker.terminate(); simWorker = null; } }
// Resolves with the simulate() result, or { timedOut: true } / { failed: msg }.
function runSim(project, opts) {
  const w = getWorker();
  // Never run untrusted controller code on the page's main thread: it could freeze the tab.
  if (!w) return Promise.resolve(opts.controllerSrc ? { failed: NO_WORKER_MSG } : { result: simulate(project, opts) });
  return new Promise(resolve => {
    const id = ++simSeq;
    let done = false;
    const finish = v => { if (done) return; done = true; clearTimeout(timer); w.removeEventListener('message', onMsg); w.removeEventListener('error', onErr); resolve(v); };
    const onMsg = e => { if (e.data && e.data.id === id) finish(e.data.error ? { failed: e.data.error } : { result: e.data.result }); };
    const onErr = () => { killWorker(); finish({ workerBroken: true }); };
    const timer = setTimeout(() => { killWorker(); finish({ timedOut: true }); }, SIM_TIMEOUT_MS);
    w.addEventListener('message', onMsg); w.addEventListener('error', onErr);
    try { w.postMessage({ id, project: JSON.parse(JSON.stringify(project)), opts }); }
    catch { killWorker(); finish({ workerBroken: true }); }
  });
}

// ---------- tiny SVG chart ----------
function niceTicks(lo, hi, n = 4) {
  if (!(hi > lo)) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, ticks = [];
  for (let v = a; v <= b + step / 2; v += step) ticks.push(+v.toFixed(8));
  return { a, b, ticks, step };
}
const near = (arr, v) => { let lo = 0, hi = arr.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; arr[m] < v ? lo = m : hi = m; } return Math.abs(arr[lo] - v) <= Math.abs(arr[hi] - v) ? lo : hi; };

function mkChart(host, { title, unit, lines }) {
  host.className = 'vs-chart';
  host.innerHTML = `<div class="vs-ch-h"><b>${esc(title)}</b><span class="muted">${esc(unit)}</span></div><div class="vs-ch-b"><svg tabindex="0" role="img"></svg><div class="vs-tip" hidden></div></div>`;
  const svg = $('svg', host), tip = $('.vs-tip', host), body = $('.vs-ch-b', host);
  const L = lines.filter(l => l.t.length > 1);
  const main = L[0];
  svg.setAttribute('aria-label', `${title} chart. ` + (main ? `Range ${Math.min(...main.y).toFixed(1)} to ${Math.max(...main.y).toFixed(1)} ${unit}. Use arrow keys to read values.` : 'No data'));
  let W = 0, H = 0, dom, tmax = 0, hov = null;
  const m = { l: 44, r: 10, t: 8, b: 24 };
  const X = t => m.l + t / (tmax || 1) * (W - m.l - m.r);
  const Y = v => H - m.b - (v - dom.a) / (dom.b - dom.a) * (H - m.t - m.b);
  function draw() {
    W = Math.max(240, body.clientWidth); H = Math.round(Math.min(220, Math.max(150, W * 0.42)));
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H);
    if (!main) { svg.innerHTML = ''; return; }
    let lo = Infinity, hi = -Infinity; tmax = 0;
    for (const l of L) { for (const v of l.y) { if (v < lo) lo = v; if (v > hi) hi = v; } tmax = Math.max(tmax, l.t[l.t.length - 1]); }
    dom = niceTicks(lo, hi);
    const tt = niceTicks(0, tmax, 5);
    let s = '';
    for (const v of dom.ticks) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" opacity=".12"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="currentColor" opacity=".7">${+v.toFixed(2)}</text>`;
    for (const v of tt.ticks) if (v <= tmax + 1e-6) s += `<text x="${X(v)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="currentColor" opacity=".7">${v}s</text>`;
    s += `<line x1="${m.l}" x2="${m.l}" y1="${m.t}" y2="${H - m.b}" stroke="currentColor" opacity=".35"/><line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="currentColor" opacity=".35"/>`;
    for (const l of [...L].reverse()) s += `<polyline fill="none" stroke="${l.color}" stroke-width="${l.dash ? 1.6 : 2.2}" ${l.dash ? 'stroke-dasharray="5 4"' : ''} stroke-linejoin="round" points="${l.t.map((t, i) => X(t).toFixed(1) + ',' + Y(l.y[i]).toFixed(1)).join(' ')}"/>`;
    if (hov != null) {
      const t = main.t[hov]; s += `<line x1="${X(t)}" x2="${X(t)}" y1="${m.t}" y2="${H - m.b}" stroke="currentColor" opacity=".5"/>`;
      for (const l of L) { const j = near(l.t, t); s += `<circle cx="${X(l.t[j])}" cy="${Y(l.y[j])}" r="4" fill="${l.color}" stroke="#fff" stroke-width="1.5"/>`; }
    }
    svg.innerHTML = s;
    if (hov != null) {
      const t = main.t[hov];
      tip.hidden = false;
      tip.innerHTML = `t = ${t.toFixed(1)} s<br>` + L.map(l => `<i style="background:${l.color}"></i>${esc(l.name)}: <b>${l.y[near(l.t, t)].toFixed(1)} ${esc(unit)}</b>`).join('<br>');
      tip.style[X(t) > W / 2 ? 'left' : 'right'] = X(t) > W / 2 ? m.l + 8 + 'px' : m.r + 8 + 'px';
      tip.style[X(t) > W / 2 ? 'right' : 'left'] = 'auto';
    } else tip.hidden = true;
  }
  const at = e => { const r = svg.getBoundingClientRect(); const t = ((e.clientX - r.left) / r.width * W - m.l) / (W - m.l - m.r) * tmax; hov = near(main.t, Math.max(0, Math.min(tmax, t))); draw(); };
  if (main) {
    svg.addEventListener('pointermove', at); svg.addEventListener('pointerdown', at);
    svg.addEventListener('pointerleave', () => { hov = null; draw(); });
    svg.addEventListener('blur', () => { hov = null; draw(); });
    svg.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault();
      hov = Math.max(0, Math.min(main.t.length - 1, (hov ?? 0) + (e.key === 'ArrowRight' ? 1 : -1))); draw();
    });
  }
  const ro = new ResizeObserver(() => draw()); ro.observe(body); draw();
  return () => ro.disconnect();
}

// ---------- view ----------
export function render(root, ctx) {
  const { store, go } = ctx;
  const disposers = [];
  let raf = 0;
  const S = { tab: 'scn', sid: null, pv: {}, res: null, meta: null, base: null, src: null, gains: { p: DEFAULT_GAINS.p, i: DEFAULT_GAINS.i, d: DEFAULT_GAINS.d }, err: null, lastSig: null };
  const sig = p => JSON.stringify([p?.id, p?.category, p?.parts, p?.payloadG]);

  function stopAll() { cancelAnimationFrame(raf); disposers.splice(0).forEach(f => f()); }

  function mount() {
    stopAll();
    const p = store.project();
    root.innerHTML = '';
    const top = document.createElement('div'); top.className = 'v-simulate'; root.appendChild(top);
    top.innerHTML = `<div class="notice notice-warn" role="note">${icon('alert')} <div><b>Estimates, not guarantees.</b> Simulated results are simplified estimates. Validate with real bench tests, and test responsibly and lawfully (local aviation / vehicle rules, safe distances, props off on the bench).</div></div>
      <div class="page-head"><h1>Simulate</h1><p class="lead">Stress-test your design against wind, failures and rough ground before you build it.</p></div>`;
    if (!p) { top.insertAdjacentHTML('beforeend', `<div class="empty card"><h2>No project yet</h2><p>Create a project to simulate it.</p><button class="btn btn-primary" data-new>${icon('plus')} New project</button> <button class="btn btn-ghost" data-lib>Open library</button></div>`);
      $('[data-new]', top).onclick = () => { store.createProject(); mount(); }; $('[data-lib]', top).onclick = () => go('library'); return; }
    S.lastSig = sig(p);
    let st; try { st = computeStats(p); } catch { st = { complete: false, missing: [] }; }
    if (!st.complete) { top.insertAdjacentHTML('beforeend', `<div class="empty card"><h2>Finish your build first</h2><p>Simulation needs a complete build. Missing: <b>${esc((st.missing || []).join(', ') || 'some parts')}</b>.</p><button class="btn btn-primary" data-b>Go to Build ${icon('arrow')}</button></div>`);
      $('[data-b]', top).onclick = () => go('build'); return; }
    const ground = p.category !== 'drone'; if (ground) S.tab = 'scn';
    const list = SCENARIOS.filter(s => s.for.includes(ground ? 'atv' : 'drone'));
    if (!list.some(s => s.id === S.sid)) S.sid = list[0].id;
    for (const s of list) S.pv[s.id] ||= Object.fromEntries(Object.entries(s.params).map(([k, d]) => [k, d.value]));
    S.src ??= p.code || DEFAULT_CONTROLLER;
    if (S.meta && S.meta.cat !== p.category) { S.res = null; S.base = null; }

    top.insertAdjacentHTML('beforeend', `<div class="tabs" role="tablist"><button role="tab" data-tab="scn">Scenarios</button>${ground ? '' : `<button role="tab" data-tab="code">${icon('code', 16)} Code</button>`}</div><div class="card" id="vs-panel" role="tabpanel" style="padding:16px"></div><div id="vs-results" aria-live="polite"></div>`);
    const panel = $('#vs-panel', top), results = $('#vs-results', top);
    const sc = () => list.find(s => s.id === S.sid);

    function tabs() { $$('[data-tab]', top).forEach(b => b.setAttribute('aria-selected', b.dataset.tab === S.tab)); }
    top.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { S.tab = b.dataset.tab; drawPanel(); } });

    function sliders(s) {
      return Object.entries(s.params).map(([k, d]) => `<label class="vs-sl"><span>${esc(d.label)} <output>${S.pv[s.id][k]} ${esc(d.unit)}</output></span><input type="range" data-k="${k}" min="${d.min}" max="${d.max}" step="${d.step}" value="${S.pv[s.id][k]}" aria-label="${esc(d.label)} (${esc(d.unit)})"></label>`).join('');
    }
    function bindSliders() {
      $$('input[data-k]', panel).forEach(inp => inp.addEventListener('input', () => {
        const s = sc(), k = inp.dataset.k; S.pv[s.id][k] = +inp.value; inp.previousElementSibling.querySelector('output').textContent = inp.value + ' ' + s.params[k].unit;
      }));
    }
    function drawPanel() {
      tabs();
      const s = sc();
      if (S.tab === 'scn') {
        panel.innerHTML = `<div class="vs-cards" role="radiogroup" aria-label="Scenario">${list.map(x => `<button class="vs-card" role="radio" aria-checked="${x.id === S.sid}" data-sid="${x.id}"><b>${icon(x.icon, 18)} ${esc(x.name)}</b><span>${esc(x.desc)}</span></button>`).join('')}</div>
        <h2 style="margin:18px 0 8px;font-size:1.05rem">${esc(s.name)} settings</h2><div class="vs-row"><div>${sliders(s)}</div><div class="vs-actions" style="align-content:start"><button class="btn btn-primary" data-run>${icon('play', 16)} Run simulation</button><p class="muted" style="margin:0;font-size:.85rem">${ground ? 'Uses the built-in speed controller.' : 'Uses the built-in controller. Open the Code tab to fly with your own.'} Runs are repeatable: same settings, same result.</p></div></div>`;
        $$('[data-sid]', panel).forEach(b => b.onclick = () => { S.sid = b.dataset.sid; drawPanel(); });
        $$('[data-sid]', panel).forEach(b => b.addEventListener('keydown', e => {
          const i = list.findIndex(x => x.id === S.sid), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault();
          S.sid = list[(i + d + list.length) % list.length].id; drawPanel(); $('[aria-checked=true]', panel).focus();
        }));
        bindSliders(); $('[data-run]', panel).onclick = () => run(false);
      } else {
        panel.innerHTML = `<div class="vs-row"><div><label class="field"><span>Scenario (set its sliders on the Scenarios tab)</span><select class="input" data-sel>${list.map(x => `<option value="${x.id}" ${x.id === S.sid ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <div style="margin-top:10px"><b style="font-size:.9rem">Altitude gains</b>${[['p', 'P: react to height error', 0.2, 0.005], ['i', 'I: remove steady offset', 0.1, 0.005], ['d', 'D: damp climb rate', 0.2, 0.005]].map(([k, l, mx, stp]) => `<label class="vs-sl"><span>${l} <output>${S.gains[k]}</output></span><input type="range" data-g="${k}" min="0" max="${mx}" step="${stp}" value="${S.gains[k]}" aria-label="${l}"></label>`).join('')}</div></div>
        <div><div class="vs-edit"><pre class="vs-gut" aria-hidden="true"></pre><textarea class="vs-code" spellcheck="false" aria-label="Controller code" aria-describedby="vs-ctlhelp">${esc(S.src)}</textarea></div>
        <p id="vs-ctlhelp" class="muted" style="font-size:.8rem;margin:6px 0">Tab inserts two spaces. Press Esc, then Tab, to move focus out of the editor.</p></div></div>
        <div class="vs-err" role="alert" data-err>${esc(S.err || '')}</div>
        <div class="vs-actions" style="margin-top:8px"><button class="btn btn-primary" data-run>${icon('play', 16)} Run with my code</button><button class="btn btn-ghost" data-reset>Reset to default</button><button class="btn btn-ghost" data-save>Save to project</button></div>
        <p class="notice" style="margin-top:12px">${icon('info', 16)} Your code runs only in this browser's simulation. Real flight firmware (Betaflight, ArduPilot, PX4) uses different languages, tuning tools and safety validation, so treat this as a learning sandbox.</p>`;
        const ta = $('textarea', panel), gut = $('.vs-gut', panel); let trap = true;
        const lines = () => { gut.textContent = Array.from({ length: ta.value.split('\n').length }, (_, i) => i + 1).join('\n'); };
        lines(); ta.addEventListener('scroll', () => { gut.scrollTop = ta.scrollTop; });
        ta.addEventListener('input', () => { S.src = ta.value; lines(); });
        ta.addEventListener('blur', () => { trap = true; });
        ta.addEventListener('keydown', e => {
          if (e.key === 'Escape') { trap = false; return; }
          if (e.key !== 'Tab' || !trap || e.shiftKey) return; e.preventDefault();
          const a = ta.selectionStart, b = ta.selectionEnd; ta.value = ta.value.slice(0, a) + '  ' + ta.value.slice(b); ta.selectionStart = ta.selectionEnd = a + 2; S.src = ta.value; lines();
        });
        $('[data-sel]', panel).onchange = e => { S.sid = e.target.value; };
        $$('[data-g]', panel).forEach(i => i.addEventListener('input', () => { S.gains[i.dataset.g] = +i.value; i.previousElementSibling.querySelector('output').textContent = i.value; }));
        $('[data-run]', panel).onclick = () => run(true);
        $('[data-reset]', panel).onclick = () => { S.src = DEFAULT_CONTROLLER; S.err = null; S.gains = { p: DEFAULT_GAINS.p, i: DEFAULT_GAINS.i, d: DEFAULT_GAINS.d }; drawPanel(); toast('Reset to the default controller', 'ok'); };
        $('[data-save]', panel).onclick = () => { store.updateProject(d => { d.code = S.src; }); toast('Controller saved to project', 'ok'); };
      }
    }

    let running = false;
    async function run(useCode) {
      if (running) return;
      const s = sc(), proj = store.project();
      const opts = { scenarioId: s.id, params: { ...S.pv[s.id] }, controllerSrc: useCode ? S.src : undefined, gains: useCode ? { ...S.gains } : undefined };
      running = true;
      const btns = $$('[data-run]', panel); btns.forEach(b => { b.disabled = true; });
      let out;
      try {
        out = await runSim(proj, opts);
        if (out.workerBroken) out = useCode ? { failed: NO_WORKER_MSG } : { result: simulate(proj, opts) };
      } catch (e) { out = { failed: String(e && e.message || e) }; }
      running = false; btns.forEach(b => { b.disabled = false; });
      if (!top.isConnected) return;
      if (out.timedOut || out.failed) {
        S.err = out.timedOut ? (useCode ? TIMEOUT_MSG : TIMEOUT_MSG_BUILTIN) : out.failed;
        const ed = $('[data-err]', panel); if (ed) ed.textContent = S.err;
        toast(S.err, 'err');
        return;
      }
      const res = out.result;
      S.err = useCode ? res.error : null;
      const ed = $('[data-err]', panel); if (ed) ed.textContent = S.err || '';
      S.res = res; S.meta = { sid: s.id, name: s.name, cat: proj.category, code: useCode, at: Date.now(), stats: st };
      drawResults();
      store.updateProject(d => { d.simRuns = [...(d.simRuns || []), { at: Date.now(), scenario: s.id, summary: { ...res.summary, notes: res.summary.notes.slice(0, 3) } }].slice(-20); });
      results.scrollIntoView?.({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    }

    function suggestions(sum, name) {
      const o = [], id = S.meta.sid, bad = sum.outcome !== 'stable';
      if (ground) {
        if (sum.stalled) o.push('Pick a drive unit with more power, or reduce payload/towed load, or choose a gentler slope.');
        if (sum.minBattery < 20) o.push('Add battery capacity (higher Wh) so you finish with a healthy reserve; low charge also limits power.');
        if (id === 'atv-rough' && bad) o.push('Bigger wheels and more suspension travel smooth rough ground and reduce rocking.');
        if (sum.maxTilt > 25) o.push('Widen the stance or lower the load: pitch this high risks tipping.');
        if (sum.avgSpeedKmh < 5 && bad) o.push('Consider a lower target speed for this load.');
      } else {
        if (sum.motorCount <= 4 && id === 'motorfail') o.push('A hexacopter or octocopter keeps flying after one motor fails; a quad usually cannot.');
        if (sum.minBattery < 20 || sum.flightTimeEstMin < 5) o.push('A bigger battery (more mAh) or a lighter build extends flight time and cuts voltage-sag problems.');
        if (!sum.hasGps && sum.maxPosErr > 3) o.push('Add a GPS module for position hold; without it the aircraft drifts with the wind.');
        if (id === 'gpsloss' && !sum.hasFlow) o.push('Add an optical-flow or lidar sensor so position hold survives a GPS dropout.');
        if (!sum.hasBaro && (id === 'noise' || sum.maxAltErr > 1)) o.push('Add a barometer (or choose a flight controller with one) to steady altitude hold.');
        if (sum.peakThrottle > 0.9 || sum.maxTilt > 30) o.push('More thrust headroom helps: stronger motors, larger props, or less weight give you margin against wind.');
        if (sum.flightTimeEstMin < 6 && sum.peakThrottle < 0.9) o.push('Try a lower-kv motor with a larger prop; it is usually more efficient at hover.');
      }
      o.push('Always confirm with real bench tests before flying or driving; this model ignores many real-world effects.');
      return o;
    }

    function drawResults() {
      const r = S.res, m = S.meta; disposers.splice(0).forEach(f => f()); cancelAnimationFrame(raf);
      if (!r) { results.innerHTML = ''; return; }
      const sum = r.summary, o = OUT[sum.outcome] || OUT.failed, g = m.cat !== 'drone';
      const base = S.base && S.base.cat === m.cat ? S.base : null;
      const figs = g
        ? [['Max pitch', sum.maxTilt + '°'], ['Min battery', sum.minBattery + '%'], ['Est. runtime', fmt.min(sum.flightTimeEstMin)], ['Avg speed', (sum.avgSpeedKmh ?? 0) + ' km/h']]
        : [['Max tilt', sum.maxTilt + '°'], ['Min battery', sum.minBattery + '%'], ['Est. flight time', fmt.min(sum.flightTimeEstMin)], ['Max position error', (sum.maxPosErr ?? 0) + ' m']];
      results.innerHTML = `<div class="card" style="padding:16px;display:grid;gap:16px">
        <div class="vs-res-head"><span class="badge ${o.cls}">${icon(o.ic, 14)} ${o.label}</span><b>${esc(m.name)}</b>${m.code ? '<span class="chip">Your code</span>' : ''}<span style="flex:1"></span>
          <button class="btn btn-ghost btn-sm" data-pin>${icon('swap', 14)} ${S.base && S.base.at === m.at ? 'Baseline pinned' : 'Pin as baseline'}</button>${S.base ? '<button class="btn btn-ghost btn-sm" data-clr>Clear baseline</button>' : ''}</div>
        <p style="margin:0"><b>${o.say}</b> ${esc(sum.notes.join(' '))}</p>
        <div class="vs-figs">${figs.map(([l, v]) => `<div class="stat card" style="padding:12px"><div class="stat-v">${esc(v)}</div><div class="stat-l">${esc(l)}</div></div>`).join('')}</div>
        ${base ? `<p class="muted" style="margin:0;font-size:.85rem">Dashed grey lines: baseline (${esc(base.name)}, ${new Date(base.at).toLocaleTimeString()}).</p>` : ''}
        ${r.t.length ? `<div class="vs-charts" id="vs-charts"></div><div><h3 style="margin:0 0 8px;font-size:1rem">Replay (side view)</h3><canvas role="img" aria-label="Side-view replay of the simulated run"></canvas><div class="vs-rp"><button class="btn btn-ghost btn-sm" data-play aria-label="Play replay">${icon('play', 16)}</button><input type="range" min="0" max="${r.t.length - 1}" value="${r.t.length - 1}" step="1" aria-label="Replay position"><span class="muted" data-tl style="min-width:48px;font-size:.85rem"></span></div></div>` : ''}
        <div><h3 style="margin:0 0 8px;font-size:1rem">Timeline</h3>${r.events.length ? `<ul class="vs-ev">${r.events.map(e => `<li><time>${e.t.toFixed(1)} s</time><span class="l-${e.level}">${esc(e.msg)}</span></li>`).join('')}</ul>` : '<p class="muted">No events.</p>'}</div>
        <div><h3 style="margin:0 0 8px;font-size:1rem">What this means and how to improve</h3><ul class="vs-tips">${suggestions(sum, m.name).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div></div>`;
      const pin = $('[data-pin]', results); pin.onclick = () => { S.base = { res: r, at: m.at, name: m.name + (m.code ? ' (my code)' : ''), cat: m.cat }; drawResults(); };
      const clr = $('[data-clr]', results); if (clr) clr.onclick = () => { S.base = null; drawResults(); };
      if (!r.t.length) return;
      const spd = g ? 3.6 : 1, cfg = [
        ['alt', g ? 'Elevation gained' : 'Altitude', 'm', 1], ['speed', 'Speed', g ? 'km/h' : 'm/s', spd], ['tilt', g ? 'Pitch' : 'Tilt', '°', 1], ['battery', 'Battery', '%', 1], ['throttle', 'Throttle', '%', 1]];
      const host = $('#vs-charts', results);
      for (const [k, title, unit, sc2] of cfg) {
        const d = document.createElement('div'); host.appendChild(d);
        const lines = [{ name: m.name, color: COL[k], t: r.t, y: r.series[k].map(v => v * sc2) }];
        if (base) lines.push({ name: 'Baseline', color: '#64748b', dash: true, t: base.res.t, y: base.res.series[k].map(v => v * sc2) });
        disposers.push(mkChart(d, { title, unit, lines }));
      }
      replay(r, g);
    }

    function replay(r, g) {
      const cv = $('canvas', results), range = $('.vs-rp input', results), btn = $('[data-play]', results), tl = $('[data-tl]', results);
      const n = r.t.length, X = r.series.x, A = r.series.alt, T = r.series.tilt, dur = r.t[n - 1];
      let idx = n - 1, playing = false, last = 0, pt = 0;
      const xmin = Math.min(0, ...X), xmax = Math.max(10, ...X), amax = Math.max(g ? 3 : 10, ...A), amin = Math.min(0, ...A);
      const draw = () => {
        const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
        if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
        const c = cv.getContext('2d'), cs = getComputedStyle(cv); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
        const pad = 30, s = Math.min((w - 2 * pad) / (xmax - xmin), (h - 2 * pad) / (amax - amin));
        const px = x => pad + (x - xmin) * s, py = a => h - pad - (a - amin) * s;
        const ink = cs.color, blue = getComputedStyle(root).getPropertyValue('--blue') || '#1f5eff';
        c.strokeStyle = ink; c.globalAlpha = .35; c.lineWidth = 2; c.beginPath();
        if (g) { c.moveTo(px(xmin), py(A[0])); for (let i = 0; i < n; i++) c.lineTo(px(X[i]), py(A[i])); c.lineTo(px(xmax + 20), py(A[n - 1] + (A[n - 1] - A[0]) / Math.max(1, X[n - 1]) * 20)); }
        else { c.moveTo(0, py(0)); c.lineTo(w, py(0)); }
        c.stroke(); c.globalAlpha = 1; c.strokeStyle = blue.trim(); c.lineWidth = 1.5; c.setLineDash([4, 4]); c.beginPath();
        for (let i = 0; i <= idx; i++) i ? c.lineTo(px(X[i]), py(A[i])) : c.moveTo(px(X[i]), py(A[i])); c.stroke(); c.setLineDash([]);
        c.save(); c.translate(px(X[idx]), py(A[idx]) - (g ? 8 : 0)); c.rotate((g ? -T[idx] : T[idx]) * Math.PI / 180); c.fillStyle = blue.trim();
        if (g) { c.fillRect(-16, -7, 32, 12); c.fillStyle = ink; [-10, 10].forEach(x => { c.beginPath(); c.arc(x, 7, 5, 0, 7); c.fill(); }); }
        else { c.fillRect(-10, -3, 20, 6); c.fillStyle = ink; c.fillRect(-18, -7, 14, 2); c.fillRect(4, -7, 14, 2); }
        c.restore();
        tl.textContent = r.t[idx].toFixed(1) + ' s'; range.value = idx;
      };
      draw();
      const ro = new ResizeObserver(draw); ro.observe(cv); disposers.push(() => ro.disconnect());
      range.oninput = () => { idx = +range.value; pt = r.t[idx]; draw(); };
      if (reduced()) { btn.hidden = true; return; }
      const step = ts => {
        if (!playing) return;
        // Playback runs at 2x real time, independent of the display's frame rate.
        pt += (ts - last) / 1000 * 2; last = ts; const tt = pt;
        if (tt >= dur) { idx = n - 1; playing = false; btn.innerHTML = icon('play', 16); btn.setAttribute('aria-label', 'Play replay'); draw(); return; }
        while (idx < n - 1 && r.t[idx] < tt) idx++; draw(); raf = requestAnimationFrame(step);
      };
      btn.onclick = () => {
        playing = !playing; btn.innerHTML = icon(playing ? 'pause' : 'play', 16); btn.setAttribute('aria-label', playing ? 'Pause replay' : 'Play replay');
        if (playing) { if (idx >= n - 1) idx = 0; pt = r.t[idx]; last = performance.now(); raf = requestAnimationFrame(step); }
      };
      disposers.push(() => { playing = false; });
    }

    drawPanel(); drawResults();
  }

  mount();
  const off = store.on(() => {
    const p = store.project();
    if (sig(p) !== S.lastSig) { S.res = null; mount(); }
  });
  return () => { off(); stopAll(); };
}
