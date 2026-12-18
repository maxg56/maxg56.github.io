export type ProjectType = 'station' | 'planete' | 'ceinture';
export type Decor = 'serpent' | 'ondes' | 'lunes' | 'bulles' | 'globe' | 'anneaux' | 'pierres' | 'reseau' | 'aucun';

export interface Project {
  slug: string;
  ordre: number;
  nom: string;
  categorie: string;
  type: ProjectType;
  decor: Decor;
  couleur: string;
  taille: number;
  position: [number, number] | null;
  technos: string[];
  liens: { label: string; url: string }[];
  titre: string;   // HTML du premier titre de la fiche
  html: string;
}
