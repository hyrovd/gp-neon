import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildFigure, person } from './Figure.js?v=20261230121853';
import { echtAuto } from './Modelle.js?v=20261230121853';
import { autoLack } from './Alltag.js?v=20261230121853';
import { wagen, mitFoto, verbinde } from './Varianten.js?v=20261230121853';
import { fotoAn, fotoStoff } from '../utils/foto.js?v=20261230121853';

// Umgebung von Bank, Juwelier und Casino: Läden nebenan, Vorplatz, Gasse mit Hinterausgang, Rollläden – und Passanten beim Coup.
// Koordinaten wie im Gebäude: Tür bei x = 0, z = 0; +z zeigt zur Straße (Gehweg 8,6 m breit), -z ins Haus.
const T = THREE, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Läden links und rechts: [x von, x bis, Name, Farbe Markise, Farbe Schild, Schrift]
export const NACHBARN = {
  bank: [[-42, -33, 'CAFÉ LUNA', '#b5403a', '#2b1712', '#ffd9a0'], [-32.4, -23.4, 'BLUMEN ROSA', '#3f8f5a', '#173524', '#d9ffd0'], [23.4, 32.4, 'APEX BÜROS', '#2f5f96', '#10233c', '#cfe6ff'], [33, 42, 'BÄCKEREI KORN', '#d6903a', '#4a2a10', '#ffe9c0']],
  juwelier: [[-42, -30.6, 'MODE VIVA', '#d0457e', '#2a0f1c', '#ffd0e4'], [-30, -18.6, 'PARFÜM NOIR', '#6a4a9c', '#1a1228', '#e4d2ff'], [18.6, 30, 'UHREN TAKT', '#2b2f38', '#14161c', '#ffe2a0'], [30.6, 42, 'SCHUHWERK', '#2f8f96', '#0e2b2e', '#c8fbff']],
  casino: [[-42.6, -31.4, 'HOTEL ROYAL', '#8c1a34', '#2a0812', '#ffd98a'], [31.4, 42.6, 'GRAND HOTEL', '#1f4f7a', '#0a1c30', '#bfe4ff']],
};
// Nachbarhäuser als [x, z, breite, tiefe, höhe] relativ zur Tür. Höhe immer unter 55 (sonst verschiebt sich der Rest der Stadt)
export const HAEUSER = {
  bank: [[-37.6, -17, 10, 34, 36], [-27.6, -17, 9.2, 34, 25], [27.6, -17, 9.2, 34, 44], [37.6, -17, 10, 34, 30], [-21, -60, 40, 32, 50], [21, -60, 40, 32, 38]],
  juwelier: [[-36.2, -13, 11.4, 26, 26], [-24.2, -13, 11.4, 26, 34], [24.2, -13, 11.4, 26, 22], [36.2, -13, 11.4, 26, 40], [-22, -55, 38, 42, 38], [22, -55, 38, 42, 52]],
  casino: [[-37, -18, 11.2, 36, 46], [37, -18, 11.2, 36, 52], [-22, -62, 40, 30, 34], [22, -62, 40, 30, 48]],
};
// feste Hindernisse am Straßenrand: parkende Autos [x, Art] (stehen längs auf dem Parkstreifen, z = 7)
export const PARKER = { bank: [[-29, 'taxi'], [-20, 'limo'], [17.5, 'geld'], [28, 'auto']], juwelier: [[-26, 'auto'], [-17, 'limo'], [20, 'taxi']], casino: [[-25, 'limo'], [-16, 'limo'], [18, 'taxi'], [27, 'auto']] };
export const LAENGE = { taxi: 4.6, auto: 4.4, limo: 5.4, geld: 6.4 };

// Farbe -> Foto (Topf 'stadt'); Glas, Lampen, Tuch, Lack und dünne Stangen bleiben ohne
const STOFF = {
  '#b9b1a2': 'beton', '#cbb98f': 'beton', '#8d857a': 'beton', '#3a2a1d': 'erde', '#a5673a': 'bretterhell', '#a5743f': 'bretterhell', '#b0804a': 'bretterhell', '#9a6a3a': 'bretterhell', '#5a3c26': 'bretter',
  '#8a6f4e': 'palme', '#6e7681': 'wellblech', '#4b525c': 'wellblech', '#2f6b4a': 'fabrikblech', '#3a5f8a': 'fabrikblech',
};
// Ladenwände: jedes Haus aus einem anderen Stein, Farbe passend dazu
const LADEN = [['ziegelalt', '#9a5f49'], ['putz', '#e6d3b0'], ['ziegelhell', '#dccba6'], ['naturstein', '#bda686'], ['ziegelrot', '#a8705a']];

// sammelt viele Kleinteile in ein einziges Netz (Farbe steckt in den Eckpunkten)
class Sammler {
  constructor() { this.l = []; }
  put(g, c, x = 0, y = 0, z = 0, ry = 0, foto = STOFF[c]) {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); if (ry) g.rotateY(ry); g.translate(x, y, z);
    const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; }
    g.setAttribute('color', new T.BufferAttribute(a, 3)); this.l.push(mitFoto(g, foto)); return this;
  }
  box(x, y, z, w, h, d, c, ry = 0, foto) { return this.put(new T.BoxGeometry(w, h, d).translate(0, h / 2, 0), c, x, y, z, ry, foto); }
  cyl(x, y, z, r0, r1, h, c, n = 10) { return this.put(new T.CylinderGeometry(r1, r0, h, n).translate(0, h / 2, 0), c, x, y, z); }
  ball(x, y, z, r, c, sy = 1) { return this.put(new T.IcosahedronGeometry(r, 1).scale(1, sy, 1), c, x, y, z); }
  mesh(mat, shadow = true) { if (!this.l.length) return new T.Group(); const m = new T.Mesh(verbinde(this.l), mat); this.l.forEach((g) => g.dispose()); m.castShadow = shadow; m.receiveShadow = true; return m; }
}

function auto(S, GL, LI, x, z, kind, AU) {
  const e = echtAuto({ taxi: 't', limo: 10, auto: 11, geld: 8 }[kind], 2); if (e) { (AU.echt ||= []).push([e.auto, { taxi: '#f2b21c', limo: '#17191f', auto: '#3d6f9e', geld: '#dfe4e0' }[kind], x, z]); return; }
  if (kind !== 'geld') {   // dieselben Autos wie am Straßenrand
    const [n, c] = { taxi: [0, '#f2b21c'], limo: [0, '#17191f'], auto: [1, '#3d6f9e'] }[kind], g = wagen(n); AU.put(g.lack, c, x, 0, z, Math.PI / 2); AU.l.push(g.rest.rotateY(Math.PI / 2).translate(x, 0, z));
    if (kind === 'taxi') LI.box(x - 0.3, 1.47, z, 0.28, 0.17, 0.62, '#ffe08a'); return;
  }
  const L = LAENGE[kind], a = Math.PI / 2, col = { taxi: '#f2b21c', auto: '#3d6f9e', limo: '#17191f', geld: '#5d6a5c' }[kind], hell = new T.Color(col).multiplyScalar(0.55);
  const W = 1.86, q = (dx, y, w, h, d, c, G = S) => G.box(x + dx, y, z, w, h, d, c);
  if (kind === 'geld') {   // Geldtransporter: hoher Kasten mit Streifen
    q(-0.7, 0.55, 4.7, 2.1, 2.05, '#dfe4e0'); q(-0.7, 1.15, 4.72, 0.4, 2.08, '#2f7a4c'); q(2.35, 0.55, 1.5, 1.15, 1.98, '#dfe4e0'); q(2.05, 1.7, 0.9, 0.85, 1.9, '#1a2631', GL); q(0, 0.35, 6.2, 0.35, 1.95, '#2b2e33');
  } else {
    q(0, 0.32, L, 0.5, W, col); q(0, 0.8, L * 0.97, 0.14, W * 0.94, col); q(-0.15, 0.92, L * 0.52, 0.5, W * 0.8, '#1a2631', GL); q(-0.15, 1.4, L * 0.42, 0.06, W * 0.74, col); q(0, 0.24, L * 0.98, 0.16, W * 1.01, hell);
    if (kind === 'taxi') LI.box(x - 0.15, 1.46, z, 0.3, 0.17, 0.62, '#ffe08a');
  }
  for (const s of [-1, 1]) for (const f of [-1, 1]) S.put(new T.CylinderGeometry(0.34, 0.34, 0.24, 16).rotateX(a), '#15161a', x + f * L * 0.31, 0.34, z + s * (W / 2 - 0.06)).put(new T.CylinderGeometry(0.19, 0.19, 0.26, 10).rotateX(a), '#9ba1aa', x + f * L * 0.31, 0.34, z + s * (W / 2 - 0.06));
  for (const s of [-0.62, 0.62]) { LI.box(x + L / 2 + 0.01, 0.62, z + s, 0.04, 0.14, 0.4, '#fff3cf'); LI.box(x - L / 2 - 0.01, 0.66, z + s, 0.04, 0.12, 0.42, '#ff3a2a'); }
}

// Alles, was fest in der Stadt steht (auch bei freier Fahrt zu sehen). 5 Zeichenaufrufe je Ort.
export function baueViertel(k, p) {
  const G = new T.Group(), S = new Sammler(), GL = new Sammler(), LI = new Sammler(), SH = new Sammler(), AU = new Sammler(), shops = NACHBARN[k], casino = k === 'casino', bank = k === 'bank'; G.name = 'Viertel-' + k;
  const half = p.w / 2, cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const x = cv.getContext('2d'), quads = []; let row = 0;
  const schild = (txt, bg, fg, X, Y, Z, w, h, ry = 0) => { const y = row++ * 85; x.fillStyle = bg; x.fillRect(0, y, 1024, 84); x.strokeStyle = fg; x.lineWidth = 5; x.strokeRect(6, y + 6, 1012, 72); x.fillStyle = fg; x.font = '900 60px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.save(); x.translate(512, y + 45); x.scale(Math.min(1, w / h / 8), 1); x.fillText(txt, 0, 0, 1600); x.restore(); const g = new T.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setY(i, 1 - (y + 1 + (1 - u.getY(i)) * 82) / 1024); if (ry) g.rotateY(ry); quads.push(g.translate(X, Y, Z)); };
  // --- Läden nebenan: Schaufenster, Tür, gestreifte Markise, Schild, Auslage
  for (const [a, b, name, mk, bg, fg] of shops) {
    const w = b - a, m = (a + b) / 2, [stein, ton] = fotoAn('stadt') ? LADEN[(shops.findIndex((o) => o[2] === name) * 2 + k.length) % LADEN.length] : [null, '#d9d2c6']; S.box(m, 0, 0.12, w, 4.5, 0.36, ton, 0, stein); S.box(m, 4.4, 0.2, w + 0.1, 0.28, 0.6, '#b9b1a2'); S.box(m, 0, 0.32, w, 0.55, 0.12, bg, 0, 'bretter');
    const door = m + w * 0.3; GL.box(m - w * 0.14, 0.62, 0.33, w * 0.6, 2.35, 0.08, '#27465c'); GL.box(door, 0.06, 0.33, 1.3, 2.75, 0.08, '#1c3344'); for (const q of [-0.72, 0.72]) S.box(door + q, 0, 0.36, 0.12, 2.95, 0.14, bg); for (let i = 0; i <= 3; i++) S.box(m - w * 0.44 + i * w * 0.2, 0.6, 0.37, 0.08, 2.4, 0.08, bg);
    LI.box(m - w * 0.14, 2.75, 0.4, w * 0.58, 0.06, 0.05, '#ffe2a8');
    const n = Math.round(w / 0.7); for (let i = 0; i < n; i++) S.put(new T.BoxGeometry(w / n, 0.05, 1.75).rotateX(0.36), i % 2 ? '#f4efe4' : mk, a + (i + 0.5) * w / n, 3.32, 1.15); for (let i = 0; i < n; i++) S.box(a + (i + 0.5) * w / n, 2.78, 1.96, w / n, 0.26, 0.03, i % 2 ? '#f4efe4' : mk);
    schild(name, bg, fg, m, 3.98, 0.33, w * 0.86, 0.72);
    // Auslage im Fenster (bunte Kisten, Vasen, Schachteln)
    for (let i = 0; i < 7; i++) { const c = ['#e0533d', '#f0b63a', '#4fa36b', '#4a7fc0', '#c26bb0', '#f1e6d0', '#8a5a34'][(i * 3 + Math.round(w)) % 7]; const X = m - w * 0.42 + i * w * 0.09, h = 0.18 + (i * 7 % 5) * 0.09, art = (i + Math.round(w * 3)) % 3; S.box(X, 0.6, 0.45, 0.36, h * 0.6, 0.16, '#e9e2d3'); const Y = 0.6 + h * 0.6; if (art === 0) S.cyl(X, Y, 0.45, 0.05, 0.1, 0.2, c).cyl(X, Y + 0.2, 0.45, 0.08, 0.045, 0.1, c); else if (art === 1) S.box(X, Y, 0.45, 0.24, 0.17, 0.14, c).box(X, Y, 0.45, 0.05, 0.175, 0.145, '#f4efe4').box(X, Y + 0.17, 0.45, 0.12, 0.05, 0.05, '#f4efe4'); else S.ball(X, Y + 0.11, 0.45, 0.11, c).cyl(X, Y + 0.2, 0.45, 0.02, 0.03, 0.12, '#e3b34a'); }
  }
  // --- Café mit Tischen (Bank) bzw. Eingangsteppich und Palmen (Casino)
  const kuebel = (X, Z, s = 1) => { S.box(X, 0, Z, 0.95 * s, 0.6, 0.95 * s, '#8d857a').box(X, 0.6, Z, 0.8 * s, 0.05, 0.8 * s, '#3a2a1d'); for (let i = 0; i < 5; i++) S.ball(X + Math.cos(i * 1.26) * 0.24 * s, 0.95 + (i % 2) * 0.18, Z + Math.sin(i * 1.26) * 0.24 * s, 0.34 * s, i % 2 ? '#3f7d3a' : '#54964a'); };
  if (bank) for (const X of [-40, -37.4, -34.8]) { S.cyl(X, 0, 3.1, 0.24, 0.24, 0.03, '#2b2d31').cyl(X, 0, 3.1, 0.04, 0.04, 0.74, '#2b2d31').cyl(X, 0.74, 3.1, 0.45, 0.45, 0.04, '#e9e2d3', 18); for (const s of [-1, 1]) S.box(X + s * 0.78, 0.44, 3.1, 0.42, 0.05, 0.42, '#a5673a').box(X + s * 0.97, 0.49, 3.1, 0.05, 0.45, 0.42, '#a5673a').box(X + s * 0.78, 0, 3.1, 0.08, 0.44, 0.08, '#2b2d31'); S.cyl(X, 0.78, 3.1, 0.03, 0.03, 1.5, '#d8d2c4').put(new T.ConeGeometry(1.35, 0.5, 8), X < -39 || X > -36 ? '#b5403a' : '#f4efe4', X, 2.45, 3.1); }
  if (casino) { S.box(0, 0.012, 4.3, 5, 0.03, 8.2, '#a01030'); for (const s of [-1, 1]) { S.box(s * 2.55, 0.012, 4.3, 0.12, 0.04, 8.2, '#e3b34a'); for (let i = 0; i < 4; i++) S.cyl(s * 2.8, 0, 2 + i * 1.8, 0.05, 0.05, 1, '#e3b34a').ball(s * 2.8, 1.03, 2 + i * 1.8, 0.08, '#ffe09a').box(s * 2.8, 0.8, 2.9 + i * 1.8, 0.05, 0.06, i < 3 ? 1.8 : 0.01, '#8c1028'); } }
  // --- Vorplatz: Laternen, Bänke, Mülleimer, Fahnen, Pflanzkübel
  for (const X of [-31, -12, 12, 31]) { S.cyl(X, 0, 5.2, 0.13, 0.08, 4.6, '#23272e').cyl(X, 0, 5.2, 0.24, 0.2, 0.4, '#23272e').box(X, 4.55, 5.2, 1.5, 0.08, 0.08, '#23272e'); for (const s of [-1, 1]) LI.ball(X + s * 0.7, 4.42, 5.2, 0.2, '#ffe9bd'); }
  for (const X of [-8.6, 8.6]) { for (let i = 0; i < 4; i++) S.box(X, 0.44, 4.2 + i * 0.13, 2.1, 0.05, 0.1, '#a5743f'); for (let i = 0; i < 3; i++) S.box(X, 0.6 + i * 0.15, 4.12, 2.1, 0.1, 0.05, '#a5743f'); for (const s of [-0.85, 0.85]) S.box(X + s, 0, 4.38, 0.08, 0.95, 0.5, '#23272e'); S.cyl(X + 1.6, 0, 4.3, 0.24, 0.27, 0.85, '#3d5147').cyl(X + 1.6, 0.85, 4.3, 0.29, 0.29, 0.07, '#23272e'); }
  for (const X of [-half + 1.2, half - 1.2]) kuebel(X, 4.6); for (const s of [-1, 1]) kuebel(s * (casino ? 4.2 : 3.6), 3.6, 0.8);
  if (!casino) for (const X of [-5.8, 5.8]) { S.cyl(X, 0, 6, 0.09, 0.05, 9, '#dfe3e8').ball(X, 9.05, 6, 0.13, '#e3b34a'); for (let i = 0; i < 8; i++) S.box(X + 0.14 + i * 0.28, 7.2 + Math.sin(i * 0.9) * 0.05, 6 + Math.sin(i * 0.9 + X) * 0.16, 0.29, 1.5, 0.03, bank ? (i % 8 < 3 ? '#23324a' : '#e3b34a') : '#7a1028'); }
  else for (const X of [-29, -10, 10, 29]) { S.cyl(X, 0, 5.4, 0.26, 0.16, 6.4, '#8a6f4e', 8); for (let i = 0; i < 9; i++) { const a = i * 0.698, g = new T.BoxGeometry(0.5, 0.05, 2.6).translate(0, 0, 1.3).rotateX(0.42); S.put(g, i % 2 ? '#4f8a35' : '#3f7a2e', X, 6.4, 5.4, a); } }
  // --- Schauseite: hohe Fenster zwischen den Säulen, darüber Rollladenkästen (Rollläden fahren bei Alarm herunter)
  const fw = p.w > 40 ? 3 : 2.6, wins = []; for (let X = 5.6; X < half - 1.8; X += fw + 1.7) wins.push(-X, X);
  for (const X of wins) { GL.box(X, 0.9, 0.06, fw, 3.4, 0.12, '#1d3a50'); S.box(X, 0.72, 0.12, fw + 0.3, 0.18, 0.3, '#cbb98f').box(X, 4.3, 0.12, fw + 0.3, 0.4, 0.42, '#6e7681').box(X, 0.9, 0.14, 0.07, 3.4, 0.05, '#cbb98f').box(X, 2.6, 0.14, fw, 0.07, 0.05, '#cbb98f'); LI.box(X, 3.95, 0.13, fw * 0.9, 0.05, 0.03, '#ffd79a'); for (let i = 0; i < 12; i++) SH.box(X, -0.3 * (i + 1), 0.24, fw + 0.12, 0.27, 0.05, i % 2 ? '#8b939d' : '#a3abb5'); }
  if (bank) {   // zwei Geldautomaten neben dem Eingang
    for (const X of [-14.4, -12.6]) { S.box(X, 0, 0.55, 1.2, 2.5, 0.8, '#23324a').box(X, 0.95, 0.98, 0.9, 0.08, 0.22, '#aeb5bf').box(X, 2.5, 0.6, 1.3, 0.1, 1.1, '#e3b34a'); LI.box(X, 1.35, 0.96, 0.7, 0.45, 0.02, '#7fd8ff').box(X, 0.8, 0.96, 0.3, 0.04, 0.02, '#58ff9a'); }
    schild('GELDAUTOMAT 24 H', '#23324a', '#ffd77a', -13.5, 2.85, 0.75, 2.9, 0.42);
  }
  // --- parkende Autos, Parkstreifen
  for (const [X, kind] of PARKER[k]) { auto(S, GL, LI, X, 7, kind, AU); for (const s of [-1, 1]) S.box(X + s * (LAENGE[kind] / 2 + 0.7), 0.008, 7, 0.1, 0.012, 2.3, '#f1f1ec'); }
  // --- Gasse hinter dem Haus: Hinterausgang, Container, Kisten, Lampe
  const bz = -p.d; S.box(-half + 4.27, 0, bz - 0.06, 0.16, 2.5, 0.14, '#4b525c').box(-half + 5.73, 0, bz - 0.06, 0.16, 2.5, 0.14, '#4b525c').box(-half + 5, 2.38, bz - 0.06, 1.62, 0.16, 0.14, '#4b525c').box(-half + 5, 2.6, bz - 0.5, 2.2, 0.1, 1, '#4b525c'); LI.box(-half + 5, 2.75, bz - 0.12, 0.9, 0.28, 0.06, '#58ff9a'); schild('NOTAUSGANG', '#0f5a34', '#e8fff0', -half + 5, 3.25, bz - 0.14, 1.9, 0.36, Math.PI);
  for (const [X, c] of [[-half + 10, '#2f6b4a'], [-half + 13, '#3a5f8a'], [half - 6, '#2f6b4a']]) S.box(X, 0.15, bz - 0.85, 2.1, 1.05, 1.15, c).box(X, 1.2, bz - 0.85, 2.2, 0.09, 1.25, '#23272e'); for (let i = 0; i < 5; i++) S.box(half - 10 - i * 0.95, i % 3 === 2 ? 0.62 : 0, bz - 0.6 - (i % 2) * 0.2, 0.8, 0.6, 0.7, i % 2 ? '#b0804a' : '#9a6a3a', i * 0.2);
  // --- Alarmlampen an der Schauseite
  const lampM = new T.MeshBasicMaterial({ color: '#5a1512', toneMapped: false }), lamps = new Sammler(); for (const s of [-1, 1]) lamps.put(new T.SphereGeometry(0.26, 12, 8), '#ffffff', s * 2.95, 4.75, 0.3);
  if (AU.echt) { const m = autoLack(); for (const [g, c, x, z] of AU.echt) { const q = new T.InstancedMesh(g, m, 1); q.setMatrixAt(0, new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(x, 0, z)); q.setColorAt(0, new T.Color(c)); q.castShadow = q.receiveShadow = true; G.add(q); } }
  G.add(S.mesh(fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), 'stadt', null, { m: 2.2, r: 1.2 })), GL.mesh(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.55, envMapIntensity: 1.4 }), false), AU.mesh(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.3, envMapIntensity: 1.2 })), LI.mesh(new T.MeshBasicMaterial({ vertexColors: true }), false), lamps.mesh(lampM, false));
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; G.add(new T.Mesh(mergeGeometries(quads), new T.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.35 })));
  const sh = SH.mesh(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.4 }), false); sh.position.y = 4.4; sh.scale.y = 0.02; G.add(sh);
  // zu: 0 = offen, 1 = Rollläden ganz unten; an = Alarmlampe
  p.zu = (v, an = false) => { sh.scale.y = Math.max(0.02, v); sh.visible = v > 0.01; lampM.color.set(an ? '#ff2a1c' : '#5a1512'); if (an) lampM.color.multiplyScalar(3); }; p.zu(0);
  G.position.set(p.x, 0, p.z); return G;
}

// Passanten beim Coup: laufen vorbei, stehen am Automaten, sitzen im Café. Bei Alarm rennen manche weg, andere bleiben stehen und schauen.
export class Passanten {
  constructor(coup) {
    this.c = coup; const k = coup.c.id, low = coup.p.game.settings.data.graphics.quality === 'low', g = this.group = new T.Group(); g.position.set(coup.place.x, 0, coup.place.z); coup.group.add(g); this.list = []; this.frame = 0; this.zuK = 0;
    const add = (x, z, yaw, pose, o = {}) => { const n = this.list.length, f = buildFigure(person(n * 4 + 1 + coup.level * 3, o.kind || 'draussen', o.sit || n % 2 === 0)); f.root.position.set(x, o.y || 0, z); f.root.rotation.y = yaw; g.add(f.root); for (let i = 0; i < 12; i++) f.animate(0.05, 0, pose); this.list.push({ f, x, z, yaw, y: o.y || 0, pose, v: 0, walk: o.walk, wait: n * 0.7, sit: o.sit, kind: o.kind, n, acc: 0, st: 'da' }); };
    add(3.1, 1.5, 0, null, { kind: 'guard' });   // Türsteher
    if (k === 'bank') { add(-14.4, 1.75, Math.PI, 'type'); add(-12.7, 2.9, Math.PI, null); add(-40.78, 3.1, Math.PI / 2, 'play', { sit: true, y: -0.03 }); add(-36.62, 3.1, -Math.PI / 2, 'play', { sit: true, y: -0.03 }); }
    if (k === 'juwelier') { add(-24, 1.3, Math.PI, 'point'); add(-22.9, 1.5, Math.PI + 0.3, 'talk'); }
    if (k === 'casino') { add(-3.4, 5.2, 1, 'talk'); add(-2.3, 6, -2.2, 'talk'); add(4.4, 5.6, -1.2, 'drink'); }
    for (let i = 0; i < (low ? 2 : 5); i++) { const s = i % 2 ? 1 : -1, z = 2.75 + (i % 3) * 0.55; add(s * (10 + i * 6), z, s > 0 ? -Math.PI / 2 : Math.PI / 2, null, { walk: s }); }
  }
  alarm() { for (const q of this.list) { if (q.st !== 'da') continue; q.st = q.kind ? 'wache' : q.n % 3 === 0 ? 'flucht' : 'schau'; q.t = 0.3 + (q.n % 5) * 0.25; q.zx = (q.n % 2 ? 1 : -1) * (7.5 + (q.n * 1.7) % 5); q.zz = 5.5 - (q.n % 3) * 0.8; q.y = 0; } }
  ruhe() { for (const q of this.list) if (q.st !== 'da' && q.walk) q.st = 'da'; }
  update(dt) {
    const C = this.c, P = C.p, cam = P.game.camera.position, on = C.alarm; this.frame++;
    // Rollläden und Alarmlampen
    this.zuK = Math.max(0, Math.min(1, this.zuK + dt * (on ? 0.45 : -0.5))); C.place.zu?.(this.zuK, on && Math.sin(C.time * 9) > 0);
    const d0 = Math.hypot(cam.x - C.place.x, cam.z - C.place.z - 5); this.group.visible = !C.inside && d0 < 130; if (!this.group.visible) return;
    const car = P.player.physics, vx = car.position.x - C.place.x, vz = car.position.z - C.place.z, fast = P.driving && Math.abs(car.speed) > 3;
    for (const q of this.list) {
      let v = 0, pose = q.pose, tx = null, tz = 0;
      if (q.st === 'flucht') { q.t -= dt; if (q.t > 0) pose = 'cower'; else { v = 4.8; pose = 'panic'; tx = q.x + (q.x < 0 ? -9 : 9); tz = 3.4; if (Math.abs(q.x) > 41) { q.f.root.visible = false; q.st = 'weg'; } } }
      else if (q.st === 'schau') { q.t -= dt; if (q.t > 0) pose = 'cower'; else if (Math.hypot(q.zx - q.x, q.zz - q.z) > 0.4) { v = 2.6; pose = null; tx = q.zx; tz = q.zz; } else { q.yaw += wrap(Math.atan2(-q.x, -q.z) - q.yaw) * Math.min(1, dt * 4); pose = ['point', 'talk', 'lookup', 'talk'][q.n % 4]; } }
      else if (q.st === 'wache') { pose = 'handsUp'; }
      else if (q.st === 'weg') continue;
      else if (q.walk) { v = 1.15 + (q.n % 3) * 0.12; pose = null; if (Math.abs(q.x) > 41 && Math.sign(q.x) === q.walk) q.walk *= -1; tx = q.x + q.walk * 4; tz = 2.75 + (q.n % 3) * 0.55; }
      // Auto kommt: zur Hauswand springen
      const ax = q.x - vx, az = q.z - vz; if (fast && Math.hypot(ax, az) < 6) { v = 5; pose = 'panic'; tx = q.x + Math.sign(ax || 1) * 3; tz = 1.1; q.sit = false; if (q.y < 0) q.y = 0; }
      if (tx != null) { const a = Math.atan2(tx - q.x, tz - q.z); q.yaw += wrap(a - q.yaw) * Math.min(1, dt * 7); q.v += (v - q.v) * Math.min(1, dt * 5); q.x += Math.sin(a) * q.v * dt; q.z = Math.max(0.8, q.z + Math.cos(a) * q.v * dt); v = q.v; } else q.v = 0;
      q.f.root.position.set(q.x, q.y, q.z); q.f.root.rotation.y = q.yaw; q.acc += dt; const d = Math.hypot(q.x + C.place.x - cam.x, q.z + C.place.z - cam.z);
      if (d < 22 || (this.frame + q.n) % (d < 50 ? 2 : 5) === 0) { q.f.animate(q.acc, v, pose); q.acc = 0; }
    }
  }
}
