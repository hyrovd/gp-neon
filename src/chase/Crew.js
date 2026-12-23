import * as THREE from 'three';
import { buildFigure, buildHelicopter } from './Figure.js?v=20261223225557';
import { makeStreetCar } from './StreetCar.js?v=20261223225557';
import { Car } from '../car/Car.js?v=20261223225557';
import { Boats } from './Boats.js?v=20261223225557';
import { makeBike } from './Bike.js?v=20261223225557';
import { N, roadLine, PITCH, ROAD } from './City.js?v=20261223225557';

// Aussteigen, laufen, umsteigen, fliegen.
// Der Spieler "ist" immer genau EIN Ding: Auto, Figur oder Hubschrauber. Alle haben .physics (position, velocity, yaw, …),
// deshalb funktionieren Polizei, Karte und Verkehr mit jedem davon.

const V = new THREE.Vector3(), W = new THREE.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const roofAt = (city, x, z) => (city.roofAt ? city.roofAt(x, z) : city.isFree(x, z, 0) ? 0 : 30);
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
  ['gt', 'Sportwagen', { v: 0.84, a: 0.93, g: 1.03 }, ['#ffb400', '#1fd07a', '#2a6bff']],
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
    const fig = buildFigure({ shirt: c.primary || '#c22a4a', trim: c.accent || '#ffffff', kind: 'driver' });
    this.walker = { isWalker: true, physics: new Body(), object: fig.root, fig, controls: { throttle: 0, brake: 0, steer: 0 }, ers: 1, ersActive: false, syncVisual() {}, lod() {}, update() {}, isPlayer: true };
    fig.root.visible = false; this.group.add(fig.root);

    // Hubschrauber zum Fliegen
    const hm = buildHelicopter({ body: '#e8a512', stripe: '#15171c', text: 'APEX AIR' });
    this.heli = { isHeli: true, physics: new Body(), object: hm.group, model: hm, controls: { throttle: 0, brake: 0, steer: 0 }, ers: 1, ersActive: false, power: 0, syncVisual() {}, lod() {}, update() {}, isPlayer: true };
    this.group.add(hm.group);
    this.pads = this.#findPads();
    this.#padMesh();
    const st = this.pads.length ? this.#pickPad(200, 900) : null;
    if (st) this.#parkHeli(st); else hm.group.visible = false;

    this.Body = Body; this.boats = P.city.docks?.length ? new Boats(this) : null;
    // geparkte Autos zum Umsteigen
    this.fleet = [];
    const low = g.settings.data.graphics.quality === 'low';
    for (let k = 0; k < (low ? 4 : 7); k++) {
      const [kind, name, s, cols] = KINDS[[2, 0, 3, 1, 2, 0, 3][k]];
      const car = new Car({ teamId: 'police', name, track: g.track, controller: idle, livery: { primary: '#888', secondary: '#444', accent: '#222' }, model: { number: 1, text: '' } });
      if (kind === 'bike') makeBike(car, { primary: cols[k % cols.length] }); else makeStreetCar(car, kind, { primary: cols[k % cols.length], glow: '#27e7ff' });
      const q = car.physics.stats; q.maxSpeed *= s.v; q.acceleration *= s.a; q.grip *= s.g;
      Object.assign(car, { frozen: false, sleep: true, curb: true, niceName: name, nitroMode: true, ers: 1 });
      car.physics.handbrakeOK = true; car.physics.driftMin = 12; car.proj = g.track.project();
      car.object.visible = false; g.scene.add(car.object);
      this.fleet.push(car);
      this.#parkCar(car, 40 + k * 45, 160 + k * 60);
    }

    // Polizisten zu Fuß
    this.officers = Array.from({ length: low ? 4 : 7 }, () => {
      const f = buildFigure({ kind: 'police', shirt: '#1c3a86', pants: '#10182c' }); f.root.visible = false; this.group.add(f.root);
      return { fig: f, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, state: 'off', car: null, t: 0, stuck: 0 };
    });

    this.#ui();
    this.#drag();
    if (!g.crewKey) { g.crewKey = true; g.input.onPress('enter', () => { const p = g.pursuit; if (p && !g.paused && !g.inMenu && !p.over && !p.choosing) p.crew?.interact(); }); }
  }

  get flying() { return this.mode === 'fly' && this.air > 2; }
  get air() { const p = this.heli.physics.position; return p.y - roofAt(this.P.city, p.x, p.z); }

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
    for (const c of this.fleet) {
      if (c === this.car && this.mode === 'car') continue;
      const d = c.physics.position.distanceTo(pp);
      if (d > 420 && c !== this.car) { this.#parkCar(c, 130, 330); continue; }
      const near = d < 75, vis = d < 190;
      if (c.object.visible !== vis) c.object.visible = vis;
      if (near === c.sleep) { c.sleep = !near; g.cars = near ? [...g.cars, c] : g.cars.filter((x) => x !== c); }
    }
  }

  // ------------------------------------------------------------ Aus- und Einsteigen
  target() {   // was könnte man gerade tun? -> { text, go }
    const P = this.P;
    if (this.mode === 'car') return Math.abs(this.car.physics.speed) < 5 ? { text: 'Aussteigen', go: () => this.exitCar() } : null;
    if (this.mode === 'fly') return this.air < 0.7 && Math.hypot(this.heli.physics.velocity.x, this.heli.physics.velocity.z) < 4 ? { text: 'Aussteigen', go: () => this.exitHeli() } : null;
    if (this.mode === 'boat') return Math.abs(this.boats.active.physics.speed) < 4 && this.boats.land(this.boats.active.physics.position) ? { text: 'An Land gehen', go: () => this.exitBoat() } : null;
    const p = this.walker.physics.position, ex = P.coup?.action?.(p);
    if (ex) return ex;
    const hp = this.heli.physics.position;
    if (this.heli.object.visible && Math.hypot(hp.x - p.x, hp.z - p.z) < 4.2 && Math.abs(hp.y - p.y) < 2) return { text: 'In den Hubschrauber', go: () => this.enterHeli() };
    let best = null, bd = 3.6;
    for (const c of [this.car, ...this.fleet]) { const q = c.physics.position, d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd && Math.abs(q.y - p.y) < 2) { bd = d; best = c; } }
    const bt = !best && this.boats?.nearest(p, 8); if (bt) return { text: 'Ins Boot', go: () => this.enterBoat(bt) };
    return best ? { text: best === this.car ? 'Einsteigen' : `${best.niceName || 'Auto'} nehmen`, go: () => this.enterCar(best) } : null;
  }

  interact() {
    const t = this.target();
    if (t) { this.P.game.audio.click(); t.go(); }
    else if (this.mode === 'car') this.P.banner('ZU SCHNELL', 'Erst anhalten, dann aussteigen', 1.2);
    else if (this.mode === 'boat') this.P.banner('ZU WEIT WEG', 'Fahr langsam ans Ufer', 1.4);
    else if (this.mode === 'fly') this.P.banner('ERST LANDEN', 'Mit E nach unten – auf dem Boden oder auf einem flachen Dach', 1.6);
  }

  #become(actor) { const P = this.P; P.player = P.game.player = actor; P.game.chase.first = true; this.camFirst = true; this.#labels(); }

  #placeWalker(from, yaw, side) {
    const C = this.P.city, r = V.set(-Math.cos(yaw), 0, Math.sin(yaw)).clone(), f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    let q = null;
    for (const [a, b] of [[-side, 0.3], [side, 0.3], [0, -3.4], [0, 3.6], [-side, -2.5], [side, -2.5]]) { const x = from.x + r.x * a + f.x * b, z = from.z + r.z * a + f.z * b; if (C.isFree(x, z, 0.5)) { q = [x, z]; break; } }
    q ||= [from.x, from.z];
    const y = Math.max(groundAt(C, q[0], q[1]), from.y > 2 ? roofAt(C, q[0], q[1]) : 0);
    this.walker.physics.reset(V.set(q[0], y, q[1]), yaw); this.walker.fig.root.visible = true; this.camYaw = yaw; this.down = 0;
  }

  exitCar() {
    const c = this.car, ph = c.physics;
    c.controller = idle; c.isPlayer = false; c.ersActive = false; if (c.flames) c.flames.visible = false;
    ph.boostFactor = ph.accelBoost = 1;
    this.#placeWalker(ph.position, ph.yaw, 1.75);
    this.mode = 'foot'; this.#become(this.walker);
    if (!this.told) { this.told = true; this.P.banner('ZU FUSS', this.touch ? 'Lauf zu einem Auto oder zum Hubschrauber (H auf der Karte)' : 'WASD laufen · Shift rennen · Maus ziehen = umschauen · F einsteigen', 3.4); }
  }

  enterCar(c) {
    const P = this.P, g = P.game, swap = c !== this.car, old = this.car;
    if (swap && !this.fleet.includes(old)) { old.curb = false; old.niceName ||= 'Dein Auto'; }
    this.car = c; c.controller = this.driver; c.isPlayer = true; c.sleep = false; c.object.visible = true; c.curb = false;
    if (!g.cars.includes(c)) g.cars = [...g.cars, c];
    if (swap && !this.fleet.includes(old)) this.fleet.push(old);
    this.walker.fig.root.visible = false; this.mode = 'car'; this.#become(c);
    if (g.reflect) g.reflect.attach(c);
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
    this.#recall();
    this.P.banner('ABHEBEN!', this.touch ? 'Hoch halten zum Steigen' : 'Leertaste/Shift hoch · E runter · W/S vor und zurück · A/D drehen', 3.6);
  }
  enterBoat(b) {
    this.walker.fig.root.visible = false; this.boats.active = b; this.mode = 'boat'; this.camYaw = b.physics.yaw; this.#become(b); this.#recall();
    this.P.banner('LEINEN LOS!', this.touch ? 'Ab 2 Sternen kommen Polizeiboote' : 'WASD fahren · Shift Turbo · ab 2 Sternen kommen Polizeiboote', 3);
  }
  exitBoat() {
    const b = this.boats.active, q = this.boats.land(b.physics.position); b.physics.speed = 0; b.physics.velocity.set(0, 0, 0); this.boats.active = null;
    this.walker.physics.reset(V.set(q[0], groundAt(this.P.city, q[0], q[1]), q[1]), b.physics.yaw); this.walker.fig.root.visible = true; this.down = 0; this.lastX = q[0]; this.lastZ = q[1];
    this.mode = 'foot'; this.#become(this.walker);
  }
  exitHeli() {
    const h = this.heli.physics; h.velocity.set(0, 0, 0);
    this.#placeWalker(h.position, h.yaw, 2.3);
    this.mode = 'foot'; this.#become(this.walker);
  }

  // ------------------------------------------------------------ Laufen
  #move(ph, dt, r, iters = 2) {   // Kreis gegen Häuser und Innenwände
    const C = this.P.city, p = ph.position;
    if (p.y > groundAt(C, p.x, p.z) + 1.5) {   // auf einem Dach: nicht herunterfallen
      const y = roofAt(C, p.x, p.z);
      if (y < p.y - 1) { p.x = this.lastX; p.z = this.lastZ; } else p.y = y;
    } else {
      for (let k = 0; k < iters; k++) { const h = this.P.coup?.inside ? null : C.push(p.x, p.z, r); if (h) { p.x += h.nx * h.depth; p.z += h.nz * h.depth; } }
      for (const b of this.solids) {
        if (b.off || p.x < b.x0 - r || p.x > b.x1 + r || p.z < b.z0 - r || p.z > b.z1 + r) continue;
        const qx = Math.max(b.x0, Math.min(p.x, b.x1)), qz = Math.max(b.z0, Math.min(p.z, b.z1)), dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
        if (d > r) continue;
        if (d > 1e-4) { p.x += dx / d * (r - d); p.z += dz / d * (r - d); }
        else { const o = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = Math.min(...o), i = o.indexOf(m); if (i < 2) p.x += (i ? 1 : -1) * (m + r); else p.z += (i === 3 ? 1 : -1) * (m + r); }
      }
      p.y = groundAt(C, p.x, p.z) + (this.P.coup?.inside ? 0.12 : 0);
    }
    this.lastX = p.x; this.lastZ = p.z;
  }

  #cars(ph, r, fn) {   // Kreis gegen Autos (Rechteck 2,1 x 4,7 m)
    const p = ph.position, P = this.P, test = (x, z, yaw, vx, vz) => {
      const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz > 16) return;
      const s = Math.sin(yaw), c = Math.cos(yaw), a = dx * s + dz * c, b = dx * c - dz * s, ha = 2.35 + r, hb = 1.02 + r;
      if (Math.abs(a) > ha || Math.abs(b) > hb) return;
      const ea = ha - Math.abs(a), eb = hb - Math.abs(b); let nx, nz;
      if (eb < ea) { const q = Math.sign(b) || 1; nx = c * q; nz = -s * q; p.x += nx * eb; p.z += nz * eb; } else { const q = Math.sign(a) || 1; nx = s * q; nz = c * q; p.x += nx * ea; p.z += nz * ea; }
      fn?.(vx * nx + vz * nz, vx, vz);
    };
    if (p.y > groundAt(P.city, p.x, p.z) + 1.5) return;
    for (const c of P.game.cars) test(c.physics.position.x, c.physics.position.z, c.physics.yaw, c.physics.velocity.x, c.physics.velocity.z);
    for (const c of P.traffic.cars) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), kn = c.knock; test(c.pos.x, c.pos.z, c.yaw, kn ? kn.vx : s * c.v, kn ? kn.vz : k * c.v); }
  }

  keys() {
    const i = this.P.game.input, k = (c) => i.keys.has(c), v = (a) => i.virtual.has(a), an = i.analogSteer || 0, b = i.bindings;
    const back = (b.brake || []).some((c) => c !== 'Space' && k(c)) || v('brake');
    return { fwd: (i.isDown('throttle') ? 1 : 0) - (back ? 1 : 0), side: Math.max(-1, Math.min(1, (i.isDown('right') ? 1 : 0) - (i.isDown('left') ? 1 : 0) + an)), boost: i.isDown('boost'), up: k('Space') || i.isDown('boost'), dn: i.isDown('drs') };
  }

  #walk(dt) {
    const w = this.walker, ph = w.physics, frozen = this.P.over || this.busy, K = frozen ? { fwd: 0, side: 0 } : this.keys();
    let mx = Math.sin(this.camYaw) * K.fwd - Math.cos(this.camYaw) * K.side, mz = Math.cos(this.camYaw) * K.fwd + Math.sin(this.camYaw) * K.side;
    const l = Math.hypot(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    const go = l > 0.1 && !(this.down > 0), sprint = go && K.boost && this.stamina > 0.02 && !this.tired;
    this.stamina = Math.max(0, Math.min(1, this.stamina + dt * (sprint ? -0.13 : go ? 0.1 : 0.22)));
    if (this.stamina < 0.03) this.tired = true; else if (this.stamina > 0.3) this.tired = false;
    const top = (sprint ? 7.8 : 4.6) * (1 - this.load * 0.075);
    this.down = Math.max(0, (this.down || 0) - dt);
    const k = 1 - Math.exp(-dt * (this.down > 0 ? 2.5 : 11));
    ph.velocity.x += ((go ? mx * top : 0) - ph.velocity.x) * k; ph.velocity.z += ((go ? mz * top : 0) - ph.velocity.z) * k;
    ph.position.x += ph.velocity.x * dt; ph.position.z += ph.velocity.z * dt;
    if (go) ph.yaw += wrap(Math.atan2(mx, mz) - ph.yaw) * (1 - Math.exp(-dt * 12));
    this.#move(ph, dt, 0.38);
    if (this.heli.object.visible) {   // Rumpf ist fest (nicht hindurchlaufen)
      const h = this.heli.physics, f = h.forward;
      if (Math.abs(h.position.y - ph.position.y) < 2.5) for (const [o, r] of [[1.1, 1.6], [-0.7, 1.5], [-3, 0.8]]) { const dx = ph.position.x - h.position.x - f.x * o, dz = ph.position.z - h.position.z - f.z * o, d = Math.hypot(dx, dz) || 1e-3; if (d < r) { ph.position.x += dx / d * (r - d); ph.position.z += dz / d * (r - d); } }
    }
    this.#cars(ph, 0.34, (into, vx, vz) => { if (into > 5 && !(this.down > 0)) { this.down = 1.3; ph.velocity.set(vx * 0.55, 0, vz * 0.55); this.P.game.audio.crash(0.35); this.P.banner('UMGERANNT!', 'Steh auf und weiter!', 1.1); } });
    ph.speed = Math.hypot(ph.velocity.x, ph.velocity.z);
    w.ers = this.stamina; w.ersActive = sprint;
    w.object.position.copy(ph.position); w.object.rotation.y = ph.yaw;
    w.fig.animate(dt, this.down > 0 ? 0 : ph.speed, this.down > 0.35 ? 'down' : this.P.caught ? 'cuff' : this.busy ? 'work' : null);
  }

  // ------------------------------------------------------------ Fliegen
  #fly(dt) {
    const h = this.heli, ph = h.physics, p = ph.position, C = this.P.city, K = this.P.over ? { fwd: 0, side: 0 } : this.keys();
    h.power = Math.min(1, h.power + dt * 0.55);
    const lift = Math.max(0, (h.power - 0.45) / 0.55), air = this.air > 0.35;
    ph.yawRate += ((air ? -K.side * 1.35 : 0) - ph.yawRate) * Math.min(1, dt * 4); ph.yaw += ph.yawRate * dt;
    const want = air ? K.fwd * (K.fwd > 0 ? 58 : 20) : 0, f = ph.forward, acc = 1 - Math.exp(-dt * (K.fwd ? 0.75 : 0.9));
    ph.velocity.x += (f.x * want - ph.velocity.x) * acc; ph.velocity.z += (f.z * want - ph.velocity.z) * acc;
    const vy = K.up ? 13 : K.dn ? -11 : 0; ph.velocity.y += (vy * lift - ph.velocity.y) * Math.min(1, dt * 2.6);
    // waagrecht: jede Achse einzeln gegen Hauswände (Rotor braucht Platz)
    let hit = 0;
    for (const ax of ['x', 'z']) {
      const d = ph.velocity[ax] * dt, s = Math.sign(d) * 4.2, nx = p.x + (ax === 'x' ? d + s : 0), nz = p.z + (ax === 'z' ? d + s : 0), top = roofAt(C, nx, nz);
      if (top > p.y + 0.6) { hit = Math.max(hit, Math.abs(ph.velocity[ax])); ph.velocity[ax] *= -0.25; } else p[ax] += d;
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
    const P = this.P, C = P.city, pp = P.player.physics.position, foot = this.mode === 'foot', low = pp.y < groundAt(C, pp.x, pp.z) + 1.5;
    // Streife hält in der Nähe -> Polizist steigt aus
    if (foot && P.stars > 0 && !P.over && low) for (const c of P.cops) {
      if (c.sleep || c.out || Math.abs(c.physics.speed) > 3) continue;
      const d = c.physics.position.distanceTo(pp);
      if (d > 26 || !(c.sees || d < 12)) continue;
      const o = this.officers.find((x) => x.state === 'off'); if (!o) break;
      const r = c.physics.right; let q = null;
      for (const s of [-1.7, 1.7]) { const x = c.physics.position.x + r.x * s, z = c.physics.position.z + r.z * s; if (C.isFree(x, z, 0.4)) { q = [x, z]; break; } }
      if (!q) continue;
      o.pos.set(q[0], groundAt(C, q[0], q[1]), q[1]); o.vel.set(0, 0, 0); o.yaw = c.physics.yaw; o.state = 'run'; o.car = c; c.out = o; o.t = 0; o.fig.root.visible = true; o.pace = 5.7 + Math.random() * 0.7 + P.stars * 0.12;
    }
    for (const o of this.officers) {
      if (o.state === 'off') continue;
      o.t += dt;
      const cp = o.car.physics.position, dp = o.pos.distanceTo(pp);
      if (o.state === 'run' && (!foot || P.stars === 0 || o.car.sleep)) o.state = 'back';
      if (o.state === 'back' && foot && P.stars > 0 && !o.car.sleep && low && dp < 30) o.state = 'run';
      let tx, tz, v = o.pace;
      if (o.state === 'run') { const s = P.anySees || dp < 25 ? pp : P.lastSeen; tx = s.x; tz = s.z; if (dp < 1.0) v = 0; }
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
      o.fig.root.position.copy(o.pos); o.fig.root.rotation.y = o.yaw; o.fig.animate(dt, Math.hypot(o.vel.x, o.vel.z));
    }
  }

  // ------------------------------------------------------------ Fluchtpunkt (ab 3 Sternen)
  #escapeTick() {
    const P = this.P, h = this.heli, on = (P.stars >= 3 || P.coup?.phase === 'flucht') && this.mode !== 'fly' && h.object.visible;
    if (on && !this.point) {
      const pp = P.player.physics.position;
      if (h.physics.position.distanceTo(pp) > 260 && this.pads.length) this.#parkHeli(this.#pickPad(180, 650));
      this.point = h.physics.position;
      P.banner('FLUCHTPUNKT!', 'Ein Hubschrauber wartet – folge dem gelben Pfeil und flieg weg!', 3);
      P.game.radio?.say('Hier ist dein Pilot: Der Hubschrauber steht bereit. Beeil dich!', { key: 'puheli', cooldown: 30 });
    }
    if (!on) this.point = null;
    this.beam.visible = !!this.point;
    if (this.point) { this.beam.position.copy(this.point); this.beam.material.uniforms.uT.value = P.time; }
  }

  // ------------------------------------------------------------ jedes Bild
  update(dt) {
    if (this.mode === 'foot') this.#walk(dt);
    if (this.mode === 'fly') this.#fly(dt);
    else if (this.heli.object.visible && this.heli.power > 0) { this.heli.power = Math.max(0, this.heli.power - dt * 0.3); this.#syncHeli(dt); }
    this.boats?.update(dt);
    this.#officerTick(dt);
    this.#fleetTick(dt);
    this.#escapeTick();
    this.#sound();
    this.#hud();
  }

  // ------------------------------------------------------------ Kamera (zu Fuß und in der Luft)
  camera(dt) {
    const g = this.P.game, cam = g.camera, boat = this.mode === 'boat', fly = this.mode !== 'foot', ph = this.P.player.physics, C = this.P.city, first = this.camFirst;
    this.dragT += dt;
    if (this.dragT > 1.3 && (fly || ph.speed > 0.6)) { const k = 1 - Math.exp(-dt * (fly ? 2.6 : 1.7)); this.camYaw += wrap(ph.yaw - this.camYaw) * (fly || Math.abs(wrap(ph.yaw - this.camYaw)) < 2.6 ? k : 0); this.camPitch += ((fly ? 0.2 : 0.16) - this.camPitch) * k; }
    const inside = this.P.coup?.inside, dist = boat ? 11 : fly ? 17 : inside ? 3.6 : 4.4, hy = fly ? 2.6 : 1.55, cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    const look = W.copy(ph.position); look.y += hy;
    this.camLook.lerp(look, first ? 1 : 1 - Math.exp(-dt * (fly ? 9 : 14)));
    const dx = -Math.sin(this.camYaw) * cp, dz = -Math.cos(this.camYaw) * cp;
    // nicht durch Wände schauen: Abstand verkürzen
    let r = dist; const hp = this.heli.physics.position, hf = this.heli.physics.forward, blocked = (x, y, z) => (!fly && this.heli.object.visible && y < hp.y + 3.4 && y > hp.y - 1 && Math.min(Math.hypot(x - hp.x - hf.x, z - hp.z - hf.z), Math.hypot(x - hp.x + hf.x * 2, z - hp.z + hf.z * 2)) < 1.6) || (inside ? this.solids.some((b) => !b.low && x > b.x0 - 0.15 && x < b.x1 + 0.15 && z > b.z0 - 0.15 && z < b.z1 + 0.15) : roofAt(C, x, z) > y - 0.3 && !(y < 5 && C.isFree(x, z, 0.2)));
    for (let q = 0.6; q <= dist; q += fly ? 1.5 : 0.35) if (blocked(this.camLook.x + dx * q, this.camLook.y + sp * q, this.camLook.z + dz * q)) { r = Math.max(fly ? 5 : 0.9, q - (fly ? 1.5 : 0.4)); break; }
    this.camR = first ? r : this.camR + (r - this.camR) * (r < this.camR ? 1 : 1 - Math.exp(-dt * 4));
    this.camPos.set(this.camLook.x + dx * this.camR, this.camLook.y + sp * this.camR + (fly ? 0 : 0.25), this.camLook.z + dz * this.camR);
    this.camFirst = false;
    cam.position.copy(this.camPos); cam.lookAt(this.camLook.x, this.camLook.y + (fly ? 0 : 0.2), this.camLook.z);
    const fov = fly ? 62 + Math.min(14, ph.speed * 0.24) : this.walker.ersActive ? 68 : 62;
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
    const t = c.currentTime; this.snd.out.gain.setTargetAtTime(this.P.over ? 0 : Math.max(own * 0.5, pol * 0.5), t, 0.12); this.snd.lfo.frequency.setTargetAtTime(4 + (own > pol ? this.heli.power : 1) * 9, t, 0.2);
  }

  // ------------------------------------------------------------ Anzeige
  get touch() { return this.P.game.settings.touchMode; }
  #ui() {
    const b = document.createElement('button'); b.className = 'pu-use hidden'; b.innerHTML = '<kbd>F</kbd><span></span>'; b.type = 'button';
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const P = this.P; if (!P.over && !P.game.paused) this.interact(); });
    this.P.el.appendChild(b); this.use = b; this.useT = b.querySelector('span');
  }
  #hud() {
    const t = this.P.over ? null : this.target(), txt = t?.text || '';
    if (txt !== this.useTxt) { this.useTxt = txt; this.useT.textContent = txt; this.use.classList.toggle('hidden', !txt); }
    this.use.classList.toggle('dim', this.mode === 'car');
  }
  // Handy-Knöpfe heißen je nach Fortbewegung anders
  #labels() {
    const T = document.querySelector('#touch'), m = this.mode; if (!T) return;
    const L = { car: ['Gas', 'Bremse', 'DRS', 'ERS'], foot: ['Vor', 'Zurück', '', 'Rennen'], fly: ['Vor', 'Zurück', 'Runter', 'Hoch'], boat: ['Gas', 'Zurück', '', 'Turbo'] }[m];
    T.querySelector('.t-gas span').textContent = L[0]; T.querySelector('.t-brake span').textContent = L[1];
    const d = T.querySelector('.t-drs'), e = T.querySelector('.t-ers'); d.textContent = L[2]; e.textContent = L[3]; d.style.visibility = L[2] ? '' : 'hidden';
    document.body.classList.toggle('pu-foot', m === 'foot'); document.body.classList.toggle('pu-fly', m === 'fly');
    const n = this.P.ui?.nitroBox?.querySelector('span'); if (n) n.textContent = m === 'foot' ? 'AUSDAUER' : m === 'boat' ? 'TURBO' : 'NITRO';
  }

  // einmal alles zeigen, damit die Grafikkarte die Programme vorher übersetzt
  showAll(on) {
    for (const o of this.officers) o.fig.root.visible = on || o.state !== 'off';
    this.walker.fig.root.visible = on || this.mode === 'foot'; this.beam.visible = on || !!this.point;
    for (const c of this.fleet) c.object.visible = on || !c.sleep;
    this.boats?.showAll(on);
  }

  draw(x, H, k) {
    const mark = (p, col, txt) => { const px = (p.x + H) * k, pz = (p.z + H) * k; x.save(); x.translate(px, pz); x.rotate(-(Math.PI + this.P.mapYaw)); x.fillStyle = '#10131c'; x.beginPath(); x.arc(0, 0, 5.4, 0, 7); x.fill(); x.fillStyle = col; x.beginPath(); x.arc(0, 0, 4.6, 0, 7); x.fill(); x.fillStyle = '#10131c'; x.font = '900 7px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 0, 0.4); x.restore(); };
    x.fillStyle = '#9fe870'; for (const c of this.fleet) if (c !== this.car || this.mode !== 'car') { const p = c.physics.position; x.beginPath(); x.arc((p.x + H) * k, (p.z + H) * k, 2, 0, 7); x.fill(); }
    if (this.mode !== 'car') { const p = this.car.physics.position; x.fillStyle = '#fff'; x.beginPath(); x.arc((p.x + H) * k, (p.z + H) * k, 3, 0, 7); x.fill(); }
    if (this.mode !== 'fly' && this.heli.object.visible) mark(this.heli.physics.position, '#ffd23a', 'H');
    this.boats?.draw(x, H, k);
    x.fillStyle = '#ff5b7a'; for (const o of this.officers) if (o.state === 'run') { x.beginPath(); x.arc((o.pos.x + H) * k, (o.pos.z + H) * k, 1.8, 0, 7); x.fill(); }
  }

  dispose() {
    this.mode = 'car'; this.#labels(); document.body.classList.remove('pu-foot', 'pu-fly');
    this.dragOff.abort();
    if (this.snd) { try { this.snd.n.stop(); this.snd.lfo.stop(); this.snd.out.disconnect(); } catch {} }
  }
}
