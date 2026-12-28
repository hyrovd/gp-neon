import * as THREE from 'three';
import { TEAMS } from '../config.js?v=20261228220001';
import { Topf, box, cyl, ring, kugel } from './Topf.js?v=20261228220001';
import { belebt, fest, neuUhr, HAUT, HAAR } from './Leute.js?v=20261228220001';
import { stoff, teile } from './F1Foto.js?v=20261228220001';

// Boxenanlage an der Start-Ziel-Geraden: elf offene Garagen mit Autos und Technik, Lounge mit Balkon, Dachterrasse, Rennleitung-Turm,
// Boxengasse mit Kommandoständen und dahinter das Fahrerlager mit Teamhäusern und Lastern.
// Eigenes Maßsystem: x = Fahrtrichtung, z = zur Strecke hin, Nullpunkt = Garagentore bei Streckenmeter 150.
const PI = Math.PI, BREIT = 12, N_T = 11, X0 = -66;
function zufall(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hell = (c) => { const k = new THREE.Color(c); return k.r * 0.3 + k.g * 0.59 + k.b * 0.11 > 0.32; };

// passt die Anlage an diese Strecke? (gerade und eben, genug Platz hinter der Leitplanke)
export function boxenPlatz(track) {
  if ((track.layout.wallDistance || 0) < 15) return false;
  for (let s = 86; s <= 232; s += 4) { const a = track.at(Math.round(s / track.ds)); if (Math.abs(a.curvature) > 1 / 600 || a.h > 0.4 || Math.abs(a.wallMinus - track.at(Math.round(150 / track.ds)).wallMinus) > 0.6) return false; }
  return true;
}

function bild(w, h, f, wieder = false) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (wieder) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
// Schilder über den Garagen: eine Zeile je Team, dazu zwei Zeilen für die Laufschrift
function schilder(T) {
  return bild(1024, 1024, (x) => {
    x.textBaseline = 'middle'; T.forEach((t, i) => {
      const y = i * 78, c = t.colors; x.fillStyle = c.primary; x.fillRect(0, y, 1024, 78); x.fillStyle = c.secondary; x.beginPath(); x.moveTo(690, y + 78); x.lineTo(740, y); x.lineTo(1024, y); x.lineTo(1024, y + 78); x.fill(); x.fillStyle = c.accent; x.beginPath(); x.moveTo(664, y + 78); x.lineTo(714, y); x.lineTo(740, y); x.lineTo(690, y + 78); x.fill();
      x.font = 'italic 900 58px "Arial Black", Arial, sans-serif'; x.fillStyle = hell(c.primary) ? '#101318' : '#ffffff'; x.textAlign = 'left'; x.fillText('BOX ' + (i + 1), 36, y + 42); x.textAlign = 'right'; x.fillStyle = hell(c.secondary) ? '#101318' : '#ffffff'; x.fillText('#' + t.number, 985, y + 42);
      x.textAlign = 'left'; x.font = '700 24px Arial, sans-serif'; x.fillStyle = hell(c.primary) ? 'rgba(16,19,24,.75)' : 'rgba(255,255,255,.8)'; x.fillText('GARAGE', 330, y + 30); x.fillText('RACE CREW', 330, y + 54);
    });
    x.fillStyle = '#0a0d16'; x.fillRect(0, 866, 1024, 158); x.fillStyle = '#ff2e88'; x.fillRect(0, 866, 1024, 6); x.fillRect(0, 1018, 1024, 6); x.font = 'italic 900 84px "Arial Black", Arial, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#ffffff'; x.fillText('APEX RUSH GP', 512, 948);
  });
}
// Bildschirme: Zeitenliste, Kurven, Streckenplan, Reifen
function monitore(track) {
  return bild(1024, 256, (x) => {
    x.fillStyle = '#05080f'; x.fillRect(0, 0, 1024, 256); const F = ['#ff3b4e', '#ffd21f', '#2bff88', '#35c8ff', '#ff7a1a', '#ffffff', '#c06bff']; x.font = '700 17px Arial';
    for (let i = 0; i < 11; i++) { x.fillStyle = F[i % 7]; x.fillRect(10, 12 + i * 22, 6, 16); x.fillStyle = '#e9edf5'; x.fillText('P' + (i + 1), 24, 26 + i * 22); x.fillStyle = i ? '#8fe3a8' : '#d08bff'; x.fillText(i ? '+' + (i * 1.37 + 0.2).toFixed(3) : 'LEADER', 74, 26 + i * 22); x.fillStyle = '#ffd21f'; x.fillText('1:2' + (i % 9) + '.' + (107 + i * 71), 166, 26 + i * 22); }
    for (let k = 0; k < 4; k++) { x.strokeStyle = F[k]; x.lineWidth = 2.5; x.beginPath(); for (let i = 0; i <= 60; i++) { const y = 40 + k * 60 + Math.sin(i * 0.4 + k * 2) * 14 + Math.sin(i * 1.3 + k) * 7; i ? x.lineTo(268 + i * 3.9, y) : x.moveTo(268, y); } x.stroke(); }
    const b = new THREE.Box3(); for (const s of track.samples) b.expandByPoint(s.pos); const sc = Math.min(210 / (b.max.x - b.min.x), 200 / (b.max.z - b.min.z)); x.strokeStyle = '#ffffff'; x.lineWidth = 6; x.beginPath(); track.samples.forEach((s, i) => { const X = 640 + (s.pos.x - (b.min.x + b.max.x) / 2) * sc, Y = 128 + (s.pos.z - (b.min.z + b.max.z) / 2) * sc; i ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.closePath(); x.stroke(); x.fillStyle = '#ff2e88'; x.beginPath(); x.arc(640 + (track.samples[0].pos.x - (b.min.x + b.max.x) / 2) * sc, 128 + (track.samples[0].pos.z - (b.min.z + b.max.z) / 2) * sc, 9, 0, 7); x.fill();
    [['S', '#ff3b4e', '24'], ['M', '#ffd21f', '31'], ['H', '#ffffff', '38']].forEach(([t, c, r], i) => { x.strokeStyle = c; x.lineWidth = 11; x.beginPath(); x.arc(812 + i * 76, 80, 27, 0, 7); x.stroke(); x.fillStyle = c; x.font = '900 28px Arial'; x.textAlign = 'center'; x.fillText(t, 812 + i * 76, 90); x.font = '700 19px Arial'; x.fillStyle = '#e9edf5'; x.fillText(r + ' °C', 812 + i * 76, 142); }); x.fillStyle = '#2bff88'; x.font = '900 34px Arial'; x.fillText('BOX BOX', 888, 208);
  });
}
const tafel = (w, h, u0, v0, u1, v1) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u0 + u.getX(i) * (u1 - u0), v0 + u.getY(i) * (v1 - v0)); return g; };
function verbinde(list) {   // Flächen mit Bild zusammenlegen
  const p = [], n = [], u = []; for (const g of list) { const q = g.index ? g.toNonIndexed() : g; p.push(...q.attributes.position.array); n.push(...q.attributes.normal.array); u.push(...q.attributes.uv.array); q.dispose(); g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return g;
}

// Reifen mit farbigem Ring; liegend oder stehend
export function reifen(m, x, y, z, farbe, liegt = false, ry = 0) { const g = cyl(0.34, 0.34, 0.34, 14), h = cyl(0.2, 0.2, 0.35, 10), t = ring(0.285, 0.016, 16); if (liegt) { m.add(g, '#17181c', x, y, z); m.add(h, '#4a4f59', x, y, z); m.add(t, farbe, x, y + 0.172, z, PI / 2); } else { m.add(g, '#17181c', x, y, z, PI / 2, 0, ry); m.add(h, '#4a4f59', x, y, z, PI / 2, 0, ry); m.add(t, farbe, x, y, z + 0.172); } }
// Formel-Rennwagen (einfach, für Garagen): schaut nach +z
export function rennwagen(m, g, x, y, z, ry, c1, c2, c3, raeder = true) {
  const w = m.w.clone(), W2 = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); m.w.multiply(W2); const wg = g.w; g.w = m.w;
  m.add(box(1.5, 0.05, 3.3), '#15171c', 0, 0.11, -0.25); g.add(cyl(0.13, 0.32, 1.75, 8), c1, 0, 0.36, 1.55, PI / 2); g.add(box(0.62, 0.42, 1.5), c1, 0, 0.42, 0.05); g.add(cyl(0.1, 0.3, 1.9, 8), c1, 0, 0.5, -1.35, -PI / 2); g.add(box(0.05, 0.42, 1.1), c2, 0, 0.82, -1.15);
  for (const s of [-1, 1]) { g.add(box(0.46, 0.36, 1.55), c1, s * 0.52, 0.36, -0.35); g.add(box(0.47, 0.09, 1.2), c2, s * 0.525, 0.26, -0.35); m.add(box(0.36, 0.2, 0.06), '#0b0c10', s * 0.52, 0.44, 0.44); g.add(box(0.06, 0.34, 0.62), c3, s * 0.95, 0.24, 2.2); g.add(box(0.05, 0.62, 0.62), c2, s * 0.54, 0.74, -2.15); }
  g.add(box(1.9, 0.045, 0.34), c1, 0, 0.13, 2.3); g.add(box(1.86, 0.035, 0.2), c2, 0, 0.21, 2.12); g.add(box(1.08, 0.05, 0.36), c1, 0, 0.98, -2.15); g.add(box(1.08, 0.05, 0.2), c3, 0, 1.04, -2.36); g.add(box(0.24, 0.22, 0.4), c2, 0, 0.88, -0.55); m.add(box(0.44, 0.1, 0.8), '#0b0c10', 0, 0.62, 0.15); g.add(ring(0.3, 0.035, 14, PI), '#24272e', 0, 0.76, 0.02, -PI / 2, 0, PI); g.add(cyl(0.028, 0.028, 0.42, 6), '#24272e', 0, 0.7, 0.44, -0.7);
  if (raeder) for (const [a, b, r] of [[0.8, 1.55, 0.32], [0.78, -1.6, 0.36]]) for (const s of [-1, 1]) { m.add(cyl(0.34, 0.34, r, 16), '#17181c', s * a, 0.34, b, 0, 0, PI / 2); g.add(cyl(0.2, 0.2, r + 0.01, 12), '#3a3f4a', s * a, 0.34, b, 0, 0, PI / 2); m.add(ring(0.27, 0.014, 16), '#ffd21f', s * (a + r / 2), 0.34, b, 0, PI / 2); }
  else for (const [a, b] of [[0.6, 1.55], [0.6, -1.6]]) for (const s of [-1, 1]) { m.add(cyl(0.05, 0.07, 0.3, 6), '#e2b72c', s * a, 0.15, b); g.add(cyl(0.1, 0.1, 0.2, 10), '#8d95a3', s * a, 0.36, b, 0, 0, PI / 2); }   // auf Böcken
  m.w = w; g.w = wg;
}

export class Boxengasse {
  constructor(track, decor, { quality = 'high', night = false, dark = false } = {}) {
    this.track = track; this.q = quality; this.group = new THREE.Group(); this.group.name = 'Boxengasse'; this.uhr = neuUhr(); this.t = 0; const fein = this.fein = quality === 'high' || quality === 'ultra';
    const { pos, yaw } = decor.besideTrack(150, -1, 10), H = track.pointAt(150).pos.y; this.pos = pos; this.yaw = yaw; const L = this.L = new THREE.Group(); L.position.set(pos.x, H, pos.z); L.rotation.y = yaw; this.group.add(L); this.r = zufall(4711);
    this.nacht = night; this.T = Object.values(TEAMS).slice(0, N_T);
    const lampe = night ? 1 : dark ? 0.8 : 0.5;
    this.matt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }); this.glanz = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.25 }); this.licht = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.6, 1.6, 1.6) });
    // Innenräume bekommen eigenes Licht, sonst sind sie abends schwarz
    this.innen = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 1 }); this.innen.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = diffuseColor.rgb * ${(0.12 + lampe * 0.5).toFixed(3)};`); }; this.innen.customProgramCacheKey = () => 'boxInnen' + lampe; teile(this.innen, { lokal: true }); teile(this.matt, { lokal: true });
    this.glas = new THREE.MeshStandardMaterial({ color: '#0f1c2a', roughness: 0.06, metalness: 0.85, envMapIntensity: 1.4, transparent: true, opacity: night ? 0.38 : 0.62 });
    this.#garagen(lampe); this.#oben(lampe); this.#turm(lampe); this.#gasse(); this.#lager(decor);
    if (fein) this.#leute();
  }

  #rein(t, mat, s = false) { if (!t.leer) this.L.add(t.mesh(mat, s)); }

  #garagen(lampe) {
    const a = new Topf(), m = new Topf(), g = new Topf(), l = new Topf(), sch = [], mon = [], r = this.r, T = this.T, fein = this.fein, FARB = ['#ff3040', '#ffd21f', '#f2f4f8'];
    const W = N_T * BREIT, TIEF = 9.5;
    // Rohbau: Boden, Rückwand, Decke, Pfeiler, Rückgebäude
    a.mit('betonboden').add(box(W, 0.12, TIEF + 0.6), '#7d828c', 0, 0.02, -TIEF / 2 + 0.3).mit('beton').add(box(W, 4.3, 0.3), '#dfe3ea', 0, 2.15, -TIEF).add(box(W, 0.3, TIEF), '#e9ecf1', 0, 4.25, -TIEF / 2).mit();
    m.mit('beton').add(box(W + 0.6, 4.4, 5), '#c4cad4', 0, 2.2, -TIEF - 2.6).mit(); m.add(box(W + 1, 0.95, 0.5), '#1a1f2b', 0, 4.45, 0.35); m.add(box(W + 1, 0.12, 1.5), '#e8ecf3', 0, 4.95, 0.85);
    T.forEach((t, i) => {
      const x = X0 + BREIT * (i + 0.5), c = t.colors, c1 = c.primary, c2 = c.secondary, c3 = c.accent; for (const o of [a, m, g, l]) o.ort(x, 0, 0);
      // Trennwände in Teamfarbe, Boden mit Streifen
      for (const s of [-1, 1]) { a.mit('putz').add(box(0.16, 4.2, TIEF), c1, s * 5.9, 2.1, -TIEF / 2).mit(); a.add(box(0.18, 0.5, TIEF), c3, s * 5.89, 2.6, -TIEF / 2); } m.mit('beton').add(box(0.7, 4.3, 0.5), '#f4f6fa', -6, 2.15, 0.12).mit(); g.add(box(0.72, 0.3, 0.52), c1, -6, 1.2, 0.12);
      a.mit('putz').add(box(11.6, 4.1, 0.08), c1, 0, 2.1, -TIEF + 0.22).mit(); a.add(box(11.6, 0.45, 0.1), c2, 0, 3.4, -TIEF + 0.23); a.add(box(11.6, 0.1, 0.11), c3, 0, 3.12, -TIEF + 0.23); a.add(box(11.6, 0.03, 0.3), c1, 0, 0.09, -0.15); a.add(box(0.22, 0.03, TIEF), c3, 0, 0.09, -TIEF / 2);
      // Deckenlicht in Rahmen
      for (const q of [-3, 3]) { for (const z of [-2.1, -5.4]) { l.add(box(3.6, 0.05, 0.16), '#ffffff', q, 4.02, z); l.add(box(3.6, 0.05, 0.16), '#ffffff', q, 4.02, z - 1.6); l.add(box(0.16, 0.05, 1.7), '#ffffff', q - 1.8, 4.02, z - 0.8); l.add(box(0.16, 0.05, 1.7), '#ffffff', q + 1.8, 4.02, z - 0.8); } }
      // zwei Autos, eines aufgebockt ohne Räder
      const drin = i % 4 !== 2; rennwagen(a, a, -3, 0.08, -4.4, 0, c1, c2, c3, i % 3 !== 1); if (drin) rennwagen(a, a, 3, 0.08, -4.4, 0, c1, c2, c3, i % 3 !== 2);
      // Arbeitsbrücke mit Schläuchen über jedem Auto
      for (const q of [-3, 3]) { a.add(box(2.5, 0.12, 0.3), '#2a2f3b', q, 3.0, -4.4); for (const s of [-1, 1]) { a.add(box(0.06, 1.0, 0.06), '#2a2f3b', q + s * 1.1, 3.5, -4.4); a.add(cyl(0.02, 0.02, 1.0, 5), c3, q + s * 0.95, 2.5, -4.3, 0.1); a.add(cyl(0.05, 0.05, 0.24, 6), '#d8dde6', q + s * 0.95, 1.95, -4.25); } }
      // Rückwand: Werkzeugschränke und Bildschirme
      for (let k = 0; k < 6; k++) { const X = -4.7 + k * 1.05; a.add(box(1.0, 1.05, 0.6), k % 2 ? c2 : '#20242e', X, 0.6, -TIEF + 0.62); if (fein) for (let j = 0; j < 4; j++) a.add(box(0.8, 0.025, 0.02), '#aeb6c4', X, 0.3 + j * 0.22, -TIEF + 0.93); } a.add(box(6.4, 0.06, 0.7), '#101319', -2.1, 1.16, -TIEF + 0.62);
      for (let k = 0; k < 4; k++) { const X = -4.4 + k * 1.5; a.add(box(1.3, 0.78, 0.06), '#0a0c11', X, 2.35, -TIEF + 0.36); mon.push(tafel(1.22, 0.7, ((k + i) % 4) / 4, 0, ((k + i) % 4 + 1) / 4, 1).translate(x + X, 2.35, -TIEF + 0.4)); }
      // Reifen: Regal rechts hinten, Stapel und Wagen vorne
      for (let q = 0; q < 3; q++) for (let k = 0; k < (fein ? 4 : 2); k++) reifen(a, 2.6 + k * 0.78, 0.5 + q * 0.82, -TIEF + 0.62, FARB[(q + i) % 3]);
      if (fein) { for (let k = 0; k < 3; k++) reifen(m, 5.0, 0.24 + k * 0.35, 0.95, FARB[(i + k) % 3], true); for (let k = 0; k < 2; k++) reifen(m, 4.25, 0.24 + k * 0.35, 1.0, FARB[(i + 1) % 3], true); m.add(box(0.7, 0.9, 0.55), c1, -5.1, 0.6, -1.0); m.add(box(0.74, 0.05, 0.6), '#15171c', -5.1, 1.08, -1.0); g.add(cyl(0.11, 0.11, 0.55, 10), '#d8231f', 5.45, 0.42, 0.35); g.add(cyl(0.11, 0.11, 0.55, 10), '#d8231f', 5.45, 0.42, 0.1); m.add(box(0.5, 0.42, 0.36), '#23262e', -4.1, 0.3, -8.0); }
      // Tresen und Trennband in der Mitte
      a.add(box(0.5, 1.0, 3.4), '#20242e', 0, 0.58, -5.6); a.add(box(0.6, 0.06, 3.5), c3, 0, 1.1, -5.6); for (const s of [-1, 1]) mon.push(tafel(1.0, 0.6, 0.25 * ((i + 1) % 4), 0, 0.25 * ((i + 1) % 4 + 1), 1).rotateY(s * PI / 2).translate(x + s * 0.31, 1.62, -5.0)); a.add(box(0.5, 0.7, 1.1), '#0a0c11', 0, 1.62, -5.0);
      // Schild über dem Tor
      sch.push(tafel(11.2, 0.86, 0, 1 - ((i + 1) * 78 - 2) / 1024, 1, 1 - (i * 78 + 2) / 1024).translate(x, 4.45, 0.62)); g.add(box(11.4, 0.05, 0.12), c3, 0, 3.98, 0.6);
    });
    for (const o of [a, m, g, l]) o.ort(); m.add(box(0.7, 4.3, 0.5), '#f4f6fa', 66, 2.15, 0.12);
    this.schildMat = new THREE.MeshStandardMaterial({ map: schilder(T), roughness: 0.45, emissive: '#ffffff', emissiveIntensity: 0.12 + lampe * 0.45 }); this.schildMat.emissiveMap = this.schildMat.map; this.monMat = new THREE.MeshBasicMaterial({ map: monitore(this.track) });
    this.sch = sch; this.mon = mon; this.#rein(a, this.innen); this.#rein(m, this.matt, true); this.#rein(g, this.glanz, true); this.#rein(l, this.licht);
  }

  // Lounge mit Glasfront, Balkon und Dachterrasse
  #oben(lampe) {
    const m = new Topf(), g = new Topf(), a = new Topf(), l = new Topf(), W = N_T * BREIT, fein = this.fein, r = this.r;
    a.mit('bretter').add(box(W, 0.1, 9), '#6a4a34', 0, 5.02, -5.5).mit('putz').add(box(W, 3.4, 0.2), '#e7dccb', 0, 6.7, -9.6).mit(); a.add(box(W, 0.1, 9), '#f4f0e8', 0, 8.35, -5.2);
    for (let i = 0; i < W / 4; i++) { const x = -W / 2 + 2 + i * 4; l.add(box(1.8, 0.05, 0.12), '#ffe2b0', x, 8.24, -3.2); l.add(box(1.8, 0.05, 0.12), '#ffe2b0', x, 8.24, -6.4); m.add(box(0.1, 3.3, 0.16), '#eef1f6', -W / 2 + i * 4, 6.7, -1.0); if (i % 3 === 1) { a.add(cyl(0.45, 0.45, 0.05, 12), '#f7f7f5', x, 6.0, -3); a.add(cyl(0.04, 0.04, 0.95, 6), '#30343e', x, 5.5, -3); } if (i % 5 === 2) { a.add(box(3, 1.05, 0.6), '#30241d', x, 5.6, -8.6); a.add(box(3.1, 0.06, 0.7), '#e8d9bf', x, 6.15, -8.6); for (let k = 0; k < 7; k++) a.add(cyl(0.04, 0.05, 0.3, 6), ['#2f7d4a', '#8c1d22', '#e0a21a'][k % 3], x - 1 + k * 0.33, 6.6, -9.2); } }
    // Balkon mit Glasbrüstung
    m.mit('beton').add(box(W + 0.8, 0.22, 2.9), '#dfe3ea', 0, 4.98, 0.4).mit(); g.add(box(W + 0.8, 0.07, 0.07), '#eef1f6', 0, 6.12, 1.75); for (let i = 0; i <= W / 2; i += 1) g.add(box(0.05, 1.05, 0.05), '#c3c9d4', -W / 2 + i * 2, 5.6, 1.75);
    m.mit('wellblech').add(box(W + 0.8, 3.6, 5), '#cdd3dc', 0, 6.7, -12.1).mit(); if (fein) for (let i = 0; i < W / 3; i++) { l.add(box(1.7, 1.1, 0.06), r() < 0.55 ? '#7d6a48' : '#1b2430', -W / 2 + 1.5 + i * 3, 6.9, -14.64); m.add(box(1.9, 0.08, 0.2), '#aeb6c4', -W / 2 + 1.5 + i * 3, 6.3, -14.7); l.add(box(1.7, 1.0, 0.06), r() < 0.4 ? '#7d6a48' : '#1b2430', -W / 2 + 1.5 + i * 3, 2.6, -14.64); }
    // Dach: weit überstehend, Leuchtkante, Terrasse, Technik
    m.mit('betonboden').add(box(W + 3, 0.35, 17.2), '#d9dce2', 0, 8.65, -6.2).mit(); g.add(box(W + 3, 0.5, 0.14), '#141925', 0, 8.66, 2.42); l.add(box(W + 3, 0.07, 0.08), '#ff2e88', 0, 8.38, 2.42); l.add(box(W + 3, 0.05, 0.08), '#20d5ff', 0, 8.94, 2.42);
    for (let i = 0; i < 23; i++) { const x = -W / 2 + i * 6; m.add(box(0.14, 0.14, 3.2), '#c3c9d4', x, 8.35, 0.9, 0.18); g.add(cyl(0.05, 0.05, 3.5, 6), '#d8dde6', x, 7.1, 1.6, -0.12); }
    g.add(box(W, 0.06, 0.06), '#c3c9d4', 0, 9.85, 1.4); for (let i = 0; i <= W / 3; i++) g.add(box(0.05, 1.05, 0.05), '#c3c9d4', -W / 2 + i * 3, 9.35, 1.4);
    for (let i = 0; i < 9; i++) { const x = -W / 2 + 9 + i * 14.5; m.add(box(2.6, 1.3, 1.9), '#9aa2ae', x, 9.45, -9.5); m.add(cyl(0.6, 0.6, 0.12, 14), '#2b303a', x - 0.55, 10.13, -9.5); m.add(cyl(0.5, 0.5, 0.12, 14), '#2b303a', x + 0.7, 10.13, -9.5); if (fein) { m.add(box(4.2, 0.5, 0.5), '#b9c0cb', x + 4.6, 9.3, -9.8); m.add(cyl(0.9, 0.2, 0.35, 14, true), '#eef1f6', x + 7.5, 10, -8.5, 1.0); m.add(cyl(0.05, 0.05, 1.2, 6), '#59606e', x + 7.5, 9.4, -8.6); } }
    // Schirme und Tische auf der Terrasse
    if (fein) for (let i = 0; i < 16; i++) { const x = -W / 2 + 5 + i * 8.2, c = ['#ff2e88', '#f4f6fa', '#00b8d9'][i % 3]; g.add(cyl(0.03, 0.03, 2.3, 6), '#d8dde6', x, 9.95, -2.6); m.add(new THREE.ConeGeometry(1.5, 0.5, 8, 1), c, x, 11.2, -2.6); m.add(cyl(0.5, 0.5, 0.05, 12), '#f7f7f5', x, 9.6, -2.6); m.add(cyl(0.04, 0.04, 0.75, 6), '#30343e', x, 9.2, -2.6); }
    // Fahnenreihe
    this.fahnen = []; for (let i = 0; i < 12; i++) { const x = -W / 2 + 3 + i * 11.45; g.add(cyl(0.05, 0.07, 5, 6), '#e3e7ee', x, 11.3, 1.9); this.fahnen.push([x, 13.1, 1.9, this.T[i % N_T].colors.primary]); }
    this.#rein(a, this.innen); this.#rein(m, this.matt, true); this.#rein(g, this.glanz); this.#rein(l, this.licht);
    const s = [new THREE.PlaneGeometry(W, 3.2).translate(0, 6.7, -1.0), new THREE.PlaneGeometry(W + 0.8, 0.95).translate(0, 5.6, 1.72)]; for (const q of [-1, 1]) s.push(new THREE.PlaneGeometry(8.4, 3.2).rotateY(q * PI / 2).translate(q * W / 2, 6.7, -5.3)); const gl = new THREE.Mesh(verbinde(s), this.glas); gl.renderOrder = 2; this.L.add(gl);
  }

  // Turm der Rennleitung mit Rundumglas, davor das Siegerpodest-Haus auf der anderen Seite
  #turm(lampe) {
    const m = new Topf(), g = new Topf(), l = new Topf(), a = new Topf(), x = 73; m.ort(x, 0, -5); g.ort(x, 0, -5); l.ort(x, 0, -5); a.ort(x, 0, -5);
    m.mit('beton').add(box(9, 11, 9), '#dde2ea', 0, 5.5, 0).mit(); for (let k = 0; k < 6; k++) m.add(box(9.1, 0.12, 9.1), '#aeb6c4', 0, 1.6 + k * 1.75, 0); g.add(box(1.2, 11, 0.2), '#ff2e88', -3, 5.5, 4.52); l.add(box(0.1, 11, 0.24), '#20d5ff', -2.2, 5.5, 4.54); m.add(box(11.5, 0.5, 11.5), '#f2f4f8', 0, 11.2, 0); a.add(box(10.4, 0.1, 10.4), '#39414f', 0, 11.52, 0); a.add(cyl(1.6, 1.6, 2.9, 10), '#8d95a3', 0, 13, 0);
    for (const s of [-1, 1]) for (const q of [-1, 1]) m.add(box(0.3, 3.1, 0.3), '#e8ecf3', s * 5.2, 13, q * 5.2); m.add(box(12.6, 0.5, 12.6), '#f2f4f8', 0, 14.8, 0); l.add(box(12.7, 0.09, 12.7), '#ff2e88', 0, 14.5, 0); l.add(box(8, 0.06, 0.2), '#dff1ff', 0, 14.4, 2.5); g.add(cyl(0.08, 0.12, 7, 8), '#d8dde6', 0, 18.4, 0); for (let k = 0; k < 4; k++) g.add(box(1.4 - k * 0.25, 0.05, 0.05), '#d8dde6', 0, 17 + k * 0.9, 0); l.add(kugel(0.16), '#ff2030', 0, 22, 0); m.add(cyl(1.1, 0.25, 0.4, 16, true), '#f4f6fa', 3.4, 15.7, -2, 0.9); m.add(cyl(0.8, 0.2, 0.3, 16, true), '#f4f6fa', -3.4, 15.6, 1.5, 0.8, 1);
    // Großbildschirm am Turm
    m.add(box(7.2, 4.3, 0.3), '#0b0d13', 0.4, 7.2, 4.66); this.mon.push(tafel(6.8, 3.9, 0, 0, 0.25, 1).translate(x + 0.4, 7.2, -5 + 4.84));
    this.#rein(m, this.matt, true); this.#rein(g, this.glanz, true); this.#rein(l, this.licht); this.#rein(a, this.innen);
    const s = []; for (let k = 0; k < 4; k++) s.push(new THREE.PlaneGeometry(10.4, 2.9).translate(0, 13, 5.25).rotateY(k * PI / 2).translate(x, 0, -5)); const gl = new THREE.Mesh(verbinde(s), this.glas); gl.renderOrder = 2; this.L.add(gl);
  }

  // Boxengasse mit Linien, Haltefeldern, Kommandoständen an der Mauer
  #gasse() {
    const m = new Topf(), g = new Topf(), l = new Topf(), T = this.T, fein = this.fein, r = this.r, tex = bild(1024, 128, (x) => {
      x.fillStyle = '#2c2f36'; x.fillRect(0, 0, 1024, 128); for (let i = 0; i < 5000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.07})`; x.fillRect(Math.random() * 1024, Math.random() * 128, 2, 2); }
      x.fillStyle = 'rgba(8,9,12,.4)'; for (const y of [96, 108]) x.fillRect(0, y, 1024, 4); for (let k = 0; k < 9; k++) { x.save(); x.translate(300 + k * 60, 40); x.rotate((Math.random() - 0.5) * 0.5); x.fillStyle = 'rgba(6,7,9,.34)'; x.fillRect(0, 0, 130, 4); x.fillRect(0, 17, 130, 4); x.restore(); }
      x.fillStyle = '#f4f6fa'; x.fillRect(0, 76, 1024, 3); x.fillRect(0, 122, 1024, 3); x.lineWidth = 3; x.strokeStyle = '#f4f6fa'; x.strokeRect(300, 14, 420, 54); x.fillStyle = '#ffd21f'; for (const X of [372, 640]) { x.fillRect(X, 14, 3, 54); } x.fillRect(494, 22, 36, 3); x.fillRect(494, 58, 36, 3);
    }, true);
    const f = new THREE.PlaneGeometry(166, 9.6).rotateX(-PI / 2).translate(4, 0.075, 5.0), u = f.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, (u.getX(i) * 166 - 13) / BREIT); const b = new THREE.Mesh(f, stoff(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78 }), 'asphaltAlt', { m: 6, r: 0.7, natur: true, lokal: true })); b.receiveShadow = true; this.L.add(b);
    // Kommandostände: Podest, Dach, Stühle, Bildschirme, sechs Ingenieure
    T.forEach((t, i) => {
      const x = X0 + BREIT * (i + 0.5), c = t.colors; for (const o of [m, g, l]) o.ort(x, 0, 8.7); m.mit('riffel').add(box(7.4, 0.5, 1.7), '#3a404c', 0, 0.25, 0).mit(); g.add(box(7.5, 0.12, 1.8), c.accent, 0, 0.5, 0); g.add(box(7.4, 1.2, 0.08), c.primary, 0, 1.1, 0.86); g.add(box(7.4, 0.22, 0.1), c.secondary, 0, 1.3, 0.87);
      for (const s of [-1, 1]) { g.add(box(0.12, 3.1, 0.12), '#d8dde6', s * 3.6, 1.9, 0.7); g.add(box(0.12, 3.1, 0.12), '#d8dde6', s * 3.6, 1.9, -0.75); } g.add(box(7.9, 0.16, 2.3), c.primary, 0, 3.5, -0.05); g.add(box(7.95, 0.3, 0.06), c.secondary, 0, 3.42, 1.1); l.add(box(6.6, 0.04, 0.12), '#ffffff', 0, 3.4, -0.1); m.add(box(7.0, 0.07, 0.55), '#11141b', 0, 1.5, 0.45);
      this.sch.push(tafel(7.6, 0.42, 0, 1 - ((i + 1) * 78 - 4) / 1024, 1, 1 - (i * 78 + 4) / 1024).translate(x, 3.42, 8.7 + 1.15));
      for (let k = 0; k < 6; k++) { const X = -2.95 + k * 1.18; m.add(box(0.5, 0.42, 0.05), '#0a0c11', X, 1.92, 0.5, 0.12); this.mon.push(tafel(0.46, 0.36, ((k + i) % 4) / 4, 0, ((k + i) % 4 + 1) / 4, 1).rotateY(PI).translate(x + X, 1.92, 8.7 + 0.46)); m.add(cyl(0.16, 0.16, 0.07, 10), '#14161c', X, 1.12, -0.3); g.add(cyl(0.03, 0.03, 0.6, 6), '#b9c0cb', X, 0.82, -0.3); if (k % 5 !== 3 && this.q !== 'medium') m.fertig(fest({ pose: 'sitz', shirt: c.primary, hose: k % 2 ? '#1b1e26' : c.secondary, haut: HAUT[(i * 3 + k) % 8], haar: HAAR[(i + k * 2) % 9], kappe: k % 3 ? c.primary : null, kopfhoerer: '#20242e' }), X, 0.62, -0.34); }
    });
    // Ampel am Ende der Gasse, Tempo-Schild, Absperrungen
    for (const o of [m, g, l]) o.ort(); g.add(cyl(0.07, 0.07, 3.2, 8), '#d8dde6', 82, 1.6, 8.6); m.add(box(0.5, 1.2, 0.3), '#14161c', 82, 3.2, 8.6); l.add(kugel(0.14), '#2bff66', 81.72, 2.9, 8.6); g.add(cyl(0.05, 0.05, 2.4, 8), '#d8dde6', -74, 1.2, 8.8); m.add(cyl(0.5, 0.5, 0.05, 20), '#f4f6fa', -74, 2.6, 8.8, 0, 0, PI / 2); m.add(ring(0.46, 0.05, 20), '#d8231f', -74.03, 2.6, 8.8, 0, PI / 2);
    this.#rein(m, this.matt, true); this.#rein(g, this.glanz, true); this.#rein(l, this.licht);
    this.L.add(new THREE.Mesh(verbinde(this.sch), this.schildMat), new THREE.Mesh(verbinde(this.mon), this.monMat));
  }

  // Fahrerlager: Teamhäuser, Sattelzüge, Wege, Bäume in Kübeln
  #lager(decor) {
    const m = new Topf(), g = new Topf(), l = new Topf(), fein = this.fein, r = this.r, T = this.T, gl = [], welt = new THREE.Vector3(), c0 = Math.cos(this.yaw), s0 = Math.sin(this.yaw);
    const frei = (x, z, w, d) => { const P = []; for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0.5]) { const X = x + a * w, Z = z + b * d; P.push(new THREE.Vector3(this.pos.x + c0 * X + s0 * Z, 0, this.pos.z - s0 * X + c0 * Z)); } return P.every((p) => { const q = this.track.project(p); return Math.abs(q.offset) > this.track.layout.wallDistance + 3 && q.sample.h < 1.5; }); };
    this.gaeste = []; if (!frei(0, -40, 130, 40)) { /* wenig Platz: nur, was passt */ }
    const boden = new THREE.Mesh(new THREE.PlaneGeometry(150, 50).rotateX(-PI / 2).translate(3, 0.045, -39), stoff(new THREE.MeshStandardMaterial({ color: '#8b8f98', roughness: 0.9 }), 'pflaster', { m: 3, r: 1.1, lokal: true, eigen: 0.45 })); boden.receiveShadow = true; this.L.add(boden);
    T.forEach((t, i) => {
      const x = X0 + BREIT * (i + 0.5), c = t.colors; if (frei(x, -34, 11, 10)) {
        // Teamhaus: zwei Stockwerke mit Glasfront zum Weg
        for (const o of [m, g, l]) o.ort(x, 0, -34); m.mit('bretter').add(box(10.6, 0.25, 9.6), '#b9a58c', 0, 0.12, 0).mit('putz').add(box(10.2, 6.2, 8), c.primary, 0, 3.2, -0.6).mit(); g.add(box(10.6, 0.3, 9.4), c.secondary, 0, 6.4, 0); g.add(box(10.5, 0.22, 9.2), '#e8ecf3', 0, 3.3, 0.1); for (const X of [-5, -1.7, 1.7, 5]) g.add(box(0.2, 6.1, 0.2), '#e8ecf3', X, 3.2, 4.4);
        l.add(box(9.6, 2.5, 0.05), fein ? '#8a7650' : '#52493a', 0, 1.75, 3.42); l.add(box(9.6, 2.4, 0.05), '#6d6c70', 0, 4.9, 3.42); gl.push(new THREE.PlaneGeometry(9.8, 2.7).translate(x, 1.7, -34 + 3.5), new THREE.PlaneGeometry(9.8, 2.6).translate(x, 4.85, -34 + 3.5)); g.add(box(4.6, 0.5, 0.1), c.accent, 0, 5.95, 4.7); l.add(box(10.6, 0.06, 0.06), '#ffffff', 0, 6.24, 4.72);
        if (fein) { m.add(box(3.4, 0.08, 2.2), '#f4f6fa', 0, 2.7, 5.2); for (const X of [-3.6, 3.6]) { m.add(cyl(0.45, 0.35, 0.7, 10), '#30343e', X, 0.35, 5.6); m.add(kugel(0.62, 8, 6), '#3f7a35', X, 1.2, 5.6); m.add(cyl(0.45, 0.45, 0.05, 12), '#f7f7f5', X * 0.55, 0.95, 6.6); m.add(cyl(0.04, 0.04, 0.9, 6), '#30343e', X * 0.55, 0.45, 6.6); for (const q of [-0.8, 0.8]) m.add(box(0.42, 0.45, 0.42), c.primary, X * 0.55 + q, 0.3, 6.6); } g.add(box(9.4, 0.06, 0.06), '#d8dde6', 0, 7.4, 4.3); for (let k = 0; k < 7; k++) g.add(box(0.05, 0.9, 0.05), '#d8dde6', -4.7 + k * 1.57, 6.95, 4.3); }
        this.gaeste.push([x, -27.2]);
      }
      // Sattelzug dahinter
      for (const dx of [-3, 3]) if (frei(x + dx, -52, 3, 18)) this.#laster(m, g, x + dx, -52, c, fein);
    });
    this.#rein(m, this.matt, true); this.#rein(g, this.glanz, true); this.#rein(l, this.licht); if (gl.length) { const q = new THREE.Mesh(verbinde(gl), this.glas); q.renderOrder = 2; this.L.add(q); }
  }
  #laster(m, g, x, z, c, fein) {   // Front zeigt nach +z
    m.ort(x, 0, z); g.ort(x, 0, z); g.add(box(2.55, 2.9, 11.2), c.primary, 0, 2.55, -2.6); g.add(box(2.58, 0.5, 11.22), c.secondary, 0, 1.55, -2.6); g.add(box(2.59, 0.12, 11.23), c.accent, 0, 1.9, -2.6); m.add(box(2.3, 0.3, 10.8), '#15171c', 0, 0.95, -2.6);
    g.add(box(2.45, 1.9, 2.1), c.primary, 0, 1.75, 5.0); g.add(box(2.4, 0.85, 1.7), c.primary, 0, 3.05, 4.75, -0.12); m.add(box(2.2, 0.85, 0.06), '#0d131c', 0, 2.15, 6.06, -0.1); m.add(box(2.3, 0.6, 0.12), '#1b1e25', 0, 1.05, 6.06); m.add(box(2.5, 0.35, 0.3), c.secondary, 0, 0.62, 6.0); for (const s of [-1, 1]) { m.add(box(0.05, 0.7, 0.9), '#0d131c', s * 1.23, 2.2, 5.3); g.add(box(0.42, 0.2, 0.06), '#eef4ff', s * 0.9, 0.98, 6.12); m.add(box(0.1, 0.42, 0.2), '#15171c', s * 1.42, 2.35, 5.95); g.add(cyl(0.07, 0.07, 1.9, 8), '#c3c9d4', s * 1.05, 2.6, 3.75); }
    for (const Z of [5.0, 2.9, -4.6, -5.8, -7.0]) for (const s of [-1, 1]) { m.add(cyl(0.5, 0.5, 0.34, fein ? 14 : 8), '#17181c', s * 1.1, 0.5, Z, 0, 0, PI / 2); if (fein) g.add(cyl(0.26, 0.26, 0.36, 10), '#aeb6c4', s * 1.1, 0.5, Z, 0, 0, PI / 2); }
  }

  #leute() {
    const r = this.r, T = this.T, list = [], c0 = Math.cos(this.yaw), s0 = Math.sin(this.yaw), wahl = (a) => a[(r() * a.length) | 0], ZIVIL = ['#f2f2f0', '#1d1d1f', '#8a8d91', '#1f2a44', '#b3202a', '#8fb3d9', '#cdbb98', '#e8c547', '#2f7d4a', '#e58fae', '#3f6fb5'];
    const da = (x, y, z, ry, o) => list.push({ x: this.pos.x + c0 * x + s0 * z, y: y + this.L.position.y, z: this.pos.z - s0 * x + c0 * z, yaw: this.yaw + ry, kraft: 0.05, ...o });
    T.forEach((t, i) => {
      const x = X0 + BREIT * (i + 0.5), c = t.colors, crew = (o) => ({ shirt: r() < 0.75 ? c.primary : c.secondary, hose: '#1b1e26', kappe: r() < 0.6 ? c.primary : c.accent, art: r() < 0.62 ? 2 : r() < 0.8 ? 0 : 1, lang: 1, tun: r() < 0.5 ? 1 : 0, ...o });
      // Mechaniker an den Autos, an der Wand und vor dem Tor
      for (const q of [-3, 3]) { da(x + q - 1.5, 0.08, -3.0 - r(), PI / 2, crew()); da(x + q + 1.5, 0.08, -5.4 - r(), -PI / 2, crew()); if (r() < 0.6) da(x + q + (r() - 0.5), 0.08, -1.4, PI + (r() - 0.5), crew()); }
      da(x - 1.6 - r() * 2, 0.08, -8.1, PI, crew()); da(x + 4.6, 0.08, 1.6, (r() - 0.5) * 1.4, crew({ tun: 1 })); if (r() < 0.7) da(x - 4.6, 0.08, 1.2, (r() - 0.5), crew());
      // Gäste auf Balkon und Terrasse
      const n = this.q === 'ultra' ? 9 : 6; for (let k = 0; k < n; k++) da(x - 5.5 + r() * 11, 5.1, 0.6 + r() * 0.9, (r() - 0.5) * 0.8, { shirt: wahl(ZIVIL), hose: wahl(['#2c3a55', '#1b1b1d', '#8b7d5e', '#c9c2b2']), art: (r() * 4) | 0, tun: [0, 1, 2, 4][(r() * 4) | 0], kraft: 0.3 + r() * 0.5, lang: r() < 0.5 ? 1 : 0 });
      for (let k = 0; k < 4; k++) da(x - 5 + r() * 10, 8.85, -0.6 - r() * 4, (r() - 0.5) * 2, { shirt: wahl(ZIVIL), art: (r() * 4) | 0, tun: [0, 1, 4][(r() * 3) | 0], kraft: 0.3 + r() * 0.4 });
    });
    for (const [x, z] of this.gaeste) for (let k = 0; k < 4; k++) da(x - 5 + r() * 10, 0.06, z + 1 + r() * 6, r() * 6.3, { shirt: r() < 0.5 ? this.T[(r() * N_T) | 0].colors.primary : wahl(ZIVIL), art: (r() * 4) | 0, tun: r() < 0.3 ? 4 : 1, lang: r() < 0.5 ? 1 : 0 });
    // in drei Gruppen, damit nur Sichtbares gezeichnet wird
    for (let k = 0; k < 3; k++) { const a = list.filter((_, i) => { const f = i / list.length; return f >= k / 3 && f < (k + 1) / 3; }), m = belebt(a, this.uhr, r); if (m) this.group.add(m); }
    this.uhr.uLift.value = this.nacht ? 0.55 : 0.12; this.anzahl = list.length;
    // Fahnen auf dem Dach
    const fg = new THREE.PlaneGeometry(2.4, 1.4, 8, 1).translate(1.2, 0, 0), fm = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }); fm.onBeforeCompile = (s) => { s.uniforms.uTime = this.uhr.uTime; s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.z += sin(position.x * 2.6 - uTime * 6.5 + instanceMatrix[3].x) * 0.2 * position.x; transformed.y -= position.x * 0.06;'); }; fm.customProgramCacheKey = () => 'boxFahne';
    const im = new THREE.InstancedMesh(fg, fm, this.fahnen.length), M = new THREE.Matrix4(); this.fahnen.forEach(([x, y, z, c], i) => { im.setMatrixAt(i, M.makeRotationY(0.5).setPosition(x, y, z)); im.setColorAt(i, new THREE.Color(c)); }); im.computeBoundingSphere(); im.boundingSphere.radius += 3; this.L.add(im);
  }

  update(dt, auto, jubel = 0) { this.t += dt; this.uhr.uTime.value = this.t; if (auto) this.uhr.uCar.value.copy(auto); this.uhr.uCheer.value += (Math.min(1, jubel) - this.uhr.uCheer.value) * Math.min(1, dt * 3); }
}
