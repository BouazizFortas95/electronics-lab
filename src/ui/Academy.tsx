import { useState } from 'react';
import { useGame } from '../store/game';
import { LED_COLORS } from '../engine/bench';
import { LED_V, SUPPLY } from '../engine/solve';
import type { LedColor } from '../engine/types';
import { ohmText, say } from '../i18n';
import { RING, rings } from '../scene/colors';
import { Icon, LangSwitch, useT } from './common';

/** Resistor values that are sold everywhere. */
const SHOP = [22, 47, 100, 150, 220, 330, 470, 1000, 2200, 4700, 10000], GLOW: Record<LedColor, string> = { red: '#ff3b2a', yellow: '#ffc21f', green: '#28d968', blue: '#4d8dff' };
function Calculator() {
  const T = useT(), lang = useGame((s) => s.lang), [c, setC] = useState<LedColor>('red'), [i, setI] = useState(4), r = SHOP[i];
  const ma = ((SUPPLY - LED_V[c]) / r) * 1000, bad = ma > 30, light = bad ? 0 : Math.min(1, Math.sqrt(ma / 14)), code = rings(r);
  return <section className="mt-7 rounded-lg bg-mask p-5 text-silk sm:p-7 on-mask"><h2 className="text-2xl">{T.ui.calc}</h2><p className="mt-1.5 max-w-2xl leading-relaxed text-[#cfe3d9]">{T.ui.calcText}</p>
    <svg viewBox="0 0 600 150" direction="ltr" className="mt-4 w-full max-w-2xl" aria-hidden><path d="M20 80H580" stroke="#e3b341" strokeWidth={6} /><g fill="#f6faf7" fontFamily="var(--font-sans)" fontWeight={600} fontSize={22}><text x={20} y={60}>5V</text><text x={580} y={60} textAnchor="end">GND</text></g>
      <rect x={140} y={56} width={170} height={48} rx={14} fill="#dcc397" /><rect x={132} y={50} width={42} height={60} rx={14} fill="#dcc397" /><rect x={276} y={50} width={42} height={60} rx={14} fill="#dcc397" />{code.map((x, k) => <rect key={k} x={[146, 196, 226, 292][k]} y={k === 0 || k === 3 ? 50 : 56} width={13} height={k === 0 || k === 3 ? 60 : 48} fill={RING[x]} />)}
      <defs><radialGradient id="glow"><stop offset="0" stopColor={GLOW[c]} stopOpacity={0.95} /><stop offset="1" stopColor={GLOW[c]} stopOpacity={0} /></radialGradient></defs><circle cx={450} cy={80} r={70} fill="url(#glow)" opacity={light} /><circle cx={450} cy={80} r={27} fill={bad ? '#4b4742' : GLOW[c]} fillOpacity={bad ? 1 : 0.45 + light * 0.55} stroke="#f6faf7" strokeWidth={2} />{bad && <path d="M438 68l24 24M462 68l-24 24" stroke="#ff9a8f" strokeWidth={5} strokeLinecap="round" />}</svg>
    <p className="text-sm text-[#cfe3d9]">{T.ui.bands.replace('{c}', code.map((x) => T.ring[x]).join(lang === 'ar' ? '، ' : ', '))}</p>
    <div className="mt-5 grid gap-5 sm:grid-cols-2"><fieldset><legend className="mb-2 text-sm text-[#cfe3d9]">{T.ui.color}</legend><div className="flex flex-wrap gap-1.5">{LED_COLORS.map((x) => <button key={x} aria-pressed={c === x} className="btn-mask aria-pressed:border-pad aria-pressed:bg-pad aria-pressed:text-ink" onClick={() => setC(x)}>{T.color[x]}</button>)}</div></fieldset>
      <label className="grid gap-2 text-sm"><span className="flex justify-between"><span className="text-[#cfe3d9]">{T.ui.value}</span><span className="text-base font-semibold" dir="ltr">{ohmText(r)}</span></span><input type="range" dir="ltr" min={0} max={SHOP.length - 1} value={i} aria-valuetext={ohmText(r)} onChange={(e) => setI(Number(e.target.value))} className="h-8 w-full !accent-pad" /></label></div>
    <p className="mt-4 text-xl font-semibold tabular-nums" dir="ltr" style={{ textAlign: lang === 'ar' ? 'right' : 'left' }}>{say('en', T.ui.calcSum, { v: SUPPLY, f: LED_V[c], r, i: ma < 10 ? ma.toFixed(1) : Math.round(ma) })}</p>
    <p role="status" className="mt-1 flex items-center gap-2 font-medium"><Icon n={bad ? 'close' : ma > 20 || ma < 2 ? 'warn' : 'check'} className={bad ? 'size-5 text-[#ff9a8f]' : 'size-5 text-pad'} />{bad ? T.ui.calcBad : ma > 20 ? T.ui.calcHot : ma < 2 ? T.ui.calcDim : T.ui.calcOk}</p>
  </section>;
}
export default function Academy() {
  const T = useT(), go = useGame((s) => s.go);
  return <main className="mx-auto min-h-dvh max-w-4xl px-5 py-5 sm:px-8"><div className="flex justify-between"><button className="btn -ms-1" onClick={() => go('home')}><Icon n="back" className="size-4.5" />{T.ui.home}</button><LangSwitch /></div>
    <h1 className="mt-7 text-4xl font-bold">{T.ui.academy}</h1><Calculator />
    <dl className="mt-8 grid gap-x-10 md:grid-cols-2">{T.topics.map(([name, what, trap]) => <div key={name} className="border-t border-line py-5"><dt className="text-lg font-semibold">{name}</dt><dd className="mt-1 leading-relaxed">{what}</dd><dd className="mt-2 flex gap-2 text-sm leading-relaxed text-mute"><Icon n="warn" className="mt-0.5 size-4.5 text-[#a87c14]" />{trap}</dd></div>)}</dl>
    <p className="border-t border-line py-5 text-sm leading-relaxed text-mute">{T.ui.safety}</p>
  </main>;
}
