'use client';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Project } from '@/lib/types';
import { useStore } from '../store';
import Modal from '../Modal';
import { Icon } from '../ui';
import { PAGES } from './carnet-textes';
import { forgetAll, SECRETS, useSecrets, type Secret } from './secrets';
import css from './Carnet.module.css';

// Le carnet se déclare « ouvert » comme une fiche, avec un nom qui n'est celui d'aucun projet :
// le vol, les tirs et les raccourcis se mettent en pause, et Échap le ferme, sans rien ajouter à Portfolio.
const CARNET = '#carnet';

interface Note { id: Secret | 'tout' | 'efface'; premier?: boolean }

const Glyph = ({ children, size = 18 }: { children: ReactNode; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>
);
const BOOK = <><path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z" /><path d="M6 3v18M3 8h3M3 12h3M3 16h3M10 8h5" /></>;
const STAR = <path d="m12 3 2.6 5.9 6.4.7-4.8 4.3 1.3 6.300L12 17l-5.5 3.2 1.3-6.300L3 9.600l6.4-.7z" />;
const ERASED = <path d="M4 12h16" />;

export default function Carnet({ projects }: { projects: Project[] }) {
  const found = useSecrets(s => s.found);
  const open = useStore(s => s.open);
  const map = useStore(s => s.map);
  const set = useStore(s => s.set);
  const [queue, setQueue] = useState<Note[]>([]);
  const isOpen = open === CARNET;
  const note = open || map ? undefined : queue[0]; // les notifications attendent la fermeture des fiches

  useEffect(() => useSecrets.subscribe((s, prev) => {
    const add: Note[] = s.found.filter(id => !prev.found.includes(id))
      .map((id, i) => ({ id, premier: !prev.found.length && !i }));
    if (add.length && s.found.length === SECRETS.length) add.push({ id: 'tout' });
    if (add.length) setQueue(q => [...q, ...add]);
  }), []);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setQueue(q => q.slice(1)), note.id === 'tout' ? 7000 : 3800);
    return () => clearTimeout(t);
  }, [note]);

  // Démonté carnet ouvert : ne pas laisser le vol en pause.
  useEffect(() => () => { if (useStore.getState().open === CARNET) useStore.getState().set({ open: null }); }, []);

  const show = (e: React.MouseEvent<HTMLButtonElement>) => {
    // À la souris, le bouton rend le focus : sinon Espace rouvrirait le carnet au lieu de tirer.
    if (e.detail) e.currentTarget.blur();
    setQueue([]); // tout est dans le carnet
    set({ open: CARNET });
  };
  const forget = () => { set({ open: null }); forgetAll(); setQueue([{ id: 'efface' }]); };

  return (
    <>
      <div className={css.dock}>
        {found.length > 0 && (
          <button type="button" className={`pop ${css.open}`} data-hud onClick={show} aria-haspopup="dialog"
            aria-label={`Carnet de secrets, ${found.length}/${SECRETS.length} trouvé${found.length > 1 ? 's' : ''}`}>
            <Glyph>{BOOK}</Glyph><span key={found.length} className={css.count}>{found.length}/{SECRETS.length}</span>
          </button>
        )}
        {/* Toujours présent, même vide : un lecteur d'écran n'annonce que les changements d'une zone déjà connue. */}
        <div role="status">
          {note && <Toast key={note.id} note={note} />}
        </div>
      </div>
      {isOpen && <Book found={found} projects={projects} onClose={() => set({ open: null })} onForget={forget} />}
    </>
  );
}

function Toast({ note: { id, premier } }: { note: Note }) {
  const all = id === 'tout';
  return (
    <div className={`pop ${css.toast}`} data-hud>
      <span className={all ? `${css.icon} ${css.gold}` : css.icon}>
        <Glyph>{all ? STAR : id === 'efface' ? ERASED : PAGES[id].icone}</Glyph>
        {all && Array.from({ length: 12 }, (_, i) => <i key={i} className={css.spark} style={{ '--a': `${i * 30}deg`, '--d': `${34 + (i % 3) * 14}px` } as CSSProperties} />)}
      </span>
      <p>
        {all ? <b>Tous les secrets sont trouvés</b>
          : id === 'efface' ? <b>Découvertes effacées</b>
          : <>Secret trouvé : <b>{PAGES[id].nom}</b></>}
        {all && <small>Un mot vous attend dans le carnet.</small>}
        {premier && <small>Noté dans votre carnet.</small>}
      </p>
    </div>
  );
}

function Book({ found, projects, onClose, onForget }: {
  found: Secret[]; projects: Project[]; onClose: () => void; onForget: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const eraser = useRef<HTMLButtonElement>(null);
  const station = projects.find(p => p.type === 'station');
  const n = found.length, all = n === SECRETS.length;
  const cancel = () => { setAsking(false); requestAnimationFrame(() => eraser.current?.focus()); };

  return (
    <Modal label="Carnet de secrets" className="map" frameClass={`qf ${css.book}`} onClose={onClose}>
      <div className={`qf-head ${css.head}`}>
        <Glyph>{BOOK}</Glyph>
        <h2>Carnet de secrets</h2>
        <button type="button" className="btn btn-icon" data-close aria-label="Fermer le carnet" onClick={onClose}><Icon name="x" /></button>
      </div>

      <div className={`qf-body ${css.body}`} tabIndex={0} role="region" aria-label="Secrets">
        <div className={css.progress}>
          <span>{all ? 'Tout est trouvé' : `${n} sur ${SECRETS.length} trouvé${n > 1 ? 's' : ''}`}</span>
          <span className={css.bar} aria-hidden="true">{SECRETS.map((s, i) => <i key={s} className={i < n ? css.on : undefined} />)}</span>
        </div>

        {all && (
          <div className={css.bravo}>
            <span className={`${css.icon} ${css.gold}`}><Glyph>{STAR}</Glyph></span>
            <div>
              <b>Félicitations, vous avez tout exploré.</b>
              <p>Merci pour votre curiosité. J'aimerais beaucoup connaître votre avis sur cet univers, ou parler de vos projets.</p>
              {station && (
                <button type="button" className="btn btn-primary" onClick={() => useStore.getState().set({ open: station.slug })}>
                  Contacter Maxence<Icon name="right" size={14} />
                </button>
              )}
            </div>
          </div>
        )}

        <ul className={css.list}>
          {SECRETS.map(id => {
            const p = PAGES[id], ok = found.includes(id);
            // Plus le carnet se remplit, plus l'indice est précis.
            const level = Math.min(p.indices.length - 1, Math.floor((n * p.indices.length) / SECRETS.length));
            return (
              <li key={id} className={ok ? undefined : css.hidden}>
                <span className={css.icon}><Glyph>{ok ? p.icone : <path d="M9 9a3 3 0 1 1 4.5 2.600c-1 .6-1.5 1.2-1.5 2.400M12 17.500h.01" />}</Glyph></span>
                <div>
                  <b>{ok ? p.nom : <><span aria-hidden="true">???</span><span className={css.sr}>Secret non trouvé</span></>}</b>
                  <p>{ok ? p.phrase : p.indices[level]}</p>
                  {ok && <p className={css.replay}><span>Rejouer</span>{p.rejouer}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className={css.foot}>
        {asking ? (
          <div className={css.ask} role="group" aria-label="Effacer mes découvertes ?">
            <span>Tout effacer ? Le carnet repartira de zéro.</span>
            <button type="button" className="btn btn-sm" autoFocus onClick={cancel}>Annuler</button>
            <button type="button" className={`btn btn-sm ${css.danger}`} onClick={onForget}>Effacer</button>
          </div>
        ) : (
          <>
            <span>{all ? "Rien d'autre à trouver, promis." : 'Les indices se précisent au fil des découvertes.'}</span>
            <button type="button" ref={eraser} className={css.erase} onClick={() => setAsking(true)}>Effacer mes découvertes</button>
          </>
        )}
      </div>
    </Modal>
  );
}
