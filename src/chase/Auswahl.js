import * as THREE from 'three';
import { COUPS, DIFFS, moneyOf } from './Coup.js?v=20270101230446';
import { RIVALS, BOSSES } from './StreetRace.js?v=20270101230446';
import { writeSave } from '../utils/storage.js?v=20270101230446';
import { kartenBilder } from '../ui/kartenBilder.js?v=20270101230446';
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20270101230446';
import { trackSvg } from '../ui/trackSvg.js?v=20270101230446';
import { FOLLOWER } from '../flags.js?v=20270101230446';
import { formatTime } from '../utils/format.js?v=20270101230446';

// "Was willst du machen?": das Menü über der echten Stadt. Karte antippen -> die Kamera fliegt hin und es geht los.
const E = (tag, o = {}, ...k) => { const e = document.createElement(tag); if (tag === 'button') e.type = 'button'; for (const [n, v] of Object.entries(o)) { if (n === 'css') e.style.cssText = v; else if (n === 'text') e.textContent = v; else if (n === 'tu') e.addEventListener('click', v); else if (n === 'cls') e.className = v; else if (v != null && v !== false) e.setAttribute(n, v === true ? '' : v); } e.append(...k.filter((q) => q != null && q !== false)); return e; };
const KARTEN = [
  ['f1', '🏎️', 'F1-Rennen', 'Strecke aussuchen und losfahren', 'stadion', '#ff2e55', 'f1'],
  ['coup', '💰', 'Überfall', 'Juwelier, Bank oder Casino', 'coup', '#ffd23a', 'bank'],
  ['leben', '🏡', 'Freies Leben', 'Villa, Läden und Leute', 'villa', '#5bffa0', 'home'],
  ['drift', '🌙', 'Midnight Drift', 'Straßenrennen 1 gegen 1', 'street', '#b45bff', 'drift'],
  ['jagd', '🚓', 'Verfolgungsjagd', 'Häng die Polizei ab', 'mission', '#3b8bff', null],
  ['spass', '🏀', 'Aktivitäten', 'Kart, Skaten, Fallschirm und mehr', 'spass', '#ff8a1e', 'kart'],
  ['ski', '🎿', 'Skifahren', 'Rauf auf den Berg', 'ski', '#7fd8ff', 'ski'],
  ['freunde', '👥', 'Freunde', 'Zusammen spielen', 'friends', '#2fd06f', null],
];
const SEITEN = [['garage', '🔧', 'Garage'], ['cars', '🏁', 'Autohaus'], ['shop', '🎁', 'Shop'], ['challenges', '🎯', 'Aufgaben'], ['music', '🎵', 'Musik'], ['profile', '👤', 'Profil'], ['settings', '⚙️', 'Einstellungen']];

export class Auswahl {
  constructor(W) {
    this.W = W; this.P = W.P; this.g = W.g; this.L = W.L; this.offen = false; this.seite = null; this.mitte = new THREE.Vector3(); this.ziel = new THREE.Vector3(); this.w = 0.6; this.ab = new AbortController(); kartenBilder();
    this.kopf = E('div', { cls: 'aw-kopf' }); this.feld = E('div', { cls: 'aw-feld' }); this.fuss = E('div', { cls: 'aw-fuss' }); this.el = E('div', { cls: 'aw hidden' }, this.kopf, this.feld, this.fuss); this.P.el.appendChild(this.el);
    this.el.addEventListener('click', (e) => { e.stopPropagation(); const b = e.target.closest('button'); if (b && !b.disabled) this.g.audio.click(); });
    for (const n of ['pointerdown', 'touchstart', 'wheel']) this.el.addEventListener(n, (e) => e.stopPropagation(), { passive: true });
    addEventListener('keydown', (e) => {
      if (!this.offen || this.g.settingsMenu?.isOpen || e.target?.tagName === 'INPUT') return; if (['Tab', 'Enter', 'Space'].includes(e.code)) { e.stopImmediatePropagation(); return; }
      e.stopImmediatePropagation(); if (e.repeat) return; if (e.code === 'Escape') { e.preventDefault(); if (this.seite) this.oeffne(null); else this.zurueck(); }
      else if (/^Digit[1-8]$/.test(e.code) && !this.seite) this.waehle(KARTEN[+e.code[5] - 1][0]);
    }, { capture: true, signal: this.ab.signal });
  }
  get duo() { return !!this.g.treff?.zuzweit; }
  get nass() { return this.g.save.pursuit ||= { escapes: 0, best: 0, bestTime: 0, level: 1, car: 'gt' }; }

  // ------------------------------------------------------------ Auf und zu
  zeige(seite = null) {
    const P = this.P, L = this.L, C = P.crew; if (this.offen || P.over || P.cine?.locked || L.fading) return false; if (L.ski?.on || !['foot', 'car'].includes(C.mode) || C.entering || L.holdT > 0) { P.banner('ERST AUSSTEIGEN', 'Danach kannst du etwas Neues aussuchen', 2.2); return false; }
    P.karte?.zeige(false); if (this.W.tel.offen) this.W.tel.zeige(false); if (this.g.paused) this.g.togglePause(false); this.g.input.keys.clear(); this.g.input.virtual.clear();
    this.tuer = null; if (L.seat) L.stand(); P.tuer?.ende(); if (L.inside) { this.tuer = L.back; L.raus(); }   // im Haus: solange draußen warten, danach steht man wieder drin
    this.offen = true; const p = P.karte.ort; this.start = { x: p.x, z: p.z }; this.mitte.set(p.x, 0, p.z); this.ziel.copy(this.mitte); this.weit = { low: 520, medium: 800 }[P.city.quality]; this.alt = P.city.umkreis; if (this.weit) P.city.umkreis = this.weit;
    this.el.classList.remove('hidden'); document.body.classList.add('wahl-auf'); this.oeffne(seite); return true;
  }
  #zu() { if (!this.offen) return; this.offen = false; if (this.weit) this.P.city.umkreis = this.alt; this.P.crew.camFirst = true; this.el.classList.add('hidden'); document.body.classList.remove('wahl-auf'); }
  zurueck() { const d = this.tuer; this.#zu(); if (d) this.L.enter(d); }
  // hinfliegen und dann etwas starten
  #hin(id, dann) {
    const o = this.W.ziele.find((q) => q.id === id), d = o?.tuer; this.#zu(); if (!o) { dann?.(); return; }
    this.P.karte.fliegt({ x: d ? d.sx + Math.sin(d.yaw) * 0.6 : o.x, z: d ? d.sz + Math.cos(d.yaw) * 0.6 : o.z, yaw: (d ? d.yaw : o.yaw) || 0, name: o.name, o, dann, von: this.g.camera.position.clone() });
  }
  #los(o) { Object.assign(this.nass, o); writeSave(this.g.save); }

  // Kamera kreist über der Stadt und gleitet zum Ort, auf den man zeigt
  kamera(dt) {
    const c = this.g.camera, k = 1 - Math.exp(-dt * 1.6); this.w += dt * 0.045; this.mitte.lerp(this.ziel, k); const C = this.P.city, hx = this.mitte.x + Math.sin(this.w) * 175, hz = this.mitte.z + Math.cos(this.w) * 175; let dach = 0; for (const [a, b] of [[hx, hz], [hx + 30, hz], [hx - 30, hz], [hx, hz + 30], [hx, hz - 30], [(hx + this.mitte.x) / 2, (hz + this.mitte.z) / 2]]) dach = Math.max(dach, C.roofAt?.(a, b) || 0);
    this.hoch = (this.hoch ?? 125) + (Math.max(125, Math.min(230, dach + 45)) - (this.hoch ?? 125)) * k; const r = 175, h = this.hoch;   // über die Hochhäuser hinweg
    c.position.set(this.mitte.x + Math.sin(this.w) * r, h, this.mitte.z + Math.cos(this.w) * r); c.up.set(0, 1, 0); c.lookAt(this.mitte.x, 14, this.mitte.z); if (Math.abs(c.fov - 52) > 0.1) { c.fov = 52; c.updateProjectionMatrix(); }
  }
  #zeigAuf(id) { const o = id && this.W.ziele.find((q) => q.id === id), t = o?.tuer; if (o) this.ziel.set(t ? t.sx : o.x, 0, t ? t.sz : o.z); else this.ziel.set(this.start.x, 0, this.start.z); }

  // ------------------------------------------------------------ Seiten
  waehle(id) {
    const g = this.g;
    if (id === 'ski') this.#hin('ski');
    else if (id === 'freunde') { if (this.duo) { g.friends.leave(); this.oeffne(null); } else { this.#zu(); g.heimOrt = null; g.menueVonStadt('friends'); } }
    else this.oeffne(id);
  }
  #seite(id) {
    if (id === 'settings') { this.g.openSettings(); return; } if (this.duo) { this.#hinweis('Das geht nur allein'); return; }
    this.#zu(); this.g.menueVonStadt(id);
  }
  #hinweis(t) { this.hint.textContent = t; this.hint.classList.remove('an'); void this.hint.offsetWidth; this.hint.classList.add('an'); }
  oeffne(id) {
    this.seite = id; const K = id && KARTEN.find((q) => q[0] === id), f = { f1: () => this.#f1(), leben: () => this.#leben(), spass: () => this.#spass(), coup: () => this.#coup(), drift: () => this.#drift(), jagd: () => this.#jagd() }[id];
    this.el.classList.toggle('tief', !!id); this.hint = E('span', { cls: 'aw-hint' }); this.#zeigAuf(K?.[6]);
    this.kopf.replaceChildren(id ? E('button', { cls: 'aw-back', 'aria-label': 'Zurück', text: '‹', tu: () => this.oeffne(null) }) : '', E('h2', { text: K ? K[2] : 'Was willst du machen?' }), this.hint, E('button', { cls: 'aw-stadt', 'data-aw': 'stadt', tu: () => this.zurueck() }, E('b', { text: 'Zurück in die Stadt' }), E('kbd', { text: 'Esc' })));
    const pos = this.feld.scrollTop, teile = f ? f() : this.#start(), go = teile.at(-1).classList.contains('aw-go') ? teile.pop() : null; this.feld.replaceChildren(...teile); this.feld.scrollTop = this.letzte === id ? pos : 0; if (this.letzte !== id || !id) { this.feld.classList.remove('rein'); void this.feld.offsetWidth; this.feld.classList.add('rein'); } this.letzte = id;
    this.fuss.replaceChildren(...(id ? (go ? [go] : []) : SEITEN.map(([v, ic, n]) => E('button', { 'data-seite': v, tu: () => this.#seite(v) }, E('i', { text: ic }), E('b', { text: n })))));
  }
  #start() {
    return [E('div', { cls: 'aw-karten' }, ...KARTEN.map(([id, ic, name, sub, bild, col, ort], i) => { const raus = id === 'freunde' && this.duo; return E('button', { cls: `aw-karte k${i}`, 'data-wahl': id, css: `--c:${col};--b:var(--b-${bild},none);--i:${i}`, tu: () => this.waehle(id) }, E('span', {}, E('i', { text: ic }), E('b', { text: raus ? 'Allein weiter' : name }), E('small', { text: raus ? 'Die Runde mit deinem Freund verlassen' : sub }))); }).map((b, i) => { b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.#zeigAuf(KARTEN[i][6]); }); b.addEventListener('focus', () => this.#zeigAuf(KARTEN[i][6])); return b; }))];
  }
  // Auswahlreihe: [[wert, zeichen, name, unterzeile, gesperrt?]]
  #reihe(titel, liste, an, tu, gross = false) { return E('section', { cls: gross ? 'gross' : '' }, E('h3', { text: titel }), E('div', { cls: 'aw-reihe' }, ...liste.map(([v, ic, n, s, zu, bild]) => E('button', { cls: `${v === an ? 'an' : ''}${zu ? ' zu' : ''}`, 'data-wert': String(v), css: bild ? `--b:var(--b-${bild},none)` : '', disabled: !!zu, tu: () => { tu(v); this.oeffne(this.seite); } }, E('i', { text: zu ? '🔒' : ic }), E('span', {}, E('b', { text: n }), E('small', { text: zu || s })))))); }
  #go(text, tu) { return E('button', { cls: 'aw-go', 'data-aw': 'los', tu }, E('b', { text }), E('i', { text: '▶' })); }

  #spass() {
    const p = this.start, A = this.W.aktiv; return [E('section', { cls: 'gross' }, E('h3', { text: 'Such dir etwas aus' }), E('div', { cls: 'aw-reihe orte' }, ...this.W.ziele.filter((o) => o.akt).map((o) => { const b = E('button', { 'data-ort': o.id, tu: () => this.#hin(o.id, () => A.start(o.id)) }, E('i', { text: o.icon }), E('span', {}, E('b', { text: o.name }), E('small', { text: `${Math.round(Math.hypot(o.x - p.x, o.z - p.z))} m` }))); b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.#zeigAuf(o.id); }); return b; })))];
  }
  #leben() {
    const p = this.start; return [E('section', { cls: 'gross' }, E('h3', { text: 'Wohin?' }), E('div', { cls: 'aw-reihe orte' }, ...this.W.ziele.filter((o) => !o.los).map((o) => { const x = o.tuer ? o.tuer.sx : o.x, z = o.tuer ? o.tuer.sz : o.z, b = E('button', { 'data-ort': o.id, tu: () => { if (o.id === 'home') { this.#zu(); this.L.enter(o.tuer); } else this.#hin(o.id); } }, E('i', { text: o.icon }), E('span', {}, E('b', { text: o.name }), E('small', { text: `${Math.round(Math.hypot(x - p.x, z - p.z))} m` }))); b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.#zeigAuf(o.id); }); return b; }), E('button', { 'data-ort': 'karte', tu: () => { this.zurueck(); setTimeout(() => this.P.karte.zeige(true), 60); } }, E('i', { text: '🗺️' }), E('span', {}, E('b', { text: 'Große Karte' }), E('small', { text: 'Selbst ein Ziel aussuchen' })))))];
  }
  #coup() {
    const s = this.nass, max = Math.max(1, s.coup || 1), n = Math.min(max, s.playCoup || max), d = Math.max(0, Math.min(3, s.diff ?? 1)); this.#zeigAuf(COUPS[n - 1].id);
    return [this.#reihe('Ziel', COUPS.map((c, i) => [i + 1, c.icon, c.name, `${moneyOf(i, d)} Coins je Tasche`, i + 1 > max && 'Schaffe zuerst den Überfall davor']), n, (v) => this.#los({ playCoup: v }), true),
      this.#reihe('Wie schwer?', DIFFS.map((q, i) => [i, q.icon, q.name, q.plane ? 'Flucht im Flugzeug' : 'Flucht im Hubschrauber']), d, (v) => this.#los({ diff: v })),
      this.#go('Hinfliegen und starten', () => { const id = COUPS[n - 1].id; if (this.duo) { this.zurueck(); this.g.treff.vorschlagen({ art: 'coup', n }); return; } this.#hin(id, () => { this.#los({ map: 'big', mode: 'coup', playCoup: n, diff: d }); this.g.heimOrt = id; this.g.startPursuit(true, null); }); })];
  }
  // F1: Strecke, Rennart, Runden, Gegner und Wetter. Das Stadion liegt in der Stadt, alle anderen Strecken werden geladen.
  #f1() {
    const g = this.g, duo = this.duo, s = g.save.f1 ||= {}, rs = g.settings.data.race, best = g.save.bestLaps || {}, mitStadion = !duo && !!this.P.city.stadion, set = (o) => { Object.assign(s, o); writeSave(g.save); };
    const ids = Object.keys(TRACK_LAYOUTS).filter((id) => (FOLLOWER || id !== 'followerCity') && (!duo || !TRACK_LAYOUTS[id].custom)), track = s.track === 'stadion' && mitStadion ? 'stadion' : ids.includes(s.track) ? s.track : 'neonRing';
    const art = !duo && ['timetrial', 'knockout'].includes(s.art) ? s.art : 'race', wetter = ['clear', 'rain'].includes(s.wetter) ? s.wetter : 'auto', T = TRACK_LAYOUTS[track], LAND = { park: 'Park', coast: 'Küste', desert: 'Wüste', mountain: 'Berge', city: 'Stadt', harbor: 'Hafen', polar: 'Winter', follower: 'Follower City' };
    const karte = (id, bild, name, sub) => E('button', { cls: id === track ? 'an' : '', 'data-wert': id, tu: () => { set({ track: id }); this.oeffne('f1'); } }, bild, E('span', {}, E('b', { text: name }), E('small', { text: sub })));
    const karten = ids.map((id) => { const b = E('i', { cls: 'aw-str' }), L = TRACK_LAYOUTS[id]; b.innerHTML = trackSvg(id); return karte(id, b, L.name, best[id] ? `Beste ${formatTime(best[id])}` : L.custom ? 'Eigene' : LAND[L.theme?.scenery] || 'Strecke'); });
    if (mitStadion) karten.unshift(karte('stadion', E('i', { text: '🏟️' }), 'Stadion', 'Direkt in der Stadt'));
    const teile = [E('section', { cls: 'gross' }, E('h3', { text: 'Strecke' }), E('div', { cls: 'aw-reihe strecken' }, ...karten))];
    if (track === 'stadion') return [...teile, this.#go('Hinfliegen und starten', () => this.#hin('f1', () => this.W.arena?.start()))];
    if (!duo) teile.push(this.#reihe('Was?', [['race', '🏁', 'Rennen', 'Gegen andere Autos'], ['timetrial', '⏱️', 'Zeitfahren', 'Gegen deine Bestzeit'], ['knockout', '💥', 'Knockout', 'Der Letzte fliegt raus']], art, (v) => set({ art: v })));
    if (art === 'race') teile.push(this.#reihe('Runden', [1, 3, 5, 10].map((n) => [n, '🔁', String(n), n > 3 ? 'Mehr Coins' : n === 1 ? 'Ganz kurz' : 'Normal']), duo ? s.runden || 3 : rs.laps, (v) => { set({ runden: v }); g.settings.set('race.laps', v); }));
    if (!duo && art !== 'timetrial') teile.push(this.#reihe('Gegner', [['easy', '🙂', 'Leicht', 'Zum Üben'], ['normal', '😎', 'Normal', 'Fair'], ['hard', '🔥', 'Schwer', 'Richtig schnell'], ['pro', '👑', 'Profi', 'Nur für Könner']], rs.difficulty, (v) => g.settings.set('race.difficulty', v)));
    if (!duo) teile.push(this.#reihe('Wetter', [['auto', '🌍', 'Wie die Strecke', 'Passt immer'], ['clear', '☀️', 'Sonne', 'Trocken'], ['rain', '🌧️', 'Regen', 'Rutschig, mit Regenreifen']], wetter, (v) => set({ wetter: v })));
    teile.push(this.#go(duo ? 'Freund fragen' : 'Rennen starten', () => {
      if (duo) { const r = [1, 3, 5, 10].includes(s.runden) ? s.runden : 3; this.zurueck(); g.treff.vorschlagen({ art: 'race', track, r }); return; }
      const th = T.theme || {}, w = wetter === 'auto' ? th.weather : wetter; this.#zu(); g.heimat = true; g.heimOrt = 'f1';
      g.startFromMenu(art, { track, time: th.time, weather: w, tyre: w === 'rain' ? 'inter' : 'medium', championship: false });
    }));
    return teile;
  }
  #drift() {
    const s = this.nass, q = s.street || {}, type = q.type === 'drift' ? 'drift' : 'race', place = ['berg', 'hafen'].includes(q.place) ? q.place : 'neon', diff = Math.max(0, Math.min(4, q.diff ?? 0)), set = (o) => this.#los({ street: { ...(this.nass.street || {}), type, place, diff, ...o } }), nb = q.boss || 0, B = BOSSES[Math.min(4, nb)];
    return [this.#reihe('Strecke', [['neon', '🌃', 'Neon-Viertel', 'Jedes Mal neu', '', 'neon'], ['berg', '⛰️', 'Bergstraße', 'Enge Kurven', '', 'berg'], ['hafen', '🚢', 'Hafen', 'Zwischen Kränen', '', 'hafen']], place, (v) => set({ place: v }), true),
      this.#reihe('Rennen', [['race', '🏁', 'Rennen', 'Erster im Ziel'], ['drift', '💨', 'Drift-Duell', 'Mehr Punkte']], type, (v) => set({ type: v })),
      this.#reihe('Gegner', [...RIVALS.map((r, i) => [i, r.icon, r.name, `${r.coins} Coins`]), [4, '👑', B.name, nb > 4 ? 'Alle geschlagen!' : `Boss ${nb + 1}/5`]], diff, (v) => set({ diff: v })),
      this.#go('Hinfliegen und starten', () => { if (this.duo) { this.zurueck(); this.g.treff.vorschlagen({ art: 'street' }); return; } this.#hin('drift', () => { set({}); this.#los({ map: 'neon', mode: 'street', car: 'gt' }); this.g.heimOrt = 'drift'; this.g.startPursuit(true, null); }); })];
  }
  #jagd() {
    const s = this.nass, map = s.jagdKarte === 'neon' ? 'neon' : 'big', mode = s.mode === 'mission' ? 'mission' : 'free', car = s.car === 'f1' ? 'f1' : 'gt', max = Math.max(1, s.level || 1), l = Math.min(max, s.playLevel || max);
    return [this.#reihe('Wo?', [['big', '🌴', 'Apex City', 'Große Stadt am Meer', '', 'big'], ['neon', '🌃', 'Neon-Viertel', 'Enge Gassen bei Nacht', '', 'neon']], map, (v) => this.#los({ jagdKarte: v, map: v, mode }), true),
      this.#reihe('Was?', [['free', '🚓', 'Freie Flucht', 'Fahr, wohin du willst'], ['mission', '🏁', 'Mission', `Level ${l}`]], mode, (v) => this.#los({ mode: v, map })), this.#reihe('Auto', [['gt', '🚗', 'Neon GT', 'Mit Nitro'], ['f1', '🏎️', 'F1-Auto', 'Sehr schnell']], car, (v) => this.#los({ car: v, map, mode })),
      this.#go('Losfahren', () => { if (this.duo) { this.#hinweis('Das geht nur allein'); return; } this.#los({ map, mode, car, playLevel: l }); this.#zu(); this.g.heimOrt = null; this.g.startPursuit(true, null); })];
  }
  dispose() { this.offen = false; this.ab.abort(); document.body.classList.remove('wahl-auf'); this.el.remove(); }
}
