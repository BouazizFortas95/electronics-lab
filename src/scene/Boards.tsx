import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PINS, PWM } from '../engine/bench';
import { live } from '../store/game';
import { B, C, FONT, G, M, Many, mat, R, seeded, tex } from './kitlib';
import { colX, COLS, P, PIN_D, PIN_X0, PIN_Y, PIN_Z, RAIL_Z, rowZ, TOP, type V3 } from './layout';

/* ---------- bench ---------- */
const wood = () => tex('wood', 1024, 1024, (c, w, h) => { const r = seeded(7); c.fillStyle = '#dcc6a0'; c.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { c.strokeStyle = `rgba(${r() < 0.5 ? '176,142,96' : '240,224,194'},${0.08 + r() * 0.16})`; c.lineWidth = 1 + r() * 3; const y = r() * h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + r() * 26 - 13, w * 0.6, y + r() * 26 - 13, w, y); c.stroke(); } }, [3, 3]);
const matTex = () => tex('mat', 1024, 1024, (c, w) => { c.fillStyle = '#8fb3a6'; c.fillRect(0, 0, w, w); c.strokeStyle = 'rgba(246,250,247,0.42)'; for (let i = 1; i < 28; i++) { c.lineWidth = i % 4 ? 1.5 : 4; const q = (i * w) / 28; c.beginPath(); c.moveTo(q, 0); c.lineTo(q, w); c.moveTo(0, q); c.lineTo(w, q); c.stroke(); } });
export const Bench = () => <group>
  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.16, 0]} receiveShadow material={mat('#ffffff', { map: wood(), rough: 0.7 })}><planeGeometry args={[60, 60]} /></mesh>
  <R s={[14.6, 0.14, 13.6]} p={[0, -0.075, 0.7]} m={mat('#7fa598', { rough: 0.9 })} q={0.06} />
  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0.7]} receiveShadow material={mat('#ffffff', { map: matTex(), rough: 0.92 })}><planeGeometry args={[14.3, 13.3]} /></mesh>
</group>;

/* ---------- breadboard ---------- */
const W = COLS * P + 0.62, D = 6.05, K = 150;
const holeTex = () => tex('holes', Math.round(W * K), Math.round(D * K), (c, w, h) => {
  const X = (x: number) => (x + W / 2) * K, Y = (z: number) => z * K;
  c.fillStyle = '#f4f3ee'; c.fillRect(0, 0, w, h);
  const hole = (x: number, z: number) => { c.fillStyle = '#d8d6cf'; c.fillRect(X(x) - 15, Y(z) - 15, 30, 30); c.fillStyle = '#34383a'; c.fillRect(X(x) - 10, Y(z) - 10, 20, 20); };
  c.lineWidth = 6; for (const [s, col, z] of [['+', '#d0312a', RAIL_Z['+'] - 0.25], ['−', '#2a5fb4', RAIL_Z['-'] + 0.25]] as const) { c.strokeStyle = col; c.beginPath(); c.moveTo(X(colX(0)), Y(z)); c.lineTo(X(colX(COLS - 1)), Y(z)); c.stroke(); c.fillStyle = col; c.font = `700 44px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; for (const x of [-W / 2 + 0.17, W / 2 - 0.17]) c.fillText(s, X(x), Y(RAIL_Z[s === '+' ? '+' : '-'])); }
  c.fillStyle = '#dcdad2'; c.fillRect(0, Y(rowZ(0, 4) + 0.27), w, (rowZ(1, 0) - rowZ(0, 4) - 0.54) * K);
  for (let i = 0; i < COLS; i++) { hole(colX(i), RAIL_Z['+']); hole(colX(i), RAIL_Z['-']); for (const half of [0, 1] as const) for (let r = 0; r < 5; r++) hole(colX(i), rowZ(half, r)); }
  c.fillStyle = '#7b827f'; c.font = `500 25px ${FONT}`; for (let i = 0; i < COLS; i++) if (i === 0 || (i + 1) % 4 === 0) { c.fillText(String(i + 1), X(colX(i)), Y(rowZ(0, 0) - 0.27)); c.fillText(String(i + 1), X(colX(i)), Y(rowZ(1, 4) + 0.24)); }
  for (const half of [0, 1] as const) for (let r = 0; r < 5; r++) for (const x of [-W / 2 + 0.17, W / 2 - 0.17]) c.fillText('abcdefghij'[half * 5 + r], X(x), Y(rowZ(half, r)));
});
export const Breadboard = () => <group><R s={[W, TOP - 0.005, D]} p={[0, (TOP - 0.005) / 2, D / 2]} m={mat('#eceae4', { rough: 0.6 })} q={0.06} /><mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, TOP + 0.001, D / 2]} receiveShadow material={mat('#ffffff', { map: holeTex(), rough: 0.65 })}><planeGeometry args={[W - 0.06, D - 0.06]} /></mesh></group>;

/* ---------- control board ---------- */
const BW = 6.5, BD = 3.9, BX = PIN_X0 + 6 * PIN_D, BZ = PIN_Z - BD / 2 + 0.36, Y0 = 0.2;
const pcbTex = () => tex('pcb', 1300, 780, (c, w, h) => {
  const k = w / BW, r = seeded(21); c.fillStyle = '#0c5b41'; c.fillRect(0, 0, w, h);
  c.lineWidth = 7; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#177a58';
  PINS.forEach((_, i) => { const x = (PIN_X0 + i * PIN_D - BX + BW / 2) * k, to = w * 0.36 + i * 15, y = h * 0.62 - Math.abs(i - 6) * 13; c.beginPath(); c.moveTo(x, h - 70); c.lineTo(x, y + 40); c.lineTo(to + (x - to) * 0.2, y); c.lineTo(to, h * 0.42); c.stroke(); });
  for (let i = 0; i < 16; i++) { const x = r() * w, y = r() * h * 0.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 50, y + 50); c.lineTo(x + 50 + r() * 150, y + 50); c.stroke(); c.fillStyle = '#e3b341'; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); c.fillStyle = '#0c5b41'; c.beginPath(); c.arc(x, y, 3.5, 0, 7); c.fill(); }
  c.fillStyle = '#f6faf7'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 50px ${FONT}`;
  // Far enough behind the socket strip that it does not hide the names.
  PINS.forEach((p, i) => { const x = (PIN_X0 + i * PIN_D - BX + BW / 2) * k; c.fillStyle = '#0c5b41'; c.fillRect(x - 42, h - 236, 84, 56); c.fillStyle = '#f6faf7'; c.fillText(`${PWM.includes(p) ? '~' : ''}${p[0] === 'D' ? p.slice(1) : p}`, x, h - 207, PIN_D * k - 8); });
  c.strokeStyle = '#f6faf7'; c.lineWidth = 3; const a = (PIN_X0 + 4.55 * PIN_D - BX + BW / 2) * k, b = (PIN_X0 + 12.45 * PIN_D - BX + BW / 2) * k; c.beginPath(); c.moveTo(a, h - 238); c.lineTo(a, h - 248); c.lineTo(b, h - 248); c.lineTo(b, h - 238); c.stroke();
  c.textAlign = 'left'; c.font = `700 58px ${FONT}`; c.fillText('5 V LAB', w * 0.3, h * 0.13); c.font = `500 30px ${FONT}`; c.fillText('ON', w * 0.915, h * 0.31);
});
export function Board() {
  const lamp = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b6b46', emissive: '#4dff8a', emissiveIntensity: 0 }), []);
  useFrame(() => { lamp.emissiveIntensity = live.sim && !live.sim.off ? 2 : 0; });
  const pins = useMemo<V3[]>(() => PINS.map((_, i) => [PIN_X0 + i * PIN_D - BX, PIN_Y - Y0 + 0.004, PIN_Z - BZ]), []);
  return <group position={[BX, Y0, BZ]}>
    <R s={[BW, 0.12, BD]} p={[0, 0, 0]} m={mat('#0a4c36', { rough: 0.5 })} q={0.05} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.062, 0]} receiveShadow material={mat('#ffffff', { map: pcbTex(), rough: 0.42 })}><planeGeometry args={[BW - 0.04, BD - 0.04]} /></mesh>
    {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => <G key={`${x}${z}`} p={[x * (BW / 2 - 0.22), -0.02, z * (BD / 2 - 0.2)]}><C a={0.13} h={0.17} r={[0, 0, 0]} m={M.gold} noShadow /><C a={0.075} h={0.176} r={[0, 0, 0]} m={M.rubber} noShadow /></G>)}
    <B s={[13 * PIN_D + 0.1, PIN_Y - Y0 - 0.06, 0.4]} p={[0, (PIN_Y - Y0 + 0.06) / 2, PIN_Z - BZ]} m={mat('#1b1e20', { rough: 0.55 })} />
    <Many at={pins} s={[0.2, 0.012, 0.2]} m={M.rubber} />
    <R s={[2.5, 0.22, 0.72]} p={[-0.2, 0.2, -0.45]} m={M.chip} q={0.03} /><Many at={Array.from({ length: 28 }, (_, i) => [-1.32 + (i % 14) * 0.172, 0.1, i < 14 ? -0.86 : -0.04] as V3)} s={[0.07, 0.1, 0.12]} m={leadM} />
    <C a={0.05} h={0.02} p={[-1.3, 0.315, -0.45]} r={[0, 0, 0]} m={M.plasticGrey} noShadow />
    <B s={[1.05, 0.5, 1]} p={[-2.35, 0.31, -BD / 2 + 0.35]} m={leadM} /><R s={[0.86, 0.36, 0.9]} p={[-2.35, 0.31, -BD / 2 - 0.5]} m={mat('#e8ece9')} q={0.06} /><C a={0.1} h={5} p={[-2.35, 0.31, -BD / 2 - 3.3]} m={mat('#e8ece9')} />
    <R s={[0.62, 0.2, 0.28]} p={[1.75, 0.16, -0.45]} m={leadM} q={0.08} /><C a={0.2} h={0.4} p={[2.6, 0.26, -0.55]} r={[0, 0, 0]} m={mat('#3a4a52', { metal: 0.4, rough: 0.4 })} /><C a={0.2} h={0.4} p={[2.1, 0.26, -1.05]} r={[0, 0, 0]} m={mat('#3a4a52', { metal: 0.4, rough: 0.4 })} />
    <B s={[0.24, 0.1, 0.14]} p={[2.52, 0.11, -BD / 2 + 1.2]} m={lamp} noShadow />
  </group>;
}
const leadM = mat('#c9ced2', { metal: 0.9, rough: 0.3 });
