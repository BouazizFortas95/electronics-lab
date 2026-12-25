export type Kind = 'led' | 'res' | 'btn' | 'knob' | 'ldr' | 'temp' | 'buzzer' | 'servo' | 'npn' | 'diode' | 'motor';
export type LedColor = 'red' | 'yellow' | 'green' | 'blue';
/** Slots 0-11 are on the breadboard, 'S' and 'M' are the places beside the board for the servo and the motor. */
export type Slot = number | 'S' | 'M';
export interface Part { id: string; kind: Kind; slot: Slot; flip: boolean; ohms?: number; color?: LedColor; dead?: boolean }
/** A place where a wire can go: a board pin ("5V", "GND", "D3", "A0"), a rail ("+", "-") or a leg ("led1.a"). */
export type Term = string;
export interface Wire { id: string; a: Term; b: Term; color: string }

export type Val = { v: 'num'; n: number } | { v: 'raw' | 'pct' | 'deg'; pin: string } | { v: 'x' };
export type Cond = { c: 'pin'; pin: string; is: boolean } | { c: 'cmp'; a: Val; op: '<' | '>'; b: Val };
export type Block =
  | { b: 'set'; pin: string; on: boolean }
  | { b: 'pwm'; pin: string; val: Val }
  | { b: 'servo'; pin: string; val: Val }
  | { b: 'wait'; ms: number }
  | { b: 'if'; cond: Cond; then: Block[]; else: Block[] }
  | { b: 'repeat'; n: number; do: Block[] }
  | { b: 'x'; op: 'set' | 'add'; val: Val }
  | { b: 'print'; val: Val }
  | { b: 'pullup'; pin: string };
export interface Prog { start: Block[]; loop: Block[] }

export interface Bench { parts: Part[]; wires: Wire[]; prog: Prog }
/** What the player does to the bench from outside: light, warmth, fingers. */
export interface Env { light: number; temp: number; btn: Record<string, boolean>; knob: Record<string, number> }

export type Params = Record<string, string | number>;
export type Action =
  | { t: 'place'; kind: Kind; slot?: Slot; ohms?: number; color?: LedColor }
  | { t: 'move'; id: string; slot: Slot }
  | { t: 'flip'; id: string }
  | { t: 'value'; id: string; ohms?: number; color?: LedColor }
  | { t: 'replace'; id: string }
  | { t: 'remove'; id: string }
  | { t: 'wire'; a: Term; b: Term; color?: string }
  | { t: 'unwire'; id: string }
  | { t: 'prog'; prog: Prog };
export interface Result { ok: boolean; bench: Bench; code: string; p: Params }
