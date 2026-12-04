import { useState } from 'react';
import type { ReactNode } from 'react';
import { testIds } from '../contracts';
import type {
  AssemblyAction, AssemblyState, AssemblyStep, BuildDefinition, Connection, MountDef, PartDef, PortRef, Quaternion,
} from '../contracts';

export function samePin(a: PortRef, b: PortRef): boolean {
  return a.partId === b.partId && a.portId === b.portId;
}

export function stepComplete({ action, id }: AssemblyStep, state: AssemblyState): boolean {
  switch (action.type) {
    case 'place': return state.placements.some(({ partId, mountId, attachment, poseBody }) =>
      partId === action.placement.partId && mountId === action.placement.mountId && attachment === action.placement.attachment &&
      poseBody.positionM.every((value, index) => value === action.placement.poseBody.positionM[index]) &&
      poseBody.orientation.every((value, index) => value === action.placement.poseBody.orientation[index]));
    case 'connect': return state.connections.some(({ from, to }) =>
      (samePin(from, action.connection.from) && samePin(to, action.connection.to)) ||
      (samePin(from, action.connection.to) && samePin(to, action.connection.from)));
    case 'power': return state.powered === action.enabled;
    case 'set-motor-direction': return state.motorDirections[action.position] === action.spin;
    default: return state.benchChecks.includes(id);
  }
}

type Orientation = 'normal' | 'quarter-turn' | 'inverted';
const orientations: Record<Orientation, Quaternion> = {
  normal: [0, 0, 0, 1],
  'quarter-turn': [0, 0, Math.SQRT1_2, Math.SQRT1_2],
  inverted: [1, 0, 0, 0],
};

interface WorkbenchProps {
  definition: BuildDefinition;
  assembly: AssemblyState;
  tray: ReactNode;
  modeControl: ReactNode;
  checks: ReactNode;
  selectedPart: PartDef | undefined;
  pin: PortRef | null;
  onPin: (pin: PortRef) => void;
  onAction: (action: AssemblyAction) => void;
}

export function Workbench({ definition, assembly, tray, modeControl, checks, selectedPart, pin, onPin, onAction }: WorkbenchProps) {
  const [orientation, setOrientation] = useState<Orientation>('normal');
  const [attachment, setAttachment] = useState<'normal' | 'hard' | 'loose'>('normal');
  const [positionMm, setPositionMm] = useState('0');
  const placed = new Map(assembly.placements.map((placement) => [placement.mountId, placement.partId]));
  const partById = new Map(definition.parts.map((part) => [part.id, part]));
  const free = assembly.mode === 'free';
  function snap(partId: string, mount: MountDef) {
    const [front, right, down] = mount.poseBody.positionM;
    const offsetM = free && partId === 'battery' ? Number(positionMm) / 1000 : 0;
    const poseBody = {
      positionM: [front + offsetM, right, down] as const,
      orientation: free && orientation !== 'normal' ? orientations[orientation] : mount.poseBody.orientation,
    };
    onAction({ type: 'place', placement: { partId, mountId: mount.id, poseBody, attachment: free ? attachment : 'normal' } });
  }
  function pinName(ref: PortRef) {
    const part = partById.get(ref.partId);
    return `${ref.partId} ${part?.ports.find(({ id }) => id === ref.portId)?.label ?? ref.portId}`;
  }
  function wireKey({ from, to }: Connection) {
    return JSON.stringify([from.partId, from.portId, to.partId, to.portId]);
  }
  const wiredParts = definition.parts.filter(({ id, ports }) => ports.length && assembly.placements.some(({ partId }) => partId === id));
  return <div className="rf-workbench" data-testid={testIds.workbench}>
    <section className="rf-step" id="rf-step-assemble" aria-labelledby="rf-bench-heading">
      <header className="rf-step-head"><span className="rf-phase-num">1</span><div>
        <h2 id="rf-bench-heading">Assemble the aircraft</h2>
        <p className="rf-muted">Guided mode checks each step for you. Free build lets you make mistakes and see what they do in flight.</p>
      </div>{modeControl}</header>
      {free && <div className="rf-formline rf-freeopts">
        <label>Placement orientation
          <select value={orientation} onChange={(event) => setOrientation(event.currentTarget.value as Orientation)}>
            <option value="normal">Normal</option><option value="quarter-turn">90° yaw</option><option value="inverted">Upside down</option>
          </select>
        </label>
        <label>Attachment
          <select value={attachment} onChange={(event) => setAttachment(event.currentTarget.value as typeof attachment)}>
            <option value="normal">Normal</option><option value="hard">Hard-mounted</option><option value="loose">Loose</option>
          </select>
        </label>
        <label>Pack fore/aft offset (mm)
          <input type="number" min="-45" max="45" step="5" value={positionMm} onChange={(event) => setPositionMm(event.currentTarget.value)} />
        </label>
      </div>}
      <div className="rf-placement">
        <div className="rf-panel">{tray}</div>
        <div className="rf-panel rf-frame">
          <h3>Slots on the aircraft</h3>
          <p className="rf-muted">{selectedPart ? `Placing: ${selectedPart.name}` : 'Pick a part first.'}</p>
          <div className="rf-mounts" role="group" aria-label="Aircraft mounts">
            {definition.mounts.map((mount) => {
              const occupant = placed.get(mount.id);
              return <button type="button" key={mount.id} data-testid={testIds.mount(mount.id)} data-occupied={Boolean(occupant)}
                title={partById.get(mount.id)?.name}
                onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }}
                onDrop={(event) => {
                  event.preventDefault();
                  const partId = event.dataTransfer.getData('text/plain');
                  if (partById.has(partId)) snap(partId, mount);
                }}
                onClick={() => { if (selectedPart) snap(selectedPart.id, mount); }}>
                {partLabel(mount.id)} <small>{occupant ? 'Fitted' : 'Empty'}</small>
              </button>;
            })}
          </div>
          {selectedPart && assembly.placements.some(({ partId }) => partId === selectedPart.id) &&
            <button type="button" className="rf-quiet" onClick={() => onAction({ type: 'remove', partId: selectedPart.id })}>Return selected part to tray</button>}
        </div>
      </div>
    </section>
    <section className="rf-step" id="rf-step-wire" aria-labelledby="rf-wire-heading">
      <header className="rf-step-head"><span className="rf-phase-num">2</span><div>
        <h2 id="rf-wire-heading">Wire and test on the bench</h2>
        <p className="rf-muted">Connect the electronics, then check motors, radio, video and battery before the first flight.</p>
      </div></header>
      <div className="rf-wiregrid">
        <div className="rf-panel">
          <h3>Wiring</h3>
          <p className="rf-muted" role="status">{pin ? `Selected ${pinName(pin)}. Choose its other endpoint.` : 'Select two pins on installed parts to connect a wire.'}</p>
          {wiredParts.length === 0 && <p className="rf-empty">Fit parts in step 1 and their pins appear here.</p>}
          <div className="rf-pingroups">
            {wiredParts.map((part) =>
              <div className="rf-pins" key={part.id} role="group" aria-label={part.name}>
                <strong>{partLabel(part.id)}</strong>
                <div>{part.ports.map(({ id, label, signal }) => {
                  const ref = { partId: part.id, portId: id };
                  return <button type="button" key={id} data-testid={testIds.port(part.id, id)} title={signal}
                    aria-label={pinName(ref)} aria-pressed={Boolean(pin && samePin(pin, ref))} onClick={() => onPin(ref)}>{label}</button>;
                })}</div>
              </div>)}
          </div>
          {assembly.connections.length > 0 && <details className="rf-wirelist">
            <summary>{assembly.connections.length} {assembly.connections.length === 1 ? 'wire' : 'wires'} connected</summary>
            <ul className="rf-wires">
            {assembly.connections.map((connection) => <li key={wireKey(connection)} data-testid={testIds.wire}>
              <span>{pinName(connection.from)} → {pinName(connection.to)}</span>
              <button type="button" className="rf-quiet" aria-label={`Disconnect ${pinName(connection.from)} from ${pinName(connection.to)}`}
                onClick={() => onAction({ type: 'disconnect', connection })}>Disconnect</button>
            </li>)}
          </ul></details>}
        </div>
        {checks}
      </div>
    </section>
  </div>;
}

const shortWords = new Set(['fl', 'fr', 'rl', 'rr', 'esc', 'fc', 'vtx', 'elrs', 'rx', 'tx', 'gps', 'osd']);
/** Readable label from a part or slot id, e.g. motor-fl → Motor FL. */
export function partLabel(id: string): string {
  const text = id.split('-').map((word) => shortWords.has(word) ? word.toUpperCase() : word).join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function BenchChecks({ definition, assembly, onAction }: Pick<WorkbenchProps, 'definition' | 'assembly' | 'onAction'>) {
  const charge = definition.assemblySteps.map(({ action }) => action).find((action) => action.type === 'charge');
  const video = definition.assemblySteps.map(({ action }) => action).find((action) => action.type === 'set-video-channel');
  const release = definition.assemblySteps.find(({ action }) => action.type === 'test-release');
  const releasePassed = release ? stepComplete(release, assembly) : false;
  const [cells, setCells] = useState(String(charge?.cells ?? ''));
  const [current, setCurrent] = useState(String(charge?.currentA ?? ''));
  const [vtx, setVtx] = useState(video?.vtxChannel ?? '');
  const [goggles, setGoggles] = useState(video?.goggleChannel ?? '');
  return <section className="rf-panel rf-checks" aria-labelledby="rf-checks-heading">
    <h3 id="rf-checks-heading">Bench checks</h3>
    <p className="rf-muted">Props off. Hover a button to see what it checks.</p>
    <div className="rf-bench-actions">
      {definition.assemblySteps.filter(({ action }) => action.type === 'motor-test' || action.type === 'bind-receiver')
        .map((step) => <button type="button" key={step.id} title={step.instructions}
          onClick={() => onAction(step.action)}>{step.title}{stepComplete(step, assembly) ? ' ✓' : ''}</button>)}
    </div>
    {release?.action.type === 'test-release' ? <div role="group" aria-label="Simulated latch check">
      <p className="rf-muted">{release.instructions}</p>
      <div className="rf-bench-actions">
        <button type="button" onClick={() => onAction(release.action)}>{release.title}</button>
        <output aria-live="polite">{releasePassed ? `CH${release.action.channel} moved the simulated latch. Latch check passed.` : ''}</output>
      </div>
    </div> : null}
    <div className="rf-bench-actions">
      {definition.assemblySteps.filter(({ action }) => action.type === 'set-motor-direction').map(({ id, action }) => {
        if (action.type !== 'set-motor-direction') return null;
        return <label key={id}>{action.position} motor
          <select value={assembly.motorDirections[action.position] ?? ''} onChange={(event) => {
            const spin = event.currentTarget.value;
            if (spin === 'cw' || spin === 'ccw') onAction({ ...action, spin });
          }}>
            <option value="" disabled>Choose spin</option><option value="cw">CW</option><option value="ccw">CCW</option>
          </select>
        </label>;
      })}
    </div>
    {video && <form className="rf-formline" onSubmit={(event) => {
      event.preventDefault();
      onAction({ type: 'set-video-channel', vtxChannel: vtx, goggleChannel: goggles });
    }}>
      <label>VTX channel <input value={vtx} onChange={(event) => setVtx(event.currentTarget.value)} /></label>
      <label>Goggle channel <input value={goggles} onChange={(event) => setGoggles(event.currentTarget.value)} /></label>
      <button type="submit">Check video</button>
    </form>}
    {charge && <form className="rf-formline" onSubmit={(event) => {
      event.preventDefault();
      onAction({ type: 'charge', cells: Number(cells), currentA: Number(current) });
    }}>
      <label>LiPo cells <input type="number" value={cells} onChange={(event) => setCells(event.currentTarget.value)} /></label>
      <label>Charge current (A) <input type="number" step="0.1" value={current} onChange={(event) => setCurrent(event.currentTarget.value)} /></label>
      <button type="submit">Balance charge</button>
      <output>{Math.round(100 * assembly.batteryChargeFraction)}% charge</output>
    </form>}
  </section>;
}
