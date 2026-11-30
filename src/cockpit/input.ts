import type { CreateRcInput, RcFrame } from '../contracts';

export const controls = ['roll', 'pitch', 'yaw', 'throttle'] as const;
export type Control = typeof controls[number];

export interface AxisMapping {
  axis: number;
  reverse: boolean;
  min: number;
  center: number;
  max: number;
}

export type Mapping = Record<Control, AxisMapping>;
type Sticks = Pick<RcFrame, Control>;

const idle: Sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
const deadzone = 0.05;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function defaultMapping(): Mapping {
  const axis = (index: number, reverse = false): AxisMapping => ({ axis: index, reverse, min: -1, center: 0, max: 1 });
  return { roll: axis(2), pitch: axis(3), yaw: axis(0), throttle: axis(1, true) };
}

export function mapAxis(raw: number, mapping: AxisMapping, throttle = false): number {
  if (!Number.isFinite(raw)) return 0;
  const { min, center, max, reverse } = mapping;
  if (max - min <= deadzone || (!throttle && (center <= min || center >= max))) return 0;
  if (throttle) {
    const position = clamp((raw - min) / (max - min), 0, 1);
    return reverse ? 1 - position : position;
  }
  const normalized = (raw - center) / (raw >= center ? max - center : center - min);
  const signed = clamp(normalized, -1, 1) * (reverse ? -1 : 1);
  return Math.sign(signed) * Math.max(0, (Math.abs(signed) - deadzone) / (1 - deadzone));
}

const keyboardCodes = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS']);

export function createRcInput(onFrame: Parameters<CreateRcInput>[0], onRelease?: () => void) {
  const keys = new Set<string>();
  let pointer = idle;
  let throttle = 0;
  let gamepad: number | null = null;
  let releaseButton: number | null = null;
  let releaseWasPressed: boolean | null = null;
  let mapping = defaultMapping();
  let arm = false;
  let safetyOff = false;
  let focused = !document.hidden;
  let lastFrame: RcFrame | undefined;
  let lastTime = performance.now();
  let frameId = 0;
  let disposed = false;

  function frame(now: number, schedule = false) {
    const dt = clamp((now - lastTime) / 1000, 0, 0.1);
    lastTime = now;
    const pressed = (code: string) => Number(keys.has(code));
    const pad = gamepad === null ? null : navigator.getGamepads?.()[gamepad];
    const signalPresent = focused && (gamepad === null || Boolean(pad?.connected
      && controls.every((control) => Number.isFinite(pad.axes[mapping[control].axis]))));
    let sticks = idle;
    if (signalPresent && pad) {
      sticks = {
        roll: mapAxis(pad.axes[mapping.roll.axis] ?? NaN, mapping.roll),
        pitch: mapAxis(pad.axes[mapping.pitch.axis] ?? NaN, mapping.pitch),
        yaw: mapAxis(pad.axes[mapping.yaw.axis] ?? NaN, mapping.yaw),
        throttle: mapAxis(pad.axes[mapping.throttle.axis] ?? NaN, mapping.throttle, true),
      };
    } else if (signalPresent) {
      throttle = clamp(throttle + (pressed('KeyW') - pressed('KeyS')) * dt * 0.5, 0, 1);
      sticks = {
        roll: clamp(pointer.roll + pressed('ArrowRight') - pressed('ArrowLeft'), -1, 1),
        pitch: clamp(pointer.pitch + pressed('ArrowDown') - pressed('ArrowUp'), -1, 1),
        yaw: clamp(pointer.yaw + pressed('KeyD') - pressed('KeyA'), -1, 1),
        throttle,
      };
    } else {
      arm = false;
      safetyOff = false;
    }
    const next = { ...sticks, channels: [], signalPresent, arm, safetyOff };
    if (!lastFrame || controls.some((control) => lastFrame?.[control] !== next[control])
      || lastFrame.signalPresent !== signalPresent || lastFrame.arm !== arm || lastFrame.safetyOff !== safetyOff) {
      lastFrame = next;
      onFrame(next);
    }
    const releasePressed = signalPresent && pad && releaseButton !== null ? Boolean(pad.buttons[releaseButton]?.pressed) : null;
    if (releasePressed === true && releaseWasPressed === false) onRelease?.();
    releaseWasPressed = releasePressed;
    if (schedule && !disposed) frameId = requestAnimationFrame((time) => frame(time, true));
  }

  function keyDown(event: KeyboardEvent) {
    if ((event.target instanceof HTMLElement && event.target.closest('input, select, textarea, [contenteditable="true"]'))
      || event.ctrlKey || event.metaKey || event.altKey || !keyboardCodes.has(event.code) || gamepad !== null) return;
    event.preventDefault();
    keys.add(event.code);
  }

  const keyUp = (event: KeyboardEvent) => keys.delete(event.code);
  function loseFocus() {
    keys.clear();
    pointer = idle;
    throttle = 0;
    focused = false;
    frame(performance.now());
  }
  const regainFocus = () => { focused = !document.hidden; };
  const visibility = () => { if (document.hidden) loseFocus(); else regainFocus(); };

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', loseFocus);
  window.addEventListener('focus', regainFocus);
  document.addEventListener('visibilitychange', visibility);
  frame(lastTime, true);

  return {
    setArm(value: boolean) {
      arm = value;
      safetyOff = value;
      frame(performance.now());
    },
    setStick(values: Partial<Sticks>) {
      if (gamepad !== null) return;
      pointer = { ...pointer, ...values };
      if (values.throttle !== undefined) throttle = clamp(values.throttle, 0, 1);
      frame(performance.now());
    },
    selectGamepad(index: number | null) {
      if (gamepad === index) return;
      gamepad = index;
      releaseWasPressed = null;
      keys.clear();
      pointer = idle;
      throttle = 0;
      arm = false;
      safetyOff = false;
      frame(performance.now());
    },
    setMapping(next: Mapping) { mapping = next; },
    setReleaseButton(index: number | null) {
      releaseButton = index;
      releaseWasPressed = null;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', loseFocus);
      window.removeEventListener('focus', regainFocus);
      document.removeEventListener('visibilitychange', visibility);
    },
  };
}
