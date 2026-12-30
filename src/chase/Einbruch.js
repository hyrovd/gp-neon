import * as T from 'three';
import { Topf, box, cyl, ring } from '../world/Topf.js?v=20261230121853';
import { writeSave } from '../utils/storage.js?v=20261230121853';

// Der Einbruch: ein Plan-Bildschirm, drei Wege hinein, Strom, Bohrer, neugierige Wachen und Kunden, die heimlich telefonieren.
// Räume, Wachen und Flucht stecken in Coup.js, hier ist nur das drumherum. Keine Waffen, niemand wird verletzt.
export const WEGE = [
  { id: 'vorn', icon: '🚪', name: 'Haupteingang', text: 'Karte holen, leise am Schloss drehen' },
  { id: 'hinten', icon: '🔧', name: 'Hintertür', text: 'Türschloss knacken, durch die Laser, dann bohren' },
  { id: 'dach', icon: '🪜', name: 'Übers Dach', text: 'Durch den Lüftungsschacht direkt zum Tresor, dann bohren' },
];
const STROM = 25;

export class Einbruch {
  constructor(C) {
    this.C = C; this.P = C.p; const P = this.P, s = P.game.save.pursuit || {}, { w, d } = C.place;
    this.weg = WEGE.some((q) => q.id === s.weg) ? s.weg : 'vorn'; this.offen = false; this.innen = false; this.gespaeht = false; this.stromT = 0; this.stromAus = false; this.bohrK = 0; this.laut = false; this.mateLaut = false; this.anruf = null; this.auff = 0; this.ruhe = 0;
    this.orte = { vorn: C.door, hinten: C.world(-w / 2 + 5, -d - 1.3), dach: C.world(w / 2 - 2.4, -d - 1.3), strom: C.world(-w / 2 + 2.4, -d - 1.2) };
    this.#teile(w, d); this.#fenster();
    this.key = (e) => { if (!this.auf || e.repeat) return; const q = { Digit1: 'vorn', Digit2: 'hinten', Digit3: 'dach' }[e.code]; if (q) { e.stopPropagation(); this.#waehle(q); } }; window.addEventListener('keydown', this.key, true);
  }
  get ort() { return this.orte[this.weg]; }
  get dunkel() { return this.stromT > 0; }
  // im Technik-Gang vor dem Tresor?
  get imGang() { if (!this.C.inside) return false; const [, z] = this.C.local(this.P.crew.walker.physics.position); return z < this.C.zA && z > this.C.zB; }

  // Leiter mit Podest und Stromkasten hinter dem Haus
  #teile(w, d) {
    const m = new Topf(), l = new Topf(), z = -d - 0.32, x = w / 2 - 2.4, B = (t, a, y, b, W, H, D, c) => t.add(box(W, H, D), c, a, y + H / 2, b);
    for (const s of [-1, 1]) B(m, x + s * 0.32, 0, z, 0.07, 9, 0.07, '#c9a227'); for (let y = 0.3; y < 8.9; y += 0.32) m.add(cyl(0.022, 0.022, 0.64, 8), '#e0bb3a', x, y, z, 0, 0, Math.PI / 2);
    for (let y = 2.4; y < 8.6; y += 0.9) m.add(ring(0.48, 0.025, 6, 20), '#c9a227', x, y, z - 0.42, Math.PI / 2); B(m, x, 8.95, z - 0.1, 1.9, 0.08, 1.1, '#59606c');
    const sx = -w / 2 + 2.4; B(m, sx, 0.75, -d - 0.16, 0.95, 1.25, 0.3, '#7d8b98'); B(m, sx, 0.8, -d - 0.32, 0.86, 1.15, 0.03, '#94a3b1'); B(m, sx + 0.3, 1.3, -d - 0.35, 0.05, 0.2, 0.05, '#22252c'); m.add(new T.ConeGeometry(0.17, 0.28, 3), '#ffd23a', sx - 0.1, 1.55, -d - 0.345, 0.02); B(m, sx, 2, -d - 0.12, 0.12, 3, 0.12, '#59606c'); B(l, sx + 0.3, 1.72, -d - 0.345, 0.07, 0.07, 0.02, '#58ff9a');
    const g = this.group = new T.Group(); g.position.set(this.C.place.x, 0, this.C.place.z); g.add(m.mesh(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45 })), l.mesh(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), false)); this.C.group.add(g);
    // drinnen: Tür am linken Ende des Gangs, Schacht mit Seil am rechten Ende
    const { W, HI } = { W: w / 2 - 0.6, HI: 5.2 }, C = this.C, mz = (C.zA + C.zB) / 2, i = new Topf(), k = new Topf(); this.W = W; this.mz = mz;
    for (const s of [-1, 1]) B(i, -W + 0.05, 0, mz + s * 0.74, 0.12, 2.5, 0.18, '#4b525c'); B(i, -W + 0.05, 2.36, mz, 0.12, 0.16, 1.66, '#4b525c'); B(k, -W + 0.12, 2.6, mz, 0.06, 0.24, 0.8, '#58ff9a');
    B(i, W - 1.1, HI - 0.1, mz, 1.3, 0.1, 1.3, '#14171c'); for (const s of [-1, 1]) { B(i, W - 1.1 + s * 0.68, HI - 0.16, mz, 0.08, 0.14, 1.44, '#aab2bd'); B(i, W - 1.1, HI - 0.16, mz + s * 0.68, 1.44, 0.14, 0.08, '#aab2bd'); }
    const r = this.innenG = new T.Group(); r.add(i.mesh(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 })), k.mesh(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), false)); C.room.add(r);
    this.seil = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, HI - 0.7, 8).translate(W - 1.1, HI / 2 + 0.3, mz), new T.MeshStandardMaterial({ color: '#d9c08a', roughness: 1 })); this.seil.visible = false; r.add(this.seil);
    const c = document.createElement('canvas'); c.width = c.height = 64; const y = c.getContext('2d'); y.font = '46px system-ui'; y.textAlign = 'center'; y.fillText('📱', 32, 48); this.tel = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false, transparent: true, toneMapped: false })); this.tel.scale.setScalar(0.55); this.tel.visible = false; C.room.add(this.tel);
  }

  // ------------------------------------------------------------ Plan: ein Bildschirm, ein Klick
  #fenster() {
    const e = this.el = document.createElement('div'); e.className = 'eb-plan hidden'; this.P.el.appendChild(e);
    e.innerHTML = `<div class="eb-kopf"><b>Dein Plan</b><small></small></div><div class="eb-mitte"><canvas width="560" height="380"></canvas><div class="eb-wege">${WEGE.map((q, i) => `<button type="button" data-weg="${q.id}"><em>${q.icon}</em><span><b>${q.name}</b><small>${q.text}</small></span><i>${i + 1}</i></button>`).join('')}<button type="button" class="eb-spaeh" data-spaeh><em>👁</em><span><b>Erst ausspähen</b><small>Zeigt Kameras und Wachen auf dem Plan</small></span></button></div></div>`;
    for (const n of ['pointerdown', 'touchstart']) e.addEventListener(n, (v) => v.stopPropagation(), { passive: true });
    e.onclick = (v) => { const b = v.target.closest('button'); if (!b) return; v.stopPropagation(); b.blur(); if (b.dataset.weg) this.#waehle(b.dataset.weg); else this.#spaehen(); };
  }
  plan() {
    if (this.auf || this.C.inside || this.P.over) return; this.auf = true; this.planT = this.P.duo ? 15 : 1e9; this.P.player.frozen = this.P.crew.mode === 'car'; this.el.classList.remove('hidden'); document.body.classList.add('eb-an');
    this.el.querySelector('.eb-spaeh').classList.toggle('hidden', this.gespaeht || !!this.P.duo); this.el.querySelector('.eb-kopf small').textContent = `${this.C.c.icon} ${this.C.c.name}`; for (const b of this.el.querySelectorAll('[data-weg]')) b.classList.toggle('an', b.dataset.weg === this.weg); this.#male();
  }
  #zu() { if (!this.auf) return; this.auf = false; this.P.player.frozen = false; this.el.classList.add('hidden'); document.body.classList.remove('eb-an'); }
  #waehle(id) {
    const g = this.P.game; this.weg = id; g.audio.click(); (g.save.pursuit ||= {}).weg = id; writeSave(g.save); this.#zu(); this.C.mark.position.copy(this.ort).setY(0);
    this.P.banner(WEGE.find((q) => q.id === id).name.toUpperCase(), { vorn: 'Fahr hin und parke dein Fluchtauto nah am Eingang', hinten: 'Fahr in die Gasse hinter dem Haus. Dort ist auch der Stromkasten!', dach: 'Hinter dem Haus steht eine Leiter. Dort ist auch der Stromkasten!' }[id], 4);
  }
  #male() {
    const c = this.el.querySelector('canvas'), x = c.getContext('2d'), C = this.C, { w, d } = C.place, k = Math.min(500 / w, 300 / d), X = (a) => 280 + a * k, Z = (b) => 335 + b * k, W = this.W, ln = (a, b, e, f) => { x.beginPath(); x.moveTo(X(a), Z(b)); x.lineTo(X(e), Z(f)); x.stroke(); };
    x.fillStyle = '#0d2a4f'; x.fillRect(0, 0, 560, 380); x.strokeStyle = 'rgba(140,190,255,.13)'; x.lineWidth = 1; for (let i = 0; i < 560; i += 20) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 380); x.moveTo(0, i); x.lineTo(560, i); x.stroke(); }
    x.strokeStyle = '#cfe4ff'; x.lineWidth = 4; x.strokeRect(X(-W), Z(-d + 0.6), 2 * W * k, (d - 0.6) * k); ln(-W, C.zA, C.gx - 1.5, C.zA); ln(C.gx + 1.5, C.zA, W, C.zA); ln(-W, C.zB, C.vx - 1.5, C.zB); ln(C.vx + 1.5, C.zB, W, C.zB);
    x.lineWidth = 1.5; x.strokeStyle = 'rgba(207,228,255,.5)'; for (const s of C.solids) { const a = s.x0 - C.place.x, b = s.z0 - C.place.z; if (s.low) x.strokeRect(X(a), Z(b), (s.x1 - s.x0) * k, (s.z1 - s.z0) * k); }
    x.strokeStyle = '#ff5a5a'; x.lineWidth = 2; for (const l of C.lasers) ln(l.x, C.zA, l.x, C.zB);
    x.font = '700 17px system-ui'; x.textAlign = 'center'; x.fillStyle = '#ffd23a'; x.fillText('💰 ' + C.vaultN, X(0), Z((C.zB - d) / 2) + 6); x.fillText('🔑', X(C.cardAt[0]), Z(C.cardAt[1]) + 6);
    x.font = '26px system-ui'; for (const [e, a, b] of [['🚪', 0, 1.6], ['🔧', -W, (C.zA + C.zB) / 2], ['🪜', W, (C.zA + C.zB) / 2]]) x.fillText(e, X(a), Z(b) + 9);
    if (this.gespaeht) {
      x.fillStyle = 'rgba(255,90,90,.35)'; for (const q of C.cams) { if (q.off) continue; const a = Math.PI / 2 - q.yaw; x.beginPath(); x.moveTo(X(q.x), Z(q.z)); x.arc(X(q.x), Z(q.z), q.R * k, a - 0.9, a + 0.9); x.fill(); }
      x.strokeStyle = '#7dff9a'; x.setLineDash([7, 6]); for (const g of C.guards) { x.beginPath(); g.path.forEach(([a, b], i) => (i ? x.lineTo(X(a), Z(b)) : x.moveTo(X(a), Z(b)))); x.closePath(); x.stroke(); x.fillText('👮', X(g.x), Z(g.z) + 9); } x.setLineDash([]);
    }
  }
  // kurzer Blick hinein: Halle, Wachmann, Technik-Gang
  #spaehen() {
    const C = this.C, P = this.P, y = C.room.position.y, W = this.W; P.game.audio.click(); this.#zu(); this.gespaeht = true; P.player.frozen = true; const zeig = (an) => { C.spaeht = an; C.room.visible = an || C.inside; C.place.group.visible = !an && !C.inside; C.licht(an || C.inside); };
    const at = (o, a, h, b, e, f, g, fov) => { const p = C.world(a, b), q = C.world(e, g); o.pos.set(p.x, y + h, p.z); o.look.set(q.x, y + f, q.z); o.fov = fov; };
    for (const g of C.guards) { g.f.root.position.set(g.x, 0.02, g.z); g.f.root.rotation.y = g.yaw = Math.atan2(g.path[1][0] - g.x, g.path[1][1] - g.z); g.fan.position.x = g.x; g.fan.position.z = g.z; g.fan.rotation.y = g.yaw; }
    zeig(true); P.cine.play({ lock: true, end: () => { zeig(false); this.plan(); }, shots: [
      { t: 2.6, start: () => P.banner('AUSSPÄHEN', 'Merk dir die Kameras!', 2.2), cam: (u, o) => at(o, -W + 1.5 + u * 3, 4.2, -1.2, W * 0.4, 0.6, C.zA * 0.7, 66) },
      { t: 2.2, start: () => P.banner('DIE WACHE', 'Diese Runde läuft sie die ganze Nacht', 2), cam: (u, o) => { const g = C.guards[0], r = g.x > 0 ? -1 : 1; at(o, g.x + r * (6.5 - u), 3.1, Math.max(C.zA + 1.6, Math.min(-1.6, g.z * 0.6 + C.zA * 0.2)), g.x, 1.1, g.z, 46); } },
      { t: 2.2, start: () => P.banner('DER GANG', 'Laser! Ohne Strom gehen sie aus', 2), cam: (u, o) => at(o, -W + 1.4 + u * 1.5, 2.1, this.mz, W, 1.2, this.mz, 62) },
    ] });
  }

  // ------------------------------------------------------------ Was geht hier? (F / Knopf)
  aussen(p) {
    const C = this.C, D = this.P.duo, darf = (this.P.stars === 0 || D?.mateInside) && (C.phase === 'fahren' || D?.mateInside), nah = (q, r) => Math.hypot(p.x - q.x, p.z - q.z) < r; if (p.y > 3) return null;
    if (!this.stromAus && !C.alarm && nah(this.orte.strom, 1.7)) return { text: 'Strom abschalten', go: () => this.#dauer(1.4, () => { this.#strom(); D?.send('strom'); }) };
    if (!darf) return null;
    if (nah(this.orte.hinten, 1.9)) return this.offen ? { text: 'Tür aufmachen', go: () => C.rein('hinten') } : { text: 'Türschloss knacken', go: () => C.schloss(2, 'Türschloss', () => { this.offen = true; D?.send('hinten'); C.rein('hinten'); }) };
    if (nah(this.orte.dach, 2)) return { text: 'Leiter hochklettern', go: () => this.#klettern() };
    return null;
  }
  drin(near, L) {
    const C = this.C, D = this.P.duo;
    if (this.anruf && near(this.anruf.p.x, this.anruf.p.z, 2.4)) return { text: 'Beruhigen: „Alles gut!“', go: () => { this.anruf = null; this.ruhe = 20; this.P.banner('GUT GEMACHT', 'Er legt wieder auf', 1.8); } };
    if (!C.card && !this.innen && near(C.gx, C.zA - 1.1, 1.7) && this.imGang) return { text: 'Tür von innen öffnen', go: () => { this.innen = true; D?.send('innen'); } };
    const p = this.P.crew.walker.physics.position, sx = this.W - 1.1, zumSeil = Math.hypot(p.x - C.place.x - sx, p.z - C.place.z - this.mz), zumTresor = Math.hypot(p.x - C.place.x - C.vx, p.z - C.place.z - C.zB - 1);
    if (this.seil.visible && zumSeil < 1.5 && (zumSeil < zumTresor || C.opened)) return { text: C.carries ? `Am Seil hoch und raus! (${C.loot} Coins)` : 'Am Seil hochklettern', go: () => this.#hoch() };
    if (this.offen && near(-this.W + 0.9, this.mz, 1.6)) return C.p.tuer?.aktiv ? null : { text: C.carries ? `Raus hier! (${C.loot} Coins)` : 'Tür aufmachen', go: () => C.tuer('hinten') };
    if (L === 'schleichen' && !C.card && near(C.vx, C.zB + 1, 2)) return { text: this.bohrK ? 'Weiterbohren' : `${C.vaultN} aufbohren (laut!)`, go: () => this.#bohrer() };
    return null;
  }
  #dauer(t, f) { const C = this.C; this.P.crew.busy = true; C.busyT = t; C.onBusy = f; }
  #strom() { this.stromAus = true; this.stromT = STROM; this.P.game.audio.crash?.(0.12); this.P.banner('STROM AUS!', `Laser und Kameras gehen erst nach ${STROM} s im Haus wieder an`, 3); if (this.C.inside) this.C.licht(true); }
  // am Seil wieder hinauf, übers Dach und die Leiter hinunter in die Gasse
  #hoch() {
    const C = this.C, P = this.P, obj = P.crew.walker.object, o0 = this.orte.dach, q = C.world(this.W - 1.1, this.mz), y = C.room.position.y; let fertig = false;
    P.cine.play({ lock: true, end: () => { if (fertig) return; fertig = true; obj.visible = true; C.rausDach(); }, shots: [
      { t: 1.1, start: () => { obj.visible = false; P.banner('HOCH!', 'Zurück aufs Dach', 1.4); }, cam: (u, o) => { o.pos.set(q.x - 3.4, y + 1.5 + u, q.z + 0.5); o.look.set(q.x, y + 1.4 + u * 3, q.z); o.fov = 58; } },
      { t: 1.2, out: true, start: () => { C.place.group.visible = true; }, cam: (u, o) => { o.pos.set(o0.x - 3.2, 7 - u * 5.2, o0.z - 4); o.look.set(o0.x, 8.4 - u * 6.6, o0.z + 0.9); o.fov = 58; } },
    ] });
  }
  #klettern() {
    const C = this.C, P = this.P, W = P.crew.walker, o0 = this.orte.dach, obj = W.object; let fertig = false; const rein = () => { if (fertig) return; fertig = true; obj.visible = true; C.rein('dach'); };
    P.cine.play({ lock: true, end: rein, shots: [
      { t: 1.5, start: () => { obj.visible = false; }, cam: (u, o) => { o.pos.set(o0.x - 3.2, 1.6 + u * 5.4, o0.z - 4); o.look.set(o0.x, 2 + u * 6.6, o0.z + 0.9); o.fov = 58; } },
      { t: 1.1, start: () => P.banner('DURCH DEN SCHACHT', 'Leise …', 1.6), cam: (u, o) => { o.pos.set(o0.x - 1.6, 11.4, o0.z - 3.4 + u); o.look.set(o0.x, 9, o0.z + 1); o.fov = 50; } },
    ] });
  }

  // ------------------------------------------------------------ Bohrer: wird heiß und laut, Pausen machen
  #bohrer() { const C = this.C; C.schloss(1, '', null); const s = C.safe; s.bohr = true; s.an = true; s.heiss = 0; s.stau = 0; C.cancelTipp('Drück F oder tippe: Bohrer an und aus. Nicht zu heiß werden lassen!'); this.#laut(true); }
  bohrKnopf() { const s = this.C.safe; if (!s?.bohr || s.stau > 0) return; s.an = !s.an; this.P.game.audio.click(); this.#laut(s.an); }
  #laut(an) { if (this.laut === an) return; this.laut = an; this.P.duo?.send('laut', an ? 1 : 0); }
  bohrTick(dt) {
    const C = this.C, s = C.safe, P = this.P, dauer = 9 + C.level * 1.5 + C.diff * 1.2;
    if (s.stau > 0) { if ((s.stau -= dt) <= 0) { s.an = true; this.#laut(true); } } else if (s.an) { this.bohrK += dt / dauer; s.heiss += dt / 6.5; if (s.heiss >= 1) { s.an = false; s.stau = 2.5; this.#laut(false); C.sus = Math.min(0.99, C.sus + 0.12); P.game.audio.coinLoss?.(); } }
    if (!s.an) s.heiss = Math.max(0, s.heiss - dt / 2.8);
    if (s.an && (this.tonT = (this.tonT || 0) - dt) <= 0) { this.tonT = 0.16; P.game.audio.crash?.(0.035); } P.cine.shake = s.an ? Math.max(P.cine.shake || 0, 0.05) : P.cine.shake;
    const x = C.cx, k = Math.min(1, this.bohrK); x.clearRect(0, 0, 300, 300); x.save(); x.translate(150, 150); x.fillStyle = '#1b1f28'; x.beginPath(); x.arc(0, 0, 144, 0, 7); x.fill();
    x.lineWidth = 20; x.strokeStyle = '#333a48'; x.beginPath(); x.arc(0, 0, 126, 0, 7); x.stroke(); x.strokeStyle = '#2fd06a'; x.beginPath(); x.arc(0, 0, 126, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); x.stroke();
    x.save(); x.rotate((this.dreh = (this.dreh || 0) + (s.an ? dt * 26 : 0))); const h = s.heiss; x.fillStyle = `rgb(${120 + h * 135},${130 - h * 60},${145 - h * 110})`; for (let i = 0; i < 6; i++) { x.rotate(Math.PI / 3); x.fillRect(-9, -62, 18, 48); } x.beginPath(); x.arc(0, 0, 30, 0, 7); x.fill(); x.restore();
    if (s.an) for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28, r = 50 + Math.random() * 46; x.fillStyle = i % 2 ? '#ffd23a' : '#ff8a2a'; x.fillRect(Math.cos(a) * r, Math.sin(a) * r, 5, 5); }
    x.fillStyle = '#333a48'; x.fillRect(-70, 82, 140, 13); x.fillStyle = h > 0.75 ? '#ff4a4a' : '#ffb02a'; x.fillRect(-70, 82, 140 * h, 13); x.restore();
    C.lbl.textContent = s.stau > 0 ? 'Zu heiß! Kurz warten …' : this.nah ? (s.an ? 'Wache an der Tür! Bohrer aus!' : 'Still … die Wache horcht') : s.an ? `Bohrt … ${Math.floor(k * 100)} %` : `Pause · ${Math.floor(k * 100)} %`;
    if (this.bohrK >= 1) { this.#laut(false); C.auf(); }
  }

  // ------------------------------------------------------------ Wache geht Geräuschen nach
  // liefert [x, z, bleibt] oder null, wenn alles ruhig ist (rechnet nur der Host)
  suche(g, dt) {
    const C = this.C; g.egal = Math.max(0, (g.egal || 0) - dt); if ((this.laut || this.mateLaut) && !this.dunkel && !g.egal) { const [a] = [...C.guards].filter((q) => !(q.down > 0)).sort((p, q) => Math.hypot(p.x - C.gx, p.z - C.zA) - Math.hypot(q.x - C.gx, q.z - C.zA)); if (a === g) { if (!g.such) { g.such = { x: C.gx + 0.4, z: C.zA + 1.1, t: 0, n: 0 }; this.P.banner('?', 'Wachmann: „Was ist das für ein Lärm?“', 1.8); } g.such.t = 2.6; } }
    else if (g.hear > 0.6 && !g.such && g.hoer) g.such = { x: g.hoer[0], z: g.hoer[1], t: 2.4, n: 0 };
    const s = g.such; if (!s) return null; s.n += dt; const da = Math.hypot(s.x - g.x, s.z - g.z) < 0.7 || s.n > 14; if (da && !(this.laut || this.mateLaut)) s.t -= dt; if (s.t <= 0) { g.such = null; g.heim = 9; g.egal = 16; return null; }
    return [s.x, s.z, da];
  }
  net(t, a) {
    if (t === 'strom') this.#strom(); else if (t === 'laut') this.mateLaut = !!a[0]; else if (t === 'innen') this.innen = true; else if (t === 'hinten') this.offen = true; else return false; return true;
  }
  update(dt, film) {
    const C = this.C, P = this.P, D = P.duo; if (this.auf) { if (P.crew.mode !== 'car' && P.crew.mode !== 'ride' || C.inside || P.over) this.#zu(); else if ((this.planT -= dt) <= 0) this.#waehle(this.weg); }
    if (this.laut && !C.safe?.bohr) this.#laut(false); if (!D?.mateInside) this.mateLaut = false; this.ruhe = Math.max(0, this.ruhe - dt);
    if (this.stromT > 0 && (C.inside || D?.mateInside) && !film && (this.stromT -= dt) <= 0) { if (C.inside) C.licht(true); P.banner('STROM WIEDER AN', 'Achtung, die Laser gehen wieder!', 2); }
    // horcht gerade jemand an der Tür? Dann wird Bohren gefährlich
    this.nah = !C.alarm && C.guards.some((g) => !(g.down > 0) && (g.such || g.net) && Math.hypot(g.x - C.gx, g.z - C.zA) < 2.1); if (this.nah && this.laut && !film) C.sus = Math.min(1, C.sus + dt * (0.2 + C.diff * 0.05));
    if (!C.inside || C.alarm || !C.people) { this.anruf = null; this.tel.visible = false; return; }
    // Kunden: wer durch die Halle rennt, macht jemanden misstrauisch
    const w = P.crew.walker.physics, [x, z] = C.local(w.position);
    if (!this.anruf && !this.ruhe && z > C.zA && w.speed > 5.4) { const p = C.people.list.find((q) => q && q.kind === 'guest' && q.state === 'da' && Math.hypot(q.x - x, q.z - z) < 4.2); if (p) this.auff += dt; if (p && this.auff > [1.8, 1.1, 0.8, 0.6][C.diff]) { this.auff = 0; this.anruf = { p, t: [12, 9, 7, 6][C.diff] }; P.banner('📱 JEMAND TELEFONIERT!', 'Geh hin und beruhige ihn, sonst ruft er die Polizei', 3); } } else this.auff = Math.max(0, this.auff - dt * 0.4);
    const n = this.anruf; this.tel.visible = !!n; if (n) { this.tel.position.set(n.p.x, 2.35 + Math.sin(C.time * 6) * 0.05, n.p.z); if (!film && (n.t -= dt) <= 0) { this.anruf = null; C.melden('Ein Kunde hat heimlich die Polizei gerufen!'); } }
  }
  // Punkte auf der kleinen Karte (nur wenn vorher ausgespäht)
  draw(x, H, k) {
    const C = this.C; if (!this.gespaeht || !C.inside) return; const P = (a, b) => [(a + C.place.x + H) * k, (b + C.place.z + H) * k];
    for (const [L, c] of [[C.cams.filter((q) => !q.off), '#ff5a5a'], [C.guards, '#ffd23a']]) for (const q of L) { x.fillStyle = c; x.beginPath(); x.arc(...P(q.x, q.z), 3.2, 0, 7); x.fill(); }
  }
  // Nachrichten nach dem Coup
  get news() {
    const C = this.C, n = { juwelier: 'beim Juwelier', bank: 'in der Bank', casino: 'im Casino' }[C.c.id], w = { vorn: 'Die Täter kamen einfach durch die Vordertür.', hinten: 'Die Täter kamen durch die Hintertür.', dach: 'Die Täter kamen übers Dach.' }[this.art || 'vorn'];
    return `<p class="eb-news"><b>📺 APEX NEWS</b> Einbruch ${n}! ${w} ${C.alarm ? 'Die Polizei war schnell da, aber nicht schnell genug.' : 'Niemand hat etwas gemerkt.'}</p>`;
  }
  dispose() { window.removeEventListener('keydown', this.key, true); this.#zu(); this.el.remove(); }
}
