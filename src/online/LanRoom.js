// Freunde-Dienst für die WLAN-Version: spricht mit server.py auf dem Mac.
// Bietet dieselben Funktionen wie der claude.ai-Raum (join -> presence / onPeers / peers / leave),
// damit Friends.js beide gleich benutzen kann. Ohne Anmeldung, nur im selben WLAN.
const POLL_MS = 80;

export async function lanRoomService() {
  try {
    const r = await fetch('/api/ping', { cache: 'no-store' });
    const j = await r.json();
    return j?.service === 'gp-neon-rooms' ? { join: (name) => joinLan(name), kind: 'lan' } : null;
  } catch {
    return null;
  }
}

function randomPeer() {
  const a = new Uint8Array(8);
  crypto.getRandomValues(a);
  return [...a].map((b) => (b % 36).toString(36)).join('') + Date.now().toString(36).slice(-4);
}

async function joinLan(name) {
  const peerId = randomPeer();
  let mine = {}, dirty = true, alive = true;
  let snapshot = [], handlers = new Set();
  const known = new Map();   // peer -> { rev, obj }

  const sync = async () => {
    const body = { peer: peerId, presence: dirty ? mine : null };
    dirty = false;
    const res = await fetch(`/api/room/${encodeURIComponent(name)}/sync`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('sync');
    const { peers } = await res.json();
    const now = Date.now(), seen = new Set(), joined = [], updated = [];
    const list = peers.map((p) => {
      seen.add(p.peer);
      const k = known.get(p.peer);
      if (k && k.rev === p.rev) return k.obj;
      const isMe = p.peer === peerId;
      const obj = Object.freeze({ peer: p.peer, by: null, isMe, sameTab: isMe, kind: 'viewer', guest: false,
        presence: Object.freeze(isMe ? { ...mine } : p.presence || {}), updatedAt: now });
      (k ? updated : joined).push(obj);
      known.set(p.peer, { rev: p.rev, obj });
      return obj;
    });
    const left = [];
    for (const [peer, k] of known) if (!seen.has(peer)) { left.push(k.obj); known.delete(peer); }
    snapshot = Object.freeze(list);
    if (joined.length || updated.length || left.length) {
      for (const fn of handlers) fn({ peers: snapshot, joined, left, updated });
    }
  };

  const loop = async () => {
    while (alive) {
      try { await sync(); } catch { dirty = true; }
      await new Promise((r) => setTimeout(r, POLL_MS));
    }
  };
  await sync();
  loop();

  return {
    name,
    presence: async (patch) => {
      mine = { ...mine, ...patch };
      for (const k of Object.keys(patch)) if (patch[k] === null) delete mine[k];
      dirty = true;
    },
    onPeers: (fn) => {
      handlers.add(fn);
      setTimeout(() => alive && fn({ peers: snapshot, joined: snapshot, left: [], updated: [] }), 0);
      return () => handlers.delete(fn);
    },
    peers: () => snapshot,
    connected: () => alive,
    leave: async () => {
      alive = false;
      handlers.clear();
      try {
        await fetch(`/api/room/${encodeURIComponent(name)}/leave`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ peer: peerId }), keepalive: true,
        });
      } catch {}
    },
  };
}
