// Simulación: movimiento, golpes, agarres, especiales, orbes, bots, partidas y sincronización.
import { CREATURES, ARENAS, groundAt, surfaceAt, typeMult, RULES, BOT_NAMES, DIFFICULTY, ITEMS, ITEM_KEYS, fogRadius, pillarTop, xzScale } from './data.js';
import { sfx } from './audio.js';

const SPEED = 6.4, ACC_G = 48, ACC_A = 14, GRAV = 24, JUMP = 8.4, RAD = 0.5;
// Carga del especial: se llena rápido al recibir daño y poco a poco al darlo (mecánica de remontada).
const CHARGE_TAKEN = 1.6, CHARGE_DEALT = 0.5;
const SWIM_Y = -1.1, SWIM_DRAIN = 14; // nadar gasta el aguante: con la barra llena dura unos 7 s
const HANG_Y = -1.15, HANG_DRAIN = 7, CLIMB_DRAIN = 18; // colgarse del borde y trepar también gastan aguante
const SPRINT_MULT = 1.55, SPRINT_DRAIN = 16;          // esprintar gasta aguante
const now = () => performance.now() / 1000;
const r2 = v => Math.round(v * 100) / 100;
const r1 = v => Math.round(v * 10) / 10;

export const G = {
  deviceId: Math.random().toString(36).slice(2, 10),
  isHost: true,
  online: false,
  ents: new Map(),
  M: null,          // estado de la partida (lo decide el anfitrión)
  orbs: [],         // orbes en el suelo
  projs: [],        // orbes lanzados por este dispositivo
  rprojs: [],       // orbes lanzados por otros
  fx: [],           // eventos para el render/UI
  scale: 1,
  myHits: [], hitSeq: 0, seen: new Map(),
  orbSeq: 0, orbTimer: 6, claimed: new Map(),
  hostSince: Date.now(),
  hostMissingT: 0,
  lastPresence: new Map(),
  devices: new Map(),
  prefs: { hz: true, df: 1, bo: 3 },   // ajustes por defecto del anfitrión
  hzSeq: 0, hzTimer: 8,
  pt: 0,            // reloj de las plataformas que se mueven (lo marca el anfitrión)
  ptAt: 0,
  ready: false,     // este dispositivo ha pulsado «Listo» en la sala
  devReady: new Map(), devList: [],
  leverN: 0, leverBy: null, leverSeen: new Map(),   // palancas: peticiones al anfitrión
  stats: new Map(), rstats: new Map(),               // estadísticas del combate (propias y de otros dispositivos)
};

// ---------- estadísticas del combate ----------
export function statOf(id) {
  let st = G.stats.get(id);
  if (!st) { st = { dmg: 0, it: 0, th: 0, out: 0, ko: [] }; G.stats.set(id, st); }
  return st;
}
function resetStats() { G.stats.clear(); G.rstats.clear(); }

export const arena = () => ARENAS[(G.M && G.M.a) || 0];
const gAt = (x, z) => groundAt(arena(), x, z, G.scale, G.pt);
const sAt = (x, z) => surfaceAt(arena(), x, z, G.scale, G.pt);
// Radio libre de niebla tóxica ahora mismo (Infinity si no hay)
export const fogNow = () => (arena().toxic && G.M && G.M.ph === 'play' ? fogRadius(G.M.t) : Infinity);
// Lo que se sostiene con agarrar: id de una criatura, o «tipo:id» de un objeto
export const isItemHold = h => typeof h === 'string' && h.includes(':');
export const holdKind = h => (isItemHold(h) ? h.split(':')[0] : null);
const fwd = e => [Math.sin(e.yaw), Math.cos(e.yaw)];
const typeOf = e => CREATURES[e.cr].type;
const emit = (k, o) => G.fx.push(Object.assign({ k }, o));

export function newMatch(a = 0) {
  return { ph: 'lobby', s: 1, a, r: [], w: {}, win: null, t: 0, sc: 1, bt: 0, O: [], hs: G.hostSince, hz: !!G.prefs.hz, df: G.prefs.df | 0, E: [], bo: G.prefs.bo || 3, n: 0, rep: !!G.prefs.rep, lv: 0, lvN: 0 };
}

export function makeEnt(o) {
  return Object.assign({
    id: '', name: 'Jugador', cr: 0, va: 0, col: 0, local: true, bot: false, ctrl: null,
    x: 0, y: 2, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, onGround: false,
    st: 100, dizzy: 0, stun: 0, kbT: 0, regenT: 0, phase: 0, caught: 0,
    hold: null, holdT: 0, punchCd: 0, pa: 0, arm: 0, kick: 0, spCd: 0, sa: 0, charge: 0, spT: 0, slam: false, dashHit: null,
    out: false, spec: false, respawnT: 0, prev: {}, lastHitBy: null, lastHitT: -99, ai: null,
    hang: null, hangCd: 0, climbing: false, wallT: 0, item: null, uses: 0, emN: 0, emK: 0, emT: 0, fogT: 0, sprinting: false, dunkT: 0,
    // render
    rx: 0, ry: 2, rz: 0, ryaw: 0,
  }, o);
}

export function localEnts() { return [...G.ents.values()].filter(e => e.local); }
export function allEnts() { return [...G.ents.values()]; }

// ---------- utilidades de combate ----------
function targetsOf(e) {
  const out = [];
  for (const o of G.ents.values()) {
    if (o === e || o.out || o.spec || o.phase > 0) continue;
    out.push(o);
  }
  return out;
}

export function findHolder(e) {
  for (const o of G.ents.values()) if (o !== e && !o.out && o.hold === e.id) return o;
  return null;
}

function handPos(h) {
  const [fx, fz] = fwd(h);
  return [h.x + fx * 0.15, h.y + 1.8, h.z + fz * 0.15];
}

function sendHit(att, tgt, h) {
  // los bots pegan más flojo según la dificultad (en fácil, un 30% menos de daño y un 15% menos de empuje)
  if (att.bot && G.M) { const pw = DIFFICULTY[Math.max(0, Math.min(2, G.M.df | 0))].power || 1; if (pw !== 1) h = Object.assign({}, h, { d: (h.d || 0) * pw, k: h.k.map(v => v * (0.5 + pw * 0.5)) }); }
  const hit = { a: att.id, t: tgt.id, d: h.d || 0, k: h.k, s: h.s || 0, ty: typeOf(att), kind: h.kind };
  const mult = typeMult(hit.ty, typeOf(tgt));
  hitFx(hit, tgt, mult);
  if (att.local && hit.d > 0 && typeof att.charge === 'number') att.charge = Math.min(100, att.charge + hit.d * mult * CHARGE_DEALT);
  if (att.local && hit.d > 0 && G.M && G.M.ph === 'play') statOf(att.id).dmg += hit.d;
  if (tgt.local) applyHit(tgt, hit);
  else G.myHits.push({ q: ++G.hitSeq, at: now(), h: hit });
}

function hitFx(hit, tgt, mult) {
  tgt.lastHitBy = hit.a; tgt.lastHitT = now();
  emit('hit', { x: tgt.x, y: tgt.y + 1, z: tgt.z, kind: hit.kind, ty: hit.ty, id: tgt.id, a: hit.a, kx: hit.k[0], kz: hit.k[2], d: hit.d });
  if (hit.kind === 'capture') return;
  if (hit.d > 0 && mult > 1) emit('popup', { x: tgt.x, y: tgt.y + 2.2, z: tgt.z, text: '¡Súper eficaz!', cls: 'good' });
  else if (hit.d > 0 && mult < 1) emit('popup', { x: tgt.x, y: tgt.y + 2.2, z: tgt.z, text: 'Poco eficaz…', cls: 'meh' });
}

export function applyHit(e, hit) {
  if (e.out || e.phase > 0) return;
  const cr = CREATURES[e.cr];
  if (hit.kind === 'capture') {
    if (e.caught <= 0) {
      // Atrapa siempre. Cada sacudida del orbe (cada 1,1 s) tiene una probabilidad de fuga:
      // mareado ~8%; con aguante, de 15% (casi vacío) a 70% (lleno).
      const st = Math.max(0, Math.min(100, e.st));
      e.capEsc = e.dizzy > 0 ? 0.08 : 0.15 + 0.55 * st / 100;
      e.capSt = e.dizzy > 0 ? 0 : st; e.capShake = 1.1; e.capMash = 0;
      e.caught = 4.5; e.dizzy = 0; e.st = 0;
      const h = findHolder(e); if (h && h.local) h.hold = null;
      emit('popup', { x: e.x, y: e.y + 2.2, z: e.z, text: '¡Atrapado!', cls: 'cap' });
      sfx('caught');
      return;
    }
    hit = Object.assign({}, hit, { d: 10 });
  }
  const mult = typeMult(hit.ty, cr.type);
  if (e.hang) {
    // colgado del borde: los golpes no te empujan, pero te van soltando las manos
    e.st -= hit.d * mult * 1.5; e.regenT = 2.4;
    if (hit.d > 0) e.charge = Math.min(100, (e.charge || 0) + hit.d * mult * CHARGE_TAKEN);
    if (e.st <= 0) { e.st = 0; dropHang(e); emit('popup', { x: e.x, y: e.y + 2, z: e.z, text: '¡Se soltó!', cls: 'meh' }); }
    return;
  }
  const cm = e.caught > 0 ? 1.7 : 1;
  e.st -= hit.d * mult;
  if (hit.d > 0) e.charge = Math.min(100, (e.charge || 0) + hit.d * mult * CHARGE_TAKEN);
  const w = 1 / cr.weight;
  e.vx = hit.k[0] * cm * w; e.vy = hit.k[1] * cm * Math.sqrt(w); e.vz = hit.k[2] * cm * w;
  if (e.vy > 0) { e.onGround = false; e.y += 0.05; }
  e.kbT = 0.4; e.stun = Math.max(e.stun, hit.s); e.regenT = 2.4;
  if (e.st <= 0 && e.dizzy <= 0 && e.caught <= 0) { e.st = 0; e.dizzy = 3.4; }
  if (e.hold && (e.dizzy > 0 || e.stun > 0)) dropHold(e);
  if (e.item && e.dizzy > 0) e.item = null; // mareado, se te cae el garrote
}

function dropHold(e) { e.hold = null; e.holdT = 0; }

// ---------- acciones ----------
// Lanzasemillas: dispara una semilla rápida en línea recta
function shootSeed(e) {
  const [fx, fz] = fwd(e);
  e.punchCd = 0.35; e.punchAnim = 0.2;
  G.projs.push({ id: 's' + (++G.orbSeq) + '-' + G.deviceId, k: 'semilla', by: e.id, x: e.x + fx * 0.7, y: e.y + 1.0, z: e.z + fz * 0.7, vx: fx * 22, vy: 0.6, vz: fz * 22, life: 0.75, bounced: true });
  sfx('seed');
  if (--e.uses <= 0) { e.item = null; emit('popup', { x: e.x, y: e.y + 2.3, z: e.z, text: '¡Sin semillas!', cls: 'meh' }); }
}

// Hoja-raqueta: devuelve lo que te lancen (orbes, piedras, cajas, semillas…)
function reflectNear(e) {
  const [fx, fz] = fwd(e);
  const near = p => { const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz); return d < 2.6 && Math.abs(p.y - e.y - 1) < 1.6 && (d < 0.5 || (dx * fx + dz * fz) / d > 0.1); };
  let n = 0;
  for (const p of G.projs) {
    if (p.by === e.id || !near(p)) continue;
    const spd = Math.max(16, Math.hypot(p.vx, p.vz));
    p.vx = fx * spd; p.vz = fz * spd; p.vy = 2.5; p.by = e.id; p.life = 2; n++;
  }
  for (const rp of G.rprojs) {
    if (!near(rp)) continue;
    const owner = [...G.ents.values()].find(o => !o.local && o.dev === rp.d);
    if (!owner) continue;
    // aviso a su dueño para que quite el suyo, y lanzamos una copia de vuelta
    G.myHits.push({ q: ++G.hitSeq, at: now(), h: { a: e.id, t: owner.id, d: 0, k: [0, 0, 0], s: 0, ty: rp.id, kind: 'reflect' } });
    G.projs.push({ id: 'rf' + (++G.orbSeq) + '-' + G.deviceId, k: rp.k || 'orb', by: e.id, x: rp.x, y: rp.y, z: rp.z, vx: fx * 18, vy: 2.5, vz: fz * 18, life: 2, bounced: false });
    rp.gone = true; n++;
  }
  G.rprojs = G.rprojs.filter(r => !r.gone);
  if (n) { emit('popup', { x: e.x, y: e.y + 2.4, z: e.z, text: '¡Devuelto!', cls: 'good' }); sfx('reflect'); }
}

function doPunch(e) {
  e.punchCd = 0.36; e.pa++; e.arm ^= 1; e.punchAnim = 0.25;
  const [fx, fz] = fwd(e);
  const sp = Math.hypot(e.vx, e.vz);
  let dmg = 10, kb = 4, up = 2.2, range = 1.45, kind = 'punch';
  if (e.item === 'semillas') { shootSeed(e); return; }
  if (e.swim) { dmg = 6; kb = 3; up = 1; range = 1.4; }
  else if (e.sprinting && e.onGround && sp > 7 && !e.item) {
    // Placaje: golpe a la carrera
    kind = 'placaje'; dmg = 14; kb = 8; up = 3; range = 1.7; e.punchCd = 0.55;
    e.vx += fx * 4; e.vz += fz * 4;
  } else if (!e.onGround && sp > 2.5 && !e.item) {
    kind = 'kick'; e.kick = 0.4; dmg = 18; kb = 6.5; up = 3.5; range = 1.75;
    e.vx += fx * 5; e.vz += fz * 5;
  } else if (e.item === 'hueso') {
    kind = 'hueso'; dmg = 15; kb = 6.5; up = 3; range = 2.15; e.punchCd = 0.45;
    if (--e.uses <= 0) { e.item = null; emit('popup', { x: e.x, y: e.y + 2.3, z: e.z, text: '¡Se rompió el garrote!', cls: 'meh' }); }
  } else if (e.item === 'raqueta') {
    kind = 'raqueta'; dmg = 10; kb = 9; up = 3.5; range = 2.0; e.punchCd = 0.45;
    reflectNear(e);
    if (--e.uses <= 0) { e.item = null; emit('popup', { x: e.x, y: e.y + 2.3, z: e.z, text: '¡Se rompió la hoja-raqueta!', cls: 'meh' }); }
  }
  if (e.phase > 0 || e.ghostBuff > 0) dmg *= 1.5;
  let any = false;
  for (const o of targetsOf(e)) {
    const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz);
    if (d > range + (o.caught > 0 ? 0.3 : 0) || Math.abs(o.y - e.y) > 1.5) continue;
    if (d > 0.35 && (dx * fx + dz * fz) / d < 0.25) continue;
    sendHit(e, o, { d: dmg, k: [fx * kb, up, fz * kb], kind });
    any = true;
  }
  sfx(any ? kind : 'whiff');
}

function tryGrab(e) {
  if (e.swim) { grabSwimmer(e); return; }
  if (tryLever(e)) return;
  const near = G.orbs.filter(it => Math.hypot(it.x - e.x, it.z - e.z) < 1.4 && Math.abs((it.y || 0) - e.y) < 1.4)
    .sort((a, b) => (ITEMS[a.k || 'orb'].use === 'eat' ? 0 : 1) - (ITEMS[b.k || 'orb'].use === 'eat' ? 0 : 1));
  // con el garrote en la mano, agarrar lo lanza (salvo que haya algo que comer o estés contra una pared: entonces trepas)
  if (e.item && e.wallT <= 0 && !(near[0] && ITEMS[near[0].k || 'orb'].use === 'eat')) { throwItem(e, e.item, 'w' + (++G.orbSeq)); e.item = null; return; }
  for (const it of near) {
    {
      const k = it.k || 'orb', def = ITEMS[k];
      if (def.use !== 'eat' && e.item) continue;
      G.claimed.set(it.id, now());
      G.orbs = G.orbs.filter(o => o !== it);
      if (G.M && G.M.ph === 'play') statOf(e.id).it++;
      if (def.use === 'eat') eatItem(e, k);
      else if (def.use === 'weapon') { e.item = k; e.uses = def.uses || 8; sfx('grab'); emit('popup', { x: e.x, y: e.y + 2.3, z: e.z, text: def.name, cls: 'good' }); }
      else { e.hold = k + ':' + it.id; e.holdT = 0; sfx('grab'); }
      return;
    }
  }
  const [fx, fz] = fwd(e);
  let best = null, bd = 9;
  for (const o of targetsOf(e)) {
    const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz);
    if (d > 1.6 || Math.abs(o.y - e.y) > 1.6) continue;
    if (d > 0.6 && (dx * fx + dz * fz) / d < 0.1) continue;
    if (findHolder(o) || o.hang) continue;
    if (d < bd) { bd = d; best = o; }
  }
  if (best) { e.hold = best.id; e.holdT = 0; sfx('grab'); }
}

function release(e, throwIt) {
  const h = e.hold; e.hold = null; e.holdT = 0;
  if (!h) return;
  if (isItemHold(h)) { if (throwIt) throwItem(e, holdKind(h), h.split(':')[1]); return; }
  const [fx, fz] = fwd(e);
  const t = G.ents.get(h);
  if (!t || !throwIt || e.swim) return;
  if (G.M && G.M.ph === 'play') statOf(e.id).th++;
  const strong = t.dizzy > 0 || t.caught > 0;
  sendHit(e, t, { d: strong ? 6 : 4, k: [fx * (strong ? 14 : 7), strong ? 7.5 : 3.5, fz * (strong ? 14 : 7)], kind: 'throw' });
  sfx('throw');
}

function eatItem(e, k) {
  if (k === 'baya') {
    e.st = Math.min(100, Math.max(e.st, 0) + 60); e.dizzy = 0; e.regenT = 0;
    emit('popup', { x: e.x, y: e.y + 2.3, z: e.z, text: '¡Ñam! +aguante', cls: 'good' });
  } else if (k === 'pocion') {
    e.charge = Math.min(100, (e.charge || 0) + 50);
    emit('popup', { x: e.x, y: e.y + 2.3, z: e.z, text: '¡Poción! +especial', cls: 'good' });
  }
  emit('eat', { id: e.id, it: k });
  sfx('eat');
}

// Lanza un objeto (orbe, piedra, caja o garrote) con un poco de ayuda para apuntar.
// En el agua: agarrar a otro nadador para hundirlo (le quita aguante mientras lo sujetas)
function grabSwimmer(e) {
  const [fx, fz] = fwd(e);
  for (const o of targetsOf(e)) {
    if (!o.swim) continue;
    const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz);
    if (d < 1.6 && (d < 0.5 || (dx * fx + dz * fz) / d > 0) && !findHolder(o)) { e.hold = o.id; e.holdT = 0; e.dunkT = 0.3; sfx('grab'); return; }
  }
}

// Palanca del estadio: dispara el peligro del estadio contra los demás
function tryLever(e) {
  const a = arena(), M = G.M;
  if (!a.lever || !M || !M.hz || !(M.ph === 'play' || M.ph === 'lobby')) return false;
  const xs = xzScale(a, G.scale), lx = a.lever[0] * xs, lz = a.lever[1] * xs;
  const g = gAt(lx, lz);
  if (g === null || Math.hypot(e.x - lx, e.z - lz) > 1.3 || Math.abs(e.y - g) > 1) return false;
  if (M.lv > 0) { if (!e.bot) emit('popup', { x: lx, y: g + 2, z: lz, text: 'Palanca recargando…', cls: 'meh' }); return true; }
  if (G.isHost) triggerLever(e.id);
  else { G.leverN++; G.leverBy = e.id; M.lv = RULES.leverCd; }
  return true;
}

export function triggerLever(by) {
  const M = G.M;
  if (!M || M.lv > 0) return;
  M.lv = RULES.leverCd; M.lvN = (M.lvN | 0) + 1;
  spawnHazard(by);
}

function throwItem(e, k, id) {
  const [fx, fz] = fwd(e);
  const [hx, hy, hz] = handPos(e);
  // Ayuda de puntería: apunta al rival más cercano dentro de un cono delante (prefiere a los mareados).
  let best = null, bs = -1;
  for (const o of targetsOf(e)) {
    const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz);
    if (d < 0.5 || d > 12) continue;
    const dot = (dx * fx + dz * fz) / d;
    if (dot < 0.75) continue;
    const sc = dot * 2 - d / 12 + (o.dizzy > 0 && o.caught <= 0 ? 1.5 : 0);
    if (sc > bs) { bs = sc; best = o; }
  }
  const SPD = k === 'caja' ? 13 : 17;
  let vx = fx * SPD, vz = fz * SPD, vy = 2;
  if (best) {
    let dx = best.x - hx, dz = best.z - hz;
    if (e.bot) {
      // los bots fallan más en fácil
      const df = G.M ? Math.max(0, Math.min(2, G.M.df | 0)) : 1, err = (Math.random() * 2 - 1) * DIFFICULTY[df].aim * 2;
      const c = Math.cos(err), sn = Math.sin(err); [dx, dz] = [dx * c - dz * sn, dx * sn + dz * c];
    }
    const d = Math.hypot(dx, dz) || 1, t = d / SPD;
    vx = dx / d * SPD; vz = dz / d * SPD;
    vy = Math.max(-4, Math.min(6, (best.y + 0.7 - hy + 9 * t * t) / t));
  }
  G.projs.push({ id: id + '-' + G.deviceId, k, by: e.id, x: hx, y: hy, z: hz, vx, vy, vz, life: 2.5, bounced: false });
  if (G.M && G.M.ph === 'play') statOf(e.id).th++;
  sfx('throw');
}

function doEmote(e) {
  e.emN = (e.emN + 1) % 64; e.emK = Math.floor(Math.random() * 3); e.emT = 1.3;
  emit('emote', { id: e.id });
}

function doSpecial(e) {
  const type = typeOf(e);
  e.spCd = 0.6; e.charge = 0; e.sa++;
  const [fx, fz] = fwd(e);
  sfx(type);
  emit('special', { id: e.id, ty: type });
  if (type === 'fuego') { e.spT = 0.42; e.dashHit = new Set(); }
  else if (type === 'agua') {
    for (const o of targetsOf(e)) {
      const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz);
      if (d < 4.8 && d > 0.01 && (dx * fx + dz * fz) / d > 0.75 && Math.abs(o.y - e.y) < 2)
        sendHit(e, o, { d: 8, k: [fx * 8, 3, fz * 8], kind: 'agua' });
    }
  } else if (type === 'planta') {
    let best = null, bd = 99;
    for (const o of targetsOf(e)) {
      const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz);
      if (d < 7.5 && d > 0.01 && (dx * fx + dz * fz) / d > 0.5 && d < bd) { bd = d; best = o; }
    }
    if (best) {
      const dx = e.x - best.x, dz = e.z - best.z, d = Math.hypot(dx, dz) || 1;
      const pull = Math.min(9, 2 + d * 1.3);
      sendHit(e, best, { d: 10, k: [dx / d * pull, 5, dz / d * pull], kind: 'planta' });
      emit('vine', { from: e.id, to: best.id });
    }
  } else if (type === 'electrico') {
    for (const o of targetsOf(e)) {
      const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz);
      if (d < 3 && Math.abs(o.y - e.y) < 2) {
        const n = d || 1;
        sendHit(e, o, { d: 15, s: 1.0, k: [dx / n * 3, 2.5, dz / n * 3], kind: 'electrico' });
      }
    }
    emit('ring', { x: e.x, y: e.y + 0.6, z: e.z, r: 3, color: '#ffe14a' });
  } else if (type === 'fantasma') {
    e.phase = 1.4; e.ghostBuff = 2.0;
  } else if (type === 'roca') {
    e.slam = true;
    if (e.onGround) { e.vy = 9.5; e.onGround = false; } else e.vy = -14;
  }
}

function slamImpact(e) {
  e.slam = false;
  for (const o of targetsOf(e)) {
    const dx = o.x - e.x, dz = o.z - e.z, d = Math.hypot(dx, dz);
    if (d < 3.4 && Math.abs(o.y - e.y) < 1.5) {
      const n = d || 1;
      sendHit(e, o, { d: 18, k: [dx / n * 5, 6, dz / n * 5], kind: 'roca' });
    }
  }
  emit('ring', { x: e.x, y: 0.15, z: e.z, r: 3.4, color: '#c9a36b' });
  sfx('roca');
}

// ---------- paso de simulación de una entidad local ----------
export function stepEnt(e, inp, dt) {
  const cr = CREATURES[e.cr];
  const edge = k => inp[k] && !e.prev[k];
  for (const k of ['punchCd', 'spCd', 'stun', 'kbT', 'phase', 'kick', 'spT', 'ghostBuff', 'punchAnim', 'climbT', 'hangCd', 'wallT', 'emT']) if (e[k] > 0) e[k] = Math.max(0, e[k] - dt);
  e.climbing = false;

  if (e.out) {
    e.prev = inp;
    if (!G.M || G.M.ph === 'lobby') { e.respawnT -= dt; if (e.respawnT <= 0) respawn(e); }
    return;
  }
  if (e.caught > 0) {
    e.caught -= dt; e.capShake = (e.capShake || 1.1) - dt;
    if (['jump', 'punch', 'grab', 'special'].some(edge)) e.capMash = Math.min(0.12, (e.capMash || 0) + 0.015);
    if (e.capShake <= 0) {
      e.capShake = 1.1;
      if (Math.random() < (e.capEsc || 0.3) + (e.capMash || 0)) e.caught = 0;
      e.capMash = 0;
    }
    if (e.caught <= 0) {
      e.caught = 0; e.st = Math.max(40, e.capSt || 0);
      emit('popup', { x: e.x, y: e.y + 2, z: e.z, text: '¡Se escapó!', cls: 'meh' });
    }
  }

  const holder = findHolder(e);
  const carried = holder && (e.dizzy > 0 || e.caught > 0);
  if (carried) {
    const [hx, hy, hz] = handPos(holder);
    e.x = hx; e.y = hy; e.z = hz; e.vx = holder.vx || 0; e.vy = 0; e.vz = holder.vz || 0;
    e.yaw = holder.yaw + Math.PI / 2; e.onGround = false; e.hang = null;
    if (e.dizzy > 0) { e.dizzy -= dt; if (['jump', 'punch', 'grab', 'special'].some(edge)) e.dizzy -= 0.16; if (e.dizzy <= 0) { e.dizzy = 0; e.st = 55; } }
    e.prev = inp;
    return;
  }

  if (e.dizzy > 0) {
    e.dizzy -= dt;
    if (['jump', 'punch', 'grab', 'special'].some(edge)) e.dizzy -= 0.14;
    if (e.dizzy <= 0) { e.dizzy = 0; e.st = 55; }
  }
  const canAct = e.dizzy <= 0 && e.stun <= 0 && e.caught <= 0;

  if (e.swim) { stepSwim(e, inp, dt, edge); e.prev = inp; return; }
  if (e.hang) { stepHang(e, inp, dt, edge); e.prev = inp; return; }

  // movimiento
  let tx = 0, tz = 0;
  if (canAct && e.spT <= 0 && e.emT <= 0.4) { tx = inp.mx; tz = inp.mz; }
  const heavy = holdKind(e.hold) === 'caja';
  // esprint: más rápido gastando aguante (no con algo en las manos)
  e.sprinting = !!(inp.sprint && canAct && !e.hold && (tx || tz) && e.st > (e.sprinting ? 1 : 10));
  if (e.sprinting) { e.st -= SPRINT_DRAIN * dt; e.regenT = Math.max(e.regenT, 0.6); }
  let spd = SPEED * cr.speed * (heavy ? 0.55 : e.hold ? 0.72 : 1) * (e.phase > 0 ? 1.35 : 1) * (e.sprinting ? SPRINT_MULT : 1);
  if (holder && !carried) spd *= 0.35;
  let acc = e.onGround ? ACC_G : ACC_A;
  if (e.kbT > 0) acc *= 0.25;
  if (e.climbT > 0) acc = 0; // el salto para salir del agua o subir del borde no se frena en el aire
  if (e.caught > 0) acc = e.onGround ? 1.2 : 0;
  if (e.dizzy > 0) acc = e.onGround ? 10 : 0;
  const dvx = tx * spd - e.vx, dvz = tz * spd - e.vz, dl = Math.hypot(dvx, dvz), mx = acc * dt;
  if (dl > mx) { e.vx += dvx / dl * mx; e.vz += dvz / dl * mx; } else { e.vx += dvx; e.vz += dvz; }
  if (holder && !carried) {
    const [fx, fz] = fwd(holder);
    e.vx += (holder.x + fx * 1.05 - e.x) * 30 * dt;
    e.vz += (holder.z + fz * 1.05 - e.z) * 30 * dt;
  }
  if ((tx || tz) && canAct) {
    const want = Math.atan2(tx, tz);
    let da = want - e.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
    e.yaw += da * Math.min(1, dt * 14);
  }

  if (canAct) {
    if (edge('jump') && e.onGround) { e.vy = JUMP; e.onGround = false; sfx('jump'); emit('dust', { x: e.x, y: e.y, z: e.z, n: 5 }); }
    if (edge('punch') && e.punchCd <= 0 && !e.hold) doPunch(e);
    if (edge('grab') && !e.hold) tryGrab(e);
    if (edge('special') && e.spCd <= 0 && !e.hold) {
      if (e.charge >= 100) doSpecial(e);
      else { e.spCd = 0.6; if (!e.bot) emit('popup', { x: e.x, y: e.y + 2.3, z: e.z, text: 'Especial al ' + Math.floor(e.charge) + '%', cls: 'meh' }); }
    }
    if (edge('emote') && e.onGround && e.emT <= 0) doEmote(e);
  }
  if (e.hold && !inp.grab) release(e, canAct);
  if (e.hold && !isItemHold(e.hold)) {
    e.holdT += dt;
    const t = G.ents.get(e.hold);
    if (!t || t.out) dropHold(e);
    else if (t.dizzy <= 0 && t.caught <= 0 && e.holdT > 1.1) dropHold(e);
  }

  // especiales en curso
  if (e.spT > 0 && typeOf(e) === 'fuego') {
    const [fx, fz] = fwd(e);
    e.vx = fx * 15; e.vz = fz * 15;
    for (const o of targetsOf(e)) {
      if (e.dashHit.has(o.id)) continue;
      if (Math.hypot(o.x - e.x, o.z - e.z) < 1.25 && Math.abs(o.y - e.y) < 1.4) {
        e.dashHit.add(o.id);
        sendHit(e, o, { d: 20, k: [fx * 7, 4, fz * 7], kind: 'fuego' });
      }
    }
    if (Math.random() < 0.6) emit('trail', { x: e.x, y: e.y + 0.6, z: e.z, color: '#ff8a2a' });
  }

  // gravedad e integración
  const prevY = e.y, px = e.x, pz = e.z;
  const grav = typeOf(e) === 'fantasma' ? GRAV * 0.82 : GRAV;
  e.vy -= grav * dt;
  e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;

  const gPrev = gAt(px, pz);
  let surf = sAt(e.x, e.z), g = surf ? surf.y : null;
  // paredes: el borde de las plataformas, las ruinas altas y las columnas no se atraviesan
  if (g !== null && e.y < g - 0.45 && e.climbT <= 0 && (gPrev === null || gPrev < g - 0.45)) {
    const wx = e.x - px, wz = e.z - pz, wl = Math.hypot(wx, wz) || 1;
    e.x = px; e.z = pz;
    if (gPrev !== null) {
      // contra una pared desde el suelo: si mantienes agarrar, trepas
      e.wallT = 0.12; e.wallTop = g;
      const into = (inp.mx * wx + inp.mz * wz) / wl;
      if (canAct && inp.grab && !e.hold && e.st > 3 && into > 0.3) {
        e.vy = Math.max(e.vy, 4.2); e.climbing = true;
        e.st -= CLIMB_DRAIN * dt; e.regenT = 1.2;
        e.yaw = Math.atan2(wx, wz);
      }
      e.vx *= 0.2; e.vz *= 0.2;
    } else { e.vx *= -0.2; e.vz *= -0.2; }
    surf = sAt(e.x, e.z); g = surf ? surf.y : null;
  }
  if (g !== null && e.y <= g && prevY >= g - 0.45 && !(e.climbing && e.vy > 0)) {
    if (!e.onGround && e.vy < -7) { sfx('land'); emit('dust', { x: e.x, y: g, z: e.z, n: 10 }); }
    e.y = g; e.vy = 0;
    if (!e.onGround && e.slam) slamImpact(e);
    e.onGround = true;
  } else if (g === null || e.y > g + 0.01) {
    e.onGround = false;
  }
  // encima de una plataforma colgante, te lleva con ella
  if (e.onGround && surf && surf.vx) e.x += surf.vx * dt;
  if (e.caught > 0 && e.onGround) { e.vx *= Math.pow(0.6, dt); e.vz *= Math.pow(0.6, dt); }

  // colgarse del borde al caer: automático si caes andando; si te han lanzado, mantén agarrar
  if (!arena().dome && !e.onGround && e.vy < 0 && e.y < -0.15 && e.y > -1.05 && g === null && !e.drown && canAct && !e.hold &&
      e.hangCd <= 0 && e.st > 5 && (e.kbT <= 0.05 || inp.grab) && tryHang(e)) { e.prev = inp; return; }

  // al caer al agua se nada mientras quede aguante; mareado o atrapado, te hundes
  if (!e.swim && !e.drown && arena().hazard === 'agua' && e.y <= SWIM_Y && gAt(e.x, e.z) === null) {
    if (e.dizzy > 0 || e.caught > 0 || e.st < 1) e.drown = true;
    else { enterSwim(e); e.prev = inp; return; }
  }

  // columnas
  const s = xzScale(arena(), G.scale);
  for (const p0 of arena().pillars) {
    const p = { x: p0.x, z: p0.z, r: p0.r, h: pillarTop(arena(), p0, G.scale) };
    if (e.y > p.h - 0.3) continue;
    const px2 = p.x * s, pz2 = p.z * s, pr = p.r * s + RAD;
    const dx = e.x - px2, dz = e.z - pz2, d = Math.hypot(dx, dz);
    if (d < pr && d > 0.0001) {
      const nx = dx / d, nz = dz / d;
      e.x = px2 + nx * pr; e.z = pz2 + nz * pr;
      const vn = e.vx * nx + e.vz * nz;
      if (vn < 0) { e.vx -= vn * nx; e.vz -= vn * nz; }
      // trepar por la columna
      e.wallT = 0.12; e.wallTop = p.h;
      if (canAct && inp.grab && !e.hold && e.st > 3 && -(inp.mx * nx + inp.mz * nz) > 0.3) {
        e.vy = Math.max(e.vy, 4.2); e.climbing = true; e.st -= CLIMB_DRAIN * dt; e.regenT = 1.2;
        e.yaw = Math.atan2(-nx, -nz);
        if (e.y > p.h - 0.6) { e.vy = 6; e.vx = -nx * 2.5; e.vz = -nz * 2.5; e.climbT = 0.3; }
      }
    }
  }
  // separación entre criaturas
  for (const o of G.ents.values()) {
    if (o === e || o.out || o.spec || o.phase > 0 || e.phase > 0 || o.hold === e.id || e.hold === o.id) continue;
    if (Math.abs(o.y - e.y) > 1.2) continue;
    const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz);
    if (d < 1.0 && d > 0.0001) {
      const push = (1.0 - d) * (o.local ? 0.5 : 0.8);
      e.x += dx / d * push; e.z += dz / d * push;
    }
  }

  if (e.y < -3.5) setOut(e);

  e.regenT -= dt;
  if (e.regenT <= 0 && e.dizzy <= 0 && e.caught <= 0) e.st = Math.min(100, e.st + 9 * dt);
  e.prev = inp;
}

// ---------- colgarse del borde ----------
// Busca el borde más cercano (hasta ~1 m) y devuelve {nx, nz, d}: dirección hacia el suelo y distancia.
function findLedge(e, maxD) {
  let best = null;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
    for (let d = 0.1; d <= maxD; d += 0.1) {
      const g = gAt(e.x + dx * d, e.z + dz * d);
      if (g !== null) { if (g < 0.5 && (!best || d < best.d)) best = { nx: dx, nz: dz, d }; break; }
    }
  }
  return best;
}

function tryHang(e) {
  const L = findLedge(e, 0.95);
  if (!L) return false;
  e.hang = { nx: L.nx, nz: L.nz };
  e.x += L.nx * (L.d - 0.4); e.z += L.nz * (L.d - 0.4);
  e.y = HANG_Y; e.vx = e.vy = e.vz = 0; e.onGround = false; e.slam = false; e.spT = 0;
  e.yaw = Math.atan2(L.nx, L.nz);
  if (e.item) e.item = null;
  sfx('grab');
  emit('dust', { x: e.x + L.nx * 0.4, y: 0, z: e.z + L.nz * 0.4, n: 4 });
  if (e.local && !e.bot && !e.hangTold) { e.hangTold = true; emit('popup', { x: e.x, y: 1.2, z: e.z, text: '¡Colgado! Salta para subir', cls: 'good' }); }
  return true;
}

export function dropHang(e) {
  e.hang = null; e.hangCd = 0.8; e.vy = -1; e.vx = 0; e.vz = 0;
}

function stepHang(e, inp, dt, edge) {
  e.st -= HANG_DRAIN * dt; e.regenT = 1.2;
  if (e.st <= 0 || e.dizzy > 0 || e.caught > 0) {
    e.st = Math.max(0, e.st); dropHang(e);
    emit('popup', { x: e.x, y: e.y + 2, z: e.z, text: '¡Se soltó!', cls: 'meh' });
    return;
  }
  // el borde puede moverse (plataforma colgante) o encogerse: lo seguimos
  const L = findLedge(e, 1.3);
  if (!L) { dropHang(e); return; }
  e.hang.nx = L.nx; e.hang.nz = L.nz;
  e.x += L.nx * (L.d - 0.4); e.z += L.nz * (L.d - 0.4);
  e.y = HANG_Y; e.vx = e.vy = e.vz = 0;
  let da = Math.atan2(L.nx, L.nz) - e.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
  e.yaw += da * Math.min(1, dt * 10);
  // empujar hacia fuera un momento: te sueltas a propósito
  if (inp.mx * L.nx + inp.mz * L.nz < -0.6) { e.awayT = (e.awayT || 0) + dt; if (e.awayT > 0.45) { e.awayT = 0; dropHang(e); return; } }
  else e.awayT = 0;
  if (e.stun <= 0 && edge('jump')) {
    e.hang = null; e.climbT = 0.55; e.vy = 9; e.vx = L.nx * 3.2; e.vz = L.nz * 3.2;
    sfx('jump');
  }
}

function enterSwim(e) {
  e.swim = true; e.y = SWIM_Y; e.vy = 0; e.vx *= 0.3; e.vz *= 0.3;
  e.onGround = false; e.slam = false; e.spT = 0;
  if (e.hold) dropHold(e);
  emit('splash', { x: e.x, z: e.z });
  sfx('splash');
}

function stepSwim(e, inp, dt, edge) {
  const cr = CREATURES[e.cr];
  if (gAt(e.x, e.z) !== null) { e.swim = false; return; } // por si acaba sobre tierra
  e.st -= SWIM_DRAIN * dt; e.regenT = 1.5;
  if (e.dizzy > 0 || e.caught > 0 || e.st <= 0) {
    e.st = Math.max(0, e.st); e.swim = false; e.drown = true; e.vy = -2;
    emit('popup', { x: e.x, y: e.y + 2.2, z: e.z, text: '¡Glu, glu!', cls: 'meh' });
    return;
  }
  const control = e.stun <= 0;
  // pelea en el agua: golpes flojos y agarrar para hundir al rival
  if (control && edge('punch') && e.punchCd <= 0 && !e.hold) doPunch(e);
  if (control && edge('grab') && !e.hold) tryGrab(e);
  if (e.hold && !inp.grab) release(e, false);
  if (e.hold && !isItemHold(e.hold)) {
    const t = G.ents.get(e.hold);
    e.holdT += dt;
    if (!t || t.out || !t.swim || Math.hypot(t.x - e.x, t.z - e.z) > 2.2 || e.holdT > 3) dropHold(e);
    else {
      e.dunkT -= dt;
      if (e.dunkT <= 0) { e.dunkT = 0.45; sendHit(e, t, { d: 9, k: [0, 0, 0], kind: 'dunk' }); }
    }
  }
  const tx = control ? inp.mx : 0, tz = control ? inp.mz : 0;
  const dunker = findHolder(e);
  const spd = 2.8 * cr.speed * (e.hold ? 0.6 : 1) * (dunker ? 0.3 : 1), k = Math.min(1, dt * 4);
  e.vx += (tx * spd - e.vx) * k; e.vz += (tz * spd - e.vz) * k;
  if (dunker && dunker.swim) {
    // te tienen agarrado: te arrastran hacia ellos
    const [fx, fz] = fwd(dunker);
    e.vx += (dunker.x + fx * 0.9 - e.x) * 12 * dt; e.vz += (dunker.z + fz * 0.9 - e.z) * 12 * dt;
  }
  if (tx || tz) {
    let da = Math.atan2(tx, tz) - e.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
    e.yaw += da * Math.min(1, dt * 8);
  }
  const nx = e.x + e.vx * dt, nz = e.z + e.vz * dt;
  if (gAt(nx, nz) === null) { e.x = nx; e.z = nz; } else { e.vx = 0; e.vz = 0; }
  e.y = SWIM_Y; e.vy = 0; e.onGround = false;
  // saltar cerca de la orilla: trepar de vuelta
  if (control && edge('jump')) {
    const [fx, fz] = fwd(e);
    let best = null, bs = 99;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
      for (const d of [0.4, 0.7, 1.0, 1.3, 1.6, 1.9]) {
        if (gAt(e.x + dx * d, e.z + dz * d) !== null) {
          const sc = d - (dx * fx + dz * fz) * 0.4;
          if (sc < bs) { bs = sc; best = [dx, dz, d]; }
          break;
        }
      }
    }
    if (best) {
      // el salto cae ~0,7 m dentro de la orilla (tarda ~0,75 s en volver a la altura del suelo)
      const h = (best[2] + 0.7) / 0.75;
      e.swim = false; e.climbT = 0.8; e.vy = 10.5; e.vx = best[0] * h; e.vz = best[1] * h;
      e.yaw = Math.atan2(best[0], best[1]);
      sfx('jump'); emit('splash', { x: e.x, z: e.z });
    }
  }
}

export function nearestShore(e) {
  let best = null, bd = 99;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
    for (let d = 0.5; d < 12 && d < bd; d += 0.5) {
      if (gAt(e.x + dx * d, e.z + dz * d) !== null) { bd = d; best = [dx, dz]; break; }
    }
  }
  return best ? { dx: best[0], dz: best[1], d: bd } : null;
}

function setOut(e) {
  if (G.M && G.M.ph === 'play' && !e.out) {
    const st = statOf(e.id); st.out++;
    if (e.lastHitBy && e.lastHitBy !== e.id && e.lastHitBy !== 'hazard' && now() - e.lastHitT < 5) st.ko.push(e.lastHitBy);
  }
  e.out = true; e.respawnT = 1.6; e.vx = e.vy = e.vz = 0;
  e.swim = false; e.drown = false; e.climbT = 0; e.hang = null; e.item = null; e.fogT = 0;
  e.dizzy = 0; e.caught = 0; e.stun = 0; e.phase = 0; e.slam = false;
  if (e.hold) dropHold(e);
}

export function respawn(e, idx) {
  const a = arena();
  const sp = idx === undefined ? a.spawns[Math.floor(Math.random() * a.spawns.length)] : a.spawns[idx % a.spawns.length];
  const s = G.M && G.M.ph === 'play' ? xzScale(a, G.scale) : 1;
  e.x = sp[0] * s + (idx === undefined ? (Math.random() - 0.5) : 0); e.z = sp[1] * s;
  e.y = idx === undefined ? 3.5 : (groundAt(a, e.x, e.z, G.scale, G.pt) ?? 0) + 0.01;
  e.vx = e.vy = e.vz = 0; e.yaw = Math.atan2(-sp[0], -sp[1]);
  e.out = false; e.spec = false; e.st = 100; e.dizzy = 0; e.stun = 0; e.caught = 0; e.phase = 0; e.hold = null;
  e.kbT = 0; e.spT = 0; e.slam = false; e.spCd = 0; e.punchCd = 0;
  e.charge = !G.M || G.M.ph === 'lobby' ? 100 : 0; // en el calentamiento, lleno para probarlo
  e.swim = false; e.drown = false; e.climbT = 0; e.hang = null; e.hangCd = 0; e.item = null; e.uses = 0; e.fogT = 0; e.emT = 0; e.sprinting = false;
  e.rx = e.x; e.ry = e.y; e.rz = e.z; e.ryaw = e.yaw;
}

// ---------- orbes lanzados ----------
function stepProjs(dt) {
  for (const p of G.projs) {
    p.life -= dt;
    p.vy -= (p.k === 'semilla' ? 3 : 18) * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    for (const o of G.ents.values()) {
      if (o.id === p.by || o.out || o.spec || o.phase > 0) continue;
      const d = Math.hypot(o.x - p.x, (o.y + 0.8 - p.y) * 0.8, o.z - p.z);
      if (d < (p.k === 'caja' ? 1.45 : 1.3)) {
        const att = G.ents.get(p.by) || { id: p.by, cr: 0 };
        const n = Math.hypot(p.vx, p.vz) || 1, ux = p.vx / n, uz = p.vz / n;
        const k = p.k || 'orb';
        if (k === 'orb') {
          if (o.caught <= 0) sendHit(att, o, { d: 0, k: [0, 2, 0], kind: 'capture' });
          else sendHit(att, o, { d: 10, k: [ux * 5, 3, uz * 5], kind: 'orb' });
        } else if (k === 'piedra') zap(att, p.x, p.z, o);
        else if (k === 'caja') sendHit(att, o, { d: 18, k: [ux * 9, 6, uz * 9], kind: 'caja' });
        else if (k === 'semilla') sendHit(att, o, { d: 7, k: [ux * 4.5, 2, uz * 4.5], kind: 'semilla' });
        else sendHit(att, o, { d: 12, k: [ux * 6.5, 3.5, uz * 6.5], kind: 'hueso' });
        p.life = 0; p.hit = true;
        break;
      }
    }
    const g = gAt(p.x, p.z);
    if (p.life > 0 && g !== null && p.y <= g + 0.25 && p.vy < 0) {
      if (p.bounced || p.k === 'piedra') { p.life = 0; if (p.k === 'piedra') zap(G.ents.get(p.by) || { id: p.by, cr: 0 }, p.x, p.z, null); }
      else { p.bounced = true; p.vy = -p.vy * 0.45; p.y = g + 0.25; p.vx *= 0.6; p.vz *= 0.6; }
    }
    if (p.y < -4) p.life = 0;
    if (p.life <= 0) emit('poof', { x: p.x, y: p.y, z: p.z, it: p.k || 'orb' });
  }
  G.projs = G.projs.filter(p => p.life > 0);
}

// La piedra trueno estalla en una descarga pequeña que aturde a todos los que pilla.
function zap(att, x, z, first) {
  for (const o of G.ents.values()) {
    if (o.id === att.id || o.out || o.spec || o.phase > 0) continue;
    const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz);
    if (o !== first && (d > 2 || o.y > 1.8)) continue;
    const n = d || 1;
    sendHit(att, o, { d: 12, s: 0.9, k: [dx / n * 3, 2.5, dz / n * 3], kind: 'electrico' });
  }
  emit('ring', { x, y: 0.4, z, r: 2, color: '#ffe14a' });
  sfx('electrico');
}

// ---------- bots ----------
function edgeDist(x, z, dx, dz) {
  for (let d = 0.75; d < 14; d += 0.75) if (gAt(x + dx * d, z + dz * d) === null) return d;
  return 14;
}

export function botInput(e, dt) {
  const inp = { mx: 0, mz: 0, jump: false, punch: false, grab: false, special: false };
  const df = G.M ? Math.max(0, Math.min(2, G.M.df | 0)) : 1, D = DIFFICULTY[df];
  if (!e.ai || e.ai.df !== df) e.ai = { t: 0, tgt: null, df, skill: D.skill[0] + Math.random() * (D.skill[1] - D.skill[0]), careless: false };
  const ai = e.ai;
  if (e.dizzy > 0 || e.caught > 0) { inp.punch = Math.random() < D.mash && !e.prev.punch; return inp; }
  if (e.swim) {
    const sh = nearestShore(e);
    if (sh) { inp.mx = sh.dx * D.move; inp.mz = sh.dz * D.move; if (sh.d < 1.5 && !e.prev.jump) inp.jump = true; }
    // si hay otro nadador al lado, a veces le pega
    const foe = [...G.ents.values()].find(o => o !== e && o.swim && !o.out && Math.hypot(o.x - e.x, o.z - e.z) < 1.4);
    if (foe && !e.prev.punch && Math.random() < dt * D.punch * ai.skill) { inp.punch = true; e.yaw = Math.atan2(foe.x - e.x, foe.z - e.z); }
    return inp;
  }
  if (e.hang) {
    // colgada: espera un poco y sube de un salto
    if (ai.hangT === undefined) ai.hangT = 0.25 + Math.random() * (1.4 - ai.skill);
    ai.hangT -= dt;
    if (ai.hangT <= 0 && !e.prev.jump) { inp.jump = true; ai.hangT = undefined; }
    return inp;
  }
  ai.hangT = undefined;
  // si la lanzan cerca de un borde, intenta agarrarse (según la dificultad)
  if (!e.onGround && e.kbT > 0 && !e.hold) {
    if (ai.grabAir === undefined) ai.grabAir = Math.random() < D.edgeCare * ai.skill;
    if (ai.grabAir) { inp.grab = true; return inp; }
  } else ai.grabAir = undefined;
  ai.t -= dt;
  let tgt = ai.tgt && G.ents.get(ai.tgt);
  if (!tgt || tgt.out || tgt.spec || ai.t <= 0) {
    ai.t = D.think[0] + Math.random() * (D.think[1] - D.think[0]);
    ai.careless = Math.random() > D.edgeCare;
    ai.finish = Math.random() < D.finish;   // ¿remata a los mareados durante este rato?
    let best = null, bd = 1e9;
    for (const o of G.ents.values()) {
      if (o === e || o.out || o.spec) continue;
      let d = Math.hypot(o.x - e.x, o.z - e.z) + Math.random() * 4;
      if (!o.bot) {
        // en fácil prefieren pelearse entre ellos y no se juntan todos contra ti
        d += D.humanBias * 3;
        const hunters = [...G.ents.values()].filter(b => b !== e && b.bot && !b.out && b.ai && b.ai.tgt === o.id).length;
        if (hunters >= D.gang) d += 40;
      }
      if (d < bd) { bd = d; best = o; }
    }
    tgt = best; ai.tgt = best && best.id;
  }
  let mx = 0, mz = 0;
  const go = (x, z) => { const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) || 1; mx = dx / d; mz = dz / d; return d; };

  if (e.hold) {
    inp.grab = true;
    if (isItemHold(e.hold)) {
      if (tgt) {
        const d = go(tgt.x, tgt.z);
        const [fx, fz] = fwd(e);
        if (d < 9 && ((tgt.x - e.x) * fx + (tgt.z - e.z) * fz) / d > 0.9) inp.grab = false;
        if (d < 3) { mx = -mx; mz = -mz; }
      } else inp.grab = false;
    } else {
      let bestDir = null, bd = 99;
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
        const d = edgeDist(e.x, e.z, dx, dz);
        if (d < bd) { bd = d; bestDir = [dx, dz]; }
      }
      mx = bestDir[0]; mz = bestDir[1];
      const t = G.ents.get(e.hold);
      const [fx, fz] = fwd(e);
      const facing = fx * mx + fz * mz > 0.85;
      if ((bd < 2.6 && facing) || (t && t.dizzy <= 0 && t.caught <= 0 && e.holdT > 0.8) || e.holdT > 4) inp.grab = false;
    }
  } else {
    const want = it => { const u = ITEMS[it.k || 'orb'].use; return u === 'eat' ? (it.k === 'pocion' || e.st < 80) : u === 'weapon' ? !e.item : true; };
    const orb = G.orbs.find(o => want(o) && Math.abs((o.y || 0) - e.y) < 1 && Math.hypot(o.x - e.x, o.z - e.z) < 6);
    const R = fogNow();
    if (R < Infinity && Math.hypot(e.x, e.z) > R - 1.5) {
      go(0, 0); // fuera de la niebla
    } else if (orb && Math.random() < 0.7 && !(tgt && (tgt.dizzy > 0) && Math.hypot(tgt.x - e.x, tgt.z - e.z) < 4)) {
      const d = go(orb.x, orb.z);
      if (d < 1.2) inp.grab = true;
    } else if (tgt) {
      const d = go(tgt.x, tgt.z);
      if (D.sprint && d > 5 && e.st > 50 && e.onGround) inp.sprint = true; // esprinta para alcanzarla
      if (tgt.dizzy > 0 || tgt.caught > 0) {
        if (ai.finish) { if (d < 1.3 && !findHolder(tgt)) inp.grab = true; }
        else { mx *= 0.3; mz *= 0.3; if (d < 1.5 && Math.random() < dt * D.punch * ai.skill * 0.5) inp.punch = true; }
      } else {
        if (d < 1.0) { mx *= 0.2; mz *= 0.2; }
        // un golpe en el aire es una patada voladora: solo si este salto toca patada
        if (d < 1.5 && (e.onGround || ai.kick) && Math.random() < dt * D.punch * ai.skill) inp.punch = true;
        if (e.charge >= 100 && e.spCd <= 0 && Math.random() < dt * D.special * 2 * ai.skill) {
          const ty = typeOf(e);
          if ((ty === 'agua' && d < 4.5) || (ty === 'planta' && d > 2.5 && d < 7) || (ty === 'electrico' && d < 2.6) ||
              (ty === 'fuego' && d > 1.5 && d < 6) || (ty === 'roca' && d < 3) || (ty === 'fantasma' && e.st < 60)) inp.special = true;
        }
        if (tgt.y > e.y + 1 && e.wallT > 0) inp.grab = true; // trepar a por ella
        else if (tgt.y > e.y + 0.6 || Math.random() < dt * 0.25 * (0.4 + D.kick)) inp.jump = true;
        // patada voladora de vez en cuando (mucho menos en fácil)
        if (d > 3 && Math.random() < dt * 0.4 * D.kick) inp.jump = true;
        if (!e.onGround && ai.kick && d < 2 && e.vy < 0) inp.punch = true;
      }
    }
  }
  // no caerse sola
  if ((mx || mz) && !ai.careless && !(e.hold && !isItemHold(e.hold))) {
    const ahead = gAt(e.x + mx * 1.6, e.z + mz * 1.6);
    if (ahead === null) {
      let best = null, bs = -9;
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
        if (gAt(e.x + dx * 1.8, e.z + dz * 1.8) === null) continue;
        const sc = dx * mx + dz * mz;
        if (sc > bs) { bs = sc; best = [dx, dz]; }
      }
      if (best) { mx = best[0]; mz = best[1]; } else { mx = -e.x; mz = -e.z; const n = Math.hypot(mx, mz) || 1; mx /= n; mz /= n; }
    }
  }
  // patadas voladoras: se decide al despegar si este salto lleva patada (en fácil casi nunca);
  // sin patada, no se golpea en el aire (un golpe en el aire siempre es patada)
  if (e.onGround) ai.kick = inp.jump ? Math.random() < D.kick : undefined;
  else if (ai.kick === undefined) ai.kick = Math.random() < D.kick;
  if (inp.punch && !e.swim && (inp.jump || !e.onGround) && !ai.kick) inp.punch = false;
  // un poco de torpeza
  inp.mx = mx * D.move; inp.mz = mz * D.move;
  if (inp.punch && e.prev.punch) inp.punch = false;
  if (inp.jump && e.prev.jump) inp.jump = false;
  if (inp.special && e.prev.special) inp.special = false;
  if (inp.grab && !e.hold && e.prev.grab && !(e.wallT > 0 || !e.onGround)) inp.grab = false;
  return inp;
}

export function setBots(n) {
  const bots = localEnts().filter(e => e.bot);
  while (bots.length > n) { const b = bots.pop(); G.ents.delete(b.id); }
  let i = 0;
  while (bots.length < n) {
    while (G.ents.has('bot' + i + '-' + G.deviceId)) i++;
    const cr = Math.floor(Math.random() * CREATURES.length);
    const b = makeEnt({ id: 'bot' + i + '-' + G.deviceId, bot: true, name: BOT_NAMES[i % BOT_NAMES.length], cr, va: Math.random() < 0.15 ? 1 : 0, col: 7 });
    G.ents.set(b.id, b); bots.push(b);
    if (G.M && G.M.ph === 'play') { b.out = true; b.spec = true; } else respawn(b);
  }
  if (G.M) G.M.bt = n;
}

// ---------- partida (anfitrión) ----------
export function canStart() {
  return allEnts().filter(e => !e.removed).length >= 2;
}

export const winsNeeded = M => Math.ceil(((M && M.bo) || 3) / 2);

export function startMatch() {
  const M = G.M;
  M.w = {}; M.win = null; M.n = 0; M.lv = 0;
  startRound(false);
}

// Cada partida nueva (menos la primera) se juega en un estadio al azar distinto del anterior.
function startRound(newArena = true) {
  const M = G.M;
  if (newArena && ARENAS.length > 1 && !M.rep) {
    let a;
    do a = Math.floor(Math.random() * ARENAS.length); while (a === M.a);
    M.a = a; G.scale = 1;
    emit('arena', {});
  }
  M.n = (M.n | 0) + 1;
  M.r = allEnts().map(e => e.id).slice(0, 16);
  M.ph = 'count'; M.t = 4; M.s++; M.sc = 1; M.O = []; G.orbs = []; G.orbTimer = 4; M.E = []; G.hzTimer = 9; M.rt = 0;
  onPhase(M);
  spawnItem('caja'); spawnItem('caja');
}

// Aparece un objeto en un punto al azar con suelo firme (no en plataformas que se mueven ni en la niebla).
function spawnItem(kind) {
  const counts = {};
  for (const o of G.orbs) counts[o.k] = (counts[o.k] || 0) + 1;
  if (!kind) {
    const pool = ITEM_KEYS.filter(k => !((k === 'orb' || k === 'caja') && counts[k] >= 2));
    let r = Math.random() * pool.reduce((a, k) => a + ITEMS[k].w, 0);
    kind = pool.find(k => (r -= ITEMS[k].w) < 0) || 'baya';
  }
  const R = fogNow(), s = G.scale;
  for (let tries = 0; tries < 40; tries++) {
    const x = (Math.random() - 0.5) * 26, z = (Math.random() - 0.5) * 26;
    const sf = sAt(x, z);
    if (!sf || sf.mv || gAt(x * 1.2, z * 1.2) === null || Math.hypot(x, z) > R - 1.5) continue;
    const xs = xzScale(arena(), s);
    if (arena().pillars.some(p => Math.hypot(p.x * xs - x, p.z * xs - z) < p.r * xs + 1)) continue;
    G.orbs.push({ id: ++G.orbSeq, k: kind, x: r2(x), z: r2(z), y: sf.y });
    emit('popup', { x, y: sf.y + 1.6, z, text: ITEMS[kind].msg, cls: kind === 'orb' ? 'orb' : 'item' });
    return;
  }
}

function hostTick(dt) {
  const M = G.M;
  G.pt += dt; M.pt = r2(G.pt);
  if (M.lv > 0) M.lv = Math.max(0, r1(M.lv - dt));
  if (M.ph === 'lobby') {
    // online: cuando todos los dispositivos pulsan «Listo», empieza solo tras una cuenta atrás
    const devs = [G.deviceId, ...G.devList];
    const allReady = G.online && devs.length > 1 && G.ready && G.devList.every(d => G.devReady.get(d)) && canStart();
    if (allReady) { M.rt = r2((M.rt || 3.99) - dt); if (M.rt <= 0) { M.rt = 0; startMatch(); return; } }
    else M.rt = 0;
  } else if (M.ph === 'count') {
    M.t -= dt;
    if (M.t <= 0) { M.ph = 'play'; M.t = 0; M.s++; onPhase(M); }
  } else if (M.ph === 'play') {
    M.t += dt;
    const sd = M.t - RULES.suddenDeathAt;
    if (arena().dome) {
      // la ballena se va sumergiendo (la escala controla la altura del lomo)
      const sk = M.t - RULES.sinkStart;
      M.sc = sk > 0 ? 1 - (1 - RULES.minScale) * Math.min(1, sk / RULES.sinkTime) : 1;
    } else M.sc = sd > 0 && !arena().toxic ? Math.max(RULES.minScale, 1 - (1 - RULES.minScale) * Math.min(1, sd / RULES.shrinkTime)) : 1;
    const roster = M.r.map(id => G.ents.get(id)).filter(Boolean);
    const alive = roster.filter(e => !e.out && !e.spec);
    if ((M.r.length > 1 && alive.length <= 1) || alive.length === 0) {
      const w = alive[0];
      M.win = w ? w.id : null;
      if (w) M.w[w.id] = (M.w[w.id] || 0) + 1;
      M.winName = w ? w.name : '';
      M.ph = w && M.w[w.id] >= winsNeeded(M) ? 'final' : 'end';
      M.t = M.ph === 'final' ? 7.5 : 3.5; M.s++;
      onPhase(M);
    }
  } else if (M.ph === 'end') {
    M.t -= dt; if (M.t <= 0) startRound();
  } else if (M.ph === 'final') {
    M.t -= dt;
    if (M.t <= 0) { M.ph = 'lobby'; M.w = {}; M.win = null; M.t = 0; M.s++; M.sc = 1; onPhase(M); }
  }
  hostHazards(dt);
  // objetos
  if (M.ph === 'play' || M.ph === 'lobby') {
    G.orbTimer -= dt;
    if (G.orbTimer <= 0) {
      G.orbTimer = 5 + Math.random() * 4;
      if (G.orbs.length < 5) spawnItem();
    }
  }
  // objetos que ya ha cogido alguien (sostenidos o avisados por otros dispositivos)
  for (const e of G.ents.values()) {
    if (isItemHold(e.hold)) { const id = +e.hold.split(':')[1]; G.orbs = G.orbs.filter(o => o.id !== id); }
  }
  // objetos que se quedan sin suelo
  for (const [id, ts] of G.claimed) if (now() - ts > 2) G.claimed.delete(id);
  G.orbs = G.orbs.filter(o => { const g = gAt(o.x, o.z); if (g === null || Math.abs(g - (o.y || 0)) > 0.5) return false; o.y = r2(g); return true; });
  M.O = G.orbs.map(o => [o.id, r2(o.x), r2(o.z), ITEM_KEYS.indexOf(o.k || 'orb'), r1(o.y || 0)]);
}

// ---------- peligros de los estadios ----------
// El anfitrión los crea y los publica en M.E; cada dispositivo los aplica a sus propias criaturas.
const HZ_KINDS = ['spout', 'wind', 'meteor', 'cart', 'gas', 'wave'];
export const CART_DUR = 1.3, CART_SPAN = 30;
function cleanEvents(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 6).filter(ev => ev && HZ_KINDS.includes(ev.k)).map(ev => ({
    id: ev.id | 0, k: ev.k, x: +ev.x || 0, z: +ev.z || 0, r: Math.min(4, +ev.r || 0),
    dx: +ev.dx || 0, dz: +ev.dz || 0, w: Math.max(0, +ev.w || 0), a: Math.max(0, +ev.a || 0),
  }));
}
export const cartX = ev => ev.x + ev.dx * CART_SPAN * (1 - Math.max(0, ev.a) / CART_DUR);
export function hazardEvents() { return G.M && Array.isArray(G.M.E) ? G.M.E : []; }

function groundPointNear(exclude) {
  const a = arena(), s = G.scale;
  const alive = allEnts().filter(e => !e.out && !e.spec && e.id !== exclude);
  for (let i = 0; i < 40; i++) {
    let x, z;
    if (alive.length && Math.random() < 0.6) {
      const t = alive[Math.floor(Math.random() * alive.length)];
      x = t.x + (Math.random() - 0.5) * 3; z = t.z + (Math.random() - 0.5) * 3;
    } else { x = (Math.random() - 0.5) * 24; z = (Math.random() - 0.5) * 24; }
    if (gAt(x, z) !== null) return [r2(x), r2(z)];
  }
  return [0, 0];
}

// by: quien tiró de la palanca (los peligros van a por los demás)
function spawnHazard(by) {
  const M = G.M, id = () => ++G.hzSeq;
  const k = arena().id;
  const wave = () => M.E.push({ id: id(), k: 'wave', x: 0, z: 0, r: 0, dx: 0, dz: 0, w: 1.2, a: 2.6 });
  // oleaje en los estadios de agua: aleja a los que nadan de la orilla
  if (!by && arena().hazard === 'agua' && Math.random() < 0.35) { wave(); return; }
  if (k === 'lago') {
    const n = by ? 3 : M.ph === 'play' && M.t > 30 ? 2 : 1;
    for (let i = 0; i < n; i++) { const [x, z] = groundPointNear(by); M.E.push({ id: id(), k: 'spout', x, z, r: 2.2, dx: 0, dz: 0, w: 1.8 + i * 0.6, a: 0.5 }); }
  } else if (k === 'ballena') {
    // el espiráculo sopla (y con la palanca, además, oleaje)
    const [bx, bz] = arena().blowhole;
    M.E.push({ id: id(), k: 'spout', x: bx, z: bz, r: 2.4, dx: 0, dz: 0, w: 1.8, a: 0.6 });
    if (by) { const [x, z] = groundPointNear(by); M.E.push({ id: id(), k: 'spout', x, z, r: 2.2, dx: 0, dz: 0, w: 2.2, a: 0.5 }); wave(); }
  } else if (k === 'islas') {
    const ang = Math.random() * Math.PI * 2;
    M.E.push({ id: id(), k: 'wind', x: 0, z: 0, r: 0, dx: r2(Math.cos(ang)), dz: r2(Math.sin(ang)), w: 1.6, a: 3.2 });
  } else if (k === 'crater') {
    for (let i = 0; i < 3; i++) { const [x, z] = groundPointNear(by); M.E.push({ id: id(), k: 'meteor', x, z, r: 1.9, dx: 0, dz: 0, w: 1.6 + i * 0.4, a: 0.3 }); }
  } else if (k === 'mina') {
    // una vagoneta cruza la vía de lado a lado (la vía parpadea antes)
    const dir = Math.random() < 0.5 ? 1 : -1;
    M.E.push({ id: id(), k: 'cart', x: -dir * CART_SPAN / 2, z: 5, r: 1, dx: dir, dz: 0, w: 1.7, a: CART_DUR });
  } else if (k === 'ruinas') {
    const n = M.ph === 'play' && M.t > 25 ? 2 : 1;
    for (let i = 0; i < (by ? 3 : n); i++) { const [x, z] = groundPointNear(by); M.E.push({ id: id(), k: 'gas', x, z, r: 2, dx: 0, dz: 0, w: 1.8 + i * 0.6, a: 0.5 }); }
  }
}

function hostHazards(dt) {
  const M = G.M;
  if (!Array.isArray(M.E)) M.E = [];
  if (!M.hz || !(M.ph === 'play' || M.ph === 'lobby')) { M.E = []; return; }
  G.hzTimer -= dt;
  if (G.hzTimer <= 0) { G.hzTimer = (M.ph === 'lobby' ? 11 : 7) + Math.random() * 5; spawnHazard(); }
  for (const ev of M.E) { if (ev.w > 0) ev.w = Math.max(0, r2(ev.w - dt)); else ev.a = r2(ev.a - dt); }
  M.E = M.E.filter(ev => ev.w > 0 || ev.a > 0);
}

function applyHazards(dt) {
  for (const ev of hazardEvents()) {
    if (ev.w > 0) continue;
    for (const e of localEnts()) {
      if (e.out || e.spec || e.phase > 0) continue;
      if (ev.k === 'wave') {
        // el oleaje empuja hacia fuera a los que nadan
        if (!e.swim) continue;
        const d = Math.hypot(e.x, e.z) || 1;
        e.x += e.x / d * 2.6 * dt; e.z += e.z / d * 2.6 * dt;
        continue;
      }
      if (ev.k === 'wind') {
        const h = findHolder(e);
        if (h && (e.dizzy > 0 || e.caught > 0)) continue;
        const f = e.onGround ? 2.8 : 4.2;
        e.x += ev.dx * f * dt; e.z += ev.dz * f * dt;
        continue;
      }
      if (!e.hz) e.hz = new Set();
      if (e.hz.has(ev.id)) continue;
      if (ev.k === 'cart') {
        const s = G.scale, cx = cartX(ev) * s;
        if (Math.abs(e.z - ev.z * s) > 1.15 || Math.abs(e.x - cx) > 1.2 || e.y < -0.7 || e.y > 1.4) continue;
        e.hz.add(ev.id);
        if (e.hang) dropHang(e);
        applyHit(e, { a: 'hazard', t: e.id, d: 22, k: [ev.dx * 12, 7, (e.z >= ev.z * s ? 1 : -1) * 3], s: 0, ty: null, kind: 'hazard' });
        continue;
      }
      const dx = e.x - ev.x, dz = e.z - ev.z, d = Math.hypot(dx, dz);
      if (d > ev.r || e.y > 1.6) continue;
      e.hz.add(ev.id);
      if (e.hz.size > 40) e.hz = new Set([ev.id]);
      const n = d || 1;
      if (ev.k === 'spout') applyHit(e, { a: 'hazard', t: e.id, d: 8, k: [dx / n * 3, 14, dz / n * 3], s: 0, ty: null, kind: 'hazard' });
      else if (ev.k === 'gas') applyHit(e, { a: 'hazard', t: e.id, d: 16, k: [dx / n * 3, 12, dz / n * 3], s: 0, ty: null, kind: 'hazard' });
      else applyHit(e, { a: 'hazard', t: e.id, d: 20, k: [dx / n * 7, 6, dz / n * 7], s: 0, ty: null, kind: 'hazard' });
    }
  }
}

// Niebla tóxica: quita aguante a quien esté dentro (y no subido a las ruinas altas); mareado dentro, te desmayas.
function applyFog(dt) {
  const R = fogNow();
  if (R === Infinity) return;
  for (const e of localEnts()) {
    if (e.out || e.spec || e.caught > 0) continue;
    const inFog = Math.hypot(e.x, e.z) > R && e.y < RULES.fogH;
    if (!inFog) { e.fogT = Math.max(0, (e.fogT || 0) - dt); continue; }
    e.st = Math.max(0, e.st - 20 * dt); e.regenT = Math.max(e.regenT, 0.8);
    if (e.st <= 0 && e.dizzy <= 0) { e.st = 0; e.dizzy = 3.4; if (e.hold) dropHold(e); e.item = null; }
    if (e.dizzy > 0) {
      e.fogT = (e.fogT || 0) + dt;
      if (e.fogT > 2.2) { emit('popup', { x: e.x, y: e.y + 2, z: e.z, text: '¡Desmayado!', cls: 'meh' }); setOut(e); }
    }
  }
}

// Lo ejecutan todos al cambiar de fase.
export function onPhase(M) {
  const a = arena();
  if (M.ph === 'count') {
    G.scale = 1; G.projs = [];
    for (const e of localEnts()) {
      const i = M.r.indexOf(e.id);
      if (i < 0) { setOut(e); e.spec = true; }
      else respawn(e, i);
    }
    G.ready = false;
    if ((M.n | 0) <= 1) resetStats();
    emit('card', {});
  } else if (M.ph === 'play') {
    emit('banner', { text: '¡A pelear!', cls: 'go' }); sfx('go');
  } else if (M.ph === 'end') {
    emit('banner', { text: M.winName ? '¡' + M.winName + ' gana la partida!' : 'Nadie sigue en pie', cls: 'win', sub: 'Siguiente partida en otro estadio…' });
    sfx('win');
  } else if (M.ph === 'final') {
    emit('podium', {});
    emit('banner', { text: '¡' + (M.winName || '¿?') + ' gana el combate!', cls: 'win', sub: 'Al mejor de ' + (M.bo || 3) + ' partidas' });
    sfx('win');
  } else if (M.ph === 'lobby') {
    G.scale = 1; G.ready = false;
    for (const e of localEnts()) if (e.out || e.spec) respawn(e);
    emit('banner', { text: 'Calentamiento', cls: '', sub: '' });
  }
}

// ---------- red: serializar y leer ----------
function flags(e) {
  return (e.dizzy > 0 ? 1 : 0) | (e.out ? 2 : 0) | (e.phase > 0 ? 4 : 0) | (e.caught > 0 ? 8 : 0) |
    (e.stun > 0 ? 16 : 0) | (e.onGround ? 32 : 0) | (e.kick > 0 ? 64 : 0) | (e.spec ? 128 : 0) |
    (e.slam ? 256 : 0) | (e.spT > 0 ? 512 : 0) | (e.swim ? 1024 : 0) | (e.hang ? 2048 : 0) | (e.climbing ? 4096 : 0) | (e.sprinting ? 8192 : 0);
}

export function serialize() {
  const t = now();
  G.myHits = G.myHits.filter(h => t - h.at < 0.9);
  const E = localEnts().map(e => [e.id, e.cr, e.va, e.col, e.name, r2(e.x), r2(e.y), r2(e.z), r1(e.vx), r1(e.vy), r1(e.vz), r2(e.yaw), Math.round(e.st), flags(e), e.hold || 0, e.pa, e.sa, e.bot ? 1 : 0, Math.floor(e.charge || 0), e.item ? ITEM_KEYS.indexOf(e.item) : -1, e.emN * 4 + e.emK]);
  let H = G.myHits.map(({ q, h }) => [q, h.a, h.t, r1(h.d), r1(h.k[0]), r1(h.k[1]), r1(h.k[2]), r1(h.s), h.ty, h.kind]);
  const T = G.projs.map(p => [p.id, r2(p.x), r2(p.y), r2(p.z), ITEM_KEYS.indexOf(p.k || 'orb')]);
  const C = [...G.claimed.entries()].filter(([, ts]) => t - ts < 2).map(([id]) => id).slice(0, 8);
  const out = { g: 'gresca', v: 1, d: G.deviceId, E, H, T, C, R: G.ready ? 1 : 0, L: G.leverN ? [G.leverN, G.leverBy] : 0, M: G.isHost ? G.M : null };
  // al final de cada partida, las estadísticas de mis criaturas (para la pantalla de resultados)
  if (G.M && (G.M.ph === 'end' || G.M.ph === 'final')) {
    out.S = {};
    for (const e of localEnts()) { const st = G.stats.get(e.id); if (st) out.S[e.id] = [Math.round(st.dmg), st.it, st.th, st.out, st.ko.slice(0, 12)]; }
  }
  while (JSON.stringify(out).length > 3900 && out.H.length) out.H.shift();
  return out;
}

export function ingest(peers, dt) {
  const t = now();
  const seenEnts = new Set();
  let hostM = null, hostD = null, hostHs = Infinity;
  const devs = [];
  for (const p of peers) {
    if (p.sameTab) continue;
    const pr = p.presence;
    if (!pr || pr.g !== 'gresca' || typeof pr.d !== 'string') continue;
    devs.push(pr.d);
    const changed = G.lastPresence.get(p.peer) !== pr;
    G.lastPresence.set(p.peer, pr);
    for (const a of (Array.isArray(pr.E) ? pr.E : []).slice(0, 12)) {
      if (!Array.isArray(a) || typeof a[0] !== 'string') continue;
      const id = a[0];
      let e = G.ents.get(id);
      if (e && e.local) continue;
      seenEnts.add(id);
      if (!e) {
        e = makeEnt({ id, local: false });
        e.x = e.rx = +a[5] || 0; e.y = e.ry = +a[6] || 0; e.z = e.rz = +a[7] || 0;
        G.ents.set(id, e);
      }
      if (changed || !e.nt) {
        e.cr = Math.max(0, Math.min(CREATURES.length - 1, a[1] | 0)); e.va = a[2] ? 1 : 0; e.col = (a[3] | 0) % 8;
        e.name = String(a[4] || 'Jugador').slice(0, 14);
        e.nx = +a[5] || 0; e.ny = +a[6] || 0; e.nz = +a[7] || 0;
        e.vx = +a[8] || 0; e.vy = +a[9] || 0; e.vz = +a[10] || 0; e.nyaw = +a[11] || 0;
        e.st = +a[12] || 0;
        const f = a[13] | 0;
        e.dizzy = f & 1 ? 1 : 0; e.out = !!(f & 2); e.phase = f & 4 ? 1 : 0; e.caught = f & 8 ? 1 : 0;
        e.stun = f & 16 ? 1 : 0; e.onGround = !!(f & 32); e.kick = f & 64 ? 1 : 0; e.spec = !!(f & 128);
        e.slam = !!(f & 256); e.spT = f & 512 ? 1 : 0; e.swim = !!(f & 1024); e.hang = f & 2048 ? {} : null; e.climbing = !!(f & 4096); e.sprinting = !!(f & 8192);
        e.item = ITEM_KEYS[a[19] | 0] && (a[19] | 0) >= 0 && ITEMS[ITEM_KEYS[a[19] | 0]].use === 'weapon' ? ITEM_KEYS[a[19] | 0] : null;
        const em = a[20] | 0;
        if (e.nt && em !== e.emRaw) { e.emK = em & 3; e.emT = 1.3; emit('emote', { id }); }
        e.emRaw = em;
        e.hold = typeof a[14] === 'string' ? a[14] : null;
        if (a[15] !== e.pa) { if (e.nt) e.arm ^= 1; e.pa = a[15]; e.punchAnim = e.nt ? 0.25 : 0; }
        e.sa = a[16]; e.bot = !!a[17]; e.dev = pr.d; e.charge = Math.max(0, Math.min(100, +a[18] || 0));
        e.nt = t;
      }
    }
    if (changed) {
      for (const h of (Array.isArray(pr.H) ? pr.H : [])) {
        if (!Array.isArray(h)) continue;
        const key = pr.d + ':' + h[0];
        if (G.seen.has(key)) continue;
        G.seen.set(key, t);
        const hit = { a: String(h[1]), t: String(h[2]), d: +h[3] || 0, k: [+h[4] || 0, +h[5] || 0, +h[6] || 0], s: Math.min(2, +h[7] || 0), ty: String(h[8]), kind: String(h[9]) };
        const tgt = G.ents.get(hit.t);
        if (!tgt) continue;
        if (hit.kind === 'reflect') { if (tgt.local) G.projs = G.projs.filter(p => p.id !== hit.ty); continue; }
        const ctype = CREATURES[tgt.cr].type;
        hitFx(hit, tgt, typeMult(hit.ty, ctype));
        if (tgt.local) applyHit(tgt, hit);
      }
      G.rprojs = G.rprojs.filter(r => r.d !== pr.d);
      for (const pj of (Array.isArray(pr.T) ? pr.T : []).slice(0, 6)) G.rprojs.push({ d: pr.d, id: String(pj[0]), x: +pj[1] || 0, y: +pj[2] || 0, z: +pj[3] || 0, k: ITEM_KEYS[pj[4] | 0] || 'orb' });
      G.devReady.set(pr.d, !!pr.R);
      if (pr.S && typeof pr.S === 'object') for (const [id, v] of Object.entries(pr.S).slice(0, 8)) if (Array.isArray(v)) G.rstats.set(id, v);
      // palancas pulsadas en otros dispositivos
      if (G.isHost && Array.isArray(pr.L) && (pr.L[0] | 0) > (G.leverSeen.get(pr.d) || 0)) { G.leverSeen.set(pr.d, pr.L[0] | 0); triggerLever(String(pr.L[1])); }
      // objetos que han cogido en otros dispositivos
      if (G.isHost && Array.isArray(pr.C) && pr.C.length) { const cl = new Set(pr.C.slice(0, 8).map(Number)); G.orbs = G.orbs.filter(o => !cl.has(o.id)); }
    }
    if (pr.M && typeof pr.M === 'object') {
      const hs = +pr.M.hs || 0;
      if (hs < hostHs) { hostHs = hs; hostM = pr.M; hostD = pr.d; }
    }
  }
  // quitar entidades remotas que ya no están
  for (const [id, e] of G.ents) if (!e.local && !seenEnts.has(id)) G.ents.delete(id);
  for (const [k, v] of G.seen) if (t - v > 5) G.seen.delete(k);
  G.devList = devs;
  for (const d of G.devReady.keys()) if (!devs.includes(d)) G.devReady.delete(d);
  const livePeers = new Set(peers.map(p => p.peer));
  for (const k of G.lastPresence.keys()) if (!livePeers.has(k)) G.lastPresence.delete(k);
  G.rprojs = G.rprojs.filter(r => devs.includes(r.d));

  // ¿quién manda?
  if (G.isHost) {
    if (hostM && hostHs < G.hostSince) { G.isHost = false; setBots(0); adoptM(hostM); }
  } else if (hostM) {
    G.hostMissingT = 0;
    adoptM(hostM);
  } else {
    G.hostMissingT += dt;
    if (G.hostMissingT > 2.5) {
      const lowest = [...devs, G.deviceId].sort()[0];
      if (lowest === G.deviceId) {
        G.isHost = true; G.hostSince = Date.now();
        const a = G.M ? G.M.a : 0;
        G.M = newMatch(a);
        onPhase(G.M);
        emit('toast', { text: 'El anfitrión se fue. Ahora mandas tú.' });
      }
    }
  }
}

function adoptM(m) {
  const prev = G.M;
  const a = Math.max(0, Math.min(ARENAS.length - 1, m.a | 0));
  const M = {
    ph: ['lobby', 'count', 'play', 'end', 'final'].includes(m.ph) ? m.ph : 'lobby',
    s: m.s | 0, a, r: Array.isArray(m.r) ? m.r.map(String) : [], w: m.w && typeof m.w === 'object' ? m.w : {},
    win: m.win ? String(m.win) : null, winName: String(m.winName || '').slice(0, 14), t: +m.t || 0,
    sc: Math.max(0.3, Math.min(1, +m.sc || 1)), bt: m.bt | 0, O: Array.isArray(m.O) ? m.O : [], hs: +m.hs || 0,
    hz: !!m.hz, df: Math.max(0, Math.min(2, m.df | 0)), E: cleanEvents(m.E),
    bo: RULES.bestOf.includes(m.bo | 0) ? m.bo | 0 : 3, n: Math.max(0, m.n | 0),
    pt: +m.pt || 0, rt: Math.max(0, +m.rt || 0),
    rep: !!m.rep, lv: Math.max(0, +m.lv || 0), lvN: m.lvN | 0,
  };
  G.M = M;
  const t = now();
  G.pt = M.pt; G.ptAt = t;
  for (const [id, ts] of G.claimed) if (t - ts > 2) G.claimed.delete(id);
  G.orbs = M.O.filter(o => Array.isArray(o) && !G.claimed.has(o[0])).map(o => ({ id: o[0], x: +o[1] || 0, z: +o[2] || 0, k: ITEM_KEYS[o[3] | 0] || 'orb', y: +o[4] || 0 }));
  if (!prev || prev.a !== M.a) emit('arena', {});
  if (!prev || prev.s !== M.s) onPhase(M);
}

// ---------- tick principal de la simulación ----------
export function tick(dt, inputs) {
  if (G.isHost) hostTick(dt);
  else G.pt += dt; // entre mensajes del anfitrión, las plataformas siguen moviéndose
  applyHazards(dt);
  applyFog(dt);
  if (G.M) {
    const target = G.M.sc || 1;
    G.scale += (target - G.scale) * Math.min(1, dt * 4);
  }
  const frozen = G.M && G.M.ph === 'count';
  for (const e of localEnts()) {
    const inp = frozen ? { mx: 0, mz: 0 } : e.bot ? botInput(e, dt) : (inputs.get(e.id) || { mx: 0, mz: 0 });
    stepEnt(e, inp, dt);
  }
  stepProjs(dt);
  // entidades remotas: suavizado hacia su último estado conocido
  const t = now();
  for (const e of G.ents.values()) {
    if (e.local || e.nt === undefined) continue;
    const age = Math.min(0.15, t - e.nt);
    const tx = e.nx + e.vx * age, ty = e.ny + (e.onGround ? 0 : e.vy * age), tz = e.nz + e.vz * age;
    const k = 1 - Math.exp(-dt * 16);
    if (Math.hypot(tx - e.x, tz - e.z) > 4) { e.x = tx; e.y = ty; e.z = tz; }
    else { e.x += (tx - e.x) * k; e.y += (ty - e.y) * k; e.z += (tz - e.z) * k; }
    let da = e.nyaw - e.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
    e.yaw += da * k;
    if (e.punchAnim > 0) e.punchAnim -= dt;
    if (e.emT > 0) e.emT -= dt;
  }
}
