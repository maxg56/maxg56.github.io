import css from './Planetes.module.css';

// Messages flottants laissés par les planètes touchées : du HTML net, accroché à un point de la scène.
// Ce fichier n'importe pas three.js : il fait partie de la page, chargée avant la 3D.
type Point = { x: number; y: number; z: number };
export const LIFE = 3.6;
export const notes = Array.from({ length: 3 }, () => ({ el: null as HTMLElement | null, pos: { x: 0, y: 0, z: 0 }, t: Infinity, x: 0, y: 0, w: 0, h: 0 }));

export function say(pos: Point, text: string, color: string) {
  // Le même message n'est pas affiché deux fois, et le plus ancien laisse sa place
  const n = notes.find(m => m.t < LIFE && m.el?.textContent === text) ?? notes.reduce((a, b) => (b.t > a.t ? b : a));
  if (!n.el) return;
  n.el.textContent = text;
  n.el.style.setProperty('--c', color);
  n.el.style.display = 'block';
  n.w = n.el.offsetWidth; n.h = n.el.offsetHeight;
  n.pos.x = pos.x; n.pos.y = pos.y; n.pos.z = pos.z;
  n.t = 0;
}

export default function PlanetesNotes() {
  return <>{notes.map((n, i) => <div key={i} ref={el => { n.el = el; }} className={css.note} data-hud aria-hidden="true" />)}</>;
}
