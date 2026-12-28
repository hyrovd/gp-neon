import * as THREE from 'three';
import { COUPS } from './Coup.js?v=20261228184605';
import { writeSave } from '../utils/storage.js?v=20261228184605';
import { EMOTES } from '../online/Friends.js?v=20261228184605';
import { F1Gelaende, f1Platz } from './F1Gelaende.js?v=20261228184605';

// Eine Welt: Orte in Apex City, an denen Rennen und Coups starten, und das Handy zum Springen (Taste T).
const T = THREE, HANDY = '<svg viewBox="0 0 24 24"><rect x="6.5" y="2.5" width="11" height="19" rx="2.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.4 18.6h3.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const ORTE = [
  { id: 'f1', icon: '🏎️', name: 'F1-Rennen', col: '#ff2e55', weg: [-600, 60], text: 'F1-Rennen fahren', los: (g) => g.menueVonStadt('play') },
  { id: 'drift', icon: '🌙', name: 'Midnight Drift', col: '#b45bff', weg: [720, 200], text: 'Midnight Drift fahren', los: (g) => { merke(g, { map: 'neon', mode: 'street' }); g.menueVonStadt('pursuit'); } },
  ...COUPS.map((c, i) => ({ id: c.id, icon: c.icon, name: c.name, col: '#ffd23a', coup: i + 1, text: 'Überfall starten', los: (g) => { merke(g, { map: 'big', mode: 'coup', playCoup: i + 1 }); g.startPursuit(true, null); } })),
  { id: 'strand', icon: '🏖️', name: 'Strand', weg: [90, 510] },
];
function merke(g, o) { g.save.pursuit = { escapes: 0, best: 0, bestTime: 0, level: 1, car: 'gt', ...(g.save.pursuit || {}), ...o }; writeSave(g.save); }

export class Welt {
  constructor(L) {
    this.L = L; this.P = L.P; this.g = L.P.game; this.group = new T.Group(); this.group.name = 'Orte'; L.group.add(this.group); this.offen = false;
    const fp = f1Platz(this.P.city, -600, 60); if (fp) this.f1 = new F1Gelaende(L, fp);   // Boxengarage zum Reingehen
    this.orte = ORTE.map((o) => ({ ...o, ...this.#stelle(o) })).filter((o) => o.x != null);
    for (const o of this.orte) if (o.los && !o.haus) this.#marke(o);
    this.#handy();
    this.taste = (e) => { if (e.code === 'KeyT' && !e.repeat && e.target?.tagName !== 'INPUT' && !this.g.paused && !this.g.inMenu) this.zeige(!this.offen); }; addEventListener('keydown', this.taste);
  }
  // freie Stelle: vor dem Gebäude oder am Straßenrand
  #stelle(o) {
    if (o.id === 'f1' && this.f1) return { ...this.f1.welt(0, 11.5), yaw: this.f1.v.yaw + Math.PI, haus: true };
    const C = this.P.city, ok = (x, z) => C.isFree(x, z, 0.8) && !C.waterAt(x, z);
    if (o.coup) { const p = C.places[o.id]; if (!p) return {}; for (const dz of [4.5, 6, 3, 8]) for (const dx of [0, 3, -3, 6, -6]) if (ok(p.x + dx, p.z + dz)) return { x: p.x + dx, z: p.z + dz, yaw: Math.PI }; return {}; }
    const q = C.nearest(o.weg[0], o.weg[1]); if (!q?.e) return {};
    for (let k = 0; k < 40; k++) for (const sd of [1, -1]) { const s = q.s + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 4; if (s < 6 || s > q.e.len - 6) continue; const a = C.net.at(q.e, s, sd * (q.e.w / 2 + 2.6)); if (ok(a.x, a.z)) return { x: a.x, z: a.z, yaw: a.yaw }; }
    return {};
  }
  #marke(o) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = 'rgba(8,11,22,.86)'; c.beginPath(); c.roundRect(6, 14, 500, 100, 50); c.fill(); c.strokeStyle = o.col; c.lineWidth = 6; c.stroke(); c.fillStyle = '#fff'; c.font = '800 50px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`${o.icon} ${o.name}`, 256, 66);
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; const G = new T.Group(), s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(2.8, 0.7, 1); s.position.y = 3.6; o.schild = s;
    const ring = new T.Mesh(new T.RingGeometry(1.25, 1.55, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: o.col, transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide })); ring.position.y = 0.12;
    G.add(s, ring); G.position.set(o.x, 0, o.z); this.group.add(G); o.G = G; o.ring = ring;
  }
  #frei(o) { return !o.coup || o.coup <= Math.max(1, this.g.save.pursuit?.coup || 1); }
  // F an einem Ort (zu Fuß oder langsam im Auto)
  action(p, r = 2) {
    const a = r < 3 && this.f1?.action(p); if (a) return a;   // zu Fuß im F1-Gelände
    for (const o of this.orte) if (o.los && !o.haus && Math.hypot(o.x - p.x, o.z - p.z) < r) return { text: this.#frei(o) ? o.text : 'Noch gesperrt', go: () => {
      if (!this.#frei(o)) { this.P.banner('NOCH GESPERRT', 'Schaffe zuerst den Überfall davor', 2.4); return; }
      if (this.g.treff?.zuzweit) { this.g.treff.vorschlagen(o.coup ? { art: 'coup', n: o.coup } : { art: 'street' }); return; } if (this.g.treff?.an) this.g.friends.leave();
      this.g.heimOrt = o.id; o.los(this.g);
    } };
    return null;
  }

  // ------------------------------------------------------------ Handy
  #handy() {
    const el = this.el = document.createElement('div'); el.className = 'handy'; el.innerHTML = `<button class="hy-auf" aria-label="Handy">${HANDY}<kbd>T</kbd></button><div class="hy-tel hidden"></div>`; this.P.el.appendChild(el);
    el.querySelector('.hy-auf').onclick = (e) => { e.stopPropagation(); e.currentTarget.blur(); this.zeige(!this.offen); };
    el.querySelector('.hy-tel').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); b.blur(); this.g.audio.click(); if (b.dataset.zu != null) this.zeige(false); else if (b.dataset.bonus != null) { this.zeige(false); this.g.daily.show(); } else if (b.dataset.menue != null) { this.zeige(false); if (this.g.treff?.an) this.g.friends.leave(); this.g.menueVonStadt('main', false); } else if (b.dataset.laden) this.#einladen(b); else if (b.dataset.emo) { this.g.friends.emote(b.dataset.emo); this.zeige(false); } else if (b.dataset.hin != null) this.#zumFreund(); else if (b.dataset.ort) this.spring(b.dataset.ort); };
    for (const n of ['pointerdown', 'touchstart']) el.addEventListener(n, (e) => e.stopPropagation(), { passive: true });
  }
  get ziele() {
    const tuer = (k) => this.L.doors.find((d) => d.kind === k), L = [{ id: 'home', icon: '🏰', name: 'Meine Villa', tuer: tuer('home') }, ...this.orte, ...[['cafe', '☕', 'Café'], ['shop', '👟', 'VOLT Sports'], ['auto', '🚗', 'Autohaus'], ['disco', '🪩', 'Disco'], ['ski', '🎿', 'Skigebiet']].map(([id, icon, name]) => ({ id, icon, name, tuer: tuer(id) }))];
    return L.filter((o) => o.tuer || o.x != null);
  }
  zeige(an) {
    if (an && (this.L.fading || this.P.cine?.locked)) return; this.offen = an; const b = this.el.querySelector('.hy-tel'); b.classList.toggle('hidden', !an); document.body.classList.toggle('handy-auf', an); if (!an) return; const d = new Date(), p = this.P.player.physics.position;
    b.innerHTML = `<div class="hy-kopf"><span>${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}</span><b class="hy-geld"><i></i>${(this.g.save.coins || 0).toLocaleString('de-DE')}</b><button data-zu aria-label="Schließen">✕</button></div><h3>Wohin?</h3>
      <div class="hy-apps">${this.ziele.map((o) => { const x = o.tuer ? o.tuer.sx : o.x, z = o.tuer ? o.tuer.sz : o.z, m = Math.round(Math.hypot(x - p.x, z - p.z)); return `<button data-ort="${o.id}" class="${this.#frei(o) ? '' : 'zu'}"><i>${o.icon}</i><b>${o.name}</b><small>${this.L.inside ? '' : `${m} m`}</small></button>`; }).join('')}</div>
      ${this.g.daily?.available ? '<button class="hy-menue hy-bonus" data-bonus>Tagesbonus abholen</button>' : ''}
      ${this.#freunde()}<button class="hy-menue" data-menue>Schnellstart und Freunde</button>`;
    for (const [i, q] of (this.liste || []).entries()) { const e = b.querySelector(`[data-nr="${i}"]`); if (e) e.textContent = q.name; }   // Namen nur als Text einsetzen
  }
  // Freunde: einladen, zum Freund springen, Emojis
  #freunde() {
    const t = this.g.treff, F = this.g.friendList; this.liste = []; if (!t || !F) return '';
    if (t.zuzweit) { this.liste = [{ name: t.name() }]; return `<div class="hy-fr"><b data-nr="0"></b><button data-hin>Hinspringen</button></div><div class="hy-emo">${EMOTES.map((e) => `<button data-emo="${e}">${e}</button>`).join('')}</div>`; }
    this.liste = F.friends.filter((f) => F.isOnline(f.code)).slice(0, 5).map((f) => ({ code: f.code, name: String(f.name || 'Freund').slice(0, 16) }));
    return this.liste.map((f, i) => `<div class="hy-fr"><b data-nr="${i}"></b><button data-laden="${i + 1}">Einladen</button></div>`).join('');
  }
  async #einladen(b) { const f = this.liste[b.dataset.laden - 1]; if (!f || b.disabled) return; b.disabled = true; b.textContent = '…'; let t; try { t = await this.g.treff.einladen(f.code); } catch { t = 'Das hat nicht geklappt, versuch es nochmal'; } b.textContent = t; }
  #zumFreund() {
    const D = this.P.duo, d = D?.d, C = this.P.crew, L = this.L; this.zeige(false); if (!d || L.fading) return;
    if (d.in || L.ski?.on || d.k?.[3] || !['foot', 'boat', 'car', 'ride'].includes(d.m) || !['foot', 'car'].includes(C.mode) || C.entering) { this.P.banner('GERADE NICHT', 'Ihr müsst beide draußen in der Stadt sein', 2.2); return; }
    L.fade(() => { if (L.seat) L.stand(); if (L.inside) L.raus(); if (C.mode === 'car') C.exitCar(); const p = D.body.position, c = this.P.city; let z = null; for (let r = 2.5; r < 9 && !z; r += 1) for (let k = 0; k < 10; k++) { const x = p.x + Math.sin(k * 0.63) * r, y = p.z + Math.cos(k * 0.63) * r; if (c.isFree(x, y, 0.6) && !c.waterAt(x, y)) { z = [x, y]; break; } } if (z) this.hin({ name: D.name, x: z[0], z: z[1], yaw: Math.atan2(p.x - z[0], p.z - z[1]) }, false); });
  }
  // An einen Ort springen. Das Auto kommt mit, wenn man gerade fährt.
  spring(id) {
    const o = this.ziele.find((q) => q.id === id), L = this.L, C = this.P.crew; if (!o || L.fading) return; this.zeige(false);
    if (this.P.tuer?.aktiv && !L.inside) this.P.tuer.ende(); if (L.ski?.on || !['foot', 'car'].includes(C.mode) || C.entering) { this.P.banner('ERST AUSSTEIGEN', 'Zum Springen musst du zu Fuß sein oder Auto fahren', 2); return; }
    if (L.holdT > 0) return;
    L.fade(() => { if (L.seat) L.stand(); if (L.inside) L.raus(); const auto = C.mode === 'car'; if (auto) C.exitCar(); this.hin(o, auto); });
  }
  hin(o, auto) {
    const C = this.P.crew, w = C.walker.physics, d = o.tuer;
    if (auto) this.#auto(d ? d.sx : o.x, d ? d.sz : o.z);
    if (d?.kind === 'home') { L_enter(this.L, d); return; }
    if (d) this.L.vor(d); else { w.reset(new T.Vector3(o.x, 0, o.z), o.yaw || 0); C.lastX = o.x; C.lastZ = o.z; }
    this.P.banner(o.haus ? 'F1 PADDOCK' : o.name.toUpperCase(), o.haus ? 'Dein Auto steht in der Garage. Lauf hin und steig ein' : o.los && this.#frei(o) ? (document.body.classList.contains('touch-mode') ? 'Tipp auf den Knopf, dann geht es los' : 'Drück F, dann geht es los') : '', 2.4);
  }
  #auto(x, z) {   // Auto an den Straßenrand neben dem Ziel
    const P = this.P, C = P.city, q = C.nearest(x, z), c = P.crew.car; if (!q?.e) return;
    for (let k = 0; k < 30; k++) for (const sd of [1, -1]) { const s = q.s + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 5; if (s < 8 || s > q.e.len - 8) continue; const a = C.net.at(q.e, s, sd * (q.e.w / 2 - 1.3)); if (Math.hypot(a.x - x, a.z - z) < 4 || !C.isFree(a.x, a.z, 1.3) || (P.crew.fleet || []).some((f) => f !== c && Math.hypot(f.physics.position.x - a.x, f.physics.position.z - a.z) < 6)) continue; P.crew.netPark(c, a.x, a.z, a.yaw + (sd > 0 ? Math.PI : 0)); return; }
  }
  // Beim Betreten der Stadt: im Haus oder dort, wo man zuletzt gestartet ist
  ankommen(id) { const o = this.ziele.find((q) => q.id === id) || this.ziele[0]; if (o) this.hin(o, id && id !== 'home'); }

  update(dt) {
    this.f1?.update(dt, this.P.auge);
    const c = this.P.auge, k = 1 + Math.sin(this.L.time * 3) * 0.07; this.group.visible = !this.L.away;
    for (const o of this.orte) if (o.G) { const d = Math.hypot(o.x - c.x, o.z - c.z); o.G.visible = d < 260; o.ring.scale.set(k, 1, k); const q = Math.min(2.4, Math.max(1, d / 16)); o.schild.scale.set(2.8 * q, 0.7 * q, 1); o.schild.position.y = 3.2 + q * 0.4; o.schild.visible = d > 7; }
  }
  draw(x, H, k) { for (const o of this.orte) { if (!o.los) continue; x.save(); x.translate((o.x + H) * k, (o.z + H) * k); x.rotate(-(Math.PI + this.P.mapYaw)); x.font = '10px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(o.icon, 0, 0); x.restore(); } }
  dispose() { removeEventListener('keydown', this.taste); document.body.classList.remove('handy-auf'); this.f1?.dispose(); this.el.remove(); }
}
const L_enter = (L, d) => L.enter(d);
