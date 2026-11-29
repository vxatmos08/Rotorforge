import type { AssemblyStep, BuildData, Connection, Mission, MountDef, Pose, Vec3 } from '../../contracts';
import { chargeCurrentA, motorDirections, motorOrder, motorOutputs, motorPositions, parts, phaseNames, wheelbaseM } from './parts';
import { reference } from './reference';

export { benchPartIds, chargeCellLimit, chargeCurrentA } from './parts';

const pose = (positionM: Vec3): Pose => ({ positionM, orientation: [0, 0, 0, 1] });

// ESTIMATED body-coordinate anchors. The diagonal uses the published wheelbase.
const halfLengthM = 0.072;
const halfWidthM = Math.sqrt((wheelbaseM.value / 2) ** 2 - halfLengthM ** 2);

const coreMounts: readonly MountDef[] = [
  { id: 'frame', poseBody: pose([0, 0, 0]) },
  { id: 'esc', poseBody: pose([0, 0, -0.007]) },
  { id: 'fc', poseBody: pose([0, 0, -0.019]) },
  { id: 'camera', poseBody: pose([0.048, 0, -0.019]) },
  { id: 'vtx', poseBody: pose([-0.045, 0, -0.009]) },
  { id: 'receiver', poseBody: pose([-0.025, 0, -0.026]) },
  { id: 'buzzer', poseBody: pose([-0.045, -0.023, -0.022]) },
  { id: 'antenna', poseBody: pose([-0.071, 0, -0.034]) },
  { id: 'wiring', poseBody: pose([-0.018, 0.014, -0.015]) },
  { id: 'battery', poseBody: pose([0, 0, -0.049]) },
];

const mounts: readonly MountDef[] = [
  ...coreMounts,
  ...motorPositions.flatMap((position): MountDef[] => {
    const suffix = position.toLowerCase();
    const x = position.startsWith('F') ? halfLengthM : -halfLengthM;
    const y = position.endsWith('R') ? halfWidthM : -halfWidthM;
    return [
      { id: `motor-${suffix}`, identifiedMotorPosition: position, poseBody: pose([x, y, -0.011]) },
      { id: `prop-${suffix}`, identifiedMotorPosition: position, poseBody: pose([x, y, -0.024]) },
    ];
  }),
];

function place(mount: MountDef, prerequisites: readonly string[]): AssemblyStep {
  const part = parts.find(({ id }) => id === mount.id);
  if (!part) throw new Error(`No part for Build 1 mount ${mount.id}`);
  return {
    id: `place-${mount.id}`, title: `Mount ${part.name}`, instructions: part.connections, prerequisites,
    action: { type: 'place', placement: { partId: part.id, mountId: mount.id, poseBody: mount.poseBody, attachment: 'normal' } },
  };
}

function wire(from: string, out: string, to: string, input: string): AssemblyStep {
  const connection: Connection = { from: { partId: from, portId: out }, to: { partId: to, portId: input } };
  const fromLabel = parts.find(({ id }) => id === from)?.ports.find(({ id }) => id === out)?.label;
  const toLabel = parts.find(({ id }) => id === to)?.ports.find(({ id }) => id === input)?.label;
  if (!fromLabel || !toLabel) throw new Error(`Missing Build 1 wire endpoint for ${from}.${out} or ${to}.${input}`);
  return {
    id: `wire-${from}-${out}-${to}-${input}`,
    title: `Connect ${from} ${fromLabel} to ${to} ${toLabel}`,
    instructions: `Select ${fromLabel} on ${from}, then ${toLabel} on ${to}.`,
    prerequisites: [`place-${from}`, `place-${to}`, 'place-wiring'], action: { type: 'connect', connection },
  };
}

const powerWiring = [
  wire('battery', 'xt60-positive', 'esc', 'vbat'), wire('battery', 'xt60-negative', 'esc', 'gnd'),
  wire('esc', 'fc-vbat', 'fc', 'vbat'), wire('esc', 'fc-gnd', 'fc', 'gnd'),
];
const escWiring = motorOutputs.flatMap((output) => [
  wire('fc', `m${output}`, 'esc', `m${output}`),
  ...phaseNames.map((phase) => wire('esc', `m${output}-${phase}`, `motor-${motorOrder[output].toLowerCase()}`, `phase-${phase}`)),
]);
const receiverWiring = [
  wire('fc', 'rx-5v', 'receiver', '5v'), wire('fc', 'rx-gnd', 'receiver', 'gnd'),
  wire('fc', 't2', 'receiver', 'rx'), wire('receiver', 'tx', 'fc', 'r2'),
];
const videoWiring = [
  wire('fc', 'cam-5v', 'camera', '5v'), wire('fc', 'cam-gnd', 'camera', 'gnd'),
  wire('camera', 'video', 'fc', 'cam'), wire('fc', 'vtx', 'vtx', 'video'),
  wire('fc', 'vtx-5v', 'vtx', '5v-in'), wire('fc', 'vtx-gnd', 'vtx', 'pgnd'),
  wire('fc', 't1', 'vtx', 'irc'), wire('vtx', 'mmcx', 'antenna', 'mmcx'),
];
const buzzerWiring = [wire('fc', 'bz-5v', 'buzzer', 'positive'), wire('fc', 'bz-negative', 'buzzer', 'negative')];
const wireSteps = [...powerWiring, ...escWiring, ...receiverWiring, ...videoWiring, ...buzzerWiring];
const expectedConnections = wireSteps.flatMap((step) => step.action.type === 'connect' ? [step.action.connection] : []);
const ids = (steps: readonly AssemblyStep[]): string[] => steps.map(({ id }) => id);

const mountSteps = mounts.filter(({ id }) => !id.startsWith('prop-')).map((mount) => {
  if (mount.id === 'frame') return place(mount, []);
  return place(mount, [mount.id === 'fc' ? 'place-esc' : 'place-frame']);
});
const motorChecks = motorOutputs.flatMap((output): AssemblyStep[] => {
  const position = motorOrder[output];
  const spin = motorDirections[position];
  const directionId = `set-motor-${position.toLowerCase()}-direction`;
  const wiringForOutput = escWiring.filter(({ id }) => id.startsWith(`wire-fc-m${output}-`) || id.startsWith(`wire-esc-m${output}-`));
  return [
    {
      id: directionId, title: `Set ${position} motor to ${spin.toUpperCase()}`,
      instructions: 'Leave the propeller off and set the direction as viewed from above.',
      prerequisites: [...ids(powerWiring), ...ids(wiringForOutput)], action: { type: 'set-motor-direction', position, spin },
    },
    {
      id: `motor-test-${output}`, title: `Check M${output} at ${position}`,
      instructions: `With props removed, confirm M${output} turns ${spin.toUpperCase()} at ${position}.`,
      prerequisites: [directionId, 'place-wiring', ...ids(powerWiring), ...ids(wiringForOutput)], action: { type: 'motor-test', output },
    },
  ];
});
const fitProps = mounts.filter(({ id }) => id.startsWith('prop-')).map((mount) => place(mount, motorOutputs.map((output) => `motor-test-${output}`)));
const bind: AssemblyStep = {
  id: 'bind-receiver', title: 'Bind the ELRS receiver', instructions: 'Pair the Pocket ELRS with the RP1 V2 after crossing TX and RX.',
  prerequisites: [...ids(receiverWiring), ...ids(powerWiring)], action: { type: 'bind-receiver' },
};
const video: AssemblyStep = {
  id: 'set-video-channel', title: 'Match the FPV channel', instructions: 'Tune the TX800 and EV800D to the same RaceBand channel.',
  prerequisites: [...ids(videoWiring), ...ids(powerWiring)], action: { type: 'set-video-channel', vtxChannel: 'R1', goggleChannel: 'R1' },
};
const charge: AssemblyStep = {
  id: 'charge-battery', title: 'Balance-charge the flight pack',
  instructions: 'Use the B6neo bench charger in LiPo balance mode with the cell count and charge current shown.',
  prerequisites: ['place-battery', ...ids(fitProps)],
  action: { type: 'charge', cells: 6, currentA: chargeCurrentA.value },
};
const power: AssemblyStep = {
  id: 'power-on', title: 'Power on and prepare to fly', instructions: 'Run the pre-power checks and continue to the cockpit for arming and hover.',
  prerequisites: ['place-wiring', ...ids(wireSteps), bind.id, video.id, charge.id], action: { type: 'power', enabled: true },
};

const assemblySteps: readonly AssemblyStep[] = [...mountSteps, ...wireSteps, bind, video, ...motorChecks, ...fitProps, charge, power];
const missions: readonly Mission[] = [
  { id: 'mount-motors-stack', title: 'Mount motors and stack', steps: ['place-frame', ...motorPositions.map((position) => `place-motor-${position.toLowerCase()}`), 'place-esc', 'place-fc'] },
  { id: 'wire-power-esc', title: 'Wire power and ESC', steps: ['place-wiring', 'place-battery', ...ids(powerWiring), ...ids(escWiring)] },
  { id: 'wire-bind-receiver', title: 'Wire and bind the receiver', steps: ['place-receiver', ...ids(receiverWiring), bind.id] },
  { id: 'wire-tune-video', title: 'Wire and tune the camera and VTX', steps: ['place-camera', 'place-vtx', 'place-antenna', ...ids(videoWiring), video.id, 'place-buzzer', ...ids(buzzerWiring)] },
  { id: 'verify-fit-props', title: 'Check motor order and direction, then fit props', steps: [...ids(motorChecks), ...ids(fitProps)] },
  { id: 'charge-arm-hover', title: 'Charge, arm and hover', steps: [charge.id, power.id] },
];

export const build: BuildData = {
  id: 'build1', title: '5-inch 6S FPV quad', sizeClass: '5-inch', wheelbaseM, parts, mounts, motorOrder, motorDirections,
  expectedConnections, assemblySteps, missions, reference,
  comparison: { prop: 'HQProp 5×4.3×3 V1S', battery: '6S 1300 mAh LiPo', flightController: 'GEPRC GEP-F405-HD V3', autonomy: 'Pilot-controlled acro and angle' },
};
