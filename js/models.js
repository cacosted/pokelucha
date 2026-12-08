// Modelos 3D hechos con primitivas: criaturas originales, orbes, objetos y arenas.
/* global THREE */
import { CREATURES, swingOf, domeTop } from './data.js';
import { look, buildPixelCreature, buildPixelArena } from './pixel.js';
import { addFur } from './plush.js';
import { STYLE } from './estilo.js';

const matCache = new Map();
function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0 }, o)));
  }
  return matCache.get(key);
}
const glow = (c, i = 0.9) => mat(c, { emissive: c, emissiveIntensity: i, roughness: 0.4 });
const SPH = new THREE.SphereGeometry(1, 24, 18);
const SPH_LO = new THREE.SphereGeometry(1, 12, 8);

function ball(parent, c, r, x, y, z, sx = 1, sy = 1, sz = 1, m) {
  const mesh = new THREE.Mesh(SPH, m || mat(c));
  mesh.scale.set(r * sx, r * sy, r * sz); mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
function cone(parent, c, r, h, x, y, z, rx = 0, ry = 0, rz = 0, m) {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, 12), m || mat(c));
  mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = true;
  parent.add(mesh); return mesh;
}
function stick(parent, c, r, h, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), mat(c));
  mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = true;
  parent.add(mesh); return mesh;
}

function eyes(head, y, z, spread = 0.17, size = 0.075, sleepy = false) {
  for (const s of [-1, 1]) {
    const e = ball(head, '#141625', size, s * spread, y, z, 1, sleepy ? 0.45 : 1.15, 0.7);
    e.castShadow = false;
    const hl = ball(head, '#ffffff', size * 0.35, s * spread + 0.025, y + size * 0.35, z + size * 0.5);
    hl.castShadow = false;
  }
}

export function buildCreature(crIndex, variant) {
  if (look.pixel) return buildPixelCreature(crIndex, variant, buildOrb);
  const cr = CREATURES[crIndex];
  const P = variant ? cr.alt : cr.pal;
  const root = new THREE.Group();
  const tilt = new THREE.Group(); root.add(tilt);
  const body = new THREE.Group(); tilt.add(body);
  const head = new THREE.Group(); body.add(head);
  const parts = { root, tilt, body, head, hands: [], feet: [], spin: null };
  const ghost = cr.id === 'bostezo';
  const ghostMat = mat(P.body, { transparent: true, opacity: 0.9 });

  if (!ghost) {
    ball(body, P.body, 0.52, 0, 0.62, 0, 1, 0.95, 0.92);
    ball(body, P.belly, 0.4, 0, 0.6, 0.2, 1, 1, 0.75);
  }
  const handColor = cr.id === 'topacio' ? P.belly : P.body;
  for (const s of [-1, 1]) {
    const h = ball(body, handColor, cr.id === 'topacio' ? 0.2 : 0.16, s * 0.56, 0.72, 0.12, cr.id === 'chispinguino' ? 0.55 : 1, cr.id === 'chispinguino' ? 1.3 : 1, 1, ghost ? ghostMat : undefined);
    if (cr.id === 'topacio') for (let i = -1; i <= 1; i++) cone(h, '#f3ead8', 0.18, 0.6, i * 0.45, -0.2, 0.8, Math.PI / 2.4, 0, 0);
    parts.hands.push(h);
    if (!ghost) {
      const f = ball(body, cr.id === 'chispinguino' ? P.accent : P.dark, 0.17, s * 0.22, 0.1, 0.05, 1, 0.6, 1.35);
      parts.feet.push(f);
    }
  }

  if (cr.id === 'brasadillo') {
    ball(head, P.body, 0.44, 0, 1.2, 0.02, 1, 0.9, 1.05);
    ball(head, P.belly, 0.2, 0, 1.12, 0.42, 0.8, 0.7, 1.4);
    ball(head, P.dark, 0.06, 0, 1.15, 0.69);
    cone(head, P.body, 0.11, 0.3, -0.24, 1.6, -0.05, 0, 0, 0.35);
    cone(head, P.body, 0.11, 0.3, 0.24, 1.6, -0.05, 0, 0, -0.35);
    eyes(head, 1.3, 0.36);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 16, Math.PI, Math.PI), mat(P.dark, { side: THREE.DoubleSide }));
    shell.position.set(0, 0.7, -0.02); shell.scale.set(1.02, 0.95, 1.05); shell.castShadow = true; body.add(shell);
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * 0.15 + (i % 3) * Math.PI * 0.35, ring = i < 3 ? 0.45 : 0.9;
      ball(body, P.accent, 0.08, Math.cos(a) * 0.45 * (i < 3 ? 1 : 0.6), 0.75 + ring * 0.3, -0.5 - (i < 3 ? 0 : 0.08), 1, 1, 1, glow(P.accent, 1.2));
    }
    cone(body, P.dark, 0.13, 0.55, 0, 0.35, -0.7, -Math.PI / 2.3, 0, 0);
  } else if (cr.id === 'ajolin') {
    ball(head, P.body, 0.46, 0, 1.2, 0.02, 1.25, 0.85, 1);
    eyes(head, 1.27, 0.37, 0.24);
    ball(head, P.accent, 0.07, -0.33, 1.13, 0.32, 1.4, 0.8, 0.5);
    ball(head, P.accent, 0.07, 0.33, 1.13, 0.32, 1.4, 0.8, 0.5);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      g.position.set(s * 0.52, 1.1 + i * 0.16, -0.05); g.rotation.z = s * (-0.9 + i * 0.55);
      stick(g, P.accent, 0.035, 0.36, s * 0.18, 0, 0, 0, 0, Math.PI / 2);
      ball(g, P.accent, 0.075, s * 0.38, 0, 0, 1.2, 1, 1);
      head.add(g);
    }
    ball(body, P.body, 0.4, 0, 0.5, -0.62, 0.35, 0.9, 1.4);
    ball(body, P.accent, 0.3, 0, 0.62, -0.75, 0.15, 0.9, 1.2);
  } else if (cr.id === 'capibrote') {
    ball(head, P.body, 0.46, 0, 1.2, 0.08, 0.95, 0.85, 1.2);
    ball(head, P.dark, 0.16, 0, 1.18, 0.6, 1.25, 0.65, 0.5);
    ball(head, P.body, 0.09, -0.3, 1.55, -0.12);
    ball(head, P.body, 0.09, 0.3, 1.55, -0.12);
    eyes(head, 1.33, 0.42, 0.22, 0.06, true);
    stick(head, '#3c8a3a', 0.025, 0.22, 0, 1.68, 0);
    const lf = ball(head, P.accent, 0.2, -0.13, 1.8, 0, 1, 0.18, 0.55); lf.rotation.z = 0.5;
    const rf = ball(head, P.accent, 0.2, 0.13, 1.8, 0, 1, 0.18, 0.55); rf.rotation.z = -0.5;
    parts.spin = null;
  } else if (cr.id === 'chispinguino') {
    ball(head, P.body, 0.44, 0, 1.2, 0, 1, 0.95, 0.95);
    ball(head, P.belly, 0.3, 0, 1.17, 0.22, 1.1, 0.8, 0.7);
    cone(head, P.accent, 0.1, 0.28, 0, 1.18, 0.55, Math.PI / 2, 0, 0);
    eyes(head, 1.3, 0.4, 0.15, 0.065);
    for (const s of [-1, 1]) {
      stick(head, P.dark, 0.025, 0.45, s * 0.16, 1.72, 0, 0, 0, -s * 0.35);
      ball(head, P.accent, 0.08, s * 0.24, 1.94, 0, 1, 1, 1, glow(P.accent, 1.3));
      ball(head, P.accent, 0.06, s * 0.28, 1.12, 0.32, 1.6, 0.5, 0.4);
    }
  } else if (cr.id === 'bostezo') {
    ball(body, P.body, 0.55, 0, 1.0, 0, 1, 1, 1, ghostMat);
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.74, 0.62, 20, 1, true), mat(P.body, { transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    skirt.position.y = 0.6; skirt.castShadow = true; body.add(skirt);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ball(body, P.body, 0.13, Math.sin(a) * 0.66, 0.3, Math.cos(a) * 0.66, 1, 1, 1, ghostMat);
    }
    cone(head, P.accent, 0.1, 0.3, 0.05, 1.62, -0.05, 0, 0, -0.5);
    eyes(head, 1.12, 0.48, 0.18, 0.08, true);
    ball(head, P.accent, 0.05, 0, 0.95, 0.53, 1.6, 0.7, 0.4);
  } else if (cr.id === 'topacio') {
    ball(head, P.body, 0.44, 0, 1.13, 0.05, 1, 0.92, 1);
    ball(head, '#ff8fb0', 0.12, 0, 1.08, 0.5, 1.15, 0.9, 0.9);
    eyes(head, 1.25, 0.4, 0.15, 0.045);
    const crys = [[0, 1.05, -0.45, 0.24], [-0.28, 0.85, -0.42, 0.18], [0.28, 0.85, -0.42, 0.18], [0, 0.6, -0.5, 0.16]];
    for (const [x, y, z, r] of crys) {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(r), glow(P.accent, 0.6));
      c.position.set(x, y, z); c.scale.set(0.7, 1.4, 0.7); c.rotation.x = -0.5; c.castShadow = true; body.add(c);
    }
  }

  // estrellas de mareo
  const stars = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), glow('#ffd84a', 0.8));
    const a = (i / 3) * Math.PI * 2;
    s.position.set(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5);
    stars.add(s);
  }
  stars.position.y = 1.85; stars.visible = false;
  root.add(stars);
  parts.stars = stars;

  const orb = buildOrb(0.95, 0.78); orb.visible = false; orb.position.y = 0.85; root.add(orb);
  parts.orb = orb;
  parts.ghost = ghost;
  parts.cr = crIndex; parts.va = variant; parts.px = false;
  if (STYLE === 'peluche') parts.furList = addFur(parts, cr.id, SPH);
  return parts;
}

export function buildOrb(r = 0.32, opacity = 0.85) {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(SPH, mat('#2fd6c9', { transparent: true, opacity, roughness: 0.15, metalness: 0.1, emissive: '#0b6f6a', emissiveIntensity: 0.35 }));
  shell.scale.setScalar(r); shell.castShadow = true; g.add(shell);
  const band = new THREE.Mesh(new THREE.TorusGeometry(r * 1.01, r * 0.09, 8, 32), mat('#ffc83a', { metalness: 0.4, roughness: 0.35 }));
  band.rotation.x = Math.PI / 2; g.add(band);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.22), glow('#fff3b0', 0.8));
  gem.position.y = r * 1.02; g.add(gem);
  return g;
}

// ---------- objetos del estadio ----------
export function buildItem(k) {
  if (k === 'orb') return buildOrb(0.32);
  const g = new THREE.Group();
  if (k === 'baya') {
    // baya redonda azul-violeta con hojas
    ball(g, '#5a5adf', 0.26, 0, 0, 0, 1, 0.92, 1);
    ball(g, '#8a8aff', 0.1, -0.09, 0.1, 0.18, 1, 1, 0.6).castShadow = false;
    stick(g, '#4a7a2a', 0.025, 0.14, 0, 0.27, 0);
    for (const s of [-1, 1]) { const l = ball(g, '#4fbf4a', 0.13, s * 0.1, 0.32, 0, 1, 0.25, 0.55); l.rotation.z = s * -0.5; }
  } else if (k === 'pocion') {
    // frasco con líquido morado y tapón blanco
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.42, 16), mat('#c88aff', { transparent: true, opacity: 0.85, roughness: 0.2, emissive: '#7a2aff', emissiveIntensity: 0.35 }));
    glass.castShadow = true; g.add(glass);
    stick(g, '#e9e6f2', 0.12, 0.08, 0, 0.25, 0);
    stick(g, '#ffffff', 0.08, 0.12, 0, 0.34, 0);
    const lbl = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.12, 16, 1, true), mat('#ffffff'));
    lbl.position.y = -0.02; g.add(lbl);
  } else if (k === 'hueso') {
    // garrote de hueso
    const bone = new THREE.Group();
    stick(bone, '#f3ead8', 0.06, 0.8, 0, 0, 0);
    for (const y of [-0.42, 0.42]) for (const x of [-0.06, 0.06]) ball(bone, '#f3ead8', 0.1, x, y, 0);
    bone.rotation.z = Math.PI / 2.6; g.add(bone);
  } else if (k === 'piedra') {
    // piedra verde con una veta de rayo
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), mat('#5fd06a', { emissive: '#ffe14a', emissiveIntensity: 0.25, roughness: 0.35 }));
    c.scale.set(1, 1.25, 0.9); c.castShadow = true; g.add(c);
    const bolt = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.36, 4), glow('#ffe14a', 1.2));
    bolt.position.set(0, 0, 0.2); bolt.rotation.set(Math.PI / 2, 0, 0.5); g.add(bolt);
  } else if (k === 'semillas') {
    // lanzasemillas: una vaina verde con boquilla
    const pod = new THREE.Group();
    const body = ball(pod, '#5fbf4a', 0.16, 0, 0, 0, 1, 1, 2.6);
    body.castShadow = true;
    for (let i = -1; i <= 1; i++) ball(pod, '#a8e07a', 0.07, 0.11, 0.05, i * 0.17, 1, 1, 1);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.18, 10), mat('#3f8a2f'));
    tip.rotation.x = Math.PI / 2; tip.position.z = 0.48; pod.add(tip);
    stick(pod, '#7a5230', 0.04, 0.3, 0, -0.18, -0.1, 0.3, 0, 0);
    g.add(pod);
  } else if (k === 'semilla') {
    ball(g, '#d9a441', 0.11, 0, 0, 0, 1, 0.8, 1.3).castShadow = false;
  } else if (k === 'raqueta') {
    // hoja-raqueta: una hoja grande con mango de rama
    const r = new THREE.Group();
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), mat('#4fbf4a', { side: THREE.DoubleSide }));
    leaf.scale.set(1, 1.35, 0.12); leaf.position.y = 0.42; leaf.castShadow = true; r.add(leaf);
    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.7, 0.05), mat('#2f7a2a')); vein.position.y = 0.42; r.add(vein);
    stick(r, '#7a5230', 0.04, 0.4, 0, 0, 0);
    g.add(r);
  } else if (k === 'caja') {
    // caja de suministros de madera con el emblema del orbe
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), mat('#b9824a'));
    box.castShadow = true; box.receiveShadow = true; g.add(box);
    for (const y of [-0.38, 0.38]) for (const r of [0, Math.PI / 2]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.1, 0.94), mat('#7a5230'));
      b.position.y = y; b.rotation.y = r; g.add(b);
    }
    for (const s of [-1, 1]) {
      const em = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), mat('#2fd6c9', { emissive: '#0b6f6a', emissiveIntensity: 0.4 }));
      em.position.z = s * 0.455; if (s < 0) em.rotation.y = Math.PI; g.add(em);
      const band = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.05), mat('#ffc83a'));
      band.position.z = s * 0.46; if (s < 0) band.rotation.y = Math.PI; g.add(band);
    }
  }
  return g;
}

// Corona para el podio
export function buildCrown() {
  const g = new THREE.Group();
  const gold = mat('#ffc83a', { metalness: 0.5, roughness: 0.3, emissive: '#7a5200', emissiveIntensity: 0.3 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.18, 20, 1, true), gold);
  band.material = mat('#ffc83a', { metalness: 0.5, roughness: 0.3, emissive: '#7a5200', emissiveIntensity: 0.3, side: THREE.DoubleSide });
  g.add(band);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 6), gold);
    c.position.set(Math.cos(a) * 0.31, 0.19, Math.sin(a) * 0.31); g.add(c);
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), glow(i % 2 ? '#2fd6c9' : '#ff5d8f', 0.8));
    gem.position.set(Math.cos(a) * 0.33, 0.02, Math.sin(a) * 0.33); g.add(gem);
  }
  return g;
}

export function buildPodium() {
  const g = new THREE.Group();
  const steps = [[0, 1.2, '#ffc83a'], [-1.9, 0.8, '#c9d2e0'], [1.9, 0.5, '#d9925a']];
  for (const [x, h, c] of steps) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.8, h, 1.8), mat(c, { roughness: 0.5 }));
    m.position.set(x, h / 2, 0); m.castShadow = true; m.receiveShadow = true; g.add(m);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.08, 1.86), mat('#ffffff'));
    top.position.set(x, h, 0); g.add(top);
  }
  return g;
}

// ---------- arenas ----------
function tree(parent, x, z, s, leaf = '#3fae56') {
  stick(parent, '#7a4e2c', 0.18 * s, 1.6 * s, x, 0.8 * s, z);
  cone(parent, leaf, 1.0 * s, 2.2 * s, x, 2.3 * s, z);
  cone(parent, leaf, 0.75 * s, 1.6 * s, x, 3.2 * s, z);
}

export function buildArena(a) {
  if (look.pixel) return buildPixelArena(a);
  const env = new THREE.Group();
  const field = new THREE.Group();
  const lava = a.hazard === 'lava', mine = a.id === 'mina', toxic = a.id === 'ruinas';
  const top = lava ? '#3a2a2e' : mine ? '#5a4a52' : toxic ? '#a9b0a0' : (a.id === 'islas' ? '#7bcf5a' : '#5cc25a');
  const side = lava ? '#24171b' : mine ? '#3a2e36' : toxic ? '#6f7a66' : '#8a6a4c';
  const anim = [], movers = [];

  for (const sh of a.shapes) {
    if (sh.solid) {
      // bloque macizo (andén de la mina, suelo de las ruinas o plataforma colgante)
      const g = new THREE.Group();
      const m = new THREE.Mesh(new THREE.BoxGeometry(sh.w, sh.mv ? 0.6 : 2.4, sh.d), [mat(side), mat(side), mat(sh.mv ? '#8a6a4c' : top), mat(side), mat(side), mat(side)]);
      m.position.y = sh.mv ? -0.3 : -1.2; m.receiveShadow = true; m.castShadow = !!sh.mv; g.add(m);
      if (sh.stone) {
        // baldosas de piedra
        for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
          if ((i + j) % 2) continue;
          const tile = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.04, 1.9), mat((i * 7 + j * 3) % 3 ? '#b8bfae' : '#9fa894'));
          tile.position.set(i * 2, 0.005, j * 2); tile.receiveShadow = true; g.add(tile);
        }
      } else if (mine && !sh.mv) {
        // bordes con vigas de madera
        for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, sh.d), mat('#7a5230')); b.position.set(sx * (sh.w / 2 - 0.1), 0.1, 0); g.add(b); }
      }
      if (sh.mv) {
        // plataforma colgante: tablones, cadenas y una viga arriba
        for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(sh.w, 0.06, 0.6), mat(i % 2 ? '#b07a45' : '#c48a50')); p.position.set(0, 0.02, -sh.d / 2 + 0.37 + i * 0.73); g.add(p); }
        for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 9, 6), mat('#4a4650', { metalness: 0.6, roughness: 0.4 }));
          ch.position.set(cx * (sh.w / 2 - 0.15), 4.5, cz * (sh.d / 2 - 0.15)); g.add(ch);
        }
      }
      g.position.set(sh.x, 0, sh.z);
      field.add(g);
      if (sh.mv) movers.push({ g, sh });
      continue;
    }
    if (sh.k === 'cyl') {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(sh.r, sh.r * 0.86, 2.4, 56), [mat(side), mat(top), mat(side)]);
      m.position.set(sh.x, -1.2, sh.z); m.receiveShadow = true; field.add(m);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(sh.r, 0.12, 6, 56), mat(lava ? '#4a363a' : '#e9e2c8'));
      rim.rotation.x = Math.PI / 2; rim.position.set(sh.x, 0.02, sh.z); field.add(rim);
    } else if (sh.k === 'box' && sh.rail) {
      // vía de vagonetas: traviesas y dos raíles
      const base = new THREE.Mesh(new THREE.BoxGeometry(sh.w, 0.3, sh.d), mat('#4a3a32'));
      base.position.set(sh.x, -0.15, sh.z); base.receiveShadow = true; field.add(base);
      for (let i = 0; i < Math.round(sh.w / 0.7); i++) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, sh.d * 0.9), mat('#7a5230'));
        t.position.set(sh.x - sh.w / 2 + 0.35 + i * 0.7, 0.03, sh.z); field.add(t);
      }
      for (const rz of [-0.4, 0.4]) {
        const r = new THREE.Mesh(new THREE.BoxGeometry(sh.w, 0.07, 0.07), mat('#9aa0ab', { metalness: 0.7, roughness: 0.3 }));
        r.position.set(sh.x, 0.09, sh.z + rz); field.add(r);
      }
    } else if (sh.k === 'box') {
      const n = Math.round(sh.w / 0.5);
      for (let i = 0; i < n; i++) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.22, sh.d), mat(i % 2 ? '#b07a45' : '#c48a50'));
        p.position.set(sh.x - sh.w / 2 + 0.25 + i * 0.5, -0.11, sh.z); p.receiveShadow = true; p.castShadow = true; field.add(p);
      }
      for (const sz of [-1, 1]) {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, sh.w, 6), mat('#e9d7a6'));
        rope.rotation.z = Math.PI / 2; rope.position.set(sh.x, 0.55, sh.z + sz * (sh.d / 2 + 0.05)); field.add(rope);
        for (const sx of [-1, 1]) stick(field, '#6b4426', 0.07, 1.1, sh.x + sx * sh.w / 2, 0.15, sh.z + sz * (sh.d / 2 + 0.05));
      }
    } else if (sh.k === 'ring') {
      const shape = new THREE.Shape();
      shape.absarc(0, 0, sh.r, 0, Math.PI * 2, false);
      const hole = new THREE.Path(); hole.absarc(0, 0, sh.ri, 0, Math.PI * 2, true); shape.holes.push(hole);
      const g = new THREE.ExtrudeGeometry(shape, { depth: 2.4, bevelEnabled: false, curveSegments: 48 });
      const m = new THREE.Mesh(g, [mat(top, { side: THREE.DoubleSide }), mat(side, { side: THREE.DoubleSide })]);
      m.rotation.x = Math.PI / 2; m.position.set(sh.x, 0, sh.z); m.receiveShadow = true; field.add(m);
      const glowRing = new THREE.Mesh(new THREE.TorusGeometry(sh.ri, 0.08, 6, 48), glow('#ff7a2a', 1.2));
      glowRing.rotation.x = Math.PI / 2; glowRing.position.set(sh.x, 0.03, sh.z); field.add(glowRing);
    }
  }

  if (a.id === 'lago') {
    const line = mat('#f4f7ef');
    const c = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.5, 48), line); c.rotation.x = -Math.PI / 2; c.position.y = 0.012; field.add(c);
    const mid = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 19), line); mid.rotation.x = -Math.PI / 2; mid.rotation.z = Math.PI / 2; mid.position.y = 0.011; field.add(mid);
    const o = new THREE.Mesh(new THREE.RingGeometry(9.3, 9.5, 64), line); o.rotation.x = -Math.PI / 2; o.position.y = 0.012; field.add(o);
    const cols = ['#ff5d4d', '#2f8cff', '#ffc83a', '#2fbf5a'];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(ang) * 10.25, z = Math.sin(ang) * 10.25;
      stick(field, '#e9e2c8', 0.05, 1.6, x, 0.8, z);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.38), mat(cols[i % 4], { side: THREE.DoubleSide }));
      f.position.set(x + 0.3, 1.4, z); field.add(f); anim.push(t => { f.rotation.y = Math.sin(t * 3 + i) * 0.4; });
    }
    for (let i = 0; i < 26; i++) {
      const ang = (i / 26) * Math.PI * 2, r = 34 + (i % 3) * 4;
      tree(env, Math.cos(ang) * r, Math.sin(ang) * r, 1.4 + (i % 4) * 0.35, i % 2 ? '#3fae56' : '#2e9446');
    }
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2 + 0.3;
      ball(env, '#6fcf6a', 14, Math.cos(ang) * 58, -6, Math.sin(ang) * 58, 1.4, 0.8, 1.2);
    }
  } else if (a.id === 'islas') {
    for (const [x, z, s] of [[-10.5, 2.6, 0.7], [11, -2.4, 0.75], [-6.5, -3.8, 0.5], [6.4, 3.9, 0.55]]) tree(field, x, z, s, '#2fa24c');
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2, r = 30 + (i % 4) * 6;
      const h = 4 + (i % 3) * 3;
      const rock = new THREE.Mesh(new THREE.CylinderGeometry(2 + (i % 2), 3.5, h, 7), mat('#b9937a'));
      rock.position.set(Math.cos(ang) * r, h / 2 - 2, Math.sin(ang) * r); env.add(rock);
      tree(env, Math.cos(ang) * r, Math.sin(ang) * r + 0.01, 0.9, '#2fa24c');
    }
  } else if (a.id === 'crater') {
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2, r = 26 + (i % 3) * 5, h = 6 + (i % 4) * 3;
      const m = new THREE.Mesh(new THREE.ConeGeometry(4 + (i % 3), h, 7), mat('#2a1c22'));
      m.position.set(Math.cos(ang) * r, h / 2 - 3, Math.sin(ang) * r); env.add(m);
    }
  } else if (mine) {
    // cueva: paredes de roca, cristales que brillan y una viga para la plataforma colgante
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2, r = 24 + (i % 3) * 4, h = 14 + (i % 4) * 4;
      const m = new THREE.Mesh(new THREE.ConeGeometry(5 + (i % 3), h, 6), mat('#2a2230'));
      m.position.set(Math.cos(ang) * r, h / 2 - 8, Math.sin(ang) * r); env.add(m);
      if (i % 2) {
        const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.9 + (i % 3) * 0.4), glow(i % 4 === 1 ? '#7fe7ff' : '#ff6bd6', 0.9));
        c.position.set(Math.cos(ang) * (r - 4), 1 + (i % 3), Math.sin(ang) * (r - 4)); c.scale.y = 1.8; env.add(c);
      }
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 0.5), mat('#6b4426'));
    beam.position.set(0, 9, -1); field.add(beam);
    for (const sx of [-1, 1]) stick(field, '#6b4426', 0.25, 11, sx * 7, 3.5, -1);
    // faroles
    for (const [x, z] of [[-6, -6], [6, 6], [-6, 6], [6, -6]]) {
      stick(field, '#4a3a32', 0.05, 1.6, x, 0.8, z);
      ball(field, '#ffd27a', 0.16, x, 1.7, z, 1, 1.3, 1, glow('#ffd27a', 1.2));
    }
  } else if (toxic) {
    // ruinas: bloques altos, estatuas rotas y juncos en el pantano
    for (const b of a.blocks) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h + 0.02, b.d), mat('#8e9682'));
      m.position.set(b.x, b.h / 2, b.z); m.castShadow = true; m.receiveShadow = true; field.add(m);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.2, 0.18, b.d + 0.2), mat('#a7ae99'));
      cap.position.set(b.x, b.h - 0.05, b.z); cap.castShadow = true; field.add(cap);
      const moss = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.7, 0.05, b.d * 0.5), mat('#6fae4a'));
      moss.position.set(b.x - b.w * 0.1, b.h + 0.06, b.z); field.add(moss);
    }
    for (let i = 0; i < 22; i++) {
      const ang = (i / 22) * Math.PI * 2, r = 18 + (i % 4) * 3;
      if (i % 3 === 0) { const col = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 3 + (i % 5), 8), mat('#8e9682')); col.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r); col.rotation.z = (i % 2 ? 0.25 : -0.15); env.add(col); }
      else tree(env, Math.cos(ang) * (r + 8), Math.sin(ang) * (r + 8), 1.2 + (i % 3) * 0.3, '#4f7a3a');
    }
  }
  let whale = null;
  if (a.dome) {
    // la ballena: lomo, aleta, espiráculo, ojos y cola (todo se hunde junto)
    whale = new THREE.Group();
    const D = a.dome, top0 = domeTop(a, 1);
    const back = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat('#4f6f9a'));
    back.scale.set(D.a, D.H, D.b); back.position.y = top0 - D.H; back.receiveShadow = true; whale.add(back);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), mat('#dfe8f0'));
    belly.scale.set(D.a * 0.96, D.H * 0.75, D.b * 0.96); belly.position.y = top0 - D.H - 0.9; whale.add(belly);
    for (let i = 0; i < 7; i++) { // manchas claras en el lomo
      const sp = new THREE.Mesh(new THREE.CircleGeometry(0.5 + (i % 3) * 0.25, 18), mat('#7d9cc4'));
      const x = -6 + i * 2.1, z = (i % 2 ? 1 : -1) * (2 + (i % 3)), n2 = (x / D.a) ** 2 + (z / D.b) ** 2;
      sp.rotation.x = -Math.PI / 2; sp.position.set(x, top0 - D.H + D.H * Math.sqrt(1 - n2) + 0.03, z); whale.add(sp);
    }
    for (const p of a.pillars) { // aleta dorsal
      const fin = new THREE.Mesh(new THREE.ConeGeometry(p.r * 1.25, p.h + 1.4, 4), mat('#3f5f8a'));
      fin.scale.set(0.55, 1, 1.4); fin.position.set(p.x, top0 + (p.h + 1.4) / 2 - 0.7, p.z); fin.castShadow = true; whale.add(fin);
    }
    const [bx, bz] = a.blowhole;
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), mat('#1f2f4a'));
    hole.rotation.x = -Math.PI / 2; hole.position.set(bx, top0 - D.H + D.H * Math.sqrt(1 - (bx / D.a) ** 2 - (bz / D.b) ** 2) + 0.04, bz); whale.add(hole);
    for (const sz of [-1, 1]) { // ojos en el morro
      const ex = D.a * 0.88, ez = sz * D.b * 0.4;
      ball(whale, '#ffffff', 0.45, ex, top0 - D.H + 0.9, ez); ball(whale, '#141625', 0.25, ex + 0.25, top0 - D.H + 0.95, ez);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1, 3), mat('#4f6f9a'));
    tail.scale.set(1, 0.35, 1.6); tail.rotation.z = Math.PI / 2; tail.position.set(-D.a - 1.6, top0 - D.H + 0.6, 0); whale.add(tail);
    anim.push(t => { tail.rotation.y = Math.sin(t * 1.2) * 0.3; });
    field.add(whale);
    for (let i = 0; i < 9; i++) { // islotes lejanos
      const ang = (i / 9) * Math.PI * 2, r = 36 + (i % 3) * 6;
      const rock = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 4, 4 + (i % 3) * 2, 7), mat('#b9937a'));
      rock.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r); env.add(rock);
      tree(env, Math.cos(ang) * r, Math.sin(ang) * r + 0.01, 1, '#2fa24c');
    }
  }
  if (!a.dome) for (const p of a.pillars) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r * 1.1, p.h + 2, 7), mat(lava ? '#2b2026' : mine ? '#4a3a32' : '#9b9488'));
    m.position.set(p.x, (p.h + 2) / 2 - 2, p.z); m.castShadow = true; m.receiveShadow = true; field.add(m);
  }
  // palanca del estadio (dispara el peligro contra los demás)
  let lever = null;
  if (a.lever) {
    const lg = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.25, 16), mat('#3a3f4a', { metalness: 0.5, roughness: 0.4 }));
    base.position.y = 0.12; base.castShadow = true; lg.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.05, 6, 24), mat('#ffc83a'));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.26; lg.add(ring);
    const arm = new THREE.Group(); arm.position.y = 0.25; lg.add(arm);
    stick(arm, '#c9ced8', 0.05, 0.8, 0, 0.4, 0);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), mat('#ff5d4d', { emissive: '#ff5d4d', emissiveIntensity: 0.5 }));
    knob.position.y = 0.82; arm.add(knob);
    arm.rotation.z = 0.5;
    let ly = 0;
    if (a.dome) { const D = a.dome; ly = domeTop(a, 1) - D.H + D.H * Math.sqrt(Math.max(0, 1 - (a.lever[0] / D.a) ** 2 - (a.lever[1] / D.b) ** 2)); }
    lg.position.set(a.lever[0], ly, a.lever[1]);
    (whale || field).add(lg);
    lever = { g: lg, arm, knob };
  }

  // agua, lava, pantano venenoso o abismo
  const liqMat = lava ? mat('#ff5a1f', { emissive: '#ff3a00', emissiveIntensity: 0.75, roughness: 0.5 })
    : toxic ? mat('#5a4a6e', { emissive: '#3a2a4e', emissiveIntensity: 0.25, transparent: true, opacity: 0.95, roughness: 0.35 })
    : mine ? mat('#0c0a12', { roughness: 1 })
    : mat('#2fb6d8', { transparent: true, opacity: 0.92, roughness: 0.25, metalness: 0.05 });
  const liq = new THREE.Mesh(new THREE.PlaneGeometry(160, 160, 50, 50), liqMat);
  liq.rotation.x = -Math.PI / 2; liq.position.y = mine ? -14 : -1.3; liq.receiveShadow = !lava && !mine; env.add(liq);
  const pos = liq.geometry.attributes.position;
  const base = Float32Array.from(pos.array);
  anim.push(t => {
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1];
      pos.array[i * 3 + 2] = Math.sin(x * 0.35 + t * 1.6) * 0.18 + Math.cos(y * 0.3 + t * 1.2) * 0.18;
    }
    pos.needsUpdate = true;
  });

  return {
    env, field, liquid: liq,
    lever,
    update(t, s, pt = 0) {
      if (whale) { field.scale.set(1, 1, 1); whale.position.y = domeTop(a, s) - domeTop(a, 1); }
      else field.scale.set(s, 1, s);
      for (const f of anim) f(t);
      for (const m of movers) m.g.position.x = m.sh.x + swingOf(m.sh, pt)[0];
    },
  };
}
