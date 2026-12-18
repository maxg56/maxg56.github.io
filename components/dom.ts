// Éléments d'interface mis à jour directement par la scène 3D, à chaque image,
// sans passer par un re-rendu React.
export const labelEls = new Map<string, HTMLElement>();
export const hudEls: { needle: HTMLElement | null; name: HTMLElement | null; dist: HTMLElement | null } = {
  needle: null, name: null, dist: null,
};
