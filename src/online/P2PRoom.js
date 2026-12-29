// Freunde-Modus für die öffentliche Version: Wer den Code erstellt, IST der Server (Host).
// Die Browser verbinden sich direkt miteinander (WebRTC). Nur zum ersten "Finden" wird ein
// kostenloser Vermittlungsdienst benutzt (PeerJS) – die Rennen-Daten laufen direkt zwischen den Spielern.
// Bietet dieselben Funktionen wie die anderen Raum-Dienste (join -> presence / onPeers / peers / leave).
import { loadPeerJS } from './peerjs.js?v=20261229160220';
import { relayHost, relayClient } from './Relay.js?v=20261229160220';
const SEND_MS = 60;      // Client -> Host: höchstens ~16x pro Sekunde
const BROADCAST_MS = 66; // Host -> alle: ~15x pro Sekunde
const RELAY_MS = 135;    // Ersatz-Weg: ~7x pro Sekunde. Gemessen: broker.emqx.io verwirft alles über ~9 pro Sekunde und Verbindung

export async function p2pRoomService() {
  try {
    await loadPeerJS();
    if (!window.RTCPeerConnection) return null;
    return { kind: 'p2p', join: (name, opts = {}) => (opts.host ? hostRoom(name) : clientRoom(name)) };
  } catch {
    return null;
  }
}

// Verbindungs-Helfer: STUN findet die eigene Adresse. (Die früheren kostenlosen TURN-Server sind abgeschaltet –
// blockiert ein Router/Handy-Netz die direkte Verbindung, springt jetzt Relay.js ein.)
const PEER_OPTS = {
  debug: 0,
  config: {
    iceServers: [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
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
  // Unterschied Uhr Host − meine Uhr. Der größte der letzten Werte stimmt am besten (kürzeste Laufzeit).
  const offs = [];
  const clock = (hostNow) => { if (!Number.isFinite(hostNow)) return; offs.push(hostNow - Date.now()); if (offs.length > 60) offs.shift(); };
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
    clock,
    clockOff: () => (offs.length ? Math.max(...offs) : null),
    peers: () => snapshot,
    onPeers: (fn) => {
      handlers.add(fn);
      setTimeout(() => handlers.has(fn) && fn({ peers: snapshot, joined: snapshot, left: [], updated: [] }), 0);
      return () => handlers.delete(fn);
    },
    clear: () => handlers.clear(),
  };
}

// Alte Versionen verbinden noch mit 'json': dort gehen höchstens ~16 KB pro Nachricht -> dann ohne Profilbilder
const JSON_MAX = 15000;
const small = (msg) => (new TextEncoder().encode(JSON.stringify(msg)).length < JSON_MAX ? msg : { ...msg, list: msg.list.map((p) => ({ ...p, presence: { ...p.presence, av: null } })) });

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
    conn.on('error', () => { if (!conn.open) drop(); });   // eine zu große Nachricht wirft niemanden raus
  });

  // Ersatz-Weg: Mitspieler, die nicht direkt durchkommen, schicken über den öffentlichen Nachrichten-Server
  const relaySeen = new Map();   // peer -> letzte Nachricht (ms)
  const relay = await relayHost(name, (msg) => {
    if (!alive || conns.has(msg.from)) return;
    if (msg.t === 'bye') { if (relaySeen.delete(msg.from)) { players.delete(msg.from); changed = true; } return; }
    if (msg.t !== 'p') return;
    const pres = safePresence(msg.presence);
    if (!pres) return;
    if (!relaySeen.has(msg.from) && players.size >= 16) return;
    relaySeen.set(msg.from, Date.now());
    const pl = players.get(msg.from) || { presence: {}, rev: 0 };
    if (msg.ping && players.has(msg.from)) return;   // nur "bin noch da"
    pl.presence = { ...pres, host: false };
    pl.rev++;
    players.set(msg.from, pl);
    changed = true;
  }).catch(() => null);
  let lastRelay = 0, relayDirty = false, relaySure = 0, lastTick = Date.now(), wokeAt = 0;

  peer.on('disconnected', () => { if (alive && !peer.destroyed) setTimeout(() => alive && !peer.destroyed && peer.reconnect(), 500); });
  document.addEventListener('visibilitychange', () => {
    if (alive && !document.hidden && peer.disconnected && !peer.destroyed) peer.reconnect();
  });

  const tick = setInterval(() => {
    if (!alive) return;
    const now = Date.now();
    // Handy hat geschlafen: die Pause zählt nicht als "Mitspieler antwortet nicht"
    const gap = now - lastTick; lastTick = now;
    if (gap > 2000) { wokeAt = now; for (const [id, t] of relaySeen) relaySeen.set(id, Math.min(now, t + gap)); }
    // Relay-Spieler ohne Lebenszeichen (12 s) entfernen
    for (const [id, t] of relaySeen) if (now - t > (now - wokeAt < 30000 ? 30000 : 12000)) { relaySeen.delete(id); players.delete(id); changed = true; }
    const beat = relaySeen.size > 0 && now - lastRelay > 3000;   // Relay-Spielern regelmäßig zeigen: Host ist noch da
    if (changed) relayDirty = true;
    const sure = relaySure && now >= relaySure;   // letzter Stand nochmal, falls er verloren ging
    const viaRelay = relaySeen.size > 0 && relay && (beat || sure || (relayDirty && now - lastRelay >= RELAY_MS));
    if (!changed && !viaRelay) return;
    const direct = changed;
    changed = false;
    const list = [...players].map(([p, v]) => ({ peer: p, presence: v.presence, rev: v.rev }));
    st.apply(list);
    // now = Uhr des Hosts genau beim Senden (für den gemeinsamen Start); clk dasselbe für ältere Versionen
    const out = list.map((p) => (p.peer === myId && p.presence.clk ? { ...p, presence: { ...p.presence, clk: now } } : p));
    const msg = { t: 'peers', list: out, now };
    if (direct) for (const c of conns.values()) if (c.open) c.send(c.serialization === 'json' ? small(msg) : msg);
    if (viaRelay) { lastRelay = now; relaySure = relayDirty ? now + 500 : 0; relayDirty = false; relay.send(msg); }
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
    get viaRelay() { return relaySeen.size > 0; },
    leave: async () => {
      alive = false;
      clearInterval(tick);
      st.clear();
      for (const c of conns.values()) try { c.send({ t: 'end' }); } catch {}   // Bescheid sagen, erst danach trennen
      if (relay) { await relay.send({ t: 'end' }).catch(() => {}); relay.close(); }
      document.removeEventListener('visibilitychange', wake);
      setTimeout(() => { for (const c of conns.values()) try { c.close(); } catch {} peer.destroy(); }, 300);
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
  let blocked = !!window.__forceRelay;   // Host gefunden, aber direkte Verbindung kommt nicht durch -> Ersatz-Weg (Test-Schalter)
  const t0 = Date.now(), deadline = t0 + 40000;
  // Kennt der Vermittlungsdienst den Host nicht, gleichzeitig den Ersatz-Weg probieren (eigene Kennung, damit sich beide nicht stören)
  let relayTry = null, relayGot = null;
  const tryRelay = () => { relayTry ||= relayRoom(name, myId + 'r', makeState(myId + 'r')).catch(() => null).then((r) => { relayGot = r; if (!r) relayTry = null; return r; }); };
  while (!conn && !blocked && !relayGot && Date.now() < deadline) {
    const c = peer.connect(peerId(name), { reliable: true });   // Standard-Format: teilt große Nachrichten selbst auf
    const ok = await new Promise((resolve) => {
      const t = setTimeout(() => { blocked = true; resolve(false); }, 10000);
      c.on('open', () => { clearTimeout(t); resolve(true); });
      const onErr = (e) => { clearTimeout(t); peer.off('error', onErr); if (e?.type !== 'peer-unavailable') lastErr = 'Verbindung fehlgeschlagen. Versuch es nochmal.'; resolve(false); };
      peer.on('error', onErr);
    });
    if (ok) conn = c;
    else {
      try { c.close(); } catch {}
      if (!blocked && Date.now() - t0 > 2000) tryRelay();
      await Promise.race([new Promise((r) => setTimeout(r, 2500)), ...(relayTry ? [relayTry] : [])]);
    }
  }
  if (!conn && relayTry && !blocked) await relayTry;
  if (relayTry && (conn || blocked)) relayTry.then((r) => r?.leave());
  else if (!conn && relayGot) { try { peer.destroy(); } catch {} return relayGot; }
  if (!conn && blocked) {
    const info = { heard: false, link: false };
    const r = await relayRoom(name, myId, st, info).catch(() => null);
    try { peer.destroy(); } catch {}
    if (r) return r;
    // Host hat sich über den Ersatz-Weg gar nicht gemeldet -> Race gibt es nicht (mehr)
    lastErr = info.heard || !info.link
      ? 'Verbindung zum Host blockiert. Probiert es mit einem anderen WLAN oder mobilen Daten.'
      : 'Kein Rennen mit diesem Code gefunden. Vielleicht ist es schon vorbei – oder der Host hat das Spiel zugemacht.';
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
    clockOff: st.clockOff,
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
    if (msg?.t === 'end') { end(true); return; }
    if (msg?.t !== 'peers' || !Array.isArray(msg.list)) return;
    st.clock(msg.now);
    st.apply(msg.list.filter((p) => p && typeof p.peer === 'string').map((p) => ({ peer: p.peer, presence: p.peer === myId ? mine : p.presence, rev: p.rev })));
  });
  const end = (left = false) => { if (!alive) return; alive = false; clearInterval(tick); room.onEnd?.(left); setTimeout(() => { try { peer.destroy(); } catch {} }, 0); };
  conn.on('close', () => end());
  conn.on('error', () => { if (!conn.open) end(); });
  const tick = setInterval(() => {
    if (!alive || !dirty || !conn.open) return;
    dirty = false;
    conn.send({ t: 'p', presence: mine });
  }, SEND_MS);
  return room;
}

// ------------------------------------------------------------ Mitspieler über den Ersatz-Weg (Relay)
async function relayRoom(name, myId, st, info = {}) {
  let mine = {}, dirty = true, alive = true, gotList = false, lastDown = Date.now(), lastUp = 0, sure = 0, lastTick = Date.now(), wokeAt = 0;
  let room = null, resolveFirst, end = () => {};
  const first = new Promise((r) => (resolveFirst = r));
  const link = await relayClient(name, (msg) => {
    if (!alive) return;
    if (msg.t === 'end') { end(true); return; }
    if (msg.t !== 'peers' || !Array.isArray(msg.list)) return;
    info.heard = true;
    st.clock(msg.now);
    lastDown = Date.now();
    // erst "drin", wenn der Host uns in seiner Liste hat
    if (!gotList && msg.list.some((p) => p?.peer === myId)) { gotList = true; resolveFirst(true); }
    if (!gotList) return;
    st.apply(msg.list.filter((p) => p && typeof p.peer === 'string').map((p) => ({ peer: p.peer, presence: p.peer === myId ? mine : p.presence, rev: p.rev })));
  });
  if (!link) return null;
  info.link = true;
  end = (left = false) => { if (alive) { alive = false; clearInterval(tick); link.close(); room?.onEnd?.(left); } };
  link.onClose = () => end();
  const tick = setInterval(() => {
    if (!alive) return;
    const now = Date.now();
    // Handy hat geschlafen -> erst wieder verbinden lassen, nicht sofort rauswerfen
    const gap = now - lastTick; lastTick = now;
    if (gap > 2000) { wokeAt = now; lastDown = Math.min(now, lastDown + gap); }
    // Host antwortet nicht mehr. In der Lobby länger warten: er verschickt vielleicht gerade den Code
    if (gotList && now - lastDown > (mine.state === 'race' && now - wokeAt > 30000 ? 15000 : 45000)) { end(); return; }
    if (now - lastUp < RELAY_MS) return;
    if (dirty || (sure && now >= sure)) { sure = dirty ? now + 500 : 0; dirty = false; lastUp = now; link.send({ t: 'p', from: myId, presence: mine }); }
    else if (now - lastUp > 3000) { lastUp = now; link.send({ t: 'p', from: myId, presence: mine, ping: 1 }); }
  }, SEND_MS);
  // Antwort vom Host abwarten (sonst stimmt der Code nicht oder der Host ist weg)
  const ok = await Promise.race([first, new Promise((r) => setTimeout(() => r(false), 20000))]);
  if (!ok) { alive = false; clearInterval(tick); link.close(); return null; }
  room = {
    name,
    onEnd: null,
    relay: true,
    presence: async (patch) => {
      mine = { ...mine, ...patch };
      for (const k of Object.keys(patch)) if (patch[k] === null) delete mine[k];
      dirty = true;
    },
    onPeers: st.onPeers,
    peers: st.peers,
    clockOff: st.clockOff,
    connected: () => alive && link.open,
    leave: async () => {
      if (!alive) return;
      alive = false;
      clearInterval(tick);
      st.clear();
      await link.send({ t: 'bye', from: myId }).catch(() => {});
      link.close();
    },
  };
  return room;
}
