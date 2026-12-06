// Procedural 3D models + viewer. 1 unit = 100 mm (mm * 0.01). No external assets.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

let PD = {};
try { PD = await import('../data/parts.js'); } catch (e) { console.error('[model] parts.js unavailable', e); }
const RoomEnv = RoomEnvironment;
const getPart = id => { try { return id ? PD.getPart?.(id) || null : null; } catch { return null; } };

const S = 0.01, TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- primitives (all args in mm) ----------
const solid = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c || '#8a94a6', metalness: .35, roughness: .5, ...o });
const ghost = () => { const m = new THREE.MeshBasicMaterial({ color: 0x5b82ff, wireframe: true, transparent: true, opacity: .5 }); m.userData.ghost = true; return m; };
const pm = (P, o) => P ? solid(P.color, o) : ghost();
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x * S, y * S, z * S); o.castShadow = o.receiveShadow = true; return o; };
const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w * S, h * S, d * S), m, x, y, z);
const cyl = (r, h, m, x, y, z, seg = 24, rb = r) => mesh(new THREE.CylinderGeometry(r * S, rb * S, h * S, seg), m, x, y, z);
const mk = (slot, partId = null, name = slot) => { const g = new THREE.Group(); g.name = name; g.userData = { slot, partId }; return g; };
function tube(a, b, r, m, seg = 10) {
  const A = new THREE.Vector3(...a).multiplyScalar(S), B = new THREE.Vector3(...b).multiplyScalar(S), d = B.clone().sub(A);
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r * S, r * S, d.length(), seg), m);
  o.position.copy(A).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); o.castShadow = true; return o;
}
function carbonTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d');
  x.fillStyle = '#14161b'; x.fillRect(0, 0, 32, 32);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const a = (i + j) % 2; x.fillStyle = a ? '#2b2f38' : '#1d2027'; x.fillRect(i * 8, j * 8, 8, 8);
    x.fillStyle = '#3d4350'; a ? x.fillRect(i * 8, j * 8 + 3, 8, 2) : x.fillRect(i * 8 + 3, j * 8, 2, 8);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const carbon = P => { if (!P) return ghost(); const t = carbonTex(); return new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: t, metalness: .35, roughness: .4, clearcoat: .6, clearcoatRoughness: .3 }); };

// ---------- drone parts ----------
const GP = 26; // plate gap (mm)
const layout = F => { const sp = F?.specs || {}; return { n: [4, 6, 8].includes(sp.armCount) ? sp.armCount : 4, R: (sp.wheelbaseMm || 220) / 2, th: sp.armThickMm || 4, st: sp.stackMm || 30.5 }; };

function frameGroup(F, L) {
  const g = mk('frame', F?.id), m = carbon(F), { n, R, th, st } = L;
  const aw = clamp(R * .1, 6, 20), pr = Math.min(Math.max(st * 1.6, R * .3), R * .75);
  for (let i = 0; i < n; i++) {
    const a = (i + .5) * TAU / n, arm = new THREE.Group(); arm.rotation.y = a - Math.PI / 2;
    arm.add(box(R, th, aw, m, R / 2, 0, 0), cyl(aw * .75, th, m, R, 0, 0, 20));
    g.add(arm);
  }
  const plate = (r, y, h) => { const p = cyl(r, h, m, 0, y, 0, 8); p.rotation.y = TAU / 16; return p; };
  g.add(plate(pr, 0, th), plate(pr * .85, GP, 2));
  const gold = F ? solid('#c9a24a', { metalness: .9, roughness: .3 }) : ghost();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(2.5, GP, gold, sx * st / 2, GP / 2, sz * st / 2, 10));
  return g;
}
function motorGroup(P, th) {
  const s = String(P?.specs?.stator || '2207'), d = +s.slice(0, 2) || 22, h = +s.slice(2) || 7, g = mk('motor', P?.id);
  const dark = P ? solid('#20242c', { metalness: .5 }) : ghost(), cu = P ? solid('#b4703a', { metalness: .8, roughness: .35 }) : ghost();
  const bm = pm(P, { metalness: .75, roughness: .28 }); let y = th / 2;
  g.add(cyl(d * .42, 3, dark, 0, y + 1.5, 0, 20)); y += 3;
  g.add(cyl(d * .34, h * .7, cu, 0, y + h * .35, 0, 20));
  const bh = h + 2; g.add(cyl(d / 2 + 1.2, bh, bm, 0, y + 1 + bh / 2, 0, 28));
  y += 1 + bh;
  g.add(cyl(d * .3, .6, dark, 0, y + .3, 0, 20), cyl(2.2, 7, solid('#aab2c0', { metalness: .9 }), 0, y + 3.5, 0, 10), cyl(4, 3, P ? solid('#c9a24a', { metalness: .9 }) : ghost(), 0, y + 5, 0, 6));
  return { g, top: y + 6.5 };
}
function propGroup(P, dir, tag) {
  const sp = P?.specs || {}, dia = (sp.diameterIn || 5) * 25.4, nb = sp.blades || 2, pitch = sp.pitchIn || 4, g = mk('prop', P?.id);
  const spin = new THREE.Group(); spin.userData.spin = dir * 25; g.add(spin);
  const m = P ? solid(P.color, { roughness: .4, metalness: .1, side: THREE.DoubleSide }) : ghost();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(dia / 2 * S, 48), new THREE.MeshBasicMaterial({ color: P ? P.color : 0x5b82ff, transparent: true, opacity: P ? .1 : .06, side: THREE.DoubleSide, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; disc.raycast = () => {}; spin.add(disc);
  spin.add(cyl(5, 7, m, 0, 1, 0, 16));
  const L = dia / 2 - 4, c = clamp(dia * .09, 4, 16), sh = new THREE.Shape();
  sh.moveTo(0, -c * .35); sh.lineTo(L * .55, -c * .5); sh.quadraticCurveTo(L * 1.03, -c * .45, L, 0);
  sh.quadraticCurveTo(L * .98, c * .35, L * .6, c * .4); sh.lineTo(0, c * .3); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 1.2, bevelEnabled: false }); geo.scale(S, S, S); geo.rotateX(-Math.PI / 2);
  const ang = clamp(Math.atan(pitch * 25.4 / (TAU * .375 * dia)), .1, .5);
  for (let k = 0; k < nb; k++) {
    const holder = new THREE.Group(); holder.rotation.y = k * TAU / nb;
    const b = new THREE.Mesh(geo, m); b.position.x = 4 * S; b.rotation.x = dir * ang; b.castShadow = true; holder.add(b); spin.add(holder);
  }
  return g;
}
function board(P, slot, y, st, color, kind) {
  const g = mk(slot, P?.id), bs = (P?.specs?.stackMm || st) + 6, m = P ? solid(P.color || color, { metalness: .2, roughness: .6 }) : ghost();
  const dk = P ? solid('#15171c') : ghost();
  g.add(box(bs, 1.6, bs, m, 0, y, 0));
  if (kind === 'esc') { for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(7, 1.6, 5, dk, sx * bs * .25, y + 1.6, sz * bs * .22)); g.add(cyl(3, 8, P ? solid('#444b58') : ghost(), bs * .32, y + 4.8, -bs * .1, 12)); }
  else { g.add(box(7, 1.2, 7, dk, 0, y + 1.4, 0), box(8, 3, 6, P ? solid('#b7bfcc', { metalness: .9 }) : ghost(), 0, y + 1.5, bs / 2)); }
  return g;
}
function batteryDims(sp) {
  const cells = sp.cells || 4, Wh = (sp.capacityMah || 1500) * cells * 3.7 / 1000;
  const w = clamp(10 + cells * 6, 12, 60), h = clamp(8 + cells * 4.5, 8, 48);
  return { w, h, len: clamp(Wh * 3570 / (w * h), 20, 190) };
}
function batteryGroup(P, y0, ground) {
  const sp = P?.specs || { cells: 4, capacityMah: 1500 }, { w, h, len } = batteryDims(sp), g = mk('battery', P?.id);
  const m = pm(P, { roughness: .35, metalness: .05 }), dk = P ? solid('#14161b', { roughness: .8 }) : ghost();
  const y = y0 + h / 2 + 1.5;
  g.add(box(w, 1.5, len * .6, dk, 0, y0 + .8, 0), box(w, h, len, m, 0, y, 0));
  if (P) { g.add(box(w * .7, .4, len * .55, solid('#e9edf5', { roughness: .6 }), 0, y + h / 2 + .2, 0)); for (const sz of [-.28, .28]) g.add(box(w + 1.8, h + 1.8, 9, solid('#e2641b', { roughness: .8 }), 0, y, sz * len)); }
  g.add(box(9, 6, 8, P ? solid('#e8c21a') : ghost(), 0, y, -len / 2 - 4), tube([0, y, -len / 2 - 8], [0, y - h / 2 - 2, -len / 2 - 22], 1.4, dk));
  return { g, len, top: y + h / 2 };
}
function cameraGroup(P, pr) {
  const type = P?.specs?.type || 'FPV', g = mk('camera', P?.id), m = pm(P, { metalness: .4, roughness: .5 });
  const dk = P ? solid('#20242c') : ghost(), glass = P ? solid('#070a14', { metalness: .9, roughness: .05 }) : ghost(), inner = new THREE.Group();
  const [w, h, d, lr] = { FPV: [20, 20, 18, 6], HD: [40, 30, 28, 13], Thermal: [40, 40, 34, 15], Gimbal: [30, 8, 30, 10] }[type] || [20, 20, 18, 6];
  const lens = (r, z, y = 0) => { const a = cyl(r + 1.5, 4, dk, 0, y, z - 2, 20), b = cyl(r, 5, glass, 0, y, z, 20); a.rotation.x = b.rotation.x = Math.PI / 2; inner.add(a, b); };
  if (type === 'Gimbal') {
    inner.add(box(w, h, d, m, 0, -4, 0), cyl(22, 2, dk, 0, -12, 0, 20), mesh(new THREE.SphereGeometry(18 * S, 24, 16), m, 0, -30, 0));
    lens(9, 16, -30); g.position.set(0, 0, 0); g.add(inner); g.position.z = pr * .5 * S; return g;
  }
  inner.add(box(w, h, d, m, 0, 0, 0)); for (const s of [-1, 1]) inner.add(box(2, h + 6, d * .8, dk, s * (w / 2 + 1), 0, 0));
  lens(lr, d / 2 + 2); inner.rotation.x = -.45; inner.position.set(0, (GP - 4) * S, (pr * .85 + d / 2) * S); g.add(inner); return g;
}
function sensorGroup(P, mnt, k = 1) {
  const g = mk('sensors', P.id), m = solid(P.color, { metalness: .3 }), dk = solid('#15171c', { roughness: .6 }), gl = solid('#070a14', { metalness: .9, roughness: .05 });
  const type = P.specs?.provides;
  if (type === 'gps') g.add(cyl(1.5, 34, solid('#aab2c0'), 0, 17, 0, 8), cyl(15, 6, dk, 0, 37, 0, 28), cyl(11, .6, m, 0, 40.3, 0, 28));
  else if (type === 'lidar') g.add(cyl(15, 20, dk, 0, -10, 0, 28), cyl(16, 3, m, 0, -1.5, 0, 28), cyl(15.3, 6, gl, 0, -10, 0, 28));
  else if (type === 'rangefinder') g.add(box(18, 6, 10, m, 0, -3, 0), ...[-5, 5].map(x => cyl(3.5, 3, gl, x, -7, 0, 14)));
  else if (type === 'optflow') g.add(box(14, 1.6, 14, m, 0, -3, 0), cyl(3, 4, gl, 0, -5, 0, 14));
  else if (type === 'obstacle') { g.add(box(56, 4, 4, dk, 0, 0, 0)); for (const s of [-1, 1]) { const e = box(12, 10, 8, m, s * 22, 0, 0), l = cyl(3.5, 3, gl, s * 22, 0, 5, 14); l.rotation.x = Math.PI / 2; g.add(e, l); } }
  else g.add(box(8, 2, 8, m, 0, 0, 0), cyl(2, 2, dk, 0, 2, 0, 10));
  g.position.set(mnt[0] * S, mnt[1] * S, mnt[2] * S); g.scale.setScalar(k); return g;
}
function payloadGroup(g0) {
  const g = mk('payload', null), m = solid('#d98200', { roughness: .6, metalness: .1 }), dk = solid('#15171c');
  const w = 40 + g0 * .05, h = 25 + g0 * .02, d = w * 1.2, y = -(h / 2 + 30);
  g.add(box(w, h, d, m, 0, y, 0), box(w * .8, 2, d * .8, solid('#f0b24a'), 0, y + h / 2 + .5, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(tube([sx * w * .35, y + h / 2, sz * d * .35], [sx * 12, -4, sz * 12], 1, dk, 6));
  return g;
}

function buildDrone(root, P, sens, project, single) {
  const want = s => !single || single === s, L = layout(P('frame')), { n, R, th, st } = L;
  const pr = Math.min(Math.max(st * 1.6, R * .3), R * .75);
  if (want('frame')) root.add(frameGroup(P('frame'), L));
  const pos = single ? [{ x: 0, z: 0 }] : Array.from({ length: n }, (_, i) => { const a = (i + .5) * TAU / n; return { x: R * Math.sin(a), z: R * Math.cos(a) }; });
  pos.forEach((p, i) => {
    let top = th / 2 + 4;
    if (want('motor')) { const { g, top: t } = motorGroup(P('motor'), th); g.position.set(p.x * S, 0, p.z * S); root.add(g); top = t; }
    if (want('prop')) { const g = propGroup(P('prop'), i % 2 ? -1 : 1); g.position.set(p.x * S, (single === 'prop' ? 0 : top + 2) * S, p.z * S); root.add(g); }
  });
  if (want('esc')) root.add(board(P('esc'), 'esc', 7, st, '#1d6b3f', 'esc'));
  if (want('fc')) root.add(board(P('fc'), 'fc', 15, st, '#2b3f6b', 'fc'));
  let bl = 80;
  if (want('battery')) { const b = batteryGroup(P('battery'), GP + 1); bl = b.len; root.add(b.g); }
  if (want('camera')) root.add(cameraGroup(P('camera'), pr));
  const front = pr * .85 + 20;
  const mnt = { gps: [0, GP + 1, -(bl / 2 + 16)], lidar: [0, -4, 0], rangefinder: [0, -3, 24], optflow: [0, -3, -26], obstacle: [0, 2, front + 8], baro: [16, GP + 2, -10], compass: [-16, GP + 2, -10] };
  if (want('sensors')) sens.forEach(s => root.add(sensorGroup(s, mnt[s.specs?.provides] || [0, GP + 3, 14], 1)));
  if (!single && project.payloadG > 0) root.add(payloadGroup(project.payloadG));
}

// ---------- ground vehicles ----------
function wheelGroup(P, W, ww, x, z) {
  const g = mk('wheel', P?.id), tire = P ? solid('#1a1d23', { roughness: .95, metalness: 0 }) : ghost(), rim = pm(P, { metalness: .7, roughness: .3 });
  const R = W / 2, t = Math.min(ww * .18, R * .2), w = new THREE.Group();
  w.add(cyl(R, ww - 2 * t, tire, 0, 0, 0, 32));
  for (const s of [-1, 1]) { const tr = mesh(new THREE.TorusGeometry((R - t) * S, t * S, 10, 32), tire, 0, s * (ww / 2 - t), 0); tr.rotation.x = Math.PI / 2; w.add(tr); }
  const nb = 16, bl = TAU * R / nb * .55;
  for (let k = 0; k < nb; k++) { const a = k * TAU / nb, b = box(Math.min(18, R * .12), ww * .88, bl, tire, Math.cos(a) * (R - 2), 0, Math.sin(a) * (R - 2)); b.rotation.y = -a; w.add(b); }
  w.add(cyl(R * .58, ww * .92, rim, 0, 0, 0, 24), cyl(R * .2, ww * 1.0, P ? solid('#aab2c0', { metalness: .9 }) : ghost(), 0, 0, 0, 12));
  w.rotation.z = Math.PI / 2; g.add(w); g.position.set(x * S, R * S, z * S); return g;
}
function seatMesh(m, x, y, z) {
  const s = new THREE.Group(); s.add(box(260, 70, 260, m, 0, 0, 0)); const b = box(260, 300, 60, m, 0, 170, -130); b.rotation.x = -.2; s.add(b);
  s.position.set(x * S, y * S, z * S); return s;
}
function buildGround(root, P, sens, project, cat, single) {
  const want = s => !single || single === s, C = P('chassis'), sp = C?.specs || {}, wb = sp.wheelbaseMm || (cat === 'utv' ? 1500 : 1200);
  const wc = sp.wheelCount === 6 ? 6 : 4, seats = sp.seats || (cat === 'utv' ? 2 : 1), wh = P('wheel');
  const W = (wh?.specs?.diameterIn || sp.maxWheelIn || 10) * 25.4, ww = (wh?.specs?.widthIn || 6) * 25.4;
  const track = Math.max(wb * .62, ww * 2 + 300), y0 = W / 2 + 25, hl = wb * .4, hw = clamp(track * .24, 120, 600);
  const zs = wc === 6 ? [wb / 2, 0, -wb / 2] : [wb / 2, -wb / 2], tr = clamp(wb * .012, 8, 18);
  const dk = solid('#20242c', { metalness: .5 });
  if (want('chassis')) {
    const g = mk('chassis', C?.id), m = pm(C, { metalness: .6, roughness: .4 }), T = (a, b, r = tr) => g.add(tube(a, b, r, m));
    for (const s of [-1, 1]) T([s * hw, y0, -hl], [s * hw, y0, hl]);
    for (const z of [-hl, 0, hl]) T([-hw, y0, z], [hw, y0, z]);
    if (cat === 'utv') {
      const y1 = y0 + wb * .42;
      for (const s of [-1, 1]) { for (const z of [-hl * .7, hl * .2]) T([s * hw, y0, z], [s * hw, y1, z]); T([s * hw, y1, -hl * .7], [s * hw, y1, hl * .2]); T([s * hw, y0, hl * .85], [s * hw, y1 * .85, hl * .2]); T([s * hw, y0, -hl * .7], [s * hw, y1 * .7, -hl]); }
      for (const z of [-hl * .7, hl * .2]) T([-hw, y1, z], [hw, y1, z]);
      g.add(box(hw * 2.3, 80, hl * .7, m, 0, y0 + 60, hl * .8));
    } else {
      T([0, y0, hl * .7], [0, y0 + wb * .22, hl * .5], tr * 1.2); T([-hw * 1.2, y0 + wb * .22, hl * .5], [hw * 1.2, y0 + wb * .22, hl * .5], tr * .9);
      g.add(box(hw * 2.4, 90, hl * .7, m, 0, y0 + 65, hl * .55), box(hw * 2.4, 40, hl * .6, m, 0, y0 + 70, -hl * .85));
    }
    const sm = C ? solid('#2a2f3a', { roughness: .85, metalness: 0 }) : ghost();
    if (cat === 'utv' || seats > 1) for (let i = 0; i < seats; i++) g.add(seatMesh(sm, (i % 2 ? 1 : -1) * hw * .45, y0 + 95, -Math.floor(i / 2) * hl * .5 - hl * .1));
    else { const s1 = seatMesh(sm, 0, y0 + 95, -hl * .2); s1.scale.set(.8, .7, 1.1); g.add(s1); }
    root.add(g);
  }
  if (want('wheel') || want('suspension')) {
    const pts = single ? [[1, 0]] : zs.flatMap(z => [[-1, z], [1, z]]);
    for (const [sx, z] of pts) {
      const x = single ? 0 : sx * track / 2;
      if (want('wheel')) root.add(wheelGroup(wh, W, ww, x, z));
      if (want('suspension')) {
        const S2 = P('suspension'), g = mk('suspension', S2?.id), m = S2 ? solid('#3b4252', { metalness: .6 }) : ghost(), sp2 = S2 ? solid(S2.color || '#e2641b', { roughness: .5 }) : ghost();
        const a = [sx * hw * .9, W * .85, z], b = [sx * (track / 2 - ww / 2 - 10), W * .5, z], at = (t) => a.map((v, i) => v + (b[i] - v) * t);
        g.add(tube(a, b, 9, m), tube(at(.25), at(.75), 14, sp2, 14), tube([sx * hw * .9, y0, z], a, 6, m, 6)); root.add(g);
      }
    }
  }
  if (want('drive')) {
    const D = P('drive'), g = mk('drive', D?.id), zr = zs[zs.length - 1], m = pm(D, { metalness: .6 }), mt = cyl(70, 220, m, 0, y0 + 50, zr * .8, 28);
    mt.rotation.z = Math.PI / 2; g.add(mt, tube([-track / 2, W / 2, zr], [track / 2, W / 2, zr], 12, dk)); root.add(g);
  }
  if (want('battery')) {
    const B = P('battery'), sp3 = B?.specs || { cells: 14, capacityMah: 20000 }, Wh = (sp3.capacityMah || 20000) * (sp3.cells || 14) * 3.7 / 1000;
    const g = mk('battery', B?.id), len = clamp(Wh * 1.2, 220, hl * 1.4); g.add(box(hw * 1.3, 60, len, pm(B, { roughness: .4, metalness: .1 }), 0, y0 + 30, hl * .05)); root.add(g);
  }
  if (want('controller')) { const K = P('controller'), g = mk('controller', K?.id); g.add(box(140, 50, 100, pm(K, { roughness: .6 }), 0, y0 + 40, hl * .55)); root.add(g); }
  if (want('sensors')) {
    const k = clamp(wb / 300, 2, 5), top = cat === 'utv' ? y0 + wb * .42 : y0 + wb * .24;
    const mnt = { gps: [0, top, -hl * .6], lidar: [0, y0 + 140, hl + 40], rangefinder: [0, y0 + 60, hl + 80], optflow: [0, y0 - 10, hl * .3], obstacle: [0, y0 + 140, hl + 90], baro: [hw * .5, y0 + 55, 0], compass: [-hw * .5, y0 + 55, 0] };
    sens.forEach(s => root.add(sensorGroup(s, single ? [0, 0, 0] : mnt[s.specs?.provides] || [0, top, 0], k)));
  }
}

export function buildModel(project, opts = {}) {
  const root = new THREE.Group(); root.name = 'model';
  const pp = project?.parts || {}, cat = project?.category || 'drone';
  const P = k => getPart(pp[k]), sens = (pp.sensors || []).map(getPart).filter(Boolean);
  (cat === 'drone' ? buildDrone : (r, p, s, pr, single) => buildGround(r, p, s, pr, cat, single))(root, P, sens, project || {}, opts.single);
  const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()), mx = Math.max(size.x, size.y, size.z);
  if (mx > 7) root.scale.setScalar(7 / mx);
  return root;
}
export function buildPartMesh(partId) {
  const P = getPart(partId);
  if (!P) { const g = new THREE.Group(); g.add(box(60, 30, 60, ghost())); return g; }
  const parts = P.slot === 'sensors' ? { sensors: [P.id] } : { [P.slot]: P.id };
  return buildModel({ category: P.categories?.[0] || 'drone', parts, payloadG: 0 }, { single: P.slot });
}

// ---------- viewer ----------
function disposeObj(o) {
  o.traverse(m => {
    if (!m.isMesh) return;
    m.geometry?.dispose();
    for (const mat of [m.material, m.userData.orig]) if (mat) { mat.map?.dispose(); mat.dispose(); }
  });
}

export function createViewer(container, { autoRotate = false } = {}) {
  const cs = getComputedStyle(document.documentElement), cvar = (n, d) => cs.getPropertyValue(n).trim() || d;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const dom = renderer.domElement; dom.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none';
  dom.setAttribute('role', 'img'); dom.setAttribute('aria-label', '3D model viewer. Drag to orbit, scroll to zoom, click a part to select it.');
  container.appendChild(dom);

  const scene = new THREE.Scene();
  let bgTex = null, fogCol = new THREE.Color('#eef3ff');
  try {
    const c = document.createElement('canvas'); c.width = 2; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, cvar('--blue-50', '#e6eeff')); g.addColorStop(1, cvar('--bg', '#f4f7ff')); x.fillStyle = g; x.fillRect(0, 0, 2, 256);
    const px = x.getImageData(0, 255, 1, 1).data; fogCol = new THREE.Color().setRGB(px[0] / 255, px[1] / 255, px[2] / 255, THREE.SRGBColorSpace);
    bgTex = new THREE.CanvasTexture(c); bgTex.colorSpace = THREE.SRGBColorSpace; scene.background = bgTex;
  } catch { scene.background = fogCol; }
  scene.fog = new THREE.Fog(fogCol, 25, 80);
  let pm0 = null, envRT = null;
  try { if (RoomEnv) { pm0 = new THREE.PMREMGenerator(renderer); envRT = pm0.fromScene(new RoomEnv(), .04); scene.environment = envRT.texture; } } catch {}
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8fa3c9, .7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(5, 9, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0x9db8ff, .7); rim.position.set(-6, 3, -5); scene.add(rim);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: .2 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const grid = new THREE.GridHelper(60, 60, 0x7f9bdc, 0xb7c6ea); grid.material.transparent = true; grid.material.opacity = .45; scene.add(grid);

  const camera = new THREE.PerspectiveCamera(40, 1, .05, 300); camera.position.set(4, 3, 5);
  const controls = new OrbitControls(camera, dom);
  Object.assign(controls, { enableDamping: true, dampingFactor: .08, minDistance: .8, maxDistance: 40, maxPolarAngle: Math.PI * .495, autoRotate, autoRotateSpeed: .8 });

  let obj = null, fitted = false, spin = false, wire = false, hl = null, hlMeshes = [], onPickFn = null, home = null, raf = 0, disposed = false;
  const spinners = [];

  function fit(box) {
    const c = box.getCenter(new THREE.Vector3()), r = box.getBoundingSphere(new THREE.Sphere()).radius || 1;
    const d = r / Math.sin(THREE.MathUtils.degToRad(20)) * 1.05;
    camera.position.copy(c).add(new THREE.Vector3(.8, .6, 1).normalize().multiplyScalar(d)); controls.target.copy(c); controls.update();
    home = { p: camera.position.clone(), t: c.clone() };
    sun.shadow.camera.left = sun.shadow.camera.bottom = -r * 1.8; sun.shadow.camera.right = sun.shadow.camera.top = r * 1.8;
    sun.shadow.camera.far = r * 12; sun.shadow.camera.updateProjectionMatrix();
    sun.position.copy(c).add(new THREE.Vector3(r * 1.5, r * 3, r * 2)); sun.target.position.copy(c);
  }
  const clearHl = () => { hlMeshes.forEach(m => { m.material.dispose(); m.material = m.userData.orig; delete m.userData.orig; }); hlMeshes = []; };
  function applyWire() { obj?.traverse(m => { if (m.isMesh) for (const mat of [m.material, m.userData.orig]) if (mat && !mat.userData.ghost && !(mat.transparent && mat.depthWrite === false)) mat.wireframe = wire; }); }
  function highlight(slot) {
    hl = slot || null; clearHl(); if (!hl || !obj) return;
    obj.traverse(o => {
      if (!o.isGroup || o.userData?.slot !== hl) return;
      o.traverse(m => {
        if (!m.isMesh || m.userData.orig || (m.material.transparent && m.material.depthWrite === false)) return;
        const c = m.material.clone(); m.userData.orig = m.material;
        if ('emissive' in c) { c.emissive.set(0x1f5eff); c.emissiveIntensity = .55; } else { c.color.set(0x3d7bff); c.opacity = .95; }
        m.material = c; hlMeshes.push(m);
      });
    });
  }
  function setObject(g) {
    if (obj) { clearHl(); scene.remove(obj); disposeObj(obj); }
    obj = g || null; spinners.length = 0; if (!obj) return;
    scene.add(obj); obj.traverse(o => { if (o.userData?.spin) spinners.push(o); });
    const box = new THREE.Box3().setFromObject(obj); ground.position.y = grid.position.y = box.min.y - .01;
    applyWire(); highlight(hl); if (!fitted) { fitted = true; fit(box); }
  }
  function resize() {
    const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();

  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  function pick(e) {
    if (!obj) return null; const r = dom.getBoundingClientRect();
    ptr.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ptr, camera);
    for (const h of ray.intersectObject(obj, true)) { let o = h.object; while (o && !o.userData?.slot) o = o.parent; if (o) return o; }
    return null;
  }
  let down = null, mv = false;
  const onDown = e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; };
  const onUp = e => {
    if (!down) return; const d = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null;
    if (d < 6 && dt < 600) { const o = pick(e); onPickFn?.(o ? o.userData.slot : null, o); }
  };
  const onMove = e => { if (mv || e.pointerType !== 'mouse' || e.buttons) return; mv = true; requestAnimationFrame(() => { mv = false; if (!disposed) dom.style.cursor = pick(e) ? 'pointer' : 'grab'; }); };
  dom.addEventListener('pointerdown', onDown); dom.addEventListener('pointerup', onUp); dom.addEventListener('pointermove', onMove);

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), .05);
    if (spin) spinners.forEach(o => { o.rotation.y += o.userData.spin * dt; });
    controls.update(); if (container.clientWidth) renderer.render(scene, camera);
  });

  return {
    scene, camera, renderer, controls, setObject, highlight, resize,
    onPick(fn) { onPickFn = fn; return () => { if (onPickFn === fn) onPickFn = null; }; },
    setSpin(on) { spin = !!on; },
    setWireframe(on) { wire = !!on; applyWire(); },
    setAutoRotate(on) { controls.autoRotate = !!on; },
    resetView() { if (!obj) return; fitted = true; fit(new THREE.Box3().setFromObject(obj)); },
    dispose() {
      disposed = true; renderer.setAnimationLoop(null); ro.disconnect();
      dom.removeEventListener('pointerdown', onDown); dom.removeEventListener('pointerup', onUp); dom.removeEventListener('pointermove', onMove);
      if (obj) { clearHl(); disposeObj(obj); scene.remove(obj); obj = null; }
      [ground, grid].forEach(o => { o.geometry.dispose(); o.material.dispose(); });
      bgTex?.dispose(); envRT?.dispose(); pm0?.dispose();
      controls.dispose(); renderer.dispose(); try { renderer.forceContextLoss(); } catch {} dom.remove();
    },
  };
}
