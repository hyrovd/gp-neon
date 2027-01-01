import * as THREE from 'three';
import { N, roadLine, PITCH } from './City.js?v=20270101230446';
import { echtAn, echtAuto, echtRad } from './Modelle.js?v=20270101230446';
import { TYPEN, alltag, autoLack, ALLTAG_LACK } from './Alltag.js?v=20270101230446';

// Stadtverkehr: einfache Autos (Kleinwagen, Taxis, Lieferwagen) fahren auf der rechten Spur (Rechtsverkehr),
// biegen an Kreuzungen zufällig ab und bremsen vor Hindernissen. Zwei Zeichen-Aufträge für alle
// (Karosserie + Lichter als InstancedMesh). Rammt man sie, schleudern sie weg.

const LANE = -4.4;   // minus = rechts in Fahrtrichtung
const R = 1.15;   // Kollisionskreis (2 pro Auto)

// Wie oft welche Form fährt (Nummern aus Alltag.js); 't' = Taxi mit Schild
const MIX = [[0, 5], [1, 3], [2, 5], [3, 4], [4, 2], [5, 2], [6, 2], [7, 5], [8, 3], ['t', 4]], MIX_LOW = [[0, 5], [2, 4], [7, 4], [8, 2]], G = new Map();
const MIX_ECHT = [[0, 5], [1, 2], [2, 5], [3, 4], [4, 2], [5, 4], [6, 2], [7, 5], [8, 2], [9, 3], [10, 2], [11, 3], [12, 1], [13, 3], [14, 1], [15, 1], [16, 1], ['t', 4]];
function geo(k, fein, opt) { const e = echtAuto(k, fein, opt); if (e) return e; const n = `${k}-${fein}`; if (!G.has(n)) G.set(n, alltag(k === 't' ? 0 : k, fein, { ...opt, taxi: k === 't' })); return G.get(n); }
const teilen = (g) => { const n = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) n.setAttribute(k, a); if (g.index) n.setIndex(g.index); return n; };   // gleiche Daten, eigenes Rad-Attribut

export class Traffic {
  constructor(city, count = 44) {
    this.city = city;
    this.group = new THREE.Group();
    this.cars = [];
    const low = city.quality === 'low', mat = autoLack(), matN = low ? mat : autoLack({ rollt: true }), lm = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), glas = low ? null : new THREE.MeshStandardMaterial({ color: '#0b1218', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.62, envMapIntensity: 1.6 });
    lm.onBeforeCompile = (q) => { q.vertexShader = q.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nif (color.b < 0.5) vColor *= instanceColor;\n#endif'); }; lm.customProgramCacheKey = () => 'bremslicht'; if (echtAn()) Object.assign(lm, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });   // nur rote Leuchten werden beim Bremsen heller
    // je Form: genaues Modell (nah), einfaches (weit), Licht und Scheiben. Nur was gerade fährt, wird gezeichnet
    const mix = low ? MIX_LOW : echtAn() ? MIX_ECHT : MIX, sum = mix.reduce((q, [, n]) => q + n, 0), sets = new Map(), inst = (g, m) => { const q = new THREE.InstancedMesh(g, m, count); q.frustumCulled = false; q.count = 0; this.group.add(q); return q; };
    const setOf = (k) => { if (sets.has(k)) return sets.get(k); const f = geo(k, low || city.quality === 'medium' ? 1 : 2, { licht: true, innen: !low }), w = geo(k, 0, { licht: true }), g = teilen(f.auto), t = { R: echtRad(k) || TYPEN[k === 't' ? 0 : k].wheelR, n: 0, nb: 0, nl: 0 }; g.computeBoundingBox(); { const { min, max } = g.boundingBox; t.kreise = [max.z - R, (min.z + max.z) / 2, min.z + R]; }   /* so lang wie das Auto wirklich ist */ if (!low) g.setAttribute('aRoll', t.roll = new THREE.InstancedBufferAttribute(new Float32Array(count), 1)); t.body = inst(g, matN); t.low = inst(w.auto, mat); t.lights = inst(f.licht, lm); t.glas = f.glas ? inst(f.glas, glas) : null; if (t.glas) t.glas.renderOrder = 2; t.body.castShadow = true; for (const q of [t.body, t.low, t.lights, t.glas]) if (q) { q.userData.vorab = true; if (q !== t.glas) q.setColorAt(0, new THREE.Color(1, 1, 1)); } sets.set(k, t); return t; };
    const col = new THREE.Color();
    for (let k = 0; k < count; k++) {
      let r = Math.random() * sum, typ = mix[0][0]; for (const [q, n] of mix) { if ((r -= n) < 0) { typ = q; break; } }
      const set = setOf(typ), van = [8, 14, 16].includes(typ), hue = col.set(typ === 't' ? '#f0b81a' : van && Math.random() < 0.6 ? '#eceef0' : ALLTAG_LACK[Math.floor(Math.random() * ALLTAG_LACK.length)]).clone();
      this.cars.push({ typ, hue, set, van, speed: 10 + Math.random() * 5, v: 0, pos: new THREE.Vector3(), yaw: 0, knock: null, sleep: false, roll: 0, brems: 1 });
    }
    this.sets = [...sets.values()]; this.teile = (k) => ({ ...geo(k, low || city.quality === 'medium' ? 1 : 2, { licht: true, innen: !low }), lack: matN, leuchte: lm, scheibe: glas });   // Form und Lack für ein einzelnes echtes Auto (Klau.js)
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(1, 1, 1); this.up = new THREE.Vector3(0, 1, 0); this.bl = new THREE.Color();
  }

  // auf eine zufällige Straße setzen, mindestens minD vom Punkt p entfernt
  #spawn(c, p, minD = 0, maxD = 1e9) {
    const n = this.city.net;
    if (n) {
      for (let t = 0; t < 30; t++) {
        const q = n.randomSpot(8);
        c.e = q.e; c.s = q.s; c.dir = Math.random() < 0.5 ? 1 : -1; c.lat = c.dir * Math.min(2.6, c.e.w * 0.24);
        this.#toWorld(c);
        const d = p ? c.pos.distanceTo(p) : 1e9;
        if (d >= minD && d <= maxD) break;
      }
      c.knock = null; c.sleep = false; c.v = c.speed;
      return;
    }
    for (let t = 0; t < 40; t++) {
      c.axis = Math.random() < 0.5 ? 0 : 1;
      c.line = Math.floor(Math.random() * (N + 1));
      c.dir = Math.random() < 0.5 ? 1 : -1;
      // irgendwo zwischen zwei Kreuzungen
      const seg = Math.floor(Math.random() * N);
      c.s = roadLine(seg) + 15 + Math.random() * (PITCH - 30);
      this.#toWorld(c);
      const d = p ? c.pos.distanceTo(p) : 1e9;
      if (d >= minD && d <= maxD) break;
    }
    c.knock = null; c.sleep = false; c.v = c.speed; c.lat = c.dir * LANE;
  }

  #toWorld(c) {
    if (c.e) { const p = this.city.net.at(c.e, c.s, c.lat); c.pos.set(p.x, 0, p.z); c.yaw = p.yaw + (c.dir > 0 ? 0 : Math.PI); return; }
    const off = c.lat ?? c.dir * LANE;
    if (c.axis === 0) { c.pos.set(roadLine(c.line) + off, 0, c.s); c.yaw = c.dir > 0 ? 0 : Math.PI; }
    else { c.pos.set(c.s, 0, roadLine(c.line) - off); c.yaw = c.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
  }

  nimm(c, p) { this.#spawn(c, p, 170, 380); c.rp = null; c.halt = 0; }   // geklaut: dafür fährt woanders ein neues los

  reset(p) {
    for (const c of this.cars) this.#spawn(c, p, 40, 500);
  }

  // others: Autos mit Physik (Spieler, Polizei) -> Rückgabe: stärkster Aufprall pro Auto
  update(dt, others, player) {
    const hits = new Map();
    const pp = player.physics.position, C = this.city;
    // Spieler im Zimmer, im Skipark oder weit draußen: keine Straße in Reichweite, der Verkehr wartet einfach (sonst sucht jedes Auto in jedem Bild vergeblich einen Platz)
    if (C.net && C.w && Math.max(C.ox - pp.x, pp.x - C.ox - C.w * C.cell, C.oz - pp.z, pp.z - C.oz - C.h * C.cell) > 420) return hits;
    const walk = player.isWalker ? player.physics.position : null;   // Autos halten für Fußgänger
    for (const c of this.cars) {
      if (c.knock) {
        // nach einem Crash: rutscht und dreht sich, bleibt dann stehen; weit weg -> neu einsetzen
        const kn = c.knock;
        kn.t -= dt;
        c.pos.x += kn.vx * dt; c.pos.z += kn.vz * dt;
        const f = Math.exp(-2.2 * dt); kn.vx *= f; kn.vz *= f; kn.spin *= f;
        c.yaw += kn.spin * dt;
        this.#houses(c, kn);
        if (kn.t < 0 && c.pos.distanceTo(pp) > 90) this.#spawn(c, pp, 160, 380);
        continue;
      }
      // weit weg vom Spieler -> näher wieder einsetzen (Verkehr immer um dich herum)
      if (c.pos.distanceTo(pp) > 420) { this.#spawn(c, pp, 170, 380); continue; }
      // Hindernis vor mir? (Spieler, Polizei, anderer Verkehr)
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      let block = false; if (c.halt > 0) { c.halt -= dt; block = true; c.v = Math.max(0, c.v - 7 * dt); }   // jemand steht an der Tür: scharf bremsen
      const check = (x, z) => {
        const dx = x - c.pos.x, dz = z - c.pos.z, a = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
        return a > 2 && a < 9 + c.v * 0.6 && lat < 2.4;
      };
      c.pass = null;
      for (const o of others) if (!o.sleep && !o.curb && check(o.physics.position.x, o.physics.position.z)) {
        if (c.e && Math.abs(o.physics.speed) < 1.5 && (o.still = (o.still || 0) + dt) > 0.8) { c.pass = o.physics.position; continue; }   // steht da herum -> daran vorbei
        if (Math.abs(o.physics.speed) >= 1.5) o.still = 0;
        block = true; break;
      }
      c.passT = c.pass ? 2.2 : Math.max(0, (c.passT || 0) - dt); if (c.pass) c.passAt = c.pass;
      if (!block && walk && check(walk.x, walk.z)) block = true;
      if (!block) for (const o of this.cars) if (o !== c && !o.sleep && check(o.pos.x, o.pos.z)) { block = true; break; }
      if (this.city.net) { this.#netStep(c, dt, block); continue; }
      // Baustelle / Laster in meiner Spur voraus -> auf die andere Spur ausweichen
      const base = c.dir * LANE, c0 = roadLine(c.line);
      let tgt = base, near = 1e9;
      for (const o of this.city.obstacles) {
        if (o.axis !== c.axis || o.line !== c.line) continue;
        const lo = c.axis === 0 ? o.z0 : o.x0, hi = c.axis === 0 ? o.z1 : o.x1;
        const ahead = c.dir > 0 ? lo - c.s : c.s - hi;
        if (ahead < -3 || ahead > 28 || ahead >= near) continue;
        near = ahead;
        const [a, b] = c.axis === 0 ? [o.x0 - c0, o.x1 - c0] : [-(o.z1 - c0), -(o.z0 - c0)];
        tgt = base > a - 1.6 && base < b + 1.6 ? -base : base;
      }
      c.lat += Math.max(-7 * dt, Math.min(7 * dt, tgt - c.lat));
      const want = block ? 0 : Math.abs(tgt - c.lat) > 0.5 || near < 28 ? Math.min(c.speed, 8) : c.speed;
      c.v += Math.max(-9 * dt, Math.min(3 * dt, want - c.v));
      const prev = c.s;
      c.s += c.v * dt * c.dir;
      // über eine Kreuzung gefahren? Dort evtl. abbiegen
      for (let k = 0; k <= N; k++) {
        const L = roadLine(k) + (c.axis === 0 ? -1 : 1) * 0;   // Mitte der Querstraße
        if ((prev - L) * (c.s - L) > 0) continue;
        // Spur der Querstraße: wo stehe ich quer gerade?
        const r = Math.random();
        const atEdge = (c.dir > 0 && k === N) || (c.dir < 0 && k === 0);
        if (r < 0.62 && !atEdge) break;   // geradeaus
        // abbiegen: neue Achse = Querstraße k
        const cross = c.axis === 0 ? c.pos.x : c.pos.z;    // aktuelle Querposition
        const oldLine = c.line;
        const turnDirs = [];
        if (oldLine < N) turnDirs.push(1);
        if (oldLine > 0) turnDirs.push(-1);
        const nd = turnDirs[Math.floor(Math.random() * turnDirs.length)] || -c.dir;
        c.axis = 1 - c.axis;
        c.line = k;
        c.dir = nd;
        c.s = cross + nd * 2;
        c.lat = nd * LANE;
        c.v *= 0.6;
        break;
      }
      this.#toWorld(c);
    }
    // Zusammenstöße mit Spieler / Polizei
    for (const o of others) {
      if (o.sleep) continue;
      const ph = o.physics, p = ph.position;
      for (const c of this.cars) {
        const dx0 = c.pos.x - p.x, dz0 = c.pos.z - p.z;
        if (dx0 * dx0 + dz0 * dz0 > 49) continue;
        const cf = [Math.sin(c.yaw), Math.cos(c.yaw)];
        let best = null, depth = 0;
        for (const a of c.set.kreise) for (const b of [1.4, 0, -1.4]) {
          const ax = c.pos.x + cf[0] * a, az = c.pos.z + cf[1] * a, bx = p.x + ph.forward.x * b, bz = p.z + ph.forward.z * b;
          const dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz);
          if (d < R + 0.95 && R + 0.95 - d > depth) { depth = R + 0.95 - d; best = [dx / (d || 1), dz / (d || 1)]; }
        }
        if (!best) continue;
        const [nx, nz] = best;
        const cv = c.knock ? [c.knock.vx, c.knock.vz] : [cf[0] * c.v, cf[1] * c.v];
        const rel = (ph.velocity.x - cv[0]) * nx + (ph.velocity.z - cv[1]) * nz;
        // auseinanderschieben (der Verkehr gibt mehr nach – leichter)
        c.pos.x += nx * depth * 0.7; c.pos.z += nz * depth * 0.7;
        p.x -= nx * depth * 0.3; p.z -= nz * depth * 0.3;
        if (rel > 0) {
          ph.velocity.x -= nx * rel * 0.45; ph.velocity.z -= nz * rel * 0.45;
          ph.speed = ph.velocity.dot(ph.forward);
          c.knock = { vx: ph.velocity.x * 0.7 + nx * rel * 0.8, vz: ph.velocity.z * 0.7 + nz * rel * 0.8, spin: (Math.random() - 0.5) * rel * 0.5, t: 3 };
          c.v = 0;
          hits.set(o, Math.max(hits.get(o) || 0, rel));
        }
      }
    }
    this.draw(dt, pp);
    return hits;
  }

  draw(dt, pp) {
    for (const c of this.cars) {
      // weich nachziehen (beim Abbiegen springt die Spur sonst)
      if (!c.rp || c.rp.distanceTo(c.pos) > 12) { c.rp = c.pos.clone(); c.ry = c.yaw; }
      const k = Math.min(1, dt * 6);
      c.rp.lerp(c.pos, k);
      c.ry += Math.atan2(Math.sin(c.yaw - c.ry), Math.cos(c.yaw - c.ry)) * k;
      this.q.setFromAxisAngle(this.up, c.ry);
      this.m.compose(c.rp, this.q, this.s);
      // nah: genaues Modell, weiter weg: einfaches (gleiche Form, viel weniger Dreiecke), sehr weit: gar nicht
      const s = c.set, d2 = (c.pos.x - pp.x) ** 2 + (c.pos.z - pp.z) ** 2;
      if (d2 > 360000) continue;
      // Räder rollen, Bremslicht geht beim Langsamerwerden an
      const steht = c.knock ? 0 : c.v, br = c.knock || steht < 0.4 || steht < (c.v0 ?? steht) - dt * 1.2; c.v0 = steht; c.roll = (c.roll + steht / s.R * dt) % 6.2832; c.brems += ((br ? 2.4 : 0.7) - c.brems) * Math.min(1, dt * 10);
      s.lights.setMatrixAt(s.nb + s.nl, this.m); s.lights.setColorAt(s.nb + s.nl, this.bl.setScalar(c.brems));
      if (d2 < 4200) { if (s.roll) s.roll.array[s.nb] = c.roll; s.glas?.setMatrixAt(s.nb, this.m); s.body.setMatrixAt(s.nb, this.m); s.body.setColorAt(s.nb++, c.hue); } else { s.low.setMatrixAt(s.nl, this.m); s.low.setColorAt(s.nl++, c.hue); }
    }
    for (const s of this.sets) {
      s.body.count = s.nb; s.low.count = s.nl; s.lights.count = s.nb + s.nl; if (s.glas) s.glas.count = s.nb; if (s.roll) s.roll.needsUpdate = s.nb > 0; s.nb = s.nl = 0;
      for (const m of [s.body, s.low, s.lights, s.glas]) if (m) { m.visible = m.count > 0; if (!m.count) continue; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }   // Autotyp ohne Auto in der Nähe: gar nicht zeichnen
    }
  }

  // neues Straßennetz: Spur halten, an Kreuzungen weiterfahren oder abbiegen, vor Kurven langsamer
  #netStep(c, dt, block) {
    const n = this.city.net, e = c.e, base = c.dir * Math.min(2.6, e.w * 0.24);
    let tgt = base, near = 1e9;
    for (const o of this.city.obstacles) {
      if (o.e !== e) continue;
      const ahead = c.dir > 0 ? o.s0 - c.s : c.s - o.s1;
      if (ahead < -4 || ahead > 26 || ahead >= near) continue;
      near = ahead; tgt = Math.sign(base) === o.side ? -base : base;
    }
    if (c.passT > 0 && c.passAt) {   // neben dem stehenden Auto vorbei (auf der Seite mit mehr Platz)
      const p = n.at(e, c.s), l = (c.passAt.x - p.x) * -p.dz + (c.passAt.z - p.z) * p.dx, lim = e.w / 2 - 1.1;
      tgt = l > 0 ? Math.max(-lim, l - 3.1) : Math.min(lim, l + 3.1); near = 20;
    }
    c.lat += Math.max(-6 * dt, Math.min(6 * dt, tgt - c.lat)) * Math.min(1, 0.25 + c.v / 4);
    const rest = c.dir > 0 ? e.len - c.s : c.s, y2 = n.at(e, c.s + c.dir * Math.min(12, rest)).yaw + (c.dir > 0 ? 0 : Math.PI);
    const bend = Math.abs(Math.atan2(Math.sin(y2 - c.yaw), Math.cos(y2 - c.yaw)));
    let want = block ? 0 : near < 26 ? 7 : c.speed;
    if (rest < 14 || bend > 0.35) want = Math.min(want, 7);
    c.v += Math.max(-9 * dt, Math.min(3 * dt, want - c.v));
    c.s += c.v * dt * c.dir;
    if (c.s <= 0 || c.s >= e.len) {
      const nd = c.dir > 0 ? e.b : e.a, over = c.dir > 0 ? c.s - e.len : -c.s, o = n.adj[nd].filter((q) => q.e !== e);
      const q = o.length ? o[Math.floor(Math.random() * o.length)] : { e };
      c.e = q.e; c.dir = q.e.a === nd ? 1 : -1; c.s = c.dir > 0 ? over : q.e.len - over;
      c.lat = c.dir * Math.min(2.6, q.e.w * 0.24);
    }
    this.#toWorld(c);
  }

  // gerammtes Auto prallt von Häusern ab
  #houses(c, kn) {
    if (this.city.push) {
      const h = this.city.push(c.pos.x, c.pos.z, 1.2);
      if (h) { c.pos.x += h.nx * h.depth; c.pos.z += h.nz * h.depth; const into = -(kn.vx * h.nx + kn.vz * h.nz); if (into > 0) { kn.vx += h.nx * into * 1.3; kn.vz += h.nz * into * 1.3; } }
      return;
    }
    for (const b of this.city.near(c.pos.x, c.pos.z)) {
      const px = Math.max(b.x0, Math.min(c.pos.x, b.x1)), pz = Math.max(b.z0, Math.min(c.pos.z, b.z1));
      const dx = c.pos.x - px, dz = c.pos.z - pz, d = Math.hypot(dx, dz);
      if (d < 1.2 && d > 1e-4) {
        c.pos.x += dx / d * (1.2 - d); c.pos.z += dz / d * (1.2 - d);
        const into = -(kn.vx * dx + kn.vz * dz) / d;
        if (into > 0) { kn.vx += dx / d * into * 1.3; kn.vz += dz / d * into * 1.3; }
      }
    }
  }
}
