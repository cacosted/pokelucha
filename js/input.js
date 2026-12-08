// Entrada: dos esquemas de teclado, ratón, hasta 4 mandos y controles táctiles.
const held = new Set();
const latched = new Set();
let typing = () => false;

export const CONTROL_LABELS = {
  kbA: 'Teclado izquierda',
  kbB: 'Teclado derecha',
  pad0: 'Mando 1', pad1: 'Mando 2', pad2: 'Mando 3', pad3: 'Mando 4',
  touch: 'Pantalla táctil',
};

const MAP = {
  kbA: {
    up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
    jump: ['Space'], punch: ['KeyJ', 'Mouse0'], grab: ['KeyK', 'Mouse2'], special: ['KeyL', 'KeyE'], emote: ['KeyQ'], sprint: ['ShiftLeft'],
  },
  kbB: {
    up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
    jump: ['ShiftRight', 'Numpad0', 'Enter'], punch: ['Comma', 'Numpad1'], grab: ['Period', 'Numpad2'], special: ['Slash', 'Numpad3'], emote: ['Quote', 'Numpad4'], sprint: ['ControlRight', 'Numpad5'],
  },
};

export const touch = { mx: 0, mz: 0, jump: false, punch: false, grab: false, special: false, emote: false, sprint: false, tapped: new Set() };

export function initInput(canvas, isTyping) {
  typing = isTyping;
  addEventListener('keydown', e => {
    if (typing()) return;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (!e.repeat) latched.add(e.code);
    held.add(e.code);
  });
  addEventListener('keyup', e => held.delete(e.code));
  addEventListener('blur', () => held.clear());
  canvas.addEventListener('mousedown', e => { const c = 'Mouse' + e.button; held.add(c); latched.add(c); canvas.focus(); });
  addEventListener('mouseup', e => held.delete('Mouse' + e.button));
  canvas.addEventListener('contextmenu', e => e.preventDefault());
}

const any = (codes) => codes.some(c => held.has(c) || latched.has(c));

function pads() {
  try { return navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { return []; }
}

export function connectedPads() {
  const out = [];
  const list = pads();
  for (let i = 0; i < 4; i++) if (list[i] && list[i].connected) out.push(i);
  return out;
}

// Devuelve el estado de un esquema: {mx, mz, jump, punch, grab, special, emote, sprint} (botones mantenidos o pulsados este frame)
export function readControl(scheme) {
  const s = { mx: 0, mz: 0, jump: false, punch: false, grab: false, special: false, emote: false, sprint: false };
  if (MAP[scheme]) {
    const m = MAP[scheme];
    s.mx = (any(m.right) ? 1 : 0) - (any(m.left) ? 1 : 0);
    s.mz = (any(m.down) ? 1 : 0) - (any(m.up) ? 1 : 0);
    s.jump = any(m.jump); s.punch = any(m.punch); s.grab = any(m.grab); s.special = any(m.special); s.emote = any(m.emote); s.sprint = any(m.sprint);
  } else if (scheme && scheme.startsWith('pad')) {
    const p = pads()[+scheme.slice(3)];
    if (p && p.connected) {
      let x = p.axes[0] || 0, y = p.axes[1] || 0;
      if (Math.hypot(x, y) < 0.22) { x = 0; y = 0; }
      const b = i => !!(p.buttons[i] && p.buttons[i].pressed);
      if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = -1; if (b(13)) y = 1;
      s.mx = x; s.mz = y;
      s.jump = b(0); s.punch = b(2) || b(7); s.grab = b(1) || b(5) || b(4) || b(6); s.special = b(3); s.emote = b(8) || b(11); s.sprint = b(10);
      s.pause = b(9);
    }
  } else if (scheme === 'touch') {
    s.mx = touch.mx; s.mz = touch.mz;
    s.jump = touch.jump || touch.tapped.has('jump');
    s.punch = touch.punch || touch.tapped.has('punch');
    s.grab = touch.grab || touch.tapped.has('grab');
    s.special = touch.special || touch.tapped.has('special');
    s.emote = touch.emote || touch.tapped.has('emote');
    s.sprint = touch.sprint;
  }
  const len = Math.hypot(s.mx, s.mz);
  if (len > 1) { s.mx /= len; s.mz /= len; }
  return s;
}

// Llamar al final de cada frame para olvidar pulsaciones cortas ya leídas.
export function endFrame() { latched.clear(); touch.tapped.clear(); }

export function anyPadButton(i) {
  const p = pads()[i];
  return !!(p && p.connected && p.buttons.some(b => b.pressed));
}
