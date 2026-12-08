// Modo peluche: pelo hecho con capas (shell texturing) sobre las piezas redondas de cada criatura,
// pelo que se mece con el movimiento y cabeza con rebote blandito.
/* global THREE */

import { STYLE } from './estilo.js';

// Solo la demo de peluches usa este estilo; en el juego normal siempre está apagado.
export const plush = { on: STYLE === 'peluche' };
if (STYLE === 'peluche') try { const v = localStorage.getItem('pokelucha-plush'); if (v !== null) plush.on = v === '1'; } catch (e) { /* sin almacenamiento */ }
export function setPlush(on) {
  plush.on = on;
  try { localStorage.setItem('pokelucha-plush', on ? '1' : '0'); } catch (e) { /* */ }
}

// Largo del pelo (en metros del juego) por criatura; 0 = sin pelo
const FUR = { brasadillo: 0.045, ajolin: 0.028, capibrote: 0.075, chispinguino: 0.04, bostezo: 0, topacio: 0.065 };
const SHELLS = 12;
const SUN = new THREE.Vector3(10, 26, 12).normalize();

const VS = `
uniform float uLen, uN, uFur; uniform vec3 uGrav;
varying vec3 vP, vN, vW; varying float vL;
void main() {
  float l = (float(gl_InstanceID) + 1.0) / uN;
  vec3 p = position + normal * uLen * l;
  vec4 w = modelMatrix * vec4(p, 1.0);
  w.xyz += uGrav * l * l * uFur * 3.0;
  vP = position; vN = normalize(mat3(modelMatrix) * normal); vW = w.xyz; vL = l;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FS = `
uniform vec3 uCol, uSun; uniform float uDen, uFlash;
varying vec3 vP, vN, vW; varying float vL;
float h(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main() {
  vec3 q = vP * uDen, id = floor(q); float r = h(id); vec3 f = fract(q) - 0.5;
  float len = 0.35 + 0.65 * r;
  if (vL > len) discard;
  if (length(f) > 0.8 * (1.0 - vL / len) + 0.06) discard;
  vec3 N = normalize(vN); float d = dot(N, uSun);
  float dif = max(d, 0.0) * 0.85 + 0.15 * (d * 0.5 + 0.5);
  float ao = mix(0.62, 1.0, pow(vL, 0.6));
  vec3 V = normalize(cameraPosition - vW); float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);
  vec3 col = uCol * (0.9 + 0.2 * r);
  vec3 c = col * (vec3(0.68, 0.72, 0.7) + vec3(1.05, 1.0, 0.94) * dif) * ao + col * rim * 0.35 * vL;
  gl_FragColor = vec4(mix(c, vec3(1.0), uFlash * 0.75), 1.0);
  #include <tonemapping_fragment>
}`;

const geoCache = new Map();
function shellGeo(g) {
  if (!geoCache.has(g)) {
    const ig = new THREE.InstancedBufferGeometry().copy(g);
    ig.instanceCount = SHELLS;
    geoCache.set(g, ig);
  }
  return geoCache.get(g);
}

// Añade pelo a las esferas con color sólido de una criatura recién construida.
// Devuelve [{ mesh, shell, c0, c1 }] para poder activarlo y desactivarlo.
export function addFur(parts, crId, sphereGeo) {
  const L = FUR[crId] || 0, list = [];
  if (!L) return list;
  const skip = new Set([parts.stars, parts.orb]);
  const walk = o => {
    if (skip.has(o)) return;
    for (const c of [...o.children]) walk(c);
    if (!o.isMesh || o.geometry !== sphereGeo) return;
    const m = o.material;
    if (!m || m.transparent || (m.emissiveIntensity > 0 && m.emissive && m.emissive.getHex() !== 0)) return;
    const hex = m.color.getHexString();
    if (hex === '141625' || hex === 'ffffff') return;
    const s = o.scale, avg = (s.x + s.y + s.z) / 3, mn = Math.min(s.x, s.y, s.z), mx = Math.max(s.x, s.y, s.z);
    if (avg < 0.09 || mn / mx < 0.3) return;
    const mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS,
      uniforms: {
        uLen: { value: L / avg }, uN: { value: SHELLS }, uFur: { value: L }, uGrav: { value: new THREE.Vector3(0, -0.3, 0) },
        uDen: { value: 40 * avg }, uCol: { value: m.color.clone() }, uSun: { value: SUN }, uFlash: { value: 0 },
      },
    });
    mat.userData.fur = true;
    o.material = m.clone(); // material propio para poder oscurecer la base sin tocar otras piezas
    const shell = new THREE.Mesh(shellGeo(sphereGeo), mat);
    shell.frustumCulled = false; shell.castShadow = false; shell.receiveShadow = false;
    o.add(shell);
    list.push({ mesh: o, shell, c0: m.color.clone(), c1: m.color.clone().multiplyScalar(0.62) });
  }
  walk(parts.root);
  // la cabeza gira desde el cuello, no desde los pies
  const neck = 0.95;
  parts.head.position.y = neck;
  for (const c of parts.head.children) c.position.y -= neck;
  return list;
}

// Ajustes por frame: activar/desactivar, pelo que se mece y cabeza blandita.
const clamp = (v, a) => Math.max(-a, Math.min(a, v));
export function plushFrame(P, e, dt) {
  if (!P.furList) return;
  if (P.plushOn !== plush.on) {
    P.plushOn = plush.on;
    for (const f of P.furList) { f.shell.visible = plush.on; f.mesh.material.color.copy(plush.on ? f.c1 : f.c0); }
    if (!plush.on) { P.head.rotation.x = 0; P.jx = P.jv = 0; }
    if (P.furMats) for (const m of P.furMats) m.uniforms.uFlash.value = 0;
  }
  if (!plush.on) return;
  if (!P.furMats) {
    P.furMats = [];
    P.root.traverse(o => { if (o.material && o.material.userData && o.material.userData.fur && !P.furMats.includes(o.material)) P.furMats.push(o.material); });
  }
  const g = new THREE.Vector3(-e.vx * 0.05, -0.35 - clamp(e.vy, 8) * 0.04, -e.vz * 0.05);
  for (const m of P.furMats) { m.uniforms.uGrav.value.copy(g); m.uniforms.uFlash.value = P.flash > 0 ? P.flash / 0.16 : 0; }
  // muelle en la cabeza: se bambolea al arrancar, frenar, saltar y aterrizar
  const k = Math.max(dt, 1 / 240);
  const fwd = e.vx * Math.sin(e.yaw) + e.vz * Math.cos(e.yaw);
  const acc = (fwd - (P.lf ?? fwd)) / k, accY = (e.vy - (P.lvy ?? e.vy)) / k;
  P.lf = fwd; P.lvy = e.vy;
  P.jv = (P.jv || 0) + (-(P.jx || 0) * 160 - (P.jv || 0) * 9 - clamp(acc, 60) * 0.05 + clamp(accY, 80) * 0.012) * k;
  P.jx = clamp((P.jx || 0) + P.jv * k, 0.45);
  P.head.rotation.x = P.jx;
}
