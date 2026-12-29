import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { an, eben } from './F1Foto.js?v=20261229100917';

// Zusätzliche Details nur für die Grafikstufe "Ultra" (starker PC):
// - Asphalt mit Oberflächenstruktur (Normal- und Rauheitskarte), nasse Straße spiegelt
// - 3D-Grasbüschel neben der Strecke, die sich im Wind bewegen
// - Blendenflecke (Lens Flare), wenn man in die Sonne schaut
// Alles hängt an einer Gruppe und wird beim Umschalten wieder entfernt.

function noiseCanvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  return c;
}

// Höhenrauschen -> Normalenkarte (Sobel)
function normalFromHeight(hc, strength = 2.2) {
  const W = hc.width, H = hc.height, src = hc.getContext('2d').getImageData(0, 0, W, H).data;
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(W, H);
  const h = (x, y) => src[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  const n = new THREE.Vector3();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      n.set(-dx, -dy, 1).normalize();
      const i = (y * W + x) * 4;
      img.data[i] = (n.x * 0.5 + 0.5) * 255;
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

// Mauer-Atlas: 8 Abschnitte à 12 m (u läuft 1/12 pro Meter -> repeat.x = 1/8)
const BANDS = [
  ['TURBO COLA', '#d81e2a', '#ffffff'], ['concrete'], ['PIXEL ENERGY', '#101828', '#38e1ff'], ['stripes'],
  ['HYPER FUEL', '#f4c20d', '#111111'], ['VOLTEX', '#5b2be0', '#ffffff'], ['concrete'], ['NEON TYRES', '#0d0f14', '#ff2e88'],
];
let barrierCache = null;
function barrierAtlas() {
  if (barrierCache) return barrierCache;
  const PW = 512, W = PW * BANDS.length, H = 128;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const hc = document.createElement('canvas'); hc.width = W; hc.height = H;
  const hg = hc.getContext('2d');
  hg.fillStyle = '#808080'; hg.fillRect(0, 0, W, H);
  BANDS.forEach(([kind, bg, fg], i) => {
    const x0 = i * PW;
    // Betonsockel unten (v = 0 ist unten -> im Bild unten)
    const conc = (y0, y1) => {
      g.fillStyle = '#a9aaa6'; g.fillRect(x0, y0, PW, y1 - y0);
      for (let k = 0; k < 900; k++) { const v = 140 + Math.random() * 50; g.fillStyle = `rgba(${v},${v},${v - 4},0.35)`; g.fillRect(x0 + Math.random() * PW, y0 + Math.random() * (y1 - y0), 2, 2); }
      // Schmutz-/Reifenspuren unten
      const gr = g.createLinearGradient(0, y1, 0, y1 - 22); gr.addColorStop(0, 'rgba(40,38,35,0.55)'); gr.addColorStop(1, 'rgba(40,38,35,0)');
      g.fillStyle = gr; g.fillRect(x0, y1 - 22, PW, 22);
    };
    if (kind === 'concrete') {
      conc(0, H);
      // Fugen der Betonelemente (alle 4 m)
      for (let k = 0; k < 3; k++) { g.fillStyle = '#5c5d5a'; g.fillRect(x0 + k * (PW / 3), 0, 3, H); hg.fillStyle = '#404040'; hg.fillRect(x0 + k * (PW / 3), 0, 4, H); }
    } else if (kind === 'stripes') {
      conc(H * 0.62, H);
      for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#f2f2f0' : '#d71f2b'; g.fillRect(x0 + k * PW / 8, 0, PW / 8, H * 0.62); }
    } else {
      // Werbebande (Plane über der Mauer, mit Rand und leichtem Glanzverlauf)
      conc(H * 0.7, H);
      g.fillStyle = bg; g.fillRect(x0, 0, PW, H * 0.7);
      const sh = g.createLinearGradient(0, 0, 0, H * 0.7); sh.addColorStop(0, 'rgba(255,255,255,0.12)'); sh.addColorStop(1, 'rgba(0,0,0,0.15)');
      g.fillStyle = sh; g.fillRect(x0, 0, PW, H * 0.7);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      let size = 64; g.font = `italic 900 ${size}px "Arial Black", Arial, sans-serif`;
      while (g.measureText(kind).width > PW - 60) { size -= 4; g.font = `italic 900 ${size}px "Arial Black", Arial, sans-serif`; }
      g.fillText(kind, x0 + PW / 2, H * 0.36);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x0, H * 0.7 - 3, PW, 3);
      hg.fillStyle = '#9a9a9a'; hg.fillRect(x0, 0, PW, H * 0.7);
      for (let k = 1; k < 3; k++) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x0 + k * PW / 3, 0, 2, H * 0.7); }
    }
  });
  // Canvas: y = 0 oben. Textur-v = 0 unten -> flipY (Standard) passt.
  const color = new THREE.CanvasTexture(c);
  color.colorSpace = THREE.SRGBColorSpace;
  color.wrapS = THREE.RepeatWrapping;
  color.repeat.set(1 / BANDS.length, 1);
  color.anisotropy = 8;
  const normal = new THREE.CanvasTexture(normalFromHeight(hc, 3));
  normal.wrapS = THREE.RepeatWrapping;
  normal.repeat.set(1 / BANDS.length, 1);
  barrierCache = { color, normal };
  return barrierCache;
}

// Bremspunkt-Schilder: 150 / 100 / 50 (weiß mit rotem Rand, schwarze Zahl)
function boardAtlas() {
  const W = 256, c = document.createElement('canvas'); c.width = W * 3; c.height = 192;
  const g = c.getContext('2d');
  ['150', '100', '50'].forEach((t, i) => {
    const x = i * W;
    g.fillStyle = '#d4202c'; g.fillRect(x, 0, W, 192);
    g.fillStyle = '#f5f5f3'; g.fillRect(x + 14, 14, W - 28, 164);
    g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 120px "Arial Black", Arial, sans-serif';
    g.fillText(t, x + W / 2, 100);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Schild an der Tribünen-Dachkante: Sponsoren nebeneinander
function signTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#0d111c'; g.fillRect(0, 0, 2048, 64);
  const names = [['APEX RUSH', '#ff2e88'], ['TURBO COLA', '#ffffff'], ['GRAND PRIX', '#00e5ff'], ['VOLTEX', '#ffffff'], ['HYPER FUEL', '#f4c20d']];
  g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = 'italic 900 40px "Arial Black", Arial, sans-serif';
  names.forEach(([t, col], i) => { g.fillStyle = col; g.fillText(t, (i + 0.5) * 2048 / names.length, 34); });
  g.fillStyle = '#ff2e88'; g.fillRect(0, 60, 2048, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Wellblech: senkrechte Rippen (Farbe + Normalenkarte), u wiederholt sich
let ribCache = null;
function ribTexture() {
  if (ribCache) return ribCache;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const hc = document.createElement('canvas'); hc.width = 64; hc.height = 64;
  const hg = hc.getContext('2d');
  for (let x = 0; x < 64; x++) {
    const v = 0.5 + 0.5 * Math.sin((x / 64) * Math.PI * 2 * 4);
    const l = Math.round(150 + v * 40);
    g.fillStyle = `rgb(${l},${l + 4},${l + 10})`; g.fillRect(x, 0, 1, 64);
    const h = Math.round(v * 255); hg.fillStyle = `rgb(${h},${h},${h})`; hg.fillRect(x, 0, 1, 64);
  }
  const color = new THREE.CanvasTexture(c); color.colorSpace = THREE.SRGBColorSpace; color.wrapS = color.wrapT = THREE.RepeatWrapping;
  const normal = new THREE.CanvasTexture(normalFromHeight(hc, 4)); normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  ribCache = { color, normal };
  return ribCache;
}

// Maschendraht (Rauten), Alpha = Draht
let fenceCache = null;
function fenceTexture() {
  if (fenceCache) return fenceCache;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.strokeStyle = '#ffffff'; g.lineWidth = 2.1;   // dünner Draht (von weitem fast durchsichtig wie echt)
  const N = 6;
  for (let k = -N; k <= N * 2; k++) {
    g.beginPath(); g.moveTo(k * S / N, 0); g.lineTo(k * S / N + S, S); g.stroke();
    g.beginPath(); g.moveTo(k * S / N, 0); g.lineTo(k * S / N - S, S); g.stroke();
  }
  // Querseil oben/unten
  g.lineWidth = 5; g.beginPath(); g.moveTo(0, 2); g.lineTo(S, 2); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  fenceCache = t;
  return t;
}

// Kiesel: viele runde Steine in Grau-/Beigetönen, dazwischen dunkle Fugen
let gravelCache = null;
function gravelMaps() {
  if (gravelCache) return gravelCache;
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const hc = document.createElement('canvas'); hc.width = hc.height = S;
  const hg = hc.getContext('2d');
  g.fillStyle = '#6f6656'; g.fillRect(0, 0, S, S);
  hg.fillStyle = '#000'; hg.fillRect(0, 0, S, S);
  const tones = ['#c9bfa8', '#b3a88f', '#d8cfbb', '#a39886', '#bfb6a6', '#9d9488', '#cfc3a5', '#e1d9c8'];
  for (let k = 0; k < 2600; k++) {
    const x = Math.random() * S, y = Math.random() * S, r = 3 + Math.random() * 6, a = Math.random() * Math.PI, e = 0.65 + Math.random() * 0.35;
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      g.save(); g.translate(x + ox, y + oy); g.rotate(a);
      const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
      const t = tones[(Math.random() * tones.length) | 0];
      gr.addColorStop(0, t); gr.addColorStop(1, '#7a705f');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, r, r * e, 0, 0, 7); g.fill(); g.restore();
      hg.save(); hg.translate(x + ox, y + oy); hg.rotate(a);
      const hr = hg.createRadialGradient(0, 0, 0, 0, 0, r);
      hr.addColorStop(0, '#fff'); hr.addColorStop(1, '#333');
      hg.fillStyle = hr; hg.beginPath(); hg.ellipse(0, 0, r, r * e, 0, 0, 7); hg.fill(); hg.restore();
    }
  }
  const color = new THREE.CanvasTexture(c);
  color.colorSpace = THREE.SRGBColorSpace;
  color.wrapS = color.wrapT = THREE.RepeatWrapping;
  color.anisotropy = 8;
  const normal = new THREE.CanvasTexture(normalFromHeight(hc, 2.5));
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  gravelCache = { color, normal };
  return gravelCache;
}

let roadMaps = null;
function getRoadMaps() {
  if (roadMaps) return roadMaps;
  // Körniger Asphalt: viele kleine Steinchen + ein paar Flicken und Risse
  const height = noiseCanvas(512, (g, s) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60000; i++) {
      const v = 90 + Math.random() * 90;
      g.fillStyle = `rgb(${v},${v},${v})`;
      const r = Math.random() * 1.6 + 0.4;
      g.fillRect(Math.random() * s, Math.random() * s, r, r);
    }
    g.strokeStyle = 'rgba(40,40,40,0.8)';
    g.lineWidth = 1.2;
    for (let k = 0; k < 6; k++) {
      g.beginPath();
      let x = Math.random() * s, y = Math.random() * s;
      g.moveTo(x, y);
      for (let j = 0; j < 12; j++) { x += (Math.random() - 0.5) * 30; y += Math.random() * 20; g.lineTo(x, y); }
      g.stroke();
    }
  });
  const normal = new THREE.CanvasTexture(normalFromHeight(height));
  // Rauheit: Ideallinie glatter (abgefahrener Gummi), Rand rauer
  const rough = new THREE.CanvasTexture(noiseCanvas(256, (g, s) => {
    const grd = g.createLinearGradient(0, 0, s, 0);
    grd.addColorStop(0, '#f2f2f2');
    grd.addColorStop(0.5, '#b8b8b8');
    grd.addColorStop(1, '#f2f2f2');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i++) {
      const v = 170 + Math.random() * 85;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  }));
  for (const t of [normal, rough]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  roadMaps = { normal, rough };
  return roadMaps;
}

// Curb-Bilder (gleiche Aufteilung wie das einfache Curb-Bild: oben rot, unten weiß; quer symmetrisch)
let curbMaps = null;
function getCurbMaps() {
  if (curbMaps) return curbMaps;
  const W = 128, H = 1024, rnd = Math.random;
  const color = document.createElement('canvas');
  color.width = W; color.height = H;
  const g = color.getContext('2d');
  // Grundfarben mit leichter Fleckigkeit
  g.fillStyle = '#a80b1c'; g.fillRect(0, 0, W, H / 2);
  g.fillStyle = '#e6e6e2'; g.fillRect(0, H / 2, W, H / 2);
  // feine Fleckigkeit (Farbe bleibt satt: nur etwas dunkler/heller, kein Grau)
  for (let i = 0; i < 350; i++) {
    const y = rnd() * H, red = y < H / 2;
    g.fillStyle = red ? `rgba(${60 + rnd() * 40},0,${8 + rnd() * 10},${0.08 + rnd() * 0.12})` : `rgba(${120 + rnd() * 40},${120 + rnd() * 40},${118 + rnd() * 40},${0.06 + rnd() * 0.12})`;
    g.fillRect(rnd() * W, y, 1 + rnd() * 2, 3 + rnd() * 8);
  }
  // abgeplatzter Lack (grauer Beton schaut durch), eher an den Rändern
  for (let i = 0; i < 45; i++) {
    const edge = rnd() < 0.85, x = edge ? (rnd() < 0.5 ? rnd() * W * 0.18 : W - rnd() * W * 0.18) : rnd() * W;
    g.fillStyle = `rgba(${105 + rnd() * 25},${103 + rnd() * 25},${100 + rnd() * 25},${0.45 + rnd() * 0.35})`;
    g.beginPath(); g.ellipse(x, rnd() * H, 1 + rnd() * 3, 2 + rnd() * 6, 0, 0, 7); g.fill();
  }
  // Gummistreifen der Reifen (in Fahrtrichtung)
  for (let i = 0; i < 14; i++) {
    const x = W * (0.25 + rnd() * 0.5), y0 = rnd() * H, len = 80 + rnd() * 400;
    const grd = g.createLinearGradient(0, y0, 0, y0 + len);
    grd.addColorStop(0, 'rgba(20,20,20,0)'); grd.addColorStop(0.5, `rgba(20,20,20,${0.1 + rnd() * 0.15})`); grd.addColorStop(1, 'rgba(20,20,20,0)');
    g.fillStyle = grd; g.fillRect(x, y0, 4 + rnd() * 10, len);
  }
  // Schmutz am Rand
  for (const side of [0, 1]) {
    const grd = g.createLinearGradient(side ? W : 0, 0, side ? W - 22 : 22, 0);
    grd.addColorStop(0, 'rgba(70,60,45,0.55)'); grd.addColorStop(1, 'rgba(70,60,45,0)');
    g.fillStyle = grd; g.fillRect(side ? W - 22 : 0, 0, 22, H);
  }
  // Höhenbild: Rillen quer (alle ~25 cm) + Wölbung zur Mitte + feine Körnung
  const hc = document.createElement('canvas');
  hc.width = W; hc.height = H;
  const h = hc.getContext('2d'), img = h.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // Sägezahn-Rillen wie bei echten Curbs: flach ansteigend, steil abfallend -> deutliche Licht-/Schattenkanten
    const u = x / W, f = ((y / H) * 20) % 1, ridge = f < 0.72 ? f / 0.72 : (1 - f) / 0.28;
    const dome = Math.sin(u * Math.PI);
    const v = 55 + dome * 55 + ridge * 120;
    const i = (y * W + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(255, v)); img.data[i + 3] = 255;
  }
  h.putImageData(img, 0, 0);
  const normal = new THREE.CanvasTexture(normalFromHeight(hc, 1.1));
  // Rauheit: Lack glatt, Gummi/Schmutz matt
  const rough = new THREE.CanvasTexture(noiseCanvas(64, (rg, s) => {
    rg.fillStyle = '#9a9a9a'; rg.fillRect(0, 0, s, s);
    for (let i = 0; i < 500; i++) { const v = 150 + rnd() * 100; rg.fillStyle = `rgb(${v},${v},${v})`; rg.fillRect(rnd() * s, rnd() * s, 2, 2); }
  }));
  const tex = new THREE.CanvasTexture(color);
  tex.colorSpace = THREE.SRGBColorSpace;
  for (const t of [tex, normal, rough]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; }
  curbMaps = { color: tex, normal, rough };
  return curbMaps;
}

function flareTexture(size, inner, outer) {
  const c = noiseCanvas(size, (g, s) => {
    const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, inner);
    grd.addColorStop(0.25, outer);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class UltraDetail {
  constructor({ scene, track, decor, env, scenery }) {
    this.group = new THREE.Group();
    this.group.name = 'UltraDetail';
    this.track = track;
    this.env = env; this.decor = decor;
    this.uni = { uTime: { value: 0 } };
    this.#road();
    this.#curbs();
    this.#barriers();
    if (scenery !== 'follower') this.#fence();   // Follower City: kein Zaun, man soll die Häuser sehen
    this.#gravel(decor);
    this.#stands(decor);
    this.#marshals(decor);
    this.#brakeBoards();
    if (scenery !== 'desert' && scenery !== 'city' && scenery !== 'polar' && scenery !== 'harbor') this.#grass(decor, scenery);
    if (!env.isNight) this.#flare();
    scene.add(this.group);
    this.scene = scene;
    // gestochen scharfe Texturen auch aus flachem Winkel (Asphalt, Curbs, Werbetafeln)
    scene.traverse((o) => {
      for (const m of [].concat(o.material || [])) for (const k of ['map', 'normalMap', 'roughnessMap']) {
        const t = m[k];
        if (t && t.anisotropy < 16) { t.anisotropy = 16; t.needsUpdate = true; }
      }
    });
  }

  update(dt) {
    this.uni.uTime.value += dt;
    (this.track.timeU ||= { value: 0 }).value += dt;   // Regentropfen-Ringe in den Pfützen
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.isMesh || o.isInstancedMesh) { o.geometry.dispose(); } });
    // Straße zurück auf normal
    const m = this.track.roadMat;
    if (m && this.oldRoad) { Object.assign(m, this.oldRoad); m.needsUpdate = true; }
    const c = this.track.curbMat;
    if (c && this.oldCurb) { Object.assign(c, this.oldCurb); c.needsUpdate = true; }
    const b = this.track.barrierMat;
    if (b && this.oldBarrier) { Object.assign(b, this.oldBarrier); b.needsUpdate = true; }
    const gv = this.gravelMat;
    if (gv && this.oldGravel) { Object.assign(gv, this.oldGravel); gv.needsUpdate = true; }
  }

  // Mauern wie an echten Strecken: Betonsockel, Werbebanden (erfundene Marken), weiß-rote Abschnitte
  #barriers() {
    const m = this.track.barrierMat;
    if (!m) return;
    this.oldBarrier = { map: m.map, normalMap: m.normalMap, roughness: m.roughness, metalness: m.metalness };
    const t = barrierAtlas();
    m.map = t.color;
    m.normalMap = t.normal;
    m.normalScale = new THREE.Vector2(0.8, 0.8);
    m.roughness = 0.55;
    m.metalness = 0;
    m.needsUpdate = true;
  }

  // Fangzaun über den Mauern (Maschendraht + Pfosten), wie an jeder echten Rennstrecke
  #fence() {
    const tr = this.track, H0 = 1.2, H1 = 4.4, offen = (sign, s) => sign < 0 && this.decor?.boxen && s > 78 && s < 234;   // vor der Boxengasse kein Zaun
    const tex = fenceTexture();
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.04, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.45, metalness: 0.6, color: '#a9aeb6' });
    mat.userData.noAO = true;
    // Ferne: Drähte werden dünner als ein Pixel -> statt Punkte-Muster weich halbdurchsichtig (Kantenglättung per MSAA)
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `
        { vec2 dx = dFdx(vMapUv * 128.0), dy = dFdy(vMapUv * 128.0);
          float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
          diffuseColor.a = clamp(diffuseColor.a * (1.0 + lod * 0.45), 0.0, 1.0) * (1.0 - smoothstep(3.0, 7.0, lod) * 0.6); }
        #include <alphatest_fragment>`);
    };
    mat.customProgramCacheKey = () => 'catchFence';
    const posts = [];
    for (const sign of [1, -1]) {
      const pos = [], uv = [], idx = [];
      const n = tr.samples.length;
      for (let k = 0; k <= n; k++) {
        const smp = tr.samples[k % n];
        const o = sign > 0 ? smp.wallPlus : -smp.wallMinus;
        const x = smp.pos.x + smp.side.x * (o + sign * 0.05), z = smp.pos.z + smp.side.z * (o + sign * 0.05);
        pos.push(x, smp.h + H0, z, x, smp.h + H1, z);
        const u = (k === n ? tr.length : smp.s) / 1.6;
        uv.push(u, 0, u, (H1 - H0) / 1.6);
        if (k > 0 && !offen(sign, smp.s)) { const p = (k - 1) * 2; idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, mat);
      mesh.name = 'CatchFence';
      this.group.add(mesh);
      // Pfosten alle ~4 m
      for (let s = 0; s < tr.length; s += 4) {
        if (offen(sign, s)) continue;
        const smp = tr.samples[Math.floor(s / tr.ds) % n];
        const o = sign > 0 ? smp.wallPlus : -smp.wallMinus;
        posts.push(new THREE.Vector3(smp.pos.x + smp.side.x * (o + sign * 0.1), smp.h, smp.pos.z + smp.side.z * (o + sign * 0.1)));
      }
    }
    const pg = new THREE.CylinderGeometry(0.045, 0.05, H1 + 0.15, 6);
    pg.translate(0, (H1 + 0.15) / 2, 0);
    const pm = new THREE.MeshStandardMaterial({ color: '#5d636e', roughness: 0.45, metalness: 0.7 });
    // in Stücken (nur Sichtbares wird gezeichnet)
    const cells = new Map();
    for (const p of posts) { const k = `${Math.floor(p.x / 200)},${Math.floor(p.z / 200)}`; (cells.get(k) || cells.set(k, []).get(k)).push(p); }
    const mtx = new THREE.Matrix4();
    for (const arr of cells.values()) {
      const im = new THREE.InstancedMesh(pg, pm, arr.length);
      arr.forEach((p, i) => im.setMatrixAt(i, mtx.makeTranslation(p.x, p.y, p.z)));
      im.computeBoundingSphere();
      im.castShadow = true;
      this.group.add(im);
    }
  }

  // Tribünen wie echt: Werbebande vorne, Stahlträger unter dem Dach, Sponsor-Schild an der Dachkante,
  // Wellblech-Rückwand. Je Material ein Zeichen-Auftrag pro Bereich (Instanzen).
  #stands(decor) {
    const list = decor?.grandstands;
    if (!list?.length) return;
    const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const plane = (w, h, x, y, z, ry = 0, u0 = 0, u1 = 1) => {
      const g = new THREE.PlaneGeometry(w, h);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0));
      return g.rotateY(ry).translate(x, y, z);
    };
    const merge = (arr) => mergeSimple(arr);
    // Stahl: Querträger unter dem Dach + Längsträger + schräge Streben
    const steel = [];
    for (let k = 0; k <= 6; k++) steel.push(box(0.22, 0.55, 11, -15 + k * 5, 10.5, -3.5));
    steel.push(box(31, 0.35, 0.25, 0, 10.55, 1.6), box(31, 0.35, 0.25, 0, 10.55, -3.5), box(31, 0.35, 0.25, 0, 10.55, -8.2));
    for (let k = 0; k <= 6; k++) { const g = new THREE.BoxGeometry(0.12, 4.2, 0.12); g.rotateX(-0.85); g.translate(-15 + k * 5, 8.6, -6.6); steel.push(g); }
    const steelMat = new THREE.MeshStandardMaterial({ color: '#8b9099', roughness: 0.45, metalness: 0.75 });
    // Werbebande vorne (gleicher Atlas wie die Streckenmauer)
    const ads = barrierAtlas();
    const adTex = ads.color.clone(); adTex.needsUpdate = true; adTex.repeat.set(1, 1);
    const fascia = plane(30, 1.25, 0, 0.82, 0.215, 0);   // 30 m = 2,5 Felder à 12 m (u unten umgerechnet)
    const fasciaMat = new THREE.MeshStandardMaterial({ map: adTex, roughness: 0.5 });
    adTex.repeat.set(1, 0.7); adTex.offset.set(0, 0.3);   // nur der Werbeteil (obere 70 %)
    { const uv = fascia.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (2.5 / 8)); }
    // Sponsor-Schild an der Dachkante
    const signTex = signTexture();
    const sign = plane(31, 0.75, 0, 10.75, 2.03, 0);
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: this.env.isNight ? 0.9 : 0.05 });
    // Wellblech-Rückwand oben (zwischen Sitzen und Dach), innen sichtbar
    const ribTex = ribTexture();
    const back = plane(30.6, 4.9, 0, 8.45, -8.05, 0, 0, 12);
    const backMat = an() ? eben(new THREE.MeshStandardMaterial({ color: '#a9adb5', roughness: 0.5, metalness: 0.45, side: THREE.DoubleSide }), 'wellblech', { m: 2.6, r: 1.3 })
      : new THREE.MeshStandardMaterial({ map: ribTex.color, normalMap: ribTex.normal, roughness: 0.5, metalness: 0.55, side: THREE.DoubleSide });
    const night = this.env.isNight;
    if (night && decor.crowdUniforms) decor.crowdUniforms.uLift.value = 0.55;
    const parts = [
      { geometry: merge(steel), material: steelMat, shadow: true },
      { geometry: fascia, material: fasciaMat },
      { geometry: sign, material: signMat },
      { geometry: back, material: backMat, shadow: true },
    ];
    if (night) {
      // Leuchtbänder unter dem Dach (nach unten strahlend) + heller Schein auf der Rückwand
      const lamps = [];
      for (const z of [0.9, -2.2, -5.3]) lamps.push(new THREE.PlaneGeometry(29, 0.22).rotateX(Math.PI / 2).translate(0, 10.2, z));
      parts.push({ geometry: merge(lamps), material: new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4e0').multiplyScalar(3), fog: false }) });
      backMat.emissive.set('#3a3a40');
      steelMat.emissive.set('#2a2a30');
    }
    const up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    const cells = new Map();
    for (const gs of list) { const k = `${Math.floor(gs.pos.x / 320)},${Math.floor(gs.pos.z / 320)}`; (cells.get(k) || cells.set(k, []).get(k)).push(gs); }
    for (const arr of cells.values()) {
      for (const p of parts) {
        const im = new THREE.InstancedMesh(p.geometry, p.material, arr.length);
        arr.forEach((gs, i) => im.setMatrixAt(i, m4.compose(gs.pos, q.setFromAxisAngle(up, gs.yaw), one)));
        im.computeBoundingSphere();
        im.castShadow = !!p.shadow;
        im.receiveShadow = true;
        this.group.add(im);
      }
    }
  }

  // Streckenposten: Häuschen hinter der Mauer (weiß mit orangem Band), daneben ein Marshal im orangen
  // Overall mit Fahne – alle ~300 m, abwechselnd links und rechts. Ein Modell mit Vertex-Farben = 1 Zeichen-Auftrag.
  #marshals(decor) {
    if (!decor) return;
    const tr = this.track, list = [];
    let k = 0;
    for (let s = 120; s < tr.length - 60; s += 300, k++) {
      const sign = k % 2 ? 1 : -1;
      const b = decor.besideTrack(s, sign, 2.6);
      if (!decor.isFree([b.pos], 2.5)) continue;
      list.push(b);
    }
    if (!list.length) return;
    const parts = [];
    const add = (g, hex) => {
      g = g.index ? g.toNonIndexed() : g;
      for (const k2 of Object.keys(g.attributes)) if (k2 !== 'position' && k2 !== 'normal') g.deleteAttribute(k2);
      const c = new THREE.Color(hex), n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      parts.push(g);
    };
    add(new THREE.BoxGeometry(3.4, 0.9, 2.2).translate(0.4, 0.45, 0), '#8d9096');                // Podest (Marshal schaut über die Mauer)
    add(new THREE.BoxGeometry(2.4, 2.1, 1.8).translate(0, 1.25, 0), '#e9e9e4');                 // Hütte
    add(new THREE.BoxGeometry(2.42, 0.28, 1.82).translate(0, 1.85, 0), '#f26a12');              // oranges Band
    add(new THREE.PlaneGeometry(1.9, 0.6).translate(0, 1.4, 0.905), '#1a1f27');                 // Fenster
    add(new THREE.BoxGeometry(2.9, 0.14, 2.3).translate(0, 2.37, 0.1), '#3b3e44');              // Dach
    // Marshal (orange Overall, weißer Helm), steht neben der Hütte zur Strecke gewandt
    const mx = 1.75, mz = 0.55;
    for (const sx of [-0.1, 0.1]) add(new THREE.CylinderGeometry(0.085, 0.075, 0.85, 8).translate(mx + sx, 0.62, mz), '#e8661a');
    add(new THREE.CylinderGeometry(0.2, 0.17, 0.66, 10).translate(mx, 1.36, mz), '#f27a1e');
    for (const sx of [-0.25, 0.25]) add(new THREE.CylinderGeometry(0.055, 0.05, 0.62, 6).translate(mx + sx, 1.32, mz), '#f27a1e');
    add(new THREE.SphereGeometry(0.115, 12, 10).translate(mx, 1.83, mz), '#d9a982');
    add(new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(mx, 1.86, mz), '#f2f2f2');
    // Fahne (eingerollt am Stock, gelb) in der rechten Hand
    add(new THREE.CylinderGeometry(0.012, 0.012, 1.25, 5).rotateZ(0.25).translate(mx + 0.38, 1.45, mz + 0.05), '#cfcfcf');
    add(new THREE.PlaneGeometry(0.5, 0.42).translate(mx + 0.62, 1.82, mz + 0.05), '#ffd21e');
    for (const g of parts.slice(1)) g.translate(0, 0.8, 0);   // alles außer dem Podest steht oben drauf
    const geo = mergeGeometries(parts);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
    const up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    const cells = new Map();
    for (const b of list) { const key = `${Math.floor(b.pos.x / 400)},${Math.floor(b.pos.z / 400)}`; (cells.get(key) || cells.set(key, []).get(key)).push(b); }
    for (const arr of cells.values()) {
      const im = new THREE.InstancedMesh(geo, mat, arr.length);
      arr.forEach((b, i) => im.setMatrixAt(i, m4.compose(b.pos, q.setFromAxisAngle(up, b.yaw), one)));
      im.computeBoundingSphere();
      im.castShadow = true; im.receiveShadow = true;
      im.name = 'MarshalPost';
      this.group.add(im);
    }
  }

  // Bremspunkt-Schilder (150 / 100 / 50 m) vor jeder starken Kurve, auf der Außenseite – wie an echten Strecken
  #brakeBoards() {
    const tr = this.track, v = tr.speedProfile, n = tr.samples.length;
    if (!v) return;
    const spots = [];
    let lastS = -1e9;
    for (let i = 0; i < n; i++) {
      // Bremsbeginn: hier fällt die Wunschgeschwindigkeit deutlich ab und das Minimum danach ist tief
      const a = v[i], b = v[(i + 1) % n];
      if (!(a - b > 0.05 && v[(i - 1 + n) % n] - a < 0.02)) continue;
      let k = i, min = a;
      while (k < i + n && v[(k + 1) % n] <= v[k % n] + 0.001) { k++; min = Math.min(min, v[k % n]); }
      if (a - min < a * 0.3) continue;   // nur echte Bremszonen
      const smp = tr.samples[i];
      if (smp.s - lastS < 250) continue;
      lastS = smp.s;
      const apex = tr.samples[k % n];
      const sign = apex.curvature > 0 ? -1 : 1;
      spots.push({ s: smp.s, sign });
    }
    if (!spots.length) return;
    const atlas = boardAtlas();
    const post = new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6).translate(0, 0.55, 0);
    const postMat = new THREE.MeshStandardMaterial({ color: '#cfd2d6', roughness: 0.5, metalness: 0.6 });
    const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), m4 = new THREE.Matrix4();
    const boards = [[], [], []], posts = [];
    for (const { s: s0, sign } of spots) {
      [100, 50, 0].forEach((back, j) => {
        const p = tr.pointAt(s0 - back);
        const pos = p.pos.clone().addScaledVector(p.side, sign * (tr.halfWidth + 3.2));
        const face = p.tangent.clone().negate();   // schaut den ankommenden Autos entgegen
        const yaw = Math.atan2(face.x, face.z);
        boards[j].push(m4.compose(pos.clone().setY(pos.y + 1.15), q.setFromAxisAngle(up, yaw), one).clone());
        posts.push(m4.compose(pos.clone().addScaledVector(p.side, -0.35), q.setFromAxisAngle(up, yaw), one).clone(), m4.compose(pos.clone().addScaledVector(p.side, 0.35), q, one).clone());
      });
    }
    const backMat = new THREE.MeshStandardMaterial({ color: '#8a8d92', roughness: 0.6, metalness: 0.3 });
    boards.forEach((list, j) => {
      const g = new THREE.PlaneGeometry(1.0, 0.75);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (j + uv.getX(i)) / 3);
      const mat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.5, emissive: '#ffffff', emissiveMap: atlas, emissiveIntensity: this.env.isNight ? 0.5 : 0 });
      const im = new THREE.InstancedMesh(g, mat, list.length);
      list.forEach((x, i) => im.setMatrixAt(i, x));
      im.computeBoundingSphere();
      im.castShadow = true;
      this.group.add(im);
      // graue Rückseite (sonst wäre die Zahl von hinten gespiegelt zu sehen)
      const back = new THREE.InstancedMesh(g.clone().rotateY(Math.PI).translate(0, 0, -0.01), backMat, list.length);
      list.forEach((x, i) => back.setMatrixAt(i, x));
      back.computeBoundingSphere();
      this.group.add(back);
    });
    const pim = new THREE.InstancedMesh(post, postMat, posts.length);
    posts.forEach((x, i) => pim.setMatrixAt(i, x));
    pim.computeBoundingSphere();
    pim.castShadow = true;
    this.group.add(pim);
  }

  // Kiesbett: echte Kiesel (hell-grau/beige, mit Schatten zwischen den Steinen)
  #gravel(decor) {
    const m = decor?.gravelMat;
    if (!m || m.userData.foto) return;   // schon echtes Kies-Foto
    this.gravelMat = m;
    this.oldGravel = { map: m.map, normalMap: m.normalMap, roughness: m.roughness };
    const t = gravelMaps();
    m.map = t.color;
    m.normalMap = t.normal;
    // Kiesbett-Band: u = quer über ~15 m, v = 6 m pro Einheit -> Kiesel nicht verzerren
    t.color.repeat.set(2.5, 1); t.normal.repeat.set(2.5, 1);
    m.normalScale = new THREE.Vector2(1.4, 1.4);
    m.roughness = 0.95;
    m.needsUpdate = true;
  }

  // Curbs wie echt: abgefahrener Lack, Gummistreifen, Schmutz an den Rändern, Rillen quer zur Fahrtrichtung
  // und eine leichte Wölbung (über eine Normalenkarte – keine zusätzlichen Ecken nötig)
  #curbs() {
    const m = this.track.curbMat;
    if (!m) return;
    const maps = getCurbMaps();
    this.oldCurb = { map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap, roughness: m.roughness };
    m.map = maps.color;
    m.normalMap = maps.normal;
    m.normalScale = new THREE.Vector2(1.5, 1.5);
    m.roughness = 0.76;
    m.needsUpdate = true;
  }

  #road() {
    const m = this.track.roadMat;
    if (!m) return;
    const { normal, rough } = getRoadMaps();
    this.oldRoad = { normalMap: m.normalMap, roughnessMap: m.roughnessMap };
    // (Körnung + Glanz macht jetzt UltraRoad.js im Shader – die alte, über die ganze Breite gestreckte
    //  Rauheitskarte machte große glänzende Flecken, die wie Kopfsteinpflaster aussahen)
    m.normalMap = normal;
    m.normalScale = new THREE.Vector2(0.55, 0.55);
    m.needsUpdate = true;
  }

  // Grasbüschel: 6 schmale Halme pro Büschel, im Wind wiegend (Shader), nur nahe der Strecke
  #grass(decor, scenery) {
    // kurzer, dichter Rasen: Büschel aus 14 feinen, spitzen Halmen (10–28 cm), leicht gebogen
    const pos = [], col = [];
    const tip = new THREE.Color(scenery === 'mountain' ? '#8d9c5a' : '#9aa85c'), root = new THREE.Color('#2f4a1e');
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.16;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.1 + Math.random() * 0.18, w = 0.012 + Math.random() * 0.01;
      const yaw = Math.random() * Math.PI, lean = (Math.random() - 0.5) * 0.12;
      const cx = Math.cos(yaw) * w, cz = Math.sin(yaw) * w, lx = Math.cos(a) * lean, lz = Math.sin(a) * lean;
      const v = [[x - cx, 0, z - cz], [x + cx, 0, z + cz], [x + lx, h, z + lz]];
      for (const p of v) pos.push(...p);
      const t = tip.clone().offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.08);
      col.push(...root.toArray(), ...root.toArray(), ...t.toArray());
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    mat.userData.noAO = true;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.uni.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 wp0 = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          // in der Ferne flacher werden statt plötzlich zu verschwinden
          float camD = distance(wp0.xyz, cameraPosition);
          transformed.y *= 1.0 - smoothstep(55.0, 100.0, camD);
          float sway = sin(uTime * 1.8 + wp0.x * 0.35 + wp0.z * 0.27) * 0.12 + sin(uTime * 3.1 + wp0.x) * 0.04;
          transformed.x += sway * position.y * 1.2;`);
    };
    const tr = this.track, list = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let s = 0; s < tr.length; s += 0.45) {
      for (const sign of [1, -1]) {
        for (let n = 0; n < 2; n++) {
          const extra = 1.2 + Math.pow(Math.random(), 1.6) * 24;
          const p = decor.besideTrack(s + Math.random() * 1.1, sign, extra);
          if (!decor.isFree([p.pos], 1.2)) continue;
          const sc = 0.8 + Math.random() * 0.6;
          m.compose(p.pos, q.setFromAxisAngle(up, Math.random() * 6.28), new THREE.Vector3(sc, sc, sc));
          list.push(m.clone());
        }
      }
    }
    // in Stücken, damit nur sichtbares Gras gezeichnet wird
    const cells = new Map();
    const v = new THREE.Vector3();
    for (const x of list) {
      v.setFromMatrixPosition(x);
      const key = `${Math.floor(v.x / 90)},${Math.floor(v.z / 90)}`;
      (cells.get(key) || cells.set(key, []).get(key)).push(x);
    }
    this.grassCells = [];
    for (const arr of cells.values()) {
      const im = new THREE.InstancedMesh(geo, mat, arr.length);
      this.grassCells.push(im);
      arr.forEach((x, i) => im.setMatrixAt(i, x));
      im.computeBoundingSphere();
      im.receiveShadow = true;
      this.group.add(im);
    }
    this.grassCount = list.length;
  }

  // Eigene Blendenflecke: Sprites auf der Linie Sonne -> Bildmitte (funktioniert auch mit Nachbearbeitung)
  #flare() {
    const glow = flareTexture(256, 'rgba(255,250,235,1)', 'rgba(255,220,160,0.35)');
    const ring = flareTexture(128, 'rgba(255,255,255,0)', 'rgba(170,200,255,0.5)');
    const defs = [[glow, 0.55, 0, 0.9], [ring, 0.06, 0.45, 0.35], [ring, 0.1, 0.7, 0.3], [ring, 0.16, 1.05, 0.22], [ring, 0.07, 1.35, 0.3]];
    this.flares = defs.map(([map, size, dist, op]) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: op }));
      sp.userData = { size, dist, op };
      sp.renderOrder = 999;
      sp.frustumCulled = false;
      this.group.add(sp);
      return sp;
    });
  }

  // jedes Bild: Sonne auf den Bildschirm projizieren und Flecke entlang der Achse verteilen
  updateCamera(camera) {
    // Gras nur in der Nähe zeichnen (weiter weg sieht man die Halme eh nicht -> spart viele Dreiecke)
    if (this.grassCells) {
      const cp = camera.position;
      for (const im of this.grassCells) {
        const bs = im.boundingSphere, d = Math.hypot(bs.center.x - cp.x, bs.center.z - cp.z) - bs.radius;
        im.visible = d < 100;
      }
    }
    if (!this.flares) return;
    const sun = this.env.sunDir.clone().multiplyScalar(5000).add(camera.position).project(camera);
    const vis = sun.z < 1 && Math.abs(sun.x) < 1.3 && Math.abs(sun.y) < 1.3;
    const fade = vis ? THREE.MathUtils.clamp(1.3 - Math.hypot(sun.x, sun.y) * 0.75, 0, 1) : 0;
    const ndc = new THREE.Vector3();
    for (const sp of this.flares) {
      const { size, dist, op } = sp.userData;
      sp.visible = fade > 0.01;
      if (!sp.visible) continue;
      ndc.set(sun.x * (1 - dist * 2), sun.y * (1 - dist * 2), 0.5).unproject(camera);
      const dir = ndc.sub(camera.position).normalize();
      sp.position.copy(camera.position).addScaledVector(dir, 2);
      const h = 2 * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      sp.scale.setScalar(size * h);
      sp.material.opacity = op * fade;
    }
  }
}

// kleine Variante von mergeGeometries für gleichartige Geometrien (position/normal/uv + index)
function mergeSimple(geos) {
  const pos = [], nor = [], uv = [], idx = [];
  let off = 0;
  for (const g of geos) {
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    uv.push(...g.attributes.uv.array);
    for (const i of g.index.array) idx.push(i + off);
    off += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}
