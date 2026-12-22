'use client';
import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import type { Project } from '@/lib/types';
import { useStore } from '../store';
import { anim, atmosphereMaterial, canvas, rand, torusGeo, useMats } from './kit';
import { B, Lamp, T, WHITE } from './Parts';
import { AnneauxEgg, BullesEgg, CeintureEgg, GlobeEgg, Impact, LunesEgg, NotesFollow, OndesEgg, PierresEgg, ReseauEgg, SerpentEgg, StationEgg } from '../eggs/Planetes';

export { anim };
const TAU = Math.PI * 2;

// Position 3D d'un corps céleste : x et z viennent du fichier ou de la spirale, y varie un peu.
export function bodyPos(p: Project): THREE.Vector3 {
  const [x, z] = p.position ?? [0, 0];
  const y = p.ordre === 0 ? 0 : ((p.ordre * 37) % 9) - 4;
  return new THREE.Vector3(x, y, z);
}

// Rayon réellement occupé par un corps, décor compris (anneaux, lunes, panneaux…),
// vu de dessus. Sert aux collisions et au calcul d'itinéraire.
const DECOR_REACH: Record<string, (r: number) => number> = {
  serpent: r => r * 1.7 + 1.5, ondes: r => r * 2.15 + 0.2, lunes: r => r * 2.9 + 1.8, bulles: r => r * 1.8 + 1.3,
  globe: r => r * 1.45 + 0.2, anneaux: r => r * 2.08, pierres: r => r * 1.75 + 0.9, reseau: r => r * 1.65 + 0.8, aucun: r => r * 1.1,
};
export function reach(p: Project) {
  if (p.type === 'station') return (p.taille / 12) * 26;
  if (p.type === 'ceinture') return 14.5;
  return (DECOR_REACH[p.decor] ?? DECOR_REACH.aucun)(p.taille);
}

const shade = (hex: string, l: number, s = 0) => new THREE.Color(hex).offsetHSL(0, s, l);

// Surface d'une planète : bandes ondulées dans les teintes de sa couleur, nuages et grain.
function surface(hex: string, seed: number) {
  const W = 768, H = 384, r = rand(seed * 31 + 7);
  const [c, x] = canvas(W, H);
  const pal = [-0.26, -0.15, -0.06, 0.02, 0.12].map(l => shade(hex, l, -0.08));
  const img = x.createImageData(W, H), d = img.data;
  const f1 = 0.02 + r() * 0.03, f2 = 0.07 + r() * 0.06, ph = r() * 10;
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const a = (px / W) * TAU;
      const yy = py + Math.sin(a * 3 + ph) * 7 + Math.sin(a * 7 + py * 0.05) * 3;
      let n = (Math.sin(yy * f1 + ph) + Math.sin(yy * f2 + ph * 2) * 0.5 + Math.sin(yy * 0.31 + a * 2) * 0.15 + 1.65) / 3.3;
      n = Math.min(0.999, Math.max(0, n + (r() - 0.5) * 0.04));
      const k = n * (pal.length - 1), i0 = Math.floor(k), t = k - i0;
      const A = pal[i0], Bc = pal[Math.min(pal.length - 1, i0 + 1)];
      const pole = Math.pow(Math.abs(py / H - 0.5) * 2, 6) * 0.25;
      const o = (py * W + px) * 4;
      d[o] = (A.r + (Bc.r - A.r) * t) * 255 * (1 - pole);
      d[o + 1] = (A.g + (Bc.g - A.g) * t) * 255 * (1 - pole);
      d[o + 2] = (A.b + (Bc.b - A.b) * t) * 255 * (1 - pole);
      d[o + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  for (let i = 0; i < 70; i++) {
    x.fillStyle = `rgba(${r() < 0.6 ? '255,255,255' : '0,0,0'},${0.04 + r() * 0.09})`;
    x.beginPath(); x.ellipse(r() * W, r() * H, 12 + r() * 70, 2 + r() * 7, 0, 0, TAU); x.fill();
  }
  x.filter = 'blur(1.5px)'; x.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function Atmosphere({ r, color }: { r: number; color: string }) {
  const mat = useMemo(() => atmosphereMaterial(color), [color]);
  return <mesh scale={1.1} material={mat}><sphereGeometry args={[r, 48, 32]} /></mesh>;
}

// Matières lumineuses : au-delà de 1, l'effet de lueur (bloom) les fait rayonner.
const Glow = ({ color, k = 2.2 }: { color: string; k?: number }) =>
  <meshStandardMaterial color={color} emissive={color} emissiveIntensity={k} toneMapped={false} />;
const Pearl = ({ color = '#e9e9e4' }: { color?: string }) =>
  <meshStandardMaterial color={color} metalness={0.35} roughness={0.35} />;

function useSpin(speed: number) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += dt * speed * anim; });
  return ref;
}

export function Body({ p }: { p: Project }) {
  const pos = useMemo(() => bodyPos(p), [p]);
  const go = useStore(s => s.go);
  const r = p.taille;
  const click = (e: ThreeEvent<MouseEvent>) => { if (e.delta < 8) { e.stopPropagation(); go(p.slug); } };
  return (
    <group position={pos}>
      {p.ordre === 0 && <NotesFollow />}
      {p.type === 'station' ? <Station p={p} /> : p.type === 'ceinture' ? <Belt p={p} /> : <Planet p={p} />}
      <mesh onClick={click}
        onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { document.body.style.cursor = ''; }}>
        <sphereGeometry args={[r * 1.8, 12, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Planet({ p }: { p: Project }) {
  const map = useMemo(() => surface(p.couleur, p.ordre + 1), [p]);
  const spin = useSpin(0.06);
  const D = DECORS[p.decor];
  return (
    <>
      <group ref={spin} rotation-z={0.25}>
        <mesh><sphereGeometry args={[p.taille, 96, 64]} /><meshStandardMaterial map={map} roughness={0.85} metalness={0} /></mesh>
      </group>
      <Atmosphere r={p.taille} color={shade(p.couleur, 0.12).getStyle()} />
      <Impact r={p.taille} color={p.couleur} />
      {D && <D r={p.taille} color={p.couleur} />}
    </>
  );
}

// La station d'accueil : un axe habité, un grand anneau qui tourne, des panneaux solaires.
function Station({ p }: { p: Project }) {
  const M = useMats();
  const ring = useSpin(0.07);
  const bob = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { if (bob.current) bob.current.position.y = Math.sin(clock.elapsedTime * 0.4) * 0.4 * anim; });
  return (
    <group ref={bob}>
      <group scale={p.taille / 12} rotation={[0.1, 0.5, 0.16]}>
        {/* Axe central */}
        <T f={2.6} b={2.6} l={22} m="hull" t={8} vertical />
        <T f={1.3} b={2.6} l={5} p={[0, 13.5, 0]} m="plain" t={6} vertical />
        <T f={2.6} b={1.8} l={4} p={[0, -13, 0]} m="plain" t={6} vertical />
        <T f={0.14} b={0.14} l={10} p={[0, 21, 0]} m="grey" seg={6} vertical />
        <T f={3.9} b={3.9} l={1.2} p={[0, 4, 0]} m="dark" t={6} seg={32} vertical />
        <T f={3.9} b={3.9} l={1.2} p={[0, -4, 0]} m="dark" t={6} seg={32} vertical />
        {/* Anneau habité */}
        <group ref={ring}>
          <mesh rotation-x={Math.PI / 2} geometry={torusGeo(15.5, 1.7, 9)} material={M.hull} />
          <mesh rotation-x={Math.PI / 2}>
            <torusGeometry args={[15.5, 0.18, 6, 160]} />
            <meshBasicMaterial color={new THREE.Color(p.couleur).multiplyScalar(3)} toneMapped={false} />
          </mesh>
          {[0, 1, 2].map(k => (
            <group key={k} rotation-y={(k * TAU) / 3}>
              <B s={[0.7, 0.7, 27]} m="plain" t={6} />
              <B s={[1.6, 1.6, 3]} p={[0, 0, 13.6]} m="grey" t={6} />
            </group>
          ))}
        </group>
        {/* Panneaux solaires */}
        <B s={[38, 0.5, 0.5]} p={[0, -9, 0]} m="grey" t={6} />
        {[-1, 1].map(s => [11, 21].map(x => (
          <group key={`${s}${x}`} position={[s * x, -9, 0]} rotation-x={0.5}>
            <B s={[8.5, 0.15, 6]} m="solar" t={6} />
          </group>
        )))}
        <Lamp p={[0, 26.2, 0]} c={p.couleur} size={3.5} strobe={2} />
        <Lamp p={[0, 16.2, 0]} c={WHITE} size={2} />
        <StationEgg color={p.couleur} home={p.ordre === 0} />
      </group>
    </group>
  );
}

function Belt({ p }: { p: Project }) {
  const spin = useSpin(0.08);
  const rocks = useMemo(() => Array.from({ length: 26 }, (_, k) => {
    const a = (k / 26) * TAU, d = 6 + (k % 5) * 1.5, big = k % 6 === 0;
    return { pos: [Math.cos(a) * d, Math.sin(k * 2.3) * 2, Math.sin(a) * d] as [number, number, number], s: big ? 2.2 : 0.6 + (k % 3) * 0.4, glow: k % 7 === 3 };
  }), []);
  return (
    <group ref={spin} name="ceinture">{/* retrouvée par ce nom dans eggs/AsteroidesScene */}
      {rocks.map((r, k) => (
        <mesh key={k} position={r.pos} rotation={[k, k * 2, 0]}>
          <icosahedronGeometry args={[r.s, 0]} />
          {r.glow ? <Glow color={p.couleur} k={1.6} /> : <meshStandardMaterial color={k % 2 ? '#56544f' : '#7a7770'} roughness={0.95} flatShading />}
        </mesh>
      ))}
      <CeintureEgg color={p.couleur} />
    </group>
  );
}

// --- Décors autour des planètes -------------------------------------------
// Chaque décor finit par un composant « …Egg » : sa réaction aux tirs, qui anime les éléments
// placés avant lui dans le même groupe. Garder leur ordre et leur nombre.
type DecorProps = { r: number; color: string };

function Serpent({ r }: DecorProps) {
  const spin = useSpin(-0.45);
  const R = r * 1.7;
  return (
    <group rotation={[0.45, 0, 0.2]}>
      <group ref={spin}>
        {Array.from({ length: 18 }, (_, k) => {
          const a = -k * 0.16, s = k ? 1.2 - k * 0.035 : 1.5;
          return <mesh key={k} position={[Math.cos(a) * R, 0, Math.sin(a) * R]}>
            <sphereGeometry args={[s, 20, 14]} />{k ? <Pearl color={k % 2 ? '#e9e9e4' : '#9fd8d2'} /> : <Glow color="#ff6b4a" k={2.5} />}
          </mesh>;
        })}
        <mesh position={[Math.cos(0.9) * R, 0, Math.sin(0.9) * R]}><sphereGeometry args={[1, 16, 12]} /><Glow color="#5fd38a" k={1.8} /></mesh>
        <SerpentEgg r={r} />
      </group>
    </group>
  );
}

function Ondes({ r, color }: DecorProps) {
  const curves = useMemo(() => [[1.75, 9, 1.4], [2.15, 14, 0.8]].map(([R, f, amp]) =>
    new THREE.CatmullRomCurve3(Array.from({ length: 240 }, (_, i) => {
      const a = (i / 240) * TAU;
      return new THREE.Vector3(Math.cos(a) * R * r, Math.sin(a * f) * amp, Math.sin(a) * R * r);
    }), true)), [r]);
  const a = useSpin(0.25), b = useSpin(-0.18);
  return (
    <group rotation-z={-0.3}>
      <group ref={a}><mesh><tubeGeometry args={[curves[0], 500, 0.2, 6, true]} /><Glow color={color} k={2.6} /></mesh></group>
      <group ref={b}><mesh><tubeGeometry args={[curves[1], 500, 0.16, 6, true]} /><Glow color="#9fc6ff" k={2} /></mesh></group>
      <OndesEgg r={r} />
    </group>
  );
}

function Lunes({ r, color }: DecorProps) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const moons = [[1.7, 1.5, 0.5], [2.1, 1.2, -0.35], [2.5, 1.8, 0.25], [2.9, 1.3, -0.2], [1.95, 1, 0.7]];
  useFrame(({ clock }) => moons.forEach(([d, , sp], k) => {
    const m = refs.current[k]; if (!m) return;
    const a = k * 1.3 + clock.elapsedTime * sp * anim, D = d * r;
    m.position.set(Math.cos(a) * D, Math.sin(a) * D * (k - 2) * 0.12, Math.sin(a) * D);
    if (m.userData.off) m.position.add(m.userData.off); // lune déviée par un tir
  }));
  return <group>{moons.map(([, s], k) => (
    <mesh key={k} ref={el => { refs.current[k] = el; }}>
      <sphereGeometry args={[s, 24, 16]} />{k === 4 ? <Glow color={color} k={2.4} /> : <meshStandardMaterial color={['#dcdad4', '#8f8c86', '#b9bdc2', '#6f6c66'][k]} roughness={0.95} />}
    </mesh>
  ))}<LunesEgg r={r} color={color} /></group>;
}

function Bulles({ r }: DecorProps) {
  const spin = useSpin(0.2);
  const R = r * 1.8;
  return (
    <group rotation-z={0.2}><group ref={spin}>
      {Array.from({ length: 16 }, (_, k) => {
        const a = (k / 16) * TAU;
        return <RoundedBox key={k} args={[1.5 + (k % 3) * 0.6, 1, 0.25]} radius={0.12}
          position={[Math.cos(a) * R, Math.sin(k * 1.7) * 1.2, Math.sin(a) * R]} rotation-y={-a + Math.PI / 2}>
          {k % 4 ? <Pearl /> : <Glow color="#ff9cc9" k={1.8} />}
        </RoundedBox>;
      })}
      <BullesEgg r={r} />
    </group></group>
  );
}

function Globe({ r, color }: DecorProps) {
  const spin = useSpin(0.07);
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(r * 1.05, 2)), [r]);
  const pins = useMemo(() => Array.from({ length: 14 }, (_, k) => {
    const d = new THREE.Vector3(Math.sin(k * 7.1), Math.cos(k * 3.3), Math.sin(k * 5.7)).normalize();
    return { pos: d.clone().multiplyScalar(r + 0.6), q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d) };
  }), [r]);
  return (
    <>
      <group ref={spin}>
        <lineSegments geometry={edges}><lineBasicMaterial color={shade(color, 0.25).getStyle()} transparent opacity={0.6} /></lineSegments>
        {pins.map((p, k) => <mesh key={k} position={p.pos} quaternion={p.q}><coneGeometry args={[0.3, 1.4, 8]} /><Glow color={k % 3 ? '#9cc8f0' : '#ff6b4a'} k={2} /></mesh>)}
        <GlobeEgg r={r} color={color} />
      </group>
      <mesh rotation-x={Math.PI / 2 - 0.3}><torusGeometry args={[r * 1.45, 0.12, 8, 120]} /><Glow color={color} k={1.8} /></mesh>
    </>
  );
}

function Anneaux({ r, color }: DecorProps) {
  return (
    <group rotation={[Math.PI / 2 - 0.35, 0, 0.2]}>
      <mesh><ringGeometry args={[r * 1.35, r * 1.9, 96]} /><meshStandardMaterial color={color} transparent opacity={0.35} side={THREE.DoubleSide} /></mesh>
      <mesh><ringGeometry args={[r * 2.0, r * 2.08, 96]} /><Glow color={color} k={1.6} /></mesh>
      <AnneauxEgg r={r} color={color} />
    </group>
  );
}

function Pierres({ r }: DecorProps) {
  const spin = useSpin(0.15);
  const R = r * 1.75;
  return (
    <group rotation={[0.35, 0, -0.15]}><group ref={spin}>
      {Array.from({ length: 22 }, (_, k) => {
        const a = (k / 22) * TAU;
        return <mesh key={k} position={[Math.cos(a) * R, 0, Math.sin(a) * R]} scale={[1, 0.45, 1]}>
          <sphereGeometry args={[0.9, 20, 12]} />
          {k % 2 ? <meshStandardMaterial color="#15121f" metalness={0.4} roughness={0.2} /> : <Pearl color="#f7f5fb" />}
        </mesh>;
      })}
      <mesh rotation-x={Math.PI / 2}><ringGeometry args={[R - 0.15, R + 0.15, 96]} /><Glow color="#ff6b4a" k={1.4} /></mesh>
      <PierresEgg r={r} />
    </group></group>
  );
}

function Reseau({ r, color }: DecorProps) {
  const spin = useSpin(0.12);
  const { nodes, lines } = useMemo(() => {
    const nodes = Array.from({ length: 16 }, (_, k) => {
      const yy = 1 - (2 * (k + 0.5)) / 16, phi = k * 2.39996, R = r * 1.65;
      const rr = Math.sqrt(1 - yy * yy);
      return new THREE.Vector3(Math.cos(phi) * rr * R, yy * R * 0.6, Math.sin(phi) * rr * R);
    });
    const pts: number[] = [];
    nodes.forEach((a, i) => {
      nodes.map((b, j) => [j, a.distanceTo(b)] as const).filter(([j]) => j !== i).sort((x, y) => x[1] - y[1]).slice(0, 2)
        .forEach(([j]) => pts.push(a.x, a.y, a.z, nodes[j].x, nodes[j].y, nodes[j].z));
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return { nodes, lines: g };
  }, [r]);
  return (
    <group ref={spin}>
      <lineSegments geometry={lines}><lineBasicMaterial color={color} transparent opacity={0.7} /></lineSegments>
      {nodes.map((n, k) => <mesh key={k} position={n}><sphereGeometry args={[k % 4 ? 0.45 : 0.75, 16, 12]} />{k % 4 ? <Pearl /> : <Glow color={color} k={2.4} />}</mesh>)}
      <ReseauEgg r={r} color={color} />
    </group>
  );
}

const DECORS: Record<string, ((p: DecorProps) => React.JSX.Element) | null> = {
  serpent: Serpent, ondes: Ondes, lunes: Lunes, bulles: Bulles, globe: Globe,
  anneaux: Anneaux, pierres: Pierres, reseau: Reseau, aucun: null,
};
