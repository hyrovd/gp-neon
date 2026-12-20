// Freunde-Modus für die öffentliche Version: Wer den Code erstellt, IST der Server (Host).
// Die Browser verbinden sich direkt miteinander (WebRTC). Nur zum ersten "Finden" wird ein
// kostenloser Vermittlungsdienst benutzt (PeerJS) – die Rennen-Daten laufen direkt zwischen den Spielern.
// Bietet dieselben Funktionen wie die anderen Raum-Dienste (join -> presence / onPeers / peers / leave).
import { loadPeerJS } from './peerjs.js?v=20261220074502';
const SEND_MS = 60;      // Client -> Host: höchstens ~16x pro Sekunde
const BROADCAST_MS = 66; // Host -> alle: ~15x pro Sekunde

export async function p2pRoomService() {
  try {
    await loadPeerJS();
    if (!window.RTCPeerConnection) return null;
    return { kind: 'p2p', join: (name, opts = {}) => (opts.host ? hostRoom(name) : clientRoom(name)) };
  } catch {
    return null;
  }
}

// Verbindungs-Helfer: STUN findet die eigene Adresse, TURN leitet weiter, wenn ein Router/Handy-Netz
// direkte Verbindungen blockiert (sonst kann der Freund oft nicht beitreten).
const PEER_OPTS = {
  debug: 0,
  config: {
    iceServers: [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
      { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' },
      { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
    ],
    sdpSemantics: 'unified-plan',
  },
};

const peerId = (name) => 'gpneon-' + name.replace(/[^a-z0-9-]/g, '');

function waitOpen(peer) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Keine Verbindung zum Vermittlungsdienst.')), 15000);
    peer.on('open', (id) => { clearTimeout(t); resolve(id); });
    peer.on('error', (e) => {
      clearTimeout(t);
      reject(new Error(e?.type === 'unavailable-id' ? 'taken' : e?.type === 'peer-unavailable' ? 'Kein Rennen mit diesem Code gefunden.' : 'Verbindung fehlgeschlagen.'));
    });
  });
}

// Gemeinsamer Teil: Liste der Spieler verwalten und an onPeers melden
function makeState(myId) {
  const handlers = new Set();
  const known = new Map(); // peer -> { rev, obj }
  let snapshot = Object.freeze([]);
  const apply = (list) => {
    const now = Date.now(), seen = new Set(), joined = [], updated = [], left = [];
    const out = list.map((p) => {
      seen.add(p.peer);
      const k = known.get(p.peer);
      if (k && k.rev === p.rev) return k.obj;
      const isMe = p.peer === myId;
      const obj = Object.freeze({ peer: p.peer, by: null, isMe, sameTab: isMe, kind: 'viewer', guest: false,
        presence: Object.freeze({ ...(p.presence || {}) }), updatedAt: now });
      (k ? updated : joined).push(obj);
      known.set(p.peer, { rev: p.rev, obj });
      return obj;
    });
    for (const [peer, k] of known) if (!seen.has(peer)) { left.push(k.obj); known.delete(peer); }
    snapshot = Object.freeze(out);
    if (joined.length || updated.length || left.length) for (const fn of handlers) fn({ peers: snapshot, joined, left, updated });
  };
  return {
    apply,
    peers: () => snapshot,
    onPeers: (fn) => {
      handlers.add(fn);
      setTimeout(() => handlers.has(fn) && fn({ peers: snapshot, joined: snapshot, left: [], updated: [] }), 0);
      return () => handlers.delete(fn);
    },
    clear: () => handlers.clear(),
  };
}

const safePresence = (p) => (p && typeof p === 'object' && JSON.stringify(p).length <= 8192 ? p : null);

// ------------------------------------------------------------ Host (= Server)

async function hostRoom(name) {
  const Peer = await loadPeerJS();
  const peer = new Peer(peerId(name), PEER_OPTS);
  // Handy: Wer den Code z. B. per WhatsApp verschickt, verlässt kurz den Browser -> danach sofort wieder anmelden
  const wake = () => { if (document.visibilityState === 'visible' && peer.disconnected && !peer.destroyed) { try { peer.reconnect(); } catch {} } };
  document.addEventListener('visibilitychange', wake);
  const myId = await waitOpen(peer);
  const st = makeState(myId);
  const players = new Map([[myId, { presence: {}, rev: 0 }]]);
  const conns = new Map();
  let changed = true, alive = true;

  peer.on('connection', (conn) => {
    conn.on('open', () => {
      if (conns.size >= 15) { conn.close(); return; }
      conns.set(conn.peer, conn);
      players.set(conn.peer, { presence: {}, rev: 0 });
      changed = true;
    });
    conn.on('data', (msg) => {
      if (msg?.t !== 'p') return;
      const pres = safePresence(msg.presence);
      const pl = players.get(conn.peer);
      if (!pres || !pl) return;
      pl.presence = { ...pres, host: false };   // nur der Host darf Host sein
      pl.rev++;
      changed = true;
    });
    const drop = () => { conns.delete(conn.peer); players.delete(conn.peer); changed = true; };
    conn.on('close', drop);
    conn.on('error', drop);
  });

  peer.on('disconnected', () => { if (alive && !peer.destroyed) setTimeout(() => alive && !peer.destroyed && peer.reconnect(), 500); });
  document.addEventListener('visibilitychange', () => {
    if (alive && !document.hidden && peer.disconnected && !peer.destroyed) peer.reconnect();
  });

  const tick = setInterval(() => {
    if (!alive || !changed) return;
    changed = false;
    const list = [...players].map(([p, v]) => ({ peer: p, presence: v.presence, rev: v.rev }));
    st.apply(list);
    const msg = { t: 'peers', list };
    for (const c of conns.values()) if (c.open) c.send(msg);
  }, BROADCAST_MS);

  return {
    name,
    presence: async (patch) => {
      const me = players.get(myId);
      me.presence = { ...me.presence, ...patch };
      for (const k of Object.keys(patch)) if (patch[k] === null) delete me.presence[k];
      me.rev++;
      changed = true;
    },
    onPeers: st.onPeers,
    peers: st.peers,
    connected: () => alive,
    leave: async () => {
      alive = false;
      clearInterval(tick);
      st.clear();
      for (const c of conns.values()) try { c.close(); } catch {}
      document.removeEventListener('visibilitychange', wake);
      peer.destroy();
    },
  };
}

// ------------------------------------------------------------ Mitspieler (Client)

async function clientRoom(name) {
  const Peer = await loadPeerJS();
  const peer = new Peer(PEER_OPTS);
  const myId = await waitOpen(peer);
  const st = makeState(myId);
  // Mehrere Versuche (bis ~40 s): Der Host ist vielleicht gerade kurz weg (Code verschicken)
  // oder die Verbindung braucht über den Umweg (TURN) länger.
  let conn = null, lastErr = 'Kein Rennen mit diesem Code gefunden. Prüf den Code – und ob der Host das Spiel noch offen hat.';
  const deadline = Date.now() + 40000;
  while (!conn && Date.now() < deadline) {
    const c = peer.connect(peerId(name), { reliable: true, serialization: 'json' });
    const ok = await new Promise((resolve) => {
      const t = setTimeout(() => { lastErr = 'Verbindung zum Host blockiert. Probiert es mit einem anderen WLAN oder mobilen Daten.'; resolve(false); }, 15000);
      c.on('open', () => { clearTimeout(t); resolve(true); });
      const onErr = (e) => { clearTimeout(t); peer.off('error', onErr); if (e?.type !== 'peer-unavailable') lastErr = 'Verbindung fehlgeschlagen. Versuch es nochmal.'; resolve(false); };
      peer.on('error', onErr);
    });
    if (ok) conn = c;
    else { try { c.close(); } catch {} await new Promise((r) => setTimeout(r, 2500)); }
  }
  if (!conn) { try { peer.destroy(); } catch {} throw new Error(lastErr); }
  let mine = {}, dirty = true, alive = true;
  const room = {
    name,
    onEnd: null,
    presence: async (patch) => {
      mine = { ...mine, ...patch };
      for (const k of Object.keys(patch)) if (patch[k] === null) delete mine[k];
      dirty = true;
    },
    onPeers: st.onPeers,
    peers: st.peers,
    connected: () => alive && conn.open,
    leave: async () => {
      alive = false;
      clearInterval(tick);
      st.clear();
      try { conn.close(); } catch {}
      peer.destroy();
    },
  };
  conn.on('data', (msg) => {
    if (msg?.t !== 'peers' || !Array.isArray(msg.list)) return;
    st.apply(msg.list.filter((p) => p && typeof p.peer === 'string').map((p) => ({ peer: p.peer, presence: p.peer === myId ? mine : p.presence, rev: p.rev })));
  });
  const end = () => { if (alive) { alive = false; clearInterval(tick); room.onEnd?.(); } };
  conn.on('close', end);
  conn.on('error', end);
  const tick = setInterval(() => {
    if (!alive || !dirty || !conn.open) return;
    dirty = false;
    conn.send({ t: 'p', presence: mine });
  }, SEND_MS);
  return room;
}
