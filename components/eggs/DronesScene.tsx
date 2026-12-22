'use client';
import * as THREE from 'three';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Project } from '@/lib/types';
import { useStore } from '../store';
import { bodyPos, reach } from '../universe/Bodies';
import { anim, boxGeo, halo, rand, useMats } from '../universe/kit';
import { B, Engine, Greebles, Lamp, RED, T, WHITE, type MatName, type V3 } from '../universe/Parts';
import { flight } from '../universe/Ship';
import { burst, touches, useTarget } from '../universe/Shots';
import { WAKE, bolts, dock, drones, game, hitBeacon, hitDrone, live, place, reachable, reset, step, useCombat, type Disc, type Drone, type Fx } from './dronesCombat';
import { markEls } from './Drones';
import { discover } from './secrets';

const calm = anim < 1; // prefers-reduced-motion
const EMBER = '#ff8a4a';
const v = new THREE.Vector3(), dummy = new THREE.Object3D();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// Lame en croissant, pointe vers l'avant : la même tôle extrudée que l'aile du vaisseau.
let blade: THREE.BufferGeometry | null = null;
function bladeGeo() {
  if (blade) return blade;
  const s = new THREE.Shape();
  [[0, 0.75], [1.5, 0.95], [2.7, 2.1], [3.05, 3.9], [3.75, 2], [3.4, 0], [1.9, -1.05], [0, -0.75]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 2 });
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 5, uv.getY(i) / 5);
  g.rotateX(-Math.PI / 2); g.translate(0, -0.1, 0);
  return (blade = g);
}

interface Handle { group: THREE.Group; lit: THREE.Group; eye: THREE.Sprite; glare: THREE.Sprite; arms: (THREE.Group | null)[] }

// Chasseur automatique : coque à facettes comme les porte-vaisseaux, œil rouge, deux lames repliables,
// un gros réacteur ambré. Le meneur a quatre lames peintes, une tour et trois réacteurs. Avant vers -Z.
const DroneModel = forwardRef<Handle, { d: Drone }>(function DroneModel({ d }, ref) {
  const M = useMats();
  const group = useRef<THREE.Group>(null), lit = useRef<THREE.Group>(null), eye = useRef<THREE.Sprite>(null), glare = useRef<THREE.Sprite>(null);
  const arms = useRef<(THREE.Group | null)[]>([]);
  useImperativeHandle(ref, () => ({ group: group.current!, lit: lit.current!, eye: eye.current!, glare: glare.current!, arms: arms.current }), []);
  const [red, ember] = useMemo(() => [new THREE.Color(RED).multiplyScalar(3), new THREE.Color(EMBER).multiplyScalar(1.1)], []);
  const power = useMemo(() => () => Math.min(1.3, 0.25 + Math.hypot(d.vx, d.vz) / 40), [d]);
  const skin: MatName = d.boss ? 'grey' : 'plain';
  const wings: [number, number][] = d.boss ? [[1, 0.42], [-1, 0.42], [1, -0.42], [-1, -0.42]] : [[1, -0.14], [-1, -0.14]];
  const jets: [number, number, number][] = d.boss ? [[0, 0.1, 0.62], [-1.05, -0.1, 0.45], [1.05, -0.1, 0.45]] : [[0, 0.05, 0.68]];
  const halosProps = { map: halo(), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false } as const;
  return (
    <group ref={group} visible={false} scale={d.boss ? 1.75 : 1.05} rotation-order="YXZ">
      <T f={0.6} b={1.25} l={2.2} p={[0, 0, -1.4]} m={skin} seg={6} sc={[1.1, 0.78, 1]} t={5} />
      <T f={1.25} b={1} l={2.1} p={[0, 0, 0.75]} m={skin} seg={6} sc={[1.1, 0.78, 1]} t={5} />
      <T f={1.3} b={1.3} l={0.28} p={[0, 0, -0.3]} m="dark" seg={6} sc={[1.12, 0.8, 1]} t={4} />
      <B s={[0.55, 0.4, 2.7]} p={[0, 0.92, 0.45]} m="dark" t={4} />
      <B s={[0.16, 1.5, 1.3]} p={[0, -1.15, 0.9]} r={[0.4, 0, 0]} m={d.boss ? 'paint' : skin} t={4} />
      <T f={0.5} b={0.62} l={0.45} p={[0, 0, -2.6]} m="black" />
      <mesh position={[0, 0, -2.75]} material={M.glass}><sphereGeometry args={[0.38, 16, 12]} /></mesh>
      {jets.map(([x, y, r]) => <T key={x} f={r * 1.15} b={r * 1.05} l={1.1} p={[x, y, 1.7]} m="dark" t={4} />)}
      {wings.map(([s, tilt], i) => (
        <group key={i} position={[s * 0.85, tilt > 0 ? 0.25 : -0.05, 0.3]} rotation-z={s * tilt}>
          <group ref={el => { arms.current[i] = el; }}>
            <mesh geometry={bladeGeo()} scale-x={s} material={M[d.boss ? 'paint' : skin]} />
            <B s={[1.2, 0.36, 0.5]} p={[s * 0.75, 0, 0]} m="dark" t={4} />
            {!d.boss && <B s={[0.75, 0.1, 0.32]} p={[s * 2.55, 0.2, -0.75]} r={[0, s * 0.7, 0]} m="paint" t={4} />}
          </group>
        </group>
      ))}
      {d.boss && <>
        <B s={[0.8, 0.9, 1.4]} p={[0, 1.35, 0.7]} m="grey" t={4} />
        <B s={[0.66, 0.1, 0.06]} p={[0, 1.55, -0.02]} m="red" />
        <B s={[0.08, 1.8, 0.08]} p={[0.22, 2.5, 0.9]} m="dark" />
        {[-1, 1].map(s => <B key={s} s={[0.12, 0.7, 1.6]} p={[s * 1.5, 0.1, 1]} m="radiator" />)}
      </>}
      {/* Tout ce qui s'éteint quand il dort */}
      <group ref={lit} visible={false}>
        <mesh position={[0, 0, -2.82]} material={M.red}><sphereGeometry args={[0.34, 16, 12]} /></mesh>
        <sprite ref={eye} position={[0, 0, -3.1]} scale={2}><spriteMaterial {...halosProps} color={red} /></sprite>
        {jets.map(([x, y, r]) => <Engine key={x} p={[x, y, 2.2]} r={r} len={r * 7} color={EMBER} k={2} glowK={0.35} power={power} />)}
        <Lamp p={[0, 1.2, 1.6]} c={RED} size={1.3} />
        {d.boss && <Lamp p={[0.22, 3.4, 0.9]} c={RED} size={2.2} strobe={1.8} />}
        <sprite ref={glare} position={[0, 0.2, 2.6]} visible={false}><spriteMaterial {...halosProps} color={ember} /></sprite>
      </group>
    </group>
  );
});

// Places des drones endormis, au bout des bras de l'épave : position et orientation dans son repère.
const CRADLES: { p: V3; r: V3 }[] = [
  { p: [-6.6, 0.2, 1.8], r: [0.1, 0.5, 0.25] }, { p: [0.4, 5.2, -1.5], r: [-0.25, 2.8, 0.1] }, { p: [6.4, -1, -2.6], r: [0.15, -0.7, -0.3] },
];
const SCRAPS = 26;

// Épave d'un porte-drones, brisée à l'arrière. Trois chasseurs éteints y sont encore accrochés.
// Ses témoins s'allument un à un sous les tirs ; son feu rouge se voit depuis le départ.
function Wreck({ at }: { at: THREE.Vector3 }) {
  const M = useMats();
  const ref = useRef<THREE.Group>(null), lamps = useRef<(THREE.Group | null)[]>([]), on = useRef<THREE.Group>(null);
  const field = useRef<THREE.InstancedMesh>(null), belt = useRef<THREE.Group>(null), beam = useRef<THREE.Sprite>(null), kick = useRef(0);
  const beamColor = useMemo(() => new THREE.Color(RED).multiplyScalar(2.2), []);
  useTarget(s => {
    if (!touches(s, at, 6.5)) return false;
    burst(v.copy(s.pos).lerp(at, 0.5), EMBER, 9, 12);
    if (useCombat.getState().phase === 'combat') return true;
    kick.current = 1;
    if (hitBeacon()) { burst(at, RED, 30, 20); discover('drones'); }
    return true;
  });
  // Débris de l'accident : quelques tôles qui tournent lentement avec l'épave
  useEffect(() => {
    const m = field.current; if (!m) return;
    const r = rand(23);
    for (let i = 0; i < SCRAPS; i++) {
      const a = r() * Math.PI * 2, R = 7 + r() * 7, k = 0.25 + r() * r() * 1.1;
      dummy.position.set(Math.cos(a) * R, (r() - 0.5) * 9, Math.sin(a) * R);
      dummy.rotation.set(r() * 6, r() * 6, r() * 6); dummy.scale.set(k * 1.6, k * 0.25, k); dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  }, []);
  useFrame(({ clock, camera }, raw) => {
    const g = ref.current; if (!g) return;
    const dt = Math.min(raw, 0.05), t = clock.elapsedTime * anim, { phase } = useCombat.getState();
    kick.current *= Math.exp(-3 * dt);
    g.rotation.set(0.16 + Math.sin(t * 0.17) * 0.06, 0.5 + Math.sin(t * 0.06) * 0.35, -0.14 + Math.sin(clock.elapsedTime * 20) * kick.current * 0.06 * anim);
    if (belt.current) belt.current.rotation.y = t * 0.025;
    lamps.current.forEach((l, i) => { if (l) l.visible = i < game.hits; });
    if (on.current) on.current.visible = !game.won;
    if (beam.current) beam.current.scale.setScalar((0.35 + 0.65 * Math.sin(t * 1.3) ** 4) * Math.max(3, Math.min(17, camera.position.distanceTo(at) * 0.1)));
    // De nouveaux drones ne reprennent leur place que hors du regard, une fois tous les autres partis
    if (phase === 'repos' && !game.docked && !game.won && !drones.some(d => d.on && d.state !== 'mort')) {
      v.copy(at).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1.3) dock();
    }
  });
  return (
    <group position={at}>
      <group ref={ref} name="epave">
        {/* Coque à facettes, éventrée à l'arrière */}
        <T f={0.9} b={2.3} l={4.2} p={[0, 0, -5.6]} m="grey" seg={6} sc={[1.25, 0.7, 1]} t={8} />
        <T f={2.3} b={2.4} l={6} p={[0, 0, -0.5]} m="grey" seg={6} sc={[1.25, 0.7, 1]} t={8} />
        <T f={2.1} b={1.5} l={1.2} p={[0, 0, 3]} m="black" seg={6} sc={[1.25, 0.7, 1]} />
        <B s={[2.2, 0.8, 4.4]} p={[0, 1.75, -0.8]} m="dark" t={6} />
        <B s={[1.5, 1.4, 1.6]} p={[0, 2.6, 0.4]} m="grey" t={6} />
        <Greebles n={7} x={[-0.7, 0.7]} z={[-1.4, -0.9]} y={2.1} up={-1} seed={9} m="dark" />
        {/* Longerons tordus et plaque arrachée */}
        {[[-1.6, 0.5, 0.12], [1.5, 0.7, -0.2], [0.4, -1.1, 0.05], [-0.6, 1, -0.1]].map(([x, y, a], i) => (
          <B key={i} s={[0.22, 0.22, 4 + (i % 3)]} p={[x, y, 5]} r={[a * 1.4, a * 2, 0]} m="dark" t={4} />
        ))}
        <B s={[3, 0.18, 2.4]} p={[2.6, 1.1, 5.4]} r={[0.5, 0.4, -0.6]} m="paint" t={6} />
        <B s={[0.16, 2.2, 2.6]} p={[-2.9, -1.2, 4.6]} r={[0.3, 0.5, 0.5]} m="grey" t={6} />
        {/* Bras d'accostage */}
        <B s={[4.4, 0.35, 0.5]} p={[-4, 0.15, 1.3]} m="dark" t={4} />
        <B s={[4.4, 0.35, 0.5]} p={[4, -0.6, -2.2]} r={[0, 0, -0.12]} m="dark" t={4} />
        <B s={[0.35, 2.4, 0.5]} p={[0.3, 3.8, -1.1]} m="dark" t={4} />
        <B s={[0.1, 3.6, 0.1]} p={[-0.4, 5, 0.6]} r={[0.1, 0, 0.12]} m="dark" />
        {Array.from({ length: WAKE }, (_, i) => (
          <group key={i} ref={el => { lamps.current[i] = el; }} visible={false}><Lamp p={[-0.8 + i * 0.4, 1.55, -3.1]} c={EMBER} size={1.4} /></group>
        ))}
        {/* Feu de détresse : une braise fixe et une lueur qui respire, plus large de loin que de près */}
        <group ref={on}>
          <Lamp p={[-0.62, 6.9, 0.8]} c={RED} size={4} />
          <sprite ref={beam} position={[-0.62, 6.9, 0.8]}>
            <spriteMaterial map={halo()} color={beamColor} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </sprite>
          <Lamp p={[0, -0.1, 3.7]} c={EMBER} size={3} strobe={4.6} phase={1} />
          <Lamp p={[0, 0, -7.8]} c={WHITE} size={1.6} strobe={3.4} phase={2} />
        </group>
      </group>
      <group ref={belt}><instancedMesh ref={field} args={[boxGeo(1, 1, 1, 3), M.grey, SCRAPS]} /></group>
    </group>
  );
}

// Bulle du bouclier : visible seulement du côté touché, puis elle s'efface.
const bubbleMat = () => new THREE.ShaderMaterial({
  uniforms: { k: { value: 0 }, dir: { value: new THREE.Vector3(0, 0, 1) } },
  vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  vW = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float k; uniform vec3 dir; varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main(){ float rim = pow(1.0 - abs(dot(vN, vV)), 2.0); float d = dot(vW, dir); float wave = smoothstep(0.25, 0.0, abs(d - (k * 2.0 - 1.0)));
  float a = (rim * 0.55 + wave * 0.35 + smoothstep(0.3, 1.0, d) * 0.4) * k; gl_FragColor = vec4(vec3(0.3, 0.62, 1.0) * a * 1.5, a); }`,
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
});

// Projectile ennemi : un fuseau rouge aux bords fondus, au cœur plus clair.
const boltGlow = () => new THREE.ShaderMaterial({
  vertexShader: `varying vec3 vN; varying vec3 vV;
void main(){ mat4 m = modelViewMatrix * instanceMatrix; vec4 mv = m * vec4(position, 1.0);
  vN = normalize(transpose(inverse(mat3(m))) * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `varying vec3 vN; varying vec3 vV;
void main(){ float f = max(dot(normalize(vN), normalize(vV)), 0.0); float g = pow(f, 2.5);
  gl_FragColor = vec4(vec3(2.6, 0.12, 0.05) * g + vec3(2.4, 1.5, 1.1) * pow(f, 22.0), g); }`,
  transparent: true, depthWrite: false, toneMapped: false,
});

const CHUNKS = 110, BLASTS = 4, KEEP = 26, PUFFS = 150;
interface Chunk { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Vector3; a: number; s: number; life: number }

// Traînées : de petits segments ambrés laissés derrière chaque réacteur, qui s'amincissent en s'effaçant.
interface Puff { a: THREE.Vector3; b: THREE.Vector3; life: number; w: number }
const puffs: Puff[] = Array.from({ length: PUFFS }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), life: 0, w: 1 }));
const tails = drones.map(() => ({ p: new THREE.Vector3(), t: 0, on: false }));
const quat = new THREE.Quaternion(), euler = new THREE.Euler();

export default function DronesScene({ projects }: { projects: Project[] }) {
  const M = useMats();
  const { discs, at } = useMemo(() => {
    const bodies = projects.map(p => ({ v: bodyPos(p), R: reach(p), r: p.type === 'ceinture' ? 0 : p.type === 'station' ? p.taille * 0.4 : p.taille }));
    const discs: Disc[] = bodies.map(b => ({ x: b.v.x, z: b.v.z, R: b.R + 5, r: b.r }));
    const p = place(bodies.map(b => ({ x: b.v.x, z: b.v.z, R: b.R, r: b.r })), { x: 0, z: 56 });
    discs.push({ ...p, R: 15, r: 0 }); // les drones évitent aussi l'épave
    return { discs, at: new THREE.Vector3(p.x, 0, p.z) };
  }, [projects]);
  useEffect(() => { game.x = at.x; game.z = at.z; dock(); return () => { reset(); puffs.forEach(p => { p.life = 0; }); tails.forEach(t => { t.on = false; }); }; }, [at]);

  const models = useRef<(Handle | null)[]>([]);
  const boltMesh = useRef<THREE.InstancedMesh>(null), chunkMesh = useRef<THREE.InstancedMesh>(null), tailMesh = useRef<THREE.InstancedMesh>(null), bubble = useRef<THREE.Mesh>(null);
  const blastEls = useRef<(THREE.Sprite | null)[]>([]);
  const boltMat = useMemo(boltGlow, []);
  const shieldMat = useMemo(bubbleMat, []);
  const tailMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(EMBER).multiplyScalar(0.9), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), []);
  const F = useRef({ chunks: [] as Chunk[], blast: Array.from({ length: BLASTS }, () => 0), next: 0, shake: 0, hit: 0, smoke: 0, puff: 0, wreck: null as THREE.Object3D | null });
  useEffect(() => () => { boltMat.dispose(); shieldMat.dispose(); tailMat.dispose(); }, [boltMat, shieldMat, tailMat]);

  const fx = useMemo<Fx>(() => ({
    kill: d => {
      const f = F.current, n = d.boss ? 26 : 12;
      v.set(d.x, d.y, d.z);
      burst(v, EMBER, d.boss ? 70 : 34, d.boss ? 34 : 24); burst(v, '#fff1dc', d.boss ? 30 : 12, 14); burst(v, RED, 10, 32);
      for (let i = 0; i < n; i++) {
        if (f.chunks.length >= CHUNKS) f.chunks.shift();
        f.chunks.push({
          p: v.clone(), v: new THREE.Vector3().randomDirection().multiplyScalar(4 + Math.random() * 13).add(dummy.position.set(d.vx * 0.5, 0, d.vz * 0.5)),
          r: new THREE.Vector3().randomDirection().multiplyScalar(2.5), a: 0, s: (d.boss ? 1.5 : 1) * (0.35 + Math.random() * 0.8), life: 5 + Math.random() * 6,
        });
      }
      const el = blastEls.current[f.next];
      if (el) { el.position.copy(v); el.userData.size = d.boss ? 34 : 17; f.blast[f.next] = 1; f.next = (f.next + 1) % BLASTS; }
      // Après la victoire, les derniers débris restent là jusqu'au rechargement
      if (game.won) f.chunks.slice(-KEEP).forEach(c => { c.life = 1e6; });
      if (d.boss) f.shake = Math.max(f.shake, 0.5);
    },
    hurt: b => {
      const f = F.current;
      f.shake = 1; f.hit = 1;
      shieldMat.uniforms.dir.value.set(-b.vx, 0, -b.vz).normalize();
      burst(v.set(b.x, b.y, b.z), '#8cc8ff', 16, 14);
    },
  }), [shieldMat]);

  useTarget(s => {
    for (const d of drones) {
      if (!reachable(d, flight.pos.y)) continue;
      // Un peu plus tolérant de loin : viser au clavier ou au pouce reste possible
      const far = Math.hypot(d.x - flight.pos.x, d.z - flight.pos.z);
      if (!touches(s, v.set(d.x, s.pos.y, d.z), (d.boss ? 4.4 : 2.7) + Math.min(1.6, far * 0.03))) continue;
      v.y = d.y;
      if (!hitDrone(d, s.dir.x, s.dir.z, fx)) burst(v, '#ffd9b0', 7, 13);
      return true;
    }
    for (const b of bolts) {
      if (!b.on || !touches(s, v.set(b.x, s.pos.y, b.z), 1.8)) continue;
      b.on = false; burst(v, RED, 6, 10);
      return true;
    }
    return false;
  });

  useFrame(({ camera, clock, scene }, raw) => {
    const dt = Math.min(raw, 0.05), st = useStore.getState(), paused = !!st.open || st.map, f = F.current;
    if (!paused) step(dt, craft(), discs, fx);
    else if (game.grace < 1.5) game.grace = 1.5; // un répit au retour d'une fiche

    const { phase } = useCombat.getState();
    const wreck = (f.wreck ??= scene.getObjectByName('epave') ?? null);
    drones.forEach((d, i) => {
      const m = models.current[i]; if (!m) return;
      m.group.visible = d.on;
      if (!d.on) return;
      const asleep = d.state === 'dort';
      if (asleep) {
        if (!wreck) return;
        wreck.updateWorldMatrix(true, false);
        const c = CRADLES[i];
        v.fromArray(c.p).applyMatrix4(wreck.matrixWorld);
        d.x = v.x; d.y = v.y; d.z = v.z;
        m.group.quaternion.copy(wreck.quaternion).multiply(quat.setFromEuler(euler.set(c.r[0], c.r[1], c.r[2])));
        d.h = euler.setFromQuaternion(m.group.quaternion, 'YXZ').y; euler.order = 'XYZ';
      } else if (d.state === 'mort') {
        if (!paused) { m.group.rotateX(dt * 0.22 * anim); m.group.rotateZ(dt * 0.13 * anim); }
      } else {
        quat.setFromEuler(euler.set(d.pitch, d.h, d.bank, 'YXZ')); euler.order = 'XYZ';
        // Au réveil, il se redresse peu à peu au lieu de pivoter d'un coup
        if (d.state === 'eveil') m.group.quaternion.slerp(quat, d.t < 0.5 ? 0 : 1 - Math.exp(-3 * dt)); else m.group.quaternion.copy(quat);
      }
      m.group.position.set(d.x, d.y, d.z);
      // Endormi, l'œil ne fait que rougeoyer quand on tire sur l'épave
      m.lit.visible = d.state !== 'mort' && !asleep && (d.state !== 'eveil' || d.t > 0);
      m.eye.scale.setScalar(2 + d.charge * 5 + (d.state === 'eveil' ? Math.max(0, 1 - Math.abs(d.t - 0.5) * 2) * 4 : 0));
      const n = d.state === 'mort' ? 0.35 : d.fold;
      m.arms.forEach((a, k) => { if (a) a.rotation.y = (k % 2 ? -1 : 1) * -n * 1.25; });
      const far = Math.hypot(d.x - flight.pos.x, d.z - flight.pos.z);
      m.glare.visible = far > 80;
      if (far > 80) m.glare.scale.setScalar(Math.min(20, (far - 80) * 0.11 + 1));
    });
    marks(camera as THREE.PerspectiveCamera, paused || phase !== 'combat');
    if (paused) return;

    const bm = boltMesh.current, cm = chunkMesh.current;
    if (bm) {
      let n = 0;
      for (const b of bolts) {
        if (!b.on) continue;
        dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(0, Math.atan2(b.vx, b.vz), 0); dummy.scale.set(1, 1, 2); dummy.updateMatrix();
        bm.setMatrixAt(n++, dummy.matrix);
      }
      bm.count = n; bm.instanceMatrix.needsUpdate = true;
    }
    const tm = tailMesh.current;
    if (tm) {
      let n = 0;
      drones.forEach((d, i) => {
        const t = tails[i], fast = d.on && (live(d) || d.state === 'fuite' || d.state === 'eveil' && d.t > 0.6);
        const k = d.boss ? 4.6 : 2.7;
        v.set(d.x + Math.sin(d.h) * k, d.y + 0.1, d.z + Math.cos(d.h) * k);
        if (!fast || !t.on) { t.on = fast; t.p.copy(v); t.t = 0; return; }
        if ((t.t += dt) < 0.045) return;
        const q = puffs[f.puff]; f.puff = (f.puff + 1) % PUFFS;
        q.a.copy(t.p); q.b.copy(v); q.life = q.a.distanceToSquared(v) > 0.05 && q.a.distanceToSquared(v) < 200 ? 1 : 0; q.w = d.boss ? 0.62 : 0.34;
        t.p.copy(v); t.t = 0;
      });
      for (const q of puffs) {
        if ((q.life -= dt * 1.25) <= 0) continue;
        dummy.position.copy(q.a).add(q.b).multiplyScalar(0.5); dummy.lookAt(q.b);
        // Tout près de la caméra, une traînée resterait une poutre orange : on l'affine
        const w = q.w * q.life * q.life * Math.max(0.12, Math.min(1, (dummy.position.distanceTo(camera.position) - 10) / 30));
        dummy.scale.set(w, w, q.a.distanceTo(q.b) * 1.04); dummy.updateMatrix();
        tm.setMatrixAt(n++, dummy.matrix);
      }
      tm.count = n; tm.instanceMatrix.needsUpdate = true;
    }
    if (cm) {
      for (let i = f.chunks.length - 1; i >= 0; i--) { const c = f.chunks[i]; c.life -= dt; if (c.life <= 0) f.chunks.splice(i, 1); else { c.v.multiplyScalar(Math.exp(-0.55 * dt)); c.p.addScaledVector(c.v, dt); c.a += dt * (0.25 + c.v.length() * 0.08) * anim; } }
      f.chunks.forEach((c, i) => {
        dummy.position.copy(c.p); dummy.rotation.set(c.r.x * c.a, c.r.y * c.a, c.r.z * c.a);
        // Un débris qui frôle la caméra rapetisse, pour ne pas masquer la vue
        const s = c.s * Math.min(1, c.life * 1.6) * Math.max(0, Math.min(1, (c.p.distanceTo(camera.position) - 9) / 20)); dummy.scale.set(s, s * 0.35, s * 1.5); dummy.updateMatrix();
        cm.setMatrixAt(i, dummy.matrix);
      });
      cm.count = f.chunks.length; cm.instanceMatrix.needsUpdate = true;
    }
    blastEls.current.forEach((el, i) => {
      if (!el) return;
      const k = (f.blast[i] = Math.max(0, f.blast[i] - dt * 1.7));
      el.visible = k > 0 && !calm;
      el.scale.setScalar(el.userData.size * (1.25 - k * k * 0.95)); el.material.opacity = k * k;
    });

    f.hit = Math.max(0, f.hit - dt * 1.5);
    if (bubble.current) {
      bubble.current.visible = f.hit > 0;
      bubble.current.position.copy(flight.pos); bubble.current.rotation.y = flight.h;
      shieldMat.uniforms.k.value = f.hit;
    }
    // En panne : quelques étincelles s'échappent du vaisseau
    if (phase === 'panne' && (f.smoke -= dt) <= 0) {
      f.smoke = 0.5 + Math.random() * 0.6;
      burst(v.set(flight.pos.x + (Math.random() - 0.5) * 3, flight.pos.y + 0.6, flight.pos.z + (Math.random() - 0.5) * 3), '#ffc27a', 7, 8);
    }
    // Secousse : le pilotage vient de placer la caméra, on la décale juste pour cette image
    f.shake = Math.max(0, f.shake - dt * 2.4);
    if (f.shake > 0 && !calm) {
      const a = f.shake * f.shake * 0.55, t = clock.elapsedTime;
      camera.position.x += Math.sin(t * 47) * a; camera.position.y += Math.sin(t * 39 + 1) * a;
    }
  });

  return (
    <>
      <Wreck at={at} />
      {drones.map((d, i) => <DroneModel key={i} d={d} ref={el => { models.current[i] = el; }} />)}
      <instancedMesh ref={boltMesh} args={[undefined, boltMat, bolts.length]} frustumCulled={false}><sphereGeometry args={[1.1, 20, 14]} /></instancedMesh>
      <instancedMesh ref={chunkMesh} args={[boxGeo(1, 1, 1, 3), M.grey, CHUNKS]} frustumCulled={false} />
      <instancedMesh ref={tailMesh} args={[boxGeo(1, 1, 1), tailMat, PUFFS]} frustumCulled={false} />
      {Array.from({ length: BLASTS }, (_, i) => (
        <sprite key={i} ref={el => { blastEls.current[i] = el; }} visible={false}>
          <spriteMaterial map={halo()} color={EMBER} transparent blending={THREE.AdditiveBlending} depthWrite={false} />
        </sprite>
      ))}
      <mesh ref={bubble} scale={[5.4, 2.8, 5.8]} material={shieldMat} visible={false}><sphereGeometry args={[1, 40, 24]} /></mesh>
    </>
  );
}

const ship = { x: 0, y: 0, z: 0, h: 0, v: 0 };
function craft() {
  ship.x = flight.pos.x; ship.y = flight.pos.y; ship.z = flight.pos.z; ship.h = flight.h; ship.v = flight.v;
  return ship;
}

// Flèches au bord de l'écran vers les drones hors champ, placées comme sur un radar : devant en haut, derrière en bas.
function marks(camera: THREE.PerspectiveCamera, hidden: boolean) {
  const w = innerWidth, h = innerHeight, small = w < 760;
  const top = small ? 250 : 150, bottom = h - (small ? 225 : 95);
  drones.forEach((d, i) => {
    const el = markEls[i]; if (!el) return;
    let show = !hidden && live(d);
    if (show) {
      v.set(d.x, d.y, d.z).project(camera);
      show = v.z > 1 || Math.abs(v.x) > 0.97 || Math.abs(v.y) > 0.95;
    }
    el.style.visibility = show ? 'visible' : 'hidden';
    if (!show) return;
    const a = wrap(Math.atan2(flight.pos.x - d.x, flight.pos.z - d.z) - flight.h);
    const x = w / 2 - Math.sin(a) * (w / 2 - 30), y = (top + bottom) / 2 - Math.cos(a) * ((bottom - top) / 2);
    el.style.transform = `translate(${x}px,${y}px) rotate(${-a}rad) scale(${1 + d.charge * 0.5})`;
    el.style.opacity = String(0.6 + d.charge * 0.4);
  });
}
