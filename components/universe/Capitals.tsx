'use client';
import * as THREE from 'three';
import { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { anim, boxGeo, torusGeo, useMats } from './kit';
import { B, Engine, GREEN, Greebles, Lamp, RED, T, WHITE, type MatName } from './Parts';

// Les grands vaisseaux qui croisent lentement autour de la zone de vol.
// Tous sont orientés vers -Z (l'avant) ; les réacteurs sont à l'arrière (+Z).

// --- Porte-vaisseaux : une coque à facettes longue de 340 unités ----------------
export function Carrier({ lite = false }: { lite?: boolean }) {
  return (
    <group>
      {/* Coque à facettes : proue effilée puis corps principal */}
      <T f={5} b={24} l={110} p={[0, 0, -155]} m="hull" seg={6} sc={[1.3, 0.62, 1]} />
      <T f={24} b={26} l={200} p={[0, 0, 0]} m="hull" seg={6} sc={[1.3, 0.62, 1]} />
      <B s={[18, 10, 170]} p={[0, -15, 5]} m="grey" />
      {/* Pont supérieur et tour de commandement */}
      <B s={[30, 8, 150]} p={[0, 15, 15]} m="hull" />
      <B s={[22, 6, 60]} p={[0, 21.5, 40]} m="plain" />
      <B s={[20, 16, 30]} p={[0, 31, 62]} m="hull" />
      <B s={[15, 7, 18]} p={[0, 42, 60]} m="plain" />
      <B s={[13, 1.6, 0.6]} p={[0, 42.5, 50.8]} m="window" />
      <B s={[18, 1.2, 0.6]} p={[0, 34, 46.8]} m="window" />
      <T f={0.35} b={0.35} l={16} p={[3, 53, 63]} m="grey" seg={6} vertical />
      <T f={0.25} b={0.25} l={10} p={[-4, 50, 66]} m="grey" seg={6} vertical />
      <mesh position={[-2, 47, 56]} rotation-x={-0.5}>
        <sphereGeometry args={[4, 24, 10, 0, Math.PI * 2, 0, 1]} />
        <meshStandardMaterial color="#e4e4df" metalness={0.3} roughness={0.5} side={THREE.DoubleSide} />
      </mesh>
      {/* Flancs : soutes ouvertes, éclairées de l'intérieur */}
      {[-1, 1].map(s => (
        <group key={s}>
          <B s={[14, 15, 110]} p={[s * 34, -1, 22]} m="hull" />
          <B s={[11, 9, 0.6]} p={[s * 34, -1, -33.4]} m="bay" />
          <B s={[14.6, 1.4, 112]} p={[s * 34, 6.9, 22]} m="dark" />
          <B s={[1.6, 9, 26]} p={[s * 52, 0, 118]} m="plain" />
          <B s={[22, 1.6, 24]} p={[s * 41, 0, 118]} m="plain" />
          <Lamp p={[s * 41.5, -1, 25]} c={s < 0 ? RED : GREEN} size={9} />
          {!lite && <Greebles n={60} x={[s * 29, s * 39]} z={[-28, 74]} y={7.6} seed={s + 5} m="grey" />}
        </group>
      ))}
      {/* Bloc moteur */}
      <B s={[62, 30, 34]} p={[0, 0, 117]} m="plain" />
      <B s={[1.6, 24, 28]} p={[0, 27, 118]} m="plain" />
      {[-20, 0, 20].map(x => <Engine key={x} p={[x, -1, 134]} r={8.5} len={80} />)}
      {[-1, 1].map(s => <Engine key={s} p={[s * 12, 12, 134]} r={4.2} len={40} />)}
      {!lite && <>
        <Greebles n={160} x={[-13, 13]} z={[-55, 88]} y={19} seed={1} />
        <Greebles n={60} x={[-26, 26]} z={[101, 132]} y={15} seed={2} m="dark" />
        <Greebles n={50} x={[-8, 8]} z={[-75, 85]} y={-20} up={-1} seed={3} m="dark" />
      </>}
      <Lamp p={[0, 61.5, 63]} c={WHITE} strobe={1.8} size={10} />
      <Lamp p={[0, 39.5, 118]} c={WHITE} strobe={1.8} phase={0.9} size={8} />
      <Lamp p={[0, 0.5, -211]} c={RED} strobe={2.4} size={8} />
    </group>
  );
}

// --- Long-courrier : poutre en treillis, anneau d'habitation, conteneurs ----------
function Truss({ from, to }: { from: number; to: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const M = useMats();
  const step = 10, half = 4.5;
  const count = Math.floor((to - from) / step) * 8;
  useLayoutEffect(() => {
    const mesh = ref.current; if (!mesh) return;
    const o = new THREE.Object3D();
    let i = 0;
    for (let z = from; z + step <= to; z += step) {
      // cadre carré
      for (const [x, y, w, h] of [[0, half, half * 2, 0.6], [0, -half, half * 2, 0.6], [half, 0, 0.6, half * 2], [-half, 0, 0.6, half * 2]]) {
        o.position.set(x, y, z); o.rotation.set(0, 0, 0); o.scale.set(w, h, 0.6); o.updateMatrix(); mesh.setMatrixAt(i++, o.matrix);
      }
      // diagonales sur les quatre faces
      const diag = Math.hypot(step, half * 2), ang = Math.atan2(half * 2, step);
      for (const [x, y, rx, ry] of [[half, 0, ang, 0], [-half, 0, -ang, 0], [0, half, 0, ang], [0, -half, 0, -ang]]) {
        o.position.set(x, y, z + step / 2);
        o.rotation.set(rx, ry, 0);
        o.scale.set(0.45, 0.45, diag);
        o.updateMatrix(); mesh.setMatrixAt(i++, o.matrix);
      }
    }
    mesh.count = i;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [from, to, half]);
  return (
    <group>
      <instancedMesh ref={ref} args={[boxGeo(1, 1, 1, 2), M.grey, count]} />
      {[[half, half], [-half, half], [half, -half], [-half, -half]].map(([x, y]) => (
        <B key={`${x}${y}`} s={[1.2, 1.2, to - from]} p={[x, y, (from + to) / 2]} m="dark" />
      ))}
    </group>
  );
}

export function Hauler() {
  const M = useMats();
  const ring = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (ring.current) ring.current.rotation.z += dt * 0.12 * anim; });
  return (
    <group>
      {/* Module de commande */}
      <T f={2.5} b={7} l={9} p={[0, 0, -127]} m="plain" />
      <T f={7} b={11} l={26} p={[0, 0, -109.5]} m="hull" />
      <mesh position-z={-119} rotation-x={-Math.PI / 2} material={M.window}>
        <cylinderGeometry args={[7.9, 7.6, 1.1, 32, 1, true]} />
      </mesh>
      <T f={4} b={4} l={16} p={[0, 0, -89]} m="grey" />
      {/* Anneau d'habitation, en rotation lente */}
      <group ref={ring} position-z={-78}>
        <mesh geometry={torusGeo(34, 3.6)} material={M.hull} />
        <T f={7} b={7} l={9} m="plain" />
        {[0, 1, 2, 3].map(k => (
          <group key={k} rotation-z={(k * Math.PI) / 2}>
            <mesh position-y={19} material={M.plain}><cylinderGeometry args={[1.3, 1.3, 26, 12]} /></mesh>
          </group>
        ))}
      </group>
      <Truss from={-74} to={126} />
      {/* Conteneurs */}
      {[-40, -5, 30, 65].map((z, i) => (
        <group key={z}>
          {[[10.5, 0], [-10.5, 0], [0, 10.5], [0, -10.5]].map(([x, y], k) => (
            <B key={k} s={[11, 11, 30]} p={[x, y, z]} m={(['plain', 'paint', 'plain', 'grey'] as MatName[])[(i + k) % 4]} t={12} />
          ))}
        </group>
      ))}
      {/* Radiateurs */}
      {[-1, 1].map(s => (
        <group key={s}>
          <B s={[52, 0.6, 38]} p={[s * 32, 0, 104]} m="radiator" t={12} />
          <B s={[52, 1.4, 1.4]} p={[s * 32, 0, 85]} m="dark" />
        </group>
      ))}
      {/* Réacteur, bouclier, tuyère */}
      <T f={15} b={15} l={1.6} p={[0, 0, 126]} m="grey" seg={40} />
      <T f={10} b={10} l={22} p={[0, 0, 138]} m="dark" />
      <Engine p={[0, 0, 149]} r={13} len={150} color="#a9c4ff" k={1.7} />
      <Lamp p={[0, 0, -132]} c={WHITE} strobe={2.2} size={8} />
      <Lamp p={[-38, 0, -78]} c={RED} size={8} />
      <Lamp p={[38, 0, -78]} c={GREEN} size={8} />
      <Lamp p={[0, 16, 138]} c={WHITE} strobe={2.2} phase={1.1} size={8} />
    </group>
  );
}

// --- Trajectoires : de grands cercles lents autour de la zone de vol --------------
function Orbit({ center, radius, y, speed, phase, children }: {
  center: THREE.Vector3; radius: number; y: number; speed: number; phase: number; children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current; if (!g) return;
    const t = clock.elapsedTime, a = phase + t * speed * anim, s = Math.sign(speed) || 1;
    g.position.set(center.x + Math.sin(a) * radius, y + Math.sin(t * 0.07 + phase) * 2.5, center.z - Math.cos(a) * radius);
    g.rotation.set(0, Math.atan2(-Math.cos(a) * s, -Math.sin(a) * s), Math.sin(t * 0.05 + phase) * 0.015, 'YXZ');
  });
  return <group ref={ref}>{children}</group>;
}

export default function Fleet({ center }: { center: THREE.Vector3 }) {
  return (
    <>
      <Orbit center={center} radius={430} y={34} speed={0.0095} phase={0.42}>
        <Carrier />
        <group position={[-78, -14, -40]} scale={0.13}><Carrier lite /></group>
        <group position={[70, -20, 10]} scale={0.11}><Carrier lite /></group>
      </Orbit>
      <Orbit center={center} radius={600} y={-48} speed={-0.0052} phase={-0.58}>
        <Hauler />
      </Orbit>
    </>
  );
}
