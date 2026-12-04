import { useState } from 'react';
import { testIds } from '../contracts';
import type { AssemblyAction, AssemblyIssue, AssemblyState, BuildDefinition, BuildId, PortRef, WorkshopComponent, WorkshopProps } from '../contracts';
import { Viewer } from './viewer';
import type { DisplayMode } from './viewer';
import { BenchChecks, partLabel, samePin, stepComplete, Workbench } from './workbench';
import './styles.css';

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

function Comparison({ builds, onSelect }: { builds: readonly BuildDefinition[]; onSelect: (id: BuildId) => void }) {
  return <section className="rf-panel rf-comparison" data-testid={testIds.comparison} aria-labelledby="rf-comparison-heading">
    <h2 id="rf-comparison-heading">Compare builds</h2>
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

const benchActions = new Set(['connect', 'motor-test', 'bind-receiver', 'set-video-channel', 'charge', 'set-motor-direction', 'test-release']);
function phaseProgress(definition: BuildDefinition, assembly: AssemblyState) {
  const phases = [
    { id: 'assemble', title: 'Assemble', done: 0, total: 0 },
    { id: 'wire', title: 'Wire and test', done: 0, total: 0 },
    { id: 'fly', title: 'Power up and fly', done: 0, total: 0 },
  ];
  for (const step of definition.assemblySteps) {
    const phase = step.action.type === 'place' ? phases[0] : step.action.type === 'power' ? phases[2] : benchActions.has(step.action.type) ? phases[1] : undefined;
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

function WorkshopSession({ build, availableBuilds, onBuildSelect, onFly }: WorkshopProps) {
  const { definition, rules } = build;
  const [assembly, setAssembly] = useState(() => rules.createAssembly('guided'));
  const [selectedId, setSelectedId] = useState(definition.parts[0]?.id ?? '');
  const [pin, setPin] = useState<PortRef | null>(null);
  const [mode, setMode] = useState<DisplayMode>('catalog');
  const [showCompare, setShowCompare] = useState(false);
  const [quiz, setQuiz] = useState<QuizState | null>(null);
  const [missionIndex, setMissionIndex] = useState(0);
  const [issues, setIssues] = useState<readonly AssemblyIssue[]>([]);
  const [checks, setChecks] = useState<readonly AssemblyIssue[] | null>(null);
  const [feedback, setFeedback] = useState('');
  const [latchCheckTime, setLatchCheckTime] = useState<number | null>(null);
  const selected = definition.parts.find(({ id }) => id === selectedId);
  const mission = definition.missions[missionIndex];
  const missionSteps = mission?.steps.flatMap((id) => definition.assemblySteps.find((step) => step.id === id) ?? []) ?? [];
  const target = quiz && definition.parts[quiz.index];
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
    setIssues(result.warnings);
    setChecks(null);
    if (action.type === 'place' || action.type === 'remove' || action.type === 'connect' || action.type === 'test-release') setMode('workbench');
    if (action.type === 'remove' && pin?.partId === action.partId) setPin(null);
    if (action.type === 'place') setSelectedId(action.placement.partId);
    setFeedback(action.type === 'power' ? (action.enabled ? 'Aircraft powered.' : 'Aircraft powered off.') : 'Workbench updated.');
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

  const progress = phaseProgress(definition, assembly);
  const flyHint = assembly.powered ? 'Ready. The cockpit opens a live physics simulation of this build.' : 'Power on the aircraft to unlock the cockpit.';

  return <section className="rf-workshop" aria-label="Rotorforge workshop">
    <header className="rf-header">
      <div className="rf-brandline">
        <span className="rf-brand">Rotorforge</span>
        <nav aria-label="Workshop tools">
          {availableBuilds.length > 1 && <label className="rf-inline">Build <select data-testid={testIds.buildSelect} value={definition.id}
            onChange={(event) => {
              const next = availableBuilds.find(({ id }) => id === event.currentTarget.value);
              if (next) selectBuild(next.id);
            }}>
            {availableBuilds.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </select></label>}
          <button type="button" className="rf-quiet" aria-expanded={showCompare} onClick={() => setShowCompare(!showCompare)}>Compare builds</button>
          <button type="button" className="rf-quiet" aria-expanded={Boolean(quiz)} onClick={() => setQuiz(quiz ? null : quizStart)}>Find the part</button>
        </nav>
      </div>
      <div className="rf-intro">
        <div>
          <h1>{definition.title}</h1>
          <p className="rf-lede">Build a real FPV drone from its actual parts, wire it up and bench-test it, then fly it in a physics simulator. Every part, wire and setting changes how it flies.</p>
        </div>
        <ol className="rf-phases" aria-label="Your progress">
          {progress.map(({ id, title, done, total }, index) => <li key={id} data-state={total > 0 && done === total ? 'done' : 'open'}>
            <a href={`#rf-step-${id}`}><span className="rf-phase-num">{index + 1}</span>
              <span><strong>{title}</strong><small>{total ? `${done} of ${total} done` : ''}</small></span></a>
          </li>)}
        </ol>
      </div>
    </header>
    {showCompare && <Comparison builds={availableBuilds} onSelect={selectBuild} />}
    {quiz && target && <section className="rf-quiz rf-panel" aria-label="Find the part quiz">
      <div>
        <strong data-testid={testIds.quizPrompt} data-part-id={target.id}>Find {target.name}</strong>
        {quiz.hinted && <p>{target.function}</p>}
        <p className="rf-muted" aria-live="polite">{quiz.feedback || 'Click the part on the 3D model or in the parts tray.'}</p>
      </div>
      <div className="rf-formline">
        <button type="button" data-testid={testIds.quizHint} onClick={() => setQuiz(updateQuiz(quiz, 'hint', definition.parts.length))}>Hint</button>
        <button type="button" data-testid={testIds.quizSkip} onClick={() => setQuiz(updateQuiz(quiz, 'skip', definition.parts.length))}>Skip</button>
        <output data-testid={testIds.quizScore}>Score {quiz.points}</output>
      </div>
    </section>}
    <div className="rf-layout">
      <div className="rf-main-column">
        <Viewer build={build} assembly={assembly} mode={mode} selectedId={selectedId} latchCheckTime={latchCheckTime} onPick={pick}
          displayBar={<div className="rf-segmented" role="group" aria-label="Aircraft display">
            <button type="button" aria-pressed={mode === 'catalog'} onClick={() => setMode('catalog')}>Assembled</button>
            <button type="button" aria-pressed={mode === 'exploded'} onClick={() => setMode('exploded')}>Exploded</button>
            <button type="button" aria-pressed={mode === 'workbench'} onClick={() => setMode('workbench')}>My assembly</button>
          </div>} />
      </div>
      <aside className="rf-side">
        <section className="rf-panel rf-detail" data-testid={testIds.partDetails} aria-live="polite">
          {selected && <><p className="rf-kicker">Selected part</p><h2>{selected.name}</h2><p>{selected.function}</p><p className="rf-muted">{selected.connections}</p>
            <p className="rf-partmass">{Number((selected.massKg.value * 1000).toFixed(2))} g{selected.massKg.evidence.kind === 'estimated' ? ' estimated' : ''}</p>
          </>}
        </section>
        <section className="rf-panel rf-guide" data-testid={testIds.mission} aria-labelledby="rf-mission-heading">
          <h2 id="rf-mission-heading">Guided missions</h2>
          {mission && <>
            <label>Mission <select value={missionIndex} onChange={(event) => setMissionIndex(Number(event.currentTarget.value))}>
              {definition.missions.map(({ id, title }, index) => <option key={id} value={index}>{title}</option>)}
            </select></label>
            <div className="rf-meter" aria-hidden="true"><span style={{ width: `${missionSteps.length ? 100 * missionSteps.filter((step) => stepComplete(step, assembly)).length / missionSteps.length : 0}%` }} /></div>
            <p className="rf-muted">{missionSteps.filter((step) => stepComplete(step, assembly)).length} of {missionSteps.length} steps complete</p>
            <ol className="rf-mission">
              {missionSteps.map((step) => <li key={step.id} data-complete={stepComplete(step, assembly)}>
                <strong>{step.title}</strong><span>{step.instructions}</span>
              </li>)}
            </ol>
          </>}
        </section>
      </aside>
    </div>
    <Workbench definition={definition} assembly={assembly} selectedPart={selected} pin={pin} onPin={selectPin} onAction={applyAction}
      modeControl={<label className="rf-inline">Mode <select data-testid={testIds.assemblyMode} value={assembly.mode}
        onChange={(event) => {
          const next = event.currentTarget.value;
          if (next === 'guided' || next === 'free') {
            setAssembly({ ...assembly, mode: next });
            setIssues([]);
            setChecks(null);
          }
        }}><option value="guided">Guided</option><option value="free">Free build</option></select></label>}
      tray={<section className="rf-tray" data-testid={testIds.partsTray} aria-labelledby="rf-tray-heading">
        <h3 id="rf-tray-heading">Parts tray</h3>
        <p className="rf-muted">Drag a part onto a slot, or click a part and then a slot.</p>
        <div className="rf-partgrid">
          {definition.parts.map((part) => {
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
      checks={<BenchChecks definition={definition} assembly={assembly} onAction={applyAction} />} />
    <section className="rf-step rf-flystep" id="rf-step-fly" aria-labelledby="rf-fly-heading">
      <header className="rf-step-head"><span className="rf-phase-num">3</span><div>
        <h2 id="rf-fly-heading">Power up and fly</h2>
        <p className="rf-muted">Run the safety checks, power on, then take it to the cockpit.</p>
      </div></header>
      <div className="rf-controls">
        <button type="button" data-testid={testIds.prePowerCheck} onClick={() => setChecks(rules.prePowerChecks(assembly))}>Run pre-power checks</button>
        <button type="button" data-testid={testIds.power} onClick={() => applyAction({ type: 'power', enabled: !assembly.powered })}>
          {assembly.powered ? 'Power off' : 'Power on'}
        </button>
        <button type="button" className="rf-primary" data-testid={testIds.fly} disabled={!assembly.powered}
          onClick={() => onFly(assembly)}>Open cockpit</button>
        <p className="rf-muted rf-flyhint">{flyHint}</p>
      </div>
      <div className="rf-status" role="status">
        {[...issues, ...(checks ?? [])].map(({ code, message, severity }, index) =>
          <p key={`${code}-${index}`} data-testid={testIds.assemblyIssue} data-severity={severity}>{message}</p>)}
        {checks?.length === 0 && <p data-severity="ok">Pre-power checks passed.</p>}
        {issues.length === 0 && checks === null && feedback && <p>{feedback}</p>}
      </div>
    </section>
  </section>;
}

export const Workshop: WorkshopComponent = (props) => <WorkshopSession key={props.build.definition.id} {...props} />;
