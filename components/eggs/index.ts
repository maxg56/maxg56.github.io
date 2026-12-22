import type { ComponentType } from 'react';
import dynamic from 'next/dynamic';
import type { Project } from '@/lib/types';
import PlanetesNotes from './PlanetesNotes';
import { AsteroidesHud, AsteroidesScene } from './Asteroides';
import { DronesHud, DronesScene } from './Drones';
import CourseHud from './Course';

// Les surprises cachées dans l'univers, chacune dans son fichier.
// SCENE : composants 3D, rendus dans le Canvas. HUD : interface HTML par-dessus la scène.
type Egg = ComponentType<{ projects: Project[] }>;
export const SCENE: Egg[] = [
  AsteroidesScene,
  DronesScene,
  dynamic(() => import('./CourseScene'), { ssr: false }), // à part : three ne doit pas alourdir le chargement de la page
];
export const HUD: Egg[] = [PlanetesNotes, AsteroidesHud, DronesHud, CourseHud];
