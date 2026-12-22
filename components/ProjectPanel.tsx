'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Project } from '@/lib/types';
import { useStore } from './store';
import Modal from './Modal';
import { WIDGETS } from './widgets';
import { Icon, ProjectIcon, tone } from './ui';

// La fiche d'un projet, ouverte sur le côté comme une page Notion : couverture, icône,
// titre, propriétés, puis le contenu du fichier Markdown.
export default function ProjectPanel({ project: p, projects }: { project: Project | null; projects: Project[] }) {
  const set = useStore(s => s.set);
  const no3d = useStore(s => s.no3d);
  if (!p) return null;
  const close = () => set({ open: null, map: no3d });
  const code = p.liens.find(l => l.url.includes('github.com'));
  return (
    <Modal key={p.slug} label={p.nom} className="peek" frameClass="peek-frame" onClose={close}>
      <div className="peek-bar">
        <button type="button" className="btn" data-close onClick={close}>
          <Icon name="back" />{no3d ? 'Tous les projets' : 'Repartir'}<kbd>Échap</kbd>
        </button>
        <div className="crumbs" aria-hidden="true">
          <span>Projets</span><Icon name="chevron" size={14} /><span>{p.nom}</span>
        </div>
        {code && <a className="btn btn-icon" href={code.url} aria-label={code.label} title={code.label}><Icon name="github" /></a>}
      </div>

      <div className="cover" style={{ '--c': p.couleur } as React.CSSProperties} aria-hidden="true" />
      <article className="page">
        <div className="page-icon"><ProjectIcon p={p} size={76} /></div>
        <h2 className="page-title" dangerouslySetInnerHTML={{ __html: p.titre }} />

        <dl className="props">
          {p.type !== 'station' && (
            <div className="prop"><dt><Icon name="type" />Projet</dt><dd>{p.nom}</dd></div>
          )}
          {p.categorie && (
            <div className="prop"><dt><Icon name="tag" />Catégorie</dt><dd><span className={`tag t-${tone(p.couleur)}`}>{p.categorie}</span></dd></div>
          )}
          {p.technos.length > 0 && (
            <div className="prop"><dt><Icon name="layers" />Technos</dt><dd>{p.technos.map(t => <span key={t} className="tag">{t}</span>)}</dd></div>
          )}
          {p.liens.length > 0 && (
            <div className="prop"><dt><Icon name="link" />Liens</dt><dd>{p.liens.map(l => (
              <a key={l.url} className="ulink" href={l.url}>
                <Icon name={l.url.includes('github.com') ? 'github' : 'external'} size={14} />{l.label}
              </a>
            ))}</dd></div>
          )}
        </dl>
        <hr className="divider" />

        <Content html={p.html} projects={projects} />

        {code && p.type !== 'station' && (
          <aside className="callout">
            <span className="callout-icon"><Icon name="github" size={18} /></span>
            <div>
              <p>Le code de ce projet est sur GitHub.</p>
              <a className="btn btn-primary" href={code.url}>{code.label}<Icon name="external" size={14} /></a>
            </div>
          </aside>
        )}
      </article>
    </Modal>
  );
}

// Le HTML vient des fichiers Markdown du dépôt. Les marqueurs :::nom deviennent des composants React.
function Content({ html, projects }: { html: string; projects: Project[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [slots, setSlots] = useState<{ el: Element; name: string }[]>([]);
  useLayoutEffect(() => {
    const els = [...(ref.current?.querySelectorAll('[data-widget]') ?? [])];
    setSlots(els.map(el => ({ el, name: el.getAttribute('data-widget') ?? '' })));
  }, [html]);
  return (
    <>
      <div className="content" ref={ref} dangerouslySetInnerHTML={{ __html: html }} />
      {slots.map(({ el, name }, i) => {
        const W = WIDGETS[name];
        return W ? createPortal(<W projects={projects} />, el, String(i)) : null;
      })}
    </>
  );
}
