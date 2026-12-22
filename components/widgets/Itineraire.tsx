'use client';
import { useMemo, useRef, useState } from 'react';
import type { Project } from '@/lib/types';
import { bodyPos, reach } from '../universe/Bodies';
import { route, type Pt } from '../universe/route';
import css from './Itineraire.module.css';

// Le vrai pilote automatique, vu de dessus : mêmes corps, mêmes marges et même calcul (universe/route.ts)
// que dans l'univers. On déplace l'arrivée, l'itinéraire se recalcule.
const START: Pt = { x: 0, z: 56 }, STEP = 8, EDGE = 36;
const DIR: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const length = (p: Pt[]) => p.reduce((s, q, i) => (i ? s + Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0), 0);

export default function Itineraire({ projects }: { projects: Project[] }) {
  const svg = useRef<SVGSVGElement>(null);
  const { bodies, discs, box } = useMemo(() => {
    const bodies = projects.map(p => { const v = bodyPos(p), R = reach(p); return { p, x: v.x, z: v.z, R, r: p.type === 'planete' ? p.taille : R * 0.6 }; });
    const all = [...bodies, { ...START, R: 0 }];
    const lo = (k: 'x' | 'z') => Math.min(...all.map(b => b[k] - b.R)) - EDGE, hi = (k: 'x' | 'z') => Math.max(...all.map(b => b[k] + b.R)) + EDGE;
    return { bodies, discs: bodies.map(b => ({ x: b.x, z: b.z, R: b.R + 7 })), box: { x: lo('x'), z: lo('z'), w: hi('x') - lo('x'), h: hi('z') - lo('z') } };
  }, [projects]);
  // Au départ, la destination la plus lointaine : c'est le trajet qui a le plus de corps à contourner
  const [goal, setGoal] = useState<Pt>(() => {
    const far = [...bodies].sort((a, b) => Math.hypot(b.x - START.x, b.z - START.z) - Math.hypot(a.x - START.x, a.z - START.z))[0];
    return far ? { x: far.x, z: far.z } : { x: 0, z: -60 };
  });

  // Posée sur un corps, l'arrivée devient ce corps, et l'on s'arrête devant lui comme en vol
  const hit = bodies.find(b => Math.hypot(b.x - goal.x, b.z - goal.z) < b.R + 7);
  const path = useMemo(() => [START, ...route(START, hit ?? goal, hit ? hit.R + 12 : 0.5, discs)], [goal, hit, discs]);
  const end = path[path.length - 1], turns = path.length - 2;
  const direct = Math.hypot(end.x - START.x, end.z - START.z);

  const move = (x: number, z: number) => setGoal({
    x: Math.max(box.x + 6, Math.min(box.x + box.w - 6, x)), z: Math.max(box.z + 6, Math.min(box.z + box.h - 6, z)),
  });
  const point = (e: React.PointerEvent | React.MouseEvent) => {
    const m = svg.current?.getScreenCTM(); if (!m) return;
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    move(q.x, q.y);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const d = DIR[e.key]; if (!d) return;
    e.preventDefault(); move(goal.x + d[0] * STEP, goal.z + d[1] * STEP);
  };

  return (
    <div className={css.box}>
      <svg ref={svg} className={css.map} viewBox={`${box.x} ${box.z} ${box.w} ${box.h}`} onClick={point} role="group" aria-label="Plan de l'univers vu de dessus">
        {bodies.map((b, i) => <circle key={b.p.slug} className={css.margin} cx={b.x} cy={b.z} r={discs[i].R} />)}
        {bodies.map(b => <circle key={b.p.slug} cx={b.x} cy={b.z} r={b.r} fill={b.p.couleur} opacity={b === hit ? 1 : 0.65}><title>{b.p.nom}</title></circle>)}
        <line className={css.straight} x1={START.x} y1={START.z} x2={end.x} y2={end.z} />
        <polyline className={css.path} points={path.map(p => `${p.x},${p.z}`).join(' ')} />
        {path.slice(1, -1).map((p, i) => <circle key={i} cx={p.x} cy={p.z} r={2.6} fill="#fff" />)}
        <path d="M0-8 6 6 0 3-6 6Z" transform={`translate(${START.x} ${START.z})`} fill="#fff" />
        <circle cx={end.x} cy={end.z} r={3.2} fill="#fff" />
        <g className={css.handle} tabIndex={0} role="button" aria-label="Arrivée, à déplacer avec les flèches" transform={`translate(${goal.x} ${goal.z})`}
          onKeyDown={onKey} onClick={e => e.stopPropagation()}
          onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e); }}>
          <circle r={24} fill="transparent" />
          <circle className={css.ring} r={13} />
        </g>
      </svg>
      <div className={css.legend} role="status">
        <span>Vers <b>{hit ? hit.p.nom : 'un point libre'}</b></span>
        <span><b>{Math.round(length(path))} km</b> par la route, {Math.round(direct)} en ligne droite, {turns ? `${turns} point${turns > 1 ? 's' : ''} de passage` : 'sans détour'}</span>
      </div>
    </div>
  );
}
