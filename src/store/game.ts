import { create } from 'zustand';
import type { Action, Bench, Env, Params, Prog, Slot, Term } from '../engine/types';
import { apply, emptyBench, freeSlot, freshEnv, partOf, termsOf } from '../engine/bench';
import { Sim, type SimEvent } from '../engine/sim';
import { advance, envFor, holds, patch, play, solveStep, type Goal } from '../engine/goals';
import { BRIEFS, FAULTS, MISSIONS, showcase } from '../engine/content';
import { examScore, stars, type Score } from '../engine/score';
import type { Lang } from '../i18n';
import { buzz, sfx } from '../audio/audio';

export type Mode = 'mission' | 'fault' | 'exam' | 'lab';
export type Screen = 'home' | 'list' | 'game' | 'academy';
export type View = 'all' | 'breadboard' | 'board';
export interface Session { mode: Mode; ref: string; start: Bench; bench: Bench; step: number; mistakes: number; burnt: number; hints: number; seconds: number; status: 'play' | 'done'; passed?: boolean[]; stars?: number; score?: Score }
export interface Note { id: number; ok: boolean; code: string; p: Params; event?: boolean }

interface Saved { lang: Lang; sound: boolean; best: Record<string, number>; lab: Bench | null }
const KEY = 'electronics-lab';
const load = (): Partial<Saved> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>; } catch { return {}; } };
const old = load();
const firstLang = (): Lang => (navigator.languages?.some((l) => l.startsWith('ar')) ? 'ar' : 'en');

interface Game extends Saved {
  screen: Screen; list: Mode; s: Session | null; past: Bench[];
  sel: string | null; wire: Term | null; moving: string | null; tab: 'parts' | 'prog';
  meter: { a: Term | null; b: Term | null } | null; flow: boolean;
  running: boolean; env: Env; pulse: number; smoke: { id: string; n: number } | null;
  view: { v: View; n: number }; zoom: number; note: Note | null; hintsShown: number; ready: boolean;
  set: (p: Partial<Game>) => void;
  go: (screen: Screen, list?: Mode) => void;
  start: (mode: Mode, ref?: string) => void;
  act: (...a: Action[]) => boolean;
  edit: (p: Prog) => void;
  undo: () => void;
  touch: (t: Term) => void;
  run: () => void; stop: () => void; setEnv: (e: Partial<Env>) => void; frame: (dt: number) => void;
  showMe: () => void; hint: () => void; test: () => void; submit: () => void;
  look: (v: View) => void; tick: () => void; reset: () => void;
}

/** The running board. It changes many times per frame, so it lives outside the store. */
export const live: { sim: Sim | null } = { sim: null };
export const stepsOf = (s: Session | null): Goal[] => (s?.mode === 'mission' ? MISSIONS.find((m) => m.id === s.ref)!.steps : []);
export const goalOf = (s: Session | null): Goal | undefined => (s?.status === 'play' ? stepsOf(s)[s.step] : undefined);
const listOf = (m: Mode) => (m === 'mission' ? MISSIONS : m === 'fault' ? FAULTS : BRIEFS).map((x) => x.id);
export const nextRef = (s: Session) => { const l = listOf(s.mode); return l[l.indexOf(s.ref) + 1]; };
export const checksOf = (s: Session) => (s.mode === 'fault' ? FAULTS.find((f) => f.id === s.ref)!.checks : s.mode === 'exam' ? BRIEFS.find((b) => b.id === s.ref)!.checks : []);
const SOUND: Record<Action['t'], Parameters<typeof sfx>[0]> = { place: 'place', move: 'place', flip: 'place', value: 'save', replace: 'place', remove: 'unplug', wire: 'plug', unwire: 'unplug', prog: 'save' };
/** How long the player has to look at something before it counts as seen. */
const dwell = (g: Goal) => (g.g !== 'see' ? 0 : g.facts.some((f) => f.f === 'blink' || f.f === 'order') ? 300 : g.facts.some((f) => f.f === 'floats') ? 3200 : g.facts.some((f) => f.f === 'prints') ? 2500 : 1500);
let ids = 0, seenFor = 0, sincePulse = 0, lastEdit = 0;
const kill = (b: Bench, dead: string[]): Bench => ({ ...b, parts: b.parts.map((p) => (dead.includes(p.id) ? { ...p, dead: true } : p)) });

export const useGame = create<Game>((set, get) => {
  const save = () => { const { lang, sound, best, lab } = get(); try { localStorage.setItem(KEY, JSON.stringify({ lang, sound, best, lab })); } catch { /* private mode: play without saving */ } };
  const record = (key: string, n: number) => set((g) => ({ best: { ...g.best, [key]: Math.max(g.best[key] ?? 0, n) } }));
  const tell = (ok: boolean, code: string, p: Params = {}, event = false) => set({ note: { id: ++ids, ok, code, p, event } });
  const rate = (s: Session, par: number) => stars({ mistakes: s.mistakes, burnt: s.burnt, hints: s.hints, seconds: s.seconds, par });
  /** Stores a changed session, checks progress and finishes the mission after its last step. */
  const commit = (next: Session, seen = false) => {
    let s = next; const before = get().s?.step;
    if (s.mode === 'mission' && s.status === 'play') {
      const steps = stepsOf(s); s = { ...s, step: advance(s.bench, steps, s.step, seen) };
      if (s.step >= steps.length) { s = { ...s, status: 'done', stars: rate(s, MISSIONS.find((m) => m.id === s.ref)!.par) }; record(`mission:${s.ref}`, s.stars!); sfx('win'); }
    }
    if (s.mode === 'lab') set({ lab: s.bench });
    set({ s }); save();
    if (s.status === 'done') get().stop(); else if (s.step !== before) { seenFor = 0; if (seen || before === undefined || s.step > before) sfx('step'); aim(); }
  };
  /** Opens the panel that the current step needs. */
  const aim = () => { const g = goalOf(get().s); if (g && g.g !== 'see') set({ tab: g.g === 'prog' ? 'prog' : 'parts' }); };
  const explain = (e: SimEvent) => { if (e.e === 'burn') { tell(false, e.why, { part: e.id, ma: e.ma }, true); set({ smoke: { id: e.id, n: ++ids } }); sfx('burn'); } else { tell(false, e.why, { pin: e.pin, ma: e.ma }, true); sfx('trip'); } };
  /** Damage also goes into the history, so that undo cannot bring a burnt part back to life. */
  const suffer = (events: SimEvent[]) => {
    const { s, past } = get(); if (!s || !events.length) return;
    const dead = events.flatMap((e) => (e.e === 'burn' ? [e.id] : []));
    // Switching on a broken bench to see what is wrong is how a repair starts. That damage is not the player's.
    const theirs = s.mode === 'fault' && !past.length;
    const next = { ...s, bench: kill(s.bench, dead), burnt: s.burnt + (theirs ? 0 : events.length) };
    set({ past: past.map((b) => kill(b, dead)), s: next }); if (s.mode === 'lab') set({ lab: next.bench }); save(); explain(events[events.length - 1]);
  };
  return {
    lang: old.lang ?? firstLang(), sound: old.sound ?? true, best: old.best ?? {}, lab: old.lab ?? null,
    screen: 'home', list: 'mission', s: null, past: [], sel: null, wire: null, moving: null, tab: 'parts', meter: null, flow: true,
    running: false, env: freshEnv(), pulse: 0, smoke: null, view: { v: 'all', n: 0 }, zoom: 0, note: null, hintsShown: 0, ready: false,
    set: (p) => { set(p); save(); },
    go: (screen, list) => { get().stop(); set({ screen, ...(list ? { list } : {}), s: null, sel: null, wire: null, moving: null, meter: null, note: null, smoke: null, ready: false }); },
    start: (mode, ref = '') => {
      get().stop();
      const bench = mode === 'mission' ? MISSIONS.find((m) => m.id === ref)!.start() : mode === 'fault' ? FAULTS.find((f) => f.id === ref)!.make() : mode === 'exam' ? emptyBench() : get().lab ?? showcase();
      seenFor = 0;
      set({ screen: 'game', ready: get().screen === 'game' && get().ready, s: { mode, ref, start: bench, bench, step: 0, mistakes: 0, burnt: 0, hints: 0, seconds: 0, status: 'play' }, past: [], sel: null, wire: null, moving: null, tab: 'parts', meter: null, env: freshEnv(), smoke: null, note: null, hintsShown: 0, view: { v: 'all', n: 0 } });
      aim();
    },
    act: (...list) => {
      const { s } = get(); if (!s || s.status !== 'play') return false;
      if (!list.length) { tell(false, 'stuck'); sfx('error'); return false; }
      let bench = s.bench, last = { code: '', p: {} as Params };
      for (const a of list) {
        const r = apply(bench, a);
        if (!r.ok) { set({ s: { ...s, mistakes: s.mistakes + 1 } }); tell(false, r.code, r.p); sfx('error'); return false; }
        bench = r.bench; last = r;
      }
      get().stop(); // Never change the wiring of a powered board.
      const added = list.at(-1)!.t === 'place' && s.mode !== 'mission' ? bench.parts.at(-1)!.id : null, all = termsOf(bench), keep = (t: Term | null) => (t && all.includes(t) ? t : null), m = get().meter;
      sfx(SOUND[list[list.length - 1].t]); tell(true, last.code, last.p);
      set((g) => ({ past: [...g.past.slice(-60), s.bench], sel: added ?? (g.sel && (partOf(bench, g.sel) || bench.wires.some((w) => w.id === g.sel)) ? g.sel : null), wire: keep(g.wire), moving: null, meter: m && { a: keep(m.a), b: keep(m.b) } }));
      commit({ ...get().s!, bench, passed: undefined });
      return true;
    },
    /** Program changes: quiet, and typing a number is one step for undo. */
    edit: (prog) => {
      const { s } = get(); if (!s || s.status !== 'play') return;
      get().stop(); const now = performance.now();
      if (now - lastEdit > 900) set((g) => ({ past: [...g.past.slice(-60), s.bench] })); lastEdit = now;
      set({ note: null }); commit({ ...s, bench: { ...s.bench, prog }, passed: undefined });
    },
    undo: () => { const { s, past } = get(), bench = past.at(-1); if (!s || !bench || s.status !== 'play') return; get().stop(); lastEdit = 0; set((g) => ({ past: past.slice(0, -1), sel: partOf(bench, g.sel) ? g.sel : null, wire: null, moving: null, note: null, meter: g.meter && { a: null, b: null } })); sfx('unplug'); commit({ ...s, bench, passed: undefined }); },
    /** A click on a hole: moves a probe, picks up a wire or plugs in its other end. */
    touch: (t) => {
      const { meter, wire, act } = get();
      if (meter) { set({ meter: !meter.a || (meter.a && meter.b) ? { a: t, b: null } : { a: meter.a, b: t } }); sfx('save'); return; }
      if (!wire) { set({ wire: t, moving: null, note: null }); sfx('unplug'); return; }
      if (wire === t) { set({ wire: null }); return; }
      if (act({ t: 'wire', a: wire, b: t })) set({ wire: null });
    },
    run: () => { const { s, env } = get(); if (!s || s.status !== 'play') return; seenFor = 0; live.sim = new Sim(s.bench, env); set({ running: true, wire: null, moving: null, note: null, pulse: 0 }); sfx('power'); },
    stop: () => { if (!live.sim) return; live.sim = null; buzz(false); set((g) => ({ running: false, env: { ...g.env, btn: {} } })); },
    setEnv: (e) => { const env = { ...get().env, ...e }; set({ env }); live.sim?.setEnv(env); },
    /** One picture: moves the board forward and looks at what happened. */
    frame: (dt) => {
      const sim = live.sim; if (!sim) return;
      const ms = Math.max(1, Math.min(60, dt * 1000)); sim.advance(ms);
      const { s, running } = get(); if (!running || !s) return;
      buzz(sim.live.ringing);
      if (sim.events.length) { const ev = sim.events.splice(0); suffer(ev); if (ev.some((e) => e.e === 'trip')) { get().stop(); return; } }
      const g = goalOf(s);
      if (g?.g === 'see') { seenFor = g.facts.every((f) => holds(sim, f)) ? seenFor + ms : 0; if (seenFor >= dwell(g)) { commit(get().s!, true); return; } }
      if ((sincePulse += ms) > 120) { sincePulse = 0; set((x) => ({ pulse: x.pulse + 1 })); }
    },
    showMe: () => {
      const { s, act, run, setEnv, env } = get(), goal = goalOf(s); if (!s || !goal) return;
      const todo = solveStep(s.bench, stepsOf(s), s.step, s.start), next = goal.g === 'see' ? patch(s.bench, { ...env, btn: {} }, envFor(goal.facts)) : env;
      // Already running with the right light and buttons: there is nothing to show, so it costs nothing.
      if (goal.g === 'see' && !todo.length && live.sim && JSON.stringify(next) === JSON.stringify(env)) return;
      set({ s: { ...s, hints: s.hints + 1 }, wire: null, moving: null, meter: null });
      if (goal.g !== 'see') { act(...todo); return; }
      if (todo.length && !act(...todo)) return;
      if (!live.sim) run(); setEnv(patch(get().s!.bench, { ...env, btn: {} }, envFor(goal.facts)));
    },
    hint: () => set((g) => (g.s && g.hintsShown < 2 ? { hintsShown: g.hintsShown + 1, s: { ...g.s, hints: g.s.hints + 1 } } : {})),
    /** Repairs: plays every test of the customer on a fresh board. */
    test: () => {
      const { s } = get(); if (!s || s.mode !== 'fault' || s.status !== 'play') return;
      get().stop(); set({ wire: null, moving: null, note: null });
      const out = checksOf(s).map((c) => play(s.bench, c)), passed = out.map((o) => o.ok), won = passed.every(Boolean);
      set({ s: { ...s, passed } });
      if (won) { const n = rate(s, FAULTS.find((f) => f.id === s.ref)!.par); record(`fault:${s.ref}`, n); set({ s: { ...s, passed, status: 'done', stars: n } }); save(); sfx('win'); return; }
      const hurt = out.find((o) => o.events.length); if (hurt) suffer(hurt.events.slice(0, 1)); else sfx('lost');
    },
    submit: () => {
      const { s } = get(); if (!s || s.mode !== 'exam' || s.status !== 'play') return;
      get().stop(); const score = examScore(s.bench, BRIEFS.find((b) => b.id === s.ref)!, s.mistakes, s.burnt, s.seconds);
      record(`exam:${s.ref}`, score.total); set({ s: { ...s, status: 'done', score }, note: null }); save(); sfx(score.total >= 60 ? 'win' : 'lost');
    },
    look: (v) => set((g) => ({ view: { v, n: g.view.n + 1 } })),
    tick: () => set((g) => (g.s?.status === 'play' && g.ready ? { s: { ...g.s, seconds: g.s.seconds + 1 } } : {})),
    reset: () => { set({ best: {}, lab: null }); save(); },
  };
});
export const canMove = (b: Bench, id: string) => { const p = partOf(b, id); return !!p && typeof p.slot === 'number' && freeSlot(b, p.kind) !== undefined; };
export type { Slot };
if (import.meta.env.DEV) Object.assign(window, { __game: useGame, __live: live });
