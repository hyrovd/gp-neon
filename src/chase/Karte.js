import * as THREE from 'three';
import { t as i18n } from '../i18n/i18n.js?v=20270101133318';

// Große Karte (Taste M oder Tipp auf die kleine Karte): Fadenkreuz in der Mitte, die Karte schiebt man darunter.
// Im Freien Leben fliegt man von dort, wo man steht, zum gewählten Punkt. Beim Überfall und mit Sternen nur zum Ansehen.
const VIERTEL = [['Innenstadt', 60, -90], ['Einkaufsstraße', -174, 34], ['Bankenviertel', -46, 34], ['Casino-Meile', 178, 134], ['Hafen', 770, 60], ['F1 und Flugplatz', -650, -40], ['Strand', 0, 520], ['Villenviertel', -300, -400], ['Berge', 330, -620], ['Vorstadt', -380, 250]];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), sm = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * u * (u * (u * 6 - 15) + 10); };

export class Karte {
  constructor(P) {
    this.P = P; this.g = P.game; this.offen = false; this.ziele = []; this.x = 0; this.z = 0; this.s = 1; this.ab = new AbortController(); const o = { signal: this.ab.signal };
    const e = this.el = document.createElement('div'); e.className = 'gk hidden';
    e.innerHTML = '<canvas></canvas><div class="gk-kreuz"><i></i><i></i><i></i><i></i><b></b></div><div class="gk-kopf"><b></b><span></span><button type="button" data-gk="zu" aria-label="Schließen">✕</button></div><div class="gk-liste"></div><div class="gk-zoom"><button type="button" data-gk="plus" aria-label="Größer">+</button><button type="button" data-gk="minus" aria-label="Kleiner">−</button></div><div class="gk-ziel"><div><b></b><small></small></div><button type="button" data-gk="los">Hinfliegen</button></div>';
    P.el.appendChild(e); this.cv = e.querySelector('canvas'); this.c = this.cv.getContext('2d'); this.kopf = e.querySelector('.gk-kopf'); this.liste = e.querySelector('.gk-liste'); this.name = e.querySelector('.gk-ziel b'); this.sub = e.querySelector('.gk-ziel small'); this.los = e.querySelector('[data-gk=los]');
    e.addEventListener('click', (v) => { const b = v.target.closest('button'); if (!b) return; v.stopPropagation(); b.blur(); this.g.audio.click(); const a = b.dataset.gk; if (a === 'zu') this.zeige(false); else if (a === 'plus') this.zoom(1.5); else if (a === 'minus') this.zoom(1 / 1.5); else if (a === 'los') this.flieg(); else if (b.dataset.nr) { const q = this.ziele[b.dataset.nr]; if (q) this.hin(q.x, q.z, Math.max(this.sZ, 2.4)); } });
    for (const n of ['pointerdown', 'touchstart', 'wheel']) e.addEventListener(n, (v) => v.stopPropagation(), { passive: true });
    this.#zeiger();
    const m = P.ui.map; m.classList.add('tipp'); m.addEventListener('click', (v) => { v.stopPropagation(); this.zeige(true); }, o); for (const n of ['pointerdown', 'touchstart']) m.addEventListener(n, (v) => v.stopPropagation(), { passive: true, signal: this.ab.signal });
    this.halt = new Set();
    addEventListener('keydown', (v) => {
      if (v.target?.tagName === 'INPUT') return;
      if (!this.offen) { if (v.code === 'KeyM' && !v.repeat && !this.g.inMenu && !this.g.paused && !this.g.photo?.active) { v.stopImmediatePropagation(); this.zeige(true); } return; }
      v.stopImmediatePropagation(); v.preventDefault(); if (v.repeat) return;
      if (v.code === 'KeyM' || v.code === 'Escape') this.zeige(false); else if (['Enter', 'Space', 'KeyF'].includes(v.code)) this.flieg(); else this.halt.add(v.code);
    }, { capture: true, signal: this.ab.signal });
    addEventListener('keyup', (v) => this.halt.delete(v.code), o); addEventListener('blur', () => this.halt.clear(), o); addEventListener('resize', () => { if (this.offen) this.#gross(); }, o);
  }

  // ------------------------------------------------------------ Bedienung
  #zeiger() {
    const f = new Map(), c = this.cv; let weg = 0, abst = 0;
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture?.(e.pointerId); f.set(e.pointerId, [e.clientX, e.clientY]); if (f.size === 1) weg = 0; else { const [a, b] = [...f.values()]; abst = Math.hypot(a[0] - b[0], a[1] - b[1]); weg = 99; } this.zx = null; });
    c.addEventListener('pointermove', (e) => {
      const p = f.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; weg += Math.hypot(dx, dy); if (weg < 6) return;
      this.x -= dx / this.s / f.size; this.z -= dy / this.s / f.size; this.zieht = true;
      if (f.size === 2) { const [a, b] = [...f.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (abst > 0) { this.sZ = this.#grenze(this.sZ * d / abst); this.s = this.sZ; } abst = d; }
    });
    const auf = (e) => { if (!f.delete(e.pointerId)) return; if (f.size) return; this.zieht = false; if (e.type === 'pointerup' && weg < 6) { const r = c.getBoundingClientRect(), X = e.clientX - r.left - r.width / 2, Y = e.clientY - r.top - r.height / 2, touch = e.pointerType === 'touch', nah = Math.hypot(X, Y) < 34; let x = this.x + X / this.s, z = this.z + Y / this.s; const q = this.#fang(x, z, 26); if (q) { x = q.x; z = q.z; } if (touch && !nah) this.hin(x, z); else { if (!nah) { this.x = x; this.z = z; } this.flieg(); } } };
    c.addEventListener('pointerup', auf); c.addEventListener('pointercancel', auf);
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * 0.0016)); }, { passive: false });
  }
  #grenze(s) { return Math.max(Math.min(this.w, this.h) / (this.P.H * 2) * 0.95, Math.min(9, s)); }
  zoom(k) { this.sZ = this.#grenze(this.sZ * k); }
  hin(x, z, s) { this.zx = x; this.zz = z; if (s) this.sZ = this.#grenze(s); }
  #fang(x, z, px) { let b = null, bd = px / this.s; for (const q of this.ziele) { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; b = q; } } return b; }

  // ------------------------------------------------------------ Auf und zu
  zeige(an) {
    const P = this.P, g = this.g; if (an === this.offen) return; if (an && (P.wahl?.offen || P.over || g.inMenu || g.replay || P.replay?.playing || P.cine.locked || P.duoWait != null || P.choosing || P.life?.fading || P.coup?.ein?.auf || P.life?.ski?.on)) return;
    this.offen = an; this.halt.clear(); g.input.keys.clear(); g.input.virtual.clear(); this.el.classList.toggle('hidden', !an); document.body.classList.toggle('karte-auf', an);
    if (!P.online) { if (an) { this.warPause = g.paused; g.paused = true; } else g.paused = !!this.warPause; }
    cancelAnimationFrame(this.raf); if (!an) return; P.life?.welt?.zeige(false);
    const p = this.ort; this.x = p.x; this.z = p.z; this.zx = null; this.#ziele(); this.#gross(); this.sZ = this.#grenze(2.2); this.s = this.#grenze(0.2); if (!this.grund) this.#grund();
    this.kopf.querySelector('b').textContent = P.placeName; this.kopf.querySelector('span').textContent = document.body.classList.contains('touch-mode') ? 'Karte schieben, Ziel ins Kreuz nehmen' : 'Ziehen oder WASD · Mausrad zoomt · Klick fliegt hin';
    this.t0 = performance.now(); const lauf = (t) => { if (!this.offen) return; const dt = Math.min(0.05, (t - this.t0) / 1000); this.t0 = t; this.#tick(Math.max(0, dt)); this.raf = requestAnimationFrame(lauf); }; this.raf = requestAnimationFrame(lauf);
  }
  // eigener Ort: im Haus zählt die Tür draußen
  get ort() { const P = this.P, L = P.life, d = L?.inside && L.back; if (d) return { x: d.sx, z: d.sz, yaw: d.yaw }; if (P.coup?.inside) return { x: P.coup.place.x, z: P.coup.place.z, yaw: 0 }; const q = P.player.physics; return { x: q.position.x, z: q.position.z, yaw: q.yaw }; }
  #ziele() {
    const P = this.P, w = P.life?.welt, L = this.ziele = []; if (w) for (const o of w.ziele) { const t = o.tuer; L.push({ icon: o.icon, name: o.name, x: t ? t.sx + Math.sin(t.yaw) * 0.6 : o.x, z: t ? t.sz + Math.cos(t.yaw) * 0.6 : o.z, yaw: t ? t.yaw : o.yaw, o }); }
    const D = P.duo; if (D?.d && !D.gone && !D.d.in) L.push({ icon: '🟢', name: D.name, x: D.body.position.x, z: D.body.position.z, freund: true });
    this.liste.replaceChildren(...L.map((q, i) => { const b = document.createElement('button'), a = document.createElement('i'), n = document.createElement('span'); b.type = 'button'; b.dataset.nr = i; a.textContent = q.icon; n.textContent = q.name; b.append(a, n); return b; })); this.liste.classList.toggle('hidden', !L.length);
  }
  #gross() { const r = this.el.getBoundingClientRect(), k = this.dpr = Math.min(2, devicePixelRatio || 1); this.w = r.width || innerWidth; this.h = r.height || innerHeight; this.cv.width = Math.round(this.w * k); this.cv.height = Math.round(this.h * k); }
  // warum man gerade nicht springen darf (oder leer)
  get sperre() {
    const P = this.P, L = P.life, C = P.crew; if (!P.lifeMap || !P.big || !L) return P.coup ? 'Beim Überfall geht das nicht' : 'Nur im Freien Leben'; if (P.stars > 0) return 'Nicht mit der Polizei im Nacken';
    if (L.ski?.on || !['foot', 'car'].includes(C.mode) || C.entering || L.holdT > 0 || L.fading) return 'Erst aussteigen'; return '';
  }

  // ------------------------------------------------------------ Zeichnen
  #grund() {   // Boden einmal malen: Wasser, Wiese, Berge (Höhe als Schattierung), feste Flächen
    const C = this.P.city; this.grund = this.P.mapBg; if (!C.net) return;
    const c = document.createElement('canvas'); c.width = C.w; c.height = C.h; const x = c.getContext('2d'), im = x.createImageData(C.w, C.h), D = im.data, hoehe = C.big && C.roofF;
    for (let i = 0; i < C.w * C.h; i++) {
      const v = C.grid[i], h = hoehe ? C.roofF[i] : 0, pz = C.oz + (Math.floor(i / C.w) + 0.5) * C.cell; let r = 38, g = 74, b = 62; const berg = C.big && pz < -330 && h > 0;
      if (v === 3) { r = 16; g = 52; b = 92; } else if (berg) { const l = hoehe[i - 1] ?? h, k = Math.max(-1, Math.min(1, (h - l) * 0.35)), q = Math.min(1, h / 90); r = 52 + q * 120 + k * 34; g = 82 + q * 88 + k * 34; b = 66 + q * 118 + k * 34; } else if (v === 2) { r = 74; g = 80; b = 108; }
      D[i * 4] = r; D[i * 4 + 1] = g; D[i * 4 + 2] = b; D[i * 4 + 3] = 255;
    }
    x.putImageData(im, 0, 0); this.grund = c; this.raster = { x: C.ox, z: C.oz, w: C.w * C.cell, h: C.h * C.cell };
    this.wege = C.edges.map((e) => { const p = new Path2D(); e.pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); return [p, e.w]; });
    const L = C.plan; if (L) { this.haus = L.towers.map(([a, b, w, d, h]) => [a - w / 2, b - d / 2, w, d, Math.min(1, h / 130)]); const v = this.villen = new Path2D(); for (const [a, b, w, d, y] of L.villas) { const q = new Path2D(); q.rect(-w / 2, -d / 2, w, d); v.addPath(q, new DOMMatrix().translate(a, b).rotate(-y * 180 / Math.PI)); } const pk = this.parks = new Path2D(); for (const [a, b, w, d] of L.parks) pk.rect(a - w / 2, b - d / 2, w, d); }
  }
  #tick(dt) {
    const H = this.P.H, k = 1 - Math.exp(-dt * 9), T = this.halt, v = 520 / this.s * dt, an = (...a) => a.some((q) => T.has(q));
    const mx = (an('KeyD', 'ArrowRight') ? 1 : 0) - (an('KeyA', 'ArrowLeft') ? 1 : 0), mz = (an('KeyS', 'ArrowDown') ? 1 : 0) - (an('KeyW', 'ArrowUp') ? 1 : 0); if (mx || mz) { this.x += mx * v; this.z += mz * v; this.zx = null; }
    if (an('KeyE', 'Equal', 'NumpadAdd')) this.zoom(Math.exp(dt * 1.8)); if (an('KeyQ', 'Minus', 'NumpadSubtract')) this.zoom(Math.exp(-dt * 1.8)); this.s += (this.sZ - this.s) * k;
    if (this.zx != null) { this.x += (this.zx - this.x) * k; this.z += (this.zz - this.z) * k; if (Math.hypot(this.zx - this.x, this.zz - this.z) * this.s < 0.5) this.zx = null; }
    this.x = Math.max(-H, Math.min(H, this.x)); this.z = Math.max(-H, Math.min(H, this.z));
    // rastet leicht bei Orten ein
    const q = this.wahl = this.#fang(this.x, this.z, 24); if (q && !this.zieht && this.zx == null && !mx && !mz) { this.x += (q.x - this.x) * k; this.z += (q.z - this.z) * k; }
    if (q !== this.altWahl) { this.altWahl = q; this.el.classList.toggle('fest', !!q); if (q) this.g.audio.click(); }
    const p = this.ort, m = Math.round(Math.hypot(this.x - p.x, this.z - p.z)), nah = this.P.big ? this.P.viertelName(this.x, this.z) : this.P.placeName, n = q ? q.name : nah, zu = this.sperre, u = zu || `${m} m entfernt`;
    if (this.name.textContent !== n) this.name.textContent = n; if (this.sub.textContent !== u) this.sub.textContent = u; this.los.classList.toggle('hidden', !!zu); this.#male();
  }
  #male() {
    const x = this.c, P = this.P, H = P.H, s = this.s, d = this.dpr, R = this.raster; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#0c2f56'; x.fillRect(0, 0, this.cv.width, this.cv.height);
    x.setTransform(s * d, 0, 0, s * d, this.cv.width / 2 - this.x * s * d, this.cv.height / 2 - this.z * s * d); x.imageSmoothingEnabled = true;
    if (!R) x.drawImage(this.grund, -H, -H, H * 2, H * 2); else {
      x.drawImage(this.grund, R.x, R.z, R.w, R.h); if (this.parks) { x.fillStyle = '#3d8a56'; x.fill(this.parks); }
      x.lineJoin = x.lineCap = 'round'; for (const [col, ex] of [['#141a2c', 5], ['#c3cbe2', 0]]) { x.strokeStyle = col; for (const [p, w] of this.wege) { x.lineWidth = w + ex; x.stroke(p); } } x.setLineDash([4, 6]); x.strokeStyle = 'rgba(120,130,165,.8)'; x.lineWidth = 0.5; if (s > 2) for (const [p] of this.wege) x.stroke(p); x.setLineDash([]);
      if (this.haus) { for (const [a, b, w, h, k] of this.haus) { x.fillStyle = 'rgba(8,10,24,.4)'; x.fillRect(a + 1.5 + k * 5, b + 1.5 + k * 5, w, h); x.fillStyle = `rgb(${92 + k * 70},${100 + k * 72},${140 + k * 84})`; x.fillRect(a, b, w, h); if (s > 1.4) { x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 0.6; x.strokeRect(a, b, w, h); } } x.fillStyle = '#c98f6a'; x.fill(this.villen); }
    }
    // Schrift und Zeichen immer gleich groß
    x.setTransform(d, 0, 0, d, 0, 0); const X = (a) => this.w / 2 + (a - this.x) * s, Y = (b) => this.h / 2 + (b - this.z) * s; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (P.big && s < 4) { x.font = `800 ${Math.max(12, Math.min(26, 10 + s * 7))}px system-ui`; x.lineWidth = 4; x.strokeStyle = 'rgba(8,12,28,.7)'; x.fillStyle = 'rgba(255,255,255,.88)'; for (const [n, a, b] of VIERTEL) { const t = i18n(n); x.strokeText(t, X(a), Y(b)); x.fillText(t, X(a), Y(b)); } }
    const punkt = (p, r, col, txt) => { x.fillStyle = '#0b1020'; x.beginPath(); x.arc(X(p.x), Y(p.z), r + 2, 0, 7); x.fill(); x.fillStyle = col; x.beginPath(); x.arc(X(p.x), Y(p.z), r, 0, 7); x.fill(); if (txt) { x.fillStyle = '#10131c'; x.font = `900 ${r * 1.3}px system-ui`; x.fillText(txt, X(p.x), Y(p.z) + 0.5); } };
    const C = P.crew; if (C) { if (C.mode !== 'car') punkt(C.car.physics.position, 7, '#ffffff', '🚗'); if (C.heli?.object.visible && C.mode !== 'fly') punkt(C.heli.physics.position, 8, '#ffd23a', 'H'); if (C.plane && C.mode !== 'plane') punkt(C.plane.physics.position, 8, '#7fd8ff', 'F'); }
    for (const c of P.cops) if (!c.sleep) punkt(c.physics.position, 5, (performance.now() / 250 + c.id | 0) % 2 ? '#ff3b5c' : '#3b8bff'); const z = P.coup?.target || P.mission?.target; if (z) punkt(z, 9, '#ffd23a', '★');
    for (const q of this.ziele) { const w = q === this.wahl, r = w ? 21 : 15, a = X(q.x), b = Y(q.z); if (a < -40 || b < -40 || a > this.w + 40 || b > this.h + 40) continue; x.fillStyle = w ? '#19e3ff' : 'rgba(10,14,32,.92)'; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); x.strokeStyle = q.freund ? '#5bffa0' : w ? '#fff' : 'rgba(150,175,255,.9)'; x.lineWidth = 2; x.stroke(); x.font = `${r * 1.15}px system-ui`; x.fillStyle = '#fff'; x.fillText(q.icon, a, b + 1); }
    const p = this.ort, a = X(p.x), b = Y(p.z), u = (performance.now() % 1600) / 1600; x.strokeStyle = `rgba(25,227,255,${1 - u})`; x.lineWidth = 3; x.beginPath(); x.arc(a, b, 10 + u * 22, 0, 7); x.stroke();
    x.save(); x.translate(a, b); x.rotate(Math.PI - p.yaw); x.fillStyle = '#19e3ff'; x.strokeStyle = '#06121c'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(0, -13); x.lineTo(9, 10); x.lineTo(0, 5); x.lineTo(-9, 10); x.closePath(); x.stroke(); x.fill(); x.restore();
  }

  // ------------------------------------------------------------ Hinfliegen
  // nächster freier Platz: nicht im Haus, nicht im Wasser, nicht in einem Auto
  frei(x, z) {
    const C = this.P.city, H = this.P.H - 20, A = [...(this.P.crew.fleet || []), this.P.crew.car], ok = (a, b) => Math.abs(a) < H && Math.abs(b) < H && C.isFree(a, b, 0.7) && !C.waterAt(a, b) && (C.roofAt?.(a, b) || 0) < 0.3 && !A.some((c) => c && Math.hypot(c.physics.position.x - a, c.physics.position.z - b) < 3);
    for (let r = 0; r < 900; r += r < 60 ? 2 : 8) for (let k = 0, n = r ? Math.min(64, Math.ceil(r * 1.6)) : 1; k < n; k++) { const w = k / n * Math.PI * 2, a = x + Math.sin(w) * r, b = z + Math.cos(w) * r; if (ok(a, b)) return { x: a, z: b }; } return null;
  }
  flieg() {
    const P = this.P, zu = this.sperre; if (!this.offen) return; if (zu) { this.el.classList.remove('nein'); void this.el.offsetWidth; this.el.classList.add('nein'); this.g.audio.click(); return; }
    const q = this.#fang(this.x, this.z, 24), t = q && !q.freund ? { x: q.x, z: q.z, yaw: q.yaw ?? 0, name: q.name, o: q.o } : this.frei(this.x, this.z); if (!t) return;
    if (t.yaw == null) { const e = P.city.nearest(t.x, t.z), a = e?.e && P.city.net.at(e.e, e.s, 0); t.yaw = a ? Math.atan2(a.x - t.x, a.z - t.z) : 0; t.name = q?.name || P.viertelName(t.x, t.z); }
    this.zeige(false); this.fliegt(t);
  }
  // Gleich nach dem Start ist die Stadt noch nicht vorbereitet: kurz im Haus warten (höchstens 30 s), sonst steht das Bild im Flug immer wieder
  #wartet(t) {
    const L = this.P.life, da = performance.now(); if (this.ziel) { this.ziel = t; return; } this.ziel = t; this.P.banner('STADT WIRD GELADEN', 'Gleich geht der Flug los', 3);
    const pruef = () => { if (L.gone || !L.inside || this.P.cine.locked) { this.ziel = null; return; } if (!L.stadtFertig && performance.now() - da < 30000) { setTimeout(pruef, 120); return; } const z = this.ziel; this.ziel = null; this.fliegt(z, true); }; pruef();
  }
  fliegt(t, los = false) {
    if (!los && this.P.life?.inside && !this.P.life.stadtFertig && !this.P.duo) { this.#wartet(t); return; }
    const P = this.P, C = P.crew, L = P.life, w = C.walker.physics, cam = this.g.camera, drin = L.inside, start = this.ort, auto = C.mode === 'car', wagen = C.car; L.welt?.aktiv?.ende(); if (L.seat) L.stand(); P.tuer?.ende(); if (drin) L.raus();
    const A = new THREE.Vector3(start.x, 0, start.z), B = new THREE.Vector3(t.x, 0, t.z), d = A.distanceTo(B), T = Math.max(2.2, Math.min(4, 2.1 + d / 560)), hoch = Math.max(26, Math.min(300, 40 + d * 0.32)), ya = drin ? start.yaw : C.mode === 'car' ? P.player.physics.yaw : C.camYaw, dy = wrap(t.yaw - ya), p0 = t.von || cam.position.clone(), l0 = cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(8).add(p0), f0 = cam.fov, stadt = P.city, alt = stadt.umkreis, weit = { low: 520, medium: 800 }[stadt.quality];
    let da = false; const platz = () => { if (da) return; da = true; if (auto) { C.exitCar(); L.welt.autoHin(t.x, t.z); } w.reset(new THREE.Vector3(t.x, 0, t.z), t.yaw); C.lastX = t.x; C.lastZ = t.z; C.camYaw = t.yaw; C.camPitch = 0.16; C.duck = false; };
    if (auto) { wagen.frozen = true; P.player.physics.velocity.set(0, 0, 0); P.player.physics.speed = 0; } if (weit) stadt.umkreis = weit; this.g.audio.wusch?.(T);
    P.cine.play({ lock: true, duo: true, end: () => { platz(); wagen.frozen = false; stadt.umkreis = alt; P.cine.black.style.opacity = 0; C.camFirst = true; L.welt.angekommen(t); }, shots: [{ t: T, cam: (u, o) => {
      const h = sm((u - 0.14) / 0.68), up = sm(u / 0.36) * (1 - sm((u - 0.6) / 0.4)), a = ya + dy * h, r = 4.3 + up * hoch * 0.42, cx = A.x + (B.x - A.x) * h, cz = A.z + (B.z - A.z) * h; if (u > 0.5) platz();
      o.look.set(cx, 1.75, cz); o.pos.set(cx - Math.sin(a) * r, 2.5 + up * hoch, cz - Math.cos(a) * r); o.fov = 62 + up * 9 + (f0 - 62) * Math.max(0, 1 - u * 6); o.roll = Math.sin(Math.PI * h) * -dy * 0.06;
      if (drin) P.cine.black.style.opacity = Math.max(0, 1 - u * 7); else if (u < (t.von ? 0.4 : 0.16)) { const k = 1 - sm(u / (t.von ? 0.4 : 0.16)); o.pos.lerp(p0, k); o.look.lerp(l0, k); }
    } }] });
  }
  dispose() { this.offen = false; cancelAnimationFrame(this.raf); this.ab.abort(); document.body.classList.remove('karte-auf'); this.el.remove(); }
}
