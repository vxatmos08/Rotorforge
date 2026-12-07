// Tiny shared UI helpers. No framework.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Inject a view's stylesheet once.
export function css(id, text) {
  if (document.getElementById('css-' + id)) return;
  const s = document.createElement('style'); s.id = 'css-' + id; s.textContent = text; document.head.appendChild(s);
}

// toast(msg, kind, action?) — action {label, onClick} adds one button (e.g. Undo) and keeps the toast up longer.
export function toast(msg, kind = 'info', action = null) {
  let wrap = $('#toasts');
  if (!wrap) { wrap = document.createElement('div'); wrap.id = 'toasts'; wrap.setAttribute('aria-live', 'polite'); document.body.appendChild(wrap); }
  const t = document.createElement('div'); t.className = 'toast toast-' + kind;
  const text = document.createElement('span'); text.textContent = msg; t.appendChild(text);
  const timer = setTimeout(() => t.remove(), action ? 7000 : 3600);
  if (action) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'toast-act'; b.textContent = action.label;
    b.addEventListener('click', () => { clearTimeout(timer); t.remove(); action.onClick(); });
    t.appendChild(b);
  }
  wrap.appendChild(t);
}

// modal({title, body: htmlString, actions:[{label, kind:'primary'|'ghost', onClick(close, dialogEl)}], wide})
export function modal({ title, body = '', actions = [{ label: 'Close', kind: 'ghost' }], wide = false }) {
  const d = document.createElement('dialog');
  d.className = 'modal' + (wide ? ' modal-wide' : '');
  d.innerHTML = `<div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn" data-x aria-label="Close">${icon('x')}</button></div>
    <div class="modal-body">${body}</div>
    <div class="modal-actions">${actions.map((a, i) => `<button class="btn btn-${a.kind || 'ghost'}" data-a="${i}">${esc(a.label)}</button>`).join('')}</div>`;
  document.body.appendChild(d);
  const close = () => { d.close(); d.remove(); };
  d.addEventListener('click', e => {
    if (e.target === d || e.target.closest('[data-x]')) return close();
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = actions[+b.dataset.a]; a.onClick ? a.onClick(close, d) : close();
  });
  d.addEventListener('cancel', e => { e.preventDefault(); close(); });
  d.showModal();
  return { el: d, close };
}

// Download a file; falls back to a copy dialog when the sandbox blocks downloads.
export function download(filename, data, mime = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Downloading ' + filename, 'ok');
  } catch { toast('Download blocked here — use Copy instead', 'warn'); }
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied to clipboard', 'ok'); return true; }
  catch { toast('Clipboard blocked — select the text and copy manually', 'warn'); return false; }
}

export const fmt = {
  g: v => v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 1 : 2) + ' kg' : Math.round(v) + ' g',
  usd: v => '$' + Math.round(v || 0).toLocaleString('en-US'),
  n: (v, d = 1) => Number(v).toFixed(d),
  min: v => isFinite(v) ? v.toFixed(1) + ' min' : '—',
  date: t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
};

// Inline SVG icon set (stroke icons, 24px grid). icon(name, size?)
const P = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  folder: 'M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  cube: 'M12 2l9 5v10l-9 5-9-5V7zM12 22V12M21 7l-9 5-9-5',
  wind: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8',
  book: 'M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z',
  download: 'M12 3v12M7 10l5 5 5-5M4 19h16',
  check: 'M5 12l5 5L20 7',
  alert: 'M12 3l10 18H2zM12 10v4M12 17v.5',
  x: 'M6 6l12 12M18 6L6 18',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4',
  plus: 'M12 5v14M5 12h14',
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 4h4v16H7zM13 4h4v16h-4z',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  info: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 11v6M12 7.5v.5',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  github: 'M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22',
  menu: 'M4 6h16M4 12h16M4 18h16',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
  swap: 'M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  rotor: 'M12 12m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 10C10 6 6 4 3 5M14 12c4-2 6-6 5-9M12 14c2 4 6 6 9 5M10 12c-4 2-6 6-5 9',
};
export const icon = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n] || P.info}"/></svg>`;
