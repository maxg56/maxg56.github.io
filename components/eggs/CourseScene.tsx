'use client';
import * as THREE from 'three';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Project } from '@/lib/types';
import { useStore } from '../store';
import { bodyPos, reach } from '../universe/Bodies';
import { anim } from '../universe/kit';
import { flight } from '../universe/Ship';
import { burst } from '../universe/Shots';
import { abandon, clock, close, els, load, save, splits, useCourse } from './course-etat';
import { circuit, RADIUS, through } from './course-trace';
import { commencer, libre } from './partie';
import { discover } from './secrets';

const STUDS = 10;                    // plots qui tournent autour de chaque porte
const RING = RADIUS + 0.6;
const FLASH = 0.7;                   // durée de l'impulsion au passage, en secondes
// Matières additives : le noir est invisible, une porte éteinte n'a donc pas besoin d'être retirée.
const NEXT = new THREE.Color('#ffb84d').multiplyScalar(2.6), AFTER = new THREE.Color('#5c86b8').multiplyScalar(0.75);
const HOME = new THREE.Color('#9cc6ff'), OFF = new THREE.Color(0, 0, 0);
const additive = () => new THREE.MeshBasicMaterial({
  color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide,
});

const dummy = new THREE.Object3D(), col = new THREE.Color(), v = new THREE.Vector3();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export default function CourseScene({ projects }: { projects: Project[] }) {
  const gates = useMemo(() => {
    const bodies = projects.map(p => ({ v: bodyPos(p), R: reach(p) }));
    return circuit(bodies.map(b => ({ x: b.v.x, z: b.v.z, R: b.R }))).map(g => {
      // Même règle d'altitude que le vaisseau : celle du corps le plus proche, atténuée par la distance.
      let y = 0, near = Infinity;
      for (const b of bodies) {
        const d = Math.hypot(b.v.x - g.x, b.v.z - g.z);
        if (d < near) { near = d; y = b.v.y * Math.max(0, 1 - d / 90); }
      }
      return { ...g, pos: new THREE.Vector3(g.x, y, g.z), yaw: Math.atan2(g.nx, g.nz), color: new THREE.Color(0, 0, 0) };
    });
  }, [projects]);
  const n = gates.length;
  const rings = useRef<THREE.InstancedMesh>(null), studs = useRef<THREE.InstancedMesh>(null);
  const veil = useRef<THREE.Mesh>(null), wave = useRef<THREE.Mesh>(null);
  const mats = useMemo(() => ({ ring: additive(), stud: additive(), veil: additive(), wave: additive() }), []);
  const run = useRef({ t: 0, times: [] as number[], flash: 0, prev: { x: flight.pos.x, z: flight.pos.z } });

  useEffect(() => {
    load(gates.map(g => `${Math.round(g.x)},${Math.round(g.z)}`).join(' '), n);
    useCourse.setState({ total: n });
    return () => { close(); };
  }, [gates, n]);
  useEffect(() => () => { Object.values(mats).forEach(m => m.dispose()); }, [mats]);

  useFrame(({ clock: time, camera }, raw) => {
    const dt = Math.min(raw, 0.05), r = run.current, ui = useStore.getState(), paused = !!ui.open || ui.map;
    let c = useCourse.getState();
    // Porte numéro k du parcours : la boucle se court dans les deux sens.
    const at = (k: number) => gates[(c.sens === 'aller' ? k : n - (k % n)) % n];

    if (c.phase === 'course' && ui.target) {
      abandon('Course abandonnée : le pilote automatique a pris les commandes.');
      c = useCourse.getState();
    }
    if (!paused) {
      const here = flight.pos, racing = c.phase === 'course';
      if (racing) r.t += dt;
      // Pendant une pause, « prev » ne bouge pas : une porte franchie sur l'élan compte à la reprise.
      if (racing || ((c.phase === 'libre' || c.phase === 'attente') && !ui.target && libre('course'))) {
        const g = racing ? at(c.done + 1) : gates[0], f = through(g, r.prev, here);
        if (f >= 0) {
          const late = dt * (1 - f); // temps écoulé depuis le passage exact
          burst(g.pos, racing ? '#ffb84d' : '#9cc6ff', 26, 24);
          r.flash = FLASH;
          wave.current?.position.copy(g.pos); wave.current?.rotation.set(0, g.yaw, 0);
          if (!racing) {
            const sens = (here.x - r.prev.x) * g.nx + (here.z - r.prev.z) * g.nz > 0 ? 'aller' : 'retour';
            commencer('course');
            r.t = late; r.times = [];
            useCourse.setState({ phase: 'course', done: 0, sens, gap: null, message: null, best: splits(sens)?.[n - 1] ?? null });
            discover('course');
          } else {
            const t = r.t - late, best = splits(c.sens), done = c.done + 1;
            r.times.push(t);
            const gap = best ? t - best[done - 1] : null;
            if (done < n) useCourse.setState({ done, gap });
            else {
              const record = !best || t < best[n - 1];
              if (record) save(c.sens, r.times);
              useCourse.setState({ phase: 'fin', done, gap, time: t, record });
            }
          }
          c = useCourse.getState();
        }
      }
      r.prev.x = here.x; r.prev.z = here.z;
    }

    // --- Portes ---
    const a = rings.current, b = studs.current, T = time.elapsedTime * anim;
    if (!a || !b) return;
    const racing = c.phase === 'course';
    const next = racing ? at(c.done + 1) : c.phase === 'attente' ? gates[0] : null;
    const after = racing && c.done + 2 <= n ? at(c.done + 2) : null;
    const beat = 0.5 + 0.5 * Math.sin(T * 1.6);
    // Hors course, une fois les portes éteintes, seule celle de départ est calculée et dessinée
    const lit = racing || gates.some((g, i) => i > 0 && g.color.r + g.color.g + g.color.b > 0.004) ? n : 1;
    a.count = lit; b.count = lit * STUDS;
    for (let i = 0; i < lit; i++) {
      const g = gates[i], home = !racing && i === 0;
      if (g === next) col.copy(NEXT).multiplyScalar(0.85 + beat * 0.3);
      else if (g === after) col.copy(AFTER);
      else if (home) col.copy(HOME).multiplyScalar(0.16 + beat * 0.2);
      else col.copy(OFF);
      // Moins vive quand la caméra la traverse, pour ne pas éblouir
      col.multiplyScalar(Math.min(1, Math.max(0.2, camera.position.distanceTo(g.pos) / 45)));
      g.color.lerp(col, 1 - Math.exp(-7 * dt));
      a.setColorAt(i, g.color);
      dummy.position.copy(g.pos); dummy.rotation.set(0, g.yaw, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
      a.setMatrixAt(i, dummy.matrix);
      col.copy(g.color).multiplyScalar(1.5);
      const spin = T * (g === next ? 0.7 : 0.18);
      for (let k = 0; k < STUDS; k++) {
        const w = spin + (k / STUDS) * Math.PI * 2;
        dummy.position.set(Math.cos(w) * (RING + 1.5), Math.sin(w) * (RING + 1.5), 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, g.yaw).add(g.pos);
        dummy.rotation.set(0, g.yaw, w, 'YXZ'); dummy.updateMatrix();
        b.setMatrixAt(i * STUDS + k, dummy.matrix); b.setColorAt(i * STUDS + k, col);
      }
    }
    a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true;
    if (a.instanceColor) a.instanceColor.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
    // Voile très léger dans la porte à viser
    if (veil.current) {
      veil.current.visible = !!next;
      if (next) {
        veil.current.position.copy(next.pos); veil.current.rotation.set(0, next.yaw, 0);
        mats.veil.color.copy(NEXT).multiplyScalar((0.022 + beat * 0.012) * Math.min(1, camera.position.distanceTo(next.pos) / 60));
      }
    }
    // Impulsion au passage : un anneau qui s'élargit et s'efface
    if (wave.current) {
      r.flash = Math.max(0, r.flash - dt);
      const k = 1 - r.flash / FLASH;
      wave.current.visible = r.flash > 0;
      wave.current.scale.setScalar(1 + k * (anim < 1 ? 0.15 : 0.9));
      mats.wave.color.copy(c.phase === 'course' && c.done === 0 ? HOME : NEXT).multiplyScalar((1 - k) * (1 - k) * 0.7);
    }

    // --- Interface écrite à chaque image ---
    if (racing && els.time) els.time.textContent = clock(r.t);
    if (next && els.arrow && els.dist) {
      const dx = next.pos.x - flight.pos.x, dz = next.pos.z - flight.pos.z;
      v.copy(next.pos).project(camera);
      const hidden = v.z > 1 || Math.abs(v.x) > 0.92 || Math.abs(v.y) > 0.92;
      els.arrow.style.visibility = hidden ? 'visible' : 'hidden';
      if (hidden) {
        const w = wrap(flight.h - Math.atan2(-dx, -dz)); // cap à prendre : 0 devant, positif à droite
        const x = Math.sin(w) * Math.min(innerWidth * 0.38, 420), y = -Math.cos(w) * innerHeight * 0.2;
        els.arrow.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px)`;
        (els.arrow.firstElementChild as HTMLElement).style.transform = `rotate(${w}rad)`;
        els.dist.textContent = `${Math.round(Math.hypot(dx, dz))} km`;
      }
    }
  });

  return (
    <>
      <instancedMesh ref={rings} args={[undefined, mats.ring, n]} frustumCulled={false}><torusGeometry args={[RING, 0.28, 8, 72]} /></instancedMesh>
      <instancedMesh ref={studs} args={[undefined, mats.stud, n * STUDS]} frustumCulled={false}><boxGeometry args={[0.45, 2.2, 0.45]} /></instancedMesh>
      <mesh ref={veil} material={mats.veil} visible={false}><circleGeometry args={[RADIUS, 48]} /></mesh>
      <mesh ref={wave} material={mats.wave} visible={false}><torusGeometry args={[RING, 0.5, 8, 72]} /></mesh>
    </>
  );
}
