'use client';
import { lazy, Suspense, useEffect, useState } from 'react';
import { create } from 'zustand';
import { useStore } from '../store';
import { discover } from './secrets';
import css from './Konami.module.css';

// Le code Konami (↑ ↑ ↓ ↓ ← → ← → B A, ou cinq touches sur le logo) change l'apparence du vaisseau.
export const LOOKS = { or: 'Or', neon: 'Néon', matrice: 'Matrice', retro: 'Rétro' } as const;
export type LookId = keyof typeof LOOKS;
const IDS = Object.keys(LOOKS) as LookId[];

const KEY = 'apparence';
interface State {
  look: LookId | null;   // null = l'original
  unlocked: boolean;
  party: number;         // nombre de codes réussis : la scène fait la fête quand il augmente
}
function load(): State {
  let v: string | null = null;
  try { v = localStorage.getItem(KEY); } catch { /* stockage indisponible */ }
  return { look: IDS.find(id => id === v) ?? null, unlocked: v !== null, party: 0 };
}
export const useLook = create<State>(() => typeof window === 'undefined' ? { look: null, unlocked: false, party: 0 } : load());

function choose(look: LookId | null) {
  useLook.setState({ look, unlocked: true });
  try { localStorage.setItem(KEY, look ?? 'original'); } catch { /* gardée jusqu'au rechargement */ }
}
function succeed() {
  const { look, party } = useLook.getState();
  choose(IDS[(look ? IDS.indexOf(look) + 1 : 0) % IDS.length]);
  useLook.setState({ party: party + 1 });
  discover('konami');
}

const CODE = 'ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight b a'.split(' ');
const GAP = 2000, TAPS = 5, TAP_GAP = 600;

// Les vaisseaux de rechange ne sont téléchargés qu'une fois le code trouvé.
const Ships = lazy(() => import('./KonamiShips'));
export function KonamiScene() {
  return useLook(s => s.unlocked) ? <Suspense fallback={null}><Ships /></Suspense> : null;
}

export default function Konami() {
  const { look, unlocked, party } = useLook();
  const [menu, setMenu] = useState(false);
  const [said, setSaid] = useState(0); // dernière réussite dont le message est fini

  useEffect(() => {
    let last: string[] = [], at = 0;
    const down = (e: KeyboardEvent) => {
      if (e.repeat || ['Shift', 'CapsLock'].includes(e.key)) return;
      const s = useStore.getState();
      if (s.open || s.map || e.ctrlKey || e.metaKey || e.altKey
        || document.activeElement?.matches('input,textarea,select,[contenteditable]')) { last = []; return; }
      // Seules les dix dernières touches comptent : une touche de trop au début ne gêne pas
      last = [...(e.timeStamp - at > GAP ? [] : last), e.key.length === 1 ? e.key.toLowerCase() : e.key].slice(-CODE.length);
      at = e.timeStamp;
      if (last.length === CODE.length && last.every((k, i) => k === CODE[i])) { last = []; succeed(); }
    };
    addEventListener('keydown', down);

    // Sans clavier : cinq touches rapides sur le logo, qui n'a pas d'autre rôle
    const logo = document.querySelector<HTMLElement>('.brand .avatar');
    let taps = 0, tapAt = 0;
    const tap = (e: PointerEvent) => {
      const s = useStore.getState();
      if (s.open || s.map) return;
      taps = e.timeStamp - tapAt > TAP_GAP ? 1 : taps + 1;
      tapAt = e.timeStamp;
      if (taps === TAPS) { taps = 0; succeed(); }
    };
    logo?.classList.add(css.logo);
    logo?.addEventListener('pointerdown', tap);
    return () => {
      removeEventListener('keydown', down);
      logo?.classList.remove(css.logo);
      logo?.removeEventListener('pointerdown', tap);
    };
  }, []);

  useEffect(() => {
    if (!party) return;
    const t = setTimeout(() => setSaid(party), 4500);
    return () => clearTimeout(t);
  }, [party]);

  // Après un clic, rend le clavier au vaisseau (Entrée et Espace agiraient sinon sur le bouton)
  const release = (e: React.MouseEvent<HTMLElement>) => { if (e.detail) e.currentTarget.blur(); };
  const options: [LookId | null, string][] = [[null, 'Original'], ...IDS.map((id): [LookId, string] => [id, LOOKS[id]])];
  return (
    <>
      {/* Toujours présente, pour que les lecteurs d'écran annoncent le message */}
      <div className={css.slot} role="status">
        {party > said && look && (
          <p key={party} className={`${css.toast} pop`} data-hud>
            <i className={`${css.dot} ${css[look]}`} aria-hidden="true" />
            <span><b>Code Konami : apparence « {LOOKS[look]} »</b><small>Refaites-le pour découvrir la suivante.</small></span>
          </p>
        )}
      </div>
      {unlocked && <div className={`${css.picker} pop`} data-hud>
        <button type="button" className={css.toggle} aria-expanded={menu} aria-label="Apparence du vaisseau" title="Apparence du vaisseau"
          onClick={e => { setMenu(!menu); release(e); }}>
          <i className={`${css.dot} ${css[look ?? 'original']}`} aria-hidden="true" />
        </button>
        {menu && options.map(([id, name]) => (
          <button key={name} type="button" className={css.option} aria-pressed={look === id} onClick={e => { choose(id); release(e); }}>
            <i className={`${css.dot} ${css[id ?? 'original']}`} aria-hidden="true" /><span>{name}</span>
          </button>
        ))}
      </div>}
    </>
  );
}
