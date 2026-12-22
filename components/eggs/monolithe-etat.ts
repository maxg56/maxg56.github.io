import { create } from 'zustand';
import type { Project } from '@/lib/types';

// Ce que la scène du monolithe et son interface se partagent. Sans three.js, pour que l'interface
// ne le fasse pas charger avec la page.
export const useTrip = create<{ on: boolean; said: boolean }>(() => ({ on: false, said: false }));
export const saut = { demande: false };
export const skip = () => { saut.demande = true; };
export const tag: { el: HTMLElement | null } = { el: null }; // étiquette, placée à chaque image comme celles des planètes
export const listener = (projects: Project[]) => projects.find(p => p.decor === 'ondes');
