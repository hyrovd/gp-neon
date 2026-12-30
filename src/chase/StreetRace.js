import * as THREE from 'three';
import { Car } from '../car/Car.js?v=20261230143950';
import { makeStreetCar } from './StreetCar.js?v=20261230143950';
import { buildRoute, buildNetRoute } from './StreetRoute.js?v=20261230143950';
import { DriftFilm } from './DriftFilm.js?v=20261230143950';
import { ownSong } from '../audio/OwnSong.js?v=20261230143950';
import { nameTag } from '../online/Friends.js?v=20261230143950';
import { writeSave } from '../utils/storage.js?v=20261230143950';

// 🏁 Midnight Drift: Straßenrennen 1 gegen 1, nachts kreuz und quer durch die Stadt.
//  type 'race' = wer zuerst im Ziel ist, 'drift' = wer mehr Drift-Punkte hat.
//  Man darf eigene Wege fahren, muss aber der Reihe nach durch alle Leuchttore.
export const RIVALS = [
  { name: 'Yuki', look: 8, icon: '🟢', lvl: 'Leicht', skill: 0.57, band: 0.2, coins: 40, col: '#7dff3a', glow: '#e8ff5a', drift: 0.55 },
  { name: 'Riko', look: 5, icon: '🟡', lvl: 'Mittel', skill: 0.8, band: 0.15, coins: 80, col: '#ffb400', glow: '#ff7a1a', drift: 0.85 },
  { name: 'Daizo', look: 11, icon: '🟠', lvl: 'Schwer', skill: 0.95, band: 0.1, coins: 140, col: '#1f6bff', glow: '#27e7ff', drift: 1.2 },
  { name: 'Kage', look: 16, icon: '🔴', lvl: 'Extrem', skill: 1.08, band: 0.06, coins: 220, col: '#14161c', glow: '#ff2a2a', drift: 1.6 },
];
// Fünf Bosse der Reihe nach. Wer einen schlägt, bekommt seinen Lack und sein Neon für die Garage.
export const BOSSES = [
  { name: 'Neko', look: 3, title: 'Die Katze', skill: 0.76, band: 0.12, coins: 120, col: '#ff8fc8', glow: '#ffe14a', drift: 0.9 },
  { name: 'Tetsu', look: 14, title: 'Der Eiserne', skill: 0.88, band: 0.1, coins: 160, col: '#8c98a8', glow: '#ff5a1a', drift: 1.1 },
  { name: 'Hana', look: 8, title: 'Die Blüte', skill: 0.98, band: 0.08, coins: 200, col: '#6a1fb8', glow: '#ff9ad5', drift: 1.35 },
  { name: 'Ryu', look: 17, title: 'Der Drache', skill: 1.07, band: 0.06, coins: 260, col: '#0c6b4a', glow: '#ffd23a', drift: 1.6 },
  { name: 'Yoru', look: 11, title: 'König der Nacht', skill: 1.15, band: 0.05, coins: 350, col: '#0a1a4a', glow: '#5af0ff', drift: 1.85 },
];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

// Gegner: folgt der Strecke, bremst vor Kurven, weicht Autos aus
export class StreetBot {
  constructor(R) { this.R = R; this.lat = 0; this.stuck = 0; this.rev = 0; }
  update(car, dt) {
    const R = this.R, ph = car.physics, W = R.way, st = R.rs, p = ph.position, v = Math.max(0, ph.speed);
    if (st.fin != null) return { throttle: 0, brake: 0.5, steer: 0, hold: true };
    const me = st.i, look = Math.min(W.n - 1, me + Math.round((8 + v * 0.42) / W.step)), q = W.pts[look], sk = R.pace;
    let want = 1e3; for (let k = me; k < Math.min(W.n, me + 4); k++) want = Math.min(want, W.pts[k].v); want = Math.min(want * (0.52 + sk * 0.5), ph.stats.maxSpeed * sk);
    // seitlich ausweichen (Verkehr, Spieler)
    let lat = clamp(-(W.pts[Math.min(W.n - 1, me + 14)].k || 0) * -28, -2.6, 2.6); const rx = -Math.cos(q.yaw), rz = Math.sin(q.yaw), fx = ph.forward.x, fz = ph.forward.z;
    const dodge = (o, w) => { const dx = o.x - p.x, dz = o.z - p.z, a = dx * fx + dz * fz; if (a < 2 || a > 13 + v * 0.75) return; const side = dx * -Math.cos(ph.yaw) + dz * Math.sin(ph.yaw); if (Math.abs(side) > w) return; const s = (o.x - q.x) * rx + (o.z - q.z) * rz; lat = s > 0 ? s - w - 1.4 : s + w + 1.4; if (a < 9) want = Math.min(want, 14); };
    for (const c of R.P.traffic.cars) if (!c.sleep) dodge(c.pos, 2.3); dodge(R.me.physics.position, 2.0);
    this.lat += (clamp(lat, -6, 6) - this.lat) * Math.min(1, dt * 3.5);
    let L = this.lat; for (let k = 0; k < 4 && !R.P.city.isFree(q.x + rx * L, q.z + rz * L, 1.5); k++) L *= 0.5;
    const ang = wrap(Math.atan2(q.x + rx * L - p.x, q.z + rz * L - p.z) - ph.yaw);
    if (Math.abs(ang) > 0.8) want = Math.min(want, 11);
    if (this.rev > 0) { this.rev -= dt; return { throttle: 0, brake: 1, steer: Math.sign(ang || 1), back: true }; }
    if (v < 1.5 && R.state === 'go') { this.stuck += dt; if (this.stuck > 1.3) { this.stuck = 0.6; this.rev = 1; this.tries = (this.tries || 0) + 1; if (this.tries > 2) { this.tries = 0; R.put(car, W.pts[me], 0); } } } else if (v > 6) { this.stuck = 0; this.tries = 0; }
    const straight = W.pts[look].v > 45 && Math.abs(ang) < 0.12;
    return { throttle: v < want ? 1 : 0, brake: v > want + 1.5 ? Math.min(1, 0.35 + (v - want) / 6) : 0, steer: clamp(-ang * 2.6, -1, 1), boost: straight && v > 18 && car.ers > 0.35 };
  }
}

export class StreetRace {
  constructor(P, o) {
    this.P = P; this.o = o; this.type = o.type === 'drift' ? 'drift' : 'race'; this.net = o.net || null; const g = P.game; if (this.net) this.net.R = this;
    this.rv = this.net ? { name: this.net.name, col: this.net.col.primary, glow: this.net.col.accent, rim: this.net.col.rim, coins: 60, skill: 1, band: 0, drift: 0 } : o.boss != null ? BOSSES[o.boss] : RIVALS[clamp(o.diff ?? 0, 0, 3)];
    this.way = P.city.net ? buildNetRoute(P.city, o.place, o.seed) : buildRoute(P.city, o.seed); this.raid = !this.net && o.boss == null && (o.diff ?? 0) >= 1 && (o.raid ?? o.seed % 100 < 35); this.me = P.player; this.state = 'wait'; this.t = 0; this.time = 0; this.pace = this.rv.skill;
    this.ms = { i: this.way.start, gate: 0, fin: null, pts: 0 }; this.rs = { i: this.way.start, gate: 0, fin: null, pts: 0 }; this.chain = 0; this.mult = 1; this.chainT = 0; this.offT = 0;
    this.group = new THREE.Group(); this.group.name = 'StreetRace'; g.scene.add(this.group);
    // Gegner-Auto
    const c = this.rival = new Car({ bare: true, teamId: 'police', name: this.rv.name, track: g.track, controller: null, livery: { primary: this.rv.col, secondary: '#222', accent: this.rv.glow }, model: { number: 1, text: '' } });
    makeStreetCar(c, 'gt', { primary: this.rv.col, glow: this.rv.glow, rim: this.rv.rim }); c.controller = this.net ? { update: () => ({ throttle: 0, brake: 0, steer: 0 }) } : new StreetBot(this);
    const s = c.physics.stats, m = this.me.physics.stats; Object.assign(c, { nitroMode: true, ers: 1, frozen: true, remote: !!this.net, isRival: true }); c.proj = g.track.project();
    if (!this.net) { s.maxSpeed = m.maxSpeed * (0.93 + this.rv.skill * 0.07); s.acceleration = m.acceleration * (0.78 + this.rv.skill * 0.22); s.grip = m.grip * 1.12; s.brakeDecel = m.brakeDecel; }
    if (this.net) { const t = nameTag(this.net.name, this.net.av, this.rv.col); t.scale.multiplyScalar(0.55); t.position.y = 2.5; c.object.add(t); }
    g.scene.add(c.object); g.cars = [this.me, c];
    this.me.physics.driftMin = 9; this.me.frozen = true;
    this.#gates(); this.#smoke(); this.#hud(); P.crew.labels(); this.line(); this.film = new DriftFilm(this);
  }
  // Auto auf die Strecke setzen (side: Meter nach rechts)
  put(car, q, side = 0) { const y = q.yaw; car.physics.reset(new THREE.Vector3(q.x - Math.cos(y) * side, 0, q.z + Math.sin(y) * side), y); car.object.rotation.set(0, y, 0); car.syncVisual(0); }
  line() { const q = this.way.pts[this.way.start]; const s = this.net && !this.net.host ? -1 : 1; this.put(this.me, q, 3 * s); this.put(this.rival, q, -3 * s); }

  // ------------------------------------------------------------ Leuchttore, Pfeile, Ziel
  #gates() {
    const mat = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), A = new THREE.Color(0.2, 1.7, 2.6), B = new THREE.Color(2.4, 0.25, 1.5), post = new THREE.BoxGeometry(0.28, 6.2, 0.28).translate(0, 3.1, 0), bar = new THREE.BoxGeometry(17.4, 0.3, 0.3), dark = new THREE.MeshStandardMaterial({ color: '#14161e', roughness: 0.5, metalness: 0.6 });
    this.gateObj = [0, 1].map((k) => { const G = new THREE.Group(), m = mat(k ? B.clone().multiplyScalar(0.55) : A); for (const s of [1, -1]) { const p = new THREE.Mesh(post, m); p.position.x = s * 8.6; G.add(p); } const t = new THREE.Mesh(bar, m); t.position.y = 6.3; G.add(t); const u = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.9, 0.14), dark); u.position.y = 6.9; G.add(u); this.group.add(G); return G; });
    // Ziel: Karo-Band am Boden und Schrift
    const tex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const chk = tex(256, 32, (x) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#111'; x.fillRect(i * 16, j * 16, 16, 16); } });
    const flat = (q, map, w, l, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.position.set(q.x, y, q.z); m.rotation.y = q.yaw; this.group.add(m); return m; };
    flat(this.way.pts[this.way.end], chk, 17, 2.2, 0.05); const s0 = this.way.pts[this.way.start]; flat({ x: s0.x + Math.sin(s0.yaw) * 2.8, z: s0.z + Math.cos(s0.yaw) * 2.8, yaw: s0.yaw }, chk, 17, 1.4, 0.05);
    this.goal = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.6), new THREE.MeshBasicMaterial({ map: tex(512, 102, (x) => { x.fillStyle = '#0b0d14'; x.fillRect(0, 0, 512, 102); x.fillStyle = '#fff'; x.font = 'italic 900 84px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('ZIEL', 256, 54); }), toneMapped: false, side: THREE.DoubleSide })); this.group.add(this.goal);
    // Leuchtpfeile auf der Außenseite jeder Kurve
    const arr = tex(256, 64, (x) => { x.fillStyle = '#12060f'; x.fillRect(0, 0, 256, 64); x.strokeStyle = '#ff4fa8'; x.lineWidth = 13; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(20 + i * 62, 8); x.lineTo(48 + i * 62, 32); x.lineTo(20 + i * 62, 56); x.stroke(); } });
    const g = new THREE.PlaneGeometry(7, 1.75), am = new THREE.MeshBasicMaterial({ map: arr, toneMapped: false, color: new THREE.Color(1.7, 1.7, 1.7) }); this.arrows = new THREE.Group();
    for (const t of this.way.turns) { if (t.ang < 1) continue; const a = this.way.pts[Math.max(0, t.a - 1)], q = { x: a.x + Math.sin(a.yaw) * 23, z: a.z + Math.cos(a.yaw) * 23 }; const m = new THREE.Mesh(g, am); let d = 23; while (d > 8 && !this.P.city.isFree(q.x, q.z, 0.4)) { d -= 1; q.x = a.x + Math.sin(a.yaw) * d; q.z = a.z + Math.cos(a.yaw) * d; } m.position.set(q.x, 2.3, q.z); m.rotation.y = a.yaw + Math.PI; if (t.dir > 0) m.scale.x = -1; am.side = THREE.DoubleSide; this.arrows.add(m); }
    this.group.add(this.arrows); this.#showGate();
  }
  #showGate() { [0, 1].forEach((k) => { const n = this.ms.gate + k, i = this.way.gates[n], G = this.gateObj[k]; G.visible = i != null; if (i == null) return; const q = this.way.pts[i]; G.position.set(q.x, 0, q.z); G.rotation.y = q.yaw; const narrow = !this.P.city.isFree(q.x - Math.cos(q.yaw) * 7, q.z + Math.sin(q.yaw) * 7, 0.2); G.scale.x = narrow ? 0.62 : 1; }); const e = this.way.pts[this.way.end]; this.goal.position.set(e.x, 7.9, e.z); this.goal.rotation.y = e.yaw + Math.PI; }

  // ------------------------------------------------------------ Reifenrauch (für beide Autos)
  #smoke() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.75)'); gr.addColorStop(0.5, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(c), low = this.P.game.settings.data.graphics.quality === 'low'; this.puffs = Array.from({ length: low ? 18 : 40 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0, color: '#b9b4c8' })); s.visible = false; s.userData = { t: 9, v: new THREE.Vector3() }; this.group.add(s); return s; }); this.pn = 0;
  }
  puff(car, k = 1) { const ph = car.physics, f = ph.forward, r = ph.right; for (const s of [1, -1]) { const m = this.puffs[this.pn++ % this.puffs.length], u = m.userData, o = car.object.position; m.position.set(o.x - f.x * 1.5 + r.x * 0.8 * s, 0.35, o.z - f.z * 1.5 + r.z * 0.8 * s); u.t = 0; u.k = k; u.v.set(ph.velocity.x * 0.22 + (Math.random() - 0.5), 0.7 + Math.random() * 0.6, ph.velocity.z * 0.22 + (Math.random() - 0.5)); m.visible = true; } }
  #puffs(dt) { for (const m of this.puffs) { const u = m.userData; if (!m.visible) continue; u.t += dt; if (u.t > 1.3) { m.visible = false; continue; } m.position.addScaledVector(u.v, dt); u.v.multiplyScalar(1 - dt * 1.4); m.scale.setScalar(0.9 + u.t * 3.4 * u.k); m.material.opacity = 0.24 * u.k * (1 - u.t / 1.3); } }

  // ------------------------------------------------------------ Anzeige
  #hud() {
    const e = this.el = document.createElement('div'); e.className = 'st-hud'; e.innerHTML = '<div class="st-pos"><b></b><span></span></div><div class="st-gap"></div><div class="st-pts"></div><div class="st-chain"><b></b><small></small></div>'; this.P.el.appendChild(e); this.P.el.classList.add('street');
    const q = (s) => e.querySelector(s); this.ui = { pos: q('.st-pos b'), gates: q('.st-pos span'), gap: q('.st-gap'), pts: q('.st-pts'), chain: q('.st-chain'), cb: q('.st-chain b'), cs: q('.st-chain small') };
  }
  #txt(n, t) { if (n.textContent !== t) n.textContent = t; }
  prog(s) { return s.i * this.way.step + (s.fin != null ? 1e4 - s.fin : 0); }
  get leading() { return this.type === 'drift' ? this.ms.pts + this.chain >= this.rs.pts : this.prog(this.ms) >= this.prog(this.rs); }
  #draw() {
    if (this.left != null) this.ui.gap.style.color = '#ffd23a';
    const u = this.ui, me = this.ms, d = this.type === 'drift', gap = Math.round((me.i - this.rs.i) * this.way.step);
    this.#txt(u.pos, this.leading ? '1' : '2'); u.pos.parentNode.classList.toggle('first', this.leading); this.#txt(u.gates, `/2 · Tor ${Math.min(me.gate + 1, this.way.gates.length)}/${this.way.gates.length}`);
    this.#txt(u.gap, `${fmt(this.time)} · ${this.left != null ? `${Math.ceil(this.left)} s übrig · ` : ''}${this.rv.name} ${this.rs.fin != null ? 'ist im Ziel' : Math.abs(gap) < 4 ? 'neben dir' : `${Math.abs(gap)} m ${gap > 0 ? 'hinter' : 'vor'} dir`}`);
    this.#txt(u.pts, d ? `Drift ${Math.round(me.pts)} · ${this.rv.name} ${Math.round(this.rs.pts)}` : `Drift ${Math.round(me.pts)}`);
    u.chain.classList.toggle('on', this.chain > 60); if (this.chain > 60) { this.#txt(u.cb, `${Math.round(this.chain)} ×${this.mult}`); this.#txt(u.cs, this.wallT > 0 ? 'KNAPP AN DER WAND!' : 'Drift halten!'); }
  }
  // Minikarte: Weg vor dir
  draw(x, H, k) {
    const W = this.way, a = this.ms.i; x.strokeStyle = '#27e7ff'; x.lineWidth = 3; x.lineJoin = 'round'; x.beginPath(); for (let i = a; i < W.end; i += 2) { const p = W.pts[i]; i === a ? x.moveTo((p.x + H) * k, (p.z + H) * k) : x.lineTo((p.x + H) * k, (p.z + H) * k); } x.stroke();
    const t = W.pts[W.gates[this.ms.gate] ?? W.end], c = (p, r, f) => { x.fillStyle = f; x.beginPath(); x.arc((p.x + H) * k, (p.z + H) * k, r, 0, 7); x.fill(); }; c(t, 4.4, '#ffd23a'); c(this.rival.physics.position, 4, '#ff2e88');
  }
  get title() { return this.ms.gate === this.way.gates.length - 1 ? 'Ziel' : 'Nächstes Tor'; }
  get hold() { return 0; }
  showAll(on) { for (const m of this.puffs) { m.visible = on; m.material.opacity = 0; } this.film.showAll(on); }
  get target() { return this.state === 'go' && this.ms.fin == null ? this.way.pts[this.way.gates[this.ms.gate]] : null; }

  // ------------------------------------------------------------ Ablauf
  begin() { this.state = 'film'; this.film.play(() => this.net ? this.atLine() : this.count()); }
  atLine() { this.line(); this.P.game.chase.first = true; this.state = 'line'; }
  friendGone() { if (this.state === 'wait' || this.state === 'film' || this.state === 'line') { this.P.cine.stop?.(); this.ended = true; this.P.over = true; this.P.game.openMenu('friends'); } else if (!this.ended && this.rs.fin == null) this.#end(); }   // war er schon im Ziel, darfst du fertig fahren
  count() { this.line(); this.P.game.chase.first = true; this.state = 'count'; this.t = 0; this.gasAt = null; this.film.startLine(); this.P.banner('', 'Gib genau Gas, wenn die Fahne fällt!', 2.2); }
  #go() {
    this.state = 'go'; this.t = 0; this.time = 0; const P = this.P, g = P.game; this.me.frozen = this.rival.frozen = false; this.film.drop(); this.t0 = performance.now(); if (ownSong.play(g.audio, () => { if (g.pursuit === P && !this.ended) g.music.play(this.o.boss != null ? 'lastboss' : 'midnight'); })) g.music.stop(); else g.music.drop?.(); g.audio.horn?.('air');
    const early = this.gasAt != null ? this.gasAt : null; this.gasWait = early == null ? 0 : -1;
    if (early != null && early < 0.45) this.#perfect(); else if (early != null) { this.P.banner('ZU FRÜH!', 'Die Reifen drehen durch', 1.2); this.spin = 0.7; } else this.P.banner('LOS!', '', 0.9);
  }
  #perfect() { const ph = this.me.physics; ph.velocity.addScaledVector(ph.forward, 7); ph.speed += 7; this.me.ers = 1; this.P.banner('PERFEKTER START!', '', 1.2); this.gasWait = -1; }
  get gas() { return this.P.game.input.isDown('throttle'); }

  // Fortschritt eines Autos: nächster Punkt auf der Strecke, aber nie weiter als bis zum nächsten Tor
  #track(car, s) {
    const W = this.way, p = car.physics.position, lim = W.gates[s.gate] ?? W.end; let b = s.i, bd = 1e9;
    for (let k = Math.max(W.start, s.i - 14); k <= Math.min(W.n - 1, s.i + 26); k++) { const q = W.pts[k], d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < bd) { bd = d; b = k; } }
    if (bd > 900) for (let k = s.gate ? W.gates[s.gate - 1] : W.start; k <= lim; k++) { const q = W.pts[k], d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < bd) { bd = d; b = k; } }
    const G = W.pts[lim], dx = p.x - G.x, dz = p.z - G.z, along = dx * Math.sin(G.yaw) + dz * Math.cos(G.yaw), side = Math.abs(-dx * Math.cos(G.yaw) + dz * Math.sin(G.yaw));
    const hit = side < 10 && along > -1 && along < 12; s.i = Math.min(b, hit ? W.n : lim); if (!hit) return false;
    s.gate++; if (s.gate >= W.gates.length) { s.fin = this.time; s.i = W.end; } return true;
  }

  update(dt) {
    const P = this.P, g = P.game, me = this.me.physics; this.film.update(dt); this.#puffs(dt); this.net?.tick(dt); if (this.net) this.#gang();
    this.arrows.children.forEach((m, k) => { m.material.color.setScalar(1.3 + 0.7 * Math.sin(P.time * 7)); void k; });
    if (this.state === 'count') { this.t += dt; if (this.gas) this.gasAt = (this.gasAt || 0) + dt; else this.gasAt = null; if (this.gas && Math.random() < 0.6) this.puff(this.me, 0.7); if (this.t > 0.8 && Math.random() < 0.5) this.puff(this.rival, 0.7); if (this.t > 2.3) this.#go(); return this.#draw(); }
    if (this.state !== 'go') return;
    if (P.over) { if (!this.ended) { this.ended = true; g.music.level = 0; ownSong.fade(g.audio); } return; }   // von der Polizei erwischt
    // zu zweit zählt die echte Uhr, sonst hätte der mit Zeitlupe oder Rucklern die bessere Zeit
    this.time = this.net ? (performance.now() - this.t0) / 1000 : this.time + dt; this.t += dt;
    if (this.raid && !this.police && this.ms.i > this.way.start + (this.way.end - this.way.start) * 0.35) { this.police = true; P.el.classList.add('raid'); P.raid(); }
    if (this.gasWait >= 0) { this.gasWait += dt; if (this.gas) { if (this.gasWait < 0.4) this.#perfect(); this.gasWait = -1; } }
    if (this.spin > 0) { this.spin -= dt; me.velocity.multiplyScalar(1 - dt * 3); me.speed = me.velocity.dot(me.forward); this.puff(this.me); }
    if (this.ms.fin == null && this.#track(this.me, this.ms)) { g.audio.coin?.(); this.#showGate(); if (this.ms.gate === this.way.gates.length - 1) { P.banner('LETZTES STÜCK!', '', 1.3); g.music.rate = 1.07; ownSong.rate(1.04); } }
    if (!this.net) { if (this.rs.fin == null) { this.#track(this.rival, this.rs); this.#botPoints(dt); } const gap = (this.ms.i - this.rs.i) * this.way.step; this.pace = this.rv.skill * (1 + clamp(gap / 250, -1, 1) * this.rv.band); }
    this.#crossing(dt); if (this.ms.fin == null) this.#drift(dt); this.#lean(dt);
    if (this.ms.fin != null && !this.ended) { this.endT = (this.endT || 0) + dt; if (this.endT < dt * 1.5) this.#cross(); if (this.net && this.type === 'drift' && this.rs.fin == null && this.endT > 3 && this.endT > (this.hintT || 0)) { this.hintT = this.endT + 4; P.banner('', `Warte auf ${this.rv.name} …`, 4); } if (this.endT > 1.5 && (!this.net || this.type === 'race' || this.rs.fin != null || this.endT > 60)) this.#end(); }
    const left = this.left;
    if (left != null && !this.ended) {
      if (!this.warned) { this.warned = true; P.banner('', `${this.rv.name} ist im Ziel. Beeil dich!`, 2); }
      // Zeit um: Rennen verloren, im Drift-Duell zählen die Punkte bis hierhin
      if (left <= 0) { if (this.type === 'drift') { if (this.chain) this.#bank(); this.ms.fin = this.time; } this.#end(); }
    }
    this.#draw();
  }
  // Auto des Freundes: Gang aus dem Tempo (es hat keine eigene Physik), sonst klingt der Motor immer gleich
  #gang() { const ph = this.rival.physics, v = Math.abs(ph.speed); while (ph.gearN < ph.stats.gears && v > ph.gearTop(ph.gearN) * 0.985) ph.gearN++; while (ph.gearN > 1 && v < ph.gearTop(ph.gearN - 1) * 0.86) ph.gearN--; }
  // Ist der Gegner im Ziel, bleiben noch so viele Sekunden
  get limit() { return this.net ? 45 : 25; }
  get left() { return this.rs.fin != null && this.ms.fin == null ? Math.max(0, this.limit - (this.time - this.rs.fin)) : null; }
  // Drift-Punkte: je schneller und querer, desto mehr; lange Ketten zählen mehrfach, Wandberührung löscht die Kette
  #drift(dt) {
    const ph = this.me.physics, P = this.P, g = P.game; this.wallT = Math.max(0, (this.wallT || 0) - dt);
    if (ph.drifting && ph.kmh > 30) {
      const p = ph.position, near = !P.city.isFree(p.x, p.z, 2.7); if (near) this.wallT = 0.5; this.chainT += dt; this.offT = 0; this.mult = Math.min(5, 1 + Math.floor(this.chainT / 1.3)); this.chain += dt * (60 + Math.abs(ph.driftAngle) * 260) * (ph.kmh / 60) * (near ? 1.8 : 1) * (0.6 + this.mult * 0.4);
      this.me.ers = Math.min(1, this.me.ers + dt * 0.17); g.music.level = Math.min(3, 1 + this.chainT * 0.9); if ((this.sm = (this.sm || 0) + dt) > 0.09) { this.sm = 0; this.puff(this.me); }
    } else if (this.chain) { this.offT += dt; if (this.offT > 0.75) this.#bank(); } else g.music.level += (1 - g.music.level) * Math.min(1, dt * 2);
    if (this.chain && P.lastImpact > 7) { this.chain = 0; this.chainT = 0; this.mult = 1; P.banner('KETTE WEG!', 'Nicht anstoßen', 1); }
  }
  #bank() { const n = Math.round(this.chain); this.chain = 0; this.chainT = 0; this.mult = 1; if (n < 60) return; this.ms.pts += n; if (n > 900) this.P.banner(n > 2600 ? 'WAHNSINN!' : n > 1600 ? 'MEGA-DRIFT!' : 'SCHÖNER DRIFT!', `+${n}`, 1.2); }
  #botPoints(dt) { const q = this.way.pts[this.rs.i]; if (Math.abs(q.k) > 0.03 && this.rival.physics.kmh > 25) this.rs.pts += dt * 200 * this.rv.drift * (0.8 + Math.random() * 0.4); }
  // Gegner-Auto stellt sich in Kurven sichtbar quer
  #lean(dt) { const s = this.rs, q = this.way.pts[Math.min(this.way.n - 1, s.i + 2)], c = this.rival, want = this.net ? this.net.slip || 0 : c.physics.kmh > 28 ? clamp(q.k * 9, -0.6, 0.6) : 0; this.slip = (this.slip || 0) + (want - (this.slip || 0)) * Math.min(1, dt * 5); if (Math.abs(this.slip) > 0.16 && (this.sr = (this.sr || 0) + dt) > 0.06) { this.sr = 0; this.puff(c); } }
  // Große Kreuzung: die Zuschauer vom Start laufen auf halber Strecke über die Straße und springen vor den Autos zur Seite
  #crossing(dt) {
    const W = this.way, f = this.film.crowd;
    if (!this.zebra) {
      if (this.ms.i < W.start + 45 || this.rs.i < W.start + 45) return;
      const mid = W.start + (W.end - W.start) * 0.5, t = W.turns.filter((q) => q.a > this.ms.i + 40 && q.a > this.rs.i + 40 && q.b < W.end - 20).sort((a, b) => Math.abs(a.a - mid) - Math.abs(b.a - mid))[0]; this.zebra = { q: W.pts[t ? Math.max(0, t.a - 5) : Math.round(mid)] };
      f.forEach((p, k) => { p.lat = -7 + (k * 3.7) % 14; p.go = k % 2 ? 1 : -1; p.along = (k % 5 - 2) * 1.5; p.v = 1.1 + (k % 3) * 0.25; p.jump = 0; });
    }
    const q = this.zebra.q, cy = Math.cos(q.yaw), sy = Math.sin(q.yaw), n = this.me.physics.position, far = Math.hypot(n.x - q.x, n.z - q.z) > 170;
    for (const p of f) {
      const r = p.f.root; if (!(r.visible = !far)) continue; let run = 0;
      const x = q.x - cy * p.lat + sy * p.along, z = q.z + sy * p.lat + cy * p.along;
      for (const c of [this.me, this.rival]) {
        const ph = c.physics, dx = x - ph.position.x, dz = z - ph.position.z, v = Math.hypot(ph.velocity.x, ph.velocity.z), d = Math.hypot(dx, dz);
        if (d < 10 + v * 1.1 && v > 3 && (dx * ph.velocity.x + dz * ph.velocity.z > 0 || d < 5)) run = 1;
      }
      if (run) { p.go = p.lat >= 0 ? 1 : -1; p.scared = 1.6; } else p.scared = Math.max(0, (p.scared || 0) - dt);
      const out = Math.abs(p.lat) > 8.2, sp = run ? (out ? 0 : 9) : p.scared ? 0 : p.v; p.lat += p.go * sp * dt; if (run && !out) p.jump += dt * 9; else p.jump = 0; if (!run && !p.scared && Math.abs(p.lat) > 8.4) p.go = p.lat > 0 ? -1 : 1;
      r.position.set(x, Math.abs(Math.sin(p.jump)) * 0.55, z); r.rotation.y = sp ? q.yaw - p.go * Math.PI / 2 : q.yaw + Math.sign(p.lat) * Math.PI / 2;
      p.f.animate(dt, sp, sp ? undefined : p.scared ? 'cheer' : p.pose);
    }
  }
  late() { if (this.state === 'go') this.rival.object.rotation.y += this.slip || 0; }   // nach syncVisual
  #cross() { if (this.chain) this.#bank(); this.me.frozen = true; this.police = false; const P = this.P, first = this.type === 'drift' || this.rs.fin == null || this.ms.fin < this.rs.fin; P.game.audio.fanfare?.(); P.game.music.rate = 0.82; ownSong.rate(0.85); this.el.classList.add('off'); this.film.finish(first && this.type === 'race' ? 'GEWONNEN!' : 'IM ZIEL!'); }
  get won() { if (this.net?.left && this.rs.fin == null) return true; if (this.type === 'drift') return this.ms.fin != null && (this.ms.pts > this.rs.pts || (this.ms.pts === this.rs.pts && (!this.net || this.net.host))); if (this.ms.fin == null) return false; if (this.rs.fin == null) return true; const a = Math.round(this.ms.fin * 100), b = Math.round(this.rs.fin * 100); return a < b || (a === b && (!this.net || this.net.host)); }
  #end() {
    if (this.ended) return; this.ended = true; this.state = 'done'; const P = this.P, g = P.game; if (this.type === 'drift' && !this.net) { const rest = this.way.turns.filter((t) => t.a > this.rs.i).length; this.rs.pts += rest * 125 * this.rv.drift; }
    const win = this.won, extra = Math.min(40, Math.round(this.ms.pts / 400)), c = (win ? (this.o.boss != null && this.o.boss < (g.save.pursuit?.street?.boss || 0) ? Math.round(this.rv.coins / 3) : this.rv.coins) : 12) + extra; P.earn(c, win ? `Gegen ${this.rv.name} gewonnen` : 'Straßenrennen'); P.over = true; g.music.rate = 1; g.music.level = 0; ownSong.fade(g.audio);
    const sv = g.save.pursuit ||= {}, st = sv.street ||= {}; st.races = (st.races || 0) + 1; if (win) st.wins = (st.wins || 0) + 1; st.bestDrift = Math.max(st.bestDrift || 0, Math.round(this.ms.pts)); const boss = this.o.boss, fresh = win && boss != null && boss === (st.boss || 0); if (fresh) st.boss = boss + 1; writeSave(g.save); win ? g.audio.fanfare() : g.audio.coinLoss?.();
    const row = (n, s) => `<div><b>${this.type === 'drift' ? Math.round(s.pts) : s.fin != null ? fmt(s.fin) : '–'}</b><small>${n}</small></div>`, name = document.createElement('i'); name.textContent = this.rv.name;
    if (fresh && st.boss < BOSSES.length) this.next = BOSSES[st.boss];
    P.result(`<h2 class="${win ? 'win' : ''}">${win ? 'GEWONNEN!' : 'VERLOREN!'}</h2><p class="pu-res-sub">${this.type === 'drift' ? 'Drift-Duell' : 'Straßenrennen'} gegen ${name.innerHTML}${this.net?.left ? ' · Freund ist weg' : ''}${fresh ? ' · 🎁 Neuer Lack und Neon in der Garage' : ''}</p><div class="pu-res-grid">${row('Du', this.ms)}${row(name.innerHTML, this.rs)}<div><b>+${c}</b><small>Coins verdient</small></div></div><div class="pu-res-btns"><button class="btn cyan" data-pu="again">${this.net ? 'Zur Lobby' : this.next ? `Weiter gegen ${this.next.name}` : 'Nochmal'}</button><button class="btn ghost" data-pu="menu">Menü</button></div>`, this.net ? { again: () => g.openMenu('friends'), menu: () => g.openMenu('friends') } : {});
  }
  dispose() { ownSong.stop(); this.el.remove(); this.film.dispose(); this.net?.dispose(); const m = this.P.game.music; m.level = 1; m.rate = 1; }
}
