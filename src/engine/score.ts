import type { Bench } from './types';
import type { Brief } from './content';
import { play } from './goals';

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** One finished mission or repair. `mistakes` counts refused actions, `burnt` counts parts and boards that were overloaded. */
export interface Run { mistakes: number; burnt: number; hints: number; seconds: number; par: number }
// TODO(human): decide what a three-star run means. The body below works; replace it with your own rule.
export function stars({ mistakes, burnt, hints, seconds, par }: Run): 1 | 2 | 3 {
  if (burnt === 0 && hints === 0 && mistakes <= 2 && seconds <= par * 2) return 3;
  return burnt <= 1 && hints <= 2 && mistakes <= 5 ? 2 : 1;
}

export type RowKey = 'needs' | 'care' | 'time';
export interface Score { rows: { k: RowKey; got: number; max: number }[]; total: number; grade: string; met: boolean[] }
/** Exam result. Care and speed only count for the share of the work that was really delivered. */
export function examScore(b: Bench, brief: Brief, mistakes: number, burnt: number, seconds: number): Score {
  const met = brief.checks.map((c) => play(b, c).ok), share = met.filter(Boolean).length / met.length;
  const rows = [
    { k: 'needs' as const, max: 70, got: Math.round(70 * share) },
    { k: 'care' as const, max: 15, got: Math.round(15 * share * clamp(1 - mistakes * 0.08 - burnt * 0.25)) },
    { k: 'time' as const, max: 15, got: Math.round(15 * share * clamp(2 - seconds / brief.par)) },
  ];
  const total = rows.reduce((n, r) => n + r.got, 0);
  return { rows, total, met, grade: total >= 90 ? 'A' : total >= 80 ? 'B' : total >= 70 ? 'C' : total >= 60 ? 'D' : 'F' };
}
