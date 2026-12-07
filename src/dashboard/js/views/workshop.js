// Flight lab: the detailed assembly workshop and worker-backed flight simulator (React), hosted inside the dashboard.
// The bench starts empty. A project designed in Build is brought onto it as the nearest lab model.
import { css, esc, icon } from '../ui.js';
import { TEMPLATES } from '../data/parts.js';
import { labMatch } from '../labmatch.js';
import { aircraft, thumbCss } from '../thumb.js';

css('workshop', thumbCss + `
:root[data-view=workshop] #view{padding:0;max-width:none}
@media (max-width:760px){:root[data-view=workshop] #view{padding:0 0 calc(72px + env(safe-area-inset-bottom))}}
.v-workshop .rf-app{min-height:100vh}
/* The workshop keeps its own typography: undo the dashboard's global heading/paragraph rules. */
.rf-app h1,.rf-app h2,.rf-app h3,.rf-app h4,.rf-flight h1,.rf-flight h2,.rf-flight h3{color:inherit;font-family:inherit;letter-spacing:inherit}
.rf-app a,.rf-flight a{color:inherit}

/* Empty bench: a quiet workbench grid, nothing on it until a build is brought in. */
.lab-start{min-height:100vh;display:grid;place-items:center;padding:clamp(20px,5vw,56px);
  background-color:var(--bg);
  background-image:linear-gradient(var(--line) 1px,transparent 1px),linear-gradient(90deg,var(--line) 1px,transparent 1px);
  background-size:40px 40px;background-position:center}
.lab-start-card{width:min(680px,100%);padding:clamp(22px,4vw,36px)}
.lab-start h1{margin:0 0 10px}
.lab-start .lead{margin:0 0 20px;color:var(--muted);max-width:62ch}
.lab-start .lead b{color:var(--ink)}
.lab-flow{list-style:none;margin:0 0 24px;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.lab-flow li{display:flex;gap:10px;align-items:flex-start;padding:12px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--card);font-size:.875rem;line-height:1.4}
.lab-flow .n{display:grid;place-items:center;flex:none;width:24px;height:24px;border-radius:50%;background:var(--blue-50);color:var(--blue-600);font-weight:700;font-size:.8rem}
.lab-flow .here{border-color:var(--blue);background:var(--blue-50)}
.lab-flow .here .n{background:var(--blue);color:#fff}
.lab-start h2{margin:0 0 10px;font-size:1.05rem}
.lab-bring{list-style:none;margin:0 0 20px;padding:0;display:grid;gap:8px}
.lab-bring button{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:12px;align-items:center;width:100%;min-height:60px;padding:8px 14px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--card);color:var(--ink);font:inherit;text-align:left;cursor:pointer;transition:border-color .15s,background .15s}
.lab-bring button:hover{border-color:var(--blue);background:var(--blue-50)}
.lab-bring small{display:block;color:var(--muted);font-size:.8rem}
.lab-bring .go{color:var(--blue-600);font-weight:600;font-size:.875rem;display:flex;align-items:center;gap:6px}
.lab-start .notice{margin:0 0 20px}
.lab-start .acts{display:flex;flex-wrap:wrap;gap:10px}
@media (max-width:640px){.lab-flow{grid-template-columns:1fr}.lab-bring button{grid-template-columns:40px minmax(0,1fr)}.lab-bring .go{display:none}}
`);

export async function render(root, ctx) {
  const { store } = ctx;
  root.classList.add('v-workshop');
  let cleanup = null;

  const linked = () => {
    const p = store.project(store.get().labProjectId);
    return p && labMatch(p).ok ? p : null;
  };

  async function draw() {
    if (cleanup) { cleanup(); cleanup = null; }
    root.innerHTML = '';
    const project = linked();
    if (project) await mountBench(project); else drawStart();
  }

  function drawStart() {
    const all = store.get().projects;
    const fits = all.filter(p => labMatch(p).ok).slice(0, 4);
    const cur = store.project();
    const curMiss = cur && !labMatch(cur).ok ? labMatch(cur) : null;
    root.innerHTML = `<section class="lab-start" aria-labelledby="lab-h">
      <div class="card lab-start-card">
        <h1 id="lab-h">Flight lab</h1>
        <p class="lead"><b>Build</b> and the <b>Flight lab</b> do different jobs. Build is where you design: pick real parts and check they fit, what it weighs and how long it flies. The Flight lab is where you put that design together on a 3D workbench: fit each part, wire it, bench-test it, then fly it.</p>
        <ol class="lab-flow" aria-label="How it fits together">
          <li><span class="n">1</span><span>Design it in Build</span></li>
          <li class="here" aria-current="step"><span class="n">2</span><span>Assemble, wire and test it here</span></li>
          <li><span class="n">3</span><span>Fly it, then test it in Simulate or ship it with Export</span></li>
        </ol>
        ${fits.length ? `<h2>Bring a build onto the bench</h2>
        <ul class="lab-bring">${fits.map(p => { const m = labMatch(p); return `<li><button type="button" data-bring="${esc(p.id)}" aria-label="Bring in ${esc(p.name)}, as the lab's ${esc(m.model.size)} quad">${aircraft(p, { size: 44 })}<span><b>${esc(p.name)}</b><small>Opens as the lab's ${esc(m.model.size)} quad</small></span><span class="go">Bring in ${icon('arrow', 16)}</span></button></li>`; }).join('')}</ul>` : ''}
        ${curMiss ? `<div class="notice" role="note">${icon('info', 18)}<span><b>${esc(cur.name)} can't come in yet.</b> ${esc(curMiss.reason)}</span></div>` : ''}
        <div class="acts">
          <button type="button" class="btn ${fits.length ? '' : 'btn-primary'}" data-go-build>${icon('cube', 18)}${fits.length ? 'Design a new build' : 'Go to Build'}</button>
          <button type="button" class="btn btn-ghost" data-starter>${icon('play', 18)}Try the 5-inch starter</button>
        </div>
      </div>
    </section>`;
    root.querySelector('[data-go-build]').onclick = () => ctx.go('build');
    root.querySelector('[data-starter]').onclick = () => {
      const t = TEMPLATES.find(x => x.id === 'tpl-fpv5');
      const names = new Set(store.get().projects.map(x => x.name));
      let name = t.name, i = 2; while (names.has(name)) name = `${t.name} (${i++})`;
      const p = store.createProject({ name, category: t.category, parts: structuredClone(t.parts), payloadG: t.payloadG || 0, template: t.id });
      store.sendToLab(p.id); draw();
    };
    root.querySelectorAll('[data-bring]').forEach(b => { b.onclick = () => { store.sendToLab(b.dataset.bring); draw(); }; });
    root.querySelector('h1').focus?.();
  }

  async function mountBench(project) {
    const match = labMatch(project);
    const host = document.createElement('div');
    root.appendChild(host);
    const { mountLab } = await import('../../../app/lab.tsx');
    cleanup = mountLab(host, {
      buildId: match.model.id,
      linked: { projectName: project.name, parts: match.parts },
      nextSteps: [
        { label: 'Test it in Simulate', href: '#simulate' },
        { label: 'Ship it with Export', href: '#export' },
      ],
      onChangeBuild: () => { store.set({ labProjectId: null }); draw(); },
    });
  }

  await draw();
  return () => { if (cleanup) cleanup(); root.classList.remove('v-workshop'); };
}
