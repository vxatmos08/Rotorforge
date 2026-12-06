// Top-down line drawing of a build, generated from its own parts: arm count, prop size and ducts for
// drones; body and wheels for ground vehicles. Tiny inline SVG, so it costs nothing on slow connections.
import { getPart } from './data/parts.js';

const r1 = v => Math.round(v * 10) / 10;

function drone(parts) {
  const frame = getPart(parts.frame), prop = getPart(parts.prop);
  const n = frame?.specs?.armCount || 4;
  const wb = frame?.specs?.wheelbaseMm || 220;
  const propIn = prop?.specs?.diameterIn || frame?.specs?.maxPropIn || 5;
  const ducted = /cine|whoop/.test(parts.frame || '');
  const L = 36;                                    // arm length in drawing units
  const maxR = L * Math.sin(Math.PI / n) - 1.5;    // props never overlap each other
  const r = Math.max(9, Math.min(maxR, (propIn * 25.4 / 2) * (L / (wb / 2))));
  const start = n === 4 ? Math.PI / 4 : 0;
  const tips = Array.from({ length: n }, (_, i) => {
    const a = start + (i * 2 * Math.PI) / n - Math.PI / 2;
    return [60 + L * Math.cos(a), 60 + L * Math.sin(a)];
  });
  const arms = tips.map(([x, y]) => `<line x1="60" y1="60" x2="${r1(x)}" y2="${r1(y)}" class="t-arm"/>`).join('');
  const discs = tips.map(([x, y]) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" class="t-prop${ducted ? ' t-duct' : ''}"/>`).join('');
  const hubs = tips.map(([x, y]) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="3.4" class="t-hub"/>`).join('');
  const body = n > 4
    ? '<circle cx="60" cy="60" r="13" class="t-body"/>'
    : '<rect x="51" y="45" width="18" height="30" rx="5" class="t-body"/>';
  return `${discs}${arms}${body}${hubs}<path d="M55 ${n > 4 ? 44 : 41} h10 l-5 -6z" class="t-nose"/>`;
}

function ground(parts, category) {
  const seats = category === 'utv' ? '<rect x="44" y="50" width="13" height="14" rx="3" class="t-seat"/><rect x="63" y="50" width="13" height="14" rx="3" class="t-seat"/>'
    : '<rect x="53" y="48" width="14" height="22" rx="5" class="t-seat"/>';
  const w = (x, y) => `<rect x="${x}" y="${y}" width="12" height="22" rx="4" class="t-wheel"/>`;
  return `${w(26, 22)}${w(82, 22)}${w(26, 76)}${w(82, 76)}<rect x="36" y="24" width="48" height="72" rx="12" class="t-body"/>${seats}<path d="M55 20 h10 l-5 -6z" class="t-nose"/>`;
}

/** Inline SVG for a project or template ({category, parts}). ghost=true draws a dashed placeholder. */
export function aircraft(build, { size = 120, ghost = false } = {}) {
  const parts = build?.parts || {};
  const category = build?.category || 'drone';
  const inner = category === 'drone' ? drone(parts) : ground(parts, category);
  return `<svg class="thumb${ghost ? ' thumb-ghost' : ''}" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true" focusable="false">${inner}</svg>`;
}

export const thumbCss = `
.thumb{display:block;flex:none}
.thumb .t-arm{stroke:var(--navy);stroke-width:5;stroke-linecap:round}
.thumb .t-prop{fill:color-mix(in srgb,var(--blue) 12%,transparent);stroke:color-mix(in srgb,var(--blue) 55%,transparent);stroke-width:1.2}
.thumb .t-duct{stroke:var(--navy);stroke-width:3.2;fill:color-mix(in srgb,var(--blue) 8%,transparent)}
.thumb .t-hub{fill:var(--ink)}
.thumb .t-body{fill:var(--navy)}
.thumb .t-nose{fill:var(--blue)}
.thumb .t-wheel{fill:var(--ink)}
.thumb .t-seat{fill:var(--blue-50)}
.thumb-ghost *{fill:none!important;stroke:var(--line)!important;stroke-width:1.5!important;stroke-dasharray:4 3}
`;
