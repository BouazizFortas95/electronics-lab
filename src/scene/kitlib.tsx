import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { V3 } from './layout';

/* ---------- cached geometry and materials: hundreds of small boxes share a few GPU buffers ---------- */
const geos = new Map<string, THREE.BufferGeometry>();
const geo = <T extends THREE.BufferGeometry>(key: string, make: () => T): T => {
  if (!geos.has(key)) geos.set(key, make());
  return geos.get(key) as T;
};
const mats = new Map<string, THREE.MeshStandardMaterial>();
export interface MatOpts { metal?: number; rough?: number; emissive?: string; glow?: number; opacity?: number; map?: THREE.Texture; roughMap?: THREE.Texture; side?: THREE.Side }
export function mat(color: string, o: MatOpts = {}): THREE.MeshStandardMaterial {
  const key = [color, o.metal, o.rough, o.emissive, o.glow, o.opacity, o.map?.uuid, o.roughMap?.uuid, o.side].join('|');
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, metalness: o.metal ?? 0, roughness: o.rough ?? 0.6, map: o.map ?? null, roughnessMap: o.roughMap ?? null, side: o.side ?? THREE.FrontSide,
      emissive: o.emissive ?? '#000', emissiveIntensity: o.glow ?? (o.emissive ? 1 : 0), transparent: o.opacity !== undefined, opacity: o.opacity ?? 1, depthWrite: o.opacity === undefined,
    });
    mats.set(key, m);
  }
  return m;
}
export const M = {
  steel: mat('#b9bcc1', { metal: 0.95, rough: 0.34 }), darkSteel: mat('#4b4e54', { metal: 0.85, rough: 0.42 }), alu: mat('#cfd2d6', { metal: 0.9, rough: 0.28 }),
  blackMetal: mat('#1a1b1e', { metal: 0.7, rough: 0.45 }), plastic: mat('#17181b', { rough: 0.55 }), plasticGrey: mat('#34373c', { rough: 0.6 }), white: mat('#dcdad4', { rough: 0.5 }),
  gold: mat('#d8a748', { metal: 1, rough: 0.3 }), brass: mat('#c99a45', { metal: 1, rough: 0.35 }), copper: mat('#c0764a', { metal: 1, rough: 0.32 }), rubber: mat('#0d0e10', { rough: 0.9 }),
  pcbGreen: mat('#1d4a34', { rough: 0.55 }), chip: mat('#141517', { rough: 0.45 }), pin: mat('#d9c08a', { metal: 1, rough: 0.35 }), paste: mat('#a9adb0', { rough: 0.7, metal: 0.15 }),
};

type Common = { p?: V3; r?: V3; m: THREE.Material; noShadow?: boolean };
/** Box */
export const B = ({ s, p, r, m, noShadow }: Common & { s: V3 }) =>
  <mesh position={p} rotation={r} material={m} geometry={geo('box', () => new THREE.BoxGeometry(1, 1, 1))} scale={s} castShadow={!noShadow} receiveShadow />;
/** Rounded box */
export const R = ({ s, p, r, m, q = 0.03 }: Common & { s: V3; q?: number }) =>
  <mesh position={p} rotation={r} material={m} geometry={geo(`rb${s}${q}`, () => new RoundedBoxGeometry(s[0], s[1], s[2], 3, q))} castShadow receiveShadow />;
/** Cylinder along Z by default */
export const C = ({ a, h, p, r = [Math.PI / 2, 0, 0], m, seg = 24, b, noShadow }: Common & { a: number; h: number; seg?: number; b?: number }) =>
  <mesh position={p} rotation={r} material={m} geometry={geo(`cy${a}${b ?? a}${h}${seg}`, () => new THREE.CylinderGeometry(a, b ?? a, h, seg))} castShadow={!noShadow} receiveShadow />;

/** Many identical boxes or cylinders in one draw call. */
export function Many({ at, s, m, shape = 'box', shadow = false }: { at: V3[]; s: V3; m: THREE.Material; shape?: 'box' | 'cyl'; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const g = shape === 'box' ? geo('box', () => new THREE.BoxGeometry(1, 1, 1)) : geo('unitcyl', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 14).rotateX(Math.PI / 2));
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    at.forEach((q, i) => { o.position.set(...q); o.scale.set(...s); o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix); });
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [at, s]);
  return <instancedMesh key={at.length} ref={ref} args={[g, m, at.length]} castShadow={shadow} receiveShadow />;
}

/** Row helper: n positions spaced by `d` starting at `p`. */
export const row = (n: number, p: V3, d: V3): V3[] => Array.from({ length: n }, (_, i) => [p[0] + d[0] * i, p[1] + d[1] * i, p[2] + d[2] * i]);
export const grid = (nx: number, ny: number, p: V3, dx: number, dy: number): V3[] => Array.from({ length: nx * ny }, (_, i) => [p[0] + (i % nx) * dx, p[1] + Math.floor(i / nx) * dy, p[2]]);

/* ---------- textures drawn on canvas ---------- */
const texs = new Map<string, THREE.CanvasTexture>();
export function tex(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, repeat?: [number, number], srgb = true): THREE.CanvasTexture {
  let t = texs.get(key);
  if (!t) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    draw(cv.getContext('2d')!, w, h);
    t = new THREE.CanvasTexture(cv);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
    texs.set(key, t);
  }
  return t;
}
export const FONT = '"Rubik Variable", "Segoe UI", sans-serif';

/** A printed label: flat plane facing +Z. */
export function Label({ text, s, p, r, bg, fg = '#e8e6e0', size = 0.6, metal = 0, rough = 0.6, align = 'center' }: { text: string; s: [number, number]; p?: V3; r?: V3; bg?: string; fg?: string; size?: number; metal?: number; rough?: number; align?: 'center' | 'left' }) {
  const m = useMemo(() => {
    const k = 256 / Math.min(s[0], s[1]);
    const w = Math.min(1024, Math.round(s[0] * k)), h = Math.min(1024, Math.round(s[1] * k));
    const t = tex(`L|${text}|${s}|${bg}|${fg}|${size}|${align}`, w, h, (c) => {
      if (bg) { c.fillStyle = bg; c.fillRect(0, 0, w, h); }
      const lines = text.split('\n');
      let px = (h / lines.length) * size;
      c.font = `600 ${px}px ${FONT}`;
      const widest = Math.max(...lines.map((l) => c.measureText(l).width));
      if (widest > w * 0.92) { px *= (w * 0.92) / widest; }
      c.fillStyle = fg; c.textAlign = align; c.textBaseline = 'middle';
      lines.forEach((l, i) => { c.font = `${i ? 500 : 600} ${px * (i ? 0.8 : 1)}px ${FONT}`; c.fillText(l, align === 'center' ? w / 2 : w * 0.05, (h * (i + 0.5)) / lines.length); });
    });
    return mat('#ffffff', { map: t, metal, rough, ...(bg ? {} : { opacity: 1 }) });
  }, [text, s, bg, fg, size, metal, rough, align]);
  return <mesh position={p} rotation={r} material={m} geometry={geo('plane', () => new THREE.PlaneGeometry(1, 1))} scale={[s[0], s[1], 1]} receiveShadow />;
}

export const Phillips = ({ p, r, a = 0.032, m = M.steel }: { p?: V3; r?: V3; a?: number; m?: THREE.Material }) => (
  <group position={p} rotation={r}>
    <C a={a} h={0.022} m={m} seg={18} noShadow />
    <B s={[a * 1.2, a * 0.26, 0.004]} p={[0, 0, 0.0112]} m={M.rubber} noShadow />
    <B s={[a * 0.26, a * 1.2, 0.004]} p={[0, 0, 0.0112]} m={M.rubber} noShadow />
  </group>
);
export const G = ({ p, r, children }: { p?: V3; r?: V3; children: ReactNode }) => <group position={p} rotation={r}>{children}</group>;

export const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export { geo };
