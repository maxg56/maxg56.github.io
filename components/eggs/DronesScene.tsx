'use client';
import * as THREE from 'three';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Project } from '@/lib/types';
import { useStore } from '../store';
import { bodyPos, reach } from '../universe/Bodies';
import { anim, boxGeo, halo, torusGeo, useMats } from '../universe/kit';
import { B, Engine, GREEN, Lamp, RED, T } from '../universe/Parts';
import { flight } from '../universe/Ship';
import { burst, touches, useTarget } from '../universe/Shots';
import { WAKE, bolts, drones, game, hitBeacon, hitDrone, place, reset, step, useCombat, type Disc, type Drone, type Fx } from './dronesCombat';
import { markEls } from './Drones';
import { discover } from './secrets';

const calm = anim < 1; // prefers-reduced-motion
const EMBER = '#ff8a4a';
const v = new THREE.Vector3(), dummy = new THREE.Object3D();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// Chasseur automatique : coque ronde, œil rouge unique, deux bras coudés qui portent les réacteurs. Avant vers -Z.
interface Handle { group: THREE.Group; eye: THREE.Sprite }
const DroneModel = forwardRef<Handle, { d: Drone }>(function DroneModel({ d }, ref) {
  const M = useMats();
  const group = useRef<THREE.Group>(null), eye = useRef<THREE.Sprite>(null);
  useImperativeHandle(ref, () => ({ group: group.current!, eye: eye.current! }), []);
  const glow = useMemo(() => new THREE.Color(RED).multiplyScalar(3), []);
  const power = useMemo(() => () => Math.min(1, 0.3 + Math.hypot(d.vx, d.vz) / 45), [d]);
  return (
    <group ref={group} visible={false} scale={d.boss ? 1.7 : 1}>
      <mesh scale={[1, 0.82, 1.15]} material={M.plain}><sphereGeometry args={[1.45, 32, 20]} /></mesh>
      <mesh geometry={torusGeo(1.4, 0.13, 4)} rotation-x={Math.PI / 2} scale={[1.05, 1.2, 1]} material={M.dark} />
      <T f={0.72} b={0.95} l={0.7} p={[0, 0, -1.5]} m="black" />
      <mesh position={[0, 0, -1.78]} material={M.red}><sphereGeometry args={[0.34, 16, 12]} /></mesh>
      <sprite ref={eye} position={[0, 0, -2.1]} scale={2}>
        <spriteMaterial map={halo()} color={glow} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
      <B s={[0.5, 0.35, 1.7]} p={[0, 1.15, 0.35]} m="dark" t={4} />
      {[-1, 1].map(s => (
        <group key={s}>
          <B s={[1.9, 0.26, 0.9]} p={[s * 2, 0.32, 0.15]} r={[0, s * -0.12, s * 0.32]} m="grey" t={4} />
          <B s={[0.24, 1.9, 1.5]} p={[s * 2.95, 0.1, 0]} r={[0, 0, s * -0.16]} m={d.boss ? 'paint' : 'plain'} t={4} />
          <T f={0.1} b={0.16} l={2.2} p={[s * 2.98, -0.75, -1.2]} m="dark" seg={10} />
          <T f={0.34} b={0.42} l={1.5} p={[s * 2.6, 0.55, 0.9]} m="dark" t={4} />
          <Engine p={[s * 2.6, 0.55, 1.6]} r={0.42} len={2.8} color={EMBER} k={1.8} glowK={0.3} power={power} />
          <Lamp p={[s * 2.98, -0.75, -2.35]} c={RED} size={1.1} />
        </group>
      ))}
      {/* Le meneur : crête, blindage peint et double antenne */}
      {d.boss && <>
        <B s={[0.3, 1.5, 2]} p={[0, 1.75, 0.6]} r={[-0.35, 0, 0]} m="paint" t={4} />
        <B s={[2, 0.24, 1.5]} p={[0, -1.15, 0.1]} m="paint" t={4} />
        {[-0.7, 0.7].map(x => <B key={x} s={[0.07, 1.7, 0.07]} p={[x, 1.7, -0.1]} r={[0.2, 0, x * -0.4]} m="dark" />)}
        <Lamp p={[0, 2.5, 0.9]} c={RED} size={2} strobe={1.8} />
      </>}
    </group>
  );
});

// Épave d'un ancien satellite, dérivant lentement. Ses témoins s'allument un à un sous les tirs.
function Wreck({ at }: { at: THREE.Vector3 }) {
  const M = useMats();
  const ref = useRef<THREE.Group>(null), lamps = useRef<(THREE.Group | null)[]>([]), off = useRef<THREE.Group>(null), won = useRef<THREE.Group>(null);
  const kick = useRef(0);
  useTarget(s => {
    if (!touches(s, at, 5)) return false;
    burst(v.copy(s.pos).lerp(at, 0.5), RED, 10, 12);
    const { phase } = useCombat.getState();
    if (phase === 'combat') return true;
    kick.current = 1;
    if (hitBeacon()) { burst(at, RED, 40, 22); discover('drones'); }
    return true;
  });
  useFrame(({ clock }, raw) => {
    const g = ref.current; if (!g) return;
    const dt = Math.min(raw, 0.05), t = clock.elapsedTime * anim, { phase } = useCombat.getState();
    kick.current *= Math.exp(-3 * dt);
    g.rotation.set(0.35 + Math.sin(t * 0.2) * 0.12, t * 0.1, 0.4 + Math.sin(clock.elapsedTime * 22) * kick.current * 0.12 * anim);
    lamps.current.forEach((l, i) => { if (l) l.visible = i < game.hits; });
    if (off.current) off.current.visible = phase !== 'victoire';
    if (won.current) won.current.visible = phase === 'victoire';
  });
  return (
    <group position={at}>
      <group ref={ref}>
        <T f={1.3} b={1.5} l={4.2} m="plain" t={6} />
        <T f={0.5} b={1.3} l={0.9} p={[0, 0, -2.5]} m="dark" />
        <mesh geometry={torusGeo(1.55, 0.14, 4)} material={M.dark} />
        <B s={[5, 0.12, 1.9]} p={[4, 0, 0.2]} m="solar" />
        <B s={[1.8, 0.12, 1.9]} p={[-2.5, 0.25, 0.2]} r={[0, 0.15, -0.35]} m="solar" />
        <B s={[1.3, 0.1, 0.9]} p={[-4.6, 1.4, -0.8]} r={[0.7, 0.5, -0.9]} m="solar" />
        <mesh position={[0, -0.3, 2.7]} rotation-x={0.5} scale={[1, 1, 0.45]} material={M.grey}><sphereGeometry args={[1.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        <B s={[0.1, 2.4, 0.1]} p={[0, 2.2, -0.6]} r={[0.15, 0, 0.2]} m="dark" />
        {Array.from({ length: WAKE }, (_, i) => (
          <group key={i} ref={el => { lamps.current[i] = el; }} visible={false}><Lamp p={[0, 1.6, 1.7 - i * 0.75]} c={EMBER} size={1.3} /></group>
        ))}
        <group ref={off}><Lamp p={[-0.24, 3.5, -0.8]} c={RED} size={6} strobe={2.4} /></group>
        <group ref={won} visible={false}><Lamp p={[-0.24, 3.5, -0.8]} c={GREEN} size={4} /></group>
      </group>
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

const CHUNKS = 48, BLASTS = 4;
interface Chunk { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Vector3; s: number; life: number }

export default function DronesScene({ projects }: { projects: Project[] }) {
  const M = useMats();
  const fighting = useCombat(s => s.phase !== 'repos');
  const [ready, setReady] = useState(false); // les drones ne sont construits qu'au premier réveil
  if (fighting && !ready) setReady(true);

  const { discs, at } = useMemo(() => {
    const bodies = projects.map(p => ({ v: bodyPos(p), R: reach(p), r: p.type === 'ceinture' ? 0 : p.type === 'station' ? p.taille * 0.4 : p.taille }));
    const discs: Disc[] = bodies.map(b => ({ x: b.v.x, z: b.v.z, R: b.R + 5, r: b.r }));
    // Même limite de vol que dans Universe.tsx
    const c = new THREE.Vector3();
    bodies.forEach(b => c.add(b.v));
    c.divideScalar(bodies.length || 1);
    const limit = Math.max(...bodies.map(b => b.v.distanceTo(c))) + 70;
    const p = place(bodies.map(b => ({ x: b.v.x, z: b.v.z, R: b.R, r: b.r })), { x: 0, z: 56 }, c, limit);
    discs.push({ ...p, R: 9, r: 0 }); // les drones évitent aussi l'épave
    return { discs, at: new THREE.Vector3(p.x, 0, p.z) };
  }, [projects]);
  useEffect(() => { game.x = at.x; game.z = at.z; return reset; }, [at]);

  const models = useRef<(Handle | null)[]>([]);
  const boltMesh = useRef<THREE.InstancedMesh>(null), chunkMesh = useRef<THREE.InstancedMesh>(null), bubble = useRef<THREE.Mesh>(null);
  const blastEls = useRef<(THREE.Sprite | null)[]>([]);
  const boltMat = useMemo(boltGlow, []);
  const shieldMat = useMemo(bubbleMat, []);
  const F = useRef({ chunks: [] as Chunk[], blast: Array.from({ length: BLASTS }, () => 0), next: 0, shake: 0, hit: 0, smoke: 0 });
  useEffect(() => () => { boltMat.dispose(); shieldMat.dispose(); }, [boltMat, shieldMat]);

  const fx = useMemo<Fx>(() => ({
    kill: d => {
      const f = F.current, n = d.boss ? 22 : 9;
      v.set(d.x, d.y, d.z);
      burst(v, EMBER, d.boss ? 70 : 34, d.boss ? 34 : 24); burst(v, '#fff1dc', d.boss ? 30 : 12, 14); burst(v, RED, 10, 32);
      for (let i = 0; i < n; i++) {
        if (f.chunks.length >= CHUNKS) f.chunks.shift();
        f.chunks.push({
          p: v.clone(), v: new THREE.Vector3().randomDirection().multiplyScalar(6 + Math.random() * 13).add(dummy.position.set(d.vx * 0.5, 0, d.vz * 0.5)),
          r: new THREE.Vector3().randomDirection().multiplyScalar(5), s: (d.boss ? 1.5 : 1) * (0.35 + Math.random() * 0.8), life: 1.3 + Math.random() * 0.9,
        });
      }
      const el = blastEls.current[f.next];
      if (el) { el.position.copy(v); el.userData.size = d.boss ? 34 : 17; f.blast[f.next] = 1; f.next = (f.next + 1) % BLASTS; }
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
      if (!d.on || d.state === 'fuite') continue;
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

  useFrame(({ camera, clock }, raw) => {
    const dt = Math.min(raw, 0.05), st = useStore.getState(), paused = !!st.open || st.map, f = F.current;
    if (!paused) step(dt, craft(), discs, fx);
    else if (game.grace < 1.5) game.grace = 1.5; // un répit au retour d'une fiche

    const { phase } = useCombat.getState();
    drones.forEach((d, i) => {
      const m = models.current[i]; if (!m) return;
      m.group.visible = d.on;
      if (!d.on) return;
      m.group.position.set(d.x, d.y, d.z);
      m.group.rotation.set(0, d.h, d.bank, 'YXZ');
      m.eye.scale.setScalar(2 + d.charge * 5);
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
    if (cm) {
      for (let i = f.chunks.length - 1; i >= 0; i--) { const c = f.chunks[i]; c.life -= dt; if (c.life <= 0) f.chunks.splice(i, 1); else c.p.addScaledVector(c.v, dt); }
      f.chunks.forEach((c, i) => {
        dummy.position.copy(c.p); dummy.rotation.set(c.r.x * c.life, c.r.y * c.life, c.r.z * c.life);
        const s = c.s * Math.min(1, c.life * 1.6); dummy.scale.set(s, s * 0.35, s * 1.5); dummy.updateMatrix();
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
      {ready && drones.map((d, i) => <DroneModel key={i} d={d} ref={el => { models.current[i] = el; }} />)}
      <instancedMesh ref={boltMesh} args={[undefined, boltMat, bolts.length]} frustumCulled={false}><sphereGeometry args={[1.1, 20, 14]} /></instancedMesh>
      <instancedMesh ref={chunkMesh} args={[boxGeo(1, 1, 1, 3), M.grey, CHUNKS]} frustumCulled={false} />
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
    let show = !hidden && d.on && d.state !== 'fuite';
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
