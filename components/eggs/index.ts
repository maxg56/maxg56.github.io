import type { ComponentType } from 'react';
import type { Project } from '@/lib/types';
import PlanetesNotes from './PlanetesNotes';
import { AsteroidesHud, AsteroidesScene } from './Asteroides';
import { DronesHud, DronesScene } from './Drones';

// Les surprises cachées dans l'univers, chacune dans son fichier.
// SCENE : composants 3D, rendus dans le Canvas. HUD : interface HTML par-dessus la scène.
type Egg = ComponentType<{ projects: Project[] }>;
export const SCENE: Egg[] = [
  AsteroidesScene,
  DronesScene,
];
export const HUD: Egg[] = [PlanetesNotes, AsteroidesHud, DronesHud];
