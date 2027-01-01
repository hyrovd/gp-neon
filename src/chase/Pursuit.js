import { mobil } from '../core/Settings.js?v=20270101230446';
import { BAHN, ST } from './Stadion.js?v=20270101230446';
import { bergPlatz } from './Ski.js?v=20270101230446';
import { stadtteil } from './Stadtteile.js?v=20270101230446';
import { Karte } from './Karte.js?v=20270101230446';
import * as THREE from 'three';
import { JagdFX, Lichtbalken } from './JagdFX.js?v=20270101230446';
import { Tageslicht } from './Tageslicht.js?v=20270101230446';
import { City, N, roadLine, PITCH, ROAD, SIZE, carBeam } from './City.js?v=20270101230446';
import { IslandCity } from './IslandCity.js?v=20270101230446';
import { BigCity, BIG_SIZE } from './BigCity.js?v=20270101230446';
import { Traffic } from './Traffic.js?v=20270101230446';
import { PursuitExtras } from './Extras.js?v=20270101230446';
import { makeStreetCar } from './StreetCar.js?v=20270101230446';
import { GtCockpit } from './GtCockpit.js?v=20270101230446';
import { gtApply, gtLook } from '../progress/ChaseTuning.js?v=20270101230446';
import { Life } from './Life.js?v=20270101230446';
import { Mission, checkpointsFor, startStarsFor } from './Mission.js?v=20270101230446';
import { Environment } from '../world/Environment.js?v=20270101230446';
import { Car } from '../car/Car.js?v=20270101230446';
import { Umwerfen } from './Umwerfen.js?v=20270101230446';
import { Wetter } from './Wetter.js?v=20270101230446';
import { Luft } from './Luft.js?v=20270101230446';
import { resolveCollisions } from '../race/Collisions.js?v=20270101230446';
import { Sparks } from '../world/Sparks.js?v=20270101230446';
import { ultraPaint, tyreText } from '../car/UltraCar.js?v=20270101230446';
import { writeSave } from '../utils/storage.js?v=20270101230446';
import { LiveReflections } from '../world/LiveReflections.js?v=20270101230446';
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20270101230446';
import { Duo } from './Duo.js?v=20270101230446';
import { Crew, roofAt } from './Crew.js?v=20270101230446';
import { Cine, Replay } from './Cine.js?v=20270101230446';
import { Coup, COUPS } from './Coup.js?v=20270101230446';
import { buildHelicopter } from './Figure.js?v=20270101230446';
import { StreetRace } from './StreetRace.js?v=20270101230446';

// 🚨 Verfolgungsjagd: frei durch das Neon-Viertel fahren, die Polizei abhängen.
// Kein Rennen – keine Runden, kein Ziel. Fahndungs-Sterne 1–6:
//   zu schnell an der Polizei vorbei oder sie rammen -> gesucht. Je länger die Jagd, desto mehr Sterne.
//   Mehr Sterne = mehr und schnellere Polizei, ab 3 Straßensperren, ab 4 Hubschrauber, ab 5 Spezialeinheit.
//   Aus der Sicht verschwinden (Sterne blinken) -> entkommen -> Coins. Eingekesselt + stehen = erwischt.

const MAX_STARS = 6;
const COPS = [3, 4, 5, 7, 9, 11, 13];               // Polizeiautos je Sternzahl
const COP_SPEED = [16, 36, 44, 52, 60, 68, 78];     // Höchsttempo (m/s) je Sternzahl
const REWARD = [0, 25, 60, 120, 210, 330, 480];    // Coins fürs Entkommen
const STAR_UP_S = 30;                               // so lange gejagt -> +1 Stern
const POOL = 15;

const tmpV = new THREE.Vector3();

// Platzhalter-"Strecke" für die Fahrphysik: keine Leitplanken, überall Straße (Häuser macht City.collide)
function cityTrack() {
  const sample = { side: new THREE.Vector3(1, 0, 0), tangent: new THREE.Vector3(0, 0, 1), slope: 0, line: 0, curb: false, pos: new THREE.Vector3() };
  const proj = { s: 0, index: 0, offset: 0, sample };
  return {
    id: 'pursuit', layout: { name: 'Neon-Viertel', short: 'Neon-Viertel', width: ROAD, points: [[0, 0]] },
    length: 1000, halfWidth: ROAD / 2, hasHeights: false, shinyWet: false, wetK: 0, samples: [sample], ds: 1,
    project: () => proj, wallFor: () => 1e9, surfaceAt: () => 'road', inDrsZone: () => false,
    pointAt: () => ({ pos: new THREE.Vector3(), side: sample.side, tangent: sample.tangent }), at: () => sample,
    setWetness() {}, setConditions() {}, heightAt: () => 0,
  };
}

const node = (i, j) => new THREE.Vector3(roadLine(i), 0, roadLine(j));

// ------------------------------------------------------------ Polizei-KI
// Fährt über die Kreuzungen (Raster) zum Ziel; sieht sie dich, fährt sie direkt auf dich zu (mit Vorhalt).
class PoliceAI {
  constructor(p) { this.p = p; this.wp = null; this.stuck = 0; this.rev = 0; this.goal = null; }

  // neue Follower City: über das echte Straßennetz (Punkt ein Stück voraus auf dem kürzesten Weg)
  planNet(car, goal) {
    const ph = car.physics, p = ph.position, r = this.p.city.net.route(p.x, p.z, goal.x, goal.z, 9 + Math.max(0, ph.speed) * 0.55, this, ph.forward.x, ph.forward.z);
    (this.wp ||= new THREE.Vector3()).set(r.x, 0, r.z);
    this.direct = r.end; this.turn = r.turn;
  }

  replan(car) {
    const P = this.p, ph = car.physics, pos = ph.position;
    const goal = this.goal || P.player.physics.position;
    const [gi, gj] = P.city.nodeAt(goal.x, goal.z);
    const md = (i, j) => Math.abs(i - gi) + Math.abs(j - gj);
    // Raster-Koordinaten (Kreuzung = ganze Zahl)
    const fx = (pos.x + SIZE / 2 - ROAD / 2) / PITCH, fz = (pos.z + SIZE / 2 - ROAD / 2) / PITCH;
    const ni = Math.round(fx), nj = Math.round(fz);
    const atNode = Math.abs(fx - ni) * PITCH < 12 && Math.abs(fz - nj) * PITCH < 12;
    let cands;
    if (atNode) {
      if (ni === gi && nj === gj) {   // Ziel-Kreuzung erreicht: direkt zum Zielpunkt
        this.wp = goal.clone(); this.turnAhead = true; this.direct = true;
        return;
      }
      cands = [[ni + 1, nj], [ni - 1, nj], [ni, nj + 1], [ni, nj - 1]];
    } else if (Math.abs(fx - ni) * PITCH < ROAD) cands = [[ni, Math.floor(fz)], [ni, Math.ceil(fz)]];   // auf senkrechter Straße
    else cands = [[Math.floor(fx), nj], [Math.ceil(fx), nj]];                                         // auf waagrechter Straße
    let best = null, bs = Infinity;
    for (const [i, j] of cands) {
      if (i < 0 || j < 0 || i > N || j > N) continue;
      const v = node(i, j), dx = v.x - pos.x, dz = v.z - pos.z, d = Math.hypot(dx, dz);
      const ahead = (dx * ph.forward.x + dz * ph.forward.z) / (d || 1);
      const behind = ahead < 0 && ph.speed > 8 ? 45 : 0;
      const keep = this.wpIdx && this.wpIdx[0] === i && this.wpIdx[1] === j ? -35 : 0;   // nicht ständig umentscheiden
      const sc = md(i, j) * PITCH + d * 0.3 + behind + keep - ahead * 12 + Math.random() * 4;
      if (sc < bs) { bs = sc; best = [i, j]; }
    }
    if (!best) best = [ni, nj];
    this.wpIdx = best;
    this.direct = false;
    const v = node(best[0], best[1]);
    const dx = v.x - pos.x, dz = v.z - pos.z;
    const along = Math.abs(dx) > Math.abs(dz);
    // rechte Spur – nicht in der Mitte, dort stehen die Pfeiler der Hochbahn
    this.wp = v.clone().add(along ? new THREE.Vector3(0, 0, Math.sign(dx) * 3.5) : new THREE.Vector3(-Math.sign(dz) * 3.5, 0, 0));
    // geht es an dieser Kreuzung um die Ecke? (dann vorher bremsen)
    const ndx = Math.sign(gi - best[0]), ndz = Math.sign(gj - best[1]);
    const straight = along ? ndx === Math.sign(dx) : ndz === Math.sign(dz);
    this.turnAhead = !straight || (best[0] === gi && best[1] === gj);
  }

  update(car, dt) {
    const P = this.p, ph = car.physics;
    if (car.launch && !car.waiting) {   // gerade aus der Garage heraus
      const L = car.launch, a = Math.atan2(L.x - ph.position.x, L.z - ph.position.z) - ph.yaw, e = Math.atan2(Math.sin(a), Math.cos(a)); car.launchT = (car.launchT || 0) + dt;
      if (L.z - ph.position.z > 2 && car.launchT < 9) return { throttle: ph.speed < 15 ? 1 : 0, brake: 0, steer: Math.max(-1, Math.min(1, -e * 2.4)) }; car.launch = null; car.launchT = 0;
    }
    if (car.parked || car.sleep || car.out || car.waiting) return { throttle: 0, brake: 1, steer: 0, hold: true };
    const prey = car.prey, pl = prey?.ph || P.player.physics;
    const chasing = P.stars > 0;
    let tx, tz, want;
    const dPl = ph.position.distanceTo(pl.position);
    const myCurve = P.city.curveAt(ph.position.x, ph.position.z);
    let follow = false;
    if (chasing && car.sees && dPl < 90) {
      // "Abschneider" halten weit vor (fahren dir in den Weg), die anderen jagen direkt hinterher
      let lead = Math.min(1.1, dPl / 45);
      if (car.role === 'cut' && dPl > 22) lead = Math.min(2.8, dPl / 20);
      tx = pl.position.x + pl.velocity.x * lead; tz = pl.position.z + pl.velocity.z * lead;
      want = P.copSpeed * (car.swat ? 1.08 : car.fast ? 1.14 : 1);
      if (dPl < 22) {
        // Rammen: auf das Heck schräg von der Seite zielen (bringt dich ins Schleudern)
        want = Math.max(want, pl.speed + 10);
        const side = Math.sign((ph.position.x - pl.position.x) * pl.right.x + (ph.position.z - pl.position.z) * pl.right.z) || 1;
        tx = pl.position.x - pl.forward.x * 1.3 + pl.right.x * side * 0.7 + pl.velocity.x * 0.25;
        tz = pl.position.z - pl.forward.z * 1.3 + pl.right.z * side * 0.7 + pl.velocity.z * 0.25;
      }
      // Spieler in einer Kurven-Straße: erst zur Einfahrt, drinnen der Straße folgen
      const pc = P.playerCurve;
      if (myCurve) {
        const c = myCurve.c, n = c.pts.length - 1;
        let dir = (c.pts[Math.min(n, myCurve.k + 1)].x - c.pts[Math.max(0, myCurve.k - 1)].x) * ph.forward.x + (c.pts[Math.min(n, myCurve.k + 1)].y - c.pts[Math.max(0, myCurve.k - 1)].y) * ph.forward.z > 0 ? 1 : -1;
        if (pc && pc.c === c && dPl > 12) dir = pc.k > myCurve.k ? 1 : -1;
        const q = c.pts[Math.max(0, Math.min(n, myCurve.k + dir * 4))];
        if (!(pc && pc.c === c && dPl < 12)) { tx = q.x; tz = q.y; want = Math.min(want, 24); follow = true; }
      } else if (pc && dPl > 14) {
        const a = pc.c.pts[0], b = pc.c.pts[pc.c.pts.length - 1];
        const m = Math.hypot(a.x - ph.position.x, a.y - ph.position.z) < Math.hypot(b.x - ph.position.x, b.y - ph.position.z) ? a : b;
        tx = m.x; tz = m.y;
      }
      this.wp = null;
      // Haus oder Wasser zwischen uns und dem Ziel: Straße nehmen statt gegen die Wand
      if (P.city.net && dPl > 14) {
        const px = ph.position.x, pz = ph.position.z;
        let clear = true;
        for (let k = 1; k <= 6 && clear; k++) clear = P.city.isFree(px + (tx - px) * k / 6, pz + (tz - pz) * k / 6, 1.0);
        if (!clear) { this.planNet(car, pl.position); tx = this.wp.x; tz = this.wp.z; follow = true; want = Math.min(want, this.turn > 0.25 ? Math.max(12, 32 - this.turn * 16) : 1e3); }
      }
    } else if (myCurve && chasing) {
      // in der Kurven-Straße, ohne Sicht: einfach weiter durch
      const c = myCurve.c, n = c.pts.length - 1;
      const dir = (c.pts[Math.min(n, myCurve.k + 1)].x - c.pts[Math.max(0, myCurve.k - 1)].x) * ph.forward.x + (c.pts[Math.min(n, myCurve.k + 1)].y - c.pts[Math.max(0, myCurve.k - 1)].y) * ph.forward.z > 0 ? 1 : -1;
      const q = c.pts[Math.max(0, Math.min(n, myCurve.k + dir * 4))];
      tx = q.x; tz = q.y; want = 22; follow = true;
      this.wp = null;
    } else {
      this.goal = chasing ? (car.searchGoal && car.searchAt === P.lastSeenAt ? car.searchGoal : P.lastSeen) : car.patrol;
      if (!chasing && (!car.patrol || ph.position.distanceTo(car.patrol) < 20)) {
        car.patrol = P.city.net ? P.spot(0, 1e9) : node(Math.floor(Math.random() * (N + 1)), Math.floor(Math.random() * (N + 1)));
      }
      this.replanT = (this.replanT || 0) - dt;
      if (P.city.net) {
        this.goal ||= car.patrol || P.lastSeen;
        if (this.direct && chasing && ph.position.distanceTo(this.goal) < 14) { P.searchNear(car); this.goal = car.searchGoal; this.direct = false; }
        if (!this.wp || this.replanT <= 0) { this.planNet(car, this.goal); this.replanT = 0.12; }
      } else {
      // Wegpunkt schon hinter mir (Kreuzung verpasst)?
      const past = this.wp && (this.wp.x - ph.position.x) * ph.forward.x + (this.wp.z - ph.position.z) * ph.forward.z < -2 && ph.position.distanceTo(this.wp) < 30;
      if (!this.wp || ph.position.distanceTo(this.wp) < 9 || past || (this.replanT <= 0 && !this.direct)) {
        // am letzten bekannten Ort angekommen und niemand da: Umgebung absuchen
        if (this.direct && chasing && this.wp && ph.position.distanceTo(this.wp) < 9) P.searchNear(car);
        this.replan(car);
        this.replanT = 1.2;
      }
      }
      tx = this.wp.x; tz = this.wp.z;
      const d = Math.hypot(tx - ph.position.x, tz - ph.position.z);
      want = chasing ? P.copSpeed : COP_SPEED[0];
      // vor einer Abbiegung rechtzeitig bremsen (Bremsweg: v² = 13² + 2·a·d)
      if (P.city.net) want = Math.min(want, this.turn > 0.25 ? Math.max(11, 30 - this.turn * 17) : 1e3);
      else if (this.turnAhead) want = Math.min(want, Math.sqrt(169 + 2 * 9 * Math.max(0, d - 6)));
    }
    // Hindernis (Baustelle, Laster, Hauswand) auf dem Weg? -> seitlich daran vorbei
    if (!follow) {
      const dx = tx - ph.position.x, dz = tz - ph.position.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
      for (const a of [4, 8, 12, 17]) {
        if (a > d) break;
        const px = ph.position.x + ux * a, pz = ph.position.z + uz * a;
        if (P.city.isFree(px, pz, 1.4)) continue;
        for (const w of [3, -3, 5.5, -5.5, 8, -8]) {
          const qx = px + uz * w, qz = pz - ux * w;
          if (P.city.isFree(qx, qz, 1.7)) { tx = qx + ux * 5; tz = qz + uz * 5; want = Math.min(want, 26); break; }
        }
        break;
      }
    }
    // Spieler zu Fuß: heranfahren und anhalten (die Polizisten steigen aus)
    if ((prey ? prey.foot : P.crew?.mode === 'foot') && car.sees && dPl < 60) { want = Math.min(want, dPl < 13 ? 0 : 5 + dPl * 0.4); if (!follow) { tx = pl.position.x; tz = pl.position.z; } }
    let ang = Math.atan2(tx - ph.position.x, tz - ph.position.z) - ph.yaw;
    ang = Math.atan2(Math.sin(ang), Math.cos(ang));
    let steer = Math.max(-1, Math.min(1, -ang * 2.6));
    if (Math.abs(ang) > 0.7) want = Math.min(want, 12);
    const v = ph.speed;
    let throttle = v < want ? 1 : 0, brake = v > want + 1.5 ? Math.min(1, 0.4 + (v - want) / 5) : 0;
    // festgefahren -> kurz zurücksetzen
    if (this.rev > 0) {
      this.rev -= dt;
      return { throttle: 0, brake: 1, steer: -Math.sign(ang || 1), back: true };
    }
    // festgefahren: steht, obwohl Gas – oder schrammt lange an einer Wand entlang
    if ((Math.abs(v) < 1.5 && throttle) || ph.wallHit > 0.3 || (Math.abs(ang) > 1.2 && Math.abs(v) < 6)) { this.stuck += dt; if (this.stuck > 1.0) { this.stuck = 0; this.rev = 1.1; this.wp = null; } }
    else this.stuck = Math.max(0, this.stuck - dt * 0.5);
    return { throttle, brake, steer };
  }
}

// Fertig gebaute Stadt aufheben (immer nur die letzte, spart Speicher)
let lastCity = null;
export function getCity(map, quality, fc) {
  const key = map + quality;
  if (lastCity?.key !== key) {
    lastCity?.city.group.traverse((o) => { o.geometry?.dispose?.(); }); lastCity = null;
    lastCity = { key, city: map === 'big' ? new BigCity({ quality }) : fc?.island ? new IslandCity(fc, { quality }) : new City({ night: map === 'neon', follower: fc, quality }) };
  }
  return lastCity.city;
}

export class Pursuit {
  constructor(game, opts = {}) {
    this.game = game;
    this.quick = !!opts.quick;   // "Nochmal": gleiches Auto ohne Nachfragen
    this.fc = opts.follower || null;   // Follower-City-Daten (sonst Neon-Viertel)
    this.street = opts.street || null;   // Midnight Drift (Straßenrennen 1 gegen 1)
    this.lifeMap = opts.life || null;   // Freies Leben: keine Polizei
    this.duoOpts = opts.duo || null;   // Coup zu zweit
    this.big = !!opts.big;             // Apex City (große Stadt bei Tag)
    this.H = (this.big ? BIG_SIZE : this.fc?.island ? 1680 : SIZE) / 2;   // halbe Kartengröße
    this.mapName = this.big ? 'APEX CITY' : this.fc ? 'FOLLOWER CITY' : 'NEON-VIERTEL';
    this.stars = 0; this.maxStars = 0;
    this.chaseT = 0; this.hiddenT = 0; this.bustT = 0; this.starT = 0;
    this.time = 0; this.coins = 0; this.escapes = 0;
    this.lastSeen = new THREE.Vector3();
    this.roadblocks = [];
    this.over = false;
    this.rammedAt = -99; this.nearAt = -99; this.blockAt = -99;
  }

  // zufällige Stelle auf der Straße in passendem Abstand zum Spieler (neue Follower City)
  spot(minD, maxD) {
    const n = this.city.net, pp = this.player.physics.position;
    let v = null;
    for (let t = 0; t < 30; t++) {
      const q = n.randomSpot(), a = n.at(q.e, q.s, 2.6);
      v = new THREE.Vector3(a.x, 0, a.z); v.yaw = a.yaw; v.q = q;
      const d = v.distanceTo(pp);
      if (d >= minD && d <= maxD && n.isFree(a.x, a.z, 1.6)) return v;
    }
    return minD > 0 ? null : v;
  }

  // für Crew.js / Coup.js
  setStars(n, why) { this.#setStars(n, why); }
  // ---- zu zweit (Daten vom Host)
  netStars(n, sees, hid) { this.hiddenT = hid; this.anySees = sees; if (n === this.stars) return; if (n > this.stars) { this.netting = true; this.#setStars(n); this.netting = false; } else { this.wasStars = this.stars; this.stars = n; } }
  netEscaped() { this.#escaped(true); }
  netCop(c, on, t) { if (!on) { c.net = null; this.#sleepCop(c); return; } c.sleep = false; c.object.visible = true; this.#place(c, new THREE.Vector3(t.x, 0, t.z), t.yaw); if (!this.game.cars.includes(c)) this.game.cars.push(c); }
  // zu zweit verloren
  lose(why) {
    if (this.over) return; this.over = true; this.game.audio.coinLoss?.(); this.ui.bust.classList.add('hidden'); if (this.crew.mode === 'ride') this.crew.walker.fig.root.visible = true;
    this.result(`<h2>ERWISCHT!</h2><p class="pu-res-sub">${why}${this.coup?.loot ? ` · Die Beute ist weg (${this.coup.loot} Coins)` : ''}</p><div class="pu-res-stars">${'★'.repeat(this.maxStars)}<i>${'★'.repeat(MAX_STARS - this.maxStars)}</i></div><div class="pu-res-grid"><div><b>${Math.round(this.chaseT)} s</b><small>Jagd</small></div><div><b>+${this.coins}</b><small>Coins verdient</small></div></div><div class="pu-res-btns"><button class="btn cyan" data-pu="again">Nochmal</button><button class="btn ghost" data-pu="menu">Menü</button></div>`);
  }
  // Im Coup begrenzt die Schwierigkeit, wie heiß die Jagd werden kann
  get starCap() { return this.coup ? Math.max(this.coup.c.stars, [3, 5, 5, 6][this.coup.diff ?? 1]) : MAX_STARS; }
  hideBanner() { this.ui?.banner.classList.add('hidden'); }
  banner(a, b, s) { this.#banner(a, b, s); }
  earn(n, why) { this.#earn(n, why); }
  // Bei offener Tür zählt für Verkehr, Sonne und Fußgänger der Platz an der Straße, auch wenn man schon im Zimmer steht
  get strasse() { const t = this.tuer; if (!t?.aktiv || !t.drin()) return this.player; const p = this.strassePh ||= { position: new THREE.Vector3(), velocity: new THREE.Vector3(), speed: 0, yaw: 0, kmh: 0, forward: new THREE.Vector3(0, 0, 1) }; t.aussen(this.player.physics.position, p.position); p.yaw = this.player.physics.yaw + t.a.yaw - t.i.yaw; p.forward.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); return this.strasseP ||= { physics: p, isWalker: true }; }
  get auge() { const c = this.game.camera.position, t = this.tuer; return t?.aktiv && t.drin() ? t.aussen(c, this.augeV ||= new THREE.Vector3()) : c; }
  get indoor() { return !!(this.coup?.inside || this.life?.inside); }
  hideResult() { this.el.querySelector('.pu-result').classList.add('hidden'); }
  escaped() { this.#escaped(); }
  get driving() { return !this.crew || this.crew.mode === 'car'; }
  get mapYaw() { return this.driving ? this.player.physics.yaw : this.crew.camYaw; }

  copsFor(stars) { return COPS[stars]; }
  // Polizeiauto steht in der Garage der Wache (fährt los, wenn waiting = false)
  stationCop(x, z) {
    const n = this.launchN = (this.launchN || 0) + 1, c = this.cops.find((q) => q.sleep && (n % 3 === 0 ? q.fast : !q.swat)) || this.cops.find((q) => q.sleep); if (!c) return null;
    Object.assign(c, { sleep: false, parked: false, patrol: null, sees: false, waiting: true, launch: null, role: n % 3 === 1 ? 'cut' : 'chase' }); c.controller.wp = null; c.controller.goal = null; c.controller.stuck = c.controller.rev = 0; c.object.visible = true;
    this.#place(c, new THREE.Vector3(x, 0, z), 0); if (!this.game.cars.includes(c)) this.game.cars.push(c); return c;
  }
  // Ergebnis-Tafel (auch mit Knopf für die Wiederholung)
  result(html, on = {}) {
    if (this.duo && !this.lifeMap) { html = html.replace(/<button[^>]*data-pu="next">[^<]*<\/button>/, '').replace(/<button[^>]*data-pu="again">[^<]*<\/button>/, `<button class="btn cyan" data-pu="again">${this.game.treff?.an ? 'In die Stadt' : 'Zur Lobby'}</button>`); const b = () => this.game.openMenu('friends'); on = { again: b, menu: b }; }
    const g = this.game, el = this.el.querySelector('.pu-result'); this.cine.black.style.opacity = 0; this.cine.tag.textContent = ''; this.coup?.susEl.classList.add('hidden'); el.innerHTML = html; el.classList.remove('hidden');
    if (this.replay.best || this.replay.want) { const b = document.createElement('button'); b.className = 'btn ghost'; b.dataset.pu = 'replay'; b.textContent = '🎬 Beste Szene'; el.querySelector('.pu-res-btns').appendChild(b); on = { ...on, replay: () => { el.classList.add('hidden'); this.replay.play(() => el.classList.remove('hidden')); } }; }
    for (const [k, f] of Object.entries({ again: () => g.startPursuit(true), menu: () => g.heim(), ...on })) { const b = el.querySelector(`[data-pu=${k}]`); if (b) b.onclick = () => { g.audio.click(); f(); }; }
  }

  get copSpeed() { return COP_SPEED[this.stars]; }

  // ------------------------------------------------------------ Aufbau
  start() {
    const g = this.game, q = g.settings.data.graphics.quality, ultra = q === 'ultra';
    // alte Welt weg
    for (const c of g.cars || []) g.scene.remove(c.object);
    g.ultra?.dispose(); g.ultra = null;
    g.nightLights?.dispose(); g.nightLights = null;
    g.reflect?.dispose(); g.reflect = null;
    g.mirrors?.dispose?.(); g.mirrors = null;
    g.pitCrew?.dispose?.(); g.pitCrew = null;
    lastCity?.city.group.removeFromParent();   // Stadt behalten: Neustart geht dann viel schneller
    g.disposeWorld();
    g.worldKey = 'pursuit';
    g.scene = new THREE.Scene();
    g.track = cityTrack();
    g.trackTheme = { scenery: 'city' };
    const fcMap = !!this.fc, big = this.big, time = big ? (this.street ? 'sunset' : 'day') : fcMap ? 'sunset' : 'night';
    if (big) g.track.layout.name = g.track.layout.short = 'Apex City';
    if (fcMap) { g.track.layout.name = g.track.layout.short = 'Follower City'; }
    this.city = getCity(big ? 'big' : fcMap ? 'follower' : 'neon', q, this.fc);
    if (fcMap) this.city.far = { low: 330, medium: 450, high: 600, ultra: 800 }[q] || 500;
    g.scene.add(this.city.group);
    const theme = fcMap ? { ...(TRACK_LAYOUTS.followerCity?.theme || {}), scenery: 'city' } : { scenery: 'city' };
    g.env = new Environment(g.scene, g.renderer, new THREE.Vector3(), { ...theme, time, weather: 'clear', cloudOctaves: q === 'low' ? 2 : 4, ultra, photo: q === 'high', mittel: q === 'medium', ...(big ? { hillNear: '#6b7d4c', hillFar: '#8fa3b5' } : {}), ...(fcMap ? { warmSky: 0.88 } : {}) });
    if (fcMap) {   // goldene Stunde: Sonne etwas höher (lange, weiche Schatten) und wärmer, Schatten bläulich
      const e = g.env, d = e.sunDir, k = Math.hypot(d.x, d.z) || 1, el = 0.3;
      d.set(d.x / k * Math.cos(el), Math.sin(el), d.z / k * Math.cos(el));
      e.sun.color.set('#ffa257'); e.sun.intensity = 3.1; if (g.scene.fog) g.scene.fog.color.set('#dba487'); e.hemi.color.set('#9fb0ea'); e.hemi.groundColor.set('#6a4a3c'); e.hemi.intensity = 0.35;
      // weniger Umgebungslicht auf der Stadt -> Sonne und Schatten kommen richtig raus (three r160: nur je Material einstellbar)
      if (e.photoSkyOn) this.city.group.traverse((o) => { const m = o.material; if (m?.isMeshStandardMaterial && o.name !== 'Sea' && !(m.metalness > 0.4)) m.envMapIntensity = 0.36; });
    }
    if (big) bergPlatz(g.scene);
    // Boden der Umgebung brauchen wir nicht (eigener Straßenboden/Meer), Hügel weit weg dürfen bleiben
    g.scene.traverse((o) => { if (o.name === 'Ground') o.visible = false; });
    if (big && g.env.photoSkyOn) this.city.group.traverse((o) => { const m = o.material; if (m?.isMeshStandardMaterial && o.name !== 'Sea' && !(m.metalness > 0.4)) m.envMapIntensity = 0.55; });
    if (!fcMap && !big) {
      g.scene.fog && (g.scene.fog.color.set('#0c0a1e'));
      // ein bisschen buntes Licht der Stadt (lila/blau von oben, warm vom Boden)
      g.scene.add(new THREE.HemisphereLight('#6a4cff', '#ff7a3a', 0.35));
    }
    g.decor = { crowdMeshes: [], update() {}, group: new THREE.Group() };
    g.scenery = null;
    g.minimap = { rotate: false, draw() {}, update() {} };
    g.racingLine = new THREE.Group();
    g.conditions = { time, weather: 'clear', base: 1, grip: 1, wet: 0 };
    g.exposure = g.renderer.toneMappingExposure;
    g.sparks = new Sparks(g.scene);
    this.sparks = g.sparks;
    g.audio.raining = false;

    // Spieler
    g.mode = 'pursuit';
    g.raceOptions = { mode: 'pursuit', track: 'pursuit' };
    g.race = null;
    g.player = g.createPlayerCar(g.playerTeamId());
    g.player.isPlayer = true;
    g.player.frozen = false;
    g.player.resetToTrack = () => {};   // R-Taste aus: kein Wegbeamen vor der Polizei (rückwärts fahren geht immer)
    g.scene.add(g.player.object);
    if (ultra) { ultraPaint(g.player.body); tyreText(g.player); if (!mobil() && g.settings.data.graphics.spiegel) { g.reflect = new LiveReflections(); g.reflect.attach(g.player); g.reflectHide = null; } }
    this.player = g.player;
    const [si, sj] = [3, 5];
    if (this.city.net) { const n = this.city.net, e = n.edges.find((x) => x.name === 'nord') || n.edges[0], a = n.at(e, e.len * 0.25, 2.6); this.#place(g.player, new THREE.Vector3(a.x, 0, a.z), a.yaw); }
    else this.#place(g.player, node(si, sj).add(new THREE.Vector3(-3.5, 0, -30)), 0);
    // Stadtverkehr
    this.traffic = new Traffic(this.city, this.street ? 14 : q === 'low' ? 24 : 44);
    g.scene.add(this.traffic.group);
    this.traffic.reset(g.player.physics.position);

    // Polizei-Pool (vorher bauen -> kein Ruckeln, wenn neue dazukommen)
    this.cops = [];
    for (let k = 0; k < POOL; k++) {
      const swat = k >= 10, fast = k >= 6 && k < 10;
      const car = new Car({
        bare: true, teamId: 'police', name: swat ? 'Spezialeinheit' : 'Polizei', track: g.track, controller: null,
        livery: swat ? { primary: '#0d0f14', secondary: '#1b1f2a', accent: '#ff2a2a', finish: 'matte' } : { primary: '#f2f4f8', secondary: '#0c1d4a', accent: '#1f6bff', finish: 'gloss' },
        model: { number: swat ? 6 : 110, text: swat ? 'SWAT' : 'POLIZEI' },
      });
      makeStreetCar(car, swat ? 'swat' : fast ? 'interceptor' : 'police');
      car.controller = new PoliceAI(this);
      car.swat = swat;
      car.fast = fast;
      car.frozen = false;
      car.sleep = true;
      car.object.visible = false;
      car.proj = g.track.project();
      this.#lightBar(car);
      car.prepareLod();
      g.scene.add(car.object);
      this.cops.push(car);
    }
    this.fx = new JagdFX(this);
    g.cars = [g.player];
    // Hubschrauber (ab 4 Sternen)
    this.heli = this.#buildHeli(); this.helis = [this.heli, this.#buildHeli()];   // der zweite kommt nur in der Luft bei 5+ Sternen
    for (const h of this.helis) g.scene.add(h.group);

    // Kamera + Anzeige
    g.chase.first = true; g.chase.tight = 0;
    if (g.chase.modeName === 'TV') g.chase.next();
    g.hud.show(false);
    this.#hud();
    this.extras = new PursuitExtras(this); this.umwerfen = new Umwerfen(this); this.wetter = big && !this.street ? new Wetter(this, q) : null; this.tageslicht = big && !this.street ? new Tageslicht(this) : null;
    this.luft = big && (q === 'high' || ultra) ? new Luft(this, ultra) : null;
    g.scene.add(this.extras.group);
    this.cine = new Cine(this); this.karte = new Karte(this); this.replay = new Replay(this);
    if (this.duoOpts) this.duo = new Duo(this, this.duoOpts);
    this.crew = new Crew(this);
    g.applySettings();
    this.isCoup = !this.lifeMap && !this.street && this.big && (this.duo || g.save.pursuit?.mode === 'coup');
    // erste Streife
    if (!this.isCoup && !this.lifeMap && !this.street) for (let k = 0; k < COPS[0]; k++) this.#spawnCop(k === 0 ? 70 : 160);
    this.#chooseCar();
  }

  // Auto, Modus und Level wurden im Menü gewählt (PursuitSetup.js) -> Auto fertig machen und los
  #chooseCar() {
    const g = this.game, sv = g.save.pursuit || {}, last = sv.car || 'gt';
    const unlocked = Math.max(1, sv.level || 1);
    let mode = this.street ? 'street' : this.lifeMap ? 'life' : this.duo ? 'coup' : sv.mode || 'free', lvl = Math.min(unlocked, sv.playLevel || unlocked);
    this.choosing = true;
    this.player.frozen = true;
    const pick = (kind) => {
      if (!this.choosing) return;
      this.choosing = false;
      g.audio.click();
      if (!this.duo && !this.lifeMap && !this.street) { g.save.pursuit = { escapes: 0, best: 0, bestTime: 0, level: 1, ...(g.save.pursuit || {}), car: kind, mode, playLevel: lvl }; writeSave(g.save); }
      const pl = this.player, st = pl.physics.stats;
      if (kind === 'gt') {
        const look = gtLook(g.save, g.playerCarInfo().colors);
        makeStreetCar(pl, 'gt', { primary: this.duo?.hostColors?.primary || look.primary, glow: this.duo?.hostColors?.accent || look.glow, rim: this.duo?.hostColors ? undefined : look.rim });
        st.maxSpeed *= 0.86; st.acceleration *= 0.95; st.grip *= 1.04;
        gtApply(g.save, pl);
        if (g.reflect) g.reflect.attach(pl);
        pl.syncVisual(0);
      }
      // Fahrgefühl für die Stadt: Handbremse, früher driften, Nitro statt ERS
      pl.physics.handbrakeOK = true;
      pl.physics.driftMin = 12;
      pl.nitroMode = true;
      pl.ers = 1;
      pl.frozen = false;
      if (this.duo) { this.duo.attach(); this.duoWait = 0; pl.frozen = true; this.#banner(`WARTE AUF ${this.duo.name.toUpperCase()} …`, 'Gleich geht es zu zweit los', 60); return; }
      if (this.street) { this.race = new StreetRace(this, this.street); this.extras.group.visible = false; this.crew.heli.object.visible = false; if (!this.race.net) this.race.begin(); }
      else if (this.lifeMap) this.#startLife();
      else if (g.save.pursuit.mode === 'coup' && this.big) { this.coup = new Coup(this, Math.max(1, Math.min(COUPS.length, g.save.pursuit.coup || 1, g.save.pursuit.playCoup || 1)), Math.max(0, Math.min(3, g.save.pursuit.diff ?? 1))); this.el.querySelector('.pu-mission').classList.remove('hidden'); }
      else if (mode === 'mission') this.#startMission(lvl);
      else this.#banner(this.mapName, 'Fahr, wohin du willst. Rase an der Polizei vorbei oder ramm sie – dann geht die Jagd los!', 5);
    };
    this.pickCar = pick;
    pick(this.duo || this.street ? 'gt' : last);
  }
  // Fahrer-Sicht: Innenraum für das Auto, das man gerade fährt
  #cockpit(dt) {
    const g = this.game, c = this.player, on = this.driving && !!c.eye && g.chase.modeName === 'Cockpit' && !this.cine.locked && !this.cine.puppet && !this.over;
    if (on && !c.geklaut && this.cockpit?.car !== c) { this.cockpit?.dispose(); this.cockpit = new GtCockpit(c, gtLook(g.save, g.playerCarInfo().colors).glow); }
    this.cockpit?.show(on && !c.geklaut); if (on && !c.geklaut) this.cockpit.update(dt, this.cops, this.time);
    const near = on ? 0.06 : 0.3; if (g.camera.near !== near && (on || this.nearIn)) { g.camera.near = near; g.camera.updateProjectionMatrix(); } this.nearIn = on;
  }
  #startLife() { this.life = new Life(this); this.el.classList.add('leben'); if (this.life.welt) return; this.#banner(this.duo ? `FREIES LEBEN MIT ${this.duo.name.toUpperCase()}` : 'FREIES LEBEN', this.life.ski ? 'Keine Polizei. Geh in Häuser oder zum Skipark 🎿 auf der Karte' : 'Keine Polizei. Steig aus und geh in Häuser, sie stehen auf der Karte', 5); }
  // zu zweit: warten, bis beide geladen haben
  #duoStart(dt) {
    this.duoWait += dt; this.duo.pre(dt); if (this.duo.mateReady) { this.duoWait = null; this.player.frozen = false; this.hideBanner(); if (this.lifeMap) { this.duo.begin(); this.#startLife(); return; } this.coup = new Coup(this, this.duo.level, this.duo.diff); this.el.querySelector('.pu-mission').classList.remove('hidden'); this.duo.begin(); }
    else if (this.duoWait > 60 || this.duo.left) { this.duoWait = null; this.lose('Dein Freund ist nicht dabei. Versucht es nochmal!'); }
  }

  #startMission(level) {
    this.mission = new Mission(this, level);
    this.game.scene.add(this.mission.group);
    this.el.querySelector('.pu-mission').classList.remove('hidden');
    const s0 = startStarsFor(level);
    if (s0) this.#setStars(s0, `Level ${level}: Die Polizei sucht dich schon!`);
    this.#banner(`LEVEL ${level}`, `Fahr zu ${this.mission.total} Checkpoints und bleib jeweils 1 Sekunde drin!`, 4);
  }

  #missionDone() {
    const g = this.game, m = this.mission, lv = m.level;
    const bonus = 60 + lv * 35 + this.stars * 25;
    this.#earn(bonus, `Level ${lv} geschafft!`);
    const sv = g.save.pursuit;
    sv.level = Math.max(sv.level || 1, lv + 1);
    sv.playLevel = lv + 1;
    writeSave(g.save);
    g.audio.fanfare();
    this.over = true;
    this.result(`
      <h2 class="win">LEVEL ${lv} GESCHAFFT!</h2>
      <div class="pu-res-grid">
        <div><b>${m.total}/${m.total}</b><small>Checkpoints</small></div>
        <div><b>${'★'.repeat(this.maxStars) || '–'}</b><small>meiste Sterne</small></div>
        <div><b>+${this.coins}</b><small>Coins verdient</small></div>
      </div>
      <div class="pu-res-btns"><button class="btn cyan" data-pu="next">Level ${lv + 1} ▶</button><button class="btn ghost" data-pu="menu">Menü</button></div>`, { next: () => g.startPursuit(true) });
  }

  #place(car, pos, yaw) {
    car.physics.reset(pos, yaw);
    car.proj = this.game.track.project();
    car.syncVisual(0);
  }

  resetPlayer() {
    const ph = this.player.physics;
    const [i, j] = this.city.nodeAt(ph.position.x, ph.position.z);
    const v = node(i, j);
    const alongX = Math.abs(ph.forward.x) > Math.abs(ph.forward.z);
    this.#place(this.player, v.clone().add(alongX ? new THREE.Vector3(-Math.sign(ph.forward.x) * 14, 0, Math.sign(ph.forward.x) * 3.5) : new THREE.Vector3((ph.forward.z >= 0 ? -1 : 1) * 3.5, 0, -Math.sign(ph.forward.z) * 14)), alongX ? Math.sign(ph.forward.x) * Math.PI / 2 : ph.forward.z >= 0 ? 0 : Math.PI);
  }

  #lightBar(car) { car.lights = new Lichtbalken(car); }

  #buildHeli() {
    const model = buildHelicopter({ body: '#101f4d', stripe: '#e9eef8', text: 'POLIZEI' }), { group, blink } = model;
    // Suchscheinwerfer: heller Kegel + Lichtkreis am Boden
    const cone = new THREE.Mesh(new THREE.ConeGeometry(7, 60, 24, 1, true).translate(0, -30, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.6, 0.68), transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, fog: true }));   // schwacher Lichtkegel (nicht leuchtend, sonst überstrahlt er)
    const spot = new THREE.Mesh(new THREE.CircleGeometry(8, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: Pursuit.glowTex, color: new THREE.Color(0.9, 0.92, 1.0), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    group.add(cone);
    group.visible = false;
    spot.visible = false;
    this.game.scene.add(spot);
    return { group, model, blink, cone, spot, pos: new THREE.Vector3(0, 60, 0), on: false, sees: false };
  }

  // ------------------------------------------------------------ Polizei kommt / geht
  #spawnCop(minDist = 140, opts = {}) {
    const free = this.cops.find((c) => c.sleep && (opts.swat == null || c.swat === opts.swat) && (opts.fast == null || c.fast === opts.fast)) || this.cops.find((c) => c.sleep && (opts.swat == null || c.swat === opts.swat)) || this.cops.find((c) => c.sleep);
    if (!free) return null;
    const pp = this.player.physics.position;
    // Kreuzung in passendem Abstand, möglichst außer Sicht
    let best = null, bs = -1;
    for (let t = 0; t < (this.city.net ? 8 : 30); t++) {
      const v = this.city.net ? this.spot(minDist, minDist + 200) : node(Math.floor(Math.random() * (N + 1)), Math.floor(Math.random() * (N + 1)));
      if (!v) continue;
      const d = v.distanceTo(pp);
      if (d < minDist || d > minDist + 200) continue;
      const hidden = !this.city.sees(v.x, v.z, pp.x, pp.z);
      const s = (hidden ? 2 : 1) + Math.random();
      if (s > bs) { bs = s; best = v; }
    }
    if (!best) return null;
    const yaw = Math.atan2(pp.x - best.x, pp.z - best.z);
    const snap = best.yaw != null ? best.yaw : Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
    free.sleep = false; free.parked = false;
    free.object.visible = true;
    free.controller.wp = null;
    free.patrol = null;
    free.sees = false;
    free.role = Math.random() < 0.38 ? 'cut' : 'chase';
    if (best.yaw != null) this.#place(free, best, best.yaw);
    else this.#place(free, best.clone().add(new THREE.Vector3(-Math.cos(snap) * 3.5, 0, Math.sin(snap) * 3.5)), snap);
    if (!this.game.cars.includes(free)) this.game.cars.push(free);
    return free;
  }

  #sleepCop(c) {
    c.sleep = true; c.parked = c.waiting = false; c.launch = null;
    c.object.visible = false;
    c.physics.position.set(0, -100, 0);
    this.game.cars = this.game.cars.filter((x) => x !== c);
  }

  // Straßensperre: zwei quer stehende Polizeiautos an der Kreuzung vor dir
  #roadblock() {
    const ph = this.player.physics;
    if (this.city.net) {   // auf der Straße, die du gerade fährst, ein Stück voraus
      const n = this.city.net, a = n.nearest(ph.position.x, ph.position.z), p0 = n.at(a.e, a.s), dir = p0.dx * ph.forward.x + p0.dz * ph.forward.z > 0 ? 1 : -1;
      let e = a.e, s = a.s + dir * 110;
      if (s < 12 || s > e.len - 12) {
        const over = s < 12 ? -s : s - e.len, nd = s < 12 ? e.a : e.b, o = n.adj[nd].filter((q) => q.e !== e && q.e.len > 50);
        if (!o.length) return;
        const q = o[Math.floor(Math.random() * o.length)]; e = q.e; const u = Math.min(e.len - 15, Math.max(22, over)); s = e.a === nd ? u : e.len - u;
      }
      const block = [];
      for (const off of [-0.23, 0.23]) {
        const c = this.#spawnCop(0); if (!c) break;
        const p = n.at(e, s, off * e.w); this.#place(c, new THREE.Vector3(p.x, 0, p.z), p.yaw + Math.PI / 2 + off); c.parked = true; block.push(c);
      }
      if (block.length) { this.roadblocks.push({ cars: block, until: this.time + 40 }); this.#banner('STRASSENSPERRE!', 'Vor dir – nimm eine andere Straße', 2.5); }
      return;
    }
    const alongX = Math.abs(ph.forward.x) > Math.abs(ph.forward.z);
    const [ci, cj] = this.city.nodeAt(ph.position.x, ph.position.z);
    const di = alongX ? Math.sign(ph.forward.x) : 0, dj = alongX ? 0 : Math.sign(ph.forward.z);
    const i = ci + di * 2, j = cj + dj * 2;
    if (i < 0 || j < 0 || i > N || j > N) return;
    const v = node(i, j).add(new THREE.Vector3(-di * 14, 0, -dj * 14));   // kurz vor der Kreuzung
    const block = [];
    for (const off of [-4.2, 4.2]) {
      const c = this.#spawnCop(0);
      if (!c) break;
      const p = v.clone().add(alongX ? new THREE.Vector3(0, 0, off) : new THREE.Vector3(off, 0, 0));
      this.#place(c, p, (alongX ? 0 : Math.PI / 2) + (off > 0 ? 0.25 : -0.25));
      c.parked = true;
      block.push(c);
    }
    if (block.length) { this.roadblocks.push({ cars: block, until: this.time + 40 }); this.#banner('STRASSENSPERRE!', 'Vor dir – nimm eine andere Straße oder eine Gasse', 2.5); }
  }

  // ------------------------------------------------------------ Hauptschleife
  update(dt) {
    const g = this.game; dt = this.cine.time(dt);
    if (this.replay.playing) { this.time += this.cine.real * 0.5; this.#lights(dt); this.city.update(dt, this.time, g.camera.position); this.cine.update(); this.#siren(); return; }
    if (g.chase.modeName === 'TV') { g.chase.next(); g.hud.setCamera?.(g.chase.modeName); }
    if (this.choosing) { this.player.syncVisual(dt); g.chase.update(dt, this.player); this.city.update(dt, this.time += dt, g.camera.position); return; }
    if (this.duoWait != null) { this.#duoStart(dt); this.player.syncVisual(dt); g.chase.update(dt, this.player); this.city.update(dt, this.time += dt, g.camera.position); return; }
    if (this.wahl?.offen && !this.duo) { this.time += dt; this.wahl.kamera(dt); this.tageslicht?.update(dt); g.env.follow(this.wahl.mitte, g.camera, dt); this.traffic.update(dt, g.cars, this.strasse); this.city.update(dt, this.time, this.wahl.mitte); this.life.welt.update(dt); return; }   // Menü über der Stadt
    this.time += dt; const net = this.duo && !this.duo.host; if (this.duo) { this.duo.pre(dt); this.duo.tick(dt); this.jammed = Math.max(0, (this.jammed || 0) - dt); this.immune = Math.max(0, (this.immune || 0) - dt); }
    if (net) { if (!this.over) this.#logicNet(dt); } else if (!this.over && (!this.race || this.race.police) && (this.duo || !this.cine.locked)) this.#logic(dt);
    // Physik in festen Schritten (wie im Rennen)
    this.acc = (this.acc || 0) + dt;
    const STEP = 1 / 120;
    let impact = 0;
    while (this.acc >= STEP) {
      for (const c of g.cars) {
        if (c.sleep || c.remote || net && c.net) continue;
        if (this.over && c === this.player) c.frozen = true;
        c.update(STEP);
        if (c === this.player && this.popped > 0 && c.physics.speed > 22) c.physics.velocity.multiplyScalar(0.993);   // Reifen platt
        const h = this.city.collide(c.physics);
        if (this.city.rampAt) this.#hop(c, STEP);
        if (c === this.player) impact = Math.max(impact, h);
      }
      const hits = resolveCollisions(g.cars);
      for (const [car, v] of hits) {
        if (v > 3) this.sparks.emit(car.physics.position, car.physics.forward.negate(), 6, 0.4);
        if (car === this.player) impact = Math.max(impact, v);
      }
      // Polizei gerammt?
      if (!this.race && hits.get(this.player) > 4) {
        const pph = this.player.physics;
        const cop = g.cars.find((c) => c !== this.player && c.physics.position.distanceTo(pph.position) < 6);
        // nur wenn DU reinfährst (nicht wenn die Polizei dich rammt)
        const mine = cop && pph.velocity.dot(tmpV.copy(cop.physics.position).sub(pph.position).normalize()) > 4;
        if (cop && mine && this.time - this.rammedAt > 5 && !this.over) {
          this.rammedAt = this.time;
          if (this.stars === 0) this.#setStars(1, 'Polizei gerammt!');
          else if (this.stars < this.starCap) this.#setStars(this.stars + 1, 'Polizei gerammt!');
        }
      }
      this.acc -= STEP;
    }
    this.crew.update(dt);
    // Verkehr (einmal pro Bild reicht)
    { const ph = this.strasse.physics, y = ph.yaw; carBeam.value.set(ph.position.x, ph.position.z, Math.sin(y), Math.cos(y));
      // Sonne/Mond und ihr Schatten-Bereich fahren mit (etwas vor dem Auto, auf 2 m gerundet -> Schatten zittern nicht)
      const a = this.sunAt ||= new THREE.Vector3(); a.set(Math.round((ph.position.x + Math.sin(y) * (this.life?.away ? 0 : 26)) / 2) * 2, this.life?.ski?.on ? Math.round(ph.position.y / 2) * 2 : 0, Math.round((ph.position.z + Math.cos(y) * 26) / 2) * 2); g.env.follow(a, g.camera, dt); if (g.env.flood) g.env.flood.visible = false; }
    const th = this.traffic.update(dt, g.cars, this.strasse);
    for (const [car, v] of th) if (v > 3) this.sparks.emit(car.physics.position, car.physics.forward, 8, 0.4);
    const tv = th.get(this.player) || 0;
    if (tv > 3) {
      impact = Math.max(impact, tv);
      if (!this.over && this.stars === 0 && this.anySees) this.#setStars(1, 'Unfall vor den Augen der Polizei!');
    }
    this.lastImpact = impact; if (impact > 3) { g.audio.crash(Math.min(1, impact / 25)); this.sparks.emit(this.player.physics.position, this.player.physics.forward, 10, 0.5); }
    this.umwerfen?.update(dt); this.luft?.update(dt); this.wetter?.update(dt); this.tageslicht?.update(dt);
    for (const c of g.cars) { c.physics.weich = true; c.syncVisual(dt); if (c.hop) { const u = c.hop, o = c.object.rotation; o.order = 'YXZ'; o.x += ((u.y > 0.03 ? -Math.atan2(u.v, Math.max(8, Math.abs(c.physics.speed))) : 0) - o.x) * Math.min(1, dt * 9); } c.lod(g.camera.position); }
    if (this.popped > 0) {
      this.popped -= dt;
      if (this.driving && Math.random() < 0.5 && this.player.physics.kmh > 30) this.sparks.emit(this.player.physics.position, this.player.physics.forward.clone().negate(), 3, 0.3, '#ffcf6a');
    }
    this.race?.late(); if (this.race) this.race.update(dt); else if (!this.over) this.extras.update(dt);
    this.playerCurve = this.city.curveAt(this.player.physics.position.x, this.player.physics.position.z);
    // Nitro-Flammen
    const fl = this.player.flames;
    if (fl) {
      fl.visible = !!this.player.ersActive;
      if (fl.visible) fl.children.forEach((m, i) => m.scale.set(1, 1, 0.7 + Math.random() * 0.6 + (i % 2) * 0.2));
    }
    if (this.coup && !this.over) this.coup.update(dt);
    this.life?.update(dt); if (!g.paused) this.tuer?.update(dt); if (this.tuer?.aktiv && this.over) this.tuer.ende(); if (this.tuer && !this.tuer.aktiv) this.tuer = null;
    if (this.mission && !this.over) {
      const r = this.mission.update(dt);
      if (r === 'next') {
        this.#earn(15, `Checkpoint ${this.mission.i}/${this.mission.total}`);
        g.audio.coin?.();
        this.#banner(`CHECKPOINT ${this.mission.i}/${this.mission.total}`, 'Weiter zum nächsten!', 1.4);
      } else if (r === 'done') this.#missionDone();
      else if (r === 'inside' && !this.insideBeep) { this.insideBeep = true; g.audio.click(); }
      if (r !== 'inside') this.insideBeep = false;
    }
    this.#lights(dt);
    this.#heliTick(dt);
    this.city.update(dt, this.time, this.auge);
    this.sparks.update(dt); this.fx.update(dt);
    this.#cockpit(dt);
    if (this.driving) { if (this.camHome) { g.camera.position.copy(this.camHome); this.camHome = null; } g.chase.update(dt, this.player); this.#camWall(); } else if (!this.cine.puppet && this.coup?.phase !== 'fertig') this.crew.camera(dt);
    this.life?.welt?.tel.blick(g.camera); if (this.wahl?.offen) this.wahl.kamera(dt); this.cine.update(); if (!this.over || this.cine.scene) this.replay.rec();
    g.audio.update(this.player, Infinity, !this.over && this.driving, this.race ? g.cars : null);
    this.#siren();
    this.#drawHud(dt); this.duo?.post(dt);
  }

  viertelName(x, z) { return this.big ? stadtteil(x, z) : this.placeName; }
  get placeName() { return this.big ? 'Apex City' : this.fc ? 'Follower City' : 'Neon-Viertel'; }

  raid() { this.#setStars(2, 'Polizei! Fahr weiter ins Ziel!'); this.game.radio?.say?.('Illegales Straßenrennen gemeldet, alle Einheiten!', { key: 'puraid', cooldown: 5 }); this.#spawnCop(110); this.#spawnCop(150); }
  #setStars(n, why) {
    if (this.lifeMap) return;
    if (this.duo && !this.duo.host && !this.netting && !this.over) { if (n !== this.stars) this.duo.send('stars', n, why || ''); return; }
    const up = n > this.stars;
    if (this.stars === 0 && n > 0) { this.chaseT = 0; this.#banner('GESUCHT!', why || 'Die Polizei ist hinter dir her!', 2.2); }
    else if (up) this.#banner(`${'★'.repeat(n)}`, why || 'Fahndung erhöht!', 2);
    this.stars = n;
    this.maxStars = Math.max(this.maxStars, n);
    this.starT = 0; this.hiddenT = 0;
    this.lastSeen.copy(this.player.physics.position);
    if (up) this.game.audio.horn?.('siren');
    const R = this.game.radio;
    if (up && R) {
      const msg = { 1: 'Zentrale an alle Einheiten: verdächtiges Fahrzeug in ' + this.placeName + '. Aufhalten!', 3: 'Zentrale: Straßensperren werden errichtet!', 4: 'Hubschrauber ist in der Luft!', 5: 'Spezialeinheit angefordert – Nagelbänder werden ausgelegt!', 6: 'ALLE verfügbaren Einheiten nach ' + this.placeName + '!' }[n];
      if (msg) R.say(msg, { key: 'pu' + n, cooldown: 5 });
    }
  }

  #logic(dt) {
    const pl = this.player.physics, pp = pl.position;
    // wer sieht mich? (4x pro Sekunde reicht)
    this.seeT = (this.seeT || 0) - dt;
    if (this.seeT <= 0) {
      this.seeT = 0.25;
      this.anySees = false;
      const D = this.duo, L = D?.targets(); let far = 1e9;
      for (const c of this.cops) {
        if (c.sleep) { c.sees = false; continue; }
        if (D) {   // zu zweit: jedes Polizeiauto jagt den, den es sieht (sonst den Nächsten)
          c.sees = false; c.prey = D.near(c.physics.position, L) || { ph: pl }; if (this.jammed > 0) continue; let bd = 1e9;
          for (const t of L) { const q = t.ph.position, e = c.physics.position.distanceTo(q); if (e < bd && e < (t.foot ? 75 : this.stars ? 170 : 70) && q.y <= 9 && this.city.sees(c.physics.position.x, c.physics.position.z, q.x, q.z)) { bd = e; c.prey = t; c.sees = this.anySees = true; } }
          if (c.sees && bd < far) { far = bd; this.lastSeen.copy(c.prey.ph.position); } continue;
        }
        const d = c.physics.position.distanceTo(pp);
        c.sees = d < (this.crew.mode === 'foot' ? 75 : this.stars ? 170 : 70) && !(pp.y > 9) && !this.coup?.inside && this.city.sees(c.physics.position.x, c.physics.position.z, pp.x, pp.z);
        if (c.sees) this.anySees = true;
        // zu schnell an der Streife vorbei
        if (this.stars === 0 && this.driving && c.sees && d < 55 && pl.kmh > 100) this.#setStars(1, `${Math.round(pl.kmh)} km/h – geblitzt!`);
      }
      for (const h of this.helis) if (h.on && h.sees) this.anySees = true;
      for (const b of this.crew.boats?.police || []) if (b.on && b.sees) this.anySees = true;
      if (D) { for (const o of this.crew.officers) if (o.state === 'run') { const t = D.near(o.pos, L); if (t?.foot && t.ph.position.distanceTo(o.pos) < 45) this.anySees = true; } if (!L.length) this.anySees = false; }
      else if (this.crew.officersNear(45) && this.crew.mode === 'foot') this.anySees = true;
      if (!D && this.coup?.inside) this.anySees = false;
    }
    // Knapp vorbei (ohne Berührung) -> Bonus
    if (this.driving && pl.kmh > 130 && this.player.controls.throttle > 0.5 && this.time - this.nearAt > 2.5) {
      for (const c of this.cops) {
        if (c.sleep) continue;
        const d = c.physics.position.distanceTo(pp);
        if (d < 4.2 && d > 2.4 && this.time - this.rammedAt > 1) { this.nearAt = this.time; this.#earn(9, 'Knapp vorbei!'); this.replay.mark(20 + pl.kmh / 20, 'Knapp vorbei', 1); this.player.ers = Math.min(1, (this.player.ers || 0) + 0.12); break; }
      }
    }
    this.#drift(dt);
    if (this.stars > 0) {
      this.chaseT += dt;
      if (this.anySees) { this.hiddenT = 0; if (!this.duo) this.lastSeen.copy(pp); this.lastSeenAt = this.time; this.starT += dt; }
      else if (!(this.duo ? this.duo.anyInside : this.coup?.inside) && !(this.coup?.flight && !this.coup.flight.landing && (this.crew.aloft || this.duo?.air)) && !(this.coup?.alarm && this.coup.launched < 1)) this.hiddenT += dt;
      if (this.starT > STAR_UP_S && this.stars < (this.race ? 3 : this.starCap)) this.#setStars(this.stars + 1, 'Die Jagd wird heißer!');
      const need = this.escapeNeed;
      // aus der Stadt hinausgeflogen: dort ist die Polizei nicht mehr zuständig
      this.outT = (this.crew.flying || this.crew.mode === 'boat') && Math.max(Math.abs(pp.x), Math.abs(pp.z)) > this.H + 30 ? (this.outT || 0) + dt : 0;
      if (this.hiddenT >= need || this.outT > 2.5) this.#escaped();
      // Straßensperren ab 3 Sternen
      if (this.stars >= 3 && this.driving && this.time - this.blockAt > 24 && this.anySees && pl.kmh > 60) { this.blockAt = this.time; this.#roadblock(); }
      if (this.stars >= 5 && !this.duo && this.driving && this.time - (this.spikeAt || 0) > 18 && this.anySees && pl.kmh > 80) { this.spikeAt = this.time; this.extras.layStrip(); this.#banner('NAGELBAND!', 'Vor dir auf der Straße – ausweichen!', 1.8); }
      if (this.hiddenT > 0.5 && !this.lostMsg) { this.lostMsg = true; this.game.radio?.say('Sichtkontakt verloren! Umgebung absuchen!', { key: 'pulost', cooldown: 12 }); }
      if (this.anySees) this.lostMsg = false;
      this.#bustTick(dt, pl, pp);
    } else this.bustT = 0;
    // Anzahl Polizei an Sterne anpassen
    const lim = this.coup?.copLimit, want = this.lifeMap ? 0 : Math.min(this.coup?.copMax ?? 99, lim ?? 99, COPS[this.stars]), active = this.cops.filter((c) => !c.sleep && !c.parked && !c.waiting && !c.launch);
    this.spawnT = (this.spawnT || 0) - dt;
    if (active.length < want && this.spawnT <= 0 && lim == null) { this.spawnT = this.stars ? 2.5 : 6; this.#spawnCop(this.stars ? 150 : 120, { swat: this.stars >= 5 && Math.random() < 0.45, fast: this.stars >= 3 && Math.random() < 0.5 }); }
    const T = this.duo?.targets();
    for (const c of active) {
      const d = T?.length ? Math.min(...T.map((t) => c.physics.position.distanceTo(t.ph.position))) : c.physics.position.distanceTo(pp);
      // weit weg und außer Sicht -> verschwindet (oder taucht näher wieder auf)
      if (d > (lim == null ? 420 : 900) || (lim == null && active.length > want && d > 200 && !c.sees)) this.#sleepCop(c);
    }
    for (const rb of this.roadblocks) if (this.time > rb.until || rb.cars.every((c) => c.physics.position.distanceTo(pp) > 300)) { rb.cars.forEach((c) => this.#sleepCop(c)); rb.done = true; }
    this.roadblocks = this.roadblocks.filter((r) => !r.done);
  }
  // Drift-Bonus: Auto rutscht seitlich (Winkel zwischen Fahrtrichtung und Nase), je länger desto mehr Coins. Rechnet jeder für sich, auch zu zweit.
  #drift(dt) {
    const pl = this.player.physics; if (this.race) { this.driftT = 0; return; }
    if (pl.drifting && pl.kmh > 40) { this.driftT = (this.driftT || 0) + dt; this.driftOff = 0; return; }
    if (!this.driftT || (this.driftOff = (this.driftOff || 0) + dt) <= 0.35) return;
    const t = this.driftT; this.driftT = 0; if (t <= 1) return;
    let co = Math.min(20, Math.round(t * 7));   // höchstens 20 je Drift
    if (this.lifeMap) {   // Freies Leben: höchstens 60 Drift-Coins pro Minute
      const L = this.driftGeld = (this.driftGeld || []).filter((q) => this.time - q[0] < 60); co = Math.min(co, 60 - L.reduce((a, q) => a + q[1], 0)); if (co > 0) L.push([this.time, co]);
    }
    if (co > 0) this.#earn(co, `Drift ${t.toFixed(1)} s`);
    this.player.ers = Math.min(1, (this.player.ers || 0) + t * 0.08);   // Drift lädt Nitro
    if (t > 3.5) this.#banner('MEGA-DRIFT!', `${t.toFixed(1)} Sekunden quer`, 1.4);
  }
  // zu zweit, nicht Host: die Polizei kommt übers Netz, nur "erwischt" rechnet jeder für sich
  #logicNet(dt) { const pl = this.player.physics; this.#drift(dt); if (this.stars > 0) { this.chaseT += dt; this.#bustTick(dt, pl, pl.position); if (this.anySees) this.lastSeen.copy(pl.position); } else this.bustT = 0; }

  // Erwischt: Polizei ganz nah und du stehst
  #bustTick(dt, pl, pp) {
      if (this.duo && (this.duo.myOut || this.immune > 0 || this.coup?.inside)) { this.bustT = 0; return; }
      let near = 0;
      for (const c of this.cops) if (!c.sleep && c.physics.position.distanceTo(pp) < 7.5) near++;
      const foot = this.crew.mode === 'foot', arrest = this.crew.officersNear(1.9);
      const boat = this.crew.mode === 'boat';
      if (foot) near = arrest; else if (boat) near = this.crew.boats.police.filter((b) => b.on && b.near).length; else if (this.crew.aloft) near = this.crew.flying ? this.helis.filter((h) => h.near).length : 0; else near += arrest;
      // zu Fuß: Polizist packt dich (schnell) – im Auto: eingekesselt und stehen – in der Luft: zur Landung gezwungen (langsam)
      if (near && (foot || this.crew.flying || pl.kmh < (boat ? 32 : 14))) this.bustT += dt * (foot ? (this.coup ? [0.95, 1.25, 1.6, 2][this.coup.diff ?? 1] : 1.6) : this.crew.flying ? 0.5 : (near > 1 ? 1.4 : 1) / (this.player.armor || 1));
      else this.bustT = Math.max(0, this.bustT - dt * 1.5);
      if (this.bustT >= 3) this.#busted();
  }

  // Polizei sucht in der Nähe des letzten bekannten Orts (zufällige Kreuzung ringsum)
  searchNear(car) {
    if (this.city.net) {
      let g = null;
      for (let t = 0; t < 12; t++) { const v = this.spot(0, 1e9); if (!g || v.distanceTo(this.lastSeen) < g.distanceTo(this.lastSeen)) g = v; if (g.distanceTo(this.lastSeen) < 180) break; }
      car.controller.goal = car.searchGoal = g; car.searchAt = this.lastSeenAt;
      return;
    }
    const [i, j] = this.city.nodeAt(this.lastSeen.x, this.lastSeen.z);
    const ri = Math.max(0, Math.min(N, i + Math.round((Math.random() - 0.5) * 4)));
    const rj = Math.max(0, Math.min(N, j + Math.round((Math.random() - 0.5) * 4)));
    car.controller.goal = node(ri, rj);
    car.searchGoal = car.controller.goal;
    car.searchAt = this.lastSeenAt;
  }

  earnChip(n, total) {
    this.#earn(6, `Neon-Chip ${n}/${total}`);
    this.game.audio.coin?.();
    if (n === total) { this.#earn(180, 'Alle Neon-Chips!'); this.#banner('ALLE CHIPS!', `${total}/${total} gefunden · +180 Coins`, 3); this.game.audio.fanfare(); }
  }

  speedCamera(kmh) {
    this.game.audio.horn?.('beep');
    if (this.stars === 0) this.#setStars(1, `Geblitzt! ${kmh} km/h`);
    else this.#banner('GEBLITZT!', `${kmh} km/h`, 1.2);
  }

  popTyres() {
    this.popped = 8 * (1 - (this.player.spikeProof || 0) * 0.7);
    this.game.audio.crash(0.5);
    this.#banner('REIFEN PLATT!', 'Nagelband erwischt – ein paar Sekunden langsamer', 2);
  }

  get escapeNeed() { return 5 + this.stars * 2.5; }

  #earn(n, why) {
    this.coins += n;
    this.game.wallet.add(n, why);
  }

  #escaped(net = false) {
    if (this.over) return; if (this.duo) { if (!this.duo.host && !net) { if (this.stars > 0) this.duo.send('esc', 'bitte'); return; } if (this.duo.host) this.duo.send('esc'); }
    const s = this.stars || (net ? this.wasStars || 1 : 0), air = this.crew.flying, c = this.race ? 25 : Math.round((REWARD[s] + this.chaseT * 2) * (this.coup ? [0.25, 0.5, 0.9, 1.4][this.coup.diff] ?? 0.5 : air ? 2 : 1));   // im Coup zählt vor allem die Beute
    this.escapes++;
    this.#earn(c, `Entkommen! ${'★'.repeat(s)}`);
    const sv = this.game.save;
    sv.pursuit = sv.pursuit || { escapes: 0, best: 0, bestTime: 0 };
    sv.pursuit.escapes++;
    sv.pursuit.best = Math.max(sv.pursuit.best, s);
    sv.pursuit.bestTime = Math.max(sv.pursuit.bestTime, Math.round(this.chaseT));
    writeSave(sv);
    this.game.audio.fanfare();
    this.replay.mark(30 + s * 4, 'Entkommen', 0.4);
    this.#banner(air ? 'WEGGEFLOGEN!' : 'ENTKOMMEN!', `${air ? 'Doppelte Belohnung · ' : ''}${'★'.repeat(s)} · ${Math.round(this.chaseT)} s Jagd · +${c} Coins`, 3.5);
    this.stars = 0; this.bustT = 0; this.starT = 0; this.hiddenT = 0;
    for (const rb of this.roadblocks) rb.cars.forEach((x) => this.#sleepCop(x));
    this.roadblocks = [];
    this.extras.clearStrips();
    this.game.radio?.say('Zentrale: Wir haben ihn verloren … Fahndung eingestellt.', { key: 'puesc', cooldown: 5 });
    for (const c of this.cops) { c.sees = false; c.patrol = null; c.controller.wp = null; }
  }

  #busted() {
    if (this.duo) { this.bustT = 0; if (this.crew.flying) { this.duo.send('lost'); this.lose('Zur Landung gezwungen!'); } else this.duo.caught(); return; }
    this.over = true; const g = this.game, loot = this.coup?.loot || 0;
    g.audio.coinLoss?.(); this.ui.bust.classList.add('hidden');
    const html = `
      <h2>ERWISCHT!</h2>${this.mission ? `<p class="pu-res-sub">Level ${this.mission.level} · Checkpoint ${this.mission.i}/${this.mission.total}</p>` : loot ? `<p class="pu-res-sub">Die Beute ist weg (${loot} Coins)</p>` : ''}
      <div class="pu-res-stars">${'★'.repeat(this.maxStars)}<i>${'★'.repeat(MAX_STARS - this.maxStars)}</i></div>
      <div class="pu-res-grid">
        <div><b>${Math.round(this.chaseT)} s</b><small>letzte Jagd</small></div>
        <div><b>${this.escapes}</b><small>entkommen</small></div>
        <div><b>+${this.coins}</b><small>Coins verdient</small></div>
      </div>
      <div class="pu-res-btns"><button class="btn cyan" data-pu="again">Nochmal</button><button class="btn ghost" data-pu="menu">Menü</button></div>`;
    this.cine.arrest(() => this.result(html));
  }

  // ------------------------------------------------------------ Blaulicht, Hubschrauber, Sirene
  #lights(dt) {
    const t = this.time;
    for (const c of this.cops) {
      if (c.sleep || !c.lights) continue;
      c.lights.tick(t, this.stars > 0 || c.parked || this.over && this.maxStars > 0);
    }
  }

  // Sprungschanzen: Höhe aus der Rampe, danach freier Flug
  #hop(c, dt) {
    const p = c.physics.position, u = c.hop ||= { y: 0, v: 0, air: 0, x: 0, z: 0 }, b = this.city.rampAt(p.x, p.z);
    if (u.air === 0 && u.y <= b + 0.03 && b - u.y < 0.6) { u.v = b > 0 ? Math.min(11, Math.max(0, (b - u.y) / dt)) : 0; u.y = b; }
    else {
      if (!u.air) { u.x = p.x; u.z = p.z; if (c === this.player && u.v > 4.2 && !this.over) this.cine.jump(c); }
      u.air += dt; u.v -= 14 * dt; u.y += u.v * dt;
      if (u.y <= b) {
        const m = Math.hypot(p.x - u.x, p.z - u.z);
        if (c === this.player && u.air > 0.7 && m > 12 && !this.over) { const n = Math.round(m), co = Math.min(20, Math.round(n / 4)); this.replay.mark(30 + n, `Sprung ${n} m`, 0.8); this.#earn(co, `Sprung ${n} m`); c.ers = Math.min(1, c.ers + 0.25); this.#banner(`SPRUNG! ${n} m`, `+${co} Coins · Nitro aufgeladen`, 1.6); }
        if (c === this.player && u.v < -4) this.game.audio.crash(0.15);
        u.y = b; u.v = 0; u.air = 0;
      }
    }
    p.y = u.y;
  }

  // Sichtlinie in der Luft: steht ein Haus dazwischen?
  #airSees(a, b) {
    const n = Math.ceil(a.distanceTo(b) / 7);
    for (let k = 1; k < n; k++) { const t = k / n; if (roofAt(this.city, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) > a.y + (b.y - a.y) * t + 1) return false; }
    return true;
  }

  // Polizei-Hubschrauber vom Host
  #heliNet(h, dt) {
    const n = h.net; if (!n) { h.group.visible = h.spot.visible = h.sees = h.near = false; return; }
    const pp = this.player.physics.position, k = h.group.visible ? 1 - Math.exp(-dt * 7) : 1; h.group.visible = true; h.on = n.on; h.sees = n.sees; const dx = n.x - h.pos.x, dz = n.z - h.pos.z; h.pos.x += dx * k; h.pos.y += (n.y - h.pos.y) * k; h.pos.z += dz * k;
    h.group.position.copy(h.pos); h.group.rotation.order = 'YXZ'; if (Math.hypot(dx, dz) > 0.6) { const w = Math.atan2(dx, dz) - h.group.rotation.y; h.group.rotation.y += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, dt * 2.5); }
    h.model.turn(dt, 1); h.blink.visible = (this.time % 1) < 0.15; h.cone.visible = false; h.spot.visible = false; h.near = h.on && this.crew.flying && h.pos.distanceTo(pp) < 23;
  }
  #heliTick(dt) {
    if (this.duo && !this.duo.host) { for (const h of this.helis) this.#heliNet(h, dt); return; }
    const T = this.duo ? this.duo.targets() : null, prey = T?.find((t) => t.fly) || T?.[0], ph0 = prey?.ph || this.player.physics, pp = ph0.position, fly = T ? !!prey?.fly : this.crew.flying, plane = T ? !!prey?.plane : this.crew.mode === 'plane';
    this.helis.forEach((h, i) => {
      h.on = i ? fly && this.stars >= 5 : this.stars >= 4 || (fly && this.stars >= 2);
      if (!h.on && !(h.group.visible && h.pos.distanceTo(pp) < 600)) { h.group.visible = false; h.spot.visible = false; h.sees = false; return; }
      if (!h.group.visible) { h.pos.set(pp.x + (i ? -260 : 300), 90, pp.z + 300); h.group.visible = true; }
      // am Boden: fliegt über dir. In der Luft: hängt sich hinter dich (langsamer als du, aber nicht viel) – wer langsam fliegt, wird eingeholt
      const target = tmpV; if (h.lag > 0) h.lag -= dt;
      if (!h.on) target.set(pp.x + 900, 110, pp.z + 900);
      else if (fly) { const f = ph0.forward, s = i ? 1 : -1, back = Math.min(34, 10 + ph0.speed * 0.9); target.set(pp.x - f.x * back + f.z * 9 * s, pp.y + 5, pp.z - f.z * back - f.x * 9 * s); } else target.set(pp.x, 55, pp.z);
      const d = target.clone().sub(h.pos), flatD = Math.hypot(d.x, d.z), sp = Math.min(flatD, (fly ? (plane ? Math.max(48, ph0.speed * 0.97) : 45 + this.stars * 0.8) + (this.coup?.flight?.tail > 0 ? 16 : 0) - (h.lag > 0 ? 14 : 0) : 42) * dt);
      if (flatD > 0.01) { h.pos.x += d.x / flatD * sp; h.pos.z += d.z / flatD * sp; }
      const roof = Math.max(roofAt(this.city, h.pos.x, h.pos.z), roofAt(this.city, h.pos.x + d.x / (flatD || 1) * 18, h.pos.z + d.z / (flatD || 1) * 18)) + 9, wy = Math.max(target.y, roof);
      h.pos.y += Math.max(-9 * dt, Math.min(22 * dt, wy - h.pos.y));
      const v = sp / Math.max(dt, 1e-3);
      h.group.position.copy(h.pos); h.group.rotation.order = 'YXZ';
      const wantYaw = flatD > 6 ? Math.atan2(d.x, d.z) : h.group.rotation.y, dy = Math.atan2(Math.sin(wantYaw - h.group.rotation.y), Math.cos(wantYaw - h.group.rotation.y));
      h.group.rotation.y += dy * Math.min(1, dt * 2.5);
      h.group.rotation.x += (Math.min(0.24, v * 0.005) - h.group.rotation.x) * Math.min(1, dt * 2); h.group.rotation.z += (Math.max(-0.3, Math.min(0.3, -dy * 0.35)) - h.group.rotation.z) * Math.min(1, dt * 2);
      h.model.turn(dt, 1);
      h.blink.visible = (this.time % 1) < 0.15;
      const flat = Math.hypot(pp.x - h.pos.x, pp.z - h.pos.z);
      h.sees = h.on && !(this.jammed > 0) && (fly ? h.pos.distanceTo(pp) < 135 && this.#airSees(h.pos, pp) : flat < 45 && !this.city.underCover(pp.x, pp.z) && !(T ? !T.length : this.coup?.inside));
      // Scheinwerfer zielt auf den Spieler (wenn nah genug)
      const lit = h.on && (!fly || flat < 80), aim = this.aimV ||= new THREE.Vector3();
      if (flat < 80) aim.copy(pp); else aim.set(h.pos.x, 0, h.pos.z);
      h.cone.visible = lit && h.pos.y - aim.y > 3;
      h.cone.position.set(0, -0.2, 0); h.group.updateMatrixWorld();
      h.cone.lookAt(aim.x, aim.y, aim.z); h.cone.rotateX(-Math.PI / 2); h.cone.scale.y = h.pos.distanceTo(aim) / 60;
      h.spot.visible = lit && !fly;
      h.spot.position.set(aim.x, aim.y + 0.16, aim.z);
      h.near = h.on && fly && h.pos.distanceTo(pp) < 23 && (!T || this.crew.flying);
    });
  }

  #siren() {
    const a = this.game.audio;
    if (!a.ctx) return;
    if (!this.sir) {
      const c = a.ctx;
      const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), gn = c.createGain();
      o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 2200; gn.gain.value = 0;
      o1.connect(f); o2.connect(f); f.connect(gn).connect(a.sfxBus);
      o1.start(); o2.start();
      this.sir = { o1, o2, gn };
    }
    const pp = this.player.physics.position;
    let d = Infinity;
    if (this.stars > 0) for (const c of this.cops) if (!c.sleep) d = Math.min(d, c.physics.position.distanceTo(pp));
    const t = a.ctx.currentTime;
    // Heulen: langsam hoch und runter; bei vielen Sternen hektischer "Yelp"
    const rate = this.stars >= 4 ? 3.2 : 0.55;
    const w = (Math.sin(this.time * Math.PI * rate) + 1) / 2;
    const fr = 620 + w * 700;
    this.sir.o1.frequency.setTargetAtTime(fr, t, 0.03);
    this.sir.o2.frequency.setTargetAtTime(fr * 1.005, t, 0.03);
    const vol = this.over ? 0 : this.stars > 0 ? 0.05 * Math.max(0, Math.min(1, 1.2 - d / 160)) : 0;
    this.sir.gn.gain.setTargetAtTime(vol, t, 0.15);
  }

  // ------------------------------------------------------------ Anzeige
  #hud() {
    document.querySelector('#pursuit')?.remove();
    const el = document.createElement('div');
    el.id = 'pursuit';
    el.innerHTML = `
      <div class="pu-top"><div class="pu-stars">${Array.from({ length: MAX_STARS }, () => '<i>★</i>').join('')}</div><div class="pu-status"></div></div>
      <div class="pu-bust hidden"><div class="pu-bust-bar"><i></i></div><span>Gleich erwischt – fahr los!</span></div>
      <canvas class="pu-map" width="440" height="440"></canvas><kbd class="pu-m">M</kbd>
      <div class="pu-speed"><b>0</b><small>km/h</small></div>
      <div class="pu-coins"></div>
      <div class="pu-mission hidden"><i class="pu-arrow">➤</i><div><b></b><small></small></div><div class="pu-hold"><i></i></div></div>
      <div class="pu-nitro"><span>NITRO</span><div><i></i></div></div>
      <div class="pu-banner hidden"><b></b><small></small></div>
      <div class="pu-result hidden"></div>`;
    document.body.appendChild(el);
    this.el = el;
    this.ui = {
      stars: [...el.querySelectorAll('.pu-stars i')], status: el.querySelector('.pu-status'), bust: el.querySelector('.pu-bust'), bustBar: el.querySelector('.pu-bust-bar i'),
      map: el.querySelector('.pu-map'), speed: el.querySelector('.pu-speed b'), coins: el.querySelector('.pu-coins'), banner: el.querySelector('.pu-banner'),
      mission: el.querySelector('.pu-mission'), arrow: el.querySelector('.pu-arrow'), mTitle: el.querySelector('.pu-mission b'), mSub: el.querySelector('.pu-mission small'), hold: el.querySelector('.pu-hold i'),
      nitro: el.querySelector('.pu-nitro i'), nitroBox: el.querySelector('.pu-nitro'),
    };
    this.ui.ctx = this.ui.map.getContext('2d');
    this.mapBg = this.#mapBackground();
  }

  #banner(title, sub, secs = 2.5) {
    const b = this.ui?.banner;
    if (!b) return;
    b.querySelector('b').textContent = title;
    b.querySelector('small').textContent = this.game.pad.satz(sub || '');
    b.classList.remove('hidden');
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => b.classList.add('hidden'), secs * 1000);
  }

  #mapBackground() {
    const c = document.createElement('canvas');
    c.width = c.height = 440;
    const x = c.getContext('2d'), H = this.H, k = 440 / (H * 2);
    if (this.city.net) {
      const C = this.city, im = x.createImageData(440, 440), D = im.data;
      for (let j = 0; j < 440; j++) for (let i = 0; i < 440; i++) {
        const px = (i + 0.5) / k - H, pz = (j + 0.5) / k - H, gi = Math.floor((px - C.ox) / C.cell), gj = Math.floor((pz - C.oz) / C.cell), o = (j * 440 + i) * 4;
        const v = gi < 0 || gj < 0 || gi >= C.w || gj >= C.h ? 3 : C.grid[gj * C.w + gi];
        const col = v === 3 ? [20, 66, 98] : v === 2 ? [92, 98, 128] : [44, 84, 58];
        D[o] = col[0]; D[o + 1] = col[1]; D[o + 2] = col[2]; D[o + 3] = 255;
      }
      x.putImageData(im, 0, 0);
      x.lineJoin = x.lineCap = 'round';
      for (const [col, ex] of [['#10131c', 6], ['#a9afc6', 0]]) { x.strokeStyle = col; for (const e of C.edges) { x.lineWidth = (e.w + ex) * k; x.beginPath(); e.pts.forEach((p, i) => (i ? x.lineTo((p[0] + H) * k, (p[1] + H) * k) : x.moveTo((p[0] + H) * k, (p[1] + H) * k))); x.stroke(); } }
      if (C.stadion) { x.strokeStyle = '#a9afc6'; x.lineWidth = 9 * k; x.beginPath(); BAHN.P.forEach((p, i) => x[i ? 'lineTo' : 'moveTo']((ST.x + p.x + H) * k, (ST.z + p.z + H) * k)); x.closePath(); x.stroke(); }
      x.fillStyle = '#ff8a1e'; for (const o of C.obstacles) x.fillRect((o.x + H) * k - 1, (o.z + H) * k - 1, 2.4, 2.4);
      return c;
    }
    const fcMap = this.city.kind === 'follower';
    x.fillStyle = fcMap ? '#2d4a3a' : '#141522'; x.fillRect(0, 0, 440, 440);
    if (fcMap) { x.fillStyle = '#1b4d6e'; for (const b of this.city.boxes) if (b.w) x.fillRect((b.x0 + H) * k, (b.z0 + H) * k, (b.x1 - b.x0) * k + 0.6, (b.z1 - b.z0) * k + 0.6); }
    x.fillStyle = '#3a3d52';
    for (let i = 0; i <= N; i++) {
      const p = (roadLine(i) + H - ROAD / 2) * k;
      x.fillRect(p, 0, ROAD * k, 440); x.fillRect(0, p, 440, ROAD * k);
    }
    x.strokeStyle = '#3a3d52'; x.lineJoin = 'round';
    for (const c of this.city.curves) {
      x.lineWidth = c.RW * k; x.beginPath();
      c.pts.forEach((p, i) => (i ? x.lineTo((p.x + H) * k, (p.y + H) * k) : x.moveTo((p.x + H) * k, (p.y + H) * k)));
      x.stroke();
    }
    x.fillStyle = '#5a5f80';
    for (const b of this.city.boxes) if (!b.w && (fcMap || b.x1 - b.x0 > 3)) x.fillRect((b.x0 + H) * k, (b.z0 + H) * k, (b.x1 - b.x0) * k, (b.z1 - b.z0) * k);
    x.fillStyle = '#ff8a1e';
    for (const o of this.city.obstacles) x.fillRect((o.x0 + H) * k, (o.z0 + H) * k, Math.max(2, (o.x1 - o.x0) * k), Math.max(2, (o.z1 - o.z0) * k));
    for (const cv of this.city.cover) { x.fillStyle = 'rgba(39,231,255,0.25)'; x.fillRect((cv.x0 + H) * k, (cv.z0 + H) * k, (cv.x1 - cv.x0) * k, (cv.z1 - cv.z0) * k); }
    return c;
  }

  // Steht das Auto dicht vor einem Haus (z. B. in der Einfahrt), rückt die Kamera vor die Wand statt hinein
  #camWall() {
    const C = this.city, cam = this.game.camera, c = cam.position, p = this.player.physics.position; if (!C.roofAt || this.player.kmh > 60) return;
    const dx = c.x - p.x, dz = c.z - p.z, n = Math.ceil(Math.hypot(dx, dz) / 0.35); if (n < 6) return; let t = 1;
    for (let i = 6; i <= n; i++) { const x = p.x + dx * i / n, z = p.z + dz * i / n; if (!C.isFree(x, z, 0.25) && C.roofAt(x, z) > c.y) { t = Math.max(0.3, (i - 1.5) / n); break; } }
    if (t === 1) return; (this.camHome = this.camHomeV ||= new THREE.Vector3()).copy(c);
    c.set(p.x + dx * t, c.y + (1 - t) * 1.6, p.z + dz * t); cam.lookAt(p.x, p.y + 0.9, p.z); cam.updateMatrixWorld();
  }
  #drawHud(dt) {
    const u = this.ui;
    if (!u) return;
    const pl = this.player.physics;
    // Sterne (blinken, wenn dich gerade keiner sieht)
    const blink = this.stars > 0 && !this.anySees && (this.time * 3) % 1 < 0.5;
    u.stars.forEach((s, i) => { s.className = i < this.stars ? (blink ? 'on blink' : 'on') : ''; });
    let st = '';
    if (this.over || this.race) st = '';
    else if (this.lifeMap) st = this.life?.ski?.on ? 'Skipark' : this.life?.viertel && !this.life.inside ? stadtteil(pl.position.x, pl.position.z) : this.placeName;
    else if (this.stars === 0) st = 'Unauffällig';
    else if (!this.anySees) st = `Versteckt … ${Math.max(0, Math.ceil(this.escapeNeed - this.hiddenT))} s bis entkommen`;
    else st = this.helis.some((h) => h.sees) ? (this.crew.flying ? 'Polizei-Hubschrauber hinter dir!' : 'Hubschrauber hat dich im Licht!') : `Verfolgt · ${Math.floor(this.chaseT)} s`;
    if (u.status.textContent !== st) u.status.textContent = st;
    u.speed.textContent = Math.round(Math.abs(pl.kmh));
    const ct = `+${this.coins} Coins · ◆ ${this.extras?.taken || 0}/${this.extras?.chipPos.length || 0}`;
    if (u.coins.textContent !== ct) u.coins.textContent = ct;
    u.bust.classList.toggle('hidden', this.bustT < 0.15 || this.over);
    const bt = this.driving ? 'Gleich erwischt – fahr los!' : this.crew.mode === 'foot' ? 'Gleich erwischt – lauf weg!' : this.crew.mode === 'boat' ? 'Gleich erwischt – gib Gas!' : this.crew.mode === 'ride' && !['fly', 'plane'].includes(this.duo?.d?.m) ? 'Gleich erwischt – dein Freund muss losfahren!' : 'Sie zwingen dich zur Landung – flieg schneller!';
    if (this.bustTxt !== bt) { this.bustTxt = bt; u.bust.querySelector('span').textContent = bt; }
    const unit = this.crew.mode === 'fly' ? `km/h · ${Math.max(0, Math.round(this.crew.air))} m hoch` : 'km/h';
    if (this.unitTxt !== unit) { this.unitTxt = unit; u.speed.nextElementSibling.textContent = unit; }
    // Nitro-Anzeige
    const nv = Math.round((this.player.ers || 0) * 100);
    if (nv !== this.nitroShown) { this.nitroShown = nv; u.nitro.style.width = nv + '%'; }
    u.nitroBox.classList.toggle('on', !!this.player.ersActive);
    // Missions-Anzeige: Pfeil zeigt (von der Kamera aus) zum Ziel
    const m = this.race || this.mission || this.coup || (this.crew.point ? this.pointer ||= { get target() { return this.crew.point; }, title: 'Fluchtpunkt', hold: 0, crew: this.crew } : null), tg = m?.target;
    if (m) u.mission.classList.toggle('hidden', !tg);
    if (tg) {
      const cam = this.game.camera, dir = cam.getWorldDirection(tmpV);
      const ang = Math.atan2(tg.x - cam.position.x, tg.z - cam.position.z) - Math.atan2(dir.x, dir.z);
      u.arrow.style.transform = `rotate(${(-ang * 180 / Math.PI - 90).toFixed(1)}deg)`;
      const d = Math.round(Math.hypot(tg.x - pl.position.x, tg.z - pl.position.z));
      const t1 = m.title || `Level ${m.level} · Checkpoint ${m.i + 1}/${m.total}`, t2 = m.sub || (d < 7 && !m.title ? 'Drin bleiben!' : `${d} m`);
      if (u.mTitle.textContent !== t1) u.mTitle.textContent = t1;
      if (u.mSub.textContent !== t2) u.mSub.textContent = t2;
      u.hold.style.width = `${Math.min(100, m.hold * 100)}%`;
    } else if (!m) u.mission.classList.add('hidden');
    u.bustBar.style.width = `${Math.min(100, this.bustT / 3 * 100)}%`;
    // Minikarte: dreht mit dir, zeigt 400 m Umkreis
    this.mapT = (this.mapT || 0) - dt;
    if (this.mapT > 0) return;
    this.mapT = 1 / 20;
    u.ctx.setTransform(2, 0, 0, 2, 0, 0);   // doppelt so scharf
    const x = u.ctx, W = 220, H = this.H, k = 440 / (H * 2), zoom = this.city.net ? 2.3 : 1.25;
    x.save();
    x.clearRect(0, 0, W, W);
    x.beginPath(); x.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); x.clip();
    x.translate(W / 2, W / 2);
    x.rotate(Math.PI + this.mapYaw);
    x.scale(zoom, zoom);
    x.translate(-(pl.position.x + H) * k, -(pl.position.z + H) * k);
    x.drawImage(this.mapBg, 0, 0);
    // letzter bekannter Ort (Suchgebiet)
    if (this.stars > 0 && !this.anySees) {
      x.fillStyle = 'rgba(255,60,90,0.18)';
      x.beginPath(); x.arc((this.lastSeen.x + H) * k, (this.lastSeen.z + H) * k, Math.max(6, 60 - this.hiddenT * 4) * k * 2, 0, Math.PI * 2); x.fill();
    }
    this.extras?.draw(x, H, k);
    this.mission?.draw(x, H, k, this.time); this.race?.draw(x, H, k);
    this.coup?.draw(x, H, k, this.time); this.life?.draw(x, H, k);
    this.crew.draw(x, H, k); this.duo?.draw(x, H, k);
    for (const c of this.cops) {
      if (c.sleep) continue;
      const p = c.physics.position;
      x.fillStyle = (this.time * 4 + c.id) % 2 < 1 ? '#ff3b5c' : '#3b8bff';
      x.beginPath(); x.arc((p.x + H) * k, (p.z + H) * k, 3.4, 0, Math.PI * 2); x.fill();
    }
    for (const h of this.helis) if (h.group.visible) { x.fillStyle = '#ff7a3a'; x.beginPath(); x.arc((h.pos.x + H) * k, (h.pos.z + H) * k, 4, 0, Math.PI * 2); x.fill(); }
    x.restore();
    // Spieler-Pfeil in der Mitte
    x.fillStyle = '#fff';
    if (!this.driving) { x.translate(W / 2, W / 2); x.rotate(this.mapYaw - pl.yaw); x.translate(-W / 2, -W / 2); }
    x.beginPath(); x.moveTo(W / 2, W / 2 - 8); x.lineTo(W / 2 + 6, W / 2 + 6); x.lineTo(W / 2, W / 2 + 2); x.lineTo(W / 2 - 6, W / 2 + 6); x.fill();
    x.setTransform(2, 0, 0, 2, 0, 0);
  }

  // alle Teile einmal sichtbar machen, damit die Grafikkarte ihre Programme vorher übersetzt (kein Ruckler später)
  showAllForCompile(on) {
    for (const c of this.cops) c.object.visible = on ? true : !c.sleep;
    for (const h of this.helis) { h.group.visible = on; h.spot.visible = on; }
    this.crew.showAll(on); this.coup?.showAll(on); this.life?.showAll(on); this.race?.showAll(on);
  }

  get online() { return !!(this.duo || this.street?.net); }   // zu zweit: keine Pause, zurück in die Lobby
  dispose() {
    this.umwerfen?.dispose(); this.luft?.dispose(); this.wetter?.dispose(); this.tageslicht?.dispose(); this.race?.dispose(); this.mission?.dispose(); this.cockpit?.dispose(); this.game.camera.near = 0.3; this.game.camera.updateProjectionMatrix();
    if (this.sir) { try { this.sir.o1.stop(); this.sir.o2.stop(); this.sir.gn.disconnect(); } catch {} this.sir = null; }
    clearTimeout(this.bannerT);
    this.city?.mapTex?.dispose();
    this.el?.remove();
    this.duo?.dispose(); this.karte?.dispose(); this.cine?.dispose(); this.life?.dispose(); this.crew?.dispose(); this.coup?.dispose();
    for (const h of this.helis || []) h.spot.removeFromParent();
  }
}
