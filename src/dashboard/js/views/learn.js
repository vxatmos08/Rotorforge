// Learning hub: guides, glossary, safety and honest limitations.
import { $, $$, esc, css, icon } from '../ui.js';

const GUIDES = [
  { id: 'guide-how-drone-flies', title: 'How a drone flies', min: 4, body: `
    <p>A multirotor flies by spinning several propellers. Each one pushes air down, and the air pushes the drone up. There is no steering wheel or rudder: the drone moves by making some motors spin faster than others.</p>
    <ul><li><strong>Up and down:</strong> all motors speed up or slow down together.</li><li><strong>Forward, back, left, right:</strong> the drone tilts, and some of the thrust pushes it sideways.</li><li><strong>Turning (yaw):</strong> half the motors spin clockwise and half counter-clockwise. Changing their balance twists the drone.</li></ul>
    <p>A flight controller reads a gyroscope hundreds of times per second and adjusts the motors constantly. Without it, no human could keep a quadcopter level.</p>` },
  { id: 'guide-twr', title: 'Thrust-to-weight ratio', min: 4, body: `
    <p>Thrust-to-weight (TWR) compares the most thrust your motors can make with the total weight of the craft. A TWR of 2:1 means the motors can lift twice the weight.</p>
    <ul><li><strong>Under 1.3:</strong> it will struggle to leave the ground.</li><li><strong>About 2:1:</strong> flies, but with little reserve. Fine for gentle camera platforms.</li><li><strong>4:1 to 6:1:</strong> stable and responsive for most builds.</li><li><strong>8:1 or more:</strong> freestyle and racing power.</li></ul>
    <p>Hover throttle is the throttle level needed to stay in the air. Higher TWR gives lower hover throttle, which means less current used and longer flights. Adding weight lowers your TWR, so every gram counts.</p>` },
  { id: 'guide-batteries', title: 'Batteries and C-rating', min: 5, body: `
    <p>Drone batteries are usually made of lithium cells. The number before S is how many cells are in series: each cell is about 3.7 V, so 4S is 14.8 V and 6S is 22.2 V. More volts spin motors faster and make more thrust.</p>
    <p>Capacity (mAh) is how much energy the pack holds. Flight time is roughly capacity divided by average current. The C-rating says how fast the pack can safely discharge: a 1.5 Ah pack at 100C can supply about 150 A.</p>
    <ul><li>Always check that cells match the motor and ESC rating.</li><li>Use a balance charger and never leave a charging pack unattended.</li><li>Stop flying before cells drop to about 3.5 V under load.</li></ul>` },
  { id: 'guide-props', title: 'Choosing props', min: 4, body: `
    <p>A prop is described by diameter, pitch and blades (like 5x4.3x3). Diameter is the size in inches. Pitch is how far it would advance in one turn. More blades give more grip but also more drag.</p>
    <ul><li><strong>Big and low pitch:</strong> efficient, long flight times, slower response.</li><li><strong>Small and high pitch:</strong> speed and punch, more current.</li></ul>
    <p>Pick a prop that fits the frame (it must not touch the arms or other props) and sits within the motor's recommended range. The wrong prop can overheat the motor.</p>` },
  { id: 'guide-fc-pid', title: 'Flight controllers and PID', min: 5, body: `
    <p>The flight controller compares what the craft is doing (from the gyro) with what the pilot wants, and corrects the difference. The classic method is PID control:</p>
    <ul><li><strong>P (proportional):</strong> pushes back in proportion to the error. Too low feels mushy; too high causes shaking.</li><li><strong>I (integral):</strong> removes lingering drift, like wind pushing the craft off course.</li><li><strong>D (derivative):</strong> damps fast movements and reduces overshoot. Too high makes motors hot and noisy.</li></ul>
    <p>In the Simulation view you can edit a simple controller and see how changing gains affects stability. Always test changes in simulation first.</p>` },
  { id: 'guide-sensors', title: 'Sensors and failsafes', min: 5, body: `
    <p>Besides the gyro, craft can carry extra sensors: GPS for position, a compass for heading, a barometer for altitude, lidar or a rangefinder for height above ground, and cameras for obstacles.</p>
    <p>A failsafe is what the craft does when something goes wrong, such as losing the radio link or running low on battery. Typical options are hover, land, or return to home. Return to home needs a good GPS lock and enough battery to get back.</p>
    <ul><li>Test failsafes in a safe, open area with props off first, then in simulation.</li><li>Sensors help but do not replace careful flying.</li></ul>` },
  { id: 'guide-drivetrain', title: 'ATV and UTV drivetrains', min: 5, body: `
    <p>An electric ATV or UTV has a battery, a motor controller, a motor and wheels. Power is voltage times current. The controller decides how much current the motor gets.</p>
    <ul><li><strong>Torque</strong> is the twisting force, which determines hill-climbing. Gearing multiplies it at the wheel.</li><li><strong>Power</strong> determines top speed and how fast you accelerate.</li><li><strong>Battery energy (Wh)</strong> sets range: volts x amp-hours.</li><li><strong>Bigger wheels</strong> improve ground clearance but reduce effective torque.</li></ul>
    <p>Match the battery voltage to the motor, and make sure the controller supports both the voltage and the peak current.</p>` },
];

const GLOSS = [
  ['ESC', 'Electronic speed controller. Drives a brushless motor using commands from the flight controller.'], ['FC', 'Flight controller. The small computer that keeps the craft stable.'],
  ['KV', 'Motor speed constant: RPM per volt with no load. Low KV suits big props; high KV suits small props.'], ['Stator', 'The fixed electromagnet part of the motor. Sizes like 2207 mean 22 mm wide and 7 mm tall.'],
  ['TWR', 'Thrust-to-weight ratio: maximum thrust divided by total weight.'], ['Hover throttle', 'The throttle needed to stay level in the air, usually 25-50%.'],
  ['Cell / S count', 'One lithium cell is about 3.7 V nominal. 4S means four cells in series.'], ['mAh', 'Milliamp-hours: battery capacity. 1000 mAh = 1 Ah.'],
  ['C-rating', 'Maximum continuous discharge as a multiple of capacity. A 2 Ah pack at 50C supplies about 100 A.'], ['Voltage sag', 'The temporary voltage drop when a battery delivers high current.'],
  ['LiPo', 'Lithium polymer battery. High power, needs careful handling.'], ['Li-ion', 'Lithium-ion battery. More energy per gram but lower peak current.'],
  ['LiHV', 'High-voltage LiPo charged to 4.35 V per cell instead of 4.2 V.'], ['Pitch (prop)', 'The distance a propeller would advance in one revolution.'],
  ['Yaw / Pitch / Roll', 'Rotation about the vertical, side-to-side and front-to-back axes.'], ['Gyro', 'Sensor that measures how fast the craft is rotating.'],
  ['IMU', 'Inertial measurement unit: gyro plus accelerometer.'], ['PID', 'Proportional-Integral-Derivative: common feedback control method.'],
  ['GPS', 'Satellite positioning. Needed for position hold and return-to-home.'], ['RTK', 'Real-time kinematic correction that improves GPS accuracy to centimetres.'],
  ['Barometer', 'Air pressure sensor used to estimate altitude.'], ['Magnetometer', 'Compass sensor that measures heading.'],
  ['Lidar', 'Laser-based distance sensor.'], ['Optical flow', 'Camera sensor that tracks ground motion to hold position without GPS.'],
  ['FPV', 'First-person view: flying using a live camera feed.'], ['Failsafe', 'Automatic behaviour when the radio link or battery is lost.'],
  ['RTH', 'Return to home: autonomous flight back to the launch point.'], ['Wheelbase', 'Diagonal distance between motor centres on a drone, or axle distance on a vehicle.'],
  ['Stack', 'ESC and flight controller boards bolted together; common sizes are 20 mm and 30.5 mm.'], ['Torque', 'Twisting force. More torque means better acceleration and climbing.'],
  ['Wh (watt-hours)', 'Battery energy: volts x amp-hours.'], ['BMS', 'Battery management system: protects and balances large battery packs.'],
  ['Payload', 'Extra weight carried, like a camera or cargo.'], ['Remote ID', 'A broadcast of a drone\'s identity and location required in some countries.'],
  ['SITL', 'Software-in-the-loop: running real flight software against a simulated vehicle.'], ['CFD', 'Computational fluid dynamics: detailed airflow simulation.'],
].sort((a, b) => a[0].localeCompare(b[0]));

const SAFETY = [
  ['Check local regulations first', 'Rules for registration, pilot certification and Remote ID depend on your country and the weight of your craft. Look up your national aviation authority before you fly. This app gives general information, not legal advice.'],
  ['Keep line of sight', 'Keep the craft within your visual range unless you are legally permitted and trained to fly beyond it. Use a spotter when flying with FPV goggles where required.'],
  ['Respect no-fly zones', 'Airports, prisons, crowds, emergency scenes and many parks restrict flights. Check an up-to-date airspace map before every flight.'],
  ['LiPo battery safety', 'Charge on a non-flammable surface in a fireproof bag, use a balance charger, never charge unattended, and never use swollen or damaged packs. Store at about 3.8 V per cell.'],
  ['Prop safety', 'Remove propellers when working on the bench or configuring. Arm only when the area is clear, and keep your hands and face away from spinning blades.'],
  ['Start in simulation', 'Practice new builds and controller changes in the Simulate view first. It is a free way to find mistakes before they cost parts or hurt someone.'],
  ['Check before every flight', 'Inspect props, screws and wires, confirm failsafe settings, and check the weather. Wind and cold both cut flight time.'],
];

const VALIDATE = [
  ['Physics is simplified', 'Thrust, current, flight time and speed are quick estimates. Real accuracy needs CFD or aerodynamic analysis, motor and prop test-stand data, and measured battery discharge curves.'],
  ['Collaboration and accounts', 'Real-time multi-user editing and sign-in need a backend (server, database, authentication). Here, projects are stored in your browser only.'],
  ['Hardware-in-the-loop and SITL', 'Testing real firmware such as PX4, ArduPilot or Betaflight in simulation, or connecting actual flight controllers, needs specialized engines like their SITL builds and Gazebo.'],
  ['Manufacturer part data', 'Parts here are generic. Live part catalogues, stock and prices need supplier or manufacturer APIs and licensing.'],
  ['CAD-native formats', 'Exporting STEP or F3D files needs a CAD kernel such as OpenCascade. This app exports mesh formats such as GLB, OBJ and STL.'],
  ['Manufacturability and printing', 'Checking that a part can really be printed or machined (wall thickness, overhangs, tolerances) requires slicer and CAM checks that are not run here.'],
];

export function render(root, ctx) {
  const { store } = ctx;
  css('learn', `
.v-learn{max-width:900px;margin:0 auto;padding-bottom:60px}
.v-learn h2{margin:32px 0 6px}
.v-learn details{background:var(--card);border:1px solid var(--line);border-radius:var(--r-sm);margin:8px 0;overflow:hidden}
.v-learn summary{cursor:pointer;padding:14px 16px;min-height:44px;display:flex;align-items:center;gap:10px;font-weight:600;list-style:none}
.v-learn summary::-webkit-details-marker{display:none}
.v-learn summary::after{content:"+";margin-left:auto;font-size:1.3rem;color:var(--blue)}
.v-learn details[open] summary::after{content:"\\2212"}
.v-learn summary:focus-visible{outline:2px solid var(--blue);outline-offset:-2px}
.v-learn .lbody{padding:0 16px 14px}
.v-learn .lbody li{margin:4px 0}
.v-learn .prog{height:8px;border-radius:99px;background:var(--line);overflow:hidden;margin:8px 0 4px}
.v-learn .prog i{display:block;height:100%;background:var(--blue);transition:width .3s}
.v-learn dl{margin:0}
.v-learn .gl{display:grid;grid-template-columns:minmax(120px,200px) 1fr;gap:4px 16px;padding:10px 0;border-bottom:1px solid var(--line)}
.v-learn .gl dt{font-weight:700}.v-learn .gl dd{margin:0;color:var(--muted)}
.v-learn .val details{border-left:4px solid var(--warn)}
.v-learn .safe details{border-left:4px solid var(--ok)}
@media (max-width:760px){.v-learn .gl{grid-template-columns:1fr}}
`);
  const read = () => store.get().learned || [];
  root.innerHTML = `<div class="v-learn">
    <div class="page-head"><h1>Learn</h1><p class="lead">Short, beginner-friendly guides to the ideas behind every part and number in RotorForge.</p></div>
    <section aria-labelledby="lg"><h2 id="lg" style="margin-top:8px">Guides</h2><div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${GUIDES.length}"><i></i></div><div class="muted" data-prog></div>
      ${GUIDES.map(g => `<details data-g="${g.id}"><summary><span data-tick></span>${esc(g.title)}<span class="badge" style="margin-left:6px">${g.min} min</span></summary><div class="lbody">${g.body}</div></details>`).join('')}</section>
    <section aria-labelledby="gs"><h2 id="gs">Glossary</h2>
      <label class="field"><span class="sr-only">Search glossary</span><input class="input" type="search" placeholder="Search terms (e.g. KV, PID)" data-gq autocomplete="off"></label>
      <dl data-gl></dl></section>
    <section class="safe" aria-labelledby="ss"><h2 id="ss">Safe, responsible and lawful testing</h2>
      <div class="notice notice-warn">General guidance only, not legal advice. Laws differ between countries and change over time, so always check with your local aviation authority.</div>
      ${SAFETY.map(([t, b]) => `<details><summary>${icon('shield', 18)}${esc(t)}</summary><div class="lbody"><p>${esc(b)}</p></div></details>`).join('')}</section>
    <section class="val" aria-labelledby="sv"><h2 id="sv">What needs further validation</h2>
      <p class="muted">RotorForge is a learning and early design tool. Be aware of what it does not do.</p>
      ${VALIDATE.map(([t, b]) => `<details><summary>${icon('alert', 18)}${esc(t)}</summary><div class="lbody"><p>${esc(b)}</p></div></details>`).join('')}</section>
  </div>`;
  const top = $('.v-learn', root);
  const mark = () => {
    const r = read(); let n = 0;
    $$('[data-g]', top).forEach(d => { const on = r.includes(d.dataset.g); n += on; $('[data-tick]', d).innerHTML = on ? `<span class="badge badge-ok" style="padding:2px 6px">${icon('check', 14)}<span class="sr-only">Read</span></span>` : ''; });
    $('[data-prog]', top).textContent = `${n} of ${GUIDES.length} guides read`;
    const pb = $('.prog', top); pb.setAttribute('aria-valuenow', n); $('i', pb).style.width = (n / GUIDES.length * 100) + '%';
  };
  const drawGloss = q => {
    const t = q.toLowerCase().trim(), list = GLOSS.filter(([a, b]) => !t || (a + ' ' + b).toLowerCase().includes(t));
    $('[data-gl]', top).innerHTML = list.length ? list.map(([a, b]) => `<div class="gl"><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('') : '<p class="muted">No matching terms.</p>';
  };
  top.addEventListener('toggle', e => { const d = e.target; if (d.open && d.dataset?.g) store.markLearned(d.dataset.g); }, true);
  $('[data-gq]', top).addEventListener('input', e => drawGloss(e.target.value));
  drawGloss(''); mark();
  return store.on(mark);
}
