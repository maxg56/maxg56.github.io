'use client';
import { create } from 'zustand';

// État partagé entre la scène 3D et l'interface.
interface State {
  open: string | null;      // fiche ouverte
  map: boolean;             // carte des projets ouverte
  target: string | null;    // destination du pilote automatique
  near: string | null;      // planète assez proche pour y entrer
  no3d: boolean;            // 3D indisponible ou désactivée
  ready: boolean;
  set: (s: Partial<State>) => void;
  go: (slug: string) => void;
}

export const useStore = create<State>((set, get) => ({
  open: null, map: false, target: null, near: null, no3d: false, ready: false,
  set: s => set(s),
  go: slug => {
    const { no3d, near } = get();
    if (no3d || near === slug) set({ open: slug, map: false, target: null });
    else set({ target: slug, map: false });
  },
}));

// Commandes de vol, lues à chaque image par la scène (pas besoin de re-rendu React).
export const keys = { up: false, down: false, left: false, right: false, fire: false };
