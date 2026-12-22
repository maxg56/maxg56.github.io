'use client';
import { lazy, Suspense, useEffect } from 'react';
import { useStore } from '../store';
import { Icon } from '../ui';
import { huntEls, quit, start, useHunt } from './AsteroidesEtat';
import css from './Asteroides.module.css';

// La partie 3D est chargée avec l'univers, pas avec la page.
const Scene = lazy(() => import('./AsteroidesScene'));
export const AsteroidesScene = ({ projects }: React.ComponentProps<typeof Scene>) =>
  <Suspense fallback={null}><Scene projects={projects} /></Suspense>;

const fr = (n: number) => n.toLocaleString('fr-FR');

export function AsteroidesHud() {
  const { phase, time, score, mult, best, record, note } = useHunt();
  const hidden = useStore(s => !!s.open || s.map);

  // Échap abandonne ou ferme le résultat, mais laisse d'abord fermer une fiche, la carte ou le pilote automatique.
  // En phase de capture : on lit l'état avant que le raccourci général ne le change.
  useEffect(() => {
    if (phase === 'idle') return;
    const esc = (e: KeyboardEvent) => {
      const s = useStore.getState();
      if (e.key === 'Escape' && !e.repeat && !s.open && !s.map && !s.target) quit();
    };
    addEventListener('keydown', esc, true);
    return () => removeEventListener('keydown', esc, true);
  }, [phase]);
  useEffect(() => quit, []);

  return (
    <div hidden={hidden}>
      {phase === 'play' && (
        <div className={`${css.hud} pop`} data-hud>
          <dl className={css.stats}>
            <div className={time <= 10 ? css.last : undefined}><dt>Temps</dt><dd>{time} s</dd></div>
            <div className={css.score}><dt>Score</dt><dd>{fr(score)}</dd></div>
            <div className={mult > 1 ? css.hot : undefined}>
              <dt>Série</dt><dd key={mult}>×{mult}</dd>
              <i className={css.bar} aria-hidden="true"><b ref={el => { huntEls.bar = el; }} /></i>
            </div>
            <div><dt>Record</dt><dd>{fr(Math.max(best, score))}</dd></div>
          </dl>
          <button type="button" className="btn btn-icon" aria-label="Abandonner la partie" title="Abandonner (Échap)" onClick={quit}><Icon name="x" /></button>
        </div>
      )}
      {phase === 'end' && (
        <div className={`${css.hud} ${css.end} pop`} data-hud>
          <div role="status">
            <span className={css.k}>{record ? 'Nouveau record' : 'Chasse terminée'}</span>
            <p className={css.total}>{fr(score)} <small>points</small></p>
            {!record && <span className={css.k}>Record : {fr(best)}</span>}
          </div>
          <div className={css.row}>
            <button type="button" className="btn btn-primary" onClick={start}>Rejouer</button>
            <button type="button" className="btn" onClick={quit}>Fermer<kbd>Échap</kbd></button>
          </div>
        </div>
      )}
      <p className={css.note} role="status">
        {phase === 'play' && note && <span className="pop">{note === 'choc' ? 'Choc : série perdue' : 'Revenez vers la ceinture'}</span>}
      </p>
      <div className={css.pops} aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => <span key={i} ref={el => { huntEls.pops[i] = el; }} />)}
      </div>
    </div>
  );
}
