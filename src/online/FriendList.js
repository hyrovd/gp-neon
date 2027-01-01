// Freundesliste: Freunde per Freundes-Code hinzufügen, sehen wer online ist, ins Race einladen.
// Läuft über dieselben öffentlichen Nachrichten-Server wie der Ersatz-Weg (Relay.js), alles verschlüsselt:
// - Mein Status ("im Menü", "fährt Ranked", offener Race-Code …) liegt unter einem Thema, das aus MEINEM
//   Freundes-Code berechnet wird. Nur wer meinen Code kennt, findet und entschlüsselt ihn.
// - Einladungen landen in meinem "Briefkasten" (ebenfalls aus meinem Code berechnet).
// - Wer meinen Code einträgt, schickt mir eine Freundschafts-Anfrage. Sie liegt als "gemerkte" Nachricht im Fach
//   <mein Thema>/r/<Absender> und wird zusätzlich wiederholt, bis ich antworte ("Annehmen"/"Ablehnen").
//   Bekommene und gesendete Anfragen stehen im Spielstand (save.friendReq), damit nichts verloren geht.
// - Der Status enthält ein kleines Profil (Name, Bild, Level, Rang, Auto-Farben, Statistik) für die Profil-Ansicht.
import { BROKERS, mqttConnect, codeCrypto } from './Relay.js?v=20270101133318';
import { writeSave, levelInfo } from '../utils/storage.js?v=20270101133318';
import { validAvatar } from '../utils/avatar.js?v=20270101133318';
import { rankOf } from '../race/Ranked.js?v=20270101133318';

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
    const fq = (this.game.save.friendReq ||= {});
    fq.in ||= []; fq.no ||= {};
    if (!fq.out) {
      // früher gingen Anfragen manchmal verloren -> für alle bisherigen Freunde einmal neu schicken
      fq.out = this.friends.map((f) => ({ code: f.code, name: f.name || '', at: f.added || Date.now(), state: 'wait' }));
      writeSave(this.game.save);
    }
    this.sentAt = new Map();     // code -> wann zuletzt geschickt
    // immer verbinden: sonst erreicht mich niemand, der mich gerade neu hinzufügt
    setTimeout(() => this.#start(), 1500);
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

  // Anfragen: bekommen / gesendet
  get requestsIn() { return this.game.save.friendReq.in; }
  get requestsOut() { return this.game.save.friendReq.out; }
  get newRequests() { return this.requestsIn.length; }
  get connected() { return this.links.some((l) => l.open); }

  isFriend(code) { return this.friends.some((f) => f.code === code); }

  add(raw, name = '', silent = false) {
    const code = normFriendCode(raw);
    if (code.length !== 6) throw new Error('Ein Freundes-Code hat 6 Zeichen.');
    const bad = [...code].filter((ch) => !CHARS.includes(ch));
    if (bad.length) throw new Error(`Diesen Code gibt es nicht: Freundes-Codes haben kein ${[...new Set(bad)].join(', ')}. Es gibt nur Buchstaben ohne I und O und die Zahlen 2–9 – schau nochmal genau hin.`);
    if (code === this.myCode) throw new Error('Das ist dein eigener Code.');
    if (this.friends.some((f) => f.code === code)) throw new Error('Den hast du schon hinzugefügt.');
    if (this.friends.length >= MAX_FRIENDS) throw new Error(`Höchstens ${MAX_FRIENDS} Freunde.`);
    this.friends.push({ code, name: String(name || '').slice(0, 16), added: Date.now() });
    writeSave(this.game.save);
    if (!this.started) this.#start(); else this.#watch(code).then(() => setTimeout(() => this.#ping([code]), 400));
    const q = this.game.save.friendReq;
    q.in = q.in.filter((r) => r.code !== code);
    delete q.no[code]; if (q.noAt) delete q.noAt[code];
    if (this.req?.code === code) this.req = null;
    if (silent) this.#answer(code, true);
    else {
      q.out = q.out.filter((r) => r.code !== code);
      q.out.unshift({ code, name: String(name || '').slice(0, 16), at: Date.now(), state: 'wait' });
      q.out.length = Math.min(q.out.length, 40);
      this.tries?.delete(code);
      this.#sendReq(code);
    }
    writeSave(this.game.save);
    this.#changed();
  }

  // Nachricht ins Anfrage-Fach des anderen legen. Der Server merkt sie sich (retain) – klappt das bei einem
  // Server nicht, hilft die Wiederholung, sobald beide gleichzeitig online sind.
  async #slot(code, msg) {
    const c = await this.#crypt(code), me = await this.#crypt(this.myCode);
    const bytes = await c.seal({ ...msg, from: this.myCode, name: this.#myName(), sent: Date.now() });
    const topic = c.topic + '/r/' + me.topic.split('/').pop();
    let sent = false;
    for (const l of this.links) if (l.open) {
      l.publish(topic, bytes, true);
      if (msg.t === 'req') l.publish(c.topic + '/i', bytes);   // ältere Spiel-Versionen hören nur hier
      sent = true;
    }
    return sent;
  }
  // erledigte Nachricht aus meinem Fach löschen (leere gemerkte Nachricht)
  async #clearSlot(code) {
    const c = await this.#crypt(code), me = await this.#crypt(this.myCode);
    for (const l of this.links) if (l.open) l.publish(me.topic + '/r/' + c.topic.split('/').pop(), new Uint8Array(0), true);
  }

  async #sendReq(code) {
    const o = this.requestsOut.find((r) => r.code === code);
    if (!o || o.state !== 'wait') return;
    this.sentAt.set(code, Date.now());
    // frisch verschickt und noch keine Antwort: nach 4, 10 und 25 s nochmal (falls ein Server sie verschluckt hat)
    const n = (this.tries ||= new Map()).get(code) || 0;
    if (n < 3) { this.tries.set(code, n + 1); setTimeout(() => this.#sendReq(code), [4000, 6000, 15000][n]); }
    if (!(await this.#slot(code, { t: 'req', at: o.at }))) this.sentAt.delete(code);   // keine Verbindung -> beim Verbinden nochmal
  }
  // Kennung (= Sendezeit beim Absender) der letzten Anfrage je Freund: unabhängig davon, ob die Uhren gleich gehen
  get #lastReq() { return (this.game.save.friendReq.last ||= {}); }
  #setNo(code) { const q = this.game.save.friendReq; q.no[code] = Date.now(); (q.noAt ||= {})[code] = this.#lastReq[code] ?? null; }
  #saidNo(code, raw, at) {
    const q = this.game.save.friendReq, no = q.no[code], id = q.noAt?.[code];
    if (!no) return false;
    // liegt die Kennung in der Zukunft, ging seine Uhr falsch: dann ist eine kleinere Zeit eine neue Anfrage
    return id != null ? raw === id || (raw < id && id < Date.now() + 60000) : at <= no || Date.now() - no < 30000;
  }

  async #answer(code, yes) {
    await this.#clearSlot(code);
    await this.#slot(code, { t: 'ans', yes: !!yes, at: Date.now(), re: this.#lastReq[code] });   // re = auf welche Anfrage
    if (yes) this.#publish();
  }

  #sendWaiting(minGap) {
    for (const r of this.requestsOut) if (r.state === 'wait' && Date.now() - (this.sentAt.get(r.code) || 0) > minGap) this.#sendReq(r.code);
  }

  // gesendete Anfrage hat eine Antwort
  #answered(code, yes, name = '') {
    const o = this.requestsOut.find((r) => r.code === code);
    if (!o || o.state === 'yes' || (o.state === 'no' && !yes)) return;
    o.state = yes ? 'yes' : 'no'; o.done = Date.now();
    if (name) o.name = String(name).slice(0, 16);
    writeSave(this.game.save);
    this.#changed();
  }

  // gesendete Anfrage zurückziehen (oder erledigte aus der Liste nehmen)
  withdraw(code) {
    const q = this.game.save.friendReq, o = q.out.find((r) => r.code === code);
    if (!o) return;
    q.out = q.out.filter((r) => r !== o);
    if (o.state === 'wait') { this.#slot(code, { t: 'wd', at: Date.now(), re: o.at }); this.remove(code); }
    writeSave(this.game.save);
    this.#changed();
  }

  // bekommene Anfrage beantworten
  answer(code, yes) {
    const q = this.game.save.friendReq, r = q.in.find((x) => x.code === code);
    if (!r) return;
    if (yes && !this.isFriend(code) && this.friends.length >= MAX_FRIENDS) throw new Error(`Höchstens ${MAX_FRIENDS} Freunde.`);
    q.in = q.in.filter((x) => x.code !== code);
    if (this.req?.code === code) this.req = null;
    if (yes) { if (!this.isFriend(code)) this.add(code, r.name, true); else this.#answer(code, true); }
    else { this.#setNo(code); this.#answer(code, false); }
    writeSave(this.game.save);
    this.#changed();
  }

  remove(code) {
    const i = this.friends.findIndex((f) => f.code === code);
    if (i < 0) return;
    this.friends.splice(i, 1);
    const q = this.game.save.friendReq;
    const open = q.out.find((o) => o.code === code && o.state === 'wait');
    if (open) this.#slot(code, { t: 'wd', at: Date.now(), re: open.at });
    q.out = q.out.filter((o) => o.code !== code);
    this.#setNo(code);   // alte Anfragen von ihm nicht mehr zeigen (eine neue schon)
    writeSave(this.game.save);
    this.crypt.get(code)?.then((c) => { if (!this.isFriend(code)) for (const l of this.links) l.unsubscribe(c.topic + '/s'); }).catch(() => {});
    this.status.delete(code);
    this.#changed();
  }

  // Einladung in den Briefkasten eines Freundes legen
  async sendInvite(code, room, mode = 'race') {
    if (!this.connected) return false;
    const c = await this.#crypt(code);
    const bytes = await c.seal({ t: 'inv', from: this.myCode, name: this.#myName(), room, mode, at: Date.now() });
    for (const l of this.links) if (l.open) l.publish(c.topic + '/i', bytes);
    return this.links.some((l) => l.open);
  }

  dismissInvite() { this.invite = null; this.#changed(); }

  // Freundschafts-Anfrage merken und als Meldung zeigen (aus der Lobby, per Code oder aus dem QR-Link)
  request(code, name, src = 'lobby', at = Date.now()) {
    code = normFriendCode(code);
    if (code.length !== 6 || code === this.myCode || this.isFriend(code)) return;
    name = String(name || '').slice(0, 16);
    if (src !== 'qr') {
      const q = this.game.save.friendReq, old = q.in.find((r) => r.code === code);
      if (old) { if (name && old.name !== name) { old.name = name; writeSave(this.game.save); this.#changed(); } return; }
      q.in.unshift({ code, name, at, src });
      q.in.length = Math.min(q.in.length, 40);
      writeSave(this.game.save);
    }
    this.req = { code, name, src, at: Date.now() };
    this.#changed();
  }
  // Meldung ausblenden – die Anfrage bleibt unter "Anfragen"
  hideRequest() { this.req = null; this.#changed(); }
  answerRequest(yes) {
    const r = this.req;
    this.req = null;
    if (r?.src === 'qr') { if (yes) try { this.add(r.code, r.name); } catch {} }
    else if (r) try { this.answer(r.code, yes); } catch {}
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

  // kleines Profil für Freunde (nur Spiel-Sachen, nichts Persönliches)
  // Das Profilbild kommt nur mit, wenn es gebraucht wird (Antwort auf einen Freund oder neu gewählt)
  #profile(withAv = false) {
    const g = this.game, sv = g.save, st = sv.stats || {};
    let car = {};
    try { const i = g.playerCarInfo(), c = i.livery || i.colors || {}; car = { car: String(i.name || '').slice(0, 24), c: [c.primary, c.secondary, c.accent].map((x) => (/^#[0-9a-f]{6}$/i.test(x || '') ? x : '#888888')) }; } catch {}
    return {
      lv: levelInfo(sv.profile?.xp || 0).level, num: sv.profile?.number || 1, ...(withAv ? { av: validAvatar(sv.profile?.avatar) || null } : {}), ...car,
      s: { races: st.races | 0, wins: st.wins | 0, pod: st.podiums | 0, km: Math.round(st.km || 0), top: Math.round(st.topSpeed || 0) },
      pl: sv.pursuit?.level || 0, fr: this.friends.length,
    };
  }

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

  // Zwei Nachrichten: Auf dem Server gemerkt (retain) wird nur eine kleine Fassung OHNE Bild, Race-Code und Strecke.
  // Der volle Status geht nur an Freunde, die gerade verbunden sind, und wird nirgends gespeichert.
  // keep = Verbindungen, auf denen die gemerkte Fassung (neu) abgelegt wird – überschreibt auch alte Einträge mit Bild
  async #publish(offline = false, { av = false, keep = offline ? this.links : [] } = {}) {
    if (!this.started) return;
    const me = await this.#crypt(this.myCode);
    const rk = this.game.save.ranked?.played ? rankOf(this.game.save.ranked.rp) : null;
    const at = Date.now(), base = { t: 'st', name: this.#myName(), ...(rk ? { rank: rk.step } : {}) };
    if (keep.length) {
      const bytes = await me.seal({ ...base, pf: this.#profile(), state: offline ? 'offline' : 'menu', min: 1, at });
      for (const l of keep) if (l.open) l.publish(me.topic + '/s', bytes, true);
    }
    if (offline) return;
    const pic = this.game.save.profile?.avatar || null, withAv = av || pic !== this.sentAv;
    this.sentAv = pic;
    // at + 1: gilt auch bei älteren Versionen als neuer als die kleine Fassung
    const bytes = await me.seal({ ...base, pf: this.#profile(withAv), ...this.#myState(), at: at + 1 });
    for (const l of this.links) if (l.open) l.publish(me.topic + '/s', bytes);
  }

  async #watch(code) {
    const c = await this.#crypt(code);
    for (const l of this.links) if (l.open) l.subscribe(c.topic + '/s', (b, t, kept) => this.#onStatus(code, c, b, kept));
  }

  async #onStatus(code, c, bytes, kept = false) {
    const got = Date.now(), m = await c.open(bytes);
    if (!m || m.t !== 'st' || !this.isFriend(code)) return;
    // Die Uhr des Freundes kann falsch gehen: "online" zählt ab der Ankunft bei mir. Gemerkte Nachrichten sagen nur,
    // wie er zuletzt war – ist er wirklich da, antwortet er sofort auf mein "Bist du da?".
    const at = Number(m.at) || 0, live = !kept, old = this.status.get(code);
    const seen = live ? got : Math.min(at, got - ONLINE_MS);
    // zwei Server: neuere gewinnt (verglichen wird nur die Uhr des Freundes mit sich selbst)
    if (old && (live ? old.live && old.at > at && old.at - at < 60000 : old.live || old.at > at)) return;
    const name = String(m.name || '').slice(0, 16), was = this.isOnline(code);
    this.status.set(code, {
      name, seen, at, live,
      state: ['menu', 'room', 'race', 'ranked', 'friendsRace', 'offline'].includes(m.state) ? m.state : 'menu',
      track: String(m.track || '').slice(0, 24),
      room: /^[A-Z0-9]{5}$/.test(m.room || '') ? m.room : null,
      rank: Number.isInteger(m.rank) && m.rank >= 0 && m.rank < 16 ? m.rank : null,
      pf: cleanProfile(m.pf, old?.pf),
    });
    // er ist gerade online und hat noch nicht geantwortet -> Anfrage jetzt nochmal schicken
    if (m.state !== 'offline' && live && Date.now() - (this.sentAt.get(code) || 0) > 2000) this.#sendReq(code);
    const f = this.friends.find((x) => x.code === code);
    // gerade online gekommen (nicht gleich beim eigenen Start melden)
    this.bornAt ??= Date.now(); if (f && !was && this.isOnline(code) && Date.now() - this.bornAt > 12000 && Date.now() - (this.hello?.[code] || 0) > 5 * 60000) { (this.hello ||= {})[code] = Date.now(); this.cameOn = { code, name: name || f.name || 'Ein Freund', at: Date.now() }; }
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
    if (m?.t === 'req') return this.#onReq(m);
    if (m?.t === 'ping') {
      // wer mich anpingt, hat mich als Freund -> meine Anfrage an ihn ist damit beantwortet
      this.#answered(normFriendCode(m.from), true);
      // nur Freunden antworten, und höchstens alle 4 s
      if (this.isFriend(normFriendCode(m.from)) && !this.pongT) {
        this.pongT = setTimeout(() => { this.pongT = null; this.lastPong = Date.now(); this.#publish(false, { av: true }); }, Math.max(0, 4000 - (Date.now() - (this.lastPong || 0))));
      }
      return;
    }
    if (!m || m.t !== 'inv' || !/^[A-Z0-9]{5}$/.test(m.room || '')) return;
    const from = normFriendCode(m.from);
    // nur Einladungen von Leuten, die ich selbst als Freund eingetragen habe (kein Spam von Fremden)
    if (!this.friends.some((f) => f.code === from)) return;
    // dieselbe Einladung kommt über mehrere Server an -> nur einmal zeigen (Einladungen werden nie auf dem Server gemerkt)
    const key = `${from}|${m.room}|${m.at}`, had = (this.invSeen ||= new Set());
    if (had.has(key)) return;
    if (had.size > 100) had.clear();
    had.add(key);
    this.invite = { from, name: String(m.name || 'Ein Freund').slice(0, 16), room: m.room, mode: ['race', 'hotlap', 'knockout', 'coup', 'life', 'street'].includes(m.mode) ? m.mode : 'race', at: Date.now() };
    this.#changed();
  }

  #onReq(m) {
    const from = normFriendCode(m.from), raw = Number(m.at) || 0, at = Math.min(Date.now(), raw);
    if (from.length !== 6 || from === this.myCode || Date.now() - at > 60 * 24 * 3600e3) return;
    const said = (this.saidAt ||= new Map());
    // spät ankommende ältere Anfrage nicht über eine neuere schreiben
    const last = this.#lastReq;
    if (Object.keys(last).length > 200) for (const k of Object.keys(last)) delete last[k];
    if (last[from] == null || raw > last[from] || last[from] > Date.now() + 60000) { last[from] = raw; writeSave(this.game.save); }
    if (this.isFriend(from) || this.#saidNo(from, raw, at)) {   // schon Freunde oder schon abgelehnt -> nochmal antworten (höchstens alle 5 s)
      if (Date.now() - (said.get(from) || 0) > 5000) { said.set(from, Date.now()); this.#answer(from, this.isFriend(from)); }
      return;
    }
    this.request(from, m.name, 'code', at);
  }

  // Mein Anfrage-Fach: Anfragen, Antworten und zurückgezogene Anfragen
  async #onSlot(bytes, me) {
    if (!bytes.length) return;
    const m = await me.open(bytes);
    const from = normFriendCode(m?.from);
    if (!m || from.length !== 6) return;
    if (m.t === 'req') return this.#onReq(m);
    if (m.t === 'ans') {
      const o = this.requestsOut.find((r) => r.code === from);
      if (o && (m.re != null ? m.re === o.at : Number(m.at) >= o.at - 60000)) this.#answered(from, !!m.yes, m.name);
      this.#clearSlot(from);
    }
    if (m.t === 'wd') {
      const q = this.game.save.friendReq, r = q.in.find((x) => x.code === from);
      if (r && (m.re != null && this.#lastReq[from] != null ? m.re >= this.#lastReq[from] : Number(m.at) >= r.at)) {
        q.in = q.in.filter((x) => x !== r);
        if (this.req?.code === from) this.req = null;
        writeSave(this.game.save);
        this.#changed();
      }
      this.#clearSlot(from);
    }
  }

  async #start() {
    if (this.started) return;
    this.started = true;
    const me = await this.#crypt(this.myCode);
    BROKERS.forEach((url) => this.#reconnect(url));
    this.beat = setInterval(() => {
      this.#publish();
      this.#sendWaiting(60000);
    }, BEAT_MS);
  }

  // Verbinden und verbunden bleiben. Klappt es nicht, bald nochmal: 3 s, 6 s, 12 s … höchstens 30 s
  async #reconnect(url, gap = 3000) {
    if (this.links.some((l) => l.url === url)) return;
    const me = await this.#crypt(this.myCode);
    const l = await mqttConnect(url);
    if (!l) { setTimeout(() => this.#reconnect(url, Math.min(30000, gap * 2)), gap); return; }
    this.links.push(l);
    l.onClose = () => { this.links = this.links.filter((x) => x !== l); setTimeout(() => this.#reconnect(url), 1000); };
    l.subscribe(me.topic + '/i', (b) => this.#onInvite(b, me));
    l.subscribe(me.topic + '/r/+', (b) => this.#onSlot(b, me));
    for (const f of this.friends) { const c = await this.#crypt(f.code); l.subscribe(c.topic + '/s', (b, t, kept) => this.#onStatus(f.code, c, b, kept)); }
    this.#publish(false, { av: true, keep: [l] });
    setTimeout(() => this.#ping(this.friends.map((f) => f.code)), 600);
    setTimeout(() => this.#sendWaiting(0), 1500);   // jeder Server bekommt die offenen Anfragen
    this.#changed();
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

// Profil eines Freundes prüfen (kommt von außen)
// alt = was ich schon habe: fehlt das Bild in der Nachricht, bleibt das bisherige
function cleanProfile(p, alt = null) {
  if (!p || typeof p !== 'object') return null;
  const n = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
  const s = p.s || {};
  return {
    lv: n(p.lv, 999), num: Math.max(1, n(p.num, 99)), av: 'av' in p ? validAvatar(p.av) : alt?.av || null, car: String(p.car || '').slice(0, 24),
    c: Array.isArray(p.c) ? p.c.slice(0, 3).map((x) => (/^#[0-9a-f]{6}$/i.test(x || '') ? x : '#888888')) : null,
    s: { races: n(s.races, 1e6), wins: n(s.wins, 1e6), pod: n(s.pod, 1e6), km: n(s.km, 1e8), top: n(s.top, 999) },
    pl: n(p.pl, 999), fr: n(p.fr, 99),
  };
}
