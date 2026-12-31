import * as THREE from 'three';
import { buildFigure } from './Figure.js?v=20261231132308';
import { freundSchirm, springerFlug } from './Aktiv.js?v=20261231132308';
import { nameTag } from '../online/Friends.js?v=20261231132308';
import { validAvatar } from '../utils/avatar.js?v=20261231132308';

// Der große Coup ZU ZWEIT. Läuft über denselben Raum wie die Freunde-Rennen:
//  d  = mein Zustand (Position, Auto, Haltung …), ev = wichtige Ereignisse (werden wiederholt, bis sie angekommen sind),
//  w  = nur vom Host: Polizei, Wachleute, Sterne. Der Host rechnet die Polizei, der andere zeigt sie an.
// Alles, was ankommt, wird geprüft (nur Zahlen in sinnvollen Grenzen, nur bekannte Ereignisse).
const P0 = (d) => d.P.lifeMap, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const num = (v, lo = -3000, hi = 3000, d = 0) => (Number.isFinite(+v) && v !== null ? Math.max(lo, Math.min(hi, +v)) : d);
const MODES = ['car', 'foot', 'ride', 'fly', 'plane', 'boat', 'cuffed', 'out'];
const POSES = [null, 'crouch', 'jump', 'land', 'work', 'pickup', 'prone', 'door', 'carIn', 'sit', 'vault', 'talk', 'free', 'kneelCuffed', 'cheer', 'sit', 'dance', 'ski', 'skiTuck', 'skiAir', 'drink', 'flail', 'luke', 'fly', 'schirm'];
const FAR = 12000;   // Zimmer und Skipark liegen weit außerhalb der Stadt
const OFF = ['off', 'run', 'back', 'late', 'watch', 'down'];
const EVENTS = ['card', 'safe', 'bag', 'lose', 'dia', 'alarm', 'grab', 'talkend', 'reset', 'park', 'heli', 'fleet', 'course', 'win', 'lost', 'free', 'stars', 'esc', 'jam', 'left', 'noise', 'strom', 'laut', 'innen', 'hinten', 'klau', 'f1', 'akt', 'muenze'];
const SEND = 1 / 14, FREE_S = 45;
export const LINES = ['Schöne Uhr haben Sie da!', 'Wie lange geht Ihre Schicht noch?', 'Wissen Sie, wo die Toilette ist?', 'Ist das hier immer so ruhig?', 'Mein Onkel war auch Wachmann!', 'Haben Sie das Spiel gestern gesehen?', 'Ganz schön warm hier drin, oder?', 'Welches Auto fahren Sie so?'];
const ANSWERS = ['Hm, ja. Danke.', 'Noch drei Stunden …', 'Da hinten links.', 'Meistens schon.', 'Ach, wirklich?', 'Klar, was für ein Tor!', 'Kann man so sagen.', 'Einen alten Kombi.'];

export class Duo {
  constructor(P, o) {
    this.av = null; this.P = P; this.f = P.game.friends; this.host = !!o.host; this.go = o.go; this.level = o.level; this.diff = o.diff; this.evs = []; this.evN = 0; this.seen = 0; this.sendT = 0; this.d = null; this.time = 0; this.caughtT = 0; this.talk = -1; this.jamT = 0; this.lostT = 0; this.ready = false;
    const p = this.peer(), pr = p?.presence || {}, c = pr.colors || {}, col = (v, q) => (/^#[0-9a-f]{6}$/i.test(v) ? v : q); this.id = p?.peer; this.av = validAvatar(pr.av); this.name = String(pr.name || 'Freund').slice(0, 16); this.col = { primary: col(c.primary, '#27a7ff'), accent: col(c.accent, '#ffffff') };
  }
  peer() { const f = this.f; return f.players?.().find((p) => !p.sameTab && (!this.id || p.peer === this.id)) || null; }
  get hostColors() { if (this.host) return null; return this.col; }
  // nach dem Aufbau von Crew: feste Reihenfolge der Autos und die Figur des Freundes
  attach() {
    const P = this.P, C = P.crew, B = C.Body; this.cars = [C.car, ...C.fleet]; this.main = C.car; const b = this.body = new B(); this.actor = { isWalker: true, physics: b, controls: { throttle: 0, brake: 0, steer: 0 }, ers: 1, ersActive: false, syncVisual() {}, lod() {}, update() {} };
    this.fig = buildFigure({ shirt: this.col.primary, trim: this.col.accent, kind: 'driver', zivil: 2 }); this.fig.root.visible = false; C.group.add(this.fig.root);
    this.tag = nameTag(this.name, this.av, this.col.primary); this.tag.scale.multiplyScalar(0.36); this.tag.position.y = 2.25; this.fig.root.add(this.tag); this.bubble = this.#bubble();
    const e = this.el = document.createElement('div'); e.className = 'duo-box'; e.innerHTML = '<b></b><small></small>'; e.style.setProperty('--c', this.col.primary); e.querySelector('b').textContent = this.name; this.sub = e.querySelector('small'); P.el.appendChild(e);
    this.f.r?.presence({ duo: this.go, d: null, ev: null, w: null, av: null }).catch(() => {});
  }
  // beide geladen? Dann geht es los (Host: Autos und Hubschrauber mitteilen)
  begin() { const C = this.P.crew; if (this.host) { this.send('fleet', this.cars.slice(1).map((c) => this.#at(c.physics))); this.helidrop(); if (!P0(this)) C.driveStart?.(); } else C.enterRide('car', this.main); }
  helidrop() { if (this.host) this.send('heli', this.#at3(this.P.crew.heli.physics)); }
  #at(p) { return [r1(p.position.x), r1(p.position.z), r2(p.yaw)]; }
  #at3(p) { return [r1(p.position.x), r1(p.position.y), r1(p.position.z), r2(p.yaw)]; }

  // ------------------------------------------------------------ Zustand des Freundes
  get gone() { return !this.d || this.d.m === 'out' || this.left; }              // nicht mehr dabei
  get active() { return !!this.d && !this.left && this.d.m !== 'out' && this.d.m !== 'cuffed'; }
  get mateInside() { return this.active && this.d.in; }
  get anyInside() { return !!this.P.coup?.inside || this.mateInside; }
  get myOut() { const m = this.P.crew.mode; return m === 'spec' || this.cuffed; }
  get riding() { return this.active && this.d.m === 'ride'; }                    // Freund sitzt bei mir
  // Vor dem Abheben auf den Freund warten
  get waiting() { if (this.gone || !this.d || this.P.lifeMap) return false; const k = this.P.crew.mode === 'plane' ? 'a' : 'h'; return !(this.d.m === 'ride' && this.d.c === k); }
  // Wen kann die Polizei jagen? (nur Host)
  targets() {
    const P = this.P, out = []; if (!this.myOut && !P.coup?.inside) out.push({ me: true, a: P.player, ph: P.player.physics, foot: P.crew.mode === 'foot', fly: P.crew.flying, plane: P.crew.airKind === 'plane' });
    if (this.active && !this.d.in) out.push({ a: this.actor, ph: this.body, foot: this.d.m === 'foot', fly: this.air, plane: this.d.m === 'plane' || this.d.c === 'a' }); return out;
  }
  near(p, L = this.targets()) { let b = null, bd = 1e9; for (const t of L) { const d = Math.hypot(t.ph.position.x - p.x, t.ph.position.z - p.z); if (d < bd) { bd = d; b = t; } } return b; }

  // ------------------------------------------------------------ Ereignisse
  send(type, ...a) { this.evs.push([++this.evN, type, ...a]); if (this.evs.length > 14) this.evs.shift(); this.sendT = 0; }
  #recv(list) {
    if (!Array.isArray(list)) return; for (const e of list) { if (!Array.isArray(e) || !(e[0] > this.seen) || !EVENTS.includes(e[1])) continue; this.seen = e[0]; try { this.#event(e[1], e.slice(2)); } catch (x) { console.warn('Duo', e[1], x); } }
  }
  #event(t, a) {
    const P = this.P, C = P.crew, K = P.coup, txt = (v) => String(v || '').slice(0, 80);
    if (t === 'fleet') { (a[0] || []).slice(0, 7).forEach((q, i) => { const c = this.cars[i + 1]; if (c && Array.isArray(q)) C.netPark(c, num(q[0]), num(q[1]), num(q[2], -10, 10)); }); return; }
    if (t === 'f1') { this.f1An = !!a[0]; if (!this.f1An && this.f1Auto) this.f1Auto.visible = false; return; }
    if (t === 'akt') { P.life?.welt?.aktiv?.freund(a); return; }
    if (t === 'klau') { C.klau?.vonFreund(a); return; }
    if (t === 'park') { const c = this.cars[num(a[0], 0, 13)]; if (c && !(C.mode === 'car' && C.car === c)) { c.remote = false; C.netPark(c, num(a[1]), num(a[2]), num(a[3], -10, 10)); } return; }
    if (t === 'heli') { const q = a[0] || []; if (C.airKind !== 'fly') C.netHeli(num(q[0]), num(q[1], 0, 200), num(q[2]), num(q[3], -10, 10)); return; }
    if (t === 'free') { if (this.cuffed) this.#freed(); return; }
    if (t === 'stars') { if (this.host) P.setStars(Math.round(num(a[0], 0, 6)), txt(a[1]) || undefined); return; }
    if (t === 'esc') { if (this.host && a[0] === 'bitte') P.escaped(); else if (!this.host) P.netEscaped(); return; }
    if (t === 'jam') { this.#jam(); return; }
    if (t === 'talkend') { this.endTalk(true); return; }
    if (t === 'lost') { if (!P.over) P.lose('Beide erwischt!'); return; }
    K?.net(t, a);
  }

  // ------------------------------------------------------------ jedes Bild: Daten vom Freund anwenden
  pre(dt) {
    this.time += dt; const p = this.peer(), pr = p?.presence; if (this.P.over) this.lostT = 0; else if (!p || (pr.state && pr.state !== 'race' && this.d)) { this.lostT += dt; if (this.lostT > 4 && !this.left) this.#mateLeft(); } else this.lostT = 0;
    if (pr && pr.duo === this.go) { this.mateReady = true; if (p.updatedAt !== this.stamp) { this.stamp = p.updatedAt; this.#recv(pr.ev); this.#state(pr.d); if (!this.host) this.#world(pr.w); } }
    this.age = (this.age || 0) + dt; this.#moveMate(dt); if (!this.host) this.#movePolice(dt); this.jamT = Math.max(0, this.jamT - dt);
    if (this.cuffed && !this.P.over) { this.caughtT -= dt; if (this.caughtT <= 0) this.#hauled(); }
    if (this.host && !this.P.over && this.myOut && this.d && !this.active) { this.send('lost'); this.P.lose('Beide erwischt!'); }
  }
  #state(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.p)) return; const m = MODES[num(d.m, 0, 7)] || 'foot', o = this.d;
    this.d = { m, x: num(d.p[0], -FAR, FAR), y: num(d.p[1], -2, 700), z: num(d.p[2], -FAR, FAR), k: Array.isArray(d.k) ? [num(d.k[0], -99, 99), num(d.k[1], -99, 99), num(d.k[2], -9, 9), num(d.k[3], 0, 1)] : null, yaw: num(d.y, -40, 40), s: num(d.s, -90, 140), vx: num(d.v?.[0], -140, 140), vz: num(d.v?.[1], -140, 140), vy: num(d.v?.[2], -40, 40), pose: POSES[num(d.o, 0, POSES.length - 1)] || null, c: typeof d.c === 'string' ? (d.c === 'a' ? 'a' : 'h') : num(d.c, 0, 13), st: num(d.st, -1, 1), in: !!d.i, sus: num(d.u, 0, 1), tk: num(d.t, -1, 3, -1), nit: !!d.n, fl: Array.isArray(d.f) ? d.f.map((v) => num(v, 0, 40)) : null };
    this.age = 0; if (!o || Math.hypot(o.x - this.d.x, o.z - this.d.z) > 25 || o.in !== this.d.in) this.snap = true; if (o && o.m !== m) this.#modeChange(o, this.d);
  }
  #modeChange(o, n) {
    const P = this.P; if (n.m === 'cuffed') { P.banner(`${this.name.toUpperCase()} WURDE GEPACKT!`, 'Lauf hin und befreie deinen Freund!', 3.2); P.game.audio.coinLoss?.(); }
    if (n.m === 'out') P.banner(`${this.name.toUpperCase()} IST RAUS`, 'Jetzt musst du es allein schaffen', 3); if (o.m === 'cuffed' && n.m === 'foot') P.banner('BEFREIT!', 'Weiter geht’s, zusammen!', 1.8);
    if (o.m === 'car' && n.m !== 'car') { const c = this.cars[o.c]; if (c) c.remote = false; }
  }
  // wer/was wird vom Freund bewegt?
  #moveMate(dt) {
    const d = this.d, C = this.P.crew, b = this.body, P = this.P; if (!d) return; if (this.left) { this.air = false; return; }
    // Beide gleichzeitig ans Steuer gesprungen: der Host fliegt/fährt, der andere rutscht auf den Beifahrersitz
    if (!this.f1An && !P.life?.welt?.arena?.an && !this.host && !this.left && d.m === C.mode && (d.m === 'fly' || d.m === 'plane' || (d.m === 'car' && this.cars[d.c] === C.car))) C.enterRide(d.m === 'car' ? 'car' : d.m === 'fly' ? 'heli' : 'plane', d.m === 'car' ? C.car : d.m === 'fly' ? C.heli : C.plane);
    const lead = Math.min(this.age, 0.3), k = this.snap ? 1 : 1 - Math.exp(-dt * 11), gx = d.x + d.vx * lead, gz = d.z + d.vz * lead, gy = d.y + d.vy * lead;
    b.position.x += (gx - b.position.x) * k; b.position.z += (gz - b.position.z) * k; b.position.y += (gy - b.position.y) * k; const dy = wrap(d.yaw - b.yaw) * (this.snap ? 1 : 1 - Math.exp(-dt * 10)); b.yaw += dy; b.yawRate = dy / Math.max(dt, 1e-3); b.velocity.set(d.vx, d.vy, d.vz); b.speed = d.s; this.snap = false;
    this.air = (d.m === 'fly' || d.m === 'plane' || d.m === 'ride' && typeof d.c === 'string') && b.position.y > 3;
    if (d.m === 'car' && this.f1An) {   // der Freund dreht Runden im Stadion
      const c = this.f1Auto ||= (() => { const g = new THREE.Group(); g.add(P.game.showroom.teamAuto(this.col)); C.group.add(g); return g; })(); c.visible = true; c.position.copy(b.position); c.rotation.y = b.yaw;
    } else if (d.m === 'car') { const c = this.cars[d.c]; if (c) c.netStunt = d.k; if (c && !(C.mode === 'car' && C.car === c)) C.netCar(c, b, d, dt); } else if (d.m === 'fly' || d.m === 'plane') C.netAir(d.m, b, dt);
    // Figur: zu Fuß, gefesselt oder als Mitfahrer im selben Fahrzeug sichtbar
    const f = this.fig, foot = d.m === 'foot' || d.m === 'cuffed', mine = !!P.coup?.inside, vis = !this.left && !P.cine.puppet && (foot ? !!P.lifeMap || d.in === mine : d.m === 'ride'); if (this.party) return;
    springerFlug(this, vis && foot && d.pose === 'luke' ? b : null, dt); freundSchirm(this, vis && foot && d.pose === 'schirm' ? b : null, dt); f.root.visible = vis; if (!vis) return;
    if (foot) { this.#skiGear(f, !!d.k?.[3]); f.root.rotation.order = 'YXZ'; f.animate(dt, d.m === 'cuffed' ? 0 : d.s, d.m === 'cuffed' ? 'kneelCuffed' : d.tk >= 0 ? 'talk' : d.pose === 'luke' ? 'sit' : d.pose === 'schirm' ? 'handsUp' : d.pose); f.root.position.copy(b.position);   // erst animieren: das setzt die Drehung der Figur zurück
      f.root.rotation.set(0, b.yaw, 0);
      if (d.k?.[3]) { const q = this.kk ||= [0, 0, 0]; for (let i = 0; i < 3; i++) q[i] += (d.k[i] - q[i]) * (Math.abs(d.k[i] - q[i]) > 4 ? 1 : k); const v = this.fv ||= new THREE.Vector3(); f.root.rotation.set(q[0], b.yaw + q[1], q[2]); if (Math.abs(d.k[1]) > 0.02 || Math.abs(q[0]) > 1) { v.set(0, 0.85, 0).applyEuler(f.root.rotation); f.root.position.x -= v.x; f.root.position.y += 0.85 - v.y; f.root.position.z -= v.z; } }
      f.root.scale.setScalar(1); } else this.seat(f, d.c, dt); this.tag.visible = foot;
    this.bubble.visible = foot && d.tk >= 0; if (this.bubble.visible) this.#say(this.bubble, Math.floor(this.time / 3));
  }
  // Ski an- und ausziehen, wenn der Freund auf der Piste ist
  #skiGear(f, on) { if (on === !!this.skiOff) return; if (on) this.skiOff = this.P.life?.ski?.gear(f, this.col.primary) || null; else { this.skiOff(); this.skiOff = null; } }
  // Figur auf den Beifahrersitz setzen
  seat(f, c, dt) {
    const C = this.P.crew, air = typeof c === 'string', o = air ? (c === 'a' ? C.plane : C.heli)?.object : this.cars[c]?.object; if (!o || !o.visible || !air && this.cars[c].streetKind === 'bike' && false) { f.root.visible = false; return; }
    const v = this.sv ||= new THREE.Vector3(), bike = !air && this.cars[c].streetKind === 'bike'; v.set(...(c === 'a' ? [0, 0.95, 0] : air ? [-0.42, 0.62, 1.0] : bike ? [0, 0.42, -0.45] : this.cars[c].streetKind ? [-0.36, -0.13, -0.12] : [0, 0.5, -1.1])); o.updateMatrixWorld(); f.root.position.copy(o.localToWorld(v)); f.root.rotation.copy(o.rotation); f.root.scale.setScalar(air || bike ? 0.95 : 0.88); f.animate(dt, 0, 'sit'); f.root.rotation.copy(o.rotation); f.root.visible = true;
  }

  // ------------------------------------------------------------ Polizei (Host schickt, Freund zeigt an)
  #pack() {
    const P = this.P, K = P.coup, C = P.crew, cops = []; P.cops.forEach((c, i) => { if (!c.sleep) { const p = c.physics.position; cops.push([i, r1(p.x), r1(p.z), r2(wrap(c.physics.yaw)), r1(c.physics.speed), (c.sees ? 1 : 0) + (c.parked ? 2 : 0) + (c.waiting ? 4 : 0)]); } });
    return { s: P.stars, a: P.anySees ? 1 : 0, h: r1(P.hiddenT), c: cops, y: P.helis.map((h) => (h.group.visible ? [r1(h.pos.x), r1(h.pos.y), r1(h.pos.z), h.on ? 1 : 0, h.sees ? 1 : 0] : 0)),
      o: C.officers.map((o, i) => [o, i]).filter(([o]) => o.state !== 'off').map(([o, i]) => [i, r1(o.pos.x), r1(o.pos.z), r2(wrap(o.yaw)), r1(Math.hypot(o.vel.x, o.vel.z)), OFF.indexOf(o.state)]),
      g: K ? K.guards.map((g) => [r2(g.x), r2(g.z), r2(wrap(g.yaw + (g.wait > 0 ? g.look || 0 : 0))), r1(g.v), r2(g.see), r2(g.hear), g.down > 0 ? 1 : 0, g.tkNow ? 1 : 0]) : [], t: K ? r2(K.time) : 0, l: K?.lockT == null ? -1 : r1(K.lockT), n: K?.launched || 0, e: r1(K?.dispT || 0), k: r2(K?.doorK || 0) };
  }
  #world(w) {
    if (!w || typeof w !== 'object' || !Array.isArray(w.c)) return; const P = this.P, C = P.crew, K = P.coup; this.wAge = 0;
    P.netStars(Math.round(num(w.s, 0, 6)), !!w.a, num(w.h, 0, 99));
    const on = new Set(); for (const q of w.c.slice(0, 15)) { const c = P.cops[num(q?.[0], 0, 14)]; if (!c) continue; on.add(c); const t = { x: num(q[1]), z: num(q[2]), yaw: num(q[3], -10, 10), s: num(q[4], -60, 120), f: num(q[5], 0, 7) }; if (c.sleep || !c.net) P.netCop(c, true, t); c.net = t; c.sees = !!(t.f & 1); c.parked = !!(t.f & 2); c.waiting = !!(t.f & 4); }
    for (const c of P.cops) if (!on.has(c) && !c.sleep) P.netCop(c, false);
    (w.y || []).slice(0, 2).forEach((q, i) => { const h = P.helis[i]; h.net = Array.isArray(q) ? { x: num(q[0]), y: num(q[1], 0, 300), z: num(q[2]), on: !!q[3], sees: !!q[4] } : null; });
    const off = new Set(); for (const q of (w.o || []).slice(0, 7)) { const o = C.officers[num(q?.[0], 0, 6)]; if (!o) continue; off.add(o); const n = { x: num(q[1]), z: num(q[2]), yaw: num(q[3], -10, 10), s: num(q[4], 0, 12) }; if (o.state === 'off') { o.pos.set(n.x, 0, n.z); o.yaw = n.yaw; } o.net = n; o.state = OFF[num(q[5], 0, 5)] || 'run'; o.fig.root.visible = !K?.inside; } for (const o of C.officers) if (!off.has(o) && o.state !== 'off') { o.state = 'off'; o.fig.root.visible = false; }
    if (!K) return; (w.g || []).slice(0, 2).forEach((q, i) => { const g = K.guards[i]; if (g && Array.isArray(q)) g.net = { x: num(q[0], -60, 60), z: num(q[1], -60, 60), yaw: num(q[2], -10, 10), v: num(q[3], 0, 9), see: num(q[4], 0, 1), hear: num(q[5], 0, 1), down: !!q[6], tk: !!q[7] }; });
    const tm = num(w.t, 0, 1e5); if (Math.abs(K.time - tm) > 0.6) K.time = tm; else K.time += (tm - K.time) * 0.2; K.lockT = w.l < 0 ? null : num(w.l, 0, 99); K.launched = num(w.n, 0, 20); K.dispT = num(w.e, -999, 99); K.netDoor(num(w.k, 0, 1));
  }
  #movePolice(dt) {
    const P = this.P, C = P.crew; this.wAge = (this.wAge || 0) + dt; const lead = Math.min(this.wAge, 0.3), k = 1 - Math.exp(-dt * 10);
    for (const c of P.cops) { if (c.sleep || !c.net) continue; const n = c.net, ph = c.physics, p = ph.position, gx = n.x + Math.sin(n.yaw) * n.s * lead, gz = n.z + Math.cos(n.yaw) * n.s * lead, far = Math.hypot(gx - p.x, gz - p.z) > 20, q = far ? 1 : k; p.x += (gx - p.x) * q; p.z += (gz - p.z) * q; ph.yaw += wrap(n.yaw - ph.yaw) * q; ph.speed = n.s; ph.velocity.set(Math.sin(n.yaw) * n.s, 0, Math.cos(n.yaw) * n.s); }
    for (const o of C.officers) { if (o.state === 'off' || !o.net) continue; const n = o.net, gx = n.x + Math.sin(n.yaw) * n.s * lead, gz = n.z + Math.cos(n.yaw) * n.s * lead; o.pos.x += (gx - o.pos.x) * k; o.pos.z += (gz - o.pos.z) * k; o.pos.y = P.city.groundAt?.(o.pos.x, o.pos.z) ?? 0; o.yaw += wrap(n.yaw - o.yaw) * k; o.fig.root.position.copy(o.pos); o.fig.root.rotation.y = o.yaw; o.fig.animate(dt, n.s, o.state === 'down' ? 'down' : o.state === 'run' && n.s < 3 && o.pos.distanceTo(P.player.physics.position) < 1.8 ? 'grab' : null); }
  }

  // ------------------------------------------------------------ meinen Zustand schicken
  post(dt) {
    this.#hud(); this.sendT -= dt; if (this.sendT > 0) return; this.sendT = SEND;
    const P = this.P, C = P.crew, K = P.coup, ph = P.player.physics, m = this.cuffed ? 'cuffed' : C.mode === 'spec' ? 'out' : C.mode, rk = C.ride, car = m === 'ride' ? (rk.kind === 'car' ? this.cars.indexOf(rk.car) : rk.kind === 'plane' ? 'a' : 'h') : m === 'plane' ? 'a' : m === 'fly' ? 'h' : Math.max(0, this.cars.indexOf(C.car)), F = K?.flight, p = ph.position, v = ph.velocity;
    const d = { m: MODES.indexOf(m), p: [r2(p.x), r2(p.y), r2(p.z)], y: r2(wrap(ph.yaw)), s: r1(ph.speed), v: [r1(v.x), r1(v.z), r1(v.y)], o: Math.max(0, POSES.indexOf(m === 'foot' ? C.pose : null)), c: car, st: r2(P.player.controls?.steer || 0), i: K?.inside || P.life?.inside ? 1 : 0, ...this.#stunt(m, C), u: r2(K?.sus || 0), t: this.talk, n: P.player.ersActive ? 1 : 0, ...(F && !F.passive ? { f: [F.i, F.hit, F.miss, F.combo] } : {}) };
    this.f.r?.presence({ d, ev: this.evs, ...(this.host ? { w: this.#pack() } : {}) }).catch(() => {});
  }

  // Tricks mitschicken: Motorrad (Wheelie, Salto) oder Ski (Neigung, Drehung)
  #stunt(m, C) {
    const s = this.P.life?.ski; if (m === 'foot' && s?.on) { const t = s.air ? s.tricks : null; return { k: [r2((s.pi || 0) + (t?.flip || 0)), r2(t?.spin || 0), r2(s.fall > 0.4 ? 0 : s.ro || 0), 1] }; }
    const w = m === 'car' && C.car.wheel, t = C.car.tricks; return w && (w.a > 0.02 || t.busy) ? { k: [r2(w.a), r2(t.flip), r2(t.spin), 0] } : {};
  }
  // ------------------------------------------------------------ gepackt / befreien
  caught() {
    const P = this.P, C = P.crew; if (this.cuffed || C.mode === 'spec') return; C.cuff(); this.endTalk(); this.cuffed = true; this.caughtT = FREE_S; P.bustT = 0; P.game.audio.coinLoss?.();
    P.banner('GEPACKT!', this.gone ? '' : `${this.name} hat ${FREE_S} Sekunden, um dich zu befreien!`, 3.5); P.game.radio?.say('Verdächtiger festgesetzt. Wo ist der zweite?', { key: 'duoc', cooldown: 6 }); if (this.gone && this.host) { this.send('lost'); P.lose('Erwischt!'); }
  }
  #freed() { const P = this.P; P.crew.scareOfficers(P.crew.walker.physics.position); this.cuffed = false; P.crew.uncuff(); P.immune = 4; P.bustT = 0; P.banner('FREI!', 'Lauf zum Auto!', 2); P.game.audio.fanfare?.(); }
  #hauled() { const P = this.P; this.cuffed = false; P.crew.spectate(this.actor); P.banner('ABGEFÜHRT', this.gone ? '' : `Drück ${this.name} die Daumen: Schafft er oder sie es, bekommst du die halbe Beute`.replace('er oder sie es', 'dein Freund es'), 4); }
  // Was kann ich beim Freund tun? (F)
  action(p) {
    const P = this.P, C = P.crew, d = this.d; if (!d || this.left) return null; const D = Math.hypot(this.body.position.x - p.x, this.body.position.z - p.z);
    if (d.m === 'cuffed' && D < 2.4 && !P.coup?.inside) return { text: `${this.name} befreien`, go: () => { C.busy = true; C.busyPose = 'free'; clearTimeout(this.fT); this.freeing = 1.5; } };
    if ((d.m === 'car' || d.m === 'fly' || d.m === 'plane') && Math.abs(d.s) < 5) {
      const kind = d.m === 'car' ? 'car' : d.m === 'fly' ? 'heli' : 'plane', o = kind === 'car' ? this.cars[d.c] : C[kind], q = o?.physics.position; if (q && Math.hypot(q.x - p.x, q.z - p.z) < (kind === 'car' ? 3.8 : kind === 'plane' ? 6.5 : 5.2) && Math.abs(q.y - p.y) < 2.5) return { text: `Bei ${this.name} einsteigen`, go: () => C.hopRide(kind, o) };
    }
    return null;
  }
  tick(dt) {   // laufendes Befreien
    if (this.freeing > 0) { this.freeing -= dt; const C = this.P.crew; if (this.freeing <= 0) { C.busy = false; C.busyPose = null; if (this.d?.m === 'cuffed') { this.send('free'); C.scareOfficers(this.body.position); this.P.earn(25, 'Freund befreit!'); } } }
  }
  // Störsender: Mitfahrer macht die Polizei kurz blind
  get jamReady() { return this.jamT <= 0 && !this.P.lifeMap; }
  jam() { this.send('jam'); this.#jam(); }
  #jam() { const P = this.P; this.jamT = 24; P.jammed = 3.5; for (const h of P.helis) h.lag = 5; P.banner('FUNK GESTÖRT!', 'Die Polizei sieht euch kurz nicht', 1.8); P.game.audio.crash?.(0.08); }

  // ------------------------------------------------------------ mit dem Wachmann reden
  startTalk(k) { this.talk = k; this.talkT = 0; { const K = this.P.coup; if (K) K.sus = Math.min(K.sus, 0.4); } this.P.banner('ABLENKEN', `Solange du redest, schaut er nur dich an. Du hast etwa 40 Sekunden Zeit!`, 3); }
  endTalk(angry) { if (this.talk < 0) return; this.talk = -1; if (this.mb) this.mb.visible = false; if (angry) { const K = this.P.coup; if (K) K.sus = Math.min(0.8, K.sus + 0.2); this.P.banner('ER WIRD MISSTRAUISCH!', '„Genug geplaudert. Gehen Sie weiter!“', 2.4); } }
  #bubble() { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, toneMapped: false })); s.scale.set(2.2, 0.55, 1); s.position.y = 2.65; s.renderOrder = 12; s.visible = false; s.userData = { c, t, k: '' }; this.fig.root.add(s); return s; }
  #say(s, n, answer = false) { const L = answer ? ANSWERS : LINES, q = L[Math.floor(n / 2) % L.length], u = s.userData; if (u.k === q) return; u.k = q; const x = u.c.getContext('2d'); x.clearRect(0, 0, 512, 128); x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.roundRect(8, 8, 496, 84, 34); x.fill(); x.beginPath(); x.moveTo(236, 90); x.lineTo(276, 90); x.lineTo(252, 120); x.fill(); x.fillStyle = '#12151f'; x.font = '700 29px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(q, 256, 51, 460); u.t.needsUpdate = true; }
  // Sprechblasen: bei mir und beim Wachmann
  speech(root, on, answer = false) { const key = answer ? 'gb' : 'mb'; if (!on && !this[key]) return; const s = this[key] ||= this.#bubble(); if (s.parent !== root) root.add(s); s.visible = on && (Math.floor(this.time / 3) % 2 === (answer ? 1 : 0)); if (s.visible) this.#say(s, Math.floor(this.time / 3), answer); }

  #mateLeft() { this.left = true; if (this.d?.m === 'car') { const c = this.cars[this.d.c]; if (c) c.remote = false; } this.fig.root.visible = false; const P = this.P; this.air = false; if (this.d?.m === 'fly' && P.crew.pads?.length) { const p = P.player.physics.position, q = P.crew.pads.reduce((a, c) => (c.distanceTo(p) < a.distanceTo(p) ? c : a)); P.crew.netHeli(q.x, q.y + 0.18, q.z, 0); } P.banner(`${this.name.toUpperCase()} IST WEG`, 'Du spielst allein weiter', 3); if (this.cuffed) { this.cuffed = false; P.lose('Erwischt!'); } if (P.crew.mode === 'ride') P.crew.exitRide(); if (P.coup && this.host === false) P.lose('Die Verbindung zum Host ist weg.'); }
  #hud() {
    const d = this.d, P = this.P; if (!d) { this.sub.textContent = 'lädt noch …'; return; } const p = P.player.physics.position, D = Math.round(Math.hypot(this.body.position.x - p.x, this.body.position.z - p.z));
    const t = this.left ? 'nicht mehr da' : this.cuffed ? `Du bist gefesselt · ${Math.ceil(this.caughtT)} s` : { car: 'fährt', foot: d.tk >= 0 ? 'lenkt den Wachmann ab' : d.k?.[3] ? 'fährt Ski' : d.in ? 'im Gebäude' : 'zu Fuß', ride: 'fährt mit', fly: 'fliegt', plane: 'fliegt', boat: 'im Boot', cuffed: 'GEFESSELT, hilf!', out: 'ist raus' }[d.m] + (D > 4 && d.m !== 'out' ? ` · ${D} m` : ''); if (t !== this.subT) this.sub.textContent = this.subT = t; this.el.classList.toggle('alarm', d.m === 'cuffed' || !!this.cuffed);
  }
  draw(x, H, k) { if (!this.d || this.gone) return; const p = this.body.position; x.fillStyle = '#10131c'; x.beginPath(); x.arc((p.x + H) * k, (p.z + H) * k, 4.6, 0, 7); x.fill(); x.fillStyle = this.d.m === 'cuffed' && this.time % 0.6 < 0.3 ? '#ff4a4a' : '#5bffa0'; x.beginPath(); x.arc((p.x + H) * k, (p.z + H) * k, 3.5, 0, 7); x.fill(); }
  // Schlussbild: Freund jubelt neben mir
  celebrate(root, dt) { if (this.gone) return; this.party = true; const f = this.fig; f.root.visible = root.visible; const a = root.rotation.y; f.root.scale.setScalar(1); f.root.position.set(root.position.x - Math.cos(a) * 1.15, root.position.y, root.position.z + Math.sin(a) * 1.15); f.root.rotation.set(0, a + 0.15, 0); this.tag.visible = true; this.bubble.visible = false; f.animate(dt, 0, 'cheer'); }
  dispose() { this.springer?.group.removeFromParent(); this.schirm?.removeFromParent(); this.el?.remove(); const f = this.f; f.refreshInfo(); const weiter = f.lastGo > this.go;   /* das Nächste läuft schon an: Zustand nicht zurücksetzen */ f.r?.presence({ ...(weiter ? {} : { state: 'lobby', ready: f.isHost }), d: null, ev: null, w: null, duo: null }).catch(() => {}); }
}
