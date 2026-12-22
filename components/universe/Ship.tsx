'use client';
import * as THREE from 'three';
import { forwardRef, useMemo, useRef, type ComponentProps } from 'react';
import { useFrame } from '@react-three/fiber';
import { Trail } from '@react-three/drei';
import { useMats } from './kit';
import { useSkin } from './skin';
import { B, Engine, GREEN, Lamp, RED, T, WHITE, type V3 } from './Parts';

// État du vaisseau, écrit par le pilotage à chaque image et lu par les réacteurs, les tirs et les surprises.
// kx, kz : élan donné par un choc, qui s'amortit tout seul.
// Les surprises peuvent agir sur le vol : held fige les commandes, drag freine, warp déplace le vaisseau
// à l'image suivante (cut : la caméra saute avec lui au lieu de le rejoindre).
// roll : un tonneau ajouté à l'inclinaison du pilotage.
export const flight = {
  v: 0, thrust: 0, h: 0, roll: 0, kx: 0, kz: 0, pos: new THREE.Vector3(0, 0, 56),
  held: false, drag: 0, warp: null as { x: number; z: number; h: number; v: number; cut: boolean } | null,
};
export const power = () => Math.min(1, 0.25 + Math.abs(flight.v) / 40 + Math.max(0, flight.thrust) * 0.3);

// Aile delta vue de dessus (x, y), y vers l'avant ; extrudée puis couchée.
function wingGeo() {
  const half: [number, number][] = [[0, 4.9], [0.55, 3.3], [1.05, 1.1], [3.7, -1.45], [4.05, -2.3], [3.35, -2.6], [1.55, -2.05], [1.3, -3.1], [0, -2.9]];
  const pts = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])];
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  pts.slice(1).forEach(([x, y]) => s.lineTo(x, y));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.2, bevelSegments: 3 });
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 5, uv.getY(i) / 5);
  g.rotateX(-Math.PI / 2); // l'avant passe en -Z, l'épaisseur en +Y
  g.translate(0, -0.18, 0);
  return g;
}

// Traînée accrochée au point p. Elle naît là où est le vaisseau : sans cela, changer d'apparence
// en vol tirerait un trait depuis le centre du monde.
export function Wake({ p, ...trail }: { p: V3 } & ComponentProps<typeof Trail>) {
  const at = useRef<THREE.Group>(null);
  const target = useRef<THREE.Object3D>(null!);
  if (!target.current) {
    const o = target.current = new THREE.Object3D();
    o.position.copy(flight.pos);
    o.getWorldPosition = v => at.current ? at.current.getWorldPosition(v) : v.copy(flight.pos);
  }
  return <><group ref={at} position={p} /><Trail {...trail} target={target} /></>;
}

// Vaisseau d'origine, orienté vers -Z.
function Original() {
  const M = useMats();
  const wing = useMemo(wingGeo, []);
  return (
    <group>
      <mesh geometry={wing} material={M.plain} />
      {/* Fuselage et cockpit */}
      <mesh position={[0, 0.32, -0.1]} rotation-x={Math.PI / 2} scale={[1, 1, 0.6]} material={M.plain}>
        <capsuleGeometry args={[0.82, 4.4, 8, 24]} />
      </mesh>
      <mesh position={[0, 0.74, -1.25]} scale={[0.52, 0.38, 1.2]} material={M.glass}>
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>
      <B s={[0.6, 0.3, 2.6]} p={[0, 0.78, 1.05]} m="dark" t={4} />
      {[-1, 1].map(s => (
        <group key={s}>
          {/* Prises d'air, nacelle, dérive */}
          <B s={[0.42, 0.34, 1.3]} p={[s * 0.98, 0.16, -0.35]} m="dark" t={4} />
          <T f={0.5} b={0.6} l={2.9} p={[s * 1.18, 0.16, 1.65]} m="grey" t={4} />
          <group position={[s * 1.1, 0.75, 2.05]} rotation={[-0.35, 0, s * -0.32]}>
            <B s={[0.1, 1.25, 1.5]} m="plain" t={4} />
          </group>
          <B s={[1.4, 0.06, 0.18]} p={[s * 2.6, 0.2, -0.3]} m="paint" t={4} />
          <Engine p={[s * 1.18, 0.16, 3.1]} r={0.6} len={3.6} k={2} glowK={0.35} power={power} />
          <Wake p={[s * 1.18, 0.16, 3.8]} width={0.9} length={6} color="#9cc6ff" attenuation={w => w * w} decay={1.2} />
        </group>
      ))}
      <Lamp p={[-4.05, 0.05, 2.3]} c={RED} size={1.4} />
      <Lamp p={[4.05, 0.05, 2.3]} c={GREEN} size={1.4} />
      <Lamp p={[-1.3, 1.35, 2.4]} c={WHITE} size={1.5} strobe={1.6} />
      <pointLight position={[0, 1.2, 4.2]} color="#9cc6ff" intensity={14} distance={14} decay={1.8} />
    </group>
  );
}

// Vaisseau du joueur : l'original, ou l'apparence choisie.
const Ship = forwardRef<THREE.Group>(function Ship(_, ref) {
  const Look = useSkin(s => s.skin?.Ship) ?? Original;
  const roll = useRef<THREE.Group>(null);
  useFrame(() => { if (roll.current) roll.current.rotation.z = flight.roll; });
  return <group ref={ref}><group ref={roll}><Look /></group></group>;
});

export default Ship;
