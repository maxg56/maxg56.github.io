'use client';
import { lazy, Suspense, useEffect } from 'react';
import { useStore } from '../store';
import { Icon } from '../ui';
import { BOUCLIER, huntEls, quit, start, useHunt } from './AsteroidesEtat';
import css from './Asteroides.module.css';

// La partie 3D est chargée avec l'univers, pas avec la page.
const Scene = lazy(() => import('./AsteroidesScene'));
export const AsteroidesScene = ({ projects }: React.ComponentProps<typeof Scene>) =>
  <Suspense fallback={null}><Scene projects={projects} /></Suspense>;

const NOTES = {
  vise: 'Les rochers orange vous visent : esquivez ou tirez', choc: 'Choc : série perdue',
  vide: 'Bouclier presque vide', loin: 'Revenez vers la ceinture',
};
const fr = (n: number) => n.toLocaleString('fr-FR');

export function AsteroidesHud() {
  const { phase, time, score, mult, best, record, note, shield, panne } = useHunt();
  const hidden = useStore(s => !!s.open || s.map);

  // Échap abandonne ou ferme le résultat, R rejoue. Échap laisse d'abord fermer une fiche, la carte ou le pilote automatique.
  // En phase de capture : on lit l'état avant que le raccourci général ne le change.
  useEffect(() => {
    if (phase === 'idle') return;
    const down = (e: KeyboardEvent) => {
      const s = useStore.getState();
      if (e.repeat || s.open || s.map || e.ctrlKey || e.metaKey || e.altKey || document.activeElement?.matches('input,textarea,select,[contenteditable]')) return;
      if (e.key === 'Escape' && !s.target) quit();
      else if (phase === 'end' && e.key.toLowerCase() === 'r') { e.preventDefault(); start(); }
    };
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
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
            <div>
              <dt>Bouclier</dt>
              <dd key={shield} className={`${css.pips} ${note === 'choc' || note === 'vide' ? css.jolt : ''}`} role="img" aria-label={`Bouclier : ${shield} sur ${BOUCLIER}`}>
                {Array.from({ length: BOUCLIER }, (_, i) => <i key={i} className={i < shield ? (shield < 3 ? css.low : css.ok) : undefined} />)}
              </dd>
            </div>
            <div className={css.best}><dt>Record</dt><dd>{fr(Math.max(best, score))}</dd></div>
          </dl>
          <button type="button" className="btn btn-icon" aria-label="Abandonner la partie" title="Abandonner (Échap)" onClick={quit}><Icon name="x" /></button>
        </div>
      )}
      {phase === 'end' && (
        <div className={`${css.hud} ${css.end} pop`} data-hud>
          <div role="status">
            <span className={css.k}>{panne ? 'Vaisseau en panne' : 'Chasse terminée'}</span>
            <p className={css.total}>{fr(score)} <small>points</small></p>
            <span className={css.k}>{record ? 'Nouveau record' : `Record : ${fr(best)}`}</span>
          </div>
          <div className={css.row}>
            <button type="button" className="btn btn-primary" onClick={start}>Rejouer<kbd>R</kbd></button>
            <button type="button" className="btn" onClick={quit}>Fermer<kbd>Échap</kbd></button>
          </div>
        </div>
      )}
      <p className={css.note} role="status">
        {phase === 'play' && note && <span className="pop" data-hud>{NOTES[note]}</span>}
      </p>
      <div className={css.marks} hidden={phase !== 'play'} aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => <i key={i} ref={el => { huntEls.marks[i] = el; }} />)}
      </div>
      <div className={css.pops} aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => <span key={i} ref={el => { huntEls.pops[i] = el; }} />)}
      </div>
    </div>
  );
}
