// Datos del juego: tipos elementales, criaturas originales, arenas y objetos.
// Todas las criaturas, nombres y diseños de este archivo son originales de este proyecto fan.

export const TYPES = {
  fuego:     { name: 'Fuego',     color: '#ff7a3d' },
  agua:      { name: 'Agua',      color: '#3a9bff' },
  planta:    { name: 'Planta',    color: '#3fbf5a' },
  electrico: { name: 'Eléctrico', color: '#f5c400' },
  fantasma:  { name: 'Fantasma',  color: '#8f6cff' },
  roca:      { name: 'Roca',      color: '#a88457' },
};

// atacante -> tipos contra los que es fuerte
const STRONG = {
  fuego: ['planta'],
  agua: ['fuego', 'roca'],
  planta: ['agua', 'roca'],
  electrico: ['agua'],
  roca: ['fuego', 'electrico'],
  fantasma: ['fantasma'],
};

// Ventaja de tipos desactivada por ahora: todos los tipos hacen el mismo daño.
// Para volver a activarla, pon TYPE_ADVANTAGE = true.
export const TYPE_ADVANTAGE = false;

export function typeMult(att, def) {
  if (!TYPE_ADVANTAGE || !att || !def) return 1;
  if (STRONG[att] && STRONG[att].includes(def)) return 1.5;
  if (STRONG[def] && STRONG[def].includes(att)) return 0.75;
  return 1;
}

export function strongAgainst(t) { return STRONG[t] || []; }
export function weakAgainst(t) {
  return Object.keys(STRONG).filter(k => STRONG[k].includes(t));
}

export const CREATURES = [
  {
    id: 'brasadillo', name: 'Brasadillo', type: 'fuego',
    blurb: 'Armadillo con brasas en el caparazón. Embiste sin frenos.',
    special: 'Embestida ígnea', specialDesc: 'Carga hacia delante envuelto en llamas.',
    pal: { body: '#c8643a', belly: '#ffd8a6', accent: '#ffb02e', dark: '#4a2418' },
    alt: { body: '#5b6070', belly: '#e3e6ee', accent: '#66e0ff', dark: '#1c2030' },
    speed: 1.0, weight: 1.15,
  },
  {
    id: 'ajolin', name: 'Ajolín', type: 'agua',
    blurb: 'Ajolote risueño con branquias de coral. Moja y empuja.',
    special: 'Chorro a presión', specialDesc: 'Un chorro en cono que aparta a todos.',
    pal: { body: '#8fd6ff', belly: '#eaf8ff', accent: '#ff8fb8', dark: '#22405a' },
    alt: { body: '#ffc7dc', belly: '#fff4f8', accent: '#ff5d8f', dark: '#5a2238' },
    speed: 1.05, weight: 0.95,
  },
  {
    id: 'capibrote', name: 'Capibrote', type: 'planta',
    blurb: 'Capibara tranquila con un brote en la cabeza. Nada la altera.',
    special: 'Liana', specialDesc: 'Atrapa al rival más cercano y lo atrae.',
    pal: { body: '#a8774e', belly: '#d9b48a', accent: '#56cf68', dark: '#3a2414' },
    alt: { body: '#e0c48a', belly: '#f6e6c2', accent: '#ff9bd2', dark: '#4a3818' },
    speed: 0.95, weight: 1.2,
  },
  {
    id: 'chispinguino', name: 'Chispingüino', type: 'electrico',
    blurb: 'Pingüino con antenas cargadas. Chisporrotea al saludar.',
    special: 'Descarga', specialDesc: 'Onda eléctrica a su alrededor que aturde.',
    pal: { body: '#2b3352', belly: '#fff6d8', accent: '#ffd23a', dark: '#121628' },
    alt: { body: '#ffffff', belly: '#eef2ff', accent: '#7ad7ff', dark: '#2b3352' },
    speed: 1.1, weight: 0.9,
  },
  {
    id: 'bostezo', name: 'Bostezo', type: 'fantasma',
    blurb: 'Sábana somnolienta que flota. Atraviesa los golpes.',
    special: 'Fase espectral', specialDesc: 'Se vuelve intangible y rápido un momento.',
    pal: { body: '#ece6ff', belly: '#ffffff', accent: '#8a6cff', dark: '#3a2a6a' },
    alt: { body: '#c9ffe9', belly: '#f2fff9', accent: '#16c08a', dark: '#0d4a36' },
    speed: 1.05, weight: 0.85,
  },
  {
    id: 'topacio', name: 'Topacio', type: 'roca',
    blurb: 'Topo minero con cristales en la espalda. Hace temblar el suelo.',
    special: 'Terremoto', specialDesc: 'Salta y aplasta el suelo en área.',
    pal: { body: '#8a7666', belly: '#dcc7ad', accent: '#7fe7ff', dark: '#2e241c' },
    alt: { body: '#3e3a46', belly: '#a59cb5', accent: '#ff6bd6', dark: '#16141c' },
    speed: 0.92, weight: 1.3,
  },
];

// Ficha de cada criatura: qué hace su especial, un consejo y el alcance del especial (1-5).
const FICHA = {
  brasadillo: { reach: 4, long: 'Sale disparado hacia delante envuelto en llamas y arrolla a todos los que encuentra en su camino, lanzándolos lejos. No se puede girar durante la carga.', tip: 'Apunta antes de lanzarte: es ideal para echar a alguien al agua desde lejos.' },
  ajolin: { reach: 3, long: 'Lanza un chorro de agua en cono, hasta unos 5 m delante de él, que empuja con fuerza a todos los que alcanza.', tip: 'Perfecto para limpiar un borde lleno de rivales de un solo golpe.' },
  capibrote: { reach: 5, long: 'Lanza una liana al rival más cercano que tenga delante (hasta 7,5 m) y lo atrae hacia sí, dejándolo a tiro de puñetazo.', tip: 'Sirve para atrapar a quien huye o para sacar a alguien de un puente.' },
  chispinguino: { reach: 2, long: 'Suelta una descarga eléctrica a su alrededor que golpea y deja aturdidos un momento a todos los que estén cerca.', tip: 'Métete en medio de un grupo antes de usarla y remata a los aturdidos.' },
  bostezo: { reach: 1, long: 'Se vuelve intangible 1,4 s: los golpes lo atraviesan y se mueve más rápido. Durante 2 s sus puñetazos pegan un 50% más.', tip: 'Guárdalo para cuando te tengan rodeado: escapa y devuelve los golpes.' },
  topacio: { reach: 3, long: 'Salta y cae aplastando el suelo: golpea y lanza por los aires a todos los que estén a su alrededor. Si ya está en el aire, cae en picado.', tip: 'Úsalo en el centro de una pelea; en el aire funciona al instante.' },
};
for (const c of CREATURES) Object.assign(c, FICHA[c.id]);
// Grito de cada criatura (sale al hacer una burla)
const CRY = { brasadillo: '¡Brasa, brasa!', ajolin: '¡Ajo-lííín!', capibrote: '¡Capi… brote!', chispinguino: '¡Chis-pin!', bostezo: '¡Bos-te-zooo…!', topacio: '¡To-pa-cio!' };
for (const c of CREATURES) c.cry = CRY[c.id] || '¡' + c.name + '!';

// Valor 1-5 para las barras de la ficha
export function statPips(c) {
  const clamp = v => Math.max(1, Math.min(5, Math.round(v)));
  return {
    speed: clamp(1 + (c.speed - 0.88) / (1.12 - 0.88) * 4),
    weight: clamp(1 + (c.weight - 0.85) / (1.3 - 0.85) * 4),
    reach: c.reach || 3,
  };
}

export const SLOT_COLORS = ['#ff5d4d', '#2f8cff', '#2fbf5a', '#ffb81f', '#b05cff', '#ff7ac2', '#14c4c4', '#8a8f9e'];

// Formas de suelo (cara superior a y=0, salvo los bloques, que son más altos):
//  cyl: disco {x,z,r} · box: {x,z,w,d} · ring: anillo {x,z,r,ri}
//  mv: plataforma que se balancea {amp, per} a lo largo de x (cuelga de cadenas)
//  blocks: ruinas altas {x,z,w,d,h} a las que se trepa (mantén agarrar contra la pared)
export const ARENAS = [
  {
    id: 'lago', name: 'Estadio del Lago', hazard: 'agua',
    desc: 'Campo redondo sobre el lago. Peligro: trombas de agua que te lanzan por los aires.',
    tip: 'Si caes cerca del borde, mantén agarrar para colgarte. En el agua aún puedes nadar a la orilla.',
    shapes: [{ k: 'cyl', x: 0, z: 0, r: 10.5 }],
    pillars: [], blocks: [], lever: [0, 0],
    spawns: ring(6.2, 8, 0),
    sky: '#8fd3ff', fog: '#bfe6ff',
  },
  {
    id: 'islas', name: 'Islas Colgantes', hazard: 'agua',
    desc: 'Dos islas unidas por puentes estrechos. Peligro: ráfagas de viento.',
    tip: 'Cuando avise el viento, no te quedes en los puentes. Puedes trepar a las columnas.',
    shapes: [
      { k: 'cyl', x: -8.5, z: 0, r: 5.4 },
      { k: 'cyl', x: 8.5, z: 0, r: 5.4 },
      { k: 'box', x: 0, z: -2.6, w: 8, d: 1.7 },
      { k: 'box', x: 0, z: 2.6, w: 8, d: 1.7 },
    ],
    pillars: [{ x: -9.5, z: -1.5, r: 0.7, h: 2.2 }, { x: 9.5, z: 1.5, r: 0.7, h: 2.2 }], blocks: [], lever: [-8.5, 2.2],
    spawns: [[-8.5, -3], [8.5, 3], [-8.5, 3], [8.5, -3], [-11.5, 0], [11.5, 0], [-6, 0], [6, 0]],
    sky: '#ffd6a8', fog: '#ffe7cc',
  },
  {
    id: 'crater', name: 'Cráter Ardiente', hazard: 'lava',
    desc: 'Anillo de roca alrededor de un pozo de lava. Peligro: caen rocas ardientes.',
    tip: 'Las rocas marcan el suelo antes de caer: sal del círculo rojo.',
    shapes: [{ k: 'ring', x: 0, z: 0, r: 11, ri: 3.4 }],
    pillars: [
      { x: 7.2, z: 0, r: 0.8, h: 2.6 }, { x: -3.6, z: 6.2, r: 0.8, h: 2.6 }, { x: -3.6, z: -6.2, r: 0.8, h: 2.6 },
    ], blocks: [], lever: [-7.2, 0],
    spawns: ring(7.2, 8, Math.PI / 8),
    sky: '#3b2236', fog: '#6a3340',
  },
  {
    id: 'mina', name: 'Mina Destello', hazard: 'vacio',
    desc: 'Dos andenes sobre un abismo, una plataforma colgante que se balancea y una vía de vagonetas. Peligro: vagonetas sin frenos.',
    tip: 'Salta a la plataforma colgante cuando se acerque. Si la vía parpadea, viene una vagoneta.',
    shapes: [
      { k: 'box', x: -9.5, z: 0, w: 8, d: 13, solid: true },
      { k: 'box', x: 9.5, z: 0, w: 8, d: 13, solid: true },
      { k: 'box', x: 0, z: -1, w: 4.4, d: 4.4, solid: true, mv: { amp: 3.5, per: 6.5 } },
      { k: 'box', x: 0, z: 5, w: 11.5, d: 1.6, rail: true },
    ],
    pillars: [{ x: -11.5, z: -4.5, r: 0.6, h: 2.4 }, { x: 11.5, z: 4, r: 0.6, h: 2.4 }], blocks: [], lever: [-12, 3.5],
    spawns: [[-9.5, -3], [9.5, 3], [-9.5, 3], [9.5, -3], [-12, 0], [12, 0], [-7, 0], [7, 0]],
    sky: '#2a2238', fog: '#3a3150',
  },
  {
    id: 'ruinas', name: 'Ruinas Tóxicas', hazard: 'veneno', toxic: true,
    desc: 'Ruinas en medio de un pantano venenoso. Peligro: una niebla tóxica que avanza y géiseres de lodo.',
    tip: 'La niebla te quita aguante y, si te mareas dentro, te desmayas. Trepa a las ruinas altas: la niebla no llega arriba.',
    shapes: [{ k: 'box', x: 0, z: 0, w: 22, d: 22, solid: true, stone: true }],
    pillars: [{ x: -4, z: 7.5, r: 0.65, h: 2.6 }, { x: 4, z: -7.5, r: 0.65, h: 2.6 }],
    blocks: [
      { x: -6.5, z: -6.5, w: 3.4, d: 3.4, h: 2.0 }, { x: 6.5, z: 6.5, w: 3.4, d: 3.4, h: 2.0 },
      { x: 6.5, z: -5.5, w: 2.4, d: 2.4, h: 2.0 }, { x: -6.5, z: 5.5, w: 2.4, d: 2.4, h: 2.0 },
      { x: 0, z: 0, w: 2.6, d: 2.6, h: 2.0 },
    ], lever: [0, -4],
    spawns: [[-9, 0], [9, 0], [0, -9], [0, 9], [-9, -9], [9, 9], [-9, 9], [9, -9]],
    sky: '#9ab88a', fog: '#b8d6a0',
  },
  {
    id: 'ballena', name: 'Isla Ballena', hazard: 'agua', dome: { a: 11, b: 7.5, H: 3 },
    desc: 'El lomo de una ballena gigante dormida. Se va sumergiendo durante la partida. Peligro: chorros del espiráculo y oleaje.',
    tip: 'Al final solo queda la aleta: trepa a ella. El espiráculo avisa antes de soplar.',
    shapes: [], blocks: [],
    pillars: [{ x: 0, z: -1.2, r: 0.9, h: 1.7 }],
    blowhole: [4.5, 1.5], lever: [-5.5, 2.5],
    spawns: [[-7, 0], [7, 0], [0, 4.5], [0, -4.5], [-4.5, 3.5], [4.5, -3.5], [-4.5, -3.5], [4.5, 3.5]],
    sky: '#9fd6ff', fog: '#cde9ff',
  },
];

// Isla Ballena: la altura del lomo baja según la escala (1 = a flote, RULES.minScale = casi hundida)
export function domeTop(arena, s = 1) {
  if (!arena.dome) return 0;
  const k = Math.max(0, Math.min(1, (1 - s) / (1 - RULES.minScale)));
  return 1.2 + (-0.7 - 1.2) * k;
}

function ring(r, n, off) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * Math.PI * 2;
    out.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return out;
}

// Desplazamiento de una plataforma colgante en el instante t (y su velocidad)
export function swingOf(sh, t) {
  if (!sh.mv) return [0, 0];
  const w = Math.PI * 2 / sh.mv.per;
  return [sh.mv.amp * Math.sin(w * t), sh.mv.amp * w * Math.cos(w * t)];
}

// Superficie en (x,z): {y, vx, mv} o null si no hay suelo. s = escala de la arena (se encoge), t = reloj de la partida.
export function surfaceAt(arena, x, z, s = 1, t = 0) {
  if (arena.dome) {
    // lomo con forma de cúpula: a medida que se hunde, la parte seca se hace más pequeña
    const D = arena.dome, top = domeTop(arena, s);
    for (const p of arena.pillars) {
      const dx = x - p.x, dz = z - p.z;
      if (dx * dx + dz * dz <= p.r * p.r) return { y: p.h + top, vx: 0, mv: false, block: true };
    }
    const n2 = (x / D.a) ** 2 + (z / D.b) ** 2;
    if (n2 >= 1) return null;
    const y = top - D.H + D.H * Math.sqrt(1 - n2);
    return y > -1.0 ? { y, vx: 0, mv: false } : null;
  }
  x /= s; z /= s;
  let hit = null;
  for (const sh of arena.shapes) {
    let sx = sh.x, vx = 0;
    if (sh.mv) { const [o, v] = swingOf(sh, t); sx += o; vx = v * s; }
    const dx = x - sx, dz = z - sh.z;
    let on = false;
    if (sh.k === 'cyl') on = dx * dx + dz * dz <= sh.r * sh.r;
    else if (sh.k === 'box') on = Math.abs(dx) <= sh.w / 2 && Math.abs(dz) <= sh.d / 2;
    else if (sh.k === 'ring') { const d2 = dx * dx + dz * dz; on = d2 <= sh.r * sh.r && d2 >= sh.ri * sh.ri; }
    if (on) { hit = { y: 0, vx, mv: !!sh.mv }; if (!sh.mv) break; }
  }
  if (!hit) return null;
  for (const b of arena.blocks || []) {
    if (Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2) return { y: b.h, vx: 0, mv: false, block: true };
  }
  for (const p of arena.pillars) {
    const dx = x - p.x, dz = z - p.z;
    if (dx * dx + dz * dz <= p.r * p.r) return { y: p.h, vx: 0, mv: false, block: true };
  }
  return hit;
}

// Altura real de una columna (en la ballena, la aleta se hunde con ella)
export const pillarTop = (arena, p, s = 1) => p.h + domeTop(arena, s);
// Escala horizontal de la arena (la ballena no se encoge: se hunde)
export const xzScale = (arena, s) => (arena.dome ? 1 : s);

// Altura del suelo en (x,z), o null si no hay suelo.
export function groundAt(arena, x, z, s = 1, t = 0) {
  const g = surfaceAt(arena, x, z, s, t);
  return g ? g.y : null;
}

// Objetos que aparecen en el estadio (todos originales, inspirados en el mundo de los entrenadores).
//  use: 'eat' se toma al instante · 'weapon' se lleva y se usa con golpe · 'throw' se sostiene con agarrar y se lanza al soltar
export const ITEMS = {
  orb:    { name: 'Orbe', use: 'throw', w: 22, msg: '¡Orbe!' },
  baya:   { name: 'Baya', use: 'eat', w: 20, msg: '¡Baya!', desc: 'Recupera aguante y quita el mareo.' },
  pocion: { name: 'Poción', use: 'eat', w: 11, msg: '¡Poción!', desc: 'Carga el especial un 50%.' },
  hueso:  { name: 'Garrote de hueso', use: 'weapon', w: 17, msg: '¡Garrote!', desc: 'Más alcance y golpes más fuertes. Se rompe tras 8 golpes.' },
  piedra: { name: 'Piedra trueno', use: 'throw', w: 15, msg: '¡Piedra trueno!', desc: 'Lánzala: aturde a quien toque.' },
  caja:   { name: 'Caja de suministros', use: 'throw', w: 15, msg: '¡Caja!', desc: 'Pesa: llévala despacio y lánzala para un golpe fuerte.' },
  semillas: { name: 'Lanzasemillas', use: 'weapon', uses: 5, w: 13, msg: '¡Lanzasemillas!', desc: 'Dispara 5 semillas a distancia.' },
  raqueta: { name: 'Hoja-raqueta', use: 'weapon', uses: 8, w: 13, msg: '¡Hoja-raqueta!', desc: 'Golpe amplio que empuja lejos y devuelve lo que te lancen.' },
};
ITEMS.hueso.uses = 8;
export const ITEM_KEYS = Object.keys(ITEMS);

export const BOT_NAMES = ['Bolita', 'Trueno', 'Pompita', 'Ramón', 'Chispa', 'Nube', 'Guijarro', 'Brasa'];

export const RULES = {
  bestOf: [1, 3, 5, 7],   // opciones de «al mejor de N partidas»
  suddenDeathAt: 45,   // segundos de ronda hasta que la arena empieza a encogerse
  shrinkTime: 40,      // segundos que tarda en llegar al mínimo
  minScale: 0.42,
  // Ruinas Tóxicas: en vez de encogerse, avanza una niebla desde los bordes
  fogStart: 18, fogTime: 50, fogFrom: 17, fogTo: 3.2, fogH: 1.4,
  // Isla Ballena: empieza a sumergirse antes y tarda más
  sinkStart: 15, sinkTime: 55,
  leverCd: 14,          // segundos de espera entre usos de la palanca
};

// Radio libre de niebla en el segundo t de partida (Infinity si aún no hay niebla)
export function fogRadius(t) {
  if (t < RULES.fogStart) return Infinity;
  const k = Math.min(1, (t - RULES.fogStart) / RULES.fogTime);
  return RULES.fogFrom + (RULES.fogTo - RULES.fogFrom) * k;
}

// Niveles de dificultad de los bots
//  kick: probabilidad de patada voladora al saltar cerca · finish: probabilidad de agarrar y tirar a un mareado
//  gang: cuántos bots pueden ir a la vez a por el mismo jugador humano · humanBias: >0 prefieren pelear entre bots
//  aim: error de puntería al lanzar (radianes) · sprint: si esprintan para alcanzarte · power: fuerza de sus golpes
export const DIFFICULTY = [
  { name: 'Fácil',   skill: [0.25, 0.45], punch: 1.0, special: 0.2,  move: 0.72, mash: 0.06, edgeCare: 0.55, think: [1.8, 3.0], kick: 0.12, finish: 0.3, gang: 1, humanBias: 3, aim: 0.35, sprint: false, power: 0.7 },
  { name: 'Normal',  skill: [0.5, 0.85],  punch: 2.2, special: 0.6,  move: 0.9,  mash: 0.2,  edgeCare: 0.9,  think: [1.2, 2.6], kick: 0.45, finish: 0.7, gang: 2, humanBias: 0, aim: 0.15, sprint: true, power: 0.9 },
  { name: 'Difícil', skill: [0.85, 1],    punch: 3.8, special: 1.1,  move: 1,    mash: 0.5,  edgeCare: 1,    think: [0.5, 1.1], kick: 0.9,  finish: 1,   gang: 3, humanBias: -1, aim: 0.03, sprint: true, power: 1 },
];
