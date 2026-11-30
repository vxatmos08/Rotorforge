import type {
  AssemblyAction, AssemblyIssue, AssemblyIssueCode, AssemblyResult, AssemblyRules, AssemblyState, AssemblyStep, BuildDefinition,
  Connection, MotorOutput, Placement, Pose, PortRef,
} from '../contracts';
import { catalogMounts, createPhysicalConfig, flightReceiverPairing, placementAt, releaseReceiverPairing } from './physical';
import type { ReleaseSetup } from './physical';
import { catalogParts, findPort, inspectWiring, sameWire } from './wiring';

interface QuadOptions {
  readonly chargeCellLimit: number;
  readonly chargeCurrentA: number;
  readonly release?: ReleaseSetup;
}

const benchActions = new Set<AssemblyAction['type']>(['motor-test', 'bind-receiver', 'set-video-channel', 'test-release', 'charge']);
const storedSettings = new Set(['bind-receiver', 'set-video-channel']);
const poseTolerance = 1e-4;

function issue(code: AssemblyIssueCode, message: string, partIds: readonly string[] = [], severity: AssemblyIssue['severity'] = 'error'): AssemblyIssue {
  return { code, message, partIds, severity };
}

function reject(code: AssemblyIssueCode, message: string, partIds: readonly string[] = []): AssemblyResult {
  return { ok: false, issues: [issue(code, message, partIds)] };
}

function accept(state: AssemblyState, warnings: readonly AssemblyIssue[] = []): AssemblyResult {
  return { ok: true, state, warnings };
}

function validPose({ positionM, orientation }: Pose): boolean {
  return positionM.every(Number.isFinite) && orientation.every(Number.isFinite) && Math.abs(Math.hypot(...orientation) - 1) <= poseTolerance;
}

function aligned(a: Pose, b: Pose): boolean {
  const [x, y, z, w] = a.orientation;
  const [u, v, s, t] = b.orientation;
  const [dx, dy, dz] = a.positionM;
  const [ex, ey, ez] = b.positionM;
  return Math.abs(Math.abs(x * u + y * v + z * s + w * t) - 1) <= poseTolerance && Math.hypot(dx - ex, dy - ey, dz - ez) <= poseTolerance;
}

function installed(state: AssemblyState, partId: string): boolean {
  return state.placements.some((placement) => placement.partId === partId);
}

function hasWire(state: AssemblyState, wire: Connection): boolean {
  return state.connections.some((candidate) => sameWire(candidate, wire));
}

function complete(step: AssemblyStep, state: AssemblyState): boolean {
  const { action } = step;
  switch (action.type) {
    case 'place': {
      const mount = placementAt(state, action.placement.mountId);
      return mount?.partId === action.placement.partId && mount.attachment === 'normal' && aligned(mount.poseBody, action.placement.poseBody);
    }
    case 'connect': return hasWire(state, action.connection);
    case 'set-motor-direction': return state.motorDirections[action.position] === action.spin;
    case 'power': return state.powered === action.enabled;
    default: return state.benchChecks.includes(step.id);
  }
}

function recordCheck(state: AssemblyState, id: string): AssemblyState {
  return state.benchChecks.includes(id) ? state : { ...state, benchChecks: [...state.benchChecks, id] };
}

export function createQuadRules(build: BuildDefinition, { chargeCellLimit, chargeCurrentA, release }: QuadOptions): AssemblyRules {
  const stepsById = new Map(build.assemblySteps.map((step) => [step.id, step]));
  const benchSteps = build.assemblySteps.filter(({ action }) => benchActions.has(action.type));
  const mountsById = catalogMounts(build);
  const partsById = catalogParts(build);
  const portAt = (ref: PortRef) => findPort(partsById, ref);
  const wiringFor = (state: AssemblyState) => inspectWiring(state, partsById, release?.pwmOutput);
  const toPhysicalConfig = createPhysicalConfig(build, release);

  function partName(id: string): string {
    return partsById.get(id)?.name ?? id;
  }

  function checkOrder(state: AssemblyState, step: AssemblyStep | undefined, partIds: readonly string[] = []): AssemblyIssue | undefined {
    if (state.mode !== 'guided' || !step) return;
    const pending = step.prerequisites.flatMap((id) => {
      const prerequisite = stepsById.get(id);
      return prerequisite && !complete(prerequisite, state) ? [prerequisite.title] : [];
    });
    if (pending.length) return issue('wrong-order', `Complete the prerequisite steps. ${pending.join(', ')}.`, partIds);
  }

  function clearChecks(state: AssemblyState, affected: readonly string[]): AssemblyState {
    const invalid = new Set(affected);
    for (const step of build.assemblySteps) {
      // Pairing and tuning remain stored across changes to power or signal wiring.
      if (!storedSettings.has(step.id) && step.prerequisites.some((prerequisite) => {
        // RP1 pairing is a guided milestone. The actual release path follows the independently paired ER4.
        return (step.id !== 'test-release' || prerequisite !== 'bind-receiver') && invalid.has(prerequisite);
      })) invalid.add(step.id);
    }
    return { ...state, benchChecks: state.benchChecks.filter((check) => !invalid.has(check)) };
  }

  function place(state: AssemblyState, placement: Placement): AssemblyResult {
    const { partId, mountId, poseBody, attachment } = placement;
    const mount = mountsById.get(mountId);
    const part = partsById.get(partId);
    const snapPart = partsById.get(mountId);
    const step = stepsById.get(`place-${mountId}`);
    if (!part || !mount || !snapPart) return reject('incompatible-mount', `Choose a mount on this aircraft for ${partName(partId)}.`, [partId]);
    const interchangeable = (part.details.kind === 'motor' || part.details.kind === 'prop') && part.details.kind === snapPart.details.kind;
    if (partId !== mountId && !interchangeable) return reject('incompatible-mount', `${part.name} does not fit this mount.`, [partId]);
    const occupied = placementAt(state, mountId);
    if (occupied || installed(state, partId)) return reject('occupied-mount', `Clear the mount and return ${part.name} to the tray before placing it.`, [partId, ...(occupied && occupied.partId !== partId ? [occupied.partId] : [])]);
    if (!validPose(poseBody)) return reject('wrong-orientation', `Select a valid position and orientation for ${part.name}.`, [partId]);
    if (state.mode === 'guided' && (partId !== mountId || !aligned(poseBody, mount.poseBody) || attachment !== 'normal')) {
      return reject('wrong-orientation', `Fit ${part.name} at its indicated mount and orientation, using its normal attachment.`, [partId]);
    }
    const orderIssue = checkOrder(state, step, [partId]);
    if (orderIssue) return { ok: false, issues: [orderIssue] };
    if (mountId !== 'frame' && !installed(state, 'frame')) return reject('missing-part', 'Mount the frame before adding hardware.', ['frame', partId]);
    const motorMount = mountId.startsWith('prop-') ? `motor-${mount.identifiedMotorPosition?.toLowerCase()}` : null;
    if (motorMount && !placementAt(state, motorMount)) return reject('missing-part', 'Mount the motor before fitting its propeller.', [motorMount, partId]);
    if ((mountId === 'servo' || mountId === 'payload') && !installed(state, 'cradle')) {
      return reject('missing-part', 'Mount the training cradle first.', ['cradle', partId]);
    }
    return accept({ ...state, placements: [...state.placements, placement] });
  }

  function remove(state: AssemblyState, partId: string): AssemblyResult {
    if (!installed(state, partId)) return reject('missing-part', `${partName(partId)} is already off the airframe.`, [partId]);
    if (partId === 'frame' && state.placements.length > 1) return reject('wrong-order', 'Remove the mounted hardware before returning the frame to the tray.', [partId]);
    const placement = state.placements.find((item) => item.partId === partId);
    const mountId = placement?.mountId ?? partId;
    const position = mountsById.get(mountId)?.identifiedMotorPosition;
    const dependent = partId === 'esc' ? placementAt(state, 'fc')
      : partId === 'cradle' ? placementAt(state, 'payload') ?? placementAt(state, 'servo')
      : mountId.startsWith('motor-') && position ? placementAt(state, `prop-${position.toLowerCase()}`) : undefined;
    if (state.mode === 'guided' && dependent) return reject('wrong-order', `Remove ${partName(dependent.partId)} first.`, [partId, dependent.partId]);
    const affected = [`place-${mountId}`];
    if (partId === 'receiver') affected.push('bind-receiver', flightReceiverPairing);
    if (partId === 'receiver-pwm') affected.push('bind-receiver', releaseReceiverPairing, 'test-release');
    if (partId === 'servo' || partId === 'cradle') affected.push('test-release');
    if (partId === 'vtx') affected.push('set-video-channel');
    const connections = state.connections.filter((wire) => {
      if (wire.from.partId !== partId && wire.to.partId !== partId) return true;
      if (releaseWire(wire)) affected.push('test-release');
      return false;
    });
    return accept(clearChecks({
      ...state,
      placements: state.placements.filter((item) => item.partId !== partId),
      connections,
    }, affected));
  }

  function connect(state: AssemblyState, connection: Connection): AssemblyResult {
    const { from, to } = connection;
    const partIds = [from.partId, to.partId];
    const missing = partIds.find((id) => !installed(state, id));
    if (missing) return reject('missing-part', `Mount ${partName(missing)} before connecting its pins.`, [missing]);
    const first = portAt(from);
    const second = portAt(to);
    if (!first || !second || (from.partId === to.partId && from.portId === to.portId)) {
      return reject('wrong-wire', 'Select two distinct pins from the catalog.', partIds);
    }
    const expected = build.expectedConnections.find((wire) => sameWire(wire, connection));
    if (state.mode === 'guided' && first.polarity && second.polarity && first.polarity !== second.polarity) {
      return reject('wrong-polarity', `Keep positive and ground separate. ${first.label} and ${second.label} have opposite polarity.`, partIds);
    }
    const plugOnly = [first.signal, second.signal].some((signal) => signal === 'rf' || signal === 'usb');
    if (!expected && (state.mode === 'guided' || plugOnly)) return reject('wrong-wire', `${first.label} does not connect to ${second.label} for this build.`, partIds);
    const step = build.assemblySteps.find(({ action }) => action.type === 'connect' && sameWire(action.connection, connection));
    const orderIssue = checkOrder(state, step, partIds);
    if (orderIssue) return { ok: false, issues: [orderIssue] };
    if (hasWire(state, connection)) return accept(state);
    const changed = { ...state, connections: [...state.connections, expected ?? connection] };
    return accept(releaseWire(connection) ? clearChecks(changed, ['test-release']) : changed);
  }

  function releaseWire({ from, to }: Connection): boolean {
    return Boolean(release) && [from.partId, to.partId].some((partId) => partId === 'receiver-pwm' || partId === 'servo');
  }

  function disconnect(state: AssemblyState, connection: Connection): AssemblyResult {
    if (!hasWire(state, connection)) return reject('wrong-wire', 'Select an installed wire to disconnect.', [connection.from.partId, connection.to.partId]);
    const step = build.assemblySteps.find(({ action }) => action.type === 'connect' && sameWire(action.connection, connection));
    const affected = step ? [step.id] : [];
    if (releaseWire(connection)) affected.push('test-release');
    return accept(clearChecks({ ...state, connections: state.connections.filter((wire) => !sameWire(wire, connection)) }, affected));
  }

  function prePowerChecks(state: AssemblyState): readonly AssemblyIssue[] {
    const checks: AssemblyIssue[] = [];
    const wiring = wiringFor(state);
    const missingParts = build.mounts.filter(({ id }) => !placementAt(state, id));
    if (missingParts.length) checks.push(issue('missing-part', `Empty aircraft mounts: ${missingParts.map(({ id }) => partName(id)).join(', ')}.`, missingParts.map(({ id }) => id)));
    if (wiring.batteryShorted) checks.push(issue('short-circuit', 'The battery positive and negative leads are connected together.', ['battery', 'esc']));
    if (wiring.batteryReversed) checks.push(issue('wrong-polarity', 'The battery leads are reversed at the ESC input.', ['battery', 'esc']));

    const absentWires = build.expectedConnections.filter((wire) => !hasWire(state, wire));
    const extraWires = state.connections.filter((wire) => !build.expectedConnections.some((candidate) => sameWire(candidate, wire)));
    if (absentWires.length || extraWires.length) {
      const first = (extraWires.length ? extraWires : absentWires)[0];
      if (first) {
        const { from, to } = first;
        const label = `${partName(from.partId)} ${portAt(from)?.label ?? from.portId} to ${partName(to.partId)} ${portAt(to)?.label ?? to.portId}`;
        const message = extraWires.length ? `Check the unexpected wire from ${label}.` : `Connect the missing wire from ${label}.`;
        checks.push(issue('wrong-wire', message, [from.partId, to.partId]));
      }
    }

    for (const { partId, mountId, poseBody, attachment } of state.placements) {
      const mount = mountsById.get(mountId);
      if (mount && (partId !== mountId || !aligned(poseBody, mount.poseBody) || attachment !== 'normal')) {
        checks.push(issue('wrong-orientation', `Check the position, orientation and attachment of ${partName(partId)}.`, [partId]));
      }
    }
    if (wiring.escPowered && !wiring.fcPowered) checks.push(issue('unpowered-device', 'Check BAT and ground on the flight-controller harness.', ['esc', 'fc']));
    if (wiring.fcPowered && installed(state, 'receiver') && !wiring.receiverPowered) checks.push(issue('unpowered-device', 'Check the receiver’s 5 V and ground leads.', ['fc', 'receiver']));
    if (wiring.fcPowered && installed(state, 'receiver-pwm') && !wiring.pwmReceiverPowered) {
      checks.push(issue('unpowered-device', 'Check the ER4’s 5 V and ground leads.', ['fc', 'receiver-pwm']));
    }
    if (wiring.pwmReceiverPowered && installed(state, 'servo') && !wiring.servoPowered) {
      checks.push(issue('unpowered-device', 'Check the simulated latch servo’s supply and ground.', ['receiver-pwm', 'servo']));
    }
    if (wiring.vtxPowered && !wiring.antennaConnected) checks.push(issue('no-antenna', 'Fit the video antenna before powering the TX800. An unconnected output can damage the transmitter.', ['vtx', 'antenna'], 'warning'));
    const pendingChecks = benchSteps.filter((step) => !complete(step, state));
    if (pendingChecks.length) checks.push(issue('incomplete-check', `Complete the bench checks: ${pendingChecks.map(({ title }) => title).join(', ')}.`));
    return checks;
  }

  function motorTest(state: AssemblyState, output: MotorOutput): AssemblyResult {
    if (state.placements.some(({ mountId }) => mountId.startsWith('prop-'))) return reject('props-installed', 'Remove all propellers before testing a motor.');
    const id = `motor-test-${output}`;
    const orderIssue = checkOrder(state, stepsById.get(id));
    if (orderIssue) return { ok: false, issues: [orderIssue] };
    const position = build.motorOrder[output];
    const config = toPhysicalConfig({ ...state, powered: true });
    const rotor = config.rotors[position];
    if (rotor.wiredOutput !== output || !rotor.powered || rotor.spin !== build.motorDirections[position]) {
      return reject('incomplete-check', `Check wiring, motor order and direction. M${output} should turn ${position} ${build.motorDirections[position].toUpperCase()}.`, [`motor-${position.toLowerCase()}`]);
    }
    return accept(recordCheck(state, id));
  }

  function releaseTest(state: AssemblyState, channel: number): AssemblyResult {
    if (!release) return reject('invalid-bench-setting', 'Build 1 does not have a release mechanism.');
    if (state.placements.some(({ mountId }) => mountId.startsWith('prop-'))) return reject('props-installed', 'Remove all propellers before testing the latch.');
    if (installed(state, 'payload')) return reject('invalid-bench-setting', 'Unload the training package before testing the latch.', ['payload']);
    if (channel !== release.channel) return reject('invalid-bench-setting', `Use CH${release.channel} for the simulated latch check.`, ['receiver-pwm', 'servo']);
    const id = 'test-release';
    const orderIssue = checkOrder(state, stepsById.get(id), ['receiver-pwm', 'servo', 'cradle']);
    if (orderIssue) return { ok: false, issues: [orderIssue] };
    const { servoPowered, servoSignal } = wiringFor(state);
    if (!installed(state, 'cradle') || !servoPowered || !servoSignal || !state.benchChecks.includes(releaseReceiverPairing)) {
      return reject('incomplete-check', 'Mount the cradle, pair the ER4 and check the servo’s power, ground and PWM connection.', ['receiver-pwm', 'servo', 'cradle']);
    }
    return accept(recordCheck(state, id));
  }

  function applyAction(state: AssemblyState, action: AssemblyAction): AssemblyResult {
    if (action.type === 'power') {
      if (state.powered === action.enabled) return accept(state);
      if (!action.enabled) return accept({ ...state, powered: false });
      if (!installed(state, 'frame')) return reject('missing-part', 'Mount the frame before powering the aircraft.', ['frame']);
      const checks = prePowerChecks(state);
      if (state.mode === 'guided' && checks.some(({ severity }) => severity === 'error')) return { ok: false, issues: checks };
      return accept({ ...state, powered: true }, checks.map((warning) => ({ ...warning, severity: 'warning' })));
    }
    if (state.powered) return reject('powered-workbench', 'Power off the aircraft before changing its assembly or bench settings.');
    switch (action.type) {
      case 'place': return place(state, action.placement);
      case 'remove': return remove(state, action.partId);
      case 'connect': return connect(state, action.connection);
      case 'disconnect': return disconnect(state, action.connection);
      case 'set-motor-direction': {
        const mountId = `motor-${action.position.toLowerCase()}`;
        const id = `set-${mountId}-direction`;
        const direction = build.motorDirections[action.position];
        if (state.mode === 'guided' && action.spin !== direction) return reject('wrong-orientation', `Set ${action.position} to ${direction.toUpperCase()} when viewed from above.`, [mountId]);
        const orderIssue = checkOrder(state, stepsById.get(id), [mountId]);
        if (orderIssue) return { ok: false, issues: [orderIssue] };
        if (!placementAt(state, mountId)) return reject('missing-part', `Mount the ${action.position} motor before setting its direction.`, [mountId]);
        if (state.motorDirections[action.position] === action.spin) return accept(state);
        return accept(clearChecks({ ...state, motorDirections: { ...state.motorDirections, [action.position]: action.spin } }, [id]));
      }
      case 'motor-test': return motorTest(state, action.output);
      case 'bind-receiver': {
        const id = 'bind-receiver';
        const orderIssue = checkOrder(state, stepsById.get(id), ['receiver']);
        if (orderIssue) return { ok: false, issues: [orderIssue] };
        const { receiverPowered, receiverSignal, pwmReceiverPowered } = wiringFor(state);
        if (!receiverPowered || !receiverSignal) return reject('incomplete-check', 'Connect receiver power and cross TX to RX before binding.', ['fc', 'receiver']);
        if (!release) return accept(recordCheck(state, id));
        if (!pwmReceiverPowered) return reject('incomplete-check', 'Connect ER4 power and ground before pairing both receivers.', ['fc', 'receiver-pwm']);
        const pairedFlight = recordCheck(state, flightReceiverPairing);
        return accept(recordCheck(recordCheck(pairedFlight, releaseReceiverPairing), id));
      }
      case 'set-video-channel': {
        const id = 'set-video-channel';
        const vtx = action.vtxChannel.trim().toUpperCase();
        const goggles = action.goggleChannel.trim().toUpperCase();
        const channel = /^[ABEFR][1-8]$/;
        if (![vtx, goggles].every((value) => channel.test(value)) || (state.mode === 'guided' && vtx !== goggles)) {
          return reject('invalid-bench-setting', 'Select a supported analog channel and match it on the transmitter and goggles.', ['vtx', 'goggles']);
        }
        const orderIssue = checkOrder(state, stepsById.get(id), ['camera', 'vtx', 'antenna']);
        if (orderIssue) return { ok: false, issues: [orderIssue] };
        const { vtxPowered, videoSignal, antennaConnected } = wiringFor(state);
        if (!vtxPowered || !videoSignal || !antennaConnected) return reject('incomplete-check', 'Connect camera, transmitter and antenna before checking the video channel.', ['camera', 'vtx', 'antenna']);
        return accept(vtx === goggles ? recordCheck(state, id) : clearChecks(state, [id]));
      }
      case 'charge': {
        const battery = partsById.get('battery')?.details;
        if (battery?.kind !== 'battery') return reject('missing-part', 'Select the flight battery for charging.', ['battery']);
        if (action.cells !== battery.spec.cells.value || action.cells > chargeCellLimit || !Number.isFinite(action.currentA) || action.currentA <= 0 || action.currentA > chargeCurrentA) {
          return reject('invalid-bench-setting', `Select a ${battery.spec.cells.value}S balance charge at up to ${chargeCurrentA} A.`, ['battery', 'charger']);
        }
        const id = 'charge-battery';
        const orderIssue = checkOrder(state, stepsById.get(id), ['battery']);
        if (orderIssue) return { ok: false, issues: [orderIssue] };
        return accept(recordCheck({ ...state, batteryChargeFraction: 1 }, id));
      }
      case 'test-release': return releaseTest(state, action.channel);
    }
  }

  return {
    createAssembly(mode) {
      return { buildId: build.id, mode, placements: [], connections: [], motorDirections: {}, benchChecks: [], batteryChargeFraction: 0.6, powered: false };
    },
    applyAction,
    prePowerChecks,
    toPhysicalConfig,
  };
}
