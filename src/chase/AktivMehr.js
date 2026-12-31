import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildFigure, person, fotoNachFarbe } from './Figure.js?v=20261231134320';
import { Tricks } from './Tricks.js?v=20261231134320';
import { fotoStoff } from '../utils/foto.js?v=20261231134320';
const ZIP_FOTO = { '#8a6a45': 'bretter', '#6f6a62': 'fels', '#3a3f4a': 'fabrikblech' };
import { writeSave } from '../utils/storage.js?v=20261231134320';

// Zweiter Teil der Aktivitäten: Pizza, Straßenrennen, Kart, Skatepark, Zipline, goldene Helme und Tagesaufträge.
const T = THREE, V = new T.Vector3(), PI = Math.PI;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), klemm = (x, a, b) => Math.max(a, Math.min(b, x)), komma = (x) => x.toFixed(1).replace('.', ',');
const zeit = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
export const bunt = (g, c) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); const q = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = q.r; a[i + 1] = q.g; a[i + 2] = q.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
const bx = (x, y, z, w, h, d, c, ry = 0) => bunt(new T.BoxGeometry(w, h, d).rotateY(ry).translate(x, y + h / 2, z), c), cy = (x, y, z, a, b, h, c, n = 12) => bunt(new T.CylinderGeometry(a, b, h, n).translate(x, y + h / 2, z), c);

export const MEHR = [
  { id: 'pizza', icon: '🍕', name: 'Pizza ausliefern', col: '#ff5a3c', weg: [-100, -60], text: 'Pizza ausliefern' },
  { id: 'rennen', icon: '🏁', name: 'Straßenrennen', col: '#ffffff', weg: [100, 40], text: 'Straßenrennen fahren' },
  { id: 'kart', icon: '🛞', name: 'Kartbahn', col: '#ff2e55', text: 'Kart fahren' },
  { id: 'skate', icon: '🛹', name: 'Skatepark', col: '#b45bff', text: 'Skateboard fahren' },
  { id: 'zip', icon: '🚡', name: 'Aussicht und Zipline', col: '#5affa0', weg: [450, -330], text: 'Auf den Berg' },
];

// ------------------------------------------------------------ Kartbahn
const KA = { x: 795, z: 318, hx: 46, hz: 27 };
const KB = (() => {
  const c = new T.CatmullRomCurve3([[-36, -6], [-36, 11], [-26, 19], [-14, 15], [-8, 3], [3, -1], [12, 8], [20, 18], [32, 17], [37, 4], [32, -10], [18, -13], [2, -17], [-14, -15], [-27, -19]].map(([x, z]) => new T.Vector3(x, 0, z)), true, 'catmullrom', 0.5); c.arcLengthDivisions = 900; const len = c.getLength(), n = Math.round(len / 1.5), P = c.getSpacedPoints(n).slice(0, n).map((p) => ({ x: p.x, z: p.z }));
  P.forEach((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.dx = (b.x - a.x) / l; p.dz = (b.z - a.z) / l; p.yaw = Math.atan2(p.dx, p.dz); });
  P.forEach((p, i) => { p.k = wrap(P[(i + 2) % n].yaw - P[(i + n - 2) % n].yaw) / (4 * len / n); }); return { P, n, len, d: len / n };
})();
const KBREIT = 7, KSTART = Math.round(KB.n * 0.87), KRUNDEN = 3;
const kstelle = (s, lat) => { const { P, n } = KB, f = ((s % n) + n) % n, i = Math.floor(f), u = f - i, a = P[i], b = P[(i + 1) % n]; return { x: KA.x + a.x + (b.x - a.x) * u - a.dz * lat, z: KA.z + a.z + (b.z - a.z) * u + a.dx * lat, yaw: a.yaw + wrap(b.yaw - a.yaw) * u }; };
const KTEMPO = (() => { const { P, n, d } = KB, v = P.map((p) => Math.min(19.5, Math.sqrt(11 / Math.max(0.004, Math.abs(p.k))))); for (let r = 0; r < 2; r++) { for (let i = n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[(i + 1) % n] ** 2 + 2 * 9 * d)); for (let i = 0; i < n; i++) v[(i + 1) % n] = Math.min(v[(i + 1) % n], Math.sqrt(v[i] ** 2 + 2 * 6 * d)); } return v; })();
// Halfpipe: flacher Boden, zwei Viertelkreise
const SK = { flach: 2.6, r: 3.1, w: 10 }, SU = SK.flach + SK.r * PI / 2;
const pipe = (u) => { const a = Math.max(0, Math.abs(u) - SK.flach) / SK.r, s = Math.sign(u) || 1; return a <= 0 ? { x: u, y: 0, a: 0, s } : { x: s * (SK.flach + Math.sin(Math.min(a, PI / 2)) * SK.r), y: SK.r - Math.cos(Math.min(a, PI / 2)) * SK.r, a: Math.min(a, PI / 2), s }; };

// Platz im Stadtplan: Kartbahn im Hafen (Container weg), Halfpipe auf freier Fläche nahe am Strand
export function mehrPlan({ kept, free, solid, cells }, L, grid, roof) {
  const drin = (x, z, r = 0) => Math.abs(x - KA.x) < KA.hx + r && Math.abs(z - KA.z) < KA.hz + r;
  for (const k of ['boxes', 'palms', 'trees', 'sheds']) L[k] = (L[k] || []).filter((o) => !drin(o[0], o[k === 'boxes' ? 2 : 1], k === 'boxes' ? 7 : 2));
  cells(KA.x, KA.z, KA.hx * 2 + 14, KA.hz * 2 + 4, 0, (o) => { if (grid[o] !== 3) { grid[o] = 0; roof[o] = 0; } });
  for (const s of [-1, 1]) solid(KA.x, KA.z + s * KA.hz, KA.hx * 2, 1, 0, 0, 1); solid(KA.x + KA.hx, KA.z, 1, KA.hz * 2, 0, 0, 1); for (const s of [-1, 1]) solid(KA.x - KA.hx, KA.z + s * (KA.hz + 5) / 2, 1, KA.hz - 5, 0, 0, 1);
  L.kart = true; let b = null, bd = 1e9; for (let z = 215; z < 470; z += 6) for (let x = -420; x < 420; x += 6) { const d = Math.hypot(x - 60, z - 420); if (d < bd && !kept(x, z, 13) && free(x, z, 22, 20, 0, 0, 1)) { bd = d; b = [x, z]; } }
  if (b) { const [x, z] = L.skate = b; for (const k of ['trees', 'palms', 'umbrellas']) L[k] = (L[k] || []).filter((o) => Math.abs(o[0] - x) > 13 || Math.abs(o[1] - z) > 12); solid(x, z + 3, 14.6, SK.w, 0, 3.2); solid(x - 6, z - 6, 5, 0.6, 0, 0, 1); solid(x + 6, z - 6, 2.6, 2.6, 0, 0, 1); }
}
export function mehrBauen(city, L) {
  const matt = fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }), 'stadt', 'asphaltneu', { m: 3.4, k: 0.6, r: 0.8 }), glatt = fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: T.DoubleSide }), 'stadt', 'betonrissig', { m: 4, k: 0.5, r: 0.5 }), G = new T.Group(); G.name = 'Freizeit'; const an = (l, m, x, z, schatten = true) => { const q = new T.Mesh(mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g))), m); q.position.set(x, 0, z); q.castShadow = schatten; q.receiveShadow = true; G.add(q); return q; };
  const tafel = (t, bg, fg) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 1024, 160); x.fillStyle = fg; x.font = 'italic 900 112px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 512, 86, 980); const q = new T.CanvasTexture(c); q.colorSpace = T.SRGBColorSpace; q.anisotropy = 8; return new T.MeshBasicMaterial({ map: q }); };
  const band = (P, n, i0, i1, y, c, von = 0, bis = n) => { const p = []; for (let i = von; i < bis; i++) { const a = P[i % n], b = P[(i + 1) % n], q = (o, l) => [o.x - o.dz * l, y, o.z + o.dx * l]; p.push(...q(a, i0), ...q(b, i0), ...q(b, i1), ...q(a, i0), ...q(b, i1), ...q(a, i1)); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return bunt(g, c); };
  if (L.kart) {
    const { P, n } = KB, h = KBREIT / 2, wiese = fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 }), 'stadt', 'gras', { m: 3.2, k: 1, r: 1 }), l = [band(P, n, -h - 1.4, h + 1.4, 0.03, '#8d8f8a'), band(P, n, -h, h, 0.045, '#33363c')];
    for (let i = 0; i < n; i += 1) { const c = i % 2 ? '#e2182c' : '#f4f4f0'; if (Math.abs(P[i].k) > 0.035) for (const s of [-1, 1]) l.push(band(P, n, s * h, s * (h + 0.6), 0.055, c, i, i + 1)); }
    const a = P[KSTART]; for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) l.push(bunt(new T.PlaneGeometry(0.5, 0.5).rotateX(-PI / 2).translate(-3.25 + i * 0.5, 0.06, j * 0.5).rotateY(a.yaw).translate(a.x, 0, a.z), (i + j) % 2 ? '#ffffff' : '#15171c')); an(l, matt, KA.x, KA.z, false);
    an([bunt(new T.PlaneGeometry(KA.hx * 2, KA.hz * 2).rotateX(-PI / 2).translate(0, 0.02, 0), '#7fa860')], wiese, KA.x, KA.z, false);
    // Reifenstapel an den Kurven und am Rand, Zelt, Startbogen
    const f = [], reifen = new T.TorusGeometry(0.3, 0.13, 7, 12).rotateX(PI / 2), M = new T.Matrix4(), R = []; for (let x = -KA.hx; x <= KA.hx; x += 1.3) for (const s of [-1, 1]) R.push([x, s * KA.hz]); for (let z = -KA.hz; z <= KA.hz; z += 1.3) { R.push([KA.hx, z]); if (Math.abs(z) > 5) R.push([-KA.hx, z]); }
    for (let i = 0; i < n; i++) if (Math.abs(P[i].k) > 0.07) { const s = P[i].k > 0 ? 1 : -1, x = P[i].x - P[i].dz * s * (h + 1.9), z = P[i].z + P[i].dx * s * (h + 1.9); if (P.every((q) => Math.hypot(q.x - x, q.z - z) > h + 1.2)) R.push([x, z]); }
    const m = new T.InstancedMesh(reifen, new T.MeshStandardMaterial({ roughness: 0.9 }), R.length * 3); R.forEach(([x, z], i) => { for (let k = 0; k < 3; k++) { m.setMatrixAt(i * 3 + k, M.makeTranslation(KA.x + x, 0.13 + k * 0.25, KA.z + z)); m.setColorAt(i * 3 + k, new T.Color(k === 1 ? ['#e2182c', '#f4f4f0'][Math.floor(i / 2) % 2] : '#1b1d22')); } }); m.castShadow = true; m.computeBoundingSphere(); G.add(m);
    for (const s of [-1, 1]) f.push(cy(s * 4.6, 0, 0, 0.12, 0.12, 4.6, '#23262d').rotateY(a.yaw).translate(a.x, 0, a.z)); f.push(bx(0, 4.5, 0, 9.5, 0.14, 0.2, '#23262d').rotateY(a.yaw).translate(a.x, 0, a.z));
    for (const [x, z] of [[-2.8, -1.8], [2.8, -1.8], [-2.8, 1.8], [2.8, 1.8]]) f.push(cy(-18 + x, 0, 0 + z, 0.06, 0.06, 2.5, '#d8dce2')); f.push(bunt(new T.ConeGeometry(4.4, 1.3, 4).rotateY(PI / 4).scale(1, 1, 0.66).translate(-18, 3.1, 0), '#ff2e55'), bx(-18, 0, 0, 3.6, 0.95, 0.7, '#f4f6fa')); an(f, glatt, KA.x, KA.z);
    const t = new T.Mesh(mergeGeometries([new T.PlaneGeometry(9, 1.4).translate(0, 0, 0.03), new T.PlaneGeometry(9, 1.4).rotateY(PI).translate(0, 0, -0.03)]), tafel('KARTBAHN', '#c4122f', '#ffffff')); t.position.set(KA.x + a.x, 5.3, KA.z + a.z); t.rotation.y = a.yaw; G.add(t); const e = new T.Mesh(t.geometry, t.material); e.position.set(KA.x - KA.hx - 0.3, 4.4, KA.z); e.rotation.y = -PI / 2; G.add(e); an([cy(0, 0, -4.6, 0.12, 0.12, 5, '#23262d'), cy(0, 0, 4.6, 0.12, 0.12, 5, '#23262d')], glatt, KA.x - KA.hx - 0.2, KA.z);
  }
  if (L.skate) {
    const [x, z] = L.skate, z0 = 3, l = [bunt(new T.PlaneGeometry(22, 20).rotateX(-PI / 2).translate(0, 0.02, 0), '#a9aca8')], N = 14; const flaeche = []; for (let i = -N - 4; i < N + 4; i++) { const u = i / (N + 4) * SU, v = (i + 1) / (N + 4) * SU, a = pipe(u), b = pipe(v); for (const [p, q, r] of [[[a.x, a.y, -1], [b.x, b.y, -1], [b.x, b.y, 1]], [[a.x, a.y, -1], [b.x, b.y, 1], [a.x, a.y, 1]]]) flaeche.push(...[p, q, r].flatMap(([X, Y, Z]) => [X, Y + 0.06, z0 + Z * SK.w / 2])); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(flaeche, 3)); g.computeVertexNormals(); const f = [bunt(g, '#c9a878')], R = SK.flach + SK.r;
    for (const s of [-1, 1]) { f.push(bx(s * (R + 0.8), SK.r - 0.08, z0, 1.6, 0.14, SK.w, '#8a6a45'), bunt(new T.CylinderGeometry(0.05, 0.05, SK.w, 10).rotateX(PI / 2).translate(s * R, SK.r + 0.07, z0), '#d8dce2')); for (const k of [-1, 1]) f.push(bx(s * (R + 1.5), 0, z0 + k * (SK.w / 2 - 0.2), 0.14, SK.r + 1.1, 0.14, '#3a3f4a')); f.push(bx(s * (R + 1.5), SK.r + 1, z0, 0.08, 0.08, SK.w - 0.4, '#3a3f4a'), bx(s * (R + 1.5), SK.r + 0.5, z0, 0.06, 0.06, SK.w - 0.4, '#3a3f4a'));
      for (const k of [-1, 1]) { const sh = new T.Shape(); sh.moveTo(s * SK.flach, 0); for (let i = 0; i <= 12; i++) { const q = pipe(s * (SK.flach + i / 12 * SK.r * PI / 2)); sh.lineTo(q.x, q.y); } sh.lineTo(s * (R + 1.6), SK.r); sh.lineTo(s * (R + 1.6), 0); f.push(bunt(new T.ShapeGeometry(sh).translate(0, 0, z0 + k * SK.w / 2), ['#b45bff', '#19c3ff'][(k + 1) / 2])); } f.push(bx(s * (R + 1.6), 0, z0, 0.06, SK.r, SK.w, '#5b3f8f')); }
    f.push(bx(-6, 0.42, -6, 5, 0.08, 0.1, '#ff8a1e'), bx(-8, 0, -6, 0.1, 0.42, 0.1, '#3a3f4a'), bx(-4, 0, -6, 0.1, 0.42, 0.1, '#3a3f4a'), bx(6, 0, -6, 2.6, 0.45, 2.6, '#6d7480'), bx(6, 0.45, -7.25, 2.6, 0.06, 0.1, '#ffd23a')); an(l, matt, x, z, false); an(f, glatt, x, z);
    const t = new T.Mesh(mergeGeometries([new T.PlaneGeometry(7, 1.1).translate(0, 0, 0.03), new T.PlaneGeometry(7, 1.1).rotateY(PI).translate(0, 0, -0.03)]), tafel('SKATEPARK', '#3a1c71', '#ffd23a')); t.position.set(x, SK.r + 2.1, z + z0 + SK.w / 2); t.rotation.y = PI; G.add(t); an([cy(-3.3, SK.r * 0, z0 + SK.w / 2, 0.07, 0.07, SK.r + 2.6, '#3a3f4a'), cy(3.3, 0, z0 + SK.w / 2, 0.07, 0.07, SK.r + 2.6, '#3a3f4a')], glatt, x, z);
  }
  city.group.add(G); city.freizeit = { kart: !!L.kart, skate: L.skate || null, G, baeume: L.pines };
}

// ------------------------------------------------------------ Pizza: so viele Lieferungen wie möglich, jede bringt Zeit
export class Pizza {
  constructor(A) { this.A = A; this.P = A.P; }
  los() {
    const P = this.P, C = P.crew, o = this.A.W.orte.find((q) => q.id === 'pizza'), q = P.city.nearest(o.x, o.z), a = P.city.net.at(q.e, q.s, -2.6); this.car = C.klau.neu(0, new T.Color('#d8261c'), a.x, a.z, a.yaw);
    if (!this.box) { const g = [bx(0, 0, 0, 0.62, 0.36, 0.62, '#f4f1e8'), bx(0, 0.12, 0, 0.64, 0.1, 0.64, '#d8261c'), bx(0, 0.36, 0, 0.66, 0.05, 0.66, '#d8261c')]; this.box = new T.Mesh(mergeGeometries(g), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); this.gast = [5, 9, 14, 21].map((k, i) => { const f = buildFigure(person(k, 'guest', i % 2 === 1)); f.root.visible = false; this.A.group.add(f.root); return f; }); }
    this.car.body.add(this.box); this.box.position.set(0, this.car.roofY - 0.04, -0.25); C.enterCar(this.car); this.rest = 14; this.n = 0; this.coins = 0; this.neu(); P.banner('HEISSE PIZZA', 'Bring sie zu den Leuten, bevor die Zeit um ist', 3);
  }
  neu() { const z = this.A.spiele.taxi.platz.call(this, 130, 420), f = this.f = this.gast[this.n % 4]; f.root.visible = true; f.root.position.set(z.x, 0, z.z); this.rest += 5 + this.A.spiele.taxi.laenge(this.car.physics.position, z) / Math.min(27, 17 + this.n * 0.8); this.A.zielAn(z.x, z.z, 2.6, '#ff5a3c'); }
  action() { return Math.abs(this.car.physics.speed) < 5 && !(this.nah < 12) ? { text: 'Aufhören', go: () => this.schluss() } : { text: '', go() {} }; }
  schluss() { const n = this.n; this.A.fertig(this.rest <= 0 ? 'ZEIT IST UM' : 'FEIERABEND', `${n} Pizzen geliefert`, n, 0); }
  update(dt) {
    const A = this.A, P = this.P, C = P.crew, ph = this.car.physics, r = this.f.root; if (C.mode !== 'car' || C.car !== this.car) { this.schluss(); return; } this.rest -= dt; const d = this.nah = A.zeigPfeil(true, 2.6), p = ph.position; r.rotation.y += wrap(Math.atan2(p.x - r.position.x, p.z - r.position.z) - r.rotation.y) * Math.min(1, dt * 5); this.f.animate(dt, 0, d < 60 ? 'handsUp' : null);
    if (d < 10 && Math.abs(ph.speed) < 3) { const f = this.f, c = 4 + Math.min(4, Math.floor(this.n / 2)); this.n++; A.punkte = this.n; this.coins += c; A.g.wallet.add(c, 'Pizza'); A.g.audio.coin?.(); A.zaehl('pizza'); P.banner('GELIEFERT!', `+${c} Coins · mehr Zeit`, 1.8); let t = 0; A.spaeter((q) => { t += q; if (this.f === f) return false; f.animate(q, 0, 'clap'); if (t > 5) { f.root.visible = false; return false; } return true; }); this.neu(); }
    A.zeig(zeit(Math.ceil(this.rest)), `Pizzen ${this.n}`, `${Math.round(d)} m`); if (this.rest <= 0) this.schluss();
  }
  weg() { this.box?.removeFromParent(); for (const f of this.gast || []) f.root.visible = false; }
}

// ------------------------------------------------------------ Straßenrennen gegen die Zeit, einmal um die Stadt
const TORE = [[100, 100], [0, 100], [0, 200], [0, 335], [290, 350], [530, 310], [590, 0], [500, -300], [260, -350], [0, -345], [0, -200], [100, -200], [100, -100], [100, 30]];
export class Rennen {
  constructor(A) { this.A = A; this.P = A.P; }
  los() {
    const P = this.P, C = P.crew, S = P.city, o = this.A.W.orte.find((q) => q.id === 'rennen'), q = S.nearest(o.x, o.z), a = S.net.at(q.e, q.s, 0); this.T ||= TORE.map(([x, z]) => { const n = S.nearest(x, z), p = S.net.at(n.e, n.s, 0); return [p.x, p.z]; });
    const m = {}, r = S.net.route(a.x, a.z, ...this.T[0], 20, m), yaw = Math.abs(wrap(a.yaw - Math.atan2(r.x - a.x, r.z - a.z))) < PI / 2 ? a.yaw : a.yaw + PI; this.car = this.A.auto && !this.A.auto.isBoat ? this.A.auto : C.klau.neu(6, new T.Color('#1f6fe0'), a.x, a.z, yaw); this.car.physics.reset(V.set(a.x, 0, a.z), yaw); C.enterCar(this.car); this.car.frozen = true; this.i = 0; this.zeit = -3.2; this.zahl = 9; this.ziel(); C.camFirst = true; this.A.g.chase.snap = true;
  }
  ziel() { const t = this.T[this.i]; this.A.zielAn(t[0], t[1], 8, this.i === this.T.length - 1 ? '#5affa0' : '#19e3ff', 0, 16); }
  action() { return Math.abs(this.car.physics.speed) < 5 && this.zeit > 2 ? { text: 'Aufhören', go: () => this.A.ende() } : { text: '', go() {} }; }
  update(dt) {
    const A = this.A, P = this.P, C = P.crew; if (C.mode !== 'car' || C.car !== this.car) { A.ende(); return; } this.zeit += dt;
    if (this.zeit < 0) { const k = Math.ceil(-this.zeit); if (k !== this.zahl && k <= 3) { this.zahl = k; P.banner(String(k), '', 0.8); A.g.audio.coin?.(); } } else if (this.zahl) { this.zahl = 0; this.car.frozen = false; P.banner('LOS!', '', 1); A.g.audio.go?.(); }
    const d = A.zeigPfeil(true, 2.6); if (d < 11) { A.g.audio.coin?.(); this.i++; A.punkte = this.i; if (this.i >= this.T.length) { const s = +this.zeit.toFixed(1); A.fertig('IM ZIEL', `${komma(s)} Sekunden`, s, s < 85 ? 16 : s < 110 ? 11 : 6, true); return; } this.ziel(); }
    A.zeig(`${komma(Math.max(0, this.zeit))} s`, `Tor ${this.i}/${this.T.length}`, A.rekorde.rennen ? `Rekord ${komma(A.rekorde.rennen)} s` : '');
  }
  weg() { this.car.frozen = false; }
}

// ------------------------------------------------------------ Kart: 3 Runden gegen 4 andere
function kartForm(col) {
  const l = [bx(0, 0.1, 0, 0.7, 0.07, 1.7, '#23262d'), bunt(new T.BoxGeometry(0.6, 0.16, 0.55).rotateX(0.35).translate(0, 0.3, 0.95), col), bx(0, 0.1, 1.2, 1.2, 0.16, 0.16, col), bx(0, 0.12, -0.98, 1.24, 0.14, 0.12, '#23262d'), bx(0.6, 0.12, 0.05, 0.22, 0.2, 0.95, col), bx(-0.6, 0.12, 0.05, 0.22, 0.2, 0.95, col), bx(0, 0.17, -0.42, 0.46, 0.08, 0.5, '#15171c'), bunt(new T.BoxGeometry(0.46, 0.5, 0.08).rotateX(-0.2).translate(0, 0.45, -0.68), '#15171c'), bx(0.34, 0.17, -0.72, 0.26, 0.28, 0.34, '#6d7480'), bunt(new T.TorusGeometry(0.15, 0.02, 7, 18).rotateX(-0.7).translate(0, 0.62, 0.32), '#101114'), bunt(new T.CylinderGeometry(0.02, 0.02, 0.4, 8).rotateX(0.75).translate(0, 0.47, 0.46), '#101114')];
  for (const [x, z, r, w] of [[0.6, 0.72, 0.14, 0.15], [-0.6, 0.72, 0.14, 0.15], [0.62, -0.7, 0.16, 0.22], [-0.62, -0.7, 0.16, 0.22]]) l.push(bunt(new T.CylinderGeometry(r, r, w, 18).rotateZ(PI / 2).translate(x, r, z), '#17181c'), bunt(new T.CylinderGeometry(r * 0.5, r * 0.5, w + 0.02, 12).rotateZ(PI / 2).translate(x, r, z), '#d8dce2'));
  const G = new T.Group(), m = new T.Mesh(mergeGeometries(l), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 })); m.castShadow = true; G.add(m); return G;
}
export class Kart {
  constructor(A) { this.A = A; this.P = A.P; this.stelle = kstelle; }
  #fahrer(col, spieler) { const G = kartForm(col), f = buildFigure({ shirt: col, trim: '#ffffff', kind: 'driver' }); f.root.position.set(0, -0.2, -0.42); for (let i = 0; i < 40; i++) f.animate(0.05, 0, 'steer'); G.add(f.root); const helm = new T.Mesh(mergeGeometries([bunt(new T.SphereGeometry(0.17, 18, 14), col), bunt(new T.BoxGeometry(0.24, 0.09, 0.08).translate(0, 0.01, 0.13), '#15171c')]), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.25 })); helm.position.y = 0.1; f.head?.add(helm); G.fig = f; void spieler; return G; }
  los() {
    const P = this.P, C = P.crew; if (!P.city.freizeit?.kart) { P.banner('GERADE NICHT', 'Hier geht es im Moment nicht', 2); return false; }
    if (!this.bots) { this.ich = this.#fahrer(P.game.playerCarInfo().colors?.primary || '#e0342b', true); this.bots = ['#1f6fe0', '#ffc21e', '#22b45e', '#9a4dff'].map((c, k) => { const G = this.#fahrer(c); G.visible = false; this.A.group.add(G); return { G, k: 0.83 + k * 0.045 }; }); }
    const platz = (k) => kstelle(KSTART - 3 - k * 2.6, k % 2 ? 1.5 : -1.5), q = platz(4), car = this.car = C.klau.neu(0, new T.Color('#e0342b'), q.x, q.z, q.yaw), s = car.physics.stats; car.object.remove(car.body); car.body = new T.Group(); car.body.add(this.ich); car.object.add(car.body); s.maxSpeed = 21; s.acceleration *= 1.15; s.grip *= 1.15; car.roofY = 1.1; car.eye = [0, 0.95, -0.35]; car.niceName = 'Kart';
    C.enterCar(car); car.frozen = true; C.camFirst = true; this.A.g.chase.snap = true; this.i = ((KSTART - 3 - 4 * 2.6 | 0) + KB.n) % KB.n; this.weit = -3 - 4 * 2.6; this.runde = 0; this.zeit = 0; this.t = -3.4; this.zahl = 9; this.best = 0; this.anfang = 0; this.aus = 0; this.da = 0; this.endT = 0;
    this.bots.forEach((b, k) => { b.s = KSTART - 3 - (3 - k) * 2.6; b.weit = -3 - (3 - k) * 2.6; b.lat = (3 - k) % 2 ? 1.5 : -1.5; b.v = 0; b.da = 0; b.G.visible = true; this.#setz(b); });
  }
  #setz(b) { const q = kstelle(b.s, b.lat); b.G.position.set(q.x, 0.05, q.z); b.G.rotation.y = q.yaw + (b.dreh || 0); b.x = q.x; b.z = q.z; }
  action() { return Math.abs(this.car.physics.speed) < 4 && this.t > 2 ? { text: 'Aufhören', go: () => this.A.ende() } : { text: '', go() {} }; }
  update(dt) {
    const A = this.A, P = this.P, C = P.crew, car = this.car, ph = car.physics, { P: B, n, d } = KB; if (C.mode !== 'car' || C.car !== car) { A.ende(); return; } this.t += dt; const los = this.t >= 0;
    if (!los) { const k = Math.ceil(-this.t); if (k !== this.zahl && k <= 3) { this.zahl = k; P.banner(String(k), '', 0.8); A.g.audio.coin?.(); } } else if (car.frozen && !this.da) { car.frozen = false; P.banner('LOS!', '', 1); A.g.audio.go?.(); }
    const x = ph.position.x - KA.x, z = ph.position.z - KA.z; let q = 1e9, bi = this.i; for (let k = -8; k <= 10; k++) { const i = (this.i + k + n) % n, e = Math.hypot(B[i].x - x, B[i].z - z); if (e < q) { q = e; bi = i; } }
    if (q < 9) { let dl = bi - this.i; if (dl > n / 2) dl -= n; if (dl < -n / 2) dl += n; this.i = bi; this.weit += dl; this.aus = 0; } else if (los && (this.aus += dt) > 2) { const o = kstelle(this.i, 0); ph.reset(V.set(o.x, 0, o.z), o.yaw); this.aus = 0; C.camFirst = true; P.banner('ZURÜCK AUF DIE STRECKE', '', 1.2); }
    if (q > KBREIT / 2 + 0.8 && Math.abs(ph.speed) > 8) { const f = Math.exp(-1.6 * dt); ph.velocity.multiplyScalar(f); ph.speed *= f; }
    const p = B[this.i], lat = (x - p.x) * -p.dz + (z - p.z) * p.dx, vorn = (b) => this.da ? b.da && b.da < this.da : b.da || b.weit > this.weit;
    if (los) for (const b of this.bots) {
      const i = ((Math.floor(b.s) % n) + n) % n, zug = klemm((this.weit - b.weit) * 0.0022, -0.06, 0.1); let soll = KTEMPO[(i + 2) % n] * (b.k + zug), ziel = Math.sin(b.s * 0.05 + b.k * 60) * 1.3; if (b.da) soll = Math.min(soll, 9);
      for (const o of [...this.bots, this]) { if (o === b) continue; const a = o.weit - b.weit, ol = o === this ? lat : o.lat; if (a > 0 && a < 4 && Math.abs(ol - b.lat) < 1.6) { ziel = ol > 0 ? ol - 2.1 : ol + 2.1; if (a < 2) soll = Math.min(soll, (o === this ? Math.abs(ph.speed) : o.v) * 0.96); } }
      b.v += klemm(soll - b.v, -13 * dt, 6 * dt); b.s += b.v * dt / d; b.weit += b.v * dt / d; b.lat += klemm(klemm(ziel, -2.7, 2.7) - b.lat, -2.4 * dt, 2.4 * dt); b.dreh = KB.P[i].k * 1.6; if (!b.da && b.weit >= KRUNDEN * n) b.da = this.zeit || 0.01; this.#setz(b);
      const dx = ph.position.x - b.x, dz = ph.position.z - b.z, l = Math.hypot(dx, dz); if (l < 1.45 && l > 1e-3) { const t = 1.45 - l; ph.position.x += dx / l * t * 0.7; ph.position.z += dz / l * t * 0.7; const w = (ph.velocity.x - Math.sin(b.G.rotation.y) * b.v) * dx / l + (ph.velocity.z - Math.cos(b.G.rotation.y) * b.v) * dz / l; if (w < 0) { ph.velocity.x -= dx / l * w * 0.8; ph.velocity.z -= dz / l * w * 0.8; b.v *= 0.96; if (w < -3) A.g.audio.crash?.(0.15); } }
    }
    const platz = 1 + this.bots.filter(vorn).length; if (los && !this.da) { this.zeit += dt; const r = Math.floor(this.weit / n); if (r > this.runde) { this.runde = r; const t = this.zeit - this.anfang; this.anfang = this.zeit; if (!this.best || t < this.best) this.best = t; if (r >= KRUNDEN) { this.da = this.zeit; this.platz = platz; this.endT = 2.2; P.banner(platz === 1 ? 'GEWONNEN!' : `PLATZ ${platz}`, `Beste Runde ${komma(this.best)} s`, 2.2); } else P.banner(r === KRUNDEN - 1 ? 'LETZTE RUNDE' : `RUNDE ${r + 1}`, `${komma(t)} s`, 1.4); } }
    A.punkte = Math.min(KRUNDEN, this.runde); A.zeig(`Platz ${this.platz && this.da ? this.platz : platz}/5`, `Runde ${Math.min(KRUNDEN, this.runde + 1)}/${KRUNDEN}`, `${komma(this.zeit)} s`);
    if (this.da && (this.endT -= dt) <= 0) { if (this.platz === 1) A.zaehl('kartsieg'); A.fertig(this.platz === 1 ? 'GEWONNEN!' : `PLATZ ${this.platz}`, `Beste Runde ${komma(this.best)} s`, +this.best.toFixed(1), [16, 11, 8, 5, 4][this.platz - 1], true); }
  }
  weg() { const C = this.P.crew, c = this.car; for (const b of this.bots || []) b.G.visible = false; if (!c) return; c.frozen = false; const war = C.mode === 'car' && C.car === c, w = C.walker.physics; if (war) { C.exitCar(); const o = this.A.W.orte.find((q) => q.id === 'kart'); w.reset(V.set(o.x, 0, o.z), PI / 2); C.lastX = o.x; C.lastZ = o.z; C.camYaw = PI / 2; C.camFirst = true; const a = [...C.fleet].reverse().find((f) => f !== c && !f.geklaut); if (a) C.car = a; } if (C.car !== c && C.fleet.includes(c)) C.klau.frei(c); this.car = null; }
}

// ------------------------------------------------------------ Skaten in der Halfpipe: Schwung holen und Tricks stehen
export class Skate {
  constructor(A) { this.A = A; this.P = A.P; this.oben = false; this.dist = 10.5; this.tricks = new Tricks(0.85, 0.62); }
  los() {
    const P = this.P, C = P.crew, s = P.city.freizeit?.skate; if (!s) { P.banner('GERADE NICHT', 'Hier geht es im Moment nicht', 2); return false; }
    if (!this.brett) { this.brett = new T.Mesh(mergeGeometries([bx(0, 0.09, 0, 0.8, 0.025, 0.22, '#b45bff'), bunt(new T.BoxGeometry(0.17, 0.025, 0.22).rotateZ(0.4).translate(0.46, 0.13, 0), '#b45bff'), bunt(new T.BoxGeometry(0.17, 0.025, 0.22).rotateZ(-0.4).translate(-0.46, 0.13, 0), '#b45bff'), ...[[0.27, 0.09], [0.27, -0.09], [-0.27, 0.09], [-0.27, -0.09]].map(([x, z]) => bunt(new T.CylinderGeometry(0.04, 0.04, 0.05, 12).rotateX(PI / 2).translate(x, 0.04, z), '#ffffff'))]), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); this.brett.castShadow = true; this.A.group.add(this.brett); }
    this.oben = true; this.brett.visible = true; this.rest = 60; this.u = -SU + 0.02; this.v = 1; this.luft = false; this.y = 0; this.vy = 0; this.sturz = 0; this.tricks.reset(); this.z = s[1] + 3; this.x0 = s[0]; C.camYaw = 0; C.camPitch = 0.12; C.camFirst = true; P.banner('HALFPIPE', C.touch ? 'Unten SPRUNG tippen = Schwung · in der Luft Joystick = Tricks' : 'Unten Leertaste = Schwung · in der Luft W/S Salto, A/D drehen', 4);
  }
  action() { return { text: 'Aufhören', go: () => this.schluss() }; }
  lenk(dt) {
    const P = this.P, C = P.crew, W = C.walker, w = W.physics; if (P.game.paused) return; dt = Math.min(dt, 0.04); const i = P.game.input, K = P.karte?.offen ? { fwd: 0, side: 0 } : C.keys(), sp = i.keys.has('Space') || i.virtual.has('jump'); this.sturz = Math.max(0, this.sturz - dt);
    if (this.luft) {
      this.vy -= 9.8 * dt; this.y += this.vy * dt; const rest = (this.vy + Math.sqrt(Math.max(0, this.vy * this.vy + 19.6 * this.y))) / 9.8; this.lt += dt; if (this.sturz <= 0) { const g = this.tricks.busy || rest > 0.8, d = this.tricks.busy || rest > 0.6; this.tricks.tick(dt, g ? K.fwd : 0, d ? -K.side : 0, rest); }
      if (this.y <= 0 && this.vy < 0) { this.luft = false; this.y = 0; const t = this.tricks.land(), s = Math.sign(this.u); this.u = s * (SU - 0.01); this.v = -s * Math.min(12, Math.abs(this.vy)); if (t.crash) { this.sturz = 1.2; this.v *= 0.35; this.serie = 0; this.A.g.audio.crash?.(0.3); P.banner('MITTEN IN DER DREHUNG!', 'Früher anfangen, dann schaffst du es', 1.4); } else if (t.pts) { this.serie = (this.serie || 0) + 1; const n = Math.round(t.pts / 10 * (1 + Math.min(4, this.serie - 1) * 0.25)); this.A.punkte += n; this.A.g.audio.coin?.(); P.banner(`${t.name}!`, `+${n}${this.serie > 1 ? ` · ${this.serie} hintereinander` : ''}`, 1.2); } }
    } else {
      const q = pipe(this.u); this.v -= Math.sin(q.a) * q.s * 9.8 * dt; this.v *= Math.exp(-dt * 0.05); if (q.a <= 0 && !this.pump && sp && !this.spw && this.sturz <= 0) { this.pump = true; this.v += Math.sign(this.v) * Math.max(0.25, 1.9 - Math.abs(this.v) * 0.09); this.A.g.audio.wusch?.(0.35); } if (q.a > 0.3) this.pump = false; if (Math.abs(this.v) < 7.9 && q.a <= 0) this.v = Math.sign(this.v || 1) * Math.max(Math.abs(this.v), 7.6);
      this.v = klemm(this.v, -12.4, 12.4); this.u += this.v * dt; if (Math.abs(this.u) >= SU) { const s = Math.sign(this.u); if (Math.abs(this.v) > 1.6) { this.luft = true; this.lt = 0; this.vy = Math.abs(this.v); this.y = 0.01; this.tricks.start(K.fwd, -K.side, false); } else this.v = -s * 0.5; this.u = s * SU; }
    }
    this.spw = sp; const q = pipe(this.u), nx = -Math.sin(q.a) * q.s, ny = Math.cos(q.a), aus = this.luft ? 0.12 * q.s * Math.min(1, this.lt * 4) : 0, x = this.x0 + q.x - aus + nx * 0.06, y = q.y + this.y + ny * 0.06; w.position.set(x, y, this.z); w.velocity.set(this.v, 0, 0); w.speed = 0; w.yaw = 0; C.lastX = this.x0; C.lastZ = this.z - 9.5; C.jy = 0; C.vy = 0; C.camYaw += wrap(0 - C.camYaw) * Math.min(1, dt * 2);
    const pose = this.sturz > 0.2 ? 'flail' : this.luft ? (this.tricks.busy ? 'grab' : 'jump') : 'crouch'; C.pose = pose; W.fig.animate(dt, 0, pose); const O = W.object, k = q.s * q.a, f = this.tricks.flip * -Math.sign(this.u || 1), d = this.tricks.spin; O.position.set(x, y, this.z); this.dreh = (this.dreh || 0) + (k - (this.dreh || 0)) * Math.min(1, dt * 14);
    // Neigung mit der Rampe, Salto um die Mitte vom Körper, Drehung um die Hochachse
    const m = this.M ||= new T.Matrix4(), e = this.E ||= new T.Euler(), h = 0.75; e.set(0, 0, this.dreh); O.quaternion.setFromEuler(e); this.Q ||= new T.Quaternion(); O.quaternion.multiply(this.Q.setFromAxisAngle(V.set(0, 0, 1), f)).multiply(this.Q.setFromAxisAngle(V.set(0, 1, 0), d)); V.set(0, h, 0).applyQuaternion(O.quaternion); const v2 = (this.V2 ||= new T.Vector3()).set(-Math.sin(this.dreh) * h, Math.cos(this.dreh) * h, 0); O.position.add(v2).sub(V); void m; this.brett.position.copy(O.position); this.brett.quaternion.copy(O.quaternion);
  }
  update(dt) { const A = this.A; if (this.P.crew.mode !== 'foot') { A.ende(); return; } this.rest -= dt; A.zeig(`${A.punkte} Punkte`, zeit(Math.ceil(this.rest)), A.rekorde.skate ? `Rekord ${A.rekorde.skate}` : ''); if (this.rest <= 0 && !this.luft) this.schluss(); }
  schluss() { const n = this.A.punkte; this.A.fertig('GUT GESKATET', `${n} Punkte`, n, Math.min(16, Math.round(n / 22))); }
  weg() { this.oben = false; this.brett && (this.brett.visible = false); const C = this.P.crew, w = C.walker.physics, o = this.A.W.orte.find((q) => q.id === 'skate'); C.walker.object.rotation.set(0, 0, 0); w.reset(V.set(o.x, 0, o.z), 0); C.lastX = o.x; C.lastZ = o.z; C.camFirst = true; }
}

// ------------------------------------------------------------ Aussicht und Zipline vom Berg in die Stadt
export class Zip {
  constructor(A) { this.A = A; this.P = A.P; this.oben = false; this.dist = 5.2; }
  plan() {
    if (this.k !== undefined) return this.k; const C = this.P.city, B = [], max = (x, z, r) => { let m = C.roofAt(x, z); for (let k = 0; k < 12; k++) for (const f of [0.5, 1]) m = Math.max(m, C.roofAt(x + Math.cos(k * 0.524) * r * f, z + Math.sin(k * 0.524) * r * f)); return m; };
    // eine Kuppe suchen: hoch, und rundherum nichts Höheres (sonst steckt die Plattform im Fels)
    for (let x = 300; x <= 520; x += 5) for (let z = -640; z <= -400; z += 5) { const y = C.roofAt(x, z); if (y < 45 || (C.freizeit?.baeume || []).some(([a, b]) => Math.abs(a - x) < 8 && Math.abs(b - z) < 8)) continue; const h = max(x, z, 4.6), um = max(x, z, 11); B.push([h - 4 * Math.max(0, um - h) - Math.hypot(x - 420, z + 480) * 0.15, x, z, h]); } B.sort((a, b) => b[0] - a[0]);
    const frei = (x, z) => [0, 3, 6].every((r) => { for (let k = 0; k < 8; k++) { const a = x + Math.cos(k * 0.785) * r, b = z + Math.sin(k * 0.785) * r; if (!C.isFree(a, b, 0.5) || C.sample(C.roadF, a, b) > -0.5) return false; } return true; }); let best = null;
    for (const [, x, z, h] of B.slice(0, 6)) for (let zz = -275; zz <= -215; zz += 6) for (let xx = 230; xx <= 520; xx += 10) { if (!frei(xx, zz)) continue; const d = Math.hypot(xx - x, zz - z), y0 = h + 4.2, y1 = 3.4; let ok = true; for (let t = 0.05; t < 0.98 && ok; t += 0.02) { const y = y0 + (y1 - y0) * t - Math.sin(t * PI) * d * 0.018 - 3; if (C.roofAt(x + (xx - x) * t, z + (zz - z) * t) > y) ok = false; } if (ok && (!best || d < best.d)) best = { x, z, h, xx, zz, y0, y1, d }; }
    return (this.k = best);
  }
  punkt(t) { const k = this.k; return V.set(k.x + (k.xx - k.x) * t, k.y0 + (k.y1 - k.y0) * t - Math.sin(t * PI) * k.d * 0.018, k.z + (k.zz - k.z) * t); }
  #bau() {
    if (this.G) return; this.P.city.moebelWeg?.(this.k.xx, this.k.zz, 9);   /* keine Büsche auf dem Landeplatz */ const k = this.k, G = this.G = new T.Group(), m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: T.DoubleSide }), w = Math.atan2(k.xx - k.x, k.zz - k.z), l = [bx(0, -0.2, 0, 7, 0.22, 6, '#8a6a45'), bx(0, -9, 0, 5.4, 8.8, 4.4, '#6f6a62'), bx(-1.6, 0, 1.9, 0.16, 4.5, 0.16, '#3a3f4a'), bx(1.6, 0, 1.9, 0.16, 4.5, 0.16, '#3a3f4a'), bx(0, 4.3, 1.9, 3.5, 0.18, 0.18, '#3a3f4a')];
    for (const [x, z, a, b] of [[-3.4, 0, 0.08, 6], [3.4, 0, 0.08, 6], [0, -2.9, 6.8, 0.08], [-2.5, 2.9, 1.8, 0.08], [2.5, 2.9, 1.8, 0.08]]) for (const y of [0.55, 1.05]) l.push(bx(x, y, z, a, 0.07, b, '#d8dce2')); for (const x of [-3.4, 0, 3.4]) l.push(bx(x, 0, -2.9, 0.09, 1.1, 0.09, '#d8dce2')); for (const x of [-3.4, 3.4]) l.push(bx(x, 0, 2.9, 0.09, 1.1, 0.09, '#d8dce2'));
    l.push(cy(-2.6, 0, 1.6, 0.06, 0.09, 1.2, '#3a3f4a'), bunt(new T.CylinderGeometry(0.09, 0.13, 0.55, 14).rotateX(PI / 2).translate(-2.6, 1.32, 1.65), '#2a7fc9')); const o = new T.Mesh(fotoNachFarbe(mergeGeometries(l), 'stadt', ZIP_FOTO), fotoStoff(m.clone(), 'stadt', null, { m: 2.2 })); o.position.set(k.x, k.h + 0.2, k.z); o.rotation.y = w; o.castShadow = true; G.add(o);
    const p = []; for (let i = 0; i <= 40; i++) p.push(this.punkt(i / 40).clone()); G.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(p), 80, 0.035, 5), new T.MeshStandardMaterial({ color: '#2a2f3b', roughness: 0.5 }))); const e = new T.Mesh(mergeGeometries([bx(-1.6, 0, 0, 0.18, 3.9, 0.18, '#3a3f4a'), bx(1.6, 0, 0, 0.18, 3.9, 0.18, '#3a3f4a'), bx(0, 3.6, 0, 3.5, 0.2, 0.2, '#3a3f4a'), bunt(new T.CylinderGeometry(2.6, 2.6, 0.04, 28).translate(0, 0.03, -4), '#5affa0')]), m); e.position.set(k.xx, 0, k.zz); e.rotation.y = w; e.castShadow = true; G.add(e);
    // Seilbahn: Station unten, Seil und Kabine
    { const o = this.A.W.orte.find((q) => q.id === 'zip'), ziel = new T.Vector3(k.x - Math.sin(w) * 4.4, k.h + 0.24, k.z - Math.cos(w) * 4.4), s = new T.Vector3(o.x, 0.25, o.z), C = this.P.city; let hoch = 6; for (; hoch < 90; hoch += 4) { let ok = true; for (let t = 0.06; t < 0.95 && ok; t += 0.03) if (C.roofAt(s.x + (ziel.x - s.x) * t, s.z + (ziel.z - s.z) * t) + 5 > s.y + (ziel.y - s.y) * t + Math.sin(t * PI) * hoch) ok = false; if (ok) break; }
      this.bahn = (t, v = new T.Vector3()) => v.lerpVectors(s, ziel, t).setY(s.y + (ziel.y - s.y) * t + Math.sin(t * PI) * hoch); this.bahnW = Math.atan2(ziel.x - s.x, ziel.z - s.z); const L = []; for (let i = 0; i <= 40; i++) L.push(this.bahn(i / 40).add(new T.Vector3(0, 3.6, 0))); G.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(L), 80, 0.045, 5), new T.MeshStandardMaterial({ color: '#2a2f3b', roughness: 0.5 })));
      const kb = [bx(0, -0.12, 0, 2.2, 0.12, 2.4, '#30343d'), bx(0, 2.45, 0, 2.3, 0.14, 2.5, '#c8322a'), bx(0, 2.6, 0, 0.1, 0.95, 0.1, '#3a3f4a'), bx(0, 3.5, 0, 0.2, 0.2, 0.9, '#23262d')]; for (const a of [-1.05, 1.05]) for (const b of [-1.15, 1.15]) kb.push(bx(a, 0, b, 0.09, 2.45, 0.09, '#d8dce2')); for (const a of [-1.05, 1.05]) kb.push(bx(a, 0, 0, 0.06, 0.95, 2.3, '#c8322a'), bx(a, 0.98, 0, 0.09, 0.07, 2.3, '#d8dce2')); for (const b of [-1.15, 1.15]) kb.push(bx(0, 0.55, b, 2.1, 0.06, 0.06, '#d8dce2'), bx(0, 0.98, b, 2.1, 0.07, 0.09, '#d8dce2'));
      this.kabine = new T.Mesh(mergeGeometries(kb), m); this.kabine.castShadow = true; this.kabine.position.copy(s); this.kabine.rotation.y = this.bahnW; G.add(this.kabine); const st = new T.Mesh(mergeGeometries([bx(-1.9, 0, 0, 0.22, 4.4, 0.22, '#3a3f4a'), bx(1.9, 0, 0, 0.22, 4.4, 0.22, '#3a3f4a'), bx(0, 4.2, 0, 4.4, 0.2, 3.4, '#c8322a'), bx(0, 0, 0, 3, 0.1, 3.2, '#8a8f98')]), m); st.position.set(o.x, 0, o.z); st.rotation.y = this.bahnW; st.castShadow = true; G.add(st); }
    this.rolle = new T.Mesh(mergeGeometries([bx(0, -0.06, 0, 0.1, 0.16, 0.34, '#ffd23a'), bx(0, -0.98, 0, 0.03, 0.92, 0.03, '#23262d'), bx(0, -1, 0, 0.55, 0.05, 0.05, '#23262d')]), m); G.add(this.rolle); this.A.group.add(G); this.w = w;
  }
  // Wer selbst auf den Berg läuft, kann oben gleich losfahren
  nah() { const C = this.P.crew, p = C.walker.physics.position, k = this.G && this.k; return k && C.mode === 'foot' && Math.hypot(p.x - k.x, p.z - k.z) < 7 && p.y > k.h - 6 ? { text: 'Auf die Plattform', go: () => { this.direkt = true; this.A.start('zip'); } } : null; }
  sicht() { if (this.G || this.keine) return; const p = this.P.player.physics.position; if (p.z > -120 || p.x < 60) return; if (!this.plan()) { this.keine = true; return; } this.#bau(); }
  los() {
    const P = this.P, C = P.crew, S = P.city; if (!this.plan()) { P.banner('GERADE NICHT', 'Hier geht es im Moment nicht', 2); return false; } this.#bau(); this.oben = true; this.fahrt = false; this.t = 0; this.v = 0; this.zeit = 0; this.G.visible = true; this.alt = S.umkreis; const v = { low: 520, medium: 800 }[S.quality]; if (v) S.umkreis = v;
    this.rolle.position.copy(this.punkt(0.012)); this.rolle.rotation.y = this.w; C.camFirst = true; C.camPitch = 0.12; if (this.direkt) { this.direkt = false; this.hoch = null; this.#oben(); return; }
    this.hoch = 0; C.camYaw = this.bahnW; C.walker.physics.reset(this.bahn(0), this.bahnW); P.banner('SEILBAHN', C.touch ? 'Wisch, um dich umzusehen' : 'Maus = umsehen', 3);
  }
  #oben() { const P = this.P, C = P.crew, k = this.k; this.kabine.position.copy(this.bahn(0)); C.camYaw = this.w; C.walker.physics.reset(V.set(k.x, k.h + 0.2, k.z), this.w); P.banner('SCHÖNE AUSSICHT', C.touch ? 'Wisch, um dich umzusehen · Hand = mit der Zipline runter' : 'Maus = umsehen · F = mit der Zipline runter', 4); }
  action() { return this.hoch != null ? { text: 'Fahrt überspringen', go: () => { this.hoch = 1; } } : this.fahrt ? { text: '', go() {} } : { text: 'Zipline fahren', go: () => { this.fahrt = true; this.v = 4; this.P.crew.camYaw = this.w; this.P.crew.camFirst = false; this.A.g.audio.wusch?.(2); this.P.banner('FESTHALTEN!', this.P.crew.touch ? 'Joystick nach vorn = schneller · zurück = bremsen vor dem Ende' : 'W = schneller · S = bremsen vor dem Ende', 3); } }; }
  lenk(dt) {
    const P = this.P, C = P.crew, W = C.walker, w = W.physics, k = this.k; if (P.game.paused) return; dt = Math.min(dt, 0.05); const K = P.karte?.offen ? { fwd: 0, side: 0 } : C.keys();
    if (this.hoch != null) { this.hoch = Math.min(1, this.hoch + dt / 20); const t = this.hoch, e = t * t * (3 - 2 * t); this.bahn(e, w.position); this.kabine.position.copy(w.position); w.position.y += 0.02; w.yaw += wrap(this.bahnW - w.yaw) * Math.min(1, dt * 4); w.speed = 0; W.fig.animate(dt, 0, null); C.pose = null; if (t >= 1) { this.hoch = null; this.#oben(); C.camPitch = 0.3; } }
    else if (!this.fahrt) { const s = Math.sin(C.camYaw), c = Math.cos(C.camYaw), g = Math.hypot(K.fwd, K.side) > 0.1, mx = s * K.fwd - c * K.side, mz = c * K.fwd + s * K.side; let lx = w.position.x + mx * 2.6 * dt - k.x, lz = w.position.z + mz * 2.6 * dt - k.z; const cw = Math.cos(this.w), sw = Math.sin(this.w), a = klemm(lx * cw - lz * sw, -3, 3), b = klemm(lx * sw + lz * cw, -2.5, 2.5); lx = a * cw + b * sw; lz = -a * sw + b * cw; w.position.set(k.x + lx, k.h + 0.24, k.z + lz); if (g) w.yaw += wrap(Math.atan2(mx, mz) - w.yaw) * Math.min(1, dt * 10); W.fig.animate(dt, g ? 2.6 : 0, null); C.pose = null; w.speed = 0; }
    else {
      const ziel = K.fwd < -0.3 ? 4 : K.fwd > 0.3 ? 31 : 22; this.v += (ziel - this.v) * (1 - Math.exp(-dt * (K.fwd < -0.3 ? 1.5 : 0.55))); this.zeit += dt; this.t += this.v * dt / k.d; const p = this.punkt(Math.min(0.985, 0.012 + this.t)); this.rolle.position.copy(p); w.position.set(p.x, p.y - 3 + Math.sin(this.zeit * 7) * 0.02, p.z); w.yaw = this.w; C.pose = 'handsUp'; W.fig.animate(dt, 0, 'handsUp'); w.speed = 0; C.camYaw += wrap(this.w - C.camYaw) * Math.min(1, dt * 1.2); C.camPitch += (0.18 - C.camPitch) * Math.min(1, dt); if (this.t > 0.965) { this.#da(); return; }
    }
    W.object.position.copy(w.position); W.object.rotation.set(this.fahrt ? -0.12 : 0, w.yaw, 0); C.lastX = w.position.x; C.lastZ = w.position.z; C.jy = 0; C.vy = 0;
  }
  update() { const A = this.A; if (this.P.crew.mode !== 'foot') { A.ende(); return; } if (!this.oben) return; const m = Math.max(0, Math.round((0.965 - this.t) * this.k.d)); A.zeig(this.hoch != null ? 'Seilbahn' : this.fahrt ? `${Math.round(this.v * 3.6)} km/h` : 'Aussicht', this.hoch != null ? `${Math.round(this.P.crew.walker.physics.position.y)} m hoch` : this.fahrt ? `noch ${m} m` : `${Math.round(this.k.h)} m hoch`, A.rekorde.zip ? `Rekord ${komma(A.rekorde.zip)} s` : ''); }
  #da() {
    const P = this.P, C = P.crew, k = this.k, hart = this.v > 13.5, s = +(this.zeit + (hart ? 4 : 0)).toFixed(1); this.oben = false; const w = C.walker.physics, x = k.xx - Math.sin(this.w) * 4, z = k.zz - Math.cos(this.w) * 4; w.reset(V.set(x, P.city.groundAt?.(x, z) || 0, z), this.w); C.lastX = x; C.lastZ = z; C.walker.object.rotation.set(0, this.w, 0); if (hart) { C.down = 1.1; this.A.g.audio.crash?.(0.3); } else C.landT = 0.3; this.A.fertig(hart ? 'ZU SCHNELL!' : 'UNTEN!', `${komma(s)} Sekunden${hart ? ' · 4 davon Strafe' : ''}`, s, hart ? 4 : 9, true);
  }
  weg() { const C = this.P.crew, w = C.walker.physics; this.P.city.umkreis = this.alt; C.walker.object.rotation.set(0, w.yaw, 0); if (this.oben) { this.oben = false; const o = this.A.W.orte.find((q) => q.id === 'zip'); w.reset(V.set(o.x, 0, o.z), 0); C.lastX = o.x; C.lastZ = o.z; C.camFirst = true; } }
}

// ------------------------------------------------------------ 30 goldene Helme, in der ganzen Stadt versteckt
export class Helme {
  constructor(A) {
    this.A = A; this.P = A.P; const S = this.P.city, sv = A.g.save; this.da = new Set((sv.helme ||= []).filter((n) => Number.isInteger(n) && n >= 0 && n < 30)); let q = 20261; const r = () => { q = (q * 16807) % 2147483647; return (q - 1) / 2147483646; }; this.L = [];
    for (let i = 0; i < 3000 && this.L.length < 30; i++) { const e = S.net.randomSpot(14, r), sd = r() < 0.5 ? 1 : -1, a = S.net.at(e.e, e.s, sd * (e.e.w / 2 + 5 + r() * 16)); if (!S.isFree(a.x, a.z, 0.9) || S.waterAt(a.x, a.z) || S.roofAt(a.x, a.z) > 0.8 || this.L.some(([x, z]) => Math.hypot(x - a.x, z - a.z) < 95)) continue; this.L.push([a.x, a.z]); }
    const g = mergeGeometries([bunt(new T.SphereGeometry(0.3, 22, 16, 0, PI * 2, 0, 2.1), '#ffc21e'), bunt(new T.SphereGeometry(0.306, 18, 8, 0.45, 2.24, 1.15, 0.52), '#1b1d22'), bunt(new T.TorusGeometry(0.262, 0.03, 8, 24).rotateX(PI / 2).translate(0, -0.15, 0), '#b8860b')]); this.m = new T.InstancedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.75, emissive: '#5a3a00', emissiveIntensity: 0.7 }), 30); this.m.frustumCulled = false; A.group.add(this.m); this.M = new T.Matrix4(); this.E = new T.Euler(); this.S = new T.Vector3(); this.Q = new T.Quaternion(); this.t = 0;
  }
  update(dt) {
    this.t += dt; const P = this.P, L = this.L, C = P.crew, p = P.player.physics.position, r = C.mode === 'foot' ? 1.5 : C.mode === 'car' ? 2.7 : 0; this.E.set(0.15, this.t * 1.6, 0); this.Q.setFromEuler(this.E); let n = 0;
    for (let i = 0; i < 30; i++) { const o = L[i], d = o && !this.da.has(i) ? Math.hypot(o[0] - p.x, o[1] - p.z) : 1e9; if (d < 200) this.m.setMatrixAt(n++, this.M.compose(V.set(o[0], 1.05 + Math.sin(this.t * 2 + i) * 0.1, o[1]), this.Q, this.S.setScalar(1.25))); if (r && d < r && p.y < 2 && !P.life.inside && !P.life.away) this.#nimm(i); } this.m.count = n; this.m.instanceMatrix.needsUpdate = true;
  }
  #nimm(i) { const g = this.A.g; this.da.add(i); g.save.helme = [...this.da]; g.wallet.add(4, 'Goldener Helm'); writeSave(g.save); g.audio.coin?.(); this.A.zaehl('helm'); const n = this.da.size; if (n >= this.L.length) { g.wallet.add(120, 'Alle goldenen Helme'); g.audio.fanfare?.(); this.P.banner('ALLE HELME!', '+120 Coins', 4); } else this.P.banner('GOLDENER HELM', `${n}/${this.L.length} gefunden · +4 Coins`, 2.4); }
}

// ------------------------------------------------------------ Drei neue Aufträge pro Tag
const LISTE = [['taxi', '🚕', 'Bring 3 Fahrgäste ans Ziel', 3], ['pizza', '🍕', 'Liefere 4 Pizzen aus', 4], ['korb', '🏀', 'Hol 20 Punkte beim Basketball', 20, 1], ['jet', '🌊', 'Fahr ein Jetski-Rennen ins Ziel', 1], ['schirm', '🪂', 'Hol 50 Punkte mit dem Fallschirm', 50, 1], ['rennen', '🏁', 'Fahr ein Straßenrennen ins Ziel', 1], ['kart', '🛞', 'Fahr ein Kartrennen ins Ziel', 1], ['skate', '🛹', 'Hol 120 Punkte im Skatepark', 120, 1], ['zip', '🚡', 'Fahr mit der Zipline vom Berg', 1], ['helm', '🪖', 'Finde 2 goldene Helme', 2], ['ski', '🎿', 'Fahr eine Skiabfahrt ins Ziel', 1], ['f1', '🏎️', 'Fahr ein Rennen im Stadion', 1]];
export class Auftraege {
  constructor(A) { this.A = A; this.heute(); }
  heute() {
    const d = new Date(), tag = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(), S = this.A.g.save; if (S.auftrag?.tag !== tag || !Array.isArray(S.auftrag.l)) { let q = tag % 2147483647; const r = () => { q = (q * 16807 + 11) % 2147483647; return q / 2147483647; }, w = LISTE.map((_, i) => i), l = []; r(); r(); while (l.length < 3) l.push(w.splice(Math.floor(r() * w.length), 1)[0]); S.auftrag = { tag, l, n: [0, 0, 0] }; writeSave(S); } return S.auftrag;
  }
  get liste() { const a = this.heute(); return a.l.map((i, k) => { const [id, icon, text, ziel] = LISTE[i] || LISTE[0]; return { id, icon, text, ziel, n: Math.min(ziel, a.n[k] || 0), ok: a.n[k] >= ziel }; }); }
  zaehl(id, n = 1) {
    const a = this.heute(), g = this.A.g; a.l.forEach((i, k) => { const q = LISTE[i]; if (!q || q[0] !== id || a.n[k] >= q[3]) return; a.n[k] = q[4] ? Math.max(a.n[k], n) : a.n[k] + 1; if (a.n[k] < q[3]) return; const alle = a.l.every((j, m) => a.n[m] >= LISTE[j][3]); setTimeout(() => { g.wallet.add(alle ? 30 : 15, 'Tagesauftrag'); g.audio.fanfare?.(); if (!this.weg) this.A.P.banner(alle ? 'ALLE AUFTRÄGE GESCHAFFT!' : 'AUFTRAG GESCHAFFT!', `${q[2]} · +${alle ? 30 : 15} Coins`, 3.4); }, 2600); }); writeSave(g.save);
  }
}
