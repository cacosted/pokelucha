/* global THREE */
import { CREATURES, ARENAS, TYPES, SLOT_COLORS, RULES, DIFFICULTY, statPips } from './data.js';
import { G, arena, newMatch, makeEnt, localEnts, allEnts, respawn, setBots, canStart, startMatch, onPhase, tick, serialize, ingest, hazardEvents, winsNeeded } from './game.js';
import { buildCreature, buildOrb, buildArena } from './models.js';
import { initInput, readControl, endFrame, touch, connectedPads, anyPadButton, CONTROL_LABELS } from './input.js';
import { connectRoom, randomCode, roomNameFor } from './net.js';
import { sfx, unlockAudio, audio } from './audio.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

if (!window.THREE) {
  $('loadMsg').textContent = 'No se pudo cargar el motor 3D. Revisa tu conexión y recarga la página.';
  throw new Error('three.js no cargó');
}

// ---------- three.js ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
camera.position.set(0, 16, 16);
const hemi = new THREE.HemisphereLight('#ffffff', '#4f6b52', 0.75);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3df', 1.05);
sun.position.set(10, 26, 12); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
scene.add(sun, sun.target);
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

let arenaObj = null, arenaId = null;
function ensureArena() {
  const a = arena();
  if (arenaId === a.id) return;
  if (arenaObj) { scene.remove(arenaObj.env, arenaObj.field); }
  arenaObj = buildArena(a); arenaId = a.id;
  scene.add(arenaObj.env, arenaObj.field);
  scene.background = new THREE.Color(a.sky);
  scene.fog = new THREE.Fog(a.fog, 45, 150);
  const lava = a.hazard === 'lava';
  hemi.intensity = lava ? 0.55 : 0.75; hemi.color.set(lava ? '#ffb7a0' : '#ffffff');
  sun.color.set(lava ? '#ffc6a0' : '#fff3df');
}

// ---------- estado de la app ----------
let mode = 'menu';           // menu | local | online
let paused = false;
const net = { room: null, kind: 'none', sub: null, code: null, pubT: 0, lobbyT: 0 };
let slots = loadSlots();
try {
  const p = JSON.parse(localStorage.getItem('pokelucha-prefs') || 'null');
  if (p) G.prefs = { hz: p.hz !== false, df: Math.max(0, Math.min(2, p.df | 0)), bo: RULES.bestOf.includes(p.bo | 0) ? p.bo | 0 : 3 };
} catch (e) { /* sin almacenamiento */ }
function savePrefs() { try { localStorage.setItem('pokelucha-prefs', JSON.stringify(G.prefs)); } catch (e) { /* */ } }

function loadSlots() {
  try {
    const s = JSON.parse(localStorage.getItem('gresca-slots') || 'null');
    if (Array.isArray(s) && s.length) return s.slice(0, 4).map((x, i) => ({
      name: String(x.name || 'Jugador ' + (i + 1)).slice(0, 12), cr: Math.min(CREATURES.length - 1, Math.max(0, x.cr | 0)), va: x.va ? 1 : 0,
      ctrl: CONTROL_LABELS[x.ctrl] ? x.ctrl : (i === 0 ? 'kbA' : 'kbB'),
    }));
  } catch (e) { /* sin almacenamiento */ }
  return [{ name: 'Jugador 1', cr: Math.floor(Math.random() * CREATURES.length), va: 0, ctrl: isTouch ? 'touch' : 'kbA' }];
}
function saveSlots() { try { localStorage.setItem('gresca-slots', JSON.stringify(slots)); } catch (e) { /* */ } }

const slotId = i => 'p' + i + '-' + G.deviceId;
function syncSlotEnts() {
  for (let i = 0; i < 4; i++) {
    const id = slotId(i), s = slots[i];
    let e = G.ents.get(id);
    if (!s) { if (e) G.ents.delete(id); continue; }
    if (!e) {
      e = makeEnt({ id });
      G.ents.set(id, e);
      if (G.M && G.M.ph !== 'lobby') { e.out = true; e.spec = true; } else respawn(e);
    }
    e.name = s.name.trim() || 'Jugador ' + (i + 1); e.cr = s.cr; e.va = s.va; e.col = i; e.ctrl = s.ctrl;
  }
}

// ---------- menú: jugadores locales ----------
function controlOptions() {
  const o = ['kbA', 'kbB', 'pad0', 'pad1', 'pad2', 'pad3'];
  if (isTouch) o.unshift('touch');
  return o;
}
let activeSlot = 0;
function pips(n) { return '<span class="pips5">' + [1, 2, 3, 4, 5].map(k => `<i class="${k <= n ? 'on' : ''}"></i>`).join('') + '</span>'; }
function ficha(cr, va) {
  const ty = TYPES[cr.type], st = statPips(cr);
  return `<div class="ficha" style="--t:${ty.color}">
    <div class="fHead"><b>${esc(cr.name)}</b><span class="badge" style="--t:${ty.color}">${ty.name}</span>${va ? '<span class="badge" style="--t:#8a6cff">Rara</span>' : ''}</div>
    <p>${esc(cr.blurb)}</p>
    <div class="stats">
      <span>Velocidad</span>${pips(st.speed)}
      <span>Peso</span>${pips(st.weight)}
      <span>Alcance del especial</span>${pips(st.reach)}
    </div>
    <p class="fNote">Más peso: te empujan y te lanzan menos lejos.</p>
    <div class="fSp"><b>Especial: ${esc(cr.special)}</b><p>${esc(cr.long || cr.specialDesc)}</p><p class="fTip">Consejo: ${esc(cr.tip || '')}</p></div>
  </div>`;
}
function renderSlots() {
  $('slots').innerHTML = slots.map((s, i) => {
    const cr = CREATURES[s.cr], ty = TYPES[cr.type];
    return `<div class="slot">
      <div class="slotHead">
        <span class="dot" style="background:${SLOT_COLORS[i]}"></span>
        <input id="slotName${i}" data-i="${i}" maxlength="12" value="${esc(s.name)}" aria-label="Nombre del jugador ${i + 1}" autocomplete="off" spellcheck="false">
        <button class="ctrlBtn" data-ctrl="${i}" title="Cambiar control">${esc(CONTROL_LABELS[s.ctrl])}</button>
        ${i > 0 ? `<button class="xBtn" data-rm="${i}" aria-label="Quitar jugador ${i + 1}">×</button>` : ''}
      </div>
      <div class="crs">${CREATURES.map((c, j) => `<button class="cr ${j === s.cr ? 'on' : ''}" data-cr="${i}:${j}" style="--t:${TYPES[c.type].color}">${esc(c.name)}<i>${TYPES[c.type].name}</i></button>`).join('')}</div>
      <div class="var"><button data-va="${i}:0" class="${s.va ? '' : 'on'}">Colores normales</button><button data-va="${i}:1" class="${s.va ? 'on' : ''}">Variante rara</button></div>
      ${i === activeSlot ? ficha(cr, s.va) : `<p class="crInfo"><span class="badge" style="--t:${ty.color}">${ty.name}</span><b>${esc(cr.special)}:</b> ${esc(cr.specialDesc)}</p>`}
    </div>`;
  }).join('');
  $('btnAddSlot').disabled = slots.length >= 4;
}
$('slots').addEventListener('input', e => {
  const i = +e.target.dataset.i;
  if (!isNaN(i) && slots[i]) { slots[i].name = e.target.value.slice(0, 12); saveSlots(); syncSlotEnts(); }
});
$('slots').addEventListener('focusin', e => {
  const i = +(e.target.dataset.i ?? NaN);
  if (!isNaN(i) && i !== activeSlot) { activeSlot = i; renderSlots(); document.getElementById('slotName' + i)?.focus(); }
});
$('slots').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const si = b.dataset.cr || b.dataset.va || b.dataset.ctrl;
  if (si !== undefined) activeSlot = +String(si).split(':')[0];
  unlockAudio();
  if (b.dataset.cr) { const [i, j] = b.dataset.cr.split(':').map(Number); slots[i].cr = j; sfx('grab'); }
  else if (b.dataset.va) { const [i, v] = b.dataset.va.split(':').map(Number); slots[i].va = v; }
  else if (b.dataset.rm) { slots.splice(+b.dataset.rm, 1); activeSlot = 0; }
  else if (b.dataset.ctrl) {
    const i = +b.dataset.ctrl, opts = controlOptions();
    let k = opts.indexOf(slots[i].ctrl);
    for (let n = 0; n < opts.length; n++) {
      k = (k + 1) % opts.length;
      if (!slots.some((s, j) => j !== i && s.ctrl === opts[k])) break;
    }
    slots[i].ctrl = opts[k];
  } else return;
  saveSlots(); syncSlotEnts(); renderSlots();
});
$('btnAddSlot').onclick = () => addSlot();
function addSlot(ctrl) {
  if (slots.length >= 4) return false;
  if (!ctrl) ctrl = controlOptions().find(c => !slots.some(s => s.ctrl === c)) || 'kbB';
  slots.push({ name: 'Jugador ' + (slots.length + 1), cr: Math.floor(Math.random() * CREATURES.length), va: 0, ctrl });
  saveSlots(); syncSlotEnts(); renderSlots();
  return true;
}

// ---------- modos ----------
function showHUD(on) {
  $('hud').classList.toggle('hidden', !on);
  $('menu').classList.toggle('hidden', on);
  $('touch').classList.toggle('hidden', !(on && isTouch && slots.some(s => s.ctrl === 'touch')));
}

function clearRemote() {
  for (const [id, e] of G.ents) if (!e.local) G.ents.delete(id);
  G.rprojs = []; G.lastPresence.clear();
}

function goMenu() {
  if (net.sub) { try { net.sub.leave(); } catch (e) { /* */ } net.sub = null; net.code = null; }
  clearRemote();
  mode = 'menu'; paused = false; $('pause').classList.add('hidden');
  G.online = false; G.isHost = true; G.hostSince = Date.now();
  G.M = newMatch(G.M ? G.M.a : 0);
  G.M.hz = false; // sin peligros en el menú
  setBots(0); G.orbs = []; G.projs = [];
  syncSlotEnts();
  for (const e of localEnts()) respawn(e);
  onPhase(G.M);
  showHUD(false); renderSlots();
  advertise();
}

function startLocal() {
  unlockAudio();
  mode = 'local';
  G.online = false; G.isHost = true;
  G.M = newMatch(G.M ? G.M.a : 0);
  syncSlotEnts();
  setBots(slots.length >= 3 ? 1 : 3);
  for (const e of localEnts()) respawn(e);
  onPhase(G.M);
  showHUD(true);
}

async function joinRoom(code, asHost, tries) {
  if (!net.room) return;
  unlockAudio();
  code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  if (code.length !== 4) { toast('El código tiene 4 letras.'); return; }
  let sub;
  $('netStatus').textContent = asHost ? 'Creando sala…' : 'Buscando la sala ' + code + '…';
  try { sub = await net.room.join(roomNameFor(code), { host: asHost }); }
  catch (e) {
    if (e === 'taken' && asHost && (tries || 0) < 3) return joinRoom(randomCode(), true, (tries || 0) + 1);
    setNetStatus();
    toast(e === 'notfound' ? 'No existe ninguna sala con el código ' + code + '.' : e === 'timeout' ? 'La conexión tardó demasiado. Prueba otra vez.' : 'No se pudo entrar en la sala. Prueba otra vez en un momento.');
    return;
  }
  setNetStatus();
  if (sub.onDisconnect) sub.onDisconnect(() => { if (net.sub === sub) { goMenu(); toast('Se perdió la conexión con la sala.'); } });
  net.sub = sub; net.code = code;
  clearRemote();
  mode = 'online';
  G.online = true; G.isHost = asHost; G.hostSince = Date.now();
  G.hostMissingT = asHost ? 0 : -2;
  G.M = asHost ? newMatch(G.M ? G.M.a : 0) : null;
  setBots(0); G.orbs = []; G.projs = [];
  syncSlotEnts();
  for (const e of localEnts()) respawn(e);
  if (G.M) onPhase(G.M);
  showHUD(true);
  advertise();
  toast(asHost ? 'Sala ' + code + ' creada. Comparte el código.' : 'Entrando en la sala ' + code + '…');
}

$('btnLocal').onclick = startLocal;
$('btnCreate').onclick = () => joinRoom(randomCode(), true);
$('btnJoin').onclick = () => joinRoom($('code').value, false);
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom($('code').value, false); });
$('rooms').addEventListener('click', e => { const b = e.target.closest('[data-room]'); if (b) joinRoom(b.dataset.room, false); });
$('btnLeave').onclick = goMenu;
$('btnQuit').onclick = goMenu;
$('btnPause').onclick = () => setPause(!paused);
$('btnResume').onclick = () => setPause(false);
$('optSound').onclick = () => { audio.on = !audio.on; $('optSound').textContent = audio.on ? 'Sí' : 'No'; };
function setPause(p) { paused = p && mode !== 'menu'; $('pause').classList.toggle('hidden', !paused); }

// anfitrión: arena, bots, empezar
$('mapSel').innerHTML = ARENAS.map((a, i) => `<button data-map="${i}"><b>${esc(a.name)}</b><br><span style="font-weight:600;font-size:12px">${esc(a.desc)}</span></button>`).join('');
$('mapSel').addEventListener('click', e => {
  const b = e.target.closest('[data-map]');
  if (!b || !G.isHost || !G.M || G.M.ph !== 'lobby') return;
  G.M.a = +b.dataset.map; G.orbs = [];
  ensureArena();
  for (const e2 of localEnts()) respawn(e2);
  renderLobby(true);
});
$('btnAddBot').onclick = () => { if (G.isHost && G.M && allEnts().length < 8) { setBots((G.M.bt || 0) + 1); renderLobby(true); } };
$('btnRemBot').onclick = () => { if (G.isHost && G.M) { setBots(Math.max(0, (G.M.bt || 0) - 1)); renderLobby(true); } };
$('btnHz').onclick = () => {
  if (!G.isHost || !G.M) return;
  G.M.hz = !G.M.hz; G.prefs.hz = G.M.hz; if (!G.M.hz) G.M.E = [];
  savePrefs(); renderLobby(true);
};
$('diffSel').addEventListener('click', e => {
  const b = e.target.closest('[data-df]');
  if (!b || !G.isHost || !G.M) return;
  G.M.df = +b.dataset.df; G.prefs.df = G.M.df; savePrefs(); renderLobby(true);
});
$('boSel').innerHTML = RULES.bestOf.map(n => `<button data-bo="${n}">${n}</button>`).join('');
$('boSel').addEventListener('click', e => {
  const b = e.target.closest('[data-bo]');
  if (!b || !G.isHost || !G.M || G.M.ph !== 'lobby') return;
  G.M.bo = +b.dataset.bo; G.prefs.bo = G.M.bo; savePrefs(); renderLobby(true);
});
$('btnStart').onclick = () => {
  if (!G.isHost || !G.M || G.M.ph !== 'lobby') return;
  if (!canStart()) { toast('Hace falta al menos otra criatura: añade un bot o espera a alguien.'); return; }
  startMatch();
};

// ---------- red ----------
async function initNet() {
  const r = await connectRoom();
  net.room = r.room; net.kind = r.kind || r.mode;
  net.mode = r.mode;
  setNetStatus();
  const ok = !!net.room;
  $('btnCreate').disabled = !ok; $('btnJoin').disabled = !ok;
  if (net.room) { net.room.onPeers(() => renderRooms()); advertise(); }
}

function setNetStatus() {
  const st = $('netStatus'), m = net.mode;
  st.textContent = m === 'online' ? 'Online listo. Crea una sala o escribe el código de un amigo.'
    : m === 'web' ? 'Online listo. Crea una sala y pasa el código a tus amigos: solo necesitan abrir esta web.'
    : m === 'tabs' ? 'Modo de prueba: el online solo conecta pestañas de este mismo navegador.'
    : m === 'none' ? 'El online no está disponible ahora mismo. Revisa tu conexión y recarga la página.'
    : 'Conectando…';
}

function advertise() {
  if (!net.room) return;
  const hosting = mode === 'online' && G.isHost && net.code;
  net.room.presence({
    g: 'gresca',
    room: hosting ? net.code : null,
    hn: hosting ? (slots[0] ? slots[0].name : 'Anfitrión') : null,
    n: hosting ? allEnts().filter(e => !e.bot).length : null,
    ph: hosting && G.M ? G.M.ph : null,
  }).catch(() => {});
}

function renderRooms() {
  if (!net.room) return;
  const seen = new Set(), rows = [];
  for (const p of net.room.peers()) {
    const pr = p.presence;
    if (p.sameTab || !pr || pr.g !== 'gresca' || typeof pr.room !== 'string' || !/^[A-Z]{4}$/.test(pr.room) || seen.has(pr.room)) continue;
    seen.add(pr.room);
    rows.push(`<button class="roomBtn" data-room="${pr.room}"><span><b>${pr.room}</b> · ${esc(String(pr.hn || 'Alguien').slice(0, 12))}</span><span>${Math.max(1, pr.n | 0)} jug. · ${pr.ph === 'lobby' ? 'esperando' : 'en combate'}</span></button>`);
  }
  $('rooms').innerHTML = rows.length ? '<span class="lbl">Salas abiertas</span>' + rows.join('') : '';
}

// ---------- táctil ----------
(function setupTouch() {
  const stick = $('stick'), knob = $('knob');
  let pid = null;
  const move = e => {
    const r = stick.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy), m = 48;
    if (d > m) { dx *= m / d; dy *= m / d; }
    touch.mx = dx / m; touch.mz = dy / m;
    knob.style.transform = `translate(${dx}px,${dy}px)`;
  };
  stick.addEventListener('pointerdown', e => { pid = e.pointerId; stick.setPointerCapture(pid); move(e); unlockAudio(); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === pid) move(e); });
  const end = e => { if (e.pointerId !== pid) return; pid = null; touch.mx = touch.mz = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  for (const b of document.querySelectorAll('.tb')) {
    const k = b.dataset.b;
    b.addEventListener('pointerdown', e => { e.preventDefault(); touch[k] = true; touch.tapped.add(k); unlockAudio(); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { touch[k] = false; });
  }
})();

// ---------- modales ----------
document.addEventListener('click', e => {
  const o = e.target.closest('[data-open]');
  if (o) { $(o.dataset.open).classList.remove('hidden'); return; }
  const c = e.target.closest('[data-close]');
  if (c) { c.closest('.modal').classList.add('hidden'); return; }
  if (e.target.classList && e.target.classList.contains('modal') && e.target.id !== 'pause') e.target.classList.add('hidden');
});
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const open = [...document.querySelectorAll('.modal:not(.hidden)')].filter(m => m.id !== 'pause');
  if (open.length) { open.forEach(m => m.classList.add('hidden')); return; }
  if (mode !== 'menu') setPause(!paused);
});
// ---------- efectos ----------
const parts = [];
const pMat = new Map();
const PGEO = new THREE.SphereGeometry(1, 8, 6);
function burst(x, y, z, color, n = 8, spd = 4, up = 3, size = 0.12, life = 0.6, grav = 12) {
  if (!pMat.has(color)) pMat.set(color, new THREE.MeshBasicMaterial({ color }));
  for (let i = 0; i < n; i++) {
    if (parts.length > 220) { const old = parts.shift(); scene.remove(old.m); }
    const m = new THREE.Mesh(PGEO, pMat.get(color));
    const a = Math.random() * Math.PI * 2, s = spd * (0.4 + Math.random() * 0.6);
    m.position.set(x, y, z);
    scene.add(m);
    parts.push({ m, vx: Math.cos(a) * s, vy: up * (0.5 + Math.random()), vz: Math.sin(a) * s, life, max: life, size, grav });
  }
}
const rings = [];
function ring(x, y, z, r, color) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
  m.rotation.x = Math.PI / 2; m.position.set(x, y, z); scene.add(m);
  rings.push({ m, r, life: 0.45, max: 0.45 });
}
const vines = [];
function vine(fromId, toId) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), new THREE.MeshStandardMaterial({ color: '#3fbf5a' }));
  scene.add(m); vines.push({ m, a: fromId, b: toId, life: 0.35 });
}
const popEls = [];
function popup(x, y, z, text, cls) {
  const d = document.createElement('div'); d.className = 'pop ' + (cls || ''); d.textContent = text;
  $('pops').appendChild(d);
  popEls.push({ d, x, y, z, life: 1.1 });
}
const HIT_COLORS = { punch: '#ffffff', kick: '#ffe56a', throw: '#ffffff', fuego: '#ff8a2a', agua: '#5cc0ff', planta: '#5bd06d', electrico: '#ffe14a', roca: '#c9a36b', orb: '#7ff3e8', capture: '#2fd6c9' };
let bannerT = 0, toastT = 0;
function banner(text, cls, sub, dur = 2.2) {
  const b = $('banner'); b.textContent = text; b.className = 'show ' + (cls || '');
  void b.offsetWidth;
  const s = $('sub'); s.textContent = sub || ''; s.classList.toggle('show', !!sub);
  bannerT = dur;
}
function toast(t) { $('toast').textContent = t; $('toast').classList.add('show'); toastT = 3; }
function feed(t) {
  const d = document.createElement('div'); d.className = 'fitem'; d.textContent = t;
  $('feed').prepend(d);
  while ($('feed').children.length > 5) $('feed').lastChild.remove();
  setTimeout(() => d.remove(), 6000);
}

// ---------- sensación de impacto ----------
let shake = 0, hitstop = 0, slowmo = 0;
const HEAVY = new Set(['kick', 'throw', 'fuego', 'roca', 'orb', 'capture']);
const STAR_TINT = { fuego: '#ffb066', agua: '#bfe8ff', electrico: '#fff07a', planta: '#c8ffb0', roca: '#ffe2b0', capture: '#a8fff5' };
const WHITE = new THREE.Color('#ffffff');
const starTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.translate(64, 64); g.beginPath();
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2, r = i % 2 ? 20 : (i % 4 === 0 ? 60 : 44);
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath(); g.fillStyle = '#ffffff'; g.fill();
  g.lineWidth = 7; g.strokeStyle = '#17213a'; g.stroke();
  return new THREE.CanvasTexture(c);
})();
const starFx = [];
function starFlash(x, y, z, size, kind) {
  const mat = new THREE.SpriteMaterial({ map: starTex, color: STAR_TINT[kind] || '#ffffff', transparent: true, depthTest: false });
  mat.rotation = Math.random() * Math.PI;
  const sp = new THREE.Sprite(mat); sp.position.set(x, y, z); sp.renderOrder = 999;
  scene.add(sp); starFx.push({ sp, life: 0.17, max: 0.17, size });
}
function directionalBurst(x, y, z, dx, dz, color, n, spd) {
  if (!pMat.has(color)) pMat.set(color, new THREE.MeshBasicMaterial({ color }));
  for (let i = 0; i < n; i++) {
    if (parts.length > 260) { const old = parts.shift(); scene.remove(old.m); }
    const m = new THREE.Mesh(PGEO, pMat.get(color));
    m.position.set(x, y, z); scene.add(m);
    const v = spd * (0.5 + Math.random() * 0.7);
    parts.push({ m, vx: dx * v + (Math.random() - 0.5) * spd * 0.9, vy: 1 + Math.random() * 4, vz: dz * v + (Math.random() - 0.5) * spd * 0.9, life: 0.35, max: 0.35, size: 0.08 + Math.random() * 0.07, grav: 10 });
  }
}
function impact(f) {
  const c = HIT_COLORS[f.kind] || '#ffffff';
  const heavy = HEAVY.has(f.kind) || f.d >= 15;
  const n = Math.hypot(f.kx || 0, f.kz || 0) || 1, dx = (f.kx || 0) / n, dz = (f.kz || 0) / n;
  directionalBurst(f.x, f.y, f.z, dx, dz, c, heavy ? 16 : 10, heavy ? 9 : 6);
  burst(f.x, f.y, f.z, '#ffffff', heavy ? 8 : 5, 3, 2, 0.08, 0.3);
  starFlash(f.x - dx * 0.3, f.y + 0.1, f.z - dz * 0.3, heavy ? 1.9 : 1.25, f.kind);
  if (heavy) ring(f.x, f.y - 0.5, f.z, 2.4, '#ffffff');
  if (f.kind === 'agua') burst(f.x, f.y, f.z, '#bfe8ff', 6, 3, 4, 0.14, 0.6);
  const P = meshes.get(f.id);
  if (P) { P.flash = 0.16; P.sq = heavy ? 1 : 0.7; P.sqT = 0; }
  const tgt = G.ents.get(f.id), att = G.ents.get(f.a);
  const mine = !!((tgt && tgt.local && !tgt.bot) || (att && att.local && !att.bot));
  shake = Math.max(shake, (heavy ? 0.6 : 0.3) * (mine ? 1 : 0.45));
  if (mine && f.kind !== 'capture') hitstop = Math.max(hitstop, heavy ? 0.09 : 0.055);
  if (f.d > 0 && (f.kind === 'kick' || f.kind === 'fuego' || f.kind === 'roca')) popup(f.x, f.y + 1.3, f.z, ['¡PUM!', '¡ZAS!', '¡PAF!'][Math.floor(Math.random() * 3)], 'hit');
}
// Cada criatura tiene sus propios materiales para poder iluminarla al recibir un golpe.
function ownMaterials(P) {
  P.mats = []; P.flash = 0; P.sq = 0; P.sqT = 0;
  const seen = new Map();
  P.root.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    let m = seen.get(o.material);
    if (!m) { m = o.material.clone(); seen.set(o.material, m); P.mats.push({ m, e: m.emissive ? m.emissive.clone() : null, i: m.emissiveIntensity || 0 }); }
    o.material = m;
  });
}
function animateHitReaction(P, e, dt) {
  if (P.flash > 0 || P.flashOn) {
    P.flash = Math.max(0, P.flash - dt);
    const k = P.flash / 0.16;
    for (const it of P.mats) { if (!it.e) continue; it.m.emissive.copy(it.e).lerp(WHITE, k); it.m.emissiveIntensity = it.i + (1.1 - it.i) * k; }
    P.flashOn = P.flash > 0;
  }
  if (P.sq > 0.02) {
    P.sqT += dt; P.sq *= Math.exp(-dt * 7);
    const w = Math.cos(P.sqT * 32) * P.sq;
    P.body.scale.set(1 + 0.22 * w, 1 - 0.28 * w, 1 + 0.22 * w);
  } else if (P.sq) { P.sq = 0; P.body.scale.set(1, 1, 1); }
  // estela al salir disparado
  if (!e.onGround && !e.out && (Math.hypot(e.vx, e.vz) > 7 || e.vy > 8) && Math.random() < 0.8)
    burst(e.x, e.y + 0.7, e.z, '#ffffff', 1, 0.5, 0.3, 0.17, 0.4, 0);
}

function processFx() {
  for (const f of G.fx) {
    if (f.k === 'hit') impact(f); else if (f.k === 'popup') popup(f.x, f.y, f.z, f.text, f.cls);
    else if (f.k === 'ring') ring(f.x, f.y, f.z, f.r, f.color);
    else if (f.k === 'vine') vine(f.from, f.to);
    else if (f.k === 'trail') burst(f.x, f.y, f.z, f.color, 2, 1, 1, 0.14, 0.35, 0);
    else if (f.k === 'poof') burst(f.x, f.y, f.z, '#7ff3e8', 10, 3, 2, 0.1, 0.5);
    else if (f.k === 'splash') { burst(f.x, -1.0, f.z, '#bfe8ff', 14, 3, 5, 0.16, 0.6); burst(f.x, -1.0, f.z, '#ffffff', 6, 2, 3, 0.12, 0.5); }
    else if (f.k === 'banner') { if (mode !== 'menu') { banner(f.text, f.cls, f.sub); if (f.cls === 'win') { slowmo = 1.1; shake = Math.max(shake, 0.5); } } }
    else if (f.k === 'toast') toast(f.text);
    else if (f.k === 'arena') { ensureArena(); if (G.M && G.M.ph === 'lobby') for (const e of localEnts()) respawn(e); }
    else if (f.k === 'special') {
      const e = G.ents.get(f.id);
      if (!e) continue;
      const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
      if (f.ty === 'agua') for (let i = 1; i < 6; i++) burst(e.x + fx * i, e.y + 0.8, e.z + fz * i, '#5cc0ff', 3, 1.2, 1.5, 0.16, 0.45, 4);
      else if (f.ty === 'fantasma') burst(e.x, e.y + 1, e.z, '#b9a3ff', 14, 2.5, 2, 0.16, 0.7, -2);
      else if (f.ty === 'fuego') burst(e.x, e.y + 0.7, e.z, '#ff8a2a', 12, 3, 2, 0.14, 0.5);
    }
  }
  G.fx.length = 0;
}

// avisos de mareo y caídas (para todas las criaturas, locales o remotas)
const prevState = new Map();
function transitions() {
  const a = arena();
  for (const e of G.ents.values()) {
    const p = prevState.get(e.id) || { dz: false, out: e.out, ct: false, sa: e.sa };
    const dz = e.dizzy > 0, ct = e.caught > 0;
    if (dz && !p.dz && !e.out) { sfx('dizzy'); popup(e.x, e.y + 2.2, e.z, '¡Mareado!', 'dz'); }
    if (ct && !p.ct && !e.out) {
      burst(e.x, e.y + 0.9, e.z, '#2fd6c9', 22, 5, 4, 0.16, 0.7);
      burst(e.x, e.y + 0.9, e.z, '#ffc83a', 10, 3, 3, 0.12, 0.6);
      ring(e.x, e.y + 0.5, e.z, 3, '#2fd6c9');
      shake = Math.max(shake, 0.5);
    }
    if (!ct && p.ct && !e.out) { burst(e.x, e.y + 0.9, e.z, '#2fd6c9', 16, 6, 5, 0.14, 0.6); sfx('orb'); }
    if (!e.local && e.sa !== p.sa && !e.out) G.fx.push({ k: 'special', id: e.id, ty: CREATURES[e.cr].type });
    if (e.out && !p.out && !e.spec) {
      const lava = a.hazard === 'lava';
      burst(e.x, -1.1, e.z, lava ? '#ff7a2a' : '#bfe8ff', 18, 4, 7, 0.18, 0.8);
      sfx(lava ? 'lava' : 'splash');
      if (mode !== 'menu') shake = Math.max(shake, e.local && !e.bot ? 0.8 : 0.45);
      if (mode !== 'menu') {
        const att = e.lastHitBy && performance.now() / 1000 - e.lastHitT < 5 ? G.ents.get(e.lastHitBy) : null;
        const where = lava ? 'a la lava' : 'al agua';
        feed(att && att !== e ? `${att.name} mandó a ${e.name} ${where}` : `${e.name} se cayó ${where}`);
      }
    }
    const full = (e.charge || 0) >= 100 && !e.out;
    if (full && p.full === false && e.local && !e.bot && mode !== 'menu') { popup(e.x, e.y + 2.6, e.z, '¡Especial listo!', 'good'); sfx('super'); }
    prevState.set(e.id, { dz, out: e.out, ct, sa: e.sa, full });
  }
  for (const id of prevState.keys()) if (!G.ents.has(id)) prevState.delete(id);
}

// colores: cada humano uno distinto (también entre dispositivos), bots en gris
const colorMap = new Map();
function refreshColors() {
  colorMap.clear();
  allEnts().filter(e => !e.bot).sort((a, b) => (a.id < b.id ? -1 : 1)).forEach((e, i) => colorMap.set(e.id, SLOT_COLORS[i % 7]));
}
const colOf = e => (e.bot ? SLOT_COLORS[7] : colorMap.get(e.id) || SLOT_COLORS[e.col % 8]);

// ---------- mallas ----------
const meshes = new Map();
const tagEls = new Map();
const orbMeshes = new Map();
const tmpV = new THREE.Vector3();

function project(x, y, z) {
  tmpV.set(x, y, z).project(camera);
  if (tmpV.z > 1) return null;
  return [(tmpV.x * 0.5 + 0.5) * innerWidth, (-tmpV.y * 0.5 + 0.5) * innerHeight];
}

function syncEnts(dt, t) {
  for (const e of G.ents.values()) {
    let P = meshes.get(e.id);
    if (P && (P.cr !== e.cr || P.va !== e.va)) { scene.remove(P.root); P = null; }
    if (!P) { P = buildCreature(e.cr, e.va); P.walk = 0; ownMaterials(P); meshes.set(e.id, P); scene.add(P.root); }
    const hidden = e.out || e.spec;
    P.root.visible = !hidden && !(e.phase > 0 && Math.floor(t * 14) % 2 === 0);
    if (hidden) continue;
    const sp = Math.hypot(e.vx, e.vz);
    P.walk += sp * dt * 2.4;
    const bob = P.ghost ? 0.18 + Math.sin(t * 3 + e.x) * 0.08 : 0;
    P.root.position.set(e.x, e.y + bob, e.z);
    P.root.rotation.y = e.yaw;
    animateHitReaction(P, e, dt);
    const carried = !!(e.dizzy > 0 || e.caught > 0) && [...G.ents.values()].some(o => o.hold === e.id && !o.out);
    // inclinación
    let tx = Math.min(0.35, sp * 0.035), tz = Math.sin(P.walk) * 0.06 * Math.min(1, sp / 4);
    if (e.dizzy > 0) { tx = carried ? -1.5 : -1.3; tz = Math.sin(t * 4) * 0.25; }
    if (e.swim) tx = 1.05;
    else if (e.kick > 0) tx = -0.7;
    else if (e.punchAnim > 0) tx += 0.35;
    if (!e.onGround && e.dizzy > 0 && !carried && e.vy > 1) tz += t * 12;
    P.tilt.rotation.x += (tx - P.tilt.rotation.x) * Math.min(1, dt * 12);
    P.tilt.rotation.z = tz;
    // atrapado en un orbe
    P.orb.visible = e.caught > 0;
    const sc = e.caught > 0 ? 0.42 : 1;
    P.tilt.scale.setScalar(P.tilt.scale.x + (sc - P.tilt.scale.x) * Math.min(1, dt * 10));
    P.tilt.position.y = e.caught > 0 ? 0.55 : 0;
    if (e.caught > 0) {
      // el orbe rueda, brilla y se sacude como si quisiera escaparse
      P.orb.rotation.x += sp * dt;
      const ph = e.local && e.capShake !== undefined ? 1.1 - e.capShake : (t + e.x * 0.3) % 1.1;
      P.orb.rotation.z = ph < 0.35 ? Math.sin(ph * 40) * 0.35 * (1 - ph / 0.35) : 0;
      P.orb.scale.setScalar(1 + Math.sin(t * 6) * 0.04);
    }
    P.body.position.y = e.onGround ? Math.abs(Math.sin(P.walk)) * 0.07 : 0;
    // pies
    P.feet.forEach((f, i) => {
      const ph = P.walk + i * Math.PI, k = Math.min(1, sp / 5);
      f.position.z = 0.05 + Math.sin(ph) * 0.2 * k + (e.kick > 0 ? 0.35 : 0);
      f.position.y = 0.1 + Math.max(0, Math.cos(ph)) * 0.1 * k;
    });
    // manos
    const holding = !!e.hold;
    P.hands.forEach((h, i) => {
      const s = i === 0 ? -1 : 1;
      let x = s * 0.56, y = 0.72 + Math.sin(P.walk + i * Math.PI) * 0.05, z = 0.12 + Math.cos(P.walk + i * Math.PI) * 0.12 * Math.min(1, sp / 5);
      if (holding) { x = s * 0.32; y = 1.75; z = 0.2; }
      else if (e.punchAnim > 0 && (e.arm === i)) { x = s * 0.22; y = 1.0; z = 1.0; }
      else if (!e.onGround) { y = 1.1; x = s * 0.62; }
      if (e.dizzy > 0) { y = 0.8 + Math.sin(t * 6 + i) * 0.15; }
      if (e.swim) { x = s * 0.6; y = 0.75 + Math.sin(t * 9 + i * Math.PI) * 0.2; z = 0.3 + Math.cos(t * 9 + i * Math.PI) * 0.45; }
      h.position.x += (x - h.position.x) * Math.min(1, dt * 22);
      h.position.y += (y - h.position.y) * Math.min(1, dt * 22);
      h.position.z += (z - h.position.z) * Math.min(1, dt * 22);
    });
    P.head.rotation.z = Math.sin(t * 2 + e.x) * 0.05;
    if (e.swim) {
      P.feet.forEach((f, i) => { f.position.z = -0.1 + Math.sin(t * 12 + i * Math.PI) * 0.2; f.position.y = 0.15; });
      if (Math.random() < 0.25) burst(e.x + (Math.random() - 0.5), -1.05, e.z + (Math.random() - 0.5), '#e6f7ff', 1, 0.6, 0.6, 0.12, 0.5, 2);
    }
    P.stars.visible = e.dizzy > 0;
    if (e.dizzy > 0) { P.stars.rotation.y += dt * 4; P.stars.position.y = 1.9; }
    // orbe en la mano
    const ho = typeof e.hold === 'string' && e.hold.startsWith('orb:');
    if (ho && !P.held) { P.held = buildOrb(0.3); P.held.position.set(0, 2.1, 0.15); P.root.add(P.held); }
    if (P.held) P.held.visible = ho;
    // chispas alrededor cuando el especial está cargado
    if ((e.charge || 0) >= 100 && Math.random() < 0.35) {
      const a = Math.random() * Math.PI * 2;
      burst(e.x + Math.cos(a) * 0.7, e.y + 0.3 + Math.random() * 1.2, e.z + Math.sin(a) * 0.7, TYPES[CREATURES[e.cr].type].color, 1, 0.3, 1.5, 0.09, 0.6, -1);
    }
    // estela de embestida remota
    if (!e.local && e.spT > 0 && Math.random() < 0.6) burst(e.x, e.y + 0.6, e.z, '#ff8a2a', 2, 1, 1, 0.14, 0.35, 0);
  }
  for (const [id, P] of meshes) if (!G.ents.has(id)) { scene.remove(P.root); meshes.delete(id); }

  // etiquetas
  for (const e of G.ents.values()) {
    let el = tagEls.get(e.id);
    if (!el) {
      el = document.createElement('div'); el.className = 'ntag';
      el.innerHTML = '<b></b><i><s></s></i>';
      $('tags').appendChild(el); tagEls.set(e.id, el);
    }
    const p = !(e.out || e.spec) && project(e.x, e.y + (e.caught > 0 ? 1.9 : 2.45), e.z);
    if (!p) { el.style.display = 'none'; continue; }
    el.style.display = '';
    el.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`;
    const b = el.firstChild;
    if (b.textContent !== e.name) b.textContent = e.name;
    el.style.setProperty('--c', colOf(e));
    el.lastChild.firstChild.style.width = Math.max(0, Math.min(100, e.st)) + '%';
    el.classList.toggle('low', e.st < 35);
  }
  for (const [id, el] of tagEls) if (!G.ents.has(id)) { el.remove(); tagEls.delete(id); }

  // orbes en el suelo y lanzados
  const want = new Map();
  for (const o of G.orbs) want.set('g' + o.id, [o.x, 0.4 + Math.sin(t * 3 + o.id) * 0.12, o.z, true]);
  for (const p of G.projs) want.set('p' + p.id, [p.x, p.y, p.z, false]);
  for (const p of G.rprojs) want.set('r' + p.id, [p.x, p.y, p.z, false]);
  for (const [k, v] of want) {
    let m = orbMeshes.get(k);
    if (!m) { m = buildOrb(0.32); scene.add(m); orbMeshes.set(k, m); }
    if (!v[3] && m.position.lengthSq() && Math.hypot(v[0] - m.position.x, v[2] - m.position.z) < 3) {
      m.position.x += (v[0] - m.position.x) * Math.min(1, dt * 20);
      m.position.y += (v[1] - m.position.y) * Math.min(1, dt * 20);
      m.position.z += (v[2] - m.position.z) * Math.min(1, dt * 20);
    } else m.position.set(v[0], v[1], v[2]);
    m.rotation.y += dt * (v[3] ? 1.5 : 10);
  }
  for (const [k, m] of orbMeshes) if (!want.has(k)) { scene.remove(m); orbMeshes.delete(k); }
}

function stepEffects(dt) {
  for (const p of parts) {
    p.life -= dt; p.vy -= p.grav * dt;
    p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
    p.m.scale.setScalar(p.size * Math.max(0.05, p.life / p.max));
  }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) { scene.remove(parts[i].m); parts.splice(i, 1); }
  for (const r of rings) {
    r.life -= dt; const k = 1 - r.life / r.max;
    r.m.scale.setScalar(0.3 + r.r * k); r.m.material.opacity = 0.9 * (1 - k);
  }
  for (let i = rings.length - 1; i >= 0; i--) if (rings[i].life <= 0) { scene.remove(rings[i].m); rings[i].m.geometry.dispose(); rings[i].m.material.dispose(); rings.splice(i, 1); }
  for (const v of vines) {
    v.life -= dt;
    const a = G.ents.get(v.a), b = G.ents.get(v.b);
    if (!a || !b) { v.life = 0; continue; }
    const ax = a.x, ay = a.y + 0.9, az = a.z, bx = b.x, by = b.y + 0.9, bz = b.z;
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    v.m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    v.m.scale.set(1, len, 1);
    v.m.lookAt(bx, by, bz); v.m.rotateX(Math.PI / 2);
  }
  for (let i = vines.length - 1; i >= 0; i--) if (vines[i].life <= 0) { scene.remove(vines[i].m); vines[i].m.geometry.dispose(); vines.splice(i, 1); }
  for (const st of starFx) {
    st.life -= dt; const k = 1 - st.life / st.max;
    st.sp.scale.setScalar(st.size * (0.55 + k * 0.7)); st.sp.material.opacity = 1 - k * k;
  }
  for (let i = starFx.length - 1; i >= 0; i--) if (starFx[i].life <= 0) { scene.remove(starFx[i].sp); starFx[i].sp.material.dispose(); starFx.splice(i, 1); }
  for (const p of popEls) {
    p.life -= dt; p.y += dt * 1.2;
    const s = project(p.x, p.y, p.z);
    if (s) p.d.style.transform = `translate(${s[0]}px,${s[1]}px) translate(-50%,-50%) scale(${0.8 + Math.min(0.3, (1.1 - p.life) * 2)})`;
    p.d.style.opacity = Math.min(1, p.life * 2.5);
  }
  for (let i = popEls.length - 1; i >= 0; i--) if (popEls[i].life <= 0) { popEls[i].d.remove(); popEls.splice(i, 1); }
}

// ---------- peligros: avisos en el suelo y efectos ----------
const hzMeshes = new Map();
const hzMat = {
  spout: new THREE.MeshBasicMaterial({ color: '#2fd0ff', transparent: true, opacity: 0.45, depthWrite: false }),
  meteor: new THREE.MeshBasicMaterial({ color: '#ff3d1f', transparent: true, opacity: 0.5, depthWrite: false }),
};
const DISC = new THREE.CircleGeometry(1, 40);
function syncHazards(dt, t) {
  const seen = new Set();
  for (const ev of hazardEvents()) {
    seen.add(ev.id);
    let h = hzMeshes.get(ev.id);
    if (!h) {
      h = { k: ev.k, active: false, g: new THREE.Group() };
      if (ev.k !== 'wind') {
        const disc = new THREE.Mesh(DISC, hzMat[ev.k]);
        disc.rotation.x = -Math.PI / 2; disc.position.y = 0.04; disc.scale.setScalar(ev.r);
        h.g.add(disc); h.disc = disc;
        const edge = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 40), new THREE.MeshBasicMaterial({ color: ev.k === 'spout' ? '#ffffff' : '#ffd23a', transparent: true, opacity: 0.9, depthWrite: false }));
        edge.rotation.x = -Math.PI / 2; edge.position.y = 0.05; edge.scale.setScalar(ev.r); h.g.add(edge);
        if (ev.k === 'meteor') {
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7), new THREE.MeshStandardMaterial({ color: '#3a2420', emissive: '#ff4a10', emissiveIntensity: 0.7, roughness: 0.8 }));
          rock.castShadow = true; h.g.add(rock); h.rock = rock;
        }
        h.g.position.set(ev.x, 0, ev.z);
        scene.add(h.g);
      } else if (mode !== 'menu') {
        const dirs = ['este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste', 'norte', 'noreste'];
        const i = (Math.round(Math.atan2(ev.dz, ev.dx) / (Math.PI / 4)) + 8) % 8;
        banner('¡Viento!', 'go', 'Sopla hacia el ' + dirs[i], 1.4);
      }
      hzMeshes.set(ev.id, h);
    }
    if (h.disc) h.disc.material.opacity = 0.3 + Math.abs(Math.sin(t * 8)) * 0.3;
    if (h.rock) { h.rock.position.y = 0.6 + ev.w * 9; h.rock.rotation.x += dt * 4; h.rock.visible = ev.w > 0; }
    const nowActive = ev.w <= 0;
    if (nowActive && !h.active) {
      h.active = true;
      if (ev.k === 'spout') {
        for (let i = 0; i < 4; i++) burst(ev.x, 0.2 + i * 0.6, ev.z, i % 2 ? '#bfe8ff' : '#2fb6d8', 10, 1.5, 9 + i * 2, 0.2, 0.9, 14);
        sfx('splash');
      } else if (ev.k === 'meteor') {
        burst(ev.x, 0.4, ev.z, '#ff7a2a', 16, 6, 5, 0.18, 0.7);
        burst(ev.x, 0.4, ev.z, '#3a2420', 10, 4, 4, 0.2, 0.8);
        ring(ev.x, 0.2, ev.z, ev.r * 1.3, '#ff9a3a');
        sfx('roca');
      } else if (ev.k === 'wind') sfx('throw');
    }
    if (ev.k === 'wind' && nowActive && Math.random() < 0.7) {
      const x = camTarget.x - ev.dx * 14 + (Math.random() - 0.5) * 26, z = camTarget.z - ev.dz * 14 + (Math.random() - 0.5) * 18;
      windStreak(x, 0.5 + Math.random() * 2.5, z, ev.dx, ev.dz);
    }
  }
  for (const [id, h] of hzMeshes) if (!seen.has(id)) { scene.remove(h.g); hzMeshes.delete(id); }
}
function windStreak(x, y, z, dx, dz) {
  if (!pMat.has('#ffffff')) pMat.set('#ffffff', new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  const m = new THREE.Mesh(PGEO, pMat.get('#ffffff'));
  m.position.set(x, y, z);
  scene.add(m);
  parts.push({ m, vx: dx * 22, vy: 0, vz: dz * 22, life: 1.2, max: 1.2, size: 0.09, grav: 0 });
}

// ---------- cámara ----------
const camTarget = new THREE.Vector3(0, 0, 0);
const camBase = new THREE.Vector3(0, 16, 16);
function updateCamera(dt) {
  // En el menú sigue a tus criaturas; en partida encuadra a todos (los tuyos pesan el doble).
  const mine = localEnts().filter(e => !e.bot && !e.out && !e.spec);
  let focus = mode === 'menu' ? mine : allEnts().filter(e => !e.out && !e.spec && Math.abs(e.x) < 30 && Math.abs(e.z) < 30);
  if (!focus.length) focus = allEnts().filter(e => !e.out && !e.spec);
  let cx = 0, cz = 0, wsum = 0;
  for (const e of focus) { const w = e.local && !e.bot ? 2 : 1; cx += e.x * w; cz += e.z * w; wsum += w; }
  if (wsum) { cx /= wsum; cz /= wsum; }
  let spread = 0;
  for (const e of focus) spread = Math.max(spread, Math.hypot(e.x - cx, (e.z - cz) * 1.3));
  let dist = Math.max(17, Math.min(38, 13 + spread * 1.5));
  if (mode === 'menu') {
    dist = 12;
    if (innerWidth > 760) cx -= 3.2; else cz += 2.2;
  } else if (G.M && G.M.ph === 'lobby' && innerWidth > 760) cx += 3;
  else { cx *= 0.8; cz *= 0.8; }
  const k = Math.min(1, dt * 3);
  camTarget.x += (cx - camTarget.x) * k; camTarget.z += (cz - camTarget.z) * k;
  const want = new THREE.Vector3(camTarget.x, dist * 0.78, camTarget.z + dist * 0.74);
  camBase.lerp(want, Math.min(1, dt * 2.5));
  shake *= Math.exp(-dt * 14);
  if (shake < 0.005) shake = 0;
  camera.position.copy(camBase);
  camera.position.x += (Math.random() - 0.5) * shake;
  camera.position.y += (Math.random() - 0.5) * shake;
  camera.position.z += (Math.random() - 0.5) * shake * 0.5;
  camera.lookAt(camTarget.x + (Math.random() - 0.5) * shake * 0.3, 0.4, camTarget.z);
  sun.position.set(camTarget.x + 10, 26, camTarget.z + 12);
  sun.target.position.set(camTarget.x, 0, camTarget.z);
}

// ---------- HUD ----------
let hudT = 0, lastCount = null, lobbySig = '';
function hint() {
  const s = slots[0];
  if (!s) return '';
  if (s.ctrl === 'kbA') return 'WASD moverse · J o clic: golpe · K o clic dcho. (mantener): agarrar · L: especial · Espacio: saltar · Esc: pausa';
  if (s.ctrl === 'kbB') return 'Flechas moverse · , golpe · . agarrar · - especial · Mayús dcha.: saltar';
  if (s.ctrl.startsWith('pad')) return 'Mando: X golpe · B agarrar · Y especial · A saltar';
  return '';
}
function updateHUD(dt) {
  const M = G.M;
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) { $('banner').className = ''; $('sub').classList.remove('show'); } }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show'); }
  // cuenta atrás
  if (M && M.ph === 'count' && mode !== 'menu') {
    const n = Math.max(1, Math.ceil(M.t));
    if (n !== lastCount) { lastCount = n; banner(String(n), 'go', arena().name, 1.2); sfx('beep'); }
  } else lastCount = null;

  hudT -= dt;
  if (hudT > 0 || mode === 'menu') return;
  hudT = 0.2;
  const ph = M ? M.ph : 'lobby';
  $('roundLbl').textContent = !M ? 'Buscando al anfitrión…' : ph === 'lobby' ? 'Calentamiento' : ph === 'play' && M.t > RULES.suddenDeathAt ? 'Muerte súbita: la arena se encoge' : ph === 'play' ? `Partida ${M.n || 1} · al mejor de ${M.bo || 3}` : ph === 'count' ? '¡Preparados!' : 'Fin de la partida';
  const tm = $('timer');
  if (M && ph === 'play') { const s = Math.floor(M.t); tm.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); tm.classList.toggle('sd', M.t > RULES.suddenDeathAt); }
  else tm.textContent = '';

  // clasificación
  const ids = M && ph !== 'lobby' && M.r.length ? M.r : allEnts().map(e => e.id);
  $('roster').innerHTML = ids.map(id => {
    const e = G.ents.get(id);
    if (!e) return '';
    const w = M && M.w ? (M.w[id] | 0) : 0;
    const need = winsNeeded(M);
    const pips = ph === 'lobby' ? '' : '★'.repeat(Math.min(w, need)) + '☆'.repeat(Math.max(0, need - w));
    return `<div class="rrow ${e.out ? 'out' : ''} ${e.local && !e.bot ? 'me' : ''}"><span class="dot" style="background:${colOf(e)}"></span><span class="nm">${esc(e.name)}</span><span class="pips">${pips}</span></div>`;
  }).join('');

  // medidores de aguante de los jugadores locales
  $('meters').innerHTML = localEnts().filter(e => !e.bot).map(e => {
    const cr = CREATURES[e.cr];
    const spc = Math.floor(Math.max(0, Math.min(100, e.charge || 0)));
    const state = e.out ? (e.spec ? 'espectador' : 'fuera') : e.caught > 0 ? '¡atrapado!' : e.dizzy > 0 ? '¡machaca botones!' : e.swim ? '¡nada y salta!' : cr.name;
    return `<div class="meter ${e.dizzy > 0 ? 'dz' : ''}" style="border-color:${colOf(e)}"><div class="mt"><span>${esc(e.name)}</span><span>${esc(state)}</span></div>
      <div class="bar"><s class="${e.st < 35 ? 'low' : ''}" style="width:${Math.max(0, Math.min(100, e.st))}%"></s></div><div class="spRow ${spc >= 100 ? 'full' : ''}"><span>${spc >= 100 ? '¡Especial listo!' : 'Especial'}</span><div class="sp"><s style="width:${spc}%"></s></div></div></div>`;
  }).join('');
  $('hint').textContent = hint();
  $('hint').classList.toggle('hidden', !hint() || isTouch);
  renderLobby(false);
}

function renderLobby(force) {
  const M = G.M;
  const show = mode !== 'menu' && (!M || M.ph === 'lobby');
  $('lobby').classList.toggle('hidden', !show);
  if (!show) return;
  const list = allEnts();
  const sig = JSON.stringify([G.isHost, M && M.a, M && M.hz, M && M.df, M && M.bo, list.map(e => [e.id, e.name, e.cr, e.bot]), net.code, !!M]);
  if (!force && sig === lobbySig) return;
  lobbySig = sig;
  $('lobbyTitle').textContent = mode === 'online' ? 'Código de sala' : 'Partida local';
  $('lobbyCode').textContent = mode === 'online' ? net.code : '';
  $('lobbyCode').classList.toggle('hidden', mode !== 'online');
  $('lobbyNote').textContent = mode === 'online'
    ? (G.isHost ? (net.mode === 'online' ? 'Comparte el código. Tus amigos tienen que poder abrir este juego en claude.ai.' : 'Comparte el código: tus amigos lo escriben en «Unirse». No cierres esta pestaña o se cierra la sala.') : (M ? 'Estás dentro. Calienta mientras el anfitrión empieza.' : 'Buscando al anfitrión de la sala…'))
    : 'Todos en esta pantalla. Añade bots si sois pocos.';
  $('lobbyList').innerHTML = list.map(e => `<div><span class="dot" style="display:inline-block;width:14px;height:14px;border-radius:50%;border:2px solid var(--ink);background:${colOf(e)}"></span>${esc(e.name)} <i>${esc(CREATURES[e.cr].name)}</i>${e.bot ? ' <i>bot</i>' : ''}${e.local && !e.bot ? ' <i>tú</i>' : ''}</div>`).join('');
  $('hostCtl').classList.toggle('hidden', !G.isHost || !M);
  $('lobbyWait').classList.toggle('hidden', G.isHost);
  $('lobbyWait').textContent = M ? `Calentad mientras el anfitrión empieza. Al mejor de ${M.bo || 3} · Peligros: ${M.hz ? 'sí' : 'no'} · Bots: ${DIFFICULTY[M.df | 0].name.toLowerCase()}.` : 'Calentad mientras el anfitrión empieza…';
  for (const b of $('boSel').children) b.classList.toggle('on', !!M && +b.dataset.bo === (M.bo || 3));
  $('btnHz').textContent = M && M.hz ? 'Activados' : 'Desactivados';
  $('btnHz').classList.toggle('lake', !!(M && M.hz));
  for (const b of $('diffSel').children) b.classList.toggle('on', !!M && +b.dataset.df === (M.df | 0));
  for (const b of $('mapSel').children) b.classList.toggle('on', M && +b.dataset.map === M.a);
  $('btnAddBot').disabled = list.length >= 8;
  $('btnRemBot').disabled = !M || !(M.bt > 0);
}

// ---------- bucle ----------
let last = performance.now(), pausePadPrev = false;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const rawDt = Math.min(0.25, Math.max(0.001, (nowMs - last) / 1000));
  const dt = Math.min(0.05, rawDt);
  last = nowMs;
  const t = nowMs / 1000;

  // mandos que se unen pulsando un botón
  if (!G.M || G.M.ph === 'lobby') {
    for (const i of connectedPads()) {
      if (!slots.some(s => s.ctrl === 'pad' + i) && anyPadButton(i) && slots.length < 4) {
        if (addSlot('pad' + i)) toast('Mando ' + (i + 1) + ' se ha unido como jugador ' + slots.length + '.');
      }
    }
  }
  let padPause = false;
  for (const s of slots) if (s.ctrl.startsWith('pad') && readControl(s.ctrl).pause) padPause = true;
  if (padPause && !pausePadPrev && mode !== 'menu') setPause(!paused);
  pausePadPrev = padPause;

  if (net.sub) ingest(net.sub.peers(), dt);
  const typing = document.activeElement && document.activeElement.tagName === 'INPUT';
  if (!(paused && !G.online)) {
    const inputs = new Map();
    for (const e of localEnts()) {
      if (e.bot || !e.ctrl) continue;
      inputs.set(e.id, typing || paused ? { mx: 0, mz: 0 } : readControl(e.ctrl));
    }
    // pasos fijos cortos: la física aguanta aunque el navegador vaya a pocos FPS
    let scale = 1;
    if (hitstop > 0) { hitstop -= rawDt; scale = 0; }
    else if (slowmo > 0) { slowmo -= rawDt; scale = 0.35; }
    let rem = rawDt * scale;
    while (rem > 1e-4) { const h = Math.min(1 / 45, rem); tick(h, inputs); rem -= h; }
  }
  if (net.sub && t - net.pubT > 0.05) { net.pubT = t; net.sub.presence(serialize()).catch(() => {}); }
  if (net.room && t - net.lobbyT > 2) { net.lobbyT = t; advertise(); }

  ensureArena();
  refreshColors();
  transitions();
  processFx();
  arenaObj.update(t, G.scale);
  syncEnts(dt, t);
  syncHazards(dt, t);
  stepEffects(dt);
  updateCamera(dt);
  updateHUD(dt);
  renderer.render(scene, camera);
  endFrame();
}

// ---------- arranque ----------
initInput(canvas, () => document.activeElement && document.activeElement.tagName === 'INPUT');
addEventListener('pointerdown', () => unlockAudio(), { once: true });
addEventListener('keydown', () => unlockAudio(), { once: true });
if (location.hostname === 'localhost') { window.__G = G; window.__fx = () => ({ stars: starFx.length, shake, hitstop, slowmo, flash: [...meshes.values()].filter(P => P.flash > 0).length, squash: [...meshes.values()].filter(P => P.sq > 0.02).length }); } // solo para depurar en local
G.M = newMatch(0);
G.M.hz = false;
syncSlotEnts();
for (const e of localEnts()) respawn(e);
renderSlots();
ensureArena();
$('load').classList.add('hidden');
$('menu').classList.remove('hidden');
requestAnimationFrame(t => { last = t; frame(t); });
initNet();
