'use client';
import * as THREE from 'three';
import { useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { useStore } from '../store';
import { flight } from '../universe/Ship';
import { useTarget, type Shot } from '../universe/Shots';
import { discover } from './secrets';

// Outils communs aux réactions des planètes : viser, toucher, éclairer, écrire un message.

export const REST = 20; // secondes sans tir avant de retrouver l'aspect d'origine

// Une image d'animation, en pause quand une fiche ou la carte est ouverte.
export function useTick(f: (dt: number) => void) {
  useFrame((_, raw) => {
    const st = useStore.getState();
    if (!st.open && !st.map) f(Math.min(raw, 0.05));
  });
}

// Un tir naît devant le nez du vaisseau : on le fait partir du vaisseau, pour pouvoir toucher à bout portant.
const origin = (s: Shot) => (s.prev.distanceToSquared(flight.pos) < 64 ? flight.pos : s.prev);

// Point où le tir perce la sphère pendant cette image.
const d = new THREE.Vector3(), o = new THREE.Vector3();
export function pierce(s: Shot, center: THREE.Vector3, r: number, out: THREE.Vector3) {
  d.subVectors(s.pos, s.prev); o.subVectors(s.prev, center);
  const a = d.lengthSq(), b = o.dot(d), c = o.lengthSq() - r * r, q = b * b - a * c;
  if (!a || c < 0 || q < 0) return false;
  const t = (-b - Math.sqrt(q)) / a;
  if (t < 0 || t > 1) return false;
  out.copy(s.prev).addScaledVector(d, t);
  return true;
}

// Centre du corps céleste, en coordonnées du monde. Il ne bouge pas : on ne le calcule qu'une fois.
export function useCenter(ref: RefObject<THREE.Object3D | null>) {
  const c = useRef<THREE.Vector3 | null>(null);
  return () => (c.current ??= ref.current?.getWorldPosition(new THREE.Vector3()) ?? null);
}

// Le tir touche la planète elle-même. Il n'est pas absorbé ici : Shots.tsx l'arrête et fait les étincelles.
const at = new THREE.Vector3();
export function useSurface(ref: RefObject<THREE.Object3D | null>, r: number, hit: (at: THREE.Vector3) => void) {
  const center = useCenter(ref);
  useTarget(s => {
    const c = center();
    if (c && pierce(s, c, r, at)) { discover('planetes'); hit(at); }
    return false;
  });
}

// Le tir entre dans le cercle de rayon R autour du corps, vu de dessus (anneaux, ondes, stations).
export function useCrossing(ref: RefObject<THREE.Object3D | null>, R: number, hit: (at: THREE.Vector3) => void) {
  const center = useCenter(ref);
  useTarget(s => {
    const c = center();
    if (!c) return false;
    const f = origin(s), R2 = R * R;
    if ((f.x - c.x) ** 2 + (f.z - c.z) ** 2 < R2 || (s.pos.x - c.x) ** 2 + (s.pos.z - c.z) ** 2 > R2) return false;
    discover('planetes');
    hit(at.copy(s.pos));
    return false;
  });
}

// Tir sur les petits éléments d'un décor. Ils tournent sur des orbites inclinées alors que le vaisseau
// tire à plat : il suffit de viser juste vu de dessus, le tir monte ou descend tout seul vers l'élément.
// Un tir touche un seul élément, puis replonge vers la planète au lieu d'être absorbé.
const p = new THREE.Vector3(), best = new THREE.Vector3();
const spent = new WeakMap<Shot, THREE.Vector3>();
const pitch = (dy: number, dist: number) => THREE.MathUtils.clamp(dy / Math.max(dist, 0.5), -0.8, 0.8);
export function useItems(ref: RefObject<THREE.Object3D | null>, { r, R, tol, items, hit }: {
  r: number; R: number;             // rayon de la planète, rayon du décor
  tol: (k: number) => number;       // écart accepté de chaque côté de l'élément
  items: () => THREE.Object3D[];
  hit: (k: number, at: THREE.Vector3, s: Shot) => void;
}) {
  const center = useCenter(ref);
  useTarget(s => {
    const c = center();
    if (!c || spent.get(s) === c) return false;
    const f = origin(s), { x: dx, z: dz } = s.dir;
    const tc = (c.x - f.x) * dx + (c.z - f.z) * dz, side = Math.abs((c.x - f.x) * dz - (c.z - f.z) * dx);
    if (side > R + 3 || tc < -R || tc > R + 25) return false;
    const wall = side < r ? tc - Math.sqrt(r * r - side * side) + 1 : Infinity; // rien à toucher derrière la planète
    const step = (s.pos.x - f.x) * dx + (s.pos.z - f.z) * dz;
    let k = -1, near = wall;
    items().forEach((m, i) => {
      if (!m.visible) return;
      p.setFromMatrixPosition(m.matrixWorld);
      const t = (p.x - f.x) * dx + (p.z - f.z) * dz;
      if (t < 0 || t >= near || Math.abs((p.x - f.x) * dz - (p.z - f.z) * dx) > tol(i)) return;
      near = t; k = i; best.copy(p);
    });
    if (k < 0) return false;
    if (near > step) { s.dir.y = pitch(best.y - s.pos.y, near - step); return false; }
    spent.set(s, c);
    s.pos.y = best.y;
    s.dir.y = side < r ? pitch(c.y - s.pos.y, tc - step) : 0;
    discover('planetes');
    hit(k, best, s);
    return false;
  });
}

// Ajoute de la lumière à un élément sans perdre sa matière d'origine (k = 0 la rétablit).
const glowColor = new THREE.Color();
export function light(m: THREE.Object3D, color: string, k: number) {
  const mat = (m as THREE.Mesh).material as THREE.MeshStandardMaterial;
  const base = (mat.userData.base ??= { e: mat.emissive.clone(), i: mat.emissiveIntensity }) as { e: THREE.Color; i: number };
  if (k < 0.004) { mat.emissive.copy(base.e); mat.emissiveIntensity = base.i; return; }
  mat.emissive.copy(base.e).multiplyScalar(base.i).add(glowColor.set(color).multiplyScalar(k));
  mat.emissiveIntensity = 1;
}
