// Ersatz-Weg für den Freunde-Modus, wenn die direkte Verbindung (WebRTC) nicht klappt –
// z. B. weil ein Spieler mit Handy-Daten fährt und der andere im WLAN.
// Die Nachrichten laufen dann über einen kostenlosen öffentlichen Nachrichten-Server (MQTT über WebSocket).
// Alles wird vorher mit dem Race-Code verschlüsselt (AES-GCM): Wer den Code nicht kennt, sieht nur Zeichensalat.
// Eigener Mini-MQTT-Client (nur das Nötigste: verbinden, abonnieren, senden, Ping) – keine fremde Bibliothek.

// Mosquitto zuerst: dort ist die Nutzung "für jede Anwendung" ausdrücklich erlaubt.
// (HiveMQ bewusst nicht: deren Regeln sagen "nicht für Nutzer unter 18".)
export const BROKERS = [
  'wss://test.mosquitto.org:8081',
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.emqx.io:8084/mqtt?2',   // zweite Leitung: landet oft auf einem anderen Rechner und hilft, wenn einer hängt
];
const PREFIX = 'apexrush-gpneon/v1/';

const enc = new TextEncoder(), dec = new TextDecoder();

// ------------------------------------------------------------ Schlüssel + Thema aus einem Code
// kind trennt die Verwendungen (Race-Code vs. Freundes-Code), damit gleiche Codes nie dasselbe Thema ergeben
export async function codeCrypto(code, kind = 'relay') {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode('apexrush-' + kind + '|' + code.toUpperCase()));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  // Thema = andere Prüfsumme. Achtung: Die Codes sind kurz, mit viel Rechenzeit kann man sie durchprobieren.
  // Darum nie Fotos oder offene Race-Codes als gemerkte (retain) Nachricht ablegen.
  const th = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('apexrush-' + (kind === 'relay' ? 'topic' : kind + '-topic') + '|' + code.toUpperCase())));
  const topic = PREFIX + (kind === 'relay' ? '' : kind + '/') + [...th.slice(0, 10)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return {
    topic,
    seal: async (obj) => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
      const out = new Uint8Array(12 + ct.length);
      out.set(iv); out.set(ct, 12);
      return out;
    },
    open: async (bytes) => {
      try {
        const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
        return JSON.parse(dec.decode(pt));
      } catch { return null; }   // fremde/kaputte Nachricht -> ignorieren
    },
  };
}

// ------------------------------------------------------------ Mini-MQTT 3.1.1
const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(type, body) {
  const len = [];
  let n = body.length;
  do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; len.push(d); } while (n > 0);
  const out = new Uint8Array(1 + len.length + body.length);
  out[0] = type; out.set(len, 1); out.set(body, 1 + len.length);
  return out;
}

export function mqttConnect(url, timeoutMs = 20000) {   // Mosquitto braucht manchmal ~9 s
  return new Promise((resolve) => {
    let ws;
    try { ws = new WebSocket(url, 'mqtt'); } catch { resolve(null); return; }
    ws.binaryType = 'arraybuffer';
    const handlers = new Map();   // topic -> fn(bytes)
    let buf = new Uint8Array(0), ready = false, pid = 1, ping = null, echoT = null, echoAt = 0, sentAt = 0, miss = 0;
    const echo = PREFIX + 'echo/' + Math.random().toString(36).slice(2, 14);
    // Tote Leitung erkennen: kleine Nachricht an mich selbst. Kommt sie zweimal nicht zurück -> trennen, dann wird neu verbunden.
    const beat = () => {
      const now = Date.now(), wait = miss || !echoAt || now - sentAt >= 15000 ? 4000 : 10000;   // nach dem Aufwachen schneller prüfen
      if (sentAt && now - sentAt < 15000) {   // sonst schlief die Seite (Handy gesperrt) -> nicht werten
        if (echoAt >= sentAt) miss = 0; else if (++miss >= 2) { drop(); return; }
      } else miss = 0;
      sentAt = now; client.publish(echo, new Uint8Array([1]));
      echoT = setTimeout(beat, wait);
    };
    const drop = () => { if (!ready) return; ready = false; clearInterval(ping); clearTimeout(echoT); try { ws.close(); } catch {} client.onClose?.(); };
    const fail = setTimeout(() => { try { ws.close(); } catch {} resolve(null); }, timeoutMs);
    const send = (p) => { if (ws.readyState === 1) ws.send(p); };
    const client = {
      url,
      get open() { return ready && ws.readyState === 1; },
      onClose: null,
      subscribe(topic, fn) {
        handlers.set(topic, fn);
        const id = pid++ & 0xffff || 1;
        send(packet(0x82, new Uint8Array([id >> 8, id & 255, ...str(topic), 0])));
      },
      // retain: Server merkt sich die letzte Nachricht (neue Zuhörer bekommen sie sofort)
      publish(topic, bytes, retain = false) {
        const t = str(topic), body = new Uint8Array(t.length + bytes.length);
        body.set(t); body.set(bytes, t.length);
        send(packet(retain ? 0x31 : 0x30, body));
      },
      unsubscribe(topic) {
        handlers.delete(topic);
        const id = pid++ & 0xffff || 1;
        send(packet(0xa2, new Uint8Array([id >> 8, id & 255, ...str(topic)])));
      },
      close() { clearInterval(ping); clearTimeout(echoT); try { send(new Uint8Array([0xe0, 0])); ws.close(); } catch {} },
    };
    ws.onopen = () => {
      const id = 'ar' + Math.random().toString(36).slice(2, 12);
      send(packet(0x10, new Uint8Array([...str('MQTT'), 4, 0x02, 0, 45, ...str(id)])));
    };
    ws.onmessage = (e) => {
      const add = new Uint8Array(e.data), nb = new Uint8Array(buf.length + add.length);
      nb.set(buf); nb.set(add, buf.length); buf = nb;
      // ganze Pakete aus dem Puffer lesen
      for (;;) {
        if (buf.length < 2) break;
        let mul = 1, len = 0, i = 1, d;
        do { if (i >= buf.length) return; d = buf[i++]; len += (d & 127) * mul; mul *= 128; } while (d & 128);
        if (buf.length < i + len) break;
        const type = buf[0] & 0xf0, kept = !!(buf[0] & 1), body = buf.slice(i, i + len);
        buf = buf.slice(i + len);
        if (type === 0x20) {   // CONNACK
          clearTimeout(fail);
          if (body[1] !== 0) { try { ws.close(); } catch {} resolve(null); return; }
          ready = true;
          ping = setInterval(() => send(new Uint8Array([0xc0, 0])), 20000);
          client.subscribe(echo, () => { echoAt = Date.now(); });
          beat();
          resolve(client);
        } else if (type === 0x30) {   // PUBLISH (QoS 0)
          const tl = (body[0] << 8) | body[1];
          const topic = dec.decode(body.slice(2, 2 + tl));
          const h = handlers.get(topic) || handlers.get(topic.slice(0, topic.lastIndexOf('/') + 1) + '+');   // '…/+' = alle darunter
          h?.(body.slice(2 + tl), topic, kept);   // kept = lag schon auf dem Server (nicht gerade eben geschickt)
        }
      }
    };
    ws.onerror = () => {};
    ws.onclose = () => { clearInterval(ping); clearTimeout(echoT); clearTimeout(fail); if (!ready) resolve(null); else { ready = false; client.onClose?.(); } };
  });
}

// ------------------------------------------------------------ Ausfallsicher: alle Server gleichzeitig
// Jede Nachricht geht über ALLE erreichbaren Server. Fällt einer aus, läuft alles über die anderen weiter,
// und der ausgefallene verbindet sich im Hintergrund von selbst neu.
// Weil dieselbe Nachricht so mehrfach (und evtl. in falscher Reihenfolge) ankommt, bekommt jede eine
// laufende Nummer: doppelte und veraltete werden beim Empfang verworfen.
function stamper() {
  const k = Math.random().toString(36).slice(2, 10);
  let n = 0;
  return (obj) => ({ ...obj, _k: k, _s: ++n });
}
function freshFilter() {
  const last = new Map();   // Absender-Kennung -> höchste gesehene Nummer
  return (msg) => {
    if (!msg || typeof msg !== 'object') return null;
    const { _k: k, _s: n } = msg;
    if (typeof k === 'string' && Number.isFinite(n)) {
      if (n <= (last.get(k) || 0)) return null;
      if (last.size > 300) last.clear();
      last.set(k, n);
    }
    delete msg._k; delete msg._s;
    return msg;
  };
}

// setup(client) wird für jede (neue) Verbindung aufgerufen, z. B. zum Abonnieren.
// onAllDown: alle Server sind länger als graceMs weg.
export function brokerPool(setup, { onAllDown = null, graceMs = 10000, urls = BROKERS } = {}) {
  const links = new Map();   // url -> client
  let closed = false, pending = urls.length, downT = null, resolveFirst;
  const first = new Promise((r) => (resolveFirst = r));
  const lost = () => {
    if (closed || links.size || downT) return;
    downT = setTimeout(() => { downT = null; if (!closed && !links.size) onAllDown?.(); }, graceMs);
  };
  const connect = async (url, retryMs, initial) => {
    if (closed) return;
    const m = await mqttConnect(url);
    if (closed) { m?.close(); return; }
    if (initial && --pending === 0 && !m && !links.size) resolveFirst(false);
    if (!m) { if (!initial || !links.size) lost(); setTimeout(() => connect(url, Math.min(60000, retryMs * 2), false), retryMs); return; }
    links.set(url, m);
    clearTimeout(downT); downT = null;
    try { setup(m); } catch (e) { console.warn('MQTT setup', e); }
    resolveFirst(true);
    m.onClose = () => {
      if (links.get(url) === m) links.delete(url);
      lost();
      setTimeout(() => connect(url, 5000, false), 1500);
    };
  };
  urls.forEach((u) => connect(u, 5000, true));
  return {
    first,                                    // true, sobald ein Server verbunden ist; false, wenn keiner beim Start klappt
    get open() { for (const l of links.values()) if (l.open) return true; return false; },
    get count() { return [...links.values()].filter((l) => l.open).length; },
    each(fn) { for (const l of links.values()) if (l.open) fn(l); },
    close() { closed = true; clearTimeout(downT); for (const l of links.values()) l.close(); links.clear(); },
  };
}

// ------------------------------------------------------------ Raum-Kanäle
// Host: hört und sendet auf allen Servern
export async function relayHost(code, onMsg) {
  const c = await codeCrypto(code);
  const stamp = stamper(), fresh = freshFilter();
  const pool = brokerPool((m) => {
    m.subscribe(c.topic + '/up', async (bytes) => { const msg = fresh(await c.open(bytes)); if (msg && typeof msg.from === 'string') onMsg(msg); });
  });
  return {
    get open() { return pool.open; },
    async send(obj) {
      if (!pool.open) return;
      const bytes = await c.seal(stamp(obj));
      pool.each((l) => l.publish(c.topic + '/down', bytes));
    },
    close() { pool.close(); },
  };
}

// Mitspieler: ebenfalls auf allen Servern (der Host hört auf allen) – fällt einer aus, geht's über die anderen weiter
export async function relayClient(code, onMsg) {
  const c = await codeCrypto(code);
  const stamp = stamper(), fresh = freshFilter();
  let onClose = null;
  const pool = brokerPool((m) => {
    m.subscribe(c.topic + '/down', async (bytes) => { const msg = fresh(await c.open(bytes)); if (msg) onMsg(msg); });
  }, { onAllDown: () => onClose?.(), graceMs: 30000 });
  if (!(await pool.first)) { pool.close(); return null; }
  return {
    get open() { return pool.open; },
    set onClose(fn) { onClose = fn; },
    async send(obj) {
      if (!pool.open) return;
      const bytes = await c.seal(stamp(obj));
      pool.each((l) => l.publish(c.topic + '/up', bytes));
    },
    close() { pool.close(); },
  };
}
