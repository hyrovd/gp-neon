import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Boot fahren + Polizeiboote (nur in Städten mit Hafen: city.docks). Das Boot verhält sich für die Verfolgungsjagd wie ein Auto (.physics).
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const LEVEL = -1.55;   // Wasserhöhe

export function buildBoat({ hull = '#f4f6f8', stripe = '#e0342b', police = false } = {}) {
  const G = new THREE.Group(), col = (g, c) => { g = g.index ? g.toNonIndexed() : g; const k = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
  const sh = (w, l) => { const s = new THREE.Shape(); s.moveTo(-w, -l); s.lineTo(w, -l); s.lineTo(w, l * 0.25); s.quadraticCurveTo(w * 0.9, l * 0.75, 0, l); s.quadraticCurveTo(-w * 0.9, l * 0.75, -w, l * 0.25); return s; };
  const ex = (w, l, h, y, c) => col(new THREE.ExtrudeGeometry(sh(w, l), { depth: h, bevelEnabled: false, curveSegments: 10 }).rotateX(Math.PI / 2).translate(0, y + h, 0), c), bx = (w, h, d, x, y, z, c) => col(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
  const parts = [ex(1.05, 3.3, 0.5, -0.35, hull), ex(1.2, 3.5, 0.28, 0.15, stripe), ex(1.22, 3.52, 0.12, 0.43, hull), bx(1.9, 0.05, 3.2, 0, 0.5, -1.3, '#8a6a45'), bx(1.9, 0.5, 0.7, 0, 0.75, 0.6, hull), bx(0.6, 0.55, 0.6, -0.5, 0.75, -0.7, '#23262d'), bx(0.6, 0.55, 0.6, 0.5, 0.75, -0.7, '#23262d'), bx(0.5, 0.8, 0.5, 0, 0.6, -3.5, '#1b1d22')];
  if (police) parts.push(bx(1.7, 0.1, 2, 0, 2.1, -0.6, '#f4f6f8'), ...[[-0.8, 0.3], [0.8, 0.3], [-0.8, -1.5], [0.8, -1.5]].map(([x, z]) => bx(0.07, 1.6, 0.07, x, 1.3, z, '#c8ccd4')));
  const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.15, side: THREE.DoubleSide })); m.castShadow = true; G.add(m);
  const gl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 0.05), new THREE.MeshPhysicalMaterial({ color: '#9fd0e6', transparent: true, opacity: 0.4, roughness: 0.03 })); gl.position.set(0, 1.25, 0.85); gl.rotation.x = -0.5; G.add(gl);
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

  update(dt) {
    const P = this.P, C = this.crew, me = this.active;
    if (me) {
      const K = P.over || this.sperre ? { fwd: 0, side: 0 } : C.keys(), boost = K.boost && me.ers > 0.02 && K.fwd > 0; me.ersActive = boost; me.ers = Math.max(0, Math.min(1, me.ers + dt * (boost ? -0.2 : 0.06)));
      const h = this.#step(me, dt, K.fwd, K.side, boost ? 38 : 29, boost ? 1.1 : 0.7); if (h > 6) { P.game.audio.crash(Math.min(0.8, h / 40)); P.sparks.emit(me.physics.position, me.physics.forward, 6, 0.4, '#dff4ff'); }
    }
    for (const b of this.own) if (b === me || b.object.position.distanceTo(P.player.physics.position) < 260) { if (b !== me) b.physics.speed *= Math.exp(-dt); this.#sync(b, dt); }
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
