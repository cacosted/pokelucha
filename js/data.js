// Datos del juego: tipos elementales, criaturas originales y arenas.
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

// Formas de suelo (todas con la cara superior a y=0):
//  cyl: disco {x,z,r} · box: {x,z,w,d} · ring: anillo {x,z,r,ri}
export const ARENAS = [
  {
    id: 'lago', name: 'Estadio del Lago', hazard: 'agua',
    desc: 'Campo redondo sobre el lago. Peligro: trombas de agua que te lanzan por los aires.',
    shapes: [{ k: 'cyl', x: 0, z: 0, r: 10.5 }],
    pillars: [],
    spawns: ring(6.2, 8, 0),
    sky: '#8fd3ff', fog: '#bfe6ff',
  },
  {
    id: 'islas', name: 'Islas Colgantes', hazard: 'agua',
    desc: 'Dos islas unidas por puentes estrechos. Peligro: ráfagas de viento.',
    shapes: [
      { k: 'cyl', x: -8.5, z: 0, r: 5.4 },
      { k: 'cyl', x: 8.5, z: 0, r: 5.4 },
      { k: 'box', x: 0, z: -2.6, w: 8, d: 1.7 },
      { k: 'box', x: 0, z: 2.6, w: 8, d: 1.7 },
    ],
    pillars: [{ x: -9.5, z: -1.5, r: 0.7, h: 2.2 }, { x: 9.5, z: 1.5, r: 0.7, h: 2.2 }],
    spawns: [[-8.5, -3], [8.5, 3], [-8.5, 3], [8.5, -3], [-11.5, 0], [11.5, 0], [-6, 0], [6, 0]],
    sky: '#ffd6a8', fog: '#ffe7cc',
  },
  {
    id: 'crater', name: 'Cráter Ardiente', hazard: 'lava',
    desc: 'Anillo de roca alrededor de un pozo de lava. Peligro: caen rocas ardientes.',
    shapes: [{ k: 'ring', x: 0, z: 0, r: 11, ri: 3.4 }],
    pillars: [
      { x: 7.2, z: 0, r: 0.8, h: 2.6 }, { x: -3.6, z: 6.2, r: 0.8, h: 2.6 }, { x: -3.6, z: -6.2, r: 0.8, h: 2.6 },
    ],
    spawns: ring(7.2, 8, Math.PI / 8),
    sky: '#3b2236', fog: '#6a3340',
  },
];

function ring(r, n, off) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * Math.PI * 2;
    out.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return out;
}

// Altura del suelo en (x,z), o null si no hay suelo. s = escala de la arena (se encoge).
export function groundAt(arena, x, z, s = 1) {
  x /= s; z /= s;
  for (const sh of arena.shapes) {
    const dx = x - sh.x, dz = z - sh.z;
    if (sh.k === 'cyl') { if (dx * dx + dz * dz <= sh.r * sh.r) return 0; }
    else if (sh.k === 'box') { if (Math.abs(dx) <= sh.w / 2 && Math.abs(dz) <= sh.d / 2) return 0; }
    else if (sh.k === 'ring') { const d2 = dx * dx + dz * dz; if (d2 <= sh.r * sh.r && d2 >= sh.ri * sh.ri) return 0; }
  }
  return null;
}

export const BOT_NAMES = ['Bolita', 'Trueno', 'Pompita', 'Ramón', 'Chispa', 'Nube', 'Guijarro', 'Brasa'];

export const RULES = {
  bestOf: [1, 3, 5, 7],   // opciones de «al mejor de N partidas»
  suddenDeathAt: 45,   // segundos de ronda hasta que la arena empieza a encogerse
  shrinkTime: 40,      // segundos que tarda en llegar al mínimo
  minScale: 0.42,
};

// Niveles de dificultad de los bots
export const DIFFICULTY = [
  { name: 'Fácil',   skill: [0.25, 0.45], punch: 1.2, special: 0.25, move: 0.75, mash: 0.08, edgeCare: 0.55, think: [1.8, 3.0] },
  { name: 'Normal',  skill: [0.5, 0.85],  punch: 2.4, special: 0.6,  move: 0.92, mash: 0.25, edgeCare: 0.95, think: [1.2, 2.6] },
  { name: 'Difícil', skill: [0.85, 1],    punch: 3.8, special: 1.1,  move: 1,    mash: 0.5,  edgeCare: 1,    think: [0.5, 1.1] },
];
