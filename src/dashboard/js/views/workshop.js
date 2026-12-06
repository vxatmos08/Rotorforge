// Flight lab: the detailed assembly workshop and worker-backed flight simulator (React), hosted inside the dashboard.
import { css } from '../ui.js';

css('workshop', `
:root[data-route=workshop] #view{padding:0;max-width:none}
@media (max-width:760px){:root[data-route=workshop] #view{padding:0 0 calc(72px + env(safe-area-inset-bottom))}}
.v-workshop .rf-app{min-height:100vh}
/* The workshop keeps its own typography: undo the dashboard's global heading/paragraph rules. */
.rf-app h1,.rf-app h2,.rf-app h3,.rf-app h4,.rf-flight h1,.rf-flight h2,.rf-flight h3{color:inherit;font-family:inherit;letter-spacing:inherit}
.rf-app a,.rf-flight a{color:inherit}
`);

export async function render(root) {
  root.classList.add('v-workshop');
  const host = document.createElement('div');
  root.appendChild(host);
  const { mountLab } = await import('../../../app/lab.tsx');
  const unmount = mountLab(host);
  return () => { unmount(); root.classList.remove('v-workshop'); };
}
