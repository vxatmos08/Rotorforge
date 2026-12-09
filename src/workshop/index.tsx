import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { testIds } from '../contracts';
import type {
  AssemblyAction, AssemblyIssue, AssemblyState, AssemblyStep, BuildDefinition, BuildId, Connection, PortRef, WorkshopComponent, WorkshopProps,
} from '../contracts';
import { partLabel, pinName, sameWire, wireKind, wireKinds, wireName } from './labels';
import { Viewer } from './viewer';
import type { DisplayMode } from './viewer';
import { BenchChecks, samePin, stepComplete, Workbench } from './workbench';
import { readLog, replay, writeLog } from './save';
import type { SavedEntry } from './save';
import { CloudSave, useCloudSync } from './cloud-save';
import type { CloudStatus } from './cloud-save';
import type { CloudUser } from '../app/cloud';
import './styles.css';
import './link.css';

const standardGravity = 9.80665;
const comparisonHeaders = ['Build', 'Size', 'Wheelbase', 'Motor KV', 'Propeller', 'Battery', 'All-up mass', 'Thrust-to-weight', 'Hover current', 'Hover time', 'Controller', 'Autonomy'];

export function comparisonCells(definition: BuildDefinition): readonly string[] {
  const motor = definition.parts.find(({ details }) => details.kind === 'motor')?.details;
  const { comparison, reference } = definition;
  const massKg = reference.weight.nominal.value;
  const ratio = reference.thrust.nominal.value / (standardGravity * massKg);
  return [
    definition.sizeClass,
    `${Number((definition.wheelbaseM.value * 1000).toFixed(2))} mm`,
    motor?.kind === 'motor' ? `${motor.spec.kvRpmPerV.value} KV` : '—',
    comparison.prop, comparison.battery,
    `${Number((massKg * 1000).toFixed(2))} g`,
    `${ratio.toFixed(2)}×`,
    `${reference.hoverCurrent.nominal.value} A`,
    `${reference.flightTime.nominal.value} s`,
    comparison.flightController, comparison.autonomy,
  ];
}

function Comparison({ builds, onSelect, onClose }: { builds: readonly BuildDefinition[]; onSelect: (id: BuildId) => void; onClose: () => void }) {
  return <section className="rf-sheet rf-comparison" data-testid={testIds.comparison} aria-labelledby="rf-comparison-heading">
    <div className="rf-sheet-head"><h2 id="rf-comparison-heading">Compare builds</h2><button type="button" className="rf-quiet" onClick={onClose}>Close</button></div>
    <div className="rf-table-scroll">
      <table>
        <caption>Nominal values under each build’s reference conditions.</caption>
        <thead><tr>{comparisonHeaders.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
        <tbody>{builds.map((build) => <tr key={build.id} data-testid={testIds.comparisonRow(build.id)}
          onClick={() => onSelect(build.id)}>
          <th scope="row"><button type="button">{build.title}</button></th>
          {comparisonCells(build).map((value, index) => <td key={comparisonHeaders[index + 1]}>{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}

const benchActions = new Set(['motor-test', 'bind-receiver', 'set-video-channel', 'charge', 'set-motor-direction', 'test-release']);
function phaseProgress(definition: BuildDefinition, assembly: AssemblyState) {
  const phases = [
    { id: 'assemble', title: 'Assemble', done: 0, total: 0 },
    { id: 'wire', title: 'Wire', done: 0, total: 0 },
    { id: 'test', title: 'Test and power', done: 0, total: 0 },
  ];
  for (const step of definition.assemblySteps) {
    const type = step.action.type;
    const phase = type === 'place' ? phases[0] : type === 'connect' ? phases[1] : type === 'power' || benchActions.has(type) ? phases[2] : undefined;
    if (!phase) continue;
    phase.total += 1;
    if (stepComplete(step, assembly)) phase.done += 1;
  }
  return phases;
}

type QuizState = { index: number; points: number; hinted: boolean; missed: boolean; feedback: string };
type QuizAction = 'hint' | 'wrong' | 'correct' | 'skip';
const quizStart: QuizState = { index: 0, points: 0, hinted: false, missed: false, feedback: '' };

export function updateQuiz(state: QuizState, action: QuizAction, questionCount: number): QuizState {
  switch (action) {
    case 'hint': return { ...state, hinted: true };
    case 'wrong': return { ...state, missed: true, feedback: 'Try again.' };
    case 'correct': {
      const scored = !state.hinted && !state.missed;
      return {
        index: (state.index + 1) % questionCount, points: state.points + Number(scored),
        hinted: false, missed: false, feedback: scored ? 'Correct. One point.' : 'Correct.',
      };
    }
    case 'skip': return { ...state, index: (state.index + 1) % questionCount, hinted: false, missed: false, feedback: 'Skipped.' };
  }
}

function stepHint(definition: BuildDefinition, step: AssemblyStep): string {
  const { action } = step;
  if (action.type === 'place') return `Drag ${partLabel(action.placement.partId)} across to its slot, or click the part and then the ${partLabel(action.placement.mountId)} slot.`;
  if (action.type === 'connect') return `Click ${pinName(definition, action.connection.from)}, then ${pinName(definition, action.connection.to)}.`;
  return step.instructions;
}

/** The lab part that stands in for a Build slot (frame, motor, prop, esc, fc, battery, camera). */
function labPartFor(definition: BuildDefinition, slot: string): string | undefined {
  const part = definition.parts.find(({ id, details }) => {
    if (slot === 'frame') return id === 'frame';
    if (slot === 'fc' || slot === 'camera') return details.kind === 'device' && details.role === slot;
    return details.kind === slot;
  });
  if (!part) return undefined;
  const count = definition.parts.filter(({ details }) => details.kind === part.details.kind && (slot === 'motor' || slot === 'prop')).length;
  return count > 1 ? `${count} × ${part.name}` : part.name;
}

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({
  block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
});

function NextStep({ definition, assembly, onShow, nextSteps, onReset, cloud }: {
  definition: BuildDefinition; assembly: AssemblyState; onShow: (step: AssemblyStep) => void;
  nextSteps?: WorkshopProps['nextSteps']; onReset?: (() => void) | undefined;
  cloud: { user: CloudUser | null; status: CloudStatus };
}) {
  const total = definition.assemblySteps.length;
  const done = definition.assemblySteps.filter((step) => stepComplete(step, assembly)).length;
  const next = definition.assemblySteps.find((step) => !stepComplete(step, assembly));
  return <section className="rf-next" aria-labelledby="rf-next-heading">
    <div className="rf-next-meta"><span id="rf-next-heading">{next ? 'Next step' : 'Build complete'}</span><span>{done}/{total}</span></div>
    <div className="rf-meter" aria-hidden="true"><span style={{ width: `${total ? 100 * done / total : 0}%` }} /></div>
    {next ? <>
      <h2>{next.title}</h2>
      <p>{stepHint(definition, next)}</p>
      <button type="button" className="rf-ghost" onClick={() => onShow(next)}>
        {next.action.type === 'connect' ? 'Show this wire' : next.action.type === 'place' ? 'Show this part' : 'Go to this step'}
      </button>
    </> : <>
      <p>Every part is fitted, wired and tested. Press Fly to take it up.</p>
      {nextSteps?.length ? <div className="rf-nextlinks"><p className="rf-muted">After your flight:</p>
        {nextSteps.map(({ label, href }) => <a key={href} className="rf-ghost" href={href}>{label}</a>)}</div> : null}
    </>}
    <div className="rf-savebox">
    {onReset && <p className="rf-savenote rf-muted">Progress is saved{cloud.user ? '' : ' in this browser'}. <button type="button" className="rf-link" data-testid="workshop-reset" onClick={onReset}>Start over</button></p>}
    <CloudSave user={cloud.user} status={cloud.status} />
    </div>
  </section>;
}

function PartWires({ definition, wires, partId, trace, onTrace, caption }: {
  definition: BuildDefinition; wires: readonly Connection[]; partId: string; trace: Connection | null;
  onTrace: (wire: Connection | null) => void; caption: string;
}) {
  const own = wires.filter(({ from, to }) => from.partId === partId || to.partId === partId);
  if (!own.length) return null;
  return <div className="rf-partwires">
    <h3>{caption} <small>{own.length}</small></h3>
    <ul>{own.map((wire) => {
      const [here, there] = wire.from.partId === partId ? [wire.from, wire.to] : [wire.to, wire.from];
      const active = sameWire(wire, trace);
      return <li key={wireName(definition, wire)}>
        <button type="button" aria-pressed={active} onClick={() => onTrace(active ? null : wire)} title="Trace this wire on the model">
          <i style={{ background: wireKinds[wireKind(definition, wire)].color }} />
          <span>{pinName(definition, here).replace(`${partLabel(partId)} `, '')}</span>
          <span className="rf-arrow" aria-hidden="true">→</span>
          <span>{pinName(definition, there)}</span>
        </button>
      </li>;
    })}</ul>
  </div>;
}

function WorkshopSession({ build, availableBuilds, onBuildSelect, onFly, linked, nextSteps, onChangeBuild }: WorkshopProps) {
  const { definition, rules } = build;
  // Progress survives reloads: the saved action log is replayed through this build's rules.
  const [restored] = useState(() => replay(rules, readLog(definition.id)));
  const log = useRef<readonly SavedEntry[]>(restored.log);
  const [assembly, setAssembly] = useState(restored.state);
  const sync = useCloudSync(definition.id, (remoteLog) => {
    const next = replay(rules, remoteLog);
    log.current = next.log;
    setAssembly(next.state);
    setIssues([]);
    setChecks(null);
    setPin(null);
    setTrace(null);
    setFeedback('Loaded your latest progress from your account.');
  });
  const record = (entry: SavedEntry | null) => {
    log.current = entry ? [...log.current, entry] : [];
    writeLog(definition.id, log.current);
    sync.push(log.current);
  };
  const [selectedId, setSelectedId] = useState(definition.parts[0]?.id ?? '');
  const [pin, setPin] = useState<PortRef | null>(null);
  const [mode, setMode] = useState<DisplayMode>('exploded');
  const [showCompare, setShowCompare] = useState(false);
  const [quiz, setQuiz] = useState<QuizState | null>(null);
  const [missionIndex, setMissionIndex] = useState(0);
  const [issues, setIssues] = useState<readonly AssemblyIssue[]>([]);
  const [checks, setChecks] = useState<readonly AssemblyIssue[] | null>(null);
  const [feedback, setFeedback] = useState(() => restored.log.length
    ? `Welcome back. Picked up where you left off: ${definition.assemblySteps.filter((step) => stepComplete(step, restored.state)).length} of ${definition.assemblySteps.length} steps done.`
    : '');
  const [latchCheckTime, setLatchCheckTime] = useState<number | null>(null);
  const [trace, setTrace] = useState<Connection | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const selected = definition.parts.find(({ id }) => id === selectedId);
  const mission = definition.missions[missionIndex];
  const missionSteps = mission?.steps.flatMap((id) => definition.assemblySteps.find((step) => step.id === id) ?? []) ?? [];
  const target = quiz && definition.parts[quiz.index];
  const wires = mode === 'workbench' ? assembly.connections : definition.expectedConnections;
  const progress = phaseProgress(definition, assembly);
  // Parts follow the slot order so each part sits in the same row as its slot; bench equipment goes last.
  const slotIndex = new Map(definition.mounts.map(({ id }, index) => [id, index]));
  const trayOrder = [...definition.parts].sort((a, b) => (slotIndex.get(a.id) ?? 999) - (slotIndex.get(b.id) ?? 999));
  const flyHint = assembly.powered ? 'Open a live physics simulation of this build.' : 'Finish the build and power it on to fly.';
  const selectBuild = (id: BuildId) => { setShowCompare(false); onBuildSelect(id); };

  function applyAction(action: AssemblyAction) {
    const result = rules.applyAction(assembly, action);
    setLatchCheckTime(result.ok && action.type === 'test-release' ? performance.now() : null);
    if (!result.ok) {
      setIssues(result.issues);
      setFeedback('');
      return;
    }
    setAssembly(result.state);
    record(action);
    setIssues(result.warnings);
    setChecks(null);
    if (action.type === 'place' || action.type === 'remove' || action.type === 'connect' || action.type === 'test-release') setMode('workbench');
    if (action.type === 'remove' && pin?.partId === action.partId) setPin(null);
    if (action.type === 'place') setSelectedId(action.placement.partId);
    if (action.type === 'connect') setTrace(action.connection);
    setFeedback(action.type === 'power' ? (action.enabled ? 'Aircraft powered.' : 'Aircraft powered off.')
      : action.type === 'connect' ? `Connected ${wireName(definition, action.connection)}.`
        : action.type === 'place' ? `Fitted ${partLabel(action.placement.partId)}.` : 'Workbench updated.');
  }

  function startOver() {
    if (!window.confirm('Start this build over? Your fitted parts, wires and bench checks will be cleared.')) return;
    record(null);
    setAssembly(rules.createAssembly('guided'));
    setIssues([]);
    setChecks(null);
    setPin(null);
    setTrace(null);
    setLatchCheckTime(null);
    setMode('exploded');
    setFeedback('Bench cleared. Start again from the frame.');
  }

  function selectPin(next: PortRef) {
    if (!pin) { setPin(next); return; }
    setPin(null);
    if (!samePin(pin, next)) applyAction({ type: 'connect', connection: { from: pin, to: next } });
  }

  function pick(id: string, port?: PortRef) {
    setSelectedId(id);
    if (quiz && target) {
      setQuiz(updateQuiz(quiz, target.id === id ? 'correct' : 'wrong', definition.parts.length));
    } else if (port) {
      selectPin(port);
    }
  }

  function show(step: AssemblyStep) {
    const { action } = step;
    if (action.type === 'place') {
      setMode('exploded');
      setSelectedId(action.placement.partId);
      setFocusRequest((value) => value + 1);
      scrollTo('rf-step-assemble');
    } else if (action.type === 'connect') {
      setMode('exploded');
      setTrace(action.connection);
      scrollTo('rf-step-wire');
    } else {
      scrollTo('rf-step-test');
    }
  }

  const messages = [...issues, ...(checks ?? [])];
  const statusLine: ReactNode = <div className="rf-toasts" role="status">
    {messages.map(({ code, message, severity }, index) =>
      <p key={`${code}-${index}`} data-testid={testIds.assemblyIssue} data-severity={severity}>{message}</p>)}
    {checks?.length === 0 && <p data-severity="ok">Pre-power checks passed.</p>}
    {issues.length === 0 && checks === null && feedback && <p>{feedback}</p>}
  </div>;

  return <section className="rf-app" aria-label="Rotorforge workshop">
    <header className="rf-topbar">
      <div className="rf-topbar-id">
        {linked && <div className="rf-project"><small>On the bench{onChangeBuild && <> · <button type="button" className="rf-link" onClick={onChangeBuild}>Change build</button></>}</small><strong>{linked.projectName}</strong></div>}
        {availableBuilds.length > 1 ? <select className="rf-buildpick" aria-label={linked ? 'Lab model' : 'Build'} title="Lab model" data-testid={testIds.buildSelect} value={definition.id}
          onChange={(event) => {
            const next = availableBuilds.find(({ id }) => id === event.currentTarget.value);
            if (next) selectBuild(next.id);
          }}>
          {availableBuilds.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </select> : <strong>{definition.title}</strong>}
      </div>
      <nav className="rf-stepnav" aria-label="Build steps">
        {progress.map(({ id, title, done, total }, index) => <button type="button" key={id}
          data-state={total > 0 && done === total ? 'done' : 'open'} onClick={() => scrollTo(`rf-step-${id}`)}>
          <span className="rf-phase-num">{total > 0 && done === total ? '✓' : index + 1}</span>
          <span>{title}<small>{done}/{total}</small></span>
        </button>)}
      </nav>
      <div className="rf-topactions">
        <button type="button" className="rf-quiet" aria-expanded={showCompare} onClick={() => setShowCompare(!showCompare)}>Compare builds</button>
        <button type="button" className="rf-quiet" aria-expanded={Boolean(quiz)} onClick={() => setQuiz(quiz ? null : quizStart)}>Find the part</button>
        <button type="button" className="rf-primary" data-testid={testIds.fly} disabled={!assembly.powered} title={flyHint}
          onClick={() => onFly(assembly)}>Fly</button>
      </div>
    </header>

    <div className="rf-body">
      <aside className="rf-sidebar" aria-label="Build steps">
        <NextStep definition={definition} assembly={assembly} onShow={show} nextSteps={nextSteps}
          onReset={log.current.length ? startOver : undefined} cloud={sync} />
        <Workbench definition={definition} assembly={assembly} selectedPart={selected} pin={pin} onPin={selectPin} onAction={applyAction}
          trace={trace} onTrace={setTrace}
          modeControl={<label className="rf-inline">Mode <select data-testid={testIds.assemblyMode} value={assembly.mode}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (next === 'guided' || next === 'free') {
                setAssembly({ ...assembly, mode: next });
                record({ type: 'mode', mode: next });
                setIssues([]);
                setChecks(null);
              }
            }}><option value="guided">Guided</option><option value="free">Free build</option></select></label>}
          tray={<section className="rf-tray" data-testid={testIds.partsTray} aria-labelledby="rf-tray-heading">
            <h3 id="rf-tray-heading">Parts</h3>
            <div className="rf-partgrid">
              {trayOrder.map((part) => {
                const bench = part.details.kind === 'bench' || !definition.assemblySteps.some(({ action }) =>
                  action.type === 'place' && action.placement.partId === part.id);
                const installed = assembly.placements.some(({ partId }) => partId === part.id);
                return <button type="button" key={part.id} data-testid={testIds.part(part.id)} data-state={bench ? 'bench' : installed ? 'fitted' : 'loose'}
                  aria-label={part.name + ' (' + part.id + ')'}
                  aria-pressed={selectedId === part.id} draggable={!bench && !installed}
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/plain', part.id);
                    event.dataTransfer.effectAllowed = 'move';
                  }} onClick={() => pick(part.id)}>
                  {partLabel(part.id)} <small>{bench ? 'Bench' : installed ? 'Fitted' : ''}</small>
                </button>;
              })}
            </div>
          </section>}
          checks={<BenchChecks definition={definition} assembly={assembly} onAction={applyAction} />}
          power={<div className="rf-power">
            <div className="rf-controls">
              <button type="button" data-testid={testIds.prePowerCheck} onClick={() => setChecks(rules.prePowerChecks(assembly))}>Run pre-power checks</button>
              <button type="button" data-testid={testIds.power} onClick={() => applyAction({ type: 'power', enabled: !assembly.powered })}>
                {assembly.powered ? 'Power off' : 'Power on'}
              </button>
            </div>
            <p className="rf-muted">{flyHint}</p>
          </div>} />
      </aside>

      <main className="rf-stagewrap">
        <Viewer build={build} assembly={assembly} mode={mode} selectedId={selectedId} latchCheckTime={latchCheckTime} onPick={pick}
          wires={wires} trace={trace} onTrace={setTrace} focusRequest={focusRequest}
          toolbar={<div className="rf-segmented" role="group" aria-label="Aircraft display">
            <button type="button" aria-pressed={mode === 'catalog'} onClick={() => setMode('catalog')}>Assembled</button>
            <button type="button" aria-pressed={mode === 'exploded'} onClick={() => setMode('exploded')}>Exploded</button>
            <button type="button" aria-pressed={mode === 'workbench'} onClick={() => setMode('workbench')}>My build</button>
          </div>}>
          {quiz && target && <section className="rf-quiz" aria-label="Find the part quiz">
            <div>
              <strong data-testid={testIds.quizPrompt} data-part-id={target.id}>Find {target.name}</strong>
              {quiz.hinted && <p>{target.function}</p>}
              <p className="rf-muted" aria-live="polite">{quiz.feedback || 'Click the part on the model or in the parts list.'}</p>
            </div>
            <div className="rf-formline">
              <button type="button" data-testid={testIds.quizHint} onClick={() => setQuiz(updateQuiz(quiz, 'hint', definition.parts.length))}>Hint</button>
              <button type="button" data-testid={testIds.quizSkip} onClick={() => setQuiz(updateQuiz(quiz, 'skip', definition.parts.length))}>Skip</button>
              <output data-testid={testIds.quizScore}>Score {quiz.points}</output>
            </div>
          </section>}
          {trace && <div className="rf-tracecard" role="status">
            <i style={{ background: wireKinds[wireKind(definition, trace)].color }} />
            <div><small>{wireKinds[wireKind(definition, trace)].label} wire</small><strong>{wireName(definition, trace)}</strong></div>
            <button type="button" className="rf-quiet" onClick={() => setTrace(null)}>Clear</button>
          </div>}
          {statusLine}
          {showCompare && <Comparison builds={availableBuilds} onSelect={selectBuild} onClose={() => setShowCompare(false)} />}
        </Viewer>
      </main>

      <aside className="rf-inspector" aria-label="Part inspector">
        <section className="rf-detail" data-testid={testIds.partDetails} aria-live="polite">
          {selected && <>
            <p className="rf-kicker">{selected.details.kind === 'bench' ? 'Bench equipment' : 'Selected part'}</p>
            <h2>{selected.name}</h2>
            <p className="rf-function">{selected.function}</p>
            <p className="rf-muted">{selected.connections}</p>
            <dl className="rf-facts">
              <div><dt>Mass</dt><dd>{Number((selected.massKg.value * 1000).toFixed(2))} g{selected.massKg.evidence.kind === 'estimated' ? ' (est.)' : ''}</dd></div>
              <div><dt>Size</dt><dd>{selected.dimensionsM.map(({ value }) => Math.round(value * 1000)).join(' × ')} mm</dd></div>
              <div><dt>Pins</dt><dd>{selected.ports.length}</dd></div>
            </dl>
            <button type="button" className="rf-ghost" onClick={() => setFocusRequest((value) => value + 1)}>Zoom to this part</button>
            <PartWires definition={definition} wires={wires} partId={selected.id} trace={trace} onTrace={setTrace}
              caption={mode === 'workbench' ? 'Wires you connected' : 'Wires in the finished build'} />
          </>}
        </section>
        {linked && <details className="rf-mapping">
          <summary>Your parts and the lab's</summary>
          <p className="rf-muted">The Flight lab has detailed 3D parts and wiring for its own {definition.sizeClass} quad, so your build is shown with the lab's matching parts. Your design in Build is unchanged.</p>
          <dl>{linked.parts.map(({ slot, label, yours }) => {
            const lab = labPartFor(definition, slot);
            return <div key={slot}><dt>{label}</dt><dd><span>Yours: {yours}</span><span>Lab: {lab ?? 'none'}</span></dd></div>;
          })}</dl>
        </details>}
        <details className="rf-missions" data-testid={testIds.mission}>
          <summary>Guided missions</summary>
          {mission && <>
            <label>Mission <select value={missionIndex} onChange={(event) => setMissionIndex(Number(event.currentTarget.value))}>
              {definition.missions.map(({ id, title }, index) => <option key={id} value={index}>{title}</option>)}
            </select></label>
            <p className="rf-muted">{missionSteps.filter((step) => stepComplete(step, assembly)).length} of {missionSteps.length} steps complete</p>
            <ol className="rf-mission">
              {missionSteps.map((step) => <li key={step.id} data-complete={stepComplete(step, assembly)}>
                <strong>{step.title}</strong><span>{step.instructions}</span>
              </li>)}
            </ol>
          </>}
        </details>
      </aside>
    </div>
  </section>;
}

export { Intro } from './intro';
export const Workshop: WorkshopComponent = (props) => <WorkshopSession key={props.build.definition.id} {...props} />;
