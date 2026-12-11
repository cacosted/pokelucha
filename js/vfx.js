// Efectos visuales: partículas con brillo, rayos, lianas, grietas, estelas y avisos con símbolo.
// Todo se dibuja con código: ni imágenes ni sprites de otros juegos.
/* global THREE */
import { look } from './pixel.js';

const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const CAP = isTouch ? 500 : 1000;   // partículas por sistema
const GCAP = isTouch ? 8 : 16;      // copias fantasma a la vez
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
const TAU = Math.PI * 2;

let scene, camera, renderer, light = null;
const bufSize = new THREE.Vector2();

// ---------- atlas de formas (4 x 2 casillas) ----------
export const SH = { glow: 0, spark: 1, leaf: 2, smoke: 3, square: 4, rock: 5, disc: 6, flame: 7 };
function makeAtlas() {
  const C = 128, cv = document.createElement('canvas'); cv.width = C * 4; cv.height = C * 2;
  const g = cv.getContext('2d');
  const cell = (i, f) => { g.save(); g.translate((i % 4) * C + C / 2, Math.floor(i / 4) * C + C / 2); g.beginPath(); g.rect(-C / 2, -C / 2, C, C); g.clip(); f(); g.restore(); };
  const rad = (x, y, r, stops) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); for (const [o, c] of stops) gr.addColorStop(o, c); return gr; };
  const poly = (pts, stroke) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); stroke ? g.stroke() : g.fill(); };
  cell(0, () => { g.fillStyle = rad(0, 0, 63, [[0, 'rgba(255,255,255,1)'], [0.22, 'rgba(255,255,255,0.8)'], [0.55, 'rgba(255,255,255,0.25)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(-64, -64, 128, 128); });
  cell(1, () => {
    g.fillStyle = rad(0, 0, 42, [[0, 'rgba(255,255,255,0.85)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(-64, -64, 128, 128);
    g.fillStyle = '#fff';
    poly(Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4, r = i % 2 ? 9 : 61; return [Math.cos(a) * r, Math.sin(a) * r]; }));
  });
  cell(2, () => {
    g.rotate(-0.6); g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(0, -56); g.quadraticCurveTo(42, -8, 0, 56); g.quadraticCurveTo(-42, -8, 0, -56); g.fill();
    g.strokeStyle = 'rgba(110,110,110,0.9)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -44); g.lineTo(0, 54); g.stroke();
    g.lineWidth = 3;
    for (const y of [-18, 2, 22]) { g.beginPath(); g.moveTo(0, y + 8); g.lineTo(15, y - 6); g.moveTo(0, y + 8); g.lineTo(-15, y - 6); g.stroke(); }
  });
  cell(3, () => {
    for (const [x, y, r] of [[-16, 8, 36], [17, 10, 33], [0, -14, 38], [4, 16, 30]])
      { g.fillStyle = rad(x, y, r, [[0, 'rgba(255,255,255,0.6)'], [0.6, 'rgba(255,255,255,0.3)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(-64, -64, 128, 128); }
  });
  cell(4, () => { g.fillStyle = '#fff'; g.fillRect(-46, -46, 92, 92); });
  cell(5, () => {
    const pts = [[-40, -30], [-6, -52], [38, -34], [52, 6], [22, 46], [-30, 42], [-54, 6]];
    g.fillStyle = '#fff'; poly(pts);
    g.fillStyle = 'rgba(0,0,0,0.3)'; poly([[52, 6], [22, 46], [-30, 42], [-8, 8]]);
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 6; poly(pts, true);
  });
  cell(6, () => { g.fillStyle = rad(-10, -12, 70, [[0, '#ffffff'], [0.65, '#f0f0f0'], [1, '#c8c8c8']]); g.beginPath(); g.arc(0, 0, 58, 0, TAU); g.fill(); });
  cell(7, () => {
    g.fillStyle = rad(0, 20, 62, [[0, 'rgba(255,255,255,1)'], [0.55, 'rgba(255,255,255,0.85)'], [1, 'rgba(255,255,255,0)']]);
    g.beginPath(); g.moveTo(0, -62); g.bezierCurveTo(30, -18, 50, 22, 0, 58); g.bezierCurveTo(-50, 22, -30, -18, 0, -62); g.fill();
  });
  const t = new THREE.CanvasTexture(cv);
  t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  return t;
}

const VS = `
attribute vec3 pcol; attribute float alpha, size, shape, rot;
uniform float uH;
varying vec3 vC; varying float vA, vS, vR;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = size * projectionMatrix[1][1] * 0.5 * uH / max(0.2, -mv.z);
  vC = pcol; vA = alpha; vS = shape; vR = rot;
}`;
const FS = `
uniform sampler2D map;
varying vec3 vC; varying float vA, vS, vR;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float c = cos(vR), s = sin(vR);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) * 1.414 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) discard;
  float col = mod(vS, 4.0), row = floor(vS / 4.0 + 0.01);
  vec4 t = texture2D(map, vec2((col + p.x) / 4.0, 1.0 - (row + p.y) / 2.0));
  gl_FragColor = vec4(vC * t.rgb, t.a * vA);
  if (gl_FragColor.a < 0.01) discard;
}`;

function makeSystem(atlas, blending, order) {
  const geo = new THREE.BufferGeometry();
  const A = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(CAP * n), n); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); return a; };
  const S = { geo, list: [], pos: A(3, 'position'), col: A(3, 'pcol'), al: A(1, 'alpha'), sz: A(1, 'size'), sh: A(1, 'shape'), rot: A(1, 'rot') };
  S.mat = new THREE.ShaderMaterial({ uniforms: { map: { value: atlas }, uH: { value: 800 } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending });
  S.pts = new THREE.Points(geo, S.mat); S.pts.frustumCulled = false; S.pts.renderOrder = order;
  geo.setDrawRange(0, 0);
  return S;
}
let ADD, NORM;

// ---------- colores ----------
const cCache = new Map();
const col = c => { if (c && c.isColor) return c; let v = cCache.get(c); if (!v) { v = new THREE.Color(c); cCache.set(c, v); } return v; };

// ---------- partícula genérica ----------
// o: x y z, vx vy vz, life, s0 s1 (tamaño en unidades del mundo), c0 c1, a (opacidad), g (gravedad), drag,
//    sh (forma), rot, spin, add (brillo aditivo), fi/fo (entrada/salida), dl (retraso), floor (rebota), hx (hélice)
export function P(o) {
  const S = o.add ? ADD : NORM;
  if (!S) return;
  if (S.list.length >= CAP) S.list.splice(0, 1);
  let sh = o.sh || 0;
  if (look.pixel && (sh === SH.glow || sh === SH.smoke || sh === SH.disc || sh === SH.flame)) sh = SH.square;
  const c0 = col(o.c0 || '#ffffff'), c1 = col(o.c1 || o.c0 || '#ffffff');
  S.list.push({
    x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0,
    t: 0, life: o.life || 0.5, s0: o.s0 || 0.3, s1: o.s1 === undefined ? (o.s0 || 0.3) : o.s1,
    c0, c1, a: o.a === undefined ? 1 : o.a, g: o.g || 0, drag: o.drag || 0, sh,
    rot: o.rot === undefined ? (sh === SH.flame ? 0 : Math.random() * TAU) : o.rot, spin: o.spin || 0,
    fi: o.fi || 0.06, fo: o.fo || 1.6, dl: o.dl || 0, floor: o.floor, hx: o.hx || null,
  });
}

function stepSystem(S, dt) {
  const L = S.list;
  let n = 0;
  for (let i = 0; i < L.length; i++) {
    const p = L[i];
    if (p.dl > 0) { p.dl -= dt; L[n++] = p; continue; }
    p.t += dt;
    if (p.t >= p.life) continue;
    if (p.hx) {
      const h = p.hx; h.s += h.v * dt; h.th += h.w * dt;
      const r = h.r0 + (h.r1 - h.r0) * Math.min(1, h.s / h.len), c = Math.cos(h.th) * r, s = Math.sin(h.th) * r;
      p.x = h.ox + h.a[0] * h.s + h.u[0] * c + h.v2[0] * s;
      p.y = h.oy + h.a[1] * h.s + h.u[1] * c + h.v2[1] * s;
      p.z = h.oz + h.a[2] * h.s + h.u[2] * c + h.v2[2] * s;
    } else {
      p.vy -= p.g * dt;
      if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; p.vz *= f; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy = Math.abs(p.vy) * 0.35; p.vx *= 0.6; p.vz *= 0.6; p.spin *= 0.6; }
    }
    p.rot += p.spin * dt;
    L[n++] = p;
  }
  L.length = n;
  const pos = S.pos.array, cl = S.col.array, al = S.al.array, sz = S.sz.array, sh = S.sh.array, rt = S.rot.array;
  let j = 0;
  for (const p of L) {
    if (p.dl > 0) continue;
    const k = p.t / p.life;
    pos[j * 3] = p.x; pos[j * 3 + 1] = p.y; pos[j * 3 + 2] = p.z;
    cl[j * 3] = p.c0.r + (p.c1.r - p.c0.r) * k; cl[j * 3 + 1] = p.c0.g + (p.c1.g - p.c0.g) * k; cl[j * 3 + 2] = p.c0.b + (p.c1.b - p.c0.b) * k;
    al[j] = p.a * Math.min(1, k / p.fi) * (1 - Math.pow(k, p.fo));
    sz[j] = p.s0 + (p.s1 - p.s0) * k;
    sh[j] = p.sh; rt[j] = p.rot;
    j++;
  }
  S.geo.setDrawRange(0, j);
  for (const a of [S.pos, S.col, S.al, S.sz, S.sh, S.rot]) a.needsUpdate = true;
}

// ---------- rayos (cintas que miran a la cámara) ----------
const bolts = [];
function jag(a, b, disp, depth) {
  let pts = [a, b], d = disp;
  for (let i = 0; i < depth; i++) {
    const np = [];
    for (let j = 0; j < pts.length - 1; j++) {
      const p = pts[j], q = pts[j + 1];
      np.push(p, [(p[0] + q[0]) / 2 + rnd(d), (p[1] + q[1]) / 2 + rnd(d), (p[2] + q[2]) / 2 + rnd(d)]);
    }
    np.push(pts[pts.length - 1]); pts = np; d *= 0.55;
  }
  return pts;
}
const tv = new THREE.Vector3(), vv = new THREE.Vector3(), sv = new THREE.Vector3();
function stripGeo(pts, w, geo) {
  const n = pts.length, pos = new Float32Array(n * 6), idx = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], p = pts[i];
    tv.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    vv.set(camera.position.x - p[0], camera.position.y - p[1], camera.position.z - p[2]);
    sv.crossVectors(tv, vv).normalize();
    const ww = w * 0.5 * (i === 0 || i === n - 1 ? 0.35 : 1);
    pos.set([p[0] + sv.x * ww, p[1] + sv.y * ww, p[2] + sv.z * ww, p[0] - sv.x * ww, p[1] - sv.y * ww, p[2] - sv.z * ww], i * 6);
    if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  geo = geo || new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return geo;
}
export function bolt(a, b, color = '#ffe14a', w = 0.1, life = 0.22, branches = 2, jagK = 0.22) {
  const disp = Math.min(2.2, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * jagK);
  const mk = (wm, c, blend, op) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: blend }));
    m.frustumCulled = false; m.renderOrder = 7; m.userData.w = w * wm; scene.add(m); return m;
  };
  const B = { a, b, disp, t: 0, life, re: 0, layers: [mk(4, color, THREE.AdditiveBlending, 0.4), mk(2, '#ffc400', THREE.NormalBlending, 0.95), mk(0.8, '#ffffff', THREE.NormalBlending, 1)] };
  bolts.push(B);
  reshape(B);
  for (let i = 0; i < branches; i++) {
    const p = B.pts[2 + Math.floor(Math.random() * (B.pts.length - 4))];
    const L = disp * 1.3;
    bolt(p, [p[0] + rnd(L), p[1] + rnd(L) * 0.6, p[2] + rnd(L)], color, w * 0.55, life * 0.8, 0, jagK);
  }
}
function reshape(B) {
  B.pts = jag(B.a, B.b, B.disp, 5);
  for (const m of B.layers) stripGeo(B.pts, m.userData.w, m.geometry);
}

// ---------- lianas ----------
const vines = [];
let vineMat = null;
export function vine(getA, getB, life = 0.55) {
  if (!vineMat) vineMat = new THREE.MeshStandardMaterial({ color: '#3aa84e', roughness: 0.65 });
  const m = new THREE.Mesh(new THREE.BufferGeometry(), vineMat); m.castShadow = false; m.frustumCulled = false;
  scene.add(m);
  vines.push({ m, getA, getB, t: 0, life, seed: Math.random() * 10 });
}
function stepVines(dt) {
  for (const v of vines) {
    v.t += dt;
    const a = v.getA(), b = v.getB();
    if (!a || !b) { v.t = v.life; continue; }
    const ext = Math.max(0.02, Math.min(1, v.t / 0.1, (v.life - v.t) / 0.15));
    const dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz) || 1, sx = -dz / d, sz = dx / d;
    const pts = [];
    for (let i = 0; i < 14; i++) {
      const u = (i / 13) * ext, wig = Math.sin(u * Math.PI * 3 + v.seed + v.t * 22) * 0.28 * (1 - u * 0.6) * (1 - Math.min(1, v.t * 2));
      pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * u + sx * wig, a[1] + (b[1] - a[1]) * u + Math.sin(u * Math.PI) * 0.45, a[2] + (b[2] - a[2]) * u + sz * wig));
    }
    v.m.geometry.dispose();
    v.m.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, look.pixel ? 0.09 : 0.075, 5);
    if (Math.random() < 0.7) {
      const p = pts[Math.floor(Math.random() * pts.length)];
      P({ x: p.x, y: p.y, z: p.z, vx: rnd(1), vy: 0.6, vz: rnd(1), g: 2.5, life: 0.7, s0: 0.38, s1: 0.3, c0: Math.random() < 0.5 ? '#7ddf6a' : '#4fbf55', c1: '#2f8f3a', sh: SH.leaf, spin: rnd(6), fo: 3 });
    }
  }
  for (let i = vines.length - 1; i >= 0; i--) if (vines[i].t >= vines[i].life) { scene.remove(vines[i].m); vines[i].m.geometry.dispose(); vines.splice(i, 1); }
}

// ---------- grietas en el suelo ----------
let crackTex = null;
function makeCrack() {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); g.translate(S / 2, S / 2);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 60); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(-128, -128, 256, 256);
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  const branch = (x, y, a, len, w, depth) => {
    g.lineWidth = w; g.beginPath(); g.moveTo(x, y);
    let cx = x, cy = y;
    for (let i = 0; i < 3; i++) { a += rnd(0.7); cx += Math.cos(a) * len / 3; cy += Math.sin(a) * len / 3; g.lineTo(cx, cy); }
    g.stroke();
    if (depth > 0) {
      branch(cx, cy, a + rnd(0.4), len * 0.55, w * 0.6, depth - 1);
      if (Math.random() < 0.5) branch(cx, cy, a + (Math.random() < 0.5 ? 0.9 : -0.9), len * 0.4, w * 0.5, 0);
    }
  };
  for (let i = 0; i < 7; i++) branch(0, 0, (i / 7) * TAU + rnd(0.3), 55 + Math.random() * 25, 13, 1);
  g.fillStyle = '#fff'; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, r = 16 + Math.random() * 8; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.fill();
  const t = new THREE.CanvasTexture(cv); return t;
}
const cracks = [];
export function crack(x, y, z, r) {
  if (!crackTex) crackTex = makeCrack();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: crackTex, color: '#3a2818', transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = Math.random() * TAU; m.position.set(x, y + 0.03, z); m.scale.setScalar(r);
  scene.add(m); cracks.push({ m, t: 0, life: 1.8 });
}

// ---------- copias fantasma (estelas) ----------
const ghosts = [];
export function afterimage(root, color, opacity = 0.4, life = 0.26, additive = false) {
  if (!root) return;
  if (ghosts.length >= GCAP) killGhost(0);
  const blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending });
  const mats = [mat];
  const c = root.clone();
  c.visible = true;
  c.traverse(o => {
    o.castShadow = false; o.receiveShadow = false;
    if (o.isSprite) {
      const sm = new THREE.SpriteMaterial({ map: o.material.map, color, transparent: true, opacity, depthWrite: false, blending });
      o.material = sm; mats.push(sm);
    } else if (o.isMesh) {
      const fur = o.material && !Array.isArray(o.material) && o.material.userData && o.material.userData.fur;
      if (fur) o.visible = false; else o.material = mat;
    }
  });
  scene.add(c);
  ghosts.push({ c, mats, t: 0, life, a: opacity });
}
function killGhost(i) { const g = ghosts[i]; scene.remove(g.c); for (const m of g.mats) m.dispose(); ghosts.splice(i, 1); }

// ---------- luz de destello ----------
export function flash(x, y, z, color, intensity = 2.5) {
  if (!light) return;
  light.position.set(x, y + 0.8, z); light.color.set(color);
  light.intensity = Math.max(light.intensity, intensity);
}

// ---------- emisores con duración ----------
const emitters = [];
export function emitFor(dur, fn) { emitters.push({ t: 0, dur, fn }); }

// ---------- avisos de peligro con símbolo ----------
const runeCache = {};
export function runeTex(kind) {
  if (runeCache[kind]) return runeCache[kind];
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); g.translate(S / 2, S / 2);
  const ink = { spout: '#e6fbff', meteor: '#ffe08a', gas: '#f1e0ff' }[kind] || '#ffffff';
  const fill = { spout: 'rgba(47,190,255,', meteor: 'rgba(255,70,30,', gas: 'rgba(170,90,220,' }[kind] || 'rgba(255,255,255,';
  const gr = g.createRadialGradient(0, 0, 20, 0, 0, 126);
  gr.addColorStop(0, fill + '0.15)'); gr.addColorStop(0.8, fill + '0.42)'); gr.addColorStop(1, fill + '0.6)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 126, 0, TAU); g.fill();
  g.strokeStyle = ink; g.fillStyle = ink; g.lineCap = 'round';
  g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 119, 0, TAU); g.stroke();
  g.lineWidth = 3.5; g.beginPath(); g.arc(0, 0, 96, 0, TAU); g.stroke();
  // runas entre los dos anillos
  for (let i = 0; i < 12; i++) {
    g.save(); g.rotate(i * Math.PI / 6 + 0.26); g.translate(0, -107);
    const k = i % 3;
    if (k === 0) { g.beginPath(); g.moveTo(-6, 5); g.lineTo(0, -6); g.lineTo(6, 5); g.closePath(); g.fill(); }
    else if (k === 1) { g.beginPath(); g.arc(0, 0, 4.5, 0, TAU); g.fill(); }
    else { g.lineWidth = 3.5; g.beginPath(); g.moveTo(-7, -3); g.lineTo(7, -3); g.moveTo(-7, 4); g.lineTo(7, 4); g.stroke(); }
    g.restore();
  }
  // hexágono con radios
  g.lineWidth = 3; g.beginPath();
  for (let i = 0; i <= 6; i++) { const a = i * Math.PI / 3 - Math.PI / 2; g.lineTo(Math.cos(a) * 88, Math.sin(a) * 88); }
  g.stroke();
  g.globalAlpha = 0.5;
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 - Math.PI / 2; g.beginPath(); g.moveTo(Math.cos(a) * 56, Math.sin(a) * 56); g.lineTo(Math.cos(a) * 88, Math.sin(a) * 88); g.stroke(); }
  g.globalAlpha = 1;
  g.beginPath(); g.arc(0, 0, 54, 0, TAU); g.lineWidth = 4; g.stroke();
  // icono del centro
  g.lineWidth = 6;
  if (kind === 'spout') {
    g.beginPath(); g.moveTo(0, -38); g.bezierCurveTo(14, -16, 28, 2, 28, 14); g.arc(0, 14, 28, 0, Math.PI); g.bezierCurveTo(-28, 2, -14, -16, 0, -38); g.fill();
    g.fillStyle = fill + '0.9)'; g.beginPath(); g.arc(-9, 16, 7, 0, TAU); g.fill();
  } else if (kind === 'meteor') {
    g.save(); g.rotate(-0.7);
    for (const [w, l] of [[14, 46], [9, 36], [9, 36]]) { g.beginPath(); g.moveTo(-w, 0); g.lineTo(0, -l); g.lineTo(w, 0); g.fill(); g.rotate(0.5); }
    g.restore();
    g.beginPath(); g.arc(8, 8, 20, 0, TAU); g.fill();
    g.fillStyle = fill + '0.9)'; g.beginPath(); g.arc(2, 4, 5, 0, TAU); g.arc(15, 14, 4, 0, TAU); g.fill();
  } else if (kind === 'gas') {
    for (const [x, y, r] of [[-12, 10, 18], [14, -2, 13], [-2, -24, 9]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.beginPath(); g.arc(x - r * 0.35, y - r * 0.35, r * 0.22, 0, TAU); g.fill(); }
  }
  const t = new THREE.CanvasTexture(cv);
  runeCache[kind] = t;
  return t;
}

// ---------- arranque y paso ----------
export function init(sc, cam, rend) {
  scene = sc; camera = cam; renderer = rend;
  const atlas = makeAtlas();
  NORM = makeSystem(atlas, THREE.NormalBlending, 5);
  ADD = makeSystem(atlas, THREE.AdditiveBlending, 6);
  scene.add(NORM.pts, ADD.pts);
  if (!isTouch) { light = new THREE.PointLight('#ffffff', 0, 16, 2); scene.add(light); }
}
export function update(dt) {
  if (!ADD) return;
  for (let i = emitters.length - 1; i >= 0; i--) {
    const em = emitters[i]; em.t += dt;
    if (em.fn(dt, em.t) === false || em.t >= em.dur) emitters.splice(i, 1);
  }
  renderer.getDrawingBufferSize(bufSize);
  ADD.mat.uniforms.uH.value = NORM.mat.uniforms.uH.value = bufSize.y;
  stepSystem(NORM, dt); stepSystem(ADD, dt);
  for (let i = bolts.length - 1; i >= 0; i--) {
    const B = bolts[i]; B.t += dt; B.re += dt;
    if (B.t >= B.life) { for (const m of B.layers) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); } bolts.splice(i, 1); continue; }
    if (B.re > 0.05) { B.re = 0; reshape(B); }
    const k = 1 - B.t / B.life, fl = 0.65 + Math.random() * 0.35;
    B.layers[0].material.opacity = 0.4 * k * fl; B.layers[1].material.opacity = 0.95 * k; B.layers[2].material.opacity = k;
  }
  stepVines(dt);
  for (let i = cracks.length - 1; i >= 0; i--) {
    const c = cracks[i]; c.t += dt;
    c.m.material.opacity = 0.8 * Math.min(1, (c.life - c.t) / 0.6);
    if (c.t >= c.life) { scene.remove(c.m); c.m.geometry.dispose(); c.m.material.dispose(); cracks.splice(i, 1); }
  }
  for (let i = ghosts.length - 1; i >= 0; i--) {
    const g = ghosts[i]; g.t += dt;
    if (g.t >= g.life) { killGhost(i); continue; }
    const k = 1 - g.t / g.life;
    for (const m of g.mats) m.opacity = g.a * k;
  }
  if (light && light.intensity > 0) { light.intensity *= Math.exp(-dt * 11); if (light.intensity < 0.03) light.intensity = 0; }
}

// =====================================================================
// Recetas: cada efecto del juego combina las piezas de arriba.
// =====================================================================

// partículas sencillas (como las bolitas de antes, pero sin una malla por partícula)
export function burst(x, y, z, color, n = 8, spd = 4, up = 3, size = 0.12, life = 0.6, grav = 12) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, s = spd * (0.4 + Math.random() * 0.6);
    P({ x, y, z, vx: Math.cos(a) * s, vy: up * (0.5 + Math.random()), vz: Math.sin(a) * s, life, s0: size * 2.1, s1: size * 0.15, c0: color, g: grav, sh: SH.disc, fo: 6, fi: 0.01 });
  }
}
// chispas brillantes en la dirección del golpe
export function sparks(x, y, z, dx, dz, color, n, spd) {
  for (let i = 0; i < n; i++) {
    const v = spd * (0.5 + Math.random() * 0.7);
    P({ add: true, x, y, z, vx: dx * v + rnd(spd * 0.5), vy: 1 + Math.random() * 4, vz: dz * v + rnd(spd * 0.5), g: 6, drag: 4, life: 0.28 + Math.random() * 0.15, s0: 0.5, s1: 0.06, c0: '#ffffff', c1: color, sh: SH.spark });
  }
}
export function glow(x, y, z, color, size, life = 0.2, a = 0.9, c1) {
  P({ add: true, x, y, z, life, s0: size * 0.6, s1: size, c0: color, c1: c1 || color, a, sh: SH.glow, fi: 0.01, fo: 1 });
}
// golpe: destello blanco, halo del color del tipo y chispas
export function hit(x, y, z, dx, dz, color, heavy) {
  glow(x, y, z, '#ffffff', heavy ? 2.6 : 1.7, 0.12, 1);
  glow(x, y, z, color, heavy ? 3.6 : 2.4, 0.24, 0.75);
  sparks(x, y, z, dx, dz, color, heavy ? 12 : 7, heavy ? 10 : 7);
  burst(x, y, z, color, heavy ? 6 : 3, heavy ? 6 : 4, 2, 0.08, 0.3, 10);
}
export function sparkle(x, y, z, color = '#fff3b0', s = 0.4) {
  P({ add: true, x: x + rnd(0.15), y: y + rnd(0.15), z: z + rnd(0.15), vy: 0.6, life: 0.4, s0: s, s1: 0.02, c0: '#ffffff', c1: color, sh: SH.spark, spin: rnd(4) });
}

// --- fuego ---
export function fireTrail(x, y, z, fx, fz, rate = 1) {
  const n = Math.random() < rate ? 3 : 1;
  for (let i = 0; i < n; i++)
    P({ x: x - fx * (0.2 + Math.random() * 0.6) + rnd(0.4), y: y + 0.3 + Math.random() * 1.0, z: z - fz * (0.2 + Math.random() * 0.6) + rnd(0.4), vx: -fx * 3 + rnd(1.2), vy: 1.8 + Math.random() * 1.8, vz: -fz * 3 + rnd(1.2), drag: 2,
      life: 0.38 + Math.random() * 0.2, s0: 1.3, s1: 2.3, c0: '#ffd84a', c1: '#f0360a', a: 1, sh: SH.flame, fo: 1.2 });
  // lengua de fuego delante: la criatura va envuelta en llamas
  if (Math.random() < rate) P({ x: x + fx * 0.6, y: y + 0.8, z: z + fz * 0.6, vx: fx * 2, vy: 1, vz: fz * 2, life: 0.18, s0: 1.6, s1: 1.2, c0: '#fffbe0', c1: '#ff7a1a', a: 0.9, sh: SH.flame, fo: 1 });
  if (Math.random() < rate) glow(x, y + 0.9, z, '#ffb347', 3.4, 0.18, 0.5, '#ff4a10');
  if (Math.random() < 0.55 * rate)
    P({ add: true, x: x + rnd(0.5), y: y + 0.4 + Math.random(), z: z + rnd(0.5), vx: rnd(1.6), vy: 2.5 + Math.random() * 2.5, vz: rnd(1.6), drag: 1.4, g: -1,
      life: 0.55 + Math.random() * 0.4, s0: 0.28, s1: 0.04, c0: '#ffe9a0', c1: '#ff5a1a', sh: SH.spark, spin: rnd(8) });
}
export function fireBurst(x, y, z, sc = 1) {
  glow(x, y, z, '#fff1b8', 3.8 * sc, 0.26, 1, '#ff6a10');
  for (let i = 0; i < 12 * sc; i++) {
    const a = Math.random() * TAU, s = 3.5 + Math.random() * 4;
    P({ x, y: y + rnd(0.3), z, vx: Math.cos(a) * s, vy: 1.5 + Math.random() * 3, vz: Math.sin(a) * s, drag: 4, life: 0.4 + Math.random() * 0.2, s0: 0.9 * sc, s1: 1.9 * sc, c0: '#fff2a8', c1: '#d8340f', sh: SH.flame, fo: 1.2 });
  }
  for (let i = 0; i < 6 * sc; i++)
    P({ x: x + rnd(0.6), y: y + 0.3, z: z + rnd(0.6), vx: rnd(1.2), vy: 1.2 + Math.random() * 1.5, vz: rnd(1.2), drag: 1, dl: 0.12, life: 0.9, s0: 0.9 * sc, s1: 2.3 * sc, c0: '#5a4038', c1: '#2a2020', a: 0.5, sh: SH.smoke });
  for (let i = 0; i < 14 * sc; i++)
    P({ add: true, x, y, z, vx: rnd(5), vy: 2 + Math.random() * 5, vz: rnd(5), drag: 2, g: 2, life: 0.6 + Math.random() * 0.5, s0: 0.3, s1: 0.04, c0: '#ffe9a0', c1: '#ff4a10', sh: SH.spark, spin: rnd(8) });
  flash(x, y, z, '#ff8a2a', 3 * sc);
}

// --- agua: remolino de cintas de agua ---
export function waterJet(x, y, z, fx, fz) {
  const a = [fx, 0, fz], u = [fz, 0, -fx], v2 = [0, 1, 0], ph = Math.random() * TAU;
  glow(x + fx * 0.6, y, z + fz * 0.6, '#bfe8ff', 2.2, 0.2, 0.8);
  emitFor(0.24, (dt, t) => {
    const n = Math.max(1, Math.round(dt * 150));
    for (let arm = 0; arm < 3; arm++) for (let i = 0; i < n; i++) {
      const hx = { ox: x, oy: y, oz: z, a, u, v2, s: 0.3 + Math.random() * 0.25, v: 15, th: ph + arm * TAU / 3 + t * 4, w: 14, r0: 0.2, r1: 1.25, len: 5 };
      P({ x, y, z, hx, life: 0.34, s0: 0.75, s1: 0.45, c0: arm ? '#7fd0ff' : '#e8fbff', c1: '#1f78ff', sh: SH.disc, fo: 3 });
      P({ add: true, x, y, z, hx: Object.assign({}, hx, { th: hx.th + 0.3 }), life: 0.3, s0: 0.7, s1: 0.5, c0: '#bfe8ff', c1: '#2f7cff', a: 0.45, sh: SH.glow });
    }
    P({ x, y, z, hx: { ox: x, oy: y, oz: z, a, u, v2, s: 0.2, v: 17, th: 0, w: 0, r0: 0, r1: 0, len: 5 }, life: 0.28, s0: 0.9, s1: 1.3, c0: '#ffffff', c1: '#5cc0ff', a: 0.8, sh: SH.disc, fo: 2 });
  });
  for (let i = 0; i < 12; i++) {
    const s = 4.2 + Math.random() * 0.8;
    P({ x: x + fx * s + rnd(0.5), y: y + rnd(0.4), z: z + fz * s + rnd(0.5), vx: fx * 2 + rnd(1.5), vy: 0.6 + Math.random(), vz: fz * 2 + rnd(1.5), drag: 2, dl: 0.18 + Math.random() * 0.08, life: 0.7, s0: 0.7, s1: 2.0, c0: '#ffffff', c1: '#bfe8ff', a: 0.5, sh: SH.smoke });
    P({ x: x + fx * s * 0.8, y, z: z + fz * s * 0.8, vx: fx * 3 + rnd(2), vy: 2 + Math.random() * 3, vz: fz * 3 + rnd(2), g: 14, dl: 0.12 + Math.random() * 0.12, life: 0.55, s0: 0.24, s1: 0.06, c0: '#e8fbff', c1: '#5cc0ff', sh: SH.disc, fo: 5 });
  }
}
export function splash(x, y, z, sc = 1) {
  glow(x, y, z, '#bfe8ff', 2.4 * sc, 0.2, 0.7);
  for (let i = 0; i < 12 * sc; i++) {
    const a = Math.random() * TAU, s = 2 + Math.random() * 3.5;
    P({ x, y, z, vx: Math.cos(a) * s, vy: 2.5 + Math.random() * 4, vz: Math.sin(a) * s, g: 15, life: 0.6, s0: 0.3, s1: 0.08, c0: '#f2fdff', c1: '#3aa8ff', sh: SH.disc, fo: 5 });
  }
  for (let i = 0; i < 5 * sc; i++) P({ x: x + rnd(0.4), y, z: z + rnd(0.4), vy: 0.8, drag: 1, life: 0.6, s0: 0.6, s1: 1.6, c0: '#ffffff', c1: '#cfefff', a: 0.45, sh: SH.smoke });
}

// --- eléctrico ---
export function zap(x, y, z, targets) {
  const o = [x, y + 0.9, z];
  glow(o[0], o[1], o[2], '#fffbe0', 4.5, 0.22, 1, '#ffd400');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + rnd(0.4), r = 2.5 + Math.random() * 0.6;
    bolt(o, [x + Math.cos(a) * r, y + 0.15 + Math.random() * 0.9, z + Math.sin(a) * r], '#ffe14a', 0.08, 0.2, 1);
  }
  for (const t of targets) bolt(o, [t[0], t[1] + 0.9, t[2]], '#ffe14a', 0.13, 0.28, 2);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU;
    P({ add: true, x: x + Math.cos(a) * 0.5, y: y + 0.5, z: z + Math.sin(a) * 0.5, vx: Math.cos(a) * 9, vz: Math.sin(a) * 9, vy: rnd(0.5), drag: 3, life: 0.38, s0: 0.55, s1: 0.1, c0: '#fff8c0', c1: '#ffc400', sh: SH.spark, spin: rnd(10) });
  }
  flash(x, y, z, '#ffe14a', 4);
}
export function skyBolt(x, y, z) {
  bolt([x + rnd(1.5), y + 13, z + rnd(1.5)], [x, y, z], '#ffe14a', 0.14, 0.26, 2, 0.12);
  glow(x, y, z, '#fffbe0', 3, 0.2, 1, '#ffd400');
  for (let i = 0; i < 10; i++) P({ add: true, x, y, z, vx: rnd(6), vy: 2 + Math.random() * 4, vz: rnd(6), drag: 3, g: 6, life: 0.35, s0: 0.45, s1: 0.06, c0: '#ffffff', c1: '#ffd400', sh: SH.spark });
  flash(x, y, z, '#fff3a0', 3);
}

// --- planta ---
export function leafSwirl(x, y, z, n = 16, r0 = 1.1) {
  for (let i = 0; i < n; i++) {
    const hx = { ox: x, oy: y, oz: z, a: [0, 1, 0], u: [1, 0, 0], v2: [0, 0, 1], s: Math.random() * 0.4, v: 2.4, th: Math.random() * TAU, w: 7 + Math.random() * 2, r0, r1: r0 * 0.4, len: 2 };
    P({ x, y, z, hx, life: 0.7 + Math.random() * 0.2, s0: 0.42, s1: 0.32, c0: Math.random() < 0.5 ? '#8ae672' : '#4fbf55', c1: '#2f8f3a', sh: SH.leaf, spin: rnd(7), fo: 3 });
  }
}

// --- fantasma ---
export function wisp(x, y, z) {
  P({ x: x + rnd(0.5), y: y + 0.3 + Math.random() * 1.2, z: z + rnd(0.5), vx: rnd(0.5), vy: 0.7 + Math.random() * 0.8, vz: rnd(0.5), drag: 0.6, life: 0.8, s0: 0.6, s1: 1.5, c0: '#a98bff', c1: '#3a2470', a: 0.6, sh: SH.smoke });
  if (Math.random() < 0.35) P({ add: true, x: x + rnd(0.6), y: y + 0.4 + Math.random(), z: z + rnd(0.6), vy: 0.9, life: 0.6, s0: 0.25, s1: 0.04, c0: '#ffffff', c1: '#9b7bff', sh: SH.spark, spin: rnd(6) });
}
export function ghostPoof(x, y, z) {
  glow(x, y + 0.9, z, '#c8b4ff', 3.4, 0.3, 0.8, '#6a4cff');
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * TAU, s = 1.5 + Math.random() * 2.5;
    P({ x, y: y + 0.4 + Math.random() * 1.2, z, vx: Math.cos(a) * s, vy: 0.5 + Math.random(), vz: Math.sin(a) * s, drag: 2.5, life: 0.9, s0: 0.8, s1: 2.0, c0: '#a98bff', c1: '#2e1a5e', a: 0.7, sh: SH.smoke });
  }
}

// --- roca ---
export function rockRise(x, y, z) {
  for (let i = 0; i < 6; i++) P({ x: x + rnd(0.6), y: y + 0.1, z: z + rnd(0.6), vx: rnd(1.5), vy: 4 + Math.random() * 3, vz: rnd(1.5), g: 18, floor: y, life: 0.8, s0: 0.3, s1: 0.25, c0: '#b08a5c', c1: '#7a5c3a', sh: SH.rock, spin: rnd(6), fo: 5 });
  for (let i = 0; i < 6; i++) P({ x: x + rnd(0.5), y: y + 0.15, z: z + rnd(0.5), vx: rnd(2), vy: 0.6, vz: rnd(2), drag: 2, life: 0.6, s0: 0.6, s1: 1.5, c0: '#e9d9b8', c1: '#cbb894', a: 0.55, sh: SH.smoke });
}
export function quake(x, y, z, r) {
  crack(x, y, z, r * 0.8);
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * TAU, s = 2.5 + Math.random() * 5;
    P({ x: x + Math.cos(a) * 0.6, y: y + 0.2, z: z + Math.sin(a) * 0.6, vx: Math.cos(a) * s, vy: 5 + Math.random() * 6, vz: Math.sin(a) * s, g: 22, floor: y + 0.05, life: 1.1, s0: 0.3 + Math.random() * 0.35, s1: 0.25, c0: Math.random() < 0.5 ? '#b08a5c' : '#8a6a44', c1: '#6a4e30', sh: SH.rock, spin: rnd(9), fo: 6 });
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    P({ x: x + Math.cos(a) * 0.6, y: y + 0.25, z: z + Math.sin(a) * 0.6, vx: Math.cos(a) * 9, vy: 0.4, vz: Math.sin(a) * 9, drag: 3.5, life: 0.85, s0: 0.9, s1: 2.6, c0: '#efe2c4', c1: '#cbb894', a: 0.6, sh: SH.smoke });
  }
  glow(x, y + 0.3, z, '#ffe2b0', 3, 0.18, 0.5);
}

// --- avisos que caen: estela del meteorito ---
export function meteorTrail(x, y, z) {
  P({ x: x + rnd(0.3), y: y + 0.3, z: z + rnd(0.3), vy: 1.5, drag: 1, life: 0.35, s0: 1.1, s1: 1.8, c0: '#fff2a8', c1: '#d8340f', sh: SH.flame, fo: 1.3 });
  if (Math.random() < 0.5) P({ x: x + rnd(0.4), y: y + 0.6, z: z + rnd(0.4), vy: 1, life: 0.8, s0: 0.8, s1: 2, c0: '#5a4038', c1: '#2a2020', a: 0.45, sh: SH.smoke });
  if (Math.random() < 0.5) glow(x, y, z, '#ff8a2a', 2.6, 0.12, 0.5);
}
