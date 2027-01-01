import * as THREE from 'three';
import { echtHoch, echtSitz } from './Modelle.js?v=20270101133318';
import { Car } from '../car/Car.js?v=20270101133318';
import { TYPEN, sorteVon } from './Alltag.js?v=20270101133318';
import { lerpT } from './CarLoft.js?v=20270101133318';
import { buildFigure, person } from './Figure.js?v=20270101133318';

// Jedes Auto in der Stadt nehmen: fahrende (der Fahrer wird herausgezogen) und geparkte.
// Verkehr und Parkplätze sind nur Bilder. Beim Klauen entsteht daraus ein echtes Auto mit gleicher Form und Farbe.
const WERTE = [[0.64, 0.72, 0.92], [0.62, 0.68, 0.92], [0.6, 0.7, 0.9], [0.54, 0.62, 0.9], [0.58, 0.7, 0.86], [0.55, 0.6, 0.86], [0.8, 0.92, 1.02], [0.6, 0.7, 0.94], [0.5, 0.52, 0.8]]; for (const n of [0, 0, 0, 2, 4, 8, 1, 8]) WERTE.push(WERTE[n]);   // Nummern 9 bis 16 (Alltag.js)   // Tempo, Anzug, Halt je Form
const idle = { update: () => ({ throttle: 0, brake: 1, steer: 0, hold: true }) };
const V = new THREE.Vector3(), weich = (a) => a * a * (3 - 2 * a);

function heyBild() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.beginPath(); x.roundRect(6, 4, 116, 44, 16); x.fill(); x.beginPath(); x.moveTo(52, 46); x.lineTo(64, 62); x.lineTo(74, 46); x.fill();
  x.fillStyle = '#c2182b'; x.font = '900 32px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('HEY!', 64, 27);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(0.9, 0.45, 1); s.position.y = 2.2; s.visible = false; return s;
}

export class Klau {
  constructor(crew) {
    this.C = crew; this.P = crew.P; this.autos = []; this.weg = new Set(); this.zurueck = [];
    this.leute = [0, 1].map((n) => { const f = buildFigure(person(n * 4 + 2, 'draussen', true)), hey = heyBild(); f.root.visible = false; f.root.add(hey); crew.group.add(f.root); return { f, hey, t: -1 }; });
  }

  // nächstes Auto zum Klauen: { d, text, go }
  ziel(p, max) {
    const P = this.P, T = P.traffic; if (!T || this.warte || p.y > 2.5) return null; let best = null, bd = Math.max(max, 0);
    for (const c of T.cars) { if (!c.set) continue; const v = c.knock ? Math.hypot(c.knock.vx, c.knock.vz) : c.v; if (v > 9) continue; const q = c.rp || c.pos, d = Math.hypot(q.x - p.x, q.z - p.z) - 0.9; if (d < bd) { bd = d; best = { c }; } }
    const L = P.city.parker || []; for (let i = 0; i < L.length; i++) { const d = Math.hypot(L[i][0] - p.x, L[i][1] - p.z); if (d < bd && !this.weg.has(i) && this.#bild(i)) { bd = d; best = { i }; } }
    if (!best) return null; const typ = best.c ? best.c.typ : sorteVon(L[best.i][4]);
    return { d: bd, text: `${this.name(typ)} klauen`, go: () => (best.c ? this.#anhalten(best.c) : this.#parkend(best.i)) };
  }
  name(typ) { return typ === 't' ? 'Taxi' : TYPEN[typ].n; }

  // ------------------------------------------------------------ fahrendes Auto: erst bremst es, dann geht die Tür auf
  #anhalten(c) { this.warte = { c, t: 0 }; }
  #warten(dt) {
    const w = this.warte, c = w.c, p = this.C.walker.physics.position, q = c.rp || c.pos, d = Math.hypot(q.x - p.x, q.z - p.z); w.t += dt; c.halt = 0.4;
    if (this.C.mode !== 'foot' || this.C.entering || d > 8 || w.t > 2.5) { this.warte = null; return; }
    if (c.v > 0.4 || c.knock && Math.hypot(c.knock.vx, c.knock.vz) > 0.6) return;
    this.warte = null; const x = q.x, z = q.z, yaw = c.ry ?? c.yaw, typ = c.typ, hue = c.hue.clone();
    const a = this.#auto(typ, hue, x, z, yaw, true); this.P.traffic.nimm(c, p); this.#melden(a, -1, 1); this.C.rein(a, (seite) => this.raus(a, seite));
  }

  // ------------------------------------------------------------ geparktes Auto
  // Bilder des geparkten Autos (nah und fern) in der Stadt; null = steht nicht (mehr) da
  #bild(i) {
    if (this.merk?.i === i) return this.merk.l; const C = this.P.city, [x, z] = C.parker[i], M = new THREE.Matrix4(), l = [];
    for (const t of C.tiles) { if (Math.abs(t.x - x) > 126 || Math.abs(t.z - z) > 126) continue; for (let k = 0; k < t.m.count; k++) { t.m.getMatrixAt(k, M); const e = M.elements; if (Math.abs(e[12] - x) < 0.02 && Math.abs(e[14] - z) < 0.02 && Math.abs(e[5]) > 0.1) l.push([t.m, k, M.clone()]); } }
    this.merk = { i, l: l.length ? l : null }; return this.merk.l;
  }
  #parkend(i) {
    const o = this.P.city.parker[i], farbe = this.#leeren(i); if (!farbe) return;
    const a = this.#auto(sorteVon(o[4]), farbe, o[0], o[1], o[2], false); if (Math.random() < 0.45) a.alarm = 3.4; this.#melden(a, i, 0); this.C.rein(a);
  }
  #leeren(i) {
    const l = this.#bild(i), C = this.P.city, o = C.parker[i]; this.merk = null; if (!l || this.weg.has(i)) return null; this.weg.add(i);
    const f = new THREE.Color('#8d949b'), O = new THREE.Matrix4().makeScale(0, 0, 0); if (l[0][0].instanceColor) l[0][0].getColorAt(l[0][1], f);
    for (const [m, k] of l) { m.setMatrixAt(k, O); m.instanceMatrix.needsUpdate = true; }
    const platz = C.platzFrei?.(o[0], o[1], o[2], 1, 2.9); this.zurueck.push(() => { for (const [m, k, q] of l) { m.setMatrixAt(k, q); m.instanceMatrix.needsUpdate = true; } platz?.(); }); return f;
  }

  // ------------------------------------------------------------ das echte Auto
  #platz() {   // wenige echte Autos: das am weitesten entfernte leere wird wiederverwendet. Zu zweit hat jeder eigene Plätze
    const D = this.P.duo, C = this.C, von = D && !D.host ? 1 : 0, je = D ? 2 : 1, max = D ? 6 : 4, p = C.walker.physics.position; let best = -1, bd = -1;
    for (let k = von; k < max; k += je) { const c = this.autos[k]; if (!c || c.frei) return k; if (c === C.car || c.remote || C.ride?.car === c && C.mode === 'ride') continue; const d = c.physics.position.distanceTo(p); if (d > bd) { bd = d; best = k; } }
    return best;
  }
  #auto(typ, farbe, x, z, yaw, besetzt, k = this.#platz()) {
    const P = this.P, C = this.C, g = P.game; let car = this.autos[k];
    if (!car) {
      car = this.autos[k] = new Car({ bare: true, teamId: 'police', name: 'Auto', track: g.track, controller: idle, livery: { primary: '#888', secondary: '#444', accent: '#222' }, model: { number: 1, text: '' } });
      Object.assign(car, { geklaut: true, noFarLod: true, decals: [], discs: [], nitroMode: true, frozen: false, streetKind: 'alltag', basis: { ...car.physics.stats } }); car.physics.handbrakeOK = true; car.physics.driftMin = 12; car.proj = g.track.project(); g.scene.add(car.object);
      car.parts = Object.fromEntries(['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'].map((n) => [n, new THREE.Object3D()])); if (P.duo) P.duo.cars[8 + k] = car;
    }
    if (!C.fleet.includes(car)) C.fleet.push(car);
    // Form: dieselben Teile wie im Verkehr, nur einmal
    const n = typ === 't' ? 0 : typ, S = TYPEN[n], T = P.traffic.teile(typ), b = new THREE.Group(), teil = (geo, mat, schatten) => { const m = new THREE.InstancedMesh(geo, mat, 1); m.setMatrixAt(0, new THREE.Matrix4()); m.setColorAt(0, V3(farbe)); m.castShadow = schatten; b.add(m); return m; };
    car.object.remove(car.body); car.body = b; car.object.add(b); car.doors = null;
    const geo = new THREE.BufferGeometry(); for (const [q, a] of Object.entries(T.auto.attributes)) geo.setAttribute(q, a); if (T.auto.index) geo.setIndex(T.auto.index); car.roll = new THREE.InstancedBufferAttribute(new Float32Array(3), 3); geo.setAttribute('aRoll', car.roll);
    car.lackBild = teil(geo, T.lack, true); car.licht = teil(T.licht, T.leuchte, false); car.licht.setColorAt(0, new THREE.Color(1, 1, 1)); if (T.glas) teil(T.glas, T.scheibe, false).renderOrder = 2;
    const [v, a, gr] = WERTE[n], q = car.physics.stats; q.maxSpeed = car.basis.maxSpeed * v; q.acceleration = car.basis.acceleration * a; q.grip = car.basis.grip * gr;
    const sy = lerpT(S.hood, 0) - 0.24; car.eye = [0.36, sy + 0.65, S.cab.bpillar + 0.32]; car.roofY = Math.max(...S.cab.h.map((h) => h[1])); car.tuerZ = n === 8 ? 0.8 : n === 4 ? 0.3 : 0; car.sitz = [0.36, sy, S.cab.bpillar + 0.3]; { const q = echtSitz(typ); if (q) { car.eye = [q[0], q[1] - 0.02, q[2] + 0.06]; car.roofY = echtHoch(typ) || car.roofY; car.sitz = [q[0], q[1] - 0.66, q[2]]; } }
    Object.assign(car, { niceName: this.name(typ), typ, farbe: farbe.clone(), frei: false, fahrer: besetzt, alarm: 0, ers: 1, ersActive: false, controller: idle, isPlayer: false, remote: false, curb: true, still: 0 });
    car.physics.reset(V.set(x, P.city.groundAt?.(x, z) || 0, z), yaw); car.object.visible = true; car.syncVisual(0); car.sleep = false; if (!g.cars.includes(car)) g.cars = [...g.cars, car]; this.#bildAuto(car, 0); return car;
  }
  neu(typ, farbe, x, z, yaw) { const a = this.#auto(typ, farbe, x, z, yaw, false); this.#melden(a, -1, 0); return a; }   // z. B. das eigene Taxi
  #bildAuto(c, dt) {
    const w = c.parts, A = c.roll.array, cam = this.P.game.chase?.modeName === 'Cockpit' && c === this.C.car && this.C.mode === 'car', jemand = c.fahrer || c.remote || c === this.C.car && this.C.mode === 'car' && !cam;
    A[0] = w.Wheel_FL.rotation.x % 6.2832; A[1] = w.Wheel_FL.rotation.y; A[2] = jemand ? 0 : 1; c.roll.needsUpdate = true;
    let h = c.controls?.brake > 0.1 && jemand ? 2.4 : 0.7;
    if (c.alarm > 0) { const alt = Math.floor(c.alarm * 3); c.alarm -= dt; h = Math.floor(c.alarm * 6) % 2 ? 4 : 0.3; if (Math.floor(c.alarm * 3) !== alt && alt % 2) this.P.game.audio.horn?.('beep'); }
    c.licht.instanceColor.setXYZ(0, h, h, h); c.licht.instanceColor.needsUpdate = true;
  }

  // ------------------------------------------------------------ der Fahrer fliegt raus
  raus(car, seite) {
    car.fahrer = false; const ph = car.physics, s = Math.sin(ph.yaw), c = Math.cos(ph.yaw), welt = (x, z) => [ph.position.x + x * c + z * s, ph.position.z - x * s + z * c], L = this.leute.find((l) => l.t < 0) || this.leute.reduce((a, b) => (a.t > b.t ? a : b));
    const [x0, z0] = welt(seite * 0.5, car.sitz[2]), C = this.P.city; let [x1, z1] = welt(seite * 2.5, car.sitz[2] - 1.9); if (!C.isFree(x1, z1, 0.3)) [x1, z1] = welt(seite * 1.7, car.sitz[2] - 2.6);
    Object.assign(L, { t: 0, x0, z0, x1, z1, x: x0, z: z0, y0: car.sitz[1], yaw: Math.atan2(x1 - x0, z1 - z0) }); L.f.root.visible = true; L.hey.visible = false; this.P.game.audio.crash(3);
  }
  #person(L, dt) {
    const P = this.P, C = P.city, p = P.player.physics.position, r = L.f.root; L.t += dt; const t = L.t; let v = 0, pose = null, y = 0;
    if (t < 0.6) { const k = weich(t / 0.6); L.x = L.x0 + (L.x1 - L.x0) * k; L.z = L.z0 + (L.z1 - L.z0) * k; y = (L.y0 - 0.45) * (1 - k) + Math.sin(k * Math.PI) * 0.18; pose = t < 0.3 ? 'flail' : 'fly'; }
    else if (t < 1.7) pose = 'prone';
    else if (t < 2.3) pose = 'grab';
    else if (t < 3.7) { const w = Math.atan2(p.x - L.x, p.z - L.z); L.yaw += Math.atan2(Math.sin(w - L.yaw), Math.cos(w - L.yaw)) * Math.min(1, dt * 7); pose = 'point'; }
    else {   // weg hier: vom Spieler fort, an Häusern entlang
      if (!L.lauf) { L.lauf = true; L.yaw = Math.atan2(L.x - p.x, L.z - p.z); } v = 5; L.x += Math.sin(L.yaw) * v * dt; L.z += Math.cos(L.yaw) * v * dt; const h = C.push?.(L.x, L.z, 0.45);
      if (h) { L.x += h.nx * h.depth; L.z += h.nz * h.depth; const w = Math.atan2(h.nx, h.nz), l = Math.sin(L.yaw - w) > 0 ? 1 : -1; const soll = w + l * 1.45; L.yaw += Math.atan2(Math.sin(soll - L.yaw), Math.cos(soll - L.yaw)) * Math.min(1, dt * 8); }
      if (t > 25 || Math.hypot(L.x - p.x, L.z - p.z) > 60) { L.t = -1; L.lauf = false; r.visible = false; return; }
    }
    if (t < 3.7) L.lauf = false; L.hey.visible = t > 2.2 && t < 4.6; r.position.set(L.x, (C.groundAt?.(L.x, L.z) || 0) + y, L.z); r.rotation.y = L.yaw; L.f.animate(dt, v, pose);
  }

  update(dt) {
    if (this.warte) this.#warten(dt);
    for (const c of this.autos) if (c && c.object.visible) this.#bildAuto(c, dt);
    for (const L of this.leute) if (L.t >= 0) this.#person(L, dt);
  }
  // leeres geklautes Auto weit weg: verschwindet
  frei(c) { c.frei = true; c.sleep = true; c.object.visible = false; this.C.fleet.splice(this.C.fleet.indexOf(c), 1); this.P.game.cars = this.P.game.cars.filter((x) => x !== c); }

  // ------------------------------------------------------------ zu zweit
  #melden(a, i, besetzt) { const D = this.P.duo, p = a.physics; D?.send?.('klau', this.autos.indexOf(a), a.typ, a.farbe.getHexString(), +p.position.x.toFixed(1), +p.position.z.toFixed(1), +Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)).toFixed(2), i, besetzt); }
  vonFreund(a) {
    const k = Math.round(+a[0]), typ = a[1] === 't' ? 't' : Math.round(+a[1]), [x, z, yaw] = [+a[3], +a[4], +a[5]], i = Math.round(+a[6]), D = this.P.duo;
    if (!(k >= 0 && k < 6) || k % 2 !== (D.host ? 1 : 0) || typ !== 't' && !TYPEN[typ] || ![x, z, yaw].every((v) => Number.isFinite(v) && Math.abs(v) < 3000) || !/^[0-9a-f]{6}$/.test(a[2])) return;
    if (this.autos[k] && this.C.mode === 'car' && this.C.car === this.autos[k]) return;
    if (i >= 0 && this.P.city.parker?.[i]) this.#leeren(i); const c = this.#auto(typ, new THREE.Color('#' + a[2]), x, z, yaw, !!a[7], k); if (a[7]) setTimeout(() => { if (!this.zu) this.raus(c, 1); }, 700);
  }
  dispose() { this.zu = true; for (const f of this.zurueck.reverse()) f(); }
}
const V3 = (c) => new THREE.Color().copy(c);
