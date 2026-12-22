import type { ComponentType } from 'react';
import type * as THREE from 'three';
import { create } from 'zustand';

// Apparence de rechange du vaisseau du joueur ; null = l'original. Les matériaux partagés de kit.ts n'y touchent pas.
export interface Skin {
  Ship: ComponentType;            // vaisseau complet, réacteurs et traînées compris, orienté vers -Z
  bolt: { geometry: THREE.BufferGeometry; material: THREE.Material }; // forme d'un tir, orientée vers +Z
  spark: string;                  // couleur des impacts
}
export const useSkin = create<{ skin: Skin | null }>(() => ({ skin: null }));
