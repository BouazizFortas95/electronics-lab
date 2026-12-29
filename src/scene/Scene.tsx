import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { CameraControls, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import type { Bench as BenchState, Slot, Term } from '../engine/types';
import { freshEnv, ownerOf, partOf, PINS, RAILS, SLOTS, termsOf } from '../engine/bench';
import { Sim } from '../engine/sim';
import { focus } from '../engine/goals';
import { foundKinds, goalOf, live, useGame } from '../store/game';
import { partName, termName } from '../i18n';
import { B, C, geo, mat } from './kitlib';
import { Bench, Board, Breadboard } from './Boards';
import { PartModel } from './Parts';
import { COLS, curves, P, PIN_D, slotAt, slotPos, termPos, TOP, rowZ, colX, type Path, type V3 } from './layout';
import { WIRE } from './colors';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const Lights = () => <>
  <hemisphereLight args={['#ffffff', '#b9ab8c', 0.85]} />
  <directionalLight position={[-6, 13, 7]} intensity={2} color="#fff4e2" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}><orthographicCamera attach="shadow-camera" args={[-9, 9, 9, -9, 1, 32]} /></directionalLight>
  <Environment resolution={64} frames={1}><color attach="background" args={['#8a938c']} /><Lightformer intensity={2.6} position={[0, 8, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[10, 5, 1]} /><Lightformer intensity={1.2} position={[-8, 3, 3]} rotation={[0, Math.PI / 2, 0]} scale={[6, 3, 1]} /></Environment>
</>;

/* ---------- wires and moving current ---------- */
const point = (v: string) => { document.body.style.cursor = v; };
/** A wire can be picked, except where it crosses in front of a hole the mission asks for: that click is meant for the hole. */
function WireModel({ id, path, color, on }: { id: string; path: Path; color: string; on: boolean }) {
  const g = useMemo(() => new THREE.TubeGeometry(path, 40, 0.066, 8), [path]); useEffect(() => () => g.dispose(), [g]);
  const c = WIRE[color] ?? WIRE.white, ends = useMemo(() => [path.getPointAt(0), path.getPointAt(1)], [path]), demo = useGame((s) => s.screen !== 'game');
  return <group onClick={demo ? undefined : (e: ThreeEvent<MouseEvent>) => { if (e.delta > 6 || useGame.getState().wire || useGame.getState().meter || goalOf(useGame.getState().s)?.g === 'find' || e.intersections.some((i) => i.object.userData.wanted)) return; e.stopPropagation(); useGame.setState({ sel: id, tab: 'parts' }); }}>
    <mesh geometry={g} material={mat(c, { rough: 0.5, ...(on ? { emissive: '#e3b341', glow: 0.55 } : {}) })} castShadow />{ends.map((p, i) => <C key={i} a={0.095} h={0.34} p={[p.x, p.y + 0.17, p.z]} r={[0, 0, 0]} m={mat('#23282b', { rough: 0.5 })} seg={12} />)}
  </group>;
}
const DOTS = 640, GAP = 0.6, dotM = new THREE.MeshBasicMaterial({ color: '#ffe27a' }), rimM = new THREE.MeshBasicMaterial({ color: '#5a3d00', side: THREE.BackSide });
/** Beads that travel along every wire. Their speed grows with the logarithm of the real current: 1 mA creeps, 100 mA runs. */
function Current({ paths }: { paths: Map<string, Path> }) {
  const dots = useRef<THREE.InstancedMesh>(null), rims = useRef<THREE.InstancedMesh>(null), phase = useRef(new Map<string, number>()), o = useMemo(() => new THREE.Object3D(), []), flow = useGame((s) => s.flow);
  const lens = useMemo(() => new Map([...paths].map(([k, p]) => [k, p.getLength()])), [paths]);
  useFrame((_, dt) => {
    let n = 0; const amps = flow ? live.sim?.live.wire : undefined;
    if (amps) for (const [id, path] of paths) {
      const i = amps[id] ?? 0, len = lens.get(id)!; if (Math.abs(i) < 0.00005) continue;
      const v = Math.sign(i) * Math.log10(1 + Math.abs(i) / 0.0004) * 1.05, count = Math.max(1, Math.round(len / GAP)); let f = (phase.current.get(id) ?? 0) + (calm ? 0 : (v * Math.min(dt, 0.05)) / len); f -= Math.floor(f); phase.current.set(id, f);
      for (let k = 0; k < count && n < DOTS; k++) { path.getPointAt((k / count + f) % 1, o.position); o.scale.setScalar(1); o.updateMatrix(); dots.current!.setMatrixAt(n, o.matrix); o.scale.setScalar(1.28); o.updateMatrix(); rims.current!.setMatrixAt(n++, o.matrix); }
    }
    for (const m of [dots.current!, rims.current!]) { m.count = n; m.instanceMatrix.needsUpdate = true; }
  });
  const ball = geo('bead', () => new THREE.SphereGeometry(0.1, 12, 8));
  return <><instancedMesh ref={dots} args={[ball, dotM, DOTS]} frustumCulled={false} raycast={() => null} /><instancedMesh ref={rims} args={[ball, rimM, DOTS]} frustumCulled={false} raycast={() => null} /></>;
}

/* ---------- places to click ---------- */
const clear = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), over = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }), goldM = new THREE.MeshBasicMaterial({ color: '#f2b705', transparent: true, opacity: 0.75, depthWrite: false }), handM = new THREE.MeshBasicMaterial({ color: '#0c5b41', transparent: true, opacity: 0.7, depthWrite: false }), redM = new THREE.MeshBasicMaterial({ color: '#d0312a', transparent: true, opacity: 0.8, depthWrite: false }), blackM = new THREE.MeshBasicMaterial({ color: '#15191b', transparent: true, opacity: 0.75, depthWrite: false });
/** Footprint of everything that is joined to a terminal inside: a whole rail, or the five holes of a row. */
function zone(b: BenchState, t: Term): { p: V3; s: [number, number, number] } {
  const q = termPos(b, t), part = t.includes('.') ? partOf(b, t.split('.')[0]) : undefined, slot = part && slotAt(part.slot);
  if (RAILS.includes(t)) return { p: [0, TOP + 0.02, q[2]], s: [COLS * P, 0.05, 0.4] };
  if (slot) return { p: [q[0], TOP + 0.02, rowZ(slot.half, 1.75)], s: [0.4, 0.05, 1.95] };
  return { p: [q[0], q[1] + 0.02, q[2]], s: [PINS.includes(t) ? PIN_D - 0.04 : 0.4, 0.05, 0.4] };
}
function Spots({ b, hover, setHover }: { b: BenchState; hover: Term | null; setHover: (t: Term | null) => void }) {
  const { s, wire, meter } = useGame(), goal = goalOf(s), hot = useMemo(() => focus(b, goal, wire), [b, goal, wire]), pulse = useRef(0);
  useFrame((_, dt) => { pulse.current += dt * 3.2; goldM.opacity = calm ? 0.7 : 0.55 + 0.28 * Math.sin(pulse.current); });
  return <>{termsOf(b).map((t) => {
    const z = zone(b, t), look = meter?.a === t ? redM : meter?.b === t ? blackM : wire === t ? handM : hover === t ? over : hot.includes(t) ? goldM : clear;
    return <mesh key={t} position={z.p} scale={z.s} geometry={geo('box', () => new THREE.BoxGeometry(1, 1, 1))} material={look} renderOrder={2} userData={{ wanted: hot.includes(t) }}
      onClick={(e) => { if (e.delta > 6 || useGame.getState().moving) return; e.stopPropagation(); useGame.getState().touch(t); }} onPointerOver={(e) => { e.stopPropagation(); setHover(t); point('pointer'); }} onPointerOut={() => { setHover(null); point(''); }} />;
  })}</>;
}
const ghostM = new THREE.MeshBasicMaterial({ color: '#f2b705', transparent: true, opacity: 0.35, depthWrite: false });
const Ghosts = ({ b, id }: { b: BenchState; id: string }) => <>{Array.from({ length: SLOTS }, (_, i) => i as Slot).filter((s) => !b.parts.some((p) => p.slot === s)).map((s) => { const q = slotPos(s); return <mesh key={String(s)} position={[q[0] + P, q[1] + 0.35, q[2] - 0.05]} scale={[1.35, 0.7, 0.8]} geometry={geo('box', () => new THREE.BoxGeometry(1, 1, 1))} material={ghostM} onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); point(''); useGame.getState().act({ t: 'move', id, slot: s }); }} onPointerOver={() => point('pointer')} onPointerOut={() => point('')} />; })}</>;

/** A short puff when a part is destroyed. */
function Smoke({ at }: { at: V3 }) {
  const ref = useRef<THREE.Group>(null), t = useRef(0), m = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6b6f6e', transparent: true, opacity: 0.7, depthWrite: false }), []);
  useFrame((_, dt) => { t.current += dt; const k = t.current / 1.6; ref.current!.visible = k < 1; m.opacity = 0.7 * (1 - k); ref.current!.children.forEach((c, i) => { c.position.set(Math.sin(i * 2.1 + k * 2) * 0.22 * (1 + k), 0.5 + k * 1.5 + i * 0.16, Math.cos(i * 1.7) * 0.16); c.scale.setScalar(0.14 + k * 0.3 + (i % 3) * 0.05); }); });
  return <group ref={ref} position={at}>{Array.from({ length: 6 }, (_, i) => <mesh key={i} raycast={() => null} material={m} geometry={geo('puff', () => new THREE.SphereGeometry(1, 12, 8))} />)}</group>;
}

/* ---------- camera ---------- */
const FOV = 28, TILT = (57 * Math.PI) / 180;
function Rig({ demo }: { demo: boolean }) {
  const ref = useRef<CameraControls>(null), view = useGame((s) => s.view), zoom = useGame((s) => s.zoom), size = useThree((s) => s.size), last = useRef(zoom), ratio = size.width / size.height;
  useEffect(() => { useGame.setState({ hold: (v: boolean) => { if (ref.current) ref.current.enabled = !v; } } as object); }, []);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    /** Places the camera so that a box of the given size on the bench just fits the picture. */
    const fit = (x: number, z: number, w: number, d: number, tilt = TILT, turn = 0) => {
      const half = Math.tan((FOV * Math.PI) / 360), h = d * Math.sin(tilt) + 1.5 * Math.cos(tilt), dist = Math.max(h / 2 / half, w / 2 / half / ratio) + (d / 2) * Math.cos(tilt);
      void c.setLookAt(x + dist * Math.cos(tilt) * Math.sin(turn), 0.4 + dist * Math.sin(tilt), z + dist * Math.cos(tilt) * Math.cos(turn), x, 0.4, z, view.n > 0 && !demo && !calm);
    };
    if (demo) fit(0.1, 0.6, 12.6, 11, 0.86, -0.26); else if (view.v === 'breadboard') fit(0, 3, 10.9, 6.6); else if (view.v === 'board') fit(0.2, -2.1, 11, 5); else fit(0, 0.72, 11.3, 11.1);
  }, [view, ratio, demo]);
  useEffect(() => { const d = zoom - last.current; last.current = zoom; if (d) void ref.current?.dolly(d * 2.6, !calm); }, [zoom]);
  return <CameraControls ref={ref} makeDefault minDistance={5} maxDistance={60} maxPolarAngle={1.35} smoothTime={0.3} draggingSmoothTime={0.08} mouseButtons={demo ? { left: 0, middle: 0, right: 0, wheel: 0 } : { left: 1, middle: 8, right: 2, wheel: 8 }} touches={demo ? { one: 0, two: 0, three: 0 } : undefined} />;
}
function Ready() { const n = useRef(0); useFrame(() => { if (++n.current === 3) useGame.setState({ ready: true }); }); return null; }
const Clock = () => { const frame = useGame((s) => s.frame); useFrame((_, dt) => frame(dt)); return null; };

/* ---------- name labels: plain HTML above the canvas, moved with the camera ---------- */
const tags = new Map<string, { el: HTMLElement; at: THREE.Vector3 }>();
const hang = (id: string, at: V3) => (el: HTMLElement | null) => { if (el) tags.set(id, { el, at: new THREE.Vector3(...at) }); else tags.delete(id); };
function Track() {
  const v = useRef(new THREE.Vector3());
  useFrame(({ camera, size }) => { for (const { el, at } of tags.values()) { const p = v.current.copy(at).project(camera), w = el.offsetWidth / 2 + 4, x = Math.max(w, Math.min(size.width - w, ((p.x + 1) / 2) * size.width)); el.style.visibility = p.z < 1 ? 'visible' : 'hidden'; el.style.transform = `translate(${x}px, ${((1 - p.y) / 2) * size.height}px) translate(-50%, -100%)`; } });
  return null;
}
const above = (b: BenchState, id: string): V3 => { const p = partOf(b, id); if (!p) return [0, -9, 0]; const q = slotPos(p.slot); return typeof p.slot === 'number' ? [q[0] + P, q[1] + 1.25, q[2]] : [q[0], 2.35, q[2]]; };
function Names({ b, hover, over: part }: { b: BenchState; hover: Term | null; over: string | null }) {
  const { lang, sel, s, wire, meter } = useGame(), goal = goalOf(s), hot = useMemo(() => focus(b, goal, wire), [b, goal, wire]);
  // While a part is searched, everything that was not found yet shows a question mark instead of its name.
  const secret = (id: string | null) => { const p = partOf(b, id); return goal?.g === 'find' && !!p && !foundKinds(s).includes(p.kind); };
  const terms = [...new Set([...hot, ...(hover ? [hover] : []), ...(wire ? [wire] : []), ...(meter ? [meter.a, meter.b] : [])])].filter((t): t is Term => !!t && termsOf(b).includes(t) && !secret(ownerOf(t)));
  const parts = [...new Set([...(sel && partOf(b, sel) ? [sel] : []), ...(part && partOf(b, part) ? [part] : []), ...b.parts.filter((p) => p.dead || goal?.g === 'find').map((p) => p.id)])];
  // Several legs of one part would cover each other, so only the leg itself is named there, and on small screens always.
  const short = (t: Term) => { const n = termName(lang, t), cut = lang === 'ar' ? '، ' : ', '; return t.includes('.') && (innerWidth < 640 || hot.filter((x) => x.split('.')[0] === t.split('.')[0]).length > 1) ? n.split(cut)[1] ?? n : n; };
  // From left to right, every second name hangs higher than its neighbour.
  const legs = hot.filter((t) => t.includes('.') && termsOf(b).includes(t)).sort((x, y) => zone(b, x).p[0] - zone(b, y).p[0]);
  const at = (t: Term): V3 => { const z = zone(b, t).p, twin = legs.indexOf(t) % 2 === 1; return RAILS.includes(t) ? [t === '+' ? -4.6 : 4.6, z[1] + 0.25, z[2]] : [z[0], z[1] + 0.5 + (twin ? 0.55 : 0), z[2] - (twin ? 0.5 : 0)]; };
  return <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
    {parts.map((id) => <div key={id} className="tag-at" ref={hang(id, above(b, id))}><span dir="auto" className="tag" data-on={sel === id} data-dead={!!partOf(b, id)?.dead} data-ask={secret(id)}>{secret(id) ? (lang === 'ar' ? '؟' : '?') : partName(lang, id)}</span></div>)}
    {terms.map((t) => <div key={t} className="tag-at" ref={hang(t, at(t))}><span dir="auto" className="tag" data-want={hot.includes(t) && wire !== t} data-on={wire === t}>{short(t)}</span></div>)}
  </div>;
}

function World({ b, demo, hover, setHover, setPart }: { b: BenchState; demo: boolean; hover: Term | null; setHover: (t: Term | null) => void; setPart: (id: string | null) => void }) {
  const { moving, sel, smoke } = useGame(), paths = useMemo(() => curves(b), [b]);
  return <>
    <Lights /><Bench /><Breadboard /><Board />
    {b.parts.map((p) => <group key={p.id} position={slotPos(p.slot)} onClick={demo ? undefined : (e) => { const g = useGame.getState(); if (e.delta > 6 || g.wire || g.moving || g.meter) return; e.stopPropagation(); if (goalOf(g.s)?.g === 'find') g.found(p.id); else if (!(g.running && (p.kind === 'btn' || p.kind === 'knob'))) g.set({ sel: p.id, tab: 'parts' }); }} onPointerOver={demo ? undefined : (e) => { e.stopPropagation(); setPart(p.id); point('pointer'); }} onPointerOut={demo ? undefined : () => { setPart(null); point(''); }}><PartModel p={p} />{sel === p.id && typeof p.slot === 'number' && <B s={[1.5, 0.012, 0.9]} p={[P, 0.004, 0.02]} m={mat('#f2b705', { opacity: 0.5 })} noShadow />}</group>)}
    {b.wires.map((w) => <WireModel key={w.id} id={w.id} path={paths.get(w.id)!} color={w.color} on={sel === w.id} />)}
    <Current paths={paths} />
    {!demo && <Spots b={b} hover={hover} setHover={setHover} />}
    {!demo && moving && <Ghosts b={b} id={moving} />}
    {smoke && !demo && partOf(b, smoke.id) && <Smoke key={smoke.n} at={[slotPos(partOf(b, smoke.id)!.slot)[0] + (typeof partOf(b, smoke.id)!.slot === 'number' ? P : 0), TOP, slotPos(partOf(b, smoke.id)!.slot)[2]]} />}
  </>;
}
/** The main menu shows a running bench. */
function useDemo(b: BenchState, on: boolean) { useEffect(() => { if (!on) return; live.sim = new Sim(b, freshEnv()); return () => { live.sim = null; }; }, [b, on]); }
export default function Scene({ bench, demo = false }: { bench: BenchState; demo?: boolean }) {
  const [hover, setHover] = useState<Term | null>(null), [part, setPart] = useState<string | null>(null); useDemo(bench, demo);
  useEffect(() => () => point(''), []);
  return <><Canvas shadows="percentage" dpr={[1, 1.75]} gl={{ toneMapping: THREE.NeutralToneMapping }} camera={{ fov: FOV, near: 0.5, far: 120, position: [0, 18, 13] }} style={{ touchAction: demo ? 'auto' : 'none' }} onPointerMissed={() => { if (!demo) useGame.setState({ sel: null }); }}>
    <color attach="background" args={['#d9c4a0']} /><World b={bench} demo={demo} hover={hover} setHover={setHover} setPart={setPart} /><Rig demo={demo} /><Clock /><Ready /><Track />
  </Canvas>{!demo && <Names b={bench} hover={hover} over={part} />}</>;
}
export { clear, colX };
