'use client';
import * as THREE from 'three';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { create } from 'zustand';
import type { Project } from '@/lib/types';
import { keys, useStore } from '../store';
import { bodyPos } from '../universe/Bodies';
import { flight } from '../universe/Ship';
import { useTarget } from '../universe/Shots';
import { SUN, anim } from '../universe/kit';
import { discover, useSecrets } from './secrets';
import { slabFrag, slabVert, tripFrag, tripVert, veilFrag, veilVert } from './monolithe.glsl';
import css from './Monolithe.module.css';

// Le monolithe : une dalle noire au bord de la zone de vol, sans aucune indication.
// La toucher, ou s'arrêter devant, ouvre une courte traversée.
const HALF = new THREE.Vector3(8, 18, 2);          // 1 : 4 : 9, soit 4 × 16 × 36
const Y = 3, MARGIN = 5;                           // MARGIN : encombrement du vaisseau
const FEEL = 150, REARM = 90, STOP = 48;           // distances : ambiance, réarmement, arrêt devant
const calmOnly = anim < 1;                         // mouvement réduit : pas de couloir, plus court

// Repères de la traversée, en secondes
const T = calmOnly
  ? { light: 0.9, calm: [0.9, 2.4], say: 2.4, hush: 6.6, close: [6.2, 7.4], end: 8.8 }
  : { light: 1.5, calm: [9, 11], say: 11, hush: 15, close: [14, 15.5], end: 17 };
const SKIP_OUT = 0.4, SKIP_IN = 0.9;

const useTrip = create<{ on: boolean; said: boolean }>(() => ({ on: false, said: false }));
let skipAsked = false;
const skip = () => { skipAsked = true; };

const smooth = THREE.MathUtils.smoothstep;
const headingTo = (x: number, z: number, to: { x: number; z: number }) => Math.atan2(-(to.x - x), -(to.z - z));
const tag: { el: HTMLElement | null } = { el: null }; // étiquette, placée à chaque image comme celles des planètes
const listener = (projects: Project[]) => projects.find(p => p.decor === 'ondes');

// Sur le bord atteignable (même limite que le pilotage), au plus près de l'axe du soleil : en arrivant des
// planètes, il se découpe à contre-jour. On s'écarte de cet axe si un corps est trop proche.
function place(projects: Project[]) {
  const all = projects.map(bodyPos), c = new THREE.Vector3();
  all.forEach(v => c.add(v));
  c.divideScalar(all.length || 1);
  const ring = Math.max(0, ...all.map(v => v.distanceTo(c))) + 70 - 26, a0 = Math.atan2(SUN.x, SUN.z);
  let best = new THREE.Vector3(), room = -1;
  for (let i = 0; i <= 36 && room < 85; i++) {
    for (const s of [1, -1]) {
      const a = a0 + s * i * (Math.PI / 36), v = new THREE.Vector3(c.x + Math.sin(a) * ring, Y, c.z + Math.cos(a) * ring);
      const d = Math.min(...all.map(b => Math.hypot(b.x - v.x, b.z - v.z)));
      if (d > room) { room = d; best = v; }
    }
  }
  return { pos: best, rot: Math.atan2(c.x - best.x, c.z - best.z), center: c };
}

// Couleurs du couloir : celles des planètes, ravivées.
function palette(projects: Project[]) {
  const src = projects.filter(p => p.type === 'planete').map(p => p.couleur), hsl = { h: 0, s: 0, l: 0 };
  return Array.from({ length: 8 }, (_, i) => {
    const c = new THREE.Color(src.length ? src[i % src.length] : '#8d63d6');
    c.getHSL(hsl);
    return c.setHSL(hsl.h, Math.min(1, hsl.s * 1.25 + 0.15), 0.5);
  });
}

export default function Monolithe({ projects, secret }: { projects: Project[]; secret?: Project }) {
  const { camera, scene, size, gl } = useThree();
  const spot = useMemo(() => place(projects), [projects]);
  const slab = useRef<THREE.Mesh>(null), veil = useRef<THREE.Mesh>(null), film = useRef<THREE.Mesh>(null);
  const S = useRef({ k: 0, armed: true, still: 0, t: -1, go: 0, cut: -1, moved: false, suns: null as { l: THREE.Light; i: number }[] | null });

  const mats = useMemo(() => ({
    slab: new THREE.ShaderMaterial({
      vertexShader: slabVert, fragmentShader: slabFrag,
      uniforms: { uHalf: { value: HALF }, uGlint: { value: -1 }, uK: { value: 0 } },
    }),
    veil: new THREE.ShaderMaterial({
      vertexShader: veilVert, fragmentShader: veilFrag, side: THREE.BackSide, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uDir: { value: new THREE.Vector3(0, 0, 1) }, uK: { value: 0 }, uTime: { value: 0 } },
    }),
    film: new THREE.ShaderMaterial({
      vertexShader: tripVert, fragmentShader: tripFrag, transparent: true, depthTest: false, depthWrite: false,
      uniforms: {
        uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uGo: { value: 0 }, uRoll: { value: 0 }, uLight: { value: 0 },
        uCalm: { value: 0 }, uGrow: { value: 1 }, uFar: { value: 74 }, uBlack: { value: 0 }, uAlpha: { value: 1 }, uDoor: { value: new THREE.Vector4() },
        uCol: { value: palette(projects) },
      },
    }),
  }), [projects]);
  const tools = useMemo(() => ({
    v: new THREE.Vector3(), w: new THREE.Vector3(), ray: new THREE.Ray(), hit: new THREE.Vector3(),
    box: new THREE.Box3(HALF.clone().negate(), HALF.clone()), door: new THREE.Vector4(), size: new THREE.Vector2(),
  }), []);
  const cos = Math.cos(spot.rot), sin = Math.sin(spot.rot);

  useEffect(() => () => {
    Object.values(mats).forEach(m => m.dispose());
  }, [mats]);
  useEffect(() => {
    const s = S.current;
    film.current?.layers.set(1);
    return () => {
      flight.held = false; flight.drag = 0; skipAsked = false;
      camera.layers.set(0);
      s.suns?.forEach(({ l, i }) => { l.intensity = i; });
      s.suns = null; s.t = -1;
      useTrip.setState({ on: false, said: false });
    };
  }, [camera]);

  // Les tirs disparaissent dans la dalle : ni étincelle, ni trace.
  useTarget(shot => {
    const m = slab.current; if (!m) return false;
    const { ray, v, w, box, hit } = tools;
    m.worldToLocal(v.copy(shot.prev)); m.worldToLocal(w.copy(shot.pos));
    if (box.containsPoint(w)) return true;
    const len = v.distanceTo(w);
    ray.set(v, w.sub(v).normalize());
    const p = ray.intersectBox(box, hit);
    return !!p && p.distanceTo(v) <= len;
  });

  function begin() {
    const s = S.current, { v, w, door } = tools;
    s.t = 0; s.go = 0; s.cut = -1; s.moved = false; s.armed = false; skipAsked = false;
    // La porte s'ouvre depuis la silhouette du monolithe à l'écran, ou du centre s'il n'est pas dans le champ
    v.copy(spot.pos).project(camera);
    w.copy(spot.pos).setY(Y + HALF.y).project(camera);
    if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) door.set(v.x, v.y, 0, Math.max(0.05, Math.min(1, w.y - v.y)));
    else door.set(0, 0, 0, 0.02);
    flight.held = true;
    useStore.getState().set({ target: null });
    discover('monolithe');
    useTrip.setState({ on: true, said: false });
  }

  function finish() {
    const s = S.current;
    s.t = -1;
    flight.held = false;
    camera.layers.set(0);
    if (film.current) film.current.visible = false;
    useTrip.setState({ on: false, said: false });
  }

  // Une fois l'écran noir, le vaisseau est posé à côté du monolithe, tourné vers les planètes.
  function leave() {
    const side = HALF.x + MARGIN + 3.5, ahead = 5;
    const x = spot.pos.x + cos * side + sin * ahead, z = spot.pos.z - sin * side + cos * ahead;
    const to = listener(projects);
    flight.warp = { x, z, h: headingTo(x, z, to ? bodyPos(to) : spot.center), v: 0, cut: true };
    S.current.moved = true;
  }

  function travel(raw: number) {
    const s = S.current, u = mats.film.uniforms, dt = Math.min(raw, 0.1);
    s.t += dt;
    const t = s.t;
    keys.up = keys.down = keys.left = keys.right = keys.fire = false;
    if (skipAsked && s.cut < 0 && t < T.close[1]) s.cut = t;

    // Ouverture : la silhouette grandit jusqu'à couvrir l'écran
    const asp = size.width / size.height, open = smooth(t, 0, T.light), d = tools.door;
    const hh = d.w * Math.pow(14 / d.w, open * open), cx = d.x * (1 - open), cy = d.y * (1 - open);
    (u.uDoor.value as THREE.Vector4).set(cx, cy, calmOnly ? 99 : hh * (4 / 9), calmOnly ? 99 : hh);
    const covered = calmOnly ? t >= T.light : hh * (4 / 9) > asp + Math.abs(cx) * asp && hh > 1 + Math.abs(cy);

    // Vitesse du couloir : elle monte, tient, puis s'éteint avant le calme
    if (!calmOnly) s.go += 15 * smooth(t, T.light - 0.4, 5) * (1 - 0.8 * smooth(t, T.calm[0] - 0.6, T.calm[1])) * dt;
    gl.getDrawingBufferSize(u.uRes.value as THREE.Vector2);
    u.uTime.value = calmOnly ? t * 0.25 : t;
    u.uGo.value = s.go;
    // Le couloir commence couché et se redresse ; sa silhouette grandit de 0,076 à 0,32 (demi-hauteur, voir calm)
    u.uRoll.value = (1 - smooth(t, 2.5, 8.6)) * Math.PI * 0.5;
    u.uFar.value = 74 * Math.pow(17.58 / 74, smooth(t, 7, 10));
    u.uLight.value = smooth(t, T.light, T.light + 2.4);
    u.uCalm.value = calmOnly ? 1 : smooth(t, T.calm[0], T.calm[1]); // sans couloir, le noir suffit comme passage
    const shut = smooth(t, T.close[0], T.close[1]);
    u.uGrow.value = calmOnly ? 1 : Math.pow(26, shut * shut);
    let black = calmOnly ? Math.max(shut, 1 - smooth(t, T.calm[0], T.calm[1])) : smooth(t, T.close[1] - 0.25, T.close[1]);
    let alpha = calmOnly ? smooth(t, 0, T.light) : 1;
    let back = T.close[1] + 0.1, end = T.end, hidden = covered;
    if (s.cut >= 0) {
      // Passage demandé : fondu au noir, puis retour
      back = s.cut + SKIP_OUT + 0.05; end = back + SKIP_IN;
      const f = smooth(t, s.cut, s.cut + SKIP_OUT);
      black = Math.max(black, f); alpha = Math.max(alpha, f);
      if (f >= 1) { (u.uDoor.value as THREE.Vector4).set(0, 0, 99, 99); hidden = true; }
    }
    if (t >= back) {
      black = 1; hidden = false;
      if (!s.moved) {
        leave();
        // De l'autre côté : la fiche secrète s'ouvre sur le noir, et l'univers revient derrière elle.
        // L'interface est rendue d'abord, pour que la fiche prenne ensuite le focus.
        if (secret) { useTrip.setState({ on: false, said: false }); useStore.getState().set({ open: secret.slug }); }
      }
      alpha = 1 - smooth(t, back + 0.1, end);
      (u.uDoor.value as THREE.Vector4).set(0, 0, 99, 99);
    }
    u.uBlack.value = black; u.uAlpha.value = alpha;
    // Écran couvert : seule la traversée est dessinée, pour soulager la carte graphique
    if (hidden) camera.layers.set(1); else { camera.layers.set(0); camera.layers.enable(1); }
    if (film.current) film.current.visible = true;

    const said = s.cut < 0 && t > T.say && t < T.hush;
    if (said !== useTrip.getState().said) useTrip.setState({ said });
    if (t >= end) finish();
  }

  function label() {
    const el = tag.el; if (!el) return;
    const v = tools.v.copy(spot.pos).setY(Y + HALF.y + 2).project(camera);
    const x = (v.x + 1) / 2 * size.width, y = (1 - v.y) / 2 * size.height, w = el.offsetWidth / 2 + 6, h = el.offsetHeight + 6;
    let vis = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15;
    if (vis) for (const o of document.querySelectorAll('[data-hud]')) {
      const r = o.getBoundingClientRect();
      if (o !== el && x - w < r.right && x + w > r.left && y - h < r.bottom && y + 6 > r.top) { vis = false; break; }
    }
    el.style.visibility = vis ? 'visible' : 'hidden';
    el.style.transform = vis ? `translate(${x}px,${y}px) translate(-50%,-100%)` : 'translate(-200vw,0)';
  }

  useFrame(({ clock }, raw) => {
    const s = S.current, st = useStore.getState(), dt = Math.min(raw, 0.05), time = clock.elapsedTime;
    const dx = flight.pos.x - spot.pos.x, dz = flight.pos.z - spot.pos.z, dist = Math.hypot(dx, dz);

    // Ambiance : tout s'assourdit à mesure qu'on approche
    s.k += (1 - smooth(dist, 38, FEEL) - s.k) * Math.min(1, dt * 1.6);
    const k = s.k;
    flight.drag = k > 0.002 ? k * 0.55 : 0;
    s.suns ??= scene.children.filter((o): o is THREE.Light => (o as THREE.Light).isLight).map(l => ({ l, i: l.intensity }));
    for (const { l, i } of s.suns) l.intensity = i * (1 - 0.5 * k);
    mats.slab.uniforms.uK.value = k;
    // Un reflet lent remonte une arête toutes les 13 secondes : le seul indice
    mats.slab.uniforms.uGlint.value = -0.4 + (time % 13) / 13 * 9 * (anim < 1 ? 0.6 : 1);
    if (veil.current) {
      veil.current.visible = k > 0.004;
      veil.current.position.copy(camera.position);
      const u = mats.veil.uniforms;
      u.uK.value = k; u.uTime.value = time * anim;
      (u.uDir.value as THREE.Vector3).copy(spot.pos).sub(camera.position);
    }

    label();
    if (s.t >= 0) { travel(raw); return; }
    if (st.open || st.map) return;
    if (!s.armed && dist > REARM) s.armed = true;

    // Repère de la dalle : X en largeur, Z en épaisseur
    const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    const ox = HALF.x + MARGIN - Math.abs(lx), oz = HALF.z + MARGIN - Math.abs(lz);
    const touch = ox > 0 && oz > 0;
    const facing = -(dx * -Math.sin(flight.h) + dz * -Math.cos(flight.h)) / (dist || 1);
    s.still = dist < STOP && Math.abs(flight.v) < 2.5 && facing > 0.6 ? s.still + dt : 0;
    if (s.armed && !st.target && (touch || s.still > 1)) { begin(); return; }
    // Sinon il est solide : on glisse le long de la face la plus proche
    if (touch) {
      const nx = ox < oz ? (Math.sign(lx) || 1) * (HALF.x + MARGIN) : lx, nz = ox < oz ? lz : (Math.sign(lz) || 1) * (HALF.z + MARGIN);
      flight.warp = { x: spot.pos.x + nx * cos + nz * sin, z: spot.pos.z - nx * sin + nz * cos, h: flight.h, v: flight.v * 0.6, cut: false };
    }
  });

  return (
    <>
      <mesh ref={slab} name="monolithe" position={spot.pos} rotation-y={spot.rot} material={mats.slab}>
        <boxGeometry args={[HALF.x * 2, HALF.y * 2, HALF.z * 2]} />
      </mesh>
      {/* Après les étoiles, avant le soleil */}
      <mesh ref={veil} material={mats.veil} visible={false} frustumCulled={false} renderOrder={-1.5}><sphereGeometry args={[3700, 48, 24]} /></mesh>
      <mesh ref={film} material={mats.film} visible={false} frustumCulled={false} renderOrder={999}><planeGeometry args={[2, 2]} /></mesh>
    </>
  );
}

export function MonolitheHud({ projects, secret }: { projects: Project[]; secret?: Project }) {
  const on = useTrip(s => s.on), found = useSecrets(s => s.found.includes('monolithe'));
  if (on) return <Trip projects={projects} secret={secret} />;
  // Une fois trouvé, le monolithe porte le nom de ce qu'il cache
  return secret && found ? (
    <div className={css.tags} aria-hidden="true">
      <button type="button" tabIndex={-1} className="label" data-hud style={{ '--c': secret.couleur, visibility: 'hidden' } as React.CSSProperties}
        ref={el => { tag.el = el; }} onClick={() => useStore.getState().set({ open: secret.slug, target: null })}>
        <i aria-hidden="true" /><span>{secret.nom}<small>Projet secret</small></span>
      </button>
    </div>
  ) : null;
}

function Trip({ projects, secret }: { projects: Project[]; secret?: Project }) {
  const said = useTrip(s => s.said);
  const box = useRef<HTMLDivElement>(null);
  const to = listener(projects);
  const text = secret ? ["Vous êtes passé de l'autre côté.", `Projet secret découvert : ${secret.nom}.`]
    : ['Même le silence contient un signal.', to && `${to.nom} l'écoute, droit devant.`];

  useEffect(() => {
    const el = box.current; if (!el) return;
    const back = document.activeElement as HTMLElement | null;
    // Relâche les boutons tactiles encore enfoncés
    document.querySelectorAll('.pad .on').forEach(b => b.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true })));
    // Toute l'interface voisine s'efface et devient inerte ; la scène 3D reste
    const others = [...(el.parentElement?.children ?? [])].filter((o): o is HTMLElement =>
      o instanceof HTMLElement && o !== el && !o.inert && !o.matches('script,style') && !o.querySelector('canvas'));
    others.forEach(o => { o.inert = true; o.classList.add(css.fade, css.gone); });
    el.focus({ preventScroll: true });
    const born = performance.now();
    const click = () => { if (performance.now() - born > 500) skip(); }; // pas sur le geste qui vient de déclencher
    // Capture : le pilotage et les raccourcis n'entendent rien pendant la traversée
    const down = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === 'Escape') { e.preventDefault(); skip(); return; }
      if (e.key === 'Tab') { e.preventDefault(); el.querySelector('button')?.focus(); return; } // seul élément à atteindre
      if (e.key === ' ' && !(document.activeElement instanceof HTMLButtonElement)) e.preventDefault();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') e.preventDefault();
    };
    el.addEventListener('click', click);
    addEventListener('keydown', down, true);
    return () => {
      el.removeEventListener('click', click);
      removeEventListener('keydown', down, true);
      others.forEach(o => { o.inert = false; o.classList.remove(css.gone); });
      setTimeout(() => others.forEach(o => { if (!o.inert) o.classList.remove(css.fade); }), 950);
      if (back?.isConnected && back !== document.body) back.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div ref={box} className={css.trip} role="dialog" aria-modal="true" aria-label="Traversée du monolithe" tabIndex={-1}>
      <div className={said ? `${css.phrase} ${css.on}` : css.phrase} role="status">
        {/* Le texte reste en place pendant qu'il s'efface */}
        <Phrase show={said} text={text} />
      </div>
      <button type="button" className={css.skip}>Passer<kbd>Échap</kbd></button>
    </div>
  );
}

function Phrase({ show, text }: { show: boolean; text: (string | undefined)[] }) {
  const seen = useRef(false);
  if (show) seen.current = true;
  if (!seen.current) return null;
  return text.map(t => t && <p key={t}>{t}</p>);
}
