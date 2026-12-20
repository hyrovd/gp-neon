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
];
const PREFIX = 'apexrush-gpneon/v1/';

const enc = new TextEncoder(), dec = new TextDecoder();

// ------------------------------------------------------------ Schlüssel + Thema aus einem Code
// kind trennt die Verwendungen (Race-Code vs. Freundes-Code), damit gleiche Codes nie dasselbe Thema ergeben
export async function codeCrypto(code, kind = 'relay') {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode('apexrush-' + kind + '|' + code.toUpperCase()));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  // Thema = andere Prüfsumme (aus dem Thema kann man den Code nicht zurückrechnen)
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

export function mqttConnect(url, timeoutMs = 12000) {   // Mosquitto braucht manchmal ~7 s
  return new Promise((resolve) => {
    let ws;
    try { ws = new WebSocket(url, 'mqtt'); } catch { resolve(null); return; }
    ws.binaryType = 'arraybuffer';
    const handlers = new Map();   // topic -> fn(bytes)
    let buf = new Uint8Array(0), ready = false, pid = 1, ping = null;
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
      close() { clearInterval(ping); try { send(new Uint8Array([0xe0, 0])); ws.close(); } catch {} },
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
        const type = buf[0] & 0xf0, body = buf.slice(i, i + len);
        buf = buf.slice(i + len);
        if (type === 0x20) {   // CONNACK
          clearTimeout(fail);
          if (body[1] !== 0) { try { ws.close(); } catch {} resolve(null); return; }
          ready = true;
          ping = setInterval(() => send(new Uint8Array([0xc0, 0])), 20000);
          resolve(client);
        } else if (type === 0x30) {   // PUBLISH (QoS 0)
          const tl = (body[0] << 8) | body[1];
          const topic = dec.decode(body.slice(2, 2 + tl));
          handlers.get(topic)?.(body.slice(2 + tl));
        }
      }
    };
    ws.onerror = () => {};
    ws.onclose = () => { clearInterval(ping); clearTimeout(fail); if (!ready) resolve(null); else { ready = false; client.onClose?.(); } };
  });
}

// ------------------------------------------------------------ Raum-Kanäle
// Host: hört auf allen erreichbaren Servern (Mitspieler nehmen den ersten, der bei ihnen klappt)
export async function relayHost(code, onMsg) {
  const c = await codeCrypto(code);
  const links = [];
  let closed = false;
  BROKERS.forEach(async (url) => {
    const m = await mqttConnect(url);
    if (!m) return;
    if (closed) { m.close(); return; }
    m.subscribe(c.topic + '/up', async (bytes) => { const msg = await c.open(bytes); if (msg && typeof msg.from === 'string') onMsg(msg); });
    links.push(m);
  });
  return {
    async send(obj) {
      const open = links.filter((l) => l.open);
      if (!open.length) return;
      const bytes = await c.seal(obj);
      for (const l of open) l.publish(c.topic + '/down', bytes);
    },
    close() { closed = true; for (const l of links) l.close(); },
  };
}

// Mitspieler: alle Server gleichzeitig anfragen, der schnellste gewinnt (der Host hört auf allen)
export async function relayClient(code, onMsg) {
  const c = await codeCrypto(code);
  const m = await new Promise((resolve) => {
    let left = BROKERS.length, won = null;
    for (const url of BROKERS) mqttConnect(url).then((x) => {
      left--;
      if (x && !won) { won = x; resolve(x); }
      else if (x) x.close();
      if (!left && !won) resolve(null);
    });
  });
  if (!m) return null;
  m.subscribe(c.topic + '/down', async (bytes) => { const msg = await c.open(bytes); if (msg) onMsg(msg); });
  return {
    get open() { return m.open; },
    set onClose(fn) { m.onClose = fn; },
    async send(obj) { if (m.open) m.publish(c.topic + '/up', await c.seal(obj)); },
    close() { m.close(); },
  };
}
