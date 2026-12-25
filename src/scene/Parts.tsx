import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { Part } from '../engine/types';
import { ohmText } from '../i18n';
import { live, useGame } from '../store/game';
import { B, C, FONT, G, geo, Label, M, mat, R, tex } from './kitlib';
import { P, type V3 } from './layout';
import { RING, rings } from './colors';

const UP: V3 = [0, 0, 0], leadM = mat('#c9ced2', { metal: 0.9, rough: 0.3 }), black = mat('#1b1e20', { rough: 0.5 }), beige = mat('#dcc397', { rough: 0.6 });
/** Straight legs under a part, from the hole to `h`. */
const Leg = ({ x, h, z = 0 }: { x: number; h: number; z?: number }) => <C a={0.026} h={h} p={[x, h / 2, z]} r={UP} m={leadM} seg={8} />;
const Lead = ({ a, b }: { a: V3; b: V3 }) => { const [p, q, l] = useMemo(() => { const u = new THREE.Vector3(...a), v = new THREE.Vector3(...b), d = v.clone().sub(u); return [u.clone().add(v).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), d.length()]; }, [a, b]); return <mesh position={p} quaternion={q} material={leadM} castShadow geometry={geo('lead', () => new THREE.CylinderGeometry(0.026, 0.026, 1, 8))} scale={[1, l, 1]} />; };
const Sign = ({ x, text }: { x: number; text: string }) => <Label text={text} s={[0.26, 0.26]} p={[x, 0.006, 0.33]} r={[-Math.PI / 2, 0, 0]} fg={text === '+' ? '#c02a22' : '#23282b'} size={1} />;

const glowTex = () => tex('glow', 128, 128, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.25, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
/** Light and motion effects. Hit tests look at hidden meshes too, so an effect must refuse them or it swallows clicks on the holes around it. */
const miss = () => null;
const LED = { red: ['#a81c15', '#ff2a1c'], yellow: ['#c98f0a', '#ffc400'], green: ['#17803a', '#16f062'], blue: ['#1d4fb0', '#2f7bff'] } as const;
function Led({ p }: { p: Part }) {
  const [body, light] = LED[p.color ?? 'red'], halo = useRef<THREE.Sprite>(null);
  const lens = useMemo(() => new THREE.MeshStandardMaterial({ color: p.dead ? '#4b4742' : body, roughness: 0.22, transparent: true, opacity: p.dead ? 0.95 : 0.88, emissive: light, emissiveIntensity: 0 }), [p.dead, body, light]);
  const shine = useMemo(() => new THREE.SpriteMaterial({ map: glowTex(), color: light, depthWrite: false, transparent: true, opacity: 0 }), [light]);
  useFrame(() => { const v = p.dead ? 0 : Math.sqrt((live.sim?.bright(p.id) ?? 0) / 100); lens.emissiveIntensity = v * 0.85; shine.opacity = v * 0.85; halo.current!.visible = v > 0.01; });
  const x = p.flip ? 2 * P : 0, y = p.flip ? 0 : 2 * P;
  return <group>
    <Lead a={[x, 0, 0]} b={[P + (x - P) * 0.32, 0.6, 0]} /><Lead a={[y, 0, 0]} b={[P + (y - P) * 0.32, 0.6, 0]} /><Sign x={x} text="+" /><Sign x={y} text="−" />
    <G p={[P, 0.58, 0]}><C a={0.36} h={0.09} p={[0, 0.045, 0]} r={UP} m={lens} /><C a={0.3} h={0.36} p={[0, 0.26, 0]} r={UP} m={lens} /><mesh position={[0, 0.44, 0]} material={lens} castShadow geometry={geo('dome', () => new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2))} />
      <sprite ref={halo} raycast={miss} position={[0, 0.42, 0.1]} scale={[2.7, 2.7, 1]} material={shine} visible={false} /></G>
  </group>;
}
const Res = ({ p }: { p: Part }) => <group><Leg x={0} h={0.42} /><Leg x={2 * P} h={0.42} />
  <G p={[P, 0.42, 0]}><C a={0.026} h={2 * P + 0.05} r={[0, 0, Math.PI / 2]} m={leadM} seg={8} /><C a={0.135} h={0.42} r={[0, 0, Math.PI / 2]} m={beige} />{[-0.24, 0.24].map((x) => <C key={x} a={0.165} h={0.14} p={[x, 0, 0]} r={[0, 0, Math.PI / 2]} m={beige} />)}
    {rings(p.ohms!).map((c, i) => <C key={i} a={i === 0 || i === 3 ? 0.169 : 0.14} h={0.055} p={[[-0.24, -0.1, 0.03, 0.24][i], 0, 0]} r={[0, 0, Math.PI / 2]} m={mat(RING[c], { rough: 0.5 })} noShadow />)}</G>
  <Label text={ohmText(p.ohms!)} s={[1.05, 0.26]} p={[P, 0.006, 0.33]} r={[-Math.PI / 2, 0, 0]} fg="#4a5450" size={0.95} /></group>;

const press = (id: string, v: boolean) => { const g = useGame.getState(); if (!g.running) return false; g.setEnv({ btn: { ...g.env.btn, [id]: v } }); return true; };
function Btn({ p }: { p: Part }) {
  const cap = useRef<THREE.Group>(null);
  useFrame(() => { const down = useGame.getState().env.btn[p.id] && live.sim; cap.current!.position.y += ((down ? 0.4 : 0.5) - cap.current!.position.y) * 0.4; });
  const down = (e: ThreeEvent<PointerEvent>) => { if (!press(p.id, true)) return; e.stopPropagation(); const up = () => { press(p.id, false); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }; window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); };
  return <group><Leg x={0} h={0.2} /><Leg x={2 * P} h={0.2} /><R s={[1.02, 0.3, 0.86]} p={[P, 0.25, 0]} m={black} q={0.04} /><B s={[0.94, 0.02, 0.78]} p={[P, 0.41, 0]} m={leadM} />
    <group ref={cap} position={[P, 0.5, 0]} onPointerDown={down}><C a={0.27} h={0.26} r={UP} m={mat('#e9edeb', { rough: 0.45 })} /></group></group>;
}
function Knob({ p }: { p: Part }) {
  const top = useRef<THREE.Group>(null);
  useFrame(() => { const v = useGame.getState().env.knob[p.id] ?? 50, a = -((v / 100) * 270 - 135) * (Math.PI / 180) * (p.flip ? -1 : 1); top.current!.rotation.y = a; });
  const down = (e: ThreeEvent<PointerEvent>) => {
    const g = useGame.getState(); if (!g.running) return; e.stopPropagation();
    const x0 = e.clientX, y0 = e.clientY, v0 = g.env.knob[p.id] ?? 50, controls = (g as unknown as { hold?: (v: boolean) => void }).hold; controls?.(true);
    const mv = (m: PointerEvent) => useGame.getState().setEnv({ knob: { ...useGame.getState().env.knob, [p.id]: Math.round(Math.max(0, Math.min(100, v0 + (m.clientX - x0 - (m.clientY - y0)) * 0.6))) } });
    const up = () => { controls?.(false); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }; window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  return <group>{[0, P, 2 * P].map((x) => <Leg key={x} x={x} h={0.2} />)}<R s={[1.16, 0.36, 0.86]} p={[P, 0.3, 0]} m={mat('#2b63ad', { rough: 0.5 })} q={0.05} />
    <group ref={top} position={[P, 0.48, 0]} onPointerDown={down}><C a={0.38} b={0.4} h={0.34} p={[0, 0.17, 0]} r={UP} m={mat('#f0f2ef', { rough: 0.5 })} seg={28} /><B s={[0.07, 0.02, 0.3]} p={[0, 0.35, -0.2]} m={mat('#c02a22')} noShadow /></group></group>;
}
const ldrTex = () => tex('ldr', 128, 128, (c, w) => { c.fillStyle = '#e9a13b'; c.beginPath(); c.arc(w / 2, w / 2, w / 2, 0, 7); c.fill(); c.strokeStyle = '#8c2f1d'; c.lineWidth = 7; c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i <= 6; i++) { const y = 26 + i * 12.6, l = i % 2 ? 98 : 30; c.lineTo(l, y); c.lineTo(l, y + 6); } c.stroke(); });
const Ldr = () => <group><Lead a={[0, 0, 0]} b={[P - 0.14, 0.52, 0]} /><Lead a={[2 * P, 0, 0]} b={[P + 0.14, 0.52, 0]} /><G p={[P, 0.6, 0]} r={[0.35, 0, 0]}><C a={0.36} h={0.12} r={UP} m={mat('#efe4c8', { rough: 0.5 })} /><mesh position={[0, 0.064, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat('#ffffff', { map: ldrTex(), rough: 0.3 })} geometry={geo('ldrf', () => new THREE.CircleGeometry(0.31, 28))} /></G></group>;
/** Three-legged black case with a flat front, as used for transistors and temperature sensors. */
function To92({ p, text }: { p: Part; text: string }) {
  const g = useMemo(() => { const s = new THREE.Shape(); s.absarc(0, 0, 0.38, -Math.PI * 0.2, Math.PI * 1.2, false); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.62, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2); }, []);
  const back = p.flip; // From behind only the round side is visible, so the print tells which way it sits.
  return <group>{[-1, 0, 1].map((i) => <Lead key={i} a={[P + i * P, 0, 0]} b={[P + i * 0.16, 0.42, 0]} />)}<G p={[P, 0.4, 0]} r={[0, back ? Math.PI : 0, 0]}><mesh geometry={g} material={p.dead ? mat('#3b332d', { rough: 0.95 }) : black} castShadow /><Label text={text} s={[0.54, 0.34]} p={[0, 0.33, 0.226]} fg="#dfe5e2" size={0.85} /></G><Label text={text.split('\n')[0]} s={[0.72, 0.24]} p={[P, 0.006, 0.33]} r={[-Math.PI / 2, 0, 0]} fg="#4a5450" size={0.95} /></group>;
}
const Diode = ({ p }: { p: Part }) => <group><Leg x={0} h={0.36} /><Leg x={2 * P} h={0.36} /><G p={[P, 0.36, 0]}><C a={0.026} h={2 * P + 0.05} r={[0, 0, Math.PI / 2]} m={leadM} seg={8} /><C a={0.17} h={0.56} r={[0, 0, Math.PI / 2]} m={black} /><C a={0.174} h={0.09} p={[p.flip ? -0.18 : 0.18, 0, 0]} r={[0, 0, Math.PI / 2]} m={mat('#dfe3e4')} noShadow /></G></group>;
function Buzzer({ p }: { p: Part }) {
  const wave = useRef<THREE.Group>(null), t = useRef(0), ring = useMemo(() => new THREE.MeshBasicMaterial({ color: '#0c5b41', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }), []);
  useFrame((_, dt) => { const on = (live.sim?.live.amps[p.id] ?? 0) > 0.012; t.current = on ? (t.current + dt * 1.7) % 1 : 0; wave.current!.visible = on; wave.current!.scale.setScalar(1 + t.current * 1.3); ring.opacity = 0.65 * (1 - t.current); });
  const x = p.flip ? 2 * P : 0;
  return <group><Leg x={0} h={0.2} /><Leg x={2 * P} h={0.2} /><C a={0.52} h={0.56} p={[P, 0.4, 0]} r={UP} m={black} seg={32} /><C a={0.1} h={0.02} p={[P, 0.685, 0]} r={UP} m={M.rubber} noShadow /><Label text="+" s={[0.24, 0.24]} p={[p.flip ? P + 0.3 : P - 0.3, 0.684, 0]} r={[-Math.PI / 2, 0, 0]} fg="#f6faf7" size={1} /><Sign x={x} text="+" /><Sign x={2 * P - x} text="−" />
    <group ref={wave} position={[P, 0.8, 0]} rotation={[-Math.PI / 2, 0, 0]}><mesh raycast={miss} material={ring} geometry={geo('wave', () => new THREE.RingGeometry(0.5, 0.58, 40))} /></group></group>;
}
const wireM = (c: string) => mat(c, { rough: 0.55 });
/** Loose cable from a big part to its little socket strip. */
function Tail({ from, to, color }: { from: V3; to: V3; color: string }) {
  const g = useMemo(() => new THREE.TubeGeometry(new THREE.CubicBezierCurve3(new THREE.Vector3(...from), new THREE.Vector3(from[0], from[1], from[2] + 0.5), new THREE.Vector3(to[0], to[1] + 0.35, to[2] - 0.5), new THREE.Vector3(...to)), 24, 0.045, 7), [from, to]);
  return <mesh geometry={g} material={wireM(color)} castShadow />;
}
const SOCK: V3 = [0, 0.21, 2.05];
/** In the servo's own space: shaft towards the viewer, so the arm turns like the hand of a clock. */
function Servo({ p }: { p: Part }) {
  const arm = useRef<THREE.Group>(null), blue = mat(p.dead ? '#4a4d52' : '#2b63ad', { rough: 0.45 });
  useFrame(() => { arm.current!.rotation.z = (-(live.sim?.live.angle[p.id] ?? 0) * Math.PI) / 180; });
  return <group><B s={[1.1, 0.1, 0.9]} p={[0, 0.05, 0]} m={mat('#d9dedb')} /><R s={[0.95, 1.5, 0.8]} p={[0, 0.85, 0]} m={blue} q={0.05} /><B s={[1.3, 0.08, 0.3]} p={[0, 0.3, 0.1]} m={blue} /><B s={[1.3, 0.08, 0.3]} p={[0, 1.42, 0.1]} m={blue} /><C a={0.2} h={0.2} p={[0, 1.15, 0.48]} m={mat('#f0f2ef')} />
    <group ref={arm} position={[0, 1.15, 0.62]}><C a={0.16} h={0.12} m={mat('#f0f2ef')} />{Array.from({ length: 6 }, (_, i) => <B key={i} s={[0.33, 0.17, 0.07]} p={[-0.2 - i * 0.33, 0, 0.02]} m={mat(i % 2 ? '#f4f6f3' : '#d0312a', { rough: 0.5 })} />)}</group>
    <B s={[1.36, 0.42, 0.34]} p={SOCK} m={black} />{['#7a4524', '#d0312a', '#f08421'].map((c, i) => <Tail key={c} from={[-0.12 + i * 0.12, 0.35, 0.4]} to={[(i - 1) * P, 0.42, 1.98]} color={c} />)}</group>;
}
function Motor({ p }: { p: Part }) {
  const fan = useRef<THREE.Group>(null), blur = useRef<THREE.Mesh>(null), v = useRef(0), disc = useMemo(() => new THREE.MeshBasicMaterial({ color: '#dfe8e4', transparent: true, opacity: 0, depthWrite: false }), []);
  useFrame((_, dt) => { const to = live.sim?.live.motor[p.id] ?? 0; v.current += (to - v.current) * Math.min(1, dt * 3); fan.current!.rotation.z -= v.current * dt * 5.2 * (p.flip ? -1 : 1); disc.opacity = Math.min(0.42, Math.abs(v.current) * 0.09); });
  return <group><B s={[0.9, 0.1, 1]} p={[0, 0.05, 0]} m={mat('#d9dedb')} /><B s={[0.18, 0.8, 0.5]} p={[0, 0.45, 0]} m={mat('#d9dedb')} /><C a={0.42} h={0.95} p={[0, 1.15, 0]} m={leadM} seg={32} /><C a={0.3} h={0.12} p={[0, 1.15, 0.52]} m={black} />
    <group ref={fan} position={[0, 1.15, 0.72]}><C a={0.13} h={0.18} m={mat('#e3a72e')} />{[0, 1, 2].map((i) => <G key={i} r={[0, 0, (i * Math.PI * 2) / 3]}><R s={[0.3, 0.72, 0.035]} p={[0, 0.44, 0]} r={[0, 0.45, 0]} m={mat('#e3a72e', { rough: 0.45 })} q={0.015} /></G>)}</group><mesh ref={blur} raycast={miss} position={[0, 1.15, 0.74]} material={disc} geometry={geo('blur', () => new THREE.CircleGeometry(0.82, 40))} />
    <B s={[1, 0.42, 0.34]} p={SOCK} m={black} />{[p.flip ? '#23282b' : '#d0312a', p.flip ? '#d0312a' : '#23282b'].map((c, i) => <Tail key={c} from={[-0.15 + i * 0.3, 0.95, 0.3]} to={[(i - 0.5) * P, 0.42, 1.98]} color={c} />)}</group>;
}
export function PartModel({ p }: { p: Part }) {
  switch (p.kind) {
    case 'led': return <Led p={p} />; case 'res': return <Res p={p} />; case 'btn': return <Btn p={p} />; case 'knob': return <Knob p={p} />; case 'ldr': return <Ldr />; case 'temp': return <To92 p={p} text={'TMP'} />;
    case 'npn': return <To92 p={p} text={'NPN'} />; case 'diode': return <Diode p={p} />; case 'buzzer': return <Buzzer p={p} />; case 'servo': return <Servo p={p} />; case 'motor': return <Motor p={p} />;
  }
}
export { FONT };
