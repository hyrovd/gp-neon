import * as THREE from 'three';
import { buildBag } from './Figure.js?v=20261223225557';
import { writeSave } from '../utils/storage.js?v=20261223225557';

// "Der große Coup": hinfahren, hineinlaufen, Kameras + Laser ausweichen, Tresor knacken, Taschen holen, mit dem Hubschrauber fliehen.
// Die Räume liegen direkt im Gebäude (Außenhülle wird ausgeblendet, solange man drin ist). Keine Waffen, keine Verletzten.
// Raum-Koordinaten: Tür bei z = 0, nach innen negativ, x = links/rechts.

export const COUPS = [
  { id: 'juwelier', name: 'Juwelier', icon: '💎', cams: 2, lasers: 2, stops: 3, bags: 3, value: 150, stars: 3, floor: '#3a3446', wall: '#d9cfc0' },
  { id: 'bank', name: 'Bank', icon: '🏦', cams: 3, lasers: 3, stops: 4, bags: 5, value: 260, stars: 3, floor: '#b9ad98', wall: '#e9e2d0' },
  { id: 'casino', name: 'Casino', icon: '🎰', cams: 5, lasers: 4, stops: 5, bags: 7, value: 420, stars: 4, floor: '#7a1830', wall: '#caa15a' },
];
const HI = 5.2;   // Raumhöhe

export class Coup {
  constructor(p, level) {
    this.p = p; this.level = level; this.c = COUPS[level - 1]; this.place = p.city.places[this.c.id];
    this.phase = 'fahren'; this.inside = false; this.sus = 0; this.taken = 0; this.alarm = false; this.time = 0; this.hold = 0;
    this.group = new THREE.Group(); this.group.name = 'Coup'; p.game.scene.add(this.group);
    this.#room(); this.#marker(); this.#ui();
    p.banner(`${this.c.icon} ${this.c.name.toUpperCase()}`, 'Fahr hin und parke dein Fluchtauto nah am Eingang', 4);
  }

  get door() { return this.doorV ||= new THREE.Vector3(this.place.x, 0, this.place.z + 1.4); }
  world(x, z) { return new THREE.Vector3(this.place.x + x, 0, this.place.z + z); }
  local(v) { return [v.x - this.place.x, v.z - this.place.z]; }

  // ------------------------------------------------------------ Räume
  #room() {
    const { w, d } = this.place, c = this.c, G = this.room = new THREE.Group(), W = w / 2 - 0.6, D = d - 0.6, zA = this.zA = -D * 0.46, zB = this.zB = -D * 0.7, gx = this.gx = -W * 0.62, vx = this.vx = W * 0.6;
    G.position.set(this.place.x, 0.1, this.place.z); G.visible = false; this.group.add(G);
    const S = this.solids = [], mat = (col, o) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.7, ...o }), wall = mat(c.wall), gold = mat('#d8b25a', { metalness: 0.8, roughness: 0.28 }), dark = mat('#2b2f38', { roughness: 0.4, metalness: 0.5 });
    const box = (x0, x1, z0, z1, h, m, o = {}) => { const q = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h, z1 - z0), m); q.position.set((x0 + x1) / 2, (o.y || 0) + h / 2, (z0 + z1) / 2); q.receiveShadow = true; G.add(q); if (!o.deco) { const s = { x0: x0 + this.place.x, x1: x1 + this.place.x, z0: z0 + this.place.z, z1: z1 + this.place.z, low: h < 2 }; S.push(s); q.userData.s = s; } return q; };
    // Boden mit Fliesen, Decke mit Lichtern
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = c.floor; x.fillRect(0, 0, 128, 128); x.fillStyle = 'rgba(255,255,255,.1)'; x.fillRect(0, 0, 64, 64); x.fillRect(64, 64, 64, 64);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 4, d / 4); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.25, metalness: 0.1 })); fl.position.set(0, 0.02, -d / 2); G.add(fl);
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2), mat('#d8d4cc', { emissive: '#8d8a84', emissiveIntensity: 0.12 })); ce.position.set(0, HI, -d / 2); G.add(ce);
    const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2, 1.7), toneMapped: false }); for (let a = -W + 4; a < W - 2; a += 7) for (const b of [-D * 0.12, -D * 0.33, -D * 0.58, -D * 0.86]) box(a - 1, a + 1, b - 0.25, b + 0.25, 0.06, lampM, { y: HI - 0.08, deco: true });
    const L = this.lights = [new THREE.PointLight('#ffe9c8', 90, 34, 1.6), new THREE.PointLight('#ffe9c8', 60, 26, 1.6)]; L[0].position.set(this.place.x, 4.4, this.place.z - D * 0.23); L[1].position.set(this.place.x + vx * 0.4, 4.4, this.place.z - D * 0.72);
    this.hemi = new THREE.HemisphereLight('#fff4e4', '#6a5c50', 0); this.group.add(...L, this.hemi); this.#lamps(false);   // Lampen bleiben in der Szene (nur dunkel), sonst ruckelt es beim Betreten
    // Wände
    box(-W - 0.6, W + 0.6, -0.3, 0.1, HI, wall); box(-W - 0.6, W + 0.6, -d, -D, HI, wall); box(-W - 0.6, -W, -D, 0, HI, wall); box(W, W + 0.6, -D, 0, HI, wall);
    box(-W, gx - 1.5, zA - 0.2, zA + 0.2, HI, wall); box(gx + 1.5, W, zA - 0.2, zA + 0.2, HI, wall);
    box(-W, vx - 1.5, zB - 0.25, zB + 0.25, HI, dark); box(vx + 1.5, W, zB - 0.25, zB + 0.25, HI, dark);
    for (const s of [-1, 1]) box(s * (W - 0.05) - 0.05, s * (W - 0.05) + 0.05, -D, 0, 0.3, gold, { deco: true });
    const dr = box(-1.9, 1.9, -0.36, -0.3, 3.6, mat('#9fc4dc', { roughness: 0.05, metalness: 0.6 }), { deco: true }); dr.name = 'Ausgang';
    // Einrichtung im Saal
    const mid = zA / 2;
    if (c.id === 'casino') { const felt = mat('#17633c', { roughness: 0.95 }); for (const [a, b] of [[-W * 0.1, mid - 2.5], [W * 0.38, mid + 2], [W * 0.72, mid - 3]]) { box(a - 2, a + 2, b - 1.1, b + 1.1, 0.9, gold); box(a - 1.9, a + 1.9, b - 1, b + 1, 0.06, felt, { y: 0.9, deco: true }); } for (let k = 0; k < 7; k++) { const a = -W + 6 + k * 2.2; box(a - 0.6, a + 0.6, zA + 0.4, zA + 1.3, 2, mat(['#b3262e', '#2a4fb8', '#b88a1c'][k % 3], { roughness: 0.3, metalness: 0.4 })); if (Math.abs(a - gx) < 2.4) { const s = S.pop(); G.children[G.children.length - 1].visible = false; void s; } else box(a - 0.42, a + 0.42, zA + 1.3, zA + 1.34, 0.6, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.5), toneMapped: false }), { y: 1.1, deco: true }); } }
    else if (c.id === 'bank') { box(0, W * 0.75, mid - 1.6, mid - 0.8, 1.2, mat('#5b3b24', { roughness: 0.4 })); box(-0.1, W * 0.75 + 0.1, mid - 1.7, mid - 0.7, 0.08, gold, { y: 1.2, deco: true }); for (const a of [-W * 0.35, W * 0.2, W * 0.75]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, HI, 20), mat('#e9e4da')); q.position.set(a, HI / 2, mid + 3); G.add(q); S.push({ x0: a - 0.5 + this.place.x, x1: a + 0.5 + this.place.x, z0: mid + 2.5 + this.place.z, z1: mid + 3.5 + this.place.z }); } }
    else for (const [a, b] of [[-W * 0.15, mid], [W * 0.45, mid + 1.6]]) { box(a - 1.5, a + 1.5, b - 0.5, b + 0.5, 0.9, dark); box(a - 1.45, a + 1.45, b - 0.45, b + 0.45, 0.4, new THREE.MeshPhysicalMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.35, roughness: 0.02 }), { y: 0.9, deco: true }); for (let k = -2; k < 3; k++) { const g = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.8, 2.4), toneMapped: false })); g.position.set(a + k * 0.5, 1.05, b); G.add(g); } }
    // Überwachungskameras mit Sichtkegel auf dem Boden
    const coneM = () => new THREE.MeshBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const spots = [[W - 0.3, zA + 0.8, -2.1], [-W + 0.3, -1, 0.9], [W * 0.1, zA + 0.5, Math.PI], [W - 0.3, -1, -0.9 - Math.PI / 2], [W * 0.5, zA + 0.5, Math.PI]];
    this.cams = Array.from({ length: c.cams }, (_, k) => {
      const [a, b] = spots[k], yaw = Math.atan2(W * (k % 2 ? 0.1 : -0.1) - a, zA * 0.5 - b), R = Math.min(11, w * 0.3), g = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.55), dark), led = new THREE.Mesh(new THREE.SphereGeometry(0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.2, 0.2), toneMapped: false })), cone = new THREE.Mesh(new THREE.CircleGeometry(R, 20, Math.PI / 2 - 0.36, 0.72).rotateX(Math.PI / 2), coneM());
      body.position.y = 3.6; led.position.set(0, 3.68, 0.3); cone.position.y = 0.06; g.add(body, led, cone); g.position.set(a, 0, b); G.add(g); return { g, cone, x: a, z: b, yaw, R, sp: 0.55 + k * 0.13, ph: k * 1.9 };
    });
    // Laserstrahlen quer durch den Gang (gehen im Takt an und aus)
    this.lasers = Array.from({ length: c.lasers }, (_, k) => {
      const lx = gx + 2.6 + (vx - gx - 5) * (c.lasers === 1 ? 0.5 : k / (c.lasers - 1)), g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 0.15, 0.2), toneMapped: false });
      for (const y of [0.3, 0.9, 1.5]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, zA - zB - 0.4, 6).rotateX(Math.PI / 2), m); q.position.set(0, y, (zA + zB) / 2); g.add(q); }
      g.position.x = lx; G.add(g); return { g, x: lx, per: 2.6 + k * 0.25, ph: k * 0.9, on: true };
    });
    // Tresortür + Schatz
    const vd = this.vdoor = new THREE.Group(), disc = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.5, 36).rotateX(Math.PI / 2), mat('#aab2bb', { metalness: 0.9, roughness: 0.25 })), rim = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.16, 10, 40), gold), wheel = this.wheel = new THREE.Group(); wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 8, 26), gold)); for (let k = 0; k < 4; k++) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 8).rotateZ(k * Math.PI / 4), gold); wheel.add(q); } wheel.position.z = 0.36;
    disc.position.set(1.6, 1.75, 0); rim.position.copy(disc.position); rim.position.z = 0.2; wheel.position.x = 1.6; wheel.position.y = 1.75; vd.add(disc, rim, wheel); vd.position.set(vx - 1.6, 0, zB); G.add(vd); box(vx - 1.5, vx + 1.5, zB - 0.2, zB + 0.2, 1.5, dark, { y: 3.5, deco: true });
    this.vsolid = { x0: vx - 1.6 + this.place.x, x1: vx + 1.6 + this.place.x, z0: zB - 0.35 + this.place.z, z1: zB + 0.35 + this.place.z }; S.push(this.vsolid);
    this.bags = Array.from({ length: c.bags }, (_, k) => { const g = new THREE.Group(), bx = W - 1.5 - k * Math.min(3.2, (W * 1.6) / c.bags), bz = -D + 1.3; box(bx - 0.6, bx + 0.6, bz - 0.4, bz + 0.4, 0.75, dark); const b = buildBag(); b.scale.setScalar(1.5); b.position.y = 1; g.add(b); for (let q = 0; q < 6; q++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.15), q % 2 ? gold : mat('#4d9a5a')); m.position.set(-0.35 + (q % 3) * 0.32, 0.8 + Math.floor(q / 3) * 0.09, 0.24); g.add(m); } g.position.set(bx, 0, bz); G.add(g); return { g, x: bx, z: bz, taken: false }; });
    G.traverse((o) => { if (o.isMesh) { o.castShadow = false; if (o.material.isMeshStandardMaterial && !(o.material.metalness > 0.4)) o.material.envMapIntensity = 0.22; } });
  }

  #lamps(on) { this.lights[0].intensity = on ? 34 : 0; this.lights[1].intensity = on ? 26 : 0; this.hemi.intensity = on ? 0.12 : 0; }
  showAll(on) { this.room.visible = on || this.inside; }

  #marker() {
    const m = this.mark = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 26, 24, 1, true).translate(0, 13, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vY; void main(){ float a = (1.0 - vY) * (1.0 - vY) * 0.45; gl_FragColor = vec4(vec3(1.5, 1.05, 0.2) * a, a); }' }));
    m.position.copy(this.door).setY(0); this.group.add(m);
  }

  // ------------------------------------------------------------ Was kann man gerade tun? (F / Knopf)
  action(p) {
    const near = (x, z, r) => Math.hypot(p.x - this.place.x - x, p.z - this.place.z - z) < r, L = this.phase;
    if (this.safe) return { text: 'Stopp!', go: () => this.#stop() };
    if (this.p.crew.busy) return null;
    if (!this.inside) return p.distanceTo(this.door) < 3 && this.p.stars === 0 && L === 'fahren' ? { text: `${this.c.name} betreten`, go: () => this.#enter() } : null;
    if (L === 'schleichen' && near(this.vx, this.zB + 1, 2)) return { text: 'Tresor knacken', go: () => this.#openSafe() };
    const b = L === 'beute' && this.bags.find((q) => !q.taken && near(q.x, q.z, 2.1));
    if (b) return { text: `Tasche nehmen (+${this.c.value})`, go: () => this.#take(b) };
    if (near(0, -0.4, 2.4)) return { text: this.taken ? `Raus hier! (${this.taken} ${this.taken > 1 ? 'Taschen' : 'Tasche'})` : 'Rausgehen', go: () => this.#leave() };
    return { text: '', go() {} };
  }

  #enter() {
    const P = this.p, w = P.crew.walker.physics; this.inside = true; this.phase = 'schleichen'; this.place.group.visible = false; this.room.visible = true; this.mark.visible = false; this.#lamps(true);
    P.crew.solids = this.solids; w.reset(this.world(0, -1.6), Math.PI); P.crew.camYaw = Math.PI; P.crew.camFirst = true;
    P.banner('LEISE!', 'Bleib aus den roten Kegeln und geh durch die Laser, wenn sie aus sind', 3.6);
  }
  #leave() {
    const P = this.p; this.inside = false; this.#lamps(false); this.room.visible = false; this.place.group.visible = true; P.crew.solids = [];
    P.crew.walker.physics.reset(this.world(0, 1.8), 0); P.crew.camYaw = 0; P.crew.camFirst = true;
    if (!this.taken) { this.phase = this.alarm ? 'leer' : 'fahren'; this.mark.visible = !this.alarm; if (this.alarm) { this.#heat(); P.banner('OHNE BEUTE', 'Häng die Polizei ab und versuch es nochmal', 3); } return; }
    this.phase = 'flucht'; this.#heat();
    P.banner('FLUCHT!', `${this.taken * this.c.value} Coins dabei – ab zum Hubschrauber!`, 3.4);
  }
  // je mehr Beute und je länger drin, desto mehr Sterne
  #heat() { const P = this.p; P.setStars(Math.min(6, this.c.stars + (this.taken > this.c.bags / 2 ? 1 : 0) + Math.floor((this.alarmT || 0) / 30)), 'Einbruch gemeldet!'); P.lastSeen.copy(this.door); P.hiddenT = 0; }

  #alarm(why) {
    if (this.alarm) return; this.alarm = true; this.alarmT = 0; const P = this.p;
    P.banner('ALARM!', why, 2.6); P.game.audio.crash?.(0.25); P.game.radio?.say('Zentrale: Alarm in der Innenstadt! Alle Einheiten sofort dorthin!', { key: 'coupal', cooldown: 10 });
  }

  // ------------------------------------------------------------ Tresor: Zeiger im grünen Feld stoppen
  #openSafe() {
    const P = this.p; P.crew.busy = true; P.crew.walker.physics.yaw = Math.PI; this.safe = { i: 0, a: 0, v: 2.2, z: 1.2, w: 0.62, flash: 0 }; this.#zone(); this.el.classList.remove('hidden');
  }
  #zone() { const s = this.safe; s.z = Math.random() * Math.PI * 2; s.w = Math.max(0.3, 0.66 - s.i * 0.07 - this.level * 0.03); s.v = (1.9 + s.i * 0.35 + this.level * 0.2) * (s.i % 2 ? -1 : 1); }
  #stop() {
    const s = this.safe; if (!s || s.flash > 0) return; const d = Math.abs(Math.atan2(Math.sin(s.a - s.z), Math.cos(s.a - s.z)));
    if (d < s.w / 2 + 0.03) { s.ok = true; s.i++; this.p.game.audio.click(); if (s.i >= this.c.stops) return this.#opened(); } else { s.ok = false; this.sus = Math.min(1, this.sus + 0.3); this.p.game.audio.coinLoss?.(); if (this.sus >= 1) this.#alarm('Zu oft falsch gedreht!'); }
    s.flash = 0.35;
  }
  #opened() { const P = this.p; this.safe = null; P.crew.busy = false; this.el.classList.add('hidden'); this.phase = 'beute'; this.vsolid.off = true; P.game.audio.fanfare?.(); P.banner('TRESOR OFFEN!', 'Mehr Taschen = mehr Coins, aber du wirst langsamer', 3.2); }
  cancelSafe() { if (!this.safe) return; this.safe = null; this.p.crew.busy = false; this.el.classList.add('hidden'); }

  #take(b) {
    const P = this.p; b.taken = true; P.crew.busy = true; this.busyT = 0.7; this.taking = b;
    if (!this.alarm) this.#alarm('Stiller Alarm – nimm, was du tragen kannst, und raus!');
  }

  #ui() {
    const e = this.el = document.createElement('div'); e.className = 'coup-safe hidden';
    e.innerHTML = '<canvas width="300" height="300"></canvas><b></b><small>Drück F oder tippe, wenn der Zeiger im grünen Feld ist</small><button type="button">Abbrechen</button>';
    e.addEventListener('pointerdown', (v) => { v.preventDefault(); v.stopPropagation(); if (v.target.tagName === 'BUTTON') this.cancelSafe(); else this.#stop(); });
    this.p.el.appendChild(e); this.cx = e.querySelector('canvas').getContext('2d'); this.lbl = e.querySelector('b');
    const s = this.susEl = document.createElement('div'); s.className = 'coup-sus hidden'; s.innerHTML = '<span>Verdacht</span><i><b></b></i>'; this.p.el.appendChild(s); this.susB = s.querySelector('b');
  }
  #dial() {
    const s = this.safe, x = this.cx; x.clearRect(0, 0, 300, 300); x.save(); x.translate(150, 150);
    const g = x.createRadialGradient(-40, -50, 10, 0, 0, 145); g.addColorStop(0, '#5a6270'); g.addColorStop(1, '#1b1f28'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 144, 0, 7); x.fill(); x.lineWidth = 6; x.strokeStyle = '#d8b25a'; x.stroke();
    x.lineWidth = 22; x.strokeStyle = s.flash > 0 ? (s.ok ? '#7dff9a' : '#ff4a4a') : '#2fd06a'; x.beginPath(); x.arc(0, 0, 112, s.z - s.w / 2, s.z + s.w / 2); x.stroke();
    x.strokeStyle = '#cfd6e2'; for (let k = 0; k < 40; k++) { x.lineWidth = k % 5 ? 2 : 4; const a = k / 40 * Math.PI * 2; x.beginPath(); x.moveTo(Math.cos(a) * 92, Math.sin(a) * 92); x.lineTo(Math.cos(a) * (k % 5 ? 84 : 78), Math.sin(a) * (k % 5 ? 84 : 78)); x.stroke(); }
    x.rotate(s.a); x.fillStyle = '#ffd23a'; x.beginPath(); x.moveTo(128, 0); x.lineTo(20, -9); x.lineTo(20, 9); x.fill(); x.fillStyle = '#d8b25a'; x.beginPath(); x.arc(0, 0, 26, 0, 7); x.fill(); x.restore();
    this.lbl.textContent = `Schloss ${Math.min(s.i + 1, this.c.stops)} von ${this.c.stops}`; this.wheel.rotation.z = -s.a;
  }

  // ------------------------------------------------------------ Ziel-Anzeige
  get target() {
    if (this.phase === 'fahren') return this.door;
    if (this.phase === 'schleichen') return this.world(this.vx, this.zB + 1);
    if (this.phase === 'beute') return this.taken >= this.c.bags || this.taken && this.alarmT > 12 ? this.world(0, -1) : this.bags.filter((b) => !b.taken).map((b) => this.world(b.x, b.z))[0];
    if (this.phase === 'flucht' && !this.p.crew.flying) return this.p.crew.heli.physics.position;
    return null;
  }
  get title() { return { fahren: this.c.name, schleichen: 'Tresor', beute: this.taken ? `Beute: ${this.taken * this.c.value}` : 'Beute holen', flucht: `Fluchtpunkt · ${this.taken * this.c.value} Coins` }[this.phase] || ''; }

  update(dt) {
    const P = this.p, W = P.crew.walker.physics.position; this.time += dt; if (this.alarm) this.alarmT += dt;
    if (this.phase === 'leer' && P.stars === 0) { this.phase = 'fahren'; this.alarm = false; this.sus = 0; this.mark.visible = true; }
    if (this.phase === 'flucht' && P.crew.flying && P.stars === 0) return this.#win();
    this.susEl.classList.toggle('hidden', !this.inside || this.alarm);
    if (!this.inside) return;
    const [x, z] = this.local(W);
    let seen = false;
    for (const c of this.cams) {
      const y = c.yaw + Math.sin(this.time * c.sp + c.ph) * 0.95, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz) - y; c.g.rotation.y = y;
      const hit = z > this.zA && d < c.R && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.38; if (hit) seen = true; c.cone.material.opacity = hit ? 0.55 : 0.24;
    }
    for (const l of this.lasers) { const f = ((this.time + l.ph) % l.per) / l.per; l.on = f < 0.55; l.g.visible = l.on || (f > 0.93 && Math.floor(this.time * 30) % 2 === 0); if (l.on && Math.abs(x - l.x) < 0.38 && z < this.zA && z > this.zB) this.#alarm('Du hast einen Laser berührt!'); }
    this.sus = Math.max(0, Math.min(1, this.sus + (seen ? dt * 0.75 : this.safe ? 0 : -dt * 0.12))); if (this.sus >= 1) this.#alarm('Eine Kamera hat dich gesehen!');
    this.susB.style.width = `${this.sus * 100}%`;
    const red = this.alarm && Math.sin(this.time * 9) > 0; for (const l of this.lights) l.color.set(red ? '#ff3a2a' : '#ffe9c8');
    if (this.phase === 'beute') this.vdoor.rotation.y += (1.9 - this.vdoor.rotation.y) * Math.min(1, dt * 2.2);
    if (this.safe) { const s = this.safe; if (s.flash > 0) { s.flash -= dt; if (s.flash <= 0) this.#zone(); } else s.a += s.v * dt; this.#dial(); }
    if (this.busyT > 0 && (this.busyT -= dt) <= 0) { this.taken++; P.crew.busy = false; P.crew.load = this.taken; this.taking.g.children.forEach((o) => { o.visible = false; }); P.game.audio.click(); this.#carry(); }
  }
  #carry() { if (this.back) return; const b = this.back = buildBag(); b.scale.setScalar(1.25); b.position.set(0, 1.25, -0.3); this.p.crew.walker.object.add(b); }

  #win() {
    this.phase = 'fertig'; const P = this.p, g = P.game, n = this.taken * this.c.value, full = this.taken >= this.c.bags, sv = g.save.pursuit; P.earn(n, `${this.c.name}: ${this.taken} Taschen`);
    const next = this.level < COUPS.length && (sv.coup || 1) <= this.level; sv.coup = Math.max(sv.coup || 1, Math.min(COUPS.length, this.level + 1)); writeSave(g.save); P.over = true; g.audio.fanfare();
    const el = document.querySelector('#pursuit .pu-result');
    el.innerHTML = `<h2 class="win">COUP GESCHAFFT!</h2><p class="pu-res-sub">${this.c.icon} ${this.c.name}${full ? ' · Alles mitgenommen!' : ''}${next ? ` · Neu frei: ${COUPS[this.level].name}` : ''}</p>
      <div class="pu-res-grid"><div><b>${this.taken}/${this.c.bags}</b><small>Taschen</small></div><div><b>${Math.round(this.time)} s</b><small>Zeit</small></div><div><b>+${P.coins}</b><small>Coins verdient</small></div></div>
      <div class="pu-res-btns">${this.level < COUPS.length ? '<button class="btn cyan" data-pu="next">Nächster Coup</button>' : ''}<button class="btn ${this.level < COUPS.length ? 'ghost' : 'cyan'}" data-pu="again">Nochmal</button><button class="btn ghost" data-pu="menu">Menü</button></div>`;
    el.classList.remove('hidden');
    const on = (k, f) => { const b = el.querySelector(`[data-pu=${k}]`); if (b) b.onclick = () => { g.audio.click(); f(); }; };
    on('next', () => { sv.playCoup = this.level + 1; writeSave(g.save); g.startPursuit(true); }); on('again', () => g.startPursuit(true)); on('menu', () => g.openMenu('main'));
  }

  draw(x, H, k, time) { const t = this.target; if (!t || this.inside) return; x.strokeStyle = x.fillStyle = '#ffd23a'; x.lineWidth = 3; x.beginPath(); x.arc((t.x + H) * k, (t.z + H) * k, 5 + (time * 6) % 6, 0, 7); x.stroke(); x.beginPath(); x.arc((t.x + H) * k, (t.z + H) * k, 4, 0, 7); x.fill(); }
  dispose() { this.group.removeFromParent(); this.el.remove(); this.susEl.remove(); this.group.traverse((o) => { o.geometry?.dispose?.(); }); }
}
