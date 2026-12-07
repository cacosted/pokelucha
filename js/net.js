// Capa de red: cada dispositivo publica su «presencia» (sus criaturas, golpes y, si manda, la partida).
// Tres modos:
//  - 'online': dentro de claude.ai, capacidad `room`.
//  - 'web':    alojado en cualquier web, WebRTC con PeerJS (sin cuentas). El anfitrión hace de centro.
//  - 'tabs':   pruebas en local (#tabs en la URL), BroadcastChannel entre pestañas.
export async function connectRoom() {
  const c = window.claude;
  if (c && typeof c.use === 'function') {
    try {
      const room = await c.use('room');
      if (room) return { room, mode: 'online' };
    } catch (e) { /* sin sala */ }
    return { room: null, mode: 'none' };
  }
  if (location.hash === '#tabs') return { room: fakeRoom('lobby'), mode: 'tabs' };
  try {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js');
    if (window.Peer) return { room: peerRoot(), mode: 'web' };
  } catch (e) { /* sin red */ }
  return { room: null, mode: 'none' };
}

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
}

// ---- Online por WebRTC (PeerJS) ----
const PREFIX = 'pokelucha-v1-';
const EMPTY = Object.freeze([]);

function peerRoot() {
  return {
    presence() { return Promise.resolve(); },
    peers() { return EMPTY; },
    onPeers() { return () => {}; },
    join(name, opts) { return opts && opts.host ? peerHost(name) : peerClient(name); },
  };
}

// Estado común de una sala: mi presencia, la de los demás y una instantánea congelada.
function peerState(myId) {
  const st = { mine: {}, myUpdated: Date.now(), others: new Map(), snap: EMPTY, changed: true, disc: new Set() };
  st.rebuild = () => {
    const arr = [{ peer: myId, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: st.mine, updatedAt: st.myUpdated }];
    for (const [p, o] of st.others) arr.push({ peer: p, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: o.presence, updatedAt: o.updatedAt });
    st.snap = Object.freeze(arr); st.changed = false;
  };
  st.merge = patch => {
    const next = Object.assign({}, st.mine);
    for (const k in patch) { if (patch[k] === null) delete next[k]; else next[k] = patch[k]; }
    st.mine = next; st.myUpdated = Date.now(); st.changed = true;
  };
  st.prune = () => {
    const t = Date.now();
    for (const [p, o] of st.others) if (t - o.seen > 5000) { st.others.delete(p); st.changed = true; }
  };
  return st;
}

function peerHost(name) {
  return new Promise((resolve, reject) => {
    const peer = new window.Peer(PREFIX + name);
    const conns = new Map();
    let st = null, iv = null, done = false;
    const fail = code => { if (!done) { done = true; try { peer.destroy(); } catch (e) { /* */ } reject(code); } };
    const timer = setTimeout(() => fail('timeout'), 12000);
    peer.on('error', err => {
      if (!done) fail(err && err.type === 'unavailable-id' ? 'taken' : 'error');
    });
    peer.on('open', id => {
      clearTimeout(timer); done = true;
      st = peerState(id);
      peer.on('connection', conn => {
        if (conns.size >= 7) { conn.on('open', () => conn.close()); return; }
        conn.on('open', () => {
          conns.set(conn.peer, conn);
          // al llegar, le mandamos el estado de todos
          send(conn, { t: 'p', peer: id, p: st.mine });
          for (const [p, o] of st.others) send(conn, { t: 'p', peer: p, p: o.presence });
        });
        conn.on('data', d => {
          if (!d || d.t !== 'p' || typeof d.p !== 'object') return;
          st.others.set(conn.peer, { presence: d.p, updatedAt: Date.now(), seen: Date.now() }); st.changed = true;
          for (const [p, c] of conns) if (p !== conn.peer) send(c, { t: 'p', peer: conn.peer, p: d.p });
        });
        const bye = () => {
          if (!conns.has(conn.peer)) return;
          conns.delete(conn.peer); st.others.delete(conn.peer); st.changed = true;
          for (const c of conns.values()) send(c, { t: 'bye', peer: conn.peer });
        };
        conn.on('close', bye); conn.on('error', bye);
      });
      let dirty = false;
      iv = setInterval(() => {
        st.prune();
        if (dirty) { dirty = false; for (const c of conns.values()) send(c, { t: 'p', peer: id, p: st.mine }); }
        if (st.changed) st.rebuild();
      }, 40);
      st.rebuild();
      resolve({
        name,
        presence(patch) { st.merge(patch); dirty = true; return Promise.resolve(); },
        peers() { if (st.changed) st.rebuild(); return st.snap; },
        onPeers(fn) { return () => {}; },
        connected() { return !peer.disconnected; },
        onDisconnect(fn) { st.disc.add(fn); },
        leave() { clearInterval(iv); try { peer.destroy(); } catch (e) { /* */ } return Promise.resolve(); },
      });
    });
  });
}

function peerClient(name) {
  return new Promise((resolve, reject) => {
    const peer = new window.Peer();
    let st = null, iv = null, done = false, conn = null;
    const fail = code => { if (!done) { done = true; try { peer.destroy(); } catch (e) { /* */ } reject(code); } };
    const timer = setTimeout(() => fail('timeout'), 12000);
    peer.on('error', err => {
      if (!done) fail(err && err.type === 'peer-unavailable' ? 'notfound' : 'error');
      else if (st && conn && !conn.open) st.disc.forEach(f => f());
    });
    peer.on('open', id => {
      st = peerState(id);
      conn = peer.connect(PREFIX + name, { reliable: false, serialization: 'json' });
      conn.on('open', () => {
        clearTimeout(timer); done = true;
        let dirty = true;
        iv = setInterval(() => {
          st.prune();
          if (dirty && conn.open) { dirty = false; send(conn, { t: 'p', p: st.mine }); }
          if (st.changed) st.rebuild();
        }, 40);
        st.rebuild();
        resolve({
          name,
          presence(patch) { st.merge(patch); dirty = true; return Promise.resolve(); },
          peers() { if (st.changed) st.rebuild(); return st.snap; },
          onPeers() { return () => {}; },
          connected() { return conn.open; },
          onDisconnect(fn) { st.disc.add(fn); },
          leave() { clearInterval(iv); st.disc.clear(); try { peer.destroy(); } catch (e) { /* */ } return Promise.resolve(); },
        });
      });
      conn.on('data', d => {
        if (!d || typeof d.peer !== 'string' || d.peer === id) return;
        if (d.t === 'p' && typeof d.p === 'object') { st.others.set(d.peer, { presence: d.p, updatedAt: Date.now(), seen: Date.now() }); st.changed = true; }
        else if (d.t === 'bye') { st.others.delete(d.peer); st.changed = true; }
      });
      conn.on('close', () => { clearInterval(iv); if (done && st) st.disc.forEach(f => f()); else fail('notfound'); });
    });
  });
}

function send(conn, msg) { try { if (conn.open) conn.send(msg); } catch (e) { /* */ } }

// ---- Sala falsa sobre BroadcastChannel (misma API mínima que usamos de `room`) ----
function fakeRoom(name, parentId) {
  const id = parentId || Math.random().toString(36).slice(2, 12);
  let bc = null;
  try { bc = new BroadcastChannel('gresca-room:' + name); } catch (e) { bc = null; }
  let mine = {};
  let myUpdated = Date.now();
  const others = new Map();
  const listeners = new Set();
  let snap = Object.freeze([]);
  let changed = true, pending = false, alive = true;
  const named = new Map();

  function post(msg) { if (bc && alive) try { bc.postMessage(msg); } catch (e) { /* */ } }
  function rebuild() {
    const arr = [{ peer: id, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: mine, updatedAt: myUpdated }];
    for (const [p, o] of others) arr.push({ peer: p, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: o.presence, updatedAt: o.updatedAt });
    snap = Object.freeze(arr);
    const ch = { peers: snap, joined: [], left: [], updated: [] };
    listeners.forEach(f => { try { f(ch); } catch (e) { console.error(e); } });
  }
  if (bc) bc.onmessage = (ev) => {
    const m = ev.data || {};
    if (m.peer === id) return;
    if (m.t === 'p') { others.set(m.peer, { presence: m.p, updatedAt: Date.now(), seen: Date.now() }); changed = true; }
    else if (m.t === 'ka') { const o = others.get(m.peer); if (o) o.seen = Date.now(); else post({ t: 'hello' }); }
    else if (m.t === 'bye') { others.delete(m.peer); changed = true; }
    else if (m.t === 'hello') { pending = true; }
  };
  const iv = setInterval(() => {
    if (!alive) return;
    if (pending) { pending = false; post({ t: 'p', peer: id, p: mine }); }
    const now = Date.now();
    for (const [p, o] of others) if (now - o.seen > 3000) { others.delete(p); changed = true; }
    if (changed) { changed = false; rebuild(); }
  }, 33);
  const ka = setInterval(() => post({ t: 'ka', peer: id }), 1000);
  post({ t: 'hello', peer: id });

  const api = {
    name,
    presence(patch) {
      const next = Object.assign({}, mine);
      for (const k in patch) { if (patch[k] === null) delete next[k]; else next[k] = patch[k]; }
      mine = next; myUpdated = Date.now(); pending = true; changed = true;
      return Promise.resolve();
    },
    peers() { return snap; },
    onPeers(fn) { listeners.add(fn); Promise.resolve().then(() => fn({ peers: snap, joined: snap, left: [], updated: [] })); return () => listeners.delete(fn); },
    connected() { return !!bc; },
    onConnection(fn) { Promise.resolve().then(() => fn(!!bc)); return () => {}; },
    emit() { return Promise.resolve(); },
    on() { return () => {}; },
    join(n) {
      if (!named.has(n)) named.set(n, fakeRoom(n, id));
      return Promise.resolve(named.get(n));
    },
    leave() {
      post({ t: 'bye', peer: id }); alive = false; clearInterval(iv); clearInterval(ka);
      try { bc && bc.close(); } catch (e) { /* */ }
      return Promise.resolve();
    },
  };
  addEventListener('pagehide', () => post({ t: 'bye', peer: id }));
  return api;
}

export function randomCode() {
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let s = '';
  for (let i = 0; i < 4; i++) s += L[Math.floor(Math.random() * L.length)];
  return s;
}

export function roomNameFor(code) { return 'gresca-' + code.toLowerCase(); }
