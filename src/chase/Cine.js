import * as THREE from 'three';
import { buildCuffs } from './Figure.js?v=20261231002123';

// Filmszenen, Zeitlupe und Wiederholung für die Verfolgungsjagd. Jede Szene kann man überspringen (Tippen, F, Leertaste, Enter).
// Eine Szene = Liste von Einstellungen: { t: Sekunden, k: Tempo der Spielwelt (1 = normal), cam(u, o), tick(dt, u), start() }

const ease = (u) => u * u * (3 - 2 * u);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Cine {
  constructor(P) {
    this.P = P; this.scene = null; this.k = 1; this.slowT = 0; this.slowK = 1; this.o = { pos: V(0, 0, 0), look: V(0, 0, 0), fov: 50, roll: 0 }; this.shake = 0;
    const e = this.el = document.createElement('div'); e.className = 'cine'; e.innerHTML = '<i class="top"></i><i class="bot"></i><b class="cine-tag"></b><div class="cine-black"></div><button type="button">Überspringen ⏭</button>';
    e.addEventListener('pointerdown', (v) => { v.preventDefault(); v.stopPropagation(); this.skip(); });
    P.el.appendChild(e); this.tag = e.querySelector('.cine-tag'); this.black = e.querySelector('.cine-black');
    const s = this.off = new AbortController();
    addEventListener('keydown', (v) => { if (!this.scene?.lock || P.game.paused || !['Enter', 'Space', 'KeyF', 'Escape'].includes(v.code)) return; v.preventDefault(); v.stopImmediatePropagation(); if (!v.repeat) this.skip(); }, { capture: true, signal: s.signal });
  }
  get locked() { return !!this.scene?.lock; }
  get puppet() { return !!this.scene?.puppet; }

  // Zeitlupe ohne Kamerawechsel
  slow(k, secs) { if (this.P.online) return; this.slowK = k; this.slowT = secs; }
  play(sc) {
    if (this.P.duo && !this.P.over && !sc.duo) { sc.end?.(false); return; }   // zu zweit läuft die Welt immer weiter
    this.scene?.end?.(true);
    this.scene = sc; this.i = -1; this.t = 0; this.age = 0; this.P.el.classList.toggle('film', !!sc.lock); this.el.classList.toggle('on', !!sc.lock); this.tag.textContent = sc.tag || ''; this.#next();
  }
  #next() {
    const s = this.scene; this.i++; this.t = 0;
    if (this.i >= s.shots.length) return this.#stop();
    this.shot = s.shots[this.i]; this.shot.start?.();
  }
  // Autos, die der Kamera im Weg stehen, ausblenden (nur solange sie im Weg sind)
  #see(p, look) {
    const P = this.P, H = this.hid ||= new Map(), dx = (look.x - p.x) * 0.72, dz = (look.z - p.z) * 0.72, L = dx * dx + dz * dz || 1;
    for (const c of new Set([...P.game.cars, ...P.cops, ...P.crew.fleet])) {
      const o = c.object, q = c.physics.position, u = Math.max(0, Math.min(1, ((q.x - p.x) * dx + (q.z - p.z) * dz) / L)), way = Math.abs(q.y - p.y) < 6 && Math.hypot(q.x - p.x - dx * u, q.z - p.z - dz * u) < 2.5;
      if (way && o.visible) { o.visible = false; H.set(o, true); } else if (!way && H.has(o)) { o.visible = true; H.delete(o); }
    }
  }
  #stop() { if (this.hid) { for (const o of this.hid.keys()) o.visible = true; this.hid.clear(); } const s = this.scene; this.scene = null; this.shot = null; this.P.el.classList.remove('film'); this.el.classList.remove('on'); this.black.style.opacity = 0; this.fresh = true; s.end?.(false); }
  skip() { if (!this.scene || this.age < 0.45) return; const s = this.scene; for (let i = this.i; i < s.shots.length; i++) s.shots[i].skip?.(); this.#stop(); }

  // Tempo der Welt (weich) -> wird am Anfang jedes Bildes aufgerufen
  time(dt) {
    this.real = dt; if (this.slowT > 0) this.slowT -= dt;
    const want = this.shot ? this.shot.k ?? 1 : this.slowT > 0 ? this.slowK : 1;
    this.k += (want - this.k) * (1 - Math.exp(-dt * 14)); if (Math.abs(this.k - want) < 0.01) this.k = want;
    return dt * this.k;
  }
  // nach der normalen Kamera: Szene weiterspielen
  update() {
    const dt = this.real, cam = this.P.game.camera;
    if (this.fresh) { this.fresh = false; this.P.game.chase.first = true; this.P.crew.camFirst = true; }
    if (this.shot) {
      this.t += dt; this.age += dt; const s = this.shot, u = Math.min(1, this.t / s.t);
      s.tick?.(dt, u); this.o.roll = 0; s.cam?.(u, this.o, dt);
      if (s.cam && this.shot === s) { cam.position.copy(this.o.pos); cam.lookAt(this.o.look); if (this.o.roll) cam.rotateZ(this.o.roll); if (Math.abs(cam.fov - this.o.fov) > 0.05) { cam.fov = this.o.fov; cam.updateProjectionMatrix(); } }
      if (s.cam && this.shot === s && this.scene?.see) this.#see(cam.position, this.o.look);
      if (this.shot === s && (u >= 1 || s.until?.())) this.#next();
    }
    this.P.coup?.view?.(this.shot);
    if (this.shake > 0) { const a = this.shake * 0.14; cam.position.x += (Math.random() - 0.5) * a; cam.position.y += (Math.random() - 0.5) * a; cam.position.z += (Math.random() - 0.5) * a; this.shake = Math.max(0, this.shake - dt * 1.6); }
  }
  dispose() { this.off.abort(); this.el.remove(); }

  // freie Kameraposition: nicht im Haus
  clear(p, look) { const C = this.P.city, r = C.roofAt; if (!r || this.P.coup?.inside) return p; for (let k = 0; k < 8 && r.call(C, p.x, p.z) > p.y - 0.3 && !(p.y < 5 && C.isFree(p.x, p.z, 0.3)); k++) { p.x += (look.x - p.x) * 0.2; p.z += (look.z - p.z) * 0.2; p.y += 0.5; } return p; }
  orbit(center, r, h, a0, a1, fov = 45, up = 1.1) { return (u, o) => { const a = a0 + (a1 - a0) * u, c = typeof center === 'function' ? center() : center; o.look.set(c.x, c.y + up, c.z); o.pos.set(c.x + Math.sin(a) * r, c.y + h, c.z + Math.cos(a) * r); this.clear(o.pos, o.look); o.fov = fov; }; }

  // ------------------------------------------------------------ Festnahme: zu Boden, Handschellen, zum Auto
  arrest(done, want = null) {
    const P = this.P, C = P.crew, city = P.city, mode = C.mode, w = C.walker, a = P.game.audio;
    P.game.radio?.say('Zentrale, wir haben ihn. Verdächtiger festgenommen.', { key: 'puarr', cooldown: 5 });
    if (mode !== 'foot' && mode !== 'car') {   // Boot / Luft: nur Zeitlupe rundherum
      const c = P.player.physics.position; return this.play({ lock: true, end: done, shots: [{ t: 3, k: 0.3, cam: this.orbit(c, 17, 6, 0.4, 1.6, 48) }] });
    }
    const ph = w.physics, f = w.fig, base = V(0, 0, 0);
    if (mode === 'car') { const c = C.car.physics, r = c.right; let q = [1, -1].map((s) => [c.position.x + r.x * 2.3 * s, c.position.z + r.z * 2.3 * s]).find(([x, z]) => city.isFree(x, z, 0.5)) || [c.position.x + r.x * 2.3, c.position.z + r.z * 2.3]; base.set(q[0], 0, q[1]); C.driverGone?.(); } else base.copy(ph.position);
    base.y = city.groundAt ? city.groundAt(base.x, base.z) : 0;
    P.hideBanner();
    // Richtung mit am meisten Platz (keine Autos im Weg)
    const solid = [...P.game.cars, ...C.fleet].filter((c) => c.object.visible).map((c) => c.physics.position).concat(P.traffic.cars.map((c) => c.pos)).filter((q) => q.distanceTo(base) < 11);
    let yaw = ph.yaw, best = -1; for (let k = 0; k < 12; k++) { const q = k / 12 * Math.PI * 2; let n = 0; for (let d = -4; d <= 6; d++) if (city.isFree(base.x + Math.sin(q) * d, base.z + Math.cos(q) * d, 0.6)) n++; n += Math.cos(wrap(q - ph.yaw)) * 0.8; for (const c of solid) for (let d = -3; d <= 5; d += 1) if (Math.hypot(c.x - base.x - Math.sin(q) * d, c.z - base.z - Math.cos(q) * d) < 2.7) n -= 1.5; if (n > best) { best = n; yaw = q; } }
    const F = V(Math.sin(yaw), 0, Math.cos(yaw)), R = V(-Math.cos(yaw), 0, Math.sin(yaw)); { const score = (s) => { let m = 99; for (const c of solid) for (const [b, r] of [[1.2, 3], [1, 1.8], [0, 1.5]]) m = Math.min(m, Math.hypot(c.x - base.x - F.x * b - R.x * r * s, c.z - base.z - F.z * b - R.z * r * s)); return m; }; if (score(-1) > score(1)) R.negate(); }
    const at = (b, r = 0, y = 0) => V(base.x + F.x * b + R.x * r, base.y + y, base.z + F.z * b + R.z * r);
    // Polizist (der nächste) und Streifenwagen dahinter
    const of = C.officers.filter((o) => o.state !== 'off').sort((p, q) => p.pos.distanceTo(base) - q.pos.distanceTo(base))[0] || C.officers[0], ofg = of.fig;
    for (const o of C.officers) if (o !== of && o.pos.distanceTo(base) < 3.4) o.fig.root.visible = false;
    let car = P.cops.filter((c) => !c.sleep).sort((p, q) => p.physics.position.distanceTo(base) - q.physics.position.distanceTo(base))[0];
    const cars = P.cops.filter((c) => !c.sleep); let cp = car ? car.physics.position.clone() : at(-6);
    const way = (q) => { for (let k = 0.15; k <= 1; k += 0.12) if (!city.isFree(base.x + (q.x - base.x) * k, base.z + (q.z - base.z) * k, 0.5)) return false; return city.isFree(q.x, q.z, 1.2); };   // freier Weg zum Auto?
    if (car && (cp.distanceTo(base) > 13 || cp.distanceTo(base) < 3.2 || !way(cp))) { for (const [b, r] of [[6.5, 2.2], [6.5, -2.2], [-6.5, 2], [-6.5, -2], [2, 6], [2, -6]]) { const q = at(b, r); if (city.isFree(q.x, q.z, 1.6) && way(q) && cars.every((c) => c === car || c.physics.position.distanceTo(q) > 4)) { car.physics.reset(V(q.x, 0, q.z), yaw + Math.PI / 2 * 0.8); car.syncVisual(0); cp = q; break; } } }
    for (const c of cars) c.parked = true;
    const cuffs = this.cuffs ||= buildCuffs(); cuffs.visible = false; f.joints.armR.hand.add(cuffs);
    if (C.coupBag) C.coupBag.visible = false;
    f.root.visible = ofg.root.visible = true; for (const g of [f, ofg]) g.root.rotation.order = 'YXZ';
    const put = (g, p, y) => { g.root.position.copy(p); g.root.rotation.y = y; };
    const bagP = at(1.7, 0.9), walkA = at(0.4), door = cp.clone().sub(walkA); const dl = Math.max(0.01, door.length() - 1.9); door.normalize(); const wy = Math.atan2(door.x, door.z), side = V(-Math.cos(wy), 0, Math.sin(wy)); if (solid.some((c) => Math.hypot(c.x - walkA.x - door.x * 2 + side.x * 1.7, c.z - walkA.z - door.z * 2 + side.z * 1.7) < 2.6)) side.negate();
    let hit = false, click = false;
    // Verkehr und Polizeiautos nicht mitten in der Szene
    for (const c of P.traffic.cars) { const d = Math.hypot(c.pos.x - base.x, c.pos.z - base.z); if (d < 8) { c.pos.x += (c.pos.x - base.x) / (d || 1) * 60; c.pos.z += (c.pos.z - base.z) / (d || 1) * 60; c.rp = null; } }
    for (const c of cars) if (c !== car && c.physics.position.distanceTo(base) < 4.2) c.object.visible = false;
    // 0 = umgeworfen, 1 = Hände hoch und auf die Knie, 2 = ans Polizeiauto gelehnt (immer eine andere als beim letzten Mal)
    const canCar = car && dl > 0.8 && way(cp), pickV = [0, 1, 2].filter((v) => v !== Cine.lastV && (v !== 2 || canCar) && !(v === 0 && mode === 'car')), v = want ?? pickV[Math.floor(Math.random() * pickV.length)] ?? 0; Cine.lastV = v;
    // Kameraseite ohne Haus und Auto
    const open = (s, b, r) => { const p = walkA.clone().addScaledVector(door, b).addScaledVector(side, r * s); let m = city.isFree(p.x, p.z, 0.5) ? 3 : 0; for (const c of [...solid, cp]) m = Math.min(m, Math.hypot(c.x - p.x, c.z - p.z) - 2.6); return m; }, sd = open(1, dl * 0.35, 3.2) >= open(-1, dl * 0.35, 3.2) ? 1 : -1;
    const lay = v === 1 ? [
      { t: 2.0, k: 0.4, start: () => { put(f, at(0), yaw); P.banner('STEHEN BLEIBEN!', 'Hände hoch!', 1.6); }, tick: (dt, u) => { f.animate(dt, 0, u < 0.12 ? null : 'handsUp'); const b = -6 + Math.min(1, u * 1.35) * 5.0; put(ofg, at(b, 0.5), yaw); ofg.animate(dt * 0.6, b < -1.1 ? 6.5 : 0, null); }, cam: (u, o) => { const p = at(3.2 - u * 0.6, -1.1 + u * 0.7, 0.9 + u * 0.4); this.clear(p, base); o.pos.copy(p); o.look.copy(at(-0.4, 0.1, 1.25)); o.fov = 48 - u * 6; o.roll = -0.03; } },
      { t: 2.7, k: 0.45, start: () => { put(f, at(0.2), yaw); }, tick: (dt, u) => { f.animate(dt, 0, u > 0.5 ? 'kneelCuffed' : 'kneelUp'); put(ofg, at(-0.5, 0.05), yaw); ofg.animate(dt, 0, 'work'); if (u > 0.55 && !click) { click = true; cuffs.visible = true; a.click?.(); } }, cam: (u, o) => { const q = 1.15 - u * 0.75, p = at(0.2 + Math.cos(q) * 2.7, Math.sin(q) * 2.7, 0.75 + u * 0.35); this.clear(p, base); o.pos.copy(p); o.look.copy(at(-0.1, 0, 0.95)); o.fov = 44 - u * 6; } },
    ] : v === 2 ? [
      { t: 1.5, k: 0.4, start: () => { put(f, at(0), yaw); }, tick: (dt, u) => { const q = Math.min(dl + 0.25, u * (dl + 0.6)), p = walkA.clone().addScaledVector(door, q); p.y = base.y; put(f, p, wy); f.animate(dt, u < 0.8 ? 4 : 0, u < 0.8 ? null : 'hood'); const b = p.clone().addScaledVector(door, -0.75).addScaledVector(side, 0.2); put(ofg, b, wy); ofg.animate(dt, u < 0.8 ? 4 : 0, 'escort'); if (u > 0.82 && !hit) { hit = true; a.crash?.(0.25); this.shake = 0.8; } }, cam: (u, o) => { const p = walkA.clone().addScaledVector(door, dl * 0.3 - 0.6).addScaledVector(side, (3.3 - u * 0.5) * sd); p.y = base.y + 1.0; this.clear(p, base); o.pos.copy(p); o.look.copy(walkA).addScaledVector(door, dl * (0.45 + u * 0.5)); o.look.y = base.y + 1.05; o.fov = 50; o.roll = 0.04; } },
      { t: 2.4, k: 0.4, start: () => {}, tick: (dt, u) => { const p = walkA.clone().addScaledVector(door, dl + 0.1); p.y = base.y; put(f, p, wy); f.animate(dt, 0, u > 0.5 ? 'cuffed' : 'hood'); const b = p.clone().addScaledVector(door, -0.6).addScaledVector(side, 0.1); put(ofg, b, wy); ofg.animate(dt, 0, 'work'); if (u > 0.5 && !click) { click = true; cuffs.visible = true; a.click?.(); } }, cam: (u, o) => { const spot = (s) => walkA.clone().addScaledVector(door, dl + 1.15 - u * 0.45).addScaledVector(side, (2.35 - u * 0.35) * s).setY(base.y + 2.05 - u * 0.25); let p = spot(sd); if (!city.isFree(p.x, p.z, 0.2)) p = spot(-sd); if (!city.isFree(p.x, p.z, 0.2)) p.copy(walkA).addScaledVector(door, dl + 0.9).setY(base.y + 3.1); o.pos.copy(p); o.look.copy(walkA).addScaledVector(door, dl); o.look.y = base.y + 1.28; o.fov = 47 - u * 5; } },
    ] : null;
    this.play({ lock: true, puppet: true, see: v !== 2, end: () => { this.black.style.opacity = 0; done(); }, shots: [
      ...(lay || [{ t: 1.9, k: 0.22, start: () => { put(f, at(-0.6), yaw); },
        tick: (dt, u) => {
          const q = u < 0.22 ? u / 0.22 * 0.35 : 0.35 + (u - 0.22) * 1.9, fall = Math.min(1, Math.max(0, (u - 0.24) / 0.42));
          put(f, at(-0.6 + q, 0, Math.sin(fall * Math.PI) * 0.16), yaw); f.animate(dt * 0.6, u < 0.24 ? 6 : 0, u < 0.24 ? null : fall < 0.85 ? 'fly' : 'prone');
          const b = u < 0.24 ? -2.7 + u / 0.24 * 1.7 : -1.0 + Math.min(1, (u - 0.24) / 0.4) * 0.75; put(ofg, at(b, 0.12, Math.sin(fall * Math.PI) * 0.1), yaw); ofg.animate(dt * 0.6, u < 0.2 ? 7 : 0, u < 0.2 ? null : 'tackle');
          if (fall > 0.8 && !hit) { hit = true; a.crash?.(0.3); this.shake = 1; P.sparks?.emit(at(0.8, 0, 0.1), F, 8, 0.25, '#c9bda6'); }
        }, cam: (u, o) => { const p = at(1.0 + u * 0.5, 3.4 - u * 0.9, 0.45 + u * 0.25); this.clear(p, base); o.pos.copy(p); o.look.copy(at(0.2 + u * 0.5, 0, 0.75 - u * 0.35)); o.fov = 46; o.roll = 0.05 - u * 0.08; } },
      { t: 2.7, k: 0.35, start: () => { put(f, at(1.05), yaw); },
        tick: (dt, u) => { f.animate(dt, 0, u > 0.42 ? 'proneCuffed' : 'prone'); put(ofg, at(0.88, -0.5), Math.atan2(R.x, R.z)); ofg.animate(dt, 0, 'kneelOn'); if (u > 0.52 && !click) { click = true; cuffs.visible = true; a.click?.(); setTimeout(() => a.click?.(), 130); } },
        cam: (u, o) => { const q = -0.75 + u * 0.5; o.pos.copy(at(0.9 + Math.sin(q) * -1.9, 1.0 + Math.cos(q) * 0.9, 1.0 - u * 0.25)); o.look.copy(at(1.0, -0.1, 0.32)); o.fov = 42 - u * 9; } }]),
      { t: 3.0, k: 0.7, start: () => { cuffs.visible = true; this.P.banner('FESTGENOMMEN', '', 2.4); },
        tick: (dt, u) => { const q = Math.min(dl, u * 3.0 * 1.25), p = walkA.clone().addScaledVector(door, q); p.y = base.y; put(f, p, wy); f.animate(dt, q < dl ? 1.3 : 0, 'cuffed'); const b = p.clone().addScaledVector(door, -0.62).addScaledVector(side, 0.22); put(ofg, b, wy); ofg.animate(dt, q < dl ? 1.3 : 0, 'escort'); },
        cam: (u, o) => { const p = f.root.position, q = p.clone().addScaledVector(door, 3.3 - u * 0.4).addScaledVector(side, -2.3 + u * 0.7); q.y = base.y + 1.35; this.clear(q, p); o.pos.copy(q); o.look.set(p.x, base.y + 1.2, p.z); o.fov = 40; } },
      { t: 1.7, k: 0.7, tick: (dt, u) => { f.animate(dt, 0, 'cuffed'); ofg.animate(dt, 0, 'escort'); this.black.style.opacity = Math.max(0, (u - 0.55) / 0.45); }, cam: this.orbit(cp, 9.5, 3.4, yaw + 0.5, yaw + 0.95, 46) },
    ] });
    void bagP;
  }

  // ------------------------------------------------------------ Sprung: Kamera von der Seite, bis das Auto landet
  jump(c) {
    if (this.scene || this.P.online) return;   // zu zweit keine Zeitlupe
    const p = c.physics.position, f = c.physics.forward.clone(), s = Math.random() < 0.5 ? 1 : -1, r = c.physics.right.clone().multiplyScalar(s), from = p.clone();
    this.play({ lock: false, shots: [{ t: 2.6, k: 0.3, until: () => this.t > 0.35 && (!c.hop || !c.hop.air), cam: (u, o) => { o.pos.set(from.x + f.x * 15 + r.x * 8.5, 1.1, from.z + f.z * 15 + r.z * 8.5); this.clear(o.pos, p); o.look.set(p.x, p.y + 0.7, p.z); o.fov = 48 - u * 8; o.roll = 0.05 * s; } }] });
  }
}

// ------------------------------------------------------------ Wiederholung der besten Szene
const HZ = 20, LEN = 4.6;
export class Replay {
  constructor(P) { this.P = P; this.F = []; this.best = null; this.want = null; this.last = -1; }
  // Punkte + Name: die beste Szene gewinnt
  mark(score, name, after = 1.4) { if (this.P.duo || this.playing || (this.best && this.best.score >= score) || (this.want && this.want.score >= score)) return; this.want = { score, name, at: this.P.time + after, t: this.P.time }; }
  rec() {
    const P = this.P, t = P.time; if (t - this.last < 1 / HZ || this.playing) return; this.last = t;
    const O = [], add = (o, v = o.visible) => { if (v) O.push([o, o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w]); }, C = P.crew, pp = P.player.physics.position;
    for (const c of P.game.cars) if (c.object.visible && c.physics.position.distanceTo(pp) < 140) add(c.object);
    add(C.heli.object); if (C.plane) add(C.plane.object); for (const h of P.helis) add(h.group); for (const b of C.boats ? [...C.boats.own, ...C.boats.police] : []) add(b.object);
    const G = []; if (C.walker.object.visible) { const o = C.walker.object; G.push([C.walker.fig, o.position.x, o.position.y, o.position.z, o.rotation.y, C.walker.physics.speed, C.pose || null]); } for (const o of C.officers) if (o.state !== 'off') G.push([o.fig, o.pos.x, o.pos.y, o.pos.z, o.yaw, o.vel.length(), null]);
    const T = P.traffic.cars.map((c) => [c.pos.x, c.pos.z, c.yaw]);
    this.F.push({ t, O, G, T, p: [pp.x, pp.y, pp.z], yaw: P.player.physics.yaw, mode: C.mode }); while (this.F.length > HZ * LEN + 2) this.F.shift();
    if (this.want && t >= this.want.at) { this.best = { ...this.want, F: this.F.slice() }; this.want = null; }
  }
  play(done) {
    if (this.want) { this.best = { ...this.want, F: this.F.slice() }; this.want = null; }
    const b = this.best, P = this.P, C = P.crew; if (!b || b.F.length < HZ) return done();
    this.playing = true; const all = new Set([...P.game.cars, ...P.cops, ...C.fleet].map((c) => c.object)); for (const o of [C.heli.object, C.plane?.object, ...P.helis.map((h) => h.group), ...(C.boats ? [...C.boats.own, ...C.boats.police].map((q) => q.object) : [])]) if (o) all.add(o);
    const was = new Map([...all].map((o) => [o, [o.visible, o.position.clone(), o.quaternion.clone()]])), figs = [C.walker.fig, ...C.officers.map((o) => o.fig)], fw = figs.map((f) => [f.root.visible, f.root.position.clone(), f.root.rotation.y]);
    const dur = b.F[b.F.length - 1].t - b.F[0].t, q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), p = V(0, 0, 0); let s = 0;
    const mid = b.F[Math.floor(b.F.length * 0.55)], air = mid.p[1] > 12, side = Math.random() < 0.5 ? 1 : -1, cut = [0, 0.5];
    const fixed = cut.map((k, i) => { const m = b.F[Math.min(b.F.length - 1, Math.floor(b.F.length * (i ? 0.85 : 0.42)))], r = air ? 26 : m.mode === 'foot' ? 4.5 : 9.5, c = V(m.p[0] + Math.sin(m.yaw) * r * 0.7 - Math.cos(m.yaw) * r * side * (i ? -1 : 1), Math.max(1.1, m.p[1] + (air ? -5 : i ? 2.6 : 0.9)), m.p[2] + Math.cos(m.yaw) * r * 0.7 + Math.sin(m.yaw) * r * side * (i ? -1 : 1)); return P.cine.clear(c, V(...m.p)); });
    P.cine.play({ lock: true, puppet: true, tag: `WIEDERHOLUNG · ${b.name}`, end: () => { for (const [o, [v, a, q]] of was) { o.visible = v; o.position.copy(a); o.quaternion.copy(q); } figs.forEach((f, i) => { f.root.visible = fw[i][0]; f.root.position.copy(fw[i][1]); f.root.rotation.y = fw[i][2]; }); this.playing = false; done(); },
      shots: [{ t: dur / 0.55, k: 0, tick: (dt, u) => {
        s = b.F[0].t + u * dur; let i = 0; while (i < b.F.length - 2 && b.F[i + 1].t < s) i++; const A = b.F[i], B = b.F[i + 1], k = Math.max(0, Math.min(1, (s - A.t) / (B.t - A.t || 1))), mix = (x, y) => x + (y - x) * k;
        for (const o of all) o.visible = false; const M = new Map(B.O.map((q) => [q[0], q]));
        for (const a of A.O) { const c = M.get(a[0]) || a, o = a[0]; o.visible = true; o.position.set(mix(a[1], c[1]), mix(a[2], c[2]), mix(a[3], c[3])); q1.set(a[4], a[5], a[6], a[7]); q2.set(c[4], c[5], c[6], c[7]); o.quaternion.copy(q1.slerp(q2, k)); }
        for (const f of figs) f.root.visible = false; const N = new Map(B.G.map((q) => [q[0], q])); for (const a of A.G) { const c = N.get(a[0]) || a, f = a[0]; f.root.visible = true; f.root.position.set(mix(a[1], c[1]), mix(a[2], c[2]), mix(a[3], c[3])); f.root.rotation.y = a[4] + wrap(c[4] - a[4]) * k; f.animate(dt * 0.55, a[5], a[6]); }
        P.traffic.cars.forEach((c, j) => { const a = A.T[j], d = B.T[j]; if (!a || !d) return; const jump = Math.hypot(a[0] - d[0], a[1] - d[1]) > 8; c.pos.set(jump ? a[0] : mix(a[0], d[0]), 0, jump ? a[1] : mix(a[1], d[1])); c.yaw = a[2] + wrap(d[2] - a[2]) * k; c.rp = c.pos.clone(); c.ry = c.yaw; });
        p.set(mix(A.p[0], B.p[0]), mix(A.p[1], B.p[1]), mix(A.p[2], B.p[2])); P.traffic.draw(0, p); C.heli.model.turn(dt, 1); for (const h of P.helis) h.model.turn(dt, 1);
      }, cam: (u, o) => { const i = u < cut[1] ? 0 : 1, c = fixed[i]; o.pos.copy(c); o.look.set(p.x, p.y + (air ? 1.5 : 0.8), p.z); const d = c.distanceTo(p); o.fov = Math.max(20, Math.min(62, 2 * Math.atan((air ? 11 : 5.2) / d) * 57.3)); } }] });
  }
}
export { ease };
