// Les images du monolithe, dessinées par le processeur graphique. Aucune boucle : trois couches de fils
// et un bruit suffisent, pour rester fluide sur un téléphone.

const NOISE = `
float hash(float n){ return fract(sin(n * 91.345) * 47453.545); }
float hash2(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float n1(float x){ float i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
float n2(vec2 x){ vec2 i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }`;

// --- Le monolithe : noir absolu, trahi par ses arêtes ------------------------------
export const slabVert = `varying vec3 vP; varying vec3 vN; varying vec3 vW;
void main(){ vP = position; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const slabFrag = `uniform vec3 uHalf; uniform float uGlint; uniform float uK;
varying vec3 vP; varying vec3 vN; varying vec3 vW;
void main(){
  // Distance aux arêtes de la face, en unités du monde ; le trait garde au moins un pixel de large
  vec3 e = uHalf - abs(vP) + abs(vN) * 1e3;
  vec3 px = max(fwidth(vP), vec3(1e-4));
  vec3 wide = max(px * 1.1, vec3(0.05));
  vec3 thin = min(vec3(1.0), 0.05 / (px * 1.1) + 0.35);
  vec3 l = (1.0 - smoothstep(vec3(0.0), wide, e)) * thin;
  float top = step(0.0, vP.y), up = vP.y / uHalf.y * 0.5 + 0.5;
  // Le soleil est derrière : il ourle le sommet et le haut des côtés, puis se perd vers le bas
  float rim = max(l.x, l.z) * (0.08 + 0.5 * up * up) + l.y * mix(0.06, 0.85, top);
  // Reflet rare et lent qui remonte une seule arête
  float run = exp(-pow((up - uGlint) * 7.0, 2.0)) * step(0.0, vP.x) * l.x;
  vec3 v = normalize(cameraPosition - vW);
  float graze = pow(1.0 - abs(dot(v, normalize(cross(dFdx(vW), dFdy(vW))))), 5.0);
  vec3 c = vec3(1.0, 0.86, 0.68) * rim * (0.42 + 0.5 * uK) + vec3(1.0, 0.94, 0.86) * run * 3.2 + vec3(0.02, 0.03, 0.05) * graze;
  gl_FragColor = vec4(c, 1.0);
}`;

// --- Le voile : à l'approche, les étoiles pâlissent et une lueur monte derrière lui ----
export const veilVert = `varying vec3 vD;
void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const veilFrag = `uniform vec3 uDir; uniform float uK; uniform float uTime; varying vec3 vD; ${NOISE}
void main(){
  vec3 d = normalize(vD);
  vec2 a = normalize(d.xz), b = normalize(uDir.xz);
  float side = a.x * b.y - a.y * b.x, front = smoothstep(-0.1, 0.9, dot(a, b));
  float beam = exp(-side * side * 9.0) * front, core = exp(-side * side * 90.0) * front;
  float h = exp(-pow((d.y - 0.06) * 2.6, 2.0));
  // De longs rideaux verticaux, presque immobiles
  float cur = n1(side * 34.0 + uTime * 0.05) * 0.6 + n1(side * 90.0 - uTime * 0.07) * 0.4;
  vec3 c = mix(vec3(0.035, 0.05, 0.12), vec3(0.17, 0.10, 0.10), core) * beam * h * (0.45 + 0.75 * cur);
  gl_FragColor = vec4(c * uK, uK * (0.55 + 0.35 * beam));
}`;

// --- La traversée, en plein écran ----------------------------------------------------
export const tripVert = `varying vec2 vU; void main(){ vU = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
export const tripFrag = `varying vec2 vU;
uniform vec2 uRes; uniform float uTime; uniform float uGo; uniform float uRoll; uniform float uLight; uniform float uCalm;
uniform float uGrow; uniform float uFar; uniform float uBlack; uniform float uAlpha; uniform vec4 uDoor; uniform vec3 uCol[8];
${NOISE}
vec3 tint(float k){ k = fract(k) * 8.0; float i = floor(k), f = smoothstep(0.25, 0.75, fract(k));
  return mix(uCol[int(i)], uCol[int(mod(i + 1.0, 8.0))], f); }

// Même palette, en dégradé continu, pour les grandes nappes
vec3 soft(float k){ k = fract(k) * 8.0; float i = floor(k); return mix(uCol[int(i)], uCol[int(mod(i + 1.0, 8.0))], k - i); }

// Une couche de fils de lumière tendus le long d'une paroi. w : largeur d'un fil ; len : longueur des traînées.
vec3 threads(float u, float z, float id, float w, float len, float spd, float sharp, float fu, float hue){
  float c = floor(u / w), f = fract(u / w) - 0.5, r = hash(c + id * 57.0 + w * 313.0);
  float aa = 1.0 - smoothstep(0.25, 0.9, fu / w);            // au loin les fils se fondent, sans scintiller
  float s = n1((z + uGo * spd * (0.75 + 0.5 * r)) / len + r * 91.0);
  float on = smoothstep(0.42, 0.95, s);
  float body = exp(-f * f * sharp);
  return tint(hue + r * 0.34) * on * mix(0.32, body, aa);
}

vec3 corridor(vec2 p){
  float ca = cos(uRoll), sa = sin(uRoll);
  vec2 q = mat2(ca, -sa, sa, ca) * p;
  // Le couloir a la section du monolithe : 4 sur 9. Au bout, sa silhouette.
  vec2 r = vec2(2.0, 4.5) / max(abs(q), vec2(1e-4));
  float onY = step(r.y, r.x), t = min(r.x, r.y), z = t * 1.25;
  float u = mix(q.y, q.x, onY) * t, id = onY * 2.0 + step(0.0, mix(q.x, q.y, onY));
  float fu = t * 2.0 / uRes.y * 1.5;
  float hue = uTime * 0.035 + id * 0.11;
  // Nappes de couleur sur les parois ; les deux grandes portent la lumière, les deux petites restent dans l'ombre
  float flow = n2(vec2(u * 0.42 + id * 9.37, (z + uGo * 0.6) * 0.06)), veins = n2(vec2(u * 1.7 + id * 5.37, (z + uGo * 0.8) * 0.06));
  vec3 c = soft(hue + n2(vec2(u * 0.3 + id * 7.37, (z + uGo * 0.6) * 0.03)) * 0.5) * smoothstep(0.25, 0.95, flow) * (0.35 + 0.65 * veins) * 0.95;
  c += threads(u, z, id, 0.62, 15.0, 0.8, 16.0, fu, hue) * 0.4;
  c += threads(u + 0.13, z, id + 4.0, 0.21, 11.0, 1.0, 34.0, fu, hue + 0.18) * 1.25;
  c += threads(u + 0.05, z, id + 8.0, 0.075, 17.0, 1.15, 22.0, fu, hue + 0.4) * 0.45;
  // L'ombre des angles, la brume au loin
  float corner = smoothstep(0.0, 1.5, mix(4.5, 2.0, onY) - abs(u));
  c *= mix(0.06, 1.0, corner) * mix(1.0, 0.3, onY) * smoothstep(0.6, 3.6, z);
  float mist = exp(-z / 34.0);
  vec3 glow = mix(tint(hue + 0.2), vec3(1.0, 0.93, 0.84), 0.55);
  c = c * mist + glow * (1.0 - mist) * (1.0 - mist) * 1.05;
  // La silhouette, nette, dans la lumière du fond
  vec2 far = abs(q) - vec2(2.0, 4.5) * 1.25 / uFar;
  float edge = max(far.x, far.y), aa = 2.0 / uRes.y;
  return c * smoothstep(-aa, aa, edge);
}

// Le calme : une mer sans vent, une éclipse, et lui.
vec3 sky(vec2 p){
  float h = max(p.y, 0.0);
  vec3 c = mix(vec3(0.44, 0.25, 0.20), vec3(0.075, 0.085, 0.16), smoothstep(0.0, 0.55, h));
  c = mix(c, vec3(0.012, 0.015, 0.035), smoothstep(0.35, 1.5, h));
  c += vec3(0.55, 0.36, 0.24) * exp(-h * 9.0) * exp(-p.x * p.x * 0.9) * 0.55;
  // Astre éteint, cerclé d'un fil de lumière plus vif en bas
  vec2 o = p - vec2(0.0, 0.86); float d = length(o), R = 0.36;
  float low = 0.5 - 0.5 * o.y / max(d, 1e-3);
  c = mix(c, vec3(0.008, 0.009, 0.018), smoothstep(R + 0.004, R - 0.004, d));
  c += vec3(1.0, 0.85, 0.68) * (exp(-abs(d - R) * 190.0) * (0.12 + 1.5 * low * low * low) + step(R, d) * exp(-(d - R) * 7.0) * 0.13 * (0.3 + low));
  return c;
}
vec3 calm(vec2 p){
  p.y += 0.2;                                               // ligne d'horizon
  float sea = step(p.y, 0.0), y = abs(p.y), depth = 1.0 / (y + 0.035);
  vec2 m = vec2(p.x, y);
  float wave = n2(vec2(p.x * depth * 1.3, depth * 2.2 + uTime * 0.22)) - 0.5;
  m.x += sea * wave * 0.05 * smoothstep(0.0, 0.25, y);
  m.y += sea * wave * 0.16 * smoothstep(0.0, 0.3, y);
  vec3 c = sky(m);
  // Quelques fils dressés, souvenir du couloir
  float k = p.x * 7.0, r = hash(floor(k) + 3.0), f = fract(k) - 0.5 - (r - 0.5) * 0.6, len = 0.15 + 0.8 * hash(floor(k) + 40.0);
  float w = 2.2 / uRes.y * 7.0;
  c += tint(r) * exp(-f * f / (w * w)) * smoothstep(len, 0.0, m.y) * step(0.45, r) * 0.34 * (0.7 + 0.3 * sin(uTime * 0.6 + r * 40.0));
  c *= mix(1.0, 0.8 - 0.4 * smoothstep(0.0, 0.8, y), sea);
  // Le monolithe et son reflet ; à la fin il grandit jusqu'à tout recouvrir
  vec2 s = vec2(0.1422, 0.64) * uGrow;
  float aa = 1.5 / uRes.y, soft = mix(aa, 0.02 + y * 0.03, sea);
  float d = max(abs(m.x) - s.x, m.y - s.y);
  float line = (1.0 - sea) * exp(-abs(d) * uRes.y * 0.55) * smoothstep(0.0, s.y, m.y) * smoothstep(1.6, 1.0, uGrow);
  c = mix(c, vec3(0.001), smoothstep(soft, -soft, d) * mix(1.0, 0.9, sea));
  return c + vec3(1.0, 0.86, 0.7) * line * 0.5;
}

void main(){
  vec2 asp = vec2(uRes.x / uRes.y, 1.0), p = vU * asp;
  // Sur un écran étroit, on recule un peu pour garder la scène entière
  float zoom = max(1.0, 0.95 / asp.x);
  vec3 c = vec3(0.0);
  p *= min(zoom, 1.35);
  // Le bout du couloir vient se poser exactement là où se dresse le monolithe de la scène calme
  float lift = 0.12 * clamp((74.0 / uFar - 1.0) / 3.2, 0.0, 1.0);
  if (uCalm < 1.0) c += corridor(p - vec2(0.0, lift)) * uLight * (1.0 - uCalm);
  if (uCalm > 0.0) c += calm(p) * uCalm;
  c *= 1.0 - uBlack;
  // La porte : le noir du monolithe s'ouvre et recouvre l'écran
  vec2 e = abs(vU * asp - uDoor.xy * asp) - uDoor.zw;
  float door = smoothstep(1.5 / uRes.y, -1.5 / uRes.y, max(e.x, e.y));
  gl_FragColor = vec4(c, uAlpha * door);
}`;
