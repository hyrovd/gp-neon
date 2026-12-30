import * as THREE from 'three';
import { EMOTES } from '../online/Friends.js?v=20261230153752';
import { MUSIC_TRACKS } from '../audio/MusicTracks.js?v=20261230153752';
import { writeSave } from '../utils/storage.js?v=20261230153752';
import { fotoListe, fotoHolen, fotoWeg, fotoSichern, fotoKlein } from '../utils/fotos.js?v=20261230153752';

// Smartphone im Freien Leben (Taste T): Startbildschirm mit Apps. W = Welt (kennt die Orte und das Springen).
const SVG = '<svg viewBox="0 0 24 24"><rect x="6.5" y="2.5" width="11" height="19" rx="2.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10.4 18.6h3.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const APPS = [['karte', '🗺️', 'Karte', '#1fa463,#0b6e4f'], ['kamera', '📷', 'Kamera', '#5b6478,#252b3a'], ['fotos', '🖼️', 'Fotos', '#ff9d2e,#e0358b'], ['freunde', '👥', 'Freunde', '#2fd06f,#0f8f5a'], ['bank', '💰', 'Bank', '#ffc93a,#e08a00'], ['musik', '🎵', 'Musik', '#ff4f7b,#b01fd0'], ['spass', '🏀', 'Aktivitäten', '#ff9d2e,#e0451f'], ['auftrag', '📋', 'Aufträge', '#19c3ff,#1553c8'], ['stil', '🎨', 'Gestalten', '#8f6bff,#3d35d8'], ['menue', '🏁', 'Menü', '#ff5a3c,#c4122f']];
const HUELLEN = ['#1a1d26', '#e9ecf2', '#ff2e55', '#ff8a1e', '#ffd23a', '#1fbf74', '#0b84ff', '#9a4dff'];
const BILDER = ['linear-gradient(160deg,#1b2a78,#7a2fb8 55%,#ff5f8f)', 'linear-gradient(170deg,#ff9a4a,#ff4f7b 45%,#3a1c71)', 'linear-gradient(170deg,#063b5c,#0fa3b1 60%,#b5e2c4)', 'linear-gradient(160deg,#0b0f1e,#26324f)', 'linear-gradient(170deg,#0a3d2a,#2f9e5b 60%,#d6e86b)', 'radial-gradient(circle at 30% 20%,#3a7bff,#0b1026 65%)'];
const FILTER = [['Normal', 'none'], ['Kräftig', 'saturate(1.45) contrast(1.08)'], ['Warm', 'sepia(.35) saturate(1.35) brightness(1.04)'], ['Schwarz-Weiß', 'grayscale(1) contrast(1.2)']];
const E = (tag, o = {}, ...k) => { const e = document.createElement(tag); if (tag === 'button') e.type = 'button'; for (const [n, v] of Object.entries(o)) { if (n === 'css') e.style.cssText = v; else if (n === 'text') e.textContent = v; else if (n === 'tu') e.addEventListener('click', v); else if (n === 'cls') e.className = v; else if (v != null && v !== false) e.setAttribute(n, v === true ? '' : v); } e.append(...k.filter((q) => q != null && q !== false)); return e; };
const zahl = (n) => Math.round(n).toLocaleString('de-DE');

export class Smartphone {
  constructor(W) {
    this.W = W; this.P = W.P; this.g = W.g; this.L = W.L; this.offen = false; this.app = null; this.urls = []; this.kam = null; const s = this.stil = this.g.save.handy ||= { farbe: 0, bild: 0 }; void s;
    this.el = E('div', { cls: 'handy' }); this.knopf = E('button', { cls: 'hy-auf', 'aria-label': 'Handy' }); this.knopf.innerHTML = `${SVG}<kbd>T</kbd>`; this.knopf.onclick = (e) => { e.stopPropagation(); this.knopf.blur(); this.zeige(!this.offen); };
    this.uhr = E('span'); this.akku = E('span', { cls: 'hy-akku' }); this.innen = E('div', { cls: 'hy-innen' });
    this.tel = E('div', { cls: 'hy-tel hidden' }, E('div', { cls: 'hy-glas' }, E('div', { cls: 'hy-kopf' }, this.uhr, E('i', { cls: 'hy-insel' }), this.akku, E('button', { 'data-zu': '', 'aria-label': 'Schließen', text: '✕', tu: () => this.zeige(false) })), this.innen, E('button', { cls: 'hy-strich', 'aria-label': 'Startbildschirm', tu: () => this.oeffne(null) }, E('i'))));
    this.sucher = E('div', { cls: 'hy-kam hidden' }); this.el.append(this.knopf, this.tel, this.sucher); this.P.el.appendChild(this.el);
    this.tel.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; b.blur(); this.g.audio.click(); });
    for (const n of ['pointerdown', 'touchstart']) for (const q of [this.knopf, this.tel]) q.addEventListener(n, (e) => e.stopPropagation(), { passive: true });
    this.taste = (e) => {
      if (e.target?.tagName === 'INPUT' || e.repeat || this.g.inMenu) return;
      if (this.kam && ['Escape', 'KeyT', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'Enter' || e.code === 'Space') this.#knips(); else this.kamera(false); return; }
      if (this.offen && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (this.app) this.oeffne(null); else this.zeige(false); return; }
      if (e.code === 'KeyT' && !this.g.paused) this.zeige(!this.offen);
    }; addEventListener('keydown', this.taste, { capture: true });
    this.#sucherBau(); this.#aussehen();
  }

  // ------------------------------------------------------------ Auf, zu, Apps wechseln
  zeige(an) {
    if (an && (this.P.wahl?.offen || this.L.fading || this.P.cine?.locked || this.P.karte?.offen || this.kam)) return; this.offen = an; this.tel.classList.toggle('hidden', !an); document.body.classList.toggle('handy-auf', an); this.#hand(); if (!an) { this.#leer(); return; }
    const d = new Date(); this.uhr.textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; this.akku.textContent = `${Math.max(12, 100 - Math.floor((this.P.time || 0) / 60))} %`; this.oeffne(null);
  }
  #leer() { for (const u of this.urls) URL.revokeObjectURL(u); this.urls = []; }
  #url(b) { const u = URL.createObjectURL(b); this.urls.push(u); return u; }
  oeffne(id) {
    if (id === 'karte') { this.zeige(false); this.P.karte.zeige(true); return; }
    if (id === 'kamera') { this.kamera(true); return; }
    if (id === 'menue') { this.zeige(false); this.P.wahl.zeige(); return; }
    this.app = id; this.#leer(); this.tel.classList.toggle('in-app', !!id); const f = { fotos: () => this.#fotos(), freunde: () => this.#freunde(), bank: () => this.#bank(), musik: () => this.#musik(), stil: () => this.#stil(), auftrag: () => this.#auftrag(), spass: () => [this.#titel('Aktivitäten'), E('div', { cls: 'hy-orte' }, ...this.W.ziele.filter((o) => o.akt).map((o) => this.#ortKnopf(o, this.P.karte.ort)))] }[id] || (() => this.#start());
    this.innen.replaceChildren(...f()); this.innen.scrollTop = 0; this.innen.classList.remove('rein'); void this.innen.offsetWidth; this.innen.classList.add('rein');
  }
  #titel(t) { return E('div', { cls: 'hy-titel' }, E('button', { 'aria-label': 'Zurück', text: '‹', tu: () => this.oeffne(null) }), E('h3', { text: t })); }

  // Startbildschirm: Geld, Orte zum direkten Hinspringen, Apps
  #start() {
    const p = this.P.karte.ort, t = this.g.treff, F = this.g.friendList, on = t?.zuzweit ? 1 : F?.onlineCount || 0, L = [];
    L.push(E('div', { cls: 'hy-gross' }, E('b', { text: this.uhr.textContent }), E('span', { cls: 'hy-geld' }, E('i'), zahl(this.g.save.coins || 0))));
    L.push(E('div', { cls: 'hy-orte' }, ...this.W.ziele.filter((o) => !o.akt).map((o) => this.#ortKnopf(o, p))));
    L.push(E('div', { cls: 'hy-apps' }, ...APPS.map(([id, ic, name, f]) => E('button', { 'data-app': id, 'data-menue': id === 'menue', tu: () => this.oeffne(id) }, E('i', { text: ic, css: `background:linear-gradient(160deg,${f})` }), E('b', { text: name }), id === 'freunde' && on > 0 && E('u', { text: String(on) }))),
      this.g.daily?.available && E('button', { 'data-bonus': '', tu: () => { this.zeige(false); this.g.daily.show(); } }, E('i', { text: '🎁', css: 'background:linear-gradient(160deg,#ffd23a,#ff5a3c)' }), E('b', { text: 'Tagesbonus' }), E('u', { text: '1' })))); return L;
  }
  #freunde() {
    const t = this.g.treff, F = this.g.friendList, L = [this.#titel('Freunde')]; if (!t || !F) return L;
    if (t.zuzweit) { L.push(E('div', { cls: 'hy-fr an' }, E('b', { text: t.name() }), E('button', { 'data-hin': '', text: 'Hinspringen', tu: () => this.W.zumFreund() })), E('div', { cls: 'hy-emo' }, ...EMOTES.map((e) => E('button', { 'data-emo': e, text: e, tu: () => { this.g.friends.emote(e); this.zeige(false); } })))); return L; }
    const da = F.friends.map((f) => ({ f, on: F.isOnline(f.code) })).sort((a, b) => b.on - a.on); let n = 0;
    for (const { f, on } of da.slice(0, 12)) L.push(E('div', { cls: `hy-fr${on ? ' an' : ''}` }, E('b', { text: String(f.name || 'Freund').slice(0, 16) }), on ? E('button', { 'data-laden': String(++n), text: 'Einladen', tu: (e) => this.#einladen(e.currentTarget, f.code) }) : E('small', { text: 'Offline' })));
    if (!da.length) L.push(E('p', { cls: 'hy-text', text: 'Noch keine Freunde. Füge sie im Menü unter Freunde mit ihrem Code hinzu.' })); return L;
  }
  async #einladen(b, code) { if (b.disabled) return; b.disabled = true; b.textContent = '…'; let t; try { t = await this.g.treff.einladen(code); } catch { t = 'Das hat nicht geklappt, versuch es nochmal'; } b.textContent = t; }
  #bank() {
    const k = this.g.save.konto || [], heute = new Date().toDateString(), rein = k.filter((q) => q.a > 0 && new Date(q.t).toDateString() === heute).reduce((s, q) => s + q.a, 0), raus = k.filter((q) => q.a < 0 && new Date(q.t).toDateString() === heute).reduce((s, q) => s - q.a, 0);
    return [this.#titel('Bank'), E('div', { cls: 'hy-karte' }, E('small', { text: 'Dein Geld' }), E('b', { text: `${zahl(this.g.save.coins || 0)} Coins` }), E('span', {}, E('em', { text: `▲ ${zahl(rein)}` }), E('em', { cls: 'raus', text: `▼ ${zahl(raus)}` }), E('small', { text: 'heute' }))),
      ...(k.length ? k.map((q) => { const d = new Date(q.t); return E('div', { cls: 'hy-zeile' }, E('span', {}, E('b', { text: q.r }), E('small', { text: `${d.getDate()}.${d.getMonth() + 1}. · ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` })), E('em', { cls: q.a < 0 ? 'raus' : '', text: `${q.a > 0 ? '+' : '−'}${zahl(Math.abs(q.a))}` })); }) : [E('p', { cls: 'hy-text', text: 'Hier siehst du ab jetzt, wofür du Geld bekommst und ausgibst.' })])];
  }
  #musik() {
    const g = this.g, m = g.save.music, neu = () => this.oeffne('musik'), an = g.music.wanted;
    return [this.#titel('Musik'), ...MUSIC_TRACKS.filter((t) => !t.street).map((t) => {
      const da = m.owned.includes(t.id), sp = an === t.id, geht = g.save.coins >= t.price;
      const b = E('button', { cls: 'hy-lied' + (sp ? ' an' : '') + (da ? '' : ' zu'), 'data-lied': t.id, tu: () => { if (da) { g.audio.unlock(); g.music.level = 1; if (sp) g.music.stop(); else g.music.play(t.id); neu(); } else if (geht && this.kauf === t.id) { this.kauf = null; g.wallet.add(-t.price, `Song: ${t.name}`); m.owned.push(t.id); writeSave(g.save); g.music.level = 1; g.music.play(t.id); neu(); } else if (geht) { this.kauf = t.id; preis.textContent = 'Kaufen?'; } } }, E('i', { css: `background:${t.color}`, text: sp ? '❚❚' : '▶' }), E('span', {}, E('b', { text: t.name }), E('small', { text: t.genre }))); const preis = E('em', { text: da ? '' : `${zahl(t.price)}` }); b.append(preis); return b;
    })];
  }
  #ortKnopf(o, p) { const x = o.tuer ? o.tuer.sx : o.x, z = o.tuer ? o.tuer.sz : o.z; return E('button', { 'data-ort': o.id, cls: this.W.frei(o) ? '' : 'zu', tu: () => this.W.spring(o.id) }, E('i', { text: o.icon }), E('b', { text: o.name }), E('small', { text: `${Math.round(Math.hypot(x - p.x, z - p.z))} m` })); }
  #auftrag() {
    const A = this.W.aktiv; if (!A) return [this.#titel('Aufträge')]; const L = A.auftraege.liste, H = A.helme;
    return [this.#titel('Aufträge'), E('p', { cls: 'hy-text', text: 'Jeden Tag gibt es drei neue Aufträge.' }), ...L.map((q) => E('div', { cls: 'hy-zeile' }, E('span', {}, E('b', { text: `${q.icon} ${q.text}` }), E('small', { text: q.ok ? 'Geschafft!' : `${q.n} von ${q.ziel}` })), E('em', { text: q.ok ? '✓' : '+15' }))), E('div', { cls: 'hy-zeile' }, E('span', {}, E('b', { text: '🪖 Goldene Helme' }), E('small', { text: `${H.da.size} von ${H.L.length} gefunden` }))), E('h4', { text: 'Deine Rekorde' }), ...this.W.orte.filter((o) => o.akt && A.rekorde[o.id] != null).map((o) => E('div', { cls: 'hy-zeile' }, E('span', {}, E('b', { text: `${o.icon} ${o.name}` })), E('em', { text: ['jet', 'rennen', 'kart', 'zip'].includes(o.id) ? `${String(A.rekorde[o.id]).replace('.', ',')} s` : String(A.rekorde[o.id]) })))];
  }
  #stil() {
    const s = this.stil, neu = () => { writeSave(this.g.save); this.#aussehen(); this.oeffne('stil'); }, wahl = E('input', { type: 'file', accept: 'image/*', css: 'display:none' });
    wahl.onchange = async () => { const f = wahl.files[0]; if (!f) return; try { await fotoSichern(await fotoKlein(f), 'hg'); s.bild = 'foto'; neu(); } catch { this.P.banner('DAS HAT NICHT GEKLAPPT', 'Nimm ein anderes Bild', 2); } };
    return [this.#titel('Gestalten'), E('h4', { text: 'Hülle' }), E('div', { cls: 'hy-farben' }, ...HUELLEN.map((c, i) => E('button', { 'aria-label': `Hülle ${i + 1}`, 'data-farbe': String(i), cls: s.farbe === i ? 'an' : '', css: `background:${c}`, tu: () => { s.farbe = i; neu(); } }))),
      E('h4', { text: 'Hintergrund' }), E('div', { cls: 'hy-bilder' }, ...BILDER.map((b, i) => E('button', { 'aria-label': `Hintergrund ${i + 1}`, 'data-bild': String(i), cls: s.bild === i ? 'an' : '', css: `background:${b}`, tu: () => { s.bild = i; neu(); } })), E('button', { cls: s.bild === 'foto' ? 'an' : '', tu: () => wahl.click() }, '📁', E('small', { text: 'Eigenes Foto' })), wahl), E('p', { cls: 'hy-text', text: 'Deine Fotos bleiben nur auf diesem Gerät.' })];
  }
  async #aussehen() {
    const s = this.stil; this.tel.style.setProperty('--huelle', HUELLEN[s.farbe] || HUELLEN[0]); if (this.gelb) this.gelb.color.set(HUELLEN[s.farbe] || HUELLEN[0]); let b = BILDER[s.bild] || BILDER[0];
    if (s.bild === 'foto') try { const f = await fotoHolen('hg'); if (f && !this.weg) { if (this.hgUrl) URL.revokeObjectURL(this.hgUrl); this.hgUrl = URL.createObjectURL(f.blob); b = `url("${this.hgUrl}") center/cover`; } } catch { /* ohne Speicher: Standardbild */ }
    this.tel.querySelector('.hy-glas').style.background = b;
  }

  // ------------------------------------------------------------ Fotos
  #fotos() {
    const g = E('div', { cls: 'hy-gal' }), L = [this.#titel('Fotos'), g];
    fotoListe().then((l) => { if (this.app !== 'fotos') return; if (!l.length) g.replaceWith(E('p', { cls: 'hy-text', text: 'Noch keine Fotos. Mach eins mit der Kamera!' })); else g.append(...l.map((f) => { const u = this.#url(f.blob); return E('button', { 'data-foto': f.id, tu: () => this.#foto(f, u) }, E('img', { src: u, alt: '' })); })); }).catch(() => g.replaceWith(E('p', { cls: 'hy-text', text: 'Dein Browser erlaubt hier keine Fotos.' }))); return L;
  }
  #foto(f, u) {
    let sicher = false; const zur = () => this.oeffne('fotos');
    this.innen.replaceChildren(E('div', { cls: 'hy-titel' }, E('button', { 'aria-label': 'Zurück', text: '‹', tu: zur }), E('h3', { text: 'Foto' })), E('img', { cls: 'hy-foto', src: u, alt: '' }), E('div', { cls: 'hy-knoepfe' },
      E('button', { text: 'Als Hintergrund', tu: async () => { await fotoSichern(f.blob, 'hg'); this.stil.bild = 'foto'; writeSave(this.g.save); await this.#aussehen(); this.oeffne(null); } }), E('a', { href: u, download: 'apex-rush-foto.jpg', text: 'Speichern' }), E('button', { cls: 'raus', text: 'Löschen', tu: async (e) => { if (!sicher) { sicher = true; e.currentTarget.textContent = 'Wirklich?'; return; } await fotoWeg(f.id); zur(); } })));
  }

  // ------------------------------------------------------------ Kamera
  #sucherBau() {
    const s = this.sucher; let id = null, x = 0, y = 0;
    s.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target.closest('button')) return; id = e.pointerId; x = e.clientX; y = e.clientY; s.setPointerCapture?.(id); });
    s.addEventListener('pointermove', (e) => { if (e.pointerId !== id || !this.kam) return; const k = this.kam; k.yaw -= (e.clientX - x) * 0.005; k.pitch = Math.max(-0.6, Math.min(0.9, k.pitch + (e.clientY - y) * 0.004)); x = e.clientX; y = e.clientY; });
    for (const n of ['pointerup', 'pointercancel']) s.addEventListener(n, () => { id = null; }); s.addEventListener('wheel', (e) => { e.preventDefault(); this.#zoom(Math.exp(-e.deltaY * 0.001)); }, { passive: false });
    this.filterKnopf = E('button', { tu: () => { const k = this.kam; k.filter = (k.filter + 1) % FILTER.length; this.#filter(); } });
    s.append(E('div', { cls: 'hy-gitter' }), E('div', { cls: 'hy-blitz' }), E('div', { cls: 'hy-kamrand' }, E('button', { 'data-kam': 'zu', 'aria-label': 'Schließen', text: '✕', tu: () => this.kamera(false) }), E('button', { 'data-kam': 'selfie', text: '🔄', 'aria-label': 'Selfie', tu: () => this.#dreh() }), E('button', { cls: 'hy-knips', 'data-kam': 'knips', 'aria-label': 'Foto machen', tu: () => this.#knips() }), this.filterKnopf, E('button', { text: '+', 'aria-label': 'Größer', tu: () => this.#zoom(1.25) }), E('button', { text: '−', 'aria-label': 'Kleiner', tu: () => this.#zoom(0.8) })));
  }
  #zoom(f) { if (this.kam) this.kam.zoom = Math.max(1, Math.min(4, this.kam.zoom * f)); }
  #filter() { const f = FILTER[this.kam?.filter || 0]; this.filterKnopf.textContent = f[0]; this.g.renderer.domElement.style.filter = this.kam ? f[1] : ''; }
  #dreh() { const k = this.kam; k.selfie = !k.selfie; k.pitch = k.selfie ? 0.05 : 0; k.yaw = this.P.crew.walker.physics.yaw; k.zoom = 1; this.#hand(); }
  kamera(an) {
    const P = this.P, C = P.crew; if (an === !!this.kam) return;
    if (an) { if (C.mode !== 'foot' || C.busy || C.entering || this.L.seat || this.L.ski?.on || P.tuer?.aktiv) { this.zeige(false); P.banner('GERADE NICHT', 'Stell dich zuerst irgendwo hin', 1.8); return; } this.zeige(false); this.kam = { selfie: true, yaw: C.walker.physics.yaw, pitch: 0.05, zoom: 1, filter: 0 }; C.busy = true; }
    else { this.kam = null; C.busy = false; C.busyPose = null; C.walker.fig.root.visible = true; C.camFirst = true; }
    this.sucher.classList.toggle('hidden', !an); document.body.classList.toggle('handy-kamera', an); this.#filter(); this.#hand();
  }
  // nach der normalen Kamera: Bild aus dem Handy
  blick(cam) {
    const k = this.kam; if (!k) return; const P = this.P, C = P.crew, w = C.walker, p = w.physics.position; if (C.mode !== 'foot' || P.over || P.cine.locked) { this.kamera(false); return; }
    const S = Math.sin(k.yaw), K = Math.cos(k.yaw), cp = Math.cos(k.pitch); let fov;
    if (k.selfie) { w.physics.yaw = k.yaw; C.busyPose = 'selfie'; w.fig.root.visible = true; const r = 1.12; cam.position.set(p.x + S * r * cp - K * 0.2, p.y + 1.66 + Math.sin(k.pitch) * r, p.z + K * r * cp + S * 0.2); cam.lookAt(p.x - K * 0.06, p.y + 1.55, p.z + S * 0.06); fov = 64 / k.zoom ** 0.7; }
    else { C.busyPose = 'handy'; w.fig.root.visible = false; w.physics.yaw = k.yaw; cam.position.set(p.x + S * 0.25, p.y + 1.62, p.z + K * 0.25); cam.lookAt(p.x + S * (0.25 + cp), p.y + 1.62 - Math.sin(k.pitch), p.z + K * (0.25 + cp)); fov = 62 / k.zoom; }
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  #knips() {
    if (!this.kam || this.g.nachBild) return; const f = FILTER[this.kam.filter][1];
    this.g.nachBild = () => { const q = this.g.renderer.domElement, k = Math.min(1, 1280 / q.width), c = document.createElement('canvas'); c.width = Math.round(q.width * k); c.height = Math.round(q.height * k); const x = c.getContext('2d'); if (f !== 'none') x.filter = f; x.drawImage(q, 0, 0, c.width, c.height); c.toBlob((b) => { if (b) fotoSichern(b).then(() => { if (this.weg) return; if (this.offen && this.app === 'fotos') this.oeffne('fotos'); else this.P.banner('FOTO GESPEICHERT', 'Du findest es in der Fotos-App', 1.4); }).catch(() => this.P.banner('KEIN SPEICHER', 'Dein Browser erlaubt hier keine Fotos', 2)); }, 'image/jpeg', 0.88); };
    this.g.audio.knips?.(); const b = this.sucher.querySelector('.hy-blitz'); b.classList.remove('an'); void b.offsetWidth; b.classList.add('an');
  }

  // ------------------------------------------------------------ Handy in der Hand der Figur
  #hand() {
    const C = this.P.crew, F = C.walker.fig, h = F.joints?.armR?.hand; if (!h) return;
    if (!this.ding) { const G = this.ding = new THREE.Group(); this.gelb = new THREE.MeshStandardMaterial({ color: HUELLEN[this.stil.farbe] || HUELLEN[0], roughness: 0.4 }); G.add(new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.16, 0.011), this.gelb)); const s = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.15), new THREE.MeshBasicMaterial({ color: '#8fc4ff', toneMapped: false })); s.position.z = 0.0062; G.add(s); G.position.set(0, -0.09, 0.03); G.rotation.set(-0.5, Math.PI, 0); h.add(G); }
    this.ding.visible = this.offen || !!this.kam && !this.kam.selfie; C.handyPose = this.offen;
  }
  dispose() {
    this.weg = true; if (this.kam) this.kamera(false); this.offen = false; this.#leer(); if (this.hgUrl) URL.revokeObjectURL(this.hgUrl); removeEventListener('keydown', this.taste, { capture: true }); document.body.classList.remove('handy-auf', 'handy-kamera'); this.P.crew.handyPose = false; this.ding?.removeFromParent(); this.el.remove();
  }
}
