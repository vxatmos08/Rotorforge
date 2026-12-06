// RotorForge simulation engine — simplified point-mass + first-order attitude model.
// These are ESTIMATES for design exploration, not flight-certified predictions.
import { computeStats } from './calc.js';
import { getPart } from '../data/parts.js';

const G = 9.81, RHO = 1.2, BUDGET_MS = 1500, MAX_POINTS = 600;
const pd = (label, min, max, step, value, unit) => ({ label, min, max, step, value, unit });

// Shared parameter definitions (scenarios override the default value).
const C = {
  targetAlt: pd('Target altitude', 2, 60, 1, 10, 'm'),
  wind: pd('Steady wind', 0, 20, 0.5, 0, 'm/s'),
  gust: pd('Gust strength', 0, 12, 0.5, 0, 'm/s'),
  startPct: pd('Starting battery', 5, 100, 1, 100, '%'),
  failsafe: pd('Failsafe: land below', 0, 40, 1, 15, '%'),
  atS: pd('Event happens at', 3, 50, 1, 20, 's'),
  gradePct: pd('Slope grade', 0, 60, 1, 15, '%'),
  targetKmh: pd('Target speed', 2, 60, 1, 15, 'km/h'),
  roughness: pd('Terrain roughness', 0, 10, 0.5, 2, '/10'),
  towKg: pd('Payload / towed load', 0, 800, 10, 0, 'kg'),
};
const w = (k, v) => ({ ...C[k], value: v });
const D = ['drone'], GR = ['atv', 'utv'];

export const SCENARIOS = [
  { id: 'calm', name: 'Calm hover', icon: 'rotor', for: D, desc: 'Take off, climb and hold position in still air. The baseline check.',
    params: { targetAlt: w('targetAlt', 10), wind: w('wind', 0), startPct: w('startPct', 100) } },
  { id: 'gusty', name: 'Gusty wind', icon: 'wind', for: D, desc: 'Steady wind with random gusts pushing the aircraft around.',
    params: { targetAlt: w('targetAlt', 10), wind: w('wind', 6), gust: w('gust', 4), startPct: w('startPct', 100) } },
  { id: 'storm', name: 'Storm', icon: 'bolt', for: D, desc: 'Strong wind, heavy gusts, turbulence and rain soaking the airframe. A stress test, not a flight plan.',
    params: { targetAlt: w('targetAlt', 10), wind: w('wind', 13), gust: w('gust', 8), startPct: w('startPct', 100) } },
  { id: 'lowbat', name: 'Low battery', icon: 'alert', for: D, desc: 'Start with a tired pack: voltage sag cuts thrust and failsafe lands you below the threshold.',
    params: { targetAlt: w('targetAlt', 10), wind: w('wind', 2), startPct: w('startPct', 24), failsafe: w('failsafe', 15) } },
  { id: 'payload', name: 'Payload change', icon: 'cube', for: D, desc: 'Mass is added (or dropped) mid-flight. Does altitude hold recover?',
    params: { targetAlt: w('targetAlt', 10), wind: w('wind', 2), extraG: pd('Mass added (negative = dropped)', -500, 1500, 25, 250, 'g'), atS: w('atS', 20) } },
  { id: 'motorfail', name: 'Motor failure', icon: 'x', for: D, desc: 'One motor quits mid-flight. Quads usually cannot recover; hex and octo frames can limp home.',
    params: { targetAlt: w('targetAlt', 10), wind: w('wind', 2), atS: w('atS', 20) } },
  { id: 'gpsloss', name: 'GPS loss', icon: 'search', for: D, desc: 'GPS drops out. Without optical flow or lidar the position estimate drifts.',
    params: { targetAlt: w('targetAlt', 10), wind: w('wind', 4), atS: pd('GPS lost at', 3, 50, 1, 15, 's') } },
  { id: 'noise', name: 'IMU / baro noise', icon: 'info', for: D, desc: 'Noisy sensors add jitter to tilt and altitude. A barometer helps a lot.',
    params: { targetAlt: w('targetAlt', 10), wind: w('wind', 1), noise: pd('Sensor noise level', 1, 5, 0.5, 3, 'x') } },
  { id: 'atv-hill', name: 'Hill climb', icon: 'arrow', for: GR, desc: 'Climb a constant slope at a target speed. Checks power, torque and battery.',
    params: { gradePct: w('gradePct', 25), targetKmh: w('targetKmh', 12), towKg: w('towKg', 0), startPct: w('startPct', 100) } },
  { id: 'atv-rough', name: 'Rough terrain', icon: 'grid', for: GR, desc: 'Bumpy ground raises rolling resistance and rocks the chassis.',
    params: { roughness: w('roughness', 6), gradePct: w('gradePct', 5), targetKmh: w('targetKmh', 18), startPct: w('startPct', 100) } },
  { id: 'atv-lowbat', name: 'Low battery', icon: 'alert', for: GR, desc: 'Start with a low pack: sag reduces power and limp mode kicks in below 10%.',
    params: { gradePct: w('gradePct', 8), targetKmh: w('targetKmh', 15), startPct: w('startPct', 18) } },
  { id: 'atv-tow', name: 'Payload / towing', icon: 'swap', for: GR, desc: 'Carry or tow a heavy load up a modest slope.',
    params: { towKg: w('towKg', 250), gradePct: w('gradePct', 10), targetKmh: w('targetKmh', 12), startPct: w('startPct', 100) } },
];

export const DEFAULT_GAINS = { p: 0.05, i: 0.03, d: 0.06, posP: 2.0, posD: 3.0 };

export const DEFAULT_CONTROLLER = `// RotorForge controller (runs only inside this browser simulation).
// Called every simulation step. Return { throttle, tiltCmd }.
//   throttle : 0 .. 1        (how hard the motors push)
//   tiltCmd  : degrees       (positive leans toward +x; the aircraft accelerates that way)
//
// input = {
//   t, dt        time and step length (s)
//   alt, vz      measured altitude (m) and climb rate (m/s)
//   targetAlt    altitude we want right now (m)
//   posErr, vel  position error from home (m) and horizontal speed (m/s)
//   tilt         current lean angle (deg)
//   battery      remaining charge (%)
//   wind         steady wind estimate (m/s)
//   gains        { p, i, d, posP, posD, hover }  tune these with the sliders
// }

let integ = 0; // remembered between calls: the "I" in PID

function controller(input) {
  const g = input.gains;

  // 1) Altitude hold: PID on height error.
  const altErr = input.targetAlt - input.alt;
  integ = Math.max(-10, Math.min(10, integ + altErr * input.dt)); // clamp = anti-windup
  let throttle = g.hover + g.p * altErr + g.i * integ - g.d * input.vz;
  throttle /= Math.max(0.5, Math.cos(input.tilt * Math.PI / 180)); // leaning loses lift

  // 2) Position hold: lean against drift (P) and against speed (D).
  const tiltCmd = -(g.posP * input.posErr + g.posD * input.vel);

  return { throttle, tiltCmd };
}
`;

// ---------- helpers ----------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

function nativeController() {
  let integ = 0;
  return inp => {
    const g = inp.gains, e = inp.targetAlt - inp.alt;
    integ = clamp(integ + e * inp.dt, -10, 10);
    const th = (g.hover + g.p * e + g.i * integ - g.d * inp.vz) / Math.max(0.5, Math.cos(inp.tilt * Math.PI / 180));
    return { throttle: th, tiltCmd: -(g.posP * inp.posErr + g.posD * inp.vel) };
  };
}

function compile(src) {
  const f = new Function('"use strict";\n' + src + '\n;return typeof controller === "function" ? controller : null;')();
  if (typeof f !== 'function') throw new Error('Your code must define  function controller(input) { ... return { throttle, tiltCmd } }');
  return f;
}

function resolveParams(sc, given) {
  const out = {};
  for (const [k, def] of Object.entries(sc.params)) {
    let v = given?.[k]; if (v && typeof v === 'object') v = v.value;
    v = Number(v); if (v === null || !Number.isFinite(v) || given?.[k] == null) v = def.value;
    out[k] = clamp(v, def.min, def.max);
  }
  return out;
}

function sensorsOf(project) {
  const set = new Set();
  for (const id of project?.parts?.sensors || []) { try { const p = getPart(id); if (p?.specs?.provides) set.add(p.specs.provides); } catch {} }
  return set;
}

// Collects raw samples, decimates to <= MAX_POINTS.
function recorder() {
  const keys = ['alt', 'speed', 'tilt', 'battery', 'throttle', 'posErr', 'x'];
  const raw = { t: [], ...Object.fromEntries(keys.map(k => [k, []])) };
  return {
    push(t, o) { raw.t.push(t); for (const k of keys) raw[k].push(Number.isFinite(o[k]) ? o[k] : 0); },
    n: () => raw.t.length,
    out() {
      const n = raw.t.length, stride = Math.max(1, Math.ceil(n / MAX_POINTS)), idx = [];
      for (let i = 0; i < n; i += stride) idx.push(i);
      if (n && idx[idx.length - 1] !== n - 1) idx.push(n - 1);
      const r3 = v => Math.round(v * 1000) / 1000;
      const pick = a => idx.map(i => r3(a[i]));
      return { t: pick(raw.t), series: Object.fromEntries(keys.map(k => [k, pick(raw[k])])) };
    },
  };
}

function emptyResult(msg, note) {
  return { t: [], series: { alt: [], speed: [], tilt: [], battery: [], throttle: [], posErr: [], x: [] },
    events: [{ t: 0, level: 'err', msg }], error: null,
    summary: { outcome: 'failed', maxTilt: 0, minBattery: 0, flightTimeEstMin: 0, notes: [note || msg] } };
}

// ---------- public API ----------
export function simulate(project, opts = {}) {
  const rec = recorder();
  const res = { events: [], error: null, summary: { outcome: 'failed', maxTilt: 0, minBattery: 0, flightTimeEstMin: 0, notes: [] } };
  try {
    const sc = SCENARIOS.find(s => s.id === opts.scenarioId) || SCENARIOS[0];
    const st = computeStats(project);
    if (!project || !st || !st.complete) return emptyResult('Build is incomplete', 'Finish the build (' + ((st && st.missing) || []).join(', ') + ') before simulating.');
    const ground = project.category === 'atv' || project.category === 'utv';
    if (ground !== !sc.for.includes('drone')) return emptyResult('Scenario does not match this vehicle type', 'Pick a scenario made for ' + (ground ? 'ATV/UTV' : 'drone') + ' builds.');
    const P = resolveParams(sc, opts.params);
    const duration = clamp(Number(opts.duration) || 60, 5, 300), dt = clamp(Number(opts.dt) || 0.02, 0.005, 0.1);
    const rng = mulberry32(hashStr(sc.id + JSON.stringify(P)));
    const ctx = { project, st, sc, P, duration, dt, rng, rec, res, t0: performance.now(), ev(t, level, msg) { if (res.events.length < 60) res.events.push({ t: Math.round(t * 100) / 100, level, msg }); } };
    ground ? simGround(ctx) : simDrone(ctx, opts);
  } catch (e) {
    res.events.push({ t: 0, level: 'err', msg: 'Simulation error: ' + (e && e.message || e) });
    res.summary.outcome = 'failed'; res.summary.notes.push('The simulation hit an internal error; results may be partial.');
  }
  const o = rec.out();
  return { t: o.t, series: o.series, events: res.events.sort((a, b) => a.t - b.t), error: res.error, summary: res.summary };
}

// ---------- drone ----------
function simDrone(ctx, opts) {
  const { project, st, sc, P, duration, dt, rng, rec, res, ev } = ctx;
  const sens = sensorsOf(project);
  let fcBaro = false; try { fcBaro = !!getPart(project.parts.fc)?.specs?.hasBaro; } catch {}
  const hasBaro = fcBaro || sens.has('baro'), hasGps = sens.has('gps'), hasFlow = sens.has('optflow') || sens.has('lidar');
  const n = Math.max(1, st.motorCount || 4);
  const m0 = Math.max(0.05, st.massG / 1000), maxT = Math.max(0.1, st.maxThrustG / 1000 * G);
  const Ah = Math.max(0.1, (st.capacityMah || 1500) / 1000);
  const hoverI = st.hoverCurrentA > 0 ? st.hoverCurrentA : Math.max(1, (st.maxCurrentA || 20) * 0.2);
  const maxI = st.maxCurrentA > 0 ? st.maxCurrentA : hoverI * 5;
  const CdA = 0.01 + 0.00001 * st.massG;
  const tau = 0.06 + 0.04 * m0;
  const gains = { ...DEFAULT_GAINS, ...(opts.gains || {}), hover: clamp(m0 * G / maxT, 0.05, 0.95) };
  const noiseLvl = sc.id === 'noise' ? P.noise : 0.3;
  const sigA = 0.05 * noiseLvl * (hasBaro ? 1 : 3), sigT = 0.4 * noiseLvl, sigJ = 0.5 * noiseLvl * (hasBaro ? 1 : 1.2);
  const failsafe = P.failsafe ?? 15;
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, rng()))) * Math.cos(2 * Math.PI * rng());

  // controller (user code compiled once; native default as safe fallback)
  let ctl = nativeController(), userCtl = false;
  const src = opts.controllerSrc;
  if (typeof src === 'string' && src.trim()) {
    try { ctl = compile(src); userCtl = true; ev(0, 'info', 'Using your controller code.'); }
    catch (e) { res.error = 'Compile error: ' + (e && e.message || e); ev(0, 'err', res.error + ' Using the default controller instead.'); }
  }
  const fault = (t, why) => { res.error = res.error || why; ev(t, 'err', why + ' Default controller took over.'); ctl = nativeController(); userCtl = false; };

  let z = 0, vz = 0, x = 0, vx = 0, tilt = 0, used = 0, pct = P.startPct ?? 100;
  let cmdAlt = 0, altBias = 0, posBias = 0, gx = 0, gz = 0, gt = 0, curI = 0, sumI = 0, nI = 0;
  let landing = false, settled = false, airborne = false, ended = false, sunk = false;
  let maxTilt = 0, maxPos = 0, maxAltErr = 0, peakThr = 0, minPct = pct, crashed = false, landed = false, flipped = false;
  let lossLogged = false, tiltLogged = false, throtLogged = false, mfK = 0, extraM = 0;
  const stateless = { pl: false, mf: false, gps: false };
  const N = Math.floor(duration / dt);
  let t = 0, i = 0;
  for (; i <= N; i++) {
    t = i * dt;
    if ((i & 63) === 0 && performance.now() - ctx.t0 > BUDGET_MS) { ev(t, 'warn', 'Time budget exceeded; run stopped early.'); res.summary.notes.push('The run was cut short by the 1.5 s compute budget.'); break; }
    // scheduled scenario events
    if (sc.id === 'payload' && !stateless.pl && t >= P.atS) { stateless.pl = true; extraM = P.extraG / 1000; if (m0 + extraM < 0.05) extraM = 0.05 - m0; ev(t, 'warn', (extraM >= 0 ? 'Payload added: +' : 'Payload dropped: ') + Math.round(Math.abs(extraM * 1000)) + ' g'); }
    if (sc.id === 'motorfail' && t >= P.atS) { if (!stateless.mf) { stateless.mf = true; ev(t, 'err', 'Motor failure: one of ' + n + ' motors stopped.'); } mfK = Math.min(1, (t - P.atS) / 0.3); }
    const gpsLost = sc.id === 'gpsloss' && t >= P.atS;
    if (gpsLost && !stateless.gps) { stateless.gps = true; ev(t, 'warn', hasFlow ? 'GPS lost: holding position on optical flow/lidar.' : 'GPS lost: no flow/lidar sensor, position estimate will drift.'); }
    const gpsOK = hasGps && !gpsLost;
    const storm = sc.id === 'storm';
    const mass = (m0 + extraM) * (storm ? 1 + 0.06 * Math.min(1, t / 10) : 1);

    // environment
    const tauG = 2, kG = Math.sqrt(2 * dt / tauG);
    gx += -gx / tauG * dt + (P.gust || 0) * 0.5 * kG * gauss();
    gz += -gz / 1.0 * dt + (P.gust || 0) * 0.12 * Math.sqrt(2 * dt) * gauss() * (storm ? 1.6 : 1);
    gt += -gt / 0.8 * dt + (P.gust || 0) * 0.35 * Math.sqrt(2 * dt / 0.8) * gauss();
    const wind = (P.wind || 0) + gx;

    // sensor model
    if (!hasBaro) altBias += -altBias / 8 * dt + 0.25 * noiseLvl * Math.sqrt(2 * dt / 8) * gauss();
    const biasRate = gpsOK ? 0 : (hasFlow ? 0.15 : 1.2);
    if (!gpsOK) posBias += (hasFlow ? 0.02 : 0.12) * (P.wind || 0) * dt + biasRate * Math.sqrt(dt) * gauss();
    const altM = z + altBias + sigA * gauss();
    const vzM = vz + sigA * 2 * gauss();
    const posM = x + posBias + (gpsOK ? 0.15 : 0.05) * gauss();
    const velM = vx + 0.05 * gauss();
    const tiltM = tilt + sigT * gauss();

    // commanded altitude: ramp up at 2 m/s, down at 1.5 m/s in failsafe
    if (pct <= failsafe && !landing && airborne) { landing = true; ev(t, 'warn', 'Battery at ' + Math.round(pct) + '%: failsafe landing started.'); }
    if (landing) cmdAlt = Math.max(0, cmdAlt - 1.5 * dt); else cmdAlt = Math.min(P.targetAlt, cmdAlt + 2 * dt);

    // controller
    let thr, cmd;
    const input = { t, dt, alt: altM, vz: vzM, targetAlt: cmdAlt, posErr: posM, vel: velM, tilt: tiltM, battery: pct, wind: P.wind || 0, gains: { ...gains } };
    try {
      const r = ctl(input);
      if (!r || typeof r !== 'object' || !Number.isFinite(r.throttle) || !Number.isFinite(r.tiltCmd)) throw new Error('Controller returned a non-numeric throttle/tiltCmd (got ' + (r && typeof r === 'object' ? JSON.stringify(r) : String(r)) + ').');
      thr = r.throttle; cmd = r.tiltCmd;
    } catch (e) {
      if (userCtl) fault(t, 'Runtime error in your controller: ' + (e && e.message || e));
      else { ctl = nativeController(); }
      const r = ctl(input); thr = r.throttle; cmd = r.tiltCmd;
    }
    thr = clamp(thr, 0, 1); cmd = clamp(cmd, -35, 35);
    if (landing) { if (cmd !== cmd) cmd = 0; }

    // power & thrust
    const soc = clamp(pct / 100, 0, 1);
    const ir = Math.min(0.2, 0.005 * curI / Ah);
    const vf = Math.max(0.5, 0.82 + 0.18 * Math.sqrt(soc) - ir);
    let scale = vf * vf;
    if (pct <= 0) scale *= 0.25;
    const thrustFactor = 1 - mfK / n;
    const T = thr * maxT * scale * thrustFactor;
    const dist = mfK * (n <= 4 ? 110 : n <= 6 ? 6 : 3);
    curI = Math.min(maxI, hoverI * Math.pow(T / (m0 * G), 1.5) + 0.3);
    used += curI * dt / 3.6; // mAh
    if (airborne || z > 0) { sumI += curI; nI++; }
    pct = (P.startPct ?? 100) - used / (Ah * 1000) * 100;
    minPct = Math.min(minPct, pct);

    // attitude
    const tiltTarget = cmd + dist + gt;
    tilt += (tiltTarget - tilt) * dt / tau + sigJ * Math.sqrt(dt) * gauss() * 2;

    // translation
    const rad = tilt * Math.PI / 180, ct = Math.max(0, Math.cos(rad));
    const rel = vx - wind, rv = vz - gz;
    const ax = T * Math.sin(rad) / mass - 0.5 * RHO * CdA * rel * Math.abs(rel) / mass;
    const az = T * ct / mass - G - 0.5 * RHO * CdA * 2 * rv * Math.abs(rv) / mass;
    if (z <= 0 && az < 0 && vz <= 0) { vz = 0; z = 0; vx = 0; } else { vz += az * dt; vx += ax * dt; z += vz * dt; x += vx * dt; }
    if (z > 0.5) airborne = true;
    if (z <= 0 && vz < 0) {
      const imp = -vz; z = 0; vz = 0;
      if (airborne) {
        ended = true;
        if (imp > 3) { crashed = true; ev(t, 'err', 'Crash: hit the ground at ' + imp.toFixed(1) + ' m/s.'); }
        else if (landing) { landed = true; ev(t, 'ok', 'Touched down gently (' + imp.toFixed(1) + ' m/s).'); }
        else { crashed = true; ev(t, 'err', 'Unplanned touchdown: could not stay airborne (' + imp.toFixed(1) + ' m/s).'); }
      }
    }

    // metrics
    const at = Math.abs(tilt);
    if (!flipped && at > 80) { flipped = true; ev(t, 'err', 'Flipped: tilt passed 80 degrees.'); }
    if (!tiltLogged && at > 30) { tiltLogged = true; ev(t, 'warn', 'Tilt exceeded 30 degrees (' + at.toFixed(0) + ').'); }
    if (!throtLogged && thr > 0.95 && airborne) { throtLogged = true; ev(t, 'warn', 'Motors at full throttle: no thrust reserve left.'); }
    maxTilt = Math.max(maxTilt, at); if (airborne) { maxPos = Math.max(maxPos, Math.abs(x)); peakThr = Math.max(peakThr, thr); }
    if (!settled && cmdAlt >= P.targetAlt && Math.abs(z - P.targetAlt) < 1 && Math.abs(vz) < 0.7) { settled = true; ev(t, 'info', 'Reached target altitude.'); }
    if (settled && !landing && !stateless.mf) maxAltErr = Math.max(maxAltErr, Math.abs(z - cmdAlt));
    if (settled && !landing && stateless.mf && mfK >= 1) maxAltErr = Math.max(maxAltErr, Math.abs(z - cmdAlt));
    if (!lossLogged && pct <= 0) { lossLogged = true; ev(t, 'err', 'Battery empty: thrust collapsing.'); }
    if (!sunk && airborne && z < 1 && vz < -2 && !landing) { sunk = true; ev(t, 'warn', 'Falling toward the ground.'); }

    rec.push(t, { alt: z, speed: Math.hypot(vx, vz), tilt, battery: clamp(pct, 0, 100), throttle: thr * 100, posErr: x, x });
    if (ended) break;
    if (Math.abs(x) > 150) { ev(t, 'err', 'Flyaway: more than 150 m from home.'); break; }
  }

  // summary
  const notes = [];
  let outcome = 'stable';
  const degrade = m => { if (outcome === 'stable') outcome = 'degraded'; notes.push(m); };
  const fail = m => { outcome = 'failed'; notes.push(m); };
  if (crashed || flipped) fail(flipped ? 'The aircraft flipped over and lost control.' : 'The aircraft came down hard or could not stay in the air.');
  if (Math.abs(x) > 150) fail('The aircraft drifted far away (flyaway).');
  if (pct <= 0 && !landed) fail('The battery ran out before landing.');
  if (outcome !== 'failed') {
    if (landing) degrade('Battery hit the failsafe level, so the mission ended with an automatic landing.');
    if (!settled) degrade('The aircraft never reached the target altitude within the run.');
    if (maxTilt > 30) degrade('It had to lean hard (' + maxTilt.toFixed(0) + ' degrees); little margin for more wind.');
    const posAid = hasGps || hasFlow;
    if (maxPos > (posAid ? 5 : 25)) degrade('Position wandered up to ' + maxPos.toFixed(1) + ' m from where it should hold.');
    else if (!posAid && maxPos > 2) notes.push('No GPS or optical flow: drifted ' + maxPos.toFixed(1) + ' m. Fine for pilot-flown FPV builds; add GPS for autonomous position hold.');
    if (maxAltErr > 2) degrade('Altitude varied by up to ' + maxAltErr.toFixed(1) + ' m while holding.');
    if (peakThr > 0.95) degrade('Motors hit full throttle: almost no thrust reserve.');
    if (minPct < 10) degrade('Battery got below 10%.');
  }
  if (outcome === 'stable') notes.push('The aircraft held altitude and position within comfortable limits.');
  const avgI = nI ? sumI / nI : 0;
  const est = crashed || flipped ? t / 60 : avgI > 0.1 ? Math.min(999, 0.8 * Ah / avgI * 60) : st.flightMin || 0;
  Object.assign(res.summary, { outcome, maxTilt: +maxTilt.toFixed(1), minBattery: +clamp(minPct, 0, 100).toFixed(1), flightTimeEstMin: +est.toFixed(1), notes,
    maxPosErr: +maxPos.toFixed(2), maxAltErr: +maxAltErr.toFixed(2), peakThrottle: +peakThr.toFixed(2), motorCount: n, hasGps, hasBaro, hasFlow, kind: 'drone', userCode: userCtl });
}

// ---------- ATV / UTV ----------
function simGround(ctx) {
  const { project, st, sc, P, duration, dt, rng, rec, res, ev } = ctx;
  let power = 3000, travel = 100, wheelIn = 24;
  try { power = getPart(project.parts.drive)?.specs?.powerW || power; travel = getPart(project.parts.suspension)?.specs?.travelMm ?? travel; wheelIn = getPart(project.parts.wheel)?.specs?.diameterIn || wheelIn; } catch {}
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, rng()))) * Math.cos(2 * Math.PI * rng());
  const tow = P.towKg || 0, mass = Math.max(20, st.massG / 1000 + tow);
  const vmax = Math.max(2, (st.topSpeedKmh || 30) / 3.6), vt = Math.min((P.targetKmh ?? 15) / 3.6, vmax);
  const energyWh = (st.voltage > 0 && st.capacityMah > 0) ? st.voltage * st.capacityMah / 1000 : Math.max(200, (st.rangeKm || 30) * 25);
  const rough = sc.id === 'atv-rough' ? P.roughness : (P.roughness ?? 0.5);
  const theta = Math.atan((P.gradePct || 0) / 100), slopeDeg = theta * 180 / Math.PI;
  const crr = 0.03 + 0.012 * rough, CdA = 0.8, damp = 1 / (1 + travel / 120);
  let v = 0, dist = 0, pct = P.startPct ?? 100, minPct = pct, integ = 0, wob = 0, stall = 0, limp = false, ended = false;
  let maxTilt = 0, sumP = 0, nP = 0, sumV = 0, nV = 0, maxLag = 0, stalled = false, tipped = false, lowLogged = false, shortLogged = false, t = 0;
  const N = Math.floor(duration / dt);
  for (let i = 0; i <= N; i++) {
    t = i * dt;
    if ((i & 63) === 0 && performance.now() - ctx.t0 > BUDGET_MS) { ev(t, 'warn', 'Time budget exceeded; run stopped early.'); res.summary.notes.push('The run was cut short by the 1.5 s compute budget.'); break; }
    const soc = clamp(pct / 100, 0, 1);
    let avail = power * (0.8 + 0.2 * Math.sqrt(soc));
    if (pct < 10 && !limp) { limp = true; ev(t, 'warn', 'Battery below 10%: limp mode limits power to 40%.'); }
    if (limp) avail *= 0.4;
    if (pct <= 0) avail = 0;
    // speed controller (PI)
    const e = vt - v; integ = clamp(integ + e * dt, -3, 3);
    const thr = clamp(0.25 * e + 0.15 * integ + 0.1, 0, 1);
    const fMax = Math.min(avail / Math.max(v, 0.8), mass * G * 0.8);
    let F = thr * fMax * clamp((vmax - v) / (0.1 * vmax), 0, 1);
    const fres = mass * G * (crr * Math.cos(theta) + Math.sin(theta)) + 0.5 * RHO * CdA * v * v;
    v = Math.max(0, v + (F - fres) / mass * dt);
    const dv = v * dt; dist += dv;
    const pel = Math.max(0, F * v) / 0.85 + 50;
    pct -= pel * dt / 3600 / energyWh * 100; minPct = Math.min(minPct, pct);
    sumP += pel; nP++; sumV += v; nV++;
    wob += -wob / 0.5 * dt + rough * (0.5 + 0.15 * v) * damp * Math.sqrt(2 * dt / 0.5) * gauss();
    const tiltV = slopeDeg + wob; maxTilt = Math.max(maxTilt, Math.abs(tiltV));
    maxLag = Math.max(maxLag, vt * t - dist);
    if (t > 3 && v < 0.3 && thr > 0.9) stall += dt; else stall = Math.max(0, stall - dt);
    if (!stalled && stall > 3) { stalled = true; ev(t, 'err', 'Stalled: not enough power/traction for this slope and load.'); ended = true; }
    if (!tipped && Math.abs(tiltV) > 35) { tipped = true; ev(t, 'err', 'Tip-over risk: pitch passed 35 degrees.'); ended = true; }
    if (!lowLogged && pct < 20) { lowLogged = true; ev(t, 'warn', 'Battery below 20%.'); }
    if (!shortLogged && t > 8 && v < 0.75 * vt) { shortLogged = true; ev(t, 'warn', 'Falling short of target speed (' + (v * 3.6).toFixed(1) + ' km/h).'); }
    if (pct <= 0) { ev(t, 'err', 'Battery empty: vehicle stopped.'); ended = true; }
    rec.push(t, { alt: dist * Math.sin(theta), speed: v, tilt: tiltV, battery: clamp(pct, 0, 100), throttle: thr * 100, posErr: vt * t - dist, x: dist * Math.cos(theta) });
    if (ended) break;
  }
  const avgV = nV ? sumV / nV : 0, avgP = nP ? sumP / nP : 1;
  const notes = []; let outcome = 'stable';
  if (stalled || tipped || pct <= 0) { outcome = 'failed'; notes.push(stalled ? 'The vehicle stalled: it does not have enough power or traction for this load and slope.' : tipped ? 'The slope plus bumps pushed the vehicle past a safe tipping angle.' : 'The battery ran out.'); }
  else {
    const d = m => { outcome = 'degraded'; notes.push(m); };
    if (avgV < 0.75 * vt) d('Average speed was only ' + (avgV * 3.6).toFixed(1) + ' km/h versus a ' + (vt * 3.6).toFixed(0) + ' km/h target.');
    if (minPct < 20) d('Battery dropped below 20%.');
    if (limp) d('Limp mode (reduced power) was triggered by low battery.');
    if (maxTilt > 25) d('Pitch reached ' + maxTilt.toFixed(0) + ' degrees: close to the tipping limit.');
  }
  if (outcome === 'stable') notes.push('The vehicle kept its target speed with comfortable margin.');
  const hours = (energyWh * 0.9) / Math.max(1, avgP);
  Object.assign(res.summary, { outcome, maxTilt: +maxTilt.toFixed(1), minBattery: +clamp(minPct, 0, 100).toFixed(1), flightTimeEstMin: +Math.min(999, (stalled || tipped ? t / 60 : hours * 60)).toFixed(1), notes,
    maxPosErr: +maxLag.toFixed(1), avgSpeedKmh: +(avgV * 3.6).toFixed(1), kind: 'ground', stalled, userCode: false });
}
