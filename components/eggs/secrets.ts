import { create } from 'zustand';

// Les secrets de l'univers. discover('…') note qu'un secret a été trouvé ; il est gardé dans le navigateur.
export const SECRETS = ['tir', 'asteroides', 'course', 'drones', 'planetes', 'monolithe', 'konami'] as const;
export type Secret = (typeof SECRETS)[number];

const KEY = 'secrets';
function load(): Secret[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? SECRETS.filter(s => v.includes(s)) : [];
  } catch { return []; }
}

export const useSecrets = create<{ found: Secret[] }>(() => ({ found: typeof window === 'undefined' ? [] : load() }));

export function discover(id: Secret) {
  const { found } = useSecrets.getState();
  if (found.includes(id)) return;
  const next = [...found, id];
  useSecrets.setState({ found: next });
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* stockage indisponible : le secret reste en mémoire */ }
}

export function forgetAll() {
  useSecrets.setState({ found: [] });
  try { localStorage.removeItem(KEY); } catch { /* stockage indisponible : rien à effacer */ }
}
