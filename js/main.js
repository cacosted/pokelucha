/* global THREE */
import { CREATURES, ARENAS, TYPES, SLOT_COLORS, RULES, DIFFICULTY, ITEMS, statPips, xzScale, groundAt } from './data.js';
import { G, arena, newMatch, makeEnt, localEnts, allEnts, respawn, setBots, canStart, startMatch, onPhase, tick, serialize, ingest, hazardEvents, winsNeeded, holdKind, fogNow, cartX, CART_SPAN } from './game.js';
import { buildCreature, buildItem, buildArena, buildCrown, buildPodium } from './models.js';
import { initInput, readControl, endFrame, touch, connectedPads, anyPadButton, CONTROL_LABELS } from './input.js';
import { connectRoom, randomCode, roomNameFor } from './net.js';
import { sfx, unlockAudio, audio } from './audio.js';
import { look, setLook, spriteFrame, makePost } from './pixel.js';
import * as V from './vfx.js';
import { plush, setPlush, plushFrame } from './plush.js';
import { STYLE } from './estilo.js';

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
// en el móvil, menos resolución y sombras más pequeñas: va más fluido y no se queda sin memoria
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, isTouch ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
camera.position.set(0, 16, 16);
const hemi = new THREE.HemisphereLight('#ffffff', '#4f6b52', 0.75);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3df', 1.05);
sun.position.set(10, 26, 12); sun.castShadow = true;
sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
scene.add(sun, sun.target);
const post = makePost(renderer);
V.init(scene, camera, renderer);
// En pantallas en vertical (móvil) se abre un poco el ángulo de la cámara para que quepa el estadio.
const baseFov = () => (look.pixel ? 30 : 45) + (innerWidth < innerHeight ? 12 : 0);
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  post.setSize(innerWidth, innerHeight, renderer.getPixelRatio());
  camera.aspect = innerWidth / innerHeight; camera.fov = baseFov(); camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
// si el móvil se queda sin memoria gráfica, avisamos en vez de dejar la pantalla vacía
canvas.addEventListener('webglcontextlost', ev => { ev.preventDefault(); $('glLost').classList.remove('hidden'); });
canvas.addEventListener('webglcontextrestored', () => location.reload());

// ---------- pantalla completa (móvil) ----------
const docEl = document.documentElement;
const canFull = !!(docEl.requestFullscreen || docEl.webkitRequestFullscreen);
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const standalone = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
async function enterFull() {
  try {
    if (docEl.requestFullscreen) await docEl.requestFullscreen({ navigationUI: 'hide' });
    else docEl.webkitRequestFullscreen();
  } catch (e) { return false; }
  try { await screen.orientation.lock('landscape'); } catch (e) { /* no todos los móviles dejan girarla */ }
  return true;
}
function exitFull() {
  try { if (document.exitFullscreen) document.exitFullscreen(); else if (document.webkitExitFullscreen) document.webkitExitFullscreen(); } catch (e) { /* */ }
}
// al empezar a jugar en un móvil, pantalla completa y en horizontal (necesita el toque del jugador)
function autoFull() { if (isTouch && canFull && !isFull() && !standalone) enterFull(); }
$('btnFull').onclick = async () => {
  unlockAudio();
  if (isFull()) { exitFull(); return; }
  if (!canFull || !(await enterFull())) {
    toast(isIOS ? 'En iPhone: toca Compartir → «Añadir a pantalla de inicio» y abre Pokelucha desde ahí para jugar a pantalla completa.'
      : 'Este navegador no deja poner pantalla completa aquí. Abre el juego directamente en el navegador del móvil.');
  }
};
function syncFullBtn() {
  const b = $('btnFull');
  b.classList.toggle('hidden', standalone || (!isTouch && !canFull));
  b.textContent = isFull() ? '✕' : '⛶';
  b.setAttribute('aria-label', isFull() ? 'Salir de pantalla completa' : 'Pantalla completa');
}
document.addEventListener('fullscreenchange', syncFullBtn); document.addEventListener('webkitfullscreenchange', syncFullBtn);
syncFullBtn();
let rotClosed = false, rotShownAt = 0;
$('btnRotX').onclick = () => { rotClosed = true; $('rotHint').classList.remove('on'); };

// Demos de estilo: en la demo 2.5D el botón (o la tecla P) cambia entre 2.5D y 3D;
// en la de peluches, entre peluche y el estilo original. En el juego normal no hay botón.
function applyLook() {
  camera.fov = baseFov(); camera.updateProjectionMatrix();
  sun.shadow.bias = look.pixel ? -0.0006 : 0; sun.shadow.normalBias = look.pixel ? 0.04 : 0;
  const b = $('btnLook');
  if (b) { b.textContent = look.pixel ? 'Estilo: 2.5D' : 'Estilo: 3D'; b.setAttribute('aria-pressed', look.pixel); }
}
function applyPlushLook() {
  const b = $('btnPlush');
  if (b) { b.textContent = plush.on ? 'Peluche: sí' : 'Peluche: no'; b.setAttribute('aria-pressed', plush.on); }
}
function toggleLook() {
  if (STYLE === 'pixel') { setLook(!look.pixel); applyLook(); }
  else if (STYLE === 'peluche') { setPlush(!plush.on); applyPlushLook(); }
}
for (const id of ['btnLook', 'btnPlush']) if ($(id)) $(id).addEventListener('click', () => { toggleLook(); $(id).blur(); });
addEventListener('keydown', ev => { if (ev.code === 'KeyP' && !(ev.target instanceof HTMLInputElement)) toggleLook(); });
applyLook(); applyPlushLook();

let arenaObj = null, arenaId = null, fogFx = null;
function ensureArena() {
  const a = arena();
  if (arenaId === a.id + look.pixel) return;
  if (arenaObj) { scene.remove(arenaObj.env, arenaObj.field); }
  arenaObj = buildArena(a); arenaId = a.id + look.pixel;
  scene.add(arenaObj.env, arenaObj.field);
  scene.background = new THREE.Color(a.sky);
  scene.fog = new THREE.Fog(a.fog, 45, 150);
  const lava = a.hazard === 'lava', mine = a.id === 'mina', toxic = !!a.toxic;
  hemi.intensity = lava ? 0.55 : mine ? 0.6 : 0.75;
  hemi.color.set(lava ? '#ffb7a0' : mine ? '#c9c2ff' : toxic ? '#eaffdf' : '#ffffff');
  sun.color.set(lava ? '#ffc6a0' : mine ? '#ffdca8' : '#fff3df');
  sun.intensity = mine ? 0.9 : 1.05;
  if (mine) scene.fog = new THREE.Fog(a.fog, 30, 95);
  if (fogFx) { scene.remove(fogFx.g); fogFx = null; }
}

// ---------- estado de la app ----------
let mode = 'menu';           // menu | local | online
let paused = false;
const net = { room: null, kind: 'none', sub: null, code: null, pubT: 0, lobbyT: 0 };
let slots = loadSlots();
try {
  const p = JSON.parse(localStorage.getItem('pokelucha-prefs') || 'null');
  if (p) G.prefs = { hz: p.hz !== false, df: Math.max(0, Math.min(2, p.df | 0)), bo: RULES.bestOf.includes(p.bo | 0) ? p.bo | 0 : 3, rep: !!p.rep };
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
  mode = 'menu'; paused = false; $('pause').classList.add('hidden'); G.ready = false; koT = 0;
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

$('btnLocal').onclick = () => { autoFull(); startLocal(); };
$('btnCreate').onclick = () => { autoFull(); joinRoom(randomCode(), true); };
$('btnJoin').onclick = () => { autoFull(); joinRoom($('code').value, false); };
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom($('code').value, false); });
$('rooms').addEventListener('click', e => { const b = e.target.closest('[data-room]'); if (b) { autoFull(); joinRoom(b.dataset.room, false); } });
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
// La sala se puede plegar para ver el estadio (en el móvil empieza plegada)
let lobbyMin = isTouch;
$('btnLobbyMin').onclick = () => { lobbyMin = !lobbyMin; renderLobby(true); };
$('btnQuick').onclick = () => { if (G.isHost) $('btnStart').click(); else $('btnReady').click(); };
$('btnReady').onclick = () => { G.ready = !G.ready; if (G.ready) sfx('ready'); renderLobby(true); };
$('btnSpec').onclick = () => nextSpec();
$('repSel').addEventListener('click', e => {
  const b = e.target.closest('[data-rep]');
  if (!b || !G.isHost || !G.M || G.M.ph !== 'lobby') return;
  G.M.rep = b.dataset.rep === '1'; G.prefs.rep = G.M.rep; savePrefs(); renderLobby(true);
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
// partículas: ahora las dibuja vfx.js (con brillo y sin una malla por partícula)
const burst = V.burst;
const rings = [];
function ring(x, y, z, r, color) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
  m.rotation.x = Math.PI / 2; m.position.set(x, y, z); scene.add(m);
  rings.push({ m, r, life: 0.45, max: 0.45 });
}
const popEls = [];
function popup(x, y, z, text, cls) {
  const d = document.createElement('div'); d.className = 'pop ' + (cls || ''); d.textContent = text;
  $('pops').appendChild(d);
  popEls.push({ d, x, y, z, life: 1.1 });
}
const HIT_COLORS = { punch: '#ffffff', kick: '#ffe56a', throw: '#ffffff', fuego: '#ff8a2a', agua: '#5cc0ff', planta: '#5bd06d', electrico: '#ffe14a', roca: '#c9a36b', orb: '#7ff3e8', capture: '#2fd6c9', hueso: '#f3ead8', caja: '#e0a66a', placaje: '#ffd27a', raqueta: '#7ddf6a', semilla: '#d9a441', dunk: '#bfe8ff' };
// polvo al correr, saltar y caer
function dust(x, y, z, n) {
  const c = arena().id === 'mina' ? '#b7a9c4' : arena().hazard === 'lava' ? '#8a6a6a' : '#f1e9da';
  for (let i = 0; i < n; i++) burst(x + (Math.random() - 0.5) * 0.6, y + 0.08, z + (Math.random() - 0.5) * 0.6, c, 1, 1.8, 0.8, 0.14 + Math.random() * 0.08, 0.5, 1.5);
}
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
const HEAVY = new Set(['kick', 'throw', 'fuego', 'roca', 'orb', 'capture', 'hueso', 'caja', 'placaje', 'raqueta']);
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
function impact(f) {
  const c = HIT_COLORS[f.kind] || '#ffffff';
  const heavy = HEAVY.has(f.kind) || f.d >= 15;
  const n = Math.hypot(f.kx || 0, f.kz || 0) || 1, dx = (f.kx || 0) / n, dz = (f.kz || 0) / n;
  V.hit(f.x, f.y, f.z, dx, dz, c, heavy);
  starFlash(f.x - dx * 0.3, f.y + 0.1, f.z - dz * 0.3, heavy ? 1.9 : 1.25, f.kind);
  if (heavy) ring(f.x, f.y - 0.5, f.z, 2.4, '#ffffff');
  // efectos propios de cada especial al alcanzar a alguien
  if (f.kind === 'agua') V.splash(f.x, f.y, f.z, 0.8);
  else if (f.kind === 'fuego') V.fireBurst(f.x, f.y, f.z, 0.8);
  else if (f.kind === 'electrico') V.skyBolt(f.x, f.y - 0.2, f.z);
  else if (f.kind === 'roca') V.burst(f.x, f.y - 0.6, f.z, '#a88457', 6, 4, 5, 0.12, 0.6);
  else if (f.kind === 'planta') {
    const at = id => () => { const e = G.ents.get(id); return e && !e.out ? [e.x, e.y + 0.9, e.z] : null; };
    V.vine(at(f.a), at(f.id));
    V.leafSwirl(f.x, f.y - 0.8, f.z);
  }
  const P = meshes.get(f.id);
  if (P) { P.flash = 0.16; P.sq = heavy ? 1 : 0.7; P.sqT = 0; }
  const tgt = G.ents.get(f.id), att = G.ents.get(f.a);
  const mine = !!((tgt && tgt.local && !tgt.bot) || (att && att.local && !att.bot));
  shake = Math.max(shake, (heavy ? 0.6 : 0.3) * (mine ? 1 : 0.45));
  if (mine && f.kind !== 'capture') hitstop = Math.max(hitstop, heavy ? 0.09 : 0.055);
  if (f.kind === 'caja') { burst(f.x, f.y, f.z, '#b9824a', 16, 5, 4, 0.16, 0.7); sfx('crack'); }
  if (f.kind === 'dunk') { burst(f.x, -1.0, f.z, '#bfe8ff', 10, 2, 3, 0.14, 0.5); sfx('dunk'); }
  if (f.kind === 'placaje') popup(f.x, f.y + 1.6, f.z, '¡Placaje!', 'good');
  if (f.d > 0 && (f.kind === 'kick' || f.kind === 'fuego' || f.kind === 'roca' || f.kind === 'hueso' || f.kind === 'caja')) popup(f.x, f.y + 1.3, f.z, ['¡PUM!', '¡ZAS!', '¡PAF!'][Math.floor(Math.random() * 3)], 'hit');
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
    else if (f.k === 'poof') {
      if (f.it === 'caja') { burst(f.x, f.y, f.z, '#b9824a', 16, 5, 4, 0.16, 0.7); burst(f.x, f.y, f.z, '#7a5230', 8, 4, 3, 0.12, 0.6); sfx('crack'); }
      else if (f.it === 'hueso') burst(f.x, f.y, f.z, '#f3ead8', 10, 3, 2, 0.1, 0.5);
      else if (f.it === 'piedra') burst(f.x, f.y, f.z, '#ffe14a', 12, 4, 3, 0.1, 0.5);
      else burst(f.x, f.y, f.z, '#7ff3e8', 10, 3, 2, 0.1, 0.5);
    }
    else if (f.k === 'dust') dust(f.x, f.y, f.z, f.n || 6);
    else if (f.k === 'eat') { const e = G.ents.get(f.id); if (e) { burst(e.x, e.y + 1.2, e.z, f.it === 'pocion' ? '#c88aff' : '#7dff8e', 14, 2, 3, 0.12, 0.7, -2); ring(e.x, e.y + 0.3, e.z, 1.4, f.it === 'pocion' ? '#c88aff' : '#7dff8e'); } }
    else if (f.k === 'emote') { const e = G.ents.get(f.id); if (e && !e.out) { popup(e.x, e.y + 2.8, e.z, CREATURES[e.cr].cry, 'cry'); sfx('cry'); } }
    else if (f.k === 'card') { if (mode !== 'menu') { showCard(); bannerT = 0; $('banner').className = ''; $('sub').classList.remove('show'); } }
    else if (f.k === 'podium') { if (mode !== 'menu') startPodium(); }
    else if (f.k === 'splash') { burst(f.x, -1.0, f.z, '#bfe8ff', 14, 3, 5, 0.16, 0.6); burst(f.x, -1.0, f.z, '#ffffff', 6, 2, 3, 0.12, 0.5); }
    else if (f.k === 'banner') { if (mode !== 'menu') { banner(f.text, f.cls, f.sub); if (f.cls === 'win') { slowmo = 1.1; shake = Math.max(shake, 0.5); } } }
    else if (f.k === 'toast') toast(f.text);
    else if (f.k === 'arena') { ensureArena(); if (G.M && G.M.ph === 'lobby') for (const e of localEnts()) respawn(e); }
    else if (f.k === 'special') {
      const e = G.ents.get(f.id);
      if (!e) continue;
      const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
      if (f.ty === 'agua') V.waterJet(e.x + fx * 0.5, e.y + 0.8, e.z + fz * 0.5, fx, fz);
      else if (f.ty === 'fantasma') V.ghostPoof(e.x, e.y, e.z);
      else if (f.ty === 'fuego') { V.fireBurst(e.x, e.y + 0.7, e.z, 0.6); V.afterimage(meshes.get(e.id) && meshes.get(e.id).root, '#ff8a2a', 0.6, 0.3, true); }
      else if (f.ty === 'planta') V.leafSwirl(e.x, e.y + 0.2, e.z, 12, 0.9);
      else if (f.ty === 'roca') V.rockRise(e.x, e.y, e.z);
      else if (f.ty === 'electrico') {
        const tg = [];
        for (const o of G.ents.values()) if (o !== e && !o.out && !o.spec && Math.hypot(o.x - e.x, o.z - e.z) < 3 && Math.abs(o.y - e.y) < 2) tg.push([o.x, o.y, o.z]);
        V.zap(e.x, e.y, e.z, tg);
        ring(e.x, e.y + 0.6, e.z, 3, '#ffe14a');
      }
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
      const hz = a.hazard, fogKO = !!a.toxic && e.y > -1;
      if (fogKO) { burst(e.x, e.y + 0.8, e.z, '#9be05a', 20, 3, 3, 0.18, 0.9, -1); sfx('ko'); }
      else if (hz === 'vacio') sfx('fall');
      else {
        burst(e.x, -1.1, e.z, hz === 'lava' ? '#ff7a2a' : hz === 'veneno' ? '#b46ae0' : '#bfe8ff', 18, 4, 7, 0.18, 0.8);
        if (hz === 'lava') V.fireBurst(e.x, -0.8, e.z, 1); else if (hz !== 'veneno') V.splash(e.x, -0.9, e.z, 1);
        sfx(hz === 'lava' ? 'lava' : 'splash');
      }
      if (mode !== 'menu') shake = Math.max(shake, e.local && !e.bot ? 0.8 : 0.45);
      if (mode !== 'menu') {
        const att = e.lastHitBy && performance.now() / 1000 - e.lastHitT < 5 ? G.ents.get(e.lastHitBy) : null;
        const where = hz === 'lava' ? 'a la lava' : hz === 'vacio' ? 'al vacío' : hz === 'veneno' ? 'al pantano' : 'al agua';
        if (fogKO) feed(`${e.name} se desmayó en la niebla`);
        else feed(att && att !== e ? `${att.name} mandó a ${e.name} ${where}` : `${e.name} se cayó ${where}`);
        // eliminado: la pantalla se queda en blanco y negro un momento (online, y luego pasas a espectador)
        if (e.local && !e.bot && G.M && G.M.ph === 'play') {
          const allOut = localEnts().filter(o => !o.bot).every(o => o.out || o.spec);
          koT = mode === 'online' && allOut ? 2.2 : 0.7;
          if (mode === 'online' && allOut) { banner('¡Fuera!', 'win', 'Ahora miras la partida', 1.8); sfx('ko'); }
        }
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

// ---------- podio final ----------
const podium = { on: false, ids: [], g: null, t: 0 };
const POD_BASE = new THREE.Vector3(0, 12, 0);
const POD_SPOTS = [[0, 1.2], [-1.9, 0.8], [1.9, 0.5]];
const CONFETTI = ['#ff5d4d', '#2f8cff', '#ffc83a', '#2fbf5a', '#b05cff', '#ffffff'];
function startPodium() {
  const M = G.M; if (!M) return;
  const ids = Object.keys(M.w || {}).filter(id => G.ents.has(id)).sort((a, b) => (M.w[b] | 0) - (M.w[a] | 0));
  if (M.win && G.ents.has(M.win)) { const i = ids.indexOf(M.win); if (i >= 0) ids.splice(i, 1); ids.unshift(M.win); }
  podium.ids = ids.slice(0, 3);
  if (!podium.ids.length) return;
  if (!podium.g) { podium.g = buildPodium(); podium.g.position.copy(POD_BASE); }
  scene.add(podium.g); podium.on = true; podium.t = 0;
  // foto de la partida para la pantalla de resultados (en la sala se borran las victorias)
  const all = (M.r && M.r.length ? M.r : allEnts().map(e => e.id)).filter(id => G.ents.has(id));
  podium.snap = { ids: all, w: Object.assign({}, M.w), winName: M.winName, names: {}, crs: {}, cols: {} };
  for (const id of all) { const e = G.ents.get(id); podium.snap.names[id] = e.name; podium.snap.crs[id] = e.cr; podium.snap.cols[id] = colOf(e); }
  sfx('confetti');
}
function endPodium() { if (!podium.on) return; podium.on = false; scene.remove(podium.g); showResults(); }
function posePodium(P, e, i, dt, t) {
  const [x, h] = POD_SPOTS[i];
  const hop = i === 0 ? Math.abs(Math.sin(t * 5)) * 0.35 : 0;
  P.root.position.set(POD_BASE.x + x, POD_BASE.y + h + hop, POD_BASE.z);
  P.root.rotation.y = i === 0 ? Math.sin(t * 2) * 0.25 : 0;
  P.tilt.rotation.set(0, 0, 0); P.tilt.scale.setScalar(1); P.tilt.position.y = 0;
  P.body.position.y = 0;
  P.orb.visible = false; P.stars.visible = false;
  if (P.held) P.held.visible = false;
  if (P.weap) P.weap.visible = false;
  P.hands.forEach((hd, k) => { const s = k ? 1 : -1; hd.position.set(s * (i === 0 ? 0.5 : 0.56), i === 0 ? 1.7 + Math.sin(t * 10 + k * 2) * 0.12 : 0.72, i === 0 ? 0.1 : 0.12); });
  if (i === 0 && !P.crown) { P.crown = buildCrown(); P.crown.position.y = 2.0; P.crown.rotation.z = 0.12; P.root.add(P.crown); }
  if (P.crown) P.crown.visible = i === 0;
}
function stepPodium(dt) {
  if (podium.on && (!G.M || G.M.ph !== 'final' || mode === 'menu')) endPodium();
  if (!podium.on) return;
  podium.t += dt;
  if (Math.random() < dt * 16) {
    const c = CONFETTI[Math.floor(Math.random() * CONFETTI.length)];
    burst(POD_BASE.x + (Math.random() - 0.5) * 8, POD_BASE.y + 5 + Math.random() * 2, POD_BASE.z + (Math.random() - 0.5) * 3, c, 2, 1.2, 0.3, 0.07, 2.2, 1.6);
  }
}

// ---------- tarjeta del próximo estadio ----------
function showCard() {
  const a = arena(), M = G.M;
  $('card').querySelector('.tagc').textContent = 'Partida ' + ((M && M.n) || 1) + ' · Próximo estadio';
  $('cardName').textContent = a.name;
  $('cardDesc').textContent = a.desc;
  $('cardTip').textContent = a.tip ? 'Consejo: ' + a.tip : '';
}

// ---------- eliminado y espectador ----------
let koT = 0, specId = null, specPrev = false;
function spectating() {
  const mine = localEnts().filter(e => !e.bot);
  return mode === 'online' && !!G.M && G.M.ph !== 'lobby' && mine.length > 0 && mine.every(e => e.out || e.spec);
}
function nextSpec() {
  const c = allEnts().filter(e => !e.out && !e.spec);
  if (!c.length) { specId = null; return; }
  const i = c.findIndex(e => e.id === specId);
  specId = c[(i + 1) % c.length].id;
}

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

// efectos que duran mientras el especial está activo, estelas al esprintar y el golpe del Terremoto
function specialFx(P, e, ty, tc, sp, dt) {
  P.aiT = (P.aiT || 0) - dt;
  const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), rate = Math.min(1, dt * 60);
  if (e.spT > 0 && ty === 'fuego') {
    V.fireTrail(e.x, e.y, e.z, fx, fz, rate);
    if (P.aiT <= 0) { P.aiT = 0.045; V.afterimage(P.root, '#ff7a2a', 0.5, 0.22, true); }
  } else if (e.phase > 0) {
    if (Math.random() < rate * 0.8) V.wisp(e.x, e.y, e.z);
    if (P.aiT <= 0) { P.aiT = 0.08; V.afterimage(P.root, '#9b7bff', 0.35, 0.35, true); }
  } else if (e.sprinting && e.onGround && sp > 5) {
    if (P.aiT <= 0) { P.aiT = isTouch ? 0.14 : 0.09; V.afterimage(P.root, tc, 0.28, 0.22); }
  }
  // Terremoto: estela de rocas al caer y golpe contra el suelo (también para criaturas remotas)
  if (e.slam && !e.onGround && e.vy < 0 && Math.random() < rate) V.P({ x: e.x + (Math.random() - 0.5) * 0.6, y: e.y + 0.3, z: e.z + (Math.random() - 0.5) * 0.6, vy: 2, g: 4, life: 0.4, s0: 0.3, s1: 0.2, c0: '#b08a5c', c1: '#6a4e30', sh: V.SH.rock, spin: 6 });
  if (P.slam && !e.slam && e.onGround && !e.out && !e.swim) {
    V.quake(e.x, e.y, e.z, 3.4);
    ring(e.x, e.y + 0.15, e.z, 3.4, '#c9a36b');
    if (Math.hypot(e.x - camTarget.x, e.z - camTarget.z) < 14) shake = Math.max(shake, e.local && !e.bot ? 0.5 : 0.3);
  }
  P.slam = !!e.slam;
}

function syncEnts(dt, t) {
  for (const e of G.ents.values()) {
    let P = meshes.get(e.id);
    if (P && (P.cr !== e.cr || P.va !== e.va || P.px !== look.pixel)) { scene.remove(P.root); P = null; }
    if (!P) { P = buildCreature(e.cr, e.va); P.walk = 0; ownMaterials(P); meshes.set(e.id, P); scene.add(P.root); }
    const pod = podium.on ? podium.ids.indexOf(e.id) : -2;
    const hidden = pod === -1 || (pod < 0 && (e.out || e.spec));
    P.root.visible = !hidden && !(e.phase > 0 && Math.floor(t * 14) % 2 === 0);
    if (P.crown) P.crown.visible = pod === 0;
    if (hidden) continue;
    if (pod >= 0) { posePodium(P, e, pod, dt, t); continue; }
    if (P.held) P.held.visible = true;
    if (P.weap) P.weap.visible = true;
    const sp = Math.hypot(e.vx, e.vz);
    P.walk += sp * dt * 2.4;
    const bob = P.ghost ? 0.18 + Math.sin(t * 3 + e.x) * 0.08 : 0;
    P.root.position.set(e.x, e.y + bob, e.z);
    P.root.rotation.y = e.yaw + (e.emT > 0 && e.emK === 1 ? (1.3 - e.emT) * 11 : 0);
    // polvo al correr
    if (e.onGround && sp > 5 && Math.random() < dt * (e.sprinting ? 30 : 9)) dust(e.x - Math.sin(e.yaw) * 0.4, e.y, e.z - Math.cos(e.yaw) * 0.4, e.sprinting ? 2 : 1);
    animateHitReaction(P, e, dt);
    plushFrame(P, e, dt);
    const carried = !!(e.dizzy > 0 || e.caught > 0) && [...G.ents.values()].some(o => o.hold === e.id && !o.out);
    // inclinación
    let tx = Math.min(0.35, sp * 0.035), tz = Math.sin(P.walk) * 0.06 * Math.min(1, sp / 4);
    if (e.dizzy > 0) { tx = carried ? -1.5 : -1.3; tz = Math.sin(t * 4) * 0.25; }
    if (e.swim) tx = 1.05;
    else if (e.hang) { tx = 0.1; tz = Math.sin(t * 3) * 0.04; }
    else if (e.climbing) tx = -0.12;
    else if (e.kick > 0) tx = -0.7;
    else if (e.sprinting) tx += 0.25;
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
    if (e.emT > 0 && e.emK === 2) P.body.position.y = Math.abs(Math.sin(t * 12)) * 0.35;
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
      if (e.hang) { x = s * 0.34; y = 1.3; z = 0.42; }
      else if (e.climbing) { x = s * 0.34; y = 1.3 + Math.sin(t * 12 + i * Math.PI) * 0.25; z = 0.42; }
      else if (e.emT > 0 && !holding) {
        if (e.emK === 0 && i === 1) { x = 0.55; y = 1.65 + Math.sin(t * 16) * 0.12; z = 0.15 + Math.sin(t * 16) * 0.1; }
        else if (e.emK === 2) { x = s * 0.5; y = 1.7; z = 0.1; }
      }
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
    // objeto sostenido sobre la cabeza (orbe, piedra, caja) o garrote en la mano
    const hk = holdKind(e.hold);
    if ((P.heldK || null) !== hk) {
      if (P.held) P.body.remove(P.held);
      P.held = hk ? buildItem(hk) : null; P.heldK = hk;
      if (P.held) { P.held.position.set(0, hk === 'caja' ? 2.25 : 2.05, 0.15); if (hk === 'caja') P.held.scale.setScalar(0.85); P.body.add(P.held); }
    }
    if ((P.weapK || null) !== (e.item || null)) {
      if (P.weap) P.body.remove(P.weap);
      P.weap = e.item ? buildItem(e.item) : null; P.weapK = e.item || null;
      if (P.weap) P.body.add(P.weap);
    }
    if (P.weap) {
      const h = P.hands[1];
      P.weap.position.set(h.position.x, h.position.y + 0.15, h.position.z + 0.1);
      P.weap.rotation.set(e.punchAnim > 0 ? -1.4 : -0.3, 0, -0.4);
    }
    // chispas alrededor cuando el especial está cargado
    const ty = CREATURES[e.cr].type, tc = TYPES[ty].color;
    if ((e.charge || 0) >= 100 && Math.random() < 0.35) {
      const a = Math.random() * Math.PI * 2;
      V.sparkle(e.x + Math.cos(a) * 0.7, e.y + 0.3 + Math.random() * 1.2, e.z + Math.sin(a) * 0.7, tc, 0.45);
    }
    specialFx(P, e, ty, tc, sp, dt);
    if (P.px) spriteFrame(P, e);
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
    const p = !(e.out || e.spec) && !podium.on && project(e.x, e.y + (e.caught > 0 ? 1.9 : 2.45), e.z);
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

  // objetos en el suelo y lanzados
  const want = new Map();
  for (const o of G.orbs) {
    const k = o.k || 'orb', y = (o.y || 0) + (k === 'caja' ? 0.45 : 0.4 + Math.sin(t * 3 + o.id) * 0.12);
    want.set('g' + o.id, [o.x, y, o.z, true, k]);
  }
  for (const p of G.projs) want.set('p' + p.id, [p.x, p.y, p.z, false, p.k || 'orb']);
  for (const p of G.rprojs) want.set('r' + p.id, [p.x, p.y, p.z, false, p.k || 'orb']);
  for (const [k, v] of want) {
    let m = orbMeshes.get(k);
    if (m && m.userData.k !== v[4]) { scene.remove(m); m = null; }
    if (!m) { m = buildItem(v[4]); m.userData.k = v[4]; scene.add(m); orbMeshes.set(k, m); if (v[3] && v[4] !== 'orb') { m.userData.glow = true; } }
    if (v[3] && v[4] !== 'caja' && Math.random() < dt * 2) V.sparkle(v[0], v[1], v[2], '#fff3b0', 0.35);
    if (!v[3] && v[4] !== 'semilla' && Math.random() < dt * 40) V.sparkle(v[0], v[1], v[2], v[4] === 'orb' ? '#7ff3e8' : '#fff3b0', 0.5);
    if (!v[3] && m.position.lengthSq() && Math.hypot(v[0] - m.position.x, v[2] - m.position.z) < 3) {
      m.position.x += (v[0] - m.position.x) * Math.min(1, dt * 20);
      m.position.y += (v[1] - m.position.y) * Math.min(1, dt * 20);
      m.position.z += (v[2] - m.position.z) * Math.min(1, dt * 20);
    } else m.position.set(v[0], v[1], v[2]);
    if (v[4] === 'caja' && v[3]) m.rotation.y = 0.4; else m.rotation.y += dt * (v[3] ? 1.5 : 10);
    if (!v[3] && v[4] !== 'orb') m.rotation.x += dt * 9;
  }
  for (const [k, m] of orbMeshes) if (!want.has(k)) { scene.remove(m); orbMeshes.delete(k); }
}

function stepEffects(dt) {
  V.update(dt);
  for (const r of rings) {
    r.life -= dt; const k = 1 - r.life / r.max;
    r.m.scale.setScalar(0.3 + r.r * k); r.m.material.opacity = 0.9 * (1 - k);
  }
  for (let i = rings.length - 1; i >= 0; i--) if (rings[i].life <= 0) { scene.remove(rings[i].m); rings[i].m.geometry.dispose(); rings[i].m.material.dispose(); rings.splice(i, 1); }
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
function buildCart() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 1.2), new THREE.MeshStandardMaterial({ color: '#6b5a52', roughness: 0.6, metalness: 0.4 }));
  body.position.y = 0.55; body.castShadow = true; g.add(body);
  const ore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45), new THREE.MeshStandardMaterial({ color: '#7fe7ff', emissive: '#2fb6d8', emissiveIntensity: 0.8 }));
  ore.position.y = 1.0; ore.scale.set(1.2, 0.6, 1); g.add(ore);
  for (const x of [-0.5, 0.5]) for (const z of [-0.55, 0.55]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 12), new THREE.MeshStandardMaterial({ color: '#2a2a30' }));
    w.rotation.x = Math.PI / 2; w.position.set(x, 0.2, z); g.add(w);
  }
  return g;
}
const RUNE_GEO = new THREE.PlaneGeometry(2, 2);
function syncHazards(dt, t) {
  const seen = new Set();
  for (const ev of hazardEvents()) {
    seen.add(ev.id);
    let h = hzMeshes.get(ev.id);
    if (!h) {
      h = { k: ev.k, active: false, g: new THREE.Group() };
      if (ev.k === 'wave') {
        const w = new THREE.Mesh(new THREE.TorusGeometry(1, 0.35, 8, 64), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }));
        w.rotation.x = Math.PI / 2; w.position.y = -1.15; w.visible = false; h.g.add(w); h.wave = w;
        scene.add(h.g);
        if (mode !== 'menu') banner('¡Oleaje!', 'go', 'Si estás nadando, ¡vuelve a la orilla ya!', 1.4);
      } else if (ev.k === 'cart') {
        const sc = G.scale;
        const warn = new THREE.Mesh(new THREE.PlaneGeometry(11.5 * sc, 1.8 * sc), new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.6, depthWrite: false }));
        warn.rotation.x = -Math.PI / 2; warn.position.set(0, 0.14, ev.z * sc); h.g.add(warn); h.warn = warn;
        h.cart = buildCart(); h.cart.rotation.y = ev.dx > 0 ? 0 : Math.PI; h.g.add(h.cart);
        scene.add(h.g);
      } else if (ev.k !== 'wind') {
        // círculo con símbolo que gira, y un anillo que se cierra hasta el impacto
        const disc = new THREE.Mesh(RUNE_GEO, new THREE.MeshBasicMaterial({ map: V.runeTex(ev.k), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
        disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05; disc.scale.setScalar(ev.r * 1.08);
        h.g.add(disc); h.disc = disc;
        const edge = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), new THREE.MeshBasicMaterial({ color: ev.k === 'spout' ? '#ffffff' : ev.k === 'gas' ? '#f1e0ff' : '#ffd23a', transparent: true, opacity: 0.9, depthWrite: false }));
        edge.rotation.x = -Math.PI / 2; edge.position.y = 0.07; edge.scale.setScalar(ev.r); h.g.add(edge); h.edge = edge; h.w0 = Math.max(0.1, ev.w);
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
    if (h.disc) {
      const left = Math.max(0, ev.w) / h.w0, urgent = left < 0.35;
      h.disc.rotation.z += dt * (urgent ? 2.6 : 0.9);
      h.disc.material.opacity = ev.w > 0 ? 0.7 + Math.abs(Math.sin(t * (urgent ? 16 : 7))) * 0.3 : Math.max(0, h.disc.material.opacity - dt * 3);
      h.edge.scale.setScalar(ev.r * Math.max(0.05, left));
      h.edge.visible = ev.w > 0;
    }
    if (h.rock) {
      h.rock.position.y = 0.6 + ev.w * 9; h.rock.rotation.x += dt * 4; h.rock.visible = ev.w > 0;
      if (ev.w > 0 && ev.w < 1.2) V.meteorTrail(ev.x, h.rock.position.y + 0.3, ev.z);
    }
    if (h.wave) {
      h.wave.visible = ev.w <= 0;
      const k = 1 - Math.max(0, ev.a) / 2.6;
      h.wave.scale.set(11 + k * 18, 11 + k * 18, 1 + k);
      h.wave.material.opacity = 0.85 * (1 - k * 0.7);
    }
    if (h.cart) {
      const blink = Math.floor(t * 6) % 2;
      h.warn.material.opacity = ev.w > 0 ? (blink ? 0.65 : 0.12) : 0;
      if (ev.w > 0 && blink !== h.blink) { h.blink = blink; if (blink) sfx('rail'); }
      h.cart.visible = ev.w <= 0;
      h.cart.position.set(cartX(ev) * G.scale, 0, ev.z * G.scale);
      if (ev.w <= 0 && Math.random() < 0.8) burst(h.cart.position.x - ev.dx * 0.8, 0.2, h.cart.position.z, '#ffd27a', 1, 1.5, 1.5, 0.07, 0.3, 6);
    }
    const nowActive = ev.w <= 0;
    if (nowActive && !h.active) {
      h.active = true;
      if (ev.k === 'cart') { sfx('cart'); shake = Math.max(shake, 0.25); }
      else if (ev.k === 'wave') sfx('wave');
      else if (ev.k === 'gas') {
        for (let i = 0; i < 4; i++) burst(ev.x, 0.2 + i * 0.6, ev.z, i % 2 ? '#b46ae0' : '#9be05a', 10, 1.5, 8 + i * 2, 0.2, 0.9, 12);
        for (let i = 0; i < 14; i++) V.P({ x: ev.x + (Math.random() - 0.5) * ev.r, y: 0.3, z: ev.z + (Math.random() - 0.5) * ev.r, vy: 1.5 + Math.random() * 2.5, drag: 1.2, life: 1.1, s0: 0.9, s1: 2.6, c0: i % 2 ? '#c88aff' : '#9be05a', c1: '#4a2f6a', a: 0.55, sh: V.SH.smoke });
        V.glow(ev.x, 0.6, ev.z, '#b46ae0', ev.r * 2.2, 0.3, 0.6);
        sfx('splash');
      } else if (ev.k === 'spout') {
        for (let i = 0; i < 4; i++) burst(ev.x, 0.2 + i * 0.6, ev.z, i % 2 ? '#bfe8ff' : '#2fb6d8', 10, 1.5, 9 + i * 2, 0.2, 0.9, 14);
        V.splash(ev.x, 0.3, ev.z, 1.2);
        for (let i = 0; i < 10; i++) V.P({ add: true, x: ev.x + (Math.random() - 0.5) * 0.8, y: 0.3, z: ev.z + (Math.random() - 0.5) * 0.8, vy: 10 + Math.random() * 6, g: 14, life: 0.8, s0: 0.9, s1: 0.5, c0: '#e6f9ff', c1: '#2f9cff', a: 0.5, sh: V.SH.glow });
        sfx('splash');
      } else if (ev.k === 'meteor') {
        V.fireBurst(ev.x, 0.5, ev.z, 1.3);
        V.quake(ev.x, 0.05, ev.z, ev.r * 1.1);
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
  V.P({ x, y, z, vx: dx * 22, vz: dz * 22, life: 1.2, s0: 0.5, s1: 0.2, c0: '#ffffff', a: 0.7, sh: V.SH.smoke, fo: 3 });
}

// ---------- palanca del estadio ----------
let leverN = null, leverAnim = 0;
const leverTag = document.createElement('div'); leverTag.className = 'ntag lvtag'; leverTag.innerHTML = '<b></b>';
function syncLever(dt, t) {
  const L = arenaObj && arenaObj.lever, M = G.M, a = arena();
  const xs0 = L ? xzScale(a, G.scale) : 1;
  const on = !!(L && M && M.hz && mode !== 'menu' && groundAt(a, a.lever[0] * xs0, a.lever[1] * xs0, G.scale, G.pt) !== null);
  if (L) L.g.visible = on;
  if (!leverTag.parentNode) $('tags').appendChild(leverTag);
  if (!on) { leverTag.style.display = 'none'; leverN = M ? M.lvN : null; return; }
  if (leverN !== null && M.lvN !== leverN) {
    leverAnim = 0.5; sfx('lever');
    const xs = xzScale(a, G.scale);
    popup(a.lever[0] * xs, 2.2, a.lever[1] * xs, '¡Palanca!', 'good');
  }
  leverN = M.lvN;
  if (leverAnim > 0) leverAnim -= dt;
  L.arm.rotation.z = leverAnim > 0 ? -0.6 : 0.5;
  const ready = !(M.lv > 0);
  L.knob.material.emissiveIntensity = ready ? 0.4 + Math.abs(Math.sin(t * 4)) * 0.6 : 0.05;
  L.knob.material.color.set(ready ? '#ff5d4d' : '#6a6f7a');
  // etiqueta encima de la palanca
  const wp = new THREE.Vector3(); L.knob.getWorldPosition(wp);
  const p = project(wp.x, wp.y + 0.6, wp.z);
  if (!p) { leverTag.style.display = 'none'; return; }
  leverTag.style.display = '';
  leverTag.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`;
  const txt = ready ? 'Palanca · agarrar' : 'Recargando ' + Math.ceil(M.lv) + ' s';
  if (leverTag.firstChild.textContent !== txt) leverTag.firstChild.textContent = txt;
  leverTag.style.setProperty('--c', ready ? '#ff5d4d' : '#6a6f7a');
}

// ---------- resultados del combate ----------
function showResults() {
  const snap = podium.snap;
  if (!snap || mode === 'menu') return;
  const rows = snap.ids.map(id => {
    const loc = G.stats.get(id), rem = G.rstats.get(id);
    const v = loc ? [loc.dmg, loc.it, loc.th, loc.out, loc.ko] : rem || [0, 0, 0, 0, []];
    return { id, name: snap.names[id], cr: snap.crs[id], col: snap.cols[id], w: snap.w[id] | 0, dmg: Math.round(v[0] || 0), it: v[1] | 0, th: v[2] | 0, out: v[3] | 0, ko: 0, koList: Array.isArray(v[4]) ? v[4] : [] };
  });
  for (const r of rows) for (const k of r.koList) { const t = rows.find(o => o.id === k); if (t) t.ko++; }
  rows.sort((a, b) => b.w - a.w || b.ko - a.ko || b.dmg - a.dmg);
  const best = (key, label, desc, low) => {
    const vals = rows.map(r => r[key]);
    const target = low ? Math.min(...vals) : Math.max(...vals);
    if (!low && target <= 0) return null;
    if (low && target === Math.max(...vals)) return null;
    const who = rows.filter(r => r[key] === target);
    return who.length === 1 ? { who: who[0], label, desc } : null;
  };
  const medals = [
    best('ko', 'Medalla Empujón', 'mandó más rivales fuera'),
    best('dmg', 'Medalla Puño', 'hizo más daño'),
    best('th', 'Medalla Lanzador', 'lanzó más cosas y rivales'),
    best('it', 'Medalla Recolector', 'cogió más objetos'),
    best('out', 'Medalla Roca', 'fue quien menos se cayó', true),
  ].filter(Boolean);
  $('resTitle').textContent = snap.winName ? '¡' + snap.winName + ' gana el combate!' : 'Fin del combate';
  $('resMedals').innerHTML = medals.map(m => `<div class="medal"><span class="mIco" style="--c:${m.who.col}">★</span><span><b>${esc(m.label)}</b><br>${esc(m.who.name)} ${esc(m.desc)}</span></div>`).join('') || '<p>Sin medallas esta vez.</p>';
  $('resTable').innerHTML = '<tr><th>Jugador</th><th>Partidas</th><th>Rivales fuera</th><th>Caídas</th><th>Daño</th><th>Objetos</th></tr>' +
    rows.map(r => `<tr><td><span class="dot" style="display:inline-block;width:12px;height:12px;border-radius:50%;border:2px solid var(--ink);background:${r.col}"></span> ${esc(r.name)} <i>${esc(CREATURES[r.cr] ? CREATURES[r.cr].name : '')}</i></td><td>${r.w}</td><td>${r.ko}</td><td>${r.out}</td><td>${r.dmg}</td><td>${r.it}</td></tr>`).join('');
  $('results').classList.remove('hidden');
}

// ---------- niebla tóxica ----------
function syncFog(t) {
  const R = mode === 'menu' ? Infinity : fogNow();
  if (R === Infinity) { if (fogFx) fogFx.g.visible = false; return; }
  if (!fogFx) {
    const g = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, RULES.fogH + 0.4, 64, 1, true),
      new THREE.MeshBasicMaterial({ color: '#8fe06a', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
    wall.position.y = (RULES.fogH + 0.4) / 2 - 0.2; g.add(wall);
    const sheetMat = new THREE.MeshBasicMaterial({ color: '#9be05a', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
    fogFx = { g, wall, sheetMat, sheet: null, r: -1 };
    scene.add(g);
  }
  fogFx.g.visible = true;
  fogFx.wall.scale.set(R, 1, R);
  fogFx.wall.material.opacity = 0.22 + Math.sin(t * 2) * 0.06;
  if (Math.abs(fogFx.r - R) > 0.08) {
    if (fogFx.sheet) { fogFx.g.remove(fogFx.sheet); fogFx.sheet.geometry.dispose(); }
    fogFx.sheet = new THREE.Mesh(new THREE.RingGeometry(R, 40, 72), fogFx.sheetMat);
    fogFx.sheet.rotation.x = -Math.PI / 2; fogFx.sheet.position.y = 0.7; fogFx.g.add(fogFx.sheet); fogFx.r = R;
  }
  if (Math.random() < 0.6) {
    const a = Math.random() * Math.PI * 2, r = R + Math.random() * 5;
    burst(Math.cos(a) * r, 0.3 + Math.random(), Math.sin(a) * r, '#b6f07a', 1, 0.4, 0.4, 0.3, 1.4, -0.2);
  }
}

// ---------- cámara ----------
const camTarget = new THREE.Vector3(0, 0, 0);
const camBase = new THREE.Vector3(0, 16, 16);
function updateCamera(dt) {
  shake *= Math.exp(-dt * 14);
  if (shake < 0.005) shake = 0;
  if (podium.on) {
    // podio: plano corto de los ganadores
    const want = new THREE.Vector3(POD_BASE.x + Math.sin(podium.t * 0.4) * 2.2, POD_BASE.y + 3.4, POD_BASE.z + 8.5);
    camBase.lerp(want, Math.min(1, dt * 3));
    camera.position.copy(camBase);
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.lookAt(POD_BASE.x, POD_BASE.y + 1.3, POD_BASE.z);
    sun.position.set(POD_BASE.x + 8, POD_BASE.y + 20, POD_BASE.z + 10);
    sun.target.position.copy(POD_BASE);
    return;
  }
  // En el menú sigue a tus criaturas; en local encuadra a todos (los tuyos pesan el doble);
  // online, la cámara sigue a tu criatura (o a la que estés mirando como espectador).
  const mine = localEnts().filter(e => !e.bot && !e.out && !e.spec);
  let focus, follow = false;
  if (mode === 'menu') focus = mine;
  else if (mode === 'online' && mine.length) { focus = mine; follow = true; }
  else if (spectating()) {
    let tg = G.ents.get(specId);
    if (!tg || tg.out || tg.spec) { nextSpec(); tg = G.ents.get(specId); }
    focus = tg ? [tg] : []; follow = !!tg;
  } else focus = allEnts().filter(e => !e.out && !e.spec && Math.abs(e.x) < 30 && Math.abs(e.z) < 30);
  if (!focus.length) focus = allEnts().filter(e => !e.out && !e.spec);
  let cx = 0, cz = 0, wsum = 0;
  for (const e of focus) { const w = e.local && !e.bot ? 2 : 1; cx += e.x * w; cz += e.z * w; wsum += w; }
  if (wsum) { cx /= wsum; cz /= wsum; }
  let spread = 0;
  for (const e of focus) spread = Math.max(spread, Math.hypot(e.x - cx, (e.z - cz) * 1.3));
  let dist = follow ? Math.max(13, Math.min(28, 11 + spread * 1.6)) : Math.max(17, Math.min(38, 13 + spread * 1.5));
  // en vertical cabe menos a lo ancho: alejamos un poco la cámara
  const asp = innerWidth / innerHeight;
  if (asp < 1 && mode !== 'menu') dist *= Math.min(1.45, 1 / Math.pow(asp, 0.45));
  if (mode === 'menu') {
    dist = 12;
    if (innerWidth > 760) cx -= 3.2; else cz += 2.2;
  } else if (G.M && G.M.ph === 'lobby' && innerWidth > 760) cx += 3;
  else if (!follow) { cx *= 0.8; cz *= 0.8; }
  const k = Math.min(1, dt * 3);
  camTarget.x += (cx - camTarget.x) * k; camTarget.z += (cz - camTarget.z) * k;
  const kd = look.pixel ? 1.42 : 1;
  const want = new THREE.Vector3(camTarget.x, dist * (look.pixel ? 0.66 : 0.78) * kd, camTarget.z + dist * (look.pixel ? 0.84 : 0.74) * kd);
  camBase.lerp(want, Math.min(1, dt * 2.5));
  camera.position.copy(camBase);
  camera.position.x += (Math.random() - 0.5) * shake;
  camera.position.y += (Math.random() - 0.5) * shake;
  camera.position.z += (Math.random() - 0.5) * shake * 0.5;
  camera.lookAt(camTarget.x + (Math.random() - 0.5) * shake * 0.3, 0.4, camTarget.z);
  // en 2.5D la luz queda fija sobre la arena: si sigue a la cámara, las sombras de los bloques tiemblan
  const sx = look.pixel ? 0 : camTarget.x, sz = look.pixel ? 0 : camTarget.z;
  sun.position.set(sx + 10, 26, sz + 12);
  sun.target.position.set(sx, 0, sz);
}

// ---------- HUD ----------
let hudT = 0, lastCount = null, lastRt = 0, lobbySig = '';
function hint() {
  const s = slots[0];
  if (!s) return '';
  if (s.ctrl === 'kbA') return 'WASD moverse · Mayús izq.: esprintar · J o clic: golpe · K o clic dcho. (mantener): agarrar · L: especial · Espacio: saltar · Q: burla · Esc: pausa';
  if (s.ctrl === 'kbB') return 'Flechas moverse · Ctrl dcho.: esprintar · , golpe · . agarrar · - especial · Mayús dcha.: saltar';
  if (s.ctrl.startsWith('pad')) return 'Mando: X golpe · B agarrar · Y especial · A saltar · pulsar stick izq.: esprintar';
  return '';
}
function updateHUD(dt) {
  const M = G.M;
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) { $('banner').className = ''; $('sub').classList.remove('show'); } }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show'); }
  // cuenta atrás
  const counting = !!(M && M.ph === 'count' && mode !== 'menu');
  if (counting) {
    const n = Math.max(1, Math.ceil(M.t));
    if (n !== lastCount) { lastCount = n; $('cardNum').textContent = n; sfx('beep'); }
  } else lastCount = null;
  $('card').classList.toggle('show', counting);
  // todos listos: cuenta atrás en la sala
  const rt = M && M.ph === 'lobby' && M.rt > 0 ? Math.ceil(M.rt) : 0;
  if (rt && rt !== lastRt) sfx('beep');
  lastRt = rt;
  // aviso de girar el móvil (solo en vertical, durante la partida)
  const rot = isTouch && !rotClosed && mode !== 'menu' && innerWidth < innerHeight;
  if (rot && !rotShownAt) { rotShownAt = performance.now(); setTimeout(() => { rotClosed = true; }, 9000); } // se quita solo
  $('rotHint').classList.toggle('on', rot);
  // espectador
  const spec = spectating() && koT <= 0 && !podium.on;
  $('specChip').classList.toggle('hidden', !spec);
  if (spec) { const tg = G.ents.get(specId); $('specName').textContent = tg ? 'Viendo a ' + tg.name : 'Nadie sigue en pie'; }

  hudT -= dt;
  if (hudT > 0 || mode === 'menu') return;
  hudT = 0.2;
  const ph = M ? M.ph : 'lobby';
  const toxicNow = ph === 'play' && fogNow() < Infinity;
  $('roundLbl').textContent = !M ? 'Buscando al anfitrión…' : ph === 'lobby' ? (lastRt ? '¡Todos listos! Empieza en ' + lastRt + '…' : 'Calentamiento') : toxicNow ? '¡La niebla tóxica avanza!' : ph === 'play' && arena().dome && M.t > RULES.sinkStart ? '¡La ballena se sumerge!' : ph === 'play' && M.t > RULES.suddenDeathAt && !arena().toxic && !arena().dome ? 'Muerte súbita: la arena se encoge' : ph === 'play' ? `Partida ${M.n || 1} · al mejor de ${M.bo || 3}` : ph === 'count' ? '¡Preparados!' : 'Fin de la partida';
  const tm = $('timer');
  if (M && ph === 'play') { const s = Math.floor(M.t); tm.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); tm.classList.toggle('sd', toxicNow || (arena().dome ? M.t > RULES.sinkStart : M.t > RULES.suddenDeathAt && !arena().toxic)); }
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
    const inFog = fogNow() < Infinity && Math.hypot(e.x, e.z) > fogNow() && e.y < RULES.fogH;
    const state = e.out ? (e.spec ? 'espectador' : 'fuera') : e.caught > 0 ? '¡atrapado!' : e.dizzy > 0 ? '¡machaca botones!' : e.swim ? '¡nada y salta!'
      : e.hang ? '¡salta para subir!' : e.climbing ? 'trepando' : e.sprinting ? '¡a toda prisa!' : inFog ? '¡sal de la niebla!' : e.item ? 'con ' + ITEMS[e.item].name.toLowerCase() : cr.name;
    return `<div class="meter ${e.dizzy > 0 ? 'dz' : ''}" style="border-color:${colOf(e)}"><div class="mt"><span>${esc(e.name)}</span><span>${esc(state)}</span></div>
      <div class="bar"><s class="${e.st < 35 ? 'low' : ''}" style="width:${Math.max(0, Math.min(100, e.st))}%"></s></div><div class="spRow ${spc >= 100 ? 'full' : ''}"><span>${spc >= 100 ? '¡Especial listo!' : 'Especial'}</span><div class="sp"><s style="width:${spc}%"></s></div></div></div>`;
  }).join('');
  $('hint').textContent = hint();
  $('hint').classList.toggle('hidden', !hint() || isTouch || (M && M.ph === 'count') || spectating());
  renderLobby(false);
}

function renderLobby(force) {
  const M = G.M;
  const show = mode !== 'menu' && (!M || M.ph === 'lobby');
  $('lobby').classList.toggle('hidden', !show);
  if (!show) return;
  const list = allEnts();
  const online = mode === 'online';
  const readyOf = e => (e.local ? G.ready : !!G.devReady.get(e.dev));
  const sig = JSON.stringify([G.isHost, M && M.a, M && M.hz, M && M.df, M && M.bo, M && M.rep, list.map(e => [e.id, e.name, e.cr, e.bot, !e.bot && readyOf(e)]), net.code, !!M, G.ready]);
  if (!force && sig === lobbySig) return;
  lobbySig = sig;
  $('lobbyTitle').textContent = mode === 'online' ? 'Código de sala' : 'Partida local';
  $('lobby').classList.toggle('min', lobbyMin);
  $('btnLobbyMin').textContent = lobbyMin ? 'Ajustes' : 'Ocultar';
  $('btnLobbyMin').setAttribute('aria-expanded', !lobbyMin);
  const quick = G.isHost && M ? 'Empezar' : online && M ? (G.ready ? 'Listo ✓' : '¡Listo!') : '';
  $('btnQuick').textContent = quick; $('btnQuick').classList.toggle('hidden', !quick);
  $('lobbyCode').textContent = mode === 'online' ? net.code : '';
  $('lobbyCode').classList.toggle('hidden', mode !== 'online');
  $('lobbyNote').textContent = mode === 'online'
    ? (G.isHost ? (net.mode === 'online' ? 'Comparte el código. Tus amigos tienen que poder abrir este juego en claude.ai.' : 'Comparte el código: tus amigos lo escriben en «Unirse». No cierres esta pestaña o se cierra la sala.') + ' Cuando todos pulséis «Listo», el combate empieza solo.' : (M ? 'Estás dentro. Pulsa «Listo» cuando quieras empezar.' : 'Buscando al anfitrión de la sala…'))
    : 'Todos en esta pantalla. Añade bots si sois pocos.';
  $('lobbyList').innerHTML = list.map(e => `<div><span class="dot" style="display:inline-block;width:14px;height:14px;border-radius:50%;border:2px solid var(--ink);background:${colOf(e)}"></span>${esc(e.name)} <i>${esc(CREATURES[e.cr].name)}</i>${e.bot ? ' <i>bot</i>' : ''}${e.local && !e.bot ? ' <i>tú</i>' : ''}${online && !e.bot ? (readyOf(e) ? ' <i class="ready on">Listo</i>' : ' <i class="ready">esperando</i>') : ''}</div>`).join('');
  $('btnReady').classList.toggle('hidden', !(online && M));
  $('btnReady').classList.toggle('on', G.ready);
  $('btnReady').textContent = G.ready ? 'Listo ✓ (pulsa para cancelar)' : '¡Estoy listo!';
  $('hostCtl').classList.toggle('hidden', !G.isHost || !M);
  $('lobbyWait').classList.toggle('hidden', G.isHost);
  $('lobbyWait').textContent = M ? `Calentad mientras el anfitrión empieza. Al mejor de ${M.bo || 3} · Peligros: ${M.hz ? 'sí' : 'no'} · Bots: ${DIFFICULTY[M.df | 0].name.toLowerCase()} · Estadio: ${M.rep ? 'se repite' : 'cambia cada partida'}.` : 'Calentad mientras el anfitrión empieza…';
  for (const b of $('boSel').children) b.classList.toggle('on', !!M && +b.dataset.bo === (M.bo || 3));
  for (const b of $('repSel').children) b.classList.toggle('on', !!M && (b.dataset.rep === '1') === !!M.rep);
  $('mapLbl').textContent = M && M.rep ? 'Estadio (se repite en todas las partidas)' : 'Primer estadio (los siguientes salen al azar)';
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
  stepPodium(dt);
  arenaObj.update(t, G.scale, G.pt);
  syncEnts(dt, t);
  syncHazards(dt, t);
  syncFog(t);
  syncLever(dt, t);
  // eliminado: blanco y negro un momento
  if (koT > 0) koT -= rawDt;
  canvas.classList.toggle('ko', koT > 0);
  // espectador: golpe para mirar a otro
  if (spectating()) {
    const pr = slots.some(s => readControl(s.ctrl).punch);
    if (pr && !specPrev) nextSpec();
    specPrev = pr;
  }
  stepEffects(dt);
  updateCamera(dt);
  updateHUD(dt);
  if (look.pixel) { tmpV.set(camTarget.x, 0.6, camTarget.z).project(camera); post.render(scene, camera, Math.min(0.8, Math.max(0.2, tmpV.y * 0.5 + 0.5))); }
  else renderer.render(scene, camera);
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
