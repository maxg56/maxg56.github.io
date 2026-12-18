// Calcul d'itinéraire du pilote automatique, vu de dessus (plan x, z).
// Chaque corps céleste est un disque à éviter. On relie le départ à l'arrivée par
// des points posés autour de ces disques (graphe de visibilité), puis on garde
// le chemin le plus court qui ne coupe aucun disque (algorithme de Dijkstra).

export type Pt = { x: number; z: number };
export type Disc = { x: number; z: number; R: number };

const SIDES = 14;

// Le segment a-b passe-t-il à moins de R du centre c ?
function cuts(a: Pt, b: Pt, c: Disc) {
  const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz;
  const t = L ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / L)) : 0;
  const px = a.x + dx * t - c.x, pz = a.z + dz * t - c.z;
  return px * px + pz * pz < c.R * c.R;
}

const inside = (p: Pt, c: Disc) => (p.x - c.x) ** 2 + (p.z - c.z) ** 2 < c.R * c.R;

/**
 * Chemin de `from` jusqu'à un point situé à `stop` du centre de `goal`.
 * `discs` sont les obstacles (le disque de la cible compris, plus petit que `stop`).
 * Renvoie la liste des points de passage, sans le point de départ.
 */
export function route(from: Pt, goal: Pt, stop: number, discs: Disc[]): Pt[] {
  // Si l'on est déjà dans la marge d'un disque (au départ d'une planète), on le réduit
  // juste sous notre distance : on peut en sortir, mais pas le traverser.
  const obs = discs.map(d => inside(from, d) ? { ...d, R: Math.max(0, Math.hypot(from.x - d.x, from.z - d.z) - 0.5) } : d);
  const free = (a: Pt, b: Pt) => obs.every(d => !cuts(a, b, d));

  const nodes: Pt[] = [from];
  const goals = new Set<number>();
  // Points d'arrivée : un cercle autour de la cible, à la distance d'arrêt.
  const toward = Math.atan2(from.z - goal.z, from.x - goal.x);
  for (let k = 0; k < SIDES; k++) {
    const a = toward + (k / SIDES) * Math.PI * 2;
    const p = { x: goal.x + Math.cos(a) * stop, z: goal.z + Math.sin(a) * stop };
    if (!obs.some(d => inside(p, d))) { goals.add(nodes.length); nodes.push(p); }
  }
  // Points de contournement autour de chaque obstacle, juste à l'extérieur.
  for (const d of obs) {
    const r = d.R / Math.cos(Math.PI / SIDES) + 0.5;
    for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2;
      const p = { x: d.x + Math.cos(a) * r, z: d.z + Math.sin(a) * r };
      if (!obs.some(o => inside(p, o))) nodes.push(p);
    }
  }

  // Dijkstra, les arêtes sont testées au fur et à mesure.
  const n = nodes.length, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  dist[0] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) break;
    if (goals.has(u)) {
      const path: Pt[] = [];
      for (let i = u; i > 0; i = prev[i]) path.unshift(nodes[i]);
      return path;
    }
    done[u] = 1;
    for (let v = 1; v < n; v++) {
      if (done[v]) continue;
      const w = dist[u] + Math.hypot(nodes[v].x - nodes[u].x, nodes[v].z - nodes[u].z);
      if (w < dist[v] && free(nodes[u], nodes[v])) { dist[v] = w; prev[v] = u; }
    }
  }
  // Aucun chemin libre (cas très improbable) : on vise directement le point d'arrêt.
  const a = Math.atan2(from.z - goal.z, from.x - goal.x);
  return [{ x: goal.x + Math.cos(a) * stop, z: goal.z + Math.sin(a) * stop }];
}
