import * as THREE from 'three';

// Bulle du bouclier, commune à la chasse aux astéroïdes et au combat contre les drones : visible seulement du côté touché, puis elle s'efface.
export const bubbleMat = () => new THREE.ShaderMaterial({
  uniforms: { k: { value: 0 }, dir: { value: new THREE.Vector3(0, 0, 1) } },
  vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  vW = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float k; uniform vec3 dir; varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main(){ float rim = pow(1.0 - abs(dot(vN, vV)), 2.0); float d = dot(vW, dir); float wave = smoothstep(0.25, 0.0, abs(d - (k * 2.0 - 1.0)));
  float a = (rim * 0.55 + wave * 0.35 + smoothstep(0.3, 1.0, d) * 0.4) * k; gl_FragColor = vec4(vec3(0.3, 0.62, 1.0) * a * 1.5, a); }`,
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
});
