import * as THREE from 'three';

// Sachen auf dem Gehweg, die man umfahren kann: Tonnen, Bänke, Tische, Plakatsäulen, Hydranten (dann spritzt Wasser).
// Jedes Teil bleibt im selben Netz, es bekommt nur eine neue Lage. Nach einer Weile steht es wieder da, wenn keiner hinschaut.
const T = THREE, C8 = 8, V = new T.Vector3(), U = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), S1 = new T.Vector3(1, 1, 1), UP = new T.Vector3(0, 1, 0), H = 0.45;

export class Umwerfen {
  constructor(P) {
    this.P = P; this.z = new Map(); this.b = []; this.w = null;
    for (const m of P.city.moebel || []) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); const e = M.elements; if (Math.hypot(e[0], e[1], e[2]) < 0.1) continue; const k = `${Math.floor(e[12] / C8)},${Math.floor(e[14] / C8)}`; if (!this.z.has(k)) this.z.set(k, []); this.z.get(k).push({ m, i, x: e[12], y: e[13], z: e[14], M0: M.clone(), frei: true }); }
  }
  // Zu Fuß: Bänke, Tonnen, Tische und Hydranten sind fest. p = Ort, r = Radius der Figur, hoch = Sprunghöhe (darüber springen geht)
  zuFuss(p, r, hoch) {
    if (hoch > 0.6 || p.y > 1.5) return; const a = Math.floor(p.x / C8), b = Math.floor(p.z / C8);
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const o of this.z.get(`${i},${j}`) || []) {
      if (!o.frei) continue; const dx = p.x - o.x, dz = p.z - o.z; if (dx * dx + dz * dz > 9) continue;
      const g = o.m.geometry, e = o.M0.elements, m = (g.userData.fuss ||= (() => { const R = { tonne: 0.32, hydrant: 0.2, cafe: 0.85 }[o.m.name]; if (R) return { r: R }; if (!g.boundingBox) g.computeBoundingBox(); const q = g.boundingBox; return { x0: q.min.x, x1: q.max.x, z0: q.min.z, z1: q.max.z }; })());
      if (m.r) { const d = Math.hypot(dx, dz), D = m.r + r; if (d < D && d > 1e-4) { p.x += dx / d * (D - d); p.z += dz / d * (D - d); } continue; }
      const c = e[0], s = -e[2], u = dx * c - dz * s, v = dx * s + dz * c, qx = Math.max(m.x0, Math.min(u, m.x1)), qz = Math.max(m.z0, Math.min(v, m.z1)); let nu = u - qx, nv = v - qz, d = Math.hypot(nu, nv), t; if (d >= r) continue;
      if (d > 1e-4) { t = (r - d) / d; nu *= t; nv *= t; } else { const w = [u - m.x0, m.x1 - u, v - m.z0, m.z1 - v], k = w.indexOf(Math.min(...w)), l = w[k] + r; nu = k === 0 ? -l : k === 1 ? l : 0; nv = k === 2 ? -l : k === 3 ? l : 0; }
      p.x += nu * c + nv * s; p.z += -nu * s + nv * c;
    }
  }
  // Auto p (Physik) prüft die Teile in seiner Nähe
  #auto(ph, ich) {
    const v = Math.hypot(ph.velocity.x, ph.velocity.z); if (v < 2 || ph.position.y > 1) return; const x = ph.position.x, z = ph.position.z, s = Math.sin(ph.yaw), c = Math.cos(ph.yaw), a = Math.floor(x / C8), b = Math.floor(z / C8);
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const o of this.z.get(`${i},${j}`) || []) {
      if (!o.frei) continue; const dx = o.x - x, dz = o.z - z, l = dx * s + dz * c, q = dx * c - dz * s; if (Math.abs(l) > 2.75 || Math.abs(q) > 1.4) continue;
      o.m.getMatrixAt(o.i, M); if (Math.hypot(M.elements[0], M.elements[1], M.elements[2]) < 0.1) { o.frei = false; continue; }   // von der Villa ausgeblendet
      o.frei = false; const seit = Math.sign(q || 1), k = 0.75 + Math.random() * 0.35, p = new T.Vector3(o.x, o.y + H, o.z), r = new T.Quaternion().setFromRotationMatrix(o.M0);
      this.b.push({ o, p, r, v: new T.Vector3(ph.velocity.x * k + c * seit * v * 0.22, Math.min(7, 1.2 + v * 0.17), ph.velocity.z * k - s * seit * v * 0.22), w: new T.Vector3(ph.velocity.z, seit * v * 0.4, -ph.velocity.x).multiplyScalar(0.28 + Math.random() * 0.2), t: 0, ruhe: false });
      ph.velocity.multiplyScalar(0.975); if (ich) { this.P.game.audio.crash?.(Math.min(0.4, 0.08 + v * 0.008)); this.P.sparks.emit(p, V.copy(ph.velocity).normalize(), 5, 0.3, '#d8c9a8'); }
      if (o.m.userData.hydrant) this.#wasser(o);
      if (this.b.length > 40) this.#zurueck(this.b.shift());
    }
  }
  #zurueck(b) { b.o.m.setMatrixAt(b.o.i, b.o.M0); b.o.m.instanceMatrix.needsUpdate = true; b.o.frei = true; }
  #wasser(o) {
    if (!this.w) { const n = 300, m = new T.InstancedMesh(new T.IcosahedronGeometry(0.042, 1).scale(0.6, 2.4, 0.6), new T.MeshStandardMaterial({ color: '#cfeaf7', roughness: 0.05, transparent: true, opacity: 0.55, depthWrite: false }), n); m.frustumCulled = false; this.w = { m, n, d: Array.from({ length: n }, (_, i) => ({ t: -i / n * 1.5, x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0 })) }; this.P.city.group.add(m); }
    Object.assign(this.w, { x: o.x, z: o.z, an: 14 }); this.w.d.forEach((d, i) => { d.t = -i / this.w.n * 1.5; d.y = -9; });
  }
  update(dt) {
    const P = this.P, cam = P.game.camera.position; dt = Math.min(dt, 0.05); if (!this.z.size) return;
    if (P.driving) this.#auto(P.player.physics, true); for (const c of P.cops || []) if (!c.sleep && Math.hypot(c.physics.position.x - cam.x, c.physics.position.z - cam.z) < 110) this.#auto(c.physics, false);
    for (let n = this.b.length - 1; n >= 0; n--) {
      const b = this.b[n]; b.t += dt; if (b.t > 25 && Math.hypot(b.p.x - cam.x, b.p.z - cam.z) > 70) { this.#zurueck(b); this.b.splice(n, 1); continue; } if (b.ruhe) continue;
      b.v.y -= 13 * dt; const nx = b.p.x + b.v.x * dt, nz = b.p.z + b.v.z * dt, h = P.city.push(nx, nz, 0.3);
      if (h && b.p.y < 6) { const i = -(b.v.x * h.nx + b.v.z * h.nz); if (i > 0) { b.v.x += h.nx * i * 1.45; b.v.z += h.nz * i * 1.45; b.w.multiplyScalar(0.7); } } else { b.p.x = nx; b.p.z = nz; }
      b.p.y += b.v.y * dt; const l = b.w.length(); if (l > 1e-3) b.r.premultiply(Q.setFromAxisAngle(V.copy(b.w).divideScalar(l), l * dt)).normalize();
      if (b.p.y < 0.28) {   // Boden: abprallen, rutschen, umkippen und liegen bleiben
        b.p.y = 0.28; if (b.v.y < -1.2) { b.v.y *= -0.34; b.w.multiplyScalar(0.72); } else b.v.y = 0;
        const f = Math.exp(-dt * 2.6); b.v.x *= f; b.v.z *= f; b.w.multiplyScalar(Math.exp(-dt * 3.2)); U.copy(UP).applyQuaternion(b.r); V.set(U.x, 0, U.z); if (V.lengthSq() < 0.02) V.set(b.v.x + 0.01, 0, b.v.z); Q2.setFromUnitVectors(U, V.normalize()).multiply(b.r); b.r.slerp(Q2, Math.min(1, dt * 5));
        if (b.t > 1.5 && Math.hypot(b.v.x, b.v.z) < 0.12) b.ruhe = true;
      }
      M.compose(b.p, b.r, S1).multiply(new T.Matrix4().makeTranslation(0, -H, 0)); b.o.m.setMatrixAt(b.o.i, M); b.o.m.instanceMatrix.needsUpdate = true;
    }
    const w = this.w; if (w && (w.an > -2)) { w.an -= dt; w.m.visible = w.an > -1.8; w.d.forEach((d, i) => { d.t += dt; if (d.t > 1.5 && w.an > 0 || d.t > 0 && d.y < -5 && w.an > 0) { const a = Math.random() * 6.283, s = Math.random() * 1.1; d.t = 0; d.x = w.x; d.z = w.z; d.y = 0.15; d.vx = Math.sin(a) * s; d.vz = Math.cos(a) * s; d.vy = 7.5 + Math.random() * 2; } d.vy -= 11 * dt; d.x += d.vx * dt; d.z += d.vz * dt; d.y += d.vy * dt; w.m.setMatrixAt(i, M.makeScale(1, 1.7, 1).setPosition(d.x, d.y, d.z)); }); w.m.instanceMatrix.needsUpdate = true; }
  }
  dispose() { for (const b of this.b) this.#zurueck(b); this.b = []; if (this.w) { this.w.m.removeFromParent(); this.w.m.geometry.dispose(); this.w.m.material.dispose(); this.w = null; } }
}
