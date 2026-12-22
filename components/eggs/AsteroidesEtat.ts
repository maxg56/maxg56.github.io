import { create } from 'zustand';

// Chasse aux astéroïdes : ce que la scène et l'affichage se partagent. Sans three.js,
// pour que l'interface puisse se charger avant la 3D.
const KEY = 'asteroides-record';
export const DUREE = 60;

function loadBest() {
  try { return Math.max(0, Number(localStorage.getItem(KEY)) || 0); } catch { return 0; }
}

interface Hunt {
  phase: 'idle' | 'play' | 'end';
  time: number;       // secondes entières restantes
  score: number;
  mult: number;
  best: number;
  record: boolean;    // la dernière partie a battu le record
  note: '' | 'choc' | 'loin';
}
export const useHunt = create<Hunt>(() => ({
  phase: 'idle', time: DUREE, score: 0, mult: 1, best: typeof window === 'undefined' ? 0 : loadBest(), record: false, note: '',
}));

export const start = () => useHunt.setState({ phase: 'play', time: DUREE, score: 0, mult: 1, record: false, note: '' });
export const quit = () => useHunt.setState({ phase: 'idle', note: '' });
export function finish() {
  const { score, best } = useHunt.getState(), record = score > best;
  if (record) try { localStorage.setItem(KEY, String(score)); } catch { /* stockage indisponible : record gardé en mémoire */ }
  useHunt.setState({ phase: 'end', time: 0, note: '', record, best: Math.max(score, best) });
}

// Éléments écrits directement par la scène : jauge du multiplicateur et points qui s'envolent.
export const huntEls: { bar: HTMLElement | null; pops: (HTMLElement | null)[] } = { bar: null, pops: [] };
