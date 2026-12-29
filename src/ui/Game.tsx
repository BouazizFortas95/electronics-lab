import { useEffect, useState, type PointerEvent as Pointer } from 'react';
import Scene from '../scene/Scene';
import type { Bench, Term } from '../engine/types';
import { emptyBench, legsOf, nets, PINS, RAILS } from '../engine/bench';
import { BRIEFS, FAULTS, showcase } from '../engine/content';
import { allows, isGuided, PASS, TIER_PLAY, type Tier } from '../engine/tiers';
import { checksOf, goalOf, live, nextRef, stepsOf, useGame, type Session } from '../store/game';
import { fill, legName, lessonOf, named, partName, say, stepText, termName } from '../i18n';
import { clock, Icon, LangSwitch, Modal, SoundSwitch, Stars, useT, type IconName } from './common';
import { PartsPanel, useEscape } from './PartsPanel';
import { ProgramPanel } from './Editor';
import { Below, Intro, Question } from './Tiers';

function Ask({ title, text, yes, onYes, onClose }: { title: string; text: string; yes: string; onYes: () => void; onClose: () => void }) {
  const T = useT(); return <Modal title={title} onClose={onClose}><p className="text-mute">{text}</p><div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={onClose}>{T.ui.cancel}</button><button className="btn-main" onClick={() => { onClose(); onYes(); }}>{yes}</button></div></Modal>;
}
function Top() {
  const T = useT(), { s, go, submit, set, start } = useGame(), [ask, setAsk] = useState(''), close = () => setAsk(''); if (!s) return null;
  const name = s.mode === 'tier' ? `${s.ref}. ${T.tiers[Number(s.ref)].name}` : s.mode === 'mission' ? T.mission[s.ref].name : s.mode === 'fault' ? T.fault[s.ref].name : s.mode === 'exam' ? T.exam[s.ref].name : T.ui.lab, lab = (b: Bench) => { set({ lab: b }); start('lab'); };
  const more: [string, string][] = s.mode === 'lab' ? [['empty', T.ui.labEmpty], ['example', T.ui.labExample]] : [['restart', T.ui.restart]];
  return <header className="on-mask flex items-center gap-2 bg-mask px-2 py-1.5 text-silk [grid-area:top] sm:gap-4 sm:px-3">
    <button className="icon-btn" aria-label={s.mode === 'lab' ? T.ui.home : s.tier !== null ? T.ui.tiers : T.ui.list} onClick={() => (s.mode === 'lab' ? go('home') : s.tier !== null ? go('tiers') : go('list', s.mode))}><Icon n="back" /></button>
    <h1 className="min-w-0 flex-1 truncate text-lg">{name}</h1>
    {s.mode !== 'lab' && s.scoring && <dl className="flex gap-4 text-sm tabular-nums"><div className="flex items-baseline gap-1.5"><dt className="text-[#cfe3d9] max-sm:sr-only">{T.ui.time}</dt><dd className="font-semibold">{clock(s.seconds)}</dd></div><div className="flex items-baseline gap-1.5 max-md:hidden"><dt className="text-[#cfe3d9]">{T.ui.mistakes}</dt><dd className="font-semibold">{s.mistakes}</dd></div><div className="flex items-baseline gap-1.5 max-md:hidden"><dt className="text-[#cfe3d9]">{T.ui.burnt}</dt><dd className="font-semibold">{s.burnt}</dd></div></dl>}
    {s.mode === 'exam' && <button className="btn-mask !border-pad !bg-pad !text-ink" onClick={() => setAsk('submit')}>{T.ui.submit}</button>}
    <span className="flex gap-4 max-md:hidden">{more.map(([id, text]) => <button key={id} className="btn-mask" onClick={() => setAsk(id)}>{text}</button>)}</span>
    <SoundSwitch /><span className="max-md:hidden"><LangSwitch mask /></span>
    <button className="icon-btn md:hidden" aria-label={T.ui.more} aria-haspopup="dialog" onClick={() => setAsk('more')}><Icon n="more" className="size-6 stroke-3" /></button>
    {ask === 'more' && <Modal title={name} onClose={close}><div className="grid gap-2">{more.map(([id, text]) => <button key={id} className="btn min-h-11" onClick={() => setAsk(id)}>{text}</button>)}<LangSwitch /></div></Modal>}
    {ask === 'submit' && <Ask title={T.ui.submit} text={T.ui.submitAsk} yes={T.ui.submit} onYes={submit} onClose={close} />}
    {ask === 'restart' && <Ask title={T.ui.restart} text={T.ui.restartAsk} yes={T.ui.restart} onYes={() => start(s.mode, s.ref, s.tier)} onClose={close} />}
    {ask === 'empty' && <Ask title={T.ui.labEmpty} text={T.ui.labAsk} yes={T.ui.replaceIt} onYes={() => lab(emptyBench())} onClose={close} />}
    {ask === 'example' && <Ask title={T.ui.labExample} text={T.ui.labAsk} yes={T.ui.replaceIt} onYes={() => lab(showcase())} onClose={close} />}
  </header>;
}

/** What to do now: the current step, the customer's complaint or the exam's list of needs. */
function Task() {
  const T = useT(), { s, lang, showMe, hint, hintsShown, test, openCard } = useGame(); if (!s || s.mode === 'lab') return null;
  const box = 'rise pointer-events-auto w-full max-w-[540px] rounded-md bg-card/97 px-4 py-3 shadow-[0_2px_14px_rgb(16_35_28/0.22)]';
  if (s.mode === 'mission' || s.mode === 'tier') {
    const goal = goalOf(s), n = stepsOf(s).length; if (!goal) return null;
    const why = lessonOf(lang, s).why[s.step], small = 'btn-small max-sm:min-h-9';
    return <section className={box} aria-live="polite" key={s.step}>
      <div className="flex items-center justify-between gap-3"><p className="text-[13px] text-mute">{fill(T.ui.step, { n: s.step + 1, of: n })}</p><span className="flex gap-1.5">{goal.card && <button className={small} onClick={() => openCard(goal.card!)} aria-label={fill(T.ui.cardOpen, { title: T.cards[goal.card][0] })}><Icon n="info" className="size-4" />{T.cards[goal.card][0]}</button>}<button className={small} onClick={showMe}>{goal.g === 'ask' ? T.ui.answer : T.ui.showMe}</button></span></div>
      <h2 className="mt-0.5 text-base leading-snug">{stepText(lang, s, s.step, goal)}</h2>
      {goal.g === 'find' ? <p className="mt-1 text-sm leading-relaxed text-mute">{why}</p> : <>
        {goal.g !== 'ask' && <details className="mt-1 md:hidden"><summary className="-my-1 cursor-pointer py-1.5 text-sm font-medium text-mask">{T.ui.why}</summary><p className="mt-1 text-sm leading-relaxed text-mute">{why}</p></details>}
        <p className={`mt-1 hidden text-sm leading-relaxed text-mute ${goal.g === 'ask' ? 'min-[860px]:block' : 'md:block'}`}>{why}</p></>}
      {goal.g === 'ask' && <div className="max-[859px]:hidden"><Question q={goal.q} /></div>}
      <div className="mt-2 flex gap-1" aria-hidden>{Array.from({ length: n }, (_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i < s.step ? 'bg-pad' : 'bg-line'}`} />)}</div>
    </section>;
  }
  const needs = <ul className="mt-2 grid gap-1.5 text-sm leading-snug">{checksOf(s).map((c, i) => { const ok = s.passed?.[i]; return <li key={c.id} className="flex gap-2">{ok === undefined ? <span className="mx-1 mt-1.5 size-2 shrink-0 rounded-full border-2 border-trace" /> : <Icon n={ok ? 'check' : 'close'} className={`size-4 ${ok ? 'text-ok' : 'text-bad'}`} />}<span>{T.check[c.id]}{ok !== undefined && <span className="sr-only"> ({ok ? T.ui.passed : T.ui.failed})</span>}</span></li>; })}</ul>;
  if (s.mode === 'fault') { const f = T.fault[s.ref]; return <section className={box} aria-live="polite">
    <div className="flex items-center justify-between gap-3"><p className="text-[13px] text-mute">{T.ui.customer}</p><button className="btn-small" disabled={hintsShown >= 2} onClick={hint}>{hintsShown >= 2 ? T.ui.noHints : T.ui.hint}</button></div>
    <p className="mt-1 leading-snug font-medium">{lang === 'ar' ? `«${f.say}»` : `“${f.say}”`}</p>
    {f.hints.slice(0, hintsShown).map((h) => <p key={h} className="rise mt-2 border-t border-line pt-2 text-sm leading-relaxed">{h}</p>)}
    <div className="mt-2 border-t border-line pt-2 max-md:flex max-md:items-start max-md:justify-between max-md:gap-3"><details className="min-w-0 max-md:pt-1.5" open={innerWidth >= 860 || !!s.passed} key={String(!!s.passed)}><summary className="-my-1 cursor-pointer py-1.5 text-sm font-medium text-mask">{T.ui.should}</summary>{needs}</details>
    <button className="btn-main shrink-0 md:mt-3" onClick={test}>{T.ui.test}</button></div>
  </section>; }
  return <section className={`${box} !max-w-[440px]`}><details open={innerWidth >= 860}><summary className="cursor-pointer text-[15px] font-semibold">{T.ui.needs}</summary>{needs}</details></section>;
}

/** Fingers, light and warmth: everything the player can do to a running bench. */
function Controls() {
  const T = useT(), { s, running, env, setEnv, lang } = useGame(); useGame((x) => x.pulse); if (!s || !running) return null;
  const has = (k: string) => s.bench.parts.filter((p) => p.kind === k && !p.dead), line = live.sim?.lines.at(-1), hold = (id: string, v: boolean) => { if (useGame.getState().running) setEnv({ btn: { ...useGame.getState().env.btn, [id]: v } }); };
  const slide = (key: string, name: string, v: number, min: number, max: number, text: string, on: (n: number) => void) => <label key={key} className="flex w-full items-center gap-x-3 text-[13px] sm:w-[230px] sm:grow sm:flex-wrap sm:justify-between"><span className="font-medium">{name}</span><span className="order-3 text-mute tabular-nums sm:order-1">{text}</span><input type="range" dir="ltr" className="order-2 h-7 min-w-0 flex-1 sm:flex-none sm:basis-full" min={min} max={max} value={v} aria-valuetext={text} onChange={(e) => on(Number(e.target.value))} /></label>;
  const items = [
    ...has('btn').map((p) => <button key={p.id} aria-pressed={!!env.btn[p.id]} className={`min-h-11 touch-none rounded-md px-4 text-sm font-semibold select-none ${env.btn[p.id] ? 'bg-under text-white' : 'bg-mask text-white'}`} onPointerDown={(e: Pointer<HTMLButtonElement>) => { e.currentTarget.setPointerCapture(e.pointerId); hold(p.id, true); }} onPointerUp={() => hold(p.id, false)} onPointerCancel={() => hold(p.id, false)} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) hold(p.id, true); } }} onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') hold(p.id, false); }} onBlur={() => hold(p.id, false)}>{say(lang, T.ui.press, { part: partName(lang, p.id) })}</button>),
    ...has('knob').map((p) => { const v = env.knob[p.id] ?? 50; return slide(p.id, partName(lang, p.id), v, 0, 100, `${v} %`, (n) => setEnv({ knob: { ...env.knob, [p.id]: n } })); }),
    ...(has('ldr').length ? [slide('light', T.ui.light, env.light, 0, 100, env.light < 20 ? T.ui.dark : env.light > 60 ? T.ui.day : `${env.light} %`, (light) => setEnv({ light }))] : []),
    ...(has('temp').length ? [slide('temp', T.ui.temp, env.temp, -10, 60, `\u2066${env.temp} °C\u2069`, (temp) => setEnv({ temp }))] : []),
  ];
  if (!items.length && !line) return null;
  return <div className="rise pointer-events-auto flex w-full flex-wrap items-center gap-x-5 sm:w-fit sm:max-w-full gap-y-1.5 rounded-md bg-card/97 px-4 py-2 shadow-[0_2px_14px_rgb(16_35_28/0.22)]">{items}{line && <button className="-my-1 flex items-baseline gap-2 py-1 text-[13px]" onClick={() => useGame.getState().set({ tab: 'prog' })}><span className="text-mute">{T.ui.messages}</span><span className="min-w-[4ch] text-base font-semibold tabular-nums" dir="ltr">{line.text}</span></button>}</div>;
}
/** Two probes: volts on a running board, and "are these joined" on one that is off. */
function Meter() {
  const T = useT(), { s, meter, set, lang } = useGame(); useGame((x) => x.pulse); if (!s || !meter) return null;
  const { a, b } = meter, sim = live.sim, n = nets(s.bench), v = sim && a && b ? sim.volts(a) - sim.volts(b) : 0;
  const pick = (k: 'a' | 'b', label: string, c: string) => <label className={`flex min-w-0 flex-1 basis-[38%] items-center gap-2 text-[13px] max-sm:gap-1 ${a && b ? 'max-sm:basis-0' : ''}`}><span className="size-3 shrink-0 rounded-full" style={{ background: c }} /><span className="sr-only">{label}</span><select className="slot min-h-9 w-full min-w-0" value={meter[k] ?? ''} onChange={(e) => set({ meter: { ...meter, [k]: e.target.value || null } })}><option value="">{label}</option>{[...RAILS, ...PINS].map((t) => <option key={t} value={t}>{termName(lang, t)}</option>)}{s.bench.parts.map((p) => <optgroup key={p.id} label={partName(lang, p.id)}>{legsOf(p).map((t: Term) => <option key={t} value={t}>{legName(lang, t)}</option>)}</optgroup>)}</select></label>;
  return <section aria-label={T.ui.meter} className="rise pointer-events-auto w-full flex max-w-[440px] flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-pad px-3 py-2.5 shadow-lg max-sm:gap-x-2 max-sm:px-2 max-sm:py-1.5"><p role="status" className={`basis-[75%] rounded bg-[#dfe8d2] px-3 py-1 text-end text-xl font-semibold tabular-nums flex-1 ${a && b ? 'max-sm:flex-none max-sm:basis-auto max-sm:px-2 max-sm:text-base' : ''}`}>{!a || !b ? <span className="text-sm font-normal">{T.ui.meterHelp}</span> : sim ? <span dir="ltr">{(Math.abs(v) < 0.005 ? 0 : v).toFixed(2)} V</span> : <span className="text-base">{n(a) === n(b) ? T.ui.joined : T.ui.notJoined}</span>}</p><button className={`grid size-9 place-items-center rounded hover:bg-black/10 ${a && b ? 'max-sm:order-last' : ''}`} aria-label={T.ui.close} onClick={() => set({ meter: null })}><Icon n="close" className="size-4.5" /></button>
    {pick('a', T.ui.meterA, '#d0312a')}{pick('b', T.ui.meterB, '#15191b')}</section>;
}
function Bar() {
  const T = useT(), { s, running, run, stop, undo, past, meter, set, flow } = useGame(); if (!s) return null;
  return <div className="pointer-events-auto flex items-center gap-1 rounded-md bg-under p-1.5 shadow-lg [&_:focus-visible]:outline-pad"><button className={`flex min-h-11 min-w-28 items-center justify-center gap-2 rounded px-5 text-base font-semibold ${running ? 'bg-silk text-ink' : 'bg-pad text-ink'}`} onClick={running ? stop : run}><Icon n={running ? 'stop' : 'play'} className="size-5 fill-current" />{running ? T.ui.stop : T.ui.run}</button>
    {allows(s, 'build') && <button className="bar-btn" aria-label={T.ui.undo} title={T.ui.undo} disabled={!past.length} onClick={undo}><Icon n="undo" /></button>}{allows(s, 'meter') && <button className="bar-btn" aria-label={T.ui.meter} title={T.ui.meter} aria-pressed={!!meter} onClick={() => set({ meter: meter ? null : { a: null, b: null }, wire: null, moving: null })}><Icon n="meter" /></button>}<button className="bar-btn" aria-label={T.ui.current} title={T.ui.current} aria-pressed={flow} onClick={() => set({ flow: !flow })}><Icon n="flow" /></button></div>;
}
function Notes() {
  const T = useT(), { note, lang, set, s } = useGame();
  useEffect(() => { if (!note || note.event) return; const t = setTimeout(() => useGame.setState((g) => (g.note?.id === note.id ? { note: null } : {})), note.ok ? 1900 : 8000); return () => clearTimeout(t); }, [note]);
  if (!note) return null; const p = named(lang, note.p);
  if (note.ok) return <div role="status" key={note.id} className="rise rounded bg-under px-4 py-1.5 text-sm text-white shadow">{say(lang, T.okay[note.code], p)}</div>;
  // Where no points are taken, a note is an explanation and does not look like an alarm. Damage always does.
  const e = note.event ? T.event[note.code] : null, calm = !e && !s?.scoring;
  return <div role="alert" key={note.id} className={`rise pointer-events-auto flex w-full max-w-[540px] items-start gap-2.5 rounded-md border-2 ${calm ? 'border-mask' : 'border-bad'} bg-card py-2.5 ps-4 pe-1.5 text-sm leading-relaxed shadow-lg`}><Icon n={calm ? 'info' : 'warn'} className={`mt-0.5 size-5 ${calm ? 'text-mask' : 'text-bad'}`} /><div className="flex-1">{e ? <><p className="font-semibold">{say(lang, e[0], p)}</p><p>{say(lang, e[1], p)}</p></> : say(lang, T.err[note.code], p)}</div><button className="grid size-8 shrink-0 place-items-center rounded hover:bg-wash" aria-label={T.ui.close} onClick={() => set({ note: null })}><Icon n="close" className="size-4" /></button></div>;
}
function Views() {
  const T = useT(), { view, look, zoom } = useGame(), z = (d: number) => useGame.setState({ zoom: zoom + d }), b = 'grid size-10 place-items-center hover:bg-wash aria-pressed:bg-mask aria-pressed:text-white';
  return <div className="pointer-events-auto grid overflow-hidden rounded-md bg-card shadow">{([['all', 'all'], ['breadboard', 'bread'], ['board', 'board']] as const).map(([v, i]) => <button key={v} className={b} aria-label={T.ui[v]} title={T.ui[v]} aria-pressed={view.v === v} onClick={() => look(v)}><Icon n={i as IconName} /></button>)}<button className={`${b} border-t border-line max-md:hidden`} aria-label={T.ui.zoomIn} title={T.ui.zoomIn} onClick={() => z(1)}><Icon n="plus" className="size-4" /></button><button className={`${b} max-md:hidden`} aria-label={T.ui.zoomOut} title={T.ui.zoomOut} onClick={() => z(-1)}><Icon n="minus" className="size-4" /></button></div>;
}
/** What follows a finished job: the next one of its list, or the next rung of the ladder. */
function useNext(s: Session | null): { text: string; run: () => void } | null {
  const T = useT(), { best, start, go, set } = useGame(); if (!s || s.mode === 'lab') return null;
  if (s.score && s.score.total < PASS) return null;
  const rung = (t: Tier) => ({ text: T.ui.tNext, run: () => { if (isGuided(t)) start('tier', String(t), t); else { set({ tier: t }); go('tiers'); } } });
  if (s.tier === null) { const ref = nextRef(s); return ref ? { text: T.ui.next, run: () => start(s.mode, ref) } : null; }
  if (isGuided(s.tier)) return rung((s.tier + 1) as Tier);
  const jobs = TIER_PLAY[s.tier], job = s.tier === 4 ? jobs.find((p) => !best[`fault:${p.ref}`]) : jobs[jobs.findIndex((p) => p.mode === s.mode && p.ref === s.ref) + 1];
  return job ? { text: s.tier === 4 ? T.ui.tNextJob : T.ui.next, run: () => start(job.mode, job.ref, s.tier) } : s.tier === 4 ? rung(5) : null;
}
function Done() {
  const T = useT(), { s, go, start } = useGame(), next = useNext(s); if (!s || s.status !== 'done') return null;
  const numbers = (l: [string, string | number][]) => <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">{l.map(([k, v]) => <div key={k}><dt className="text-mute">{k}</dt><dd className="text-lg font-semibold tabular-nums">{v}</dd></div>)}</dl>;
  const buttons = <div className="mt-6 grid gap-2">{next && <button className="btn-main min-h-11" onClick={next.run}>{next.text}</button>}<button className="btn" onClick={() => start(s.mode, s.ref, s.tier)}>{T.ui.again}</button><button className="btn" onClick={() => (s.tier !== null ? go('tiers') : go('list', s.mode))}>{s.tier !== null ? T.ui.tiers : T.ui.list}</button></div>;
  if (isGuided(s.tier)) return <Modal title={fill(T.ui.tDone, { n: s.tier })}><h3 className="text-sm text-mute">{T.ui.tCan}</h3><p className="mt-1 leading-relaxed">{T.tiers[s.tier].can}</p>{numbers([[T.ui.tNotes, s.notes], [T.ui.hints, s.hints]])}{buttons}</Modal>;
  const f = s.mode === 'fault' ? FAULTS.find((x) => x.id === s.ref)! : null;
  return <Modal title={s.mode === 'mission' ? T.ui.done : f ? T.ui.fixed : T.ui.graded}>
    {s.stars && <Stars n={s.stars} big />}
    {f && <p className="mt-3 leading-relaxed">{T.fault[f.id].cause}</p>}
    {s.score && <><p className="flex items-baseline gap-3"><span dir="ltr"><span className="text-5xl font-semibold tabular-nums">{s.score.total}</span> <span className="text-xl text-mute">/ 100</span></span><span className="ms-auto text-mute">{T.ui.grade}</span><span className="text-3xl font-semibold">{s.score.grade}</span></p>
      <dl className="mt-3 grid gap-1 text-sm">{s.score.rows.map((r) => <div key={r.k} className="flex justify-between"><dt>{r.k === 'needs' ? T.ui.needsRow : r.k === 'care' ? T.ui.care : T.ui.speed}</dt><dd className="tabular-nums" dir="ltr">{r.got} / {r.max}</dd></div>)}</dl>
      <ul className="mt-3 grid gap-1.5 border-t border-line pt-3 text-sm">{BRIEFS.find((b) => b.id === s.ref)!.checks.map((c, i) => { const ok = s.score!.met[i]; return <li key={c.id} className="flex gap-2"><Icon n={ok ? 'check' : 'close'} className={`mt-0.5 size-4.5 ${ok ? 'text-ok' : 'text-bad'}`} /><span>{T.check[c.id]}<span className="sr-only"> ({ok ? T.ui.passed : T.ui.failed})</span></span></li>; })}</ul></>}
    {numbers([[T.ui.time, clock(s.seconds)], [T.ui.mistakes, s.mistakes], [T.ui.burnt, s.burnt], ...(s.mode === 'exam' ? [] : [[T.ui.hints, s.hints] as [string, number]])])}
    {buttons}
  </Modal>;
}

export default function Game() {
  const T = useT(), { s, sel, wire, tab, set, ready, tick } = useGame(); useEscape();
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) tick(); }, 1000); return () => clearInterval(t); }, [tick]);
  if (!s) return null;
  const coded = allows(s, 'program'), goal = goalOf(s), show = wire || !coded ? 'parts' : tab, t = (k: 'parts' | 'prog', name: string) => <button role="tab" aria-selected={show === k} className="min-h-11 flex-1 border-b-3 border-transparent text-sm font-medium text-mute hover:text-ink aria-selected:border-mask aria-selected:text-ink" onClick={() => set({ tab: k, wire: null })}>{name}</button>;
  return <div className="game">
    <Top />
    <aside className="flex min-h-0 flex-col border-line bg-card [grid-area:panel] max-[859px]:border-t min-[860px]:border-e">{coded && <div role="tablist" className="flex shrink-0 border-b border-line">{t('parts', T.ui.parts)}{t('prog', T.ui.program)}</div>}
      <div className="min-h-0 flex-1 overflow-y-auto" key={goal?.g === 'ask' ? goal.q : show === 'prog' ? 'prog' : `${sel}${wire ? 'w' : ''}`}><Below />{show === 'prog' ? <ProgramPanel /> : <PartsPanel />}</div></aside>
    <div className="relative isolate min-h-0 min-w-0 overflow-hidden bg-[#d9c4a0] [grid-area:view]">
      <div className="absolute inset-0 isolate" dir="ltr"><Scene bench={s.bench} /></div>
      {!ready && <div role="status" className="absolute inset-0 z-30 grid place-content-center justify-items-center gap-4 bg-[#d9c4a0] text-ink"><span className="size-8 animate-spin rounded-full border-4 border-white/60 border-t-mask" />{T.ui.loading}</div>}
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between gap-2 p-2.5 sm:p-3">
        <div className="flex items-start justify-between gap-2"><div className="min-w-0 flex-1"><Task /></div><Views /></div>
        <div className="grid grid-cols-[minmax(0,1fr)] justify-items-center gap-2"><Notes /><div className="flex w-full flex-wrap items-end justify-center gap-2"><Meter /><Controls /></div><Bar /></div>
      </div>
    </div>
    <Done /><Intro />
  </div>;
}
