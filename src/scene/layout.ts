import * as THREE from 'three';
import type { Bench, Part, Slot, Term } from '../engine/types';
import { LEGS, partOf, PINS } from '../engine/bench';

export type V3 = [number, number, number];
/** Distance between two holes, and the height of the breadboard. */
export const P = 0.42, TOP = 0.5, COLS = 24;
export const colX = (c: number) => (c - (COLS - 1) / 2) * P;
export const RAIL_Z = { '+': 0.42, '-': 0.84 } as Record<string, number>;
/** Rows a-e and f-j. The legs sit in the front row of each half, so the free holes behind them stay in sight. */
export const rowZ = (half: 0 | 1, r: number) => (half ? 4.02 : 1.5) + r * P;
export const PIN_Z = -0.95, PIN_X0 = -4.66, PIN_D = 0.44, PIN_Y = 0.62;
const LEAD_Z = -0.7, LEAD_Y = 0.42;
export const SERVO: V3 = [2.75, 0, -2.75], MOTOR: V3 = [4.5, 0, -2.75];

export const slotAt = (s: Slot) => (typeof s !== 'number' ? null : { half: (s < 6 ? 0 : 1) as 0 | 1, col: (s % 6) * 4 });
export const slotPos = (s: Slot): V3 => { const q = slotAt(s); return q ? [colX(q.col), TOP, rowZ(q.half, 4)] : s === 'S' ? SERVO : MOTOR; };
/** Column of a leg inside its slot. */
const legCol = (p: Part, leg: string) => { const l = LEGS[p.kind], i = l.indexOf(leg), c = l.length === 2 ? i * 2 : i; return p.flip ? 2 - c : c; };
export function termPos(b: Bench, t: Term): V3 {
  if (t === '+' || t === '-') return [0, TOP, RAIL_Z[t]];
  if (!t.includes('.')) return [PIN_X0 + PINS.indexOf(t) * PIN_D, PIN_Y, PIN_Z];
  const [id, leg] = t.split('.'), p = partOf(b, id); if (!p) return [0, 0, 0];
  const q = slotAt(p.slot); if (q) return [colX(q.col + legCol(p, leg)), TOP, rowZ(q.half, 4)];
  const i = LEGS[p.kind].indexOf(leg); return p.kind === 'servo' ? [SERVO[0] - P + i * P, LEAD_Y, LEAD_Z] : [MOTOR[0] - P / 2 + (p.flip ? 1 - i : i) * P, LEAD_Y, LEAD_Z];
}
const ROWS = [1, 0, 2];
/** The hole each wire end sits in. Ends on a rail go to the free hole nearest to the other end. */
export function holes(b: Bench): Map<string, [V3, V3]> {
  const used = new Map<Term, number>(), rail: Record<string, Set<number>> = { '+': new Set(), '-': new Set() }, out = new Map<string, [V3, V3]>();
  const spot = (t: Term, other: Term): V3 => {
    if (t === '+' || t === '-') {
      const both = other === '+' || other === '-', x = both ? colX(21) : termPos(b, other)[0], order = Array.from({ length: COLS }, (_, i) => i).sort((p, q) => Math.abs(colX(p) - x) - Math.abs(colX(q) - x)), c = order.find((i) => !rail[t].has(i))!;
      rail[t].add(c); return [colX(c), TOP, RAIL_Z[t]];
    }
    const n = used.get(t) ?? 0; used.set(t, n + 1); const p = termPos(b, t), part = partOf(b, t.split('.')[0]), q = part && slotAt(part.slot);
    return q ? [p[0], TOP, rowZ(q.half, ROWS[n % 3])] : part ? [p[0], p[1], p[2] + n * 0.1] : p;
  };
  for (const w of b.wires) out.set(w.id, [spot(w.a, w.b), spot(w.b, w.a)]);
  return out;
}
export type Path = THREE.CubicBezierCurve3;
export function curves(b: Bench): Map<string, Path> {
  const h = holes(b);
  return new Map(b.wires.map((w, i) => {
    const [p, q] = h.get(w.id)!, a = new THREE.Vector3(...p), c = new THREE.Vector3(...q), d = a.distanceTo(c), up = 0.55 + d * 0.27 + (i % 3) * 0.14, side = ((i % 4) - 1.5) * 0.1;
    return [w.id, new THREE.CubicBezierCurve3(a, new THREE.Vector3(a.x + side, a.y + up, a.z), new THREE.Vector3(c.x + side, c.y + up, c.z), c)];
  }));
}
