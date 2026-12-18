'use client';
import * as THREE from 'three';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { SUN, anim, atmosphereMaterial, canvas, halo, rand } from './kit';

// L'arrière-plan : un ciel noir et net, comme dans le cinéma de science-fiction des années 60.
// Étoiles fixes, une Voie lactée discrète, un soleil dur, une géante gazeuse au loin
// et une fine poussière qui défile pour sentir la vitesse.

const GALAXY = new THREE.Vector3(0.55, 0.62, -0.1).normalize(); // axe du plan de la Voie lactée

// Fond équirectangulaire : la bande laiteuse de la galaxie, très sombre.
export function MilkyWay() {
  const { scene } = useThree();
  useEffect(() => {
    const W = 1024, H = 512;
    const [c, x] = canvas(W, H);
    const img = x.createImageData(W, H), d = img.data;
    const n = (a: number, b: number) =>
      Math.sin(a * 3.1 + b * 1.7) * 0.5 + Math.sin(a * 7.3 - b * 5.1) * 0.25 + Math.sin(a * 17.9 + b * 13.3) * 0.12;
    for (let py = 0; py < H; py++) {
      const lat = (0.5 - (py + 0.5) / H) * Math.PI;
      for (let px = 0; px < W; px++) {
        const lon = ((px + 0.5) / W - 0.5) * Math.PI * 2;
        const dx = Math.cos(lat) * Math.cos(lon), dy = Math.sin(lat), dz = Math.cos(lat) * Math.sin(lon);
        const g = dx * GALAXY.x + dy * GALAXY.y + dz * GALAXY.z;
        const band = Math.exp(-(g * g) / 0.018) * (0.55 + 0.45 * n(lon * 2, lat * 2));
        const core = Math.exp(-(g * g) / 0.004) * Math.max(0, n(lon * 4 + 1, lat * 3) + 0.2) * 0.6;
        const dust = Math.max(0, n(lon * 6 + 3, lat * 5 - 1) - 0.25) * Math.exp(-(g * g) / 0.003) * 0.9;
        const v = Math.max(0, band * 0.6 + core - dust);
        const i = (py * W + px) * 4;
        d[i] = 3 + v * 26; d[i + 1] = 4 + v * 25; d[i + 2] = 7 + v * 30; d[i + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    scene.background = t;
    return () => { scene.background = null; t.dispose(); };
  }, [scene]);
  return null;
}

// Étoiles : des points nets, plus nombreux le long de la Voie lactée. Elles suivent la caméra (à l'infini).
const starVert = `attribute float aS; attribute vec3 aC; varying vec3 vC;
void main(){ vC = aC; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aS; gl_Position = projectionMatrix * mv; }`;
const starFrag = `varying vec3 vC;
void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vC * a * a, 1.0); }`;

export function Starfield() {
  const ref = useRef<THREE.Points>(null);
  const { geo, mat } = useMemo(() => {
    const N = 7000, r = rand(7), R = 3600, dpr = Math.min(2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
    const u = new THREE.Vector3(), v = new THREE.Vector3().crossVectors(GALAXY, new THREE.Vector3(0, 0, 1)).normalize();
    u.crossVectors(v, GALAXY);
    const p = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      if (i < N * 0.45) {
        // le long du plan galactique, avec un peu d'épaisseur
        const a = r() * Math.PI * 2, h = (r() + r() + r() - 1.5) * 0.12;
        p.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)).addScaledVector(GALAXY, h).normalize();
      } else {
        p.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
        if (p.lengthSq() > 1 || p.lengthSq() < 0.01) { i--; continue; }
        p.normalize();
      }
      pos.set([p.x * R, p.y * R, p.z * R], i * 3);
      const m = r(), bright = Math.pow(r(), 7) * 3.2 + 0.35;
      const c = m < 0.15 ? [0.75, 0.85, 1] : m < 0.27 ? [1, 0.86, 0.7] : [1, 1, 1];
      col.set(c.map(k => k * bright), i * 3);
      size[i] = (1.1 + Math.pow(r(), 5) * 3.2) * dpr;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aC', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aS', new THREE.BufferAttribute(size, 1));
    const mat = new THREE.ShaderMaterial({
      vertexShader: starVert, fragmentShader: starFrag,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false,
    });
    return { geo, mat };
  }, []);
  useFrame(({ camera }) => { ref.current?.position.copy(camera.position); });
  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={-2} />;
}

// Le soleil : un disque blanc éblouissant et son halo, toujours à l'infini dans la direction SUN.
export function Sun() {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ camera }) => { ref.current?.position.copy(camera.position).addScaledVector(SUN, 3200); });
  const map = useMemo(() => halo(), []);
  return (
    <group ref={ref}>
      <sprite scale={1500} renderOrder={-1}>
        <spriteMaterial map={map} color={new THREE.Color('#ffe2b8').multiplyScalar(0.55)} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
      <sprite scale={260} renderOrder={-1}>
        <spriteMaterial map={map} color={new THREE.Color('#fff7ea').multiplyScalar(9)} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

// Une géante gazeuse au loin, avec un anneau fin : elle donne l'échelle de la scène.
function bands() {
  const [c, x] = canvas(1024, 512);
  const r = rand(11);
  const cols = ['#d9c7a6', '#c9a77f', '#e6dccb', '#b38e6a', '#d8cbb3', '#9f8467', '#e2d5bd', '#c2a582'];
  let y = 0;
  while (y < 512) {
    const h = 6 + r() * 34;
    x.fillStyle = cols[Math.floor(r() * cols.length)];
    x.fillRect(0, y, 1024, h + 1);
    y += h;
  }
  // turbulences horizontales
  for (let k = 0; k < 400; k++) {
    const cy = r() * 512;
    x.fillStyle = `rgba(${r() < 0.5 ? '255,248,235' : '90,64,44'},${0.05 + r() * 0.08})`;
    x.beginPath(); x.ellipse(r() * 1024, cy, 20 + r() * 120, 1.5 + r() * 4, 0, 0, Math.PI * 2); x.fill();
  }
  // une tempête ovale
  x.fillStyle = 'rgba(176,104,70,.75)'; x.beginPath(); x.ellipse(640, 318, 46, 20, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(236,214,190,.55)'; x.beginPath(); x.ellipse(640, 318, 28, 10, 0, 0, Math.PI * 2); x.fill();
  x.filter = 'blur(2px)'; x.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function ringTexture() {
  const [c, x] = canvas(512, 4);
  const r = rand(5);
  for (let i = 0; i < 512; i++) {
    const t = i / 512, a = (0.15 + 0.6 * r()) * Math.sin(Math.PI * t) * (t > 0.62 && t < 0.68 ? 0.1 : 1);
    x.fillStyle = `rgba(225,210,185,${a.toFixed(3)})`;
    x.fillRect(i, 0, 1, 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const GIANT = { pos: new THREE.Vector3(-1500, -620, -2500), r: 560 };

export function GasGiant() {
  const spin = useRef<THREE.Mesh>(null);
  const { map, ring, ringGeo, atmo } = useMemo(() => {
    const ringGeo = new THREE.RingGeometry(GIANT.r * 1.35, GIANT.r * 2.1, 160, 1);
    const p = ringGeo.attributes.position, uv = ringGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const d = Math.hypot(p.getX(i), p.getY(i));
      uv.setXY(i, (d - GIANT.r * 1.35) / (GIANT.r * 0.75), 0.5);
    }
    return { map: bands(), ring: ringTexture(), ringGeo, atmo: atmosphereMaterial('#e8cfa6', 0.9) };
  }, []);
  useFrame((_, dt) => { if (spin.current) spin.current.rotation.y += dt * 0.004 * anim; });
  return (
    <group position={GIANT.pos} rotation={[0.18, 0.4, -0.22]}>
      <mesh ref={spin}>
        <sphereGeometry args={[GIANT.r, 96, 64]} />
        <meshStandardMaterial map={map} roughness={0.95} metalness={0} fog={false} />
      </mesh>
      <mesh scale={1.035} material={atmo}><sphereGeometry args={[GIANT.r, 64, 48]} /></mesh>
      <mesh geometry={ringGeo} rotation-x={-Math.PI / 2 + 0.08}>
        <meshStandardMaterial map={ring} transparent side={THREE.DoubleSide} depthWrite={false} roughness={1} metalness={0} fog={false} />
      </mesh>
      {/* une lune */}
      <mesh position={[GIANT.r * 2.6, GIANT.r * 0.35, GIANT.r * 0.4]}>
        <sphereGeometry args={[GIANT.r * 0.07, 48, 32]} />
        <meshStandardMaterial color="#9a9893" roughness={1} fog={false} />
      </mesh>
    </group>
  );
}

// Poussière spatiale : des particules autour de la caméra, recyclées à l'infini.
const dustVert = `uniform vec3 uCam; uniform float uPx; varying float vA;
void main(){ vec3 p = mod(position - uCam, 140.0) - 70.0; vec4 mv = modelViewMatrix * vec4(p + uCam, 1.0);
  float d = length(p); vA = smoothstep(70.0, 25.0, d) * smoothstep(2.0, 8.0, d);
  gl_PointSize = uPx * 40.0 / max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }`;
const dustFrag = `varying float vA;
void main(){ float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA; gl_FragColor = vec4(vec3(0.75, 0.82, 0.95) * a * 0.55, a); }`;

export function Dust() {
  const { camera } = useThree();
  const { geo, mat } = useMemo(() => {
    const N = 900, r = rand(3), pos = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) pos[i] = r() * 140;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uCam: { value: new THREE.Vector3() }, uPx: { value: Math.min(2, devicePixelRatio || 1) } },
      vertexShader: dustVert, fragmentShader: dustFrag,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    return { geo, mat };
  }, []);
  useFrame(() => { mat.uniforms.uCam.value.copy(camera.position); });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}
