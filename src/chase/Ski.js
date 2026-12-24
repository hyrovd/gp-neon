import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildFigure } from './Figure.js?v=20261224115539';
import { rng } from './NetCity.js?v=20261224115539';

// Skiberg von Follower City: eigene Piste weit außerhalb der Stadt. Hinauf geht es mit der Gondel.
// z läuft talwärts (0 = Start, LEN = Ziel), Höhe kommt aus hill(x, z).
const LEN = 1150, TOP = 262, HALF = 260, NX = 84, NZ = 460, Z0 = -70, Z1 = LEN + 150, GATES = 18;
const KICK = [250, 520, 800];                 // Schanzen
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const middle = (z) => (Math.sin(z / 118) * 30 + Math.sin(z / 51) * 7) * smooth(20, 140, z) * (1 - smooth(LEN - 120, LEN, z));
export function hill(x, z) {
  const u = Math.max(0, Math.min(1, z / LEN)), m = x - middle(z), a = Math.abs(m);
  let y = TOP * (1 - u) + Math.sin(u * Math.PI * 7) * 4.5 * smooth(0, 0.08, u) * (1 - smooth(0.9, 1, u)) + 3;
  y += Math.sin(m * 0.21 + z * 0.05) * 0.22 + Math.sin(z * 0.16) * 0.25;
  if (a > 24) y += (a - 24) ** 1.35 * 0.16 * (0.75 + 0.35 * Math.sin(z * 0.021 + (m > 0 ? 2 : 0)));
  for (const k of KICK) { const d = z - k; if (d > -16 && d < 0 && a < 7) y += 2.5 * ((d + 16) / 16) ** 1.7 * (1 - smooth(5, 7, a)); }
  return y;
}
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const P_help = (C, L) => { if (C.help && !C.touch) C.help.innerHTML = L.map(([a, b]) => `<span><kbd>${a}</kbd><em>${b}</em></span>`).join(''); };

export class Ski {
  constructor(life) {
    this.L = life; const P = this.P = life.P, G = this.group = new THREE.Group(), r = rng(77), low = P.game.settings.data.graphics.quality === 'low';
    this.at = new THREE.Vector3(0, 0, P.H + 1500); G.position.copy(this.at); G.visible = false; G.name = 'Skiberg'; this.on = false;
    this.best = P.game.save.life?.ski || 0;
    // Schnee: feines Gitter in der Mitte, nach außen gröber
    const pos = [], col = [], idx = [], c = new THREE.Color(), A = new THREE.Color('#eef4ff'), B = new THREE.Color('#c3d3ee');
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      const s = i / NX * 2 - 1, z = Z0 + (Z1 - Z0) * j / NZ, x = Math.sign(s) * Math.abs(s) ** 1.9 * HALF + middle(z), y = hill(x, z), m = Math.abs(x - middle(z));
      pos.push(x, y, z); c.copy(A).lerp(B, m < 23 ? 0.18 + 0.16 * Math.sin(m * 6) : 0.25 + 0.4 * r() * smooth(30, 90, m)); col.push(c.r, c.g, c.b);
      if (i < NX && j < NZ) { const o = j * (NX + 1) + i, q = o + NX + 1; idx.push(o, q, o + 1, o + 1, q, q + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const snow = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })); snow.receiveShadow = true; G.add(snow);
    // Gipfel ringsum
    const peak = new THREE.ConeGeometry(1, 1, 9, 5), pp = peak.attributes.position; for (let i = 0; i < pp.count; i++) { const y = pp.getY(i); if (y < 0.49) { const a = Math.atan2(pp.getZ(i), pp.getX(i)), k = 1 + 0.2 * Math.sin(a * 3 + y * 9) + 0.12 * Math.sin(a * 5); pp.setX(i, pp.getX(i) * k); pp.setZ(i, pp.getZ(i) * k); } }
    const pg = peak.toNonIndexed(), pc = [], q = pg.attributes.position; for (let i = 0; i < q.count; i += 3) { const y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3; c.set(y > -0.18 + 0.2 * r() ? '#f3f7ff' : '#7d8798'); for (let k = 0; k < 3; k++) pc.push(c.r, c.g, c.b); } pg.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3)); pg.computeVertexNormals();
    this.#inst(pg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), Array.from({ length: 26 }, (_, k) => { const s = k % 2 ? 1 : -1, h = 220 + r() * 260; return [s * (330 + r() * 170), h * 0.3, -160 + k * 58, h * (0.75 + r() * 0.4), h, r() * 6]; }), false);
    // Tannen mit Schnee am Rand und ein paar auf der Piste
    const tree = [], leaf = (h, w, y, cc) => { const t = new THREE.ConeGeometry(w, h, 8).translate(0, y, 0), n = t.attributes.position, a = []; for (let i = 0; i < n.count; i++) { c.set(cc).lerp(A, n.getY(i) > y ? 0.75 : 0.1); a.push(c.r, c.g, c.b); } t.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); return t; }, stem = new THREE.CylinderGeometry(0.2, 0.26, 1.4, 6).translate(0, 0.5, 0), sc = []; for (let i = 0; i < stem.attributes.position.count; i++) sc.push(0.24, 0.15, 0.09); stem.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
    this.trees = []; for (let k = 0; k < (low ? 260 : 620); k++) { const z = -40 + r() * (LEN + 60), on = k % 26 === 0 && z > 120 && z < LEN - 120, m = on ? (r() * 2 - 1) * 20 : (r() < 0.5 ? -1 : 1) * (27 + r() ** 1.5 * 120); if (on && KICK.some((q) => z > q - 30 && z < q + 60 && Math.abs(m) < 11)) continue; const x = middle(z) + m, s = 0.8 + r() * 0.9; tree.push([x, hill(x, z) - 0.15, z, s, s * (0.9 + r() * 0.4), r() * 6]); if (Math.abs(m) < 40) this.trees.push([x, z, 0.42 * s]); }
    this.#inst(mergeGeometries([stem, leaf(2.6, 1.7, 2.1, '#1d4a34'), leaf(2.2, 1.3, 3.4, '#235a3e'), leaf(1.7, 0.85, 4.6, '#2a6a49')]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), tree, !low);
    // Tore: abwechselnd rot und blau
    this.gates = Array.from({ length: GATES }, (_, k) => { const z = 95 + k * (LEN - 190) / (GATES - 1); return { z, x: middle(z) + (k % 2 ? 1 : -1) * (5 + r() * 5), red: k % 2 === 0, hit: 0 }; });
    for (const red of [true, false]) { const L = this.gates.filter((t) => t.red === red).flatMap((t) => [-3.2, 3.2].map((d) => [t.x + d, hill(t.x + d, t.z), t.z, 1, 1, 0])); this.#inst(mergeGeometries([new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6).translate(0, 1.2, 0), box(1.05, 0.8, 0.04, 0, 1.9, 0)]), new THREE.MeshStandardMaterial({ color: red ? '#ff2d4a' : '#1f7bff', roughness: 0.5, emissive: red ? '#ff2d4a' : '#1f7bff', emissiveIntensity: 0.55 }), L, true); }
    // Schanzen-Kante blau, Start und Ziel
    for (const k of KICK) { const m = new THREE.Mesh(box(11, 0.05, 0.5), new THREE.MeshStandardMaterial({ color: '#1f7bff' })); m.position.set(middle(k), hill(middle(k), k - 0.6) + 0.04, k - 0.6); m.rotation.x = -0.24; G.add(m); }
    G.add(this.#arch('START', '#1f7bff', 14)); G.add(this.#arch('ZIEL', '#ff2d4a', LEN));
    // Gondelbahn: Stützen, Seil, Kabinen, die fahren
    const lx = 40, lineY = (z) => hill(lx + middle(z), z) + 13; this.cab = (z) => [lx + middle(z), lineY(z), z];
    this.#inst(mergeGeometries([new THREE.CylinderGeometry(0.28, 0.42, 15, 8).translate(0, 6.2, 0), box(5, 0.35, 0.4, 0, 13.5, 0)]), new THREE.MeshStandardMaterial({ color: '#59626e', metalness: 0.5, roughness: 0.45 }), Array.from({ length: 13 }, (_, k) => { const z = k * LEN / 12, x = lx + middle(z); return [x, lineY(z) - 13.6, z, 1, 1, 0]; }), true);
    for (const s of [-2.2, 2.2]) { const pts = []; for (let z = 0; z <= LEN; z += 24) { const [x, y] = this.cab(z); pts.push(new THREE.Vector3(x + s, y, z)); } G.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#20242c' }))); }
    this.cabs = new THREE.InstancedMesh(mergeGeometries([box(1.9, 2, 2, 0, -2.6, 0), box(0.1, 1.7, 0.1, 0, -0.8, 0)]), new THREE.MeshStandardMaterial({ color: '#e0243f', roughness: 0.3, metalness: 0.3 }), 16); this.cabs.frustumCulled = false; G.add(this.cabs);
    // andere Skifahrer
    this.others = Array.from({ length: low ? 2 : 5 }, (_, k) => { const f = buildFigure({ shirt: ['#ff7a1a', '#7a3cff', '#19b36b', '#ffd23a', '#e0409a'][k], trim: '#ffffff', kind: 'driver' }); this.gear(f, ['#19b36b', '#ffd23a', '#ff2e88', '#1f7bff', '#ff7a1a'][k]); G.add(f.root); return { f, z: 90 + k * 190, v: 9 + k * 1.3, w: k * 1.7, off: (k - 2) * 5 }; });
    // Schneeflocken rund um die Kamera
    const n = low ? 220 : 700, fp = new Float32Array(n * 3); for (let i = 0; i < n; i++) { fp[i * 3] = r() * 50 - 25; fp[i * 3 + 1] = r() * 26; fp[i * 3 + 2] = r() * 50 - 25; } const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    this.flakes = new THREE.Points(fg, new THREE.PointsMaterial({ color: '#ffffff', size: 0.09, transparent: true, opacity: 0.85, depthWrite: false })); this.flakes.frustumCulled = false; G.add(this.flakes);
    // Schneestaub hinter den Skiern
    this.dust = Array.from({ length: 70 }, () => ({ t: 0, p: new THREE.Vector3(), v: new THREE.Vector3() })); this.dustM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.8 }), 70); this.dustM.frustumCulled = false; G.add(this.dustM); this.di = 0;
    this.ui = document.createElement('div'); this.ui.className = 'ski-hud hidden'; this.ui.innerHTML = '<b>0,0</b><span></span>'; P.el.appendChild(this.ui);
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.#cabs(0);
  }
  #inst(geo, mat, list, shadow) {
    if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    list.forEach(([x, y, z, s, h, ry], i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), new THREE.Vector3(s, h, s)))); m.castShadow = shadow; m.frustumCulled = false; this.group.add(m);
  }
  #arch(txt, col, z) {
    const g = new THREE.Group(), x = middle(z), cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const c = cv.getContext('2d'); c.fillStyle = col; c.fillRect(0, 0, 512, 96); c.fillStyle = '#fff'; c.font = 'italic 900 76px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 256, 52);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 7, 12), m); p.position.set(s * 10, hill(x + s * 10, z) + 3, 0); g.add(p); }
    const b = new THREE.Mesh(new THREE.PlaneGeometry(20, 2.4), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: THREE.DoubleSide })); b.rotation.y = Math.PI; b.position.y = hill(x, z) + 6.2; g.add(b); g.position.set(x, 0, z); return g;
  }
  // Ski, Stöcke und Helm an eine Figur hängen
  gear(f, col) {
    const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.25, metalness: 0.2 }), dark = new THREE.MeshStandardMaterial({ color: '#14161b', roughness: 0.4 });
    for (const s of [-1, 1]) { const k = new THREE.Mesh(mergeGeometries([box(0.1, 0.025, 1.65, 0, 0, 0.1), box(0.1, 0.025, 0.3).rotateX(-0.6).translate(0, 0.08, 1.03)]), m); k.position.set(s * 0.13, 0.015, 0); k.castShadow = true; g.add(k); }
    f.root.add(g); const poles = []; for (const a of [f.joints.armL, f.joints.armR]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.15, 6).rotateX(1.15).translate(0, -0.42, -0.42), dark); a.b.add(p); poles.push(p); }
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.155, 18, 12, 0, 6.3, 0, 1.75), m); h.position.set(0, 0.12, -0.005); f.head.add(h); const go = new THREE.Mesh(box(0.2, 0.075, 0.05), dark); go.position.set(0, 0.1, 0.125); f.head.add(go);
    return () => { g.removeFromParent(); h.removeFromParent(); go.removeFromParent(); poles.forEach((p) => p.removeFromParent()); };
  }

  start() {
    const C = this.P.crew, w = C.walker; this.on = true; this.group.visible = true; this.t = 0; this.run = false; this.done = false; this.got = 0; this.v = 0; this.vy = 0; this.air = false; this.airT = 0; this.fall = 0; this.next = 0; for (const g of this.gates) g.hit = 0;
    this.off ||= this.gear(w.fig, '#ff2e88'); w.physics.reset(new THREE.Vector3(0, 0, 0), 0); this.x = 0; this.z = 2; this.yaw = 0; this.y = hill(0, 2); this.vx = 0; this.vz = 0; w.object.rotation.order = 'YXZ';
    C.camYaw = 0; C.camPitch = 0.2; C.camFirst = true; this.ui.classList.remove('hidden'); this.#sync(0.016); P_help(C, [['A/D', 'lenken'], ['W', 'schneller'], ['S', 'bremsen'], ['Leertaste', 'springen']]); document.body.classList.add('pu-ski');
    this.P.banner('AB AUF DIE PISTE!', C.touch ? 'Joystick zur Seite: lenken · nach vorn: schneller · zurück: bremsen · fahr durch die Tore' : 'A/D lenken · W schneller · S bremsen · Leertaste springen · fahr durch die Tore', 5);
  }
  stop() { if (!this.on) return; P_help(this.P.crew, [['E', 'sprinten'], ['Shift', 'ducken'], ['Leertaste', 'springen']]); document.body.classList.remove('pu-ski'); const w = this.P.crew.walker; this.on = false; this.group.visible = false; this.ui.classList.add('hidden'); this.off?.(); this.off = null; w.object.rotation.set(0, 0, 0); w.object.rotation.order = 'XYZ'; }

  tick(dt) {
    if (!dt) return; dt = Math.min(dt, 0.05);
    const P = this.P, C = P.crew, i = P.game.input, lock = this.L.fading || P.game.paused, K = lock || this.done ? { fwd: this.done ? -1 : 0, side: 0 } : C.keys(), jump = !lock && (i.keys.has('Space') || i.virtual.has('jump'));
    this.fall = Math.max(0, this.fall - dt); const ok = this.fall <= 0; let sp = Math.hypot(this.vx, this.vz);
    // lenken: bei hohem Tempo weitere Kurven
    this.turn = (this.turn || 0) + ((ok ? -K.side * (this.air ? 1.2 : 2.5 - Math.min(1.2, sp * 0.045)) : 0) - (this.turn || 0)) * Math.min(1, dt * 7); this.yaw = wrap(this.yaw + this.turn * dt);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), e = 0.8, sx = (hill(this.x + e, this.z) - hill(this.x - e, this.z)) / (2 * e), sz = (hill(this.x, this.z + e) - hill(this.x, this.z - e)) / (2 * e);
    if (!this.air) {
      const along = this.vx * fx + this.vz * fz, side = this.vx * fz - this.vz * fx, slope = -(sx * fx + sz * fz), tuck = K.fwd > 0.3, br = K.fwd < -0.3;
      let a = along + (slope * 9.8 - Math.sign(along) * 0.35 - along * Math.abs(along) * (tuck ? 0.0024 : 0.0046) - (br ? Math.sign(along) * Math.min(9, 2 + Math.abs(along) * 0.6) : 0)) * dt; if (ok && !br && a < 5 && !lock) a += dt * 4.5; if (br && Math.abs(a) < 0.5) a = 0; if (!ok) a *= Math.exp(-dt * 3.4);
      const s = side * Math.exp(-dt * (br ? 2 : 5)); this.vx = fx * a + fz * s; this.vz = fz * a - fx * s; this.edge = Math.min(1, Math.abs(side) * 0.16 + (br ? 0.8 : 0) + Math.abs(this.turn) * 0.16 * Math.min(1, sp / 12)); this.tuck = tuck; this.brk = br;
    }
    const y0 = hill(this.x, this.z); this.x += this.vx * dt; this.z += this.vz * dt; const y1 = hill(this.x, this.z);
    if (this.z < -8) { this.z = -8; this.vz = Math.max(0, this.vz); } const lim = middle(this.z), dx = this.x - lim; if (Math.abs(dx) > 62) { this.x = lim + Math.sign(dx) * 62; this.vx *= 0.4; }
    if (this.air) { this.vy -= 9.8 * dt; this.y += this.vy * dt; this.airT += dt; if (this.y <= y1) { const into = (y1 - y0) / dt - this.vy; this.air = false; this.y = y1; this.land = 0.25; if (this.airT > 0.9) { P.game.audio.coin?.(); P.banner(`${this.airT.toFixed(1).replace('.', ',')} s IN DER LUFT!`, `${Math.round(this.jumpAt ? Math.hypot(this.x - this.jumpAt[0], this.z - this.jumpAt[1]) : 0)} m weit`, 1.6); } if (into > 13) this.#crash(); } }
    else {
      const vg = (y1 - y0) / dt; if (jump && !this.jw && ok) { this.vy = Math.max(vg, this.vy) + 4.6; this.#off(); } else if (this.vy - 9.8 * dt > vg + 1.1 && sp > 7) { this.#off(); } else { this.y = y1; this.vy = vg; }
    }
    this.jw = jump; this.land = Math.max(0, (this.land || 0) - dt);
    if (ok && this.y - y1 < 2) for (const [tx, tz, r] of this.trees) if (Math.abs(tz - this.z) < 1 && Math.hypot(tx - this.x, tz - this.z) < r + 0.25 && sp > 2) { this.#crash(); this.x += Math.sign(this.x - tx || 1) * 1.1; break; }
    // Uhr und Tore
    if (!this.run && this.z > 14 && !this.done) { this.run = true; this.t = 0; P.game.audio.click(); } if (this.run) this.t += dt;
    for (; this.next < GATES && this.z > this.gates[this.next].z; this.next++) { const g = this.gates[this.next]; g.hit = Math.abs(this.x - g.x) < 3.4 ? 1 : -1; if (g.hit > 0) { this.got++; P.game.audio.coin?.(); } }
    if (this.run && this.z > LEN) this.#finish();
    sp = Math.hypot(this.vx, this.vz); if (!this.air && sp > 5 && this.edge > 0.18 && !P.game.paused) for (let k = 0; k < (this.edge > 0.5 ? 3 : 1); k++) { const d = this.dust[this.di = (this.di + 1) % 70]; d.t = 0.5; d.p.set(this.x - fx * 0.7 + (Math.random() - 0.5) * 0.5, this.y + 0.05, this.z - fz * 0.7); d.v.set(this.vx * 0.35 + (Math.random() - 0.5) * 3 + fz * Math.sign(this.turn || 1) * 2.5, 1.2 + Math.random() * 2.2, this.vz * 0.35 + (Math.random() - 0.5) * 2); }
    this.#sync(dt); this.#world(dt);
    const T = `${this.t.toFixed(1).replace('.', ',')} s`, s2 = `Tore ${this.got}/${GATES}${this.best ? ` · Rekord ${this.best.toFixed(1).replace('.', ',')} s` : ''}`; if (this.uT !== T + s2) { this.uT = T + s2; this.ui.firstChild.textContent = T; this.ui.lastChild.textContent = s2; }
  }
  #off() { this.air = true; this.airT = 0; this.jumpAt = [this.x, this.z]; this.y += 0.02; }
  #crash() { this.fall = 1.5; this.vx *= 0.35; this.vz *= 0.35; this.P.game.audio.crash(0.3); this.P.banner('HINGEFALLEN!', 'Aufstehen und weiter!', 1.2); }
  #finish() {
    // jedes verpasste Tor kostet 2 Sekunden
    const P = this.P, sv = P.game.save, miss = GATES - this.got, t = +(this.t + miss * 2).toFixed(1), rec = !this.best || t < this.best; this.run = false; this.done = true; if (rec) { this.best = t; sv.life = { ...(sv.life || {}), ski: t }; }
    P.earn(5 + Math.round(this.got * 0.8) + (rec ? 5 : 0), 'Skiabfahrt'); P.game.audio.fanfare?.(); const n = (v) => v.toFixed(1).replace('.', ',');
    setTimeout(() => { if (!this.on || !this.done) return; P.result(`<h2>${rec ? 'NEUER REKORD!' : 'IM ZIEL!'}</h2><p class="pu-res-sub">${n(t)} s · Tore ${this.got}/${GATES}${miss ? ` (+${miss * 2} s Strafe)` : ' · fehlerfrei!'}${rec ? '' : ` · Rekord ${n(this.best)} s`}</p><div class="pu-res-btns"><button class="btn cyan" data-pu="again">Nochmal hoch</button><button class="btn ghost" data-pu="city">In die Stadt</button></div>`, { again: () => { P.hideResult(); this.L.fade(() => this.start()); }, city: () => { P.hideResult(); this.L.fade(() => this.L.backFromSki()); } }); }, 1500);
  }
  #sync(dt) {
    const w = this.P.crew.walker, ph = w.physics, o = w.object, sp = Math.hypot(this.vx, this.vz), e = 0.7, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), pitch = this.air ? Math.atan2(-this.vy, 14) * 0.6 : -Math.atan2(hill(this.x + fx * e, this.z + fz * e) - hill(this.x - fx * e, this.z - fz * e), 2 * e);
    ph.position.set(this.x + this.at.x, this.y, this.z + this.at.z); ph.velocity.set(this.vx, 0, this.vz); ph.speed = sp; ph.yaw = this.yaw; ph.yawRate = 0;
    const down = this.fall > 0.4; this.pi = (this.pi || 0) + (pitch - (this.pi || 0)) * Math.min(1, dt * 12); this.ro = (this.ro || 0) + ((this.air ? 0 : -(this.turn || 0) * Math.min(0.24, sp * 0.013)) - (this.ro || 0)) * Math.min(1, dt * 8);
    o.position.copy(ph.position); o.rotation.set(this.pi, this.yaw + (this.brk && !this.air && sp > 1.5 ? 0.9 : 0), down ? 0 : this.ro); w.ers = 1; w.ersActive = false;
    w.fig.animate(dt, 0, down ? 'prone' : this.done && sp < 3 ? 'cheer' : this.air ? 'skiAir' : this.land > 0 ? 'land' : this.tuck ? 'skiTuck' : 'ski');
  }
  #cabs(t) { for (let k = 0; k < 16; k++) { const u = ((k / 16 + t * 0.0045) % 1) * 2, up = u < 1, z = LEN * (up ? 1 - u : u - 1), [x, y] = this.cab(z); this.cabs.setMatrixAt(k, this.M.makeTranslation(x + (up ? 2.2 : -2.2), y, z)); } this.cabs.instanceMatrix.needsUpdate = true; }
  #world(dt) {
    this.time = (this.time || 0) + dt; this.#cabs(this.time);
    for (const s of this.others) { s.z += s.v * dt; if (s.z > LEN - 5) s.z = 25; s.w += dt * 1.1; const x = middle(s.z) + s.off + Math.sin(s.w) * 5, dx = (middle(s.z + 1) - middle(s.z)) + Math.cos(s.w) * 5 * 1.1 / s.v; s.f.root.position.set(x, hill(x, s.z), s.z); s.f.root.rotation.order = 'YXZ'; s.f.root.rotation.set(Math.atan2(hill(x, s.z - 0.7) - hill(x, s.z + 0.7), 1.4), Math.atan2(dx, 1), Math.sin(s.w) * 0.16); if (Math.abs(s.z - this.z) < 130) s.f.animate(dt, 0, 'ski'); }
    const c = this.P.game.camera.position, a = this.flakes.geometry.attributes.position; for (let i = 0; i < a.count; i++) { let y = a.getY(i) - dt * 2.2; if (y < 0) y += 26; a.setY(i, y); } a.needsUpdate = true; this.flakes.position.set(c.x - this.at.x, c.y - 13, c.z - this.at.z);
    this.dust.forEach((d, i) => { d.t = Math.max(0, d.t - dt); d.v.y -= 7 * dt; d.p.addScaledVector(d.v, dt); const s = d.t > 0 ? 0.5 + (0.5 - d.t) * 3 : 0; this.dustM.setMatrixAt(i, this.M.makeScale(s, s, s).setPosition(d.p)); }); this.dustM.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.stop(); this.group.removeFromParent(); this.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.name !== 'Figure' && o.geometry && !o.parent?.name?.includes('Figure')) o.geometry.dispose(); }); }
}
