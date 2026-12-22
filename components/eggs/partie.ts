// Une seule partie à la fois : tant qu'un jeu est en cours, les autres ne se déclenchent pas.
// Quand un jeu commence, les bilans encore affichés des autres se ferment.
const jeux = new Map<string, { enCours: () => boolean; fermer: () => void }>();

export const declarer = (nom: string, enCours: () => boolean, fermer: () => void) => { jeux.set(nom, { enCours, fermer }); };
export const libre = (nom: string) => ![...jeux].some(([n, j]) => n !== nom && j.enCours());
export function commencer(nom: string) {
  if (!libre(nom)) return false;
  jeux.forEach((j, n) => { if (n !== nom) j.fermer(); });
  return true;
}
