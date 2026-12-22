import { create } from 'zustand';
import { route } from '../universe/route';
import { commencer, declarer, libre } from './partie';

// Règles du combat contre les drones : aucun rendu ici, seulement des nombres dans le plan (x, z).
// La scène (DronesScene.tsx) appelle step() à chaque image, l'interface (Drones.tsx) lit useCombat.

export type Phase = 'repos' | 'combat' | 'victoire' | 'panne';
interface Combat {
  phase: Phase; wave: number; left: number; total: number; shield: number;
  boss: number;               // santé du meneur en dixièmes, 0 s'il n'est pas là
  far: boolean;               // le vaisseau s'éloigne de la zone
  msg: string;
  time: number; best: number | null; record: boolean;
}
export const SHIELD = 5, WAKE = 5; // points de bouclier ; coups pour réveiller la balise
const REST: Combat = { phase: 'repos', wave: 0, left: 0, total: 0, shield: SHIELD, boss: 0, far: false, msg: '', time: 0, best: null, record: false };
export const useCombat = create<Combat>(() => REST);
const set = (s: Partial<Combat>) => useCombat.setState(s);

// tokens : drones qui attaquent en même temps ; gap : pause entre deux attaques ; aim : durée de visée ;
// bolt : vitesse des projectiles ; lead : part d'anticipation du mouvement du vaisseau.
export const WAVES = [
  { n: 3, boss: false, hp: 3, tokens: 1, gap: 2.4, aim: 1.2, bolt: 25, lead: 0 },
  { n: 5, boss: false, hp: 3, tokens: 2, gap: 1.6, aim: 1, bolt: 29, lead: 0.35 },
  { n: 5, boss: true, hp: 3, tokens: 2, gap: 1.2, aim: 0.9, bolt: 32, lead: 0.6 },
];
const BOSS_HP = 20, FAR = 130, GONE = 170, REGEN_WAIT = 5, REGEN = 1.6;

// dort : accroché à l'épave ; eveil : se décroche ; mort : carcasse du meneur, qui reste après la victoire
type State = 'dort' | 'eveil' | 'mort' | 'arrive' | 'tourne' | 'vise' | 'ecarte' | 'fuite';
export interface Drone {
  on: boolean; boss: boolean; state: State; t: number; hp: number;
  x: number; y: number; z: number; vx: number; vz: number; h: number; bank: number; pitch: number;
  a: number; dir: number; R: number;  // place visée autour du vaisseau : angle, sens de rotation, distance
  charge: number;                     // 0 à 1 pendant la visée, pour l'œil rouge
  fold: number;                       // 1 : bras repliés, 0 : déployés
}
export interface Bolt { on: boolean; x: number; y: number; z: number; vx: number; vz: number; life: number }
export interface Disc { x: number; z: number; R: number; r: number } // R : encombrement à éviter, r : ce qui arrête les tirs
export interface Craft { x: number; y: number; z: number; h: number; v: number }
export interface Fx { kill: (d: Drone) => void; hurt: (b: Bolt) => void }

// Le dernier drone de la réserve est le meneur.
export const drones: Drone[] = Array.from({ length: 6 }, (_, i) => ({
  on: false, boss: i === 5, state: 'arrive', t: 0, hp: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, h: 0, bank: 0, pitch: 0, a: 0, dir: 1, R: 34, charge: 0, fold: 0,
}));
// En état de se battre : ni endormi, ni en train de partir
export const live = (d: Drone) => d.on && (d.state === 'arrive' || d.state === 'tourne' || d.state === 'vise' || d.state === 'ecarte');
// Arrive en altitude depuis l'espace profond : hors d'atteinte tant qu'il n'est pas descendu
export const reachable = (d: Drone, y: number) => live(d) && Math.abs(d.y - y) < 6;
export const bolts: Bolt[] = Array.from({ length: 40 }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vz: 0, life: 0 }));
export const game = { x: 0, z: 0, docked: false, won: false, hits: 0, calm: 0, time: 0, next: 0, between: 0, since: 0, regen: 0, grace: 0, msgT: 0 };

const KEY = 'drones-record';
function best(): number | null {
  try { const v = parseFloat(localStorage.getItem(KEY) ?? ''); return v > 0 ? v : null; } catch { return null; }
}
export const clock = (s: number) => s < 60 ? `${Math.floor(s)} s` : `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s`;

function say(msg: string, secs = 3.5) { game.msgT = secs; set({ msg }); }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Cherche où poser l'épave : bien visible depuis le départ, à côté d'un trajet fréquent du pilote automatique
 * sans le couper, avec de la place pour se battre. S'adapte si l'on ajoute des projets.
 */
export function place(bodies: Disc[], start: { x: number; z: number }) {
  const eye = { x: start.x, z: start.z + 22 }; // la caméra de poursuite, au lancement
  const away = (p: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }) => {
    const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
  };
  const discs = bodies.map(b => ({ x: b.x, z: b.z, R: b.R + 7 })); // mêmes marges que dans Universe.tsx
  const ways = bodies.map(b => [start, ...route(start, b, b.R + 12, discs)]);
  let best = { x: start.x - 60, z: start.z - 90 }, top = -Infinity;
  for (let deg = -42; deg <= 42; deg += 2) for (let D = 90; D <= 190; D += 4) {
    const a = (deg * Math.PI) / 180, p = { x: eye.x + Math.sin(a) * D, z: eye.z - Math.cos(a) * D };
    let room = 60, lane = 60;
    for (const b of bodies) room = Math.min(room, Math.hypot(p.x - b.x, p.z - b.z) - b.R);
    if (room < 18 || bodies.some(b => away(b, eye, p) < b.R * 0.9)) continue;
    for (const w of ways) for (let i = 1; i < w.length; i++) lane = Math.min(lane, away(p, w[i - 1], w[i]));
    if (lane < 17) continue;
    // Assez loin pour rester hors du circuit de la course d'anneaux, assez près pour que son feu se voie au lancement
    const score = Math.min(room, 33) - Math.max(0, lane - 26) * 0.5 - Math.abs(D - 174) * 0.3 - Math.max(0, 14 - Math.abs(deg));
    if (score > top) { top = score; best = p; }
  }
  return best;
}

// Accroche les drones de la première vague à l'épave.
export function dock() {
  game.docked = true;
  drones.slice(0, WAVES[0].n).forEach((d, i) => Object.assign(d, {
    on: true, state: 'dort', t: 0, x: game.x + (i - 1) * 6, y: 0, z: game.z, vx: 0, vz: 0, bank: 0, pitch: 0, charge: 0, fold: 1,
  }));
}

// Un tir touche la balise. Renvoie true quand elle réveille les drones.
export function hitBeacon() {
  if (!libre('drones')) return false;
  if (++game.hits < WAKE) {
    game.calm = 8;
    if (game.hits === 1) say('L\'épave réagit à vos tirs : des drones y dorment');
    return false;
  }
  start();
  return true;
}

export function start() {
  if (!commencer('drones')) return;
  // Ceux qui s'enfuient encore continuent leur route : spawn() les rappellera au besoin
  drones.forEach(d => { if (live(d)) d.on = false; });
  bolts.forEach(b => { b.on = false; });
  Object.assign(game, { hits: WAKE, time: 0, since: 0, regen: 0, grace: 0, between: game.docked ? 0.01 : 1.4 });
  set({ ...REST, phase: 'combat', wave: 1, left: WAVES[0].n, total: WAVES[0].n, best: best() });
  say(game.docked ? 'Les drones se réveillent' : 'Les drones reviennent', 4);
}

// Ils repartent pour de bon, vers l'espace profond.
function leave() {
  drones.forEach(d => { if (live(d) || d.state === 'eveil') { d.state = 'fuite'; d.t = 0; d.charge = 0; } });
  bolts.forEach(b => { b.on = false; });
}
export function stop(msg = '') {
  leave();
  game.hits = 0;
  set({ phase: 'repos', far: false });
  say(msg);
}
export function reset() {
  drones.forEach(d => { d.on = false; });
  bolts.forEach(b => { b.on = false; });
  Object.assign(game, { hits: 0, docked: false, won: false });
  useCombat.setState(REST);
}

function spawn(ship: Craft) {
  const { wave } = useCombat.getState(), W = WAVES[wave - 1];
  const pack = drones.filter((d, i) => (d.boss ? W.boss : i < W.n)), wake = game.docked;
  game.docked = false;
  pack.forEach((d, i) => {
    // La première vague se décroche de l'épave ; les autres surgissent de l'espace profond, devant le vaisseau
    // et en altitude, d'abord simples points lumineux. Un drone encore en fuite fait demi-tour.
    const back = d.on && d.state === 'fuite', a = ship.h + (i - (pack.length - 1) / 2) * 0.16, D = (d.boss ? 370 : 290) + (i % 3) * 22;
    if (!wake && !back) Object.assign(d, { x: ship.x - Math.sin(a) * D, y: ship.y + 14, z: ship.z - Math.cos(a) * D, vx: Math.sin(a) * 90, vz: Math.cos(a) * 90, h: a + Math.PI, bank: 0, pitch: 0 });
    Object.assign(d, {
      on: true, state: wake ? 'eveil' : 'arrive', t: wake ? -i * 0.45 : 0, hp: d.boss ? BOSS_HP : W.hp,
      a, dir: i % 2 ? 1 : -1, R: d.boss ? 42 : 30 + (i % 3) * 5, charge: 0, fold: wake ? 1 : 0,
    });
  });
  game.next = 1.6;
  set({ left: pack.length, total: pack.length, boss: W.boss ? 10 : 0 });
}

// Un tir du visiteur touche un drone. Renvoie true s'il est détruit.
export function hitDrone(d: Drone, dx: number, dz: number, fx: Fx) {
  d.hp--;
  d.vx += dx * (d.boss ? 3 : 9); d.vz += dz * (d.boss ? 3 : 9);
  if (d.boss) set({ boss: Math.max(0, Math.ceil((d.hp / BOSS_HP) * 10)) });
  if (d.hp > 0) {
    // Touché, il glisse de côté : il faut le suivre pour l'achever
    if (d.state === 'tourne' || d.state === 'arrive') d.a += d.dir * (d.boss ? 0.12 : 0.3);
    return false;
  }
  if (d.boss) { d.state = 'mort'; d.t = 0; d.charge = 0; d.vx *= 0.4; d.vz *= 0.4; } else d.on = false;
  fx.kill(d);
  const s = useCombat.getState(), left = s.left - 1;
  set({ left });
  if (left > 0) return true;
  bolts.forEach(b => { b.on = false; });
  if (s.wave < WAVES.length) {
    const n = WAVES[s.wave].n + (WAVES[s.wave].boss ? 1 : 0);
    game.between = 1.6;
    set({ wave: s.wave + 1, left: n, total: n, shield: Math.min(SHIELD, s.shield + 2) });
    say(s.wave + 1 === WAVES.length ? 'Dernière vague : leur meneur approche' : 'D\'autres réacteurs approchent', 4.5);
  } else {
    const time = game.time, record = s.best === null || time < s.best;
    if (record) try { localStorage.setItem(KEY, time.toFixed(1)); } catch { /* record non gardé */ }
    game.won = true;
    set({ phase: 'victoire', time, record, best: record ? time : s.best, msg: '', far: false });
  }
  return true;
}

function fire(d: Drone, ship: Craft, W: (typeof WAVES)[number]) {
  const T = Math.hypot(ship.x - d.x, ship.z - d.z) / W.bolt;
  const tx = ship.x - Math.sin(ship.h) * ship.v * T * W.lead, tz = ship.z - Math.cos(ship.h) * ship.v * T * W.lead;
  const a = Math.atan2(tx - d.x, tz - d.z);
  for (const k of d.boss ? [-0.26, 0, 0.26] : [0]) {
    const b = bolts.find(q => !q.on); if (!b) return;
    const sx = Math.sin(a + k), sz = Math.cos(a + k), nose = d.boss ? 5 : 3;
    Object.assign(b, { on: true, x: d.x + sx * nose, y: d.y, z: d.z + sz * nose, vx: sx * W.bolt, vz: sz * W.bolt, life: 3.6 });
  }
}

export function step(dt: number, ship: Craft, discs: Disc[], fx: Fx) {
  const s = useCombat.getState(), W = WAVES[Math.max(0, s.wave - 1)];
  if (s.msg && (game.msgT -= dt) <= 0) set({ msg: '' });
  if (s.phase === 'repos' && game.hits && (game.calm -= dt) <= 0) game.hits = 0;

  const away = Math.hypot(ship.x - game.x, ship.z - game.z);
  if (s.phase === 'combat') {
    if (away > GONE) { stop('Combat abandonné'); return; }
    if (away > FAR !== s.far) set({ far: away > FAR });
    game.time += dt; game.since += dt; game.grace -= dt;
    if (s.shield < SHIELD && game.since > REGEN_WAIT && (game.regen += dt) > REGEN) { game.regen = 0; set({ shield: s.shield + 1 }); }
    if (game.between > 0) { if ((game.between -= dt) <= 0) spawn(ship); }
    else if ((game.next -= dt) <= 0) attack(ship, W);
  } else if (s.phase !== 'repos' && away > GONE) stop();

  for (const d of drones) if (d.on) move(d, dt, ship, discs, W);
  spread(ship, discs);
  for (const b of bolts) {
    if (!b.on) continue;
    b.x += b.vx * dt; b.z += b.vz * dt; b.y += (ship.y - b.y) * Math.min(1, dt * 3); b.life -= dt;
    // Les planètes arrêtent les projectiles : on peut s'abriter derrière.
    if (b.life <= 0 || discs.some(c => (b.x - c.x) ** 2 + (b.z - c.z) ** 2 < c.r ** 2)) { b.on = false; continue; }
    if ((b.x - ship.x) ** 2 + (b.z - ship.z) ** 2 > 2.7 ** 2 || useCombat.getState().phase !== 'combat') continue;
    b.on = false;
    if (game.grace > 0) continue;
    const shield = useCombat.getState().shield - 1;
    game.since = 0; game.regen = 0; game.grace = 1;
    set({ shield });
    fx.hurt(b);
    if (shield <= 0) { leave(); set({ phase: 'panne', msg: '', far: false, time: game.time }); }
  }
}

// Donne la parole à un drone, de préférence devant le vaisseau, là où le visiteur le voit viser.
function attack(ship: Craft, W: (typeof WAVES)[number]) {
  let busy = 0, pick: Drone | null = null, top = -1;
  for (const d of drones) {
    if (!live(d)) continue;
    if (d.state === 'vise') busy++;
    const far = Math.hypot(d.x - ship.x, d.z - ship.z);
    if (d.state !== 'tourne' || far > 62) continue;
    const front = Math.abs(wrap(Math.atan2(ship.x - d.x, ship.z - d.z) - ship.h)) < 0.7;
    const score = Math.random() + (front ? 0.7 : 0) + (d.boss ? 0.3 : 0);
    if (score > top) { top = score; pick = d; }
  }
  if (!pick || busy >= W.tokens) { game.next = 0.25; return; }
  pick.state = 'vise'; pick.t = 0;
  game.next = W.gap * (0.8 + Math.random() * 0.4);
}

function move(d: Drone, dt: number, ship: Craft, discs: Disc[], W: (typeof WAVES)[number]) {
  d.t += dt;
  const dx = ship.x - d.x, dz = ship.z - d.z, far = Math.hypot(dx, dz) || 1;
  let wx = 0, wz = 0, face = Math.atan2(-dx, -dz);
  if (d.state === 'dort') return; // la scène le garde accroché à l'épave
  if (d.state === 'mort') {
    d.x += d.vx * dt; d.z += d.vz * dt; d.vx *= Math.exp(-0.5 * dt); d.vz *= Math.exp(-0.5 * dt);
    return;
  }
  if (d.state === 'fuite') {
    if (far > 460 || d.t > 12) { d.on = false; return; }
    const sp = Math.min(100, 24 + d.t * 32);
    wx = (-dx / far) * sp; wz = (-dz / far) * sp;
    d.y += (Math.min(1, d.t * 0.5) * 16) * dt;
    face = Math.atan2(-wx, -wz);
  } else if (d.state === 'eveil') {
    // L'œil s'allume, les bras s'ouvrent, puis il glisse vers sa place dans la formation, face au vaisseau
    if (d.t > 0.5) {
      d.fold = Math.max(0, d.fold - dt * 0.9);
      const i = drones.indexOf(d) - 1, ex = ship.x - game.x, ez = ship.z - game.z, e = Math.hypot(ex, ez) || 1;
      const fwd = Math.min(20, e * 0.45), gx = game.x + (ex / e) * fwd - (ez / e) * i * 13 - d.x, gz = game.z + (ez / e) * fwd + (ex / e) * i * 13 - d.z;
      wx = gx * 1.4; wz = gz * 1.4;
      d.y += (ship.y + (i ? 0 : 1.2) - d.y) * Math.min(1, dt * 1.6);
    }
    if (d.t > 3.1) { d.state = 'arrive'; d.t = 0; d.fold = 0; }
  } else {
    if (d.state === 'arrive' && far < d.R + 10) { d.state = 'tourne'; d.t = 0; d.a = Math.atan2(dx, dz); }
    if (d.state === 'tourne') d.a += d.dir * 0.28 * dt;
    if (d.state === 'ecarte' && d.t > 1.5) { d.state = 'tourne'; d.t = 0; }
    if (d.state === 'vise') {
      // Presque immobile pendant la visée : l'œil grossit, c'est le moment de l'abattre ou de bouger
      d.charge = Math.min(1, d.t / W.aim);
      if (d.t >= W.aim) {
        fire(d, ship, W);
        d.charge = 0; d.state = 'ecarte'; d.t = 0;
        d.dir = Math.random() < 0.5 ? -1 : 1;
        d.a += d.dir * (0.5 + Math.random() * 0.5);
        // Revient vers l'avant du vaisseau s'il s'en est trop éloigné : on le garde en vue
        const off = wrap(d.a - ship.h);
        if (Math.abs(off) > 1.6) d.a = ship.h + Math.sign(off) * (0.4 + Math.random() * 0.9);
      }
    } else {
      let gx = ship.x - Math.sin(d.a) * d.R, gz = ship.z - Math.cos(d.a) * d.R;
      for (const c of discs) { // place occupée par une planète : on vise son bord
        const ex = gx - c.x, ez = gz - c.z, e = Math.hypot(ex, ez) || 1;
        if (e < c.R + 4) { gx = c.x + (ex / e) * (c.R + 4); gz = c.z + (ez / e) * (c.R + 4); }
      }
      const ex = gx - d.x, ez = gz - d.z, e = Math.hypot(ex, ez) || 1;
      const sp = Math.min(e > 110 ? 90 : e > 45 ? 42 : 28, e * 1.3);
      // À l'approche, ils serpentent : on ne les abat pas tous de loin
      const weave = d.state === 'arrive' && e < 110 ? Math.sin(d.t * 2.1 + d.R) * 20 : 0;
      wx = (ex / e) * sp - (ez / e) * weave; wz = (ez / e) * sp + (ex / e) * weave;
      if (d.state === 'arrive' || d.state === 'ecarte' && d.t < 0.9) face = Math.atan2(-wx, -wz);
    }
    // Contourne les planètes : on remplace la composante qui rentre dedans par une dérive de côté
    if (d.y - ship.y < 20) for (const c of discs) {
      const ex = d.x - c.x, ez = d.z - c.z, e = Math.hypot(ex, ez) || 1, k = 1 - (e - c.R) / 14;
      const into = (wx * ex + wz * ez) / e;
      if (k <= 0 || into >= 0) continue;
      const side = wx * -ez + wz * ex >= 0 ? 1 : -1, q = Math.min(1, k) * -into;
      wx += (ex / e) * q + (-ez / e) * side * q; wz += (ez / e) * q + (ex / e) * side * q;
    }
    const high = Math.max(0, Math.min(14, (far - 85) * 0.15)); // plonge vers le plan de vol en approchant
    d.y += (ship.y + high + Math.sin(d.t * 1.7 + d.R) * 0.3 - d.y) * Math.min(1, dt * 1.8);
  }
  const k = Math.min(1, dt * (d.boss ? 1.8 : 2.6));
  d.vx += (wx - d.vx) * k; d.vz += (wz - d.vz) * k;
  d.x += d.vx * dt; d.z += d.vz * dt;
  const turn = wrap(face - d.h) * Math.min(1, dt * (d.boss ? 3.2 : 4.5));
  d.h += turn;
  // Comme le vaisseau du visiteur : il s'incline dans les virages et pique du nez en accélérant
  const sin = Math.sin(d.h), cos = Math.cos(d.h), lateral = d.vx * cos - d.vz * sin, push = -(wx - d.vx) * sin - (wz - d.vz) * cos;
  const lean = Math.max(-0.8, Math.min(0.8, (turn / Math.max(dt, 0.001)) * 0.28 - lateral * 0.035)), nose = Math.max(-0.3, Math.min(0.3, -push * 0.012));
  d.bank += (lean - d.bank) * Math.min(1, dt * 4); d.pitch += (nose - d.pitch) * Math.min(1, dt * 4);
}

// Personne ne se chevauche : drones entre eux, avec le vaisseau, avec les planètes.
function spread(ship: Craft, discs: Disc[]) {
  for (let i = 0; i < drones.length; i++) {
    const d = drones[i];
    if (!live(d) || d.y - ship.y > 12) continue;
    for (let j = 0; j < i; j++) {
      const o = drones[j];
      if (!live(o)) continue;
      const ex = d.x - o.x, ez = d.z - o.z, e = Math.hypot(ex, ez) || 0.01, min = d.boss ? 14 : 10;
      if (e >= min) continue;
      const p = ((min - e) * 0.35) / e;
      d.x += ex * p; d.z += ez * p; o.x -= ex * p; o.z -= ez * p;
    }
    push(d, ship.x, ship.z, d.boss ? 17 : 13, 0.2);
    for (const c of discs) push(d, c.x, c.z, c.R, 1);
  }
}
function push(d: Drone, x: number, z: number, min: number, k: number) {
  const ex = d.x - x, ez = d.z - z, e = Math.hypot(ex, ez) || 0.01;
  if (e < min) { d.x += (ex / e) * (min - e) * k; d.z += (ez / e) * (min - e) * k; }
}

declarer('drones', () => useCombat.getState().phase === 'combat', () => { if (useCombat.getState().phase !== 'repos') stop(); });
