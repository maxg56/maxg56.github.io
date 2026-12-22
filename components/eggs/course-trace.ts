// Tracé de la course d'anneaux, vu de dessus (plan x, z), calculé à partir des corps présents :
// ajouter ou déplacer un projet redessine le circuit. La boucle tourne autour du centre de la zone
// de vol : un secteur par porte, plusieurs places libres par secteur, et une programmation
// dynamique choisit la suite de places qui serpente le mieux au ras des corps sans en couper aucun.
import type { Disc, Pt } from '../universe/route';

export type Gate = Pt & { nx: number; nz: number }; // centre et normale, dans le sens de la marche

export const RADIUS = 10;            // rayon d'une porte
const CLEAR = RADIUS + 4;            // vide entre le centre d'une porte et un corps
const LANE = 7;                      // vide entre un segment et un corps (la collision est à 2)
const RUN = 24;                      // élan après une porte (rayon de virage à fond : 18)
const NEAR = 30;                     // un corps à moins de cette distance compte comme frôlé
const MIN = 52, MAX = 150, IDEAL = 95; // longueur d'un segment
const BENDS = [1.3, 2];              // virage le plus serré d'une porte à l'autre ; le second si le premier ne donne rien
const COUNTS = [12, 13, 11, 14, 10]; // nombres de portes essayés, par ordre de préférence
const SPAWN = { x: 0, z: 56 }, EYE = { x: 0, z: 78 }; // départ du vaisseau et de la caméra

const gap = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (ax: number, az: number, bx: number, bz: number) => Math.atan2(ax * bz - az * bx, ax * bx + az * bz);

// Distance d'un point au segment a-b.
export function away(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz;
  const t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L)) : 0;
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
}

// Zone de vol, comme dans Universe.tsx : centre des corps, distance du plus lointain + 70.
export function zone(discs: Disc[]) {
  const n = discs.length || 1;
  const c = { x: discs.reduce((s, d) => s + d.x, 0) / n, z: discs.reduce((s, d) => s + d.z, 0) / n };
  return { ...c, R: Math.max(0, ...discs.map(d => gap(d, c))) + 70 };
}

// Portes de départ possibles : sur un côté de l'écran au lancement, hors de l'axe du vaisseau
// et de la station. La meilleure de chaque côté, la plus dégagée d'abord.
function starts(discs: Disc[]): Pt[] {
  const found: { p: Pt; k: number }[] = [];
  for (const s of [-1, 1]) {
    let best: { p: Pt; k: number } | null = null;
    for (let deg = 27; deg <= 80; deg++) for (let D = 56; D <= 88; D += 4) {
      const a = (deg * Math.PI) / 180, p = { x: EYE.x + s * Math.sin(a) * D, z: EYE.z - Math.cos(a) * D };
      const free = Math.min(...discs.map(d => gap(p, d) - d.R));
      if (free < CLEAR || discs.some(d => away(d, SPAWN, p) < d.R + 3)) continue;
      const k = Math.min(free, 22) - Math.abs(deg - 31) - Math.abs(D - 68) * 0.1;
      if (!best || k > best.k) best = { p, k };
    }
    if (best) found.push(best);
  }
  return found.sort((a, b) => b.k - a.k).map(f => f.p);
}

interface Link { a: number; dx: number; dz: number; best: number; from: Link | null }

export function circuit(discs: Disc[]): Gate[] {
  const area = zone(discs), homes = starts(discs);
  for (const bend of BENDS) for (const n of COUNTS) {
    let best: { score: number; pts: Pt[] } | null = null;
    for (const home of homes) for (const way of [1, -1]) {
      const l = loop(discs, area, home, n, way, bend);
      if (l && (!best || l.score > best.score)) best = l;
    }
    if (best) return orient(best.pts);
  }
  return orient(ring(discs, area));
}

// Meilleure boucle de n portes dans un sens de rotation donné.
function loop(discs: Disc[], area: ReturnType<typeof zone>, home: Pt, n: number, way: number, max: number) {
  // La porte de départ fait à peu près face au vaisseau, pour donner envie de la franchir.
  const l0 = gap(home, SPAWN), nx = (home.x - SPAWN.x) / l0, nz = (home.z - SPAWN.z) / l0;
  const a0 = Math.atan2(home.z - area.z, home.x - area.x);
  // Places libres de chaque secteur ; le premier et le dernier sont la porte de départ.
  const rows: Pt[][] = [[home]];
  for (let i = 1; i < n; i++) {
    const row: Pt[] = [];
    for (const j of [-0.4, 0, 0.4]) for (let r = 40; r < area.R - CLEAR; r += 12) {
      const a = a0 + (way * (i + j) * Math.PI * 2) / n;
      const p = { x: area.x + Math.cos(a) * r, z: area.z + Math.sin(a) * r };
      if (discs.every(d => gap(p, d) >= d.R + CLEAR)) row.push(p);
    }
    rows.push(row);
  }
  rows.push([home]);

  // Pour chaque segment (a, b), le meilleur chemin qui finit par lui : le virage dépend des deux derniers.
  let links: Link[][] = [[{ a: 0, dx: nx, dz: nz, best: 0, from: null }]];
  for (let i = 1; i <= n; i++) {
    const next: Link[][] = [];
    for (const b of rows[i]) {
      const into: Link[] = [];
      for (let k = 0; k < rows[i - 1].length; k++) {
        if (!links[k].length) continue;
        const a = rows[i - 1][k], len = gap(a, b);
        if (len < MIN || len > MAX) continue;
        const dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
        // Le segment est prolongé des deux côtés : on sort large d'une porte, il ne faut pas y trouver un mur.
        const A = { x: a.x - dx * RUN, z: a.z - dz * RUN }, B = { x: b.x + dx * RUN, z: b.z + dz * RUN };
        let near = Infinity;
        for (const d of discs) if ((near = Math.min(near, away(d, A, B) - d.R)) < LANE) break;
        if (near < LANE) continue;
        if (i === n && Math.abs(turn(dx, dz, nx, nz)) > max) continue;
        const score = (near < NEAR ? 6 : 0) - Math.abs(len - IDEAL) * 0.06;
        let from: Link | null = null, best = -Infinity;
        for (const l of links[k]) {
          const bend = turn(l.dx, l.dz, dx, dz) * way;
          if (Math.abs(bend) > max) continue;
          // Un virage à contresens de la boucle vaut des points : c'est lui qui fait serpenter.
          const v = l.best + (bend < 0 ? Math.min(-bend, 0.8) * 14 : 0) - Math.max(0, Math.abs(bend) - 0.9) * 12;
          if (v > best) { best = v; from = l; }
        }
        if (from) into.push({ a: k, dx, dz, best: best + score, from });
      }
      next.push(into);
    }
    links = next;
  }
  let end: Link | null = null;
  for (const l of links[0]) if (!end || l.best > end.best) end = l;
  if (!end) return null;
  const pts: Pt[] = [], score = end.best;
  for (let i = n - 1, l: Link = end; i >= 0; i--) { pts.unshift(rows[i][l.a]); l = l.from!; }
  return { score, pts };
}

// Secours, si les corps ne laissent passer aucune boucle : un grand cercle autour de tous.
function ring(discs: Disc[], c: Pt): Pt[] {
  const n = 12, r = (Math.max(30, ...discs.map(d => gap(d, c) + d.R)) + CLEAR) / Math.cos(Math.PI / n);
  const a0 = Math.atan2(SPAWN.z - c.z, SPAWN.x - c.x);
  return Array.from({ length: n }, (_, k) => {
    const a = a0 + (k / n) * Math.PI * 2;
    return { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
  });
}

// Chaque porte est tournée selon la bissectrice de l'arrivée et du départ.
function orient(pts: Pt[]): Gate[] {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], la = gap(a, p), lb = gap(p, b);
    const x = (p.x - a.x) / la + (b.x - p.x) / lb, z = (p.z - a.z) / la + (b.z - p.z) / lb, l = Math.hypot(x, z) || 1;
    return { ...p, nx: x / l, nz: z / l };
  });
}

// Traversée du plan de la porte entre deux images : instant (0 à 1) si l'on est passé dedans, sinon -1.
export function through(g: Gate, a: Pt, b: Pt) {
  const da = (a.x - g.x) * g.nx + (a.z - g.z) * g.nz, db = (b.x - g.x) * g.nx + (b.z - g.z) * g.nz;
  if (da < 0 === db < 0) return -1;
  const t = da / (da - db), x = a.x + (b.x - a.x) * t - g.x, z = a.z + (b.z - a.z) * t - g.z;
  return x * x + z * z < RADIUS * RADIUS ? t : -1;
}
