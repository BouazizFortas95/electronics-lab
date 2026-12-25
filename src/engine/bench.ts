import type { Action, Bench, Env, Kind, LedColor, Params, Part, Result, Slot, Term } from './types';

export const PINS = ['5V', 'GND', 'A0', 'A1', 'A2', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9'];
export const DIGITAL = PINS.filter((p) => p[0] === 'D'), ANALOG = PINS.filter((p) => p[0] === 'A');
/** Pins that can switch fast enough to set a power between off and on (PWM), as on an Arduino Uno. */
export const PWM = ['D3', 'D5', 'D6', 'D9'];
export const RAILS = ['+', '-'];
export const LEGS: Record<Kind, string[]> = {
  led: ['a', 'k'], res: ['1', '2'], btn: ['1', '2'], knob: ['1', 'w', '2'], ldr: ['1', '2'], temp: ['v', 'out', 'g'],
  buzzer: ['p', 'n'], servo: ['g', 'v', 's'], npn: ['e', 'b', 'c'], diode: ['a', 'k'], motor: ['1', '2'],
};
export const KINDS = Object.keys(LEGS) as Kind[];
export const SLOTS = 12, OHMS = [220, 1000, 10000], LED_COLORS: LedColor[] = ['red', 'yellow', 'green', 'blue'];
/** Wires that fit: one in a board socket, three beside a leg, many on a rail. */
export const room = (t: Term) => (PINS.includes(t) ? 1 : RAILS.includes(t) ? 14 : 3);

export const emptyBench = (): Bench => ({ parts: [], wires: [], prog: { start: [], loop: [] } });
export const freshEnv = (): Env => ({ light: 70, temp: 22, btn: {}, knob: {} });
export const partOf = (b: Bench, id: string | null) => b.parts.find((p) => p.id === id);
export const legsOf = (p: Part): Term[] => LEGS[p.kind].map((l) => `${p.id}.${l}`);
export const termsOf = (b: Bench): Term[] => [...PINS, ...RAILS, ...b.parts.flatMap(legsOf)];
export const ownerOf = (t: Term) => (t.includes('.') ? t.split('.')[0] : null);
export const wiresAt = (b: Bench, t: Term) => b.wires.filter((w) => w.a === t || w.b === t);
export const freeSlot = (b: Bench, kind: Kind): Slot | undefined => {
  const used = (s: Slot) => b.parts.some((p) => p.slot === s);
  if (kind === 'servo' || kind === 'motor') { const s = kind === 'servo' ? 'S' : 'M'; return used(s) ? undefined : s; }
  return Array.from({ length: SLOTS }, (_, i) => i).find((i) => !used(i));
};

/** Which terminals are joined, directly or through other wires. */
export function nets(b: Bench): (t: Term) => Term {
  const up = new Map<Term, Term>();
  const find = (t: Term): Term => { const u = up.get(t); if (!u || u === t) return t; const r = find(u); up.set(t, r); return r; };
  for (const w of b.wires) { const x = find(w.a), y = find(w.b); if (x !== y) up.set(x, y); }
  return find;
}

const CYCLE = ['yellow', 'green', 'blue', 'orange', 'white', 'purple'];
/** Red for plus, black for minus, any other colour for signals: the habit that makes wiring readable. */
function wireColor(b: Bench, a: Term, c: Term) {
  const net = nets(b), touches = (x: Term) => [a, c].some((t) => net(t) === net(x));
  if (touches('5V') || touches('+')) return 'red';
  if (touches('GND') || touches('-')) return 'black';
  const count = (k: string) => b.wires.filter((w) => w.color === k).length;
  return CYCLE.reduce((best, k) => (count(k) < count(best) ? k : best));
}
const nextId = (ids: string[], base: string) => { let n = 1; while (ids.includes(base + n)) n++; return base + n; };

/** Every change to the bench goes through here. It never changes its input. */
export function apply(b: Bench, act: Action): Result {
  const ok = (bench: Partial<Bench>, code: string, p: Params = {}): Result => ({ ok: true, bench: { ...b, ...bench }, code, p });
  const fail = (code: string, p: Params = {}): Result => ({ ok: false, bench: b, code, p });
  const edit = (id: string, f: (p: Part) => Part) => b.parts.map((p) => (p.id === id ? f(p) : p));
  switch (act.t) {
    case 'place': {
      const slot = act.slot ?? freeSlot(b, act.kind);
      if (slot === undefined) return fail(act.kind === 'servo' || act.kind === 'motor' ? 'oneOnly' : 'full', { kind: act.kind });
      if (b.parts.some((p) => p.slot === slot)) return fail('slotUsed');
      const id = nextId(b.parts.map((p) => p.id), act.kind), part: Part = { id, kind: act.kind, slot, flip: false };
      if (act.kind === 'led') part.color = act.color ?? 'red';
      if (act.kind === 'res') part.ohms = act.ohms ?? 220;
      return ok({ parts: [...b.parts, part] }, 'placed', { part: id });
    }
    case 'move': return b.parts.some((p) => p.slot === act.slot && p.id !== act.id) ? fail('slotUsed') : ok({ parts: edit(act.id, (p) => ({ ...p, slot: act.slot })) }, 'moved', { part: act.id });
    case 'flip': {
      // The wires stay in their holes, so turning a part round means its legs change places.
      const p = partOf(b, act.id); if (!p) return fail('gone');
      const l = legsOf(p), first = l[0], last = l[l.length - 1], swap = (t: Term) => (t === first ? last : t === last ? first : t);
      return ok({ parts: edit(act.id, (x) => ({ ...x, flip: !x.flip })), wires: b.wires.map((w) => ({ ...w, a: swap(w.a), b: swap(w.b) })) }, 'flipped', { part: act.id });
    }
    case 'value': return ok({ parts: edit(act.id, (p) => ({ ...p, ...(act.ohms && p.kind === 'res' ? { ohms: act.ohms } : {}), ...(act.color && p.kind === 'led' ? { color: act.color } : {}) })) }, 'changed', { part: act.id });
    case 'replace': return ok({ parts: edit(act.id, ({ dead: _, ...p }) => p) }, 'replaced', { part: act.id });
    case 'remove': return ok({ parts: b.parts.filter((p) => p.id !== act.id), wires: b.wires.filter((w) => ownerOf(w.a) !== act.id && ownerOf(w.b) !== act.id) }, 'removed', { part: act.id });
    case 'wire': {
      const all = termsOf(b);
      if (!all.includes(act.a) || !all.includes(act.b)) return fail('gone');
      if (act.a === act.b) return fail('sameHole');
      if (b.wires.some((w) => (w.a === act.a && w.b === act.b) || (w.a === act.b && w.b === act.a))) return fail('already', { a: act.a, b: act.b });
      const packed = [act.a, act.b].find((t) => wiresAt(b, t).length >= room(t));
      if (packed) return fail(PINS.includes(packed) ? 'pinUsed' : 'noHole', { a: packed });
      return ok({ wires: [...b.wires, { id: nextId(b.wires.map((w) => w.id), 'w'), a: act.a, b: act.b, color: act.color ?? wireColor(b, act.a, act.b) }] }, 'wired', { a: act.a, b: act.b });
    }
    case 'unwire': { const w = b.wires.find((x) => x.id === act.id); return w ? ok({ wires: b.wires.filter((x) => x !== w) }, 'unwired', { a: w.a, b: w.b }) : fail('gone'); }
    case 'prog': return ok({ prog: act.prog }, 'saved');
  }
}
