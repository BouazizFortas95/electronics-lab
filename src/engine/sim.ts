import type { Bench, Block, Cond, Env, Term, Val } from './types';
import { ANALOG, DIGITAL, nets, partOf } from './bench';
import { uses } from './blocks';
import { clamped, floating, LED_V, LIMIT, phases, SUPPLY, type Drive, type Phase } from './solve';

export type SimEvent =
  | { e: 'burn'; id: string; why: 'amps' | 'reversed' | 'kick'; ma: number }
  | { e: 'trip'; why: 'short' | 'pin'; pin: string; ma: number };
/** Averages over the last step, for the picture and the instruments. */
export interface Live { amps: Record<string, number>; wire: Record<string, number>; motor: Record<string, number>; angle: Record<string, number>; ringing: boolean }

/** Time one block takes. A real board is faster, but this keeps endless loops from freezing the page. */
const COST = 0.1, LIT = 0.002;
export const pctOf = (raw: number) => Math.floor((raw * 100) / 1023), degOf = (raw: number) => ((raw * 5) / 1023 - 0.5) * 100;

/** A powered bench with its program running, in virtual time. It has no clock of its own: call `advance`. */
export class Sim {
  t = 0; x = 0; off = false;
  pins: Record<string, Drive> = {};
  lines: { n: number; text: string }[] = [];
  live: Live = { amps: {}, wire: {}, motor: {}, angle: {}, ringing: false };
  /** Moments a LED came on, and the order in which LEDs were lit alone. */
  rises: Record<string, number[]> = {}; order: { id: string; at: number }[] = [];
  events: SimEvent[] = [];
  /** The wait block the program stands on. Everything else is over too fast to see. */
  at: Block | null = null;
  now: Phase[] = []; floats = new Set<string>();
  private cache = new Map<string, { ph: Phase[]; fl: Set<string> }>();
  private dirty = true; private wake = 0; private printed = 0;
  private latch: Record<string, boolean> = {}; private lit: Record<string, boolean> = {}; private inputs: string[];
  private run: Generator<number>;

  constructor(public bench: Bench, public env: Env) {
    const u = uses(bench.prog);
    for (const p of u.out) this.pins[p] = { m: 'out', duty: 0 };
    for (const p of [...u.read, ...u.analog]) this.pins[p] ??= { m: 'in' };
    this.inputs = [...new Set([...u.read, ...u.analog])];
    for (const p of bench.parts) if (p.kind === 'servo') this.live.angle[p.id] = 0;
    this.run = this.main();
  }
  setEnv(e: Env) { this.env = e; this.dirty = true; }

  private *main(): Generator<number> { yield* this.exec(this.bench.prog.start); for (;;) { yield* this.exec(this.bench.prog.loop); yield COST; } }
  private *exec(list: Block[]): Generator<number> {
    for (const b of list) {
      switch (b.b) {
        case 'set': this.write(b.pin, { m: 'out', duty: b.on ? 1 : 0 }); break;
        case 'pwm': this.write(b.pin, { m: 'out', duty: Math.max(0, Math.min(100, this.val(b.val))) / 100 }); break;
        case 'servo': { const a = Math.max(0, Math.min(180, this.val(b.val))); this.command[b.pin] = a; this.write(b.pin, { m: 'out', duty: (0.54 + (a / 180) * 1.86) / 20 }); break; }
        case 'pullup': if (this.pins[b.pin]?.m !== 'out') this.write(b.pin, { m: 'pullup' }); break;
        case 'wait': this.at = b; yield Math.max(0, b.ms); this.at = null; break;
        case 'if': yield* this.exec(this.test(b.cond) ? b.then : b.else); break;
        case 'repeat': for (let i = 0; i < b.n; i++) yield* this.exec(b.do); break;
        case 'x': this.x = Math.trunc((b.op === 'add' ? this.x : 0) + this.val(b.val)); break;
        case 'print': { const v = this.val(b.val); this.lines.push({ n: ++this.printed, text: Number.isInteger(v) ? String(v) : v.toFixed(1) }); if (this.lines.length > 60) this.lines.shift(); break; }
      }
      yield COST;
    }
  }
  /** Angle each pin asks a servo for. */
  command: Record<string, number> = {};
  private write(pin: string, d: Drive) { const o = this.pins[pin]; if (o && o.m === d.m && (o.m !== 'out' || o.duty === (d as { duty: number }).duty)) return; this.flush(); this.pins[pin] = d; this.dirty = true; this.solve(); }

  /** Voltage between a terminal and ground, averaged over the fast on-off rhythm. */
  volts(t: Term): number { this.solve(); if (t === 'GND' && !this.now[0]?.sol.v.has(t)) return 0; if (t === '5V' && !this.now[0]?.sol.v.has(t)) return SUPPLY; return this.now.reduce((n, p) => n + p.share * (p.sol.v.get(t) ?? 0), 0); }
  /** An input that nothing holds picks up hum from the room. Real boards read nonsense here, so this does too. */
  private sensed(pin: string) { this.solve(); if (!this.floats.has(pin)) return this.volts(pin); const k = pin.charCodeAt(1); return Math.max(0, Math.min(5, 2.5 + 2.1 * Math.sin(this.t * 0.021 + k) + 1.3 * Math.sin(this.t * 0.0083 + k * 2))); }
  digital(pin: string): boolean { const v = this.sensed(pin); return (this.latch[pin] = v > 3 ? true : v < 1.5 ? false : this.latch[pin] ?? false); }
  analog(pin: string): number { return Math.max(0, Math.min(1023, Math.floor((this.sensed(pin) / SUPPLY) * 1023))); }
  val(v: Val): number { return v.v === 'num' ? v.n : v.v === 'x' ? this.x : v.v === 'raw' ? this.analog(v.pin) : v.v === 'pct' ? pctOf(this.analog(v.pin)) : degOf(this.analog(v.pin)); }
  test(c: Cond): boolean { return c.c === 'pin' ? this.digital(c.pin) === c.is : c.op === '<' ? this.val(c.a) < this.val(c.b) : this.val(c.a) > this.val(c.b); }

  /** Works out voltages again if something changed, and lets overloaded parts fail. */
  private solve() {
    if (!this.dirty || this.off) return;
    this.dirty = false;
    for (let guard = 0; guard < 12; guard++) {
      const key = JSON.stringify([this.pins, this.env]); let hit = this.cache.get(key);
      if (!hit) { if (this.cache.size > 400) this.cache.clear(); this.cache.set(key, (hit = { ph: phases(this.bench, this.env, this.pins), fl: floating(this.bench, this.env, this.pins, this.inputs) })); }
      const before = this.now; this.now = hit.ph; this.floats = hit.fl;
      const bad = this.fault(before); if (!bad) return;
      this.events.push(bad);
      if (bad.e === 'trip') { this.off = true; this.now = []; return; }
      this.bench = { ...this.bench, parts: this.bench.parts.map((p) => (p.id === bad.id ? { ...p, dead: true } : p)) };
      this.cache.clear();
    }
  }
  private fault(before: Phase[]): SimEvent | null {
    const max = (f: (p: Phase) => number) => Math.max(...this.now.map((p) => Math.abs(f(p)))), ma = (a: number) => Math.round(a * 1000);
    for (const p of this.bench.parts) {
      if (p.dead) continue;
      const i = max((x) => x.sol.part.get(p.id) ?? 0);
      if (p.kind === 'led' && i > LIMIT.led) return { e: 'burn', id: p.id, why: 'amps', ma: ma(i) };
      if ((p.kind === 'temp' || p.kind === 'servo') && this.now.some((x) => (x.sol.v.get(`${p.id}.v`) ?? 0) - (x.sol.v.get(`${p.id}.g`) ?? 0) < -2.5)) return { e: 'burn', id: p.id, why: 'reversed', ma: 0 };
      if (p.kind === 'motor') {
        // A motor is a coil: its current cannot stop at once. Without a diode the voltage shoots up and kills the transistor.
        const seq = [...before.slice(-1), ...this.now].map((x) => x.sol.part.get(p.id) ?? 0), k = seq.findIndex((a, j) => Math.abs(a) > 0.02 && j + 1 < seq.length && Math.abs(seq[j + 1]) < 0.002);
        if (k < 0) continue;
        const net = nets(this.bench), [hi, lo] = seq[k] > 0 ? [`${p.id}.1`, `${p.id}.2`] : [`${p.id}.2`, `${p.id}.1`];
        const q = this.bench.parts.find((x) => x.kind === 'npn' && !x.dead && [net(hi), net(lo)].includes(net(`${x.id}.c`)));
        if (q && !clamped(this.bench, p.id, hi, lo, net)) return { e: 'burn', id: q.id, why: 'kick', ma: ma(Math.abs(seq[k])) };
      }
    }
    const usb = max((p) => p.sol.supply); if (usb > LIMIT.usb) return { e: 'trip', why: 'short', pin: '5V', ma: ma(usb) };
    for (const pin of Object.keys(this.pins)) { const i = max((p) => p.sol.pin.get(pin) ?? 0); if (i > LIMIT.pin) return { e: 'trip', why: 'pin', pin, ma: ma(i) }; }
    return null;
  }

  private since = 0; private sums = { amps: {} as Record<string, number>, wire: {} as Record<string, number> };
  /** Adds the time since the last change to the averages. */
  private flush() {
    const ms = this.t - this.since; this.since = this.t; if (ms <= 0) return;
    for (const p of this.now) {
      const k = ms * p.share;
      for (const [id, i] of p.sol.part) this.sums.amps[id] = (this.sums.amps[id] ?? 0) + i * k;
      for (const [id, i] of p.sol.wire) this.sums.wire[id] = (this.sums.wire[id] ?? 0) + i * k;
    }
  }
  /** Runs the board for some milliseconds. */
  advance(ms: number) {
    const from = this.t, end = this.t + ms; this.sums = { amps: {}, wire: {} }; this.since = from; this.solve();
    while (!this.off && this.t < end) {
      if (this.wake <= this.t) this.wake = this.t + (this.run.next().value as number);
      this.t = Math.min(end, this.wake);
    }
    this.t = end; if (!this.off) this.flush();
    const avg = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v / ms]));
    const amps = this.off ? {} : avg(this.sums.amps), L: Live = { amps, wire: this.off ? {} : avg(this.sums.wire), motor: {}, angle: { ...this.live.angle }, ringing: false };
    for (const p of this.bench.parts) {
      const i = amps[p.id] ?? 0;
      if (p.kind === 'motor') L.motor[p.id] = i * 40;
      if (p.kind === 'buzzer' && i > 0.012) L.ringing = true;
      if (p.kind === 'servo' && !p.dead && i > 0.044) {
        const net = nets(this.bench), pin = Object.keys(this.command).find((d) => net(d) === net(`${p.id}.s`));
        if (pin) { const to = this.command[pin], at = L.angle[p.id] ?? 0, d = ms * 0.4; L.angle[p.id] = Math.abs(to - at) <= d ? to : at + Math.sign(to - at) * d; }
      }
      if (p.kind === 'led') { const lit = i > LIT; if (lit && !this.lit[p.id]) this.rises[p.id] = [...(this.rises[p.id] ?? []).slice(-5), end]; this.lit[p.id] = lit; }
    }
    // The order of the lights uses this very moment: an average would show two lights at every change.
    const name = this.bench.parts.filter((p) => p.kind === 'led' && this.now.reduce((n, x) => n + x.share * (x.sol.part.get(p.id) ?? 0), 0) > LIT).map((p) => p.id).join('+'), last = this.order.at(-1);
    if (name && last?.id !== name) this.order = [...this.order.slice(-11), { id: name, at: end }];
    this.live = L;
  }
  /** Brightness of a LED from 0 to 100. 100 is what a pin gives through 220 ohm; each colour drops its own voltage. */
  bright(id: string) { const c = this.part(id)?.color ?? 'red'; return Math.min(100, Math.round((((this.live.amps[id] ?? 0) * 260) / (SUPPLY - LED_V[c])) * 100)); }
  part(id: string) { return partOf(this.bench, id); }
}
export { ANALOG, DIGITAL };
