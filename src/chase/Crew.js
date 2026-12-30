import { skiHoch } from './Ski.js?v=20261231002123';
import { Sprint } from './Sprint.js?v=20261231002123';
import * as THREE from 'three';
import { landHoch, schrittHoch } from './Hoehen.js?v=20261231002123';
import { buildFigure, buildHelicopter } from './Figure.js?v=20261231002123';
import { buildPlane, FlugFX } from './Flieger.js?v=20261231002123';
import { makeStreetCar } from './StreetCar.js?v=20261231002123';
import { Car } from '../car/Car.js?v=20261231002123';
import { Boats } from './Boats.js?v=20261231002123';
import { Klau } from './Klau.js?v=20261231002123';
import { makeBike } from './Bike.js?v=20261231002123';
import { Entry, doorOf } from './Entry.js?v=20261231002123';
import { N, roadLine, PITCH, ROAD } from './City.js?v=20261231002123';

// Aussteigen, laufen, umsteigen, fliegen.
// Der Spieler "ist" immer genau EIN Ding: Auto, Figur oder Hubschrauber. Alle haben .physics (position, velocity, yaw, …),
// deshalb funktionieren Polizei, Karte und Verkehr mit jedem davon.

const V = new THREE.Vector3(), W = new THREE.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Hafenkräne in der Luft: Beine, Ausleger und Mast (r = Platz drumherum)
const imKran = (C, x, y, z, r) => (C.kraene || []).some(([a, b]) => { const u = x - a, v = Math.abs(z - b); return y < 53 && u > -21 - r && u < 49 + r && v < 9 + r && (y > 33 - r && y < 38 + r && v < 3.5 + r || y > 37 && u > -18 - r && u < 6 + r && v < 3 + r || y < 35 && Math.abs(Math.abs(u) - 7) < 0.7 + r && Math.abs(v - 8) < 0.7 + r); });
export const roofAt = (city, x, z) => (z < -935 && city.stadion ? skiHoch(x, z) : city.roofAt ? city.roofAt(x, z) : city.isFree(x, z, 0) ? 0 : 30);
export const groundAt = (city, x, z) => (city.groundAt ? city.groundAt(x, z) : 0);

class Body {
  constructor() {
    this.position = new THREE.Vector3(); this.velocity = new THREE.Vector3();
    this.yaw = 0; this.speed = 0; this.lateral = 0; this.longAccel = 0; this.yawRate = 0; this.steer = 0; this.wallHit = 0;
    this.surface = 'road'; this.drifting = false; this.rpm = 0.15; this.gear = 0; this.wheelspin = 0; this.slide = 0;
  }
  get forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  get right() { return new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); }
  get kmh() { return Math.abs(this.speed) * 3.6; }
  reset(p, yaw) { this.position.copy(p); this.velocity.set(0, 0, 0); this.yaw = yaw; this.speed = 0; }
}

const idle = { update: () => ({ throttle: 0, brake: 1, steer: 0, hold: true }) };   // leeres Auto: Handbremse an
const KINDS = [
  ['sedan', 'Limousine', { v: 0.64, a: 0.72, g: 0.92 }, ['#c9ced8', '#20242c', '#7a1f2b', '#23466e']],
  ['suv', 'Geländewagen', { v: 0.6, a: 0.7, g: 0.9 }, ['#2f3d33', '#e4e2da', '#3a2a20']],
  ['bike', 'Motorrad', { v: 0.88, a: 1.12, g: 1.06 }, ['#e01f3d', '#1f7be0']],
  ['coupe', 'Sportwagen', { v: 0.84, a: 0.93, g: 1.03 }, ['#ffb400', '#1fd07a', '#2a6bff']],
];

export class Crew {
  constructor(P) {
    this.P = P;
    const g = P.game;
    this.mode = 'car';               // 'car' | 'foot' | 'fly'
    this.car = P.player;             // das Auto, in dem man sitzt (oder zuletzt saß)
    this.driver = P.player.controller;
    this.group = new THREE.Group(); this.group.name = 'Crew';
    g.scene.add(this.group);
    this.camYaw = 0; this.camPitch = 0.16; this.dragT = 9; this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3();
    this.stamina = 1; this.load = 0;
    this.solids = [];                // zusätzliche Wände (Innenräume): { x0, x1, z0, z1 }

    // Figur
    const c = g.playerCarInfo().colors || {};
    const fig = buildFigure({ shirt: c.primary || '#c22a4a', trim: c.accent || '#ffffff', kind: 'driver', zivil: 1 });
    this.walker = { isWalker: true, physics: new Body(), object: fig.root, fig, controls: { throttle: 0, brake: 0, steer: 0 }, ers: 1, ersActive: false, syncVisual() {}, lod() {}, update() {}, isPlayer: true };
    fig.root.visible = false; this.group.add(fig.root);

    // Hubschrauber zum Fliegen
    const hm = buildHelicopter({ body: '#e8a512', stripe: '#15171c', text: 'APEX AIR' });
    this.escape = 'heli';
    this.heli = { isHeli: true, physics: new Body(), object: hm.group, model: hm, controls: { throttle: 0, brake: 0, steer: 0 }, ers: 1, ersActive: false, power: 0, syncVisual() {}, lod() {}, update() {}, isPlayer: true };
    this.group.add(hm.group);
    this.pads = this.#findPads();
    this.#padMesh();
    const st = this.pads.length ? this.#pickPad(200, 900) : null;
    if (st) this.#parkHeli(st); else hm.group.visible = false;

    // Flugzeug (nur in Städten mit Flugplatz)
    if (P.city.runway) {
      const pm = buildPlane({ stripe: c.accent && c.accent !== '#ffffff' ? c.accent : '#e0243f' }), R = P.city.runway;
      this.plane = { isPlane: true, physics: new Body(), object: pm.group, model: pm, controls: { throttle: 0, brake: 0, steer: 0 }, ers: 1, ersActive: false, power: 0, syncVisual() {}, lod() {}, update() {}, isPlayer: true };
      this.group.add(pm.group); this.plane.physics.reset(V.set(R.x, 0.02, R.z + R.l / 2 - 42), Math.PI); this.#syncPlane(0);
    }

    this.Body = Body; this.boats = P.city.docks?.length && !P.duo ? new Boats(this) : null;
    // geparkte Autos zum Umsteigen
    this.fleet = [];
    const low = g.settings.data.graphics.quality === 'low' && !P.duo;   // zu zweit: bei beiden gleich viele Autos
    for (let k = 0; k < (low ? 4 : 7); k++) {
      const [kind, name, s, cols] = KINDS[[2, 0, 3, 1, 2, 0, 3][k]];
      const car = new Car({ bare: true, teamId: 'police', name, track: g.track, controller: idle, livery: { primary: '#888', secondary: '#444', accent: '#222' }, model: { number: 1, text: '' } });
      if (kind === 'bike') makeBike(car, { primary: cols[k % cols.length], P }); else makeStreetCar(car, kind, { primary: cols[k % cols.length], glow: '#27e7ff' });
      const q = car.physics.stats; q.maxSpeed *= s.v; q.acceleration *= s.a; q.grip *= s.g;
      Object.assign(car, { frozen: false, sleep: true, curb: true, niceName: name, nitroMode: true, ers: 1 });
      car.physics.handbrakeOK = true; car.physics.driftMin = 12; car.proj = g.track.project();
      car.object.visible = false; g.scene.add(car.object);
      this.fleet.push(car);
      this.#parkCar(car, 40 + k * 45, 160 + k * 60);
    }

    this.klau = P.street ? null : new Klau(this);   // alle anderen Autos der Stadt

    // Polizisten zu Fuß
    this.officers = Array.from({ length: low ? 4 : 7 }, () => {
      const f = buildFigure({ kind: 'police', shirt: '#1c3a86', pants: '#10182c' }); f.root.visible = false; this.group.add(f.root);
      return { fig: f, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, state: 'off', car: null, t: 0, stuck: 0 };
    });

    this.#ui();
    this.#drag();
    if (!g.crewKey) { g.crewKey = true; g.input.onPress('enter', () => { const p = g.pursuit; if (p && !g.paused && !g.inMenu && !p.over && !p.choosing) p.crew?.interact(); }); }
  }

  // Womit bin ich in der Luft (auch als Mitfahrer)? 'fly' | 'plane' | null
  get airKind() { const m = this.mode; return m === 'fly' || m === 'plane' ? m : m === 'ride' && this.ride.kind !== 'car' ? (this.ride.kind === 'plane' ? 'plane' : 'fly') : null; }
  get aloft() { return !!this.airKind; }
  get flying() { return this.aloft && this.air > 2; }
  get vehicle() { return this.escape === 'plane' && this.plane ? this.plane : this.heli; }   // womit man flieht
  get away() { return this.mode === 'plane' && this.airT > 9 && this.plane.physics.position.y > 45; }   // Flugzeug: hoch und weit genug weg
  get air() { const p = (this.airKind === 'plane' ? this.plane : this.heli).physics.position; return p.y - roofAt(this.P.city, p.x, p.z); }

  // ------------------------------------------------------------ Landeplätze
  #findPads() {
    const C = this.P.city;
    if (C.pads) return C.pads.map((p) => new THREE.Vector3(p[0], roofAt(C, p[0], p[1]), p[1]));
    const out = [], ok = (x, z, r) => { for (let a = 0; a < 8; a++) if (!C.isFree(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r, 0.6)) return false; return C.isFree(x, z, 1); };
    for (const [x, z] of C.plazas || []) for (const [a, b] of [[22, 22], [-22, -22]]) if (ok(x + a, z + b, 7)) out.push(new THREE.Vector3(x + a, 0, z + b));
    const far = (x, z, d) => out.every((o) => Math.hypot(o.x - x, o.z - z) > d);
    for (let t = 0; t < 2500 && out.length < 8; t++) {
      const x = (Math.random() - 0.5) * this.P.H * 1.8, z = (Math.random() - 0.5) * this.P.H * 1.8;
      const road = C.net ? C.sample(C.roadF, x, z) > -7 : Math.min(this.#roadDist(x), this.#roadDist(z)) < ROAD / 2 + 7;
      const curve = (C.curves || []).some((v) => v.pts?.some((o) => Math.hypot(o.x - x, o.y - z) < 17));
      if (!road && !curve && far(x, z, 160) && ok(x, z, 6.6)) out.push(new THREE.Vector3(x, 0, z));
    }
    return out;
  }
  #roadDist(v) { return Math.abs(v - (Math.round((v - roadLine(0)) / PITCH) * PITCH + roadLine(0))); }

  #padMesh() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.fillStyle = 'rgba(24,27,34,0.92)'; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill();
    x.lineWidth = 9; x.strokeStyle = '#ffd23a'; x.beginPath(); x.arc(128, 128, 114, 0, 7); x.stroke();
    x.fillStyle = '#fff'; x.fillRect(82, 66, 24, 124); x.fillRect(150, 66, 24, 124); x.fillRect(100, 116, 56, 24);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.InstancedMesh(new THREE.CircleGeometry(6.4, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4 }), Math.max(1, this.pads.length));
    const mt = new THREE.Matrix4(); this.pads.forEach((p, i) => m.setMatrixAt(i, mt.makeTranslation(p.x, p.y + 0.16, p.z))); m.count = this.pads.length; m.receiveShadow = true; m.frustumCulled = false;
    this.group.add(m);
    // Lichtsäule am Fluchtpunkt
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 90, 28, 1, true).translate(0, 45, 0), new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uT; varying float vY; void main(){ float a = (1.0 - vY) * (1.0 - vY) * (0.24 + 0.06 * sin(uT * 4.0 + vY * 24.0)); gl_FragColor = vec4(vec3(1.5, 1.05, 0.2) * a, a); }' }));
    this.beam.visible = false; this.group.add(this.beam);
  }

  #pickPad(min, max) {
    const p = this.P.player.physics.position, L = this.pads.map((v) => ({ v, d: v.distanceTo(p) })).filter((q) => q.d > min && q.d < max).sort((a, b) => Math.abs(a.d - 380) - Math.abs(b.d - 380));
    return L[Math.floor(Math.random() * Math.min(3, L.length))]?.v || this.pads.reduce((a, b) => (b.distanceTo(p) > a.distanceTo(p) ? b : a));
  }
  #parkHeli(v) {
    const h = this.heli, ph = h.physics;
    ph.reset(V.set(v.x, v.y + 0.18, v.z), Math.random() * 6.28); h.power = 0; h.object.visible = true;
    this.#syncHeli(0);
  }

  // ------------------------------------------------------------ geparkte Autos
  #parkCar(car, min, max) {
    const C = this.P.city, pp = this.P.player.physics.position;
    for (let t = 0; t < 60; t++) {
      let x, z, yaw;
      if (C.net) { const q = C.net.randomSpot(14), s = Math.random() < 0.5 ? 1 : -1, a = C.net.at(q.e, q.s, s * (q.e.w / 2 - 1.15)); x = a.x; z = a.z; yaw = a.yaw + (s > 0 ? Math.PI : 0); }
      else {
        const ax = Math.random() < 0.5, L = roadLine(Math.floor(Math.random() * (N + 1))), s = Math.random() < 0.5 ? 1 : -1, u = roadLine(Math.floor(Math.random() * N)) + 18 + Math.random() * (PITCH - 36);
        if (ax) { x = L + s * 7.7; z = u; yaw = s > 0 ? 0 : Math.PI; } else { x = u; z = L - s * 7.7; yaw = s > 0 ? Math.PI / 2 : -Math.PI / 2; }
      }
      const d = Math.hypot(x - pp.x, z - pp.z);
      if (d < min || d > max || !C.isFree(x, z, 1.3) || this.fleet.some((o) => o !== car && Math.hypot(o.physics.position.x - x, o.physics.position.z - z) < 30)) continue;
      car.physics.reset(V.set(x, 0, z), yaw); car.syncVisual(0); car.ers = 1;
      return true;
    }
    return false;
  }

  #fleetTick(dt) {
    const P = this.P, g = P.game, pp = P.player.physics.position;
    if ((this.fleetT = (this.fleetT || 0) - dt) > 0) return;
    this.fleetT = 0.3;
    for (const c of [...this.fleet]) {
      if (c === this.car && this.mode === 'car' || c.remote) continue;
      const d = c.physics.position.distanceTo(pp);
      if (c.geklaut && d > 260 && c !== this.car && !P.duo) { this.klau.frei(c); continue; }
      if (d > 420 && c !== this.car && !P.duo) { this.#parkCar(c, 130, 330); continue; }
      const near = d < 75, vis = d < 190; if (d < 14 && this.mode === 'foot') doorOf(c, 1), doorOf(c, -1);
      if (c.object.visible !== vis) c.object.visible = vis;
      if (near === c.sleep) { c.sleep = !near; g.cars = near ? [...g.cars, c] : g.cars.filter((x) => x !== c); }
    }
  }

  // ------------------------------------------------------------ Aus- und Einsteigen
  target() {   // was könnte man gerade tun? -> { text, go }
    const P = this.P, AR = P.life?.welt?.arena; if (P.race) return null; if (AR?.an) return AR.action(); const AK = P.life?.welt?.aktiv; if (AK?.an) { const a = AK.action(); if (a) return a; }   // im Straßenrennen bleibt man im Auto
    if (this.mode === 'car') return Math.abs(this.car.physics.speed) < 5 ? P.life?.welt?.action(this.car.physics.position, 5) || { text: 'Aussteigen', go: () => this.exitCar() } : null;
    if (this.mode === 'fly') return this.air < 0.7 && Math.hypot(this.heli.physics.velocity.x, this.heli.physics.velocity.z) < 4 ? { text: 'Aussteigen', go: () => this.exitHeli() } : null;
    if (this.mode === 'plane') return this.air < 0.5 && this.plane.physics.speed < 4 ? { text: 'Aussteigen', go: () => this.exitPlane() } : null;
    if (this.mode === 'boat') return Math.abs(this.boats.active.physics.speed) < 4 && this.boats.land(this.boats.active.physics.position) ? { text: 'An Land gehen', go: () => this.exitBoat() } : null;
    const duo = this.P.duo;
    if (this.mode === 'spec' || duo?.cuffed) return null;
    if (this.mode === 'ride') {
      const k = this.ride, ph = this.rider.physics;
      if (Math.abs(ph.speed) < 4 && (k.kind === 'car' || this.air < 0.7)) return { text: 'Aussteigen', go: () => this.exitRide() };
      return duo?.jamReady && P.stars > 0 ? { text: 'Polizeifunk stören', go: () => duo.jam() } : null;
    }
    if (this.entering || this.busy && !this.P.coup?.safe && !this.P.life?.seat) return null;
    const p = this.walker.physics.position, mate = duo?.action(p); if (mate) return mate;
    const ex = P.coup?.action?.(p) || P.life?.action(p);
    if (ex) return ex;
    const hp = this.heli.physics.position;
    if (this.heli.object.visible && Math.hypot(hp.x - p.x, hp.z - p.z) < 4.2 && Math.abs(hp.y - p.y) < 2) return { text: 'In den Hubschrauber', go: () => this.#hop('heli') };
    const ap = this.plane?.physics.position; if (ap && Math.hypot(ap.x - p.x, ap.z - p.z) < 6.5 && Math.abs(ap.y - p.y) < 3) return { text: 'Ins Flugzeug', go: () => this.#hop('plane') };
    let best = null, bd = 3.6;
    for (const c of new Set([this.car, ...this.fleet])) { if (c.remote) continue; const q = c.physics.position, d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd && Math.abs(q.y - p.y) < 2) { bd = d; best = c; } }
    const kl = !P.indoor && !(P.coup && best === this.car) && this.klau?.ziel(p, bd); if (kl) return kl;   // beim Überfall geht das eigene Fluchtauto vor
    const bt = !best && this.boats?.nearest(p, 8); if (bt) return { text: 'Ins Boot', go: () => this.enterBoat(bt) };
    return best ? { text: best === this.car ? 'Einsteigen' : `${best.niceName || 'Auto'} nehmen`, go: () => this.#hop('car', best) } : !P.indoor && !this.sturz && !P.life?.fading && p.y - (this.jy || 0) > Math.max(groundAt(P.city, p.x, p.z), landHoch(P.city, p.x, p.z) || 0) + 1.5 ? { text: 'Runterklettern', go: () => this.#runter() } : null;
  }

  interact() {
    if (this.P.race || this.P.karte?.offen || this.P.cine?.locked) return;   // im Flug und bei Filmszenen keine Türen öffnen
    const t = this.target();
    if (t) { this.P.game.audio.click(); t.go(); }
    else if (this.mode === 'ride' || this.mode === 'spec' || this.P.life?.welt?.arena?.an) return;
    else if (this.mode === 'car') { if (this.bail) { this.bail = null; this.car.controller = this.driver; } else { this.bail = this.car; this.car.controller = idle; this.car.ersActive = false; this.P.game.audio.click(); } }   // F beim Fahren: Vollbremsung und sofort raus (nochmal F = doch weiterfahren)
    else if (this.mode === 'boat') this.P.banner('ZU WEIT WEG', 'Fahr langsam ans Ufer', 1.4);
    else if (this.mode === 'plane') this.P.banner('ERST LANDEN', 'Runter auf die Landebahn und bremsen', 1.6);
    else if (this.mode === 'fly') this.P.banner('ERST LANDEN', document.body.classList.contains('touch-mode') ? 'Runter halten – auf dem Boden oder auf einem flachen Dach' : 'Mit S nach unten – auf dem Boden oder auf einem flachen Dach', 1.6);
  }

  // Einsteigen mit kurzer Bewegung: zur Tür drehen, greifen, hinein
  #hop(kind, car) {
    const w = this.walker.physics, t = kind === 'car' ? car : this[kind]; w.velocity.set(0, 0, 0); this.duck = false; this.entering = { kind, car, e: new Entry(kind, t, w.position) };
  }
  rein(car, ziehen) { this.#hop('car', car); if (ziehen) { const e = this.entering.e; e.halt = 0.75; e.beimHalt = ziehen; } }   // geklautes Auto
  hopRide(kind, t) { const w = this.walker.physics; w.velocity.set(0, 0, 0); this.duck = false; this.entering = { kind, car: t, ride: true, e: new Entry(kind, t, w.position) }; }

  // ------------------------------------------------------------ zu zweit: mitfahren, Fahrzeuge vom Freund, gefesselt, zuschauen
  enterRide(kind, obj) {
    this.rider ||= { isRider: true, physics: new Body(), object: new THREE.Group(), controls: { throttle: 0, brake: 0, steer: 0 }, ers: 1, ersActive: false, syncVisual() {}, lod() {}, update() {}, isPlayer: true };
    if (this.mode === 'car') { const c = this.car; c.controller = idle; c.isPlayer = false; c.ersActive = false; }
    this.ride = { kind, car: obj }; this.mode = 'ride'; this.rideTick(0); this.camYaw = this.rider.physics.yaw; this.#become(this.rider);
    this.P.banner('BEIFAHRER', this.touch ? 'Schau dich um und sag den Weg an' : 'Maus ziehen = umschauen · F = aussteigen', 2.6);
  }
  rideTick(dt) { const o = this.ride.car, a = o.physics, b = this.rider.physics; b.position.copy(a.position); b.velocity.copy(a.velocity); b.yaw = a.yaw; b.yawRate = a.yawRate; b.speed = a.speed; this.P.duo?.seat(this.walker.fig, this.ride.kind === 'car' ? this.P.duo.cars.indexOf(o) : this.ride.kind === 'plane' ? 'a' : 'h', dt); }
  exitRide() { const b = this.rider.physics; this.walker.fig.root.scale.setScalar(1); this.walker.fig.root.rotation.set(0, b.yaw, 0); this.#placeWalker(b.position, b.yaw, this.ride.kind === 'car' ? -1.75 : -2.5); this.mode = 'foot'; this.#become(this.walker); this.outT = 0.12; }
  #join(c) { const g = this.P.game; c.sleep = false; c.object.visible = true; c.curb = false; if (!g.cars.includes(c)) g.cars = [...g.cars, c]; }
  // Auto wird vom Freund gefahren
  netCar(c, b, d, dt) {
    if (!c.remote) { c.remote = true; c.controller = idle; c.isPlayer = false; this.#join(c); } const q = c.physics; q.position.x = b.position.x; q.position.z = b.position.z; q.position.y = b.position.y; q.yaw = b.yaw; q.yawRate = b.yawRate; q.velocity.copy(b.velocity); q.speed = d.s; q.steer = d.st; c.controls = { throttle: d.s > 1 ? 1 : 0, brake: 0, steer: d.st }; c.ersActive = d.nit; if (c.flames) c.flames.visible = d.nit; void dt;
  }
  netPark(c, x, z, yaw) { c.remote = false; c.controller = idle; c.ersActive = false; if (c.flames) c.flames.visible = false; c.physics.reset(V.set(x, groundAt(this.P.city, x, z), z), yaw); c.syncVisual(0); }
  netHeli(x, y, z, yaw) { const h = this.heli; h.object.visible = true; h.physics.reset(V.set(x, y, z), yaw); this.#syncHeli(0); if (this.point) this.point = h.physics.position; }
  netAir(m, b, dt) { const h = m === 'plane' ? this.plane : this.heli; if (!h || this.mode === m) return; const q = h.physics; q.position.copy(b.position); q.velocity.copy(b.velocity); q.yaw = b.yaw; q.yawRate = b.yawRate; q.speed = b.speed; h.power = Math.min(1, h.power + dt); h.object.visible = true; if (m === 'plane') this.#syncPlane(dt); else this.#syncHeli(dt); }
  cuff() { if (this.mode === 'car') this.exitCar(); else if (this.mode === 'ride') this.exitRide(); if (this.entering) { this.entering.e.cancel(); this.entering = null; } this.busy = false; this.P.coup?.cancelSafe(); this.walker.physics.velocity.set(0, 0, 0); }
  uncuff() { this.down = 0; this.tripT = 0; }
  spectate(actor) { this.walker.fig.root.visible = false; this.mode = 'spec'; this.camYaw = actor.physics.yaw; this.#become(actor); }
  scareOfficers(p) { if (!this.P.duo?.host) return; for (const o of this.officers) if (o.state !== 'off' && o.pos.distanceTo(p) < 9) { o.state = 'down'; o.t = 0; o.vel.set(0, 0, 0); } }
  stumble(t) { this.tripT = t; }
  #become(actor) { const P = this.P; P.player = P.game.player = actor; P.game.chase.first = true; this.camFirst = true; this.#labels(); }

  // vom Dach auf den nächsten freien Platz am Boden, damit man nie oben festsitzt
  #runter() {
    const C = this.P.city, w = this.walker.physics, p = w.position;
    for (let r = 3; r < 140; r += 2.5) for (let k = 0; k < 20; k++) { const x = p.x + Math.sin(k * 0.314) * r, z = p.z + Math.cos(k * 0.314) * r, y = groundAt(C, x, z); if (!C.isFree(x, z, 0.7) || C.waterAt?.(x, z) || roofAt(C, x, z) > y + 0.6) continue; const yaw = Math.atan2(x - p.x, z - p.z); w.reset(V.set(x, y, z), yaw); this.lastX = x; this.lastZ = z; this.jy = 0; this.vy = 0; this.landT = 0.2; this.camYaw = yaw; this.camFirst = true; return; }
  }
  #placeWalker(from, yaw, side) {
    const C = this.P.city, r = V.set(-Math.cos(yaw), 0, Math.sin(yaw)).clone(), f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    let q = null;
    for (const [a, b] of [[-side, 0.3], [side, 0.3], [0, -3.4], [0, 3.6], [-side, -2.5], [side, -2.5]]) { const x = from.x + r.x * a + f.x * b, z = from.z + r.z * a + f.z * b; if (C.isFree(x, z, 0.5)) { q = [x, z]; break; } }
    q ||= [from.x, from.z];
    const y = Math.max(groundAt(C, q[0], q[1]), from.y > 2 ? roofAt(C, q[0], q[1]) : 0);
    this.walker.physics.reset(V.set(q[0], y, q[1]), yaw); this.walker.fig.root.visible = true; this.camYaw = yaw; this.down = 0; this.jy = 0; this.vy = 0; this.duck = false; this.landT = 0;
  }

  exitCar() {
    const c = this.car, ph = c.physics; this.P.duo?.send('park', this.P.duo.cars.indexOf(c), +ph.position.x.toFixed(1), +ph.position.z.toFixed(1), +wrap(ph.yaw).toFixed(2));
    c.controller = idle; c.isPlayer = false; c.ersActive = false; if (c.flames) c.flames.visible = false;
    ph.boostFactor = ph.accelBoost = 1;
    this.#placeWalker(ph.position, ph.yaw, 1.75);
    this.mode = 'foot'; this.#become(this.walker);
    { const p = this.walker.physics.position, s = Math.sin(ph.yaw), k = Math.cos(ph.yaw), side = (p.x - ph.position.x) * k - (p.z - ph.position.z) * s < 0 ? -1 : 1, d = doorOf(c, side); if (d) { this.shut?.d.set(0); this.shut = { d, t: 0.75 }; d.set(1.1); } this.outT = 0.12; }
    if (!this.told) { this.told = true; this.P.banner('ZU FUSS', this.touch ? 'Joystick ganz außen = rennen, zweimal antippen = ducken · Hand = einsteigen' : 'WASD laufen · E sprinten · Leertaste springen · Shift ducken · F einsteigen', 3.4); }
  }

  enterCar(c) {
    const P = this.P, g = P.game, swap = c !== this.car, old = this.car;
    if (swap && !this.fleet.includes(old)) { old.curb = false; old.niceName ||= 'Dein Auto'; }
    c.remote = false; c.frozen = false; this.car = c; c.controller = this.driver; c.isPlayer = true; c.sleep = false; c.object.visible = true; c.curb = false;
    if (!g.cars.includes(c)) g.cars = [...g.cars, c];
    if (swap && !this.fleet.includes(old)) this.fleet.push(old);
    this.walker.fig.root.visible = false; this.mode = 'car'; this.#become(c);
    if (g.reflect) c.geklaut ? g.reflect.detach() : g.reflect.attach(c);
    this.#recall();
    // Fahrzeug gewechselt, ohne dass es jemand gesehen hat -> Beschreibung passt nicht mehr
    if (swap && P.stars > 0) {
      if (!P.anySees && P.hiddenT > 0.6) {
        const n = P.stars - 2;
        if (n <= 0) P.escaped(); else { P.setStars(n); P.banner('UNERKANNT!', 'Anderes Auto, keiner hat es gesehen: 2 Sterne weniger', 2.6); }
      } else P.banner('GESEHEN!', 'Die Polizei hat den Autowechsel bemerkt', 1.8);
    }
  }

  enterHeli() {
    this.walker.fig.root.visible = false; this.mode = 'fly'; this.camYaw = this.heli.physics.yaw; this.#become(this.heli);
    this.#recall(); this.lift = false;
    this.P.banner('ABHEBEN!', this.touch ? 'Hoch halten zum Steigen, mit dem Joystick fliegen' : 'Leertaste hoch · Shift runter · W vor · S zurück · A/D lenken · E Boost', 3.6);
  }
  enterPlane() {
    this.walker.fig.root.visible = false; this.mode = 'plane'; this.camYaw = this.plane.physics.yaw; this.airT = 0; this.flown = false; this.#become(this.plane); this.#recall(); this.lift = false;
    this.P.banner('VOLLGAS!', this.touch ? 'Es rollt von selbst los · Joystick nach hinten ziehen = hoch, nach vorn = runter' : 'Es rollt von selbst los · S halten zum Abheben · W runter · A/D lenken · zweimal schnell A oder D: Fassrolle · Shift Boost', 4.2);
  }
  exitPlane() { const h = this.plane.physics; this.lift = false; h.velocity.set(0, 0, 0); h.speed = 0; this.#placeWalker(h.position.clone().addScaledVector(h.forward, 3.8), h.yaw, 2); this.mode = 'foot'; this.#become(this.walker); }
  enterBoat(b) {
    this.walker.fig.root.visible = !b.jet; this.boats.active = b; this.mode = 'boat'; this.camYaw = b.physics.yaw; this.#become(b); this.#recall();
    this.P.banner('LEINEN LOS!', this.touch ? 'Ab 2 Sternen kommen Polizeiboote' : 'WASD fahren · Shift Turbo · ab 2 Sternen kommen Polizeiboote', 3);
  }
  exitBoat() {
    const b = this.boats.active, q = this.boats.land(b.physics.position); this.walker.fig.root.rotation.set(0, b.physics.yaw, 0); this.walker.fig.root.scale.setScalar(1); b.physics.speed = 0; b.physics.velocity.set(0, 0, 0); this.boats.active = null;
    this.walker.physics.reset(V.set(q[0], groundAt(this.P.city, q[0], q[1]), q[1]), b.physics.yaw); this.walker.fig.root.visible = true; this.down = 0; this.lastX = q[0]; this.lastZ = q[1];
    this.mode = 'foot'; this.#become(this.walker);
  }
  exitHeli() {
    const h = this.heli.physics; h.velocity.set(0, 0, 0);
    this.#placeWalker(h.position, h.yaw, 2.3);
    this.mode = 'foot'; this.#become(this.walker); const d = this.P.duo; d?.send('heli', [+h.position.x.toFixed(1), +h.position.y.toFixed(1), +h.position.z.toFixed(1), +wrap(h.yaw).toFixed(2)]);
  }

  // ------------------------------------------------------------ Laufen
  // unten angekommen: kleiner Hüpfer, Purzelbaum oder richtig schlimm
  aufprall(h, nass) {
    const P = this.P, g = P.game; if (h < 3.2 && !nass) { this.landT = 0.3; return; }
    if (h < 8 && !nass) { this.down = 1.4; g.audio.crash(0.35); P.cine.shake = Math.max(P.cine.shake || 0, 0.6); return; }
    this.walker.physics.velocity.set(0, 0, 0); this.down = 3.4; g.audio[nass ? 'splash' : 'crash']?.(0.8); P.cine.shake = Math.max(P.cine.shake || 0, 1.4); if (P.life) P.life.umgekippt(nass, h); else P.banner('AUTSCH!', `${Math.round(h)} Meter tief gefallen`, 2.4);
  }

  #move(ph, dt, r, iters = 2) {   // Kreis gegen Häuser und Innenwände
    const C = this.P.city, p = ph.position; if (ph.hop && p.y === ph.hopY) p.y -= ph.hop; ph.hop = 0; if (ph === this.walker.physics && p.z < -930 && C.skiFest && !this.P.indoor) { const h = C.skiFest(p.x, p.z, r); if (h) { p.x += h.nx * h.depth; p.z += h.nz * h.depth; } }   // am Skihang gelten Dachregeln, Tribüne und Zäune sind trotzdem fest
    if (ph === this.walker.physics && p.y > 30) this.P.life?.aufzug?.stoss(p, r);   // Aufzughäuschen auf den Dächern
    if (ph === this.walker.physics && schrittHoch(this, ph, dt, roofAt)) { this.lastX = p.x; this.lastZ = p.z; return; }   // Sprunghöhe abziehen, sonst gilt ein Sprung vom Tisch als Dach
    if (p.y > groundAt(C, p.x, p.z) + 1.5) {   // auf einem Dach: nicht herunterfallen
      const y = roofAt(C, p.x, p.z);
      if (Math.abs(y - p.y) > 1) { p.x = this.lastX; p.z = this.lastZ; } else p.y = y;   // auch nicht auf höhere Dachteile hochspringen
    } else {
      for (let k = 0; k < iters; k++) { const h = this.P.indoor || (ph === this.walker.physics && this.P.tuer?.frei(p)) ? null : C.push(p.x, p.z, r); if (h) { p.x += h.nx * h.depth; p.z += h.nz * h.depth; } }
      if (ph === this.walker.physics && !this.P.indoor) this.P.umwerfen?.zuFuss(p, 0.3, this.jy || 0);
      let top = 0; const y0 = this.jy || 0, me = ph === this.walker.physics; if (me && y0 <= 0.05) this.offBox = null;
      for (const b of this.solids) {
        if (me && b.low && !b.off && b.h && y0 > b.h - 0.32) { if (p.x > b.x0 - 0.12 && p.x < b.x1 + 0.12 && p.z > b.z0 - 0.12 && p.z < b.z1 + 0.12 && b.h >= top) { top = b.h; this.offBox = b; } continue; }   // darüber springen / darauf stehen
        if (b.off || p.x < b.x0 - r || p.x > b.x1 + r || p.z < b.z0 - r || p.z > b.z1 + r) continue;
        const qx = Math.max(b.x0, Math.min(p.x, b.x1)), qz = Math.max(b.z0, Math.min(p.z, b.z1)), dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
        if (d > r) continue;
        if (d > 1e-4) { const q = me && this.offBox === b ? Math.min(1, dt * 10) : 1; p.x += dx / d * (r - d) * q; p.z += dz / d * (r - d) * q; }   // vom Tisch springen: sanft wegschieben
        else { const o = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = Math.min(...o), i = o.indexOf(m); if (i < 2) p.x += (i ? 1 : -1) * (m + r); else p.z += (i === 3 ? 1 : -1) * (m + r); }
      }
      p.y = groundAt(C, p.x, p.z) + (this.P.indoor ? 0.12 : 0) + (me && this.P.life?.stufe(p) || 0); if (me) this.standOn = top;
    }
    this.lastX = p.x; this.lastZ = p.z;
  }

  #cars(ph, r, fn) {   // Kreis gegen Autos (Rechteck 2,1 x 4,7 m)
    const p = ph.position, P = this.P, test = (x, z, yaw, vx, vz, L = 2.35, B = 1.02) => {
      const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz > 16) return;
      const s = Math.sin(yaw), c = Math.cos(yaw), a = dx * s + dz * c, b = dx * c - dz * s, ha = L + r, hb = B + r;
      if (Math.abs(a) > ha || Math.abs(b) > hb) return;
      const ea = ha - Math.abs(a), eb = hb - Math.abs(b); let nx, nz;
      if (eb < ea) { const q = Math.sign(b) || 1; nx = c * q; nz = -s * q; p.x += nx * eb; p.z += nz * eb; } else { const q = Math.sign(a) || 1; nx = s * q; nz = c * q; p.x += nx * ea; p.z += nz * ea; }
      fn?.(vx * nx + vz * nz, vx, vz);
    };
    if (p.y > groundAt(P.city, p.x, p.z) + 1.5) return;
    for (const c of P.game.cars) test(c.physics.position.x, c.physics.position.z, c.physics.yaw, c.physics.velocity.x, c.physics.velocity.z, ...(c.streetKind === 'bike' ? [1.1, 0.35] : []));
    for (const c of P.traffic.cars) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), kn = c.knock; test(c.pos.x, c.pos.z, c.yaw, kn ? kn.vx : s * c.v, kn ? kn.vz : k * c.v); }
  }

  keys() {
    const i = this.P.game.input, k = (c) => i.keys.has(c), v = (a) => i.virtual.has(a), an = i.analogSteer || 0, b = i.bindings;
    if (i.stick && this.mode === 'foot') return { fwd: i.stick.y, side: i.stick.x, boost: i.stick.run, up: false, dn: false };
    const pull = (b.brake || []).some((c) => c !== 'Space' && k(c)), back = pull || v('brake');
    // Hubschrauber: selbst fliegen – W vor, S zurück, Leertaste hoch, Shift runter, E Boost. Flugzeug wie am echten Steuerknüppel: S (ziehen) = hoch, W (drücken) = runter, Shift Boost, Gas von selbst
    const push = (b.throttle || []).some(k), pl = this.airKind === 'plane';
    // Handy-Flugzeug: Joystick zurückziehen = hoch, nach vorn = runter, zur Seite = lenken (alles stufenlos)
    if (pl && i.stick) { const { x, y } = i.stick, e = Math.max(0, Math.min(1, (Math.abs(y) - 0.22) / 0.6)); return { fwd: 0, side: Math.sign(x) * Math.max(0, Math.min(1, (Math.abs(x) - 0.12) / 0.75)), boost: i.isDown('boost'), up: y < 0 ? e : 0, dn: y > 0 ? e : 0, auto: true }; }
    if (this.aloft && !pl) {
      const s = i.stick, z = (q, a = 0.16) => Math.sign(q) * Math.max(0, Math.min(1, (Math.abs(q) - a) / (0.86 - a))), bo = v('boost') || (b.drs || []).some(k);
      const fwd = s ? z(s.y) : (push ? 1 : 0) - (pull ? 1 : 0), side = s ? z(s.x, 0.2) : Math.max(-1, Math.min(1, (i.isDown('right') ? 1 : 0) - (i.isDown('left') ? 1 : 0) + an));
      return { fwd: bo && fwd > -0.3 ? 1 : fwd, side, boost: bo, up: k('Space') || (v('throttle') && !v('boost')), dn: (b.boost || []).some(k) || v('brake') };
    }
    if (this.aloft) return { fwd: 0, side: Math.max(-1, Math.min(1, (i.isDown('right') ? 1 : 0) - (i.isDown('left') ? 1 : 0) + an)), boost: i.isDown('boost'), up: (pl ? pull : push) || (v('throttle') && !v('boost')) || k('Space'), dn: (pl ? push : pull) || v('brake') || i.isDown('drs'), auto: true };
    return { fwd: (i.isDown('throttle') ? 1 : 0) - (back ? 1 : 0), side: Math.max(-1, Math.min(1, (i.isDown('right') ? 1 : 0) - (i.isDown('left') ? 1 : 0) + an)), boost: this.mode === 'foot' ? v('boost') || (b.drs || []).some(k) : i.isDown('boost'), up: k('Space') || i.isDown('boost'), dn: i.isDown('drs') };
  }

  #walk(dt) {
    const w = this.walker, ph = w.physics, frozen = this.P.over || this.busy || this.entering || this.P.cine.locked || this.P.duo?.cuffed || this.P.game.paused || this.P.karte?.offen, K = frozen ? { fwd: 0, side: 0 } : this.keys(), inp = this.P.game.input;
    // Ducken (Shift antippen oder halten), Springen (Leertaste)
    const dk = !frozen && (inp.virtual.has('drs') || (inp.bindings.boost || []).some((c) => inp.keys.has(c))); if (dk && !this.dkWas) { this.duck = !this.duck; this.dkAt = w.t0; } if (!dk && this.dkWas && w.t0 - this.dkAt > 0.35) this.duck = false; this.dkWas = dk; w.t0 = (w.t0 || 0) + dt;
    const jp = !frozen && performance.now() - (inp.sprungT || -999) < 260, low0 = this.standOn || 0; if (frozen) inp.sprungT = 0; if (jp && !this.sturz && this.jy <= low0 + 0.02 && !(this.down > 0)) { inp.sprungT = 0; this.vy = (this.tired ? 4.4 : 5.5) - this.load * 0.12; this.jy = low0 + 0.03; this.duck = false; this.stamina = Math.max(0, this.stamina - 0.07); }
    if (this.jy > low0 + 0.02 || this.vy > 0) { this.vy -= 13 * dt; this.jy += this.vy * dt; if (this.jy <= low0 && this.vy <= 0) { if (this.vy < -4.6) this.landT = 0.2; this.jy = Math.min(low0, Math.max(this.jy, low0 - 0.32) + 4 * dt); this.vy = 0; } } else { this.jy = this.jy < low0 ? Math.min(low0, Math.max(this.jy, low0 - 0.32) + 4 * dt) : low0; this.vy = 0; }   // auf den Tisch hoch: weich statt mit einem Ruck
    this.outT = Math.max(0, (this.outT || 0) - dt); this.landT = Math.max(0, (this.landT || 0) - dt); this.tripT = Math.max(0, (this.tripT || 0) - dt); const inAir = this.jy > low0 + 0.06 || !!this.sturz;
    let mx = Math.sin(this.camYaw) * K.fwd - Math.cos(this.camYaw) * K.side, mz = Math.cos(this.camYaw) * K.fwd + Math.sin(this.camYaw) * K.side;
    const l = Math.hypot(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    const go = l > 0.1 && !(this.down > 0), sprint = go && K.boost && !this.duck && this.stamina > 0.02 && !this.tired;
    this.stamina = Math.max(0, Math.min(1, this.stamina + dt * (sprint ? -0.054 : go ? 0.13 : 0.3)));
    if (this.stamina < 0.03) this.tired = true; else if (this.stamina > 0.22) this.tired = false;
    const top = (sprint ? 9.45 : this.duck ? 2.5 : 4.6) * (1 - this.load * 0.02) / (1 + Math.max(0, Math.min(2.5, this.steil || 0)) * 0.6);
    this.down = Math.max(0, (this.down || 0) - dt);
    const k = 1 - Math.exp(-dt * (this.down > 0 ? 2.5 : inAir ? 2.2 : 11));
    ph.velocity.x += ((go ? mx * top : 0) - ph.velocity.x) * k; ph.velocity.z += ((go ? mz * top : 0) - ph.velocity.z) * k;
    ph.position.x += ph.velocity.x * dt; ph.position.z += ph.velocity.z * dt;
    if (go) ph.yaw += wrap(Math.atan2(mx, mz) - ph.yaw) * (1 - Math.exp(-dt * 12));
    this.#move(ph, dt, 0.38);
    if (this.heli.object.visible) {   // Rumpf ist fest (nicht hindurchlaufen)
      const h = this.heli.physics, f = h.forward;
      if (Math.abs(h.position.y - ph.position.y) < 2.5) for (const [o, r] of [[1.1, 1.6], [-0.7, 1.5], [-3, 0.8]]) { const dx = ph.position.x - h.position.x - f.x * o, dz = ph.position.z - h.position.z - f.z * o, d = Math.hypot(dx, dz) || 1e-3; if (d < r) { ph.position.x += dx / d * (r - d); ph.position.z += dz / d * (r - d); } }
    }
    if (this.jy < 0.85 && ph.position.y < 2.5) this.#cars(ph, 0.34, (into, vx, vz) => { if (into > 5 && !(this.down > 0)) { this.down = 1.3; ph.velocity.set(vx * 0.55, 0, vz * 0.55); this.P.game.audio.crash(0.35); this.P.banner('UMGERANNT!', 'Steh auf und weiter!', 1.1); } });
    ph.speed = Math.hypot(ph.velocity.x, ph.velocity.z);
    if (this.entering && this.P.over) { this.entering.e.cancel(); this.entering = null; }
    if (this.entering) { this.entering.done = this.entering.e.step(dt, ph); this.lastX = ph.position.x; this.lastZ = ph.position.z; }
    w.ers = this.stamina; w.ersActive = sprint; (this.renn ||= new Sprint(this.P)).update(dt, ph, sprint && Math.hypot(ph.velocity.x, ph.velocity.z) > 6, this.stamina, inAir);
    ph.position.y += this.jy; ph.hop = this.jy; ph.hopY = ph.position.y; w.object.position.copy(ph.position); w.object.rotation.y = ph.yaw;
    const film = this.P.cine.locked;
    this.pose = this.sturz?.t > 0.25 ? 'flail' : this.down > 0.35 ? 'prone' : this.down > 0 ? 'land' : this.tripT > 0 ? 'land' : inAir ? (low0 > 0.3 || this.standOn > 0.3 ? 'vault' : 'jump') : this.landT > 0 ? 'land' : this.entering ? this.entering.e.pose : this.outT > 0 ? 'carIn' : this.busy ? this.busyPose || 'work' : this.duck ? 'crouch' : this.P.duo?.talk >= 0 && ph.speed < 0.6 ? 'talk' : this.handyPose && ph.speed < 0.6 ? 'handy' : null; if (this.P.duo?.cuffed) this.pose = 'kneelCuffed';
    w.fig.animate(dt, this.down > 0 || film && !this.P.over && ph.speed < 0.3 ? 0 : ph.speed, this.pose);
    if (this.entering?.done) { const e = this.entering; this.entering = null; if (!this.P.over) { if (e.ride) { const d = this.P.duo?.d, free = !d || d.m === 'foot'; if (free) { if (e.kind === 'heli') this.enterHeli(); else if (e.kind === 'plane') this.enterPlane(); else this.enterCar(e.car); } else this.enterRide(e.kind, e.car); } else if (e.kind === 'heli') this.enterHeli(); else if (e.kind === 'plane') this.enterPlane(); else this.enterCar(e.car); } }
  }

  // ------------------------------------------------------------ Fliegen
  // Boost in der Luft: gleiche Anzeige wie Nitro, lädt sich von selbst wieder auf
  #airBoost(h, dt, want) { h.ers ??= 1; h.ersActive = !!want && h.ers > 0.02 && !(h.spent && h.ers < 0.15); h.spent = want ? h.ers <= 0.02 || (h.spent && h.ers < 0.15) : false; h.ers = Math.max(0, Math.min(1, h.ers + dt * (h.ersActive ? -0.2 : 0.07))); this.#jets(h, dt); return h.ersActive; }
  // Boost-Düsen: zwei blaue Flammen am Heck, flackern und wachsen mit dem Schub
  #jets(h, dt) {
    if (!h.jets) {
      const pl = h === this.plane, g = new THREE.ConeGeometry(0.42, 4.6, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -2.3), mat = (c, o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.6), transparent: true, opacity: o, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
      const a = mat('#1f6dff', 0.62), b = mat('#d8f4ff', 0.95); h.jets = new THREE.Group(); h.jetK = 0; for (const s of [1, -1]) { const f = new THREE.Group(); f.add(new THREE.Mesh(g, a)); const i = new THREE.Mesh(g, b); i.scale.set(0.5, 0.5, 0.55); f.add(i); const e = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16), b); e.rotation.y = Math.PI; e.position.z = -0.05; f.add(e); f.position.set(s * (pl ? 1.7 : 0.62), pl ? 0.75 : 1.05, pl ? -1.1 : -1.3); h.jets.add(f); } h.jets.name = 'jets'; h.object.add(h.jets);
    }
    if (h.ersActive && !h.jetOn) this.P.game.audio.airBoost?.(); h.jetOn = h.ersActive;
    h.jetK += ((h.ersActive ? 1 : 0) - h.jetK) * Math.min(1, dt * 9); h.jets.visible = h.jetK > 0.03; const k = h.jetK * (0.85 + Math.random() * 0.3); for (const f of h.jets.children) f.scale.set(h.jetK, h.jetK, k * 1.3);
  }
  #fly(dt) {
    const h = this.heli, ph = h.physics, p = ph.position, C = this.P.city, K = this.P.over ? { fwd: 0, side: 0 } : this.P.cine.locked ? { fwd: 0, side: 0, up: true } : this.keys();
    if (this.air < 0.4 && this.P.duo?.waiting) { if (K.up) this.#waitMsg(); K.up = false; K.fwd = 0; }
    if (this.air < 0.4 && K.fwd > 0.3 && !K.up && !this.P.duo?.waiting) { if ((this.wT = (this.wT || 0) + dt) > 1.2) { this.wT = -5; this.P.banner('ERST ABHEBEN!', this.touch ? 'Hoch halten zum Steigen' : 'Leertaste halten zum Steigen', 2); } } else this.wT = Math.min(0, this.wT || 0);   // wer nur W drückt, erfährt, wie er hochkommt
    h.power = Math.min(1, h.power + dt * (this.P.stars > 0 ? 0.75 : 0.55)); if (!this.lift && h.power > 0.72 && this.air > 0.25 && this.P.stars > 0 && !this.P.over) { this.lift = true; this.#takeoff(h); }
    this.#closeCall(dt, ph);
    const lift = Math.max(0, (h.power - 0.45) / 0.55), air = this.air > 0.35;
    ph.yawRate += ((air ? -K.side * 1.35 : 0) - ph.yawRate) * Math.min(1, dt * 4); ph.yaw += ph.yawRate * dt;
    // Vorwärts und rückwärts fliegt man selbst; ohne Taste bleibt er in der Luft stehen. Nur vor Hauswänden und am Landeplatz wird er gebremst
    const f = ph.forward, F = this.P.coup?.flight, bo = this.#airBoost(h, dt, K.boost && air); let want = !air ? 0 : K.fwd > 0 ? (bo ? 80 : 55) * K.fwd * Math.max(0.3, Math.min(1, this.air / 9)) : 20 * (K.fwd || 0), wx = f.x, wz = f.z;
    if (want > 12) for (const r of [10, 20, 32]) if (r < 12 + want * 0.5 && roofAt(C, p.x + f.x * r, p.z + f.z * r) > p.y + 0.4) { want = Math.min(want, r * 0.7); this.wallT = (this.wallT || 0) + dt * 2; if (this.wallT > 1.4) { this.wallT = -5; this.P.banner('HAUSWAND!', this.touch ? 'Hoch halten: flieg drüber' : 'Leertaste halten: flieg drüber', 1.6); } break; }
    this.wallT = Math.max(-9, (this.wallT || 0) - dt * Math.sign(this.wallT || 0));
    if (F?.landing && F.kind !== 'plane' && !K.up) { const dx = F.end.x - p.x, dz = F.end.z - p.z, d = Math.hypot(dx, dz); if (d < 14 && !K.fwd) { want = Math.min(6, d * 0.6); if (d > 0.1) { wx = dx / d; wz = dz / d; } } else want = Math.min(want, 12 + d * 0.35); }   // ganz nah am Versteck: sanft auf die Mitte ziehen
    const acc = 1 - Math.exp(-dt * (bo ? 1.3 : want < ph.speed ? 1.5 : 0.85));
    ph.velocity.x += (wx * want - ph.velocity.x) * acc; ph.velocity.z += (wz * want - ph.velocity.z) * acc;
    const vy = K.up ? 13 : K.dn ? -11 : 0; ph.velocity.y += (vy * lift - ph.velocity.y) * Math.min(1, dt * 2.6);
    // waagrecht: jede Achse einzeln gegen Hauswände (Rotor braucht Platz)
    let hit = 0;
    for (const ax of ['x', 'z']) {
      const d = ph.velocity[ax] * dt, s = Math.sign(d) * 4.2, nx = p.x + (ax === 'x' ? d + s : 0), nz = p.z + (ax === 'z' ? d + s : 0), top = Math.max(...[-2.9, 0, 2.9].map((q) => roofAt(C, nx + (ax === 'z' ? q : 0), nz + (ax === 'x' ? q : 0))));
      if (d && (top > p.y + 0.6 || imKran(C, nx, p.y + 1.5, nz, 1.5) && !imKran(C, p.x, p.y + 1.5, p.z, 1.5))) { hit = Math.max(hit, Math.abs(ph.velocity[ax])); ph.velocity[ax] *= -0.25; } else p[ax] += d;
    }
    if (hit > 8) { this.P.game.audio.crash(Math.min(1, hit / 40)); this.P.sparks.emit(p, f, 12, 0.5); }
    const lim = this.P.H + 160; p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-lim, Math.min(lim, p.z));
    const floor = Math.max(roofAt(C, p.x, p.z), C.waterAt?.(p.x, p.z) ? 2.5 : 0) + 0.18;
    p.y += ph.velocity.y * dt;
    if (p.y <= floor) { p.y = Math.min(floor, p.y + 14 * dt + 0.02); if (floor - p.y < 0.4) p.y = floor; if (ph.velocity.y < -7 && !hit) this.P.game.audio.crash(0.2); ph.velocity.y = Math.max(0, ph.velocity.y); ph.velocity.x *= 1 - Math.min(1, dt * 3); ph.velocity.z *= 1 - Math.min(1, dt * 3); }
    p.y = Math.min(p.y, 190);
    ph.speed = Math.hypot(ph.velocity.x, ph.velocity.z);
    this.#syncHeli(dt);
  }
  #waitMsg() { const P = this.P; if (P.time - (this.waitAt || -9) < 3) return; this.waitAt = P.time; P.banner(`WARTE AUF ${P.duo.name.toUpperCase()}`, 'Ihr fliegt nur zusammen los!', 2); }
  // zu nah an einer Hauswand: Rütteln + Warnton
  #closeCall(dt, ph) {
    const p = ph.position, P = this.P, C = P.city; let near = 0; if (this.air > 4 && ph.speed > 8) for (let k = 0; k < 8; k++) for (const r of [7, 12]) { const a = k * 0.785; if (roofAt(C, p.x + Math.sin(a) * r, p.z + Math.cos(a) * r) > p.y - 0.5) near = Math.max(near, r < 10 ? 1 : 0.5); }
    this.warn = near; if (near) { P.cine.shake = Math.max(P.cine.shake, near * 0.55); this.warnT = (this.warnT || 0) - dt; if (this.warnT <= 0) { this.warnT = near > 0.8 ? 0.16 : 0.34; P.game.audio.click?.(); } }
    // knapp zwischen Häusern hindurch, während die Polizei jagt -> Bonus
    if (near > 0.8 && P.stars > 0 && ph.speed > 30) { this.skim = (this.skim || 0) + dt; if (this.skim > 0.9 && P.time - (this.skimAt || -9) > 5) { this.skimAt = P.time; this.skim = 0; P.earn(20, 'Haarscharf am Haus vorbei'); P.replay.mark(45, 'Haarscharf vorbei'); } } else this.skim = 0;
  }
  // Start in letzter Sekunde: Staub, Polizisten rennen herbei, Zeitlupe
  #takeoff(h) {
    const P = this.P, C = P.city, p = h.physics.position, plane = h.isPlane, y0 = p.y; P.replay.mark(plane ? 75 : 70, plane ? 'Abheben mit dem Flugzeug' : 'Abheben in letzter Sekunde', 1.2);
    let n = 0; if (!plane) for (const o of this.officers) { if (n > 2) break; if (o.state !== 'off' && o.pos.distanceTo(p) < 40) { n++; continue; } if (o.state !== 'off') continue; for (let t = 0; t < 12; t++) { const a = Math.random() * 6.28, r = 13 + Math.random() * 7, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (!C.isFree(x, z, 0.5) || Math.abs(groundAt(C, x, z) - (p.y > 4 ? 99 : groundAt(C, p.x, p.z))) > 1.2) continue; const car = P.cops.find((c) => !c.sleep && !c.out) || P.cops[0]; o.pos.set(x, groundAt(C, x, z), z); o.vel.set(0, 0, 0); o.state = 'late'; o.car = car; o.t = 0; o.pace = 6.4; o.yaw = Math.atan2(p.x - x, p.z - z); o.fig.root.visible = true; n++; break; } }
    const a0 = h.physics.yaw + 2.2;
    P.cine.play({ lock: true, end: () => {}, shots: [{ t: plane ? 2.6 : 2.9, k: plane ? 0.45 : 0.4, tick: () => { if (!plane && p.y - y0 < 9) for (let k = 0; k < 2; k++) { const a = Math.random() * 6.28; P.sparks?.emit(V.set(p.x + Math.sin(a) * 4, y0 + 0.2, p.z + Math.cos(a) * 4), W.set(-Math.sin(a), 0, -Math.cos(a)), 1, 0.35, '#cdbb98'); } },
      cam: (u, o) => { const a = a0 + u * 0.7, r = plane ? 19 : 12.5; o.pos.set(p.x + Math.sin(a) * r, y0 + 1.1 + u * 1.4, p.z + Math.cos(a) * r); P.cine.clear(o.pos, p); o.look.set(p.x, p.y + 1.6 + u, p.z); o.fov = 52; o.roll = 0.04; } }] });
  }

  // Flugzeug: rollen, beschleunigen, abheben. In der Luft zieht es immer vorwärts.
  // Zu Fuß nicht durch den Rumpf oder die Motoren laufen: sanft zur Seite schieben
  #rumpf(x, z) { const h = this.plane; if (!h?.object.visible) return null; const q = h.physics, f = q.forward, dx = x - q.position.x, dz = z - q.position.z, a = dx * f.x + dz * f.z, b = dx * f.z - dz * f.x; return { f, a, b }; }   // a = nach vorn, b = zur Seite
  #ausRumpf(p) {
    const q = this.P.indoor ? null : this.#rumpf(p.x, p.z); if (!q || Math.abs(p.y - this.plane.physics.position.y) > 2) return; const { f, a, b } = q, m = Math.abs(b);
    if (a > -5 && a < 6 && m < 1.3) { const w = (1.3 - m) * (Math.sign(b) || 1); p.x += f.z * w; p.z -= f.x * w; } else if (a > 0 && a < 3 && m > 2.1 && m < 3.4) p.addScaledVector(f, 3 - a);
  }
  #flyPlane(dt) {
    const h = this.plane, ph = h.physics, p = ph.position, P = this.P, C = P.city, film = P.cine.locked, K = P.over ? { fwd: 1, side: 0, up: true } : film ? { fwd: 1, side: 0, up: true } : this.keys(), strip = C.strip && Math.abs(p.x - C.strip.x) < C.strip.l / 2 + 22 && Math.abs(p.z - C.strip.z) < 40, ground = strip ? 0.3 : Math.max(roofAt(C, p.x, p.z), C.waterAt?.(p.x, p.z) ? 1 : 0), onG = p.y < ground + 0.12;
    // Autopilot: rollt von selbst an, bremst nach der Landung und wird im Landeanflug langsamer
    if (!onG && (this.airT || 0) > 1.5) this.flown = true; const F = P.coup?.flight, bo = this.#airBoost(h, dt, K.boost && ph.speed > 5), fin = h.fin = !onG && ((F?.landing && F.kind === 'plane' && Math.hypot(F.end.x - p.x, F.end.z - p.z) < 420) || (K.dn && p.y - ground < 14));
    if (K.auto) K.fwd = onG ? (K.dn ? -1 : !this.flown || K.up ? 1 : Math.abs(ph.speed) > 1 ? -0.5 : 0) : 0;
    if (onG && P.duo?.waiting && !P.over) { if (K.up) this.#waitMsg(); K.fwd = 0; K.up = false; }
    h.power = Math.min(1, h.power + dt * 0.8);
    const want = onG ? (K.fwd > 0 ? 82 : K.fwd === -0.5 ? 0 : K.fwd < 0 ? -4 : ph.speed * 0.985) : (fin && !bo ? 46 : bo ? 104 : K.auto ? 68 : 82) + (fin ? 0 : Math.max(-7, Math.min(13, -ph.velocity.y * 0.7))); ph.speed += Math.max(-(onG ? 15 : 9) * dt, Math.min((onG ? 9.5 : 8) * (bo ? 2 : 1) * h.power * dt, want - ph.speed));
    const steer = -K.side * (onG ? Math.min(1, Math.abs(ph.speed) / 5) * (1.15 - Math.min(0.85, ph.speed / 70)) : 0.62); ph.yawRate += (steer - ph.yawRate) * Math.min(1, dt * (onG ? 6 : 2.2)); ph.yaw += ph.yawRate * dt;
    // Zweimal schnell in dieselbe Richtung tippen = Fassrolle
    { const sd = Math.abs(K.side) > 0.6 ? Math.sign(K.side) : 0, t = P.time || 0; if (sd && sd !== this.sdOld && !film && !P.over) { if (sd === this.tapS && t - this.tapT < 0.38 && !onG && p.y - ground > 14 && !h.rolle) { h.rolle = { s: sd, t: 0 }; this.tapT = -9; if (t - (this.rollAt ?? -99) > 25) { this.rollAt = t; P.earn(5, 'Fassrolle!'); } } else this.tapT = t; this.tapS = sd; } this.sdOld = sd; }
    if (onG && Math.abs(ph.speed) > 18) P.cine.shake = Math.max(P.cine.shake, Math.min(0.16, ph.speed * 0.0024));
    const can = ph.speed > 36, vy = onG ? (can && K.up ? 9 : 0) : ph.speed < 32 ? -14 : K.up ? 17 * K.up : K.dn ? -15 * K.dn : 0; ph.velocity.y += (vy - ph.velocity.y) * Math.min(1, dt * (onG ? 3 : 1.7));
    const f = ph.forward, k = Math.min(1, dt * (onG ? 9 : 2.6)); ph.velocity.x += (f.x * ph.speed - ph.velocity.x) * k; ph.velocity.z += (f.z * ph.speed - ph.velocity.z) * k;
    // Hindernis voraus: hochziehen, notfalls abprallen
    const ahead = roofAt(C, p.x + f.x * (6 + ph.speed * dt), p.z + f.z * (6 + ph.speed * dt));
    if (!onG && !film && !P.over) for (const s of [-1, 1]) if (roofAt(C, p.x + f.z * s * 6, p.z - f.x * s * 6) > p.y + 0.6) { p.x -= f.z * s * 14 * dt; p.z += f.x * s * 14 * dt; ph.yaw -= s * 1.3 * dt; if ((this.fluegelT = (this.fluegelT || 0) - dt) <= 0) { this.fluegelT = 0.4; P.game.audio.crash(0.25); P.sparks.emit(p, f, 8, 0.4); P.cine.shake = Math.max(P.cine.shake, 0.4); } }   // Flügel streift eine Wand: wegdrücken
    if (ahead > p.y + 0.6 || !onG && !film && imKran(C, p.x + f.x * 6, p.y + 1, p.z + f.z * 6, 1.5)) { P.game.audio.crash(Math.min(1, Math.abs(ph.speed) / 50)); P.sparks.emit(p, f, 14, 0.6); P.cine.shake = 1; p.x -= f.x * 3; p.z -= f.z * 3; ph.speed *= -0.15; ph.velocity.multiplyScalar(-0.15); if (!onG) ph.velocity.y = 12; }
    p.x += ph.velocity.x * dt; p.z += ph.velocity.z * dt; p.y += ph.velocity.y * dt; if (p.y <= ground + 0.02) { if (ph.velocity.y < -6) { P.game.audio.crash(0.3); P.cine.shake = 0.8; } p.y = ground + 0.02; ph.velocity.y = Math.max(0, ph.velocity.y); } p.y = Math.min(p.y, 230);
    const lim = P.H + 700; if (!P.over && (Math.abs(p.x) > lim || Math.abs(p.z) > lim)) ph.yaw += wrap(Math.atan2(-p.x, -p.z) - ph.yaw) * dt;
    this.airT = onG ? 0 : (this.airT || 0) + dt; if (!this.lift && !onG && p.y > ground + 0.6 && P.stars > 0 && !P.over) { this.lift = true; this.#takeoff(h); }
    if (!onG) this.#closeCall(dt, ph);
    // Neben der Insel-Landebahn gelandet: neuer Anflug genau auf die Bahn
    if (F?.landing && F.kind === 'plane' && !F.done && this.flown && !film && !P.over && C.strip && p.y < 1.6 && Math.abs(ph.speed) < 15 && (Math.abs(p.z - C.strip.z) > C.strip.w / 2 + 5 || Math.abs(p.x - C.strip.x) > C.strip.l / 2 + 10)) {
      if ((this.nassT = (this.nassT || 0) + dt) > 4) { this.nassT = 0; p.set(C.strip.x + C.strip.l / 2 + 330, 34, C.strip.z); ph.yaw = -Math.PI / 2; ph.yawRate = 0; ph.speed = 48; ph.velocity.set(-48, 0, 0); this.camYaw = ph.yaw; this.camFirst = true; P.banner('NEUER ANFLUG!', this.touch ? 'Geradeaus fliegen, Joystick nach vorn' : 'Geradeaus fliegen und W halten', 2.6); }
    } else this.nassT = 0;
    // Am Berg, auf einem Dach oder mitten in der Stadt hängen geblieben: nach kurzer Zeit wieder in die Luft setzen (Richtung nächster Ring)
    if (F && !F.done && this.flown && !film && !P.over && (ground > 1.5 || !F.landing) && p.y < ground + 12 && Math.abs(ph.speed) < 20) {
      if ((this.festT = (this.festT || 0) + dt) > (ground > 1.5 ? 1.8 : 3)) {
        this.festT = 0; const t = F.target; ph.yaw = Math.atan2(t.x - p.x, t.z - p.z); ph.yawRate = 0; let y = 0; const g = ph.forward; for (let k = -2; k < 14; k++) for (const s of [-14, 0, 14]) y = Math.max(y, roofAt(C, p.x + g.x * k * 14 + g.z * s, p.z + g.z * k * 14 - g.x * s));
        p.y = Math.min(200, Math.max(y + 16, t.y)); ph.speed = 62; ph.velocity.set(g.x * 62, 0, g.z * 62); this.camFirst = true; P.banner('WIEDER IN DER LUFT!', 'Pass auf Berge und Dächer auf', 2);
      }
    } else this.festT = Math.max(0, (this.festT || 0) - dt * 0.5);
    this.#syncPlane(dt);
  }
  #syncPlane(dt) {
    const h = this.plane, ph = h.physics, o = h.object, k = Math.min(1, dt * 3), up = ph.position.y > 0.3; o.position.copy(ph.position); o.rotation.order = 'YXZ'; o.rotation.y = ph.yaw;
    const C = this.P.city, q = ph.position, st = C.strip, g0 = st && Math.abs(q.x - st.x) < st.l / 2 + 22 && Math.abs(q.z - st.z) < 40 ? 0.3 : roofAt(C, q.x, q.z), luft = q.y - g0;
    o.rotation.x += ((up ? -Math.atan2(ph.velocity.y, Math.max(30, ph.speed)) * 0.95 : ph.speed > 34 && ph.velocity.y > 0.5 ? -0.12 : 0) - o.rotation.x) * k; h.bank = (h.bank || 0) + ((up && luft > 1 ? -ph.yawRate * 1.45 : 0) - (h.bank || 0)) * k;
    let roll = 0; if (h.rolle) { h.rolle.t += dt / 0.95; const u = Math.min(1, h.rolle.t); roll = h.rolle.s * Math.PI * 2 * u * u * (3 - 2 * u); if (u >= 1) h.rolle = null; } o.rotation.z = h.bank + roll;
    h.model.pose(dt, luft, Math.max(-1, Math.min(1, -ph.yawRate * 1.8 + (roll ? h.rolle?.s || 0 : 0))), Math.max(-1, Math.min(1, ph.velocity.y / 15)), !!h.fin && luft < 60);
    if (dt > 0) { const an = this.airKind === 'plane' || ph.speed > 6; if (an && !this.flugFX) this.flugFX = new FlugFX(this.P.game.scene, this.P.game.settings.data.graphics.quality === 'low'); this.flugFX?.tick(dt, o, ph, luft, an, ph.yawRate + (roll ? 1 : 0)); }
    h.model.turn(dt, h.power); h.model.blink.visible = ((this.P.time || 0) % 1.1) < 0.12;
  }

  // ------------------------------------------------------------ Schlussszene: Landung am Versteck / Flug in den Himmel
  ending(done, coins) {
    const P = this.P, C = P.city, w = this.walker, f = w.fig, h = this.heli;
    if (this.mode === 'spec') return done(); if (this.mode === 'ride') { w.fig.root.scale.setScalar(1); w.fig.root.rotation.set(0, 0, 0); this.mode = this.airKind || 'ride'; }
    if (this.mode === 'plane') { const p = this.plane.physics.position; if (P.coup?.flight) return this.#endPlane(done, coins); return P.cine.play({ lock: true, end: done, shots: [
      { t: 2.6, k: 0.8, start: () => P.banner('ENTKOMMEN!', `Mit ${coins} Coins über alle Berge`, 3), cam: (u, o) => { const g = this.plane.physics.forward; o.pos.set(p.x + g.x * (16 - u * 5) + g.z * 11, p.y + 1.5 + u * 2, p.z + g.z * (16 - u * 5) - g.x * 11); o.look.copy(p).y += 1.5; o.fov = 48; } },
      { t: 2.6, k: 1, start: () => { const g = this.plane.physics.forward; this.endAt = new THREE.Vector3(p.x + g.x * 40 + g.z * 14, p.y + 4, p.z + g.z * 40 - g.x * 14); }, cam: (u, o) => { o.pos.copy(this.endAt); o.look.copy(p).y += 1; o.fov = 40; } }] }); }
    if (this.mode !== 'fly') return done();
    // Versteck: abgelegener Landeplatz (am liebsten bei den Villen)
    const pp = h.physics.position, base = [...this.pads].sort((a, b) => b.length() - a.length())[0] || pp.clone(), far = this.pads.find((q) => Math.abs(q.x + 390) < 3 && Math.abs(q.z + 250) < 3) || base, ph = h.physics; let y = 26, stage = 0; const side = 1;
    this.mode = 'foot'; w.object.visible = false; const bag = this.coupBag; ph.velocity.set(0, 0, 0); ph.yawRate = 0;
    const sync = (dt) => { ph.position.set(far.x, far.y + 0.18 + y, far.z); this.#syncHeli(dt); };
    const self = !!P.coup?.flight;   // selbst gelandet -> nur noch aussteigen und jubeln
    if (self) P.banner('DAS VERSTECK', `Geschafft! ${coins} Coins Beute`, 3);
    P.cine.play({ lock: true, puppet: true, end: () => { h.power = 0; w.physics.reset(f.root.position.clone(), f.root.rotation.y); done(); }, shots: [
      ...(self ? [] : [{ t: 3.0, k: 1, start: () => { ph.yaw = 0.6; P.banner('DAS VERSTECK', 'Keiner ist dir gefolgt', 2.6); }, tick: (dt, u) => { h.power = 1; y = 26 * (1 - u) * (1 - u); sync(dt); if (y < 6) { const a = Math.random() * 6.28; P.sparks?.emit(V.set(far.x + Math.sin(a) * 4, far.y + 0.2, far.z + Math.cos(a) * 4), W.set(Math.sin(a), 0, Math.cos(a)), 1, 0.3, '#cdbb98'); } }, cam: (u, o) => { o.pos.set(far.x + 15 - u * 3, far.y + 2.2, far.z + 13); P.cine.clear(o.pos, far); o.look.set(far.x, far.y + 1.6 + y * 0.85, far.z); o.fov = 50; } }]),
      { t: 3.4, k: 1, start: () => { y = 0; f.root.visible = true; stage = 1; }, tick: (dt, u) => { h.power = Math.max(0, 1 - u * 1.1); sync(dt); const g = ph.forward, r = ph.right, q = Math.min(1, u * 2.2), b = 0.9 + q * 0.6, s = (1.7 + q * 2.9) * side; f.root.position.set(far.x + g.x * b + r.x * s, far.y + 0.16, far.z + g.z * b + r.z * s); f.root.rotation.y = q < 1 ? Math.atan2(r.x, r.z) : ph.yaw + 0.5; f.animate(dt, q < 1 ? 2.2 : 0, q < 1 ? null : 'cheer'); if (q >= 1) P.duo?.celebrate(f.root, dt); }, cam: (u, o) => { const q = f.root.position, g = ph.forward, r = ph.right; o.pos.set(q.x + g.x * (4.2 - u) + r.x * 1.2, q.y + 1.5, q.z + g.z * (4.2 - u) + r.z * 1.2); P.cine.clear(o.pos, q); o.look.set(q.x, q.y + 1.15, q.z); o.fov = 46; } },
    ] }); void bag; void stage; void C;
  }
  // Insel: Flugzeug steht, Figur steigt aus und jubelt
  #endPlane(done, coins) {
    const P = this.P, h = this.plane.physics, w = this.walker, f = w.fig, p = h.position, g = h.forward.clone(), r = h.right.clone(), s = p.z > P.city.strip.z ? 1 : -1, side = Math.sign(r.z) === s ? -1 : 1; h.velocity.set(0, 0, 0); h.speed = 0; this.mode = 'foot'; w.object.visible = false;
    P.banner('AUF DER INSEL!', `${coins} Coins und keine Polizei weit und breit`, 3.2);
    P.cine.play({ lock: true, puppet: true, end: () => { w.physics.reset(f.root.position.clone(), f.root.rotation.y); done(); }, shots: [
      { t: 2.6, k: 1, tick: (dt) => { this.plane.power = Math.max(0, this.plane.power - dt * 0.5); this.#syncPlane(dt); }, cam: (u, o) => { o.pos.set(p.x + g.x * (15 - u * 4) + r.x * side * 9, p.y + 2 + u, p.z + g.z * (15 - u * 4) + r.z * side * 9); o.look.set(p.x, p.y + 1.7, p.z); o.fov = 48; } },
      { t: 3.6, k: 1, start: () => { f.root.visible = true; }, tick: (dt, u) => { this.plane.power = Math.max(0, this.plane.power - dt * 0.5); this.#syncPlane(dt); const q = Math.min(1, u * 2), a = 1.7 + q * 2.9; f.root.position.set(p.x + g.x * (3.2 + q * 2.4) + r.x * side * (a - 0.5), p.y, p.z + g.z * (3.2 + q * 2.4) + r.z * side * (a - 0.5)); f.root.rotation.y = q < 1 ? Math.atan2(r.x * side, r.z * side) : h.yaw + side * -0.4; f.animate(dt, q < 1 ? 2.1 : 0, q < 1 ? null : 'cheer'); if (q >= 1) P.duo?.celebrate(f.root, dt); }, cam: (u, o) => { const q = f.root.position; o.pos.set(q.x + g.x * (4.4 - u) + r.x * side * 1.3, q.y + 1.5, q.z + g.z * (4.4 - u) + r.z * side * 1.3); o.look.set(q.x, q.y + 1.2, q.z); o.fov = 46; } },
    ] });
  }
  #syncHeli(dt) {
    const h = this.heli, ph = h.physics, o = h.object, f = ph.forward, fw = ph.velocity.x * f.x + ph.velocity.z * f.z;
    o.position.copy(ph.position); o.rotation.order = 'YXZ'; o.rotation.y = ph.yaw;
    const k = Math.min(1, dt * 3.5); o.rotation.x += (fw * 0.0052 - o.rotation.x) * k; o.rotation.z += (-ph.yawRate * 0.12 * Math.min(1, ph.speed / 20) - o.rotation.z) * k;
    h.model.turn(dt, h.power); h.model.blink.visible = (this.P.time % 1.1) < 0.14;
  }

  // ------------------------------------------------------------ Polizisten zu Fuß
  #recall() { for (const o of this.officers) if (o.state === 'run') o.state = 'back'; }

  officersNear(r) { const p = this.P.player.physics.position; let n = 0; for (const o of this.officers) if (o.state === 'run' && o.pos.distanceTo(p) < r) n++; return n; }

  #officerTick(dt) {
    const P = this.P, C = P.city; if (P.duo && !P.duo.host) return;   // der Host rechnet die Polizei
    const L = P.duo ? P.duo.targets().filter((t) => t.foot) : null, pick = (q) => (L ? P.duo.near(q, L)?.ph.position : null) || P.player.physics.position;
    let pp = P.player.physics.position; const foot = L ? L.length > 0 : this.mode === 'foot', isLow = () => pp.y < groundAt(C, pp.x, pp.z) + 1.5; let low = isLow();
    // Streife hält in der Nähe -> Polizist steigt aus
    if (foot && P.stars > 0 && !P.over && (L || low && !P.coup?.inside)) for (const c of P.cops) {
      if (c.sleep || c.out || Math.abs(c.physics.speed) > 3) continue; if (L) { pp = pick(c.physics.position); if (!isLow()) continue; }
      const d = c.physics.position.distanceTo(pp);
      if (d > 26 || !(c.sees || d < 12)) continue;
      const o = this.officers.find((x) => x.state === 'off'); if (!o) break;
      const r = c.physics.right; let q = null;
      for (const s of [-1.7, 1.7]) { const x = c.physics.position.x + r.x * s, z = c.physics.position.z + r.z * s; if (C.isFree(x, z, 0.4)) { q = [x, z]; break; } }
      if (!q) continue;
      o.pos.set(q[0], groundAt(C, q[0], q[1]), q[1]); o.vel.set(0, 0, 0); o.yaw = c.physics.yaw; o.state = 'run'; o.car = c; c.out = o; o.t = 0; o.fig.root.visible = true; o.pace = 6.7 + Math.random() * 0.7 + P.stars * 0.12;
    }
    for (const o of this.officers) {
      if (o.state === 'off') continue;
      o.t += dt; if (L) { pp = pick(o.pos); low = isLow(); }
      if (o.state === 'down') { o.fig.animate(dt, 0, 'down'); if (o.t > 4.5) o.state = 'back'; continue; }
      if (o.state === 'late' && o.t > 4) o.state = 'back';
      const cp = o.car.physics.position, dp = o.pos.distanceTo(pp);
      if (o.state === 'run' && (!foot || P.stars === 0 || o.car.sleep)) o.state = 'back';
      if (o.state === 'back' && foot && P.stars > 0 && !o.car.sleep && low && dp < 30) o.state = 'run';
      let tx, tz, v = o.pace;
      if (o.state === 'late') { const q = this.vehicle.physics.position; tx = q.x; tz = q.z; if (Math.hypot(tx - o.pos.x, tz - o.pos.z) < 4.5) v = 0; }
      else if (o.state === 'run') { const s = P.anySees || dp < 25 ? pp : P.lastSeen; tx = s.x; tz = s.z; if (dp < 1.0) v = 0; }
      else { tx = cp.x; tz = cp.z; }
      const dx = tx - o.pos.x, dz = tz - o.pos.z, d = Math.hypot(dx, dz) || 1;
      if (o.state === 'back' && (d < 2.4 || o.car.sleep || (dp > 90 && o.t > 4))) { o.state = 'off'; o.fig.root.visible = false; o.car.out = null; continue; }
      // um Ecken: schräg versuchen, wenn geradeaus eine Wand ist
      let a = Math.atan2(dx, dz);
      if (d > 2 && !C.isFree(o.pos.x + Math.sin(a) * 1.8, o.pos.z + Math.cos(a) * 1.8, 0.4)) for (const w of [0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) if (C.isFree(o.pos.x + Math.sin(a + w) * 2, o.pos.z + Math.cos(a + w) * 2, 0.4)) { if (o.turn && Math.sign(w) !== o.turn && Math.abs(w) < 1.5) continue; o.turn = Math.sign(w); a += w; break; }
      const k = 1 - Math.exp(-dt * 8); o.vel.x += (Math.sin(a) * v - o.vel.x) * k; o.vel.z += (Math.cos(a) * v - o.vel.z) * k;
      o.pos.x += o.vel.x * dt; o.pos.z += o.vel.z * dt;
      const h = C.push(o.pos.x, o.pos.z, 0.36); if (h) { o.pos.x += h.nx * h.depth; o.pos.z += h.nz * h.depth; }
      for (const q of this.officers) if (q !== o && q.state !== 'off') { const ex = o.pos.x - q.pos.x, ez = o.pos.z - q.pos.z, e = Math.hypot(ex, ez); if (e < 0.8 && e > 0.01) { o.pos.x += ex / e * (0.8 - e) * 0.5; o.pos.z += ez / e * (0.8 - e) * 0.5; } }
      o.pos.y = groundAt(C, o.pos.x, o.pos.z);
      o.yaw += wrap(a - o.yaw) * k;
      o.fig.root.position.copy(o.pos); o.fig.root.rotation.y = o.yaw; { const q = Math.hypot(o.vel.x, o.vel.z); o.fig.animate(dt, q, o.state === 'late' && q < 1 ? 'lookup' : o.state === 'run' && dp < 1.7 && q < 3 ? 'grab' : null); }
    }
  }

  // ------------------------------------------------------------ Fluchtpunkt (ab 3 Sternen)
  #escapeTick() {
    const P = this.P, plane = this.vehicle.isPlane, h = this.vehicle, on = !P.over && (P.stars >= 3 || P.coup?.phase === 'flucht') && !P.coup?.inside && !this.aloft && h.object.visible && !P.cine.locked;
    if (on && !this.point && P.duo && !P.duo.host) this.point = h.physics.position;
    if (on && !this.point) {
      const pp = P.player.physics.position;
      if (!plane && h.physics.position.distanceTo(pp) > 260 && this.pads.length) { this.#parkHeli(this.#pickPad(180, 650)); P.duo?.helidrop(); }
      this.point = h.physics.position;
      P.banner('FLUCHTPUNKT!', plane ? 'Am Flugplatz wartet ein Flugzeug. Folge dem gelben Pfeil!' : 'Ein Hubschrauber wartet – folge dem gelben Pfeil und flieg weg!', 3);
      P.game.radio?.say('Hier ist dein Pilot: ' + (plane ? 'Das Flugzeug läuft schon warm' : 'Der Hubschrauber steht bereit') + '. Beeil dich!', { key: 'puheli', cooldown: 30 });
    }
    if (!on) this.point = null;
    this.beam.visible = !!this.point;
    if (this.point) { this.beam.position.copy(this.point); this.beam.material.uniforms.uT.value = P.time; }
  }

  // ------------------------------------------------------------ jedes Bild
  // Vollbremsung zum Aussteigen: von 100 km/h in etwa einer Sekunde auf null
  #bailTick(dt) {
    const c = this.bail; if (!c) return; const ph = c.physics;
    if (this.mode !== 'car' || c !== this.car || this.P.over) { this.bail = null; if (this.mode === 'car' && c === this.car) c.controller = this.driver; return; }
    const v = Math.hypot(ph.velocity.x, ph.velocity.z); if (v > 0.01) { const k = Math.max(0, v - 16 * dt) / v; ph.velocity.x *= k; ph.velocity.z *= k; }
    if (v < 4 && Math.abs(ph.speed) < 5) { this.bail = null; this.exitCar(); }
  }
  update(dt) {
    this.#bailTick(dt);
    const puppet = this.P.cine.puppet;
    if (this.mode === 'foot' && !puppet) { if (this.P.life?.ski?.on) this.P.life.ski.tick(dt); else if (this.P.life?.welt?.aktiv?.lenkt) this.P.life.welt.aktiv.an.lenk(dt); else { this.#walk(dt); this.#ausRumpf(this.walker.physics.position); } }
    if (this.mode === 'plane') this.#flyPlane(dt);
    if (this.mode === 'ride' && !puppet) this.rideTick(dt);
    if (this.mode === 'fly') this.#fly(dt);
    else if (puppet) { /* Filmszene bewegt alles */ }
    else if (this.heli.object.visible && this.heli.power > 0) { this.heli.power = Math.max(0, this.heli.power - dt * 0.3); this.#syncHeli(dt); }
    if (this.shut) { this.shut.t -= dt; this.shut.d.set(1.1 * Math.max(0, Math.min(1, this.shut.t / 0.45))); if (this.shut.t <= 0) this.shut = null; }
    this.boats?.update(dt);
    if (!puppet) this.#officerTick(dt);
    this.#fleetTick(dt); this.klau?.update(dt);
    this.#escapeTick();
    this.#sound();
    this.#hud();
  }

  // ------------------------------------------------------------ Kamera (zu Fuß und in der Luft)
  camera(dt) {
    const g = this.P.game, cam = g.camera, low = this.mode === 'ride' && this.ride.kind === 'car' || this.mode === 'spec' && !this.P.duo.air, boat = this.mode === 'boat' || low, fly = this.mode !== 'foot', ph = this.P.player.physics, C = this.P.city, first = this.camFirst;
    this.dragT += dt;
    if (this.dragT > 1.3 && (fly || ph.speed > 0.6)) { const k = 1 - Math.exp(-dt * (fly ? 2.6 : 1.7)); this.camYaw += wrap(ph.yaw - this.camYaw) * (fly || Math.abs(wrap(ph.yaw - this.camYaw)) < 2.6 ? k : 0); this.camPitch += ((fly ? 0.2 : 0.16) - this.camPitch) * k; }
    const luft = this.P.life?.welt?.aktiv?.lenkt, ski = this.P.life?.ski?.on || luft, inside = this.P.indoor, plane = this.airKind === 'plane', tuer = !fly && this.P.tuer?.aktiv ? this.P.tuer : null, ziel = low ? 6.8 : boat ? 11 : plane ? 22 : fly ? 17 : inside ? 3.6 : luft ? this.P.life.welt.aktiv.an.dist || 9 : ski ? 5.4 : 4.4, dist = this.camD = first || fly || !this.camD || Math.abs(this.camD - ziel) > 2 ? ziel : this.camD + (ziel - this.camD) * (1 - Math.exp(-dt * 3)), hy = low ? 1.4 : fly ? 2.6 : 1.55, cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    const look = W.copy(ph.position); look.y += hy;
    this.camLook.lerp(look, first ? 1 : 1 - Math.exp(-dt * (fly ? 9 : 14)));
    const dx = -Math.sin(this.camYaw) * cp, dz = -Math.cos(this.camYaw) * cp;
    // nicht durch Wände schauen: Abstand verkürzen
    const wandA = (x, y, z) => (C.wand ? C.wand(x, y, z, roofAt(C, x, z)) : roofAt(C, x, z) > y - 0.3 && !(y < 5 && C.isFree(x, z, 0.2))), wandI = (x, y, z) => (tuer ? tuer.waende : this.solids).some((b) => !b.low && !b.off && x > b.x0 - 0.15 && x < b.x1 + 0.15 && z > b.z0 - 0.15 && z < b.z1 + 0.15);
    let r = dist; const hp = this.heli.physics.position, hf = this.heli.physics.forward, blocked = (x, y, z) => ski ? false : (!fly && this.plane && y < this.plane.physics.position.y + 3 && y > this.plane.physics.position.y - 1 && ((q) => q && q.a > -5.2 && q.a < 6.2 && Math.abs(q.b) < 1.1)(this.#rumpf(x, z))) || (!fly && this.heli.object.visible && y < hp.y + 3.4 && y > hp.y - 1 && Math.min(Math.hypot(x - hp.x - hf.x, z - hp.z - hf.z), Math.hypot(x - hp.x + hf.x * 2, z - hp.z + hf.z * 2)) < 1.6) || (tuer ? tuer.sperrt(ph.position, x, y, z, wandA, wandI) : inside ? wandI(x, y, z) : wandA(x, y, z) || (y > 30 && !!this.P.life?.aufzug?.innen(x, y, z)));
    for (let q = 0.6; q <= dist; q += fly ? 1.5 : 0.35) if (blocked(this.camLook.x + dx * q, this.camLook.y + sp * q, this.camLook.z + dz * q)) { r = Math.max(fly ? 5 : 0.9, q - (fly ? 1.5 : 0.4)); break; }
    this.camR = first ? r : this.camR + (r - this.camR) * (r < this.camR ? 1 : 1 - Math.exp(-dt * 4));
    this.camPos.set(this.camLook.x + dx * this.camR, this.camLook.y + sp * this.camR + (fly ? 0 : 0.25), this.camLook.z + dz * this.camR);
    this.camFirst = false;
    cam.position.copy(this.camPos); cam.lookAt(this.camLook.x, this.camLook.y + (fly ? 0 : 0.2), this.camLook.z); if (plane) cam.rotateZ(-(this.plane.bank || 0) * 0.3);   // Horizont neigt sich mit
    const fov = ski ? 62 + Math.min(22, ph.speed * 0.75) : fly ? 62 + Math.min(14, ph.speed * 0.24) + (this.P.player.ersActive ? 11 : 0) : this.walker.ersActive ? 75 : 62;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
  }

  #drag() {
    const el = this.P.game.renderer.domElement; let id = null, x = 0, y = 0;
    const s = this.dragOff = new AbortController(), o = { signal: s.signal };
    el.addEventListener('pointerdown', (e) => { if (this.mode !== 'car' && id == null) { id = e.pointerId; x = e.clientX; y = e.clientY; } }, o);
    addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const k = e.pointerType === 'touch' ? 0.007 : 0.005; this.camYaw -= (e.clientX - x) * k; this.camPitch = Math.max(-0.35, Math.min(1.1, this.camPitch + (e.clientY - y) * k * 0.7)); x = e.clientX; y = e.clientY; this.dragT = 0; }, o);
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (e.pointerId === id) id = null; }, o);
  }

  // ------------------------------------------------------------ Ton: Rotor (eigener und Polizei)
  #sound() {
    const a = this.P.game.audio, c = a.ctx; if (!c) return;
    if (!this.snd) {
      const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const n = c.createBufferSource(), f = c.createBiquadFilter(), am = c.createGain(), lfo = c.createOscillator(), ld = c.createGain(), out = c.createGain();
      n.buffer = b; n.loop = true; f.type = 'lowpass'; f.frequency.value = 420; am.gain.value = 0.5; lfo.type = 'sawtooth'; lfo.frequency.value = 11; ld.gain.value = 0.5; out.gain.value = 0;
      n.connect(f).connect(am).connect(out).connect(a.sfxBus); lfo.connect(ld).connect(am.gain); n.start(); lfo.start();
      this.snd = { n, lfo, out };
    }
    const pp = this.P.player.physics.position, own = this.heli.power * (this.mode === 'fly' ? 1 : Math.max(0, 1 - this.heli.physics.position.distanceTo(pp) / 120));
    let pol = 0; for (const h of this.P.helis) if (h.group.visible) pol = Math.max(pol, 0.55 * Math.max(0, 1 - h.pos.distanceTo(pp) / 220));
    const t = c.currentTime; this.snd.out.gain.setTargetAtTime(this.P.over ? 0 : Math.max(own * 0.5, pol * 0.5, this.mode === 'plane' ? 0.4 : 0), t, 0.12); this.snd.lfo.frequency.setTargetAtTime(4 + (this.mode === 'plane' ? 5 : own > pol ? this.heli.power : 1) * 9, t, 0.2);
  }

  // ------------------------------------------------------------ Anzeige
  get touch() { return this.P.game.settings.touchMode; }
  #ui() {
    this.help = document.createElement('div'); this.help.className = 'pu-help hidden'; this.P.el.appendChild(this.help);
    const b = document.createElement('button'); b.className = 'pu-use hidden'; b.innerHTML = '<kbd>F</kbd><span></span>'; b.type = 'button';
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const P = this.P; if (!P.over && !P.game.paused) this.interact(); });
    const T = this.P.game.touch; if (T) { this.hand = T.root.querySelector('.t-hand'); T.onHand = () => { const P = this.P; if (!P.over && !P.game.paused && !this.gone) this.interact(); }; }
    this.P.el.appendChild(b); this.use = b; this.useT = b.querySelector('span');
  }
  labels() { this.#labels(); }
  #hud() {
    const t = this.P.over ? null : this.target(), txt = t ? t.text : (this.touch && this.mode === 'car' && !this.P.over && !this.P.street ? 'Aussteigen' : '');   // am Handy bleibt der Knopf auch beim Fahren da (Vollbremsung und raus)
    if (txt !== this.useTxt) { this.useTxt = txt; this.useT.textContent = txt; this.use.classList.toggle('hidden', !txt); if (this.hand) { this.hand.querySelector('em').textContent = txt; this.hand.classList.toggle('ready', !!txt); } }
    this.use.classList.toggle('dim', this.mode === 'car');
  }
  // Handy-Knöpfe heißen je nach Fortbewegung anders
  #labels() {
    const T = document.querySelector('#touch'), m = this.mode; if (!T) return;
    const L = { car: ['Gas', 'Bremse', this.gone ? 'DRS' : 'Drift', 'ERS'], foot: ['Vor', 'Zurück', 'Ducken', ''], plane: ['Hoch', 'Runter', '', 'Boost'], fly: ['Hoch', 'Runter', '', 'Boost'], boat: ['Gas', 'Zurück', '', 'Turbo'] }[m] || ['', '', '', ''];
    T.querySelector('.t-gas span').textContent = L[0]; T.querySelector('.t-gasb span').textContent = m === 'boat' ? 'Turbo' : 'Boost'; this.P.game.touch?.freeStick?.(); if (m === 'foot' || m === 'plane') this.P.game.touch?.freePedals?.(); T.querySelector('.t-brake span').textContent = L[1];
    const bike = m === 'car' && this.P.player?.streetKind === 'bike'; T.querySelector('.t-jump').textContent = bike ? 'Wheelie' : 'Sprung'; document.body.classList.toggle('pu-bike', bike);
    const d = T.querySelector('.t-drs'), e = T.querySelector('.t-ers'); d.textContent = L[2]; e.textContent = L[3]; d.style.visibility = L[2] ? '' : 'hidden';
    // Tastenhilfe bleibt zu Fuß und in der Luft immer stehen
    const K = this.P.game.settings?.touchMode ? null : { foot: [['E', 'sprinten'], ['Shift', 'ducken'], ['Leertaste', 'springen']], fly: [['W/S', 'vor/zurück'], ['A/D', 'lenken'], ['Leertaste', 'hoch'], ['Shift', 'runter'], ['E', 'Boost']], plane: [['S', 'hoch'], ['W', 'runter'], ['A/D', 'lenken'], ['Shift', 'Boost']], car: bike ? [['Leertaste', 'Wheelie'], ['Sprung + S', 'Backflip'], ['Sprung + A/D', '360']] : this.P.street ? [['E', 'Drift'], ['Shift', 'Nitro']] : null }[m];
    if (this.help) { this.help.innerHTML = (K || []).map(([a, b]) => `<span><kbd>${a}</kbd><em>${b}</em></span>`).join(''); this.help.classList.toggle('hidden', !K); }
    document.body.classList.toggle('pu-ride', m === 'ride'); document.body.classList.toggle('pu-foot', m === 'foot'); document.body.classList.toggle('pu-car', m === 'car' && !this.gone); document.body.classList.toggle('pu-fly', m === 'fly' || m === 'plane'); document.body.classList.toggle('pu-plane', m === 'plane');
    const n = this.P.ui?.nitroBox?.querySelector('span'); if (n) n.textContent = m === 'foot' ? 'AUSDAUER' : m === 'boat' ? 'TURBO' : m === 'fly' || m === 'plane' ? 'BOOST' : 'NITRO';
  }

  // einmal alles zeigen, damit die Grafikkarte die Programme vorher übersetzt
  showAll(on) {
    for (const o of this.officers) o.fig.root.visible = on || o.state !== 'off';
    this.walker.fig.root.visible = on || this.mode === 'foot' || this.mode === 'boat' && !this.boats.active?.jet; this.beam.visible = on || !!this.point;
    for (const c of this.fleet) c.object.visible = on || !c.sleep;
    this.boats?.showAll(on);
  }

  draw(x, H, k) {
    const mark = (p, col, txt) => { const px = (p.x + H) * k, pz = (p.z + H) * k; x.save(); x.translate(px, pz); x.rotate(-(Math.PI + this.P.mapYaw)); x.fillStyle = '#10131c'; x.beginPath(); x.arc(0, 0, 5.4, 0, 7); x.fill(); x.fillStyle = col; x.beginPath(); x.arc(0, 0, 4.6, 0, 7); x.fill(); x.fillStyle = '#10131c'; x.font = '900 7px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 0, 0.4); x.restore(); };
    x.fillStyle = '#9fe870'; for (const c of this.fleet) if (c !== this.car || this.mode !== 'car') { const p = c.physics.position; x.beginPath(); x.arc((p.x + H) * k, (p.z + H) * k, 2, 0, 7); x.fill(); }
    if (this.mode !== 'car') { const p = this.car.physics.position; x.fillStyle = '#fff'; x.beginPath(); x.arc((p.x + H) * k, (p.z + H) * k, 3, 0, 7); x.fill(); }
    if (this.plane && this.mode !== 'plane') mark(this.plane.physics.position, '#7fd8ff', 'F');
    if (this.mode !== 'fly' && this.heli.object.visible) mark(this.heli.physics.position, '#ffd23a', 'H');
    this.boats?.draw(x, H, k);
    x.fillStyle = '#ff5b7a'; for (const o of this.officers) if (o.state === 'run') { x.beginPath(); x.arc((o.pos.x + H) * k, (o.pos.z + H) * k, 1.8, 0, 7); x.fill(); }
  }

  dispose() {
    this.gone = true; this.klau?.dispose(); if (this.P.game.touch) this.P.game.touch.onHand = null; this.mode = 'car'; this.#labels(); document.body.classList.remove('pu-ride', 'pu-car', 'pu-foot', 'pu-fly', 'pu-plane', 'pu-bike');
    this.dragOff.abort(); this.renn?.dispose(); this.flugFX?.dispose();
    if (this.snd) { try { this.snd.n.stop(); this.snd.lfo.stop(); this.snd.out.disconnect(); } catch {} }
  }
}
