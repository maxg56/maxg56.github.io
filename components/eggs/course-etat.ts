import { create } from 'zustand';
import { declarer } from './partie';

// État de la course, partagé entre la scène (CourseScene) et l'interface (Course). Il ne change
// qu'aux moments utiles ; le chronomètre et la flèche sont écrits directement dans le DOM.
export type Phase =
  | 'libre'     // seule la porte de départ brille, à peine
  | 'attente'   // « Rejouer » : la porte de départ est signalée comme une porte à franchir
  | 'course'
  | 'fin';
type Sens = 'aller' | 'retour';

interface Course {
  phase: Phase;
  total: number;           // nombre de portes à franchir, arrivée comprise
  done: number;            // portes franchies
  sens: Sens;              // la boucle se court dans les deux sens, chacun a son record
  gap: number | null;      // écart avec le record à la dernière porte
  time: number;            // temps final
  best: number | null;     // record à battre (ou battu)
  record: boolean;
  message: string | null;  // message bref, annoncé aux lecteurs d'écran
}

const IDLE = { phase: 'libre' as Phase, done: 0, gap: null, message: null };
export const useCourse = create<Course>(() => ({ ...IDLE, total: 0, sens: 'aller', time: 0, best: null, record: false }));

// Éléments mis à jour à chaque image par la scène.
export const els: { time: HTMLElement | null; arrow: HTMLElement | null; dist: HTMLElement | null } = { time: null, arrow: null, dist: null };

export const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`.replace('.', ',');
export const delta = (d: number) => `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2).replace('.', ',')} s`;

// Records gardés dans le navigateur : temps de passage à chaque porte. La clé contient une
// empreinte du tracé, car un record ne vaut plus rien si le circuit change.
const KEY = 'course';
type Saved = { trace: string } & Partial<Record<Sens, number[]>>;
let saved: Saved = { trace: '' };

export function load(trace: string, total: number) {
  saved = { trace };
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    if (v?.trace !== trace) return;
    for (const s of ['aller', 'retour'] as const) {
      const t = v[s];
      if (Array.isArray(t) && t.length === total && t.every(Number.isFinite)) saved[s] = t;
    }
  } catch { /* stockage indisponible ou abîmé : on repart sans record */ }
}
export const splits = (s: Sens) => saved[s] ?? null;
export function save(s: Sens, t: number[]) {
  saved[s] = t;
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* le record reste en mémoire */ }
}

export const replay = () => useCourse.setState({ ...IDLE, phase: 'attente' });
export const close = () => useCourse.setState(IDLE);
declarer('course', () => useCourse.getState().phase === 'course', close);
export const abandon = (why: string) => useCourse.setState({ ...IDLE, message: why });
