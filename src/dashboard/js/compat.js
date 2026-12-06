// Compatibility checks with beginner-friendly explanations and actionable fixes.
import { getPart, partsFor, SLOTS } from './data/parts.js';
import { computeStats } from './sim/calc.js';

const AUTOPILOT = ['ArduPilot', 'PX4', 'INAV'];

// Name up to n cheap parts in a slot that satisfy pred, for "Try ..." fix text.
function suggest(slot, cat, pred = () => true, n = 2) {
  const names = partsFor(slot, cat).filter(p => { try { return pred(p); } catch { return false; } })
    .sort((a, b) => a.price - b.price).slice(0, n).map(p => p.name);
  return names.length ? names.join(' or ') : '';
}
const tryText = (s, alt) => (alt ? `${s} Try: ${alt}.` : s);

export function checkCompat(project) {
  const out = [];
  const add = (level, slot, title, detail, fix = '') => out.push({ level, slot, title, detail, fix });
  try {
    if (!project || !project.parts) return [{ level: 'error', slot: 'frame', title: 'No parts yet', detail: 'This project has no parts.', fix: 'Pick parts in the Build view.' }];
    const cat = project.category || 'drone';
    const P = project.parts, g = k => (P[k] ? getPart(P[k]) : null);
    const sensors = (Array.isArray(P.sensors) ? P.sensors : []).map(getPart).filter(Boolean);
    const S = computeStats(project);

    // Missing required slots
    for (const s of SLOTS[cat] || []) {
      if (s.required && !g(s.key)) {
        const alt = suggest(s.key, cat);
        add('error', s.key, `Missing: ${s.label}`, `${s.label} is required before this ${cat === 'drone' ? 'drone' : 'vehicle'} can work. ${s.help}`, tryText(`Choose a ${s.label.toLowerCase()} in the Build view.`, alt));
      }
    }

    if (cat === 'drone') {
      const frame = g('frame'), motor = g('motor'), prop = g('prop'), esc = g('esc'), fc = g('fc'), bat = g('battery');

      if (frame && prop) {
        const d = prop.specs.diameterIn, mx = frame.specs.maxPropIn;
        if (d > mx) add('error', 'prop', 'Propeller too big for frame', `The ${d}" propeller is larger than this frame's ${mx}" limit, so the props would hit each other or the frame.`, tryText(`Choose a prop of ${mx}" or smaller, or a larger frame.`, suggest('prop', cat, p => p.specs.diameterIn <= mx && p.specs.diameterIn >= mx - 0.5)));
        else if (d < mx * 0.6) add('warn', 'prop', 'Propeller small for this frame', `The frame can take ${mx}" props but you chose ${d}". It will fly, but you give up thrust and efficiency.`, tryText(`Use a prop close to ${mx}".`, suggest('prop', cat, p => p.specs.diameterIn <= mx && p.specs.diameterIn >= mx * 0.8)));
        else add('ok', 'prop', 'Propeller fits frame', `${d}" prop fits within the frame's ${mx}" limit.`);
      }
      if (motor && prop) {
        const d = prop.specs.diameterIn, { propMinIn: lo, propMaxIn: hi } = motor.specs;
        if (d > hi + 0.5 || d < lo - 0.5) add('error', 'prop', 'Propeller does not suit motor', `This motor is designed for ${lo}-${hi}" props. A ${d}" prop is far outside that and ${d > hi ? 'will overload and overheat the motor' : 'will not make enough thrust'}.`, tryText(`Pick a prop between ${lo}" and ${hi}".`, suggest('prop', cat, p => p.specs.diameterIn >= lo && p.specs.diameterIn <= hi)));
        else if (d > hi || d < lo) add('warn', 'prop', 'Propeller slightly outside motor range', `This motor prefers ${lo}-${hi}" props; ${d}" is just outside.`, `Try a prop between ${lo}" and ${hi}" for best efficiency.`);
        else add('ok', 'prop', 'Propeller suits motor', `${d}" is inside the motor's ${lo}-${hi}" range.`);
      }
      if (motor && bat) {
        const c = bat.specs.cells, { cellsMin: lo, cellsMax: hi } = motor.specs;
        if (c > hi) add('error', 'battery', 'Battery voltage too high for motors', `${c}S is above the ${hi}S maximum for these motors. They could overheat or burn out.`, tryText(`Use a battery of ${hi}S or fewer.`, suggest('battery', cat, p => p.specs.cells <= hi && p.specs.cells >= lo)));
        else if (c < lo) add('warn', 'battery', 'Battery voltage low for motors', `${c}S is below the ${lo}S these motors are made for. Thrust will be weak.`, tryText(`Use ${lo}S-${hi}S.`, suggest('battery', cat, p => p.specs.cells >= lo && p.specs.cells <= hi)));
        else add('ok', 'battery', 'Battery cells match motors', `${c}S is within the motors' ${lo}-${hi}S range.`);
      }
      if (esc && bat) {
        const c = bat.specs.cells, { cellsMin: lo, cellsMax: hi } = esc.specs;
        if (c > hi) add('error', 'esc', 'ESC cannot take this battery', `The ESC handles up to ${hi}S but the battery is ${c}S. Over-voltage destroys ESCs instantly.`, tryText(`Choose an ESC rated for ${c}S or a smaller battery.`, suggest('esc', cat, p => p.specs.cellsMax >= c && p.specs.cellsMin <= c)));
        else if (c < lo) add('warn', 'esc', 'Battery below ESC minimum', `The ESC expects at least ${lo}S; ${c}S may not start it reliably.`, `Use a battery of ${lo}S or more, or a different ESC.`);
        else add('ok', 'esc', 'ESC supports battery voltage', `${c}S fits the ESC's ${lo}-${hi}S range.`);
      }
      if (esc && motor) {
        const e = esc.specs.maxCurrentA, m = motor.specs.maxCurrentA;
        if (e < m * 0.8) add('error', 'esc', 'ESC current too low', `Each motor can pull up to ${m} A but the ESC only supplies ${e} A per motor. It may overheat and fail in flight.`, tryText(`Pick an ESC rated at least ${Math.ceil(m)} A per motor.`, suggest('esc', cat, p => p.specs.maxCurrentA >= m && p.specs.stackMm === (esc.specs.stackMm))));
        else if (e < m) add('warn', 'esc', 'ESC has little current margin', `The ESC supplies ${e} A, slightly below the motor's ${m} A peak. It should work if you avoid full-throttle for long.`, 'A higher-rated ESC runs cooler and lasts longer.');
        else add('ok', 'esc', 'ESC current is enough', `${e} A per motor covers the motor's ${m} A peak.`);
      }
      if (frame && esc && fc) {
        const a = frame.specs.stackMm, b = esc.specs.stackMm, c = fc.specs.stackMm;
        if (a !== b) add('error', 'esc', 'ESC does not fit frame stack', `The frame mounts ${a} mm stacks but the ESC is ${b} mm. The bolt holes will not line up.`, tryText(`Choose a ${a} mm ESC.`, suggest('esc', cat, p => p.specs.stackMm === a)));
        if (a !== c) add('error', 'fc', 'Flight controller does not fit frame stack', `The frame mounts ${a} mm stacks but the flight controller is ${c} mm.`, tryText(`Choose a ${a} mm flight controller.`, suggest('fc', cat, p => p.specs.stackMm === a)));
        if (a === b && a === c) add('ok', 'fc', 'Stack sizes match', `Frame, ESC and flight controller all use ${a} mm mounting.`);
      } else if (frame && (esc || fc)) {
        const x = esc || fc, k = esc ? 'esc' : 'fc';
        if (x.specs.stackMm !== frame.specs.stackMm) add('error', k, `${esc ? 'ESC' : 'Flight controller'} does not fit frame stack`, `Frame uses ${frame.specs.stackMm} mm but this part is ${x.specs.stackMm} mm.`, tryText(`Choose a ${frame.specs.stackMm} mm part.`, suggest(k, cat, p => p.specs.stackMm === frame.specs.stackMm)));
      }
      if (bat && motor && S.hoverCurrentA) {
        const capable = bat.specs.capacityMah / 1000 * bat.specs.cRating, demand = S.maxCurrentA;
        if (capable < S.hoverCurrentA * 1.5) add('error', 'battery', 'Battery cannot supply enough current', `The pack can deliver about ${capable.toFixed(0)} A but just hovering needs ${S.hoverCurrentA.toFixed(1)} A. Voltage would sag and the craft could drop.`, tryText('Choose a battery with a higher C-rating or more capacity.', suggest('battery', cat, p => p.specs.cells === bat.specs.cells && p.specs.capacityMah / 1000 * p.specs.cRating >= demand)));
        else if (capable < demand * 0.6) add('warn', 'battery', 'Battery limits full-power punch', `The pack delivers about ${capable.toFixed(0)} A. The motors could draw up to ${demand.toFixed(0)} A, so hard acceleration will sag the voltage.`, 'Fine for gentle cruising. For aggressive flying pick a higher C-rating.');
        else add('ok', 'battery', 'Battery can deliver current', `About ${capable.toFixed(0)} A available (capacity x C-rating) vs ${demand.toFixed(0)} A peak demand.`);
      }
      if (frame && motor && bat) {
        const t = S.twr;
        if (t < 1.3) add('error', 'motor', `Thrust-to-weight too low (${t.toFixed(1)}:1)`, 'The craft is too heavy for its motors. It will barely lift off, or not at all, and cannot control itself.', tryText('Reduce weight (smaller battery or payload) or choose stronger motors.', suggest('motor', cat, p => p.specs.maxThrustG > motor.specs.maxThrustG)));
        else if (t < 2) add('warn', 'motor', `Thrust-to-weight is marginal (${t.toFixed(1)}:1)`, 'It can fly, but with little spare power for wind, climbing or recovering from tilt. Aim for 2:1 or more.', 'Cut some weight or use stronger motors/props.');
        else add('ok', 'motor', `Thrust-to-weight is healthy (${t.toFixed(1)}:1)`, 'There is enough spare power for stable, responsive flight.');
        if (S.payloadG > 0) {
          if (S.massG / S.maxThrustG > 0.5) add('warn', 'motor', 'Heavy payload', `Carrying ${Math.round(S.payloadG)} g leaves little power headroom, so reduce payload for windy days.`, 'Reduce payload or add motor power.');
          else add('ok', 'motor', 'Payload is within capacity', `Carrying ${Math.round(S.payloadG)} g keeps thrust-to-weight at ${t.toFixed(1)}:1.`);
        }
      }
      // Navigation / sensors
      const has = k => sensors.some(s => s.specs.provides === k);
      if (fc && AUTOPILOT.includes(fc.specs.firmware) && !has('gps')) add('warn', 'sensors', 'No GPS for return-to-home', `${fc.specs.firmware} offers return-to-home and position hold, but both need GPS.`, tryText('Add a GPS module.', suggest('sensors', cat, p => p.specs.provides === 'gps')));
      else if (frame && !has('gps') && (S.payloadG > 0 || frame.specs.wheelbaseMm >= 500) && fc) add('warn', 'sensors', 'No GPS on a large craft', 'Larger craft are heavy and dangerous in a fly-away. GPS enables failsafe return-to-home.', 'Add a GPS module and compass.');
      if (fc && AUTOPILOT.includes(fc.specs.firmware) && has('gps') && !has('compass')) add('warn', 'sensors', 'GPS without compass', 'Some autopilot modes need a compass for heading. GPS alone can drift when hovering.', tryText('Add a compass.', suggest('sensors', cat, p => p.specs.provides === 'compass')));
      if (fc && !fc.specs.hasBaro && !has('baro') && AUTOPILOT.includes(fc.specs.firmware)) add('warn', 'sensors', 'No barometer', 'Without a barometer the craft cannot hold altitude well.', tryText('Add a barometer or use a controller with one.', suggest('sensors', cat, p => p.specs.provides === 'baro')));
      const seen = {}; sensors.forEach(s => (seen[s.specs.provides] = (seen[s.specs.provides] || 0) + 1));
      Object.entries(seen).filter(([, c]) => c > 1).forEach(([k]) => add('warn', 'sensors', `Duplicate ${k} sensor`, `You added more than one ${k} sensor. Extra ones add weight with no benefit.`, 'Remove the duplicate.'));
      const cam = g('camera');
      if (cam && frame && cam.massG > S.massG * 0.25 && frame.specs.wheelbaseMm < 300) add('warn', 'camera', 'Camera is heavy for this frame', `The camera is ${cam.massG} g, ${Math.round(cam.massG / S.massG * 100)}% of total weight. Flight time and agility will suffer.`, tryText('Choose a lighter camera.', suggest('camera', cat, p => p.massG < cam.massG)));
    } else {
      const ch = g('chassis'), dr = g('drive'), wh = g('wheel'), bat = g('battery'), ct = g('controller'), su = g('suspension');
      const packV = bat ? bat.specs.cells * 3.7 : 0;
      if (ch && wh) {
        const d = wh.specs.diameterIn, mx = ch.specs.maxWheelIn;
        if (d > mx) add('error', 'wheel', 'Wheels too big for chassis', `The ${d}" wheels exceed the chassis limit of ${mx}". They would rub on the body or suspension.`, tryText(`Choose wheels of ${mx}" or smaller.`, suggest('wheel', cat, p => p.specs.diameterIn <= mx)));
        else add('ok', 'wheel', 'Wheels fit chassis', `${d}" wheels fit within the ${mx}" limit.`);
      }
      if (dr && bat) {
        const ratio = packV / dr.specs.voltage;
        if (ratio < 0.8 || ratio > 1.2) add('error', 'battery', 'Battery voltage does not match motor', `The pack is about ${packV.toFixed(0)} V but the motor is designed for ${dr.specs.voltage} V.`, tryText(`Choose a ${dr.specs.voltage} V pack.`, suggest('battery', cat, p => Math.abs(p.specs.cells * 3.7 / dr.specs.voltage - 1) <= 0.12)));
        else if (ratio < 0.88 || ratio > 1.12) add('warn', 'battery', 'Battery voltage is slightly off', `${packV.toFixed(0)} V pack vs ${dr.specs.voltage} V motor. It works but will not reach rated power.`, `A pack close to ${dr.specs.voltage} V is ideal.`);
        else add('ok', 'battery', 'Battery voltage matches motor', `About ${packV.toFixed(0)} V for a ${dr.specs.voltage} V motor.`);
      }
      if (dr && ct) {
        const need = dr.specs.powerW / dr.specs.voltage;
        if (ct.specs.voltage < dr.specs.voltage || ct.specs.maxCurrentA < need * 0.8) add('error', 'controller', 'Controller too small for motor', `The motor needs ${dr.specs.voltage} V and about ${need.toFixed(0)} A at full power; the controller handles ${ct.specs.voltage} V / ${ct.specs.maxCurrentA} A.`, tryText(`Pick a controller of at least ${dr.specs.voltage} V and ${Math.ceil(need)} A.`, suggest('controller', cat, p => p.specs.voltage >= dr.specs.voltage && p.specs.maxCurrentA >= need)));
        else if (ct.specs.maxCurrentA < need) add('warn', 'controller', 'Controller has little margin', `Controller supplies ${ct.specs.maxCurrentA} A vs ${need.toFixed(0)} A peak. It may hit current limit on steep climbs.`, 'A larger controller runs cooler.');
        else add('ok', 'controller', 'Controller supports motor', `${ct.specs.maxCurrentA} A covers the motor's ${need.toFixed(0)} A peak.`);
      }
      if (dr && bat) {
        const cap = bat.specs.capacityMah / 1000 * bat.specs.cRating * packV;
        if (cap < dr.specs.powerW * 0.6) add('error', 'battery', 'Battery cannot supply motor power', `The pack can deliver about ${(cap / 1000).toFixed(1)} kW but the motor is rated ${(dr.specs.powerW / 1000).toFixed(0)} kW.`, tryText('Use a pack with more capacity or higher C-rating.', suggest('battery', cat, p => p.specs.capacityMah / 1000 * p.specs.cRating * p.specs.cells * 3.7 >= dr.specs.powerW)));
        else if (cap < dr.specs.powerW) add('warn', 'battery', 'Battery limits peak power', `Pack delivers about ${(cap / 1000).toFixed(1)} kW vs ${(dr.specs.powerW / 1000).toFixed(0)} kW motor rating.`, 'A larger battery restores full power.');
      }
      if (dr && ch && bat && wh) {
        const pw = dr.specs.powerW / (S.massG / 1000 || 1);
        if (pw < 4) add('error', 'drive', `Underpowered (${pw.toFixed(1)} W/kg)`, 'The vehicle is very heavy for its motor and will crawl.', tryText('Choose a stronger motor.', suggest('drive', cat, p => p.specs.powerW > dr.specs.powerW)));
        else if (pw < 8) add('warn', 'drive', `Low power-to-weight (${pw.toFixed(1)} W/kg)`, 'Acceleration and hill climbing will be sluggish when loaded.', 'Consider a stronger motor or less payload.');
        else add('ok', 'drive', `Power-to-weight is good (${pw.toFixed(1)} W/kg)`, 'Enough power for lively driving.');
        if (S.maxGradePct && S.maxGradePct < 15) add('warn', 'drive', `Weak hill climbing (${S.maxGradePct.toFixed(0)}%)`, 'It may struggle with moderate slopes.', 'Choose a higher torque motor or smaller wheels.');
      }
      if (su && wh && su.specs.travelMm < 120 && wh.specs.diameterIn >= 26) add('warn', 'suspension', 'Short travel for big wheels', 'Large wheels hit bigger bumps, so short-travel suspension will be harsh.', tryText('Choose a longer-travel suspension.', suggest('suspension', cat, p => p.specs.travelMm >= 160)));
      if (ch && S.payloadG > ch.specs.seats * 120000 + 150000) add('warn', 'chassis', 'Payload above typical capacity', `Carrying ${(S.payloadG / 1000).toFixed(0)} kg is a lot for a ${ch.specs.seats}-seat frame.`, 'Reduce payload or choose a heavier-duty chassis.');
    }
  } catch (e) { console.error('checkCompat', e); }
  return out;
}

// 0-100: start at 100, subtract for problems.
export function score(issues) {
  let s = 100;
  for (const i of issues || []) s -= i.level === 'error' ? 25 : i.level === 'warn' ? 7 : 0;
  return Math.max(0, Math.min(100, Math.round(s)));
}
