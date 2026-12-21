// Freundesliste: Freunde per Freundes-Code hinzufügen, sehen wer online ist, ins Race einladen.
// Läuft über dieselben öffentlichen Nachrichten-Server wie der Ersatz-Weg (Relay.js), alles verschlüsselt:
// - Mein Status ("im Menü", "fährt Ranked", offener Race-Code …) liegt unter einem Thema, das aus MEINEM
//   Freundes-Code berechnet wird. Nur wer meinen Code kennt, findet und entschlüsselt ihn.
// - Einladungen landen in meinem "Briefkasten" (ebenfalls aus meinem Code berechnet).
// Datenschutz: Erst wenn man mindestens einen Freund eingetragen hat, verbindet sich das Spiel überhaupt.
import { BROKERS, mqttConnect, codeCrypto } from './Relay.js?v=20261221210525';
import { writeSave } from '../utils/storage.js?v=20261221210525';
import { rankOf } from '../race/Ranked.js?v=20261221210525';

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BEAT_MS = 25000;        // "bin online" alle 25 s
const ONLINE_MS = 75000;      // länger nichts gehört = offline
const MAX_FRIENDS = 30;

export const normFriendCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
export const fmtFriendCode = (c) => (c ? c.slice(0, 3) + '-' + c.slice(3) : '');

export class FriendList {
  constructor(game) {
    this.game = game;
    this.status = new Map();     // code -> { name, state, track, room, seen }
    this.links = [];             // verbundene Server
    this.crypt = new Map();      // code -> { topic, seal, open }
    this.listeners = new Set();
    this.invite = null;          // zuletzt bekommene Einladung
    this.started = false;
    if (!this.game.save.friendCode) {
      let c = '';
      const r = crypto.getRandomValues(new Uint8Array(6));
      for (const b of r) c += CHARS[b % CHARS.length];
      this.game.save.friendCode = c;
      writeSave(this.game.save);
    }
    if (this.friends.length) this.#start();
    // Mit der Handy-Kamera den Freundes-QR gescannt -> Spiel öffnet sich mit ?f=CODE -> fragen
    try {
      const u = new URL(location.href), qf = normFriendCode(u.searchParams.get('f'));
      if (u.searchParams.has('f')) { u.searchParams.delete('f'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); }
      if (qf.length === 6) setTimeout(() => this.request(qf, '', 'qr'), 2500);
    } catch {}
    // alle paar Sekunden: Online-Anzeige aktualisieren (offline werden passiert ohne Nachricht)
    setInterval(() => { if (this.started) this.#changed(); }, 15000);
    addEventListener('pagehide', () => this.#publish(true));
  }

  get myCode() { return this.game.save.friendCode; }
  get friends() { return (this.game.save.friends ||= []); }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  #changed() { for (const fn of this.listeners) try { fn(); } catch {} }

  isOnline(code) {
    const s = this.status.get(code);
    return !!s && s.state !== 'offline' && Date.now() - s.seen < ONLINE_MS;
  }
  info(code) { return this.status.get(code) || null; }
  get onlineCount() { return this.friends.filter((f) => this.isOnline(f.code)).length; }

  isFriend(code) { return this.friends.some((f) => f.code === code); }

  add(raw, name = '') {
    const code = normFriendCode(raw);
    if (code.length !== 6) throw new Error('Ein Freundes-Code hat 6 Zeichen.');
    if (code === this.myCode) throw new Error('Das ist dein eigener Code.');
    if (this.friends.some((f) => f.code === code)) throw new Error('Den hast du schon hinzugefügt.');
    if (this.friends.length >= MAX_FRIENDS) throw new Error(`Höchstens ${MAX_FRIENDS} Freunde.`);
    this.friends.push({ code, name: String(name || '').slice(0, 16), added: Date.now() });
    writeSave(this.game.save);
    if (!this.started) this.#start(); else this.#watch(code).then(() => setTimeout(() => this.#ping([code]), 400));
    this.#changed();
  }

  remove(code) {
    const i = this.friends.findIndex((f) => f.code === code);
    if (i < 0) return;
    this.friends.splice(i, 1);
    writeSave(this.game.save);
    this.crypt.get(code) && this.links.forEach((l) => l.unsubscribe(this.crypt.get(code).topic + '/s'));
    this.status.delete(code);
    this.#changed();
  }

  // Einladung in den Briefkasten eines Freundes legen
  async sendInvite(code, room) {
    const c = await this.#crypt(code);
    const bytes = await c.seal({ t: 'inv', from: this.myCode, name: this.#myName(), room, at: Date.now() });
    for (const l of this.links) if (l.open) l.publish(c.topic + '/i', bytes);
    return this.links.some((l) => l.open);
  }

  dismissInvite() { this.invite = null; this.#changed(); }

  // Freundschafts-Anfrage von jemandem aus derselben Lobby (kommt über den Raum, nicht über die Server)
  request(code, name, src = 'lobby') {
    code = normFriendCode(code);
    if (code.length !== 6 || code === this.myCode || this.isFriend(code)) return;
    this.req = { code, name: String(name || '').slice(0, 16), src, at: Date.now() };
    this.#changed();
  }
  answerRequest(yes) {
    const r = this.req;
    this.req = null;
    if (yes && r && !this.isFriend(r.code)) try { this.add(r.code, r.name); } catch {}
    this.#changed();
  }

  // vom Spiel aufgerufen, wenn sich mein Zustand ändert (Menü/Rennen/Raum)
  poke() {
    if (!this.started) return;
    clearTimeout(this.pokeT);
    this.pokeT = setTimeout(() => this.#publish(), 800);
  }

  // ------------------------------------------------------------ intern
  #myName() { return String(this.game.save.profile?.name || 'Rookie').slice(0, 16); }

  #crypt(code) {
    if (!this.crypt.has(code)) this.crypt.set(code, codeCrypto(code, 'friend'));
    return this.crypt.get(code);
  }

  #myState() {
    const g = this.game, fr = g.friends;
    if (fr?.inRoom) return { state: 'room', room: fr.code };
    if (g.inMenu || !g.race) return { state: 'menu' };
    const track = g.track?.layout?.short || g.track?.layout?.name || '';
    return { state: g.raceOptions?.ranked ? 'ranked' : g.mode === 'friends' ? 'friendsRace' : 'race', track: String(track).slice(0, 24) };
  }

  async #publish(offline = false) {
    if (!this.started) return;
    const me = await this.#crypt(this.myCode);
    const rk = this.game.save.ranked?.played ? rankOf(this.game.save.ranked.rp) : null;
    const bytes = await me.seal({ t: 'st', name: this.#myName(), ...(rk ? { rank: rk.step } : {}), ...(offline ? { state: 'offline' } : this.#myState()), at: Date.now() });
    for (const l of this.links) if (l.open) l.publish(me.topic + '/s', bytes, true);
  }

  async #watch(code) {
    const c = await this.#crypt(code);
    for (const l of this.links) if (l.open) l.subscribe(c.topic + '/s', (b) => this.#onStatus(code, c, b));
  }

  async #onStatus(code, c, bytes) {
    const m = await c.open(bytes);
    if (!m || m.t !== 'st') return;
    const seen = Math.min(Date.now(), Number(m.at) || 0);   // alte (gemerkte) Nachricht = lange her
    const old = this.status.get(code);
    if (old && old.seen > seen) return;                      // zwei Server: neuere gewinnt
    const name = String(m.name || '').slice(0, 16);
    this.status.set(code, {
      name, seen,
      state: ['menu', 'room', 'race', 'ranked', 'friendsRace', 'offline'].includes(m.state) ? m.state : 'menu',
      track: String(m.track || '').slice(0, 24),
      room: /^[A-Z0-9]{5}$/.test(m.room || '') ? m.room : null,
      rank: Number.isInteger(m.rank) && m.rank >= 0 && m.rank < 16 ? m.rank : null,
    });
    const f = this.friends.find((x) => x.code === code);
    if (f && name && f.name !== name) { f.name = name; writeSave(this.game.save); }
    this.#changed();
  }

  // "Bist du da?" an alle Freunde: wer online ist, antwortet sofort mit seinem Status
  // (nicht jeder Server merkt sich die letzte Nachricht)
  async #ping(codes) {
    const bytes = new Map();
    for (const code of codes) {
      const c = await this.#crypt(code);
      bytes.set(code, [c.topic + '/i', await c.seal({ t: 'ping', from: this.myCode, at: Date.now() })]);
    }
    for (const l of this.links) if (l.open) for (const [topic, b] of bytes.values()) l.publish(topic, b);
  }

  async #onInvite(bytes, me) {
    const m = await me.open(bytes);
    if (m?.t === 'ping') {
      // nur Freunden antworten, und höchstens alle 4 s
      if (this.friends.some((f) => f.code === normFriendCode(m.from)) && Date.now() - (this.lastPong || 0) > 4000) { this.lastPong = Date.now(); this.#publish(); }
      return;
    }
    if (!m || m.t !== 'inv' || !/^[A-Z0-9]{5}$/.test(m.room || '')) return;
    if (Date.now() - (Number(m.at) || 0) > 5 * 60000) return;   // alte Einladung
    const from = normFriendCode(m.from);
    // nur Einladungen von Leuten, die ich selbst als Freund eingetragen habe (kein Spam von Fremden)
    if (!this.friends.some((f) => f.code === from)) return;
    this.invite = { from, name: String(m.name || 'Ein Freund').slice(0, 16), room: m.room, at: Date.now() };
    this.#changed();
  }

  async #start() {
    if (this.started) return;
    this.started = true;
    const me = await this.#crypt(this.myCode);
    BROKERS.forEach(async (url) => {
      const l = await mqttConnect(url);
      if (!l) { setTimeout(() => this.#reconnect(url), 15000); return; }   // Server gerade weg -> später nochmal
      this.links.push(l);
      l.onClose = () => { this.links = this.links.filter((x) => x !== l); setTimeout(() => this.#reconnect(url), 5000); };
      l.subscribe(me.topic + '/i', (b) => this.#onInvite(b, me));
      for (const f of this.friends) {
        const c = await this.#crypt(f.code);
        l.subscribe(c.topic + '/s', (b) => this.#onStatus(f.code, c, b));
      }
      this.#publish();
      setTimeout(() => this.#ping(this.friends.map((f) => f.code)), 600);
    });
    this.beat = setInterval(() => this.#publish(), BEAT_MS);
  }

  async #reconnect(url) {
    if (this.links.some((l) => l.url === url)) return;
    const me = await this.#crypt(this.myCode);
    const l = await mqttConnect(url);
    if (!l) { setTimeout(() => this.#reconnect(url), 30000); return; }
    this.links.push(l);
    l.onClose = () => { this.links = this.links.filter((x) => x !== l); setTimeout(() => this.#reconnect(url), 5000); };
    l.subscribe(me.topic + '/i', (b) => this.#onInvite(b, me));
    for (const f of this.friends) { const c = await this.#crypt(f.code); l.subscribe(c.topic + '/s', (b) => this.#onStatus(f.code, c, b)); }
    this.#publish();
    setTimeout(() => this.#ping(this.friends.map((f) => f.code)), 600);
  }
}

// Text für die Anzeige
export function friendStateText(s) {
  if (!s) return 'offline';
  return {
    menu: 'Im Menü', room: 'Im Freunde-Raum', race: s.track ? `Fährt · ${s.track}` : 'Fährt ein Rennen',
    ranked: 'Fährt Ranked', friendsRace: 'Fährt mit Freunden', offline: 'offline',
  }[s.state] || 'online';
}

// Rang eines Freundes (aus der Stufe 0–15) -> { name, color } oder null
export function friendRank(s) {
  if (!s || s.rank == null) return null;
  const r = rankOf(s.rank * 100);
  return { name: r.name, color: r.tier.color };
}
