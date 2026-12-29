import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en';
import ar from '../src/i18n/ar';
import { dicts, ohms, say, stepText, termName } from '../src/i18n';
import { BRIEFS, FAULTS, MISSIONS, done } from '../src/engine/content';
import { KINDS, legsOf, termsOf } from '../src/engine/bench';

const flat = (o: object, at = ''): [string, string][] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[`${at}${k}`, v] as [string, string]] : flat(v, `${at}${k}.`)));
const E = new Map(flat(en)), A = new Map(flat(ar));
describe('translations', () => {
  it('have the same keys and the same placeholders', () => {
    expect([...A.keys()].sort()).toEqual([...E.keys()].sort());
    for (const [k, v] of E) expect((A.get(k)!.match(/\{\w+\}/g) ?? []).sort(), k).toEqual((v.match(/\{\w+\}/g) ?? []).sort());
  });
  it('cover every mission step, repair, exam and test', () => {
    for (const l of ['en', 'ar'] as const) {
      const D = dicts[l];
      for (const m of MISSIONS) { expect(D.mission[m.id].why.length, m.id).toBe(m.steps.length); m.steps.forEach((g, i) => { expect(stepText(l, { mode: 'mission', ref: m.id }, i, g), `${m.id} ${i}`).toBeTruthy(); expect(stepText(l, { mode: 'mission', ref: m.id }, i, g)).not.toMatch(/[{}]|undefined/); expect(!!D.mission[m.id].say[i], `${m.id} ${i}`).toBe(g.g === 'prog' || g.g === 'see'); }); }
      for (const f of FAULTS) expect(D.fault[f.id].hints.length, f.id).toBe(2);
      for (const c of [...FAULTS, ...BRIEFS].flatMap((x) => x.checks)) expect(D.check[c.id], c.id).toBeTruthy();
      for (const b of BRIEFS) expect(D.exam[b.id]).toBeTruthy();
      for (const k of KINDS) { expect(D.kind[k] && D.role[k] && D.thing[k], k).toBeTruthy(); for (const t of legsOf({ id: `${k}1`, kind: k, slot: 0, flip: false })) expect(termName(l, t), t).not.toMatch(/undefined/); }
      for (const t of termsOf(done('fan'))) expect(termName(l, t)).toBeTruthy();
    }
  });
  it('explain every message the engine can produce', () => {
    const bench = readFileSync('src/engine/bench.ts', 'utf8'), sim = readFileSync('src/engine/sim.ts', 'utf8');
    const fails = [...new Set([...bench.matchAll(/fail\((.*?)(?:, \{ (?:kind|a|part)|\)(?:;| :))/g)].flatMap((m) => [...m[1].matchAll(/'(\w+)'/g)].map((x) => x[1])))].filter((x) => x !== 'servo' && x !== 'motor'), oks = [...bench.matchAll(/, '(\w+)'(?:, \{ (?:part|a)|\);)/g)].map((m) => m[1]), whys = [...new Set([...sim.matchAll(/why: '(\w+)'/g)].map((m) => m[1]))];
    expect(fails.length).toBeGreaterThan(6); expect(whys.length).toBe(5);
    for (const c of fails) expect(en.err[c], c).toBeTruthy(); for (const c of ['placed', 'moved', 'flipped', 'changed', 'replaced', 'removed', 'wired', 'unwired', 'saved']) { expect(en.okay[c], c).toBeTruthy(); expect(oks.concat('saved')).toContain(c); } for (const c of whys) expect(en.event[c], c).toBeTruthy();
  });
  it('state the direction of every value inside Arabic text', () => {
    const leg = termName('ar', 'res3.1'); expect(leg).toMatch(/^\u2067.*\u2069، \u2067.*\u2069$/);
    // A guessed direction (U+2068) would find no letters outside the inner isolates and put the leg before the part.
    expect(say('ar', '{a}', { a: leg })).toBe(`\u2067${leg}\u2069`); expect(ohms('ar', 10000)).toBe('\u206610 kΩ\u2069'); expect(ohms('en', 10000)).toBe('10 kΩ');
    for (const [k, v] of flat(dicts.ar)) expect(v.replace(/\u2066[^\u2069]*\u2069/g, ''), k).not.toMatch(/\d (kΩ|Ω|mA|V|ms|°C)(?!\w)/);
  });
});
