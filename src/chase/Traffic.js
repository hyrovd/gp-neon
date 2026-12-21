import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { N, roadLine, PITCH } from './City.js?v=20261221211652';

// Stadtverkehr: einfache Autos (Kleinwagen, Taxis, Lieferwagen) fahren auf der LINKEN Spur (wie in Japan),
// biegen an Kreuzungen zufällig ab und bremsen vor Hindernissen. Zwei Zeichen-Aufträge für alle
// (Karosserie + Lichter als InstancedMesh). Rammt man sie, schleudern sie weg.

const LANE = 4.4;
const COLORS = ['#e8e8ec', '#1c1d22', '#9aa0aa', '#b3261e', '#1f4fa8', '#d9b02a', '#2e7d4f', '#f2f2f2', '#5a2a7a', '#ff8a1e'];
const R = 1.15;   // Kollisionskreis (2 pro Auto)

function boxGeo(w, h, l, x, y, z, col) {
  const g = new THREE.BoxGeometry(w, h, l);
  g.translate(x, y, z);
  const c = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < c.length; i += 3) { c[i] = col[0]; c[i + 1] = col[1]; c[i + 2] = col[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

function carGeometry() {
  const W = [1, 1, 1], G = [0.05, 0.06, 0.08], T = [0.03, 0.03, 0.03];
  return mergeGeometries([
    boxGeo(1.78, 0.62, 4.2, 0, 0.6, 0, W),          // Karosserie
    boxGeo(1.6, 0.56, 2.1, 0, 1.18, -0.25, W),      // Dach
    boxGeo(1.62, 0.44, 2.0, 0, 1.15, -0.25, G),     // Fenster (dunkel, etwas breiter -> sichtbar)
    boxGeo(1.84, 0.5, 0.7, 0, 0.36, 1.35, T),       // Räder vorne
    boxGeo(1.84, 0.5, 0.7, 0, 0.36, -1.35, T),      // Räder hinten
  ]);
}

function lightGeometry() {
  const H = [2.4, 2.3, 2.0], Rr = [2.6, 0.1, 0.08];
  return mergeGeometries([
    boxGeo(0.4, 0.14, 0.05, -0.6, 0.72, 2.11, H), boxGeo(0.4, 0.14, 0.05, 0.6, 0.72, 2.11, H),
    boxGeo(0.42, 0.12, 0.05, -0.62, 0.74, -2.11, Rr), boxGeo(0.42, 0.12, 0.05, 0.62, 0.74, -2.11, Rr),
  ]);
}

export class Traffic {
  constructor(city, count = 44) {
    this.city = city;
    this.group = new THREE.Group();
    this.cars = [];
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.4 });
    this.body = new THREE.InstancedMesh(carGeometry(), mat, count);
    this.body.castShadow = true;
    this.lights = new THREE.InstancedMesh(lightGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), count);
    this.body.frustumCulled = this.lights.frustumCulled = false;
    const col = new THREE.Color();
    for (let k = 0; k < count; k++) {
      const taxi = Math.random() < 0.18, van = !taxi && Math.random() < 0.2;
      this.body.setColorAt(k, col.set(taxi ? (Math.random() < 0.5 ? '#f2c21b' : '#2f9a5a') : COLORS[Math.floor(Math.random() * COLORS.length)]));
      const c = { k, van, speed: 10 + Math.random() * 5, v: 0, pos: new THREE.Vector3(), yaw: 0, knock: null, sleep: false };
      this.cars.push(c);
    }
    this.group.add(this.body, this.lights);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(1, 1, 1); this.up = new THREE.Vector3(0, 1, 0);
  }

  // auf eine zufällige Straße setzen, mindestens minD vom Punkt p entfernt
  #spawn(c, p, minD = 0, maxD = 1e9) {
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
    const pp = player.physics.position;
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
      for (const o of others) if (!o.sleep && check(o.physics.position.x, o.physics.position.z)) { block = true; break; }
      if (!block) for (const o of this.cars) if (o !== c && !o.sleep && check(o.pos.x, o.pos.z)) { block = true; break; }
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
    // Zeichnen
    for (const c of this.cars) {
      // weich nachziehen (beim Abbiegen springt die Spur sonst)
      if (!c.rp || c.rp.distanceTo(c.pos) > 12) { c.rp = c.pos.clone(); c.ry = c.yaw; }
      const k = Math.min(1, dt * 6);
      c.rp.lerp(c.pos, k);
      c.ry += Math.atan2(Math.sin(c.yaw - c.ry), Math.cos(c.yaw - c.ry)) * k;
      this.q.setFromAxisAngle(this.up, c.ry);
      this.s.set(1, c.van ? 1.3 : 1, c.van ? 1.12 : 1);
      this.m.compose(c.rp, this.q, this.s);
      this.body.setMatrixAt(c.k, this.m);
      this.lights.setMatrixAt(c.k, this.m);
    }
    this.body.instanceMatrix.needsUpdate = true;
    this.lights.instanceMatrix.needsUpdate = true;
    return hits;
  }

  // gerammtes Auto prallt von Häusern ab
  #houses(c, kn) {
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
