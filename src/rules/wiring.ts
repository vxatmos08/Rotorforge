import type { AssemblyState, BuildDefinition, Connection, MotorOutput, PartDef, Port, PortRef } from '../contracts';

const motorOutputs = [1, 2, 3, 4] as const;
const phaseNames = ['a', 'b', 'c'] as const;

export function catalogParts(build: BuildDefinition): Map<string, PartDef> {
  return new Map(build.parts.map((part) => [part.id, part]));
}

export function findPort(partsById: ReadonlyMap<string, PartDef>, ref: PortRef): Port | undefined {
  return partsById.get(ref.partId)?.ports.find(({ id }) => id === ref.portId);
}

function samePort(a: PortRef, b: PortRef): boolean {
  return a.partId === b.partId && a.portId === b.portId;
}

export function sameWire(a: Connection, b: Connection): boolean {
  return (samePort(a.from, b.from) && samePort(a.to, b.to)) || (samePort(a.from, b.to) && samePort(a.to, b.from));
}

const boardRails = [
  ['esc', 'vbat', 'fc-vbat', 'cap-vbat'],
  ['esc', 'gnd', 'fc-gnd', 'cap-gnd'],
  ['fc', 'gnd', 'rx-gnd', 'cam-gnd', 'vtx-gnd', 'pwm-gnd'],
  ['fc', 'rx-5v', 'cam-5v', 'vtx-5v', 'bz-5v', 'pwm-5v'],
  ['vtx', 'pgnd', 'gnd'],
  ['receiver-pwm', '5v', 'servo-5v'],
  ['receiver-pwm', 'gnd', 'servo-gnd'],
] as const;

function pinKey(partId: string, portId: string): string {
  return `${partId}:${portId}`;
}

interface MotorRoute {
  readonly fcOutput: MotorOutput | null;
  readonly reversedPhases: boolean;
}

export function inspectWiring(state: AssemblyState, partsById: ReadonlyMap<string, PartDef>, pwmOutput?: string) {
  const installed = new Set(state.placements.map(({ partId }) => partId));
  const parent = new Map<string, string>();
  function root(key: string): string {
    let current = key;
    let next = parent.get(current);
    while (next !== undefined) {
      current = next;
      next = parent.get(current);
    }
    return current;
  }
  function join(first: string, second: string) {
    const firstRoot = root(first);
    const secondRoot = root(second);
    if (firstRoot !== secondRoot) parent.set(secondRoot, firstRoot);
  }
  for (const { from, to } of state.connections) {
    if (!installed.has(from.partId) || !installed.has(to.partId) || !findPort(partsById, from) || !findPort(partsById, to)) continue;
    join(pinKey(from.partId, from.portId), pinKey(to.partId, to.portId));
  }
  for (const [part, primary, ...pads] of boardRails) {
    if (!installed.has(part)) continue;
    for (const pad of pads) {
      if (findPort(partsById, { partId: part, portId: pad })) join(pinKey(part, primary), pinKey(part, pad));
    }
  }
  const otherMembers = new Map<string, number>();
  for (const key of parent.keys()) {
    const net = root(key);
    otherMembers.set(net, (otherMembers.get(net) ?? 0) + 1);
  }

  function linked(a: string, aPort: string, b: string, bPort: string): boolean {
    return installed.has(a) && installed.has(b) && root(pinKey(a, aPort)) === root(pinKey(b, bPort));
  }

  function isolatedLink(a: string, aPort: string, b: string, bPort: string): boolean {
    if (!linked(a, aPort, b, bPort)) return false;
    const net = root(pinKey(a, aPort));
    // Each modeled data/phase signal is point-to-point. A short to a third pad invalidates the route.
    return otherMembers.get(net) === 1;
  }

  const batteryShorted = linked('battery', 'xt60-positive', 'battery', 'xt60-negative');
  const batteryReversed = !batteryShorted && linked('battery', 'xt60-negative', 'esc', 'vbat') && linked('battery', 'xt60-positive', 'esc', 'gnd');
  const escPowered = !batteryShorted && linked('battery', 'xt60-positive', 'esc', 'vbat') && linked('battery', 'xt60-negative', 'esc', 'gnd');
  const fcPowered = escPowered && linked('esc', 'fc-vbat', 'fc', 'vbat') && linked('esc', 'fc-gnd', 'fc', 'gnd') && !linked('fc', 'vbat', 'fc', 'rx-5v');
  const fcRegulated = fcPowered && !linked('fc', 'rx-5v', 'fc', 'gnd');

  const receiverPowered = fcRegulated && linked('fc', 'rx-5v', 'receiver', '5v') && linked('fc', 'rx-gnd', 'receiver', 'gnd');
  const receiverSignal = isolatedLink('fc', 't2', 'receiver', 'rx') && isolatedLink('receiver', 'tx', 'fc', 'r2');
  const pwmReceiverPowered = fcRegulated && linked('fc', 'pwm-5v', 'receiver-pwm', '5v') && linked('fc', 'pwm-gnd', 'receiver-pwm', 'gnd');
  const servoPowered = pwmReceiverPowered && linked('receiver-pwm', 'servo-5v', 'servo', '5v') && linked('receiver-pwm', 'servo-gnd', 'servo', 'gnd');
  const servoSignal = pwmOutput !== undefined && isolatedLink('receiver-pwm', pwmOutput, 'servo', 'signal');
  const cameraPowered = fcRegulated && linked('fc', 'cam-5v', 'camera', '5v') && linked('fc', 'cam-gnd', 'camera', 'gnd');
  const vtxPowered = fcRegulated && linked('fc', 'vtx-5v', 'vtx', '5v-in') && linked('fc', 'vtx-gnd', 'vtx', 'pgnd');
  const videoSignal = cameraPowered && isolatedLink('camera', 'video', 'fc', 'cam') && isolatedLink('fc', 'vtx', 'vtx', 'video');
  const antennaConnected = isolatedLink('vtx', 'mmcx', 'antenna', 'mmcx');

  function motorRoute(motorId: string): MotorRoute {
    for (const channel of motorOutputs) {
      const phases = phaseNames.map((phase) => phaseNames.findIndex((escPhase) => isolatedLink('esc', `m${channel}-${escPhase}`, motorId, `phase-${phase}`)));
      const [a, b, c] = phases;
      if (a === undefined || b === undefined || c === undefined || a < 0 || b < 0 || c < 0 || new Set(phases).size !== 3) continue;
      const swaps = Number(a > b) + Number(a > c) + Number(b > c);
      return {
        fcOutput: motorOutputs.find((output) => isolatedLink('fc', `m${output}`, 'esc', `m${channel}`)) ?? null,
        reversedPhases: swaps % 2 === 1,
      };
    }
    return { fcOutput: null, reversedPhases: false };
  }

  return {
    motorRoute, batteryShorted, batteryReversed, escPowered, fcPowered, receiverPowered, receiverSignal,
    pwmReceiverPowered, servoPowered, servoSignal, vtxPowered, videoSignal, antennaConnected,
  };
}
