import { create } from 'zustand';
import { commencer, declarer } from './partie';

// Chasse aux astéroïdes : ce que la scène et l'affichage se partagent. Sans three.js,
// pour que l'interface puisse se charger avant la 3D.
const KEY = 'asteroides-record';
export const DUREE = 60, BOUCLIER = 5; // même bouclier que le combat contre les drones

function loadBest() {
  try { return Math.max(0, Number(localStorage.getItem(KEY)) || 0); } catch { return 0; }
}

interface Hunt {
  phase: 'idle' | 'play' | 'end';
  time: number;       // secondes entières restantes
  score: number;
  mult: number;
  shield: number;
  panne: boolean;     // partie finie faute de bouclier
  best: number;
  record: boolean;    // la dernière partie a battu le record
  note: '' | 'vise' | 'choc' | 'vide' | 'loin';
}
export const useHunt = create<Hunt>(() => ({
  phase: 'idle', time: DUREE, score: 0, mult: 1, shield: BOUCLIER, panne: false, best: typeof window === 'undefined' ? 0 : loadBest(), record: false, note: '',
}));

export const start = () => { if (commencer('asteroides')) useHunt.setState({ phase: 'play', time: DUREE, score: 0, mult: 1, shield: BOUCLIER, panne: false, record: false, note: '' }); };
export const quit = () => useHunt.setState({ phase: 'idle', note: '' });
declarer('asteroides', () => useHunt.getState().phase === 'play', quit);
export function finish(panne = false) {
  const { score, best } = useHunt.getState(), record = score > best;
  if (record) try { localStorage.setItem(KEY, String(score)); } catch { /* stockage indisponible : record gardé en mémoire */ }
  useHunt.setState({ phase: 'end', panne, note: '', record, best: Math.max(score, best) });
}

// Éléments écrits directement par la scène : jauge du multiplicateur, points qui s'envolent, flèches vers les rochers hors champ.
export const huntEls: { bar: HTMLElement | null; pops: (HTMLElement | null)[]; marks: (HTMLElement | null)[] } = { bar: null, pops: [], marks: [] };
