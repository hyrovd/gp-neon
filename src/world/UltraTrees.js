import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fotoGlsl, fotoEinbau, fotoKey } from '../utils/foto.js?v=20270101133318';
import { an, L } from './F1Foto.js?v=20270101133318';

// Echt aussehende Bäume nur für die Grafikstufe Ultra (statt der einfachen Blender-Bäume).
// Trick wie in modernen Spielen: Stamm + Äste sind echte 3D-Röhren, das Laub besteht aus
// vielen kleinen Bildern ("Blatt-Karten") mit gemalten Blättern und durchsichtigen Lücken.
// - Laubbaum: krummer Stamm, 10 Äste, Krone aus ~350 Blatt-Karten in 11 Büscheln
// - Tanne: Stamm bis zur Spitze, 16 Etagen hängender Zweige aus Nadel-Karten
// Die Licht-Richtung (Normalen) der Karten zeigt von der Kronen-Mitte weg -> die Krone wird
// weich schattiert wie ein echter Laub-Ball. Innen/unten dunkler, oben heller, Gegenlicht
// scheint durch die Blätter. Alles wiegt sich im Wind, die Blätter flattern zusätzlich.
// Holz + Laub sind ein Modell mit einem Material -> nur 1 Draw-Call pro Baum-Art und Bereich.

let rnd = 1;
const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + (b - a) * rand();
const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;

// ------------------------------------------------------------ Texturen (selbst gemalt)

// Leinwand -> Textur. Durchsichtige Pixel bekommen trotzdem eine grüne Farbe,
// sonst gibt es beim Verkleinern (Mipmaps) schwarze Ränder um die Blätter.
function toTexture(cv, fill) {
  const ctx = cv.getContext('2d');
  const img = ctx.getImageData(0, 0, cv.width, cv.height).data;
  const data = new Uint8Array(img.length);
  for (let i = 0; i < img.length; i += 4) {
    const a = img[i + 3];
    if (a < 8) { data[i] = fill[0]; data[i + 1] = fill[1]; data[i + 2] = fill[2]; data[i + 3] = 0; }
    else { data[i] = img[i]; data[i + 1] = img[i + 1]; data[i + 2] = img[i + 2]; data[i + 3] = a; }
  }
  const t = new THREE.DataTexture(data, cv.width, cv.height, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// Ein Blätter-Büschel: 8 Zweiglein mit je ~8 Blättern + Füll-Blätter in der Mitte.
// Unten liegende Blätter dunkler, oben liegende heller (Tiefe), dazwischen Lücken.
function leafTexture() {
  rnd = 3;
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.lineCap = 'round';
  const leaves = [];
  const cx = S / 2, cy = S * 0.56;
  for (let k = 0; k < 8; k++) {
    const a = -Math.PI / 2 + (k / 8 - 0.5) * 5.2 + rr(-0.25, 0.25), len = rr(150, 215);
    const bend = rr(-0.5, 0.5);
    const pt = (t) => { const aa = a + bend * t; return [cx + Math.cos(aa) * len * t, cy + Math.sin(aa) * len * t]; };
    // Zweiglein
    g.strokeStyle = '#4d3b27'; g.lineWidth = 3.5;
    g.beginPath(); for (let i = 0; i <= 8; i++) { const [x, y] = pt(i / 8); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    const n = 7 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) {
      const t = 0.25 + 0.75 * (i / (n - 1)), [x, y] = pt(t), side = i % 2 ? 1 : -1;
      const dir = a + bend * t + (i === n - 1 ? 0 : side * rr(0.6, 1.0));
      leaves.push({ x, y, dir, len: rr(44, 62) * (1 - t * 0.2), d: rand() });
    }
  }
  for (let i = 0; i < 26; i++) {
    const ang = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 120;
    leaves.push({ x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r * 0.9, dir: ang + rr(-0.8, 0.8), len: rr(42, 58), d: rand() * 0.6 });
  }
  leaves.sort((p, q) => p.d - q.d);
  for (const L of leaves) {
    const wid = L.len * rr(0.4, 0.52), hue = rr(80, 106), sat = rr(40, 62), lig = lerp(19, 42, L.d) + rr(-4, 4);
    g.save(); g.translate(L.x, L.y); g.rotate(L.dir);
    // Stiel + Blattform (vorne spitz, hinten rund)
    g.strokeStyle = '#4d5a2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(-6, 0); g.lineTo(4, 0); g.stroke();
    g.beginPath(); g.moveTo(2, 0);
    g.bezierCurveTo(L.len * 0.25, -wid * 0.75, L.len * 0.7, -wid * 0.55, L.len, 0);
    g.bezierCurveTo(L.len * 0.7, wid * 0.55, L.len * 0.25, wid * 0.75, 2, 0);
    const gr = g.createLinearGradient(0, -wid * 0.5, 0, wid * 0.5);
    gr.addColorStop(0, `hsl(${hue},${sat}%,${lig + 8}%)`);
    gr.addColorStop(1, `hsl(${hue + 6},${sat}%,${lig - 7}%)`);
    g.fillStyle = gr; g.fill();
    g.strokeStyle = `hsla(${hue - 12},45%,${lig + 18}%,0.5)`; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(3, 0); g.lineTo(L.len * 0.9, 0); g.stroke();
    g.restore();
  }
  return toTexture(cv, [52, 78, 34]);
}

// Ein Tannen-Zweig von oben: Mittel-Zweig von unten nach oben, Seitenzweige, dichte Nadeln.
// Unten im Bild = am Stamm, oben = Zweigspitze.
function needleTexture() {
  rnd = 5;
  const S = 512, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.lineCap = 'round';
  const needles = (x0, y0, x1, y1, len, n, light) => {
    for (let i = 0; i < n; i++) {
      const t = i / n, x = lerp(x0, x1, t), y = lerp(y0, y1, t);
      const dir = Math.atan2(y1 - y0, x1 - x0);
      for (const s of [-1, 1]) {
        const a = dir + s * rr(0.7, 1.15), l = len * (1 - t * 0.45) * rr(0.75, 1.1);
        const fresh = t > 0.72 ? (t - 0.72) * 3 : 0;     // frische, hellere Triebe an der Spitze
        g.strokeStyle = `hsl(${rr(128, 158) - fresh * 40},${rr(28, 45) + fresh * 15}%,${light + rr(-5, 5) + fresh * 14}%)`;
        g.lineWidth = rr(2, 3.2);
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l + l * 0.15); g.stroke();
      }
    }
  };
  // Hauptzweig
  const main = [];
  for (let i = 0; i <= 10; i++) main.push([S / 2 + Math.sin(i * 0.5) * 8, S - 8 - i * (S - 30) / 10]);
  // Seitenzweige (abwechselnd links/rechts, zur Spitze kürzer)
  for (let i = 1; i < 10; i++) {
    const [x, y] = main[i], side = i % 2 ? 1 : -1, t = i / 10;
    const l = (1 - t * 0.75) * rr(150, 200);
    const a = -Math.PI / 2 + side * rr(0.75, 1.0);
    const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l;
    g.strokeStyle = '#3a2c1e'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke();
    needles(x, y, x1, y1, 26, Math.round(l / 5), 14 + t * 6);
    // zweite Lage etwas heller obendrauf
    needles(x, y, x1, y1, 20, Math.round(l / 9), 21 + t * 6);
  }
  g.strokeStyle = '#3a2c1e'; g.lineWidth = 5;
  g.beginPath(); main.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  for (let i = 0; i < 10; i++) needles(main[i][0], main[i][1], main[i + 1][0], main[i + 1][1], 30, 9, 18 + i);
  return toTexture(cv, [30, 58, 34]);
}

// Palmwedel: Mittelrippe von unten (Stiel) nach oben (Spitze), links und rechts viele schmale
// Fiederblätter, die zur Spitze hin kürzer werden. Breites Bild 256 x 1024.
function frondTexture() {
  rnd = 13;
  const W = 256, H = 1024, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.lineCap = 'round';
  const cx = W / 2;
  const n = 70;
  for (let i = 0; i < n; i++) {
    const t = i / n;                       // 0 = Stiel unten, 1 = Spitze oben
    if (t < 0.08) continue;                // nackter Stiel
    const y = H - 20 - t * (H - 40);
    const len = (W / 2 - 8) * Math.pow(Math.sin(Math.PI * Math.min(1, (t - 0.05) / 0.98)), 0.55) * rr(0.82, 1.0);
    for (const sd of [-1, 1]) {
      if (rand() < 0.06) continue;         // ab und zu fehlt ein Blatt
      const ang = rr(0.42, 0.6);           // Fiedern zeigen schräg nach vorne (zur Spitze)
      const ex = cx + sd * Math.cos(ang) * len, ey = y - Math.sin(ang) * len * 0.9;
      const hue = rr(92, 118), lit = rr(17, 25) + t * 5;
      g.strokeStyle = `hsl(${hue},${rr(30, 44)}%,${lit}%)`;
      g.lineWidth = rr(5, 8) * (1 - t * 0.4);
      g.beginPath(); g.moveTo(cx, y); g.quadraticCurveTo(cx + sd * len * 0.5, y - len * 0.25, ex, ey + rr(2, 14)); g.stroke();
      // helle Mittelader auf dem Fiederblatt
      g.strokeStyle = `hsla(${hue - 10},40%,${lit + 16}%,0.55)`;
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(cx, y); g.quadraticCurveTo(cx + sd * len * 0.5, y - len * 0.25, ex, ey + 8); g.stroke();
    }
  }
  // Mittelrippe
  g.strokeStyle = '#6f7040'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(cx, H - 4); g.lineTo(cx, 10); g.stroke();
  return toTexture(cv, [52, 78, 30]);
}

// ------------------------------------------------------------ Geometrie-Helfer

const strip = (g) => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };

function paint(g, fn) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    fn(col, p.getX(i), p.getY(i), p.getZ(i));
    c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

// Krumme Röhre (Stamm/Ast), wird zum Ende dünner, unten optional verbreitert (Wurzelansatz)
function limb(points, r0, r1, tub, rad, bark, flare = 0, shape = 1) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, tub, 1, rad, false);
  const p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= tub; i++) {
    const t = i / tub;
    curve.getPointAt(t, c);
    const r = lerp(r0, r1, Math.pow(t, shape)) * (1 + flare * Math.max(0, 1 - t * 5) ** 2);
    for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return paint(g, (col, x, y) => col.copy(bark).multiplyScalar(0.62 + 0.38 * Math.min(1, y / 4)));
}

// Sammelt Blatt-Karten (Vierecke mit Bild) in einem Puffer
class Cards {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.idx = []; }
  // 4 Ecken mit eigener Normalen + Helligkeit
  quad(p, n, c, uv) {
    const b = this.pos.length / 3;
    for (let i = 0; i < 4; i++) {
      this.pos.push(p[i].x, p[i].y, p[i].z);
      this.nor.push(n[i].x, n[i].y, n[i].z);
      this.col.push(c[i].r, c[i].g, c[i].b);
      this.uv.push(uv[i][0], uv[i][1]);
    }
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// ------------------------------------------------------------ Laubbaum

const L0 = (x, z) => x === 0 && z === 0;   // Mittel-Büschel (innen, braucht weniger Karten)

function broadleaf(lite = false) {
  rnd = 11;
  const bark = new THREE.Color('#6b5640');
  // Krone aus Büscheln: [x, y, z, Radius] – unterer Kranz, oberer Kranz, Spitze, Mitte.
  // Zwischen den Büscheln bleiben Lücken, durch die man Äste und Himmel sieht.
  const lobes = [[0, 6.9, 0, 1.5]];
  for (let k = 0; k < 5; k++) { const a = k * 1.2566 + rr(-0.25, 0.25), d = rr(2.4, 2.9); lobes.push([Math.cos(a) * d, rr(5.2, 5.9), Math.sin(a) * d, rr(1.3, 1.55)]); }
  for (let k = 0; k < 4; k++) { const a = 0.6 + k * 1.5708 + rr(-0.3, 0.3), d = rr(1.7, 2.2); lobes.push([Math.cos(a) * d, rr(7.2, 7.8), Math.sin(a) * d, rr(1.45, 1.7)]); }
  lobes.push([rr(-0.3, 0.3), 8.9, rr(-0.3, 0.3), 1.45]);
  const C = new THREE.Vector3(0, 7.0, 0), R = new THREE.Vector3(3.8, 3.0, 3.8);

  // Stamm (leicht krumm) + ein Ast zu jedem Büschel
  const wood = [limb([[0, -0.3, 0], [0.08, 1.6, 0.05], [-0.06, 3.2, 0.1], [0.12, 4.8, -0.05], [0.05, 7.4, 0]], 0.36, 0.08, 7, 8, bark, 0.7)];
  for (const [i, l] of lobes.entries()) {
    if (i === 0 || (lite && i > 5)) continue;
    const s = new THREE.Vector3(0.05, Math.min(6.4, 3.2 + i * 0.32), 0), e = new THREE.Vector3(l[0] * 0.78, l[1] - 0.25, l[2] * 0.78);
    const m = s.clone().lerp(e, 0.5).add(new THREE.Vector3(rr(-0.3, 0.3), 0.4, rr(-0.3, 0.3)));
    wood.push(limb([s.toArray(), m.toArray(), e.toArray()], i < 6 ? 0.14 : 0.1, 0.035, 3, 5, bark));
  }
  const woodGeo = mergeGeometries(wood.map(strip));

  // Blatt-Karten
  const cards = new Cards(), v = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3();
  const t = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [x, y, z, r] of lobes) {
    // Fern-Version: weniger, dafür größere Karten (gleich dichte Krone, viel weniger Arbeit)
    const L = new THREE.Vector3(x, y, z), count = Math.round(r * r * (L0(x, z) ? 7 : 15) * (lite ? 0.4 : 1));
    for (let i = 0; i < count; i++) {
      // Punkt im Büschel, eher außen (dort sieht man die Blätter)
      d.set(rr(-1, 1), rr(-0.8, 1), rr(-1, 1)).normalize();
      const p = L.clone().addScaledVector(d, r * (0.4 + 0.6 * Math.sqrt(rand())));
      // Karte schaut grob nach außen, aber zufällig verdreht
      n.copy(p).sub(C).normalize().add(v.set(rr(-1, 1), rr(-1, 1), rr(-1, 1)).multiplyScalar(0.9)).normalize();
      t.crossVectors(n, Math.abs(n.y) > 0.9 ? v.set(1, 0, 0) : up).normalize();
      b.crossVectors(n, t);
      const rot = rand() * Math.PI * 2, s = rr(0.8, 1.1) * (0.5 + r * 0.25) * (lite ? 1.45 : 1);
      const T = t.clone().multiplyScalar(Math.cos(rot)).addScaledVector(b, Math.sin(rot)).multiplyScalar(s);
      const B = b.clone().multiplyScalar(Math.cos(rot)).addScaledVector(t, -Math.sin(rot)).multiplyScalar(s);
      const P = [], N = [], Col = [];
      for (const [cx, cy] of corner) {
        const q = p.clone().addScaledVector(T, cx).addScaledVector(B, cy);
        P.push(q);
        // Normale: weg von der Kronen-Mitte (Ellipsoid) + etwas vom eigenen Büschel
        const nc = q.clone().sub(C).divide(R).normalize();
        const nl = q.clone().sub(L).normalize();
        N.push(nc.multiplyScalar(0.65).addScaledVector(nl, 0.35).normalize());
        // Helligkeit: innen + unten dunkel (Selbstschatten), außen oben hell
        const outer = clamp(q.clone().sub(C).divide(R).length(), 0, 1.15);
        const inLobe = clamp(q.distanceTo(L) / r, 0, 1);
        const h = clamp((q.y - 4.5) / 5, 0, 1);
        const ao = clamp(0.28 + 0.5 * outer * outer + 0.25 * inLobe, 0.25, 1) * (0.72 + 0.28 * h);
        Col.push(new THREE.Color(ao * (1 + h * 0.06), ao, ao * (0.92 - h * 0.08)));
      }
      cards.quad(P, N, Col, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
  }
  return joinTree(woodGeo, cards.geometry());
}

// ------------------------------------------------------------ Tanne

function pine(lite = false) {
  rnd = 7;
  const bark = new THREE.Color('#4d3e33');
  const H = 10.6;
  // Stamm: oben schnell dünn und im Inneren der Krone dunkel (dort kommt kaum Licht hin)
  const wood = [paint(limb([[0, -0.3, 0], [0.05, 3, 0.03], [-0.03, 6.5, 0], [0, H, 0]], 0.3, 0.03, 6, 7, bark, 0.5, 0.6),
    (c, x, y) => c.copy(bark).multiplyScalar(lerp(0.75, 0.3, clamp((y - 1.2) / 2.5, 0, 1))))];
  const woodGeo = mergeGeometries(wood.map(strip));

  const cards = new Cards(), up = new THREE.Vector3(0, 1, 0);
  const whorls = lite ? 9 : 16;   // Fern-Version: weniger Etagen, je Zweig nur eine Karte
  let y = 1.5;
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1);
    const Lmax = lerp(3.3, 0.55, Math.pow(t, 0.9));
    const nb = t < 0.4 ? 7 : t < 0.8 ? 6 : 4;
    const off = rand() * Math.PI * 2;
    for (let k = 0; k < nb; k++) {
      const a = off + (k / nb) * Math.PI * 2 + rr(-0.3, 0.3);
      const L = Lmax * rr(0.82, 1.12), droop = L * rr(0.25, 0.38), W = (L * 0.7 + 0.4) * (lite ? 1.25 : 1);
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), side = new THREE.Vector3().crossVectors(dir, up);
      const yy = y + rr(-0.12, 0.12);
      // Zweig: 3 Abschnitte, erst leicht hoch, dann hängend, Spitze wieder etwas hoch
      const st = [0, 0.33, 0.66, 1].map((s) => new THREE.Vector3(0, yy, 0).addScaledVector(dir, 0.12 + L * s).addScaledVector(up, L * (0.18 * s) - droop * s * s * (1.4 - s * 0.6)));
      // zwei Karten je Zweig: eine fast waagrecht (sieht man von oben), eine fast senkrecht (von der Seite)
      for (const roll of lite ? [0.75 * (k % 2 ? 1 : -1)] : [0.3 * (k % 2 ? 1 : -1), 1.25 * (k % 2 ? -1 : 1)]) {
        const wv = side.clone().multiplyScalar(Math.cos(roll)).addScaledVector(up, Math.sin(roll)).multiplyScalar(W / 2);
        for (let s = 0; s < 3; s++) {
          const P = [st[s].clone().sub(wv), st[s].clone().add(wv), st[s + 1].clone().add(wv), st[s + 1].clone().sub(wv)];
          const vs = [s / 3, s / 3, (s + 1) / 3, (s + 1) / 3];
          const N = [], Col = [];
          P.forEach((q, i) => {
            const rho = Math.hypot(q.x, q.z);
            N.push(new THREE.Vector3(q.x, 0, q.z).divideScalar(Math.max(rho, 0.01)).multiplyScalar(0.85).addScaledVector(up, 0.55).normalize());
            const ao = clamp(0.3 + 0.7 * vs[i], 0, 1) * (0.62 + 0.38 * t) * (0.9 + 0.1 * Math.cos(a - 0.6));
            Col.push(new THREE.Color(ao, ao, ao * 0.95));
          });
          cards.quad(P, N, Col, [[0, 1 - vs[0]], [1, 1 - vs[1]], [1, 1 - vs[2]], [0, 1 - vs[3]]]);
        }
      }
    }
    y += lerp(0.66, 0.44, t) * (lite ? 16 / 9 : 1);
  }
  // Spitze: zwei gekreuzte senkrechte Karten
  for (const a of [0, Math.PI / 2]) {
    const s = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.4);
    const P = [new THREE.Vector3(0, H - 1.6, 0).sub(s), new THREE.Vector3(0, H - 1.6, 0).add(s), new THREE.Vector3(0, H + 0.4, 0).add(s), new THREE.Vector3(0, H + 0.4, 0).sub(s)];
    const N = P.map(() => up.clone()), Col = P.map(() => new THREE.Color(0.95, 1, 0.9));
    cards.quad(P, N, Col, [[0, 1], [1, 1], [1, 0], [0, 0]]);
  }
  return joinTree(woodGeo, cards.geometry());
}

// ------------------------------------------------------------ Palme

function palm() {
  rnd = 17;
  const bark = new THREE.Color('#8a7660');
  const H = 9.2, lean = 0.9;
  // schlanker, leicht gebogener Stamm mit Ringen (Narben der alten Wedel)
  const top = new THREE.Vector3(lean, H, 0.2);
  const trunk = limb([[0, -0.3, 0], [0.12, 3, 0.05], [0.45, 6, 0.12], [top.x, top.y, top.z]], 0.3, 0.2, 40, 9, bark, 0.6, 1);
  paint(trunk, (c, x, y) => c.copy(bark).multiplyScalar((0.68 + 0.3 * Math.min(1, y / 5)) * (0.82 + 0.18 * Math.abs(Math.sin(y * 4.2)))));
  // Krone: dicker, faseriger Kopf
  const head = paint(new THREE.SphereGeometry(0.36, 10, 8).scale(1, 1.3, 1).translate(top.x, top.y - 0.1, top.z), (c) => c.setRGB(0.32, 0.27, 0.17));
  const woodGeo = mergeGeometries([strip(trunk), strip(head)]);

  const cards = new Cards(), up = new THREE.Vector3(0, 1, 0);
  const fronds = 13;
  for (let k = 0; k < fronds; k++) {
    const a = (k / fronds) * Math.PI * 2 + rr(-0.2, 0.2);
    const old = k % 5 === 4;                       // ein paar ältere, hängende Wedel
    const L = rr(3.8, 4.8) * (old ? 0.9 : 1);
    const rise = old ? rr(-0.25, 0.0) : rr(0.25, 0.6);   // Anfangs-Steigung
    const sag = old ? 1.2 : rr(0.85, 1.2);
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), side = new THREE.Vector3().crossVectors(dir, up).normalize();
    const SEG = 7;
    const pt = (t) => top.clone().addScaledVector(dir, L * t * (1 - 0.12 * t)).addScaledVector(up, L * (rise * t - sag * t * t * 0.75) + 0.1);
    const tint = old ? new THREE.Color(1.0, 0.78, 0.42) : new THREE.Color(1, 1, 1).multiplyScalar(rr(0.9, 1.08));
    for (let sgm = 0; sgm < SEG; sgm++) {
      const t0 = sgm / SEG, t1 = (sgm + 1) / SEG;
      const p0 = pt(t0), p1 = pt(t1);
      const w = (t) => 1.25 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.98 + 0.02)), 0.6) + 0.08;
      // V-Form: beide Hälften leicht nach oben geklappt (sieht von der Seite nicht flach aus)
      for (const sd of [-1, 1]) {
        const fold = (t) => side.clone().multiplyScalar(sd * w(t) * 0.92).addScaledVector(up, w(t) * 0.32 * (old ? -0.6 : 1));
        const P = [p0.clone(), p1.clone(), p1.clone().add(fold(t1)), p0.clone().add(fold(t0))];
        const N = [], Col = [];
        P.forEach((q, i) => {
          const o = q.clone().sub(top);
          N.push(new THREE.Vector3(o.x, 0, o.z).normalize().multiplyScalar(0.6).addScaledVector(up, 0.8).normalize());
          const tt = i === 0 || i === 3 ? t0 : t1;
          const ao = (0.55 + 0.45 * tt) * (i >= 2 ? 1 : 0.92);
          Col.push(tint.clone().multiplyScalar(ao));
        });
        // Bild: u 0.5 = Mittelrippe, links 0..0.5, rechts 0.5..1; v unten = Stiel
        const uo = sd < 0 ? 0 : 1;
        cards.quad(P, N, Col, [[0.5, t0], [0.5, t1], [uo, t1], [uo, t0]]);
      }
    }
  }
  return joinTree(woodGeo, cards.geometry());
}

// Holz + Laub zu EINEM Modell zusammenfügen (= nur 1 Draw-Call pro Bereich).
// Holz bekommt die Textur-Koordinate (-1, -1): daran erkennt der Shader "das ist Rinde, kein Blatt".
function joinTree(wood, leaves) {
  wood.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(wood.attributes.position.count * 2).fill(-1), 2));
  const g = mergeGeometries([wood, leaves.toNonIndexed()]);
  g.computeBoundingSphere();
  return g;
}

// ------------------------------------------------------------ Material + Wind (Grafikkarte)

// Wind: ganzer Baum biegt sich, Blätter flattern zusätzlich (Rinde nicht)
function windChunk(flutter) {
  return `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float ph = instanceMatrix[3][0] * 0.07 + instanceMatrix[3][2] * 0.05;
    #else
      float ph = 0.0;
    #endif
    float bend = max(0.0, position.y - 2.0) * 0.011;
    transformed.x += sin(uTime * 1.3 + ph) * bend * position.y * 0.33;
    transformed.z += cos(uTime * 1.1 + ph * 1.3) * bend * position.y * 0.24;
    float fl = (uv.x < -0.5 ? 0.0 : ${flutter.toFixed(3)}) * smoothstep(2.0, 5.0, position.y);
    float q = dot(position, vec3(2.3, 1.7, 2.9)) + ph * 3.0;
    transformed += vec3(sin(uTime * 4.7 + q), sin(uTime * 5.9 + q * 1.3) * 0.6, cos(uTime * 4.1 + q * 0.7)) * fl;`;
}

// Textur nur fürs Laub; Rinde (uv = -1) bleibt voll sichtbar
const mapChunk = `#ifdef USE_MAP
    vec4 texel = texture2D(map, vMapUv);
    bool isBark = vMapUv.x < -0.5;
    diffuseColor *= isBark ? vec4(1.0) : texel;
  #endif`;

// Durchsichtigkeit bei Mipmaps nachschärfen: sonst werden Bäume in der Ferne immer dünner
const alphaChunk = `#ifdef USE_MAP
    vec2 mdx = dFdx(vMapUv * 512.0), mdy = dFdy(vMapUv * 512.0);
    float mlod = max(0.0, 0.5 * log2(max(dot(mdx, mdx), dot(mdy, mdy))));
    if (!isBark) diffuseColor.a *= 1.0 + mlod * 0.3;
  #endif
  #include <alphatest_fragment>`;

function treeMaterial(map, wind, flutter, key, rinde) {
  const fo = an();   // Stamm und Äste mit echtem Rinden-Foto
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
  m.userData.noAO = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vBark, vBarkN;')
      .replace('#include <begin_vertex>', windChunk(flutter) + '\nvBark = position; vBarkN = normal;' + (fo ? '\n#ifdef USE_INSTANCING\nvBark = mat3(instanceMatrix) * vBark; vBarkN = mat3(instanceMatrix) * vBarkN;\n#endif' : ''));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBark, vBarkN;' + (fo ? fotoGlsl('f1') : ''))
      .replace('#include <map_fragment>', mapChunk)
      .replace('#include <alphatest_fragment>', alphaChunk)
      // Rinde: senkrechte Furchen + Flecken (ohne extra Textur)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${fo ? `if (isBark && uFA > 0.5) { fotoWelt(vBark, vBarkN); diffuseColor.rgb = foto(diffuseColor.rgb * 1.25, ${L(rinde)}, 1.5, 1.0, 1.5); }
        else ` : ''}if (isBark) {
          float ba = atan(vBark.z, vBark.x);
          float fur = sin(ba * 11.0 + sin(vBark.y * 2.3) * 1.6 + sin(vBark.y * 7.0 + ba * 3.0) * 0.5);
          diffuseColor.rgb *= 0.78 + 0.28 * smoothstep(-0.4, 0.8, fur) + 0.08 * sin(vBark.y * 13.0 + ba * 5.0);
        }`)
      // Normale NICHT für die Rückseite umdrehen: die Krone wird als Ganzes schattiert (weich wie ein Laub-Ball)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(vNormal);' + (fo ? '\nif (isBark && uFA > 0.5) normal = normalize(normal + (viewMatrix * vec4(fWN, 0.0)).xyz);' : ''))
      // Gegenlicht: Sonne scheint durch die Blätter (gelblich-grün)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float tl = pow(max(0.0, dot(-normalize(vViewPosition), directionalLights[0].direction)), 3.0);
          if (!isBark) reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(0.9, 1.0, 0.45) * (0.08 + tl * 0.5);
        #endif`);
    if (fo) fotoEinbau(sh, 'f1', { an: '0.0', glanz: false });
  };
  m.customProgramCacheKey = () => key + (fo ? fotoKey('f1') : '');
  return m;
}

// Schatten-Material: gleiche Blatt-Löcher + gleicher Wind -> blättrige Schatten, die sich mitbewegen
function treeDepth(map, wind, flutter, key) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', windChunk(flutter));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', mapChunk)
      .replace('#include <alphatest_fragment>', alphaChunk);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

let cache = null, stand = null;
export function ultraTreeParts() {
  if (cache && stand === fotoKey('f1')) return cache;
  stand = fotoKey('f1');
  const wind = { uTime: { value: 0 } };
  const leafTex = leafTexture(), needleTex = needleTexture(), frondTex = frondTexture();
  // je Baum-Art ein Teil: { Modell, Material, Schatten-Material }
  // far = einfachere Fern-Version (gleiches Material), wird ab ~130 m statt der vollen gezeigt
  const part = (geometry, tex, flutter, key, far = null, rinde = 'kiefer') => ({ geometry, far, material: treeMaterial(tex, wind, flutter, key, rinde), customDepthMaterial: treeDepth(tex, wind, flutter, key + 'Depth') });
  cache = {
    wind,
    pine: [part(pine(), needleTex, 0.025, 'ultraTreeNeedle', pine(true))],
    round: [part(broadleaf(), leafTex, 0.06, 'ultraTreeLeaf', broadleaf(true), 'rinde')],
    palm: [part(palm(), frondTex, 0.05, 'ultraTreeFrond', null, 'palme')],
  };
  // verschneite Tanne (Polar): gleiche Form, Schnee liegt oben auf den Zweigen
  const ps = part(cache.pine[0].geometry, needleTex, 0.015, 'ultraTreeNeedleSnow', cache.pine[0].far);
  const base = ps.material.onBeforeCompile;
  ps.material.onBeforeCompile = (sh, r) => {
    base(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `
      if (!isBark) {
        vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        // fleckig: weiche 3D-Flecken (Schneebatzen auf den Zweigen), nur wo die Krone nach oben schaut
        vec3 q = vBark * 1.6; vec3 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
        #define SH(o) fract(sin(dot(i + o, vec3(127.1, 311.7, 74.7))) * 43758.5453)
        float nz = mix(mix(mix(SH(vec3(0,0,0)), SH(vec3(1,0,0)), f.x), mix(SH(vec3(0,1,0)), SH(vec3(1,1,0)), f.x), f.y),
                       mix(mix(SH(vec3(0,0,1)), SH(vec3(1,0,1)), f.x), mix(SH(vec3(0,1,1)), SH(vec3(1,1,1)), f.x), f.y), f.z);
        float sn = smoothstep(0.3, 0.75, dot(normal, upV)) * smoothstep(0.42, 0.62, nz);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.91, 0.97), sn * 0.9);
      }
      #include <emissivemap_fragment>`);
  };
  cache.pineSnow = [ps];
  return cache;
}
