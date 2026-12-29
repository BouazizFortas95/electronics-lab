import type { Action, Bench, Env, Kind, LedColor, Part, Prog, Term } from './types';
import { apply, freshEnv, legsOf, nets, ownerOf, partOf, PINS, RAILS, room, wiresAt } from './bench';
import { Sim, type SimEvent } from './sim';
import { uses } from './blocks';

/** "led1" is one part, "led" any LED, "led:green" any green LED. */
export type Sel = string;
export type Fact =
  | { f: 'lit' | 'dark' | 'spin' | 'still'; of: Sel }
  | { f: 'bright' | 'angle'; of: Sel; min: number; max: number }
  | { f: 'blink'; of: Sel; min: number; max: number }
  | { f: 'order'; of: Sel[] }
  | { f: 'sound' | 'silent' | 'prints' }
  | { f: 'floats'; pin: string }
  /** What the player does with the bench. */
  | { f: 'pressed' } | { f: 'cooler' | 'hotter' | 'darker' | 'brighter' | 'knobUnder' | 'knobOver'; n: number };
export interface EnvPatch { light?: number; temp?: number; btn?: boolean; knob?: number }
/** A test run on a fresh board. Every fact of a stage must hold from shortly after its start until its end. */
export interface Check { id: string; stages: { set?: EnvPatch; ms: number; want: Fact[] }[] }

export type Goal =
  | { g: 'part'; id: string; kind: Kind; ohms?: number; color?: LedColor }
  | { g: 'join'; a: Term; b: Term }
  | { g: 'between'; id: string; a: Term; b: Term }
  | { g: 'prog'; prog: Prog; check: Check }
  | { g: 'see'; facts: Fact[] }
  /** Pressing the right part on the bench, and answering a question. Both belong to the lower tiers. */
  | { g: 'find'; kind: Kind }
  | { g: 'ask'; q: string };
/** A step may bring an introduction card with it. */
export type Step = Goal & { card?: string };

const pick = (b: Bench, s: Sel): Part[] => { const [k, c] = s.split(':'); return b.parts.filter((p) => p.id === s || (p.kind === k && (!c || p.color === c))); };
export function holds(sim: Sim, f: Fact): boolean {
  const b = sim.bench, L = sim.live, e = sim.env, of = 'of' in f && typeof f.of === 'string' ? pick(b, f.of) : [];
  switch (f.f) {
    case 'lit': return of.some((p) => (L.amps[p.id] ?? 0) > 0.002);
    case 'dark': return of.length > 0 && of.every((p) => !p.dead && (L.amps[p.id] ?? 0) < 0.0001);
    case 'bright': return of.some((p) => sim.bright(p.id) >= f.min && sim.bright(p.id) <= f.max);
    case 'spin': return of.some((p) => Math.abs(L.motor[p.id] ?? 0) > 1.5);
    case 'still': return of.length > 0 && of.every((p) => Math.abs(L.motor[p.id] ?? 0) < 0.3);
    case 'angle': return of.some((p) => (L.angle[p.id] ?? 0) >= f.min && (L.angle[p.id] ?? 0) <= f.max);
    case 'blink': return of.some((p) => { const r = (sim.rises[p.id] ?? []).slice(-3); return r.length === 3 && sim.t - r[2] < f.max * 1.5 && [r[1] - r[0], r[2] - r[1]].every((d) => d >= f.min && d <= f.max); });
    case 'order': {
      const seen = sim.order.map((o) => o.id), n = f.of.length, ok = (id: string, s: Sel) => pick(b, s).some((p) => p.id === id);
      // One full round, back to its first colour, and nothing in between.
      const tail = seen.slice(-(n + 1)); if (tail.length <= n) return false;
      const from = f.of.findIndex((s) => ok(tail[0], s));
      return from >= 0 && tail.every((id, i) => ok(id, f.of[(from + i) % n])) && sim.order.slice(-(n + 1)).every((o, i, a) => !i || o.at - a[i - 1].at >= 300);
    }
    case 'sound': return L.ringing;
    case 'silent': return !L.ringing && of.length === 0 && b.parts.some((p) => p.kind === 'buzzer' && !p.dead);
    case 'prints': return sim.lines.length >= 2;
    case 'floats': return sim.floats.has(f.pin);
    case 'pressed': return Object.values(e.btn).some(Boolean);
    case 'cooler': return e.temp < f.n; case 'hotter': return e.temp > f.n;
    case 'darker': return e.light < f.n; case 'brighter': return e.light > f.n;
    case 'knobUnder': return Object.values(e.knob).some((k) => k < f.n); case 'knobOver': return Object.values(e.knob).some((k) => k > f.n);
  }
}
export function patch(b: Bench, e: Env, p: EnvPatch = {}): Env {
  const all = <T>(kind: Kind, v: T) => Object.fromEntries(b.parts.filter((x) => x.kind === kind).map((x) => [x.id, v]));
  return { light: p.light ?? e.light, temp: p.temp ?? e.temp, btn: p.btn === undefined ? e.btn : all('btn', p.btn), knob: p.knob === undefined ? e.knob : all('knob', p.knob) };
}
/** The settings that make the player's half of a "see" goal true. Used by "Show me". */
export function envFor(facts: Fact[]): EnvPatch {
  const e: EnvPatch = {};
  for (const f of facts) {
    if (f.f === 'pressed') e.btn = true;
    if (f.f === 'hotter') e.temp = f.n + 8; if (f.f === 'cooler') e.temp = f.n - 8; if (f.f === 'darker') e.light = Math.max(0, f.n - 15); if (f.f === 'brighter') e.light = Math.min(100, f.n + 15);
    if (f.f === 'knobUnder') e.knob = Math.round(f.n / 2); if (f.f === 'knobOver') e.knob = Math.round((f.n + 100) / 2);
  }
  return e;
}

export interface Outcome { ok: boolean; events: SimEvent[]; bench: Bench }
/** Plays a test in virtual time. `blink` and `order` need history, so they only count at the end of a stage. */
export function play(b: Bench, c: Check): Outcome {
  const sim = new Sim(b, freshEnv()), DT = 16; let ok = true;
  for (const s of c.stages) {
    sim.setEnv(patch(b, sim.env, s.set));
    const n = Math.ceil(s.ms / DT), quiet = Math.min(Math.ceil(450 / DT), n >> 1);
    for (let i = 0; i < n && ok; i++) {
      sim.advance(DT);
      if (sim.events.length) ok = false;
      else if (i >= quiet && !s.want.every((f) => (f.f === 'blink' || f.f === 'order' ? i < n - 1 : f.f === 'prints' && i < n - 1) || holds(sim, f))) ok = false;
    }
    if (!ok) break;
  }
  return { ok, events: sim.events, bench: sim.bench };
}

const same = (net: (t: Term) => Term, a: Term, b: Term) => net(a) === net(b);
export function met(b: Bench, g: Goal): boolean {
  switch (g.g) {
    case 'part': { const p = partOf(b, g.id); return !!p && !p.dead && (g.ohms === undefined || p.ohms === g.ohms) && (g.color === undefined || p.color === g.color); }
    case 'join': return same(nets(b), g.a, g.b);
    case 'between': { const p = partOf(b, g.id); if (!p) return false; const n = nets(b), [x, y] = legsOf(p); return (same(n, x, g.a) && same(n, y, g.b)) || (same(n, x, g.b) && same(n, y, g.a)); }
    case 'prog': return play(b, g.check).ok;
    case 'see': case 'find': case 'ask': return false; // Only the running board or the player can meet these.
  }
}
/**
 * The step the player is on. Undoing wiring brings its step back. `see`, `find` and `ask` steps stay done, and so do programs that
 * a later step has replaced. The last program must keep working, otherwise the lesson could not be finished.
 * Whoever writes a later program straight away skips the simpler ones before it.
 */
export function advance(b: Bench, steps: Goal[], step: number, seen: boolean): number {
  const wiring = (g: Goal) => g.g === 'part' || g.g === 'join' || g.g === 'between', event = (g?: Goal) => g?.g === 'see' || g?.g === 'find' || g?.g === 'ask';
  const loose = steps.findIndex((g, i) => i < step && wiring(g) && !met(b, g)); if (loose >= 0) return loose;
  if (seen && event(steps[step])) step++;
  const ahead = steps.findLastIndex((g, i) => i > step && g.g === 'prog' && steps.slice(step, i).every((x) => x.g !== 'find' && x.g !== 'ask' && (!wiring(x) || met(b, x))) && met(b, g));
  if (ahead >= 0) step = ahead + 1;
  // While the player rewrites the program, the old one no longer has to work.
  const last = steps[step]?.g === 'prog' ? -1 : steps.findLastIndex((g, i) => i < step && g.g === 'prog');
  if (last >= 0 && last !== ahead && !met(b, steps[last])) return last;
  while (step < steps.length && !event(steps[step]) && met(b, steps[step])) step++;
  return step;
}

/** The nets the lesson asks for, up to and including one step. */
function plan(goals: Goal[], start: Bench): (t: Term) => Term {
  const wires = [...start.wires];
  goals.forEach((g, i) => { const add = (a: Term, b: Term) => wires.push({ id: `g${i}${a}`, a, b, color: '' }); if (g.g === 'join') add(g.a, g.b); if (g.g === 'between') { add(`${g.id}#1`, g.a); add(`${g.id}#2`, g.b); } });
  return nets({ ...start, wires });
}
/** Wires that join things the lesson keeps apart. */
function strays(b: Bench, goals: Goal[], start: Bench): string[] {
  const want = plan(goals, start), have = nets(b), flipped = new Map<Term, Term>();
  // A two-legged part may sit either way round, so its legs are matched to the plan first.
  for (const g of goals) if (g.g === 'between') { const p = partOf(b, g.id); if (!p) continue; const [x, y] = legsOf(p), turn = same(have, x, g.b) || same(have, y, g.a); flipped.set(x, `${g.id}#${turn ? 2 : 1}`); flipped.set(y, `${g.id}#${turn ? 1 : 2}`); }
  const to = (t: Term) => { const f = flipped.get(t); return want(f ?? t); };
  const groups = new Map<Term, Set<Term>>();
  for (const t of new Set(b.wires.flatMap((w) => [w.a, w.b]))) { const s = groups.get(have(t)) ?? new Set(); s.add(to(t)); groups.set(have(t), s); }
  return b.wires.filter((w) => to(w.a) !== to(w.b) && groups.get(have(w.a))!.size > 1).map((w) => w.id);
}
/** The changes that reach the goal of a step from the present bench. */
export function solveStep(b0: Bench, goals: Goal[], step: number, start: Bench): Action[] {
  const goal = goals[step], out: Action[] = []; let b = b0;
  const run = (a: Action) => { const r = apply(b, a); if (r.ok) { b = r.bench; out.push(a); } return r.ok; };
  for (const id of strays(b, goals.slice(0, step + 1), start)) run({ t: 'unwire', id });
  const link = (x: Term, y: Term) => {
    if (same(nets(b), x, y)) return;
    /** A full socket is reached through any free hole that is already joined to it. */
    const hole = (t: Term): Term => {
      if (wiresAt(b, t).length < room(t)) return t;
      const n = nets(b), free = [...RAILS, ...b.parts.flatMap(legsOf), ...PINS].find((o) => o !== t && same(n, o, t) && wiresAt(b, o).length < room(o));
      if (free) return free;
      run({ t: 'unwire', id: wiresAt(b, t)[0].id }); return t;
    };
    const h = hole(x); run({ t: 'wire', a: h, b: hole(y) });
  };
  if (goal.g === 'part') {
    const p = partOf(b, goal.id);
    if (!p) run({ t: 'place', kind: goal.kind, ohms: goal.ohms, color: goal.color });
    else { if (p.dead) run({ t: 'replace', id: p.id }); if (!met(b, goal)) run({ t: 'value', id: p.id, ohms: goal.ohms, color: goal.color }); }
  }
  if (goal.g === 'join') link(goal.a, goal.b);
  if (goal.g === 'between') { const p = partOf(b, goal.id); if (p) { const [x, y] = legsOf(p), n = nets(b), turn = same(n, x, goal.b) || same(n, y, goal.a); link(turn ? y : x, goal.a); link(turn ? x : y, goal.b); } }
  if (goal.g === 'prog') run({ t: 'prog', prog: goal.prog });
  return out;
}
/** Builds everything a list of goals asks for. */
export function reach(start: Bench, goals: Goal[]): Bench {
  let b = start;
  goals.forEach((g, i) => { for (const a of solveStep(b, goals, i, start)) { const r = apply(b, a); if (!r.ok) throw new Error(`${JSON.stringify(a)}: ${r.code}`); b = r.bench; } if ((g.g === 'part' || g.g === 'join' || g.g === 'between' || g.g === 'prog') && !met(b, g)) throw new Error(`step ${i} not met: ${JSON.stringify(g).slice(0, 160)}`); });
  return b;
}
/** The places a goal still needs, for the highlight on the bench. `from` is where the wire in the player's hand starts. */
export function focus(b: Bench, g: Goal | undefined, from: Term | null = null): string[] {
  if (!g) return [];
  if (g.g === 'join') return [g.a, g.b];
  if (g.g === 'between') {
    const p = partOf(b, g.id), legs = p ? legsOf(p) : [], ends = [g.a, g.b], n = nets(b), touches = (t: Term, l: Term[]) => l.some((o) => same(n, t, o));
    // A leg that sits at one end is finished, and so is that end. This only helps while nothing is bridged.
    const clean = p && !same(n, g.a, g.b) && !same(n, legs[0], legs[1]), l = clean ? legs.filter((t) => !touches(t, ends)) : legs, e = clean ? ends.filter((t) => !touches(t, legs)) : ends;
    // With a wire in hand only the other side is right: joining the two ends would lead the current past the part.
    if (from && touches(from, l)) return [from, ...e];
    if (from && touches(from, e)) return [from, ...l];
    return [...l, ...e];
  }
  if (g.g === 'prog') { const u = uses(g.prog); return [...u.out, ...u.read, ...u.analog]; }
  return [];
}
export const partsIn = (terms: Term[]) => [...new Set(terms.map(ownerOf).filter(Boolean))] as string[];
