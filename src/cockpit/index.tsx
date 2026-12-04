import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { testIds } from '../contracts';
import type { ArmingIssue, CockpitComponent, FcSettings, PhysicalConfig, RcFrame, SimClient, SimOptions, SimSnapshot } from '../contracts';
import { practiceTarget } from '../data/build2';
import { controls, createRcInput, defaultMapping } from './input';
import type { Control, Mapping } from './input';
import { createFlightScene } from './scene';
import type { View } from './scene';
import './styles.css';

const options: SimOptions = { seed: 827, fixedStepS: 0.005, windWorldMPerS: [0, 0, 0] };
const armingReasons: Record<ArmingIssue, string> = {
  'no-receiver': 'Receiver link unavailable.',
  'throttle-high': 'Lower throttle before arming.',
  'not-level': 'Set the aircraft level before arming.',
  'safety-on': 'Arm switch is off.',
  'sensor-unavailable': 'Flight controller sensors unavailable.',
  'gps-unavailable': 'GPS unavailable.',
  'low-battery': 'Battery voltage too low.',
  failsafe: 'Signal lost. Disarm before trying again.',
};
const neutral: RcFrame = { roll: 0, pitch: 0, yaw: 0, throttle: 0, channels: [], arm: false, safetyOff: false, signalPresent: true };
type ReleaseConfig = PhysicalConfig['release'];

function canRelease(snapshot: SimSnapshot | undefined, rc: RcFrame, release: ReleaseConfig): boolean {
  return Boolean(release?.mount.powered && release.mount.signalConnected && rc.signalPresent && rc.arm && rc.safetyOff
    && snapshot?.controller.armed && !snapshot.state.grounded && !snapshot.state.crashed
    && snapshot.state.battery.voltageV > 0 && !snapshot.state.payload.released);
}

export function releaseStatus(snapshot: SimSnapshot | undefined, rc: RcFrame, release: ReleaseConfig): string {
  const payload = snapshot?.state.payload;
  if (payload?.groundPositionWorldM) {
    const [north, east] = payload.groundPositionWorldM;
    const [targetNorth, targetEast] = practiceTarget.centerWorldM;
    return Math.hypot(north - targetNorth, east - targetEast) <= practiceTarget.radiusM
      ? 'Package landed on the practice marker.' : 'Package landed outside the practice marker.';
  }
  if (payload?.released) return 'Package released.';
  if ((payload?.servoTravel ?? 0) > 0) return 'Latch opening.';
  if (!release) return 'Fit the latch and training package in the workshop.';
  if (!release.mount.powered || !release.mount.signalConnected || !rc.signalPresent) return 'Release link unavailable.';
  if (!snapshot) return 'Waiting for simulator.';
  return canRelease(snapshot, rc, release) ? 'Latch closed. Ready to release.' : 'Arm and take off to enable release.';
}

/** SimClient owns the transport. Each cockpit visit owns one simulation session. */
export function startFlightSession(
  sim: SimClient, config: PhysicalConfig, settings: FcSettings,
  onSnapshot: (snapshot: SimSnapshot) => void, onStatus: (status: string) => void,
) {
  let ready = false;
  let busy = false;
  let elapsed = 0;
  let input = neutral;
  let currentSettings = settings;
  let latest: SimSnapshot | undefined;
  let releaseUntilS: number | null = null;
  const release = config.release;

  function sendInput() {
    if (!ready) return;
    if (release && releaseUntilS !== null) {
      const channelIndex = release.channel - 1;
      const channels = Array.from({ length: Math.max(input.channels.length, release.channel) }, (_, index) =>
        index === channelIndex ? 1 : input.channels[index] ?? 0);
      sim.send({ type: 'input', rc: { ...input, channels } });
      return;
    }
    sim.send({ type: 'input', rc: input });
  }

  const unsubscribe = sim.subscribe((response) => {
    if (response.type === 'ready') {
      ready = true;
      elapsed = 0;
      onStatus('');
      sim.send({ type: 'settings', settings: currentSettings });
      sendInput();
    } else if (response.type === 'snapshot') {
      busy = false;
      latest = response.snapshot;
      if (releaseUntilS !== null && (latest.state.timeS >= releaseUntilS || !canRelease(latest, input, release))) {
        releaseUntilS = null;
        sendInput();
      }
      onSnapshot(latest);
    } else {
      busy = false;
      ready = false;
      releaseUntilS = null;
      onStatus(response.message);
    }
  });
  onStatus('Starting simulator…');
  sim.send({ type: 'init', config, options, settings });
  return {
    input(rc: RcFrame) {
      input = rc;
      if (releaseUntilS !== null && !canRelease(latest, rc, release)) releaseUntilS = null;
      sendInput();
    },
    release() {
      if (!ready || !latest || releaseUntilS !== null || !canRelease(latest, input, release)) return;
      // Hold through the simulated latch sweep, even when rendering slows down.
      releaseUntilS = latest.state.timeS + 0.25;
      sendInput();
    },
    settings(next: FcSettings) { currentSettings = next; if (ready) sim.send({ type: 'settings', settings: next }); },
    advance(seconds: number) {
      if (!ready) return;
      // Limit catch-up after a pause or a slow worker response.
      elapsed = Math.min(0.075, elapsed + seconds);
      const steps = Math.floor(elapsed / options.fixedStepS);
      if (!busy && steps > 0) {
        busy = true;
        elapsed -= steps * options.fixedStepS;
        sim.send({ type: 'advance', steps });
      }
    },
    dispose() {
      unsubscribe();
      sim.send({ type: 'dispose' });
    },
  };
}

function Stick({ label, x, y, onMove, onRelease, disabled }: {
  label: string; x: number; y: number; onMove: (x: number, y: number) => void;
  onRelease: () => void; disabled: boolean;
}) {
  const activePointer = useRef<number | null>(null);
  function move(event: PointerEvent<HTMLButtonElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const clamp = (value: number) => Math.max(-1, Math.min(1, value));
    onMove(clamp(2 * (event.clientX - bounds.left) / bounds.width - 1),
      clamp(1 - 2 * (event.clientY - bounds.top) / bounds.height));
  }
  return <div className="rf-flight-stick">
    <button type="button" className="rf-flight-stick-pad" aria-label={label} disabled={disabled}
      onPointerDown={(event) => {
        if (event.button !== 0 || activePointer.current !== null) return;
        activePointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        move(event);
      }}
      onPointerMove={(event) => { if (activePointer.current === event.pointerId) move(event); }}
      onLostPointerCapture={(event) => {
        if (activePointer.current !== event.pointerId) return;
        activePointer.current = null;
        onRelease();
      }}>
      <span style={{ left: `${50 + 41 * x}%`, top: `${50 - 41 * y}%` }} />
    </button>
    <span>{label}</span>
  </div>;
}

function GamepadPanel({ mapping, setMapping, selected, select, release }: {
  mapping: Mapping; setMapping: (value: Mapping) => void; selected: number | null; select: (value: number | null) => void;
  release?: { button: number | null; setButton: (value: number | null) => void } | undefined;
}) {
  const readPads = () => Array.from(navigator.getGamepads?.() ?? []).flatMap((pad) => pad?.connected ? [pad] : []);
  const [pads, setPads] = useState<{ index: number; id: string }[]>([]);
  useEffect(() => {
    const refresh = () => setPads(readPads().map(({ index, id }) => ({ index, id })));
    refresh();
    window.addEventListener('gamepadconnected', refresh);
    window.addEventListener('gamepaddisconnected', refresh);
    return () => {
      window.removeEventListener('gamepadconnected', refresh);
      window.removeEventListener('gamepaddisconnected', refresh);
    };
  }, []);
  function calibrate(control: Control, field: 'min' | 'center' | 'max') {
    const raw = readPads().find((pad) => pad.index === selected)?.axes[mapping[control].axis];
    if (raw === undefined || !Number.isFinite(raw)) return;
    setMapping({ ...mapping, [control]: { ...mapping[control], [field]: raw } });
  }
  return <details className="rf-flight-panel">
    <summary>Gamepad and USB radio</summary>
    <p>Connect in USB joystick mode and press a controller button to make it available.</p>
    <label>Input source <select value={selected ?? 'local'} onChange={(event) => select(event.target.value === 'local' ? null : Number(event.target.value))}>
      <option value="local">Keyboard and on-screen sticks</option>
      {pads.map(({ index, id }) => <option key={index} value={index}>{id || `Gamepad ${index + 1}`}</option>)}
      {selected !== null && !pads.some(({ index }) => index === selected) && <option value={selected}>Selected controller disconnected</option>}
    </select></label>
    {selected !== null && <>
      <p>For each axis, move the stick to its endpoints and center to capture the raw values. Throttle uses endpoints only.</p>
      <div className="rf-flight-mapping">
        {controls.map((control) => <fieldset key={control}>
          <legend>{control}</legend>
          <label>Axis <input type="number" min="0" max="63" step="1" value={mapping[control].axis} onChange={(event) => {
            const axis = event.currentTarget.valueAsNumber;
            if (Number.isInteger(axis) && axis >= 0 && axis <= 63) setMapping({ ...mapping, [control]: { ...mapping[control], axis } });
          }} /></label>
          <label><input type="checkbox" checked={mapping[control].reverse}
            onChange={(event) => setMapping({ ...mapping, [control]: { ...mapping[control], reverse: event.currentTarget.checked } })} /> Reverse</label>
          {(['min', 'center', 'max'] as const).filter((field) => control !== 'throttle' || field !== 'center').map((field) =>
            <button type="button" key={field} onClick={() => calibrate(control, field)}>{field} {mapping[control][field].toFixed(2)}</button>)}
        </fieldset>)}
      </div>
      {release && <label>Release button index <input type="number" min="0" max="63" step="1" value={release.button ?? ''}
        placeholder="Unassigned" onChange={(event) => {
          const value = event.currentTarget.valueAsNumber;
          if (event.currentTarget.value === '') release.setButton(null);
          else if (Number.isInteger(value) && value >= 0 && value <= 63) release.setButton(value);
        }} /></label>}
      <button type="button" onClick={() => { setMapping(defaultMapping()); release?.setButton(null); }}>Reset mapping</button>
    </>}
  </details>;
}

export const Cockpit: CockpitComponent = ({ build, assembly, sim, onExit }) => {
  const config = useMemo(() => build.rules.toPhysicalConfig(assembly), [assembly, build]);
  const virtualFpv = build.definition.id === 'build2';
  const canvas = useRef<HTMLCanvasElement>(null);
  const inputSource = useRef<ReturnType<typeof createRcInput> | null>(null);
  const session = useRef<ReturnType<typeof startFlightSession> | null>(null);
  const viewRef = useRef<View>('chase');
  const [view, setView] = useState<View>('chase');
  const [snapshot, setSnapshot] = useState<SimSnapshot>();
  const [rc, setRc] = useState(neutral);
  const [fps, setFps] = useState(0);
  const [status, setStatus] = useState('Starting simulator…');
  const [renderError, setRenderError] = useState(false);
  const [settings, setSettings] = useState(build.defaultFcSettings);
  const [alignment, setAlignment] = useState(0);
  const [mapping, setMapping] = useState(defaultMapping);
  const [gamepad, setGamepad] = useState<number | null>(null);
  const [releaseButton, setReleaseButton] = useState<number | null>(null);

  useEffect(() => {
    if (!canvas.current) return;
    let scene: ReturnType<typeof createFlightScene> | undefined;
    try { scene = createFlightScene(canvas.current, build, assembly, config.release?.payloadPartId); }
    catch { setRenderError(true); }
    let latest: SimSnapshot | undefined;
    let mounted = true;
    let lastPaint = 0;
    let previous = performance.now();
    let fpsSince = previous;
    let frames = 0;
    let frameId = 0;
    const flight = startFlightSession(sim, config, build.defaultFcSettings, (next) => {
      if (mounted) latest = next;
    }, (message) => { if (mounted) setStatus(message); });
    session.current = flight;
    const input = createRcInput((next) => {
      if (!mounted) return;
      flight.input(next);
      setRc(next);
    }, flight.release);
    inputSource.current = input;

    function paint(now: number) {
      flight.advance(Math.max(0, (now - previous) / 1000));
      previous = now;
      scene?.draw(latest?.state, viewRef.current);
      if (now - lastPaint >= 70) {
        setSnapshot(latest);
        lastPaint = now;
      }
      frames++;
      if (now - fpsSince >= 500) {
        setFps(Math.round(frames * 1000 / (now - fpsSince)));
        frames = 0;
        fpsSince = now;
      }
      frameId = requestAnimationFrame(paint);
    }
    frameId = requestAnimationFrame(paint);
    return () => {
      mounted = false;
      cancelAnimationFrame(frameId);
      input.dispose();
      inputSource.current = null;
      flight.dispose();
      session.current = null;
      scene?.dispose();
    };
  }, [assembly, build, config, sim]);

  const commitSettings = (next: FcSettings) => { setSettings(next); session.current?.settings(next); };
  const changeView = (next: View) => { setView(next); viewRef.current = next; };
  const controller = snapshot?.controller;
  const state = snapshot?.state;
  const altitude = Math.max(0, -(state?.poseWorld.positionM[2] ?? 0));
  const speed = state ? Math.hypot(...state.velocityWorldMPerS) : 0;
  const releaseChannel = config.release?.channel ?? settings.releaseChannel;

  return <section className="rf-flight" data-testid={testIds.cockpit} aria-label="Flight cockpit">
    <header className="rf-flight-header">
      <div className="rf-flight-title"><span className="rf-flight-brand">Rotorforge</span><div><h1>Flight cockpit</h1><p>{build.definition.title}</p></div></div>
      <button type="button" data-testid={testIds.exitFlight} onClick={onExit}>Return to workshop</button>
    </header>
    <div className="rf-flight-layout">
      <div className="rf-flight-main">
        <div className="rf-flight-actions rf-flight-viewbar">
          <button type="button" aria-pressed={view === 'chase'} onClick={() => changeView('chase')}>Chase</button>
          <button type="button" aria-pressed={view === 'fpv'} onClick={() => changeView('fpv')}>FPV</button>
          <span data-testid={testIds.fps}>{fps} FPS</span>
        </div>
        <div className="rf-flight-viewport" data-testid={testIds.fpv} data-view={view} aria-label={view === 'fpv' ? 'FPV view' : 'Chase view'}>
          <canvas ref={canvas} />
          {renderError && <p className="rf-flight-overlay">WebGL is unavailable.</p>}
          {view === 'fpv' && !renderError && (state && (virtualFpv || state.videoAvailable) ? <div className="rf-flight-osd" aria-hidden="true">
            <span>{altitude.toFixed(1)} m</span><b>＋</b><span>{state.battery.voltageV.toFixed(1)} V</span>
          </div> : !virtualFpv && <p className="rf-flight-overlay">No video signal</p>)}
        </div>
        <section className="rf-flight-panel" data-testid={testIds.telemetry} aria-label="Telemetry">
          <dl>
            <div><dt>Altitude</dt><dd>{altitude.toFixed(2)} m</dd></div>
            <div><dt>Speed</dt><dd>{speed.toFixed(2)} m/s</dd></div>
            <div><dt>Pack</dt><dd>{state?.battery.voltageV.toFixed(2) ?? '—'} V</dd></div>
            <div><dt>Current</dt><dd>{state?.battery.currentA.toFixed(1) ?? '—'} A</dd></div>
            <div><dt>Charge</dt><dd>{state ? `${Math.round(state.battery.chargeFraction * 100)}%` : '—'}</dd></div>
            <div><dt>Time</dt><dd>{state?.timeS.toFixed(1) ?? '—'} s</dd></div>
            {releaseChannel !== null && <div><dt>Mass</dt><dd>{state ? (1000 * state.mass.massKg).toFixed(1) : '—'} g</dd></div>}
          </dl>
          {state?.crashed && <p className="rf-flight-alert">Aircraft crashed. Return to the workshop to fly again.</p>}
          {state?.damage.map((damage) => <p key={damage}>{damage === 'vtx' ? 'Video transmitter damaged.' : 'Power system damaged.'}</p>)}
        </section>
      </div>
      <aside className="rf-flight-sidebar">
        <section className="rf-flight-panel">
          <h2>Flight controls</h2>
          <ol className="rf-flight-howto">
            <li>Press <strong>Arm</strong> with the throttle at zero.</li>
            <li>Raise the throttle slowly until it lifts off.</li>
            <li>Steer with the right stick or the arrow keys.</li>
          </ol>
          <div className="rf-flight-actions">
            <button type="button" className="rf-flight-arm" data-testid={testIds.arm} aria-pressed={rc.arm} disabled={Boolean(status) || !rc.signalPresent}
              onClick={() => inputSource.current?.setArm(!rc.arm)}>{rc.arm ? 'Disarm' : 'Arm'}</button>
            <label>Mode <select data-testid={testIds.flightMode} value={settings.mode}
              onChange={(event) => commitSettings({ ...settings, mode: event.target.value === 'acro' ? 'acro' : 'angle' })}>
              <option value="angle">Angle</option><option value="acro">Acro</option>
            </select></label>
          </div>
          <div className="rf-flight-state" data-testid={testIds.armingStatus} data-armed={Boolean(controller?.armed)} role="status">
            <p>{status || (controller?.failsafeActive ? 'Failsafe active' : controller?.armed ? 'Armed' : 'Disarmed')}</p>
            {controller?.armingIssues.map((issue) => <p key={issue}>{armingReasons[issue]}</p>)}
          </div>
          <div className="rf-flight-sticks">
            <Stick label="Yaw / throttle" x={rc.yaw} y={2 * rc.throttle - 1} disabled={gamepad !== null}
              onMove={(yaw, vertical) => inputSource.current?.setStick({ yaw, throttle: (vertical + 1) / 2 })}
              onRelease={() => inputSource.current?.setStick({ yaw: 0 })} />
            <Stick label="Roll / pitch" x={rc.roll} y={-rc.pitch} disabled={gamepad !== null}
              onMove={(roll, pitch) => inputSource.current?.setStick({ roll, pitch: -pitch })}
              onRelease={() => inputSource.current?.setStick({ roll: 0, pitch: 0 })} />
          </div>
          <label>Throttle {Math.round(rc.throttle * 100)}%
            <input type="range" min="0" max="1" step="0.01" value={rc.throttle} disabled={gamepad !== null}
              onChange={(event) => inputSource.current?.setStick({ throttle: event.currentTarget.valueAsNumber })} />
          </label>
          <p className="rf-flight-keys">Keyboard: <kbd>W</kbd>/<kbd>S</kbd> throttle, <kbd>A</kbd>/<kbd>D</kbd> yaw, arrow keys for roll and pitch.</p>
          <details><summary>Mixer and alignment</summary>
            <label><input type="checkbox" checked={settings.propsOut}
              onChange={(event) => commitSettings({ ...settings, propsOut: event.currentTarget.checked })} /> Props out</label>
            <label>FC yaw alignment <select value={alignment} onChange={(event) => {
              const next = Number(event.target.value);
              const halfAngle = next * Math.PI / 360;
              setAlignment(next);
              commitSettings({ ...settings, alignment: [0, 0, Math.sin(halfAngle), Math.cos(halfAngle)] });
            }}>
              {[0, 90, 180, -90].map((degrees) => <option key={degrees} value={degrees}>{degrees}°</option>)}
            </select></label>
          </details>
        </section>
        {releaseChannel !== null && <section className="rf-flight-panel" aria-labelledby="rf-release-heading">
          <h2 id="rf-release-heading">Training release</h2>
          <button type="button" disabled={Boolean(status) || !canRelease(snapshot, rc, config.release)}
            onClick={() => session.current?.release()}>Release training package (CH{releaseChannel})</button>
          <p><output aria-label="Training release status">{releaseStatus(snapshot, rc, config.release)}</output></p>
        </section>}
        <GamepadPanel selected={gamepad} mapping={mapping}
          select={(next) => { setGamepad(next); inputSource.current?.selectGamepad(next); }}
          setMapping={(next) => { setMapping(next); inputSource.current?.setMapping(next); }}
          release={releaseChannel === null ? undefined : {
            button: releaseButton, setButton: (next) => { setReleaseButton(next); inputSource.current?.setReleaseButton(next); },
          }} />
      </aside>
    </div>
  </section>;
};
