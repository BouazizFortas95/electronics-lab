import type { Action, Bench, Block, Cond, Prog, Val } from './types';
import { apply, emptyBench } from './bench';
import { reach, type Check, type Fact, type Goal } from './goals';

/* ---------- short names for writing programs ---------- */
export const num = (n: number): Val => ({ v: 'num', n }), raw = (pin: string): Val => ({ v: 'raw', pin }), pct = (pin: string): Val => ({ v: 'pct', pin }), deg = (pin: string): Val => ({ v: 'deg', pin });
export const set = (pin: string, on: boolean): Block => ({ b: 'set', pin, on }), on = (pin: string) => set(pin, true), off = (pin: string) => set(pin, false);
export const wait = (ms: number): Block => ({ b: 'wait', ms }), pwm = (pin: string, val: Val): Block => ({ b: 'pwm', pin, val }), turn = (pin: string, n: number): Block => ({ b: 'servo', pin, val: num(n) }), print = (val: Val): Block => ({ b: 'print', val });
export const when = (cond: Cond, then: Block[], other: Block[] = []): Block => ({ b: 'if', cond, then, else: other });
export const pin = (p: string, is: boolean): Cond => ({ c: 'pin', pin: p, is }), over = (a: Val, n: number): Cond => ({ c: 'cmp', a, op: '>', b: num(n) }), under = (a: Val, n: number): Cond => ({ c: 'cmp', a, op: '<', b: num(n) });
export const loop = (...l: Block[]): Prog => ({ start: [], loop: l });

export const lit = (of: string): Fact => ({ f: 'lit', of }), dark = (of: string): Fact => ({ f: 'dark', of }), bright = (of: string, min: number, max: number): Fact => ({ f: 'bright', of, min, max }), angle = (min: number, max: number): Fact => ({ f: 'angle', of: 'servo', min, max });
const SOUND: Fact = { f: 'sound' }, SILENT: Fact = { f: 'silent' };
export const PRESSED: Fact = { f: 'pressed' };
const check = (id: string, ...stages: Check['stages']): Check => ({ id, stages });

/* ---------- the tests a finished circuit has to pass ---------- */
export const BLINK: Fact = { f: 'blink', of: 'led', min: 850, max: 1200 }, CYCLE: Fact = { f: 'order', of: ['led:red', 'led:green', 'led:yellow'] };
export const CHECKS = {
  steady: check('steady', { ms: 700, want: [lit('led')] }),
  blink: check('blink', { ms: 4200, want: [BLINK] }),
  pressLit: check('pressLit', { set: { btn: true }, ms: 900, want: [lit('led')] }),
  pressBright: check('pressBright', { set: { btn: true }, ms: 900, want: [bright('led', 60, 100)] }),
  letGoDark: check('letGoDark', { set: { btn: false }, ms: 1800, want: [dark('led')] }),
  cycle: check('cycle', { ms: 20000, want: [CYCLE] }),
  dim: check('dim', { set: { knob: 10 }, ms: 800, want: [bright('led', 3, 20)] }, { set: { knob: 90 }, ms: 800, want: [bright('led', 75, 100)] }),
  prints: check('prints', { ms: 2500, want: [{ f: 'prints' }] }),
  dayDark: check('dayDark', { set: { light: 80 }, ms: 900, want: [dark('led')] }),
  nightLit: check('nightLit', { set: { light: 5 }, ms: 900, want: [lit('led')] }),
  night: check('night', { set: { light: 80 }, ms: 900, want: [dark('led')] }, { set: { light: 5 }, ms: 900, want: [lit('led')] }),
  coolQuiet: check('coolQuiet', { set: { temp: 22 }, ms: 900, want: [SILENT] }),
  hotLoud: check('hotLoud', { set: { temp: 40 }, ms: 900, want: [SOUND] }),
  heat: check('heat', { set: { temp: 22 }, ms: 900, want: [SILENT] }, { set: { temp: 40 }, ms: 900, want: [SOUND] }),
  opens: check('opens', { set: { btn: true }, ms: 1200, want: [angle(80, 100)] }),
  closes: check('closes', { set: { btn: false }, ms: 1500, want: [angle(0, 10)] }),
  barrier: check('barrier', { set: { btn: false }, ms: 1000, want: [angle(0, 10)] }, { set: { btn: true }, ms: 1200, want: [angle(80, 100)] }, { set: { btn: false }, ms: 1200, want: [angle(0, 10)] }),
  fanRuns: check('fanRuns', { ms: 1200, want: [{ f: 'spin', of: 'motor' }] }),
  /** Runs, stops, and runs again: a transistor without its diode does not survive this. */
  fanStops: check('fanStops', { ms: 1800, want: [{ f: 'spin', of: 'motor' }] }, { ms: 400, want: [] }, { ms: 1500, want: [{ f: 'still', of: 'motor' }] }, { ms: 500, want: [] }, { ms: 1300, want: [{ f: 'spin', of: 'motor' }] }),
  ring: check('ring', { set: { btn: true }, ms: 900, want: [SOUND, lit('led')] }),
  noRing: check('noRing', { set: { btn: false }, ms: 1800, want: [SILENT, dark('led')] }),
  knobDims: check('knobDims', { set: { light: 5, knob: 15 }, ms: 800, want: [bright('led', 2, 45)] }, { set: { light: 5, knob: 95 }, ms: 800, want: [bright('led', 70, 100)] }),
  coolGreen: check('coolGreen', { set: { temp: 20 }, ms: 900, want: [lit('led:green'), dark('led:red'), { f: 'still', of: 'motor' }] }),
  hotFan: check('hotFan', { set: { temp: 36 }, ms: 900, want: [lit('led:red'), dark('led:green'), { f: 'spin', of: 'motor' }] }),
  coolsDown: check('coolsDown', { set: { temp: 36 }, ms: 900, want: [{ f: 'spin', of: 'motor' }] }, { set: { temp: 20 }, ms: 900, want: [{ f: 'still', of: 'motor' }] }),
};

/* ---------- missions ---------- */
export interface Mission { id: string; par: number; start: () => Bench; steps: Goal[] }
export const doing = (b: Bench, acts: Action[]) => acts.reduce((x, a) => { const r = apply(x, a); if (!r.ok) throw new Error(`${JSON.stringify(a)}: ${r.code}`); return r.bench; }, b);
export const part = (id: string, o: { ohms?: number; color?: 'red' | 'yellow' | 'green' | 'blue' } = {}): Goal => ({ g: 'part', id, kind: id.replace(/\d+$/, '') as never, ...o });
export const join = (a: string, b: string): Goal => ({ g: 'join', a, b }), between = (id: string, a: string, b: string): Goal => ({ g: 'between', id, a, b }), see = (...facts: Fact[]): Goal => ({ g: 'see', facts }), prog = (p: Prog, c: Check): Goal => ({ g: 'prog', prog: p, check: c });
export const POWER = [join('5V', '+'), join('GND', '-')], LED3 = [part('led1'), part('res1', { ohms: 220 }), between('res1', 'D3', 'led1.a'), join('led1.k', '-')];
export const with_ = (...g: Goal[]) => () => reach(emptyBench(), g);

export const MISSIONS: Mission[] = [
  { id: 'light', par: 90, start: emptyBench, steps: [part('led1', { color: 'red' }), part('res1', { ohms: 220 }), between('res1', '5V', 'led1.a'), join('led1.k', 'GND'), see(lit('led1'))] },
  { id: 'button', par: 110, start: with_(part('led1'), part('res1', { ohms: 220 }), join('res1.2', 'led1.a')), steps: [...POWER, part('btn1'), between('btn1', '+', 'res1.1'), join('led1.k', '-'), see(PRESSED, lit('led1'))] },
  { id: 'blink', par: 150, start: with_(part('led1', { color: 'green' }), part('res1', { ohms: 220 })), steps: [between('res1', 'D3', 'led1.a'), join('led1.k', 'GND'), prog(loop(on('D3')), CHECKS.steady), see(lit('led1')), prog(loop(on('D3'), wait(500), off('D3'), wait(500)), CHECKS.blink), see(BLINK)] },
  { id: 'input', par: 180, start: with_(...POWER, ...LED3, part('btn1')), steps: [between('btn1', '+', 'D2'), prog(loop(when(pin('D2', true), [on('D3')], [off('D3')])), CHECKS.pressLit), see({ f: 'floats', pin: 'D2' }), part('res2', { ohms: 10000 }), between('res2', 'D2', '-'), see(PRESSED, lit('led1'))] },
  { id: 'traffic', par: 240, start: with_(join('GND', '-'), part('led1', { color: 'red' }), part('led2', { color: 'yellow' }), part('led3', { color: 'green' }), part('res1', { ohms: 220 }), part('res2', { ohms: 220 }), part('res3', { ohms: 220 }), ...[1, 2, 3].flatMap((n) => [join(`res${n}.2`, `led${n}.a`), join(`led${n}.k`, '-')])),
    steps: [join('D4', 'res1.1'), join('D5', 'res2.1'), join('D6', 'res3.1'), prog(loop(on('D4'), wait(2000), off('D4'), on('D6'), wait(2000), off('D6'), on('D5'), wait(700), off('D5')), CHECKS.cycle), see(CYCLE)] },
  { id: 'dimmer', par: 180, start: with_(...POWER, ...LED3), steps: [part('knob1'), join('knob1.1', '+'), join('knob1.2', '-'), join('knob1.w', 'A0'), prog(loop(pwm('D3', pct('A0'))), CHECKS.dim), see({ f: 'knobUnder', n: 20 }, bright('led1', 1, 25)), see({ f: 'knobOver', n: 80 }, bright('led1', 70, 100))] },
  { id: 'night', par: 240, start: with_(...POWER, ...LED3), steps: [part('ldr1'), part('res2', { ohms: 10000 }), between('ldr1', '+', 'A0'), between('res2', 'A0', '-'), prog(loop(print(raw('A0')), wait(300)), CHECKS.prints), see({ f: 'darker', n: 20 }, { f: 'prints' }), prog(loop(when(under(raw('A0'), 400), [on('D3')], [off('D3')])), CHECKS.night), see({ f: 'darker', n: 20 }, lit('led1'))] },
  { id: 'heat', par: 240, start: with_(...POWER), steps: [part('temp1'), join('temp1.v', '+'), join('temp1.g', '-'), join('temp1.out', 'A1'), part('buzzer1'), join('buzzer1.p', 'D8'), join('buzzer1.n', '-'), prog(loop(when(over(deg('A1'), 30), [on('D8')], [off('D8')])), CHECKS.heat), see({ f: 'hotter', n: 30 }, SOUND)] },
  { id: 'barrier', par: 240, start: with_(...POWER, part('btn1')), steps: [part('servo1'), join('servo1.v', '+'), join('servo1.g', '-'), join('servo1.s', 'D9'), between('btn1', 'D2', '-'), prog({ start: [{ b: 'pullup', pin: 'D2' }], loop: [when(pin('D2', false), [turn('D9', 90)], [turn('D9', 0)])] }, CHECKS.barrier), see(PRESSED, angle(80, 100))] },
  { id: 'fan', par: 300, start: with_(...POWER), steps: [part('motor1'), part('npn1'), join('motor1.1', '+'), join('motor1.2', 'npn1.c'), join('npn1.e', '-'), part('res1', { ohms: 1000 }), between('res1', 'D5', 'npn1.b'), part('diode1'), join('diode1.k', '+'), join('diode1.a', 'npn1.c'), prog(loop(on('D5'), wait(2000), off('D5'), wait(2000)), CHECKS.fanStops), see({ f: 'spin', of: 'motor1' })] },
];
const finished = new Map<string, Bench>();
/** A mission as it looks when everything is right. */
export const done = (id: string) => { const m = MISSIONS.find((x) => x.id === id)!; if (!finished.has(id)) finished.set(id, reach(m.start(), m.steps)); return finished.get(id)!; };
const wireOf = (b: Bench, x: string, y: string) => b.wires.find((w) => (w.a === x && w.b === y) || (w.a === y && w.b === x))!.id;

/* ---------- repairs ---------- */
export interface Fault { id: string; stars: 1 | 2 | 3; par: number; make: () => Bench; checks: Check[]; /** One way to repair it, used by the tests. */ cure: (b: Bench) => Action[] }
const C = CHECKS;
const heat = (v: Val, p = 'D8') => loop(when(over(v, 30), [on(p)], [off(p)])), light = (op: '<' | '>') => loop(when({ c: 'cmp', a: raw('A0'), op, b: num(400) }, [on('D3')], [off('D3')]));
export const lights = (yellow: number) => loop(on('D4'), wait(2000), off('D4'), on('D6'), wait(2000), off('D6'), on('D5'), ...(yellow ? [wait(yellow)] : []), off('D5'));
export const FAULTS: Fault[] = [
  { id: 'never', stars: 1, par: 90, checks: [C.blink], make: () => doing(done('blink'), [{ t: 'flip', id: 'led1' }]), cure: () => [{ t: 'flip', id: 'led1' }] },
  { id: 'weak', stars: 1, par: 90, checks: [C.pressBright, C.letGoDark], make: () => doing(done('button'), [{ t: 'value', id: 'res1', ohms: 10000 }]), cure: () => [{ t: 'value', id: 'res1', ohms: 220 }] },
  { id: 'stuck', stars: 1, par: 90, checks: [C.opens, C.closes], make: () => { const b = done('barrier'); return doing(b, [{ t: 'unwire', id: wireOf(b, '5V', '+') }]); }, cure: () => [{ t: 'wire', a: '5V', b: '+' }] },
  { id: 'ghost', stars: 2, par: 150, checks: [C.pressLit, C.letGoDark], make: () => doing(done('input'), [{ t: 'remove', id: 'res2' }]), cure: () => [{ t: 'place', kind: 'res', ohms: 10000 }, { t: 'wire', a: 'res2.1', b: 'btn1.2' }, { t: 'wire', a: 'res2.2', b: '-' }] },
  { id: 'quiet', stars: 2, par: 150, checks: [C.coolQuiet, C.hotLoud], make: () => doing(done('heat'), [{ t: 'prog', prog: heat(deg('A1'), 'D7') }]), cure: () => [{ t: 'prog', prog: heat(deg('A1')) }] },
  { id: 'yellow', stars: 2, par: 150, checks: [C.cycle], make: () => doing(done('traffic'), [{ t: 'prog', prog: lights(0) }]), cure: () => [{ t: 'prog', prog: lights(800) }] },
  { id: 'daylight', stars: 2, par: 150, checks: [C.dayDark, C.nightLit], make: () => doing(done('night'), [{ t: 'prog', prog: light('>') }]), cure: () => [{ t: 'prog', prog: light('<') }] },
  { id: 'trips', stars: 2, par: 150, checks: [C.dim], make: () => doing(done('dimmer'), [{ t: 'wire', a: '-', b: '+', color: 'blue' }]), cure: (b) => [{ t: 'unwire', id: wireOf(b, '-', '+') }] },
  { id: 'always', stars: 3, par: 210, checks: [C.coolQuiet, C.hotLoud], make: () => doing(done('heat'), [{ t: 'prog', prog: heat(raw('A1')) }]), cure: () => [{ t: 'prog', prog: heat(deg('A1')) }] },
  { id: 'once', stars: 3, par: 240, checks: [C.fanRuns, C.fanStops], make: () => { const b = doing(done('fan'), [{ t: 'remove', id: 'diode1' }]); return { ...b, parts: b.parts.map((p) => (p.kind === 'npn' ? { ...p, dead: true } : p)) }; },
    cure: () => [{ t: 'replace', id: 'npn1' }, { t: 'place', kind: 'diode' }, { t: 'wire', a: 'diode1.k', b: '+' }, { t: 'wire', a: 'diode1.a', b: 'npn1.c' }] },
];

/* ---------- exam ---------- */
export interface Brief { id: string; par: number; checks: Check[]; /** A model answer, used by the tests. */ answer: Goal[] }
const flash = (n: number, d: string, color: 'red' | 'green' | 'blue'): Goal[] => [part(`led${n}`, { color }), part(`res${n}`, { ohms: 220 }), between(`res${n}`, d, `led${n}.a`), join(`led${n}.k`, '-')];
export const BRIEFS: Brief[] = [
  { id: 'bell', par: 300, checks: [C.ring, C.noRing], answer: [...POWER, ...flash(1, 'D3', 'red'), part('buzzer1'), join('buzzer1.p', 'D8'), join('buzzer1.n', '-'), part('btn1'), between('btn1', 'D2', '-'), prog({ start: [{ b: 'pullup', pin: 'D2' }], loop: [when(pin('D2', false), [on('D3'), on('D8')], [off('D3'), off('D8')])] }, C.ring)] },
  { id: 'bedside', par: 480, checks: [C.dayDark, C.nightLit, C.knobDims], answer: [...POWER, ...flash(1, 'D3', 'blue'), part('ldr1'), part('res2', { ohms: 10000 }), between('ldr1', '+', 'A0'), between('res2', 'A0', '-'), part('knob1'), join('knob1.1', '+'), join('knob1.2', '-'), join('knob1.w', 'A1'), prog(loop(when(under(raw('A0'), 400), [pwm('D3', pct('A1'))], [off('D3')])), C.night)] },
  { id: 'greenhouse', par: 720, checks: [C.coolGreen, C.hotFan, C.coolsDown], answer: [...POWER, ...flash(1, 'D3', 'green'), ...flash(2, 'D4', 'red'), part('temp1'), join('temp1.v', '+'), join('temp1.g', '-'), join('temp1.out', 'A0'), part('motor1'), part('npn1'), part('res3', { ohms: 1000 }), part('diode1'), join('motor1.1', '+'), join('motor1.2', 'npn1.c'), join('npn1.e', '-'), between('res3', 'D5', 'npn1.b'), join('diode1.k', '+'), join('diode1.a', 'npn1.c'),
    prog(loop(when(over(deg('A0'), 30), [on('D5'), on('D4'), off('D3')], [off('D5'), off('D4'), on('D3')])), C.hotFan)] },
];
/** The bench of the main menu and of a new free lab. */
export const showcase = () => done('traffic');
