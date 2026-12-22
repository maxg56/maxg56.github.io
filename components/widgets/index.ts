import type { ComponentType } from 'react';
import SnakeGame from './SnakeGame';
import EegSteps from './EegSteps';
import Itineraire from './Itineraire';
import type { Project } from '@/lib/types';

// Composants qu'une fiche Markdown peut insérer avec une ligne « :::nom ».
// Pour en ajouter un : créez le composant dans ce dossier, puis ajoutez-le ici.
export const WIDGETS: Record<string, ComponentType<{ projects: Project[] }>> = {
  serpent: SnakeGame,
  eeg: EegSteps,
  itineraire: Itineraire,
};
