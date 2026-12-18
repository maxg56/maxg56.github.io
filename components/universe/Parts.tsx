'use client';
import * as THREE from 'three';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { bellGeo, boxGeo, halo, plumeGeo, plumeMaterial, rand, tubeGeo, useMats, type Mats } from './kit';

// Pièces détachées communes à tous les vaisseaux et à la station.
export type V3 = [number, number, number];
export type MatName = keyof Mats;

// Pavé texturé (s = taille, p = position, t = taille d'un panneau de coque).
export function B({ s, p, r, m, t }: { s: V3; p?: V3; r?: V3; m: MatName; t?: number }) {
  const M = useMats();
  return <mesh geometry={boxGeo(s[0], s[1], s[2], t)} material={M[m]} position={p} rotation={r} />;
}

// Tube couché le long de Z : f = rayon avant, b = rayon arrière, l = longueur. « vertical » le redresse.
export function T({ f, b, l, p, m, seg = 24, sc, t, vertical }: {
  f: number; b: number; l: number; p?: V3; m: MatName; seg?: number; sc?: V3; t?: number; vertical?: boolean;
}) {
  const M = useMats();
  return <mesh geometry={tubeGeo(f, b, l, seg, t)} material={M[m]} position={p} scale={sc} rotation-x={vertical ? Math.PI / 2 : 0} />;
}

// Feu de position : fixe, ou à éclats (strobe = période en secondes).
export function Lamp({ p, c, size = 7, strobe = 0, phase = 0 }: { p: V3; c: string; size?: number; strobe?: number; phase?: number }) {
  const ref = useRef<THREE.Group>(null);
  const { core, glow } = useMemo(() => ({
    core: new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(10), toneMapped: false }),
    glow: new THREE.Color(c).multiplyScalar(3),
  }), [c]);
  useFrame(({ clock }) => {
    if (!strobe || !ref.current) return;
    const t = (clock.elapsedTime + phase) % strobe;
    ref.current.visible = t < 0.08 || (t > 0.2 && t < 0.27);
  });
  return (
    <group ref={ref} position={p}>
      <mesh material={core}><sphereGeometry args={[size * 0.1, 8, 6]} /></mesh>
      <sprite scale={size}>
        <spriteMaterial map={halo()} color={glow} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

export const RED = '#ff3b2b', GREEN = '#38ff8c', WHITE = '#ffffff';

// Réacteur : tuyère, cœur lumineux, panache et halo. « power » permet de moduler la poussée.
export function Engine({ p, r, len, color = '#9fd0ff', k = 2.2, glowK = 1, power }: {
  p: V3; r: number; len: number; color?: string; k?: number; glowK?: number; power?: () => number;
}) {
  const M = useMats();
  const mat = useMemo(() => plumeMaterial(color, k), [color, k]);
  const glow = useMemo(() => new THREE.Color(color).multiplyScalar(1.6 * glowK), [color, glowK]);
  const plume = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, w = power ? power() : 1;
    mat.uniforms.k.value = (0.9 + Math.sin(t * 23 + p[0]) * 0.05 + Math.sin(t * 7.1 + p[1]) * 0.04) * (0.35 + 0.65 * w);
    if (plume.current) plume.current.scale.z = 0.3 + 0.7 * w;
  });
  return (
    <group position={p}>
      <mesh geometry={bellGeo(r * 0.62, r, r * 1.3)} material={M.black} />
      <mesh position-z={r * 0.2} material={M.engine}><circleGeometry args={[r * 0.78, 32]} /></mesh>
      <mesh ref={plume} geometry={plumeGeo(r * 0.8, len)} material={mat} position-z={r * 0.25} />
      <sprite position-z={r * 0.6} scale={r * 6}>
        <spriteMaterial map={halo()} color={glow} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

// Petits blocs techniques semés sur une surface (trappes, conduits, antennes).
export function Greebles({ n, x, z, y, up = 1, seed, m = 'grey' }: {
  n: number; x: [number, number]; z: [number, number]; y: number; up?: 1 | -1; seed: number; m?: MatName;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const M = useMats();
  const [x0, x1] = x, [z0, z1] = z;
  useLayoutEffect(() => {
    const mesh = ref.current; if (!mesh) return;
    const r = rand(seed), o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const w = 1 + r() * 4.5, h = 0.6 + Math.pow(r(), 2) * 4, d = 1 + r() * 8;
      o.position.set(x0 + r() * (x1 - x0), y + (up * h) / 2, z0 + r() * (z1 - z0));
      o.scale.set(w, h, d);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [n, x0, x1, z0, z1, y, up, seed]);
  return <instancedMesh ref={ref} args={[boxGeo(1, 1, 1, 3), M[m], n]} />;
}
