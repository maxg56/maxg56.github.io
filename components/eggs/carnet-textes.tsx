import type { ReactNode } from 'react';
import type { Secret } from './secrets';

// Les textes du carnet. Record<Secret, …> : TypeScript refuse un secret sans texte, ou un texte sans secret.
interface Page {
  nom: string;
  phrase: string;      // ce qui a été trouvé
  rejouer: string;     // comment recommencer
  indices: string[];   // du plus énigmatique au plus précis
  icone: ReactNode;    // tracé 24 × 24, comme dans ui.tsx
}

export const PAGES: Record<Secret, Page> = {
  tir: {
    nom: 'Canon de bord',
    phrase: "Le vaisseau d'exploration est armé. Personne ne l'avait précisé.",
    rejouer: 'Appuyez sur Espace, ou sur le bouton rond au tactile.',
    indices: [
      'Ce vaisseau ne sait pas seulement voyager.',
      "Une commande manque dans l'aide affichée à l'écran.",
      'Essayez la plus longue touche du clavier, ou le bouton rond au tactile.',
    ],
    icone: <><circle cx="12" cy="12" r="7" /><path d="M12 2v5M12 17v5M2 12h5M17 12h5" /></>,
  },
  asteroides: {
    nom: 'Chasse aux astéroïdes',
    phrase: 'Soixante secondes pour faire le ménage dans la ceinture. Le bouclier tient cinq points.',
    rejouer: 'Tirez sur la ceinture « Fondamentaux data ».',
    indices: [
      'Toutes les roches ne sont pas là pour décorer.',
      "L'un des projets n'est pas une planète, mais une ceinture de roches. Elle a l'air fragile.",
      'Tirez sur la ceinture « Fondamentaux data », et gardez une minute devant vous.',
    ],
    icone: <><path d="m8 3 7 1 5 5-1 7-5 5-7-2-4-6 1-6z" /><circle cx="10" cy="9.5" r="1.7" /><path d="M14.5 14.5h.01M9 15h.01" /></>,
  },
  course: {
    nom: "Course d'anneaux",
    phrase: 'Une porte, des anneaux, un chronomètre.',
    rejouer: 'Franchissez la porte lumineuse, près du point de départ.',
    indices: [
      'Une lueur attend les pilotes pressés.',
      'Vous êtes sans doute passé à côté : la lueur se trouve près du point de départ.',
      'Traversez la porte lumineuse proche du départ, puis enchaînez les anneaux.',
    ],
    icone: <><path d="M5 21V4M5 4h13l-3 4 3 4H5" /></>,
  },
  drones: {
    nom: 'Épave au feu rouge',
    phrase: 'Ses drones ne faisaient que dormir.',
    rejouer: "Tirez cinq fois sur l'épave au feu rouge, sur la route d'insta-analyse.",
    indices: [
      'Un feu rouge clignote dans le noir. Quelque chose veille.',
      "L'épave d'un vaisseau dérive entre les planètes. Elle n'est pas vide.",
      "Cherchez l'épave sur la route d'insta-analyse et tirez cinq fois dessus. Vous aurez de la compagnie.",
    ],
    icone: <><rect x="8" y="9" width="8" height="6" rx="2" /><path d="m8 10-3-3M16 10l3-3M8 14l-3 3M16 14l3 3" /><circle cx="4" cy="6" r="1.8" /><circle cx="20" cy="6" r="1.8" /><circle cx="4" cy="18" r="1.8" /><circle cx="20" cy="18" r="1.8" /></>,
  },
  planetes: {
    nom: 'Planètes susceptibles',
    phrase: 'Chaque planète a sa façon de répondre aux tirs.',
    rejouer: 'Tirez sur les planètes : chacune réagit différemment.',
    indices: [
      'Les planètes ont leur caractère.',
      'Prise pour cible, une planète ne reste pas indifférente.',
      'Tirez sur une planète, puis sur une autre : elles ne réagissent pas de la même façon.',
    ],
    icone: <><circle cx="12" cy="12" r="6" /><path d="M17.6 9.9c2.7.3 4.5 1 4.6 2 .1 1.5-4.3 3.3-9.8 4S2.1 16 1.9 14.500c-.1-.9 1.4-2 3.9-2.9" /></>,
  },
  monolithe: {
    nom: 'Monolithe',
    phrase: "Noir, lisse, parfaitement droit. Et quelque chose de l'autre côté.",
    rejouer: 'Retournez le voir, au bord de la zone de vol. Ce qu\'il cachait est dans la carte des projets.',
    indices: [
      "Quelque chose de très noir se confond avec l'espace.",
      "Le bord de la zone de vol n'est pas aussi vide qu'il en a l'air.",
      'Longez le bord de la zone de vol et cherchez un grand bloc noir, parfaitement droit.',
    ],
    icone: <><path d="M8 21V4l7-1.500V21z" /><path d="m15 2.5 2 1.500v17M4 21h16" /></>,
  },
  konami: {
    nom: 'Code Konami',
    phrase: "Un vieux réflexe de joueur, et le vaisseau change d'allure.",
    rejouer: 'Au clavier : ↑ ↑ ↓ ↓ ← → ← → B A. Au tactile : cinq touches rapides sur le logo.',
    indices: [
      'Certains joueurs connaissent une suite de touches par cœur.',
      'Haut, haut, bas, bas… La suite est célèbre.',
      'Composez ↑ ↑ ↓ ↓ ← → ← → B A au clavier. Un geste équivalent existe au tactile.',
    ],
    icone: <><rect x="2" y="7" width="20" height="11" rx="5" /><path d="M7 10.500v4M5 12.500h4M15 13.500h.01M18 11.500h.01" /></>,
  },
};
