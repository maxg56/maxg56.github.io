'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Project } from '@/lib/types';
import { useStore } from './store';
import Modal from './Modal';
import { Icon, ProjectIcon } from './ui';

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

// La carte des projets, sous forme de recherche rapide : on tape, on choisit, on y va.
export default function ProjectMap({ projects }: { projects: Project[] }) {
  const { map, no3d, open, set, go } = useStore();
  if (!map || open) return null;
  // Une fiche secrète n'a pas de planète où aller : elle s'ouvre sur place
  const pick = (p: Project) => (p.secret ? set({ open: p.slug, map: false, target: null }) : go(p.slug));
  return <QuickFind projects={projects} no3d={no3d} go={pick} onClose={no3d ? undefined : () => set({ map: false })} />;
}

function QuickFind({ projects, no3d, go, onClose }: {
  projects: Project[]; no3d: boolean; go: (p: Project) => void; onClose?: () => void;
}) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const found = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    return projects.filter(p => {
      const hay = norm([p.nom, p.categorie, ...p.technos].join(' '));
      return words.every(w => hay.includes(w));
    });
  }, [q, projects]);
  const active = found[Math.min(sel, found.length - 1)];

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel(i => Math.min(found.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(i => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' && active) { e.preventDefault(); go(active); }
  };

  return (
    <Modal label="Carte des projets" className="map" frameClass="qf" onClose={onClose}>
      <div className="qf-head">
        <Icon name="search" size={18} />
        <input data-first type="text" value={q} placeholder="Rechercher un projet, une techno…"
          role="combobox" aria-expanded="true" aria-controls="qf-list" aria-autocomplete="list"
          aria-activedescendant={active ? `qf-${active.slug}` : undefined} aria-label="Rechercher un projet"
          autoComplete="off" spellCheck={false}
          onChange={e => { setQ(e.target.value); setSel(0); }} onKeyDown={onKey} />
        {onClose && <button type="button" className="btn btn-icon" aria-label="Fermer la carte" onClick={onClose}><Icon name="x" /></button>}
      </div>
      <div className="qf-body">
        <p className="qf-label">{no3d ? 'Tous les projets' : 'Projets'} <span>{found.length}</span></p>
        <ul id="qf-list" role="listbox" aria-label="Projets" ref={list}>
          {found.map((p, i) => (
            <li key={p.slug} role="presentation">
              <button id={`qf-${p.slug}`} type="button" role="option" tabIndex={-1} aria-selected={p === active}
                className="qf-row" onMouseMove={() => setSel(i)} onClick={() => go(p)}>
                <ProjectIcon p={p} size={28} />
                <span className="qf-main"><b>{p.nom}</b><span>{p.secret ? `Projet secret, ${p.categorie.toLowerCase()}` : p.categorie}</span></span>
                <span className="qf-tags">{p.secret && <span className="tag t-purple">Secret</span>}{p.technos.slice(0, 3).map(t => <span key={t} className="tag">{t}</span>)}</span>
                <span className="qf-go"><Icon name="enter" /></span>
              </button>
            </li>
          ))}
        </ul>
        {!found.length && <p className="qf-empty">Aucun projet ne correspond à « {q} ».</p>}
      </div>
      <div className="qf-foot" aria-hidden="true">
        <span><kbd>↑</kbd><kbd>↓</kbd>Naviguer</span>
        <span><kbd>↵</kbd>{no3d || active?.secret ? 'Ouvrir la fiche' : 'Y aller en pilote automatique'}</span>
        {!no3d && <span><kbd>Échap</kbd>Fermer</span>}
      </div>
    </Modal>
  );
}
