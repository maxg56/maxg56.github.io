'use client';
import * as THREE from 'three';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { anim, canvas, halo, plumeGeo, plumeMaterial, rand } from '../universe/kit';
import { GREEN, Lamp, RED, type V3 } from '../universe/Parts';
import { flight, power, Wake } from '../universe/Ship';
import { burst } from '../universe/Shots';
import { useSkin, type Skin } from '../universe/skin';
import { useLook, type LookId } from './Konami';

// Les quatre apparences débloquées par le code Konami. Rien n'est partagé avec la station
// ni les grands vaisseaux : chaque coque a ses propres matériaux.

const hot = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k);
const basic = (c: string, k: number) => new THREE.MeshBasicMaterial({ color: hot(c, k), toneMapped: false });
// Construit au premier usage, puis gardé : on change souvent d'apparence, jamais beaucoup.
const once = <T,>(make: () => T) => { let v: T | undefined; return () => (v ??= make()); };
const square = (w: number) => w * w;

// Réacteur : cœur, panache et halo, tous de la couleur de l'apparence.
function Jet({ p, r, len, color, core, k = 2 }: { p: V3; r: number; len: number; color: string; core: string; k?: number }) {
  const { plumeMat, coreMat, glow } = useMemo(() => ({ plumeMat: plumeMaterial(color, k), coreMat: basic(core, 3), glow: hot(color, 0.35) }), [color, core, k]);
  const plume = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const w = power();
    plumeMat.uniforms.k.value = (0.95 + Math.sin(clock.elapsedTime * 7 + p[0]) * 0.05) * (0.35 + 0.65 * w);
    if (plume.current) plume.current.scale.z = 0.3 + 0.7 * w;
  });
  return (
    <group position={p}>
      <mesh material={coreMat}><circleGeometry args={[r * 0.8, 32]} /></mesh>
      <mesh ref={plume} geometry={plumeGeo(r * 0.85, len)} material={plumeMat} />
      <sprite position-z={r * 0.4} scale={r * 5}>
        <spriteMaterial map={halo()} color={glow} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

// Plaque découpée vue de dessus (x, y vers l'avant), extrudée puis couchée comme l'aile d'origine.
function plate(shape: THREE.Shape, depth: number, bevel: number) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 40 });
  g.rotateX(-Math.PI / 2);
  return g;
}

// --- Or : croissant d'or poli et laque noire, façon Art déco ---------------------------
const gold = once(() => {
  // Petit studio photo à refléter : sans lui, un métal poli serait noir dans l'espace
  const [c, x] = canvas(512, 256);
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#fff6dc'); g.addColorStop(0.3, '#b98a48'); g.addColorStop(0.47, '#3a2410');
  g.addColorStop(0.52, '#f2c884'); g.addColorStop(0.6, '#4a2c12'); g.addColorStop(1, '#120a06');
  x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  x.fillStyle = '#fffdf4';
  for (const [px, py, w, h] of [[40, 30, 90, 44], [210, 14, 60, 70], [350, 40, 110, 30]]) x.fillRect(px, py, w, h);
  const env = new THREE.CanvasTexture(c);
  env.mapping = THREE.EquirectangularReflectionMapping;
  env.colorSpace = THREE.SRGBColorSpace;
  const std = (color: string, metalness: number, roughness: number, k: number) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness, envMap: env, envMapIntensity: k });

  const crescent = (tip: number, front: number, back: number) => {
    const s = new THREE.Shape();
    s.moveTo(0, front);
    s.quadraticCurveTo(tip * 0.72, front - 0.5, tip, front + 2.6);
    s.quadraticCurveTo(tip * 1.12, back + 1.1, tip * 0.3, back);
    s.lineTo(-tip * 0.3, back);
    s.quadraticCurveTo(-tip * 1.12, back + 1.1, -tip, front + 2.6);
    s.quadraticCurveTo(-tip * 0.72, front - 0.5, 0, front);
    return s;
  };
  // Fuselage en goutte, pointe vers l'avant
  const profile = Array.from({ length: 33 }, (_, i) => {
    const t = i / 32;
    return new THREE.Vector2(0.02 + 0.92 * Math.pow(Math.sin(Math.PI * Math.pow(t, 1.35) * 0.86), 0.9), t * 8.8);
  });
  const body = new THREE.LatheGeometry(profile, 48);
  body.rotateX(Math.PI / 2); body.translate(0, 0, -5.8);
  const fin = new THREE.Shape();
  fin.moveTo(0, 0); fin.quadraticCurveTo(0.5, 1.5, 2.1, 2.1); fin.quadraticCurveTo(1.7, 0.9, 1.9, 0); fin.closePath();
  const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, curveSegments: 24 });
  finGeo.rotateY(-Math.PI / 2); // le profil passe dans le plan (z, y)
  return {
    gold: std('#ffcd55', 1, 0.2, 1.7), lacquer: std('#0c0a0d', 0.4, 0.12, 0.8), ivory: std('#f6ead0', 0.1, 0.35, 0.7),
    wing: plate(crescent(4.2, 0.4, -2.5), 0.16, 0.12), inlay: plate(crescent(3.1, -0.5, -2.05), 0.02, 0.02), body, fin: finGeo,
  };
});

function Gold() {
  const G = gold();
  return (
    <group>
      <mesh geometry={G.wing} material={G.gold} position-y={-0.1} />
      <mesh geometry={G.inlay} material={G.lacquer} position-y={0.19} />
      <mesh geometry={G.body} material={G.gold} scale={[1, 0.8, 1]} position-y={0.25} />
      <mesh material={G.lacquer} position={[0, 0.72, -1.5]} scale={[0.5, 0.42, 1.5]}><sphereGeometry args={[1, 32, 16]} /></mesh>
      {[0.5, 0.95, 1.4].map(z => (
        <mesh key={z} material={G.lacquer} position={[0, 0.25, z]} scale={[1, 0.8, 1]}><torusGeometry args={[0.93, 0.07, 10, 48]} /></mesh>
      ))}
      {/* Disque solaire autour de la poupe */}
      <mesh material={G.gold} position={[0, 0.3, 2]}><torusGeometry args={[1.75, 0.09, 12, 72]} /></mesh>
      <mesh material={G.ivory} position={[0, 0.3, 2]}><torusGeometry args={[1.52, 0.035, 8, 72]} /></mesh>
      {[-1, 1].map(s => (
        <group key={s}>
          <mesh geometry={G.fin} material={G.gold} position={[s * 1.9, 0.1, 0.7]} rotation-z={s * -0.35} />
          <Jet p={[s * 1.45, 0.12, 2.65]} r={0.24} len={2.6} color="#ff9a3c" core="#ffd993" k={1.5} />
          <Wake p={[s * 4.2, 0, -2.6]} width={0.9} length={6} color="#ffc766" attenuation={square} />
        </group>
      ))}
      <Jet p={[0, 0.25, 3.05]} r={0.5} len={4.4} color="#ff9d33" core="#ffd993" k={1.5} />
      <Wake p={[0, 0.25, 3.6]} width={2.4} length={7} color="#ffb14a" attenuation={square} decay={1.2} />
      <Lamp p={[-4.2, 0.1, -2.9]} c={RED} size={1.2} />
      <Lamp p={[4.2, 0.1, -2.9]} c={GREEN} size={1.2} />
      <pointLight position={[0, 1.2, 4.2]} color="#ffb14a" intensity={14} distance={14} decay={1.8} />
    </group>
  );
}

// --- Néon : volumes noirs à facettes, arêtes lumineuses ----------------------------------
const CYAN = '#19e8ff', PINK = '#ff2fd0';
const neon = once(() => {
  const v = (list: V3[]) => list.map(p => new THREE.Vector3(...p));
  const hull = (list: V3[]) => {
    const geo = new ConvexGeometry(v(list)), pos = new THREE.EdgesGeometry(geo, 8).attributes.position;
    return { geo, edges: Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i)) };
  };
  const mirror = (list: V3[], s: number) => list.map(([x, y, z]): V3 => [x * s, y, z]);
  const wing: V3[] = [[0.7, 0.1, -1.6], [0.7, -0.15, -1.6], [0.8, 0.25, 2.2], [0.8, -0.2, 2.2], [4.4, -0.35, 2.4], [4.4, -0.35, 3.2]];
  const blade: V3[] = [[4.35, -0.8, 2.2], [4.5, -0.8, 3.4], [4.35, -0.3, 1.2], [4.5, -0.3, 3.3], [5, 1.1, 3.1], [5, 1.1, 3.7]];
  // Nervures de l'aile, un peu au-dessus de sa surface
  const ribs = (s: number) => [0.25, 0.5, 0.75].flatMap(t => {
    const x = 0.75 + 3.6 * t;
    return v([[s * x, 0.12 - 0.44 * t, -1.6 + 4 * t], [s * x, 0.29 - 0.6 * t, 2.2 + t]]);
  });
  return {
    black: new THREE.MeshBasicMaterial({ color: '#07040f', polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }),
    body: hull([[0, 0, -5.4], [0.95, 0.1, -0.6], [-0.95, 0.1, -0.6], [0, 0.95, -0.4], [0, -0.45, -0.6], [0.75, 0.55, 2.7], [-0.75, 0.55, 2.7], [0.75, -0.3, 2.7], [-0.75, -0.3, 2.7]]),
    sides: [-1, 1].map(s => ({ s, wing: hull(mirror(wing, s)), blade: hull(mirror(blade, s)), ribs: ribs(s) })),
    ring: new THREE.TorusGeometry(0.62, 0.035, 6, 6),
    ringMats: Array.from({ length: 5 }, () => new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })),
    cyan: hot(CYAN, 2.2), pink: hot(PINK, 2.2), dim: hot(CYAN, 0.5),
  };
});

function Neon() {
  const N = neon();
  const rings = useRef<THREE.Group>(null), run = useRef(0);
  useFrame((_, raw) => {
    const w = power(), n = N.ringMats.length;
    run.current = (run.current + Math.min(raw, 0.05) * (0.5 + w * 1.6) * anim) % 1;
    rings.current?.children.forEach((o, i) => {
      const t = (i + run.current) / n;
      o.position.z = t * (1.5 + 4.5 * w);
      o.scale.setScalar(1 - t * 0.65);
      N.ringMats[i].color.copy(N.pink).multiplyScalar((1 - t) * (0.5 + w * 0.7));
    });
  });
  return (
    <group>
      <mesh geometry={N.body.geo} material={N.black} />
      <Line segments points={N.body.edges} color={N.cyan} lineWidth={2} />
      {N.sides.map(({ s, wing, blade, ribs }) => (
        <group key={s}>
          <mesh geometry={wing.geo} material={N.black} />
          <mesh geometry={blade.geo} material={N.black} />
          <Line segments points={wing.edges} color={N.cyan} lineWidth={2} />
          <Line segments points={ribs} color={N.dim} lineWidth={1.4} />
          <Line segments points={blade.edges} color={N.pink} lineWidth={2} />
          {/* Rubans de largeur constante, comme des motos de lumière */}
          <Wake p={[s * 4.6, 0, 3.6]} width={1} length={7} color={s < 0 ? CYAN : PINK} attenuation={w => Math.min(1, w * 3)} />
        </group>
      ))}
      <group ref={rings} position={[0, 0.12, 2.8]}>
        {N.ringMats.map((m, i) => <mesh key={i} geometry={N.ring} material={m} />)}
      </group>
      <Jet p={[0, 0.12, 2.75]} r={0.36} len={3.4} color={PINK} core="#ffb0ee" k={1.4} />
      <pointLight position={[0, 1.2, 4.2]} color={PINK} intensity={10} distance={14} decay={1.8} />
    </group>
  );
}

// --- Matrice : aile volante parcourue par une pluie de chiffres ---------------------------
const GLYPHS = '0123456789<>=+*#';
const glyphs = once(() => {
  const n = GLYPHS.length, S = 64, [c, x] = canvas(S * n, S);
  x.fillStyle = '#000'; x.fillRect(0, 0, S * n, S);
  x.fillStyle = '#fff'; x.font = `700 ${S * 0.92}px ui-monospace, Menlo, Consolas, monospace`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  [...GLYPHS].forEach((g, i) => x.fillText(g, (i + 0.5) * S, S * 0.54));
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  return t;
});
const rainVert = `varying vec3 vP; varying vec3 vN; varying vec3 vE;
void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vE = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv; }`;
// Colonnes projetées depuis le dessus ; la tête de chaque goutte file vers l'arrière (+Z).
const rainFrag = `uniform sampler2D map; uniform float t; uniform float wake; uniform float power; varying vec3 vP; varying vec3 vN; varying vec3 vE;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 cell = vec2(0.42, 0.85), q = vP.xz / cell, id = floor(q), f = fract(q);
  float h = hash(vec2(id.x, 7.0));
  float d = fract(id.y / 9.0 - t * (0.35 + 0.5 * h) + h * 5.0);
  float g = floor(hash(id + floor(t * 1.5 + h * 9.0)) * ${GLYPHS.length}.0);
  vec2 uv = vec2((g + 0.1 + f.x * 0.8) / ${GLYPHS.length}.0, 1.0 - f.y);
  float ink = texture2D(map, uv, -1.0).r;
  float head = step(0.89, d);
  vec3 c = mix(vec3(0.05, 1.0, 0.32) * (0.1 + 1.5 * d * d), vec3(0.75, 1.0, 0.82) * 2.2, head) * ink;
  if (wake > 0.5) {
    float z = clamp((vP.z - 2.4) / 8.0, 0.0, 1.0);
    float a = pow(1.0 - z, 1.6) * smoothstep(1.0, 0.55, abs(vP.x) / 2.1) * smoothstep(0.0, 0.08, z) * power;
    gl_FragColor = vec4(c * a, 1.0);
  } else {
    float rim = pow(1.0 - max(dot(vN, vE), 0.0), 3.0);
    gl_FragColor = vec4(c * smoothstep(-0.1, 0.5, abs(vN.y)) + vec3(0.004, 0.03, 0.012) + vec3(0.04, 0.6, 0.2) * rim * 0.35, 1.0);
  }
}`;
const matrix = once(() => {
  const rain = (wake: boolean) => new THREE.ShaderMaterial({
    uniforms: { map: { value: glyphs() }, t: { value: 0 }, wake: { value: wake ? 1 : 0 }, power: { value: 1 } },
    vertexShader: rainVert, fragmentShader: rainFrag, toneMapped: false,
    ...(wake && { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  });
  const half: [number, number][] = [[0, 3.4], [4.9, -1.5], [4.3, -2.3], [3, -1.25], [1.75, -2.6], [0.8, -1.9], [0, -2.5]];
  const pts = [...half, ...half.slice(1, -1).reverse().map(([x, y]): [number, number] => [-x, y])];
  const wake = new THREE.PlaneGeometry(4.2, 8);
  wake.rotateX(-Math.PI / 2); wake.translate(0, 0, 6.4);
  // Bosse centrale : les sommets portent leur vraie position, pour que la pluie y passe sans couture
  const hump = new THREE.SphereGeometry(1, 40, 24);
  hump.scale(1.15, 0.75, 2.9); hump.translate(0, 0.2, 0);
  const wing = plate(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), 0.2, 0.1);
  wing.translate(0, -0.1, 0);
  return { hull: rain(false), rainWake: rain(true), wing, wake, hump, outline: [...pts, pts[0]].map(([x, y]) => new THREE.Vector3(x * 1.025, 0, -y * 1.03)), line: hot('#1dff72', 1.3) };
});

function Matrix() {
  const X = matrix();
  useFrame((_, raw) => {
    X.hull.uniforms.t.value += Math.min(raw, 0.05) * anim;
    X.rainWake.uniforms.t.value += Math.min(raw, 0.05) * anim * (0.6 + power());
    X.rainWake.uniforms.power.value = 0.25 + power();
  });
  return (
    <group>
      <mesh geometry={X.wing} material={X.hull} />
      <mesh geometry={X.hump} material={X.hull} />
      <Line points={X.outline} color={X.line} lineWidth={1.6} />
      <mesh geometry={X.wake} material={X.rainWake} />
      {[-1, 1].map(s => (
        <group key={s}>
          <Jet p={[s * 1.3, 0.05, 2.35]} r={0.3} len={2.4} color="#1dff72" core="#c8ffdc" k={1.5} />
          <Wake p={[s * 4.6, 0, 1.9]} width={1} length={6} color="#1dff72" attenuation={square} />
        </group>
      ))}
      <pointLight position={[0, 1.2, 4.2]} color="#1dff72" intensity={10} distance={14} decay={1.8} />
    </group>
  );
}

// --- Rétro : un sprite de borne d'arcade, un cube par pixel ---------------------------------
const PIX = 0.5;
// Moitié droite du sprite, de la colonne centrale vers l'extérieur ; une ligne par rangée, nez en premier.
const SPRITE = ['W', 'W', 'WR', 'WR', 'BW', 'BWR', 'BWR', 'WWRG', 'WRWWG', 'RRWWW...R', 'RWWWWW..R', 'WWRRWWWWW', 'WGRRRWWWW', 'GG.RR..WW', '.GG.....R'];
const PALETTE: Record<string, string> = { W: '#f4f1e4', R: '#e8283a', B: '#2f6df0', G: '#6d7390' };
const FLAME = ['#fff3b0', '#ffc21f', '#ff6a1a', '#d92b4b'].map(c => hot(c, 1.5));
const PUFFS = 48;
const retro = once(() => {
  // Aplats : chaque face a un ton fixe, sans dépendre du soleil
  const cube = (size: number) => {
    const g = new THREE.BoxGeometry(size, size, size), n = g.attributes.normal;
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n.count }, (_, i) => {
      const k = n.getY(i) > 0.5 ? 1 : Math.abs(n.getX(i)) > 0.5 ? 0.5 : 0.32;
      return [k, k, k];
    }).flat(), 3));
    return g;
  };
  const voxels: { p: V3; c: THREE.Color }[] = [];
  SPRITE.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    const c = new THREE.Color(PALETTE[ch]), high = i === 0 && j > 2 ? 3 : i < 2 && j > 4 ? 2 : 1;
    for (const s of i ? [-1, 1] : [1]) for (let y = 0; y < high; y++) voxels.push({ p: [s * i * PIX, (y - 0.5) * PIX, (j - 9) * PIX], c });
  }));
  return { cube: cube(PIX * 0.94), puff: cube(PIX), flat: new THREE.MeshBasicMaterial({ vertexColors: true }), glow: new THREE.MeshBasicMaterial({ toneMapped: false }), voxels };
});

function Retro() {
  const R = retro();
  const hull = useRef<THREE.InstancedMesh>(null), flame = useRef<THREE.InstancedMesh>(null), puffs = useRef<THREE.InstancedMesh>(null);
  const scene = useThree(s => s.scene);
  const smoke = useRef({ list: Array.from({ length: PUFFS }, () => ({ p: new THREE.Vector3(), life: 0 })), next: 0, last: flight.pos.clone() });
  const tmp = useMemo(() => ({ o: new THREE.Object3D(), v: new THREE.Vector3() }), []);

  useLayoutEffect(() => {
    const m = hull.current; if (!m) return;
    R.voxels.forEach(({ p, c }, i) => { tmp.o.position.set(...p); tmp.o.scale.setScalar(1); tmp.o.updateMatrix(); m.setMatrixAt(i, tmp.o.matrix); m.setColorAt(i, c); });
    m.instanceMatrix.needsUpdate = true;
  }, [R, tmp]);

  useFrame(({ clock }, raw) => {
    const { o, v } = tmp, f = flame.current, m = puffs.current, g = hull.current, S = smoke.current;
    if (!f || !m || !g) return;
    // Flammes : des colonnes de pixels dont la longueur change par crans
    const tick = Math.floor(clock.elapsedTime * 6 * anim);
    let n = 0;
    for (const s of [-1, 1]) for (let col = 0; col < 2; col++) {
      const len = Math.round((col ? 2 : 3) + power() * 4 + ((tick + col + (s > 0 ? 1 : 0)) % 2));
      for (let k = 0; k < len; k++) {
        o.position.set(s * (1 + col) * PIX, 0, (6 + k) * PIX); o.scale.setScalar(k < len - 1 ? 1 : 0.6); o.updateMatrix();
        f.setMatrixAt(n, o.matrix); f.setColorAt(n++, FLAME[Math.min(3, Math.floor((k / len) * 4))]);
      }
    }
    f.count = n; f.instanceMatrix.needsUpdate = true;
    if (f.instanceColor) f.instanceColor.needsUpdate = true;

    // Traînée : des pixels lâchés dans le monde, calés sur une grille
    if (flight.pos.distanceToSquared(S.last) > 2) {
      S.last.copy(flight.pos);
      const side = S.next % 2 ? 0.75 : -0.75, a = S.list[S.next++ % PUFFS];
      g.localToWorld(v.set(side, 0, 6.5));
      a.p.set(Math.round(v.x / PIX) * PIX, Math.round(v.y / PIX) * PIX, Math.round(v.z / PIX) * PIX); a.life = 1;
    }
    const dt = Math.min(raw, 0.05);
    n = 0;
    for (const a of S.list) {
      if (a.life <= 0) continue;
      a.life -= dt * 0.9;
      const step = Math.max(1, Math.ceil(a.life * 4));
      o.position.copy(a.p); o.scale.setScalar(step / 5); o.updateMatrix();
      m.setMatrixAt(n, o.matrix); m.setColorAt(n++, FLAME[Math.min(3, 5 - step)]);
    }
    m.count = n; m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={hull} args={[R.cube, R.flat, R.voxels.length]} />
      <instancedMesh ref={flame} args={[R.puff, R.glow, 40]} frustumCulled={false} />
      {createPortal(<instancedMesh ref={puffs} args={[R.puff, R.glow, PUFFS]} frustumCulled={false} />, scene)}
    </group>
  );
}

// --- Tirs et montage ---------------------------------------------------------------------------
const SKINS: Record<LookId, () => Skin> = {
  // Deux aiguilles d'or jumelles
  or: once(() => {
    const needle = (x: number) => new THREE.OctahedronGeometry(1).scale(0.17, 0.17, 2.6).translate(x, 0, 0);
    return { Ship: Gold, spark: '#ffcf5c', bolt: { geometry: mergeGeometries([needle(-0.7), needle(0.7)]), material: basic('#ffb52e', 3) } };
  }),
  // Une file de triangles
  neon: once(() => {
    const tri = (r: number, z: number) => new THREE.TorusGeometry(r, 0.07, 4, 3).rotateZ(Math.PI / 2).translate(0, 0, z);
    return { Ship: Neon, spark: PINK, bolt: { geometry: mergeGeometries([tri(0.95, 1), tri(0.7, 0), tri(0.45, -1)]), material: basic(PINK, 2.6) } };
  }),
  // « 01 », tourné vers la caméra
  matrice: once(() => {
    const digit = (i: number, x: number) => {
      const g = new THREE.PlaneGeometry(1.7, 1.9), uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / GLYPHS.length);
      return g.rotateY(Math.PI).translate(x, 0, 0);
    };
    const material = new THREE.MeshBasicMaterial({ map: glyphs(), color: hot('#2bff7a', 1.5), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    return { Ship: Matrix, spark: '#2bff7a', bolt: { geometry: mergeGeometries([digit(0, 0.6), digit(1, -0.6)]), material } };
  }),
  // Trois gros pixels, du plus grand au plus petit
  retro: once(() => {
    const px = (s: number, z: number) => new THREE.BoxGeometry(s, s, s).translate(0, 0, z);
    return { Ship: Retro, spark: '#ffd23e', bolt: { geometry: mergeGeometries([px(0.8, 0.8), px(0.55, -0.4), px(0.3, -1.3)]), material: basic('#ffd23e', 1.8) } };
  }),
};
const SPARKS: Record<LookId, string[]> = { or: ['#ffcf5c', '#fff3d0'], neon: [CYAN, PINK], matrice: ['#2bff7a', '#c8ffdc'], retro: ['#e8283a', '#ffd23e', '#2f6df0'] };

const ROLL = 0.95; // durée du tonneau, en secondes
let feted = 0;     // dernière réussite déjà fêtée

export default function KonamiShips() {
  const look = useLook(s => s.look), party = useLook(s => s.party);
  const roll = useRef(1); // avancement du tonneau, de 0 à 1

  useEffect(() => {
    const wear = () => useSkin.setState({ skin: look && SKINS[look]() });
    if (party <= feted) { roll.current = 1; wear(); return; }
    feted = party;
    if (look) for (const c of SPARKS[look]) burst(flight.pos, c, Math.round((anim < 1 ? 20 : 90) / SPARKS[look].length), 20);
    if (anim < 1) { wear(); return; }
    // La nouvelle coque apparaît en plein tonneau, quand le vaisseau est sur le dos
    roll.current = 0;
    const t = setTimeout(wear, ROLL * 500);
    return () => { clearTimeout(t); wear(); };
  }, [look, party]);

  useFrame((_, raw) => {
    if (roll.current >= 1) { flight.roll = 0; return; }
    const t = roll.current = Math.min(1, roll.current + Math.min(raw, 0.05) / ROLL);
    flight.roll = -Math.PI * 2 * t * t * (3 - 2 * t);
  });
  useEffect(() => () => { flight.roll = 0; useSkin.setState({ skin: null }); }, []);
  return null;
}
