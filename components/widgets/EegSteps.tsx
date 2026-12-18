// Les quatre étapes du traitement EEG de Total Perspective Vortex, dessinées avec un signal simulé.
const inBand = (t: number) => Math.sin(10 * t) * 0.5 * (1 + 0.6 * Math.sin(t * 1.3)) + Math.sin(22 * t) * 0.22;
const noise = (t: number) => Math.sin(1.7 * t) * 0.8 + Math.sin(52 * t + 1) * 0.35 + Math.sin(71 * t) * 0.25;
const A = '#529cca', B = '#ffa344';

function line(f: (t: number) => number, y: number, amp: number) {
  let d = '';
  for (let x = 0; x <= 300; x++) d += `${x ? 'L' : 'M'}${x} ${(y + f(x / 48) * amp).toFixed(1)}`;
  return d;
}
const dots = (cx: number, cy: number, s: number) => Array.from({ length: 16 }, (_, i) => {
  const a = i * 2.4 + s, r = 6 + i * 2.1;
  return [cx + Math.cos(a) * r * 1.3, cy + Math.sin(a) * r * 0.9];
});

const STEPS = [
  { t: 'Signal brut', d: 'Plusieurs électrodes, beaucoup de bruit', svg: <path d={line(t => inBand(t) + noise(t), 65, 28)} stroke={B} /> },
  { t: 'Filtre 7–30 Hz', d: 'Garde les rythmes mu et bêta, liés au mouvement', svg: <path d={line(inBand, 65, 46)} stroke={A} /> },
  {
    t: '6 composantes CSP', d: 'Trois filtres spatiaux par classe',
    svg: <>{[0, 1, 2, 3, 4, 5].map(i => <path key={i} strokeWidth={2} stroke={i < 3 ? A : B}
      d={line(t => inBand(t + i * 2.1) * (i < 3 ? 1.2 - i * 0.3 : 0.5 + (i - 3) * 0.3), 16 + i * 19.5, 9)} />)}</>,
  },
  {
    t: 'Classifieur LDA', d: 'Comparé à SVM, forêt aléatoire et régression logistique', meet: true,
    svg: <>{dots(88, 84, 0).map(([x, y], i) => <circle key={`a${i}`} cx={x} cy={y} r={5} fill={A} stroke="none" />)}
      {dots(212, 46, 1).map(([x, y], i) => <circle key={`b${i}`} cx={x} cy={y} r={5} fill={B} stroke="none" />)}
      <path d="M118 0L182 130" stroke="rgba(255,255,255,.85)" strokeWidth={2.5} strokeDasharray="6 5" /></>,
  },
];

export default function EegSteps() {
  return (
    <ol className="steps">
      {STEPS.map(s => (
        <li key={s.t}>
          <svg viewBox="0 0 300 130" preserveAspectRatio={s.meet ? 'xMidYMid meet' : 'none'} aria-hidden="true" fill="none" strokeWidth={2.5} strokeLinejoin="round">{s.svg}</svg>
          <b>{s.t}</b><span>{s.d}</span>
        </li>
      ))}
    </ol>
  );
}
