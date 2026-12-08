// Estilo 2.5D: criaturas en pixel art (sprites) dentro de arenas de bloques, con desenfoque de maqueta.
// Todo el arte se dibuja aquí con código, píxel a píxel.
/* global THREE */
import { CREATURES, groundAt, surfaceAt, swingOf, domeTop } from './data.js';
import { STYLE } from './estilo.js';

// Solo la demo 2.5D usa este estilo; en el juego normal siempre está apagado.
export const look = { pixel: STYLE === 'pixel' };
if (STYLE === 'pixel') try { const v = localStorage.getItem('pokelucha-look'); if (v !== null) look.pixel = v === 'pixel'; } catch (e) { /* sin almacenamiento */ }
export function setLook(pixel) {
  look.pixel = pixel;
  try { localStorage.setItem('pokelucha-look', pixel ? 'pixel' : '3d'); } catch (e) { /* */ }
}

/* ---------- utilidades de pixel art ---------- */
let seed = 7;
const sr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const K = '#1e1b2e';
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function pen(c) {
  const g = c.getContext('2d');
  return {
    r: (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); },
    p: (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); },
    e: (cx, cy, rx, ry, col) => {
      g.fillStyle = col;
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const a = (x + 0.5 - cx) / rx, b = (y + 0.5 - cy) / ry;
        if (a * a + b * b <= 1) g.fillRect(x, y, 1, 1);
      }
    },
  };
}
// sombreado en los bordes y contorno oscuro
function finish(c) {
  const g = c.getContext('2d'), W = c.width, H = c.height, im = g.getImageData(0, 0, W, H), d = im.data, s = new Uint8ClampedArray(d);
  const a = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : s[(y * W + x) * 4 + 3];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (s[i + 3]) {
      const f = !a(x + 1, y) || !a(x, y + 1) ? 0.76 : (!a(x - 1, y) || !a(x, y - 1) ? 1.14 : 1);
      for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, s[i + k] * f);
      d[i + 3] = 255;
    } else if (a(x + 1, y) || a(x - 1, y) || a(x, y + 1) || a(x, y - 1)) { d[i] = 30; d[i + 1] = 27; d[i + 2] = 46; d[i + 3] = 255; }
  }
  g.putImageData(im, 0, 0);
  return c;
}
function mirror(c) { const m = cv(c.width, c.height), g = m.getContext('2d'); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); return m; }
function white(c) { const m = cv(c.width, c.height), g = m.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); return m; }
function tex(c) {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
}
function eyes(P, pts, dizzy, sleepy) {
  for (const [x, y] of pts) {
    if (dizzy) { P.p(x, y, K); P.p(x + 2, y, K); P.p(x + 1, y + 1, K); P.p(x, y + 2, K); P.p(x + 2, y + 2, K); }
    else if (sleepy) P.r(x, y + 1, 3, 1, K);
    else { P.r(x, y, 2, 3, K); P.p(x, y, '#ffffff'); }
  }
}

/* ---------- criaturas (vista de 3/4 mirando a la derecha, y de espaldas) ---------- */
const DRAW = {
  brasadillo(P, c, front, dz) {
    P.e(7, 26, 3.4, 1.6, c.dark);
    P.e(front ? 14 : 16, 20, 9, 8, c.dark);
    const studs = front ? [[9, 16], [12, 13], [8, 21], [11, 19], [15, 15]] : [[10, 15], [15, 13], [20, 15], [12, 20], [18, 20], [15, 24]];
    for (const [x, y] of studs) P.r(x, y, 2, 2, c.accent);
    if (front) { P.e(18, 22, 7, 7, c.body); P.e(20, 24, 4, 4.5, c.belly); }
    P.e(front ? 15 : 13, 6.5, 1.6, 2.6, c.body); P.e(front ? 21 : 19, 6.5, 1.6, 2.6, c.body);
    P.e(front ? 19 : 16, 12, 7, 6, c.body);
    if (front) { P.e(24, 14, 3, 2.2, c.belly); P.r(26, 13, 2, 1, c.dark); eyes(P, [[18, 10], [22, 10]], dz); }
  },
  ajolin(P, c, front, dz) {
    P.e(7, 24, 5, 2.5, c.body); P.e(6, 23, 4, 1.2, c.accent);
    for (const [x, y] of [[5, 7], [4, 11], [5, 15]]) { P.r(x, y, 4, 1, c.accent); P.e(x, y + 0.5, 1.5, 1.5, c.accent); }
    for (const [x, y] of [[25, 7], [26, 11], [25, 15]]) { P.r(x - 2, y, 4, 1, c.accent); P.e(x + 2, y + 0.5, 1.5, 1.5, c.accent); }
    P.e(16, 23, 7, 6.5, c.body);
    if (front) P.e(18, 25, 4.5, 4, c.belly);
    P.e(17, 12, 9, 6.5, c.body);
    if (front) { eyes(P, [[16, 10], [21, 10]], dz); P.r(18, 15, 4, 1, c.dark); P.p(14, 14, c.accent); P.p(25, 14, c.accent); }
  },
  capibrote(P, c, front, dz) {
    P.e(15, 22, 9, 7.5, c.body);
    if (front) P.e(18, 24, 5, 4.5, c.belly);
    P.e(front ? 14 : 12, 7.5, 1.8, 1.8, c.body); P.e(front ? 21 : 20, 7.5, 1.8, 1.8, c.body);
    P.e(front ? 19 : 16, 13, 7, 6, c.body);
    if (front) { P.e(23.5, 15, 4, 3.2, c.dark); P.p(25, 14, '#000000'); eyes(P, [[18, 10], [22, 10]], dz, true); }
    const x = front ? 18 : 16;
    P.r(x, 2, 1, 5, '#3c8a3a'); P.e(x - 2.5, 2.5, 2.5, 1.2, c.accent); P.e(x + 3.5, 2.5, 2.5, 1.2, c.accent);
  },
  chispinguino(P, c, front, dz) {
    for (const [x0, tip] of [[13, [11, 2]], [20, [22, 1]]]) {
      for (let i = 0; i < 6; i++) P.p(x0 + Math.round((tip[0] - x0) * i / 6), 9 - i, c.dark);
      P.e(tip[0], tip[1] + 0.5, 2, 2, c.accent);
    }
    P.e(16, 20, 8, 10, c.body);
    if (front) { P.e(18, 22, 5, 7, c.belly); P.e(25, 14, 3, 1.6, c.accent); eyes(P, [[18, 10], [22, 10]], dz); P.r(16, 15, 2, 1, c.accent); }
  },
  bostezo(P, c, front, dz) {
    P.e(16, 14, 9, 9, c.body); P.r(7, 14, 19, 11, c.body);
    for (let i = 0; i < 6; i++) P.e(8.5 + i * 3.2, 25, 1.8, 2.2, c.body);
    P.e(front ? 19 : 16, 4.5, 2, 3, c.accent); P.p(front ? 21 : 18, 2, c.accent);
    if (front) { eyes(P, [[14, 12], [20, 12]], dz, true); P.e(18, 18, 1.5, 2, c.accent); }
  },
  topacio(P, c, front, dz) {
    const cr = front ? [[8, 14, 2, 4.5], [11, 9, 2, 4.5], [7, 21, 1.6, 3]] : [[12, 11, 2, 4.5], [20, 11, 2, 4.5], [16, 8, 2.2, 5], [16, 18, 1.8, 3.5]];
    for (const [x, y, rx, ry] of cr) { P.e(x, y, rx, ry, c.accent); P.p(Math.floor(x) - 1, Math.floor(y) - 1, '#ffffff'); }
    P.e(16, 20, 8, 9, c.body);
    if (front) { P.e(19, 23, 4.5, 5, c.belly); P.e(24, 15, 2.5, 2, '#ff8fb0'); eyes(P, [[19, 11], [22, 11]], dz); }
  },
};
const texCache = new Map();
function creatureTex(cr, va) {
  const key = cr.id + va;
  if (texCache.has(key)) return texCache.get(key);
  const c = va ? cr.alt : cr.pal, out = {}, hc = cr.id === 'topacio' ? c.belly : c.body, fin = cr.id === 'chispinguino';
  for (const [k, front, dz] of [['f', 1, 0], ['b', 0, 0], ['d', 1, 1]]) {
    const can = cv(32, 32), P = pen(can); DRAW[cr.id](P, c, front, dz);
    // bracitos dibujados en el sprite; las patas sueltas solo salen al golpear o agarrar
    if (front) { P.e(fin ? 13 : 12.5, 21, fin ? 1.6 : 2.2, fin ? 3 : 2, hc); P.e(fin ? 22 : 22.5, 21, fin ? 1.6 : 2.2, fin ? 3 : 2, hc); }
    else { P.e(8, 20, 2, 2, hc); P.e(24, 20, 2, 2, hc); }
    finish(can);
    const m = mirror(can);
    out[k] = [tex(can), tex(m), tex(white(can)), tex(white(m))];
  }
  const paw = cv(8, 8), pp = pen(paw);
  if (cr.id === 'chispinguino') pp.e(4, 4, 1.6, 3, hc); else pp.e(4, 4, 2.6, 2.6, hc);
  if (cr.id === 'topacio') { pp.p(5, 6, '#f3ead8'); pp.p(3, 6, '#f3ead8'); }
  finish(paw); out.paw = tex(paw);
  const foot = cv(10, 7); pen(foot).e(5, 3.5, 3.4, 2, cr.id === 'chispinguino' ? c.accent : c.dark); finish(foot); out.foot = tex(foot);
  texCache.set(key, out);
  return out;
}
let starTex = null;
function star() {
  if (!starTex) { const c = cv(9, 9), P = pen(c); P.r(4, 1, 1, 7, '#ffd84a'); P.r(1, 4, 7, 1, '#ffd84a'); P.r(3, 3, 3, 3, '#ffe98a'); finish(c); starTex = tex(c); }
  return starTex;
}
const sprite = (map, w, h, cy = 0) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, alphaTest: 0.5, transparent: false })); s.scale.set(w, h, 1); s.center.set(0.5, cy); return s; };
const SHADOW = new THREE.CircleGeometry(0.55, 20);

export function buildPixelCreature(crIndex, variant, buildOrb) {
  const cr = CREATURES[crIndex], T = creatureTex(cr, variant), ghost = cr.id === 'bostezo';
  const root = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  root.add(tilt); tilt.add(body); body.add(head);
  const spr = sprite(T.f[0], 2, 2, 0); spr.position.y = -0.06; body.add(spr);
  const hands = [], feet = [];
  for (const s of [-1, 1]) {
    const h = new THREE.Group(); h.position.set(s * 0.56, 0.72, 0.12); h.add(sprite(T.paw, 0.5, 0.5, 0.5)); body.add(h); hands.push(h);
    if (!ghost) { const f = new THREE.Group(); f.position.set(s * 0.22, 0.1, 0.05); f.add(sprite(T.foot, 0.62, 0.44, 0.35)); body.add(f); feet.push(f); }
  }
  const stars = new THREE.Group();
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2, s = sprite(star(), 0.5, 0.5, 0.5); s.position.set(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55); stars.add(s); }
  stars.position.y = 1.85; stars.visible = false; root.add(stars);
  const orb = buildOrb(0.95, 0.78); orb.visible = false; orb.position.y = 0.85; root.add(orb);
  const shadow = new THREE.Mesh(SHADOW, new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.28, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; root.add(shadow);
  return { root, tilt, body, head, hands, feet, spin: null, stars, orb, ghost, cr: crIndex, va: variant, px: true, spr, T, shadow, fl: 0 };
}

// Cada frame: vista de frente o de espaldas, mirar a izquierda o derecha, mareo, destello y sombra.
export function spriteFrame(P, e) {
  const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
  if (fx < -0.12) P.fl = 1; else if (fx > 0.12) P.fl = 0;
  const dz = e.dizzy > 0, set = dz ? P.T.d : (fz < -0.45 ? P.T.b : P.T.f);
  const map = set[P.fl + (P.flash > 0 ? 2 : 0)];
  if (P.spr.material.map !== map) P.spr.material.map = map;
  P.spr.material.rotation = dz ? (P.fl ? -1.35 : 1.35) : 0;
  const paws = e.punchAnim > 0 || !!e.hold || !!e.hang || e.climbing || !!e.item || e.emT > 0;
  for (const h of P.hands) h.visible = paws;
  const y = P.root.position.y;
  P.shadow.visible = y > -0.6;
  P.shadow.position.y = 0.03 - y;
  P.shadow.scale.setScalar(Math.max(0.35, 1 - Math.max(0, y) * 0.12));
}

/* ---------- texturas de bloques ---------- */
function tile(base, cols, n, extra) {
  const c = cv(16, 16), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 16, 16);
  for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(sr() * cols.length)]; g.fillRect(Math.floor(sr() * 16), Math.floor(sr() * 16), 1 + (sr() < 0.3), 1); }
  if (extra) extra(g);
  return c;
}
const DIRT = ['#8a5b34', '#a8774a', '#7a4f2c', '#b5865a'];
const fringe = (top, dark) => g => { for (let x = 0; x < 16; x++) { const h = 2 + Math.floor(sr() * 3); g.fillStyle = top; g.fillRect(x, 0, 1, h); g.fillStyle = dark; g.fillRect(x, h, 1, 1); } };
let TX = null;
function textures() {
  if (TX) return TX;
  const c = {
    grass: tile('#62a843', ['#56983a', '#6fb44c', '#80c25a', '#4c8a35', '#8cc463'], 80),
    grass2: tile('#7cbf4f', ['#6cae42', '#8ccc5c', '#9bd468', '#5f9c3a'], 80),
    gside: tile('#9b6a3f', DIRT, 60, fringe('#62a843', '#3f8a2c')),
    gside2: tile('#9b6a3f', DIRT, 60, fringe('#7cbf4f', '#4f8f34')),
    dirt: tile('#9b6a3f', DIRT, 60),
    line: tile('#cfe3a8', ['#c4da9a', '#dcebbd', '#b9d08f'], 40),
    plank: tile('#c48a50', ['#b07a45', '#d29a5c', '#a86f3c'], 30, g => { g.fillStyle = '#7a4f2c'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 8, 16, 1); g.fillRect(5, 1, 1, 7); g.fillRect(11, 9, 1, 7); }),
    stone: tile('#b8b0a2', ['#a89f90', '#c8c0b2', '#9a9184'], 50, g => { g.fillStyle = '#857c6e'; g.fillRect(0, 15, 16, 1); g.fillRect(7, 0, 1, 8); g.fillRect(0, 7, 16, 1); g.fillRect(12, 8, 1, 7); }),
    ash: tile('#4a3a3e', ['#3e3034', '#56454a', '#5e4b44', '#362a2e'], 80),
    ashside: tile('#2e2226', ['#241a1e', '#3a2c30', '#4a2a24'], 60, g => { g.fillStyle = '#4a3a3e'; g.fillRect(0, 0, 16, 2); }),
    ember: tile('#ff7a2a', ['#ffb347', '#ff5a1f', '#ffd166', '#e2481a'], 90),
    leaf: tile('#3f9a3a', ['#2f7f2e', '#56b347', '#7cc95a', '#2a6b28', '#2a6b28', '#b9c94a'], 110),
    bark: tile('#6b4a2e', ['#5a3d25', '#7d5836', '#4d3320'], 50, g => { g.fillStyle = '#4d3320'; for (let x = 2; x < 16; x += 5) g.fillRect(x, 0, 1, 16); }),
    rock: tile('#b9937a', ['#a8836a', '#c9a68c', '#94735c'], 60),
    darkrock: tile('#2a1c22', ['#22161b', '#35252c', '#3d2a26'], 60),
    water: tile('#2fa6d0', ['#4ab8e0', '#279bc4', '#2fa6d0', '#2fa6d0'], 20, g => { g.fillStyle = '#9fe0f5'; for (let i = 0; i < 6; i++) g.fillRect(Math.floor(sr() * 13), Math.floor(sr() * 16), 2 + Math.floor(sr() * 2), 1); }),
    lava: tile('#ff5a1f', ['#ff7a2a', '#e2481a', '#ff9a3a'], 40, g => { g.fillStyle = '#ffd166'; for (let i = 0; i < 6; i++) g.fillRect(Math.floor(sr() * 13), Math.floor(sr() * 16), 2 + Math.floor(sr() * 2), 1); }),
    // estadios nuevos
    mine: tile('#5a4a52', ['#4e4048', '#665560', '#6e5c68', '#463a42'], 70),
    mineside: tile('#3a2e36', ['#30262e', '#44363f', '#2a2128'], 50, g => { g.fillStyle = '#5a4a52'; g.fillRect(0, 0, 16, 2); }),
    ruin: tile('#b8bfae', ['#a9b0a0', '#c6ccbc', '#9fa894'], 50, g => { g.fillStyle = '#8e9682'; g.fillRect(0, 15, 16, 1); g.fillRect(15, 0, 1, 16); }),
    ruinside: tile('#8e9682', ['#7f8774', '#9aa28e', '#747c6a'], 50, g => { g.fillStyle = '#6a7260'; g.fillRect(0, 7, 16, 1); g.fillRect(7, 0, 1, 7); g.fillRect(12, 8, 1, 8); }),
    moss: tile('#6fae4a', ['#5f9c3c', '#80c25a', '#8fd06a', '#4f8a34'], 90),
    whale: tile('#4f6f9a', ['#46648c', '#5a7aa6', '#7d9cc4', '#4a688f'], 50),
    whaleside: tile('#3f5f8a', ['#36547c', '#4a6a96', '#33507a'], 40),
    rail: tile('#9aa0ab', ['#8a909b', '#aab0bb', '#7a808b'], 20),
    swamp: tile('#5a4a6e', ['#6a5a80', '#4a3a5e', '#7a6a90', '#5a4a6e'], 30, g => { g.fillStyle = '#9be05a'; for (let i = 0; i < 4; i++) g.fillRect(Math.floor(sr() * 14), Math.floor(sr() * 16), 2, 1); }),
  };
  // de cerca, píxeles nítidos; de lejos, mipmaps suaves para que el suelo no parpadee al mover la cámara
  TX = {};
  for (const k in c) {
    const t = new THREE.CanvasTexture(c[k]);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
    TX[k] = t;
  }
  return TX;
}
function tuftCanvas(tall, flower, cols) {
  const c = cv(16, 16), g = c.getContext('2d');
  for (let i = 0; i < (tall ? 10 : 7); i++) {
    const x = 1 + Math.floor(sr() * 14), h = (tall ? 7 : 4) + Math.floor(sr() * (tall ? 7 : 6)), l = sr() < 0.5 ? -1 : 1;
    g.fillStyle = cols[Math.floor(sr() * cols.length)];
    for (let y = 0; y < h; y++) g.fillRect(x + Math.round(l * (y / h) ** 2 * 2), 15 - y, 1, 1);
  }
  if (flower) for (let i = 0; i < 2; i++) {
    g.fillStyle = ['#ffe066', '#ff8fb1', '#ffffff', '#b48cff'][Math.floor(sr() * 4)];
    const x = 3 + Math.floor(sr() * 10), y = 4 + Math.floor(sr() * 5); g.fillRect(x, y, 2, 2);
  }
  return c;
}

/* ---------- arenas de bloques ---------- */
const BOX = new THREE.BoxGeometry(1, 1, 1);
// los bloques del interior solo necesitan la cara de arriba: sin caras laterales no hay juntas que titilen
const FLAT = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const U = { time: { value: 0 } };
function batch() {
  const B = {};
  return {
    put(k, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) { (B[k] = B[k] || []).push([x, y, z, sx, sy, sz, ry]); },
    build(group, mats) {
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), E = new THREE.Euler();
      for (const k in B) {
        const flat = k.endsWith('Flat'), mk = flat ? k.replace('Flat', 'Top') : k;
        const L = B[k], m = new THREE.InstancedMesh(flat ? FLAT : BOX, flat && Array.isArray(mats[mk]) ? mats[mk][2] : mats[mk], L.length);
        L.forEach((b, i) => { Q.setFromEuler(E.set(0, b[6], 0)); M.compose(V.set(b[0], b[1], b[2]), Q, S.set(b[3], b[4], b[5])); m.setMatrixAt(i, M); m.setColorAt(i, C.setScalar(0.66 + sr() * 0.08)); });
        m.castShadow = true; m.receiveShadow = true; group.add(m);
      }
    },
  };
}
function tree(b, x, y, z, s = 1) {
  b.put('bark', x, y + 0.5 * s, z, 0.42 * s, s, 0.42 * s); b.put('bark', x, y + 1.5 * s, z, 0.42 * s, s, 0.42 * s);
  for (let dy = 0; dy < 2; dy++) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    if (dy && dx && dz) continue;
    b.put('leaf', x + dx * 0.85 * s, y + (2.4 + dy * 0.9) * s, z + dz * 0.85 * s, 0.95 * s, 0.85 * s, 0.95 * s, sr() * 0.3);
  }
  b.put('leaf', x, y + 4.1 * s, z, 0.75 * s, 0.65 * s, 0.75 * s);
}
function tufts(group, spots, cols) {
  const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
  const n = geo.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  const sets = [[tuftCanvas(0, 0, cols), []], [tuftCanvas(0, 1, cols), []], [tuftCanvas(1, 0, cols), []]];
  for (const s of spots) sets[Math.floor(sr() * 3)][1].push(s);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.3, 0, 0)), V = new THREE.Vector3(), S = new THREE.Vector3();
  for (const [c, L] of sets) {
    if (!L.length) continue;
    const m = new THREE.MeshLambertMaterial({ map: tex(c), alphaTest: 0.5, side: THREE.DoubleSide, color: '#b8b8b8' });
    m.onBeforeCompile = s => {
      s.uniforms.uT = U.time;
      s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph=instanceMatrix[3].x*.8+instanceMatrix[3].z*.6;transformed.x+=sin(uT*2.1+ph)*.09*position.y;');
    };
    const im = new THREE.InstancedMesh(geo, m, L.length);
    L.forEach((t, i) => { const k = t[3]; M.compose(V.set(t[0], t[1], t[2]), Q, S.set(k * (sr() < 0.5 ? -1 : 1), k, 1)); im.setMatrixAt(i, M); });
    group.add(im);
  }
}

export function buildPixelArena(a) {
  seed = 7 + a.id.length;
  const T = textures(), lam = t => new THREE.MeshLambertMaterial({ map: T[t] });
  const lava = a.hazard === 'lava', isl = a.id === 'islas', mine = a.id === 'mina', toxic = a.id === 'ruinas', dome = !!a.dome;
  const side6 = (sideK, topK, botK) => [lam(sideK), lam(sideK), lam(topK), lam(botK), lam(sideK), lam(sideK)];
  const mats = {
    grassTop: [lam('gside'), lam('gside'), lam('grass'), lam('dirt'), lam('gside'), lam('gside')],
    grass2Top: [lam('gside2'), lam('gside2'), lam('grass2'), lam('dirt'), lam('gside2'), lam('gside2')],
    lineTop: [lam('gside'), lam('gside'), lam('line'), lam('dirt'), lam('gside'), lam('gside')],
    plankTop: lam('plank'), dirt: lam('dirt'), stone: lam('stone'), leaf: lam('leaf'), bark: lam('bark'), rock: lam('rock'),
    ashTop: [lam('ashside'), lam('ashside'), lam('ash'), lam('darkrock'), lam('ashside'), lam('ashside')],
    emberTop: [lam('ashside'), lam('ashside'), new THREE.MeshBasicMaterial({ map: T.ember }), lam('darkrock'), lam('ashside'), lam('ashside')],
    darkrock: lam('darkrock'),
    mineTop: side6('mineside', 'mine', 'darkrock'), ruinTop: side6('ruinside', 'ruin', 'ruinside'), ruinside: lam('ruinside'),
    mossTop: side6('ruinside', 'moss', 'ruinside'), whaleTop: side6('whaleside', 'whale', 'whaleside'), whaleside: lam('whaleside'),
    rail: lam('rail'),
    crystalA: new THREE.MeshBasicMaterial({ color: '#7fe7ff' }), crystalB: new THREE.MeshBasicMaterial({ color: '#ff6bd6' }),
    hole: new THREE.MeshBasicMaterial({ color: '#1f2f4a' }),
  };
  const env = new THREE.Group(), field = new THREE.Group(), fb = batch(), eb = batch(), spots = [];
  // las plataformas que se mueven no van en la cuadrícula fija: se construyen aparte y se desplazan
  const stat = Object.assign({}, a, { shapes: a.shapes.filter(sh => !sh.mv) });
  const has = (ix, iz) => groundAt(stat, ix + 0.5, iz + 0.5) !== null;
  const topK = lava ? 'ash' : isl ? 'grass2' : mine ? 'mine' : toxic ? 'ruin' : 'grass', low = lava || mine ? 'darkrock' : toxic ? 'ruinside' : 'dirt';
  const R = dome ? 0 : 16;
  for (let iz = -R; iz < R; iz++) for (let ix = -R; ix < R; ix++) {
    if (!has(ix, iz)) continue;
    const cx = ix + 0.5, cz = iz + 0.5, d = Math.hypot(cx, cz);
    const sf = surfaceAt(stat, cx, cz, 1, 0);
    if (sf && sf.block && a.blocks && a.blocks.some(bk => Math.abs(cx - bk.x) <= bk.w / 2 && Math.abs(cz - bk.z) <= bk.d / 2)) {
      // ruinas altas: columna de piedra con musgo arriba
      for (let y = 0; y < sf.y - 1; y++) fb.put('ruinside', cx, y + 0.5, cz);
      fb.put('mossTop', cx, sf.y - 0.5, cz);
      continue;
    }
    const inCyl = a.shapes.some(sh => sh.k === 'cyl' && (cx - sh.x) ** 2 + (cz - sh.z) ** 2 <= sh.r * sh.r);
    const onBox = !inCyl && a.shapes.some(sh => sh.k === 'box' && !sh.solid && !sh.mv && Math.abs(cx - sh.x) <= sh.w / 2 && Math.abs(cz - sh.z) <= sh.d / 2);
    let k = topK;
    if (onBox) k = 'plank';
    else if (a.id === 'lago' && (Math.abs(d - 2.4) < 0.5 || Math.abs(d - 9.4) < 0.5 || (iz === 0 && d < 9))) k = 'line';
    else if (lava && d < a.shapes[0].ri + 0.9) k = 'ember';
    if (k === 'plank') { fb.put('plankTop', cx, -0.15, cz, 0.96, 0.3, 1); continue; }
    const edge = !has(ix + 1, iz) || !has(ix - 1, iz) || !has(ix, iz + 1) || !has(ix, iz - 1);
    if (edge) fb.put(k + 'Top', cx, -0.5, cz); else fb.put(k + 'Flat', cx, 0, cz);
    if (edge) { fb.put(low, cx, -1.5, cz); if (sr() < 0.6) fb.put(low, cx, -2.5, cz, 0.9, 1, 0.9); }
    else if (k !== 'line' && k !== 'ember' && !mine && sr() < (lava ? 0.08 : toxic ? 0.12 : 0.3)) spots.push([cx + (sr() - 0.5) * 0.7, 0, cz + (sr() - 0.5) * 0.7, 0.55 + sr() * 0.35]);
  }
  for (const sh of a.shapes) {
    if (sh.k !== 'box' || sh.solid || sh.mv) continue;
    if (sh.rail) { for (const rz of [-0.4, 0.4]) fb.put('rail', sh.x, 0.06, sh.z + rz, sh.w, 0.1, 0.1); continue; }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) fb.put('bark', sh.x + sx * sh.w / 2, 0.3, sh.z + sz * (sh.d / 2 + 0.1), 0.18, 1.2, 0.18);
  }
  if (!dome) for (const p of a.pillars) {
    const w = p.r * 1.7, pk = lava || mine ? 'darkrock' : 'stone';
    for (let y = -2; y < Math.ceil(p.h); y++) fb.put(pk, p.x, y + 0.5, p.z, w, 1, w, (y % 2) * 0.15);
    fb.put(pk, p.x, Math.ceil(p.h) + 0.15, p.z, w * 1.2, 0.3, w * 1.2);
  }
  if (a.id === 'islas') for (const [x, z, s] of [[-10.5, 2.6, 0.7], [11, -2.4, 0.75], [-6.5, -3.8, 0.5], [6.4, 3.9, 0.55]]) tree(fb, x, 0, z, s);
  if (mine) {
    // viga y postes de la plataforma colgante
    fb.put('bark', 0, 9, -1, 14, 0.5, 0.5);
    for (const sx of [-1, 1]) fb.put('bark', sx * 7, 3.5, -1, 0.5, 11, 0.5);
  }
  fb.build(field, mats);
  if (spots.length) tufts(field, spots, lava ? ['#5e4b44', '#6e5a50', '#4a3a3e'] : toxic ? ['#5f8a3a', '#6fae4a', '#8fbf5a'] : ['#3f8f2f', '#58ab3a', '#77c44a', '#9bd85c']);

  // plataformas colgantes: tablones y cadenas que se balancean
  const movers = [];
  for (const sh of a.shapes) {
    if (!sh.mv) continue;
    const g = new THREE.Group(), mb = batch();
    for (let i = 0; i < Math.round(sh.d); i++) mb.put('plankTop', 0, -0.15, -sh.d / 2 + 0.5 + i, sh.w, 0.3, 0.92);
    for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let y = 0; y < 9; y++) mb.put('darkrock', cx * (sh.w / 2 - 0.15), y + 0.5, cz * (sh.d / 2 - 0.15), 0.12, 0.8, 0.12, y % 2 ? 0.8 : 0);
    mb.build(g, mats);
    g.position.set(sh.x, 0, sh.z);
    field.add(g); movers.push({ g, sh });
  }

  // la ballena: lomo de bloques a distintas alturas, aleta, espiráculo y ojos (todo se hunde junto)
  let whale = null;
  if (dome) {
    whale = new THREE.Group();
    const wb = batch(), D = a.dome, top0 = domeTop(a, 1);
    for (let iz = -9; iz < 9; iz++) for (let ix = -12; ix < 12; ix++) {
      const cx = ix + 0.5, cz = iz + 0.5, n2 = (cx / D.a) ** 2 + (cz / D.b) ** 2;
      if (n2 >= 1) continue;
      const h = Math.round((top0 - D.H + D.H * Math.sqrt(1 - n2)) * 4) / 4;
      if (h < -1.6) continue;
      wb.put('whaleTop', cx, h - 0.5, cz);
      wb.put('whaleside', cx, h - 1.5, cz); wb.put('whaleside', cx, h - 2.5, cz);
    }
    for (const p of a.pillars) for (let y = 0; y < Math.ceil(p.h + 1); y++) { const w = Math.max(0.4, 1.4 - y * 0.35); wb.put('whaleside', p.x, top0 + y + 0.5, p.z, w * 0.6, 1, w * 1.6); }
    const [bx, bz] = a.blowhole, bh = top0 - D.H + D.H * Math.sqrt(Math.max(0, 1 - (bx / D.a) ** 2 - (bz / D.b) ** 2));
    wb.put('hole', bx, bh + 0.02, bz, 0.9, 0.06, 0.9);
    for (const sz of [-1, 1]) { wb.put('stone', D.a * 0.92, top0 - D.H + 0.9, sz * D.b * 0.4, 0.5, 0.7, 0.7); wb.put('darkrock', D.a * 0.92 + 0.2, top0 - D.H + 0.95, sz * D.b * 0.4, 0.3, 0.4, 0.4); }
    wb.build(whale, mats);
    field.add(whale);
  }

  // palanca del estadio
  let lever = null;
  if (a.lever) {
    const lg = new THREE.Group(), lb = batch();
    lb.put('stone', 0, 0.15, 0, 0.8, 0.3, 0.8); lb.put('rail', 0, 0.32, 0, 0.9, 0.06, 0.9);
    lb.build(lg, mats);
    const arm = new THREE.Group(); arm.position.y = 0.3; lg.add(arm);
    const stick = new THREE.Mesh(BOX, new THREE.MeshLambertMaterial({ color: '#c9ced8' })); stick.scale.set(0.12, 0.8, 0.12); stick.position.y = 0.4; arm.add(stick);
    const knob = new THREE.Mesh(BOX, new THREE.MeshLambertMaterial({ color: '#ff5d4d', emissive: '#ff5d4d', emissiveIntensity: 0.5 }));
    knob.scale.setScalar(0.3); knob.position.y = 0.85; arm.add(knob);
    arm.rotation.z = 0.5;
    const ly = dome ? Math.round((domeTop(a, 1) - a.dome.H + a.dome.H * Math.sqrt(Math.max(0, 1 - (a.lever[0] / a.dome.a) ** 2 - (a.lever[1] / a.dome.b) ** 2))) * 4) / 4 : (surfaceAt(stat, a.lever[0], a.lever[1]) || { y: 0 }).y;
    lg.position.set(a.lever[0], ly, a.lever[1]);
    (whale || field).add(lg);
    lever = { g: lg, arm, knob };
  }

  // alrededores
  if (a.id === 'lago') {
    for (let i = 0; i < 26; i++) {
      const ang = (i / 26) * Math.PI * 2, r = 32 + (i % 3) * 5, x = Math.round(Math.cos(ang) * r), z = Math.round(Math.sin(ang) * r);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (dx * dx + dz * dz <= 5) { eb.put('grassTop', x + dx, -0.8, z + dz); eb.put('dirt', x + dx, -1.8, z + dz); }
      tree(eb, x, -0.3, z, 1.1 + (i % 4) * 0.2);
    }
  } else if (isl || dome) {
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2, r = (dome ? 34 : 30) + (i % 4) * 6, x = Math.round(Math.cos(ang) * r), z = Math.round(Math.sin(ang) * r), h = 3 + (i % 3) * 3;
      for (let y = -2; y < h; y++) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (Math.abs(dx) + Math.abs(dz) < 2 || y < h - 2) eb.put(y === h - 1 ? 'grass2Top' : 'rock', x + dx, y + 0.5, z + dz);
      tree(eb, x, h, z, 0.9);
    }
  } else if (mine) {
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2, r = 24 + (i % 3) * 4, x = Math.round(Math.cos(ang) * r), z = Math.round(Math.sin(ang) * r), h = 10 + (i % 4) * 3;
      for (let y = -8; y < h; y++) { const w = Math.max(1, Math.round((1 - (y + 8) / (h + 8)) * 5)); eb.put('darkrock', x, y + 0.5, z, w, 1, w, y * 0.2); }
      if (i % 2) for (let k = 0; k < 3; k++) eb.put(i % 4 === 1 ? 'crystalA' : 'crystalB', Math.round(Math.cos(ang) * (r - 4)) + k * 0.4, 1 + k * 0.9 + (i % 3), Math.round(Math.sin(ang) * (r - 4)), 0.7, 1.4, 0.7, 0.6);
    }
  } else if (toxic) {
    for (let i = 0; i < 22; i++) {
      const ang = (i / 22) * Math.PI * 2, r = 18 + (i % 4) * 3, x = Math.round(Math.cos(ang) * r), z = Math.round(Math.sin(ang) * r);
      if (i % 3 === 0) for (let y = -2; y < 2 + (i % 4); y++) eb.put('ruinside', x, y + 0.5, z, 1.3, 1, 1.3, y * 0.1);
      else tree(eb, Math.round(Math.cos(ang) * (r + 8)), -0.3, Math.round(Math.sin(ang) * (r + 8)), 1 + (i % 3) * 0.2);
    }
  } else {
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2, r = 26 + (i % 3) * 5, x = Math.round(Math.cos(ang) * r), z = Math.round(Math.sin(ang) * r), h = 5 + (i % 4) * 3;
      for (let y = -3; y < h; y++) { const w = Math.max(1, Math.round((1 - y / h) * 4)); eb.put('darkrock', x, y + 0.5, z, w, 1, w, y * 0.2); }
    }
  }
  eb.build(env, mats);
  // agua, lava, pantano o abismo
  const liqK = lava ? 'lava' : toxic ? 'swamp' : 'water';
  const lt = T[liqK].clone();
  lt.needsUpdate = true; lt.wrapS = lt.wrapT = THREE.RepeatWrapping; lt.repeat.set(160, 160);
  const liq = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), mine ? new THREE.MeshBasicMaterial({ color: '#0c0a12' })
    : lava ? new THREE.MeshBasicMaterial({ map: lt }) : new THREE.MeshLambertMaterial({ map: lt, transparent: true, opacity: 0.9, color: toxic ? '#c8b8d8' : '#a8b8c0' }));
  liq.rotation.x = -Math.PI / 2; liq.position.y = mine ? -14 : -1.3; liq.receiveShadow = !lava && !mine; env.add(liq);
  return {
    env, field, liquid: liq, lever,
    update(t, s, pt = 0) {
      if (whale) { field.scale.set(1, 1, 1); whale.position.y = domeTop(a, s) - domeTop(a, 1); }
      else field.scale.set(s, 1, s);
      for (const m of movers) m.g.position.x = m.sh.x + swingOf(m.sh, pt)[0];
      U.time.value = t;
      lt.offset.set(Math.sin(t * 0.4) * 0.05, t * (lava ? 0.05 : 0.02));
    },
  };
}

/* ---------- posproceso: desenfoque de maqueta (tilt-shift) y color ---------- */
export function makePost(renderer) {
  const rtA = new THREE.WebGLRenderTarget(1, 1, { samples: 4 }), rtB = new THREE.WebGLRenderTarget(1, 1);
  const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const BLUR = 'uniform sampler2D tDiffuse;uniform vec2 dir;uniform float focus,amt;varying vec2 vUv;void main(){float b=smoothstep(.1,.5,abs(vUv.y-focus))*amt;vec4 s=vec4(0.);float tw=0.;for(int i=-4;i<=4;i++){float w=1.-abs(float(i))/5.;s+=texture2D(tDiffuse,vUv+dir*float(i)*b)*w;tw+=w;}gl_FragColor=s/tw;';
  const mk = tail => new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2() }, focus: { value: 0.45 }, amt: { value: 2 } }, vertexShader: VS, fragmentShader: BLUR + tail, depthTest: false, depthWrite: false });
  const mH = mk('}'), mV = mk('vec3 c=gl_FragColor.rgb;float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,1.08)*vec3(1.04,1.,.94);c*=mix(.74,1.,smoothstep(.95,.35,length(vUv-.5)));gl_FragColor.rgb=c;}');
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mH); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    setSize(w, h, pr) {
      rtA.setSize(w * pr, h * pr); rtB.setSize(w * pr, h * pr);
      mH.uniforms.dir.value.set(1 / (w * pr), 0); mV.uniforms.dir.value.set(0, 1 / (h * pr));
      mH.uniforms.amt.value = mV.uniforms.amt.value = 2.1 * pr;
    },
    render(scene, camera, focus) {
      mH.uniforms.focus.value = mV.uniforms.focus.value = focus;
      renderer.setRenderTarget(rtA); renderer.render(scene, camera);
      quad.material = mH; mH.uniforms.tDiffuse.value = rtA.texture; renderer.setRenderTarget(rtB); renderer.render(qs, qc);
      quad.material = mV; mV.uniforms.tDiffuse.value = rtB.texture; renderer.setRenderTarget(null); renderer.render(qs, qc);
    },
  };
}
