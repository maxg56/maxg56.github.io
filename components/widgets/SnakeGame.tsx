'use client';
import { useEffect, useRef, useState } from 'react';

// Rejoue le projet Python learn2slither : mêmes règles, même vision en 16 bits,
// et les vraies Q-tables entraînées (data/learn2slither-models.json).
type Cell = [number, number];
type Models = Record<string, Record<string, number[]>>;
type Game = { snake: Cell[]; green: Cell[]; red: Cell[]; dead: boolean; idle: number };

const N = 10, STALL = 4 * N * N;
const MOVES: Cell[] = [[-1, 0], [0, -1], [1, 0], [0, 1]];
const NAMES = ['Haut', 'Gauche', 'Bas', 'Droite'];
const LEVELS = [1, 10, 100, 1000];
const rnd = (n: number) => Math.floor(Math.random() * n);
const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const has = (l: Cell[], c: Cell) => l.some(x => same(x, c));
const inside = ([r, c]: Cell) => r >= 0 && c >= 0 && r < N && c < N;

function newGame(): Game {
  const g: Game = { snake: [], green: [], red: [], dead: false, idle: 0 };
  while (!g.snake.length) {
    const [dr, dc] = MOVES[rnd(4)], h: Cell = [rnd(N), rnd(N)];
    const body = [0, 1, 2].map(i => [h[0] - i * dr, h[1] - i * dc] as Cell);
    if (body.every(inside)) g.snake = body;
  }
  spawn(g, g.green); spawn(g, g.green); spawn(g, g.red);
  return g;
}
function spawn(g: Game, list: Cell[]) {
  const free: Cell[] = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++)
    if (!has(g.snake, [r, c]) && !has(g.green, [r, c]) && !has(g.red, [r, c])) free.push([r, c]);
  if (free.length) list.push(free[rnd(free.length)]);
}
function ray(g: Game, [dr, dc]: Cell) {
  const out: Cell[] = [];
  let [r, c] = g.snake[0];
  while (inside([(r += dr), (c += dc)])) out.push([r, c]);
  return out;
}
function qvalues(g: Game, table: Record<string, number[]>) {
  const key = MOVES.map(m => {
    const cells = ray(g, m), near = cells[0];
    return [!near || has(g.snake, near), cells.some(c => has(g.green, c)), cells.some(c => has(g.red, c)), !!near && has(g.red, near)]
      .map(Number).join('');
  }).join('');
  return table[key] ?? [0, 0, 0, 0];
}
function step(g: Game, a: number) {
  const [dr, dc] = MOVES[a], h: Cell = [g.snake[0][0] + dr, g.snake[0][1] + dc];
  const grows = has(g.green, h);
  if (!inside(h) || has(grows ? g.snake : g.snake.slice(0, -1), h)) { g.dead = true; return; }
  g.snake.unshift(h);
  g.idle = grows ? 0 : g.idle + 1;
  if (grows) { g.green = g.green.filter(c => !same(c, h)); spawn(g, g.green); return; }
  g.snake.pop();
  if (has(g.red, h)) {
    g.red = g.red.filter(c => !same(c, h));
    g.snake.pop();
    spawn(g, g.red);
    if (!g.snake.length) { g.snake = [h]; g.dead = true; }
  }
  if (g.idle >= STALL) g.dead = true;
}

function draw(cv: HTMLCanvasElement, g: Game) {
  const x = cv.getContext('2d')!, W = cv.width, s = W / N;
  const mid = ([r, c]: Cell): [number, number] => [(c + 0.5) * s, (r + 0.5) * s];
  x.fillStyle = '#1b1b1c'; x.fillRect(0, 0, W, W);
  x.fillStyle = '#222224';
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if ((r + c) % 2) x.fillRect(c * s, r * s, s, s);
  x.fillStyle = 'rgba(35,131,226,.14)';
  if (!g.dead) MOVES.forEach(m => ray(g, m).forEach(([r, c]) => x.fillRect(c * s, r * s, s, s)));
  const apple = (cell: Cell, color: string) => {
    const [cx, cy] = mid(cell);
    x.shadowColor = color; x.shadowBlur = s * 0.5;
    x.fillStyle = color; x.beginPath(); x.arc(cx, cy, s * 0.28, 0, 7); x.fill();
    x.shadowBlur = 0;
  };
  g.green.forEach(c => apple(c, '#4dab9a'));
  g.red.forEach(c => apple(c, '#e16259'));
  const pts = g.snake.map(mid);
  x.strokeStyle = g.dead ? '#4a4a4c' : '#e9e9e4'; x.lineWidth = s * 0.62; x.lineCap = x.lineJoin = 'round';
  x.shadowColor = 'rgba(255,255,255,.35)'; x.shadowBlur = g.dead ? 0 : s * 0.25;
  x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
  if (pts.length === 1) x.lineTo(pts[0][0] + 0.1, pts[0][1]);
  x.stroke(); x.shadowBlur = 0;
  const [hx, hy] = pts[0], d = pts[1] ? [Math.sign(hx - pts[1][0]), Math.sign(hy - pts[1][1])] : [1, 0];
  [-1, 1].forEach(k => {
    const ex = hx + d[0] * s * 0.08 - d[1] * k * s * 0.15, ey = hy + d[1] * s * 0.08 + d[0] * k * s * 0.15;
    x.fillStyle = '#2383e2'; x.beginPath(); x.arc(ex, ey, s * 0.11, 0, 7); x.fill();
    x.fillStyle = '#0b0b0c'; x.beginPath(); x.arc(ex + d[0] * s * 0.04, ey + d[1] * s * 0.04, s * 0.055, 0, 7); x.fill();
  });
}

export default function SnakeGame() {
  const cv = useRef<HTMLCanvasElement>(null);
  const [models, setModels] = useState<Models | null>(null);
  const [level, setLevel] = useState(1000);
  const [paused, setPaused] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hud, setHud] = useState({ len: 3, best: 3, q: [0, 0, 0, 0], a: -1 });
  const game = useRef<Game | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => { import('@/data/learn2slither-models.json').then(m => setModels(m.default as Models)); }, []);

  useEffect(() => {
    const c = cv.current;
    if (!models || !c) return;
    const table = models[String(level)];
    let g = (game.current = newGame()), best = 3, hold = 0;
    const show = (q: number[], a: number) => {
      best = Math.max(best, g.snake.length);
      setHud({ len: g.snake.length, best, q, a });
      draw(c, g);
    };
    const ro = new ResizeObserver(() => { c.width = c.height = Math.round(c.clientWidth * Math.min(devicePixelRatio || 1, 2)); draw(c, g); });
    ro.observe(c);
    show(qvalues(g, table), -1);
    const id = setInterval(() => {
      if (pausedRef.current || document.hidden) return;
      if (g.dead) { if (++hold > 6) { hold = 0; g = game.current = newGame(); show(qvalues(g, table), -1); } return; }
      const q = qvalues(g, table), top = Math.max(...q), picks = [0, 1, 2, 3].filter(i => q[i] === top);
      const a = picks[rnd(picks.length)];
      step(g, a);
      show(q, a);
    }, 150);
    return () => { clearInterval(id); ro.disconnect(); };
  }, [models, level]);

  return (
    <div className="game">
      <canvas ref={cv} id="board" role="img" aria-label="Un serpent se déplace sur un plateau de 10 cases sur 10 et cherche des pommes vertes." />
      <div className="gpanel">
        <fieldset>
          <legend>Parties d'entraînement</legend>
          <div className="levels">
            {LEVELS.map(n => (
              <button key={n} type="button" aria-pressed={n === level} onClick={() => setLevel(n)}>{n.toLocaleString('fr-FR')}</button>
            ))}
          </div>
        </fieldset>
        <dl className="score">
          <div><dt>Longueur</dt><dd>{hud.len}</dd></div>
          <div><dt>Record</dt><dd>{hud.best}</dd></div>
        </dl>
        <div>
          <p className="small">Valeur estimée de chaque direction</p>
          <div className="q">
            {NAMES.map((n, i) => (
              <div key={n} className={i === hud.a ? 'on' : ''}><span>{n}</span><span>{Math.round(hud.q[i]).toString().replace(/^-0$/, '0').replace('-', '−')}</span></div>
            ))}
          </div>
        </div>
        <button type="button" onClick={() => setPaused(p => !p)}>{paused ? 'Lecture' : 'Pause'}</button>
      </div>
    </div>
  );
}
