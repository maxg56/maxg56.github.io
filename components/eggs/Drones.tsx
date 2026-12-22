'use client';
import { Suspense, lazy, useEffect } from 'react';
import type { Project } from '@/lib/types';
import { useStore } from '../store';
import { Icon } from '../ui';
import { SHIELD, WAVES, clock, start, stop, useCombat } from './dronesCombat';
import css from './Drones.module.css';

// La scène est chargée à part : l'interface s'affiche ainsi sans attendre la 3D.
const Scene = lazy(() => import('./DronesScene'));
export const DronesScene = ({ projects }: { projects: Project[] }) => <Suspense fallback={null}><Scene projects={projects} /></Suspense>;

// Flèches vers les drones hors champ, déplacées directement par la scène.
export const markEls: (HTMLElement | null)[] = [];

const Pips = ({ n, max, label, tone }: { n: number; max: number; label: string; tone: string }) => (
  <span className={css.pips} role="img" aria-label={`${label} : ${n} sur ${max}`}>
    {Array.from({ length: max }, (_, i) => <i key={i} className={i < n ? tone : undefined} />)}
  </span>
);

export function DronesHud() {
  const s = useCombat();
  const hidden = useStore(q => !!q.open || q.map);
  const fight = s.phase === 'combat', over = s.phase === 'victoire' || s.phase === 'panne';

  // Échap abandonne ou ferme le bilan, R rejoue. En capture : on lit l'état avant que l'interface ne ferme une fiche.
  useEffect(() => {
    if (!fight && !over) return;
    const down = (e: KeyboardEvent) => {
      const q = useStore.getState();
      if (q.open || q.map || e.ctrlKey || e.metaKey || e.altKey || document.activeElement?.matches('input,textarea,select,[contenteditable]')) return;
      if (e.key === 'Escape' && !q.target) stop(fight ? 'Combat abandonné' : '');
      else if (over && e.key.toLowerCase() === 'r') { e.preventDefault(); start(); }
    };
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
  }, [fight, over]);

  // Les étiquettes des planètes s'estompent pour laisser voir les drones
  useEffect(() => {
    const el = document.getElementById('labels');
    if (!fight || !el) return;
    el.style.opacity = '.35';
    return () => { el.style.opacity = ''; };
  }, [fight]);

  const msg = s.far ? 'Vous quittez la zone de combat' : s.msg;
  return (
    <div className={css.root} hidden={hidden}>
      {fight && (
        <div className={css.marks} aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => <i key={i} ref={el => { markEls[i] = el; }} />)}
        </div>
      )}
      {fight && (
        <div className={`pop ${css.bar}`} data-hud>
          <span><small>Vague</small><b>{s.wave}/{WAVES.length}</b></span>
          <span><small>Drones</small><Pips n={s.left} max={s.total} label="Drones restants" tone={css.foe} /></span>
          <span><small>Bouclier</small><Pips n={s.shield} max={SHIELD} label="Bouclier" tone={s.shield < 3 ? css.low : css.ok} /></span>
          <button type="button" className="btn btn-icon btn-sm" aria-label="Abandonner le combat" title="Abandonner (Échap)" onClick={() => stop('Combat abandonné')}><Icon name="x" /></button>
          {s.boss > 0 && <div className={css.boss} role="img" aria-label={`Meneur : ${s.boss * 10} %`}><i style={{ width: `${s.boss * 10}%` }} /></div>}
        </div>
      )}
      <div role="status" className={css.say}>{msg && !over && <p className="pop" data-hud>{msg}</p>}</div>
      {over && (
        <section className={`pop ${css.end}`} data-hud aria-labelledby="drones-fin">
          <h2 id="drones-fin">{s.phase === 'victoire' ? 'Zone dégagée' : 'Vaisseau en panne'}</h2>
          <p role="status">{s.phase === 'victoire'
            ? <>Les trois vagues sont repoussées en <b>{clock(s.time)}</b>.</>
            : <>Le bouclier est vide à la vague {s.wave}. Les drones repartent.</>}</p>
          {s.best !== null && <p className={css.best}>{s.record ? 'Nouveau record' : `Record : ${clock(s.best)}`}</p>}
          <div>
            <button type="button" className="btn btn-primary" onClick={start}>Rejouer<kbd>R</kbd></button>
            <button type="button" className="btn" onClick={() => stop()}>Fermer<kbd>Échap</kbd></button>
          </div>
        </section>
      )}
    </div>
  );
}
