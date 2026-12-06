import { $, $$, esc, css, toast, download, copyText, icon, modal } from '../ui.js';

const STYLE = `
.v-export{display:grid;gap:24px;padding-bottom:40px}
.v-export h2{font-size:1.2rem;margin:0 0 4px}
.v-export .sec-sub{color:var(--muted);margin:0 0 14px}
.v-export .fmt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:14px}
.v-export .fmt{display:flex;flex-direction:column;gap:10px;padding:16px}
.v-export .fmt-h{display:flex;align-items:center;gap:10px}
.v-export .fmt-h .ico{width:38px;height:38px;border-radius:10px;background:var(--blue-50);color:var(--blue);display:grid;place-items:center;flex:none}
.v-export .fmt-h h3{margin:0;font-size:1rem}
.v-export .chips{display:flex;flex-wrap:wrap;gap:6px}
.v-export .fmt p{margin:0;font-size:.9rem}
.v-export .fmt .lim{color:var(--muted);font-size:.84rem}
.v-export .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto;align-items:center}
.v-export .size{font-size:.8rem;color:var(--muted)}
.v-export .parts{display:grid;gap:8px}
.v-export .prow{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 14px}
.v-export .prow .nm{flex:1 1 180px;min-width:0}
.v-export .prow .nm small{display:block;color:var(--muted)}
.v-export .prow select{width:auto;min-width:92px}
.v-export .drop{border:2px dashed var(--line);border-radius:var(--r);padding:26px;text-align:center;cursor:pointer;display:grid;gap:6px;justify-items:center;background:var(--card)}
.v-export .drop:hover,.v-export .drop.over,.v-export .drop:focus-visible{border-color:var(--blue);background:var(--blue-50);outline:none}
.v-export .pv-wrap{display:grid;grid-template-columns:1fr 280px;gap:14px}
.v-export .pv{height:320px;border-radius:var(--r);border:1px solid var(--line);overflow:hidden;background:var(--card);position:relative}
.v-export .pv .ph{position:absolute;inset:0;display:grid;place-items:center;color:var(--muted);padding:16px;text-align:center}
.v-export ul.notes{margin:0;padding-left:20px;display:grid;gap:8px}
@media(max-width:760px){.v-export .pv-wrap{grid-template-columns:1fr}.v-export .pv{height:260px}.v-export .btn{min-height:44px}}
`;

const kb = n => n > 1048576 ? (n / 1048576).toFixed(2) + ' MB' : (n / 1024).toFixed(1) + ' KB';
const sizeOf = d => d instanceof Blob ? d.size : d.byteLength ?? new Blob([d]).size;
const NOTES = [
  'Meshes are procedural approximations of generic parts, not manufacturer CAD.',
  'STEP, F3D and IGES native CAD solids are not supported in the browser: that needs a CAD kernel such as OpenCascade (future work).',
  'For Fusion, import GLB, OBJ or STL as a mesh, then convert to a BRep body if you need solid features.',
  'STL files are not print-validated. Check wall thickness, supports and material strength in your slicer.',
  'Frames printed in plastic are weaker than carbon fibre. Motors and electronics are reference shapes only and are not printable.',
  'Downloads may be blocked inside some embedded viewers. Use Copy, or open the app directly in its own tab.',
];

export function render(root, ctx) {
  const { store } = ctx;
  root.classList.add('v-export');
  css('export', STYLE);
  let ready = false, loadErrs = [], ex = null, mdl = null, parts = null, viewer = null, sig = '', alive = true;
  const sizes = {};

  const load = async () => {
    const errs = [];
    ex = await import('../export/exporters.js').catch(e => (errs.push('Exporters: ' + e.message), null));
    mdl = await import('../three/model.js').catch(() => null);
    parts = await import('../data/parts.js').catch(e => (errs.push('Parts data: ' + e.message), null));
    return errs;
  };

  function disposeViewer() { try { viewer?.dispose(); } catch { /* ignore */ } viewer = null; }

  function draw(errs) {
    disposeViewer();
    const p = store.project();
    const e = errs?.length ? `<div class="notice notice-warn" role="alert">${icon('alert')} Export is unavailable: ${esc(errs.join('; '))}</div>` : '';
    if (!p) {
      root.innerHTML = `<div class="page-head"><h1>Export</h1><p class="lead">Take your design into other tools.</p></div>${e}
        <div class="empty card"><p>Open or create a project to export it. You can still import a project file below.</p>
        <button class="btn btn-primary" data-act="new">${icon('plus')} New project</button> <button class="btn btn-ghost" data-act="lib">Open library</button></div>${importHtml()}${notesHtml()}`;
      return;
    }
    const F = ex?.FORMATS || [];
    const slotOf = id => Object.entries(p.parts || {}).find(([, v]) => [].concat(v).includes(id))?.[0] || '';
    const ids = [...new Set(Object.values(p.parts || {}).flat().filter(Boolean))].map(id => parts?.getPart(id)).filter(Boolean);
    root.innerHTML = `
      <div class="page-head"><h1>Export</h1><p class="lead">Download <strong>${esc(p.name)}</strong> for Blender, Fusion, slicers and spreadsheets.</p></div>${e}
      <section aria-labelledby="ex1"><h2 id="ex1">1. Export full project</h2><p class="sec-sub">Pick the format that matches the tool you are going to use.</p>
        <div class="fmt-grid">${F.map(f => `
          <article class="card fmt" data-f="${f.id}">
            <div class="fmt-h"><span class="ico">${icon(f.id === 'json' ? 'code' : f.id === 'bom-csv' ? 'grid' : 'cube')}</span><div><h3>${esc(f.label)}</h3><span class="muted">.${esc(f.ext)}</span></div>
              ${f.printable ? '<span class="badge badge-ok" style="margin-left:auto">Printable</span>' : ''}</div>
            <div class="chips" aria-label="Works with">${f.tools.map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>
            <p><strong>Best for:</strong> ${esc(f.best)}</p>
            <p class="lim"><strong>Limitations:</strong> ${esc(f.notes)}</p>
            <div class="acts">
              <button class="btn btn-primary btn-sm" data-act="dl">${icon('download', 16)} Download</button>
              ${f.text ? `<button class="btn btn-ghost btn-sm" data-act="cp">${icon('copy', 16)} Copy</button>` : `<span class="size">Binary: Copy not available, use Download.</span>`}
              <span class="size" data-size>${sizes[f.id] || ''}</span>
            </div>
          </article>`).join('')}</div></section>
      <section aria-labelledby="ex2"><h2 id="ex2">2. Export individual parts</h2><p class="sec-sub">Single-part meshes for reference or printing.</p>
        ${ids.length ? `<div class="parts">${ids.map(pt => `
          <div class="card prow" data-p="${esc(pt.id)}"><div class="nm"><strong>${esc(pt.name)}</strong><small>${esc(slotOf(pt.id))}</small></div>
            <label class="sr-only" for="pf-${esc(pt.id)}">Format for ${esc(pt.name)}</label>
            <select class="input" id="pf-${esc(pt.id)}"><option value="glb">GLB</option><option value="obj">OBJ</option><option value="stl">STL</option></select>
            <button class="btn btn-ghost btn-sm" data-act="pdl">${icon('download', 16)} Download</button></div>`).join('')}</div>`
          : '<div class="empty card">No parts installed yet. Add parts in Build.</div>'}</section>
      <section aria-labelledby="ex3"><h2 id="ex3">3. Import a RotorForge project</h2><p class="sec-sub">Load a <code>.rotorforge.json</code> file. It is added as a new project.</p>${importHtml(true)}</section>
      <section aria-labelledby="ex4"><h2 id="ex4">4. Preview</h2><p class="sec-sub">Preview the model that will be exported.</p>
        <div class="pv-wrap"><div class="pv" id="pv" role="img" aria-label="3D preview of export target"><div class="ph">Loading preview...</div></div>
          <div class="card" style="padding:16px;display:grid;gap:12px;align-content:start"><label class="field"><span>Preview target</span>
            <select class="input" id="pvt"><option value="">Whole project</option>${ids.map(pt => `<option value="${esc(pt.id)}">${esc(pt.name)}</option>`).join('')}</select></label>
            <p class="muted" style="margin:0;font-size:.85rem">Drag to orbit, scroll to zoom. Previews use the same geometry as GLB/OBJ/STL.</p></div></div></section>
      ${notesHtml()}`;
    wireImport();
    preview();
  }

  function importHtml(inner) {
    const z = `<div class="drop" id="drop" tabindex="0" role="button" aria-label="Choose a RotorForge project file to import">${icon('plus', 28)}<strong>Drop a project file here or click to choose</strong>
      <span class="muted">Accepts .json exported from RotorForge</span><input type="file" id="file" accept=".json,application/json" class="sr-only" tabindex="-1"></div>`;
    return inner ? z : `<section aria-labelledby="ex3"><h2 id="ex3">Import a RotorForge project</h2>${z}</section>`;
  }
  const notesHtml = () => `<section aria-labelledby="exn"><div class="notice"><h2 id="exn" style="display:flex;gap:8px;align-items:center">${icon('info')} Limitations &amp; notes</h2><ul class="notes">${NOTES.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div></section>`;

  function wireImport() {
    const drop = $('#drop', root), file = $('#file', root);
    if (!drop) return;
    const open = () => file.click();
    drop.onclick = open;
    drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); doImport(e.dataTransfer.files[0]); };
    file.onchange = () => { doImport(file.files[0]); file.value = ''; };
  }

  async function doImport(f) {
    if (!f) return;
    try {
      const d = ex.importProject(await f.text());
      if (parts) { // drop unknown part ids so the project stays valid
        const bad = [];
        for (const [k, v] of Object.entries(d.parts)) {
          if (k === 'sensors') d.parts.sensors = v.filter(id => parts.getPart(id) || (bad.push(id), false));
          else if (!parts.getPart(v)) { bad.push(v); delete d.parts[k]; }
        }
        if (bad.length) toast(`Skipped ${bad.length} unknown part(s)`, 'warn');
      }
      const np = store.createProject({ name: d.name, category: d.category, parts: d.parts, payloadG: d.payloadG, template: d.template });
      store.updateProject(x => { x.code = d.code; x.notes = d.notes; x.simRuns = d.simRuns; }, np.id);
      toast(`Imported "${d.name}"`, 'ok');
    } catch (e) { toast(e.message || 'Import failed', 'err'); }
  }

  async function preview() {
    const box = $('#pv', root); if (!box) return;
    const ph = () => $('.ph', box);
    if (!mdl?.createViewer) { ph().textContent = '3D preview unavailable (model module not loaded).'; return; }
    try {
      const sel = $('#pvt', root).value, p = store.project();
      disposeViewer();
      box.innerHTML = '';
      viewer = mdl.createViewer(box, { autoRotate: true });
      viewer.setObject(sel ? mdl.buildPartMesh(sel) : mdl.buildModel(p));
      viewer.resize?.();
    } catch (e) { box.innerHTML = `<div class="ph">Preview failed: ${esc(e.message)}</div>`; }
  }

  async function gen(fn, label) {
    try { return await fn(); }
    catch (e) { console.error(e); modal({ title: 'Export failed', body: `<p>Could not create the ${esc(label)} file.</p><p class="muted">${esc(e.message)}</p>` }); return null; }
  }

  root.addEventListener('change', e => { if (e.target.id === 'pvt') preview(); });
  root.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'new') { store.createProject(); return; }
    if (act === 'lib') return ctx.go('library');
    if (!ex) return;
    if (act === 'dl' || act === 'cp') {
      const id = b.closest('[data-f]').dataset.f, p = store.project();
      b.disabled = true;
      const r = await gen(() => ex.exportProject(p, id), id);
      b.disabled = false;
      if (!r || !alive) return;
      const s = kb(sizeOf(r.data)); sizes[id] = s;
      $('[data-size]', b.closest('[data-f]')).textContent = `${r.filename} · ${s}`;
      if (act === 'dl') download(r.filename, r.data, r.mime); else copyText(r.data);
      store.markExported();
    } else if (act === 'pdl') {
      const row = b.closest('[data-p]'), fmt = $('select', row).value;
      const r = await gen(() => ex.exportPart(row.dataset.p, fmt), fmt);
      if (r) { download(r.filename, r.data, r.mime); toast(`${r.filename} · ${kb(sizeOf(r.data))}`, 'ok'); store.markExported(); }
    }
  });

  const unsub = store.on(() => {
    const p = store.project(), s = p ? p.id + ':' + p.updatedAt : '';
    if (s !== sig) { sig = s; Object.keys(sizes).forEach(k => delete sizes[k]); if (alive && ready) draw(loadErrs); }
  });

  root.innerHTML = '<div class="page-head"><h1>Export</h1><p class="lead">Loading...</p></div>';
  load().then(errs => { if (!alive) return; ready = true; loadErrs = errs; const p = store.project(); sig = p ? p.id + ':' + p.updatedAt : ''; draw(errs); });

  return () => { alive = false; unsub(); disposeViewer(); };
}
