import { validAvatar } from '../utils/avatar.js?v=20261228145448';
import * as THREE from 'three';
import { createCarModel, bakeStatic } from '../car/CarModel.js?v=20261228145448';
import { lanRoomService } from './LanRoom.js?v=20261228145448';
import { p2pRoomService } from './P2PRoom.js?v=20261228145448';
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20261228145448';
import { registerSharedTrack } from '../track/CustomTracks.js?v=20261228145448';
import { TIMES, WEATHER } from '../world/Environment.js?v=20261228145448';
import { gtLook } from '../progress/ChaseTuning.js?v=20261228145448';
import { resolveCollisions } from '../race/Collisions.js?v=20261228145448';

// Zeit vom Startsignal bis "Ampel aus": Kameraflug (~4 s) + Startampel (5,6 s)
export const LIGHTS_SEQ = 5.6;
export const EMOTES = ['👍', '🔥', '😂', '😎', '🏁', '👋'];
const HORNS = ['classic', 'beep', 'truck', 'clown', 'air', 'siren', 'duck', 'retro', 'ship', 'champ', 'laser'];
const START_DELAY = 9800;

// Einstellungen vom Host nie blind übernehmen: nur bekannte Werte, sonst Standard
function cleanLobby(l) {
  const o = l && typeof l === 'object' ? l : {};
  const own = (obj, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k);
  // Eigene Strecke des Hosts: Punkte streng prüfen und unter Inhalts-ID anmelden
  let shared = null;
  if (o.custom && typeof o.track === 'string' && o.track.startsWith('frc')) shared = registerSharedTrack(o.custom);
  const builtIn = own(TRACK_LAYOUTS, o.track) && !TRACK_LAYOUTS[o.track].custom;
  return {
    track: shared ? shared.id : builtIn ? o.track : 'neonRing',
    ...(shared ? { custom: shared.custom } : {}),
    laps: Math.max(1, Math.min(10, Math.round(Number(o.laps) || 3))),
    fmode: ['race', 'hotlap', 'knockout', 'coup', 'life', 'street'].includes(o.fmode) ? o.fmode : 'race', stype: o.stype === 'drift' ? 'drift' : 'race', splace: ['berg', 'hafen'].includes(o.splace) ? o.splace : 'neon', city: o.city === 'follower' ? 'follower' : 'big', stadt: !!o.stadt,   // Freies Leben zu zweit: welche Stadt
   
    coup: Math.max(1, Math.min(3, Math.round(Number(o.coup) || 1))), diff: Math.max(0, Math.min(3, Math.round(Number(o.diff ?? 1) || 0))),   // Coup zu zweit
    dur: [2, 3, 5].includes(Number(o.dur)) ? Number(o.dur) : 3,
    time: own(TIMES, o.time) ? o.time : 'day',
    weather: own(WEATHER, o.weather) ? o.weather : 'clear',
  };
}

// Freunde-Modus: Rennen mit Code. Läuft über den "room"-Dienst von claude.ai:
// Jeder Spieler teilt nur seinen eigenen Zustand (Name, Auto, Position) als "presence".
// Der Ersteller (Host) startet das Rennen, alle anderen starten, sobald sie das sehen.
// Lokal (ohne claude.ai) ist der Modus nicht verfügbar – alles andere läuft normal.
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SEND_RATE = 1 / 12;   // Position 12x pro Sekunde senden

export function normalizeCode(v) {
  return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

export class Friends {
  constructor(game) {
    this.game = game;
    this.room = null;        // Lobby-Dienst (null = nicht verfügbar)
    this.r = null;           // beigetretener Raum
    this.code = null;
    this.peers = [];
    this.lastGo = 0;
    this.joinN = 0;          // laufende Nummer: nur der neueste Beitritt gilt
    this.results = new Map(); // peer -> letzter Stand in diesem Rennen (bleibt, wenn er schon in der Lobby ist)
    this.remote = new Map(); // peer -> { model, pos, yaw, target }
    this.sendT = 0;
    this.listeners = new Set();
    this.ready = this.#init();
  }

  // Verbindung zum Raum-Dienst. Kann eine Weile dauern (bis über 1 Minute) -> ohne Zeitlimit warten.
  // status: 'connecting' | 'ok' | 'local' (WLAN-/lokale Version) | 'denied' (claude.ai hat abgelehnt)
  async #init() {
    this.status = 'connecting';
    for (let i = 0; i < 6 && !window.claude?.use; i++) await new Promise((r) => setTimeout(r, 250));
    if (!window.claude?.use) {
      // Außerhalb von claude.ai: wer den Code erstellt, ist der Server (direkt von Browser zu Browser).
      // So finden sich alle – egal ob sie über GitHub, die WLAN-Adresse oder localhost spielen.
      this.room = await p2pRoomService();
      this.mode = this.room ? 'p2p' : null;
      // Ohne Internet: Freunde-Dienst vom Mac (server.py) im WLAN
      if (!this.room) { this.room = await lanRoomService(); this.mode = this.room ? 'lan' : null; }
      this.status = this.room ? 'ok' : 'local';
      return this.#changed();
    }
    this.mode = 'claude';
    try { this.room = await window.claude.use('room'); } catch { this.room = null; }
    this.status = this.room ? 'ok' : 'denied';
    this.#changed();
  }

  retry() {
    if (this.status === 'connecting') return;
    this.ready = this.#init();
    this.#changed();
  }

  get available() { return !!this.room; }
  get inRoom() { return !!this.r; }
  get me() { return this.peers.find((p) => p.sameTab); }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  #changed() { for (const fn of this.listeners) fn(); }

  // Spieler im Raum, die dieses Spiel benutzen (sortiert = Startaufstellung)
  players() {
    return this.peers.filter((p) => p.presence?.v === 1 && p.kind === 'viewer').sort((a, b) => (a.peer < b.peer ? -1 : 1));
  }

  // Host = wer "host" sagt; ist keiner (mehr) da, übernimmt automatisch der erste in der Liste
  host() {
    const ps = this.players();
    return ps.find((p) => p.presence.host) || ps[0] || null;
  }

  get isHost() { const h = this.host(); return !!h && h.sameTab; }

  #myInfo() {
    const g = this.game, info = g.playerCarInfo(), c = info.livery || info.colors;
    return {
      v: 1,
      name: String(g.save.profile.name || 'Rookie').slice(0, 16),
      car: String(info.name || '').slice(0, 18),
      num: g.save.profile.number,
      colors: { primary: c.primary, secondary: c.secondary, accent: c.accent },
      av: validAvatar(g.save.profile.avatar) || null,
      gt: Object.values(gtLook(g.save, c)).slice(0, 3),   // Farben vom Neon GT (Midnight Drift)
      fc: g.save.friendCode || null,   // Freundes-Code, damit man sich in der Lobby per Knopf als Freund anfragen kann
    };
  }

  async create(lobby = null) {
    for (let tries = 0; tries < 4; tries++) {
      let code = '';
      for (let i = 0; i < 5; i++) code += CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0];
      try {
        await this.#join(code, true, lobby);
        return code;
      } catch (e) {
        if (e?.message !== 'taken') throw e;   // Code schon vergeben -> neuen probieren
      }
    }
    throw new Error('Kein freier Code gefunden. Versuch es nochmal.');
  }

  async join(code) {
    code = normalizeCode(code);
    if (code.length !== 5) throw new Error('Der Code hat 5 Zeichen.');
    await this.#join(code, false);
  }

  async #join(code, host, lobby = null) {
    if (!this.room) throw new Error('Freunde-Modus ist hier nicht verfügbar.');
    const n = ++this.joinN, late = () => Object.assign(new Error('abgebrochen'), { cancelled: true });
    await this.#leave();
    if (n !== this.joinN) throw late();
    const r = await this.room.join('gp-' + code.toLowerCase(), { host });
    // inzwischen woanders beigetreten oder abgebrochen -> diesen Raum gleich wieder schließen (sonst liefen zwei Räume)
    if (n !== this.joinN) { r.leave().catch(() => {}); throw late(); }
    this.r = r;
    this.first = !host;      // läuft beim Beitreten schon ein Rennen, bleibe ich in der Lobby
    this.code = code;
    this.endMsg = '';
    // Öffentliche Version: verlässt der Host (= Server), ist der Raum zu Ende
    if ('onEnd' in this.r) this.r.onEnd = (left) => { if (this.r !== r) return; this.endMsg = left ? 'Der Host hat den Raum verlassen.' : 'Die Verbindung zum Host ist weg.'; this.leave(); if (this.game.mode === 'friends' && !this.game.inMenu && !this.game.pursuit) this.game.openMenu('friends'); };
    this.lastGo = 0;
    this.lobby = { track: 'neonRing', laps: 3, time: 'day', weather: 'clear', fmode: 'race', dur: 3 };
    this.hosting = !!host; if (host && lobby) this.lobby = cleanLobby({ ...this.lobby, ...lobby });   // gewählter Modus gilt ab der ersten Sekunde
    this.unsub = this.r.onPeers((ch) => this.#onPeers(ch));
    await this.r.presence({ ...this.#myInfo(), host, ready: host, state: 'lobby', ...(host ? { lobby: this.lobby, go: 0 } : {}) });
    this.#changed();
  }

  // Raum verlassen (bricht auch einen Beitritt ab, der noch läuft)
  leave() { this.joinN++; return this.#leave(); }

  async #leave() {
    this.#clearRemote();
    const r = this.r;
    this.r = null;
    if (r) {
      this.unsub?.();
      Promise.resolve(r.leave()).catch(() => {});
    }
    this.code = null;
    this.peers = [];
    this.#changed();
  }

  // Host ändert Strecke/Runden
  setLobby(patch) {
    if (!this.r || !(this.isHost || (this.hosting && !this.me))) return;   // gleich nach dem Erstellen steht man selbst noch nicht in der Liste
    const next = { ...this.lobby, ...patch };
    if (!('custom' in patch) && patch.track) delete next.custom;
    this.lobby = cleanLobby(next);
    this.r.presence({ host: true, lobby: this.lobby }).catch(() => {});
    this.#changed();
  }

  // Bereit-Knopf (wie in Fortnite): erst wenn alle bereit sind, kann der Host starten
  get myReady() { return !!this.me?.presence.ready; }
  setReady(v) {
    if (!this.r) return;
    this.r.presence({ ready: !!v }).catch(() => {});
  }
  allReady() {
    return this.players().every((p) => p === this.host() || p.presence.ready);
  }
  // Hupe an alle (nur feste Hupen-Namen)
  honk(h) {
    if (!this.r || !HORNS.includes(h)) return;
    this.r.presence({ honk: h, honkT: Date.now() }).catch(() => {});
  }

  // Emote in der Lobby (nur feste Auswahl, nichts Freies)
  emote(e) {
    if (!this.r || !EMOTES.includes(e)) return;
    this.r.presence({ emo: e, emoT: Date.now() }).catch(() => {});
  }

  // Freundschafts-Anfrage an einen Spieler im selben Raum (nur sein Freundes-Code, sonst nichts)
  friendRequest(fc) {
    if (!this.r || !/^[A-Z0-9]{6}$/.test(fc || '')) return;
    this.r.presence({ freq: fc, freqT: Date.now() }).catch(() => {});
  }

  // Mein Auto im Raum aktualisieren (z. B. nach Team-/Modellwechsel)
  refreshInfo() {
    if (this.r) this.r.presence(this.#myInfo()).catch(() => {});
  }

  // Host: Rennen für alle starten. lo = Uhrzeit "Ampel aus" -> alle starten auf die Zehntel gleichzeitig.
  start() {
    if (!this.isHost || !this.r || !this.allReady() || this.starting) return;
    const duo = ['coup', 'life', 'street'].includes(this.lobby.fmode), ps = this.players(); if (duo && ps.length !== 2) return;
    if (this.lobby.fmode === 'life' && this.lobby.city !== 'follower') this.lobby = { ...this.lobby, stadt: true };   // Treffpunkt Stadt: danach wieder dorthin
    const go = Date.now(), lo = go + START_DELAY;
    this.r.presence({ host: true, lobby: this.lobby, go, lo, clk: Date.now(), state: 'race', ready: true, mate: duo ? ps.find((p) => !p.sameTab).peer : null, fin: null, p: null, lap: 0, prog: 0, best: null, out: 0 }).catch(() => {});
    // Erst das Startsignal rausschicken, dann laden: das Laden blockiert den Browser und damit auch das Senden
    const r = this.r, lobby = this.lobby;
    this.starting = true; this.lastGo = go;
    setTimeout(() => { this.starting = false; if (this.r === r) this.#begin(go, lobby, lo); }, r.viaRelay ? 700 : 250);
  }

  // Zurück in die Lobby (nach dem Rennen)
  backToLobby() {
    if (!this.r) return;
    this.#clearRemote();
    this.r.presence({ state: 'lobby', fin: null, p: null, lap: 0, prog: 0, ready: this.isHost }).catch(() => {});
    this.#changed();
  }

  #onPeers(ch) {
    this.peers = [...ch.peers];
    for (const p of ch.left) this.#removeRemote(p.peer);
    // Nicht-Host: startet, sobald der Host ein neues Rennen ausruft
    const h = this.host();
    if (this.first && h && !h.sameTab) { this.first = false; if (h.presence.state === 'race') this.lastGo = h.presence.go || 0; }   // Rennen läuft schon -> auf das nächste warten
    if (h && !h.sameTab && h.presence.state === 'race' && h.presence.go && h.presence.go !== this.lastGo) {
      // Uhren abgleichen: am besten über den gemessenen Unterschied, sonst clk = Uhr des Hosts beim Senden, updatedAt = meine Uhr beim Empfang
      const off = this.r?.clockOff?.() ?? null;
      const clk = Number(h.presence.clk), lo = Number(h.presence.lo), at = Number(h.updatedAt) || Date.now();
      const local = off != null && Number.isFinite(lo) ? lo - off : Number.isFinite(clk) && Number.isFinite(lo) ? lo - (clk - at) : Date.now() + START_DELAY;
      // Signal kam viel zu spät an (Handy war aus): nicht allein hinterherfahren, sondern in der Lobby bleiben
      if (local < Date.now() - 30000 && !['coup', 'life', 'street'].includes(h.presence.lobby?.fmode)) this.lastGo = h.presence.go;
      else this.#begin(h.presence.go, cleanLobby(h.presence.lobby), Math.min(local, Date.now() + START_DELAY + 2000));
    }
    if (h?.presence.lobby && !h.sameTab) this.lobby = cleanLobby(h.presence.lobby);
    if (this.racing) this.#remember();
    // Hupen der anderen abspielen (je Spieler nur einmal pro Hupen-Druck)
    this.honkSeen ??= new Map();
    for (const p of this.peers) {
      const pr = p.presence || {};
      if (p.sameTab) continue;
      const key = String(pr.honkT ?? ''), old = this.honkSeen.get(p.peer);
      this.honkSeen.set(p.peer, key);
      if (HORNS.includes(pr.honk) && old !== undefined && old !== key && Date.now() - Number(p.updatedAt || 0) < 3000) this.game.honk(pr.honk);
    }
    // Freundschafts-Anfragen an mich (je Druck nur einmal)
    this.freqSeen ??= new Map();
    const mine = this.game.save.friendCode;
    for (const p of this.peers) {
      const pr = p.presence || {};
      if (p.sameTab || pr.freq !== mine || !/^[A-Z0-9]{6}$/.test(pr.fc || '')) continue;
      const key = String(pr.freqT);
      if (this.freqSeen.get(p.peer) === key) continue;
      this.freqSeen.set(p.peer, key);
      this.game.friendList?.request?.(pr.fc, String(pr.name || 'Spieler').slice(0, 16));
    }
    this.#changed();
  }

  #begin(go, lobby, lightsOut) {
    this.lastGo = go;
    const ps = this.players();
    if (['coup', 'life', 'street'].includes(lobby.fmode)) {   // Freies Leben oder Der große Coup zu zweit: nur Host und sein Partner (wer später dazukommt, bleibt in der Lobby)
      const h = this.host(); if (!this.isHost && h?.presence.mate !== this.me?.peer) return;
      this.#clearRemote(); if (!this.isHost) this.r.presence({ state: 'race', ready: false }).catch(() => {});
      if (lobby.fmode === 'street') return this.game.startStreetDuo({ go, host: this.isHost, type: lobby.stype, place: lobby.splace });
      return this.game.startCoupDuo({ go, host: this.isHost, level: lobby.coup || 1, diff: lobby.diff ?? 1, life: lobby.fmode === 'life' ? lobby.city || 'big' : null });
    }
    const slot = Math.max(0, ps.findIndex((p) => p.sameTab));
    this.racing = true;
    this.results.clear();
    this.fmode = lobby.fmode || 'race';
    this.out = 0;
    this.koSeen = new Set();
    this.endAt = this.fmode === 'hotlap' ? lightsOut + (lobby.dur || 3) * 60000 : null;
    this.r.presence({ state: 'race', fin: null, lap: 0, prog: 0, best: null, out: 0, ready: false }).catch(() => {});
    const count = Math.max(ps.length, 1);
    const laps = this.fmode === 'hotlap' ? 99 : this.fmode === 'knockout' ? Math.max(2, count - 1) : lobby.laps || 3;
    this.game.startFriendsRace({ track: lobby.track || 'neonRing', laps, time: lobby.time, weather: lobby.weather, slot, count, lightsOut, fmode: this.fmode, endAt: this.endAt });
  }

  // ------------------------------------------------------------ im Rennen

  update(dt) {
    if (!this.r || !this.racing) return;
    const g = this.game, me = g.player;
    if (!me || !g.race) return;
    this.sendT -= dt;
    if (this.sendT <= 0) {
      this.sendT = SEND_RATE;
      const ph = me.physics, tr = g.race.tracker(me);
      const r2 = (v) => Math.round(v * 100) / 100;
      this.r.presence({
        p: [r2(ph.position.x), r2(ph.position.z), r2(ph.yaw), r2(ph.speed)],
        lap: tr.lap, prog: Math.round(g.race.progress(me)), fin: this.finishTime ?? null,
        best: Number.isFinite(tr.best) ? Math.round(tr.best * 1000) / 1000 : null, out: this.out || 0,
      }).catch(() => {});
    }
    if (this.fmode === 'knockout') this.#knockout();
    // Autos der Freunde bewegen (weich hinterher, mit Vorausschau nach Tempo)
    for (const p of this.players()) {
      if (p.sameTab) continue;
      if (p.presence.state !== 'race') { this.#removeRemote(p.peer); continue; }   // schon wieder in der Lobby -> Auto von der Strecke
      if (!Array.isArray(p.presence.p)) continue;
      if (this.fmode === 'knockout' && Number(p.presence.out)) { this.#removeRemote(p.peer); continue; }   // ausgeschieden
      let rc = this.remote.get(p.peer);
      if (!rc) rc = this.#addRemote(p);
      const [x, z, yaw, speed] = p.presence.p.map(Number);
      if (![x, z, yaw].every(Number.isFinite)) continue;
      if (p.updatedAt !== rc.stamp) { rc.stamp = p.updatedAt; rc.tx = x; rc.tz = z; rc.tyaw = yaw; rc.speed = speed || 0; rc.age = 0; }
      rc.age += dt;
      const lead = Math.min(rc.age, 0.25) * rc.speed;
      const gx = rc.tx + Math.sin(rc.tyaw) * lead, gz = rc.tz + Math.cos(rc.tyaw) * lead;
      const k = 1 - Math.exp(-dt * 10);
      const o = rc.model.root;
      if (!rc.placed) { o.position.set(gx, 0, gz); o.rotation.y = rc.tyaw; rc.placed = true; }
      o.position.x += (gx - o.position.x) * k;
      o.position.z += (gz - o.position.z) * k;
      let dy = rc.tyaw - o.rotation.y;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      o.rotation.y += dy * k;
      rc.spin = (rc.spin || 0) + rc.speed * dt / 0.33;
      for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) if (rc.model.parts[n]) rc.model.parts[n].rotation.x = rc.spin;
    }
    this.#collide();
  }

  // Hitbox: mein Auto prallt an den Autos der Freunde ab. Jeder rechnet nur sein eigenes Auto –
  // so passt es bei beiden, auch wenn die Verbindung etwas hinterherhinkt.
  #collide() {
    const g = this.game, me = g.player;
    if (g.race?.state !== 'racing' || me.ghostMode || this.fmode === 'hotlap') return;   // Schnellste Runde: Geister-Autos
    for (const rc of this.remote.values()) {
      const o = rc.model.root;
      if (o.position.distanceToSquared(me.physics.position) > 36) continue;
      const fwd = new THREE.Vector3(Math.sin(o.rotation.y), 0, Math.cos(o.rotation.y));
      const other = { physics: { position: o.position.clone(), forward: fwd, velocity: fwd.clone().multiplyScalar(rc.speed || 0), yawRate: 0 } };
      const hit = resolveCollisions([me, other]).get(me);
      if (hit > 3) g.sparks?.emit(me.physics.position, me.physics.forward.negate(), 6, 0.4);
      if (hit > 6) g.audio?.crash?.(Math.min(1, hit / 25));
    }
  }

  // Knockout unter Freunden: Haben alle außer einem Runde k geschafft, ist der Letzte raus.
  // Jeder entscheidet nur über sich selbst – alle sehen dasselbe, weil alle dieselben Rundenzahlen kennen.
  #knockout() {
    const g = this.game;
    if (!g.race || g.race.state === 'countdown') return;
    const alive = this.players().filter((p) => (p.sameTab ? !this.out : p.presence.state === 'race' && !Number(p.presence.out)));
    for (const p of this.players()) {
      const o = Number(p.presence.out);
      if (!p.sameTab && o && !this.koSeen.has(p.peer)) { this.koSeen.add(p.peer); g.friendsKnockedOut?.(String(p.presence.name || 'Spieler'), alive.length); }
    }
    if (this.out || alive.length < 2) return;
    const lapOf = (p) => (p.sameTab ? g.race.tracker(g.player).lap : Number(p.presence.lap) || 0);
    const myLap = g.race.tracker(g.player).lap;
    const k = myLap + 1;   // die Runde, die ich als Nächstes schaffen muss
    if (k >= g.race.totalLaps) return;
    const ahead = alive.filter((p) => !p.sameTab && lapOf(p) >= k).length;
    if (ahead >= alive.length - 1) {
      this.out = k;
      this.r?.presence({ out: k }).catch(() => {});
      g.friendsOut?.(k);
    }
  }

  // Stand der anderen merken, damit ihr Ergebnis bleibt, wenn sie schon zurück in der Lobby sind
  #remember() {
    for (const p of this.players()) {
      const pr = p.presence;
      if (p.sameTab || pr.state !== 'race') continue;
      this.results.set(p.peer, { peer: p.peer, me: false, name: String(pr.name || 'Spieler').slice(0, 16), color: pr.colors?.primary, fin: Number.isFinite(pr.fin) ? pr.fin : null, prog: Number(pr.prog) || 0, best: Number.isFinite(pr.best) ? pr.best : null, out: Number(pr.out) || 0 });
    }
  }

  // Platz unter allen Freunden (nach Fortschritt bzw. Zielzeit)
  standings() {
    const g = this.game;
    const list = this.players().filter((p) => p.sameTab || p.presence.state === 'race').map((p) => {
      const mine = p.sameTab;
      const prog = mine ? g.race?.progress(g.player) ?? 0 : Number(p.presence.prog) || 0;
      const fin = mine ? this.finishTime ?? null : (Number.isFinite(p.presence.fin) ? p.presence.fin : null);
      const best = mine ? (Number.isFinite(g.race?.tracker(g.player).best) ? g.race.tracker(g.player).best : null) : (Number.isFinite(p.presence.best) ? p.presence.best : null);
      const out = mine ? this.out || 0 : Number(p.presence.out) || 0;
      return { peer: p.peer, me: mine, name: String(p.presence.name || 'Spieler'), color: p.presence.colors?.primary, fin, prog, best, out };
    });
    if (!list.some((r) => r.me)) list.push({ peer: 'me', me: true, name: String(g.save.profile.name || 'Rookie').slice(0, 16), color: g.playerCarInfo().colors?.primary, fin: this.finishTime ?? null, prog: g.race?.progress(g.player) ?? 0, best: null, out: this.out || 0 });
    // wer fertig ist und das Rennen schon verlassen hat, zählt weiter mit
    for (const r of this.results.values()) if ((r.fin != null || r.out) && !list.some((x) => x.peer === r.peer)) list.push({ ...r });
    if (this.fmode === 'hotlap') list.sort((a, b) => (a.best ?? Infinity) - (b.best ?? Infinity) || b.prog - a.prog);
    else if (this.fmode === 'knockout') list.sort((a, b) => (a.out && b.out ? b.out - a.out : a.out ? 1 : b.out ? -1 : a.fin != null && b.fin != null ? a.fin - b.fin : a.fin != null ? -1 : b.fin != null ? 1 : b.prog - a.prog));
    else list.sort((a, b) => (a.fin != null && b.fin != null ? a.fin - b.fin : a.fin != null ? -1 : b.fin != null ? 1 : b.prog - a.prog));
    return list.map((r, i) => ({ ...r, position: i + 1 }));
  }

  finished(time) {
    this.finishTime = time;
    this.r?.presence({ fin: time }).catch(() => {});
  }

  raceStarted() {
    this.finishTime = null;
  }

  minimapCars() {
    const out = [];
    for (const rc of this.remote.values()) out.push({ x: rc.model.root.position.x, z: rc.model.root.position.z, yaw: rc.model.root.rotation.y, color: rc.color, player: false });
    return out;
  }

  #addRemote(p) {
    const c = p.presence.colors || {};
    const safe = (v, fb) => (/^#[0-9a-f]{6}$/i.test(v) ? v : fb);
    const livery = { primary: safe(c.primary, '#FF2E88'), secondary: safe(c.secondary, '#0A0E1A'), accent: safe(c.accent, '#00E5FF') };
    const num = Math.max(1, Math.min(99, Math.round(Number(p.presence.num) || 1)));
    const model = bakeStatic(createCarModel(livery, { number: num, text: String(p.presence.name || '').slice(0, 16) }));
    model.root.position.y = 0;
    for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) if (model.parts[n]) model.parts[n].rotation.order = 'YXZ';
    this.game.scene.add(model.root);
    if (this.fmode === 'hotlap') model.root.traverse((o) => { if (o.material) { o.material = [].concat(o.material).map((m) => { const c = m.clone(); c.transparent = true; c.opacity = 0.45; c.depthWrite = false; return c; }); if (o.material.length === 1) o.material = o.material[0]; } });
    const rc = { model, color: livery.primary, stamp: -1, age: 0, speed: 0 };
    rc.tag = nameTag(String(p.presence.name || 'Spieler').slice(0, 16), validAvatar(p.presence.av), livery.primary);
    rc.tag.position.set(0, 2.6, 0);
    model.root.add(rc.tag);
    this.remote.set(p.peer, rc);
    return rc;
  }

  #removeRemote(peer) {
    const rc = this.remote.get(peer);
    if (!rc) return;
    rc.model.root.removeFromParent();
    this.remote.delete(peer);
  }

  #clearRemote() {
    for (const k of [...this.remote.keys()]) this.#removeRemote(k);
    this.racing = false;
  }

  // Beim Verlassen des Rennens (Menü)
  stopRace() {
    this.#clearRemote();
  }
}

// Schild über dem Auto eines Freundes: Profilbild (oder Farbkreis) + Name, immer zur Kamera gedreht
export function nameTag(name, av, color) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = (img) => {
    ctx.clearRect(0, 0, 256, 96);
    ctx.fillStyle = 'rgba(10,14,26,.78)';
    ctx.beginPath(); ctx.roundRect(4, 14, 248, 68, 34); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(48, 48, 30, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = color; ctx.fill(); ctx.clip();
    if (img) ctx.drawImage(img, 18, 18, 60, 60);
    ctx.restore();
    ctx.lineWidth = 4; ctx.strokeStyle = color; ctx.beginPath(); ctx.arc(48, 48, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '700 30px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    ctx.fillText(name, 90, 50, 156);
    tex.needsUpdate = true;
  };
  draw(null);
  if (av) { const img = new Image(); img.onload = () => draw(img); img.src = av; }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(4.2, 1.575, 1);
  sp.renderOrder = 10;
  return sp;
}
