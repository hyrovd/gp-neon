import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { N, roadLine, PITCH } from './City.js?v=20261228194806';
import { SHAPES, buildShell, buildWheel, colored, section, lerpT } from './CarLoft.js?v=20261228194806';

// Stadtverkehr: einfache Autos (Kleinwagen, Taxis, Lieferwagen) fahren auf der LINKEN Spur (wie in Japan),
// biegen an Kreuzungen zufällig ab und bremsen vor Hindernissen. Zwei Zeichen-Aufträge für alle
// (Karosserie + Lichter als InstancedMesh). Rammt man sie, schleudern sie weg.

const LANE = 4.4;
const COLORS = ['#e8e8ec', '#1c1d22', '#9aa0aa', '#b3261e', '#1f4fa8', '#d9b02a', '#2e7d4f', '#f2f2f2', '#5a2a7a', '#ff8a1e'];
const R = 1.15;   // Kollisionskreis (2 pro Auto)

// zwei Formen (Limousine, Geländewagen/Van), niedrige Auflösung, alles in einer Geometrie mit Eckfarben
function carGeometry(shape, far = false) {
  const P = SHAPES[shape], B = buildShell(P, far ? 0.2 : 0.5), [zr, zf] = P.L, add = (m, g, x, y, z) => (B[m] ||= []).push(g.translate(x, y, z));
  for (const s of [1, -1]) {
    P.wheelZ.forEach((z, i) => { if (far) { add('tyre', new THREE.CylinderGeometry(P.wheelR, P.wheelR, P.tyreW[i], 10).rotateZ(Math.PI / 2), s * P.track, P.wheelR, z); add('rim', new THREE.CircleGeometry(P.wheelR * 0.7, 8).rotateY(s * Math.PI / 2), s * (P.track + P.tyreW[i] / 2 + 0.005), P.wheelR, z); } else for (const [m, l] of Object.entries(buildWheel(P.wheelR, P.tyreW[i], s, { spokes: 5, twin: false, detail: 0.4 }))) for (const g of l) add(m, g, s * P.track, P.wheelR, z); });
    add('pillar', new THREE.BoxGeometry(0.16, 0.12, 0.12), s * P.W * 1.0, lerpT(P.hood, 0.6) + 0.12, P.cab.side[1] - 0.05);
    add('hole', new THREE.BoxGeometry(0.02, 0.5, 0.012), s * (section(P, P.cab.bpillar, 0.3)[0] + 0.002), 0.62, P.cab.bpillar);
    add('chrome', new THREE.BoxGeometry(0.02, 0.025, 0.14), s * (section(P, -0.4, 0.42)[0] + 0.01), section(P, -0.4, 0.42)[1], -0.4);
  }
  add('hole', new THREE.BoxGeometry(P.W * 1.1, 0.16, 0.05), 0, lerpT(P.sill, zf) + 0.16, zf + 0.03);
  add('hole', new THREE.BoxGeometry(P.W * 1.5, 0.12, 0.08), 0, lerpT(P.sill, zr) + 0.05, zr);
  add('plate', new THREE.BoxGeometry(0.48, 0.11, 0.02), 0, lerpT(P.sill, zr) + 0.24, zr - 0.04);
  return colored(B, { paint: [1, 1, 1], black: [0.02, 0.02, 0.025], pillar: [0.015, 0.016, 0.02], hole: [0.008, 0.008, 0.01], glass: [0.02, 0.028, 0.036], tyre: [0.02, 0.02, 0.022], rim: [0.5, 0.52, 0.56], cap: [0.3, 0.3, 0.32], disc: [0.2, 0.2, 0.21], chrome: [0.7, 0.72, 0.75], plate: [0.8, 0.8, 0.76] });
}

function lightGeometry(shape) {
  const P = SHAPES[shape], [zr, zf] = P.L, L = [];
  for (const s of [1, -1]) { L.push([new THREE.BoxGeometry(0.32, 0.1, 0.05), s * P.W * 0.62, lerpT(P.hood, zf) - 0.09, zf + 0.012, [2.4, 2.3, 2.0]]); L.push([new THREE.BoxGeometry(0.34, 0.1, 0.05), s * P.W * 0.62, lerpT(P.hood, zr) - 0.12, zr - 0.02, [2.4, 0.08, 0.07]]); }
  return mergeGeometries(L.map(([g, x, y, z, c]) => { g.translate(x, y, z); g.deleteAttribute('uv'); const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set(c, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }));
}

export class Traffic {
  constructor(city, count = 44) {
    this.city = city;
    this.group = new THREE.Group();
    this.cars = [];
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.25 }), lm = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    // [Limousinen, Geländewagen]: je ein Zeichen-Auftrag für Karosserie und Licht
    this.sets = ['sedan', 'suv'].map((k) => { const body = new THREE.InstancedMesh(carGeometry(k), mat, count), low = new THREE.InstancedMesh(carGeometry(k, true), mat, count), lights = new THREE.InstancedMesh(lightGeometry(k), lm, count); body.castShadow = true; body.frustumCulled = low.frustumCulled = lights.frustumCulled = false; this.group.add(body, low, lights); return { body, low, lights, n: 0, nb: 0, nl: 0 }; });
    const col = new THREE.Color();
    for (let k = 0; k < count; k++) {
      const taxi = Math.random() < 0.18, van = !taxi && Math.random() < 0.2;
      const set = this.sets[van ? 1 : 0], slot = set.n++;
      const hue = col.set(taxi ? (Math.random() < 0.5 ? '#f2c21b' : '#2f9a5a') : COLORS[Math.floor(Math.random() * COLORS.length)]).clone();
      set.body.setColorAt(slot, hue); set.low.setColorAt(slot, hue);
      const c = { hue, set, van, speed: 10 + Math.random() * 5, v: 0, pos: new THREE.Vector3(), yaw: 0, knock: null, sleep: false };
      this.cars.push(c);
    }
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(1, 1, 1); this.up = new THREE.Vector3(0, 1, 0);
  }

  // auf eine zufällige Straße setzen, mindestens minD vom Punkt p entfernt
  #spawn(c, p, minD = 0, maxD = 1e9) {
    const n = this.city.net;
    if (n) {
      for (let t = 0; t < 30; t++) {
        const q = n.randomSpot(8);
        c.e = q.e; c.s = q.s; c.dir = Math.random() < 0.5 ? 1 : -1; c.lat = -c.dir * Math.min(2.6, c.e.w * 0.24);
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
      let block = false;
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
        for (const a of [1.3, -1.3]) for (const b of [1.9, 0, -1.9]) {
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
      s.lights.setMatrixAt(s.nb + s.nl, this.m);
      if (d2 < 4200) { s.body.setMatrixAt(s.nb, this.m); s.body.setColorAt(s.nb++, c.hue); } else { s.low.setMatrixAt(s.nl, this.m); s.low.setColorAt(s.nl++, c.hue); }
    }
    for (const s of this.sets) {
      s.body.count = s.nb; s.low.count = s.nl; s.lights.count = s.nb + s.nl; s.nb = s.nl = 0;
      s.body.instanceMatrix.needsUpdate = s.low.instanceMatrix.needsUpdate = s.lights.instanceMatrix.needsUpdate = true;
      // Autotyp, den der Zufall nie gewählt hat: hat keine Farbliste
      if (s.body.instanceColor) s.body.instanceColor.needsUpdate = s.low.instanceColor.needsUpdate = true;
    }
  }

  // neues Straßennetz: Spur halten, an Kreuzungen weiterfahren oder abbiegen, vor Kurven langsamer
  #netStep(c, dt, block) {
    const n = this.city.net, e = c.e, base = -c.dir * Math.min(2.6, e.w * 0.24);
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
      c.lat = -c.dir * Math.min(2.6, q.e.w * 0.24);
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
