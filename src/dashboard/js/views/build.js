// Build view: 3D workspace with slot list, live stats and compatibility issues.
import { $, $$, esc, css, toast, modal, icon, fmt } from '../ui.js';
import { labMatch } from '../labmatch.js';

const LBL = { armCount: ['Arms'], wheelbaseMm: ['Wheelbase', 'mm'], maxPropIn: ['Max prop', '"'], stackMm: ['Stack', 'mm'], armThickMm: ['Arm thickness', 'mm'], stator: ['Stator'], kv: ['KV'], maxThrustG: ['Max thrust', 'g'], maxCurrentA: ['Max current', 'A'], cellsMin: ['Min cells', 'S'], cellsMax: ['Max cells', 'S'], propMinIn: ['Min prop', '"'], propMaxIn: ['Max prop', '"'], diameterIn: ['Diameter', '"'], pitchIn: ['Pitch', '"'], blades: ['Blades'], gyro: ['Gyro'], firmware: ['Firmware'], hasBaro: ['Barometer'], cells: ['Cells', 'S'], capacityMah: ['Capacity', 'mAh'], cRating: ['C rating', 'C'], chemistry: ['Chemistry'], type: ['Type'], resolution: ['Resolution'], provides: ['Provides'], ranges: ['Range'], wheelCount: ['Wheels'], maxWheelIn: ['Max wheel', '"'], seats: ['Seats'], powerW: ['Power', 'W'], torqueNm: ['Torque', 'Nm'], voltage: ['Voltage', 'V'], widthIn: ['Width', '"'], tread: ['Tread'], travelMm: ['Travel', 'mm'] };
const specRows = (sp, n = 99) => Object.entries(sp || {}).slice(0, n).map(([k, v]) => {
  const [l, u] = LBL[k] || [k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase())];
  return [l, typeof v === 'boolean' ? (v ? 'Yes' : 'No') : v + (u ? (/^["SC]$/.test(u) ? u : ' ' + u) : '')];
});
const imp = async f => { try { return await f(); } catch (e) { console.error('[build] module failed', e); return null; } };
const errCard = (t, e) => `<div class="notice notice-warn" role="alert"><b>${esc(t)}</b>${e ? `<div class="muted">${esc(e.message || e)}</div>` : ''}</div>`;
const LV = { error: 0, warn: 1, ok: 2 };

export function render(root, ctx) {
  const { store, go } = ctx;
  css('build', CSS);
  root.innerHTML = '<div class="v-build"><p class="muted" style="padding:24px">Loading workspace…</p></div>';
  const top = root.firstElementChild;
  const st = { mode: '', pid: null, key: '', sel: null, infoKey: '', tab: 'parts', spin: false, wire: false };
  let D, K, C, M, viewer = null, timer = 0, dead = false, unsub = null, el = {};

  const proj = () => store.project();
  const slotsOf = p => D.SLOTS[p.category] || D.SLOTS.drone;
  const idsOf = (p, k) => k === 'sensors' ? (p.parts.sensors || []) : (p.parts[k] ? [p.parts[k]] : []);
  const safe = (fn, d) => { try { return fn(); } catch (e) { console.error(e); return d; } };

  // ---------- empty state ----------
  function mountEmpty() {
    st.mode = 'empty';
    const tpls = safe(() => D.TEMPLATES, []) || [];
    top.innerHTML = `<div class="empty bd-empty"><h1>Start a build</h1><p class="muted">Pick a ready-made, fully compatible template, or start from a blank project.</p>
      <div class="grid-auto bd-tpls">${tpls.map(t => `<button class="card bd-tpl" data-tpl="${esc(t.id)}"><b>${esc(t.name)}</b><span class="badge">${esc(t.category)}</span><span class="badge badge-level">${esc(t.level === 'beginner' ? 'Beginner' : t.level === 'maker' ? 'Some experience' : t.level)}</span><span class="muted">${esc(t.blurb)}</span></button>`).join('')}</div>
      <div class="bd-blank"><button class="btn btn-ghost" data-blank="drone">${icon('plus')} Blank drone</button><button class="btn btn-ghost" data-blank="atv">${icon('plus')} Blank ATV</button><button class="btn btn-ghost" data-blank="utv">${icon('plus')} Blank UTV</button></div></div>`;
    top.onclick = e => {
      const t = e.target.closest('[data-tpl]'), b = e.target.closest('[data-blank]');
      if (t) { const d = tpls.find(x => x.id === t.dataset.tpl); if (d) store.createProject({ name: d.name, category: d.category, parts: structuredClone(d.parts), payloadG: d.payloadG || 0, template: d.id }); }
      else if (b) store.createProject({ name: 'Untitled ' + b.dataset.blank, category: b.dataset.blank });
    };
  }

  // ---------- workspace ----------
  function mountWs(p) {
    st.mode = 'ws'; st.sel = null; st.infoKey = ''; st.key = '';
    const drone = p.category === 'drone';
    top.innerHTML = `
      <div class="bd-head">
        <input class="input bd-name" aria-label="Project name" maxlength="60" value="${esc(p.name)}">
        <span class="chip">${esc(p.category.toUpperCase())}</span><span class="bd-sp"></span>
        ${drone ? `<button class="btn btn-primary" data-lab title="Put this design together, wire it and fly it on the 3D workbench">${icon('rotor')} Assemble in Flight lab</button>` : ''}
        <button class="btn btn-ghost" data-go="simulate">${icon('play')} Simulate</button>
        <button class="btn ${drone ? 'btn-ghost' : 'btn-primary'}" data-go="export">${icon('download')} Export</button>
      </div>
      <div class="bd-wrap" data-tab="parts">
        <div class="tabs bd-tabs" role="tablist" aria-label="Panels">
          <button role="tab" data-tab="parts" aria-selected="true">Parts</button><button role="tab" data-tab="stats" aria-selected="false">Stats</button><button role="tab" data-tab="issues" aria-selected="false">Issues <span class="badge badge-warn" id="bdIc" hidden></span></button>
        </div>
        <aside class="bd-parts card" aria-label="Part slots"><h2>Parts</h2><ul class="bd-slots" id="bdSlots"></ul></aside>
        <section class="bd-stage" aria-label="3D viewport">
          <div class="bd-canvas" id="bdCanvas">
            <div class="bd-tools">
              <button class="icon-btn" data-act="reset" aria-label="Reset view" title="Reset view">${icon('home', 18)}</button>
              ${drone ? `<button class="icon-btn" data-act="spin" aria-label="Toggle propeller spin" aria-pressed="false" title="Spin props">${icon('rotor', 18)}</button>` : ''}
              <button class="icon-btn" data-act="wire" aria-label="Toggle wireframe" aria-pressed="false" title="Wireframe">${icon('grid', 18)}</button>
              <button class="icon-btn" data-act="full" aria-label="Toggle fullscreen" title="Fullscreen">${icon('cube', 18)}</button>
            </div>
            <div class="bd-hint muted">Drag to orbit · scroll to zoom · click a part</div>
            <div class="bd-ovl" id="bdErr"></div>
          </div>
          <div class="card bd-info" id="bdInfo" aria-live="polite"></div>
        </section>
        <aside class="bd-side">
          <section class="card sec-stats"><h2>Live stats</h2><div id="bdStats"></div>
            ${drone ? `<label class="field bd-pay"><span>Payload: <b id="bdPayV"></b></span><input type="range" id="bdPay" min="0" max="2000" step="10" aria-label="Payload mass in grams"></label>` : ''}</section>
          <section class="card sec-issues"><h2>Compatibility</h2><div id="bdIssues"></div></section>
        </aside>
      </div>`;
    el = { slots: $('#bdSlots', top), stats: $('#bdStats', top), issues: $('#bdIssues', top), info: $('#bdInfo', top), canvas: $('#bdCanvas', top), err: $('#bdErr', top), ic: $('#bdIc', top), pay: $('#bdPay', top), payV: $('#bdPayV', top) };
    bindWs();
    if (M) {
      try {
        viewer = M.createViewer(el.canvas, { autoRotate: false });
        viewer.onPick((slot, o) => select(slot ? { slot, partId: o?.userData?.partId || null } : null));
      } catch (e) { console.error(e); el.err.innerHTML = errCard('3D viewer unavailable', e); }
    } else el.err.innerHTML = errCard('3D module failed to load');
    update(p);
  }

  function bindWs() {
    const wrap = $('.bd-wrap', top);
    top.onclick = e => {
      const g = e.target.closest('[data-go]'); if (g) return go(g.dataset.go);
      if (e.target.closest('[data-lab]')) {
        const m = labMatch(store.project());
        if (!m.ok) return toast(m.reason, 'warn');
        store.sendToLab(store.get().currentId); return go('workshop');
      }
      const tb = e.target.closest('.bd-tabs [data-tab]');
      if (tb) { wrap.dataset.tab = st.tab = tb.dataset.tab; $$('.bd-tabs button', top).forEach(b => b.setAttribute('aria-selected', String(b === tb))); return; }
      const a = e.target.closest('[data-act]'); if (a) return act(a);
      const rm = e.target.closest('[data-rm]'); if (rm) return remove(rm.dataset.rm, +rm.dataset.idx);
      const sw = e.target.closest('[data-swap]'); if (sw) return openPicker(sw.dataset.swap);
      const pt = e.target.closest('[data-part]'); if (pt) return select({ slot: pt.closest('[data-slot]').dataset.slot, partId: pt.dataset.part });
      const is = e.target.closest('[data-islot]'); if (is && is.dataset.islot) return select({ slot: is.dataset.islot, partId: null });
      const li = e.target.closest('.bd-slot'); if (li) select({ slot: li.dataset.slot, partId: null });
    };
    top.onkeydown = e => {
      const li = e.target.closest?.('.bd-slot'); if (!li || e.target !== li) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select({ slot: li.dataset.slot, partId: null }); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); (e.key === 'ArrowDown' ? li.nextElementSibling : li.previousElementSibling)?.focus(); }
    };
    $('.bd-name', top).oninput = e => { const v = e.target.value.trim(); store.updateProject(d => { d.name = v || 'Untitled build'; }); };
    if (el.pay) el.pay.oninput = () => { el.payV.textContent = el.pay.value + ' g'; store.updateProject(d => { d.payloadG = +el.pay.value; }); };
  }

  async function act(b) {
    const k = b.dataset.act;
    if (k === 'reset') viewer?.resetView();
    else if (k === 'spin') { st.spin = !st.spin; viewer?.setSpin(st.spin); b.setAttribute('aria-pressed', String(st.spin)); }
    else if (k === 'wire') { st.wire = !st.wire; viewer?.setWireframe(st.wire); b.setAttribute('aria-pressed', String(st.wire)); }
    else if (k === 'full') {
      try { if (document.fullscreenElement) await document.exitFullscreen(); else await el.canvas.requestFullscreen(); }
      catch { toast('Fullscreen is not available here', 'warn'); }
    }
  }

  function select(sel) {
    st.sel = sel; viewer?.highlight(sel?.slot || null);
    const p = proj(); if (!p) return;
    renderList(p); renderInfo(p);
    if (sel) $(`.bd-slot[data-slot="${sel.slot}"]`, top)?.scrollIntoView({ block: 'nearest' });
  }

  function remove(slot, idx) {
    store.updateProject(d => { if (slot === 'sensors') d.parts.sensors.splice(idx, 1); else delete d.parts[slot]; });
  }

  // ---------- renderers ----------
  function update(p) {
    renderList(p); renderInfo(p); renderStats(p); renderIssues(p);
    if (el.pay && document.activeElement !== el.pay) { el.pay.value = p.payloadG || 0; el.payV.textContent = (p.payloadG || 0) + ' g'; }
    const key = JSON.stringify([p.category, p.parts, p.payloadG]);
    if (viewer && key !== st.key) {
      st.key = key;
      try { viewer.setObject(M.buildModel(p)); viewer.setWireframe(st.wire); el.err.innerHTML = ''; }
      catch (e) { console.error(e); el.err.innerHTML = errCard('3D model failed to build', e); }
    }
  }

  function renderList(p) {
    const focus = document.activeElement?.closest?.('.bd-slot')?.dataset.slot, hadFocus = el.slots.contains(document.activeElement) && document.activeElement.classList.contains('bd-slot');
    el.slots.innerHTML = slotsOf(p).map(s => {
      const ids = idsOf(p, s.key), on = st.sel?.slot === s.key;
      const rows = ids.map((id, i) => { const pt = safe(() => D.getPart(id)); return pt
        ? `<div class="bd-part ${on && st.sel.partId === id ? 'on' : ''}" data-part="${esc(id)}"><span class="sw" style="background:${esc(pt.color || '#999')}"></span><span class="nm">${esc(pt.name)}</span><span class="muted">${Math.round(pt.massG)} g</span><button class="icon-btn" data-rm="${esc(s.key)}" data-idx="${i}" aria-label="Remove ${esc(pt.name)}">${icon('x', 14)}</button></div>`
        : `<div class="bd-part"><span class="nm muted">Unknown part (${esc(id)})</span><button class="icon-btn" data-rm="${esc(s.key)}" data-idx="${i}" aria-label="Remove unknown part">${icon('x', 14)}</button></div>`; }).join('');
      return `<li class="bd-slot ${on ? 'on' : ''}" tabindex="0" data-slot="${esc(s.key)}" aria-current="${on}" aria-label="${esc(s.label)} slot">
        <div class="bd-slot-top"><b>${esc(s.label)}</b>${s.required && !ids.length ? '<span class="badge badge-warn">Required</span>' : ''}</div>
        ${rows || `<div class="muted bd-empty-slot">Empty</div>`}
        <button class="btn btn-sm btn-ghost" data-swap="${esc(s.key)}">${icon(ids.length && !s.multi ? 'swap' : 'plus', 14)} ${s.multi ? 'Add' : ids.length ? 'Swap' : 'Choose'}</button></li>`;
    }).join('');
    if (hadFocus && focus) $(`.bd-slot[data-slot="${focus}"]`, el.slots)?.focus();
  }

  function renderInfo(p, force) {
    const sel = st.sel, key = sel ? sel.slot + ':' + (sel.slot === 'sensors' ? sel.partId : p.parts[sel.slot]) : '';
    if (!force && key === st.infoKey) return; st.infoKey = key;
    if (!sel) { el.info.innerHTML = `<p class="muted">Select a part in the 3D view or the list to see details.</p>`; return; }
    if (sel.slot === 'payload') { el.info.innerHTML = `<h3>Payload</h3><p class="muted">${p.payloadG || 0} g carried underneath the airframe. Adjust it with the payload slider; heavier loads reduce thrust-to-weight and flight time.</p>`; return; }
    const sd = slotsOf(p).find(s => s.key === sel.slot), id = sel.slot === 'sensors' ? sel.partId : p.parts[sel.slot], pt = id && safe(() => D.getPart(id));
    if (!pt) { el.info.innerHTML = `<h3>${esc(sd?.label || sel.slot)}</h3><p class="muted">${esc(sd?.help || 'No part installed.')}</p><button class="btn btn-primary btn-sm" data-swap="${esc(sel.slot)}">${icon('plus', 14)} Choose a part</button>`; return; }
    el.info.innerHTML = `<div class="bd-info-h"><span class="sw lg" style="background:${esc(pt.color || '#999')}"></span><div><h3>${esc(pt.name)}</h3><span class="muted">${esc(sd?.label || pt.slot)} · ${fmt.g(pt.massG)} · $${Math.round(pt.price)}</span></div></div>
      <p>${esc(pt.summary)}</p><p class="muted"><b>Purpose:</b> ${esc(pt.purpose)}</p>
      <dl class="bd-specs">${specRows(pt.specs).map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
      <details class="bd-learn"><summary>Learn more</summary><p>${esc(pt.learn)}</p></details>`;
    $('.bd-learn', el.info).ontoggle = e => { if (e.target.open) store.markLearned(pt.id); };
  }

  function renderStats(p) {
    let s; try { s = K.computeStats(p); } catch (e) { el.stats.innerHTML = errCard('Stats unavailable', e); return; }
    const drone = p.category === 'drone', f = (v, d = 1) => isFinite(v) ? fmt.n(v, d) : '—';
    const tw = s.twr, tc = !drone ? '' : tw < 1.3 ? 'err' : tw < 2 ? 'warn' : 'ok';
    const cells = drone
      ? [['Mass', fmt.g(s.massG)], ['Thrust : weight', tw ? f(tw) + ' : 1' : '—', tc], ['Hover flight time', fmt.min(s.flightMin)], ['Hover current', f(s.hoverCurrentA) + ' A'], ['Max speed', f(s.maxSpeedKmh, 0) + ' km/h'], ['Est. price', '$' + Math.round(s.priceUsd || 0)]]
      : [['Mass', fmt.g(s.massG)], ['Range', f(s.rangeKm) + ' km'], ['Top speed', f(s.topSpeedKmh, 0) + ' km/h'], ['Max grade', f(s.maxGradePct, 0) + ' %'], ['Voltage', f(s.voltage, 0) + ' V'], ['Est. price', '$' + Math.round(s.priceUsd || 0)]];
    el.stats.innerHTML = `<div class="bd-stat-grid">${cells.map(([l, v, c]) => `<div class="stat ${c ? 'bd-' + c : ''}"><div class="stat-v">${esc(v)}</div><div class="stat-l">${esc(l)}</div></div>`).join('')}</div>
      ${s.complete ? '' : `<div class="notice notice-warn">Missing: ${esc((s.missing || []).join(', ') || 'parts')}. Stats are partial.</div>`}`;
  }

  function renderIssues(p) {
    if (!C) { el.issues.innerHTML = errCard('Compatibility checker failed to load'); return; }
    let list; try { list = [...C.checkCompat(p)].sort((a, b) => LV[a.level] - LV[b.level]); } catch (e) { el.issues.innerHTML = errCard('Compatibility check failed', e); return; }
    const sc = safe(() => C.score(list), 0), col = sc >= 80 ? 'var(--ok)' : sc >= 50 ? 'var(--warn)' : 'var(--err)', bad = list.filter(i => i.level !== 'ok').length;
    el.ic.hidden = !bad; el.ic.textContent = bad;
    el.issues.innerHTML = `<div class="bd-score"><svg viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="Compatibility score ${sc} out of 100"><circle cx="32" cy="32" r="26" fill="none" stroke="var(--line)" stroke-width="7"/><circle cx="32" cy="32" r="26" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(163.4 * sc / 100).toFixed(1)} 163.4" transform="rotate(-90 32 32)"/><text x="32" y="37" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">${Math.round(sc)}</text></svg>
      <div><b>${bad ? bad + ' issue' + (bad > 1 ? 's' : '') + ' to review' : 'All checks passed'}</b><div class="muted">Compatibility score</div></div></div>
      <ul class="bd-issues">${list.map(i => `<li><button class="bd-issue lv-${esc(i.level)}" data-islot="${esc(i.slot || '')}"><span class="ic-w">${icon(i.level === 'ok' ? 'check' : 'alert', 16)}</span><span><b>${esc(i.title)}</b>${i.detail ? `<br><span class="muted">${esc(i.detail)}</span>` : ''}${i.fix && i.level !== 'ok' ? `<br><em>Fix: ${esc(i.fix)}</em>` : ''}</span></button></li>`).join('')}</ul>`;
  }

  // ---------- picker ----------
  function openPicker(slot) {
    const p = proj(); if (!p) return;
    const sd = slotsOf(p).find(s => s.key === slot), list = safe(() => D.partsFor(slot, p.category), []) || [], cur = idsOf(p, slot);
    const apply = (d, id) => { if (slot === 'sensors') d.parts.sensors = [...(d.parts.sensors || []), id]; else d.parts[slot] = id; };
    const key = i => i.level + '|' + i.slot + '|' + i.title, base = safe(() => new Set(C.checkCompat(p).map(key)));
    const rows = list.map(pt => {
      let badge = '';
      if (base && !cur.includes(pt.id)) {
        const d = structuredClone(p); apply(d, pt.id);
        const nw = safe(() => C.checkCompat(d).filter(i => i.level !== 'ok' && !base.has(key(i))), null);
        if (nw) badge = nw.some(i => i.level === 'error') ? '<span class="badge badge-err">Conflicts</span>' : nw.length ? '<span class="badge badge-warn">Warnings</span>' : '<span class="badge badge-ok">Compatible</span>';
      }
      return `<button class="bd-opt" data-pick="${esc(pt.id)}" ${cur.includes(pt.id) && slot !== 'sensors' ? 'aria-current="true"' : ''}><span class="sw lg" style="background:${esc(pt.color || '#999')}"></span><span class="bd-opt-m"><b>${esc(pt.name)}</b><span class="muted">${specRows(pt.specs, 4).map(([a, b]) => esc(a + ' ' + b)).join(' · ')}</span></span><span class="bd-opt-r">${cur.includes(pt.id) ? '<span class="badge">Installed</span>' : badge}<span class="muted">${Math.round(pt.massG)} g · $${Math.round(pt.price)}</span></span></button>`;
    }).join('');
    const m = modal({ title: (slot === 'sensors' ? 'Add ' : 'Choose ') + (sd?.label || slot), wide: true, body: `<div class="bd-pick">${rows || '<p class="muted">No parts available for this slot.</p>'}</div>` });
    m.el.addEventListener('click', e => {
      const b = e.target.closest('[data-pick]'); if (!b) return;
      store.updateProject(d => apply(d, b.dataset.pick)); m.close();
    });
  }

  // ---------- lifecycle ----------
  function destroyWs() { try { viewer?.dispose(); } catch (e) { console.error(e); } viewer = null; top.onclick = top.onkeydown = null; }
  function mount() {
    destroyWs(); const p = proj(); st.pid = p?.id || null;
    p ? mountWs(p) : mountEmpty();
  }
  function refresh() {
    if (dead) return; const p = proj();
    if ((p?.id || null) !== st.pid || (st.mode === 'empty') !== !p) return mount();
    if (p && st.mode === 'ws') update(p);
  }

  (async () => {
    [D, K, C, M] = await Promise.all([imp(() => import('../data/parts.js')), imp(() => import('../sim/calc.js')), imp(() => import('../compat.js')), imp(() => import('../three/model.js'))]);
    if (dead) return;
    if (!D) { top.innerHTML = errCard('Parts data failed to load', 'js/data/parts.js'); return; }
    if (!K) K = { computeStats: () => { throw new Error('js/sim/calc.js unavailable'); } };
    mount();
    unsub = store.on(() => { clearTimeout(timer); timer = setTimeout(refresh, 70); });
  })();

  return () => { dead = true; clearTimeout(timer); unsub?.(); destroyWs(); };
}

const CSS = `
.v-build{display:flex;flex-direction:column;gap:12px}
.v-build h2{font-size:15px;margin:0 0 10px}.v-build h3{margin:0 0 4px;font-size:16px}
.v-build .bd-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.v-build .bd-name{font-family:var(--font-h);font-weight:700;font-size:20px;max-width:340px;min-height:44px;background:transparent;border-color:transparent}
.v-build .bd-name:hover,.v-build .bd-name:focus{background:var(--card);border-color:var(--line)}
.v-build .bd-sp{flex:1}
.v-build .bd-wrap{display:grid;grid-template-columns:300px minmax(0,1fr) 340px;gap:14px;height:calc(100dvh - 170px);min-height:560px}
.v-build .bd-tabs{display:none}
.v-build .bd-parts,.v-build .bd-side{overflow:auto;min-height:0}
.v-build .bd-side{display:flex;flex-direction:column;gap:14px}
.v-build .bd-side .card,.v-build .bd-parts{padding:14px}
.v-build .bd-stage{display:flex;flex-direction:column;gap:12px;min-height:0;min-width:0}
.v-build .bd-canvas{position:relative;flex:1;min-height:300px;border-radius:var(--r);overflow:hidden;border:1px solid var(--line);background:var(--card)}
.v-build .bd-tools{position:absolute;top:10px;right:10px;display:flex;gap:6px;z-index:2}
.v-build .bd-tools .icon-btn{background:var(--card);border:1px solid var(--line);box-shadow:var(--sh);min-width:44px;min-height:44px}
.v-build .bd-tools .icon-btn[aria-pressed=true]{background:var(--blue);color:#fff;border-color:var(--blue)}
.v-build .bd-hint{position:absolute;left:12px;bottom:10px;font-size:12px;pointer-events:none}
.v-build .bd-ovl{position:absolute;left:12px;right:12px;top:12px;z-index:3}
.v-build .bd-info{max-height:38%;overflow:auto;padding:14px}.v-build .bd-info:empty{display:none}
.v-build .bd-info-h{display:flex;gap:10px;align-items:center;margin-bottom:6px}
.v-build .sw{display:inline-block;width:12px;height:12px;border-radius:4px;border:1px solid var(--line);flex:none}.v-build .sw.lg{width:28px;height:28px;border-radius:8px}
.v-build .bd-specs{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:6px 12px;margin:8px 0}
.v-build .bd-specs div{display:flex;flex-direction:column}.v-build .bd-specs dt{font-size:11px;color:var(--muted)}.v-build .bd-specs dd{margin:0;font-weight:600;font-size:13px}
.v-build .bd-learn summary{cursor:pointer;color:var(--blue);font-weight:600;padding:11px 0}
.v-build .bd-slots{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.v-build .bd-slot{border:1px solid var(--line);border-radius:var(--r-sm);padding:10px;display:flex;flex-direction:column;gap:6px;cursor:pointer;background:var(--card)}
.v-build .bd-slot:hover{border-color:var(--blue)}.v-build .bd-slot:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
.v-build .bd-slot.on{border-color:var(--blue);background:var(--blue-50);box-shadow:0 0 0 2px color-mix(in srgb,var(--blue) 25%,transparent)}
.v-build .bd-slot-top{display:flex;justify-content:space-between;align-items:center}
.v-build .bd-part{display:flex;align-items:center;gap:8px;font-size:13px;border-radius:8px;padding:2px 4px}.v-build .bd-part.on{background:var(--card)}
.v-build .bd-part .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.v-build .bd-part .icon-btn{min-width:44px;min-height:44px}
.v-build .bd-slot .btn{align-self:flex-start}
.v-build .bd-stat-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.v-build .bd-stat-grid .stat{padding:8px;border:1px solid var(--line);border-radius:var(--r-sm)}
.v-build .bd-ok .stat-v{color:var(--ok)}.v-build .bd-warn .stat-v{color:var(--warn)}.v-build .bd-err .stat-v{color:var(--err)}
.v-build .bd-pay{margin-top:12px}.v-build .bd-pay input{width:100%;min-height:44px}
.v-build .bd-score{display:flex;gap:12px;align-items:center;margin-bottom:10px}
.v-build .bd-issues{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.v-build .bd-issue{display:flex;gap:8px;text-align:left;width:100%;border:1px solid var(--line);background:var(--card);color:inherit;border-radius:var(--r-sm);padding:8px 10px;font:inherit;font-size:13px;cursor:pointer}
.v-build .bd-issue .ic-w{flex:none;margin-top:1px}.v-build .bd-issue em{font-style:normal;color:var(--ink)}
.v-build .lv-error{border-left:4px solid var(--err)}.v-build .lv-error .ic-w{color:var(--err)}
.v-build .lv-warn{border-left:4px solid var(--warn)}.v-build .lv-warn .ic-w{color:var(--warn)}
.v-build .lv-ok{border-left:4px solid var(--ok);opacity:.8}.v-build .lv-ok .ic-w{color:var(--ok)}
.v-build .bd-empty{max-width:900px;margin:0 auto;text-align:center}
.v-build .bd-tpls{text-align:left;margin:18px 0}.v-build .bd-tpl{display:flex;flex-direction:column;gap:6px;align-items:flex-start;cursor:pointer;text-align:left;font:inherit;color:inherit;padding:14px}
.v-build .bd-tpl:hover{border-color:var(--blue)}.v-build .bd-blank{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
.bd-pick{display:flex;flex-direction:column;gap:8px}
.bd-opt{display:flex;align-items:center;gap:12px;text-align:left;width:100%;border:1px solid var(--line);background:var(--card);color:inherit;border-radius:var(--r-sm);padding:10px;font:inherit;cursor:pointer;min-height:44px}
.bd-opt:hover,.bd-opt:focus-visible{border-color:var(--blue)}.bd-opt[aria-current=true]{background:var(--blue-50)}
.bd-opt .sw{display:inline-block;width:28px;height:28px;border-radius:8px;border:1px solid var(--line);flex:none}
.bd-opt-m{flex:1;min-width:0;display:flex;flex-direction:column;font-size:13px}.bd-opt-r{display:flex;flex-direction:column;align-items:flex-end;gap:4px;font-size:12px;white-space:nowrap}
@media (max-width:1100px){.v-build .bd-wrap{grid-template-columns:260px minmax(0,1fr) 300px}}
@media (max-width:760px){
  .v-build .bd-wrap{display:flex;flex-direction:column;height:auto;min-height:0}
  .v-build .bd-stage{order:1}.v-build .bd-canvas{flex:none;height:55vh;min-height:280px}.v-build .bd-info{max-height:none}
  .v-build .bd-tabs{display:flex;order:2}.v-build .bd-parts,.v-build .bd-side{order:3;overflow:visible}
  .v-build .bd-wrap[data-tab=parts] .bd-side,.v-build .bd-wrap[data-tab=stats] .bd-parts,.v-build .bd-wrap[data-tab=issues] .bd-parts{display:none}
  .v-build .bd-wrap[data-tab=stats] .sec-issues,.v-build .bd-wrap[data-tab=issues] .sec-stats{display:none}
  .v-build .bd-name{max-width:100%;flex:1 1 100%}
}`;
