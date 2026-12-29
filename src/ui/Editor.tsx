import { useEffect, useState, type ReactNode } from 'react';
import type { Bench, Block, Cond, Prog, Val } from '../engine/types';
import { ANALOG, DIGITAL, nets, PWM, wiresAt } from '../engine/bench';
import { insert, listAt, move, removeAt, sketch, update, uses, type Path } from '../engine/blocks';
import { allows, type Setting } from '../engine/tiers';
import { live, useGame } from '../store/game';
import { fill, say, termName } from '../i18n';
import { Icon, Rich, useT } from './common';
import { ShowAll } from './Tiers';

const EDGE: Record<Block['b'], string> = { set: '#1d7d5d', pwm: '#1d7d5d', servo: '#1d7d5d', pullup: '#1d7d5d', wait: '#8a9a94', if: '#d39a1c', repeat: '#d39a1c', x: '#3a6fb0', print: '#3a6fb0' };
const NEW = ['set', 'wait', 'if', 'repeat', 'pwm', 'servo', 'print', 'xset', 'xadd', 'pullup'] as const;
/** The tier decides which blocks, values and sections are offered. Blocks that are already in a program always stay visible. */
const useAllowed = () => { const s = useGame((g) => g.s); return (k: Setting) => !s || allows(s, k); };
const NEEDS = (k: (typeof NEW)[number]): Setting => (k === 'set' || k === 'wait' ? 'program' : k === 'xset' || k === 'xadd' ? 'x' : k);
/** A new block starts with a pin that already has a wire, so it does something at once. */
function make(k: (typeof NEW)[number], b: Bench): Block {
  const n = nets(b), read = uses(b.prog).read, first = (l: string[], or = l[0]) => l.find((p) => wiresAt(b, p).length && !read.has(p)) ?? or, at = (kind: string, leg: string[], l: string[], or: string) => l.find((p) => b.parts.some((x) => x.kind === kind && leg.some((g) => n(`${x.id}.${g}`) === n(p)))) ?? or;
  const btn = at('btn', ['1', '2'], DIGITAL, 'D2');
  switch (k) {
    case 'set': return { b: 'set', pin: first(DIGITAL.filter((p) => p !== btn), 'D3'), on: true }; case 'pwm': return { b: 'pwm', pin: first(PWM), val: { v: 'num', n: 50 } }; case 'servo': return { b: 'servo', pin: at('servo', ['s'], DIGITAL, 'D9'), val: { v: 'num', n: 90 } };
    case 'wait': return { b: 'wait', ms: 500 }; case 'if': return { b: 'if', cond: { c: 'pin', pin: btn, is: true }, then: [], else: [] }; case 'repeat': return { b: 'repeat', n: 3, do: [] };
    case 'xset': return { b: 'x', op: 'set', val: { v: 'num', n: 0 } }; case 'xadd': return { b: 'x', op: 'add', val: { v: 'num', n: 1 } }; case 'print': return { b: 'print', val: { v: 'raw', pin: first(ANALOG) } }; case 'pullup': return { b: 'pullup', pin: btn };
  }
}

/** Number box that lets you type freely and only passes on values the block can take. */
function Num({ n, on, min, max, label }: { n: number; on: (n: number) => void; min: number; max: number; label: string }) {
  const [text, setText] = useState(String(n)); useEffect(() => { if (Number(text) !== n) setText(String(n)); }, [n]);
  return <input className="slot w-[4.6em] text-center tabular-nums" dir="ltr" inputMode="numeric" aria-label={label} value={text} onChange={(e) => { const t = e.target.value.replace(/[^\d-]/g, ''), v = Number(t); setText(t); if (t && Number.isInteger(v) && v >= min && v <= max) on(v); }}
    onBlur={() => { const v = Math.max(min, Math.min(max, Math.round(Number(text) || 0))); setText(String(v)); if (v !== n) on(v); }} />;
}
const Pin = ({ pin, list, on }: { pin: string; list: string[]; on: (p: string) => void }) => { const lang = useGame((s) => s.lang), T = useT(); return <select className="slot" aria-label={T.ui.pins} value={pin} onChange={(e) => on(e.target.value)}>{list.map((p) => <option key={p} value={p}>{termName(lang, p)}</option>)}</select>; };
const READ = ['raw', 'pct', 'deg'] as const;
const Readings = ({ now }: { now?: string }) => { const T = useT(), lang = useGame((s) => s.lang), ok = useAllowed(), list = READ.filter((r) => ok(r) || now === r); return !!list.length && <optgroup label={T.ui.readings}>{list.flatMap((r) => ANALOG.map((p) => <option key={r + p} value={`${r}:${p}`}>{say(lang, T.block[r], { pin: p })}</option>))}</optgroup>; };
const keyOf = (v: Val) => (v.v === 'num' || v.v === 'x' ? v.v : `${v.v}:${v.pin}`);
const valOf = (k: string): Val => { const [v, pin] = k.split(':'); return v === 'num' ? { v, n: 0 } : v === 'x' ? { v } : { v: v as 'raw', pin }; };
/** A number, the box x or a reading of a pin. */
function Value({ val, on, min = -9999, max = 9999 }: { val: Val; on: (v: Val) => void; min?: number; max?: number }) {
  const T = useT(), ok = useAllowed();
  return <span className="inline-flex max-w-full flex-wrap items-center gap-1">{val.v === 'num' && <Num n={val.n} min={min} max={max} on={(n) => on({ v: 'num', n })} label={T.ui.number} />}
    {/* Beside a number box this menu is only an arrow: its text would repeat what the box shows. */}
    <span className="relative inline-grid min-w-0"><select className={`slot ${val.v === 'num' ? 'w-8 appearance-none !text-transparent [&_*]:text-ink' : ''}`} aria-label={T.ui.value} value={keyOf(val)} onChange={(e) => on(valOf(e.target.value))}><option value="num">{T.ui.number}</option><Readings now={val.v} />{(ok('x') || val.v === 'x') && <option value="x">{T.ui.box}</option>}</select>{val.v === 'num' && <Icon n="down" className="pointer-events-none absolute start-2 top-1/2 size-4 -translate-y-1/2" />}</span></span>;
}
/** One question in two forms: is a pin high, or is a value below or above another. */
function Question({ c, on }: { c: Cond; on: (c: Cond) => void }) {
  const T = useT(), lang = useGame((s) => s.lang), ok = useAllowed();
  const left = <select className="slot" aria-label={T.ui.value} value={c.c === 'pin' ? c.pin : keyOf(c.a)} onChange={(e) => { const k = e.target.value; on(DIGITAL.includes(k) ? { c: 'pin', pin: k, is: c.c === 'pin' ? c.is : true } : { c: 'cmp', a: valOf(k), op: c.c === 'cmp' ? c.op : '<', b: c.c === 'cmp' ? c.b : { v: 'num', n: k.startsWith('deg') ? 30 : k.startsWith('pct') ? 50 : 400 } }); }}>
    <optgroup label={T.ui.pins}>{DIGITAL.map((p) => <option key={p} value={p}>{termName(lang, p)}</option>)}</optgroup><Readings now={c.c === 'cmp' ? c.a.v : ''} />{(ok('x') || (c.c === 'cmp' && c.a.v === 'x')) && <option value="x">{T.ui.box}</option>}{c.c === 'cmp' && c.a.v === 'num' && <option value="num">{T.ui.number}</option>}</select>;
  return c.c === 'pin' ? <Rich text={T.block.cpin} with={{ pin: left, level: <select className="slot" aria-label={T.ui.value} value={String(c.is)} onChange={(e) => on({ ...c, is: e.target.value === 'true' })}><option value="true">{T.ui.high}</option><option value="false">{T.ui.low}</option></select> }} />
    : <Rich text={T.block.ccmp} with={{ a: left, op: <select className="slot" aria-label={T.ui.value} value={c.op} onChange={(e) => on({ ...c, op: e.target.value as '<' })}><option value="<">{T.ui.below}</option><option value=">">{T.ui.above}</option></select>, b: <Value val={c.b} on={(b) => on({ ...c, b })} /> }} />;
}

function Row({ block: b, path, of, run }: { block: Block; path: Path; of: number; run: Block | null }) {
  const T = useT(), { edit, s } = useGame(), prog = s!.bench.prog, i = path.at(-1) as number, here = path.join('.');
  const put = (x: Block) => edit(update(prog, path, x)), to = (sel: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(sel)?.focus());
  const go = (by: -1 | 1) => { edit(move(prog, path, by)); const at = i + by, still = by < 0 ? at > 0 : at < of - 1; to(`[data-at="${[...path.slice(0, -1), at].join('.')}"] > .row [data-do="${still ? by : -by}"]`); };
  const text = (): ReactNode => {
    switch (b.b) {
      case 'set': return <Rich text={T.block.set} with={{ pin: <Pin pin={b.pin} list={DIGITAL} on={(pin) => put({ ...b, pin })} />, state: <select className="slot" aria-label={`${T.ui.on} / ${T.ui.off}`} value={String(b.on)} onChange={(e) => put({ ...b, on: e.target.value === 'true' })}><option value="true">{T.ui.on}</option><option value="false">{T.ui.off}</option></select> }} />;
      case 'pwm': return <Rich text={T.block.pwm} with={{ pin: <Pin pin={b.pin} list={PWM} on={(pin) => put({ ...b, pin })} />, val: <Value val={b.val} min={0} max={100} on={(val) => put({ ...b, val })} /> }} />;
      case 'servo': return <Rich text={T.block.servo} with={{ pin: <Pin pin={b.pin} list={DIGITAL} on={(pin) => put({ ...b, pin })} />, val: <Value val={b.val} min={0} max={180} on={(val) => put({ ...b, val })} /> }} />;
      case 'wait': return <Rich text={T.block.wait} with={{ ms: <Num n={b.ms} min={0} max={60000} on={(ms) => put({ ...b, ms })} label="ms" /> }} />;
      case 'if': return <Rich text={T.block.if} with={{ cond: <Question c={b.cond} on={(cond) => put({ ...b, cond })} /> }} />;
      case 'repeat': return <Rich text={T.block.repeat} with={{ n: <Num n={b.n} min={0} max={1000} on={(n) => put({ ...b, n })} label={T.ui.number} /> }} />;
      case 'x': return <Rich text={b.op === 'add' ? T.block.xadd : T.block.xset} with={{ val: <Value val={b.val} on={(val) => put({ ...b, val })} /> }} />;
      case 'print': return <Rich text={T.block.print} with={{ val: <Value val={b.val} on={(val) => put({ ...b, val })} /> }} />;
      case 'pullup': return <Rich text={T.block.pullup} with={{ pin: <Pin pin={b.pin} list={DIGITAL} on={(pin) => put({ ...b, pin })} /> }} />;
    }
  };
  const small = 'grid h-8 w-6.5 place-items-center rounded text-mute hover:bg-wash hover:text-ink disabled:opacity-25';
  return <li className="brick" data-at={here} data-now={run === b} style={{ '--edge': EDGE[b.b] } as React.CSSProperties}>
    <div className="row flex items-start gap-1 rounded-e py-1 ps-2.5 pe-0.5"><div className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] leading-snug">{text()}</div>
      <div className="flex shrink-0"><button data-do="-1" className={small} disabled={i === 0} aria-label={T.ui.up} onClick={() => go(-1)}><Icon n="up" className="size-4" /></button><button data-do="1" className={small} disabled={i === of - 1} aria-label={T.ui.down} onClick={() => go(1)}><Icon n="down" className="size-4" /></button>
        <button className={small} aria-label={T.ui.erase} onClick={() => { edit(removeAt(prog, path)); to(`[data-add="${path.slice(0, -1).join('.')}"]`); }}><Icon n="close" className="size-4" /></button></div></div>
    {b.b === 'if' && <div className="grid gap-1.5 pb-2 ps-3 pe-1"><Blocks path={[...path, 'then']} run={run} /><p className="text-[13px] font-medium">{T.ui.otherwise}</p><Blocks path={[...path, 'else']} run={run} /></div>}
    {b.b === 'repeat' && <div className="pb-2 ps-3 pe-1"><Blocks path={[...path, 'do']} run={run} /></div>}
  </li>;
}
/** A list of blocks with a place to add one at its end. */
function Blocks({ path, run }: { path: Path; run: Block | null }) {
  const T = useT(), { s, edit } = useGame(), bench = s!.bench, list = listAt(bench.prog, path), ok = useAllowed(), [open, setOpen] = useState(false), key = path.join('.');
  const close = () => { setOpen(false); requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-add="${key}"]`)?.focus()); };
  return <div className="grid min-w-0 gap-1.5">{list.length > 0 && <ol className="grid min-w-0 gap-1.5">{list.map((b, i) => <Row key={i} block={b} path={[...path, i]} of={list.length} run={run} />)}</ol>}
    {open ? <div className="rise rounded border border-line bg-wash p-1.5" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}><div className="grid gap-1">{NEW.filter((k) => ok(NEEDS(k))).map((k, i) => { const b = make(k, bench); return <button key={k} autoFocus={i === 0} className="brick min-h-8 px-2.5 py-1 text-start text-[13px] font-medium hover:bg-lit" style={{ '--edge': EDGE[b.b] } as React.CSSProperties} onClick={() => { edit(insert(bench.prog, path, list.length, b)); close(); }}>{T.pal[k]}</button>; })}</div><button className="mt-1 min-h-8 px-2 text-[13px] font-medium text-mute underline underline-offset-4" onClick={close}>{T.ui.cancel}</button></div>
      : <button data-add={key} className="flex min-h-8 items-center gap-1.5 justify-self-start rounded px-1.5 text-[13px] font-medium text-mask hover:bg-wash" onClick={() => setOpen(true)}><Icon n="plus" className="size-4" />{T.ui.addBlock}</button>}
  </div>;
}
export function ProgramPanel() {
  const T = useT(), { s } = useGame(), ok = useAllowed(), [code, setCode] = useState(false); useGame((x) => x.pulse); if (!s) return null;
  const run = live.sim?.at ?? null, lines = live.sim?.lines.slice(-6) ?? [], tab = (on: boolean, text: string) => <button role="tab" aria-selected={code === on} className="min-h-8 flex-1 rounded px-2 text-[13px] font-medium aria-selected:bg-card aria-selected:shadow-sm" onClick={() => setCode(on)}>{text}</button>;
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-4 px-4 py-4">
    <div role="tablist" className="flex rounded bg-wash p-0.5">{tab(false, T.ui.blocks)}{tab(true, T.ui.sketch)}</div>
    {code ? <div><p className="mb-2 text-[13px] text-mute">{T.ui.sketchText}</p><pre dir="ltr" tabIndex={0} className="overflow-x-auto rounded bg-under p-3 text-start font-mono text-xs leading-relaxed text-silk">{sketch(s.bench.prog)}</pre></div>
      : <>{(ok('start') || s.bench.prog.start.length > 0) && <section><h2 className="mb-1.5 text-[15px]">{T.ui.start}</h2><Blocks path={['start']} run={run} /></section>}<section><h2 className="mb-1.5 text-[15px]">{T.ui.forever}</h2><Blocks path={['loop']} run={run} /></section></>}
    {ok('print') && <section><h2 className="mb-1.5 text-[15px]">{T.ui.messages}</h2>{lines.length ? <ol className="rounded bg-under px-3 py-2 text-sm text-silk tabular-nums" dir="ltr">{lines.map((l) => <li key={l.n}>{l.text}</li>)}</ol> : <p className="text-[13px] text-mute">{T.ui.noMessages}</p>}</section>}
    <div className="-mx-4 -mb-4"><ShowAll /></div>
  </div>;
}
export type { Prog };
export { fill };
