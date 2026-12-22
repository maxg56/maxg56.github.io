import type { Project } from '@/lib/types';

// Sans three.js : ce fichier sert aussi aux fiches, chargées avec la page.
// Rayon réellement occupé par un corps, décor compris (anneaux, lunes, panneaux…),
// vu de dessus. Sert aux collisions et au calcul d'itinéraire.
const DECOR_REACH: Record<string, (r: number) => number> = {
  serpent: r => r * 1.7 + 1.5, ondes: r => r * 2.15 + 0.2, lunes: r => r * 2.9 + 1.8, bulles: r => r * 1.8 + 1.3,
  globe: r => r * 1.45 + 0.2, anneaux: r => r * 2.08, pierres: r => r * 1.75 + 0.9, reseau: r => r * 1.65 + 0.8, aucun: r => r * 1.1,
};
export function reach(p: Project) {
  if (p.type === 'station') return (p.taille / 12) * 26;
  if (p.type === 'ceinture') return 14.5;
  return (DECOR_REACH[p.decor] ?? DECOR_REACH.aucun)(p.taille);
}
