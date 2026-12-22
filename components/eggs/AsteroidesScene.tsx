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
import { BOUCLIER, DUREE, finish, huntEls, quit, start, useHunt } from './AsteroidesEtat';
import { discover } from './secrets';

// Chasse aux astéroïdes. Un tir dans la ceinture lance la partie : ses rochers se brisent
// et d'autres arrivent, dans une arène en anneau tout autour. Tout se joue vu de dessus : les collisions
// ignorent la hauteur, et les rochers restent à l'altitude que prend le vaisseau à cet endroit.
// Des rochers orange visent le vaisseau, depuis les côtés : rester sur place à tirer tout droit finit en panne.
const MAX = 64, IN = 19, OUT = 48;        // anneau où flottent les rochers (rayon depuis le centre)
const PATHS = 8;                          // trajectoires dessinées
const FAR = 62, LOST = 82;                // on prévient, puis on abandonne
const CHAIN = 2, STEP = 5, TOP = 5;       // délai entre deux touches, touches par palier, multiplicateur maximal
const WAIT = 5, REGEN = 1.6, GRACE = 1;    // bouclier : mêmes règles que face aux drones
const KINDS = [                           // petit, moyen, gros
  { r: 1.7, margin: 1.5, pts: 100, hurt: 1, sparks: 16, speed: 9 },
  { r: 2.8, margin: 1.4, pts: 50, hurt: 1, sparks: 22, speed: 7 },
  { r: 4.4, margin: 1.2, pts: 20, hurt: 2, sparks: 34, speed: 4.5 },
];
const TINTS = ['#a39d92', '#807a72', '#b3a8c4'].map(c => new THREE.Color(c));
const ORANGE = new THREE.Color('#ff7a2e');
const calm = anim < 1; // prefers-reduced-motion

interface Rock { kind: number; p: THREE.Vector3; vx: number; vz: number; dy: number; rot: number; spin: number; k: number; age: number; safe: number; dying: boolean; tint: number; aim: boolean }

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

// Bulle du bouclier, la même que face aux drones : visible surtout du côté touché, puis elle s'efface.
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

const o = new THREE.Object3D(), flat = new THREE.Vector3(), at = new THREE.Vector3(), seg = new THREE.Line3();

export default function AsteroidesScene({ projects }: { projects: Project[] }) {
  const p = projects.find(q => q.type === 'ceinture');
  return p ? <Field p={p} /> : null;
}

function Field({ p }: { p: Project }) {
  const mesh = useRef<THREE.InstancedMesh>(null), paths = useRef<THREE.InstancedMesh>(null), bubble = useRef<THREE.Mesh>(null);
  const { scene, camera } = useThree();
  const center = useMemo(() => bodyPos(p), [p]);
  const geo = useMemo(rockGeo, []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true, emissive: p.couleur, emissiveIntensity: 0.13 }), [p]);
  const shieldMat = useMemo(bubbleMat, []);
  const pathMat = useMemo(() => new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }), []);
  const G = useRef({
    phase: 'idle', rocks: [] as Rock[], broken: new Set<number>(), healed: true,
    time: 0, chain: 0, hits: 0, arrive: 0, calm: 0, lost: LOST, away: 0, note: 0, say: '' as 'vise' | 'choc' | 'vide', pop: 0,
    threat: 0, first: true, grace: 0, since: 0, regen: 0, hit: 0, shake: 0, smoke: 0,
  });

  const belt = () => scene.getObjectByName('ceinture')?.children;
  const shipDist = () => Math.hypot(flight.pos.x - center.x, flight.pos.z - center.z);

  useEffect(() => {
    const g = G.current;
    return () => { g.rocks.length = 0; g.broken.clear(); scene.getObjectByName('ceinture')?.children.forEach(m => m.scale.setScalar(1)); [geo, mat, shieldMat, pathMat].forEach(x => x.dispose()); flight.kx = flight.kz = 0; };
  }, [scene, geo, mat, shieldMat, pathMat]);

  const add = (kind: number, x: number, z: number, vx: number, vz: number, k: number) => {
    const g = G.current;
    if (g.rocks.length >= MAX) return;
    g.rocks.push({ kind, p: new THREE.Vector3(x, 0, z), vx, vz, dy: (Math.random() - 0.5) * 1.6, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 2.4, k, age: 0, safe: 0, dying: false, aim: false, tint: Math.floor(Math.random() * TINTS.length) });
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

  // Un rocher vise le vaisseau. Il vient de côté, hors de la ligne de tir, et jamais à travers la ceinture.
  const threaten = () => {
    const g = G.current, t = 1 - g.time / DUREE, first = Math.random() < 0.5 ? 1 : -1;
    if (g.rocks.length >= MAX) return;
    for (let i = 0; i < 28; i++) {
      const a = flight.h + (i % 2 ? -first : first) * (0.28 + i * 0.07 + Math.random() * 0.15), far = 46 + Math.random() * 8;
      const x = flight.pos.x - Math.sin(a) * far, z = flight.pos.z - Math.cos(a) * far;
      if (Math.hypot(x - center.x, z - center.z) > 66) continue;
      seg.start.set(x, 0, z); seg.end.set(flight.pos.x, 0, flight.pos.z);
      if (seg.closestPointToPoint(flat.set(center.x, 0, center.z), true, at).distanceTo(flat) < 15) continue;
      const speed = 13 + 5 * t, lead = (far / speed) * flight.v * 0.5 * t, u = Math.random(); // anticipe un peu, en fin de partie
      const dx = flight.pos.x - Math.sin(flight.h) * lead - x, dz = flight.pos.z - Math.cos(flight.h) * lead - z, d = Math.hypot(dx, dz) || 1;
      add(u < 0.3 ? 2 : u < 0.85 ? 1 : 0, x, z, (dx / d) * speed, (dz / d) * speed, 0);
      const r = g.rocks[g.rocks.length - 1];
      r.aim = true; r.dy = 0;
      if (g.first) { g.first = false; g.say = 'vise'; g.note = 3.5; }
      return;
    }
  };

  // Choc : le bouclier baisse, la série est perdue, le vaisseau est rejeté en arrière (nx, nz : direction du rocher).
  const crash = (r: Rock, nx: number, nz: number) => {
    const g = G.current, h = useHunt.getState(), shield = Math.max(0, h.shield - KINDS[r.kind].hurt);
    const closing = Math.max(0, -Math.sin(flight.h) * flight.v * nx - Math.cos(flight.h) * flight.v * nz), kick = closing + (r.kind === 2 ? 26 : 17);
    flight.kx = -nx * kick; flight.kz = -nz * kick;
    g.hits = g.chain = g.since = g.regen = 0; g.grace = GRACE; g.hit = 1; g.shake = r.kind === 2 ? 1 : 0.75;
    g.say = shield === 1 ? 'vide' : 'choc'; g.note = shield === 1 ? 2.5 : 1.6;
    shieldMat.uniforms.dir.value.set(nx, 0, nz);
    burst(at.copy(flight.pos).lerp(r.p, 0.5), '#8cc8ff', 18, 14);
    useHunt.setState({ mult: 1, shield });
    if (!shield) finish(true);
  };

  const begin = () => {
    const g = G.current;
    g.phase = 'play'; g.time = DUREE; g.chain = g.hits = g.arrive = g.note = g.since = g.regen = 0;
    g.threat = 4.5; g.first = true; g.grace = 4; g.away = 0;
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

  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.05), g = G.current, app = useStore.getState(), h = useHunt.getState(), m = mesh.current;
    if (h.phase !== g.phase) {
      if (h.phase === 'play') begin();
      else { g.phase = h.phase; g.calm = 1.2; g.broken.clear(); g.rocks.forEach(r => { r.dying = true; }); }
    }
    if (app.open || app.map) g.grace = Math.max(g.grace, 1.5); // un répit au retour d'une fiche
    mark(g.rocks, camera, g.phase !== 'play' || !!app.open || app.map);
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
    if (g.phase === 'end' && d0 > LOST + 30) quit();
    if (g.phase === 'play') {
      g.time -= dt; g.note -= dt; g.arrive -= dt; g.grace -= dt; g.since += dt; g.threat -= dt;
      g.lost = Math.max(LOST, Math.min(g.lost, d0 + 20));
      if (g.time <= 0) { finish(); return; }
      // Sortie d'un coup de gaz : trois secondes pour revenir, sauf si l'on part pour de bon (loin, ou en pilote automatique)
      g.away = d0 > g.lost ? g.away + dt : 0;
      if (g.away > 3 || d0 > g.lost + 60 || (g.away && app.target && app.target !== p.slug)) { quit(); return; }
      const time = Math.ceil(g.time), note = d0 > FAR ? 'loin' : g.note > 0 ? g.say : '';
      if (time !== h.time || note !== h.note) useHunt.setState({ time, note });
      if (g.chain > 0 && (g.chain -= dt) <= 0) { g.hits = 0; useHunt.setState({ mult: 1 }); }
      if (huntEls.bar) huntEls.bar.style.transform = `scaleX(${Math.max(0, g.chain / CHAIN)})`;
      if (h.shield < BOUCLIER && g.since > WAIT && (g.regen += dt) > REGEN) { g.regen = 0; useHunt.setState({ shield: h.shield + 1 }); }
      if (g.threat <= 0) { g.threat = 3 + 1.8 * (g.time / DUREE); threaten(); }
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
      const sx = r.p.x - flight.pos.x, sz = r.p.z - flight.pos.z, sd = Math.hypot(sx, sz) || 1;
      // Une fois le vaisseau dépassé, le rocher orange redevient un rocher comme les autres
      if (r.aim) r.aim = sx * r.vx + sz * r.vz < 0 || sd < 8;
      else if ((d > OUT && out > 0) || (d < IN + K.r && out < 0)) { r.vx -= (2 * out * x) / d; r.vz -= (2 * out * z) / d; }
      else if (d < IN && out < 5) { r.vx += (x / d) * 14 * dt; r.vz += (z / d) * 14 * dt; }
      r.p.y = center.y * Math.max(0, 1 - d / 90) + r.dy;
      // Contact avec le vaisseau : un gros rocher rebondit, les autres se brisent
      if (g.phase !== 'play' || r.safe > 0 || r.age < 0.5) continue;
      if (sd > K.r + 1.8) continue;
      const push = 8 + Math.abs(flight.v) * 0.5;
      r.vx = (sx / sd) * push; r.vz = (sz / sd) * push; r.safe = 0.6; r.aim = false;
      if (g.grace > 0) continue;
      crash(r, sx / sd, sz / sd);
      if (r.kind < 2) { burst(r.p, '#ffb067', K.sparks, 13); g.rocks.splice(i, 1); }
      if (useHunt.getState().phase !== 'play') break;
    }

    // Bulle : éclat au choc, puis contour discret tant que le vaisseau est protégé
    g.hit = Math.max(0, g.hit - dt * 1.5);
    const k = Math.max(g.hit, g.phase === 'play' && g.since < GRACE && h.shield < BOUCLIER ? 0.4 : 0);
    if (bubble.current) {
      bubble.current.visible = k > 0;
      bubble.current.position.copy(flight.pos); bubble.current.rotation.y = flight.h;
      shieldMat.uniforms.k.value = k;
    }
    // En panne : quelques étincelles s'échappent du vaisseau
    if (h.phase === 'end' && h.panne && (g.smoke -= dt) <= 0) {
      g.smoke = 0.5 + Math.random() * 0.6;
      burst(at.set(flight.pos.x + (Math.random() - 0.5) * 3, flight.pos.y + 0.6, flight.pos.z + (Math.random() - 0.5) * 3), '#ffc27a', 7, 8);
    }
    // Secousse : le pilotage vient de placer la caméra, on la décale juste pour cette image
    g.shake = Math.max(0, g.shake - dt * 2.4);
    if (g.shake > 0 && !calm) {
      const a = g.shake * g.shake * 0.55, t = clock.elapsedTime;
      camera.position.x += Math.sin(t * 47) * a; camera.position.y += Math.sin(t * 39 + 1) * a;
    }

    // Trajectoire des rochers orange : un trait devant eux, jusqu'un peu après le vaisseau
    const lines = paths.current;
    if (lines) {
      let n = 0;
      for (const r of g.rocks) {
        if (!r.aim || r.dying || n >= PATHS) continue;
        const v = Math.hypot(r.vx, r.vz) || 1, len = Math.hypot(r.p.x - flight.pos.x, r.p.z - flight.pos.z) + 6;
        o.position.set(r.p.x + (r.vx / v) * len * 0.5, (r.p.y + flight.pos.y) / 2, r.p.z + (r.vz / v) * len * 0.5);
        o.rotation.set(0, Math.atan2(r.vx, r.vz), 0); o.scale.set(r.k, 1, len); o.updateMatrix();
        lines.setMatrixAt(n++, o.matrix);
      }
      lines.count = n; lines.visible = n > 0; lines.instanceMatrix.needsUpdate = true;
    }

    m.count = g.rocks.length;
    m.visible = m.count > 0;
    if (!m.count) return;
    for (let i = 0; i < m.count; i++) {
      const r = g.rocks[i];
      // Les éclats très rapides ralentissent vers l'allure de leur taille
      const v = Math.hypot(r.vx, r.vz), top = KINDS[r.kind].speed * 1.3;
      if (v > top && !r.aim) { const q = 1 - dt * 1.2; r.vx *= q; r.vz *= q; }
      o.position.copy(r.p); o.rotation.set(r.rot, r.rot * 0.7, 0); o.scale.setScalar(KINDS[r.kind].r * r.k); o.updateMatrix();
      m.setMatrixAt(i, o.matrix); m.setColorAt(i, r.aim ? ORANGE : TINTS[r.tint]);
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={mesh} args={[geo, mat, MAX]} frustumCulled={false} visible={false} />
      <instancedMesh ref={paths} args={[undefined, pathMat, PATHS]} frustumCulled={false} visible={false}><boxGeometry args={[0.35, 0.05, 1]} /></instancedMesh>
      <mesh ref={bubble} scale={[5.4, 2.8, 5.8]} material={shieldMat} visible={false}><sphereGeometry args={[1, 40, 24]} /></mesh>
    </>
  );
}

// Flèches au bord de l'écran vers les rochers orange hors champ : devant en haut, derrière en bas.
function mark(rocks: Rock[], camera: THREE.Camera, hidden: boolean) {
  const w = innerWidth, h = innerHeight, small = w < 760, top = small ? 250 : 170, bottom = h - (small ? 225 : 95);
  let n = 0;
  if (!hidden) for (const r of rocks) {
    const el = huntEls.marks[n];
    if (!el) break;
    if (!r.aim || r.dying) continue;
    at.copy(r.p).project(camera);
    if (at.z < 1 && Math.abs(at.x) < 0.97 && Math.abs(at.y) < 0.95) continue;
    const a = Math.atan2(flight.pos.x - r.p.x, flight.pos.z - r.p.z) - flight.h;
    el.style.visibility = 'visible';
    el.style.transform = `translate(${w / 2 - Math.sin(a) * (w / 2 - 30)}px,${(top + bottom) / 2 - Math.cos(a) * ((bottom - top) / 2)}px) rotate(${-a}rad)`;
    n++;
  }
  for (; n < huntEls.marks.length; n++) { const el = huntEls.marks[n]; if (el) el.style.visibility = 'hidden'; }
}
