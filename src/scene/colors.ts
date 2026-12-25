export const WIRE: Record<string, string> = { red: '#d6322a', black: '#23282b', yellow: '#f0b81a', green: '#2f9d52', blue: '#2e73cf', orange: '#ee7b20', white: '#f1f1ec', purple: '#8b50c2' };
/** Rings on a resistor: two digits, the number of zeros, and gold for 5 % accuracy. */
export const RING = ['#1c1a19', '#7a4524', '#d0312a', '#f08421', '#f2c91f', '#2f9e4a', '#2f6fc9', '#8248b8', '#8d9194', '#f3f3ef', '#c9a13a'];
export const rings = (ohms: number) => { const s = String(ohms); return [Number(s[0]), Number(s[1] ?? 0), Math.max(0, s.length - 2), 10]; };
