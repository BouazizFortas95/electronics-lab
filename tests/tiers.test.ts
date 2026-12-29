import { describe, expect, it, vi } from 'vitest';
import en from '../src/i18n/en';
import ar from '../src/i18n/ar';
import { goalText, stepText } from '../src/i18n';
import { BRIEFS, done, FAULTS, loop, MISSIONS, on, showcase } from '../src/engine/content';
import { apply, freshEnv, KINDS, partOf, wiresAt } from '../src/engine/bench';
import { advance, envFor, holds, met, patch, solveStep, type EnvPatch } from '../src/engine/goals';
import { allows, finishedTiers, isGuided, kindsFor, newKinds, offers, openingCards, PATHS, QUESTIONS, rulesFor, rung, RUNGS, settingsFor, TIER_CARDS, TIER_PLAY, tierPassed, TIERS, type GuidedTier, type Setting, type Tier } from '../src/engine/tiers';
import { Sim } from '../src/engine/sim';
import { upgradeSave } from '../src/store/save';
import type { Action, Bench, Block, Val } from '../src/engine/types';

const GUIDED = TIERS.filter(isGuided);
const change = (b: Bench, ...list: Action[]) => list.reduce((x, a) => { const r = apply(x, a); if (!r.ok) throw new Error(`${JSON.stringify(a)}: ${r.code}`); return r.bench; }, b);
/** Runs a bench for a while and returns the board as it is then. */
const watch = (b: Bench, set: EnvPatch, ms = 1500) => { const sim = new Sim(b, patch(b, freshEnv(), set)); for (let t = 0; t < ms; t += 16) sim.advance(16); return sim; };
const amps = (b: Bench, id: string, set: EnvPatch = {}) => Math.abs(watch(b, set).live.amps[id] ?? 0);
/** Plays a tier with the same functions as the game, and calls `each` before every step. */
function play(t: GuidedTier, each: (b: Bench, step: number, todo: Action[]) => void = () => {}) {
  const { start, steps } = PATHS[t], first = start(); let b = first, step = 0;
  while (step < steps.length) {
    const g = steps[step], at = `tier ${t}, step ${step} (${g.g})`, todo = solveStep(b, steps, step, first);
    expect(met(b, g), `${at} is already done`).toBe(false); each(b, step, todo);
    if (g.g === 'find') expect(b.parts.some((p) => p.kind === g.kind), at).toBe(true);
    else if (g.g === 'see') { const sim = new Sim(b, patch(b, freshEnv(), envFor(g.facts))); let ms = 0; while (ms < 12000 && !g.facts.every((f) => holds(sim, f))) { sim.advance(16); ms += 16; } expect(ms, `${at} never happens`).toBeLessThan(12000); expect(sim.events, at).toEqual([]); }
    else b = change(b, ...todo);
    const next = advance(b, steps, step, g.g === 'see' || g.g === 'find' || g.g === 'ask');
    expect(next, at).toBe(step + 1); step = next;
  }
  return b;
}
const ends = Object.fromEntries(GUIDED.map((t) => [t, play(t)])) as Record<GuidedTier, Bench>;
/** Everything of the block editor that a program uses. */
const settingOf = (l: Block[]): Setting[] => l.flatMap((b): Setting[] => {
  const val = (v: Val): Setting[] => (v.v === 'num' ? [] : [v.v === 'x' ? 'x' : v.v]);
  switch (b.b) {
    case 'set': case 'wait': return ['program'];
    case 'if': return ['if', ...(b.cond.c === 'cmp' ? [...val(b.cond.a), ...val(b.cond.b)] : []), ...settingOf(b.then), ...settingOf(b.else ?? [])];
    case 'repeat': return ['repeat', ...settingOf(b.do)];
    case 'print': case 'pwm': case 'servo': case 'x': return [b.b, ...val(b.val)];
    default: return [b.b];
  }
});

describe('what a tier shows', () => {
  it('grows from tier to tier and never takes anything away', () => {
    for (const t of TIERS.slice(1)) { expect(kindsFor(t)).toEqual(expect.arrayContaining(kindsFor((t - 1) as Tier))); expect(settingsFor(t)).toEqual(expect.arrayContaining(settingsFor((t - 1) as Tier))); }
    expect(kindsFor(0)).toEqual([]); expect(settingsFor(0)).toEqual([]); expect(kindsFor(5)).toEqual(KINDS); expect(newKinds(1)).toEqual([]);
  });
  it('is enough for every step of the tier', () => {
    for (const t of GUIDED) {
      const r = rulesFor(t);
      play(t, (_, i, todo) => { for (const a of todo) { expect(allows(r, a.t === 'prog' ? 'program' : 'build'), `tier ${t}, step ${i}`).toBe(true); if (a.t === 'place') expect(offers(r, a.kind), a.kind).toBe(true); } });
      for (const g of PATHS[t].steps) if (g.g === 'prog') { expect(g.prog.start).toEqual([]); for (const k of settingOf(g.prog.loop)) expect(allows(r, k), `tier ${t}: ${k}`).toBe(true); }
    }
    // The meter finds wiring faults, and the program of every clinic job can be corrected with the blocks on offer.
    for (const p of TIER_PLAY[4]) { const b = FAULTS.find((f) => f.id === p.ref)!.make(); for (const k of settingOf(b.prog.loop)) expect(allows(rulesFor(4), k), p.ref).toBe(true); }
  });
  it('leaves the original game alone', () => {
    const r = rulesFor(null); expect(r).toEqual({ tier: null, strict: false, scoring: true, guide: false });
    for (const k of KINDS) expect(offers(r, k)).toBe(true); for (const k of settingsFor(5)) expect(allows(r, k)).toBe(true);
    for (const k of KINDS) expect(offers(rulesFor(5), k)).toBe(true);
    expect(rulesFor(4)).toMatchObject({ strict: true, scoring: true, guide: true }); expect(rulesFor(1)).toMatchObject({ strict: true, scoring: false });
  });
  it('has something to play and leaves no repair and no exam out', () => {
    const jobs = TIERS.flatMap((t) => TIER_PLAY[t].filter((p) => p.mode !== 'tier').map((p) => `${p.mode}:${p.ref}`));
    expect(new Set(jobs).size).toBe(jobs.length);
    for (const j of jobs) { const [m, id] = j.split(':'); expect((m === 'mission' ? MISSIONS : m === 'fault' ? FAULTS : BRIEFS).some((x) => x.id === id), j).toBe(true); }
    for (const f of FAULTS) expect(jobs).toContain(`fault:${f.id}`); for (const b of BRIEFS) expect(jobs).toContain(`exam:${b.id}`);
  });
});

describe('guided tiers', () => {
  it('build circuits that stay unharmed with the button pressed', () => { for (const t of GUIDED) { const sim = watch(ends[t], { btn: true }, 3000); expect(sim.events, `tier ${t}`).toEqual([]); expect(ends[t].parts.some((p) => p.dead)).toBe(false); } });
  it('undoing a wire brings its step back', () => { const { steps } = PATHS[1], b = ends[1], w = wiresAt(b, 'GND')[0]; expect(advance(change(b, { t: 'unwire', id: w.id }), steps, steps.length, false)).toBe(1); });
  it('every question is asked once and has its answer among the options', () => {
    const asked = GUIDED.flatMap((t) => PATHS[t].steps.flatMap((g) => (g.g === 'ask' ? [g.q] : [])));
    expect(asked.slice().sort()).toEqual(Object.keys(QUESTIONS).sort());
    for (const [q, { options, right }] of Object.entries(QUESTIONS)) { expect(options, q).toContain(right); expect(new Set(options).size).toBe(3); }
  });
  it('ask only what the simulation confirms', () => {
    const lit = (b: Bench, id: string, set: EnvPatch = {}) => amps(b, id, set) > 0.002, right = (q: string) => QUESTIONS[q].right;
    // release: with the button up no current flows, although the supply is still there. back: nor without the way back.
    const zero = ends[0]; expect(right('release')).toBe('open'); expect([lit(zero, 'led1', { btn: true }), lit(zero, 'led1')]).toEqual([true, false]); expect(watch(zero, {}).volts('5V')).toBeGreaterThan(4.5); expect(lit(zero, 'led1', { btn: true })).toBe(true);
    expect(right('back')).toBe('dark'); expect(lit(change(zero, { t: 'unwire', id: wiresAt(zero, 'GND')[0].id }), 'led1', { btn: true })).toBe(false);
    // dim: much less current with 10 kΩ. leg: turned round, the LED stays dark.
    const one = ends[1], less = amps(change(one, { t: 'value', id: 'res1', ohms: 10000 }), 'led1'); expect(right('dim')).toBe('dimmer'); expect(less).toBeGreaterThan(0); expect(less).toBeLessThan(amps(one, 'led1') / 10);
    expect(right('leg')).toBe('long'); expect([lit(one, 'led1'), lit(change(one, { t: 'flip', id: 'led1' }), 'led1')]).toEqual([true, false]);
    // half: the lamp of the blinking program is on for 500 ms at a time. again: after the last block comes the first.
    const steps = PATHS[2].steps, flash = steps.findIndex((g) => g.g === 'ask' && g.q === 'half') - 2; let blinker!: Bench; play(2, (b, i) => { if (i === flash + 1) blinker = b; });
    const sim = new Sim(blinker, freshEnv()); let up = 0, long = 0; for (let t = 0; t < 4000; t++) { sim.advance(1); up = (sim.live.amps.led1 ?? 0) > 0.002 ? up + 1 : 0; long = Math.max(long, up); } expect(right('half')).toBe('half'); expect(Math.abs(long - 500)).toBeLessThan(20);
    const round = watch(ends[2], {}, 9000).order.map((o) => o.id); expect(right('again')).toBe('again'); expect(round.length).toBeGreaterThan(4); expect(round[3]).toBe(round[0]); expect(round[4]).toBe(round[1]);
    // holds: the pin floats only until the resistor to ground is there. limit: dark, a small reading, light on.
    let loose!: Bench; play(3, (b, i) => { if (i === 2) loose = b; }); expect(right('holds')).toBe('free'); expect(watch(loose, {}).floats.has('D2')).toBe(true); expect(watch(ends[3], {}).floats.has('D2')).toBe(false);
    const night = watch(ends[3], { light: 5 }); expect(right('limit')).toBe('on'); expect(night.volts('A0') / 5 * 1023).toBeLessThan(400); expect((night.live.amps.led1 ?? 0) > 0.002).toBe(true);
  });
});

describe('texts of the ladder', () => {
  for (const [name, D] of [['en', en], ['ar', ar]] as const) it(`are complete in ${name}`, () => {
    expect(D.tiers.length).toBe(TIERS.length); expect(Object.keys(D.rung).sort()).toEqual([...RUNGS].sort());
    for (const t of GUIDED) { expect(D.tiers[t].why.length, `tier ${t}`).toBe(PATHS[t].steps.length); PATHS[t].steps.forEach((g, i) => { expect(stepText(name, { mode: 'tier', ref: String(t) }, i, g), `tier ${t}, step ${i}`).toMatch(/\S/); expect(stepText(name, { mode: 'tier', ref: String(t) }, i, g)).not.toMatch(/[{}]|undefined/); if (g.g !== 'prog' && g.g !== 'see') expect(goalText(name, g)).toBeTruthy(); if (g.card) expect(D.cards[g.card], g.card).toBeTruthy(); }); }
    for (const t of TIERS) for (const c of TIER_CARDS[t]) { expect(D.cards[c]?.length, c).toBe(4); for (const line of D.cards[c]) expect(line, c).toMatch(/\S/); }
    for (const [q, { options, right }] of Object.entries(QUESTIONS)) { const a = D.ask[q]; for (const o of [a.options, a.say]) expect(Object.keys(o).sort(), q).toEqual([...options].sort()); for (const o of options) expect(/^(Right|صحيح)/.test(a.say[o]), `${q}.${o}`).toBe(o === right); }
  });
  it('every card belongs to one tier, and guided tiers open all of theirs', () => {
    const all = TIERS.flatMap((t) => TIER_CARDS[t]); expect(all.slice().sort()).toEqual(Object.keys(en.cards).sort());
    for (const t of GUIDED) expect(PATHS[t].steps.flatMap((g) => (g.card ? [g.card] : [])).sort(), `tier ${t}`).toEqual(TIER_CARDS[t].slice().sort());
    for (const t of [4, 5] as const) expect([...new Set(TIER_PLAY[t].flatMap((p) => openingCards(t, p)))].sort()).toEqual(TIER_CARDS[t].slice().sort());
  });
});

describe('the check ladder', () => {
  const first = (b: Bench) => RUNGS.find((r) => !rung(b, r));
  it('stops at the measurement that points to the fault', () => { for (const [id, at] of [['never', 'loop'], ['weak', 'amount'], ['yellow', 'time']]) expect(first(FAULTS.find((f) => f.id === id)!.make()), id).toBe(at); });
  it('is passed by every circuit that works', () => { for (const m of ['blink', 'button', 'traffic']) expect(first(done(m)), m).toBeUndefined(); });
  it('notices a missing supply first', () => { const b = done('button'); expect(first(change(b, { t: 'unwire', id: wiresAt(b, '5V')[0].id }))).toBe('power'); });
});

describe('progress and saved games', () => {
  it('tier 4 needs its three repairs, tier 5 a passed exam', () => {
    const three = Object.fromEntries(TIER_PLAY[4].map((p) => [`fault:${p.ref}`, 1])), exam = `exam:${BRIEFS[0].id}`;
    expect(tierPassed(4, three)).toBe(true); expect(tierPassed(4, { ...three, 'fault:weak': 0 })).toBe(false); expect(tierPassed(4, {})).toBe(false);
    expect(tierPassed(5, { [exam]: 59 })).toBe(false); expect(tierPassed(5, { [exam]: 60 })).toBe(true); expect(finishedTiers([1], { ...three, [exam]: 90 })).toEqual([1, 4, 5]);
  });
  it('a game saved by version 1.0 keeps everything', () => { const old = { lang: 'ar', sound: false, best: { 'mission:blink': 3, 'exam:x': 88 }, lab: showcase() }; expect(upgradeSave(old)).toEqual({ ...old, tier: 0, tiersDone: [], cards: [] }); });
  it('damaged values get a safe default', () => {
    for (const x of [null, 7, 'x', [], {}]) expect(upgradeSave(x)).toEqual({ sound: true, best: {}, lab: null, tier: 0, tiersDone: [], cards: [] });
    expect(upgradeSave({ lang: 'fr', sound: 1, best: { a: 'x', b: 2 }, lab: { parts: 3 }, tier: 9, tiersDone: [1, 1, '2', 8], cards: ['ohm', 'ohm', 'nope', 4] })).toEqual({ sound: true, best: { b: 2 }, lab: null, tier: 0, tiersDone: [1], cards: ['ohm'] });
  });
});

describe('the game itself', async () => {
  const kept = new Map<string, string>();
  vi.stubGlobal('window', globalThis); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
  const { useGame, goalOf, isGiven } = await import('../src/store/game'), g = () => useGame.getState(), wrong = { t: 'wire', a: '5V', b: '5V' } as const;
  /** Follows "show me" to the end, with the clock turned by hand. */
  const follow = () => { for (let i = 0; i < 60 && g().s!.status === 'play'; i++) { const goal = goalOf(g().s)!; if (g().intro.length) g().closeCard(); g().showMe(); if (goal.g === 'ask') { expect(goalOf(g().s)).toBe(goal); g().goOn(); } for (let f = 0; f < 900 && g().running; f++) g().frame(0.016); } };
  it('a refused change costs nothing in a guided tier, and one mistake everywhere else', () => {
    for (const t of [1, 2, 3] as const) { g().start('tier', String(t), t); expect(g().act(wrong)).toBe(false); expect([g().s!.mistakes, g().s!.notes], `tier ${t}`).toEqual([0, 1]); }
    for (const [m, r, t] of [['fault', 'never', 4], ['mission', 'fan', 5], ['mission', 'blink', null], ['fault', 'never', null]] as const) { g().start(m, r, t); g().act(wrong); expect([g().s!.mistakes, g().s!.notes], `${m} ${t}`).toEqual([1, 0]); }
  });
  it('every guided tier can be finished with its helper, and is remembered without stars', () => {
    g().reset();
    for (const t of GUIDED) { g().start('tier', String(t), t); follow(); expect(g().s!.status, `tier ${t} at step ${g().s!.step}`).toBe('done'); expect([g().s!.burnt, g().s!.notes], `tier ${t}`).toEqual([0, 0]); }
    expect(g().tiersDone).toEqual([0, 1, 2, 3]); expect(g().best).toEqual({}); expect(g().cards.slice().sort()).toEqual(GUIDED.flatMap((t) => TIER_CARDS[t]).sort());
    expect(JSON.parse([...kept.values()][0]).tiersDone).toEqual([0, 1, 2, 3]);
  });
  it('searching a part explains the wrong one and keeps the board as it is', () => {
    g().start('tier', '0', 0); const b = g().s!.bench;
    g().found('btn1'); expect([g().s!.step, g().s!.notes, g().note!.code]).toEqual([0, 1, 'notThis']);
    g().touch('led1.a'); expect(g().s!.step).toBe(1); g().touch('5V'); expect(g().wire).toBeNull();
    expect(g().act({ t: 'remove', id: 'led1' })).toBe(false); g().edit(loop(on('D4'))); expect(g().s!.bench).toBe(b);
  });
  it('a wrong answer explains and leaves the question open', () => {
    g().start('tier', '0', 0); useGame.setState({ s: { ...g().s!, step: 4 } }); g().answer('empty'); g().goOn(); expect([g().s!.step, g().s!.notes, g().s!.mistakes]).toEqual([4, 1, 0]);
    g().answer('open'); g().goOn(); expect(g().s!.step).toBe(5); expect(g().tried).toEqual([]);
  });
  it('parts the lesson talks about cannot be removed, the player\'s own can', () => {
    g().start('tier', '1', 1); expect(isGiven(g().s!, 'led2')).toBe(true); expect(g().act({ t: 'remove', id: 'led2' })).toBe(false); expect(g().note!.code).toBe('given');
    g().act({ t: 'place', kind: 'led' }); expect(partOf(g().s!.bench, 'led1')).toBeTruthy(); expect(g().act({ t: 'remove', id: 'led1' })).toBe(true);
    g().start('fault', 'weak', 4); expect(g().act({ t: 'remove', id: g().s!.bench.parts[0].id })).toBe(true);
  });
  it('a change clears the check ladder', () => { g().start('fault', 'weak', 4); g().climb('power'); expect(g().s!.log).toEqual({ power: true }); g().act({ t: 'place', kind: 'btn' }); expect(g().s!.log).toEqual({}); });
  it('"show everything" opens all parts for this session only', () => { g().start('fault', 'weak', 4); expect(offers(g().s!, 'servo')).toBe(false); g().showAll(); expect(offers(g().s!, 'servo')).toBe(true); g().start('fault', 'weak', 4); expect(offers(g().s!, 'servo')).toBe(false); });
});
