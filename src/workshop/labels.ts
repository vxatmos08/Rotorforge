import type { BuildDefinition, Connection, PortRef, Signal } from '../contracts';

const shortWords = new Set(['fl', 'fr', 'rl', 'rr', 'esc', 'fc', 'vtx', 'elrs', 'rx', 'tx', 'gps', 'osd']);

/** Readable label from a part or slot id, e.g. motor-fl → Motor FL. */
export function partLabel(id: string): string {
  const text = id.split('-').map((word) => shortWords.has(word) ? word.toUpperCase() : word).join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function pinName(definition: BuildDefinition, ref: PortRef): string {
  const part = definition.parts.find(({ id }) => id === ref.partId);
  return `${partLabel(ref.partId)} ${part?.ports.find(({ id }) => id === ref.portId)?.label ?? ref.portId}`;
}

export function wireName(definition: BuildDefinition, { from, to }: Connection): string {
  return `${pinName(definition, from)} → ${pinName(definition, to)}`;
}

export function sameWire(a: Connection | null, b: Connection | null): boolean {
  if (!a || !b) return false;
  const same = (x: PortRef, y: PortRef) => x.partId === y.partId && x.portId === y.portId;
  return (same(a.from, b.from) && same(a.to, b.to)) || (same(a.from, b.to) && same(a.to, b.from));
}

export type WireKind = 'power' | 'ground' | 'phase' | 'motor-signal' | 'data' | 'video' | 'radio';

/** Wire colours follow bench convention: red power, dark ground, copper phases, then one hue per signal family. */
export const wireKinds: Readonly<Record<WireKind, { label: string; color: string }>> = {
  power: { label: 'Power', color: '#e5483b' },
  ground: { label: 'Ground', color: '#2b3038' },
  phase: { label: 'Motor phase', color: '#c9772f' },
  'motor-signal': { label: 'Motor signal', color: '#2f8fd6' },
  data: { label: 'Data', color: '#1f9b6a' },
  video: { label: 'Video', color: '#d9a400' },
  radio: { label: 'Antenna and USB', color: '#8a5cd6' },
};

export function wireKind(definition: BuildDefinition, { from, to }: Connection): WireKind {
  const port = (ref: PortRef) => definition.parts.find(({ id }) => id === ref.partId)?.ports.find(({ id }) => id === ref.portId);
  const a = port(from);
  const b = port(to);
  const signals = new Set<Signal | undefined>([a?.signal, b?.signal]);
  if (signals.has('ground') || a?.polarity === 'negative' || b?.polarity === 'negative') return 'ground';
  if (signals.has('dc')) return 'power';
  if (signals.has('phase')) return 'phase';
  if (signals.has('dshot') || signals.has('pwm')) return 'motor-signal';
  if (signals.has('video')) return 'video';
  if (signals.has('rf') || signals.has('usb')) return 'radio';
  return 'data';
}
