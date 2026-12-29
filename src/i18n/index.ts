import en, { type Dict } from './en';
import ar from './ar';
import type { Kind, LedColor, Params, Part, Term } from '../engine/types';
import type { Goal } from '../engine/goals';

export type Lang = 'en' | 'ar';
/** Keeps "10 kΩ" in this order inside Arabic text, where a number and a Latin unit would otherwise swap places. */
const units = <T,>(x: T): T => (typeof x === 'string' ? x.replace(/(?:\d[\d.,]*|\{\w+\}) (?:kΩ|Ω|mA|V|ms|°C)(?![\w])/g, '\u2066$&\u2069') : Array.isArray(x) ? x.map(units) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, units(v)])) : x) as T;
export const dicts: Record<Lang, Dict> = { en, ar: units(ar) };
export const fill = (s: string, p: Params = {}) => s.replace(/\{(\w+)\}/g, (m, k) => (k in p ? String(p[k]) : m));
/**
 * Unicode isolates keep numbers, units and Latin names in one piece inside Arabic sentences. The direction is stated,
 * not guessed (U+2068): the guess skips nested isolates, so "resistor 3, leg 1" would come out back to front.
 */
const iso = (lang: Lang, v: string | number) => (lang === 'ar' ? `${/[\u0600-\u06ff]/.test(String(v)) ? '\u2067' : '\u2066'}${v}\u2069` : String(v));
export const say = (lang: Lang, s: string, p: Params = {}) => fill(s, Object.fromEntries(Object.entries(p).map(([k, v]) => [k, iso(lang, v)])));

export const ohmText = (n: number) => (n >= 1000 ? `${n / 1000} kΩ` : `${n} Ω`);
const split = (id: string) => { const m = /^([a-z]+)(\d+)$/.exec(id); return m ? { kind: m[1], n: m[2] } : { kind: id, n: '' }; };
/** "led2" becomes "LED 2". The kind is part of the id, so this also works for removed parts. */
export const partName = (lang: Lang, id: string) => { const { kind, n } = split(id); return `${dicts[lang].kind[kind] ?? kind} ${n}`; };
export const legName = (lang: Lang, t: Term) => { const [id, l] = t.split('.'); return dicts[lang].leg[`${split(id).kind}.${l}`]; };
export function termName(lang: Lang, t: Term): string {
  const T = dicts[lang].term;
  if (t.includes('.')) return say(lang, T.leg, { part: partName(lang, t.split('.')[0]), leg: legName(lang, t) });
  return t === '+' ? T.plus : t === '-' ? T.minus : t[0] === 'D' ? say(lang, T.pin, { n: t.slice(1) }) : t;
}
export const thing = (lang: Lang, kind: Kind, o: { ohms?: number; color?: LedColor } = {}) => say(lang, dicts[lang].thing[kind], { color: o.color ? dicts[lang].color[o.color] : '', ohms: ohmText(o.ohms ?? 220) }).replace(/ {2,}|[\u2066\u2067]\u2069 ?/g, ' ').trim();
export const ohms = (lang: Lang, n: number) => iso(lang, ohmText(n));
/** A part with the value that tells it from others of its kind. */
export const detail = (lang: Lang, p: Part) => (p.ohms ? ohms(lang, p.ohms) : p.color ? dicts[lang].color[p.color] : '');
/** Engine results carry raw ids. They are named just before display. */
export const named = (lang: Lang, p: Params): Params => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, k === 'part' ? partName(lang, String(v)) : k === 'a' || k === 'b' || k === 'pin' ? termName(lang, String(v)) : k === 'kind' ? dicts[lang].kind[String(v)] : k === 'role' ? dicts[lang].role[String(v)] : v]));

export function goalText(lang: Lang, g: Goal): string {
  const T = dicts[lang].goal;
  switch (g.g) {
    case 'part': return fill(T.part, { thing: thing(lang, g.kind, g) });
    case 'join': return say(lang, T.join, { a: termName(lang, g.a), b: termName(lang, g.b) });
    case 'between': return say(lang, T.between, { part: partName(lang, g.id), a: termName(lang, g.a), b: termName(lang, g.b) });
    case 'find': return say(lang, T.find, { kind: dicts[lang].kind[g.kind] });
    case 'ask': return dicts[lang].ask[g.q].q;
    default: return '';
  }
}
/** The words of a course: a guided tier or a mission. */
export const lessonOf = (lang: Lang, c: { mode: string; ref: string }) => (c.mode === 'tier' ? dicts[lang].tiers[Number(c.ref)] : dicts[lang].mission[c.ref]);
/** Title of a step: made from the goal, or written by hand for programs and things to watch. */
export const stepText = (lang: Lang, course: { mode: string; ref: string }, i: number, g: Goal) => goalText(lang, g) || lessonOf(lang, course).say[i];
