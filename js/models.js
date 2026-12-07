// Modelos 3D hechos con primitivas: criaturas originales, orbes y arenas.
/* global THREE */
import { CREATURES } from './data.js';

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

  const orb = buildOrb(0.85, 0.55); orb.visible = false; orb.position.y = 0.85; root.add(orb);
  parts.orb = orb;
  parts.ghost = ghost;
  parts.cr = crIndex; parts.va = variant;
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

// ---------- arenas ----------
function tree(parent, x, z, s, leaf = '#3fae56') {
  stick(parent, '#7a4e2c', 0.18 * s, 1.6 * s, x, 0.8 * s, z);
  cone(parent, leaf, 1.0 * s, 2.2 * s, x, 2.3 * s, z);
  cone(parent, leaf, 0.75 * s, 1.6 * s, x, 3.2 * s, z);
}

export function buildArena(a) {
  const env = new THREE.Group();
  const field = new THREE.Group();
  const lava = a.hazard === 'lava';
  const top = lava ? '#3a2a2e' : (a.id === 'islas' ? '#7bcf5a' : '#5cc25a');
  const side = lava ? '#24171b' : '#8a6a4c';
  const anim = [];

  for (const sh of a.shapes) {
    if (sh.k === 'cyl') {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(sh.r, sh.r * 0.86, 2.4, 56), [mat(side), mat(top), mat(side)]);
      m.position.set(sh.x, -1.2, sh.z); m.receiveShadow = true; field.add(m);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(sh.r, 0.12, 6, 56), mat(lava ? '#4a363a' : '#e9e2c8'));
      rim.rotation.x = Math.PI / 2; rim.position.set(sh.x, 0.02, sh.z); field.add(rim);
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
  }
  for (const p of a.pillars) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r * 1.1, p.h + 2, 7), mat(lava ? '#2b2026' : '#9b9488'));
    m.position.set(p.x, (p.h + 2) / 2 - 2, p.z); m.castShadow = true; m.receiveShadow = true; field.add(m);
  }

  // agua o lava
  const liq = new THREE.Mesh(new THREE.PlaneGeometry(160, 160, 50, 50),
    lava ? mat('#ff5a1f', { emissive: '#ff3a00', emissiveIntensity: 0.75, roughness: 0.5 })
         : mat('#2fb6d8', { transparent: true, opacity: 0.92, roughness: 0.25, metalness: 0.05 }));
  liq.rotation.x = -Math.PI / 2; liq.position.y = -1.3; liq.receiveShadow = !lava; env.add(liq);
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
    update(t, s) { field.scale.set(s, 1, s); for (const f of anim) f(t); },
  };
}
