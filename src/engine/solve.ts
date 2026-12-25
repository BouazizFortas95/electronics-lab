import type { Bench, Env, Part, Term } from './types';
import { legsOf, partOf, wiresAt } from './bench';

/** Electrical limits of the real parts, in ampere. */
export const LIMIT = { led: 0.03, pin: 0.04, usb: 0.5 };
export const SUPPLY = 5, R_WIRE = 0.05, R_PIN = 25, R_PULLUP = 35000;
export const LED_V = { red: 1.8, yellow: 2, green: 2.1, blue: 2.9 }, BETA = 150, LEAK = 1e-9;
/** Light sensor: about 100 kΩ in the dark, 500 Ω in bright light. */
export const ldrOhms = (light: number) => 100000 * 0.005 ** (Math.max(0, Math.min(100, light)) / 100);

/** How the chip drives a pin. `duty` is the share of the time it is on. */
export type Drive = { m: 'in' } | { m: 'pullup' } | { m: 'out'; duty: number };
export interface Solution { v: Map<Term, number>; wire: Map<string, number>; part: Map<string, number>; pin: Map<string, number>; supply: number }

/** Gaussian elimination with partial pivoting. The matrices here are at most about 60 x 60. */
function gauss(A: Float64Array[], x: Float64Array): Float64Array {
  const n = x.length;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (p !== c) { [A[c], A[p]] = [A[p], A[c]]; [x[c], x[p]] = [x[p], x[c]]; }
    const d = A[c][c];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / d; if (!f) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      x[r] -= f * x[c];
    }
  }
  for (let r = n - 1; r >= 0; r--) { let s = x[r]; for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k]; x[r] = s / A[r][r]; }
  return x;
}

/**
 * Finds all voltages and currents for one moment. Diodes and transistors are switches between straight lines
 * (off, on, saturated): solve, check whether every one is in the right state, change the wrong ones, solve again.
 * `lean` is the voltage every node leaks towards. It shows which inputs nothing holds: see `floating`.
 */
export function solve(b: Bench, env: Env, level: (pin: string) => { v: number; r: number } | null, lean = 0): Solution {
  const idx = new Map<Term, number>(), at = (t: Term) => { let i = idx.get(t); if (i === undefined) idx.set(t, (i = idx.size)); return i; };
  at('5V'); for (const w of b.wires) { at(w.a); at(w.b); }
  // A part without wires on at least two legs cannot carry current.
  const parts = b.parts.filter((p) => legsOf(p).filter((t) => idx.has(t)).length > 1);
  for (const p of parts) for (const t of legsOf(p)) at(t);
  const n = idx.size, state = new Map<string, number>();
  const pins = [...idx.keys()].filter((t) => /^[DA]\d$/.test(t));
  let V: Float64Array = new Float64Array(n);
  const v = (t: Term) => V[idx.get(t)!], leg = (p: Part, l: string) => `${p.id}.${l}`;

  for (let turn = 0; turn < 40; turn++) {
    const A = Array.from({ length: n }, () => new Float64Array(n)), I = new Float64Array(n);
    /** Current g * (Va - Vb - e) flows from a to b. b = null is ground. */
    const g = (a: Term, c: Term | null, s: number, e = 0) => {
      const i = idx.get(a)!; A[i][i] += s; I[i] += s * e;
      if (c !== null) { const j = idx.get(c)!; A[j][j] += s; A[i][j] -= s; A[j][i] -= s; I[j] -= s * e; }
    };
    for (let i = 0; i < n; i++) { A[i][i] += LEAK; I[i] += LEAK * lean; }
    g('5V', null, 10, SUPPLY); if (idx.has('GND')) g('GND', null, 100);
    for (const w of b.wires) g(w.a, w.b, 1 / R_WIRE);
    for (const p of pins) { const s = level(p); if (s) g(p, null, 1 / s.r, s.v); }
    for (const p of parts) {
      const [x, y] = [legsOf(p)[0], legsOf(p).at(-1)!], on = state.get(p.id) ?? 0;
      if (p.dead) continue;
      if (p.kind === 'res') g(x, y, 1 / p.ohms!);
      if (p.kind === 'btn' && env.btn[p.id]) g(x, y, 1 / R_WIRE);
      if (p.kind === 'ldr') g(x, y, 1 / ldrOhms(env.light));
      if (p.kind === 'knob') { const k = Math.max(0.001, Math.min(0.999, (env.knob[p.id] ?? 50) / 100)); g(x, leg(p, 'w'), 1 / (10000 * (1 - k))); g(leg(p, 'w'), y, 1 / (10000 * k)); }
      if (p.kind === 'motor') g(x, y, 1 / 40);
      if (p.kind === 'servo') g(leg(p, 'v'), leg(p, 'g'), 1 / 100);
      if (p.kind === 'buzzer') g(x, y, on ? 1 / 200 : LEAK);
      if (p.kind === 'led' && on) g(x, y, 1 / 15, LED_V[p.color!]);
      if (p.kind === 'diode' && on) g(x, y, 1 / 0.2, 0.7);
      if (p.kind === 'temp') { g(x, y, 1e-5); if (on) g(leg(p, 'out'), y, 0.01, 0.5 + 0.01 * env.temp); }
      if (p.kind === 'npn') {
        const [e, base, c] = legsOf(p);
        if (on & 4) g(base, c, 1 / 10, 0.75); // Only when the player swapped collector and emitter.
        if (on & 3) g(base, e, 1 / 10, 0.7);
        if ((on & 3) === 2) g(c, e, 2, 0.1);
        if ((on & 3) === 1) { // Collector current = BETA * base current
          const s = BETA / 10, [ie, ib, ic] = [idx.get(e)!, idx.get(base)!, idx.get(c)!];
          A[ic][ib] += s; A[ic][ie] -= s; I[ic] += s * 0.7; A[ie][ib] -= s; A[ie][ie] += s; I[ie] -= s * 0.7;
        }
      }
    }
    V = gauss(A, I);
    const wrong: [string, number][] = [];
    for (const p of parts) {
      const x = legsOf(p)[0], y = legsOf(p).at(-1)!, was = state.get(p.id) ?? 0, d = v(x) - v(y); let now = was;
      if (p.kind === 'led') now = d > LED_V[p.color!] ? 1 : 0;
      if (p.kind === 'diode') now = d > 0.7 ? 1 : 0;
      if (p.kind === 'buzzer') now = d > 0 ? 1 : 0;
      if (p.kind === 'temp') now = d > 2.6 ? 1 : 0;
      if (p.kind === 'npn') {
        const [e, base, c] = legsOf(p), be = v(base) - v(e) - 0.7, ce = v(c) - v(e), s = was & 3;
        const main = be <= 0 ? 0 : s === 2 ? ((ce - 0.1) * 2 > (BETA * be) / 10 ? 1 : 2) : s === 1 ? (ce < 0.1 ? 2 : 1) : 1;
        now = main | (v(base) - v(c) > 0.75 ? 4 : 0);
      }
      if (now !== was) wrong.push([p.id, now]);
    }
    if (!wrong.length) break;
    // Changing one at a time after a while keeps two parts from chasing each other.
    for (const [id, s] of turn < 12 ? wrong : [wrong[turn % wrong.length]]) state.set(id, s);
  }

  const sol: Solution = { v: new Map([...idx.keys()].map((t) => [t, v(t)])), wire: new Map(), part: new Map(), pin: new Map(), supply: (SUPPLY - v('5V')) * 10 };
  for (const w of b.wires) sol.wire.set(w.id, (v(w.a) - v(w.b)) / R_WIRE);
  for (const p of pins) { const s = level(p); sol.pin.set(p, s ? (s.v - v(p)) / s.r : 0); }
  for (const p of parts) {
    const x = legsOf(p)[0], y = legsOf(p).at(-1)!, d = v(x) - v(y), on = state.get(p.id) ?? 0; let i = 0;
    if (!p.dead) switch (p.kind) {
      case 'res': i = d / p.ohms!; break;
      case 'btn': i = env.btn[p.id] ? d / R_WIRE : 0; break;
      case 'ldr': i = d / ldrOhms(env.light); break;
      case 'knob': i = d / 10000; break;
      case 'motor': i = d / 40; break;
      case 'servo': i = (v(leg(p, 'v')) - v(leg(p, 'g'))) / 100; break;
      case 'buzzer': i = on ? d / 200 : 0; break;
      case 'led': i = on ? (d - LED_V[p.color!]) / 15 : 0; break;
      case 'diode': i = on ? (d - 0.7) / 0.2 : 0; break;
      case 'temp': i = d * 1e-5; break;
      case 'npn': { const be = v(leg(p, 'b')) - v(leg(p, 'e')) - 0.7; i = (on & 3) === 2 ? (v(leg(p, 'c')) - v(leg(p, 'e')) - 0.1) * 2 : (on & 3) === 1 ? (BETA * be) / 10 : 0; break; }
    }
    sol.part.set(p.id, i);
  }
  return sol;
}

export const drive = (d: Drive, high: boolean) => (d.m === 'in' ? null : d.m === 'pullup' ? { v: SUPPLY, r: R_PULLUP } : { v: high ? SUPPLY : 0, r: R_PIN });

/** One phase of the fast on-off rhythm: all pins start on together and go off when their share is over. */
export interface Phase { share: number; sol: Solution }
export function phases(b: Bench, env: Env, pins: Record<string, Drive>): Phase[] {
  const duty = (p: string) => { const d = pins[p]; return d?.m === 'out' ? d.duty : 0; };
  const cuts = [...new Set([0, 1, ...Object.keys(pins).filter((p) => wiresAt(b, p).length).map(duty)])].sort((x, y) => x - y);
  return cuts.slice(1).map((end, i) => ({ share: end - cuts[i], sol: solve(b, env, (p) => (pins[p] ? drive(pins[p], cuts[i] < duty(p)) : null)) }));
}
/** Input pins that nothing holds at a level: their voltage simply follows the leakage. */
export function floating(b: Bench, env: Env, pins: Record<string, Drive>, inputs: string[]): Set<string> {
  const out = new Set(inputs.filter((p) => !wiresAt(b, p).length)), rest = inputs.filter((p) => !out.has(p));
  if (!rest.length) return out;
  const level = (p: string) => (pins[p] ? drive(pins[p], (pins[p] as { duty?: number }).duty! > 0) : null);
  const lo = solve(b, env, level, 0), hi = solve(b, env, level, SUPPLY);
  for (const p of rest) if (Math.abs(lo.v.get(p)! - hi.v.get(p)!) > 0.5) out.add(p);
  return out;
}

/** A diode across the motor that lets its current run on when it is switched off. */
export function clamped(b: Bench, motor: string, hi: Term, lo: Term, net: (t: Term) => Term): boolean {
  return !!partOf(b, motor) && b.parts.some((d) => d.kind === 'diode' && !d.dead && net(`${d.id}.a`) === net(lo) && net(`${d.id}.k`) === net(hi));
}
