import type { ComponentType } from 'react';
import SnakeGame from './SnakeGame';
import EegSteps from './EegSteps';

// Composants qu'une fiche Markdown peut insérer avec une ligne « :::nom ».
// Pour en ajouter un : créez le composant dans ce dossier, puis ajoutez-le ici.
export const WIDGETS: Record<string, ComponentType> = {
  serpent: SnakeGame,
  eeg: EegSteps,
};
