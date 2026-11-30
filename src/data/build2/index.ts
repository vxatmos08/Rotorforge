import type { AssemblyStep, BuildData, Connection, Evidence, Mission, MountDef, Pose, Vec3 } from '../../contracts';
import {
  chargeCurrentA, motorDirections, motorOrder, motorOutputs, motorPositions, parts, phaseNames,
  releaseChannel, releasePwmOutput, wheelbaseM,
} from './parts';
import { reference } from './reference';

export { benchPartIds, chargeCellLimit, chargeCurrentA, releaseChannel, releasePwmOutput } from './parts';

export const practiceTarget: { readonly centerWorldM: Vec3; readonly radiusM: number; readonly evidence: Evidence } = {
  centerWorldM: [1.5, 0, 0], radiusM: 0.75,
  evidence: { kind: 'estimated', rationale: 'Nearby simulation marker with room for pilot hover variation.' },
};

const pose = (positionM: Vec3): Pose => ({ positionM, orientation: [0, 0, 0, 1] });

// ESTIMATED body-frame anchors. The diagonal uses the published Mark4-7 wheelbase.
const halfLengthM = 0.096;
const halfWidthM = Math.sqrt((wheelbaseM.value / 2) ** 2 - halfLengthM ** 2);

const coreMounts: readonly MountDef[] = [
  { id: 'frame', poseBody: pose([0, 0, 0]) },
  { id: 'esc', poseBody: pose([0, 0, -0.007]) },
  { id: 'fc', poseBody: pose([0, 0, -0.019]) },
  { id: 'receiver', poseBody: pose([-0.038, -0.014, -0.019]) },
  { id: 'receiver-pwm', poseBody: pose([-0.046, 0.014, -0.014]) },
  { id: 'servo', poseBody: pose([0.041, 0, 0.025]) },
  { id: 'cradle', poseBody: pose([0.02, 0, 0.042]) },
  { id: 'payload', poseBody: pose([0.026, 0, 0.05]) },
  { id: 'wiring', poseBody: pose([-0.018, 0.012, -0.015]) },
  { id: 'capacitor', poseBody: pose([-0.064, 0, -0.014]) },
  { id: 'battery', poseBody: pose([-0.01, 0, -0.046]) },
];

const mounts: readonly MountDef[] = [
  ...coreMounts,
  ...motorPositions.flatMap((position): MountDef[] => {
    const suffix = position.toLowerCase();
    const x = position.startsWith('F') ? halfLengthM : -halfLengthM;
    const y = position.endsWith('R') ? halfWidthM : -halfWidthM;
    return [
      { id: `motor-${suffix}`, identifiedMotorPosition: position, poseBody: pose([x, y, -0.013]) },
      { id: `prop-${suffix}`, identifiedMotorPosition: position, poseBody: pose([x, y, -0.031]) },
      { id: `guard-${suffix}`, identifiedMotorPosition: position, poseBody: pose([x, y, -0.027]) },
    ];
  }),
];

function place(mount: MountDef, prerequisites: readonly string[]): AssemblyStep {
  const part = parts.find(({ id }) => id === mount.id);
  if (!part) throw new Error(`No part for Build 2 mount ${mount.id}`);
  return {
    id: `place-${mount.id}`, title: `Mount ${part.name}`, instructions: part.connections, prerequisites,
    action: { type: 'place', placement: { partId: part.id, mountId: mount.id, poseBody: mount.poseBody, attachment: 'normal' } },
  };
}

function wire(from: string, out: string, to: string, input: string): AssemblyStep {
  const connection: Connection = { from: { partId: from, portId: out }, to: { partId: to, portId: input } };
  const fromLabel = parts.find(({ id }) => id === from)?.ports.find(({ id }) => id === out)?.label;
  const toLabel = parts.find(({ id }) => id === to)?.ports.find(({ id }) => id === input)?.label;
  if (!fromLabel || !toLabel) throw new Error(`Missing Build 2 wire endpoint for ${from}.${out} or ${to}.${input}`);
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
  wire('esc', 'cap-vbat', 'capacitor', 'positive'), wire('esc', 'cap-gnd', 'capacitor', 'negative'),
];
const escWiring = motorOutputs.flatMap((output) => [
  wire('fc', `m${output}`, 'esc', `m${output}`),
  ...phaseNames.map((phase) => wire('esc', `m${output}-${phase}`, `motor-${motorOrder[output].toLowerCase()}`, `phase-${phase}`)),
]);
const receiverWiring = [
  wire('fc', 'rx-5v', 'receiver', '5v'), wire('fc', 'rx-gnd', 'receiver', 'gnd'),
  wire('fc', 't2', 'receiver', 'rx'), wire('receiver', 'tx', 'fc', 'r2'),
  wire('fc', 'pwm-5v', 'receiver-pwm', '5v'), wire('fc', 'pwm-gnd', 'receiver-pwm', 'gnd'),
];
const releaseWiring = [
  wire('receiver-pwm', 'servo-5v', 'servo', '5v'), wire('receiver-pwm', 'servo-gnd', 'servo', 'gnd'),
  wire('receiver-pwm', releasePwmOutput, 'servo', 'signal'),
];
const wireSteps = [...powerWiring, ...escWiring, ...receiverWiring, ...releaseWiring];
const expectedConnections = wireSteps.flatMap((step) => step.action.type === 'connect' ? [step.action.connection] : []);
const ids = (steps: readonly AssemblyStep[]): string[] => steps.map(({ id }) => id);

const mountSteps = mounts.filter(({ id }) => !id.startsWith('prop-') && id !== 'payload').map((mount) => {
  if (mount.id === 'frame') return place(mount, []);
  if (mount.id === 'fc' || mount.id === 'capacitor') return place(mount, ['place-esc']);
  if (mount.id === 'servo') return place(mount, ['place-cradle']);
  return place(mount, ['place-frame']);
});
const bind: AssemblyStep = {
  id: 'bind-receiver', title: 'Bind both ELRS receivers',
  instructions: 'Pair the Pocket with the RP1 and ER4 in the simulator. Leave telemetry enabled on the RP1 and disabled on the ER4.',
  prerequisites: [...ids(receiverWiring), ...ids(powerWiring)], action: { type: 'bind-receiver' },
};
const motorChecks = motorOutputs.flatMap((output): AssemblyStep[] => {
  const position = motorOrder[output];
  const spin = motorDirections[position];
  const directionId = `set-motor-${position.toLowerCase()}-direction`;
  const outputWires = escWiring.filter(({ id }) => id.startsWith(`wire-fc-m${output}-`) || id.startsWith(`wire-esc-m${output}-`));
  return [
    {
      id: directionId, title: `Set ${position} motor to ${spin.toUpperCase()}`,
      instructions: 'Leave the propeller off and set the direction as viewed from above.',
      prerequisites: [...ids(powerWiring), ...ids(outputWires)], action: { type: 'set-motor-direction', position, spin },
    },
    {
      id: `motor-test-${output}`, title: `Check M${output} at ${position}`,
      instructions: `With props removed, confirm M${output} turns ${spin.toUpperCase()} at ${position}.`,
      prerequisites: [directionId], action: { type: 'motor-test', output },
    },
  ];
});
const releaseCheck: AssemblyStep = {
  id: 'test-release', title: 'Check the latch with props removed',
  instructions: `With the cradle empty, verify that CH${releaseChannel} moves the simulated latch. Reset the switch to closed before loading.`,
  prerequisites: [bind.id, ...ids(releaseWiring)], action: { type: 'test-release', channel: releaseChannel },
};
const fitProps = mounts.flatMap((mount) => {
  const suffix = mount.id.slice('prop-'.length);
  return mount.id.startsWith('prop-') ? [place(mount, [
    `place-guard-${suffix}`, `place-motor-${suffix}`, releaseCheck.id, ...motorOutputs.map((output) => `motor-test-${output}`),
  ])] : [];
});
const payloadMount = coreMounts.find(({ id }) => id === 'payload');
if (!payloadMount) throw new Error('No Build 2 training package mount');
const loadPayload = place(payloadMount, [releaseCheck.id]);
const charge: AssemblyStep = {
  id: 'charge-battery', title: 'Balance-charge the flight pack',
  instructions: 'Use the B6neo in LiPo balance mode and leave the spare pack on the bench.',
  prerequisites: ['place-battery'], action: { type: 'charge', cells: 6, currentA: chargeCurrentA.value },
};
const power: AssemblyStep = {
  id: 'power-on', title: 'Power on for the training drop',
  instructions: `Arm and take off in the simulator. Hover over the ground marker, operate CH${releaseChannel} once, then recover to a steady hover and land.`,
  prerequisites: [...ids(wireSteps), ...ids(fitProps), loadPayload.id, bind.id, charge.id], action: { type: 'power', enabled: true },
};

const assemblySteps = [...mountSteps, ...wireSteps, bind, ...motorChecks, releaseCheck, loadPayload, ...fitProps, charge, power];
const missions: readonly Mission[] = [
  { id: 'mount-airframe', title: 'Mount the stack, motors and guards', steps: ['place-frame', 'place-esc', 'place-fc', ...motorPositions.flatMap((position) => [`place-motor-${position.toLowerCase()}`, `place-guard-${position.toLowerCase()}`])] },
  { id: 'wire-propulsion', title: 'Wire power and propulsion', steps: ['place-wiring', 'place-capacitor', 'place-battery', ...ids(powerWiring), ...ids(escWiring)] },
  { id: 'wire-and-bind', title: 'Wire and bind the receivers', steps: ['place-receiver', 'place-receiver-pwm', ...ids(receiverWiring), bind.id] },
  { id: 'latch-bench', title: 'Wire and check the latch with props removed', steps: ['place-cradle', 'place-servo', ...ids(releaseWiring), releaseCheck.id] },
  { id: 'prepare-flight', title: 'Verify motor order, fit props and load the package', steps: [...ids(motorChecks), ...ids(fitProps), loadPayload.id, charge.id] },
  { id: 'training-drop', title: 'Hover, release the training package and land', steps: [power.id] },
];

export const build: BuildData = {
  id: 'build2', title: 'Training payload quad', sizeClass: '7-inch frame / 5-inch props', wheelbaseM,
  parts, mounts, motorOrder, motorDirections, expectedConnections, assemblySteps, missions, reference,
  comparison: { prop: 'HQProp 5×4.3×3 V2S', battery: '6S 1500 mAh LiPo', flightController: 'GEPRC GEP-F405-HD V3', autonomy: 'Pilot-controlled flight and release' },
};
