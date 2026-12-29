import { lazy, Suspense, useState } from 'react';
import { useGame, type Mode } from '../store/game';
import { BRIEFS, FAULTS, MISSIONS, showcase } from '../engine/content';
import { finishedTiers, TIERS } from '../engine/tiers';
import { clock, Icon, LangSwitch, Modal, SoundSwitch, Stars, useT } from './common';

const Scene = lazy(() => document.fonts.load('600 24px "Rubik Variable"').catch(() => undefined).then(() => import('../scene/Scene')));

/** A gold pad on the board. Solder covers it once its mission is finished. */
const Pad = ({ x, y, full, next }: { x: number; y: number; full: boolean; next?: boolean }) => <g>
  {next && <circle className="next" cx={x} cy={y} r={20} fill="none" stroke="#e3b341" strokeWidth={2.5} />}
  <circle cx={x} cy={y} r={14} fill="#e3b341" />{full ? <><circle cx={x} cy={y} r={11.5} fill="#c3cdca" /><circle cx={x} cy={y} r={8.5} fill="#e3e9e7" /><ellipse cx={x - 3} cy={y - 3.5} rx={3.4} ry={2.4} fill="#fff" /></> : <circle cx={x} cy={y} r={5.5} fill="#083f2e" />}
</g>;

export function Home() {
  const T = useT(), { go, start, best, tiersDone, reset, ready } = useGame(), climbed = finishedTiers(tiersDone, best).length, [ask, setAsk] = useState(false), [bench] = useState(showcase);
  const count = (m: Mode) => Object.keys(best).filter((k) => k.startsWith(m + ':')).length, next = MISSIONS.findIndex((m) => !(`mission:${m.id}` in best));
  const rows: { name: string; text: string; note: string; run: () => void }[] = [
    { name: T.ui.tiers, text: T.ui.tiersText, note: climbed ? `${climbed} / ${TIERS.length}` : '', run: () => go('tiers') },
    { name: T.ui.faults, text: T.ui.faultsText, note: count('fault') ? `${count('fault')} / ${FAULTS.length}` : '', run: () => go('list', 'fault') },
    { name: T.ui.exam, text: T.ui.examText, note: count('exam') ? `${count('exam')} / ${BRIEFS.length}` : '', run: () => go('list', 'exam') },
    { name: T.ui.lab, text: T.ui.labText, note: '', run: () => start('lab') },
    { name: T.ui.academy, text: T.ui.academyText, note: '', run: () => go('academy') },
  ];
  return <main className="grid min-h-dvh grid-rows-[36dvh_auto] lg:h-dvh lg:grid-cols-[minmax(420px,500px)_1fr] lg:grid-rows-1">
    <div className="on-mask order-2 flex flex-col bg-mask px-6 py-5 text-silk sm:px-9 lg:order-1 lg:overflow-y-auto">
      <div className="flex items-center justify-between"><LangSwitch mask /><SoundSwitch /></div>
      <div className="my-auto py-4">
        <h1 className="text-[2.900rem] leading-[1.050] font-bold tracking-tight rtl:tracking-normal">{T.ui.title}</h1>
        <p className="mt-3 max-w-[42ch] text-[15px] leading-relaxed text-[#cfe3d9]">{T.ui.subtitle}</p>
        <button className="mt-5 block w-full rounded-md bg-under px-5 pt-4 pb-3 text-start transition-colors hover:bg-[#06321f]" onClick={() => go('list', 'mission')}>
          <span className="flex items-center gap-4"><span className="flex-1"><span className="block text-xl font-semibold text-pad">{T.ui.missions}</span><span className="block text-sm text-[#cfe3d9]">{T.ui.missionsText}</span></span><Icon n="arrow" className="size-6 text-pad" /></span>
          <svg viewBox="0 0 412 44" className="mt-2 w-full rtl:-scale-x-100" aria-hidden><path d="M20 22H392" stroke="#1d7d5d" strokeWidth={6} />{MISSIONS.map((m, i) => <Pad key={m.id} x={22 + i * 40.8} y={22} full={`mission:${m.id}` in best} next={i === next} />)}</svg>
        </button>
        <ul className="mt-2 divide-y divide-trace">{rows.map((r) => <li key={r.name}><button className="flex w-full items-center gap-4 rounded px-5 py-2.5 text-start transition-colors hover:bg-under" onClick={r.run}><span className="flex-1"><span className="block font-semibold">{r.name}</span><span className="block text-sm text-[#cfe3d9]">{r.text}</span></span><span className="text-sm tabular-nums">{r.note}</span><Icon n="arrow" className="size-4.5 text-[#a9cdbd]" /></button></li>)}</ul>
        <p className="mt-4 max-w-[52ch] text-[13px] leading-relaxed text-[#cfe3d9]">{T.ui.safety}</p>
      </div>
      {Object.keys(best).length + tiersDone.length > 0 && <button className="self-start text-sm text-[#cfe3d9] underline underline-offset-4 hover:text-silk" onClick={() => setAsk(true)}>{T.ui.reset}</button>}
    </div>
    <div className="relative isolate order-1 min-h-0 bg-[#d9c4a0] lg:order-2" aria-hidden dir="ltr"><Suspense fallback={null}><div className="absolute inset-0"><Scene bench={bench} demo /></div></Suspense>{!ready && <span className="absolute inset-0 m-auto size-8 animate-spin rounded-full border-4 border-white/60 border-t-mask" />}</div>
    {ask && <Modal title={T.ui.reset} onClose={() => setAsk(false)}><p className="text-mute">{T.ui.resetAsk}</p><div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={() => setAsk(false)}>{T.ui.cancel}</button><button className="btn-main !bg-bad" onClick={() => { reset(); setAsk(false); }}>{T.ui.eraseAll}</button></div></Modal>}
  </main>;
}

const ROW = 92, SIDE = [26, 26, 58, 58, 26, 58, 58, 26, 26, 58];
/** The missions are pads on one copper trace, routed with 45 degree corners like on a real board. */
function MissionTrace() {
  const T = useT(), { start, best } = useGame(), done = (i: number) => `mission:${MISSIONS[i].id}` in best, next = MISSIONS.findIndex((_, i) => !done(i)), y = (i: number) => i * ROW + ROW / 2;
  const leg = (i: number) => { const x = SIDE[i], to = SIDE[i + 1], d = Math.abs(to - x), mid = (y(i) + y(i + 1)) / 2; return `M${x} ${y(i)}V${mid - d / 2}L${to} ${mid + d / 2}V${y(i + 1)}`; };
  return <div className="relative mt-6"><svg width={84} height={ROW * MISSIONS.length} className="absolute start-0 top-0 rtl:-scale-x-100" aria-hidden>
    <path d={`M${SIDE[0]} -40V${y(0)}`} stroke="#2a9470" strokeWidth={9} fill="none" />{MISSIONS.slice(1).map((m, i) => <path key={m.id} d={leg(i)} fill="none" stroke={done(i) ? '#e3b341' : '#1d7d5d'} strokeWidth={9} strokeLinejoin="round" />)}{MISSIONS.map((m, i) => <Pad key={m.id} x={SIDE[i]} y={y(i)} full={done(i)} next={i === next} />)}</svg>
    <ol>{MISSIONS.map((m) => <li key={m.id}><button className="flex w-full items-center gap-3 rounded-md ps-[92px] pe-3 text-start transition-colors hover:bg-under/60" style={{ height: ROW }} onClick={() => start('mission', m.id)}>
      <span className="min-w-0 flex-1"><span className="block text-lg leading-snug font-semibold">{T.mission[m.id].name}</span><span className="line-clamp-2 text-sm leading-snug text-[#cfe3d9]">{T.mission[m.id].text}</span></span><span className="shrink-0">{`mission:${m.id}` in best && <Stars n={best[`mission:${m.id}`]} />}</span></button></li>)}</ol></div>;
}
export function List() {
  const T = useT(), { list, go, start, best } = useGame();
  const items = list === 'fault' ? FAULTS.map((f) => ({ id: f.id, name: T.fault[f.id].name, text: T.fault[f.id].say, par: 0 })) : BRIEFS.map((b) => ({ id: b.id, ...T.exam[b.id], par: b.par }));
  return <div className="on-mask min-h-dvh bg-mask text-silk"><main className="mx-auto max-w-3xl px-5 py-5 sm:px-8">
    <button className="btn-mask -ms-1" onClick={() => go('home')}><Icon n="back" className="size-4.5" />{T.ui.home}</button>
    <h1 className="mt-7 text-4xl font-bold">{list === 'mission' ? T.ui.missions : list === 'fault' ? T.ui.faults : T.ui.exam}</h1>
    {list === 'mission' ? <MissionTrace /> : <ul className="mt-5 divide-y divide-trace">{items.map((x) => { const b = best[`${list}:${x.id}`]; return <li key={x.id}>
      <button className="flex w-full items-center gap-4 rounded px-3 py-4 text-start transition-colors hover:bg-under sm:gap-5" onClick={() => start(list, x.id)}>
        <span className="min-w-0 flex-1"><span className="block text-lg leading-snug font-semibold">{x.name}</span><span className="mt-0.5 block text-sm leading-relaxed text-[#cfe3d9]">{x.text}</span></span>
        <span className="shrink-0 text-end text-sm">{list === 'exam' ? (b !== undefined ? T.ui.best.replace('{n}', String(b)) : T.ui.par.replace('{t}', clock(x.par))) : b !== undefined && <Stars n={b} />}</span>
      </button></li>; })}</ul>}
  </main></div>;
}
