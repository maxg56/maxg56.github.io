'use client';
import * as THREE from 'three';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useStore } from '../store';
import { anim } from '../universe/kit';
import { burst } from '../universe/Shots';
import { REST, light, useCrossing, useItems, useSurface, useTick } from './planetesKit';
import { LIFE, notes, say } from './PlanetesNotes';

// Les planètes réagissent aux tirs. Chaque composant est posé dans le décor qu'il anime
// (Bodies.tsx) et retrouve ses voisins par leur ordre : rien n'est visible avant le premier tir.
const calm = anim < 1; // mouvement réduit : moins d'éclat, pas d'agitation
type Props = { r: number; color: string };
const useGroup = () => useRef<THREE.Group>(null);
const siblings = (g: THREE.Group | null) => g?.parent?.children ?? [];
const pt = new THREE.Vector3(), tint = new THREE.Color();

// --- Impact sur la surface : une onde de la couleur de la planète --------------------------
const WAVES = 4, WAVE_TIME = 2.8;
const waveFrag = `uniform vec3 c; uniform vec4 hits[${WAVES}]; varying vec3 vN;
void main(){ float s = 0.0;
  for (int i = 0; i < ${WAVES}; i++) { float t = hits[i].w; if (t > ${WAVE_TIME.toFixed(1)}) continue;
    float a = acos(clamp(dot(normalize(vN), hits[i].xyz), -1.0, 1.0)), f = 1.0 - t / ${WAVE_TIME.toFixed(1)};
    s += (exp(-pow((a - t * 0.75) * 13.0, 2.0)) + 0.45 * exp(-pow((a - t * 0.5) * 16.0, 2.0))) * f * f + exp(-a * a * 45.0) * exp(-t * 2.6); }
  s = min(s, 1.0); // des tirs en rafale ne blanchissent pas la planète
  gl_FragColor = vec4(c * s, s); }`;

export function Impact({ r, color }: Props) {
  const ref = useRef<THREE.Mesh>(null);
  const next = useRef(0);
  const { mat, hits } = useMemo(() => {
    const hits = Array.from({ length: WAVES }, () => new THREE.Vector4(0, 1, 0, 9));
    const c = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.15).multiplyScalar(calm ? 0.8 : 1.5);
    return { hits, mat: new THREE.ShaderMaterial({
      uniforms: { c: { value: c }, hits: { value: hits } },
      vertexShader: 'varying vec3 vN; void main(){ vN = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: waveFrag, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }) };
  }, [color]);
  useEffect(() => () => mat.dispose(), [mat]);
  useSurface(ref, r, at => {
    const m = ref.current!;
    pt.copy(at); m.worldToLocal(pt).normalize();
    hits[next.current++ % WAVES].set(pt.x, pt.y, pt.z, 0);
    m.visible = true;
  });
  useTick(dt => {
    const m = ref.current;
    if (!m?.visible) return;
    let on = false;
    for (const h of hits) { h.w += dt; on ||= h.w < WAVE_TIME; }
    m.visible = on;
  });
  return <mesh ref={ref} visible={false} material={mat}><sphereGeometry args={[r * 1.012, 64, 40]} /></mesh>;
}

// --- Learn2Slither : le serpent mange, grandit, et finit par se mordre la queue ---------------
const SNAKE = 18, SNAKE_MAX = 39, STEP = 0.16, GREEN = '#5fd38a';
export function SerpentEgg({ r }: { r: number }) {
  const ref = useGroup(), R = r * 1.7;
  const S = useRef({ on: false, n: SNAKE, rest: 0, win: 0, cut: 0, apple: 1, gulps: [99, 99, 99, 99], g: 0, size: new Float32Array(SNAKE_MAX).fill(1, 0, SNAKE) });
  // Anneaux 0 à 17 : ceux du décor ; les suivants attendent ici. La pomme est rangée en dernier.
  const parts = useRef<THREE.Object3D[]>([]);
  useLayoutEffect(() => {
    const c = siblings(ref.current);
    parts.current = [...c.slice(0, SNAKE), ...ref.current!.children, c[SNAKE]];
  }, [ref]);
  useItems(ref, {
    r, R: R + 2, tol: () => 2, items: () => parts.current,
    hit: (k, at) => {
      const s = S.current;
      s.on = true; s.rest = 0;
      if (s.win > 0) return;
      if (k === SNAKE_MAX) { s.apple = -0.8; burst(at, GREEN, 12, 9); } else burst(at, '#9fd8d2', 5, 7);
      s.n = Math.min(SNAKE_MAX, s.n + 1);
      s.gulps[s.g++ % 4] = 0;
      if (s.n === SNAKE_MAX) {
        s.win = 4;
        parts.current.forEach((m, i) => { if (i % 5 === 0 && i < SNAKE_MAX) burst(pt.setFromMatrixPosition(m.matrixWorld), '#ffd27a', 8, 9); });
        parts.current[0].getWorldPosition(pt);
        say(pt, 'Il s’est mordu la queue. Fin de partie.', '#3fb8b0');
      }
    },
  });
  useTick(dt => {
    const s = S.current;
    if (!s.on) return;
    s.rest += dt;
    if (s.win > 0 && (s.win -= dt) <= 0) s.rest = REST; // fin de la danse : il reprend sa taille
    if (s.rest >= REST && s.n > SNAKE && (s.cut += dt) > 0.06) { s.cut = 0; s.n--; }
    s.gulps.forEach((g, i) => { s.gulps[i] = g + dt * 38; });
    const shine = s.win > 0 ? Math.min(1, s.win, (4 - s.win) * 2) : 0;
    if (ref.current?.parent) ref.current.parent.rotation.y -= shine * dt * 1.4 * anim;
    let still = s.rest > 3 && s.n === SNAKE && s.win <= 0;
    for (let k = 0; k < SNAKE_MAX; k++) {
      const m = parts.current[k], want = k < s.n ? 1 : 0;
      s.size[k] += (want - s.size[k]) * Math.min(1, dt * 9);
      if (Math.abs(want - s.size[k]) < 0.01) s.size[k] = want; else still = false;
      let gulp = 0; // la bouchée descend de la tête vers la queue
      for (const g of s.gulps) gulp += Math.exp(-(((k - g) / 1.6) ** 2));
      // Le corps s'affine sur toute sa longueur : à 18 anneaux, on retrouve exactement les tailles du décor
      const own = 1.2 - k * 0.035, thin = 1.2 - (0.595 * k) / (Math.max(s.n, k + 1, SNAKE) - 1);
      m.scale.setScalar(s.size[k] * (k ? (k < SNAKE ? thin / own : thin) : 1 + shine * 0.2) * (1 + Math.min(0.5, gulp * 0.45)));
      m.visible = s.size[k] > 0;
      light(m, k % 2 ? '#ffd27a' : '#5fe0d6', shine * (0.75 + 0.35 * Math.sin(s.win * 5 - k * 0.5)) + Math.min(0.6, gulp * 0.4));
    }
    const apple = parts.current[SNAKE_MAX];
    s.apple = Math.min(1, s.apple + dt * 2);
    const a = s.n > 31 ? 0 : Math.max(0, s.apple); // plus de place pour elle quand la queue arrive
    apple.visible = a > 0;
    apple.scale.setScalar(a || 1);
    if (still && a === 1) s.on = false;
  });
  return (
    <group ref={ref}>
      {Array.from({ length: SNAKE_MAX - SNAKE }, (_, i) => {
        const k = i + SNAKE, a = -k * STEP;
        return <mesh key={k} visible={false} position={[Math.cos(a) * R, 0, Math.sin(a) * R]}>
          <sphereGeometry args={[1, 20, 14]} /><meshStandardMaterial color={k % 2 ? '#e9e9e4' : '#9fd8d2'} metalness={0.35} roughness={0.35} />
        </mesh>;
      })}
    </group>
  );
}

// --- Total Perspective Vortex : le signal s'affole, comme un EEG perturbé ---------------------
const eegHead = 'uniform float uK; uniform float uT; uniform float uA;\n#include <common>';
const eegBody = `#include <begin_vertex>
  float ea = atan(position.z, position.x), ed = abs(mod(ea - uA + 3.14159, 6.28319) - 3.14159);
  float ek = uK * (0.3 + 0.7 * exp(-ed * ed * 0.5));
  transformed += normal * ek * 0.09;
  transformed.y += ek * (position.y * 1.1 + 1.5 * sin(ea * 37.0 + uT * 7.0) * sin(ea * 5.0 - uT * 2.0) + 0.9 * sin(ea * 67.0 - uT * 9.0));`;
export function OndesEgg({ r }: { r: number }) {
  const ref = useGroup();
  const S = useRef({ hold: 0, k: 0 });
  const uni = useMemo(() => [0, 1].map(() => ({ uK: { value: 0 }, uT: { value: 0 }, uA: { value: 0 } })), []);
  const tube = (i: number) => siblings(ref.current)[i]?.children[0] as THREE.Mesh | undefined;
  useLayoutEffect(() => {
    [0, 1].forEach(i => {
      const mat = tube(i)?.material as THREE.MeshStandardMaterial | undefined;
      if (!mat) return;
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, uni[i]);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', eegHead).replace('#include <begin_vertex>', eegBody);
      };
      mat.customProgramCacheKey = () => 'eeg';
      mat.needsUpdate = true;
    });
  });
  useCrossing(ref, r * 2.15, at => {
    S.current.hold = 1.6;
    if (S.current.k > 0.3) return; // le foyer de la perturbation ne saute pas d'un tir à l'autre
    [0, 1].forEach(i => { const m = tube(i); if (m) { m.worldToLocal(pt.copy(at)); uni[i].uA.value = Math.atan2(pt.z, pt.x); } });
  });
  useTick(dt => {
    const s = S.current;
    if (!s.k && s.hold <= 0) return;
    s.hold -= dt;
    s.k = s.hold > 0 ? s.k + (1 - s.k) * Math.min(1, dt * 7) : s.k * Math.exp(-dt * 0.9);
    if (s.k < 0.004) s.k = 0;
    [0, 1].forEach(i => {
      uni[i].uK.value = s.k * (calm ? 0.45 : 1);
      uni[i].uT.value += dt * anim;
      const m = tube(i); if (m) light(m, i ? '#9fc6ff' : '#b48cff', s.k * 0.7);
    });
  });
  return <group ref={ref} />;
}

// --- LLM Comparison : la lune touchée quitte son orbite, puis y est ramenée --------------------
// Les réponses comparées sont anonymes ; la lune lumineuse est aws-simple.
const MOONS = ['Réponse A, auteur masqué.', 'Réponse B, auteur masqué.', 'Réponse C, auteur masqué.', 'Réponse D, auteur masqué.', 'pip install aws-simple'];
export function LunesEgg({ r, color }: Props) {
  const ref = useGroup();
  const S = useRef(MOONS.map(() => ({ on: false, v: new THREE.Vector3(), off: new THREE.Vector3(), glow: 0 })));
  const moons = () => siblings(ref.current).slice(0, MOONS.length);
  useItems(ref, {
    r, R: r * 2.9 + 1.8, tol: () => 3, items: moons,
    hit: (k, at, s) => {
      const m = S.current[k], c = ref.current!.getWorldPosition(pt);
      // Poussée de côté et vers le haut, jamais vers la planète
      const x = at.x - c.x, z = at.z - c.z, d = Math.hypot(x, z) || 1, w = x * s.dir.z - z * s.dir.x > 0 ? 1 : -1;
      m.v.set((z / d) * w * 15 + (x / d) * 6, 15, (-x / d) * w * 15 + (z / d) * 6);
      m.on = true; m.glow = 1;
      burst(at, '#ffd9c8', 12, 11);
      say(at, MOONS[k], color);
    },
  });
  useTick(dt => {
    S.current.forEach((m, k) => {
      if (!m.on) return;
      m.v.addScaledVector(m.off, -5 * dt).multiplyScalar(Math.exp(-1.3 * dt)); // ressort amorti vers l'orbite
      m.off.addScaledVector(m.v, dt);
      m.glow *= Math.exp(-1.4 * dt);
      const moon = moons()[k];
      if (m.off.lengthSq() + m.v.lengthSq() < 0.0004) { m.on = false; m.off.set(0, 0, 0); m.glow = 0; }
      moon.userData.off = m.on ? m.off : undefined; // ajouté à l'orbite dans Bodies.tsx
      light(moon, color, m.glow);
    });
  });
  return <group ref={ref} />;
}

// --- insta-analyse : la bulle éclate, laisse un message, puis repousse --------------------------
const CHAT = [
  'Vu.',
  'Vocal de 4 minutes. Courage, Whisper.',
  '« ok. » Quatre modèles pour en deviner le ton.',
  '« On se voit vite ! » Date : non précisée.',
  'Moins de 40 % de probabilité : hypothèse faible.',
  'Rassurez-vous, tout est resté en local.',
  '« mdr » : rire. « mdr. » : fin de la conversation.',
  'Relation estimée : c’est compliqué.',
  '« Désolé, je viens de voir », trois jours plus tard.',
  'Pouce levé reçu. Ton : indéterminé.',
  '« T’es où ? » « J’arrive. » Fiabilité : faible.',
  'Message supprimé. Curiosité intacte.',
];
const REGROW = 5;
export function BullesEgg({ r }: { r: number }) {
  const ref = useGroup();
  const S = useRef({ t: new Float32Array(16).fill(99), line: 0, said: 9 });
  const all = () => siblings(ref.current).slice(0, 16);
  useItems(ref, {
    r, R: r * 1.8 + 1.3, tol: () => 3, items: all,
    hit: (k, at) => {
      const s = S.current;
      s.t[k] = 0;
      burst(at, k % 4 ? '#f4e6ee' : '#ff9cc9', 16, 9);
      if (s.said < 1.2) return; // en rafale, on laisse le temps de lire
      s.said = 0;
      say(at, CHAT[s.line++ % CHAT.length], '#e06aa6');
    },
  });
  useTick(dt => {
    const s = S.current;
    s.said += dt;
    for (let k = 0; k < 16; k++) {
      if (s.t[k] > 90) continue;
      const m = all()[k], t = (s.t[k] += dt);
      const u = Math.min(1, Math.max(0, (t - REGROW) / 0.9)); // repousse avec un léger dépassement
      const size = t < 0.09 ? 1 + t * 5 : u ? 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2 : 0;
      m.visible = size > 0;
      m.scale.setScalar(size || 1);
      if (u === 1) s.t[k] = 99;
    }
  });
  return <group ref={ref} />;
}

// --- Atlas : les repères du globe s'allument de proche en proche --------------------------------
const PINS = 14;
export function GlobeEgg({ r, color }: Props) {
  const ref = useGroup();
  const S = useRef({ t: 99, delay: new Float32Array(PINS) });
  useSurface(ref, r, at => {
    const s = S.current;
    if (s.t < 1.2) return; // laisse la cascade se dérouler
    const from = ref.current!.worldToLocal(at.clone()).normalize();
    siblings(ref.current).slice(1, PINS + 1).forEach((m, k) => { s.delay[k] = 0.1 + from.angleTo(m.position) * 0.6; });
    s.t = 0;
  });
  useTick(dt => {
    const s = S.current;
    if (s.t > 90) return;
    s.t += dt;
    const c = siblings(ref.current), end = s.t > 8;
    for (let k = 0; k < PINS; k++) {
      const t = s.t - s.delay[k];
      const e = end || t < 0 ? 0 : Math.min(1, t * 6) * (t > 2.6 ? Math.exp(-(t - 2.6) * 1.8) : 1), m = c[k + 1];
      m.scale.set(1 + e * 0.7, 1 + e * (1.1 + 0.7 * Math.exp(-t * 4)), 1 + e * 0.7);
      light(m, k % 3 ? '#9cc8f0' : '#ff6b4a', e * 2.2);
    }
    const net = (c[0] as THREE.LineSegments).material as THREE.LineBasicMaterial;
    const e = end ? 0 : Math.min(1, s.t * 3) * Math.exp(-s.t * 0.7);
    net.opacity = 0.6 + e * 0.4;
    net.color.set((net.userData.c ??= net.color.getStyle()) as string).lerp(tint.set(color), e * 0.6).multiplyScalar(1 + e);
    if (end) s.t = 99;
  });
  return <group ref={ref} />;
}

// --- Anneaux : une onde de choc part du point touché ------------------------------------------------
export function AnneauxEgg({ r, color }: Props) {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.3).multiplyScalar(calm ? 0.8 : 1.8) }, at: { value: new THREE.Vector2() }, t: { value: 9 }, r: { value: r } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 c; uniform vec2 at; uniform float t; uniform float r; varying vec2 vP;
void main(){ float d = distance(vP, at) / r, f = max(0.0, 1.0 - t / 3.0), s = 0.0;
  for (int i = 0; i < 3; i++) { float w = (t - float(i) * 0.22) * 1.6; if (w > 0.0) s += exp(-pow((d - w) * 11.0, 2.0)) / (1.0 + float(i)); }
  s = s * f + exp(-d * d * 30.0) * exp(-t * 2.5); gl_FragColor = vec4(c * s, min(s, 1.0)); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }), [r, color]);
  useEffect(() => () => mat.dispose(), [mat]);
  useCrossing(ref, r * 1.9, at => {
    const m = ref.current!, u = mat.uniforms;
    if (u.t.value < 0.7) return;
    m.worldToLocal(pt.copy(at));
    u.at.value.set(pt.x, pt.y).setLength(r * 1.75);
    u.t.value = 0;
    m.visible = true;
  });
  useTick(dt => {
    const m = ref.current;
    if (m?.visible) m.visible = (mat.uniforms.t.value += dt) < 3;
  });
  return <mesh ref={ref} visible={false} material={mat} position-z={0.03}><ringGeometry args={[r * 1.35, r * 2.08, 128, 8]} /></mesh>;
}

// --- Gomoku : allumer cinq pierres voisines fait gagner la partie --------------------------------------
const STONES = 22, WIN_TIME = 3.6;
export function PierresEgg({ r }: { r: number }) {
  const ref = useGroup();
  const S = useRef({ on: false, rest: 0, win: 0, five: -1, lit: new Uint8Array(STONES), glow: new Float32Array(STONES) });
  const stones = () => siblings(ref.current).slice(0, STONES);
  useItems(ref, {
    r, R: r * 1.75 + 0.9, tol: () => 2, items: stones,
    hit: (k, at) => {
      const s = S.current;
      if (s.win > 0) return;
      s.on = true; s.rest = 0;
      if (!s.lit[k]) burst(at, '#ffb27a', 7, 7);
      s.lit[k] = 1; s.glow[k] = 1.7;
      for (let a = k - 4; a <= k; a++) {
        let n = 0;
        while (n < 5 && s.lit[(a + n + STONES) % STONES]) n++;
        if (n < 5) continue;
        s.five = (a + STONES) % STONES; s.win = WIN_TIME;
        for (let i = 0; i < 5; i++) burst(pt.setFromMatrixPosition(stones()[(s.five + i) % STONES].matrixWorld), i % 2 ? '#ffd27a' : '#ff8a5a', 18, 13);
        say(at, 'Cinq alignées. Bien joué.', '#ff6b4a');
        break;
      }
    },
  });
  useTick(dt => {
    const s = S.current;
    if (!s.on) return;
    s.rest += dt;
    if ((s.win > 0 && (s.win -= dt) <= 0) || s.rest > REST) { s.lit.fill(0); s.five = -1; s.win = 0; }
    let live = false;
    stones().forEach((m, k) => {
      const i = s.five < 0 ? 9 : (k - s.five + STONES) % STONES;       // rang dans l'alignement gagnant
      const wave = i < 5 ? Math.max(0, Math.sin((WIN_TIME - s.win) * 4 - i * 0.55)) * Math.min(1, s.win) : 0;
      const want = i < 5 ? 1.6 + wave : s.lit[k] ? (s.five < 0 ? 0.85 : 0.25) : 0;
      s.glow[k] += (want - s.glow[k]) * Math.min(1, dt * 5);
      if (s.glow[k] < 0.004) s.glow[k] = 0; else live = true;
      light(m, i < 5 ? '#ffb35c' : '#ff9a62', s.glow[k]);
      const grow = 1 + Math.min(1, s.glow[k]) * 0.18 + wave * 0.25;
      m.scale.set(grow, 0.45 * grow, grow);
      m.position.y = wave * 1.6 * anim;
    });
    s.on = live;
  });
  return <group ref={ref} />;
}

// --- Matcha : l'activation se propage de profil en profil, jusqu'au dernier --------------------------------
const NODES = 16, HOP = 0.26;
const dummy = new THREE.Object3D();
export function ReseauEgg({ r, color }: Props) {
  const ref = useGroup(), dots = useRef<THREE.InstancedMesh>(null);
  const S = useRef({ t: 99, end: 0, first: 0, last: 0, told: false, from: new Int8Array(NODES), at: new Float32Array(NODES) });
  const nodes = () => siblings(ref.current).slice(1, NODES + 1);
  const dotMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(3), toneMapped: false }), [color]);
  useEffect(() => () => dotMat.dispose(), [dotMat]);
  const start = (k: number) => {
    const s = S.current, n = nodes().map(m => m.position);
    if (s.t < s.end) return;
    // Mêmes liens que le décor : chaque nœud est relié à ses deux plus proches voisins
    const link = n.map(() => new Set<number>());
    n.forEach((a, i) => n.map((b, j) => [j, a.distanceTo(b)] as const).filter(([j]) => j !== i).sort((x, y) => x[1] - y[1]).slice(0, 2)
      .forEach(([j]) => { link[i].add(j); link[j].add(i); }));
    s.at.fill(-1); s.at[k] = 0; s.from[k] = k;
    const order = [k];
    for (let q = 0; order.length < NODES; q++) {
      if (q < order.length) { for (const j of link[order[q]]) if (s.at[j] < 0) { s.at[j] = s.at[order[q]] + HOP; s.from[j] = order[q]; order.push(j); } continue; }
      // Groupe isolé : on saute vers le nœud éteint le plus proche
      let bi = -1, bj = -1, d = Infinity;
      for (const i of order) n.forEach((b, j) => { const e = s.at[j] < 0 ? n[i].distanceTo(b) : Infinity; if (e < d) { d = e; bi = i; bj = j; } });
      s.at[bj] = s.at[bi] + HOP; s.from[bj] = bi; order.push(bj); q = order.length - 2;
    }
    s.first = k; s.last = order.reduce((a, b) => (s.at[b] >= s.at[a] ? b : a));
    s.t = 0; s.told = false; s.end = s.at[s.last] + 2.8;
  };
  useItems(ref, { r, R: r * 1.65 + 0.8, tol: () => 2.4, items: nodes, hit: (k, at) => { burst(at, color, 9, 8); start(k); } });
  useSurface(ref, r, at => {
    const from = ref.current!.worldToLocal(at.clone()), n = nodes();
    start(n.reduce((a, m, k) => (m.position.distanceToSquared(from) < n[a].position.distanceToSquared(from) ? k : a), 0));
  });
  useTick(dt => {
    const s = S.current, mesh = dots.current;
    if (s.t > 90 || !mesh) return;
    s.t += dt;
    const n = nodes(), done = s.at[s.last], over = s.t > s.end + 1.5;
    let c = 0;
    n.forEach((m, k) => {
      const t = s.t - s.at[k], pair = k === s.first || k === s.last;
      let e = t < 0 ? 0 : Math.min(1, t * 9) * Math.exp(-Math.max(0, t - 0.15) * 1.6);
      if (pair && s.t > done) e = Math.max(e, Math.min(1, (s.t - done) * 5) * Math.min(1, Math.max(0, s.end - s.t)) * 1.3);
      if (over) e = 0;
      m.scale.setScalar(1 + e * (pair ? 1.3 : 0.9));
      light(m, pair ? '#ff7a8a' : color, e * 1.9);
      if (t < 0 && t > -HOP) { // l'influx arrive par le lien
        dummy.position.lerpVectors(m.position, n[s.from[k]].position, -t / HOP);
        dummy.updateMatrix(); mesh.setMatrixAt(c++, dummy.matrix);
      }
    });
    mesh.count = c; mesh.visible = c > 0; mesh.instanceMatrix.needsUpdate = true;
    const line = (siblings(ref.current)[0] as THREE.LineSegments).material as THREE.LineBasicMaterial;
    const e = over ? 0 : Math.min(1, s.t * 4) * Math.min(1, Math.max(0, s.end - s.t));
    line.opacity = 0.7 + 0.3 * e;
    line.color.set(color).multiplyScalar(1 + e * 0.9);
    if (!s.told && s.t > done + 0.2) { s.told = true; say(n[s.first].getWorldPosition(pt), 'Profils compatibles. La suite leur appartient.', color); }
    if (over) s.t = 99;
  });
  return (
    <group ref={ref}>
      <instancedMesh ref={dots} args={[undefined, dotMat, NODES]} visible={false} frustumCulled={false}><sphereGeometry args={[0.38, 12, 8]} /></instancedMesh>
    </group>
  );
}

// --- Fondamentaux : le caillou touché revient à sa place par descente de gradient, un pas à la fois -------------
const ROCKS = 26;
export function CeintureEgg({ color }: { color: string }) {
  const ref = useGroup();
  const S = useRef(Array.from({ length: ROCKS }, () => ({ t: -1, step: 0, home: null as THREE.Vector3 | null, off: new THREE.Vector3(), want: new THREE.Vector3() })));
  const said = useRef(99);
  const rocks = () => siblings(ref.current).slice(0, ROCKS);
  useItems(ref, {
    r: 0, R: 15, tol: k => (k % 6 ? 2 : 3), items: rocks,
    hit: (k, at) => {
      const s = S.current[k], m = rocks()[k];
      s.home ??= m.position.clone();
      s.t = s.step = 0;
      s.want.copy(s.home).setY(0).setLength(4.5).setY(6 + (k % 3) * 1.5);
      burst(at, '#cfc6e6', 10, 9);
      if (said.current < 8) return;
      said.current = 0;
      say(at, 'Descente de gradient : retour au minimum.', color);
    },
  });
  useTick(dt => {
    said.current += dt;
    S.current.forEach((s, k) => {
      if (s.t < 0 || !s.home) return;
      const m = rocks()[k];
      s.t += dt;
      const step = Math.floor(Math.max(0, s.t - 0.5) / 0.42);
      if (step > s.step) { s.step = step; s.want.multiplyScalar(0.6); } // des pas de plus en plus petits
      if (step > 13) { s.t = -1; s.off.set(0, 0, 0); } else s.off.lerp(s.want, Math.min(1, dt * 11));
      m.position.copy(s.home).add(s.off);
      if (s.t >= 0) { m.rotation.x += dt * s.off.length() * 0.25 * anim; m.rotation.y += dt * s.off.length() * 0.2 * anim; }
      else m.rotation.set(k, k * 2, 0);
      light(m, color, s.t < 0 ? 0 : Math.min(1, s.off.length() / 5) * 1.3);
    });
  });
  return <group ref={ref} />;
}

// --- Stations : un éclair fait le tour de l'anneau, puis la station répond -----------------------------------------
// L'accueil émet des ondes radio (contact) ; l'atelier met une capsule en service (déploiement).
const LAP = 1.5, REPLY = 4.4;
const orbit = (u: number) => pt.set(Math.cos(u * 7) * (3 + u * 25), 9 + u * 4, Math.sin(u * 7) * (3 + u * 25));
export function StationEgg({ color, home }: { color: string; home: boolean }) {
  const ref = useGroup(), run = useRef<THREE.Mesh>(null), waves = useRef<(THREE.Mesh | null)[]>([]), pod = useGroup();
  const S = useRef({ t: 99, told: false });
  const { ring, wave, core } = useMemo(() => {
    const c = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.4);
    return {
      ring: new THREE.ShaderMaterial({
        uniforms: { c: { value: c.clone().multiplyScalar(calm ? 1.5 : 4) }, a: { value: 0 }, t: { value: 0 } },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 c; uniform float a; uniform float t; varying vec2 vP;
void main(){ float d = abs(mod(atan(vP.y, vP.x) - a + 3.14159, 6.28319) - 3.14159), w = t * 3.3;
  float s = d < w ? exp(-(w - d) * 1.5) : exp(-pow((d - w) * 9.0, 2.0)); s *= smoothstep(2.6, 1.4, t); gl_FragColor = vec4(c * s, s); }`,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
      wave: [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })),
      core: new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(3.5), toneMapped: false }),
    };
  }, [color]);
  useEffect(() => () => { ring.dispose(); core.dispose(); wave.forEach(w => w.dispose()); }, [ring, wave, core]);
  useCrossing(ref, 17, at => {
    const s = S.current;
    if (s.t < LAP + REPLY) return;
    run.current!.worldToLocal(pt.copy(at));
    ring.uniforms.a.value = Math.atan2(pt.y, pt.x);
    s.t = 0; s.told = false;
  });
  useTick(dt => {
    const s = S.current;
    if (s.t > 90 || !run.current || !pod.current) return;
    s.t += dt;
    const t = s.t - LAP, u = Math.min(1, Math.max(0, t / REPLY));
    ring.uniforms.t.value = s.t;
    run.current.visible = s.t < 2.6;
    waves.current.forEach((m, i) => {
      if (!m) return;
      const v = (t - i * 0.45) / 2.4;
      m.visible = home && v > 0 && v < 1;
      m.scale.setScalar(2 + Math.max(0, v) * 26);
      wave[i].opacity = Math.max(0, 1 - v) ** 1.5;
    });
    pod.current.visible = !home && u > 0 && u < 1;
    // La capsule fait le tour de la station en s'éloignant : visible quel que soit l'angle d'approche
    pod.current.position.copy(orbit(u));
    pod.current.lookAt(ref.current!.localToWorld(orbit(u + 0.01)));
    pod.current.scale.setScalar(Math.min(1, u * 8) * Math.min(1, (1 - u) * 4) || 0.001);
    if (!s.told && t > 0) {
      s.told = true;
      say(ref.current!.localToWorld(pt.set(0, 14, 0)), home ? 'Message bien reçu. La station cherche un CDI.' : 'Compilé, testé, déployé.', color);
    }
    if (u >= 1) s.t = 99;
  });
  return (
    <group ref={ref}>
      <mesh ref={run} visible={false} rotation-x={Math.PI / 2} material={ring}><torusGeometry args={[15.5, 1.78, 12, 128]} /></mesh>
      {wave.map((m, i) => <mesh key={i} ref={el => { waves.current[i] = el; }} visible={false} rotation-x={Math.PI / 2} position={[0, 13, 0]} material={m}><torusGeometry args={[1, 0.014, 6, 96]} /></mesh>)}
      <group ref={pod} visible={false}>
        <mesh rotation-x={Math.PI / 2}><capsuleGeometry args={[0.7, 1.8, 6, 16]} /><meshStandardMaterial color="#e9e9e4" metalness={0.35} roughness={0.35} /></mesh>
        <mesh position-z={-2.4} rotation-x={-Math.PI / 2} material={core}><coneGeometry args={[0.45, 2.6, 12]} /></mesh>
      </group>
    </group>
  );
}

// --- Messages flottants : accrochés au point touché, sans sortir de l'écran ni se recouvrir ---------------------------------
export function NotesFollow() {
  useFrame(({ camera }, raw) => {
    const st = useStore.getState(), hide = !!st.open || st.map, w = innerWidth, h = innerHeight;
    notes.forEach((n, i) => {
      if (!n.el || n.t === Infinity) return;
      n.t += Math.min(raw, 0.05);
      if (hide || n.t >= LIFE) { n.t = Infinity; n.el.style.display = 'none'; n.el.style.opacity = '0'; return; }
      pt.copy(n.pos).project(camera);
      n.x = THREE.MathUtils.clamp(((pt.x + 1) / 2) * w - n.w / 2, 12, Math.max(12, w - n.w - 12));
      n.y = THREE.MathUtils.clamp(((1 - pt.y) / 2) * h - n.h - 26 - n.t * 6 * anim, w < 768 ? 150 : 90, h - n.h - 170);
      for (let j = 0; j < i; j++) {
        const o = notes[j];
        if (o.t < LIFE && n.x < o.x + o.w + 8 && o.x < n.x + n.w + 8 && n.y < o.y + o.h + 8 && o.y < n.y + n.h + 8) n.y = o.y + o.h + 8;
      }
      n.el.style.transform = `translate(${n.x}px,${n.y}px)`;
      n.el.style.opacity = pt.z > 1 || Math.abs(pt.x) > 1.05 ? '0' : String(Math.min(1, n.t * 6, (LIFE - n.t) * 2));
    });
  });
  return null;
}
