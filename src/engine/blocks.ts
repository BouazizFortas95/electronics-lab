import type { Block, Cond, Prog, Val } from './types';

/** Address of a block or a list, for example ['loop', 2, 'then', 0]. */
export type Path = (string | number)[];
type Tree = Record<string | number, unknown>;
const dig = (p: Prog, path: Path) => path.reduce<unknown>((o, k) => (o as Tree)?.[k], p);
export const listAt = (p: Prog, path: Path) => (dig(p, path) ?? []) as Block[];
export const blockAt = (p: Prog, path: Path) => dig(p, path) as Block | undefined;
/** Copy with one place replaced. Everything beside the path is shared with the old program. */
const put = <T>(o: T, path: Path, v: unknown): T => {
  if (!path.length) return v as T;
  const copy = (Array.isArray(o) ? [...o] : { ...o }) as Tree; copy[path[0]] = put(copy[path[0]], path.slice(1), v); return copy as T;
};
export const update = (p: Prog, path: Path, b: Block) => put(p, path, b);
export const insert = (p: Prog, list: Path, i: number, b: Block) => put(p, list, listAt(p, list).toSpliced(i, 0, b));
export const removeAt = (p: Prog, path: Path) => put(p, path.slice(0, -1), listAt(p, path.slice(0, -1)).toSpliced(path.at(-1) as number, 1));
export function move(p: Prog, path: Path, by: -1 | 1): Prog {
  const at = path.at(-1) as number, list = path.slice(0, -1), l = listAt(p, list), to = at + by;
  return to < 0 || to >= l.length ? p : put(p, list, l.with(at, l[to]).with(to, l[at]));
}
export const count = (l: Block[]): number => l.reduce((n, b) => n + 1 + (b.b === 'if' ? count(b.then) + count(b.else) : b.b === 'repeat' ? count(b.do) : 0), 0);

/** Which pins the program writes and reads. The board sets their direction from this. */
export function uses(p: Prog) {
  const out = new Set<string>(), read = new Set<string>(), analog = new Set<string>(), servo = new Set<string>(), up = new Set<string>(); let x = false, print = false;
  const val = (v: Val) => { if (v.v === 'x') x = true; else if (v.v !== 'num') analog.add(v.pin); };
  const walk = (l: Block[]) => l.forEach((b) => {
    if (b.b === 'set' || b.b === 'pwm' || b.b === 'servo') out.add(b.pin);
    if (b.b === 'servo') servo.add(b.pin); if (b.b === 'pullup') up.add(b.pin); if (b.b === 'print') print = true; if (b.b === 'x') x = true;
    if ('val' in b) val(b.val);
    if (b.b === 'if') { if (b.cond.c === 'pin') read.add(b.cond.pin); else { val(b.cond.a); val(b.cond.b); } walk(b.then); walk(b.else); }
    if (b.b === 'repeat') walk(b.do);
  });
  walk(p.start); walk(p.loop);
  return { out, read, analog, servo, up, x, print };
}

/** The same program as an Arduino sketch. */
export function sketch(p: Prog): string {
  const u = uses(p), n = (pin: string) => (pin[0] === 'D' ? pin.slice(1) : pin);
  const val = (v: Val): string => (v.v === 'num' ? String(v.n) : v.v === 'x' ? 'x' : v.v === 'raw' ? `analogRead(${v.pin})` : v.v === 'pct' ? `analogRead(${v.pin}) * 100L / 1023` : `(analogRead(${v.pin}) * 5.0 / 1023 - 0.5) * 100`);
  const cond = (c: Cond) => (c.c === 'pin' ? `digitalRead(${n(c.pin)}) == ${c.is ? 'HIGH' : 'LOW'}` : `${val(c.a)} ${c.op} ${val(c.b)}`);
  const lines = (l: Block[], d: string): string[] => l.flatMap((b) => {
    switch (b.b) {
      case 'set': return [`${d}digitalWrite(${n(b.pin)}, ${b.on ? 'HIGH' : 'LOW'});`];
      case 'pwm': return [`${d}analogWrite(${n(b.pin)}, constrain(${val(b.val)}, 0, 100) * 255 / 100);`];
      case 'servo': return [`${d}servo${n(b.pin)}.write(constrain(${val(b.val)}, 0, 180));`];
      case 'wait': return [`${d}delay(${b.ms});`];
      case 'pullup': return u.out.has(b.pin) ? [] : [`${d}pinMode(${n(b.pin)}, INPUT_PULLUP);`];
      case 'x': return [`${d}x ${b.op === 'add' ? '+=' : '='} ${val(b.val)};`];
      case 'print': return [`${d}Serial.println(${val(b.val)});`];
      case 'repeat': return [`${d}for (int i${d.length / 2} = 0; i${d.length / 2} < ${b.n}; i${d.length / 2}++) {`, ...lines(b.do, d + '  '), `${d}}`];
      case 'if': return [`${d}if (${cond(b.cond)}) {`, ...lines(b.then, d + '  '), ...(b.else.length ? [`${d}} else {`, ...lines(b.else, d + '  ')] : []), `${d}}`];
    }
  });
  const servos = [...u.servo].sort(), order = (s: Set<string>) => [...s].sort((a, b) => a.localeCompare(b));
  return [
    ...(servos.length ? ['#include <Servo.h>', '', ...servos.map((s) => `Servo servo${n(s)};`)] : []), ...(u.x ? ['int x = 0;'] : []), ...(servos.length || u.x ? [''] : []),
    'void setup() {', ...order(u.out).filter((x) => !u.servo.has(x)).map((x) => `  pinMode(${n(x)}, OUTPUT);`), ...servos.map((s) => `  servo${n(s)}.attach(${n(s)});`),
    ...order(u.read).filter((x) => !u.out.has(x) && !u.up.has(x)).map((x) => `  pinMode(${n(x)}, INPUT);`), ...(u.print ? ['  Serial.begin(9600);'] : []), ...lines(p.start, '  '), '}', '',
    'void loop() {', ...lines(p.loop, '  '), '}',
  ].join('\n');
}
