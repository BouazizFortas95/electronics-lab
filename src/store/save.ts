import type { Bench } from '../engine/types';
import { TIER_CARDS, TIERS, type Tier } from '../engine/tiers';
import type { Lang } from '../i18n';

export interface Saved { lang?: Lang; sound: boolean; best: Record<string, number>; lab: Bench | null; tier: Tier; tiersDone: Tier[]; cards: string[] }
const isTier = (t: unknown): t is Tier => TIERS.includes(t as Tier);
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const CARDS = TIERS.flatMap((t) => TIER_CARDS[t]);

/**
 * Reads a saved game of any release. Version 1.0 knew nothing about tiers, and a file may be damaged:
 * whatever is missing or makes no sense gets a safe default, and the rest is kept.
 */
export function upgradeSave(raw: unknown): Saved {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, lab = s.lab as Bench | null | undefined;
  return {
    ...(s.lang === 'ar' || s.lang === 'en' ? { lang: s.lang } : {}),
    sound: typeof s.sound === 'boolean' ? s.sound : true,
    best: Object.fromEntries(Object.entries(s.best && typeof s.best === 'object' ? s.best : {}).filter((x): x is [string, number] => Number.isFinite(x[1]))),
    lab: lab && [lab.parts, lab.wires, lab.prog?.start, lab.prog?.loop].every(Array.isArray) ? lab : null,
    tier: isTier(s.tier) ? s.tier : 0,
    tiersDone: [...new Set(list(s.tiersDone).filter(isTier))],
    cards: [...new Set(list(s.cards).filter((c): c is string => CARDS.includes(c as string)))],
  };
}
