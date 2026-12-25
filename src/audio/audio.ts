/** All sound is synthesised with Web Audio, so the game ships no audio files. */
let ctx: AudioContext | null = null, out: GainNode, on = true;
export const setSound = (v: boolean) => { on = v; if (ctx) out.gain.setTargetAtTime(v ? 0.45 : 0, ctx.currentTime, 0.05); };
/** Browsers only allow sound after a user gesture, so this runs from clicks. */
function ac() {
  if (!ctx) try { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.45; out.connect(ctx.destination); } catch { return null; }
  void ctx!.resume(); return ctx;
}
function tone(f: number, at: number, len: number, type: OscillatorType, vol: number, slide = f) {
  const t = ctx!.currentTime + at, o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(slide, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len);
}
function click(at: number, len: number, freq: number, vol: number) {
  const buf = ctx!.createBuffer(1, Math.ceil(ctx!.sampleRate * len), ctx!.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.6; g.gain.value = vol;
  s.connect(f).connect(g).connect(out); s.start(ctx!.currentTime + at);
}
/** The buzzer on the bench: one steady tone, switched on and off. */
let beep: GainNode | null = null;
export function buzz(v: boolean) {
  if (v && (!on || !ac())) return;
  if (!ctx || (!v && !beep)) return;
  if (!beep) { const o = ctx.createOscillator(); beep = ctx.createGain(); beep.gain.value = 0; o.type = 'square'; o.frequency.value = 2300; o.connect(beep).connect(out); o.start(); }
  beep.gain.setTargetAtTime(v ? 0.05 : 0, ctx.currentTime, 0.008);
}
export type Sfx = 'place' | 'plug' | 'unplug' | 'save' | 'error' | 'step' | 'lost' | 'win' | 'power' | 'burn' | 'trip';
export function sfx(n: Sfx) {
  if (!on || !ac()) return;
  if (n === 'place') { click(0, 0.06, 500, 1); tone(120, 0, 0.12, 'sine', 0.4, 60); }
  if (n === 'plug') { click(0, 0.05, 1300, 0.8); click(0.08, 0.03, 3000, 0.9); }
  if (n === 'unplug') click(0, 0.05, 1800, 0.7);
  if (n === 'save') click(0, 0.03, 2600, 0.8);
  if (n === 'power') { click(0, 0.03, 2600, 0.8); tone(520, 0.03, 0.1, 'sine', 0.18, 780); }
  if (n === 'error') { tone(210, 0, 0.16, 'triangle', 0.35, 150); tone(150, 0.14, 0.2, 'triangle', 0.35, 105); }
  if (n === 'step') { tone(880, 0, 0.09, 'sine', 0.2); tone(1320, 0.08, 0.16, 'sine', 0.2); }
  if (n === 'lost') tone(420, 0, 0.35, 'sine', 0.3, 140);
  if (n === 'burn') { click(0, 0.09, 3200, 1.2); click(0.05, 0.6, 5200, 0.5); }
  if (n === 'trip') { click(0, 0.05, 900, 1.2); tone(330, 0.03, 0.35, 'triangle', 0.3, 70); }
  if (n === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.45, 'triangle', 0.22));
}
