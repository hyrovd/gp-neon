import * as THREE from 'three';

// Flucht durch die Luft: leuchtende Ringe zwischen Hochhäusern, über Berge und knapp übers Wasser, am Ende selbst landen.
// Verpasste Ringe: Die Polizei-Hubschrauber holen auf. Hubschrauber und Flugzeug haben eigene Strecken.
const V = (x, y, z) => new THREE.Vector3(x, y, z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const STRIP = { x: -40, z: 770, l: 380, w: 26 };   // geheime Landebahn auf der Insel (Richtung Westen)
export const HIDEOUT = [-390, -250];
const PLANE = [[-790, -455, 48], [-655, -590, 78], [-455, -655, 62], [-225, -610, 46], [20, -590, 70], [215, -470, 50], [420, -395, 74], [640, -270, 44], [735, -30, 40], [730, 240, 34], [720, 470, 34], [625, 665, 26], [480, 768, 20], [345, 770, 15]];

export class Flight {
  // net = Ringe vom Freund (er fliegt, ich sitze daneben)
  constructor(coup, kind, net = null) {
    const P = this.p = coup.p, d = coup.diff, C = P.city; this.coup = coup; this.kind = kind; this.i = 0; this.hit = 0; this.miss = 0; this.combo = 0; this.done = false; this.t = 0; this.tail = 0;
    this.group = new THREE.Group(); this.group.name = 'Flight'; P.game.scene.add(this.group);
    this.R = kind === 'plane' ? [22, 19, 17, 14][d] : [13, 11, 9.5, 8][d]; this.move = [0, 0, 2.5, 4][d];
    this.passive = !!net; const list = net ? net.map(([x, y, z]) => V(x, y, z)) : kind === 'plane' ? PLANE.filter((_, i) => d >= 3 || ![2, 7].includes(i)).map(([x, z, y]) => V(x, y, z)) : this.#heliCourse([5, 7, 9, 11][d]);
    if (kind === 'plane' && !net) for (const q of list) if (q.z < 520) q.y = Math.max(q.y, this.#top(q.x, q.z, this.R + 6) + this.R + 5);
    // Häuser, Kräne oder Berge zwischen zwei Ringen -> beide höher setzen
    if (kind === 'plane' && !net) for (let i = 1; i < list.length - 2; i++) { const a = list[i - 1], b = list[i]; let top = 0; for (let k = 1; k < 12; k++) top = Math.max(top, this.#top(a.x + (b.x - a.x) * k / 12, a.z + (b.z - a.z) * k / 12, 9)); if (top) { a.y = Math.max(a.y, top + 11); b.y = Math.max(b.y, top + 11); } }
    const from = P.crew.vehicle.physics.position; this.rings = list.map((pos, i) => { const a = i ? list[i - 1] : from, b = list[i + 1] || pos.clone().add(pos.clone().sub(a)), dir = b.clone().sub(a).setY(0).normalize(); return { pos, y0: pos.y, dir, near: false, state: '' }; });
    this.end = kind === 'plane' ? V(STRIP.x, 0.35, STRIP.z) : V(HIDEOUT[0], C.roofAt(...HIDEOUT), HIDEOUT[1]);
    this.#meshes(); if (kind === 'plane') { this.#island(); C.strip = STRIP; }
  }
  #top(x, z, r) { const C = this.p.city; let t = C.roofAt(x, z); for (let k = 0; k < 8; k++) t = Math.max(t, C.roofAt(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r)); return t; }
  #clear(a, b, m) { const C = this.p.city, n = Math.ceil(a.distanceTo(b) / 5); for (let k = 1; k < n; k++) { const t = k / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t; for (const [u, v] of [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]]) if (C.roofAt(x + u, z + v) > y - 3) return false; } return true; }
  // Hubschrauber: durch die Straßenschluchten der Innenstadt, über den Strand, dann zum Versteck. Jede Verbindung ist frei von Häusern.
  #heliCourse(n) {
    const C = this.p.city, start = this.p.crew.heli.physics.position.clone(), end = V(HIDEOUT[0], 26, HIDEOUT[1]), pool = [], R = this.R, y0 = start.y;
    for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) { const x = -300 + i * 100, z = -200 + j * 100; for (const [a, b] of [[0, 0], [50, 0], [0, 50]]) pool.push(V(x + a, 15 + ((i * 7 + j * 5 + a) % 5) * 4, z + b)); }
    for (let x = -420; x <= 420; x += 140) pool.push(V(x, R + 3, 606)); for (const [x, z] of [[470, 40], [470, 250], [0, 270], [-200, 280], [-420, 120], [-430, -90], [430, -270], [150, -290], [-130, -290], [640, 60], [640, 330], [-380, 420]]) pool.push(V(x, 0, z));
    const ok = pool.filter((p) => { const t = this.#top(p.x, p.z, Math.min(R, 6)); if (!p.y || t > p.y - 4) p.y = this.#top(p.x, p.z, R) + R + 5; return p.y < 75; });
    let best = null, bs = -1; const rnd = Math.random;
    // Startet er direkt neben einem hohen Haus, erst weiter oben suchen (senkrecht steigen geht immer)
    for (const up of [26, 48, 75, 110]) { if (best?.length === n) break; start.y = y0 + up; best = null; bs = -1; for (let t = 0; t < 260; t++) {
      const L = []; let a = start, dir = null, score = 0;
      while (L.length < n) {
        const left = n - L.length, c = ok.filter((p) => { if (L.includes(p)) return false; const e = Math.hypot(p.x - a.x, p.z - a.z); if (e < 80 || e > (L.length ? 260 : 420)) return false; if (Math.hypot(p.x - end.x, p.z - end.z) > 130 + left * 175) return false; if (dir != null && Math.abs(wrap(Math.atan2(p.x - a.x, p.z - a.z) - dir)) > (t < 150 ? 1.2 : 1.65)) return false; return true; });
        let q = null; for (let k = 0; k < 7 && c.length; k++) { const p = c.splice(Math.floor(rnd() * c.length), 1)[0]; if (this.#clear(a, p, t < 150 ? 11 : 4)) { q = p; break; } } if (!q) break;
        score += q.y < 30 ? 2 : 1; dir = Math.atan2(q.x - a.x, q.z - a.z); L.push(q); a = q;
      }
      score += L.length * 3 - Math.hypot(a.x - end.x, a.z - end.z) / 90; if (L.length && score > bs) { bs = score; best = L; } if (L.length === n && t > 60) break;
    } }
    // Notfall: gleichmäßig verteilte Ringe über den Dächern, damit es nie zu wenige gibt
    if (best?.length !== n) best = Array.from({ length: n }, (_, i) => { const k = (i + 1) / (n + 1), dx = end.x - start.x, dz = end.z - start.z, l = Math.hypot(dx, dz) || 1, s = Math.sin(k * Math.PI) * (l < 500 ? 230 : 70) * (Math.hypot((start.x + end.x) / 2 - dz / l * 230, (start.z + end.z) / 2 + dx / l * 230) < Math.hypot((start.x + end.x) / 2 + dz / l * 230, (start.z + end.z) / 2 - dx / l * 230) ? 1 : -1), x = start.x + dx * k - dz / l * s, z = start.z + dz * k + dx / l * s; return V(x, this.#top(x, z, R + 6) + R + 6, z); });
    return (best || [V(0, 60, 0)]).map((p) => p.clone());
  }
  #meshes() {
    const g = new THREE.TorusGeometry(this.R, Math.max(0.35, this.R * 0.045), 12, 64), g2 = new THREE.TorusGeometry(this.R * 0.9, 0.09, 8, 64), f = new THREE.CircleGeometry(this.R * 0.9, 48);
    this.vis = [0, 1, 2].map((k) => { const o = new THREE.Group(), c = [[2.6, 1.9, 0.35], [0.35, 1.25, 2.2], [0.2, 0.5, 0.9]][k], m = new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), toneMapped: false, transparent: true, opacity: [1, 0.85, 0.5][k] }), fm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.9, 0.2), transparent: true, opacity: k ? 0 : 0.1, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }); o.add(new THREE.Mesh(g, m), new THREE.Mesh(g2, m)); if (!k) o.add(new THREE.Mesh(f, fm)); this.group.add(o); return o; });
    const b = this.pop = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#7dff9a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); b.visible = false; this.group.add(b);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(this.kind === 'plane' ? 11 : 6, this.kind === 'plane' ? 11 : 6, 120, 28, 1, true).translate(0, 60, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.6, 0.8), transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending })); this.beam.position.copy(this.end); this.beam.visible = false; this.group.add(this.beam);
  }
  // kleine Insel mit Landebahn, Palmen und Lichtern
  #island() {
    const s = STRIP, G = new THREE.Group(); G.position.set(s.x, 0, s.z); this.group.add(G); const off = { polygonOffset: true };
    const sand = new THREE.CylinderGeometry(1, 1.09, 3.2, 72, 1).scale(s.l / 2 + 46, 1, 62), p = sand.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.05 * Math.sin(a * 5) + 0.035 * Math.sin(a * 9 + 1); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } sand.computeVertexNormals();
    const add = (g, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.receiveShadow = true; G.add(q); return q; }; add(sand, new THREE.MeshStandardMaterial({ color: '#dcc592', roughness: 0.98 }), 0, -1.38);
    add(new THREE.CircleGeometry(1, 60).rotateX(-Math.PI / 2).scale(s.l / 2 + 24, 1, 44), new THREE.MeshStandardMaterial({ color: '#71984a', roughness: 1, ...off, polygonOffsetFactor: -1 }), 0, 0.24);
    const c = document.createElement('canvas'); c.width = 1024; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#4a4d52'; x.fillRect(0, 0, 1024, 96); for (let k = 0; k < 5000; k++) { x.fillStyle = `rgba(${k % 2 ? 0 : 255},${k % 2 ? 0 : 255},${k % 2 ? 0 : 255},.05)`; x.fillRect(Math.random() * 1024, Math.random() * 96, 5, 2); } x.fillStyle = '#eee'; x.fillRect(0, 4, 1024, 2); x.fillRect(0, 90, 1024, 2); for (let k = 90; k < 940; k += 60) x.fillRect(k, 46, 32, 4); for (const a of [16, 968]) for (let k = 0; k < 6; k++) x.fillRect(a, 12 + k * 13, 40, 6);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; add(new THREE.PlaneGeometry(s.l, s.w).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, ...off, polygonOffsetFactor: -3 }), 0, 0.3);
    const M = new THREE.Matrix4(), n = 32, lm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 3, 1.2), toneMapped: false }), n); for (let k = 0; k < n; k++) lm.setMatrixAt(k, M.makeTranslation(-s.l / 2 + Math.floor(k / 2) * s.l / 15, 0.5, (k % 2 ? 1 : -1) * (s.w / 2 + 1))); lm.computeBoundingSphere(); G.add(lm);
    const tr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.32, 8, 7).translate(0, 4, 0), new THREE.MeshStandardMaterial({ color: '#8a6f4e', roughness: 0.9 }), 26), leaf = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4).scale(0.42, 0.07, 2.3).translate(0, 0, 1.9).rotateX(0.32), new THREE.MeshStandardMaterial({ color: '#4d8a3a', roughness: 0.85 }), 26 * 8), Q = new THREE.Matrix4(); for (let k = 0; k < 26; k++) { const a = k * 0.7 + 0.2, X = Math.cos(a) * (s.l / 2 + 18 + (k * 7) % 18) * (k % 3 ? 0.62 : 0.9), Z = (k % 2 ? 1 : -1) * (30 + (k * 5) % 17); tr.setMatrixAt(k, M.makeTranslation(X, 0, Z)); for (let j = 0; j < 8; j++) leaf.setMatrixAt(k * 8 + j, Q.makeRotationY(j * 0.785 + k).setPosition(X, 8, Z)); } tr.computeBoundingSphere(); leaf.computeBoundingSphere(); tr.castShadow = leaf.castShadow = true; G.add(tr, leaf);
    const hut = new THREE.MeshStandardMaterial({ color: '#b08a5c', roughness: 0.9 }), h = add(new THREE.BoxGeometry(9, 3.4, 6), hut, -s.l / 2 + 40, 1.9, -28), r = add(new THREE.ConeGeometry(7.4, 2.8, 4).rotateY(Math.PI / 4), new THREE.MeshStandardMaterial({ color: '#8b3b2e', roughness: 0.8 }), -s.l / 2 + 40, 5, -28); h.castShadow = r.castShadow = true;
  }

  get landing() { return this.i >= this.rings.length; }
  get target() { return this.landing ? this.end : this.rings[this.i].pos; }
  get title() { return this.landing ? (this.kind === 'plane' ? '🏝️ Lande auf der Insel' : '🏠 Lande am Versteck') : `Ring ${this.i + 1}/${this.rings.length}${this.combo > 1 ? ` · x${this.combo}` : ''}`; }
  get sub() { const t = this.target, p = this.p.player.physics.position, d = Math.round(Math.hypot(t.x - p.x, t.z - p.z)), h = Math.round(t.y - p.y); return `${d} m${this.landing ? '' : h > 5 ? ` · ⬆ ${h} m` : h < -5 ? ` · ⬇ ${-h} m` : ' · Höhe passt'}`; }

  update(dt) {
    if (this.done) return; const P = this.p, crew = P.crew, ph = crew.vehicle.physics, p = ph.position; this.t += dt; this.tail = Math.max(0, this.tail - dt);
    for (const [k, r] of this.rings.entries()) if (this.move) r.pos.y = r.y0 + Math.sin(this.t * 0.9 + k * 1.7) * this.move * (r.y0 > this.R + 6 ? 1 : 0.2);
    this.vis.forEach((o, k) => { const r = this.rings[this.i + k]; o.visible = !!r; if (!r) return; o.position.copy(r.pos); o.rotation.y = Math.atan2(r.dir.x, r.dir.z); o.scale.setScalar(k ? 1 : 1 + Math.sin(this.t * 5) * 0.025); });
    if (this.pop.visible) { this.popT += dt * 2.2; this.pop.scale.setScalar(1 + this.popT * 0.7); this.pop.material.opacity = Math.max(0, 1 - this.popT); if (this.popT > 1) this.pop.visible = false; }
    this.beam.visible = this.landing;
    if (this.passive) { const f = P.duo?.d?.fl; if (f) { if (f[1] > this.hit) { const r = this.rings[f[0] - 1]; if (r) { this.pop.visible = true; this.popT = 0; this.pop.position.copy(r.pos); this.pop.rotation.y = Math.atan2(r.dir.x, r.dir.z); } P.game.audio.coin?.(); P.earn(8 + this.coup.diff * 5, `Ring ${f[0]}/${this.rings.length}`); } else if (f[2] > this.miss) { this.tail = 6; P.banner('RING VERPASST!', 'Die Polizei holt auf!', 1.6); } [this.i, this.hit, this.miss, this.combo] = f; } return; }
    if (this.landing && this.kind === 'plane' && crew.aloft) this.#assist(dt, ph, p);
    if (!crew.aloft) return;
    if (!this.landing) {
      const r = this.rings[this.i], dx = p.x - r.pos.x, dz = p.z - r.pos.z, s = dx * r.dir.x + dz * r.dir.z, side = Math.hypot(dx * r.dir.z - dz * r.dir.x, p.y + 1.4 - r.pos.y), flat = Math.hypot(dx, dz);
      if (flat < 110) r.near = true;
      if (r.s != null && r.s < 0 !== s < 0 && Math.abs(s - r.s) < 30 && side < this.R * 1.02) this.#next(true, side); else if (r.near && (s > 22 || (r.min != null && flat > r.min + 70))) this.#next(false);
      r.s = s; r.min = Math.min(r.min ?? 1e9, flat);
    } else if (this.kind === 'plane') { if (this.#onStrip(p) && p.y < 0.9 && ph.speed < 9) this.done = true; else if (this.#onStrip(p) && p.y < 0.9 && !this.brake) { this.brake = true; P.banner('GELANDET!', 'Es bremst von selbst!', 1.8); } }
    else if (Math.hypot(p.x - this.end.x, p.z - this.end.z) < 10 && crew.air < 0.5 && Math.hypot(ph.velocity.x, ph.velocity.z) < 5) this.done = true;
  }
  // Landehilfe: im Anflug sanft auf die Bahnmitte ziehen; wer im Wasser landet, darf neu starten
  #assist(dt, ph, p) {
    const a = wrap(ph.yaw + Math.PI / 2), near = p.x > STRIP.x - STRIP.l / 2 && p.x < STRIP.x + STRIP.l / 2 + 330, dz = p.z - STRIP.z;
    if (near && Math.abs(dz) < 60 && Math.abs(a) < 0.75) { const want = -Math.PI / 2 - Math.max(-0.4, Math.min(0.4, dz * 0.03)); ph.yaw += wrap(want - ph.yaw) * Math.min(1, dt * 0.9); }
    if (!this.#onStrip(p) && p.y < 1.4 && ph.speed < 15 && !this.wet) { this.wet = true; this.p.banner('DANEBEN GELANDET!', `Starte einfach nochmal: ${this.p.crew.touch ? 'Joystick nach hinten ziehen' : 'S halten'}`, 3); } else if (p.y > 6) this.wet = false;
  }
  #onStrip(p) { return Math.abs(p.x - STRIP.x) < STRIP.l / 2 + 10 && Math.abs(p.z - STRIP.z) < STRIP.w / 2 + 5; }
  #next(ok, side = 0) {
    const P = this.p, r = this.rings[this.i], g = P.game; r.state = ok ? 'ok' : 'weg'; this.i++;
    if (ok) {
      this.hit++; this.combo++; this.pop.visible = true; this.popT = 0; this.pop.position.copy(r.pos); this.pop.rotation.y = Math.atan2(r.dir.x, r.dir.z); g.audio.coin?.(); const mid = side < this.R * 0.35, n = 8 + this.coup.diff * 5 + Math.min(5, this.combo) * 2 + (mid ? 6 : 0); P.earn(n, mid ? 'Ring genau in der Mitte!' : `Ring ${this.i}/${this.rings.length}`);
      if (this.combo === 3 || this.combo === 6 || this.combo === 9) P.banner(`${this.combo} RINGE AM STÜCK!`, 'Die Polizei fällt zurück', 1.5); this.tail = 0; for (const h of P.helis) if (h.group.visible && this.combo >= 3) h.lag = 3;
    } else {
      this.miss++; this.combo = 0; this.tail = 6; P.banner('RING VERPASST!', 'Die Polizei holt auf!', 1.6); g.audio.coinLoss?.(); const p = P.player.physics.position; for (const h of P.helis) if (h.group.visible && h.on) { const d = Math.hypot(h.pos.x - p.x, h.pos.z - p.z); if (d > 60) { h.pos.x += (p.x - h.pos.x) * 0.5; h.pos.z += (p.z - h.pos.z) * 0.5; } }
    }
    if (this.landing) { const all = !this.miss; if (P.stars > 0 && this.miss <= this.rings.length / 2) P.escaped(); if (all) P.earn(35 + this.coup.diff * 25, 'Alle Ringe geschafft!'); P.banner(all ? 'PERFEKT GEFLOGEN!' : 'LETZTER RING!', this.kind === 'plane' ? `Runter auf die Insel: ${P.crew.touch ? 'Joystick nach vorn' : 'W halten'}` : `Lande im grünen Licht am Versteck (${P.crew.touch ? 'Runter' : 'S'} halten)`, 3.6); }
  }
  draw(x, H, k) { x.lineWidth = 2; for (let i = this.i; i < Math.min(this.rings.length, this.i + 4); i++) { const q = this.rings[i].pos; x.strokeStyle = i === this.i ? '#ffd23a' : '#57b8ff'; x.beginPath(); x.arc((q.x + H) * k, (q.z + H) * k, i === this.i ? 4.5 : 3, 0, 7); x.stroke(); } if (this.landing) { x.fillStyle = '#5bffa0'; x.beginPath(); x.arc((this.end.x + H) * k, (this.end.z + H) * k, 5, 0, 7); x.fill(); } }
  dispose() { this.p.city.strip = null; this.group.removeFromParent(); this.group.traverse((o) => o.geometry?.dispose?.()); }
}
