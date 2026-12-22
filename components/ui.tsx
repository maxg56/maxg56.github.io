import type { Project } from '@/lib/types';

// Icônes au trait (24 × 24), dans l'esprit de celles de Notion.
const paths = {
  search: <><circle cx="11" cy="11" r="7.5" /><path d="m20.5 20.5-4.2-4.2" /></>,
  map: <><path d="M14.1 5.55a2 2 0 0 0 1.8 0l3.65-1.83a1 1 0 0 1 1.45.9v12.76a1 1 0 0 1-.55.9l-4.55 2.27a2 2 0 0 1-1.8 0L9.9 18.45a2 2 0 0 0-1.8 0l-3.65 1.83A1 1 0 0 1 3 19.38V6.62a1 1 0 0 1 .55-.9L8.1 3.45a2 2 0 0 1 1.8 0z" /><path d="M15 5.76v15M9 3.24v15" /></>,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  back: <><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></>,
  chevron: <path d="m9 18 6-6-6-6" />,
  github: <><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" /><path d="M9 18c-4.51 2-5-2-7-2" /></>,
  external: <><path d="M15 3h6v6M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></>,
  tag: <><path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z" /><circle cx="7.5" cy="7.5" r="1" fill="currentColor" /></>,
  layers: <><path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" /><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65M22 12.65l-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>,
  type: <path d="M4 7V4h16v3M9 20h6M12 4v16" />,
  enter: <><path d="m9 10-5 5 5 5" /><path d="M20 4v7a4 4 0 0 1-4 4H4" /></>,
  left: <path d="m15 18-6-6 6-6" />,
  right: <path d="m9 18 6-6-6-6" />,
  up: <path d="m18 15-6-6-6 6" />,
  fire: <><circle cx="12" cy="12" r="7" /><path d="M12 2v5M12 17v5M2 12h5M17 12h5" /></>,
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {paths[name]}
    </svg>
  );
}

// Couleur Notion la plus proche de la couleur d'une planète (pour les étiquettes).
export type Tone = 'gray' | 'brown' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'pink' | 'red';

export function tone(hex: string): Tone {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d < 0.12) return 'gray';
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h < 18 || h >= 340) return 'red';
  if (h < 42) return 'orange';
  if (h < 66) return 'yellow';
  if (h < 185) return 'green';
  if (h < 250) return 'blue';
  if (h < 295) return 'purple';
  return 'pink';
}

function mix(hex: string, to: number, k: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (to - v) * k));
  return `rgb(${c.join(',')})`;
}

// Petite planète (ou station, ou ceinture) dessinée dans la couleur du projet.
export function ProjectIcon({ p, size = 24 }: { p: Pick<Project, 'slug' | 'couleur' | 'type'>; size?: number }) {
  const id = `pi-${p.slug}-${size}`, fill = `url(#${id})`;
  return (
    <svg className="picon" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={id} cx="34%" cy="30%" r="80%">
          <stop offset="0" stopColor={mix(p.couleur, 255, 0.45)} />
          <stop offset="0.5" stopColor={p.couleur} />
          <stop offset="1" stopColor={mix(p.couleur, 0, 0.6)} />
        </radialGradient>
      </defs>
      {p.type === 'station' ? (
        <>
          <ellipse cx="16" cy="17" rx="13" ry="4.8" fill="none" stroke={p.couleur} strokeWidth="2.4" transform="rotate(-16 16 17)" />
          <rect x="13.2" y="3.5" width="5.6" height="25" rx="2.8" fill={fill} />
        </>
      ) : p.type === 'ceinture' ? (
        [[8, 12, 4.5], [19, 8, 3], [24, 18, 4], [13, 22, 3.4], [6, 23, 2]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={fill} />)
      ) : (
        <>
          <circle cx="16" cy="16" r="10" fill={fill} />
          <ellipse cx="16" cy="16" rx="15" ry="4.4" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="1.4" transform="rotate(-20 16 16)" />
        </>
      )}
    </svg>
  );
}
