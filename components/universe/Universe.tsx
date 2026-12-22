'use client';
import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { Bloom, EffectComposer, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import type { Project } from '@/lib/types';
import { keys, useStore } from '../store';
import { hudEls, labelEls } from '../dom';
import { Body, bodyPos, reach } from './Bodies';
import { route, type Pt } from './route';
import Ship, { flight } from './Ship';
import Shots from './Shots';
import { SCENE } from '../eggs';
import Fleet from './Capitals';
import { Dust, GasGiant, MilkyWay, Starfield, Sun } from './Backdrop';
import { SUN, anim } from './kit';

const sunPos = SUN.clone().multiplyScalar(400);

export default function Universe({ projects, secret }: { projects: Project[]; secret?: Project }) {
  // Centre de la zone de vol : les grands vaisseaux tournent autour.
  const center = useMemo(() => {
    const c = new THREE.Vector3();
    projects.forEach(p => c.add(bodyPos(p)));
    return c.divideScalar(projects.length || 1).setY(0);
  }, [projects]);
  return (
    <Canvas id="space" dpr={[1, 2]} gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: 56, near: 0.5, far: 6000, position: [0, 10, 78] }}>
      <color attach="background" args={['#030305']} />
      <fogExp2 attach="fog" args={['#05060a', 0.0008]} />
      <MilkyWay />
      <Starfield />
      <Sun />
      <GasGiant />
      <Dust />
      {/* Lumière dure d'un seul soleil, et un faible reflet froid de l'autre côté */}
      <ambientLight intensity={0.04} />
      <hemisphereLight args={['#9fb4d4', '#08080b', 0.3]} />
      <directionalLight position={sunPos} intensity={5.2} color="#fff3e2" />
      <directionalLight position={sunPos.clone().negate()} intensity={0.45} color="#4f6f9c" />
      <Environment resolution={128} environmentIntensity={0.55}>
        <Lightformer form="rect" intensity={3} color="#fff1dc" position={SUN.clone().multiplyScalar(9).toArray()} scale={[8, 8, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.6} color="#6f8fbf" position={SUN.clone().multiplyScalar(-9).toArray()} scale={[10, 6, 1]} target={[0, 0, 0]} />
        <Lightformer form="ring" intensity={0.5} color="#ffffff" position={[0, 9, 0]} scale={5} target={[0, 0, 0]} />
      </Environment>
      {projects.map(p => <Body key={p.slug} p={p} />)}
      <Fleet center={center} />
      <Pilot projects={projects} />
      <Shots projects={projects} />
      {SCENE.map((Egg, i) => <Egg key={i} projects={projects} secret={secret} />)}
      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur luminanceThreshold={1.15} luminanceSmoothing={0.25} intensity={0.85} radius={0.72} />
        <ToneMapping mode={6} />
        <Vignette offset={0.22} darkness={0.72} />
        <Noise premultiply opacity={0.5} />
        <SMAA />
      </EffectComposer>
    </Canvas>
  );
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// Pilotage manuel et automatique, caméra de poursuite, étiquettes et cadran.
function Pilot({ projects }: { projects: Project[] }) {
  const ship = useRef<THREE.Group>(null);
  // r : rayon de la sphère (pour l'étiquette) ; R : encombrement réel, décor compris.
  const bodies = useMemo(() => projects.map(p => {
    const R = reach(p);
    return { p, v: bodyPos(p), r: p.type === 'ceinture' ? 11 : p.taille, R, hit: R + 2, stop: R + 12, near: R + 20 };
  }), [projects]);
  const discs = useMemo(() => bodies.map(b => ({ x: b.v.x, z: b.v.z, R: b.R + 7 })), [bodies]);
  const S = useRef({ pos: new THREE.Vector3(0, 0, 56), h: 0, v: 0, bank: 0 });
  const nav = useRef<{ slug: string | null; path: Pt[]; at: number }>({ slug: null, path: [], at: 0 });
  const cam = useRef({ pos: new THREE.Vector3(0, 10, 78), look: new THREE.Vector3(0, 0, 40) });
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const { camera } = useThree();
  const center = useMemo(() => {
    const c = new THREE.Vector3();
    bodies.forEach(b => c.add(b.v));
    return c.divideScalar(bodies.length || 1);
  }, [bodies]);
  const limit = useMemo(() => Math.max(...bodies.map(b => b.v.distanceTo(center))) + 70, [bodies, center]);

  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.05), s = S.current, st = useStore.getState();
    const flying = !st.open && !st.map && !flight.held;
    const warp = flight.warp;
    if (warp) { s.pos.x = warp.x; s.pos.z = warp.z; s.h = warp.h; s.v = warp.v; flight.warp = null; }
    const target = st.target ? bodies.find(b => b.p.slug === st.target) ?? null : null;
    const dist = (b: { v: THREE.Vector3 }) => Math.hypot(b.v.x - s.pos.x, b.v.z - s.pos.z);
    const bearing = (b: { v: THREE.Vector3 }) => Math.atan2(-(b.v.x - s.pos.x), -(b.v.z - s.pos.z));

    let thrust = keys.up ? 1 : keys.down ? -0.7 : 0;
    let turn = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    const n = nav.current, t = clock.elapsedTime;
    if (!target) n.slug = null;
    if (target && flying) {
      // Pilote automatique : suit un itinéraire qui contourne tous les corps, recalculé régulièrement
      const here = { x: s.pos.x, z: s.pos.z };
      if (n.slug !== target.p.slug || t - n.at > 0.3) {
        n.path = route(here, { x: target.v.x, z: target.v.z }, target.stop, discs);
        n.slug = target.p.slug; n.at = t;
      }
      while (n.path.length > 1 && Math.hypot(n.path[0].x - here.x, n.path[0].z - here.z) < 7) n.path.shift();
      const wp = n.path[0];
      const diff = wrap(Math.atan2(-(wp.x - here.x), -(wp.z - here.z)) - s.h);
      let left = Math.hypot(wp.x - here.x, wp.z - here.z);
      for (let i = 1; i < n.path.length; i++) left += Math.hypot(n.path[i].x - n.path[i - 1].x, n.path[i].z - n.path[i - 1].z);
      turn = Math.max(-1, Math.min(1, diff * 2.4));
      // Ralentit à l'arrivée et dans les virages serrés, pour ne jamais élargir la trajectoire
      const bend = Math.abs(diff) > 0.3 ? Math.max(0.12, 1 - (Math.abs(diff) - 0.3) / 1.1) : 1;
      const want = Math.max(0, Math.min(46, left * 0.9)) * bend;
      thrust = want > s.v ? 1 : 0;
      s.v += (want - s.v) * Math.min(1, dt * 2.4);
      if (n.path.length === 1 && dist(target) < target.stop + 2 && Math.abs(s.v) < 3) {
        st.set({ open: target.p.slug, target: null, near: target.p.slug });
      }
    } else if (!flying) {
      thrust = 0; turn = 0;
      s.v *= Math.exp(-3 * dt);
    } else {
      s.v += thrust * 30 * dt;
      s.v *= Math.exp(-(0.85 + flight.drag) * dt);
      s.v = Math.max(-14, Math.min(48, s.v));
    }
    s.h += turn * 1.9 * dt;
    s.pos.x += (flight.kx - Math.sin(s.h) * s.v) * dt;
    s.pos.z += (flight.kz - Math.cos(s.h) * s.v) * dt;
    flight.kx *= Math.exp(-3.5 * dt); flight.kz *= Math.exp(-3.5 * dt);

    // Altitude : suit doucement celle de la planète la plus proche
    let closest = bodies[0], cd = Infinity;
    for (const b of bodies) { const d = dist(b); if (d < cd) { cd = d; closest = b; } }
    if (closest) s.pos.y += (closest.v.y * Math.max(0, 1 - cd / 90) - s.pos.y) * Math.min(1, dt);
    // On ne traverse pas les planètes, et l'univers est borné
    for (const b of bodies) {
      const dx = s.pos.x - b.v.x, dz = s.pos.z - b.v.z, d = Math.hypot(dx, dz), min = b.hit;
      if (d < min && d > 0.01) { s.pos.x = b.v.x + (dx / d) * min; s.pos.z = b.v.z + (dz / d) * min; s.v *= 0.6; }
    }
    const R = Math.hypot(s.pos.x - center.x, s.pos.z - center.z);
    if (R > limit) { s.pos.x = center.x + ((s.pos.x - center.x) / R) * limit; s.pos.z = center.z + ((s.pos.z - center.z) / R) * limit; s.v *= 0.9; }

    flight.v = s.v; flight.thrust = thrust; flight.h = s.h; flight.pos.copy(s.pos);
    s.bank += (turn * 0.45 * Math.min(1, Math.abs(s.v) / 10 + 0.3) - s.bank) * Math.min(1, dt * 4);
    if (ship.current) {
      ship.current.position.copy(s.pos);
      ship.current.position.y += Math.sin(clock.elapsedTime * 1.3) * 0.2 * anim;
      ship.current.rotation.set(-thrust * 0.05, s.h, s.bank, 'YXZ');
    }

    // Caméra de poursuite
    const back = tmp.set(Math.sin(s.h), 0, Math.cos(s.h));
    const far = innerWidth < 700 ? 25 : 21;
    const c = cam.current;
    c.pos.lerp(new THREE.Vector3(s.pos.x + back.x * far, s.pos.y + 8, s.pos.z + back.z * far), warp?.cut ? 1 : 1 - Math.exp(-3 * dt));
    c.look.lerp(new THREE.Vector3(s.pos.x - back.x * 9, s.pos.y + 1, s.pos.z - back.z * 9), warp?.cut ? 1 : 1 - Math.exp(-5 * dt));
    camera.position.copy(c.pos);
    camera.lookAt(c.look);
    const pc = camera as THREE.PerspectiveCamera;
    const fov = pc.aspect < 0.8 ? 70 : 56;
    if (pc.fov !== fov) { pc.fov = fov; pc.updateProjectionMatrix(); }

    // Planète proche et cadran
    let near: (typeof bodies)[number] | null = null;
    let next = target, nd = Infinity;
    for (const b of bodies) {
      const d = dist(b);
      if (d < b.near && (!near || d < dist(near))) near = b;
      if (!target && d > b.near && d < nd) { nd = d; next = b; }
    }
    const nearSlug = near?.p.slug ?? null;
    if (nearSlug !== st.near) st.set({ near: nearSlug });
    if (next && hudEls.needle && hudEls.name && hudEls.dist) {
      hudEls.needle.style.transform = `rotate(${-wrap(bearing(next) - s.h)}rad)`;
      hudEls.name.textContent = next.p.nom;
      hudEls.dist.textContent = `${Math.round(dist(next))} km`;
    }

    // Étiquettes : la plus proche passe devant, celle qui en chevauche une autre est masquée
    const w = innerWidth, h = innerHeight;
    const placed = [...document.querySelectorAll('[data-hud]')].map(el => {
      const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom];
    });
    const order = [...bodies].sort((a, b) => camera.position.distanceTo(a.v) - camera.position.distanceTo(b.v));
    for (const b of order) {
      const el = labelEls.get(b.p.slug);
      if (!el) continue;
      const v = tmp.copy(b.v); v.y += b.r * 1.9 + 2; v.project(camera);
      const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h;
      const bw = el.offsetWidth || 160, bh = el.offsetHeight || 40;
      const box = [x - bw / 2 - 6, y - bh - 6, x + bw / 2 + 6, y + 6];
      let vis = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15;
      if (vis && b !== target) vis = !placed.some(p => box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1]);
      if (vis) placed.push(box);
      el.style.visibility = vis ? 'visible' : 'hidden';
      if (vis) el.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
      el.classList.toggle('near', b === near || b === target);
    }
  });

  return <Ship ref={ship} />;
}
