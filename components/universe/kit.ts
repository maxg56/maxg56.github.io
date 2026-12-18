'use client';
import * as THREE from 'three';

// Boîte à outils partagée par la scène : lumière du soleil, textures de coque
// dessinées à la main, matériaux et formes réutilisées par tous les vaisseaux.

export const anim = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1;

// Direction d'où vient la lumière du soleil (le même pour la lumière, le disque et les atmosphères).
export const SUN = new THREE.Vector3(0.85, 0.32, -0.3).normalize();

// Petit générateur pseudo-aléatoire, pour que la scène soit identique à chaque visite.
export function rand(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
}

function tex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// --- Textures de coque : panneaux, joints, marquages, hublots ------------------
let hullTex: { map: THREE.Texture; lights: THREE.Texture; radiator: THREE.Texture } | null = null;

export function hullTextures() {
  if (hullTex) return hullTex;
  const S = 512, r = rand(42);
  const [c, x] = canvas(S, S);
  x.fillStyle = '#e2e2de'; x.fillRect(0, 0, S, S);
  const panel = (px: number, py: number, w: number, h: number, depth: number) => {
    if (depth > 4 || w < 20 || h < 20 || (depth > 1 && r() < 0.28)) {
      const dark = r() < 0.035, v = dark ? 168 + r() * 20 : 214 + r() * 30;
      x.fillStyle = `rgb(${v | 0},${v | 0},${(v - 3) | 0})`;
      x.fillRect(px + 1, py + 1, w - 2, h - 2);
      x.strokeStyle = 'rgba(40,40,44,.28)'; x.lineWidth = 1.2;
      x.strokeRect(px + 0.75, py + 0.75, w - 1.5, h - 1.5);
      if (r() < 0.18) { x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(px + 5, py + 5, w * 0.35, 3); }
      if (r() < 0.1) { x.fillStyle = 'rgba(255,255,255,.4)'; x.fillRect(px + 3, py + h - 7, w - 6, 2); }
      return;
    }
    if (w > h ? r() < 0.8 : r() < 0.2) {
      const k = Math.round(w * (0.3 + r() * 0.4));
      panel(px, py, k, h, depth + 1); panel(px + k, py, w - k, h, depth + 1);
    } else {
      const k = Math.round(h * (0.3 + r() * 0.4));
      panel(px, py, w, k, depth + 1); panel(px, py + k, w, h - k, depth + 1);
    }
  };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) panel(i * 128, j * 128, 128, 128, 0);
  // Marquages : bandes rouges et repères sombres, rares
  for (let k = 0; k < 5; k++) {
    x.fillStyle = k % 2 ? 'rgba(178,52,38,.8)' : 'rgba(40,40,44,.55)';
    x.fillRect(Math.floor(r() * 16) * 32, Math.floor(r() * 16) * 32 + 12, 26 + r() * 60, 5);
  }
  // Salissures très légères
  for (let k = 0; k < 500; k++) {
    x.fillStyle = `rgba(0,0,0,${r() * 0.035})`;
    x.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3);
  }

  // Hublots : rangées de petites fenêtres chaudes, allumées au hasard
  const [lc, lx] = canvas(S, S);
  lx.fillStyle = '#000'; lx.fillRect(0, 0, S, S);
  for (let row = 6; row < S; row += 16) {
    if (r() > 0.32) continue;
    const start = r() * S * 0.6, len = 40 + r() * 260;
    for (let col = start; col < Math.min(S, start + len); col += 7) {
      if (r() < 0.25) continue;
      const a = 0.55 + r() * 0.45;
      lx.fillStyle = r() < 0.12 ? `rgba(190,220,255,${a})` : `rgba(255,214,160,${a})`;
      lx.fillRect(col, row, 4, 3);
    }
  }

  // Radiateurs : lamelles qui rougeoient faiblement
  const [rc, rx] = canvas(64, 256);
  rx.fillStyle = '#000'; rx.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 8) {
    const g = rx.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, 'rgba(255,90,40,0)'); g.addColorStop(0.5, `rgba(255,110,50,${0.35 + r() * 0.4})`); g.addColorStop(1, 'rgba(255,90,40,0)');
    rx.fillStyle = g; rx.fillRect(0, y, 64, 3);
  }

  hullTex = { map: tex(c), lights: tex(lc), radiator: tex(rc) };
  return hullTex;
}

// --- Matériaux partagés --------------------------------------------------------
const glowColor = (hex: string, k: number) => new THREE.Color(hex).multiplyScalar(k);

export type Mats = ReturnType<typeof buildMats>;
let mats: Mats | null = null;

function buildMats() {
  const { map, lights, radiator } = hullTextures();
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  const basic = (hex: string, k: number) => new THREE.MeshBasicMaterial({ color: glowColor(hex, k), toneMapped: false });
  return {
    hull: std({ map, color: '#f4f4f0', metalness: 0.2, roughness: 0.62, emissiveMap: lights, emissive: '#ffd29a', emissiveIntensity: 3.2 }),
    plain: std({ map, color: '#ecece7', metalness: 0.2, roughness: 0.6 }),
    grey: std({ map, color: '#8a8c90', metalness: 0.45, roughness: 0.5 }),
    dark: std({ map, color: '#3b3d42', metalness: 0.6, roughness: 0.48 }),
    black: std({ color: '#0e0f12', metalness: 0.7, roughness: 0.5, side: THREE.DoubleSide }),
    glass: std({ color: '#0b1016', metalness: 0.95, roughness: 0.06, emissive: '#3d6f9e', emissiveIntensity: 0.35 }),
    paint: std({ map, color: '#c65a32', metalness: 0.15, roughness: 0.6 }),
    solar: std({ color: '#141d33', metalness: 0.85, roughness: 0.22, emissive: '#1d2d55', emissiveIntensity: 0.35 }),
    radiator: std({ color: '#26272b', metalness: 0.6, roughness: 0.45, emissiveMap: radiator, emissive: '#ff6a3a', emissiveIntensity: 1.6, side: THREE.DoubleSide }),
    engine: basic('#bfe1ff', 9),
    window: basic('#ffd7a3', 4),
    bay: basic('#ffc98a', 2.4),
    red: basic('#ff2a1f', 10),
    green: basic('#2bff7a', 10),
    white: basic('#ffffff', 14),
  };
}

export function useMats() {
  if (!mats) mats = buildMats();
  return mats;
}

// --- Formes : UV calées sur la taille, pour une densité de panneaux uniforme ----
const geoCache = new Map<string, THREE.BufferGeometry>();
const cached = (key: string, make: () => THREE.BufferGeometry) => {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
};

// Pavé dont chaque face reçoit des panneaux de « texel » unités de côté.
export function boxGeo(w: number, h: number, d: number, texel = 24) {
  return cached(`b${w},${h},${d},${texel}`, () => {
    const g = new THREE.BoxGeometry(w, h, d);
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
      const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
      if (nx > 0.5) uv.setXY(i, Z / texel, Y / texel);
      else if (ny > 0.5) uv.setXY(i, X / texel, Z / texel);
      else uv.setXY(i, X / texel, Y / texel);
    }
    return g;
  });
}

// Cylindre couché le long de Z (le haut vers -Z, c'est-à-dire vers l'avant).
export function tubeGeo(rFront: number, rBack: number, len: number, seg = 24, texel = 24, open = false) {
  return cached(`t${rFront},${rBack},${len},${seg},${texel},${open}`, () => {
    const g = new THREE.CylinderGeometry(rFront, rBack, len, seg, 1, open);
    const uv = g.attributes.uv, circ = Math.PI * (rFront + rBack);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * circ) / texel, (uv.getY(i) * len) / texel);
    g.rotateX(-Math.PI / 2);
    return g;
  });
}

export function torusGeo(R: number, r: number, texel = 24) {
  return cached(`o${R},${r},${texel}`, () => {
    const g = new THREE.TorusGeometry(R, r, 16, 128);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * Math.PI * 2 * R) / texel, (uv.getY(i) * Math.PI * 2 * r) / texel);
    return g;
  });
}

// Tuyère évasée (profil de révolution), ouverte vers l'arrière (+Z).
export function bellGeo(rThroat: number, rExit: number, len: number) {
  return cached(`n${rThroat},${rExit},${len}`, () => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      pts.push(new THREE.Vector2(rThroat + (rExit - rThroat) * Math.pow(t, 1.6), t * len));
    }
    const g = new THREE.LatheGeometry(pts, 40);
    g.rotateX(Math.PI / 2);
    return g;
  });
}

// --- Effets lumineux -------------------------------------------------------------
// Panache de réacteur : un cône additif qui s'efface vers la pointe.
const plumeVert = `varying float vT; varying float vF;
void main(){ vT = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal);
  vF = pow(abs(dot(n, normalize(-mv.xyz))), 1.5); gl_Position = projectionMatrix * mv; }`;
const plumeFrag = `uniform vec3 c; uniform float k; varying float vT; varying float vF;
void main(){ float a = pow(1.0 - vT, 2.2) * vF * k; gl_FragColor = vec4(c * a, a); }`;

export function plumeMaterial(hex = '#9fd0ff', strength = 2.5) {
  return new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(hex).multiplyScalar(strength) }, k: { value: 1 } },
    vertexShader: plumeVert, fragmentShader: plumeFrag,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
}

// Cône de panache, base sur la tuyère et pointe vers l'arrière (+Z).
export function plumeGeo(r: number, len: number) {
  return cached(`p${r},${len}`, () => {
    const g = new THREE.ConeGeometry(r, len, 24, 1, true);
    g.rotateX(Math.PI / 2);         // pointe vers +Z
    g.translate(0, 0, len / 2);     // base à l'origine
    return g;
  });
}

// Halo rond (pour le soleil, les feux de position, les réacteurs vus de loin).
let haloTex: THREE.Texture | null = null;
export function halo() {
  if (haloTex) return haloTex;
  const [c, x] = canvas(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,.55)');
  g.addColorStop(0.45, 'rgba(255,255,255,.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  haloTex = new THREE.CanvasTexture(c);
  return haloTex;
}

// Atmosphère éclairée du côté du soleil seulement.
const atmoVert = `varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  vW = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * mv; }`;
const atmoFrag = `uniform vec3 c; uniform vec3 sun; uniform float k; varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main(){ float f = pow(1.0 - max(dot(vN, vV), 0.0), 2.8); float l = smoothstep(-0.35, 0.55, dot(vW, sun));
  float a = f * (0.05 + l) * k; gl_FragColor = vec4(c * a * 1.6, a); }`;

export function atmosphereMaterial(hex: string, k = 1) {
  return new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(hex) }, sun: { value: SUN.clone() }, k: { value: k } },
    vertexShader: atmoVert, fragmentShader: atmoFrag,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
}
