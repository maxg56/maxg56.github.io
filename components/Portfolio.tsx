'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef } from 'react';
import type { Project } from '@/lib/types';
import { keys, useStore } from './store';
import { hudEls, labelEls } from './dom';
import { HUD } from './eggs';
import { useSecrets } from './eggs/secrets';
import ProjectMap from './ProjectMap';
import ProjectPanel from './ProjectPanel';
import { Icon, type IconName } from './ui';

const Universe = dynamic(() => import('./universe/Universe'), {
  ssr: false,
  loading: () => <p className="loading" role="status"><span className="spinner" aria-hidden="true" />Chargement de l'univers…</p>,
});

const KEYMAP: Record<string, keyof typeof keys> = {
  ArrowUp: 'up', w: 'up', z: 'up', ArrowDown: 'down', s: 'down',
  ArrowLeft: 'left', a: 'left', q: 'left', ArrowRight: 'right', d: 'right',
};

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

export default function Portfolio({ projects: all }: { projects: Project[] }) {
  const { open, map, near, no3d, ready, target, set } = useStore();
  // Les fiches secrètes ne rejoignent la carte qu'une fois le monolithe traversé, et n'ont jamais de planète.
  const projects = useMemo(() => all.filter(p => !p.secret), [all]);
  const secrets = useMemo(() => all.filter(p => p.secret), [all]);
  const found = useSecrets(s => s.found.includes('monolithe'));
  const byslug = Object.fromEntries(all.map(p => [p.slug, p]));
  const github = projects.find(p => p.type === 'station')?.liens.find(l => l.url.includes('github.com'));

  useEffect(() => {
    const off = new URLSearchParams(location.search).has('sans3d') || !hasWebGL();
    set({ no3d: off, map: off, ready: true });
    document.body.classList.toggle('no3d', off);
  }, [set]);

  // Pilotage au clavier, Échap pour fermer, E ou Entrée pour entrer, M ou Ctrl+K pour la carte
  useEffect(() => {
    const k = (e: KeyboardEvent) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return; // déjà traitée (par exemple Entrée dans la recherche)
      const s = useStore.getState();
      if ((e.ctrlKey || e.metaKey) && k(e) === 'k') { e.preventDefault(); set({ open: null, map: s.no3d || !s.map }); return; }
      if (e.key === 'Escape') {
        if (s.open || s.map) set({ open: null, map: s.no3d });
        else set({ target: null });
        return;
      }
      if (s.open || s.map || s.no3d || e.ctrlKey || e.metaKey || e.altKey) return;
      // Espace tire, sauf si le clavier est en train de parcourir les boutons
      if (k(e) === ' ' && !document.activeElement?.matches('button:focus-visible,a:focus-visible')) { keys.fire = true; e.preventDefault(); return; }
      const dir = KEYMAP[k(e)];
      if (dir) { keys[dir] = true; set({ target: null }); e.preventDefault(); return; }
      if (k(e) === 'm') { e.preventDefault(); set({ map: true }); return; }
      const onButton = (document.activeElement as HTMLElement | null)?.closest('button,a');
      if (s.near && (k(e) === 'e' || (e.key === 'Enter' && !onButton))) { e.preventDefault(); set({ open: s.near }); }
    };
    const up = (e: KeyboardEvent) => { if (k(e) === ' ') keys.fire = false; const dir = KEYMAP[k(e)]; if (dir) keys[dir] = false; };
    const blur = () => { keys.up = keys.down = keys.left = keys.right = keys.fire = false; };
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); };
  }, [set]);

  const flying = !open && !map;
  const nearProject = near ? byslug[near] : null;
  const targetProject = target ? byslug[target] : null;

  return (
    <>
      {ready && !no3d && <Universe projects={projects} secret={secrets[0]} />}

      <div id="labels" aria-hidden="true">
        {!no3d && projects.map(p => (
          <button key={p.slug} type="button" tabIndex={-1} className="label" style={{ '--c': p.couleur } as React.CSSProperties}
            ref={el => { if (el) labelEls.set(p.slug, el); else labelEls.delete(p.slug); }}
            onClick={() => useStore.getState().go(p.slug)}>
            <i aria-hidden="true" />
            <span>{p.nom}<small>{p.categorie}</small></span>
          </button>
        ))}
      </div>

      <header className="topbar">
        <div className="brand pop" data-hud>
          <span className="avatar" aria-hidden="true">M</span>
          <div>
            <h1>Maxence cherche un CDI en data et IA</h1>
            <p>Pilotez le vaisseau : chaque planète est un de mes projets.</p>
          </div>
        </div>
        <nav className="actions pop" data-hud aria-label="Liens">
          {github && <a className="btn" href={github.url}><Icon name="github" />GitHub</a>}
          <button type="button" className="btn btn-primary open-map" onClick={() => set({ map: true })}>
            <Icon name="map" />Carte des projets<kbd>M</kbd>
          </button>
        </nav>
      </header>

      <div className="hud">
        <div className="nav pop" data-hud aria-hidden="true">
          <div className="compass"><div className="needle" ref={el => { hudEls.needle = el; }} /></div>
          <div className="nav-txt">
            <span className="nav-k">Prochaine planète</span>
            <b ref={el => { hudEls.name = el; }}>{projects[0]?.nom}</b>
            <span className="dist" ref={el => { hudEls.dist = el; }} />
          </div>
        </div>

        <div className="hud-center">
          {flying && nearProject && !target && (
            <button type="button" className="btn btn-primary btn-lg enter" onClick={() => set({ open: nearProject.slug })}>
              Entrer dans {nearProject.nom}<kbd>E</kbd>
            </button>
          )}
          {flying && targetProject && (
            <div className="auto pop" role="status">
              <span className="beacon" aria-hidden="true" />
              <span>Pilote automatique vers <b>{targetProject.nom}</b></span>
              <button type="button" className="btn btn-sm" onClick={() => set({ target: null })}>Annuler<kbd>Échap</kbd></button>
            </div>
          )}
        </div>

        <dl className="keys pop" data-hud>
          <div><dt>Piloter <span>ou ZQSD</span></dt><dd><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd></dd></div>
          <div><dt>Aller vers une planète</dt><dd><kbd>Clic</kbd></dd></div>
          <div><dt>Entrer</dt><dd><kbd>E</kbd></dd></div>
          <div><dt>Carte des projets</dt><dd><kbd>M</kbd></dd></div>
        </dl>
        <Pad />
      </div>

      {ready && !no3d && HUD.map((Egg, i) => <Egg key={i} projects={projects} secret={secrets[0]} />)}

      <ProjectMap projects={found ? [...projects, ...secrets] : projects} />
      <ProjectPanel project={open ? byslug[open] : null} projects={projects} />
    </>
  );
}

function Pad() {
  const pads: [keyof typeof keys, IconName, string][] = [['left', 'left', 'Tourner à gauche'], ['up', 'up', 'Avancer'], ['right', 'right', 'Tourner à droite'], ['fire', 'fire', 'Tirer']];
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <div className="pad">
      {pads.map(([k, icon, label], i) => {
        const on = (e: React.PointerEvent) => { e.preventDefault(); keys[k] = true; if (k !== 'fire') useStore.getState().set({ target: null }); refs.current[i]?.classList.add('on'); };
        const off = () => { keys[k] = false; refs.current[i]?.classList.remove('on'); };
        return (
          <button key={k} type="button" className={k === 'fire' ? 'fire' : undefined} aria-label={label} ref={el => { refs.current[i] = el; }}
            onPointerDown={on} onPointerUp={off} onPointerLeave={off} onPointerCancel={off} onContextMenu={e => e.preventDefault()}>
            <Icon name={icon} size={22} />
          </button>
        );
      })}
    </div>
  );
}
