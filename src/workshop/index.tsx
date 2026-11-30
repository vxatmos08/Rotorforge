import { useState } from 'react';
import { testIds } from '../contracts';
import type { AssemblyAction, AssemblyIssue, BuildDefinition, BuildId, PortRef, WorkshopComponent, WorkshopProps } from '../contracts';
import { Viewer } from './viewer';
import type { DisplayMode } from './viewer';
import { BenchChecks, samePin, stepComplete, Workbench } from './workbench';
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

  return <section className="rf-workshop" aria-label="Rotorforge workshop">
    <header className="rf-header">
      <div><span className="rf-brand">Rotorforge</span><h1>{definition.title}</h1>
        {definition.id === 'build2' ? <p className="rf-muted">{definition.sizeClass}</p> : null}
      </div>
      <nav aria-label="Workshop tools">
        {availableBuilds.length > 1 && <label>Build <select data-testid={testIds.buildSelect} value={definition.id}
          onChange={(event) => {
            const next = availableBuilds.find(({ id }) => id === event.currentTarget.value);
            if (next) selectBuild(next.id);
          }}>
          {availableBuilds.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </select></label>}
        <button type="button" aria-expanded={showCompare} onClick={() => setShowCompare(!showCompare)}>Compare builds</button>
        <button type="button" aria-expanded={Boolean(quiz)} onClick={() => setQuiz(quiz ? null : quizStart)}>Find the part</button>
      </nav>
    </header>
    {showCompare && <Comparison builds={availableBuilds} onSelect={selectBuild} />}
    {quiz && target && <section className="rf-quiz rf-panel" aria-label="Find the part quiz">
      <div>
        <strong data-testid={testIds.quizPrompt} data-part-id={target.id}>Find {target.name}</strong>
        {quiz.hinted && <p>{target.function}</p>}
        <p className="rf-muted" aria-live="polite">{quiz.feedback || 'Select the part in the viewer or the tray.'}</p>
      </div>
      <div className="rf-formline">
        <button type="button" data-testid={testIds.quizHint} onClick={() => setQuiz(updateQuiz(quiz, 'hint', definition.parts.length))}>Hint</button>
        <button type="button" data-testid={testIds.quizSkip} onClick={() => setQuiz(updateQuiz(quiz, 'skip', definition.parts.length))}>Skip</button>
        <output data-testid={testIds.quizScore}>Score {quiz.points}</output>
      </div>
    </section>}
    <div className="rf-layout">
      <div className="rf-main-column">
        <Viewer build={build} assembly={assembly} mode={mode} selectedId={selectedId} latchCheckTime={latchCheckTime} onPick={pick} />
        <div className="rf-displaybar" aria-label="Aircraft display">
          <button type="button" aria-pressed={mode === 'catalog'} onClick={() => setMode('catalog')}>Assembled</button>
          <button type="button" aria-pressed={mode === 'exploded'} onClick={() => setMode('exploded')}>Exploded</button>
          <button type="button" aria-pressed={mode === 'workbench'} onClick={() => setMode('workbench')}>My assembly</button>
        </div>
      </div>
      <aside className="rf-side">
        <section className="rf-panel rf-detail" data-testid={testIds.partDetails} aria-live="polite">
          {selected && <><h2>{selected.name}</h2><p>{selected.function}</p><p className="rf-muted">{selected.connections}</p>
            <p className="rf-partmass">{Number((selected.massKg.value * 1000).toFixed(2))} g{selected.massKg.evidence.kind === 'estimated' ? ' estimated' : ''}</p>
          </>}
        </section>
        <section className="rf-panel" data-testid={testIds.mission} aria-labelledby="rf-mission-heading">
          <h2 id="rf-mission-heading">Guided missions</h2>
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
        </section>
      </aside>
    </div>
    <div className="rf-controls">
      <label>Assembly mode <select data-testid={testIds.assemblyMode} value={assembly.mode}
        onChange={(event) => {
          const next = event.currentTarget.value;
          if (next === 'guided' || next === 'free') {
            setAssembly({ ...assembly, mode: next });
            setIssues([]);
            setChecks(null);
          }
        }}><option value="guided">Guided</option><option value="free">Free build</option></select></label>
      <button type="button" data-testid={testIds.prePowerCheck} onClick={() => setChecks(rules.prePowerChecks(assembly))}>Run pre-power checks</button>
      <button type="button" data-testid={testIds.power} onClick={() => applyAction({ type: 'power', enabled: !assembly.powered })}>
        {assembly.powered ? 'Power off' : 'Power on'}
      </button>
      <button type="button" className="rf-primary" data-testid={testIds.fly} disabled={!assembly.powered}
        onClick={() => onFly(assembly)}>Open cockpit</button>
    </div>
    <div className="rf-status" role="status">
      {[...issues, ...(checks ?? [])].map(({ code, message, severity }, index) =>
        <p key={`${code}-${index}`} data-testid={testIds.assemblyIssue} data-severity={severity}>{message}</p>)}
      {checks?.length === 0 && <p>Pre-power checks passed.</p>}
      {issues.length === 0 && checks === null && feedback && <p>{feedback}</p>}
    </div>
    <div className="rf-lower">
      <Workbench definition={definition} assembly={assembly} selectedPart={selected} pin={pin} onPin={selectPin} onAction={applyAction}
        tray={<section className="rf-tray" data-testid={testIds.partsTray} aria-labelledby="rf-tray-heading">
          <h3 id="rf-tray-heading">Parts tray</h3>
          <div className="rf-partgrid">
            {definition.parts.map((part) => {
              const bench = part.details.kind === 'bench' || !definition.assemblySteps.some(({ action }) =>
                action.type === 'place' && action.placement.partId === part.id);
              const installed = assembly.placements.some(({ partId }) => partId === part.id);
              return <button type="button" key={part.id} data-testid={testIds.part(part.id)}
                aria-label={part.name + ' (' + part.id + ')'}
                aria-pressed={selectedId === part.id} draggable={!bench && !installed}
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/plain', part.id);
                  event.dataTransfer.effectAllowed = 'move';
                }} onClick={() => pick(part.id)}>
                {part.id.replaceAll('-', ' ')} <small>{bench ? 'Bench' : installed ? 'Fitted' : ''}</small>
              </button>;
            })}
          </div>
        </section>} />
      <BenchChecks definition={definition} assembly={assembly} onAction={applyAction} />
    </div>
  </section>;
}

export const Workshop: WorkshopComponent = (props) => <WorkshopSession key={props.build.definition.id} {...props} />;
