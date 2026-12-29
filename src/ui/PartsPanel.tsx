import { useEffect, useMemo, type ReactNode } from 'react';
import type { Bench, Kind, Part, Slot, Term } from '../engine/types';
import { freeSlot, KINDS, LED_COLORS, legsOf, OHMS, partOf, PINS, RAILS, SLOTS, wiresAt } from '../engine/bench';
import { focus } from '../engine/goals';
import { allows, offers } from '../engine/tiers';
import { canMove, goalOf, isGiven, live, useGame } from '../store/game';
import { detail, legName, ohms, ohmText, partName, say, termName } from '../i18n';
import { WIRE } from '../scene/colors';
import { Icon, useLanding, useT, type IconName } from './common';
import { Places, Rungs, ShowAll } from './Tiers';

const Title = ({ children, className = 'text-[15px]' }: { children: ReactNode; className?: string }) => { const ref = useLanding<HTMLHeadingElement>(); return <h2 ref={ref} tabIndex={-1} className={className}>{children}</h2>; };
export const milli = (a: number) => { const m = Math.abs(a) * 1000; return `${m < 0.05 ? 0 : m < 10 ? m.toFixed(1) : Math.round(m)} mA`; };
const Swatch = ({ c }: { c: string }) => <span className="h-1.5 w-5 shrink-0 rounded-full border border-black/25" style={{ background: WIRE[c] ?? WIRE.white }} />;

/** Every place a wire can go, as buttons. This is the keyboard and phone version of clicking a hole. */
export function Holes({ b, on, skip }: { b: Bench; on: (t: Term) => void; skip?: Term }) {
  const { lang, s, wire } = useGame(), T = useT(), hot = useMemo(() => focus(b, goalOf(s), wire), [b, s, wire]);
  const pins = PINS.filter((t) => !s || (t[0] === 'D' ? allows(s, 'program') : t[0] !== 'A' || allows(s, 'analog')));
  const chip = (t: Term, text: string) => <button key={t} className="chip" data-hot={hot.includes(t)} disabled={t === skip} aria-label={termName(lang, t)} onClick={() => on(t)}>{text}</button>;
  return <div className="grid gap-3"><div><h3 className="mb-1.5 text-[13px] text-mute">{T.ui.pinsOf}</h3><div className="flex flex-wrap gap-1">{RAILS.map((t) => chip(t, termName(lang, t)))}{pins.map((t) => chip(t, termName(lang, t)))}</div></div>
    {b.parts.map((p) => <div key={p.id}><h3 className="mb-1.5 text-[13px] text-mute">{partName(lang, p.id)}</h3><div className="flex flex-wrap gap-1">{legsOf(p).map((t) => chip(t, legName(lang, t)))}</div></div>)}</div>;
}

function Leg({ t, b }: { t: Term; b: Bench }) {
  const T = useT(), { lang, act, touch, s } = useGame(), hot = focus(b, goalOf(s)).includes(t), wires = wiresAt(b, t), volts = live.sim?.volts(t), build = !!s && allows(s, 'build');
  return <li className="border-t border-line py-2 first:border-0"><div className="flex items-center gap-2"><span className={`flex-1 rounded text-sm font-medium ${hot ? '-mx-1.5 bg-lit px-1.5 py-0.5' : ''}`}>{legName(lang, t)}</span>{volts !== undefined && <span className="text-[13px] text-mute tabular-nums" dir="ltr">{Math.abs(volts).toFixed(1)} V</span>}
    {build && <button className="btn-small" onClick={() => touch(t)} aria-label={`${T.ui.startWire}: ${termName(lang, t)}`}><Icon n="plus" className="size-3.5" />{T.ui.startWire}</button>}</div>
    {wires.map((w) => <div key={w.id} className="mt-1 flex items-center gap-2 text-[13px] text-mute"><Swatch c={w.color} /><span className="min-w-0 flex-1">{termName(lang, w.a === t ? w.b : w.a)}</span>{build && !isGiven(s, w.id) && <button className="min-h-8 px-1 font-medium text-ink underline underline-offset-4" onClick={() => act({ t: 'unwire', id: w.id })}>{T.ui.unplug}</button>}</div>)}</li>;
}
const Reading = ({ name, value }: { name: string; value: string }) => <div><dt className="text-[13px] text-mute">{name}</dt><dd className="text-lg font-semibold tabular-nums" dir="ltr">{value}</dd></div>;
function Inspector({ p, b }: { p: Part; b: Bench }) {
  const T = useT(), { lang, act, set, s } = useGame(), legs = legsOf(p), sim = live.sim, build = !!s && allows(s, 'build'), free = build && !isGiven(s, p.id);
  const pick = (on: boolean, key: string, text: ReactNode, run: () => void) => <button key={key} aria-pressed={on} className={`chip ${on ? '!border-mask !bg-mask !text-white' : ''}`} onClick={run}>{text}</button>;
  return <div className="grid gap-4 px-4 py-4"><div className="flex items-start gap-3"><Icon n={p.kind as IconName} className="mt-0.5 size-7 text-mask" /><div className="flex-1"><Title key={p.id} className="text-lg leading-tight">{partName(lang, p.id)}</Title><p className="text-[13px] text-mute">{T.role[p.kind]}</p></div><button className="icon-btn -me-2 -mt-1.5" aria-label={T.ui.close} onClick={() => set({ sel: null })}><Icon n="close" /></button></div>
    {p.dead && <div className="flex items-center gap-3 rounded border border-bad/40 bg-[#fbeaea] py-1.5 ps-3 pe-1.5 text-sm font-medium text-bad"><span className="flex-1">{T.ui.broken}</span><button className="btn-small" onClick={() => act({ t: 'replace', id: p.id })}>{T.ui.replace}</button></div>}
    {sim && !p.dead ? <dl className="flex gap-8">{legs.length === 2 && <Reading name={T.ui.across} value={`${Math.abs(sim.volts(legs[0]) - sim.volts(legs[1])).toFixed(2)} V`} />}<Reading name={T.ui.through} value={milli(sim.live.amps[p.id] ?? 0)} /></dl> : !p.dead && <p className="text-[13px] text-mute">{T.ui.runFirst}</p>}
    {!free && p.ohms !== undefined && <dl><Reading name={T.ui.value} value={ohmText(p.ohms)} /></dl>}
    {free && p.ohms !== undefined && <div><h3 className="mb-1.5 text-[13px] text-mute">{T.ui.value}</h3><div className="flex gap-1">{OHMS.map((o) => pick(p.ohms === o, String(o), ohms(lang, o), () => p.ohms !== o && act({ t: 'value', id: p.id, ohms: o })))}</div></div>}
    {free && p.color && <div><h3 className="mb-1.5 text-[13px] text-mute">{T.ui.color}</h3><div className="flex flex-wrap gap-1">{LED_COLORS.map((c) => pick(p.color === c, c, T.color[c], () => p.color !== c && act({ t: 'value', id: p.id, color: c })))}</div></div>}
    <div><h3 className="text-[13px] text-mute">{T.ui.legs}</h3><ul>{legs.map((t) => <Leg key={t} t={t} b={b} />)}</ul></div>
    {build && <div className="flex flex-wrap gap-1.5">{free && <button className="btn-small" onClick={() => act({ t: 'flip', id: p.id })}>{T.ui.turnRound}</button>}<button className="btn-small" disabled={!canMove(b, p.id)} onClick={() => set({ moving: p.id, wire: null })}>{T.ui.move}</button>{free && <button className="btn-small" onClick={() => act({ t: 'remove', id: p.id })}>{T.ui.remove}</button>}</div>}
  </div>;
}

export function PartsPanel() {
  const T = useT(), { s, sel, wire, moving, lang, act, set, touch } = useGame(); useGame((x) => x.pulse);
  if (!s) return null;
  if (goalOf(s)?.g === 'find') return <Places />;
  const build = allows(s, 'build'), b = s.bench, goal = goalOf(s), part = partOf(b, sel), w = b.wires.find((x) => x.id === sel);
  if (wire) return <div className="rise grid gap-3 px-4 py-4"><Title key="wire" className="text-[15px] leading-snug">{say(lang, T.ui.wireFrom, { a: termName(lang, wire) })}</Title><Holes b={b} on={touch} skip={wire} /><button className="btn justify-self-start" onClick={() => set({ wire: null })}>{T.ui.cancel}</button></div>;
  if (moving) return <div className="rise grid gap-3 px-4 py-4"><Title key="move">{T.ui.moveTo}</Title><p className="text-sm text-mute">{partName(lang, moving)}</p><div className="grid grid-cols-6 gap-1" dir="ltr">{Array.from({ length: SLOTS }, (_, i) => i as Slot).map((x) => <button key={x} className="chip !px-0 tabular-nums" disabled={b.parts.some((p) => p.slot === x)} onClick={() => act({ t: 'move', id: moving, slot: x })}>{Number(x) + 1}</button>)}</div><button className="btn justify-self-start" onClick={() => set({ moving: null })}>{T.ui.cancel}</button></div>;
  if (part) return <Inspector key={part.id} p={part} b={b} />;
  if (w) return <div className="grid gap-4 px-4 py-4"><div className="flex items-start gap-3"><div className="flex-1"><Title key={w.id} className="flex items-center gap-2.5 text-lg"><Swatch c={w.color} />{T.ui.wire}</Title></div><button className="icon-btn -me-2 -mt-1.5" aria-label={T.ui.close} onClick={() => set({ sel: null })}><Icon n="close" /></button></div>
    <ul className="grid gap-1 text-sm">{[w.a, w.b].map((t) => <li key={t}>{termName(lang, t)}</li>)}</ul>{live.sim ? <dl><Reading name={T.ui.through} value={milli(live.sim.live.wire[w.id] ?? 0)} /></dl> : <p className="text-[13px] text-mute">{T.ui.runFirst}</p>}{build && !isGiven(s, w.id) && <button className="btn justify-self-start" onClick={() => act({ t: 'unwire', id: w.id })}>{T.ui.unplug}</button>}</div>;
  const add = (kind: Kind) => { const g = goal?.g === 'part' && goal.kind === kind ? { ohms: goal.ohms, color: goal.color } : {}; const old = goal?.g === 'part' && partOf(b, goal.id); if (goal?.g === 'part' && old && old.kind === kind) act({ t: 'value', id: old.id, ...g }); else act({ t: 'place', kind, ...g }); };
  // On a phone only the top of this list is in view, so a wiring step brings the wire ends up there.
  const first = innerWidth < 860 && (goal?.g === 'join' || goal?.g === 'between'), holes = build && <section key="wire" className="border-t border-line px-4 py-3 first:border-t-0"><h2 className="mb-2 text-[15px]">{T.ui.startWire}</h2><Holes b={b} on={touch} /></section>;
  return <div>
    <Rungs />
    {first && holes}
    {build && <section className="border-t border-line px-4 pt-4 pb-3 first:border-t-0"><Title key="add">{T.ui.addPart}</Title><ul className="mt-1.5 grid grid-cols-2 gap-x-1">{KINDS.filter((k) => offers(s, k)).map((k) => { const want = goal?.g === 'part' && goal.kind === k, none = freeSlot(b, k) === undefined; return <li key={k}><button title={T.role[k]} disabled={none} onClick={() => add(k)} className={`flex min-h-10 w-full items-center gap-2.5 rounded px-2 text-start text-sm font-medium transition-colors hover:bg-wash ${want ? 'bg-lit hover:bg-[#ffe6a0]' : ''}`}><Icon n={k as IconName} className="size-5.5 text-mask" /><span className="min-w-0 leading-tight">{T.kind[k].replace(/^ال/, '')}</span></button></li>; })}</ul></section>}
    <section className="border-t border-line px-4 py-3 first:border-t-0"><h2 className="mb-1 text-[15px]">{T.ui.onBench}</h2>{b.parts.length ? <ul>{b.parts.map((p) => <li key={p.id}><button className="-mx-2 flex min-h-9 w-[calc(100%+1rem)] items-center gap-2.5 rounded px-2 text-start text-sm hover:bg-wash" onClick={() => set({ sel: p.id })}><Icon n={p.kind as IconName} className="size-5 text-ink" /><span className="flex-1 font-medium">{partName(lang, p.id)}</span><span className={p.dead ? 'text-[13px] font-medium text-bad' : 'text-[13px] text-mute'}>{p.dead ? T.ui.broken : detail(lang, p)}</span></button></li>)}</ul> : <p className="text-[13px] text-mute">{T.ui.noParts}</p>}</section>
    <section className="border-t border-line px-4 py-3"><h2 className="mb-1 text-[15px]">{T.ui.wires}</h2>{b.wires.length ? <ul>{b.wires.map((x) => <li key={x.id}><button className="-mx-2 flex min-h-9 w-[calc(100%+1rem)] items-center gap-2.5 rounded px-2 py-1 text-start text-[13px] leading-snug hover:bg-wash" onClick={() => set({ sel: x.id })}><Swatch c={x.color} /><span>{termName(lang, x.a)}<br />{termName(lang, x.b)}</span></button></li>)}</ul> : <p className="text-[13px] text-mute">{T.ui.noWires}</p>}</section>
    {!first && holes}
    <ShowAll />
  </div>;
}
export const useEscape = () => useEffect(() => {
  const k = (e: KeyboardEvent) => {
    const g = useGame.getState(), field = (e.target as HTMLElement).closest?.('input,select,textarea');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !field) { e.preventDefault(); g.undo(); return; }
    if (e.key !== 'Escape') return; if (g.wire) g.set({ wire: null }); else if (g.moving) g.set({ moving: null }); else if (g.meter) g.set({ meter: null }); else g.set({ sel: null });
  };
  window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
}, []);
