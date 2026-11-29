import type { BatterySpec, Datum, MotorPosition, MotorSpec, PartDef, Port, PropSpec, Quad } from '../../contracts';

const frame = 'https://newbeedrone.com/collections/tbs/products/tbs-source-one-v5-1-5-inch';
const motor = 'https://www.ligpower.com/product/v2207-v3-kv1950-fpv-motor.html';
const motorDrawing = 'https://www.ligpower.com/images/202408/121723456442868934.jpg';
const stack = 'https://geprc.com/product/geprc-taker-f405-bls-65a-v2-stack/';
const fcManual = 'https://geprc.com/wp-content/uploads/2025/04/GEP-F405-HD-V3%E8%AF%B4%E6%98%8E%E4%B9%A6.pdf';
const prop = 'https://www.hqprop.com/hq-durable-prop-5x43x3v1s-light-purple-2cw2ccw-poly-carbonate-p0048.html';
const camera = 'https://wiki.caddxfpv.com/en/Analog-Series/Single/Ratel2';
const cameraSize = 'https://www.caddxfpv.com/blogs/news/how-to-buy-caddxfpv-products';
const tx800 = 'https://www.rcscomponents.kiev.ua/datasheets/SpeedyBeeTX800.pdf';
const receiver = 'https://radiomasterrc.com/products/rp1-expresslrs-2-4ghz-nano-receiver';
const battery = 'https://chinahobbyline.com/collections/airplane-heli-batteries/products/2-packs-cnhl-black-series-v2-0-1300mah-22-2v-6s-130c-lipo-battery-with-xt60-plug';
const radio = 'https://radiomasterrc.com/products/pocket-radio-controller-m2';
const goggles = 'https://www.eachine.com/Eachine-EV800D-5_8G-40CH-Diversity-FPV-Goggles-5-Inch-800%20480-Video-Headset-HD-DVR-Build-in-Battery-p-859.html';
const charger = 'https://www.skyrc.com/b6neo-series';
const chargerManual = 'https://www.skyrc.com/download/100198%20B6neo%20Instruction%20Manual%20V1.1_240318.pdf';

const published = (value: number, source: string): Datum => ({ value, evidence: { kind: 'published', source } });
export const estimated = (value: number, rationale: string): Datum => ({ value, evidence: { kind: 'estimated', rationale } });
const mm = (value: number, source: string): Datum => published(value / 1000, source);
const estimatedMm = (value: number, rationale: string): Datum => estimated(value / 1000, rationale);

export const wheelbaseM = mm(226, frame);
export const motorDirections: Quad<'cw' | 'ccw'> = { FR: 'ccw', FL: 'cw', RR: 'cw', RL: 'ccw' };
export const motorPositions: readonly MotorPosition[] = ['FR', 'FL', 'RR', 'RL'];
export const motorOutputs = [1, 2, 3, 4] as const;
export const motorOrder = { 1: 'RR', 2: 'FR', 3: 'RL', 4: 'FL' } as const;
export const phaseNames = ['a', 'b', 'c'] as const;

const motorSpec: MotorSpec = {
  kvRpmPerV: published(1950, motor),
  resistanceOhm: estimated(0.154, 'Effective DC model resistance from the T5143S-3 full-throttle voltage drop above back-EMF, including commutation losses.'),
  noLoadCurrentA: published(1.32, motor),
  rotorInertiaKgM2: estimated(8e-6, 'Lumped inertia of the rotating bell and 3.81 g propeller from their approximate radial mass distributions.'),
  spoolTimeS: estimated(0.035, 'Unmeasured mechanical and ESC response for a small outrunner turning a light tri-blade propeller.'),
};

const propSpec: Omit<PropSpec, 'handedness'> = {
  diameterM: published(0.127, prop),
  pitchM: published(0.10922, prop),
  blades: published(3, prop),
  thrustCoefficient: estimated(0.141, 'Mean static CT from the five published T5143S-3 bench points, applied to the similar HQProp.'),
  powerCoefficient: estimated(0.0845, 'Static CP inferred from full-throttle T5143S-3 RPM and motor torque from current less idle draw, applied to the similar HQProp.'),
  invertedEfficiency: estimated(0.60, 'Static thrust multiplier for a flipped propeller with correct rotation. No inverted test data for this propeller.'),
};

const packVoltage = published(22.2, battery);
const batterySpec: BatterySpec = {
  cells: published(6, battery),
  capacityC: published(4680, battery),
  resistanceOhm: estimated(0.016, 'Fresh warm pack estimate of roughly 2.7 mΩ per cell including leads.'),
  cutoffPerCellV: estimated(3.4, 'Sustained loaded voltage threshold selected for the simulator endurance condition.'),
  openCircuitCurve: ([[0, 3.30], [0.10, 3.55], [0.25, 3.70], [0.50, 3.82], [0.75, 3.97], [1, 4.20]] as const).map(
    ([fraction, voltage]) => ({
      chargeFraction: estimated(fraction, 'Sample points for piecewise-linear state-of-charge interpolation.'),
      perCellV: estimated(voltage, 'Representative room-temperature resting LiPo voltage. No pack-specific discharge curve was published.'),
    }),
  ),
};

function power(id: string, label: string, direction: Port['direction'], nominalVoltageV?: Datum): Port {
  return { id, label, signal: 'dc', direction, polarity: 'positive', ...(nominalVoltageV && { nominalVoltageV }) };
}

function ground(id: string, label = 'GND'): Port {
  return { id, label, signal: 'ground', direction: 'passive', polarity: 'negative' };
}

const fc5V = published(5, fcManual);
const vtx5V = published(5, tx800);
const xt60Ports = [power('xt60-positive', 'XT60 +', 'output', packVoltage), ground('xt60-negative', 'XT60 −')];
const balancePorts: Port[] = [ground('balance-0', 'JST-XH −')];
for (let cell = 1; cell <= batterySpec.cells.value; cell += 1) {
  balancePorts.push(power(`balance-${cell}`, `JST-XH cell ${cell}`, 'output'));
}

const flightPack: PartDef = {
  id: 'battery',
  name: 'CNHL Black Series V2.0 1300 mAh 6S flight pack',
  function: 'Supplies power to the aircraft and determines its endurance.',
  connections: 'The XT60 main lead powers the ESC. The JST-XH connector exposes all cell taps for balance charging.',
  details: { kind: 'battery', spec: batterySpec },
  massKg: published(0.209, battery),
  dimensionsM: [mm(82, battery), mm(39, battery), mm(35.5, battery)],
  ports: [...xt60Ports, ...balancePorts],
};

export const parts: readonly PartDef[] = [
  {
    id: 'frame', name: 'TBS Source One V5.1 frame',
    function: 'The carbon-fiber frame carries the motors, electronics and battery.',
    connections: 'The arms carry the motors. The center stack, front camera plates and rear VTX mounts hold the electronics.',
    details: { kind: 'structural' }, massKg: published(0.1235, frame),
    dimensionsM: [
      estimatedMm(176, 'Motor-center fore-aft separation plus carbon around the mounting pads.'),
      estimatedMm(200, 'Motor-center width plus carbon around the mounting pads.'),
      estimatedMm(35, 'Standard standoffs plus the upper and lower deck thicknesses.'),
    ],
    ports: [],
  },
  ...motorPositions.map((position): PartDef => ({
    id: `motor-${position.toLowerCase()}`, name: `T-Motor Velox V2207 V3 1950KV · ${position}`,
    function: 'Turns its propeller to produce thrust.',
    connections: 'Three phase wires connect to one ESC channel. The propeller fits over the threaded shaft.',
    details: { kind: 'motor', spec: motorSpec }, massKg: published(0.0371, motor),
    dimensionsM: [mm(27.5, motorDrawing), mm(27.5, motorDrawing), estimatedMm(31.8, 'Full motor height, including the exposed threaded prop shaft.')],
    ports: phaseNames.map((phase) => ({ id: `phase-${phase}`, label: `Phase ${phase.toUpperCase()}`, signal: 'phase', direction: 'input' })),
  })),
  ...motorPositions.map((position): PartDef => ({
    id: `prop-${position.toLowerCase()}`, name: `HQProp 5×4.3×3 V1S · ${motorDirections[position].toUpperCase()} ${position}`,
    function: 'Accelerates air downward when fitted to a motor turning in its marked direction.',
    connections: 'The propeller hub sits on the motor shaft under the retaining nut.',
    details: { kind: 'prop', spec: { ...propSpec, handedness: motorDirections[position] } },
    massKg: published(0.00381, prop), dimensionsM: [propSpec.diameterM, propSpec.diameterM, mm(7, prop)], ports: [],
  })),
  {
    id: 'esc', name: 'GEPRC TAKER H65_8S_BLS 65A V2 ESC',
    function: 'Switches battery power into three phases for each of the four motors.',
    connections: 'XT60 power comes from the flight pack. The stack harness carries power and DShot to and from the flight controller.',
    details: { kind: 'esc', currentLimitA: published(65, stack) }, massKg: published(0.0149, stack),
    dimensionsM: [mm(45.7, stack), mm(42, stack), estimatedMm(6, 'Board and component envelope above stack hardware.')],
    ports: [
      power('vbat', 'Battery +', 'input', packVoltage), ground('gnd', 'Battery −'),
      power('fc-vbat', 'BAT to FC', 'output', packVoltage), ground('fc-gnd', 'FC harness GND'),
      ...motorOutputs.flatMap((output): Port[] => [
        { id: `m${output}`, label: `M${output} DShot`, signal: 'dshot', direction: 'input' },
        ...phaseNames.map((phase): Port => ({ id: `m${output}-${phase}`, label: `M${output} phase ${phase.toUpperCase()}`, signal: 'phase', direction: 'output' })),
      ]),
    ],
  },
  {
    id: 'fc', name: 'GEPRC GEP-F405-HD V3 flight controller',
    function: 'Reads the IMU and receiver, commands the ESC and adds the OSD to the camera feed.',
    connections: 'Use R2/T2 for CRSF, CAM/VTX for analog video, T1 for IRC Tramp, and the regulated 5 V rail for the TX800.',
    details: { kind: 'device', role: 'fc' }, massKg: published(0.0073, stack),
    dimensionsM: [mm(37.15, stack), mm(37.15, stack), estimatedMm(5, 'PCB and connector envelope without grommets.')],
    ports: [
      power('vbat', 'BAT', 'input', packVoltage), ground('gnd', 'Stack harness GND'),
      ...motorOutputs.map((output): Port => ({ id: `m${output}`, label: `M${output}`, signal: 'dshot', direction: 'output' })),
      power('rx-5v', '5V at R2/T2', 'output', fc5V), ground('rx-gnd', 'GND at R2/T2'),
      { id: 'r2', label: 'R2', signal: 'uart', direction: 'input' },
      { id: 't2', label: 'T2', signal: 'uart', direction: 'output' },
      power('cam-5v', 'CAM 5V', 'output', fc5V), ground('cam-gnd', 'CAM GND'),
      { id: 'cam', label: 'CAM', signal: 'video', direction: 'input' },
      power('vtx-5v', '5V at R3', 'output', fc5V), ground('vtx-gnd', 'GND at R3'),
      power('vtx-12v', 'VTX 12V', 'output', published(12, fcManual)),
      { id: 'vtx', label: 'VTX', signal: 'video', direction: 'output' },
      { id: 't1', label: 'T1', signal: 'uart', direction: 'output' },
      power('bz-5v', 'Buzzer 5V', 'output', fc5V), ground('bz-negative', 'BZ−'),
      { id: 'usb', label: 'USB-C', signal: 'usb', direction: 'bidirectional' },
    ],
  },
  {
    id: 'camera', name: 'Caddx Ratel 2', function: 'Produces the analog FPV video signal.',
    connections: 'Power and ground come from the FC camera pads. Send video to CAM for the on-screen display overlay.',
    details: { kind: 'device', role: 'camera' }, massKg: published(0.0059, camera),
    dimensionsM: [estimatedMm(22, 'Approximate depth including lens barrel.'), mm(19, cameraSize), mm(19, cameraSize)],
    ports: [power('5v', 'Power', 'input', fc5V), ground('gnd'), { id: 'video', label: 'Video', signal: 'video', direction: 'output' }],
  },
  {
    id: 'vtx', name: 'SpeedyBee TX800', function: 'Broadcasts the analog FPV feed to the goggles.',
    connections: 'Use regulated 5 V, PGND, FC video and IRC Tramp. Attach the MMCX antenna before powering the transmitter.',
    details: { kind: 'device', role: 'vtx' }, massKg: published(0.0056, tx800),
    dimensionsM: [mm(28, tx800), mm(28, tx800), estimatedMm(6, 'Board envelope including the heatsink and MMCX connector.')],
    ports: [
      power('5v-in', 'Power in', 'input', vtx5V), ground('pgnd', 'PGND'),
      { id: 'irc', label: 'IRC', signal: 'uart', direction: 'input' },
      { id: 'video', label: 'VIDEO', signal: 'video', direction: 'input' },
      ground('gnd'), power('5v-out', 'Power out', 'output', vtx5V),
      { id: 'mmcx', label: 'MMCX', signal: 'rf', direction: 'output' },
    ],
  },
  {
    id: 'receiver', name: 'RadioMaster RP1 V2 ExpressLRS receiver', function: 'Receives pilot commands and exchanges CRSF frames with the FC.',
    connections: 'Cross TX to R2 and RX to T2. Connect 5 V and GND. The supplied T-antenna plugs into the U.FL socket.',
    details: { kind: 'device', role: 'receiver' }, massKg: published(0.0022, receiver),
    dimensionsM: [mm(13, receiver), mm(11, receiver), mm(3, receiver)],
    ports: [
      power('5v', '5V', 'input', published(5, receiver)), ground('gnd'),
      { id: 'tx', label: 'TX', signal: 'uart', direction: 'output' },
      { id: 'rx', label: 'RX', signal: 'uart', direction: 'input' },
      { id: 'ufl', label: 'U.FL T-antenna', signal: 'rf', direction: 'bidirectional' },
    ],
  },
  {
    id: 'buzzer', name: '5 V active buzzer', function: 'Sounds a locator tone when the flight controller activates it.',
    connections: 'Connect the positive lead to 5 V and the negative lead to the switched BZ− pad.',
    details: { kind: 'device', role: 'other' }, massKg: estimated(0.003, 'Generic wired piezo buzzer without a backup cell.'),
    dimensionsM: [estimatedMm(12, 'Generic buzzer diameter.'), estimatedMm(12, 'Generic buzzer diameter.'), estimatedMm(8, 'Generic buzzer height.')],
    ports: [power('positive', '+', 'input', fc5V), ground('negative', '−')],
  },
  {
    id: 'antenna', name: 'TX800 MMCX video antenna', function: 'Radiates the analog FPV signal from the video transmitter.',
    connections: 'Snap the antenna into the TX800 MMCX socket before powering the VTX.',
    details: { kind: 'device', role: 'other' }, massKg: estimated(0.0013, 'Difference between the independently weighed TX800 with and without its supplied antenna.'),
    dimensionsM: [estimatedMm(7, 'Supplied whip envelope across its connector.'), estimatedMm(7, 'Supplied whip envelope across its connector.'), estimatedMm(55, 'Approximate length for the supplied whip.')],
    ports: [{ id: 'mmcx', label: 'MMCX plug', signal: 'rf', direction: 'input' }],
  },
  {
    id: 'wiring', name: 'Wiring, capacitor and battery strap', function: 'Connects and secures the electronics. The power capacitor reduces bus voltage spikes.',
    connections: 'Includes the XT60 pigtail, ESC-to-FC harness, peripheral leads, capacitor, stack hardware and strap.',
    details: { kind: 'structural' }, massKg: estimated(0.0135, 'Accessory allowance for connector, trimmed leads, capacitor, stack hardware and strap.'),
    dimensionsM: [estimatedMm(50, 'Approximate routed bundle envelope.'), estimatedMm(18, 'Approximate routed bundle envelope.'), estimatedMm(14, 'Approximate routed bundle envelope.')],
    ports: [],
  },
  flightPack,
  { ...flightPack, id: 'battery-spare', name: 'CNHL Black Series V2.0 1300 mAh 6S spare pack', function: 'Provides a charged replacement for the flight pack.' },
  {
    id: 'radio', name: 'RadioMaster Pocket ELRS', function: 'Transmits pilot stick and switch commands.',
    connections: 'Pairs wirelessly with the RP1 V2. The top USB-C data port provides joystick input to the browser.',
    details: { kind: 'bench' }, massKg: published(0.288, radio),
    dimensionsM: [mm(65.1, radio), mm(156.6, radio), mm(125.3, radio)],
    ports: [
      { id: 'elrs', label: 'ExpressLRS', signal: 'rf', direction: 'bidirectional' },
      { id: 'usb-data', label: 'USB-C data', signal: 'usb', direction: 'bidirectional' },
      { id: 'usb-charge', label: 'USB-C charge', signal: 'usb', direction: 'input' },
    ],
  },
  {
    id: 'goggles', name: 'Eachine EV800D goggles', function: 'Receive and display the analog FPV picture.',
    connections: 'Fit the diversity antennas and select the same analog channel as the TX800.',
    details: { kind: 'bench' }, massKg: published(0.362, goggles),
    dimensionsM: [mm(180, goggles), mm(145, goggles), mm(82, goggles)],
    ports: [
      { id: 'rf-a', label: 'Diversity antenna A', signal: 'rf', direction: 'input' },
      { id: 'rf-b', label: 'Diversity antenna B', signal: 'rf', direction: 'input' },
      power('dc-in', 'DC charging input', 'input', published(12, goggles)),
    ],
  },
  {
    id: 'charger', name: 'SkyRC B6neo', function: 'Balance-charges the flight and spare packs.',
    connections: 'Separate XT60 sockets accept bench DC power and connect to the pack. Attach its JST-XH plug for balancing. USB-C PD can supply bench input.',
    details: { kind: 'bench' }, massKg: published(0.082, charger),
    dimensionsM: [mm(70, charger), mm(50, charger), mm(31, charger)],
    ports: [
      power('dc-positive', 'XT60 DC in +', 'input'), ground('dc-negative', 'XT60 DC in −'),
      power('xt60-positive', 'XT60 charge +', 'output'), ground('xt60-negative', 'XT60 charge −'),
      { id: 'usb-pd', label: 'USB-C PD input', signal: 'usb', direction: 'input' },
      ...balancePorts.map((port): Port => ({ ...port, direction: 'bidirectional' })),
    ],
  },
];

export const benchPartIds = ['battery-spare', 'radio', 'goggles', 'charger'] as const;
export const chargeCurrentA = estimated(1.3, 'Simulator mission uses a conservative 1C balance charge for the 1.3 Ah pack.');
export const chargeCellLimit = published(6, chargerManual);
