// Éléments d'interface mis à jour directement par la scène 3D, à chaque image,
// sans passer par un re-rendu React.
export const labelEls = new Map<string, HTMLElement>();
export const hudEls: { needle: HTMLElement | null; name: HTMLElement | null; dist: HTMLElement | null } = {
  needle: null, name: null, dist: null,
};

// Zones occupées par l'interface ([data-hud]), que les étiquettes évitent. Les mesurer oblige le navigateur
// à recalculer la mise en page : huit fois par seconde suffisent.
type Zone = { el: Element; box: [number, number, number, number] };
let zones: Zone[] = [], measured = -Infinity;
export function hudZones() {
  const now = performance.now();
  if (now - measured > 125) {
    measured = now;
    zones = [...document.querySelectorAll('[data-hud]')].map(el => {
      const r = el.getBoundingClientRect(); return { el, box: [r.left, r.top, r.right, r.bottom] };
    });
  }
  return zones;
}
