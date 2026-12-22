'use client';
import { useEffect } from 'react';
import { useStore } from '../store';
import { abandon, clock, close, delta, els, replay, useCourse } from './course-etat';
import css from './Course.module.css';

// Interface de la course d'anneaux : chronomètre, porte en cours, écart avec le record, résultat.
export default function CourseHud() {
  const { phase, total, done, sens, gap, time, best, record, message } = useCourse();
  const paused = useStore(s => !!s.open || s.map);

  // Échap abandonne. Écoute en capture : on lit l'état avant que la touche ne ferme une fiche ou la carte.
  useEffect(() => {
    if (phase === 'libre') return;
    const key = (e: KeyboardEvent) => {
      const s = useStore.getState();
      if (e.key !== 'Escape' || s.open || s.map || document.activeElement?.matches('input,textarea,select,[contenteditable]')) return;
      if (phase === 'course') abandon('Course abandonnée.'); else close();
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [phase]);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => useCourse.setState({ message: null }), 5000);
    return () => clearTimeout(t);
  }, [message]);

  return (
    <>
      <div className={css.top}>
        {phase === 'course' && (
          <div className={`${css.bar} pop`} data-hud>
            <b className={css.time} ref={el => { els.time = el; }}>0:00,00</b>
            <span className={css.info}>
              <span>{paused ? 'En pause' : `Porte ${done + 1}/${total}`}</span>
              {gap !== null
                ? <span className={gap < 0 ? css.ahead : css.behind}>{delta(gap)}</span>
                : <span className={css.dim}>{best === null ? 'Premier essai' : `Record ${clock(best)}`}</span>}
            </span>
            <button type="button" className="btn btn-sm" onClick={() => abandon('Course abandonnée.')}>Abandonner<kbd>Échap</kbd></button>
          </div>
        )}
        {phase === 'attente' && (
          <div className={`${css.bar} pop`} data-hud>
            <span className={css.hint}>Franchissez la porte de départ, dans le sens de votre choix.</span>
            <button type="button" className="btn btn-sm" onClick={close}>Annuler</button>
          </div>
        )}
        {phase === 'fin' && (
          <div className={`${css.end} pop`} data-hud>
            <div role="status">
              <p className={css.dim}>{record ? (best === null ? 'Course terminée' : 'Nouveau record') : 'Course terminée'}{sens === 'retour' && ', en sens inverse'}</p>
              <p className={css.final}>{clock(time)}</p>
              <p className={css.dim}>
                {best === null ? 'Premier temps enregistré : à vous de le battre.' : <>
                  {record ? 'Ancien record' : 'Record'} {clock(best)}
                  {gap !== null && <span className={gap < 0 ? css.ahead : css.behind}>{delta(gap)}</span>}
                </>}
              </p>
            </div>
            <div className={css.actions}>
              <button type="button" className="btn btn-primary" onClick={replay}>Rejouer</button>
              <button type="button" className="btn" onClick={close}>Fermer</button>
            </div>
          </div>
        )}
        {message && <p className={`${css.message} pop`} role="status" data-hud>{message}</p>}
      </div>

      {(phase === 'course' || phase === 'attente') && (
        <div className={css.arrow} ref={el => { els.arrow = el; }} aria-hidden="true" hidden={paused}>
          <svg width="34" height="34" viewBox="0 0 34 34"><path d="M17 4 29 28 17 22 5 28Z" /></svg>
          <span ref={el => { els.dist = el; }} />
        </div>
      )}
    </>
  );
}
