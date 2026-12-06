// Physics-lite performance estimates. Simplified, not a substitute for test-stand data.
import { getPart, SLOTS } from '../data/parts.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = v => (Number.isFinite(+v) ? +v : 0);

function slotParts(project) {
  const parts = (project && project.parts) || {};
  const out = {};
  for (const s of SLOTS[project?.category] || SLOTS.drone) {
    if (s.multi) out[s.key] = (Array.isArray(parts[s.key]) ? parts[s.key] : []).map(getPart).filter(Boolean);
    else out[s.key] = parts[s.key] ? getPart(parts[s.key]) : null;
  }
  return out;
}

// Thrust multiplier from prop fit, blade count and cell count (relative to motor's rated condition).
export function thrustFactors(motor, prop, cells) {
  let fit = 0.8;
  if (prop) {
    const { propMinIn: lo, propMaxIn: hi } = motor.specs;
    const d = prop.specs.diameterIn, mid = (lo + hi) / 2, span = Math.max(0.5, hi - lo);
    fit = 1 - 0.25 * Math.min(1, Math.abs(d - mid) / span);
    if (d < lo - 0.01 || d > hi + 0.01) fit *= 0.75;
    fit *= 1 + (prop.specs.blades - 3) * 0.03;
  }
  const volt = cells ? clamp(Math.pow(cells / motor.specs.cellsMax, 1.2), 0.1, 1.5) : 0.6;
  return { fit, volt };
}

function empty(project) {
  return { massG: 0, payloadG: num(project?.payloadG), motorCount: 0, maxThrustG: 0, twr: 0, hoverThrottle: 0, hoverCurrentA: 0, maxCurrentA: 0,
    voltage: 0, capacityMah: 0, flightMin: 0, mixedFlightMin: 0, maxSpeedKmh: 0, windToleranceMs: 0, priceUsd: 0, complete: false, missing: [],
    rangeKm: 0, topSpeedKmh: 0, maxGradePct: 0 };
}

function missingSlots(project, p) {
  return (SLOTS[project.category] || SLOTS.drone).filter(s => s.required && !p[s.key]).map(s => s.label);
}

function droneStats(project, p, r) {
  const { frame, motor, prop, esc, fc, battery, camera } = p;
  const n = frame ? frame.specs.armCount : 0;
  r.motorCount = n;
  r.massG = [frame, esc, fc, battery, camera, ...p.sensors].reduce((a, x) => a + (x ? x.massG : 0), 0)
    + n * ((motor?.massG || 0) + (prop?.massG || 0)) + r.payloadG;
  r.priceUsd = [frame, esc, fc, battery, camera, ...p.sensors].reduce((a, x) => a + (x ? x.price : 0), 0) + n * ((motor?.price || 0) + (prop?.price || 0));
  if (battery) { r.voltage = battery.specs.cells * 3.7; r.capacityMah = battery.specs.capacityMah; }
  if (!frame || !motor) return;
  const { fit, volt } = thrustFactors(motor, prop, battery?.specs.cells);
  r.maxThrustG = n * motor.specs.maxThrustG * fit * volt;
  r.maxCurrentA = n * motor.specs.maxCurrentA * volt * 1.0;
  r.twr = r.maxThrustG / Math.max(1, r.massG);
  const frac = clamp(r.massG / Math.max(1, r.maxThrustG), 0, 1);
  r.hoverThrottle = Math.sqrt(frac);                       // thrust ~ throttle^2
  r.hoverCurrentA = n * motor.specs.maxCurrentA * Math.pow(r.hoverThrottle, 3) * 1.2 + 0.4; // power ~ thrust^1.5, +losses +avionics
  if (battery) {
    r.flightMin = (r.capacityMah * 0.8) / (r.hoverCurrentA * 1000) * 60;
    r.mixedFlightMin = r.flightMin * 0.6;
  }
  if (r.twr > 1) {
    const tilt = Math.acos(1 / r.twr), w = frame.specs.wheelbaseMm;
    r.maxSpeedKmh = Math.min(160, Math.min(45, 22 + 0.06 * w) * Math.sqrt(Math.tan(tilt)));
    const sf = 0.45 + 0.55 * Math.sqrt(Math.min(1, r.massG / 3000));
    r.windToleranceMs = clamp(4 * Math.sqrt(r.twr - 1) * sf, 0, 20);
  }
}

function groundStats(project, p, r) {
  const { chassis, drive, wheel, battery, controller, suspension } = p;
  const wc = chassis ? chassis.specs.wheelCount : 4;
  const wheelsM = (wheel?.massG || 0) * wc;
  r.massG = [chassis, drive, battery, controller, suspension, ...p.sensors].reduce((a, x) => a + (x ? x.massG : 0), 0) + wheelsM + r.payloadG;
  r.priceUsd = [chassis, drive, battery, controller, suspension, ...p.sensors].reduce((a, x) => a + (x ? x.price : 0), 0) + (wheel?.price || 0) * wc;
  if (battery) { r.voltage = battery.specs.cells * 3.7; r.capacityMah = battery.specs.capacityMah; }
  if (drive) r.maxCurrentA = drive.specs.powerW / drive.specs.voltage;
  const kg = Math.max(1, r.massG / 1000);
  if (battery) {
    const wh = (r.capacityMah / 1000) * r.voltage;
    r.rangeKm = (wh * 0.85) / (0.15 * kg + 1.5);
  }
  if (drive) {
    const isUtv = project.category === 'utv', cdA = isUtv ? 1.4 : 0.9, crr = 0.04, pw = drive.specs.powerW * 0.85;
    let lo = 0, hi = 60; // m/s
    for (let i = 0; i < 40; i++) { const v = (lo + hi) / 2; (0.5 * 1.2 * cdA * v ** 3 + crr * kg * 9.81 * v > pw ? (hi = v) : (lo = v)); }
    r.topSpeedKmh = Math.min(isUtv ? 70 : 90, lo * 3.6);
    if (wheel) {
      const rad = wheel.specs.diameterIn * 0.0254 / 2, F = drive.specs.torqueNm * 4 * 0.85 / rad;
      const f = clamp(Math.min(F / (kg * 9.81), 0.6) - 0.04, 0, 0.99);
      r.maxGradePct = Math.min(100, Math.tan(Math.asin(f)) * 100);
    }
  }
}

export function computeStats(project) {
  const r = empty(project);
  try {
    if (!project || !project.parts) { r.missing = ['Parts']; return r; }
    const p = slotParts(project);
    r.missing = missingSlots(project, p);
    r.complete = r.missing.length === 0;
    if (project.category === 'drone' || !project.category) droneStats(project, p, r); else groundStats(project, p, r);
    for (const k of Object.keys(r)) if (typeof r[k] === 'number' && !Number.isFinite(r[k])) r[k] = 0;
  } catch (e) { console.error('computeStats', e); }
  return r;
}
