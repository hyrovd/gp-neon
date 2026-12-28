// Spielstand von einem Gerät aufs andere bringen (z. B. Computer -> Handy).
// Weg 1: direkt per Code (Browser zu Browser, wie der Freunde-Modus).
// Weg 2: als Datei sichern und auf dem anderen Gerät laden.
// Übertragen werden Spielstand und Geister-Runden, NICHT die Einstellungen (Handy und PC brauchen andere).
import { loadPeerJS } from './peerjs.js?v=20261228220001';
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ALLOWED = /^f1spiel\.(save\.v1|ghost\.[A-Za-z0-9_-]{1,40})$/;
const MAX_BYTES = 2_000_000;

// Alles, was übertragen wird
export function collectSave() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (ALLOWED.test(k)) data[k] = localStorage.getItem(k);
  }
  return { app: 'gp-neon', version: 1, created: new Date().toISOString(), data };
}

// Empfangenen Spielstand prüfen (nur erlaubte Schlüssel, gültiges JSON)
export function validateSave(pkg) {
  if (!pkg || pkg.app !== 'gp-neon' || typeof pkg.data !== 'object') throw new Error('Das ist kein Apex-Rush-Spielstand.');
  const out = {};
  let size = 0;
  for (const [k, v] of Object.entries(pkg.data)) {
    if (!ALLOWED.test(k) || typeof v !== 'string') continue;
    size += v.length;
    JSON.parse(v);
    out[k] = v;
  }
  if (size > MAX_BYTES) throw new Error('Spielstand ist zu groß.');
  if (!out['f1spiel.save.v1']) throw new Error('Im Spielstand fehlt der Fortschritt.');
  const s = JSON.parse(out['f1spiel.save.v1']);
  if (typeof s !== 'object' || s === null || typeof s.coins !== 'number') throw new Error('Spielstand ist beschädigt.');
  return { data: out, summary: { coins: s.coins, cars: (s.ownedCars || []).length, name: String(s.profile?.name || 'Rookie').slice(0, 16), level: s.profile?.xp || 0 } };
}

export function applySave(valid) {
  for (const k of Object.keys(localStorage)) if (/^f1spiel\.ghost\./.test(k)) localStorage.removeItem(k);
  for (const [k, v] of Object.entries(valid.data)) localStorage.setItem(k, v);
}

// ------------------------------------------------------------ per Code

// Sender: zeigt einen Code und wartet, bis ein Gerät ihn abholt
export async function startSending(onStatus) {
  const Peer = await loadPeerJS();
  let peer, code;
  for (let tries = 0; tries < 4; tries++) {
    code = '';
    for (let i = 0; i < 6; i++) code += CHARS[(Math.random() * CHARS.length) | 0];
    peer = new Peer('gpneon-save-' + code.toLowerCase(), { debug: 0 });
    const ok = await new Promise((res) => {
      peer.on('open', () => res(true));
      peer.on('error', (e) => res(e?.type === 'unavailable-id' ? false : 'err'));
    });
    if (ok === true) break;
    peer.destroy();
    if (ok === 'err') throw new Error('Keine Verbindung zum Vermittlungsdienst.');
  }
  peer.on('connection', (conn) => {
    conn.on('open', () => {
      onStatus?.('sending');
      const pkg = collectSave();
      // ältere Version am anderen Gerät ('json'): große Pakete gehen dort nicht -> dann ohne Geister-Runden
      if (conn.serialization === 'json' && JSON.stringify(pkg).length > 15000) for (const k of Object.keys(pkg.data)) if (k.startsWith('f1spiel.ghost.')) delete pkg.data[k];
      conn.send(pkg);
    });
    conn.on('data', (msg) => { if (msg?.t === 'ok') onStatus?.('done'); });
  });
  return { code, stop: () => peer.destroy() };
}

// Empfänger: holt den Spielstand mit dem Code ab
export async function receive(code) {
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) throw new Error('Der Code hat 6 Zeichen.');
  const Peer = await loadPeerJS();
  const peer = new Peer({ debug: 0 });
  try {
    await new Promise((res, rej) => { peer.on('open', res); peer.on('error', () => rej(new Error('Keine Verbindung zum Vermittlungsdienst.'))); });
    const conn = peer.connect('gpneon-save-' + code.toLowerCase(), { reliable: true });
    const pkg = await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('Kein Gerät mit diesem Code gefunden. Ist der Code am anderen Gerät noch offen?')), 15000);
      peer.on('error', (e) => { clearTimeout(t); rej(new Error(e?.type === 'peer-unavailable' ? 'Kein Gerät mit diesem Code gefunden.' : 'Verbindung fehlgeschlagen.')); });
      conn.on('data', (d) => { clearTimeout(t); try { conn.send({ t: 'ok' }); } catch {} res(d); });
    });
    return validateSave(pkg);
  } finally {
    setTimeout(() => peer.destroy(), 800);
  }
}

// ------------------------------------------------------------ als Datei

export function downloadSave() {
  const blob = new Blob([JSON.stringify(collectSave())], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `apex-rush-spielstand-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export async function readSaveFile(file) {
  if (!file || file.size > MAX_BYTES * 2) throw new Error('Datei ist zu groß.');
  let pkg;
  try { pkg = JSON.parse(await file.text()); } catch { throw new Error('Die Datei ist kein Spielstand.'); }
  return validateSave(pkg);
}
