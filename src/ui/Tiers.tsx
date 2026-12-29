import { foundKinds, goalOf, useGame } from '../store/game';
import { finishedTiers, isGuided, newKinds, QUESTIONS, RUNGS, TIER_CARDS, TIER_PLAY, TIERS, type Play, type Tier } from '../engine/tiers';
import { fill, partName } from '../i18n';
import { clock, Icon, LangSwitch, Modal, Stars, useT, type IconName } from './common';
import { BRIEFS } from '../engine/content';

const SYMBOL: Partial<Record<string, IconName>> = { led: 'led', res: 'res', btn: 'btn', ldr: 'ldr', servo: 'servo', transistor: 'npn', ohm: 'res', meter: 'meter' };

/** The introduction card. It opens by itself once, when its subject first appears. */
export function Intro() {
  const T = useT(), { intro, closeCard, s } = useGame(), id = intro[0]; if (!id || s?.status === 'done') return null;
  const card = T.cards[id], icon = SYMBOL[id];
  return <Modal key={id} title={card[0]} onClose={closeCard}>
    <div className="flex items-start gap-4">{icon && <span className="grid size-16 shrink-0 place-items-center rounded-md bg-under text-pad max-sm:hidden"><Icon n={icon} className="size-10" /></span>}
      <dl className="grid gap-3 leading-relaxed">{[T.ui.cardWhat, T.ui.cardWhere, T.ui.cardTrap].map((h, i) => <div key={h}><dt className={`text-sm font-semibold ${i === 2 ? 'text-bad' : 'text-mute'}`}>{h}</dt><dd>{card[i + 1]}</dd></div>)}</dl></div>
    <button className="btn-main mt-5 min-h-11 w-full" onClick={closeCard}>{T.ui.gotIt}</button>
  </Modal>;
}

/** The question of a guided step. Wrong answers explain themselves, and the right one waits for "Continue". */
export function Question({ q }: { q: string }) {
  const T = useT(), { tried, answer, goOn } = useGame(), { options, right } = QUESTIONS[q], solved = tried.includes(right), last = tried.at(-1);
  return <div className="mt-2.5">
    <div className="grid gap-1.5">{options.map((o) => { const used = tried.includes(o), good = used && o === right; return <button key={o} disabled={used || solved} onClick={() => answer(o)} className={`flex min-h-10 items-center gap-2.5 rounded-md border px-3 py-1.5 text-start text-sm font-medium transition-colors disabled:opacity-100! ${good ? 'border-ok bg-[#e3f3ea] text-ok' : used ? 'border-line bg-wash text-mute line-through decoration-mute/60' : solved ? 'border-line text-mute' : 'border-[#9fb3aa] hover:border-mask hover:bg-wash'}`}><span className="flex-1">{T.ask[q].options[o]}</span>{used && <Icon n={good ? 'check' : 'close'} className="size-4.5" />}</button>; })}</div>
    <div role="status">{last && <p key={last} className="rise mt-2.5 text-sm leading-relaxed">{T.ask[q].say[last]}</p>}</div>
    {solved && <button autoFocus className="btn-main rise mt-2.5 w-full sm:w-auto sm:px-8!" onClick={goOn}>{T.ui.goOn}</button>}
  </div>;
}

/** While a part is searched, the panel lists the places and not the names. It also works without a mouse. */
export function Places() {
  const T = useT(), { s, found, lang } = useGame(); if (!s) return null;
  const known = foundKinds(s), parts = s.bench.parts.toSorted((a, b) => Number(a.slot) - Number(b.slot));
  return <section className="px-4 py-4"><h2 className="mb-1 text-[15px]">{T.ui.places}</h2><p className="mb-3 text-sm leading-relaxed text-mute">{T.ui.placesText}</p>
    <ul className="grid gap-1.5">{parts.map((p) => <li key={p.id}><button className="btn w-full !justify-start text-start" onClick={() => found(p.id)}><span className="min-w-0 flex-1">{fill(T.ui.place, { n: Number(p.slot) + 1 })}</span>{known.includes(p.kind) && <span className="flex items-center gap-1.5 text-[13px] text-ok"><Icon n="check" className="size-4" />{partName(lang, p.id)}</span>}</button></li>)}</ul></section>;
}

/** The four measurements of the clinic. The first one that is not in order shows where to look. */
export function Rungs() {
  const T = useT(), { s, climb } = useGame(); if (!s || s.mode !== 'fault' || !s.guide) return null;
  const at = RUNGS.findIndex((r) => !s.log[r]);
  return <section className="border-b border-line px-4 py-4"><h2 className="mb-1 text-[15px]">{T.ui.rungs}</h2><p className="mb-3 text-sm leading-relaxed text-mute">{T.ui.rungsText}</p>
    <ol className="relative grid gap-3 before:absolute before:start-[13px] before:top-3 before:bottom-5 before:w-0.5 before:bg-line">{RUNGS.map((id, i) => {
      const [title, how, tip] = T.rung[id], state = s.log[id], late = at >= 0 && i > at, text = state === undefined ? how : state ? '' : tip;
      return <li key={id} className="relative flex items-start gap-3">
        <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full border-2 text-[13px] font-semibold tabular-nums ${state ? 'border-ok bg-ok text-white' : state === false ? 'border-bad bg-bad text-white' : 'border-line bg-card text-mute'}`}>{state === undefined ? i + 1 : <Icon n={state ? 'check' : 'close'} className="size-4" />}</span>
        <div className="min-w-0 flex-1 pt-0.5"><h3 className="text-sm leading-snug">{title}<span className="sr-only"> {state === undefined ? T.ui.rungOpen : state ? T.ui.rungOk : T.ui.rungBad}</span></h3><div role="status">{text && <p className={`mt-0.5 text-sm leading-relaxed ${state === false ? '' : 'text-mute'}`}>{text}</p>}</div></div>
        {!state && <button className="btn-small" disabled={late} title={late ? T.ui.rungLow : undefined} aria-label={`${T.ui.rungGo}: ${title}`} onClick={() => climb(id)}>{T.ui.rungGo}</button>}
      </li>; })}</ol></section>;
}

/** On narrow screens a question sits below the bench, so the bench and the run button stay in view. */
export function Below() {
  const T = useT(), { s } = useGame(), goal = goalOf(s); if (!s || goal?.g !== 'ask') return null;
  return <section className="border-b border-line px-4 py-4 min-[860px]:hidden"><p className="text-sm leading-relaxed text-mute">{T.tiers[Number(s.ref)].why[s.step]}</p><Question q={goal.q} /></section>;
}

/** Shows what a tier hides. The rules of the tier stay the same. */
export function ShowAll() {
  const T = useT(), { s, showAll } = useGame();
  return s?.strict && s.tier ? <div className="border-t border-line px-4 py-1.5"><button className="min-h-10 text-start text-sm font-medium text-mask underline underline-offset-4" onClick={showAll}>{T.ui.tFull}</button></div> : null;
}

const SOFT = 'text-[#cfe3d9]';
/** The ladder: six gold pads on one copper trace. Nothing is locked: progress only decides which pad is suggested. */
export default function Tiers() {
  const T = useT(), { tier, tiersDone, best, go, set, start } = useGame(), done = finishedTiers(tiersDone, best), next = TIERS.find((t) => !done.includes(t));
  return <div className="on-mask min-h-dvh bg-mask text-silk"><main className="mx-auto max-w-3xl px-5 py-5 sm:px-8">
    <div className="flex justify-between"><button className="btn-mask -ms-1" onClick={() => go('home')}><Icon n="back" className="size-4.5" />{T.ui.home}</button><LangSwitch mask /></div>
    <h1 className="mt-7 text-4xl font-bold">{T.ui.tiers}</h1>
    <p className={`mt-2 max-w-2xl leading-relaxed ${SOFT}`}>{T.ui.tiersHint}</p><p className="mt-1.5 max-w-2xl leading-relaxed">{T.ui.tiersFree}</p>
    <div className="mt-4 mb-6 flex flex-wrap items-center gap-x-5 gap-y-2"><button className="btn-mask" onClick={() => start('lab')}>{T.ui.tFullLab}</button><span className={`text-sm ${SOFT}`}>{fill(T.ui.tCount, { n: done.length, of: TIERS.length })}</span></div>
    <ol>{TIERS.map((t) => { const open = t === tier, ok = done.includes(t); return <li key={t} className="relative ps-14 pb-2.5 sm:ps-16">
      {t < 5 && <span aria-hidden className={`absolute start-[18px] top-9 -bottom-3 w-2 ${ok ? 'bg-pad' : 'bg-trace'}`} />}
      <span aria-hidden className="absolute start-0 top-3 grid size-11 place-items-center rounded-full bg-pad">{t === next && <span className="next-pad absolute -inset-1.5 rounded-full border-[2.5px] border-pad" />}<span className={`grid place-items-center rounded-full text-lg font-bold tabular-nums ${ok ? 'size-9 bg-solder text-ink' : 'size-7.5 bg-under text-silk'}`}>{t}</span></span>
      <section className={`rounded-md transition-colors ${open ? 'bg-under' : 'hover:bg-under/60'}`}>
        <h2><button aria-expanded={open} onClick={() => set({ tier: t })} className="flex min-h-17 w-full items-center gap-3 rounded-md px-4 py-2.5 text-start">
          <span className="min-w-0 flex-1"><span className="sr-only">{fill(T.ui.tierN, { n: t })}. </span><span className="block text-lg leading-snug font-semibold">{T.tiers[t].name}</span><span className={`block text-sm font-normal ${SOFT}`}>{T.tiers[t].who}</span></span>
          <span className={`shrink-0 text-end text-sm max-sm:max-w-24 ${t === next ? 'font-semibold' : `font-normal ${SOFT}`}`}>{ok ? <span className="flex items-center gap-1.5"><Icon n="check" className="size-4.5" /><span className="max-sm:sr-only">{T.ui.tFinished}</span></span> : t === next ? T.ui.tNextUp : t === 0 || done.includes((t - 1) as Tier) ? '' : fill(T.ui.tAfter, { n: t - 1 })}</span>
          <Icon n="down" className={`size-4.5 shrink-0 text-[#a9cdbd] transition-transform ${open ? 'rotate-180' : ''}`} />
        </button></h2>
        {open && <Details t={t} />}
      </section></li>; })}</ol>
    <Intro />
  </main></div>;
}

function Details({ t }: { t: Tier }) {
  const T = useT(), { start, best, openCard } = useGame(), D = T.tiers[t], kinds = newKinds(t), groups = [...new Set(TIER_PLAY[t].map((p) => p.mode))];
  const head = 'text-sm font-semibold text-pad', label = (p: Play) => (p.mode === 'mission' ? T.mission[p.ref] : p.mode === 'fault' ? { name: T.fault[p.ref].name, text: T.fault[p.ref].say } : T.exam[p.ref]);
  const note = (p: Play) => { const b = best[`${p.mode}:${p.ref}`]; return p.mode === 'exam' ? (b === undefined ? T.ui.par.replace('{t}', clock(BRIEFS.find((x) => x.id === p.ref)!.par)) : fill(T.ui.best, { n: b })) : b !== undefined && <Stars n={b} />; };
  return <div className="grid gap-5 px-4 pt-1 pb-5">
    <dl className="grid gap-x-8 gap-y-4 leading-relaxed sm:grid-cols-2">{[[T.ui.tGoal, D.goal], [T.ui.tSimple, D.simple]].map(([h, x]) => <div key={h}><dt className={head}>{h}</dt><dd>{x}</dd></div>)}</dl>
    {kinds.length > 0 && <div><h3 className={head}>{T.ui.tDevs}</h3><ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1.5">{kinds.map((k) => <li key={k} className="flex items-center gap-2 text-sm"><Icon n={k} className="size-6 text-[#a9cdbd]" />{T.kind[k]}</li>)}</ul></div>}
    <div><h3 className={head}>{T.ui.tCards}</h3><ul className="mt-2 flex flex-wrap gap-2">{TIER_CARDS[t].map((c) => <li key={c}><button className="btn-mask" onClick={() => openCard(c)}><Icon n="info" className="size-4 text-pad" />{T.cards[c][0]}</button></li>)}</ul></div>
    {isGuided(t) ? <div><p className={`mb-3 text-sm leading-relaxed ${SOFT}`}>{T.ui.tCalm}</p><button className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-pad px-10 text-[15px] font-semibold text-ink transition-colors hover:bg-[#f1cb68] sm:w-auto" onClick={() => start('tier', String(t), t)}>{T.ui.tStart}</button></div>
      : groups.map((m) => <div key={m}><h3 className="text-base">{m === 'mission' ? T.ui.missions : m === 'fault' ? T.ui.faults : T.ui.exam}</h3>
        <ul className="mt-1 divide-y divide-trace">{TIER_PLAY[t].filter((p) => p.mode === m).map((p) => { const x = label(p); return <li key={p.ref}><button className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-4 rounded px-2 py-3 text-start transition-colors hover:bg-mask/60" onClick={() => start(p.mode as 'mission', p.ref, t)}><span className="min-w-0 flex-1"><span className="block font-semibold">{x.name}</span><span className={`block text-sm leading-relaxed ${SOFT}`}>{x.text}</span></span><span className={`shrink-0 text-end text-sm ${SOFT}`}>{note(p)}</span></button></li>; })}</ul></div>)}
  </div>;
}
