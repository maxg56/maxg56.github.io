import type { ComponentType } from 'react';
import dynamic from 'next/dynamic';
import type { Project } from '@/lib/types';
import PlanetesNotes from './PlanetesNotes';
import { AsteroidesHud, AsteroidesScene } from './Asteroides';
import { DronesHud, DronesScene } from './Drones';
import CourseHud from './Course';
import { MonolitheHud, MonolitheScene } from './Monolithe';
import Carnet from './Carnet';
import Konami, { KonamiScene } from './Konami';

// Les surprises cachées dans l'univers, chacune dans son fichier.
// SCENE : composants 3D, rendus dans le Canvas et chargés à part (lazy) : three ne doit pas alourdir la page.
// HUD : interface HTML par-dessus la scène.
// projects : les projets visibles ; secret : la fiche cachée derrière le monolithe, s'il y en a une.
type Egg = ComponentType<{ projects: Project[]; secret?: Project }>;
export const SCENE: Egg[] = [
  AsteroidesScene,
  DronesScene,
  dynamic(() => import('./CourseScene'), { ssr: false }),
  MonolitheScene,
  KonamiScene,
];
export const HUD: Egg[] = [PlanetesNotes, AsteroidesHud, DronesHud, CourseHud, MonolitheHud, Carnet, Konami];
