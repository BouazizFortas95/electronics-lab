import type { Bench, Kind, Prog } from './types';
import { emptyBench, freshEnv, KINDS, wiresAt } from './bench';
import { BLINK, BRIEFS, CHECKS, CYCLE, doing, done, FAULTS, join, between, LED3, lights, lit, loop, MISSIONS, off, on, part, pin, POWER, PRESSED, print, raw, see, prog, under, wait, when, with_ } from './content';
import { patch, type Goal, type Step } from './goals';
import { LIMIT, solve, SUPPLY, R_PIN } from './solve';
import { Sim } from './sim';
import { uses } from './blocks';

/**
 * The learning ladder. Tiers 0 to 3 are guided circuits that each add one idea, tier 4 is a repair clinic
 * and tier 5 is the full game. Every tier starts from its own bench, so any of them can be opened first.
 */
export type Tier = 0 | 1 | 2 | 3 | 4 | 5;
export const TIERS: Tier[] = [0, 1, 2, 3, 4, 5];
export type GuidedTier = Exclude<Tier, 4 | 5>;
export const isGuided = (t: Tier | null): t is GuidedTier => t !== null && t <= 3;

/* ---------- what each tier shows ---------- */
/** Tier in which a part can first be added. */
const kindFrom = (k: Kind): Tier => (k === 'led' || k === 'res' || k === 'btn' ? 1 : k === 'ldr' ? 3 : 5);
export const kindsFor = (t: Tier) => KINDS.filter((k) => kindFrom(k) <= t);
/** Parts that a tier introduces. The first one only shows them. */
export const newKinds = (t: Tier): Kind[] => (t === 0 ? ['led', 'res', 'btn'] : t === 1 ? [] : kindsFor(t).filter((k) => kindFrom(k) === t));
/** Tier in which a tool first appears. "build" is every change on the bench, "program" the block editor with switching and waiting. */
const SETTING_FROM = { build: 1, program: 2, if: 3, print: 3, raw: 3, analog: 3, meter: 4, pct: 5, deg: 5, x: 5, repeat: 5, pwm: 5, servo: 5, pullup: 5, start: 5 } as const;
export type Setting = keyof typeof SETTING_FROM;
export const settingsFor = (t: Tier) => (Object.keys(SETTING_FROM) as Setting[]).filter((k) => SETTING_FROM[k] <= t);

/** How strict a session is. The original modes have no tier and show everything. */
export interface Rules {
  tier: Tier | null;
  /** only the parts and blocks of the tier are shown */
  strict: boolean;
  /** refused actions count as mistakes; when false they only explain */
  scoring: boolean;
  /** the check ladder is shown in repairs */
  guide: boolean;
}
export const rulesFor = (tier: Tier | null): Rules => ({ tier, strict: tier !== null && tier < 5, scoring: tier === null || tier >= 4, guide: tier !== null && tier < 5 });
export const allows = (r: Pick<Rules, 'tier' | 'strict'>, k: Setting) => !r.strict || r.tier === null || SETTING_FROM[k] <= r.tier;
export const offers = (r: Pick<Rules, 'tier' | 'strict'>, k: Kind) => !r.strict || r.tier === null || kindFrom(k) <= r.tier;

/* ---------- questions ---------- */
/** Answers in the order they are shown. The tests check every right answer against the simulation. */
export const QUESTIONS: Record<string, { options: string[]; right: string }> = {
  release: { options: ['empty', 'open', 'tired'], right: 'open' },
  back: { options: ['same', 'dimmer', 'dark'], right: 'dark' },
  dim: { options: ['dimmer', 'same', 'brighter'], right: 'dimmer' },
  leg: { options: ['short', 'long', 'any'], right: 'long' },
  half: { options: ['five', 'long', 'half'], right: 'half' },
  again: { options: ['again', 'stop', 'back'], right: 'again' },
  holds: { options: ['broken', 'free', 'slow'], right: 'free' },
  limit: { options: ['off', 'blink', 'on'], right: 'on' },
};

/* ---------- guided tiers ---------- */
const find = (kind: Kind): Goal => ({ g: 'find', kind });
const ask = (q: string): Goal => ({ g: 'ask', q });
const STEADY = loop(on('D4')), FLASH = loop(on('D4'), wait(500), off('D4'), wait(500));
/** The program of the light question in tier 3, and of its last step. */
export const DUSK = loop(when(under(raw('A0'), 400), [on('D3')], [off('D3')]));
/** Two lamps, of which only the second one is already on the breadboard. It has the numbers led2 and res2, so the player's own parts become 1. */
const second = () => doing(emptyBench(), [
  { t: 'place', kind: 'led' }, { t: 'place', kind: 'res', ohms: 220 }, { t: 'place', kind: 'led', color: 'green' }, { t: 'place', kind: 'res', ohms: 220 },
  { t: 'wire', a: 'res2.2', b: 'led2.a' }, { t: 'remove', id: 'led1' }, { t: 'remove', id: 'res1' }]);
export const PATHS: Record<GuidedTier, { start: () => Bench; steps: Step[] }> = {
  0: { start: () => done('button'), steps: [
    { ...find('led'), card: 'led' }, { ...find('res'), card: 'res' }, { ...find('btn'), card: 'btn' },
    { ...see(PRESSED, lit('led1')), card: 'loop' }, ask('release'), ask('back')] },
  1: { start: second, steps: [
    { ...join('5V', '+'), card: 'rails' }, join('GND', '-'), part('led1', { color: 'red' }), { ...part('res1', { ohms: 220 }), card: 'ohm' },
    between('res1', '+', 'led1.a'), join('led1.k', '-'), see(lit('led1')), ask('dim'),
    part('btn1'), between('btn1', '+', 'res2.1'), join('led2.k', '-'), see(PRESSED, lit('led2')), ask('leg')] },
  2: { start: MISSIONS.find((m) => m.id === 'traffic')!.start, steps: [
    { ...join('D4', 'res1.1'), card: 'pin' }, { ...prog(STEADY, CHECKS.steady), card: 'program' }, see(lit('led1')),
    { ...prog(FLASH, CHECKS.blink), card: 'wait' }, see(BLINK), ask('half'),
    join('D5', 'res2.1'), join('D6', 'res3.1'), prog(lights(700), CHECKS.cycle), see(CYCLE), ask('again')] },
  3: { start: with_(...POWER, ...LED3, part('btn1'), between('btn1', '+', 'D2')), steps: [
    { ...prog(loop(when(pin('D2', true), [on('D3')], [off('D3')])), CHECKS.pressLit), card: 'if' }, { ...see({ f: 'floats', pin: 'D2' }), card: 'float' }, ask('holds'),
    part('res2', { ohms: 10000 }), between('res2', 'D2', '-'), see(PRESSED, lit('led1')),
    { ...part('ldr1'), card: 'ldr' }, between('ldr1', '+', 'A0'), part('res3', { ohms: 10000 }), { ...between('res3', 'A0', '-'), card: 'divider' },
    { ...prog(loop(print(raw('A0')), wait(300)), CHECKS.prints), card: 'reading' }, see({ f: 'darker', n: 20 }, { f: 'prints' }), ask('limit'),
    prog(DUSK, CHECKS.night), see({ f: 'darker', n: 20 }, lit('led1'))] },
};

/* ---------- tiers 4 and 5 ---------- */
export interface Play { mode: 'tier' | 'mission' | 'fault' | 'exam'; ref: string }
const CLINIC = ['never', 'weak', 'yellow'], EXTRA = ['dimmer', 'heat', 'barrier', 'fan'];
/** What can be started in each tier. The clinic uses the three faults of the club's first-aid lesson. */
export const TIER_PLAY: Record<Tier, Play[]> = {
  0: [{ mode: 'tier', ref: '0' }], 1: [{ mode: 'tier', ref: '1' }], 2: [{ mode: 'tier', ref: '2' }], 3: [{ mode: 'tier', ref: '3' }],
  4: CLINIC.map((ref) => ({ mode: 'fault', ref })),
  5: [...EXTRA.map((ref): Play => ({ mode: 'mission', ref })), ...FAULTS.filter((f) => !CLINIC.includes(f.id)).map((f): Play => ({ mode: 'fault', ref: f.id })), ...BRIEFS.map((b): Play => ({ mode: 'exam', ref: b.id }))],
};
/** Introduction cards of each tier, in reading order. */
export const TIER_CARDS: Record<Tier, string[]> = {
  0: ['led', 'res', 'btn', 'loop'], 1: ['rails', 'ohm'], 2: ['pin', 'program', 'wait'], 3: ['if', 'float', 'ldr', 'divider', 'reading'], 4: ['ladder', 'meter'], 5: ['pwm', 'servo', 'transistor', 'needs', 'grade'],
};
const OPENS: Record<string, string> = { dimmer: 'pwm', barrier: 'servo', fan: 'transistor' };
/** Cards that open by themselves when a job starts. Guided steps carry their own card. */
export const openingCards = (tier: Tier | null, p: Play): string[] => (tier === 4 ? (p.ref === CLINIC[0] ? ['ladder'] : ['ladder', 'meter']) : tier !== 5 ? [] : p.mode === 'exam' ? ['needs', 'grade'] : p.mode === 'mission' && OPENS[p.ref] ? [OPENS[p.ref]] : []);

/** Tier 4 is finished when its three circuits work again, tier 5 with a passed exam. `best` holds the saved results. */
export const PASS = 60;
export const tierPassed = (t: Tier, best: Record<string, number>) => (t === 4 ? TIER_PLAY[4].every((p) => best[`fault:${p.ref}`]) : t === 5 && BRIEFS.some((b) => (best[`exam:${b.id}`] ?? 0) >= PASS));
/** Tiers 4 and 5 are read from the saved results, so repairs and exams done outside the ladder count too. */
export const finishedTiers = (done: Tier[], best: Record<string, number>) => TIERS.filter((t) => done.includes(t) || tierPassed(t, best));

/* ---------- the check ladder of the clinic ---------- */
export type RungId = 'power' | 'loop' | 'amount' | 'time';
export const RUNGS: RungId[] = ['power', 'loop', 'amount', 'time'];
/** Pins that the program switches. */
const driven = (p: Prog) => [...uses(p).out];
/**
 * One measurement, always with every button pressed: is there voltage, does current flow through every LED, is it
 * enough, and does every LED stay on long enough to be seen. The first three hold all outputs on, so they look
 * at the wiring only. The program is judged by the last one.
 */
export function rung(b: Bench, id: RungId): boolean {
  const env = patch(b, freshEnv(), { btn: true }), outs = driven(b.prog), leds = b.parts.filter((p) => p.kind === 'led');
  if (id === 'time') {
    const sim = new Sim(b, env), long: Record<string, number> = {}, now: Record<string, number> = {};
    for (let t = 0; t < 6000 && !sim.events.length; t++) { sim.advance(1); for (const l of leds) { now[l.id] = (sim.live.amps[l.id] ?? 0) > 0.0001 ? (now[l.id] ?? 0) + 1 : 0; long[l.id] = Math.max(long[l.id] ?? 0, now[l.id]); } }
    return !sim.events.length && leds.length > 0 && leds.every((l) => long[l.id] >= 100);
  }
  const s = solve(b, env, (p) => (outs.includes(p) ? { v: SUPPLY, r: R_PIN } : null)), sources = [...outs, ...(wiresAt(b, '5V').length ? ['5V'] : [])];
  if (id === 'power') return s.supply < LIMIT.usb && sources.length > 0 && sources.every((p) => (s.v.get(p) ?? 0) > 3.8);
  return leds.length > 0 && leds.every((l) => !l.dead && Math.abs(s.part.get(l.id) ?? 0) > (id === 'loop' ? 0.0001 : 0.005));
}
