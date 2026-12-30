import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fotoStoff, fotoNr } from '../utils/foto.js?v=20261231001257';

// Boot fahren + Polizeiboote (nur in Städten mit Hafen: city.docks). Das Boot verhält sich für die Verfolgungsjagd wie ein Auto (.physics).
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const SITZ = new THREE.Vector3(), LEVEL = -1.55;   // Wasserhöhe

// Rumpf in Schnitten vom Heck zum Bug: [z, halbe Breite, Kiel, Knick, Oberkante]
const SPANT = [[-3.5, 1.1, -0.34, -0.12, 0.52], [-2, 1.2, -0.38, -0.12, 0.54], [-0.4, 1.22, -0.39, -0.1, 0.57], [0.9, 1.14, -0.37, -0.04, 0.63], [1.8, 0.93, -0.3, 0.06, 0.69], [2.6, 0.62, -0.16, 0.2, 0.76], [3.15, 0.32, 0.06, 0.38, 0.81], [3.5, 0.03, 0.42, 0.6, 0.85]];
const BODEN = 0.2, BUG = 0.9;   // Boden im Boot, Beginn vom Vordeck
export function buildBoat({ hull = '#f4f6f8', stripe = '#e0342b', police = false } = {}) {
  const G = new THREE.Group(), parts = [], add = (g, c, foto = null, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    g = g.index ? g.toNonIndexed() : g; if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); const k = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(fotoNr(g, 'stadt', foto)); };
  const bx = (w, h, d, x, y, z, c, foto, rx, ry, rz) => add(new THREE.BoxGeometry(w, h, d), c, foto, x, y, z, rx, ry, rz), rohr = (r, l, x, y, z, c, rx = 0, rz = 0) => add(new THREE.CylinderGeometry(r, r, l, 10), c, null, x, y, z, rx, 0, rz);
  // Band zwischen zwei Linien, die vom Heck zum Bug laufen
  const band = (S, f, g, c, foto) => { const p = [], ix = []; S.forEach((s, i) => { p.push(...f(s), ...g(s)); if (i) { const a = i * 2; ix.push(a - 2, a - 1, a, a - 1, a + 1, a); } }); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(ix); q.computeVertexNormals(); add(q, c, foto); };
  const mitte = (s) => s[3] + (s[4] - s[3]) * 0.5, innen = (s) => Math.max(0, s[1] - 0.13), hinten = SPANT.filter((s) => s[0] <= BUG), vorn = SPANT.filter((s) => s[0] >= BUG);
  for (const q of [1, -1]) {
    const L = (w, y) => (s) => [q * w(s), y(s), s[0]], paar = (S, a, b, c, foto) => (q > 0 ? band(S, b, a, c, foto) : band(S, a, b, c, foto)), kiel = L(() => 0, (s) => s[2]), knick = L((s) => s[1] * 0.84, (s) => s[3]), mi = L((s) => s[1] * 0.955, mitte), ob = L((s) => s[1], (s) => s[4]), sch = L((s) => s[1] + 0.025, (s) => s[4] - 0.02), rand = L(innen, (s) => s[4] + 0.03);
    paar(SPANT, kiel, knick, police ? '#1b2233' : '#8f2a22'); paar(SPANT, knick, mi, hull); paar(SPANT, mi, ob, stripe); paar(SPANT, ob, sch, '#d5dae0'); paar(SPANT, sch, rand, '#d5dae0');
    paar(hinten, rand, L(innen, () => BODEN), hull); paar(vorn, rand, L(() => 0, (s) => s[4] + 0.03 + s[1] * 0.07), hull);   // Innenwand und leicht gewölbtes Vordeck
    band(hinten, q > 0 ? L(() => 0, () => BODEN) : L(innen, () => BODEN), q > 0 ? L(innen, () => BODEN) : L(() => 0, () => BODEN), '#b98d5c', 'bretterhell');
  }
  const h = SPANT[0], b = SPANT[3], wand = (z, P, c) => { const s = new THREE.Shape(); P.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); add(new THREE.ShapeGeometry(s), c, null, 0, 0, z); };
  wand(h[0], [[0, h[2]], [h[1] * 0.84, h[3]], [h[1], h[4]], [-h[1], h[4]], [-h[1] * 0.84, h[3]]], hull); wand(BUG, [[-1.01, BODEN], [1.01, BODEN], [1.01, b[4] + 0.03], [0, b[4] + 0.11], [-1.01, b[4] + 0.03]], hull);
  bx(2.0, 0.06, 0.14, 0, h[4] + 0.02, -3.44, '#d5dae0');
  // Armaturenbrett mit Uhren, Steuerrad
  bx(1.5, 0.42, 0.3, 0, 0.72, 0.72, '#2a2f38', null, 0.25); for (const x of [-0.68, -0.5, -0.32]) add(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 14), '#eef2f6', null, x, 0.86, 0.55, 1.3); add(new THREE.TorusGeometry(0.17, 0.02, 7, 20), '#15171c', null, -0.45, 0.8, 0.42, 0.35); bx(0.32, 0.03, 0.02, -0.45, 0.8, 0.42, '#c8ccd4', null, 0.35);
  // Sitze und Rückbank mit Polster
  const polster = police ? '#2b3140' : '#e9e2d4'; for (const x of [-0.45, 0.45]) { bx(0.16, 0.24, 0.3, x, 0.32, -0.42, '#2a2f38'); bx(0.56, 0.14, 0.54, x, 0.5, -0.42, polster); bx(0.56, 0.56, 0.13, x, 0.8, -0.72, polster, null, -0.14); bx(0.4, 0.025, 0.4, x, 0.578, -0.42, stripe); bx(0.4, 0.38, 0.02, x, 0.8, -0.645, stripe, null, -0.14); }
  bx(1.86, 0.3, 0.56, 0, 0.35, -2.55, hull); bx(1.8, 0.12, 0.54, 0, 0.55, -2.55, polster); bx(1.8, 0.4, 0.12, 0, 0.76, -2.86, polster, null, -0.16); for (const x of [-0.45, 0, 0.45]) bx(0.02, 0.125, 0.545, x, 0.552, -2.55, stripe);
  // Außenborder
  bx(0.44, 0.5, 0.6, 0, 0.92, -3.72, '#1b1d22'); bx(0.46, 0.08, 0.62, 0, 0.98, -3.72, stripe); bx(0.4, 0.1, 0.5, 0, 1.21, -3.7, '#2a2d34'); bx(0.16, 0.95, 0.26, 0, 0.25, -3.75, '#2a2d34'); add(new THREE.SphereGeometry(0.1, 10, 8).scale(1, 1, 2.6), '#2a2d34', null, 0, -0.32, -3.78); for (let k = 0; k < 3; k++) { const g = new THREE.BoxGeometry(0.08, 0.2, 0.02); g.translate(0, 0.12, 0); g.rotateZ(k * 2.094); add(g, '#c8a24a', null, 0, -0.32, -4.04); }
  // Reling am Bug, Klampen, Fender, Positionslichter
  const V = (x, y, z) => new THREE.Vector3(x, y, z); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.92, 0.72, 1.35), V(-0.9, 1.0, 1.5), V(-0.56, 1.1, 2.55), V(0, 1.14, 3.25), V(0.56, 1.1, 2.55), V(0.9, 1.0, 1.5), V(0.92, 0.72, 1.35)]), 40, 0.018, 7), '#d5dbe2'); for (const q of [-1, 1]) for (const [x, y, z] of [[0.72, 0.9, 2.1], [0.4, 0.95, 2.85]]) rohr(0.014, 0.36, q * x, y, z, '#d5dbe2');
  for (const q of [-1, 1]) { bx(0.05, 0.05, 0.22, q * 1.06, 0.6, -3.05, '#d5dbe2'); for (const z of [-2.1, 0.1]) { add(new THREE.CapsuleGeometry(0.09, 0.26, 4, 12), '#eef1f4', null, q * 1.32, 0.3, z); rohr(0.01, 0.16, q * 1.28, 0.54, z, '#e8e0cc'); } } add(new THREE.SphereGeometry(0.045, 8, 6), '#ff3a3a', null, -0.24, 0.9, 3.05); add(new THREE.SphereGeometry(0.045, 8, 6), '#36e07a', null, 0.24, 0.9, 3.05);
  // Rahmen der Frontscheibe
  for (const q of [-1, 1]) bx(0.045, 0.56, 0.045, q * 0.93, 1.0, 0.98, '#c8ccd4', null, -0.5); bx(1.9, 0.04, 0.045, 0, 1.24, 0.85, '#c8ccd4');
  if (police) for (const [x, cap] of [[-0.45, '#141a2a'], [0.45, '#141a2a']]) {   // zwei Polizisten auf den Sitzen, der linke am Steuer
    const kap = (r, l, c, px, py, pz, rx = 0, rz = 0) => add(new THREE.CapsuleGeometry(r, l, 4, 10), c, null, x + px, py, pz, rx, 0, rz), kug = (r, c, py, pz, sx = 1, sy = 1, sz = 1) => add(new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz), c, null, x, py, pz);
    kap(0.17, 0.3, '#24345e', 0, 0.9, -0.48, -0.06); kap(0.185, 0.18, '#e8662a', 0, 0.95, -0.475, -0.06); kap(0.05, 0.05, '#e8b48e', 0, 1.24, -0.48); kug(0.105, '#e8b48e', 1.38, -0.46, 0.9, 1.15, 1); kug(0.114, '#4a3020', 1.4, -0.485, 0.92, 1.08, 0.98); kug(0.13, cap, 1.47, -0.46, 1, 0.5, 1.05); bx(0.17, 0.02, 0.12, x, 1.45, -0.31, cap);
    for (const q of [-1, 1]) { kap(0.075, 0.34, '#1b2338', q * 0.1, 0.64, -0.22, 1.5); kap(0.06, 0.3, '#1b2338', q * 0.1, 0.42, 0.05, 0.2); kap(0.05, 0.2, '#24345e', q * 0.22, 0.98, -0.42, 0.5, q * 0.2); kap(0.042, 0.24, x < 0 ? '#e8b48e' : '#24345e', q * 0.19, x < 0 ? 0.88 : 0.8, -0.2, x < 0 ? 1.35 : 1.7); }
  }
  if (police) { bx(1.7, 0.1, 2, 0, 2.1, -0.6, '#f4f6f8'); for (const [x, z] of [[-0.8, 0.3], [0.8, 0.3], [-0.8, -1.5], [0.8, -1.5]]) rohr(0.035, 1.5, x, 1.32, z, '#c8ccd4'); }
  const m = new THREE.Mesh(mergeGeometries(parts), fotoStoff(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.05, clearcoat: 0.6, clearcoatRoughness: 0.2, side: THREE.DoubleSide }), 'stadt', null, { m: 1.1, k: 0.9, r: 0.7, lokal: true })); m.castShadow = m.receiveShadow = true; G.add(m);
  const gl = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.54, 0.03), new THREE.MeshPhysicalMaterial({ color: '#9fd0e6', transparent: true, opacity: 0.32, roughness: 0.03, depthWrite: false })); gl.position.set(0, 1.0, 0.98); gl.rotation.x = -0.5; G.add(gl);
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 u; uniform float a, t; void main(){ float d = 1.0 - u.y, w = 0.16 + d * 0.34, x = abs(u.x - 0.5); float e = smoothstep(w, w - 0.07, x) * (0.35 + 0.65 * smoothstep(w - 0.16, w - 0.03, x)); float n = 0.6 + 0.4 * sin(u.y * 70.0 + t * 14.0 + x * 40.0); gl_FragColor = vec4(vec3(0.95), e * n * (1.0 - d) * a); }' })); wake.position.set(0, 0.16, -2.6); G.add(wake);
  let lights = null; if (police) { lights = ['#2a5bff', '#ff2a2a'].map((c, i) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.24), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(3), toneMapped: false })); b.position.set(i ? 0.4 : -0.4, 2.24, -0.4); G.add(b); return b; }); }
  return { group: G, wake, lights };
}

export class Boats {
  constructor(crew) {
    this.crew = crew; this.P = crew.P; const Bd = crew.Body;
    const mk = (o) => { const m = buildBoat(o); this.P.game.scene.add(m.group); return m; };
    this.own = this.P.city.docks.map((d, i) => { const m = mk({ stripe: ['#e0342b', '#1f8fd6', '#f0a51e'][i % 3] }), b = { isBoat: true, physics: new Bd(), object: m.group, model: m, controls: { throttle: 0, brake: 0, steer: 0 }, ers: 1, ersActive: false, syncVisual() {}, lod() {}, update() {}, isPlayer: true, home: d }; b.physics.reset(new THREE.Vector3(d[0], LEVEL, d[1]), d[2]); this.#sync(b, 0); return b; });
    this.police = [0, 1].map(() => { const m = mk({ hull: '#f4f6f8', stripe: '#12306e', police: true }); m.group.visible = false; return { physics: new Bd(), object: m.group, model: m, on: false, sees: false, near: false, stuck: 0 }; });
    this.active = null;
  }
  water(x, z, r = 0) { const C = this.P.city; return C.sample(C.edgeF, x, z) < -0.9 - r && Math.max(Math.abs(x), Math.abs(z)) < this.P.H + 420; }
  jet(object) { const b = { isBoat: true, jet: true, physics: new this.crew.Body(), object, model: { wake: buildBoat().wake }, controls: { throttle: 0, brake: 0, steer: 0 }, ers: 1, ersActive: false, syncVisual() {}, lod() {}, update() {}, isPlayer: true }; object.add(b.model.wake); this.P.game.scene.add(object); return b; }   // Jetski: kleiner und wendiger
  nearest(p, r) { let b = null, d = r; for (const o of this.own) { const q = Math.hypot(o.physics.position.x - p.x, o.physics.position.z - p.z); if (q < d) { d = q; b = o; } } return b; }
  // nächste Stelle an Land zum Aussteigen
  land(p) { const C = this.P.city; for (let r = 2.5; r < 11; r += 1) for (let k = 0; k < 20; k++) { const x = p.x + Math.cos(k * 0.314) * r, z = p.z + Math.sin(k * 0.314) * r; if (C.isFree(x, z, 0.5)) return [x, z]; } return null; }

  #step(b, dt, gas, turn, top, acc) {
    const ph = b.physics, p = ph.position; ph.speed += (gas * (gas > 0 ? top : 9) - ph.speed) * (1 - Math.exp(-dt * acc));
    ph.yawRate += (-turn * Math.min(1, Math.abs(ph.speed) / 9) * (b.jet ? 1.75 : 1.25) * Math.sign(ph.speed || 1) - ph.yawRate) * Math.min(1, dt * 3.5); ph.yaw += ph.yawRate * dt;
    const f = ph.forward, k = 1 - Math.exp(-dt * 2.4); ph.velocity.x += (f.x * ph.speed - ph.velocity.x) * k; ph.velocity.z += (f.z * ph.speed - ph.velocity.z) * k;
    const nx = p.x + ph.velocity.x * dt, nz = p.z + ph.velocity.z * dt, ok = (x, z) => (b.jet ? [1.4, 0, -1.4] : [2.8, 0, -2.8]).every((o) => this.water(x + f.x * o, z + f.z * o, 0.7)); let hit = 0;
    if (ok(nx, nz)) { p.x = nx; p.z = nz; }
    else {   // Ufer: abprallen, vom Land wegdrehen
      hit = Math.abs(ph.speed); const C = this.P.city, e = 2, gx = C.sample(C.edgeF, p.x + e, p.z) - C.sample(C.edgeF, p.x - e, p.z), gz = C.sample(C.edgeF, p.x, p.z + e) - C.sample(C.edgeF, p.x, p.z - e), l = Math.hypot(gx, gz) || 1;
      p.x -= gx / l * (0.4 + dt * 4); p.z -= gz / l * (0.4 + dt * 4); ph.speed *= 0.45; ph.velocity.set(-gx / l * 3, 0, -gz / l * 3);
    }
    return hit;
  }
  #sync(b, dt) {
    const ph = b.physics, o = b.object, t = this.P.time || 0, v = Math.abs(ph.speed), wave = Math.sin(t * 1.7 + ph.position.x * 0.1) * 0.1 + Math.sin(t * 2.6 + ph.position.z * 0.13) * 0.06;
    ph.position.y = LEVEL + wave; o.position.copy(ph.position); o.rotation.order = 'YXZ'; o.rotation.y = ph.yaw; o.rotation.x = -Math.min(0.13, v * 0.0045) + wave * 0.12 + Math.sin(t * 9) * v * 0.0006; o.rotation.z = -ph.yawRate * 0.22 + wave * 0.2;
    const w = b.model.wake; w.visible = v > 2; w.scale.set(3 + v * 0.16, 1, 4 + v * 0.75); w.material.uniforms.a.value = Math.min(0.85, v * 0.04); w.material.uniforms.t.value = t;
  }

  // eigene Figur ans Steuer setzen
  #fahrer(b, dt) {
    const f = this.crew.walker.fig, o = b.object; o.updateMatrixWorld(); f.root.scale.setScalar(0.95); f.animate(dt, 0, 'steer'); f.root.position.copy(o.localToWorld(SITZ.set(-0.45, 0.12, -0.5))); f.root.rotation.copy(o.rotation);
  }

  update(dt) {
    const P = this.P, C = this.crew, me = this.active;
    if (me) {
      const K = P.over || this.sperre ? { fwd: 0, side: 0 } : C.keys(), boost = K.boost && me.ers > 0.02 && K.fwd > 0; me.ersActive = boost; me.ers = Math.max(0, Math.min(1, me.ers + dt * (boost ? -0.2 : 0.06)));
      const h = this.#step(me, dt, K.fwd, K.side, boost ? 38 : 29, boost ? 1.1 : 0.7); if (h > 6) { P.game.audio.crash(Math.min(0.8, h / 40)); P.sparks.emit(me.physics.position, me.physics.forward, 6, 0.4, '#dff4ff'); }
    }
    for (const b of this.own) if (b === me || b.object.position.distanceTo(P.player.physics.position) < 260) { if (b !== me) b.physics.speed *= Math.exp(-dt); this.#sync(b, dt); }
    if (me && !me.jet) this.#fahrer(me, dt);
    const pp = P.player.physics.position;
    this.police.forEach((b, i) => {
      const want = me && !P.over && P.stars >= (i ? 4 : 2), ph = b.physics, d = ph.position.distanceTo(pp);
      if (want && (!b.on || d > 520)) { for (let k = 0; k < 24; k++) { const a = Math.random() * 6.28, r = 130 + Math.random() * 90, x = pp.x + Math.cos(a) * r, z = pp.z + Math.sin(a) * r; if (this.water(x, z, 4)) { ph.reset(new THREE.Vector3(x, LEVEL, z), Math.atan2(pp.x - x, pp.z - z)); b.on = true; break; } } }
      if (!want && b.on && (!me || d > 200)) b.on = false;
      b.object.visible = b.on; b.sees = b.near = false; if (!b.on) return;
      const g = P.anySees || d < 60 ? pp : P.lastSeen, side = i ? 1 : -1, r = P.player.physics.right, lead = Math.min(1.2, d / 60), v = P.player.physics.velocity, tx = g.x + v.x * lead + r.x * side * Math.min(5, d * 0.15), tz = g.z + v.z * lead + r.z * side * Math.min(5, d * 0.15);
      let a = wrap(Math.atan2(tx - ph.position.x, tz - ph.position.z) - ph.yaw);
      for (const w of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) { const q = ph.yaw + a + w; if (this.water(ph.position.x + Math.sin(q) * 16, ph.position.z + Math.cos(q) * 16, 1.5)) { a = wrap(a + w); break; } }
      this.#step(b, dt, want ? (Math.abs(a) > 1.5 ? 0.4 : 1) : -0.2, Math.max(-1, Math.min(1, -a * 2)), 26.5 + P.stars * 0.7, 0.8);
      const q = P.police2 = this.police[1 - i], ex = ph.position.x - q.physics.position.x, ez = ph.position.z - q.physics.position.z, e = Math.hypot(ex, ez); if (q.on && e < 5 && e > 0.1) { ph.position.x += ex / e * dt * 6; ph.position.z += ez / e * dt * 6; }
      if (d < 4.6 && me) { const nx = (pp.x - ph.position.x) / d, nz = (pp.z - ph.position.z) / d; if (this.water(pp.x + nx, pp.z + nz, 1)) { pp.x += nx * (4.6 - d) * 0.5; pp.z += nz * (4.6 - d) * 0.5; } me.physics.speed *= 1 - dt * 0.9; ph.speed *= 0.97; }
      b.sees = !!me && d < 150; b.near = !!me && d < 9; this.#sync(b, dt); b.model.lights.forEach((l, k) => { l.visible = (P.time * 5 + k) % 2 < 1; });
    });
  }
  draw(x, H, k) { for (const b of this.own) if (b !== this.active) { const p = b.physics.position; x.fillStyle = '#5fd0ff'; x.fillRect((p.x + H) * k - 2, (p.z + H) * k - 2, 4, 4); } for (const b of this.police) if (b.on) { const p = b.physics.position; x.fillStyle = '#ff3b5c'; x.beginPath(); x.arc((p.x + H) * k, (p.z + H) * k, 3, 0, 7); x.fill(); } }
  showAll(on) { for (const b of this.police) b.object.visible = on || b.on; }
}
