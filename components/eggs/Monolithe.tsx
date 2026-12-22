'use client';
import { lazy, Suspense, useEffect, useRef } from 'react';
import type { Project } from '@/lib/types';
import { useStore } from '../store';
import { listener, skip, tag, useTrip } from './monolithe-etat';
import { useSecrets } from './secrets';
import css from './Monolithe.module.css';

// La partie 3D est chargée avec l'univers, pas avec la page.
const Scene = lazy(() => import('./MonolitheScene'));
export const MonolitheScene = (p: { projects: Project[]; secret?: Project }) => <Suspense fallback={null}><Scene {...p} /></Suspense>;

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
