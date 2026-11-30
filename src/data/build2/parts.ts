import type { BatterySpec, Datum, MotorPosition, MotorSpec, PartDef, Port, PropSpec, Quad } from '../../contracts';
import { chargeCellLimit, parts as build1Parts } from '../build1/parts';

const frame = 'https://geprc.com/product/gep-mark4-frame/';
const motor = 'https://shop.emax-usa.com/collections/top-selling/products/eco-ii-2207-brushless-motor-1700kv-1900kv-2400kv';
const stack = 'https://geprc.com/product/geprc-taker-f405-bls-60a-v2-stack/';
const fcManual = 'https://geprc.com/wp-content/uploads/2025/04/GEP-F405-HD-V3%E8%AF%B4%E6%98%8E%E4%B9%A6.pdf';
const prop = 'https://www.hqprop.com/hq-freestyle-prop-5x43x3v2s-2cw2ccw-poly-carbonate-p0233.html';
const rp1 = 'https://radiomasterrc.com/products/rp1-expresslrs-2-4ghz-nano-receiver';
const er4 = 'https://radiomasterrc.com/collections/er-series-receivers/products/er4-2-4ghz-elrs-pwm-receiver';
const servo = 'https://shop.emaxmodel.com/products/es9052-coreless-motor-all-purpose-use-digital-servo';
const battery = 'https://chinahobbyline.com/collections/all/products/cnhl-ministar-series-1500mah-22-2v-6s-120c-lipo-battery-with-xt60-plug?variant=42646796239062';

const published = (value: number, source: string): Datum => ({ value, evidence: { kind: 'published', source } });
export const estimated = (value: number, rationale: string): Datum => ({ value, evidence: { kind: 'estimated', rationale } });
const mm = (value: number, source: string) => published(value / 1000, source);
const dimensions = (length: number, width: number, height: number, rationale: string): PartDef['dimensionsM'] =>
  [estimated(length / 1000, rationale), estimated(width / 1000, rationale), estimated(height / 1000, rationale)];

export const wheelbaseM = mm(295, frame);
export const motorPositions: readonly MotorPosition[] = ['FR', 'FL', 'RR', 'RL'];
export const motorDirections: Quad<'cw' | 'ccw'> = { FR: 'ccw', FL: 'cw', RR: 'cw', RL: 'ccw' };
export const motorOutputs = [1, 2, 3, 4] as const;
export const motorOrder = { 1: 'RR', 2: 'FR', 3: 'RL', 4: 'FL' } as const;
export const phaseNames = ['a', 'b', 'c'] as const;

// Lab assignments. CH5 is arming and CH6 is the flight-mode input.
export const releaseChannel = 7;
export const releasePwmOutput = 'pwm1';

const motorSpec: MotorSpec = {
  kvRpmPerV: published(1700, motor),
  resistanceOhm: estimated(0.1729, 'Effective electrical model resistance inferred from the EMAX HQ 5×4.3×3 full-throttle point. It includes commutation losses beyond the published 72 mΩ winding resistance.'),
  noLoadCurrentA: published(1.2, motor),
  rotorInertiaKgM2: estimated(8e-6, 'Approximate radial inertia of the outrunner bell and 3.8 g propeller.'),
  spoolTimeS: estimated(0.035, 'Mechanical and ESC response estimate for an outrunner turning a light tri-blade propeller.'),
};

const propSpec: Omit<PropSpec, 'handedness'> = {
  diameterM: published(0.127, prop),
  pitchM: published(0.10922, prop),
  blades: published(3, prop),
  thrustCoefficient: estimated(0.1669, 'Mean static CT from three EMAX HQ 5×4.3×3 bench points. The test sheet omits the propeller revision.'),
  powerCoefficient: estimated(0.07332, 'Static CP inferred from full-throttle EMAX current, idle draw and rotor speed inferred from the proxy thrust curve.'),
  invertedEfficiency: estimated(0.60, 'Static thrust multiplier for a flipped propeller with the correct rotation.'),
};

const packVoltage = published(22.2, battery);
const pack: BatterySpec = {
  cells: published(6, battery),
  capacityC: published(5400, battery),
  resistanceOhm: estimated(0.014, 'Fresh warm pack estimate of about 2.3 mΩ per cell including leads.'),
  cutoffPerCellV: estimated(3.4, 'Sustained loaded cutoff selected for the simulator endurance condition.'),
  openCircuitCurve: ([[0, 3.30], [0.10, 3.55], [0.25, 3.70], [0.50, 3.82], [0.75, 3.97], [1, 4.20]] as const).map(
    ([fraction, voltage]) => ({
      chargeFraction: estimated(fraction, 'Points used to interpolate state of charge.'),
      perCellV: estimated(voltage, 'Representative room-temperature resting LiPo voltage.'),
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
const flightPack: PartDef = {
  id: 'battery', name: 'CNHL MiniStar 1500 mAh 6S flight pack',
  function: 'Supplies power to the aircraft and determines its endurance.',
  connections: 'The XT60 main lead supplies the ESC. The JST-XH balance lead exposes all six cell taps.',
  details: { kind: 'battery', spec: pack }, massKg: published(0.232, battery),
  dimensionsM: [mm(81, battery), mm(40, battery), mm(39, battery)],
  ports: [
    power('xt60-positive', 'XT60 +', 'output', packVoltage), ground('xt60-negative', 'XT60 −'),
    ground('balance-0', 'JST-XH −'),
    ...Array.from({ length: pack.cells.value }, (_, index) => power(`balance-${index + 1}`, `JST-XH cell ${index + 1}`, 'output')),
  ],
};

function benchPart(id: 'radio' | 'charger'): PartDef {
  const part = build1Parts.find((part) => part.id === id);
  if (!part) throw new Error(`Missing shared bench item ${id}`);
  return part;
}

export const parts: readonly PartDef[] = [
  {
    id: 'frame', name: 'GEPRC Mark4-7 frame',
    function: 'The 7-inch carbon frame carries the propulsion system, electronics and training cradle.',
    connections: 'Motor pads sit at the ends of the arms. The center stack mounts between the decks, with the flight pack above and the cradle beneath.',
    details: { kind: 'structural' }, massKg: published(0.121, frame),
    dimensionsM: [mm(193, frame), mm(223, frame), estimated(0.035, 'Standoff and carbon deck envelope.')], ports: [],
  },
  ...motorPositions.flatMap((position): PartDef[] => {
    const suffix = position.toLowerCase();
    return [
      {
        id: `motor-${suffix}`, name: `EMAX ECO II 2207 1700KV · ${position}`,
        function: 'Turns the propeller at the marked motor position.',
        connections: 'Three phase leads connect to one ESC channel. The propeller rests on the threaded shaft.',
        details: { kind: 'motor', spec: motorSpec }, massKg: published(0.0334, motor),
        dimensionsM: [mm(27.5, motor), mm(27.5, motor), mm(33.2, motor)],
        ports: phaseNames.map((phase) => ({ id: `phase-${phase}`, label: `Phase ${phase.toUpperCase()}`, signal: 'phase', direction: 'input' })),
      },
      {
        id: `prop-${suffix}`, name: `HQProp DP 5×4.3×3 V2S · ${motorDirections[position].toUpperCase()} ${position}`,
        function: 'Moves air down when fitted upright to a motor spinning in the marked direction.',
        connections: 'The 5-inch propeller fits the motor shaft inside the guard.',
        details: { kind: 'prop', spec: { ...propSpec, handedness: motorDirections[position] } },
        massKg: published(0.0038, prop), dimensionsM: [propSpec.diameterM, propSpec.diameterM, mm(6.5, prop)], ports: [],
      },
      {
        id: `guard-${suffix}`, name: `5-inch prop guard · ${position}`,
        function: 'Surrounds the outer edge of the fitted propeller.',
        connections: 'Attaches to the arm around the motor pad and leaves clearance around the propeller tips.',
        details: { kind: 'structural' }, massKg: estimated(0.009, 'Allowance for one lightweight simulator guard.'),
        dimensionsM: dimensions(142, 142, 20, 'Simulated protective rim around a 127 mm propeller disc.'), ports: [],
      },
    ];
  }),
  {
    id: 'esc', name: 'GEPRC TAKER H60_BLS 60A 4-in-1 ESC',
    function: 'Converts flight pack power into three switched phases at each motor.',
    connections: 'The XT60 lead supplies the input pads. The capacitor sits across those pads and the stack harness carries battery power and motor signals.',
    details: { kind: 'esc', currentLimitA: published(60, stack) }, massKg: published(0.0149, stack),
    dimensionsM: [mm(45.7, stack), mm(42, stack), estimated(0.006, 'Board and component envelope.')],
    ports: [
      power('vbat', 'Battery +', 'input', packVoltage), ground('gnd', 'Battery −'),
      power('cap-vbat', 'Battery + at capacitor', 'output', packVoltage), ground('cap-gnd', 'Battery − at capacitor'),
      power('fc-vbat', 'BAT to FC', 'output', packVoltage), ground('fc-gnd', 'FC harness GND'),
      ...motorOutputs.flatMap((output): Port[] => [
        { id: `m${output}`, label: `M${output} DShot`, signal: 'dshot', direction: 'input' },
        ...phaseNames.map((phase): Port => ({ id: `m${output}-${phase}`, label: `M${output} phase ${phase.toUpperCase()}`, signal: 'phase', direction: 'output' })),
      ]),
    ],
  },
  {
    id: 'fc', name: 'GEPRC GEP-F405-HD V3 flight controller',
    function: 'Reads attitude sensors and pilot controls and commands the ESC.',
    connections: 'The RP1 exchanges CRSF data over R2 and T2. The regulated 5 V rail supplies the receivers and the small servo.',
    details: { kind: 'device', role: 'fc' }, massKg: published(0.0073, stack),
    dimensionsM: dimensions(37.15, 37.15, 5, 'Board and component envelope of the GEP-F405-HD V3.'),
    ports: [
      power('vbat', 'BAT', 'input', packVoltage), ground('gnd', 'Stack harness GND'),
      ...motorOutputs.map((output): Port => ({ id: `m${output}`, label: `M${output}`, signal: 'dshot', direction: 'output' })),
      power('rx-5v', 'RP1 5V', 'output', fc5V), ground('rx-gnd', 'RP1 GND'),
      { id: 'r2', label: 'R2', signal: 'uart', direction: 'input' },
      { id: 't2', label: 'T2', signal: 'uart', direction: 'output' },
      power('pwm-5v', 'ER4 5V', 'output', fc5V), ground('pwm-gnd', 'ER4 GND'),
      { id: 'usb', label: 'USB-C', signal: 'usb', direction: 'bidirectional' },
    ],
  },
  {
    id: 'receiver', name: 'RadioMaster RP1 V2 TCXO ExpressLRS receiver',
    function: 'Carries flight controls to the FC and is the only receiver that sends telemetry to the radio.',
    connections: 'Connect power and cross the UART pins. The supplied T-antenna plugs into U.FL.',
    details: { kind: 'device', role: 'receiver' }, massKg: published(0.0022, rp1),
    dimensionsM: [mm(13, rp1), mm(11, rp1), mm(3, rp1)],
    ports: [
      power('5v', '5V', 'input', published(5, rp1)), ground('gnd'),
      { id: 'tx', label: 'TX', signal: 'uart', direction: 'output' },
      { id: 'rx', label: 'RX', signal: 'uart', direction: 'input' },
      { id: 'ufl', label: 'U.FL T-antenna', signal: 'rf', direction: 'bidirectional' },
    ],
  },
  {
    id: 'receiver-pwm', name: 'RadioMaster ER4 ExpressLRS PWM receiver',
    function: 'Receives the same pilot link and controls the simulated latch servo with telemetry disabled.',
    connections: `PWM 1 follows the Pocket’s CH${releaseChannel} release switch. The servo draws from the receiver’s 5 V and ground rail.`,
    details: { kind: 'device', role: 'receiver' }, massKg: published(0.003, er4),
    dimensionsM: [mm(30, er4), mm(15, er4), mm(5, er4)],
    ports: [
      power('5v', 'Rail 5V in', 'input', fc5V), ground('gnd', 'Rail GND in'),
      power('servo-5v', 'Servo 5V', 'output', fc5V), ground('servo-gnd', 'Servo GND'),
      ...[1, 2, 3, 4].map((output): Port => ({ id: `pwm${output}`, label: `PWM ${output}`, signal: 'pwm', direction: 'output' })),
      { id: 'antenna', label: 'ExpressLRS antenna', signal: 'rf', direction: 'input' },
    ],
  },
  {
    id: 'servo', name: 'EMAX ES9052MD digital servo',
    function: 'Moves the simulated cradle latch when the pilot operates the assigned switch.',
    connections: 'The JR plug carries 5 V, ground and PWM from the ER4. The servo horn operates the cradle latch.',
    details: { kind: 'device', role: 'servo' }, massKg: published(0.0055, servo),
    dimensionsM: [mm(19.9, servo), mm(8.8, servo), mm(23.1, servo)],
    ports: [
      power('5v', 'JR power', 'input', fc5V), ground('gnd', 'JR ground'),
      { id: 'signal', label: 'JR signal', signal: 'pwm', direction: 'input' },
    ],
  },
  {
    id: 'cradle', name: 'Training cradle, latch and landing feet',
    function: 'Retains the inert package until the pilot releases the latch in the simulator.',
    connections: 'Sits below the center deck. The servo moves the latch and the landing feet keep the package off the ground.',
    details: { kind: 'structural' }, massKg: estimated(0.024, 'Allowance for the simulated cradle, latch and landing feet.'),
    dimensionsM: dimensions(84, 78, 66, 'Envelope of the simulated cradle including landing feet.'), ports: [],
  },
  {
    id: 'payload', name: 'Inert training package',
    function: 'Provides a visible removable load for the simulated drop exercise.',
    connections: 'Seats beneath the center frame and is retained by the cradle latch.',
    details: { kind: 'payload' }, massKg: estimated(0.1, 'Nominal simulation training load, selected for a visible mass change.'),
    dimensionsM: dimensions(52, 40, 30, 'Envelope of the simulated inert package.'), ports: [],
  },
  {
    id: 'wiring', name: '12 AWG wiring and XT60 lead',
    function: 'Connects the flight pack to the ESC and carries the flight electronics’ power and signals.',
    connections: 'The XT60 lead carries battery power. Other wires connect the stack, receivers and servo. Select the endpoints on their devices.',
    details: { kind: 'structural' }, massKg: estimated(0.017, 'Allowance for the lead, XT60, trimmed motor leads, harness and installation hardware.'),
    dimensionsM: dimensions(60, 18, 14, 'Approximate envelope of the routed power lead and harness.'), ports: [],
  },
  {
    id: 'capacitor', name: 'ESC input capacitor',
    function: 'Reduces voltage spikes on the ESC power input.',
    connections: 'Connect the capacitor across the input, matching its marked positive and negative leads to the ESC pads.',
    details: { kind: 'device', role: 'other' }, massKg: estimated(0.0045, 'Allowance for the capacitor supplied with the stack.'),
    dimensionsM: dimensions(21, 13, 13, 'Approximate cylindrical envelope of the stack capacitor.'),
    ports: [power('positive', '+', 'input', packVoltage), ground('negative', '−')],
  },
  flightPack,
  {
    ...flightPack, id: 'battery-spare', name: 'CNHL MiniStar 1500 mAh 6S spare pack',
    function: 'Stays at the bench as a replacement for the flight pack.',
  },
  {
    ...benchPart('radio'),
    connections: 'Shares one ExpressLRS pilot link with the RP1 and ER4. The top USB-C data port provides joystick input to the browser.',
  },
  benchPart('charger'),
];

export const benchPartIds = ['battery-spare', 'radio', 'charger'] as const;
export const chargeCurrentA = estimated(1.5, 'Nominal 1C balance charge in the simulator for the 1.5 Ah flight pack.');
export { chargeCellLimit };
