import * as THREE from 'three';
import { createCarModel, bakeStatic } from '../car/CarModel.js';
import { lanRoomService } from './LanRoom.js';
import { p2pRoomService } from './P2PRoom.js';
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js';
import { registerSharedTrack } from '../track/CustomTracks.js';
import { TIMES, WEATHER } from '../world/Environment.js';
import { resolveCollisions } from '../race/Collisions.js';

// Zeit vom Startsignal bis "Ampel aus": Kameraflug (~4 s) + Startampel (5,6 s)
export const LIGHTS_SEQ = 5.6;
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
    };
  }

  async create() {
    for (let tries = 0; tries < 4; tries++) {
      let code = '';
      for (let i = 0; i < 5; i++) code += CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0];
      try {
        await this.#join(code, true);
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

  async #join(code, host) {
    if (!this.room) throw new Error('Freunde-Modus ist hier nicht verfügbar.');
    await this.leave();
    this.r = await this.room.join('gp-' + code.toLowerCase(), { host });
    this.code = code;
    this.endMsg = '';
    // Öffentliche Version: verlässt der Host (= Server), ist der Raum zu Ende
    if ('onEnd' in this.r) this.r.onEnd = () => { this.endMsg = 'Der Host hat den Raum verlassen.'; this.leave(); if (this.game.mode === 'friends' && !this.game.inMenu) this.game.openMenu('friends'); };
    this.lastGo = 0;
    this.lobby = { track: 'neonRing', laps: 3, time: 'day', weather: 'clear' };
    this.unsub = this.r.onPeers((ch) => this.#onPeers(ch));
    await this.r.presence({ ...this.#myInfo(), host, ready: host, state: 'lobby', ...(host ? { lobby: this.lobby, go: 0 } : {}) });
    this.#changed();
  }

  async leave() {
    this.#clearRemote();
    if (this.r) {
      try { this.unsub?.(); await this.r.leave(); } catch {}
    }
    this.r = null;
    this.code = null;
    this.peers = [];
    this.#changed();
  }

  // Host ändert Strecke/Runden
  setLobby(patch) {
    if (!this.isHost || !this.r) return;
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
  // Mein Auto im Raum aktualisieren (z. B. nach Team-/Modellwechsel)
  refreshInfo() {
    if (this.r) this.r.presence(this.#myInfo()).catch(() => {});
  }

  // Host: Rennen für alle starten. lo = Uhrzeit "Ampel aus" -> alle starten auf die Zehntel gleichzeitig.
  start() {
    if (!this.isHost || !this.r || !this.allReady()) return;
    const go = Date.now(), lo = go + START_DELAY;
    this.r.presence({ host: true, lobby: this.lobby, go, lo, clk: Date.now(), state: 'race', ready: true }).catch(() => {});
    this.#begin(go, this.lobby, lo);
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
    if (h && !h.sameTab && h.presence.state === 'race' && h.presence.go && h.presence.go !== this.lastGo) {
      // Uhren abgleichen: clk = Uhr des Hosts beim Senden, updatedAt = meine Uhr beim Empfang
      const clk = Number(h.presence.clk), lo = Number(h.presence.lo), at = Number(h.updatedAt) || Date.now();
      const local = Number.isFinite(clk) && Number.isFinite(lo) ? lo - (clk - at) : Date.now() + START_DELAY;
      this.#begin(h.presence.go, cleanLobby(h.presence.lobby), Math.min(local, Date.now() + START_DELAY + 2000));
    }
    if (h?.presence.lobby && !h.sameTab) this.lobby = cleanLobby(h.presence.lobby);
    this.#changed();
  }

  #begin(go, lobby, lightsOut) {
    this.lastGo = go;
    const ps = this.players();
    const slot = Math.max(0, ps.findIndex((p) => p.sameTab));
    this.racing = true;
    this.r.presence({ state: 'race', fin: null, lap: 0, prog: 0, ready: false }).catch(() => {});
    this.game.startFriendsRace({ track: lobby.track || 'neonRing', laps: lobby.laps || 3, time: lobby.time, weather: lobby.weather, slot, count: Math.max(ps.length, 1), lightsOut });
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
      }).catch(() => {});
    }
    // Autos der Freunde bewegen (weich hinterher, mit Vorausschau nach Tempo)
    for (const p of this.players()) {
      if (p.sameTab || p.presence.state !== 'race' || !Array.isArray(p.presence.p)) continue;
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
    if (g.race?.state !== 'racing' || me.ghostMode) return;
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

  // Platz unter allen Freunden (nach Fortschritt bzw. Zielzeit)
  standings() {
    const g = this.game;
    const list = this.players().filter((p) => p.sameTab || p.presence.state === 'race').map((p) => {
      const mine = p.sameTab;
      const prog = mine ? g.race?.progress(g.player) ?? 0 : Number(p.presence.prog) || 0;
      const fin = mine ? this.finishTime ?? null : (Number.isFinite(p.presence.fin) ? p.presence.fin : null);
      return { peer: p.peer, me: mine, name: String(p.presence.name || 'Spieler'), color: p.presence.colors?.primary, fin, prog };
    });
    list.sort((a, b) => (a.fin != null && b.fin != null ? a.fin - b.fin : a.fin != null ? -1 : b.fin != null ? 1 : b.prog - a.prog));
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
    const rc = { model, color: livery.primary, stamp: -1, age: 0, speed: 0 };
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
