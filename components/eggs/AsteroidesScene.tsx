'use client';
import * as THREE from 'three';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Project } from '@/lib/types';
import { keys, useStore } from '../store';
import { bodyPos } from '../universe/Bodies';
import { anim } from '../universe/kit';
import { flight } from '../universe/Ship';
import { burst, touches, useTarget, type Shot } from '../universe/Shots';
import { DUREE, finish, huntEls, quit, start, useHunt } from './AsteroidesEtat';
import { discover } from './secrets';

// Chasse aux astéroïdes. Un tir dans la ceinture lance la partie : ses rochers se brisent
// et d'autres arrivent, dans une arène en anneau tout autour. Tout se joue vu de dessus : les collisions
// ignorent la hauteur, et les rochers restent à l'altitude que prend le vaisseau à cet endroit.
const MAX = 64, IN = 19, OUT = 48;        // anneau où flottent les rochers (rayon depuis le centre)
const FAR = 62, LOST = 82;                // on prévient, puis on abandonne
const CHAIN = 2, STEP = 5, TOP = 5;       // délai entre deux touches, touches par palier, multiplicateur maximal
const KINDS = [                           // petit, moyen, gros
  { r: 1.7, margin: 1.5, pts: 100, sparks: 16, speed: 9 },
  { r: 2.8, margin: 1.4, pts: 50, sparks: 22, speed: 7 },
  { r: 4.4, margin: 1.2, pts: 20, sparks: 34, speed: 4.5 },
];
const TINTS = ['#a39d92', '#807a72', '#b3a8c4'].map(c => new THREE.Color(c));

interface Rock { kind: number; p: THREE.Vector3; vx: number; vz: number; dy: number; rot: number; spin: number; k: number; age: number; safe: number; dying: boolean; tint: number }

// Caillou anguleux : un icosaèdre cabossé (même bosse pour les sommets confondus).
function rockGeo() {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + Math.sin(x * 5.1 + y * 3.7) * 0.13 + Math.sin(z * 6.3 - y * 4.9) * 0.12;
    p.setXYZ(i, x * k, y * k * 0.9, z * k);
  }
  g.computeVertexNormals();
  return g;
}

const o = new THREE.Object3D(), flat = new THREE.Vector3(), at = new THREE.Vector3();

export default function AsteroidesScene({ projects }: { projects: Project[] }) {
  const p = projects.find(q => q.type === 'ceinture');
  return p ? <Field p={p} /> : null;
}

function Field({ p }: { p: Project }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const { scene, camera } = useThree();
  const center = useMemo(() => bodyPos(p), [p]);
  const geo = useMemo(rockGeo, []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true, emissive: p.couleur, emissiveIntensity: 0.13 }), [p]);
  const G = useRef({
    phase: 'idle', rocks: [] as Rock[], broken: new Set<number>(), healed: true,
    time: 0, chain: 0, hits: 0, arrive: 0, calm: 0, lost: LOST, note: 0, pop: 0,
  });

  const belt = () => scene.getObjectByName('ceinture')?.children;
  const shipDist = () => Math.hypot(flight.pos.x - center.x, flight.pos.z - center.z);

  useEffect(() => {
    const g = G.current;
    return () => { g.rocks.length = 0; g.broken.clear(); scene.getObjectByName('ceinture')?.children.forEach(m => m.scale.setScalar(1)); geo.dispose(); mat.dispose(); };
  }, [scene, geo, mat]);

  const add = (kind: number, x: number, z: number, vx: number, vz: number, k: number) => {
    const g = G.current;
    if (g.rocks.length >= MAX) return;
    g.rocks.push({ kind, p: new THREE.Vector3(x, 0, z), vx, vz, dy: (Math.random() - 0.5) * 1.6, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 2.4, k, age: 0, safe: 0, dying: false, tint: Math.floor(Math.random() * TINTS.length) });
  };

  // Un gros rocher arrive, de préférence devant le vaisseau, jamais juste à côté.
  const arrive = () => {
    let x = 0, z = 0;
    for (let i = 0; i < 10; i++) {
      const a = flight.h + (Math.random() - 0.5) * (i < 6 ? 1.5 : 6.2), far = 30 + Math.random() * 32;
      x = flight.pos.x - Math.sin(a) * far - center.x; z = flight.pos.z - Math.cos(a) * far - center.z;
      const d = Math.hypot(x, z) || 1, want = Math.min(OUT - 2, Math.max(IN + 5, d));
      x = center.x + (x / d) * want; z = center.z + (z / d) * want;
      if (Math.hypot(x - flight.pos.x, z - flight.pos.z) > 18) break;
    }
    const a = Math.random() * 6.28, s = KINDS[2].speed * (0.6 + Math.random() * 0.6);
    add(2, x, z, Math.cos(a) * s, Math.sin(a) * s, 0);
  };

  const begin = () => {
    const g = G.current;
    g.phase = 'play'; g.time = DUREE; g.chain = g.hits = g.arrive = g.note = 0;
    g.rocks = g.rocks.filter(r => !r.dying); g.broken.clear(); g.healed = false;
    g.lost = Math.max(LOST, shipDist() + 20); // lancée de loin : on laisse le temps d'approcher
    for (let i = 0; i < 6; i++) arrive();
    discover('asteroides');
  };

  // Points, multiplicateur, étincelles, et éclats projetés de part et d'autre du tir.
  const smash = (kind: number, pos: THREE.Vector3, s: Shot, vx = 0, vz = 0) => {
    const g = G.current, K = KINDS[kind], h = useHunt.getState();
    g.hits++; g.chain = CHAIN;
    const mult = Math.min(TOP, 1 + Math.floor(g.hits / STEP)), pts = K.pts * mult;
    useHunt.setState({ score: h.score + pts, mult });
    burst(pos, '#ffb067', K.sparks, 12 + kind * 5);
    burst(pos, '#b9a6ff', K.sparks >> 1, 7 + kind * 3);
    const el = huntEls.pops[g.pop++ % huntEls.pops.length];
    at.copy(pos).project(camera);
    if (el && at.z < 1) {
      const t = `translate(${((at.x + 1) / 2) * innerWidth}px,${((1 - at.y) / 2) * innerHeight}px) translate(-50%,-50%)`;
      el.textContent = `+${pts}`;
      el.style.color = mult > 1 ? '#ffc48a' : '#fff';
      el.animate([{ opacity: 1, transform: t }, { opacity: 1, transform: `${t} translateY(${-22 * anim}px)`, offset: 0.6 }, { opacity: 0, transform: `${t} translateY(${-36 * anim}px)` }], { duration: 800, easing: 'ease-out' });
    }
    if (!kind) return;
    const n = kind === 2 && Math.random() < 0.5 ? 3 : 2, C = KINDS[kind - 1];
    for (let i = 0; i < n; i++) {
      const side = (i / (n - 1)) * 2 - 1, a = Math.atan2(s.dir.z, s.dir.x) + side * 1.35 + (Math.random() - 0.5) * 0.4;
      const cx = Math.cos(a), cz = Math.sin(a), v = C.speed * (0.8 + Math.random() * 0.5);
      add(kind - 1, pos.x + cx * C.r, pos.z + cz * C.r, vx * 0.4 + cx * v, vz * 0.4 + cz * v, 0.6);
    }
  };

  useTarget(s => {
    const g = G.current;
    if (g.phase === 'play') for (let i = 0; i < g.rocks.length; i++) {
      const r = g.rocks[i], K = KINDS[r.kind];
      if (r.dying || r.age < 0.12 || !touches(s, flat.set(r.p.x, s.pos.y, r.p.z), K.r + K.margin)) continue;
      g.rocks.splice(i, 1);
      smash(r.kind, r.p, s, r.vx, r.vz);
      return true;
    }
    // Les rochers de la ceinture elle-même
    if (Math.hypot(s.pos.x - center.x, s.pos.z - center.z) > 24) return false;
    const rocks = belt();
    if (rocks) for (let k = 0; k < rocks.length; k++) {
      if (g.broken.has(k)) continue;
      const size = ((rocks[k] as THREE.Mesh).geometry as THREE.IcosahedronGeometry).parameters.radius;
      at.setFromMatrixPosition(rocks[k].matrixWorld);
      if (!touches(s, flat.set(at.x, s.pos.y, at.z), size + 1)) continue;
      const pos = at.clone();
      if (g.phase !== 'play') {
        // Résultat affiché, ou tir resté enfoncé après la partie : pas de relance involontaire
        if (g.phase === 'end' || g.calm > 0) { burst(pos, '#ffb067', 8, 9); return true; }
        start(); begin();
      }
      g.broken.add(k); rocks[k].scale.setScalar(0);
      smash(size > 2 ? 2 : 1, pos, s);
      return true;
    }
    return false;
  });

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), g = G.current, app = useStore.getState(), h = useHunt.getState(), m = mesh.current;
    if (h.phase !== g.phase) {
      if (h.phase === 'play') begin();
      else { g.phase = h.phase; g.calm = 1.2; g.broken.clear(); g.rocks.forEach(r => { r.dying = true; }); }
    }
    if (app.open || app.map || !m) return;
    g.calm = keys.fire ? Math.max(g.calm, g.calm > 0 ? 1.2 : 0) : g.calm - dt;

    // Hors partie, les rochers brisés repoussent et la ceinture redevient comme avant
    if (!g.healed) {
      let whole = g.phase !== 'play';
      belt()?.forEach((c, k) => {
        if (g.broken.has(k) || c.scale.x === 1) return;
        c.scale.setScalar(Math.min(1, c.scale.x + dt * 1.2));
        if (c.scale.x < 1) whole = false;
      });
      g.healed = whole;
    }

    const d0 = g.phase === 'idle' ? 0 : shipDist();
    if (g.phase === 'end' && d0 > LOST) quit();
    if (g.phase === 'play') {
      g.time -= dt; g.note -= dt; g.arrive -= dt;
      g.lost = Math.max(LOST, Math.min(g.lost, d0 + 20));
      if (g.time <= 0) { finish(); return; }
      if (d0 > g.lost) { quit(); return; }
      const time = Math.ceil(g.time), note = g.note > 0 ? 'choc' : d0 > FAR ? 'loin' : '';
      if (time !== h.time || note !== h.note) useHunt.setState({ time, note });
      if (g.chain > 0 && (g.chain -= dt) <= 0) { g.hits = 0; useHunt.setState({ mult: 1 }); }
      if (huntEls.bar) huntEls.bar.style.transform = `scaleX(${Math.max(0, g.chain / CHAIN)})`;
      if (g.arrive <= 0) {
        g.arrive = 0.7;
        let big = 0;
        for (const r of g.rocks) if (r.kind === 2) big++;
        if (g.rocks.length < 9 || (big < 4 && g.rocks.length < 30)) arrive();
      }
    }

    for (let i = g.rocks.length - 1; i >= 0; i--) {
      const r = g.rocks[i], K = KINDS[r.kind];
      r.age += dt; r.safe -= dt; r.rot += r.spin * dt * anim;
      r.k = r.dying ? r.k - dt * 2 : Math.min(1, r.k + dt * 2.5);
      if (r.k <= 0 && r.dying) { g.rocks.splice(i, 1); continue; }
      r.p.x += r.vx * dt; r.p.z += r.vz * dt;
      // Les bords de l'anneau renvoient les rochers
      const x = r.p.x - center.x, z = r.p.z - center.z, d = Math.hypot(x, z) || 1, out = (r.vx * x + r.vz * z) / d;
      if ((d > OUT && out > 0) || (d < IN + K.r && out < 0)) { r.vx -= (2 * out * x) / d; r.vz -= (2 * out * z) / d; }
      else if (d < IN && out < 5) { r.vx += (x / d) * 14 * dt; r.vz += (z / d) * 14 * dt; }
      r.p.y = center.y * Math.max(0, 1 - d / 90) + r.dy;
      // Contact avec le vaisseau : le rocher rebondit, la série est perdue
      if (g.phase !== 'play' || r.safe > 0 || r.age < 0.5) continue;
      const sx = r.p.x - flight.pos.x, sz = r.p.z - flight.pos.z, sd = Math.hypot(sx, sz) || 1;
      if (sd > K.r + 1.8) continue;
      const push = 8 + Math.abs(flight.v) * 0.5;
      r.vx = (sx / sd) * push; r.vz = (sz / sd) * push; r.safe = 1;
      burst(at.copy(flight.pos).lerp(r.p, 0.5), '#9cc6ff', 10, 8);
      if (g.hits) { g.hits = g.chain = 0; g.note = 1.6; useHunt.setState({ mult: 1 }); }
    }

    m.count = g.rocks.length;
    m.visible = m.count > 0;
    if (!m.count) return;
    for (let i = 0; i < m.count; i++) {
      const r = g.rocks[i];
      // Les éclats très rapides ralentissent vers l'allure de leur taille
      const v = Math.hypot(r.vx, r.vz), top = KINDS[r.kind].speed * 1.3;
      if (v > top) { const q = 1 - dt * 1.2; r.vx *= q; r.vz *= q; }
      o.position.copy(r.p); o.rotation.set(r.rot, r.rot * 0.7, 0); o.scale.setScalar(KINDS[r.kind].r * r.k); o.updateMatrix();
      m.setMatrixAt(i, o.matrix); m.setColorAt(i, TINTS[r.tint]);
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[geo, mat, MAX]} frustumCulled={false} visible={false} />;
}
