'use client';
import * as THREE from 'three';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Project } from '@/lib/types';
import { keys, useStore } from '../store';
import { discover } from '../eggs/secrets';
import { bodyPos } from './Bodies';
import { flight } from './Ship';
import { useSkin } from './skin';

// Les tirs du vaisseau. Pour rendre un objet touchable, un composant de la scène appelle
// useTarget(tir => …) et renvoie true si le tir l'a touché (le tir disparaît alors).
export interface Shot { prev: THREE.Vector3; pos: THREE.Vector3; dir: THREE.Vector3; life: number }
type Target = (shot: Shot) => boolean;

const SPEED = 150, LIFE = 1.1, COOLDOWN = 0.16, MAX = 24, SPARKS = 240;
const targets = new Set<Target>();
const shots: Shot[] = [];
const sparks: { pos: THREE.Vector3; v: THREE.Vector3; life: number; color: THREE.Color }[] = [];

export function useTarget(hit: Target) {
  const ref = useRef(hit);
  useEffect(() => { ref.current = hit; });
  useEffect(() => {
    const t: Target = s => ref.current(s);
    targets.add(t);
    return () => { targets.delete(t); };
  }, []);
}

// Le tir a-t-il traversé la sphère (centre, rayon) pendant cette image ? Coordonnées du monde.
const seg = new THREE.Line3(), near = new THREE.Vector3();
export function touches(s: Shot, center: THREE.Vector3, radius: number) {
  seg.set(s.prev, s.pos).closestPointToPoint(center, true, near);
  return near.distanceToSquared(center) < radius * radius;
}

// Gerbe d'étincelles, en coordonnées du monde.
export function burst(pos: THREE.Vector3, color = '#ffb067', n = 14, speed = 16) {
  for (let i = 0; i < n; i++) {
    if (sparks.length >= SPARKS) sparks.shift();
    const v = new THREE.Vector3().randomDirection().multiplyScalar(speed * (0.3 + Math.random() * 0.7));
    sparks.push({ pos: pos.clone(), v, life: 0.35 + Math.random() * 0.45, color: new THREE.Color(color).multiplyScalar(2.4) });
  }
}

const dummy = new THREE.Object3D(), ahead = new THREE.Vector3();
const glow = () => new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });

export default function Shots({ projects }: { projects: Project[] }) {
  const bolts = useRef<THREE.InstancedMesh>(null), dots = useRef<THREE.InstancedMesh>(null);
  const wait = useRef(0);
  const boltMat = useMemo(() => { const m = glow(); m.color.set('#6fc3ff').multiplyScalar(3); return m; }, []);
  const boltGeo = useMemo(() => new THREE.BoxGeometry(0.22, 0.22, 3.4), []);
  const skin = useSkin(s => s.skin);
  const dotMat = useMemo(glow, []);
  // Les planètes et les stations arrêtent les tirs ; la ceinture les laisse passer.
  const solids = useMemo(() => projects.filter(p => p.type !== 'ceinture')
    .map(p => ({ v: bodyPos(p), r: p.type === 'station' ? p.taille * 0.4 : p.taille })), [projects]);
  useEffect(() => () => { shots.length = 0; sparks.length = 0; }, []);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), st = useStore.getState();
    if (!st.open && !st.map) {
      wait.current -= dt;
      if (keys.fire && wait.current <= 0 && shots.length < MAX) {
        const dir = new THREE.Vector3(-Math.sin(flight.h), 0, -Math.cos(flight.h));
        const pos = flight.pos.clone().addScaledVector(dir, 5.5);
        shots.push({ prev: pos.clone(), pos, dir, life: LIFE });
        wait.current = COOLDOWN;
        discover('tir');
      }
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.prev.copy(s.pos);
        s.pos.addScaledVector(s.dir, SPEED * dt);
        s.life -= dt;
        let gone = s.life <= 0;
        if (!gone) for (const t of targets) if (t(s)) { gone = true; break; }
        if (!gone) for (const b of solids) if (touches(s, b.v, b.r)) { burst(near, skin?.spark); gone = true; break; }
        if (gone) shots.splice(i, 1);
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life -= dt;
      if (p.life <= 0) sparks.splice(i, 1);
      else p.pos.addScaledVector(p.v, dt);
    }

    const a = bolts.current, b = dots.current;
    if (!a || !b) return;
    shots.forEach((s, i) => {
      dummy.position.copy(s.pos); dummy.scale.set(1, 1, 1);
      dummy.lookAt(ahead.copy(s.pos).add(s.dir)); dummy.updateMatrix();
      a.setMatrixAt(i, dummy.matrix);
    });
    a.count = shots.length; a.instanceMatrix.needsUpdate = true;
    dummy.rotation.set(0, 0, 0);
    sparks.forEach((p, i) => {
      dummy.position.copy(p.pos); dummy.scale.setScalar(Math.min(1, p.life * 2.5)); dummy.updateMatrix();
      b.setMatrixAt(i, dummy.matrix); b.setColorAt(i, p.color);
    });
    b.count = sparks.length; b.instanceMatrix.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={bolts} args={[undefined, undefined, MAX]} geometry={skin?.bolt.geometry ?? boltGeo} material={skin?.bolt.material ?? boltMat} frustumCulled={false} />
      <instancedMesh ref={dots} args={[undefined, dotMat, SPARKS]} frustumCulled={false}><octahedronGeometry args={[0.28, 0]} /></instancedMesh>
    </>
  );
}
