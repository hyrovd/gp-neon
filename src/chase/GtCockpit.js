import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SHAPES, cabin, clean, lerpT } from './CarLoft.js?v=20261224141021';

// Fahrer-Sicht im Straßenauto: Armaturenbrett, Lenkrad mit Händen, Digital-Tacho, Dachsäulen und ein Rückspiegel,
// in dem man die Polizei hinter sich sieht. Nur sichtbar, wenn die Cockpit-Kamera an ist.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const canvasTex = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return { x: c.getContext('2d'), t, w, h }; };

export class GtCockpit {
  constructor(car, accent = '#27e7ff') {
    this.car = car; const P = SHAPES[car.streetKind] || SHAPES.gt, C = P.cab, e = car.eye; this.accent = accent;
    const G = this.group = new THREE.Group(); G.name = 'GtCockpit'; G.visible = false; car.body.add(G);
    const std = (color, roughness, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide, ...o });
    const M = this.M = { suede: std('#16181d', 0.95, { emissive: '#0b0c10' }), carbon: std('#1b1e24', 0.38, { metalness: 0.35, emissive: '#07080a' }), roof: std('#22252c', 1, { emissive: '#0c0d11' }), leather: std('#5d1220', 0.8, { emissive: '#14040a' }), metal: std('#aeb4c0', 0.25, { metalness: 0.95 }), glove: std('#1a1c22', 0.8, { emissive: '#08090b' }), sleeve: std('#c9ced8', 0.85, { emissive: '#15161a' }), neon: new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(1.8), toneMapped: false }) };
    const B = {}, put = (m, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const n = clean(g); if (rx || ry || rz) n.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); n.translate(x, y, z); (B[m] ||= []).push(n); }, box = (a, b, c, r = 0.012) => new RoundedBoxGeometry(a, b, c, 2, Math.min(r, a / 2.1, b / 2.1, c / 2.1));
    const [ex, ey, ez] = e, tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r, 8), W = P.W;
    // Säulen und Dachkanten liegen genau an der Karosserie
    const edge = (z, v, s, k = 0.965) => { const [x, y] = cabin(P, z, v); return V(s * x * k, y - 0.02, z); }, span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), front = Math.min(C.z[1] - 0.12, C.screen + 0.95);
    for (const s of [1, -1]) {
      put('roof', tube(span(front, C.screen, 8).map((z) => edge(z, 0.66, s)), 0.026)); put('roof', tube(span(C.screen, C.rear, 8).map((z) => edge(z, 0.64, s)), 0.024)); put('roof', tube([edge(C.bpillar, 0.64, s), edge(C.bpillar, 0.35, s), edge(C.bpillar, 0.08, s)], 0.04));
      const pos = [], ix = []; span(C.bpillar - 0.1, front, 12).forEach((z, i) => { const [x, y] = cabin(P, z, 0.1); pos.push(s * x * 0.95, y + 0.005, z, s * (x * 0.95 - 0.07), y - 0.04, z, s * (x * 0.95 - 0.05), y - 0.45, z); if (i) { const o = i * 3; ix.push(o - 3, o, o - 2, o - 2, o, o + 1, o - 2, o + 1, o - 1, o - 1, o + 1, o + 2); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); put('leather', g);
      put('neon', tube(span(C.bpillar, front, 8).map((z) => { const [x, y] = cabin(P, z, 0.1); return V(s * (x * 0.95 - 0.075), y - 0.06, z); }), 0.004));
    }
    put('roof', tube(span(0.66, 1, 6).map((v) => edge(C.screen, v, 1)).concat(span(1, 0.66, 6).slice(1).map((v) => edge(C.screen, v, -1))), 0.022));
    { const pos = [], ix = [], n = 8, zs = span(C.rear, C.screen, 8); zs.forEach((z, i) => { for (let j = 0; j <= n; j++) { const q = j / n * 2 - 1, p = edge(z, 1 - Math.abs(q) * 0.36, q < 0 ? -1 : 1); pos.push(p.x, p.y, p.z); if (i && j) { const o = i * (n + 1) + j; ix.push(o - n - 2, o - n - 1, o - 1, o - 1, o - n - 1, o); } } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); put('roof', g); }
    // Armaturenbrett mit Naht, Neonlinie, Lüftern, Mittelkonsole
    const dy = Math.min(ey - 0.24, lerpT(P.hood, 0.75) - 0.005), dz = ez + 0.78, w0 = cabin(P, dz, 0.1)[0] * 1.9;
    put('suede', box(w0, 0.07, 0.52, 0.03), 0, dy - 0.02, dz + 0.1, 0.05); put('carbon', box(w0, 0.13, 0.05, 0.015), 0, dy - 0.1, dz - 0.15, -0.25); put('neon', box(w0 * 0.98, 0.006, 0.006, 0.002), 0, dy - 0.045, dz - 0.168);
    put('suede', box(0.4, 0.03, 0.22, 0.014), ex, dy + 0.128, dz - 0.05, 0.06); for (const s of [1, -1]) put('suede', box(0.03, 0.13, 0.2, 0.014), ex + s * 0.182, dy + 0.06, dz - 0.04); put('carbon', box(0.36, 0.14, 0.02, 0.008), ex, dy + 0.05, dz - 0.125, 0.12); for (const x of [-0.12, 0.06, -ex - 0.12]) { put('metal', new THREE.TorusGeometry(0.036, 0.006, 6, 20), x, dy - 0.09, dz - 0.185, -0.25); put('carbon', new THREE.CircleGeometry(0.034, 18), x, dy - 0.09, dz - 0.18, -0.25); }
    put('carbon', box(0.2, 0.06, 0.8, 0.02), 0, dy - 0.34, ez + 0.3, 0.12); put('metal', new THREE.CylinderGeometry(0.009, 0.009, 0.13, 8), 0, dy - 0.25, ez + 0.36, 0.15); put('leather', new THREE.SphereGeometry(0.03, 14, 10), 0, dy - 0.18, ez + 0.37);
    for (const [m, l] of Object.entries(B)) { const q = new THREE.Mesh(mergeGeometries(l), M[m]); q.name = 'gtc_' + m; G.add(q); }
    // Digital-Tacho hinter dem Lenkrad, Anzeige in der Mitte, Rückspiegel
    const screen = (tx, w, h, x, y, z, rx, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx.t, toneMapped: false })); m.position.set(x, y, z); m.rotation.order = 'YXZ'; m.rotation.set(rx, Math.PI + ry, 0); G.add(m); return m; };
    this.dash = canvasTex(512, 192); screen(this.dash, 0.32, 0.12, ex, dy + 0.05, dz - 0.142, -0.12, 0);
    this.mir = canvasTex(320, 88); const my = cabin(P, C.screen, 1)[1] - 0.085, mz = C.screen + 0.1, ry = Math.atan2(ex - 0.0, mz - ez) * -0.6; const frame = new THREE.Mesh(box(0.29, 0.085, 0.03, 0.02), M.carbon); frame.position.set(0, my, mz + 0.018); frame.rotation.y = ry; G.add(frame); this.mirror = screen(this.mir, 0.27, 0.07, 0, my, mz, 0, ry);
    // Lenkrad: unten flach, drei Speichen, Hände auf 9 und 3 Uhr, Schaltlichter
    const wh = this.wheel = new THREE.Group(); wh.position.set(ex, dy - 0.135, ez + 0.47); wh.rotation.order = 'YXZ'; wh.rotation.set(-0.3, Math.PI, 0); const sp = this.spin = new THREE.Group(); wh.add(sp); G.add(wh);
    const D = {}, w = (m, g, x = 0, y = 0, z = 0, rx = 0, ry2 = 0, rz = 0) => { const n = clean(g); n.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry2, rz))); n.translate(x, y, z); (D[m] ||= []).push(n); };
    const R = 0.165, rim = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; rim.push(V(Math.cos(a) * R, Math.max(-R * 0.78, Math.sin(a) * R), 0)); } w('suede', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 72, 0.0155, 10, true));
    w('neon', box(0.03, 0.034, 0.034, 0.008), 0, R, 0); w('carbon', box(0.11, 0.085, 0.03, 0.02), 0, -0.005, -0.012); for (const s of [1, -1]) { w('carbon', box(0.1, 0.028, 0.012, 0.005), s * 0.1, 0, -0.008); w('metal', box(0.045, 0.09, 0.006, 0.003), s * 0.12, 0.035, -0.035, 0, 0, s * -0.25); } w('carbon', box(0.03, 0.09, 0.012, 0.005), 0, -0.08, -0.008); w('metal', new THREE.TorusGeometry(0.022, 0.004, 6, 20), 0, 0, 0.006);
    for (const s of [1, -1]) { for (let k = 0; k < 4; k++) w('glove', new THREE.TorusGeometry(0.027, 0.0112, 7, 12, Math.PI * 1.35), s * R, 0.036 - k * 0.022, 0, Math.PI / 2, 0, s > 0 ? -0.6 : Math.PI * 0.85); w('glove', new THREE.CapsuleGeometry(0.031, 0.05, 5, 12).scale(0.75, 1, 0.8), s * (R + 0.016), 0, 0.03, 0.1, 0, s * 0.15); w('glove', new THREE.CapsuleGeometry(0.0125, 0.045, 4, 8), s * (R - 0.018), 0.045, 0.024, 0, 0, s * 0.7); }
    for (const [m, l] of Object.entries(D)) sp.add(new THREE.Mesh(mergeGeometries(l), M[m]));
    this.arms = [1, -1].map((s) => { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.058, 1, 12).translate(0, 0.5, 0), M.sleeve); G.add(a); return { a, s }; });
    this.leds = Array.from({ length: 9 }, (_, i) => { const l = new THREE.Mesh(new THREE.CircleGeometry(0.0055, 10), new THREE.MeshBasicMaterial({ color: '#15171c', toneMapped: false })); l.position.set((i - 4) * 0.019, dy + 0.128, 0); l.position.x += ex; l.position.z = dz - 0.163; l.rotation.y = Math.PI; G.add(l); return l; });
    this.key = ''; this.turn = 0; this.at = 0; this.nor = V(0, 1, 0); this.q = V(0, 0, 0); this.h = V(0, 0, 0);
  }

  // cops = Polizeiautos für den Rückspiegel
  update(dt, cops, time) {
    const c = this.car, ph = c.physics, e = c.eye; this.turn += ((ph.steer || 0) * -5.2 - this.turn) * Math.min(1, dt * 14); this.spin.rotation.z = Math.max(-1.7, Math.min(1.7, this.turn));
    this.wheel.updateMatrix(); this.spin.updateMatrix();
    for (const { a, s } of this.arms) { this.h.set(s * 0.185, -0.01, 0.05).applyMatrix4(this.spin.matrix).applyMatrix4(this.wheel.matrix); this.q.set(e[0] - s * 0.27, e[1] - 0.52, e[2] + 0.02); const d = this.h.sub(this.q), l = d.length(); a.position.copy(this.q); a.scale.set(1, l, 1); a.quaternion.setFromUnitVectors(this.nor, d.divideScalar(l)); }
    this.at -= dt; if (this.at > 0) return; this.at = 0.05;
    const kmh = Math.round(ph.kmh), gear = kmh < 1 ? 'N' : ph.reverse || ph.speed < -0.5 ? 'R' : Math.max(1, ph.gear | 0), rpm = Math.min(1, ph.rpm || 0), ers = Math.round((c.ers || 0) * 40), key = [kmh, gear, Math.round(rpm * 40), ers, c.ersActive].join();
    if (key !== this.key) {
      this.key = key; const { x, w, h, t } = this.dash; x.fillStyle = '#05070d'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 32; i++) { const on = i / 32 < rpm; x.fillStyle = on ? (i > 26 ? '#ff2b3b' : i > 20 ? '#ffd23a' : this.accent) : '#161b28'; x.fillRect(16 + i * 15, 14, 11, 26 + i * 0.5); }
      x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = 'italic 900 92px system-ui'; x.fillText(gear, 78, 142); x.fillText(kmh, 290, 142); x.font = '700 22px system-ui'; x.fillStyle = '#8fa0bd'; x.fillText('km/h', 440, 140); x.fillStyle = '#161b28'; x.fillRect(16, 164, 480, 14); x.fillStyle = c.ersActive ? '#ffffff' : this.accent; x.fillRect(16, 164, ers * 12, 14); t.needsUpdate = true;
      this.leds.forEach((l, i) => l.material.color.set(rpm > 0.62 + Math.min(i, 8 - i) * 0.075 ? (i === 4 ? '#ff2b3b' : Math.min(i, 8 - i) > 1 ? '#ffd23a' : '#2bff88') : '#15171c'));
    }
    // Rückspiegel: Straße und verfolgende Polizei mit Blaulicht
    const { x, w, h, t } = this.mir, f = ph.forward, p = ph.position; const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#27344c'); g.addColorStop(0.5, '#6d7488'); g.addColorStop(0.52, '#32353d'); g.addColorStop(1, '#17191e'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 3; x.setLineDash([9, 8]); x.lineDashOffset = -(time * ph.speed * 6) % 17; x.beginPath(); x.moveTo(w / 2, h * 0.52); x.lineTo(w / 2, h); x.stroke(); x.setLineDash([]);
    const L = []; for (const k of cops || []) { if (k.sleep || !k.object.visible) continue; const a = k.physics.position.x - p.x, b = k.physics.position.z - p.z, back = -(a * f.x + b * f.z), side = a * f.z - b * f.x; if (back > 3 && back < 110 && Math.abs(side) < back * 0.9) L.push([back, side]); } L.sort((a, b) => b[0] - a[0]);
    const blink = Math.floor(time * 7) % 2; for (const [d, s] of L) { const k = 210 / (d + 3), X = w / 2 + s / d * w * 0.55, Y = h * 0.52 + k * 0.62; x.fillStyle = '#e9edf5'; x.fillRect(X - k, Y - k * 0.75, k * 2, k * 0.75); x.fillStyle = '#10131c'; x.fillRect(X - k * 0.78, Y - k * 1.2, k * 1.56, k * 0.5); x.fillStyle = '#fff7d0'; x.fillRect(X - k * 0.9, Y - k * 0.6, k * 0.4, k * 0.2); x.fillRect(X + k * 0.5, Y - k * 0.6, k * 0.4, k * 0.2); for (const q of [0, 1]) { x.fillStyle = q ^ blink ? (q ? '#3b7bff' : '#ff2b3b') : '#222'; x.shadowColor = x.fillStyle; x.shadowBlur = q ^ blink ? 16 : 0; x.fillRect(X + (q ? 0.05 : -0.65) * k, Y - k * 1.42, k * 0.6, k * 0.24); } x.shadowBlur = 0; }
    t.needsUpdate = true;
  }
  show(on) { if (this.group.visible === on) return; this.group.visible = on; this.car.body.traverse((o) => { if (o.name === 'glass' || o.name === 'driver' || o.name === 'lens') o.visible = !on; }); this.at = 0; }
  dispose() { this.show(false); this.group.removeFromParent(); this.group.traverse((o) => { o.geometry?.dispose?.(); if (o.material?.map) o.material.map.dispose(); }); }
}
