import { describe, expect, it } from 'vitest';
import type { Action, Bench, Env } from '../src/engine/types';
import { apply, emptyBench, freshEnv, nets, room, wiresAt } from '../src/engine/bench';
import { floating, solve } from '../src/engine/solve';
import { Sim } from '../src/engine/sim';
import { focus, advance, met, patch, play, reach, solveStep, envFor, holds } from '../src/engine/goals';
import { BRIEFS, CHECKS, done, FAULTS, MISSIONS, num, off, on, pct, pin, print, pwm, set, showcase, wait, when } from '../src/engine/content';
import { insert, move, removeAt, sketch, update } from '../src/engine/blocks';
import { examScore, stars } from '../src/engine/score';

const make = (acts: Action[], b: Bench = emptyBench()) => acts.reduce((x, a) => { const r = apply(x, a); expect(r.ok, `${JSON.stringify(a)} ${r.code}`).toBe(true); return r.bench; }, b);
const w = (a: string, b: string): Action => ({ t: 'wire', a, b });
const run = (b: Bench, ms = 200, env: Partial<Env> = {}) => { const s = new Sim(b, { ...freshEnv(), ...env }); for (let i = 0; i < ms; i += 10) s.advance(10); return s; };
const lamp = (ohms: number | null, from = '5V') => make([{ t: 'place', kind: 'led' }, ...(ohms ? [{ t: 'place', kind: 'res', ohms } as Action, w(from, 'res1.1'), w('res1.2', 'led1.a')] : [w(from, 'led1.a')]), w('led1.k', 'GND')]);
const prog = (loop: Bench['prog']['loop'], start: Bench['prog']['start'] = []): Action => ({ t: 'prog', prog: { start, loop } });

describe('circuit solver', () => {
  it('matches Ohm\'s law for a voltage divider', () => {
    const b = make([{ t: 'place', kind: 'res', ohms: 1000 }, { t: 'place', kind: 'res', ohms: 1000 }, w('5V', 'res1.1'), w('res1.2', 'res2.1'), w('res2.2', 'GND')]);
    const s = solve(b, freshEnv(), () => null); expect(s.v.get('res1.2')).toBeCloseTo(2.5, 2); expect(s.part.get('res1')! * 1000).toBeCloseTo(2.5, 2);
  });
  it('gives a red LED with 220 ohm about 14 mA', () => { const s = run(lamp(220)); expect(s.live.amps.led1 * 1000).toBeGreaterThan(13); expect(s.live.amps.led1 * 1000).toBeLessThan(14.5); });
  it('sends the same current through every part of a loop', () => { const s = run(lamp(220)); const i = s.live.amps; expect(i.res1).toBeCloseTo(i.led1, 5); expect(Math.abs(s.live.wire.w3)).toBeCloseTo(i.led1, 5); });
  it('lets no current through a reversed LED', () => { const s = run(make([{ t: 'flip', id: 'led1' }], lamp(220))); expect(Math.abs(s.live.amps.led1 ?? 0)).toBeLessThan(1e-6); expect(s.events).toEqual([]); });
  it('burns a LED without a resistor', () => { const s = run(lamp(null)); expect(s.events[0]).toMatchObject({ e: 'burn', id: 'led1', why: 'amps' }); expect(s.part('led1')!.dead).toBe(true); expect(s.off).toBe(false); });
  it('switches off on a short circuit', () => { const s = run(make([w('5V', 'GND')])); expect(s.events).toMatchObject([{ e: 'trip', why: 'short' }]); expect(s.off).toBe(true); });
  it('refuses to run a motor from a pin', () => { const s = run(make([{ t: 'place', kind: 'motor' }, w('D5', 'motor1.1'), w('motor1.2', 'GND'), prog([on('D5')])])); expect(s.events).toMatchObject([{ e: 'trip', why: 'pin', pin: 'D5' }]); });
  it('stops when two pins push against each other', () => { const s = run(make([w('D5', 'D6'), prog([on('D5'), off('D6')])])); expect(s.events[0]).toMatchObject({ e: 'trip', why: 'pin' }); });
  it('splits current between branches', () => {
    const b = make([{ t: 'place', kind: 'res', ohms: 1000 }, { t: 'place', kind: 'res', ohms: 10000 }, w('5V', '+'), w('GND', '-'), w('+', 'res1.1'), w('+', 'res2.1'), w('res1.2', '-'), w('res2.2', '-')]);
    const s = run(b).live; expect(s.amps.res1 * 1000).toBeCloseTo(5, 1); expect(s.amps.res2 * 1000).toBeCloseTo(0.5, 2); expect(Math.abs(s.wire.w1)).toBeCloseTo(s.amps.res1 + s.amps.res2, 5);
  });
  it('finds inputs that nothing holds', () => {
    const base = make([{ t: 'place', kind: 'btn' }, w('5V', 'btn1.1'), w('btn1.2', 'D2')]), f = (b: Bench, e: Env, m: 'in' | 'pullup' = 'in') => floating(b, e, { D2: { m } }, ['D2']).has('D2');
    expect(f(base, freshEnv())).toBe(true); expect(f(base, { ...freshEnv(), btn: { btn1: true } })).toBe(false); expect(f(base, freshEnv(), 'pullup')).toBe(false);
    expect(f(make([{ t: 'place', kind: 'res', ohms: 10000 }, w('res1.1', 'btn1.2'), w('res1.2', 'GND')], base), freshEnv())).toBe(false); expect(f(emptyBench(), freshEnv())).toBe(true);
  });
});
describe('parts', () => {
  it('knob, light sensor and temperature sensor give the right readings', () => {
    const k = done('dimmer'); expect(run(k, 50, { knob: { knob1: 0 } }).analog('A0')).toBeLessThan(5); expect(run(k, 50, { knob: { knob1: 100 } }).analog('A0')).toBeGreaterThan(1015); expect(run(k, 50, { knob: { knob1: 50 } }).analog('A0')).toBeCloseTo(511, -1);
    const n = done('night'); expect(run(n, 50, { light: 90 }).analog('A0')).toBeGreaterThan(850); expect(run(n, 50, { light: 5 }).analog('A0')).toBeLessThan(200);
    const h = done('heat'); for (const temp of [-5, 0, 22, 45]) expect(run(h, 50, { temp }).val({ v: 'deg', pin: 'A1' })).toBeGreaterThan(temp - 1.5), expect(run(h, 50, { temp }).val({ v: 'deg', pin: 'A1' })).toBeLessThan(temp + 1.5);
  });
  it('a temperature sensor or servo the wrong way round is destroyed', () => {
    expect(run(make([{ t: 'flip', id: 'temp1' }], done('heat'))).events[0]).toMatchObject({ e: 'burn', id: 'temp1', why: 'reversed' });
    expect(run(make([{ t: 'place', kind: 'servo' }, w('5V', 'servo1.g'), w('GND', 'servo1.v')])).events[0]).toMatchObject({ e: 'burn', id: 'servo1' });
  });
  it('a buzzer needs the right polarity', () => { expect(run(make([{ t: 'place', kind: 'buzzer' }, w('5V', 'buzzer1.p'), w('GND', 'buzzer1.n')])).live.ringing).toBe(true); expect(run(make([{ t: 'place', kind: 'buzzer' }, w('5V', 'buzzer1.n'), w('GND', 'buzzer1.p')])).live.ringing).toBe(false); });
  it('the transistor switches the motor and a weak base current slows it', () => {
    const on_ = make([prog([on('D5')])], done('fan')); expect(run(on_).live.motor.motor1).toBeGreaterThan(4.5); expect(run(make([prog([off('D5')])], on_)).live.motor.motor1).toBeLessThan(0.01);
    const v = run(make([{ t: 'value', id: 'res1', ohms: 10000 }], on_)).live.motor.motor1; expect(v).toBeGreaterThan(1); expect(v).toBeLessThan(3.5);
    expect(run(make([{ t: 'flip', id: 'npn1' }], on_)).live.motor.motor1).toBeLessThan(1);
  });
  it('without its diode the motor kills the transistor when it stops, also with fast switching', () => {
    const b = make([{ t: 'remove', id: 'diode1' }], done('fan')); expect(run(b, 1500).events).toEqual([]); expect(run(b, 2500).events).toMatchObject([{ e: 'burn', id: 'npn1', why: 'kick' }]);
    expect(run(make([prog([pwm('D5', num(50))])], b)).events).toMatchObject([{ why: 'kick' }]); expect(run(make([prog([pwm('D5', num(50))])], done('fan')), 1000).events).toEqual([]);
  });
  it('a diode the wrong way round is a short circuit through the transistor', () => { expect(run(make([{ t: 'flip', id: 'diode1' }], done('fan')), 100).events[0]).toMatchObject({ e: 'trip', why: 'short' }); });
  it('the servo follows its pin and needs power', () => {
    const s = run(make([prog([{ b: 'servo', pin: 'D9', val: num(120) }])], done('barrier')), 600); expect(s.live.angle.servo1).toBe(120);
    const b = done('barrier'), dead = run(make([{ t: 'unwire', id: wiresAt(b, '5V')[0].id }, prog([{ b: 'servo', pin: 'D9', val: num(120) }])], b), 600); expect(dead.live.angle.servo1).toBe(0);
  });
});
describe('programs', () => {
  const led = make([{ t: 'place', kind: 'led' }, { t: 'place', kind: 'res' }, w('D3', 'res1.1'), w('res1.2', 'led1.a'), w('led1.k', 'GND')]), go = (p: Action, ms = 200) => run(make([p], led), ms);
  it('PWM sets the average brightness', () => { for (const n of [0, 25, 50, 100]) expect(Math.abs(go(prog([pwm('D3', num(n))])).bright('led1') - n)).toBeLessThanOrEqual(4); });
  it('fast switching in software dims too', () => { const s = go(prog([on('D3'), wait(1), off('D3'), wait(3)]), 400); expect(s.bright('led1')).toBeGreaterThan(20); expect(s.bright('led1')).toBeLessThan(35); });
  it('runs start once, repeats, counts and prints', () => { const s = go(prog([{ b: 'repeat', n: 3, do: [{ b: 'x', op: 'add', val: num(2) }] }, print({ v: 'x' }), wait(50)], [{ b: 'x', op: 'set', val: num(10) }]), 120); expect(s.lines.map((l) => l.text)).toEqual(['16', '22', '28']); });
  it('survives an empty loop and deep repeats', () => { const deep = (n: number): Bench['prog']['loop'] => (n ? [{ b: 'repeat', n: 100, do: deep(n - 1) }] : [set('D3', true)]); const t = performance.now(); go(prog([]), 1000); go(prog(deep(4)), 1000); expect(performance.now() - t).toBeLessThan(3000); });
  it('reads LOW with the built-in pull-up while the button joins the pin to ground', () => { const b = done('barrier'); expect(run(b, 50).digital('D2')).toBe(true); expect(run(b, 50, { btn: { btn1: true } }).digital('D2')).toBe(false); });
  it('edits by path without touching the old program', () => {
    const p = done('input').prog, was = JSON.stringify(p); let q = insert(p, ['loop', 0, 'then'], 1, wait(5)); expect(q.loop[0]).toMatchObject({ then: [{ b: 'set' }, { b: 'wait' }] });
    q = move(q, ['loop', 0, 'then', 1], -1); expect(q.loop[0]).toMatchObject({ then: [{ b: 'wait' }, { b: 'set' }] }); q = removeAt(q, ['loop', 0, 'then', 0]); expect(q).toEqual(p); expect(update(p, ['loop', 0], wait(1)).loop).toEqual([wait(1)]); expect(move(p, ['loop', 0], -1)).toBe(p); expect(JSON.stringify(p)).toBe(was);
  });
  it('writes an Arduino sketch', () => {
    const s = sketch(done('barrier').prog); expect(s).toContain('#include <Servo.h>'); expect(s).toContain('pinMode(2, INPUT_PULLUP);'); expect(s).toContain('if (digitalRead(2) == LOW) {\n    servo9.write(constrain(90, 0, 180));\n  } else {'); expect(s).not.toContain('pinMode(2, INPUT);');
    expect(sketch({ start: [], loop: [pwm('D3', pct('A0')), when(pin('D2', true), [print(num(1))])] })).toMatch(/pinMode\(3, OUTPUT\);\n {2}pinMode\(2, INPUT\);\n {2}Serial\.begin\(9600\);/);
  });
});
describe('bench', () => {
  it('refuses what does not fit', () => {
    const b = make([{ t: 'place', kind: 'led' }, w('5V', 'led1.a')]), no = (a: Action) => { const r = apply(b, a); expect(r.ok).toBe(false); expect(r.bench).toBe(b); return r.code; };
    expect(no(w('5V', '+'))).toBe('pinUsed'); expect(no(w('led1.a', '5V'))).toBe('already'); expect(no(w('+', '+'))).toBe('sameHole'); expect(no(w('+', 'res9.1'))).toBe('gone'); expect(no({ t: 'place', kind: 'res', slot: 0 })).toBe('slotUsed');
    const m = make([{ t: 'place', kind: 'motor' }], b); expect(apply(m, { t: 'place', kind: 'motor' }).code).toBe('oneOnly'); let f = b; for (let i = 1; i < 12; i++) f = make([{ t: 'place', kind: 'res' }], f); expect(apply(f, { t: 'place', kind: 'res' }).code).toBe('full');
  });
  it('turning a part round keeps the wires in their holes', () => { const b = make([{ t: 'flip', id: 'led1' }], lamp(220)); expect(nets(b)('led1.a')).toBe(nets(b)('GND')); expect(b.wires.length).toBe(3); expect(make([{ t: 'flip', id: 'led1' }], b).wires).toEqual(lamp(220).wires); });
  it('colours wires by what they carry', () => { const b = make([w('5V', '+'), w('GND', '-'), w('D3', 'D4')]); expect(b.wires.map((x) => x.color)).toEqual(['red', 'black', 'yellow']); });
  it('removing a part takes its wires out', () => { expect(make([{ t: 'remove', id: 'res1' }], lamp(220)).wires.length).toBe(1); });
});
describe('missions', () => {
  it.each(MISSIONS.map((m) => [m.id, m] as const))('%s can be played with "Show me" from start to end', (_, m) => {
    const start = m.start(); let b = start, step = advance(b, m.steps, 0, false), guard = 0; const visited: number[] = []; expect(step, 'the first step must not be done already').toBe(0);
    while (step < m.steps.length && guard++ < 40) {
      visited.push(step); const g = m.steps[step]; let seen = false;
      if (g.g === 'see') { expect(solveStep(b, m.steps, step, start)).toEqual([]); const s = new Sim(b, patch(b, freshEnv(), envFor(g.facts))); for (let i = 0; i < 900 && !seen; i++) { s.advance(16); seen = g.facts.every((f) => holds(s, f)); } expect(seen, `step ${step}`).toBe(true); expect(s.events).toEqual([]); }
      else b = make(solveStep(b, m.steps, step, start), b);
      const next = advance(b, m.steps, step, seen); expect(next, `step ${step} leads on`).toBeGreaterThan(step); step = next;
    }
    expect(step).toBe(m.steps.length); expect(visited).toEqual([...new Set(visited)].sort((x, y) => x - y));
    for (const x of b.wires) for (const t of [x.a, x.b]) expect(wiresAt(b, t).length).toBeLessThanOrEqual(room(t));
  });
  it('"Show me" clears wrong wires first', () => {
    const m = MISSIONS[0], b = make([{ t: 'place', kind: 'led' }, { t: 'place', kind: 'res' }, w('5V', 'res1.1'), w('res1.1', 'led1.k'), w('GND', 'res1.2')]); let x = b, step = advance(x, m.steps, 0, false);
    for (let i = 0; i < 8 && m.steps[step].g !== 'see'; i++) { x = make(solveStep(x, m.steps, step, emptyBench()), x); step = advance(x, m.steps, step, false); }
    expect(m.steps[step].g).toBe('see'); expect(run(x).live.amps.led1).toBeGreaterThan(0.01);
  });
  it('a program written ahead of the lesson counts for the simpler ones before it', () => {
    for (const [id, at, to] of [['blink', 2, 5], ['blink', 3, 5], ['night', 4, 7], ['night', 5, 7]] as const) { const m = MISSIONS.find((x) => x.id === id)!; expect(advance(done(id), m.steps, at, false), `${id} from ${at}`).toBe(to); }
  });
  it('marks only the places that still help', () => {
    const g = MISSIONS[0].steps[2], b = make([{ t: 'place', kind: 'led' }, { t: 'place', kind: 'res' }]), f = (x: Bench, from?: string) => focus(x, g, from).sort();
    expect(f(b)).toEqual(['5V', 'led1.a', 'res1.1', 'res1.2']); expect(f(b, '5V')).toEqual(['5V', 'res1.1', 'res1.2']); expect(f(b, 'res1.2')).toEqual(['5V', 'led1.a', 'res1.2']);
    const half = make([w('5V', 'res1.1')], b); expect(f(half)).toEqual(['led1.a', 'res1.2']); expect(f(half, 'led1.a')).toEqual(['led1.a', 'res1.2']);
    // Started on the rail that carries 5 V: the same as starting at 5V.
    expect(f(make([w('5V', '+')], b), '+')).toEqual(['+', 'res1.1', 'res1.2']);
  });
  it('undoing a wire brings its step back', () => { const m = MISSIONS[0], b = done('light'); expect(advance(b, m.steps, 4, false)).toBe(4); expect(advance(make([{ t: 'unwire', id: wiresAt(b, 'GND')[0].id }], b), m.steps, 4, false)).toBe(3); });
});
describe('repairs and exam', () => {
  it.each(FAULTS.map((f) => [f.id, f] as const))('%s is really broken and can be repaired', (_, f) => { const b = f.make(); expect(f.checks.every((c) => play(b, c).ok)).toBe(false); const fixed = make(f.cure(b), b); for (const c of f.checks) expect(play(fixed, c), c.id).toMatchObject({ ok: true, events: [] }); });
  it('replacing the transistor alone does not repair the fan', () => { const f = FAULTS.find((x) => x.id === 'once')!, b = make([{ t: 'replace', id: 'npn1' }], f.make()); expect(play(b, CHECKS.fanStops).events).toMatchObject([{ why: 'kick' }]); });
  it.each(BRIEFS.map((b) => [b.id, b] as const))('exam %s: empty bench scores 0, model answer 100', (_, x) => {
    expect(examScore(emptyBench(), x, 0, 0, 10).total).toBe(0); const b = reach(emptyBench(), x.answer); expect(examScore(b, x, 0, 0, x.par).total).toBe(100); expect(examScore(b, x, 3, 1, x.par * 3).total).toBeLessThan(100);
  });
  it('rates runs from 1 to 3', () => { const r = { mistakes: 0, burnt: 0, hints: 0, seconds: 10, par: 60 }; expect(stars(r)).toBe(3); expect([1, 2, 3]).toContain(stars({ ...r, mistakes: 50, burnt: 9, hints: 9, seconds: 9999 })); });
  it('the showcase runs without damage', () => { const s = run(showcase(), 6000); expect(s.events).toEqual([]); expect(met(showcase(), { g: 'prog', prog: showcase().prog, check: CHECKS.cycle })).toBe(true); });
});
