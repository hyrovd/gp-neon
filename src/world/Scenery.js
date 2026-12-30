import * as THREE from 'three';
import { ultraTreeParts } from './UltraTrees.js?v=20261230192554';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildFollowerCity } from './FollowerCity.js?v=20261230192554';
import { sandTexture } from '../utils/textures.js?v=20261230192554';
import { fotoGlsl, fotoEinbau, fotoKey } from '../utils/foto.js?v=20261230192554';
import { an, relief, stoff, eben, nr, L } from './F1Foto.js?v=20261230192554';

// Eigene Landschaft je Strecke: Stadt, Küste, Wüste, Berge, Park.
// Alles aus einfachen Formen gebaut und pro Typ als InstancedMesh gezeichnet (schnell).
// Platzierung: zufällig, aber gleich bei jedem Laden (fester Startwert), nie auf/zu nah an der Strecke.

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const up = new THREE.Vector3(0, 1, 0);
const mtx = (x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, yaw), new THREE.Vector3(sx, sy, sz));

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Fassade mit Fenstern (ein Teil leuchtet)
function facadeTexture(r, base, lit) {
  return canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let y = 6; y < h - 4; y += 12) {
      for (let x = 6; x < w - 4; x += 10) {
        const on = r() < 0.38;
        g.fillStyle = on ? lit[(r() * lit.length) | 0] : 'rgba(255,255,255,0.05)';
        g.fillRect(x, y, 6, 7);
      }
    }
  });
}

// Ultra: echter Felsbrocken – unregelmäßig (Rauschen in mehreren Stufen), flache Bruchflächen,
// dunklere Spalten und hellere Kanten (Vertex-Farben), Unterseite flach (liegt auf dem Boden)
const rockCache = {};
function ultraRock(seed = 1, detail = 3) {
  const key = seed + '_' + detail;
  if (rockCache[key]) return rockCache[key];
  let g = new THREE.IcosahedronGeometry(1, detail);   // 3 = 1280 Dreiecke (kleine Steine), 4 = 5120 (große Felsen)
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);   // gemeinsame Ecken -> weiche Schattierung statt Dreiecks-Facetten
  const p = g.attributes.position, n = p.count;
  const h = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.3) * 43758.5453; return v - Math.floor(v); };
  // ein paar zufällige "Bruchebenen" schneiden den Stein an (kantig wie echter Fels)
  const planes = [];
  for (let k = 0; k < 7; k++) {
    const d = new THREE.Vector3(h(k, 1, 2) - 0.5, (h(k, 3, 4) - 0.5) * 0.8, h(k, 5, 6) - 0.5).normalize();
    planes.push([d, 0.72 + h(k, 7, 8) * 0.2]);
  }
  const v = new THREE.Vector3(), col = new Float32Array(n * 3), disp = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i);
    const dir = v.clone().normalize();
    let r = 1 + 0.18 * (Math.sin(dir.x * 3.1 + seed) * Math.sin(dir.y * 2.7 + 1.3) * Math.sin(dir.z * 3.3 + seed * 2)) + 0.06 * Math.sin(dir.x * 9 + dir.z * 7 + seed) + 0.03 * Math.sin(dir.y * 21 + dir.x * 17);
    // zerklüftet: "Grat-Rauschen" (|sin|) in zwei Stufen -> Risse und Kanten statt Kartoffel-Form
    const rg = (f, o) => 1 - Math.abs(Math.sin(dir.x * f + o) + Math.sin(dir.y * f * 1.3 + o * 2) * 0.7 + Math.sin(dir.z * f * 0.9 + o * 3) * 0.6) / 2.3;
    r += (rg(5.0, seed) - 0.5) * 0.12 + (rg(13.0, seed * 1.7) - 0.5) * 0.06;
    for (const [pd, dist] of planes) { const k = dir.dot(pd); if (k > 0) r = Math.min(r, dist / k); }
    v.copy(dir).multiplyScalar(r);
    if (v.y < -0.35) v.y = -0.35 + (v.y + 0.35) * 0.15;   // flache Unterseite
    p.setXYZ(i, v.x, v.y, v.z);
    disp[i] = r;
  }
  g.computeVertexNormals();
  const nm = g.attributes.normal, c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const up = nm.getY(i), k = disp[i];
    // Spalten (eingedrückt) dunkler, Oberseite heller (Staub/Licht), leichte Fleckigkeit
    c.setScalar(Math.max(0.25, 0.62 + (k - 0.95) * 1.8 + up * 0.1));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  rockCache[key] = g;
  return g;
}

// Fels-Material: feine Körnung + dunkle Flecken/Flechten aus 3D-Rauschen (keine Textur nötig)
function rockMaterial(color, foto = 'fels', hell = color) {
  if (an()) return stoff(new THREE.MeshStandardMaterial({ color: hell, vertexColors: true, roughness: 0.92 }), foto, { m: foto === 'felsmoos' ? 6 : 5, r: 1.6, natur: true });   // echtes Fels-Foto statt Rauschen
  const m = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.92 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRP;
      float rh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float rn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(rh(i), rh(i + vec3(1,0,0)), f.x), mix(rh(i + vec3(0,1,0)), rh(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(rh(i + vec3(0,0,1)), rh(i + vec3(1,0,1)), f.x), mix(rh(i + vec3(0,1,1)), rh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float n1 = rn(vRP * 6.0), n2 = rn(vRP * 23.0), n3 = rn(vRP * 2.2 + 7.0);
        diffuseColor.rgb *= 0.78 + n1 * 0.25 + n2 * 0.14;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.6, 0.5), smoothstep(0.62, 0.72, n3) * 0.6); }`);
  };
  m.customProgramCacheKey = () => 'ultraRock';
  return m;
}

// Ultra: Saguaro-Kaktus – Stamm und gebogene Arme als Röhren mit echten Rippen (Silhouette),
// runde Spitzen, unten dunkler/verholzt, oben frischer. variant 0..2 = unterschiedliche Arme.
const cactusCache = {};
function ultraCactus(variant) {
  if (cactusCache[variant]) return cactusCache[variant];
  const RIBS = 12, RAD = RIBS * 2;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const parts = [];
  const limb = (pts, r, segs) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, segs, r, RAD, false);
    // Spitze: Halbkugel mit gleicher Rippen-Teilung
    const end = pts[pts.length - 1], tan = curve.getTangent(1);
    const cap = new THREE.SphereGeometry(r, RAD, 5, 0, Math.PI * 2, 0, Math.PI / 2);
    cap.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), tan)).translate(end.x, end.y, end.z);
    for (const geo of [g, cap]) {
      // Rippen: Punkte rund um die Achse nach außen/innen schieben (Rillen zwischen den Rippen)
      const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const around = geo === g ? uv.getY(i) : uv.getX(i);
        const rib = Math.abs(Math.cos(around * Math.PI * RIBS));     // 1 = Rippe, 0 = Rille
        const k = r * (0.1 * rib - 0.06);
        pos.setXYZ(i, pos.getX(i) + nrm.getX(i) * k, pos.getY(i) + nrm.getY(i) * k, pos.getZ(i) + nrm.getZ(i) * k);
      }
      geo.deleteAttribute('uv');
      parts.push(geo.toNonIndexed());
    }
  };
  const H = [7.2, 6.4, 8.0][variant];
  limb([V(0, -0.3, 0), V(0.03, H * 0.5, 0.02), V(0, H, 0)], 0.42, 6);
  const arm = (side, h, out, up, r) => {
    const sx = Math.cos(side), sz = Math.sin(side);
    limb([V(0, h, 0), V(sx * out * 0.6, h + 0.05, sz * out * 0.6), V(sx * out, h + 0.45, sz * out), V(sx * out * 1.03, h + up * 0.6, sz * out * 1.03), V(sx * out, h + up, sz * out)], r, 12);
  };
  if (variant === 0) { arm(0, 2.8, 1.0, 2.6, 0.3); arm(Math.PI, 3.6, 0.85, 2.0, 0.28); }
  if (variant === 1) { arm(0.4, 2.4, 0.95, 2.2, 0.3); }
  if (variant === 2) { arm(0.2, 3.0, 1.05, 2.9, 0.31); arm(Math.PI + 0.3, 2.5, 0.9, 2.3, 0.29); arm(Math.PI / 2, 4.6, 0.7, 1.6, 0.25); }
  const geo = mergeGeometries(parts);
  geo.computeVertexNormals();
  // Farbe: unten verholzt grau-braun, oben frisches Graugrün, Rillen dunkler (über die Normalen-Abweichung nicht nötig: AO aus Höhe)
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color(), lo = new THREE.Color('#9a9077'), hi = new THREE.Color('#7d9070');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    c.copy(lo).lerp(hi, Math.min(1, Math.max(0, (y - 0.1) / 2.4))).convertSRGBToLinear();
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return (cactusCache[variant] = geo);
}

function cactusMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vCP;
      float ch(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { // Stachel-Punkte (hell) entlang der Rippen + leichte Fleckigkeit
        vec3 q = vCP * 26.0, cell = floor(q);
        float sp = smoothstep(0.22, 0.1, length(fract(q) - 0.5)) * step(0.72, ch(cell));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.76, 0.62), sp * 0.45);
        diffuseColor.rgb *= 0.88 + ch(floor(vCP * 2.5)) * 0.2; }`);
  };
  m.customProgramCacheKey = () => 'ultraCactus';
  return m;
}

// Ultra: Tafelberg wie im Monument Valley – Geröllhang unten, steile Wand mit Erosionsrinnen und Simsen,
// Gesteinsschichten in Rot/Ocker/Creme (Vertex-Farben), harte Deckschicht oben. Einheitsgröße (Radius 1, Höhe 1).
function ultraMesa() {
  const g = new THREE.CylinderGeometry(1, 1, 1, 72, 40, false);
  g.translate(0, 0.5, 0);
  const p = g.attributes.position, n = p.count, col = new Float32Array(n * 3);
  const strata = [[0.62, 0.27, 0.16], [0.72, 0.36, 0.2], [0.58, 0.24, 0.15], [0.8, 0.52, 0.32], [0.66, 0.3, 0.18], [0.86, 0.66, 0.46]];
  const groove = (a, t) => 0.05 * Math.sin(a * 9 + 1.3) + 0.035 * Math.sin(a * 23 + t * 2) + 0.022 * Math.sin(a * 51 + 4) + 0.012 * Math.sin(a * 97);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rr = Math.hypot(x, z);
    const a = Math.atan2(z, x);
    let r;
    let t = y;
    if (y >= 0.999 && rr < 0.999) {           // Deckel: leicht gewölbt, Rand folgt der Wand
      const g0 = 1 + groove(a, 1);
      p.setXYZ(i, x * g0, 1 + (1 - rr) * 0.03, z * g0);
      c.setRGB(...strata[5]).multiplyScalar(0.9).convertSRGBToLinear();
      col.set([c.r, c.g, c.b], i * 3);
      continue;
    }
    if (y <= 0.001 && rr < 0.999) { p.setXYZ(i, x * 1.5, 0, z * 1.5); c.setRGB(...strata[1]).convertSRGBToLinear(); col.set([c.r, c.g, c.b], i * 3); continue; }
    if (t < 0.28) r = 1.5 - (t / 0.28) ** 0.6 * 0.5;       // Geröllhang (konkav)
    else r = 1.0 + (t > 0.55 && t < 0.58 ? 0.03 : 0) + (t > 0.8 && t < 0.83 ? 0.035 : 0) + (t > 0.95 ? 0.025 : 0);   // Wand mit Simsen + Deckschicht
    const gr = groove(a, t) * (t < 0.28 ? 0.4 : 1);
    r += gr;
    p.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
    // Schichten nach Höhe, Rinnen dunkler, Geröll heller/staubig
    const band = strata[((Math.floor(t * 17 + Math.sin(a * 3) * 0.3) % 5) + 5) % 5];
    c.setRGB(...band);
    if (t < 0.28) c.lerp(new THREE.Color(0.74, 0.5, 0.32), 0.45);
    c.multiplyScalar(0.82 + gr * 4).convertSRGBToLinear();
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// Ultra: echte Bürohaus-Fassade bei Nacht – Stockwerke (Deckenbänder), Fensterpfosten, Fenster meist
// warmweiß, manche neutral/kühl (Bildschirme), ganze Etagen hell (Büros) oder dunkel, Vorhänge = gedimmt.
function realFacadeTexture(r, base, night) {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const fh = 32, cw = 16;   // Stockwerk- und Fensterraster (px)
    for (let y = 0; y < h; y += fh) {
      const floorMode = r();   // ganze Etage: 0..0.2 hell (Büro), 0.2..0.55 dunkel, sonst gemischt
      for (let x = 0; x < w; x += cw) {
        let on;
        if (floorMode < 0.18) on = r() < 0.92;
        else if (floorMode < 0.55) on = r() < 0.06;
        else on = r() < 0.38;
        if (!night) on = false;
        const k = r();
        let col;
        if (on) {
          const t = r();
          col = t < 0.62 ? [255, 214, 150] : t < 0.88 ? [244, 240, 228] : t < 0.97 ? [180, 215, 255] : [120, 170, 255];
          const dim = 0.45 + r() * 0.55;   // Vorhänge / weiter hinten im Raum
          g.fillStyle = `rgb(${col.map((c) => Math.round(c * dim)).join(',')})`;
        } else g.fillStyle = night ? `rgba(20,26,40,${0.8 + k * 0.2})` : `rgba(${150 + k * 40},${170 + k * 40},${195 + k * 30},0.9)`;
        g.fillRect(x + 2, y + 6, cw - 4, fh - 11);
        // Raum-Tiefe: obere Fensterkante etwas dunkler (Decke)
        if (on) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x + 2, y + 6, cw - 4, 4); }
      }
      // Deckenband (Geschossdecke) + Pfosten
      g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(0, y, w, 4);
    }
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let x = 0; x < w; x += cw) g.fillRect(x, 0, 2, h);
  });
}

// Ultra: Mittelmeer-Fassade (Hafen) – heller Putz mit Flecken, Fenster mit farbigen Holzläden (Lamellen),
// manche Läden zu, Balkone mit Eisengeländer, Geschossgesimse; unten (letztes Viertel) Erdgeschoss mit
// Ladenfenstern und gestreiften Markisen. 8 Achsen à 3 m breit, 3 Etagen à 3 m + Erdgeschoss 3 m.
// Liefert Farb- und Leucht-Textur (abends sind manche Fenster und die Läden erleuchtet).
function medFacadeTextures(r, litShare) {
  const W = 1024, H = 512, B = 128, F = 128;    // Achse 128 px = 3 m, Etage 128 px = 3 m
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const e = document.createElement('canvas'); e.width = W; e.height = H;
  const g = c.getContext('2d'), ge = e.getContext('2d');
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  // Putz: fast weiß (wird pro Haus mit der Pastellfarbe multipliziert), Flecken und Schmutzfahnen
  g.fillStyle = '#f4efe6'; g.fillRect(0, 0, W, H);
  for (let k = 0; k < 2600; k++) {
    const x = r() * W, y = r() * H, rr = 1 + r() * 5;
    g.fillStyle = `rgba(${r() < 0.5 ? '120,100,80' : '255,255,250'},${0.03 + r() * 0.05})`;
    g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
  }
  const shutters = ['#3f6b52', '#456a86', '#6b4e36', '#5c7a6a', '#7c8a5a', '#3b5872'];
  for (let fl = 0; fl < 3; fl++) {
    const y0 = fl * F;
    // Gesims unter jeder Etage
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(0, y0 + F - 8, W, 5);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, y0 + F - 3, W, 3);
    for (let b = 0; b < W / B; b++) {
      const x0 = b * B, cx = x0 + B / 2;
      const ww = 40, wh = 72, wy = y0 + 26;
      const sc = shutters[(r() * shutters.length) | 0];
      const closed = r() < 0.28, balcony = r() < 0.3;
      // Schmutzfahne unter dem Fensterbrett
      const gr = g.createLinearGradient(0, wy + wh, 0, wy + wh + 40);
      gr.addColorStop(0, 'rgba(90,75,60,0.16)'); gr.addColorStop(1, 'rgba(90,75,60,0)');
      g.fillStyle = gr; g.fillRect(cx - ww / 2 + 4, wy + wh, ww - 8, 40);
      // Fensterrahmen + Glas (dunkel, oben etwas Himmel gespiegelt)
      g.fillStyle = '#e9e4da'; g.fillRect(cx - ww / 2 - 4, wy - 4, ww + 8, wh + 8);
      const gl = g.createLinearGradient(0, wy, 0, wy + wh);
      gl.addColorStop(0, '#6d7d8e'); gl.addColorStop(0.35, '#2c3540'); gl.addColorStop(1, '#1d242c');
      g.fillStyle = gl; g.fillRect(cx - ww / 2, wy, ww, wh);
      g.fillStyle = '#e9e4da'; g.fillRect(cx - 1.5, wy, 3, wh); g.fillRect(cx - ww / 2, wy + wh * 0.42, ww, 3);
      const lit = !closed && r() < litShare;
      if (lit) {
        const col = r() < 0.7 ? '#ffcf8a' : '#fff0d0';
        ge.fillStyle = col; ge.fillRect(cx - ww / 2, wy, ww, wh);
        ge.fillStyle = 'rgba(0,0,0,0.35)'; ge.fillRect(cx - ww / 2, wy, ww, 10);
      }
      // Läden: offen links/rechts neben dem Fenster oder zu (über dem Fenster)
      const louver = (x, y, w, h) => {
        g.fillStyle = sc; g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(0,0,0,0.22)';
        for (let ly = y + 3; ly < y + h - 2; ly += 5) g.fillRect(x + 2, ly, w - 4, 2);
        g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.5; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      };
      if (closed) { louver(cx - ww / 2, wy, ww / 2, wh); louver(cx, wy, ww / 2, wh); }
      else { louver(cx - ww / 2 - 4 - 22, wy - 2, 22, wh + 4); louver(cx + ww / 2 + 4, wy - 2, 22, wh + 4); }
      // Fensterbank
      g.fillStyle = '#efe9df'; g.fillRect(cx - ww / 2 - 7, wy + wh + 3, ww + 14, 5);
      if (balcony) {
        // Balkonplatte + Eisengeländer (senkrechte Stäbe)
        g.fillStyle = '#d9d3c8'; g.fillRect(cx - 40, wy + wh + 2, 80, 7);
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(cx - 40, wy + wh + 9, 80, 3);
        g.fillStyle = '#2a2a2c';
        g.fillRect(cx - 40, wy + wh - 26, 80, 3);
        for (let x = cx - 39; x <= cx + 39; x += 6) g.fillRect(x, wy + wh - 26, 1.6, 28);
        // Blumentopf
        if (r() < 0.6) { g.fillStyle = '#b5603e'; g.fillRect(cx - 34, wy + wh - 10, 10, 10); g.fillStyle = '#4f8a3a'; g.beginPath(); g.arc(cx - 29, wy + wh - 13, 8, 0, 7); g.fill(); g.fillStyle = '#d04a6a'; g.beginPath(); g.arc(cx - 26, wy + wh - 16, 3, 0, 7); g.fill(); }
      }
    }
  }
  // Erdgeschoss (unterstes Viertel): Sockel, Ladenfenster, Markisen
  const y0 = 3 * F;
  g.fillStyle = '#d8cfbf'; g.fillRect(0, y0, W, F);
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, y0 + F - 14, W, 14);
  const awn = [['#b8352f', '#f1ece2'], ['#2f6b4a', '#f1ece2'], ['#2d4f7c', '#f1ece2'], ['#c98a2e', '#f6efe0']];
  for (let b = 0; b < W / B; b += 2) {
    const x0 = b * B + 14, w = 2 * B - 28;
    // Schaufenster / Tür (leicht gerundet)
    const gl = g.createLinearGradient(0, y0 + 40, 0, y0 + F - 14);
    gl.addColorStop(0, '#4a5868'); gl.addColorStop(1, '#1a2129');
    g.fillStyle = '#3a3a3a'; g.fillRect(x0 - 3, y0 + 37, w + 6, F - 48);
    g.fillStyle = gl; g.fillRect(x0, y0 + 40, w, F - 54);
    g.fillStyle = '#3a3a3a'; for (let x = x0 + w / 3; x < x0 + w - 4; x += w / 3) g.fillRect(x, y0 + 40, 3, F - 54);
    if (r() < 0.6) {
      // Laden-Licht: warm, nach unten heller (Auslage), nicht flächig grell
      const lg = ge.createLinearGradient(0, y0 + 40, 0, y0 + F - 14);
      lg.addColorStop(0, 'rgba(150,105,60,1)'); lg.addColorStop(1, r() < 0.5 ? 'rgba(220,160,95,1)' : 'rgba(200,170,130,1)');
      ge.fillStyle = lg; ge.fillRect(x0, y0 + 40, w, F - 54);
      ge.fillStyle = '#000'; for (let x = x0 + w / 3; x < x0 + w - 4; x += w / 3) ge.fillRect(x, y0 + 40, 3, F - 54);
    }
    // gestreifte Markise mit Schatten darunter
    const [a1, a2] = awn[(r() * awn.length) | 0];
    for (let x = x0 - 8, i = 0; x < x0 + w + 8; x += 12, i++) { g.fillStyle = i % 2 ? a2 : a1; g.fillRect(x, y0 + 12, 12, 24); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x0 - 8, y0 + 36, w + 16, 6);
    for (let x = x0 - 8, i = 0; x < x0 + w + 8; x += 12, i++) { g.fillStyle = i % 2 ? a2 : a1; g.beginPath(); g.arc(x + 6, y0 + 36, 6, 0, Math.PI); g.fill(); }
  }
  const map = new THREE.CanvasTexture(c), emis = new THREE.CanvasTexture(e);
  for (const t of [map, emis]) { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  return { map, emis };
}

function medFacadeMaterial(r, litShare, glow) {
  const fo = an();   // Putz-Foto auf den hellen Wandflächen, Naturstein im Erdgeschoss; Fenster und Läden bleiben gemalt
  const { map, emis } = medFacadeTextures(r, litShare);
  const m = new THREE.MeshStandardMaterial({ map, emissiveMap: emis, emissive: '#ffffff', emissiveIntensity: glow, roughness: 0.85 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW, vHN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { mat4 mm = modelMatrix;
          #ifdef USE_INSTANCING
            mm = modelMatrix * instanceMatrix;
          #endif
          vHW = (mm * vec4(position, 1.0)).xyz; vHN = normalize(mat3(mm) * normal); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW, vHN; vec2 hUv, hDx, hDy; float hWall, hPutz;' + (fo ? fotoGlsl('f1') : ''))
      .replace('#include <map_fragment>', `
        {
          vec3 an = abs(vHN);
          hWall = 1.0 - step(0.5, an.y);
          float along = an.x > an.z ? vHW.z : vHW.x;
          // jedes Haus beginnt woanders im Muster (Position als Versatz)
          float off = fract(sin(dot(floor(vHW.xz / 40.0), vec2(12.9898, 78.233))) * 43758.5453);
          vec2 raw = vec2(along / 24.0 + off, vHW.y / 12.0);
          float y = max(vHW.y, 0.0);
          hUv = vec2(fract(raw.x), y < 3.0 ? (y / 3.0) * 0.25 : 0.25 + fract((y - 3.0) / 9.0) * 0.75);
          hDx = dFdx(raw); hDy = dFdy(raw);
          vec4 tc = textureGrad(map, hUv, hDx, hDy);
          diffuseColor *= mix(vec4(0.9, 0.87, 0.82, 1.0), tc, hWall);
          ${fo ? `hPutz = smoothstep(0.42, 0.6, min(tc.r, min(tc.g, tc.b))) * hWall; bool sockel = vHW.y < 3.0;
          fotoWelt(vHW, vHN); diffuseColor.rgb = mix(diffuseColor.rgb, foto(diffuseColor.rgb, sockel ? ${L('naturstein')} : ${L('putz')}, sockel ? 2.4 : 4.0, 1.0, sockel ? 1.2 : 0.9), hPutz);` : ''}
        }`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= textureGrad(emissiveMap, hUv, hDx, hDy).rgb * hWall;`);
    if (fo) fotoEinbau(sh, 'f1', { an: 'hPutz' });
  };
  const k = 'medFacade' + (fo ? fotoKey('f1') : ''); m.customProgramCacheKey = () => k;
  return m;
}

// Ultra: Boote – Rumpf als Spanten-Loft (spitzer Bug, V-Form unter Wasser, Deckssprung zum Bug hin),
// Farben pro Dreieck (scharfe Kanten): Antifouling unten, Wasserpass-Streifen, weißer Rumpf, Teakdeck,
// Aufbau mit dunklem Fensterband. kind 'motor' = Motoryacht, 'sail' = Segelboot mit Mast und Baum. Bug = +z.
const boatCache = {};
function ultraBoat(kind) {
  if (boatCache[kind]) return boatCache[kind];
  const sail = kind === 'sail';
  const L = sail ? 10 : 14, W = sail ? 3.2 : 4.2, D = sail ? 0.9 : 1.5;
  const N = 24, pos = [], idx = [];
  const sec = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, z = -L / 2 + t * L;
    const w = (W / 2) * (t < 0.55 ? 0.9 + 0.1 * Math.sin((t / 0.55) * Math.PI / 2) : Math.pow(Math.cos(((t - 0.55) / 0.45) * Math.PI / 2), 0.75)) + 0.02;
    const top = D + Math.pow(Math.max(0, t - 0.45) / 0.55, 2) * 0.5;
    const bot = -0.7 + Math.max(0, t - 0.7) / 0.3 * 0.9;
    const pts = [[0, bot], [0.62 * w, bot * 0.45 + 0.02], [0.93 * w, 0.05], [0.985 * w, 0.28], [w, top]];
    sec.push({ z, pts, top });
  }
  const P = 5;
  const vid = (i, k, side) => (i * P * 2) + (side > 0 ? k : P + k);
  for (let i = 0; i <= N; i++) for (const side of [1, -1]) for (const [x, y] of sec[i].pts) pos.push(side * x, y, sec[i].z);
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < P - 1; k++) {
      const a = vid(i, k, 1), b = vid(i, k + 1, 1), c = vid(i + 1, k + 1, 1), d = vid(i + 1, k, 1);
      idx.push(a, d, c, a, c, b);
      const a2 = vid(i, k, -1), b2 = vid(i, k + 1, -1), c2 = vid(i + 1, k + 1, -1), d2 = vid(i + 1, k, -1);
      idx.push(a2, b2, c2, a2, c2, d2);
    }
    // Deck: von Bordwand zu Bordwand
    const l0 = vid(i, P - 1, -1), r0 = vid(i, P - 1, 1), l1 = vid(i + 1, P - 1, -1), r1 = vid(i + 1, P - 1, 1);
    idx.push(l0, r0, r1, l0, r1, l1);
  }
  // Heckspiegel
  for (let k = 0; k < P - 1; k++) { idx.push(vid(0, k, 1), vid(0, k + 1, 1), vid(0, k + 1, -1), vid(0, k, 1), vid(0, k + 1, -1), vid(0, k, -1)); }
  let hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hull.setIndex(idx);
  hull = hull.toNonIndexed();
  hull.computeVertexNormals();
  const parts = [hull];
  const deckY = sec[Math.round(N * 0.4)].top;
  if (sail) {
    const cab = new THREE.BoxGeometry(W * 0.5, 0.6, L * 0.3, 1, 3, 1).translate(0, deckY + 0.3, -L * 0.06);
    parts.push(cab.toNonIndexed());
    parts.push(new THREE.CylinderGeometry(0.07, 0.09, 13, 6).translate(0, deckY + 6.5, L * 0.12).toNonIndexed());          // Mast
    parts.push(new THREE.CylinderGeometry(0.06, 0.06, L * 0.42, 5).rotateX(Math.PI / 2).translate(0, deckY + 1.6, L * 0.12 - L * 0.21).toNonIndexed());   // Baum
    parts.push(new THREE.CylinderGeometry(0.2, 0.16, L * 0.38, 7).rotateX(Math.PI / 2).translate(0, deckY + 1.85, L * 0.12 - L * 0.2).toNonIndexed());   // eingerolltes Segel (Persenning)
  } else {
    const cab = new THREE.BoxGeometry(W * 0.66, 1.5, L * 0.42, 1, 3, 1);
    const cp = cab.attributes.position;
    for (let i = 0; i < cp.count; i++) if (cp.getY(i) > 0 && cp.getZ(i) > 0) cp.setZ(i, cp.getZ(i) - 0.9);   // schräge Front
    cab.translate(0, deckY + 0.75, -L * 0.06);
    parts.push(cab.toNonIndexed());
    const fly = new THREE.BoxGeometry(W * 0.5, 0.12, L * 0.24).translate(0, deckY + 1.6, -L * 0.12);   // Flybridge-Dach
    parts.push(fly.toNonIndexed());
  }
  for (const g of parts) if (g.attributes.uv) g.deleteAttribute('uv');
  const geo = mergeGeometries(parts);
  geo.computeVertexNormals();
  // Farben pro Dreieck
  const p = geo.attributes.position, n = geo.attributes.normal, col = new Float32Array(p.count * 3);
  const C = (h) => new THREE.Color(h).convertSRGBToLinear();
  const anti = C('#2a3346'), stripe = C(sail ? '#1d3a6e' : '#18264a'), white = C('#f2f4f6'), teak = C('#a3774e'), glass = C('#1a2230'), metal = C('#c9ced6'), cover = C('#22345c');
  const hullTris = hull.attributes.position.count / 3;
  for (let t = 0; t < p.count / 3; t++) {
    let cx = 0, cy = 0, cz = 0, ny = 0;
    for (let j = 0; j < 3; j++) { cx += p.getX(t * 3 + j) / 3; cy += p.getY(t * 3 + j) / 3; cz += p.getZ(t * 3 + j) / 3; ny += n.getY(t * 3 + j) / 3; }
    let c = white;
    if (t < hullTris) {
      if (Math.abs(ny) > 0.8 && cy > 0.5) c = teak;   // (Deck-Normale kann je nach Umlaufsinn nach unten zeigen)
      else if (cy < 0.06) c = anti;
      else if (cy < 0.3) c = stripe;
    } else {
      const rel = cy - deckY;
      if (sail) {
        if (Math.abs(cx) < 0.12 && rel > 2.2) c = metal;                 // Mast
        else if (rel > 1.4 && rel < 2.2) c = Math.abs(cx) > 0.08 || rel > 1.7 ? cover : metal;
        else if (rel > 0.25 && rel < 0.5 && Math.abs(ny) < 0.5) c = glass; // Bullaugen-Band
      } else if (rel > 0.55 && rel < 1.15 && Math.abs(ny) < 0.6) c = glass;  // Fensterband
      else if (ny > 0.3 && ny < 0.9 && rel > 0.3 && rel < 1.5) c = glass;    // schräge Frontscheibe
    }
    for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (t * 3 + j) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return (boatCache[kind] = geo);
}

// Neon-Schild mit Text
function signTexture(text, color) {
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#05060c';
    g.fillRect(0, 0, w, h);
    g.font = 'italic 900 78px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = color;
    g.shadowBlur = 28;
    g.fillStyle = color;
    g.fillText(text, w / 2, h / 2 + 4, w - 40);
    g.shadowBlur = 0;
    g.fillStyle = '#ffffff';
    g.globalAlpha = 0.85;
    g.fillText(text, w / 2, h / 2 + 4, w - 40);
  });
}

// Alle unbewegten Einzelteile mit gleichem Material zu wenigen großen Formen zusammenlegen
// (je 300-m-Bereich, damit Unsichtbares weiter weggelassen wird). Spart viele Zeichen-Aufträge.
function mergeStatic(group) {
  group.updateMatrixWorld(true);
  const groups = new Map(), cand = [];
  // auch in unbewegten Gruppen suchen (Gebäude aus mehreren Teilen); bewegte Gruppen sind markiert
  const walk = (node) => { for (const o of node.children) { if (o.userData.dynamic) continue; if (o.isMesh) cand.push(o); else if (!o.isPoints && !o.isLine && !o.isSprite) walk(o); } };
  walk(group);
  for (const o of cand) {
    if (o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.geometry.attributes.position) continue;
    const m = o.material;
    if (m.isShaderMaterial || m.transparent || m.onBeforeCompile?.toString().includes('uTime') || o.onBeforeRender?.toString() !== THREE.Object3D.prototype.onBeforeRender.toString()) continue;
    if (o.children.length || o.matrixWorld.determinant() < 0) continue;   // gespiegelte Teile nicht (Innen/Außen kehrt sich um)
    o.geometry.computeBoundingSphere();
    const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
    const key = [m.uuid, o.castShadow, o.receiveShadow, Object.keys(o.geometry.attributes).sort().join(), !!o.geometry.index, Math.floor(c.x / 300), Math.floor(c.z / 300)].join('|');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const merged = mergeGeometries(list.map((o) => {
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      g.morphAttributes = {};
      return g;
    }), false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, list[0].material);
    mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow;
    mesh.name = 'StaticMerged';
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    for (const o of list) o.parent.remove(o);
  }
}

// Einfache Tannen: Stamm mit Rinde, Kegel mit Nadel-Struktur
const nadeln = () => stoff(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }), null, { m: 2.2, r: 1.6 });

export class Scenery {
  // kind: 'city' | 'coast' | 'desert' | 'mountain' | 'park'
  constructor(track, decor, kind, opts = {}) {
    this.track = track;
    this.decor = decor;
    this.kind = kind;
    this.night = !!opts.night;
    this.ultra = !!opts.ultra;
    this.group = new THREE.Group();
    this.group.name = 'Scenery';
    this.animated = [];
    this.r = rng(kind.length * 9973 + track.samples.length);
    this.#bounds();
    if (kind === 'city') this.#city();
    else if (kind === 'coast') this.#coast();
    else if (kind === 'desert') this.#desert();
    else if (kind === 'mountain') this.#mountain();
    else if (kind === 'park') this.#park();
    else if (kind === 'harbor') this.#harbor();
    else if (kind === 'polar') this.#polar(opts);
    else if (kind === 'follower') buildFollowerCity(this);
    if (track.layout.tunnel) this.#tunnel(track.layout.tunnel);
    this.#blimp(opts);
    this.#helicopter(opts);
    mergeStatic(this.group);
  }

  update(dt, camera) {
    for (const fn of this.animated) fn(dt, camera);
  }

  // ------------------------------------------------------------ Hilfen

  #bounds() {
    const b = new THREE.Box3();
    for (const s of this.track.samples) b.expandByPoint(s.pos);
    this.box = b;
    this.center = b.getCenter(new THREE.Vector3());
  }

  // zufällige freie Stelle: mind. `gap` m hinter der Leitplanke, nicht auf anderen Bauten
  spot(minOut, maxOut, radius, tries = 40) {
    const b = this.box;
    for (let i = 0; i < tries; i++) {
      const x = THREE.MathUtils.lerp(b.min.x - maxOut, b.max.x + maxOut, this.r());
      const z = THREE.MathUtils.lerp(b.min.z - maxOut, b.max.z + maxOut, this.r());
      const p = new THREE.Vector3(x, 0, z);
      const pr = this.track.project(p);
      const d = Math.abs(pr.offset) - this.track.layout.wallDistance;
      if (d < minOut + radius || d > maxOut) continue;
      if (!this.decor.isFree([p], minOut + radius)) continue;
      this.decor.occupy(p, radius);
      return p;
    }
    return null;
  }

  instanced(geo, mat, matrices, { shadow = true, colors = null } = {}) {
    if (!matrices.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, matrices.length);
    matrices.forEach((x, i) => m.setMatrixAt(i, x));
    if (colors) colors.forEach((c, i) => m.setColorAt(i, c));
    m.computeBoundingSphere();
    m.castShadow = shadow;
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  // ------------------------------------------------------------ Neon-City

  #city() {
    const r = this.r, night = this.night;
    const lit = night ? ['#ffd88a', '#9fe8ff', '#ff9ad0', '#fff3c4'] : ['#a8c4e0', '#c9dcef'];
    const variants = [
      { w: 22, h: 46, d: 22, base: '#1a1f33' },
      { w: 16, h: 78, d: 16, base: '#141a2c' },
      { w: 30, h: 28, d: 24, base: '#202638' },
      { w: 14, h: 120, d: 14, base: '#10162a' },
    ];
    const neon = [];
    for (const v of variants) {
      const tex = this.ultra ? realFacadeTexture(r, night ? v.base : '#4d586e', night) : facadeTexture(r, night ? v.base : '#5b6680', lit);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      const geo = new THREE.BoxGeometry(v.w, v.h, v.d);
      // Fensterraster passend zur Größe (UV skalieren)
      const uv = geo.attributes.uv;
      // (Ultra-Fassade: 16 Fenster à ~1,6 m breit, 16 Etagen à 3,5 m hoch pro Bild)
      const ru = this.ultra ? 25 : 26, rv = this.ultra ? 56 : 48;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * v.w / ru, uv.getY(i) * v.h / rv);
      geo.translate(0, v.h / 2, 0);
      const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: night ? (this.ultra ? 1.35 : 1.1) : 0.05, roughness: this.ultra ? 0.25 : 0.6, metalness: this.ultra ? 0.55 : 0.3 });
      const list = [];
      // Häuserblöcke nah an der Strecke + Skyline weiter draußen
      const count = v.h > 100 ? 10 : 22;
      for (let k = 0; k < count; k++) {
        const far = k % 3 === 0;
        const p = this.spot(far ? 140 : 28, far ? 520 : 140, Math.max(v.w, v.d) * 0.75);
        if (!p) continue;
        const s = 0.8 + r() * 0.5;
        list.push(mtx(p.x, 0, p.z, Math.round(r() * 4) * Math.PI / 2 + (r() - 0.5) * 0.2, s, 0.7 + r() * 0.7, s));
        if (r() < 0.45) neon.push({ p, h: v.h * 0.9, w: v.w * s });
      }
      this.instanced(geo, mat, list);
    }
    // Leuchtstreifen an Hauskanten (Neon)
    const stripGeo = new THREE.BoxGeometry(0.5, 1, 0.5);
    stripGeo.translate(0, 0.5, 0);
    for (const [color, sel] of [['#FF2E88', 0], ['#00E5FF', 1]]) {
      const list = neon.filter((_, i) => i % 2 === sel).map((n) => mtx(n.p.x + n.w / 2, 0, n.p.z + n.w / 2, 0, 1, n.h * 0.75, 1));
      this.instanced(stripGeo, new THREE.MeshBasicMaterial({ color, toneMapped: false }), list, { shadow: false });
    }
    // Leuchtreklamen auf Dächern
    const words = [['TURBO', '#FF2E88'], ['PULSE', '#00E5FF'], ['NEON 24', '#FFC83D'], ['GRID', '#8A2BE2'], ['APEX', '#2bff88'], ['VOLT', '#00E5FF']];
    neon.slice(0, 8).forEach((n, i) => {
      const [txt, col] = words[i % words.length];
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(18, 4.5), new THREE.MeshBasicMaterial({ map: signTexture(txt, col), side: THREE.DoubleSide, toneMapped: false }));
      const toTrack = this.track.project(n.p).sample.pos.clone().sub(n.p);
      sign.position.set(n.p.x, n.h * 0.78 + 4, n.p.z);
      sign.rotation.y = Math.atan2(toTrack.x, toTrack.z);
      this.group.add(sign);
    });
    // Riesiger Bildschirm an der Start-Geraden
    const screen = this.#bigScreen();
    if (screen) this.group.add(screen);
    // Straßenlaternen entlang der Strecke (nur Licht-Köpfe, die Masten sind sehr dünn)
    this.#streetLights();
  }

  #bigScreen() {
    const s0 = this.track.length * 0.08;
    const p = this.decor.besideTrack(s0, 1, 26);
    if (!this.decor.isFree([p.pos], 6)) return null;
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(30, 16, 1.2), new THREE.MeshStandardMaterial({ color: '#0d1120', metalness: 0.6, roughness: 0.4 }));
    frame.position.y = 16;
    const cvs = document.createElement('canvas');
    cvs.width = 512; cvs.height = 256;
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(28, 14), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    scr.position.set(0, 16, 0.65);
    for (const x of [-10, 10]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(1, 9, 1), frame.material);
      leg.position.set(x, 4.5, 0);
      g.add(leg);
    }
    g.add(frame, scr);
    g.position.copy(p.pos);
    g.rotation.y = p.yaw;
    this.decor.occupy(p.pos, 18);
    // animierter Inhalt: Logo + Laufschrift
    let t = 0, acc = 0;
    const ctx = cvs.getContext('2d');
    this.animated.push((dt) => {
      t += dt; acc += dt;
      if (acc < 0.1) return;
      acc = 0;
      const grd = ctx.createLinearGradient(0, 0, 512, 256);
      grd.addColorStop(0, `hsl(${(t * 40) % 360},90%,25%)`);
      grd.addColorStop(1, '#05060c');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, 512, 256);
      ctx.font = 'italic 900 96px "Barlow Condensed", "Arial Narrow", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#FF2E88';
      ctx.shadowBlur = 24;
      ctx.fillText('APEX RUSH', 256, 120);
      ctx.shadowBlur = 0;
      ctx.font = '700 34px "Barlow Condensed", sans-serif';
      ctx.fillStyle = '#00E5FF';
      const msg = 'NIGHT RACE  •  LIGHTS OUT  •  FULL SEND  •  ';
      ctx.textAlign = 'left';
      const off = -((t * 120) % 700);
      ctx.fillText(msg + msg, off, 200);
      tex.needsUpdate = true;
    });
    return g;
  }

  #streetLights() {
    const tr = this.track, list = [], heads = [];
    for (let s = 20; s < tr.length; s += 46) {
      for (const sign of [1, -1]) {
        if ((s / 46 + (sign > 0 ? 0 : 0.5)) % 2 > 1) continue;
        const p = this.decor.besideTrack(s, sign, 3);
        if (!this.decor.isFree([p.pos], 1.5)) continue;
        list.push(mtx(p.pos.x, 0, p.pos.z, p.yaw));
        const head = p.pos.clone().add(new THREE.Vector3(Math.sin(p.yaw) * 2.2, 9.6, Math.cos(p.yaw) * 2.2));
        heads.push(mtx(head.x, head.y, head.z, p.yaw));
      }
    }
    const pole = mergeGeometries([
      new THREE.CylinderGeometry(0.12, 0.16, 10, 6).translate(0, 5, 0),
      new THREE.BoxGeometry(0.15, 0.15, 2.4).translate(0, 9.9, 1.1),
    ]);
    this.instanced(pole, new THREE.MeshStandardMaterial({ color: '#2a3045', metalness: 0.7, roughness: 0.4 }), list);
    this.instanced(new THREE.BoxGeometry(0.6, 0.18, 1.1), new THREE.MeshBasicMaterial({ color: this.night ? '#fff3d0' : '#c8ccd6', toneMapped: !this.night }), heads, { shadow: false });
  }

  // ------------------------------------------------------------ Küste

  #coast() {
    const r = this.r, b = this.box;
    // Meer im Süden der Strecke: großer Wasserspiegel mit Wellen (Shader)
    const shoreZ = b.max.z + 70;
    const water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3000, 60, 30), this.ultra
      ? new THREE.MeshPhysicalMaterial({ color: '#0a3a55', roughness: 0.08, metalness: 0.0, envMapIntensity: 0.8, specularIntensity: 0.6 })
      : new THREE.MeshStandardMaterial({ color: "#1d6f95", roughness: 0.12, metalness: 0.15 }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(this.center.x, 0.06, shoreZ + 1500);
    const uni = { uTime: { value: 0 } };
    if (this.ultra) water.material.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uni.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWp; uniform float uTime; float uShoreFoam;
        // Wellen: Summe gerichteter Wellen (Ableitung -> Normale), feine Kräusel nur in der Nähe (sonst Flimmern)
        vec2 wave(vec2 p, vec2 d, float k, float a, float sp) { float ph = dot(p, d) * k + uTime * sp; return d * cos(ph) * k * a; }
        float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            float dist = length(vWp - cameraPosition);
            float nearK = 1.0 - smoothstep(60.0, 260.0, dist);
            vec2 p = vWp.xz, g = vec2(0.0);
            g += wave(p, normalize(vec2(0.2, 1.0)), 0.045, 0.55, 1.1);
            g += wave(p, normalize(vec2(-0.6, 1.0)), 0.083, 0.28, 1.6);
            g += wave(p, normalize(vec2(0.9, 0.7)), 0.14, 0.14, 2.1);
            g += wave(p, normalize(vec2(-1.0, 0.25)), 0.23, 0.08, 2.9) * (0.4 + nearK * 0.6);
            g += wave(p, normalize(vec2(0.4, -0.9)), 0.41, 0.045, 3.7) * nearK;
            // Kräusel (Wind): Rauschen-Gradient
            vec2 rp = p * 1.3 + vec2(uTime * 0.7, uTime * 0.4);
            float e = 0.15, r0 = wn(rp), rx = wn(rp + vec2(e, 0.0)), rz = wn(rp + vec2(0.0, e));
            g += vec2(rx - r0, rz - r0) / e * 0.05 * nearK;
            vec3 wnrm = normalize(vec3(-g.x, 1.0, -g.y));
            normal = normalize((viewMatrix * vec4(wnrm, 0.0)).xyz);
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float off = vWp.z - ${shoreZ.toFixed(1)};
            float shore = smoothstep(0.0, 90.0, off);
            // flach am Ufer: türkis + Sand schimmert durch; weiter draußen tiefes Blau
            diffuseColor.rgb = mix(vec3(0.07, 0.36, 0.38), diffuseColor.rgb, shore);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.7, 0.85), smoothstep(200.0, 1200.0, off));
            // Schaum an der Uferlinie: Brandung läuft rein und raus
            float surf = 6.0 + sin(uTime * 0.6 + vWp.x * 0.02) * 3.0;
            float foam = (1.0 - smoothstep(surf - 4.0, surf, off)) * smoothstep(0.4, 0.75, wn(vWp.xz * 0.6 + uTime * 0.3));
            foam += (1.0 - smoothstep(0.0, 2.5, off)) * 0.7;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.86, 0.88), clamp(foam, 0.0, 1.0));
            uShoreFoam = clamp(foam, 0.0, 1.0);
          }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.8, uShoreFoam);');
    };
    else water.material.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uni.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;\nuniform float uTime;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float w1 = sin(vWp.x * 0.09 + uTime * 1.3) * cos(vWp.z * 0.07 - uTime * 0.9);
          float w2 = sin(vWp.x * 0.31 - uTime * 2.1 + vWp.z * 0.23);
          vec3 wn = normalize(vec3(w1 * 0.12 + w2 * 0.05, 1.0, w2 * 0.08 - w1 * 0.06));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float shore = smoothstep(0.0, 60.0, vWp.z - ${shoreZ.toFixed(1)});
          diffuseColor.rgb = mix(vec3(0.25, 0.75, 0.78), diffuseColor.rgb, shore);`);
    };
    water.receiveShadow = false;
    this.group.add(water);
    this.animated.push((dt) => { uni.uTime.value += dt; });
    // Strand
    const sandMat = new THREE.MeshStandardMaterial({ color: '#e6d3a3', roughness: 1 });
    if (an()) { sandMat.color.setRGB(0.6, 0.475, 0.31); stoff(sandMat, 'sand', { m: 4, r: 1.1, natur: true, glanz: false }); }
    else if (this.ultra) {
      // Ultra: Sand mit Körnung und Wellen, warmer Farbton (sonst wirkt der Strand wie Schnee)
      const tex = sandTexture();
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(600, 8);
      sandMat.map = tex;
      sandMat.color.set('#ffffff');
    }
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(6000, 80, 60, 1), sandMat);
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(this.center.x, 0.03, shoreZ - 20);
    sand.receiveShadow = true;
    this.group.add(sand);

    // Palmen
    const trunk = [];
    for (let i = 0; i < 6; i++) trunk.push(new THREE.CylinderGeometry(0.28 - i * 0.025, 0.32 - i * 0.025, 1.6, 6).translate(i * i * 0.05, 0.8 + i * 1.5, 0));
    const trunkGeo = mergeGeometries(trunk);
    const leaves = [];
    for (let k = 0; k < 7; k++) {
      const leaf = new THREE.ConeGeometry(0.9, 5, 4, 1);
      leaf.scale(1, 1, 0.18);
      leaf.rotateZ(-Math.PI / 2 + 0.5);
      leaf.translate(2.1, -0.9, 0);
      leaf.rotateY((k / 7) * Math.PI * 2);
      leaf.translate(1.25, 9.4, 0);
      leaves.push(leaf);
    }
    const leafGeo = mergeGeometries(leaves);
    const palms = [];
    for (let k = 0; k < 70; k++) {
      const p = k < 30 ? new THREE.Vector3(this.center.x + (r() - 0.5) * (b.max.x - b.min.x + 400), 0, shoreZ - 10 - r() * 40) : this.spot(6, 160, 3);
      if (!p) continue;
      if (k < 30 && !this.decor.isFree([p], 4)) continue;
      const s = 0.85 + r() * 0.5;
      palms.push(mtx(p.x, 0, p.z, r() * Math.PI * 2, s, s, s));
    }
    if (this.ultra && this.decor) {
      // Ultra: echte Palmen (gebogener Stamm mit Ringen, gefiederte, hängende Wedel)
      const pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), e = new THREE.Euler();
      const list = palms.map((m) => { m.decompose(pos, q, sc); e.setFromQuaternion(q); return { pos: pos.clone(), yaw: e.y, scale: sc.x }; });
      this.decor.instance('TreePalm', list, { parts: ultraTreeParts().palm, cell: 200, tint: true });
    } else {
      this.instanced(trunkGeo, stoff(new THREE.MeshStandardMaterial({ color: '#8a6a45', roughness: 0.9 }), 'palme', { m: 1.6, r: 1.3 }), palms);
      this.instanced(leafGeo, stoff(new THREE.MeshStandardMaterial({ color: '#3f9a45', roughness: 0.7, side: THREE.DoubleSide }), 'gras', { m: 1.8, r: 1.4 }), palms);
    }

    // Yachten auf dem Wasser (schaukeln leicht)
    const hull = mergeGeometries([
      new THREE.BoxGeometry(4, 1.6, 14).translate(0, 0.4, 0),
      new THREE.ConeGeometry(2, 4, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4).scale(1, 0.55, 1).translate(0, 0.6, 9),
    ]);
    const cabin = new THREE.BoxGeometry(3, 1.6, 6).translate(0, 2, -1.5);
    const yachts = [];
    for (let k = 0; k < 9; k++) yachts.push(mtx(this.center.x + (r() - 0.5) * 1100, 0, shoreZ + 60 + r() * 380, r() * Math.PI * 2, 1 + r() * 0.6, 1, 1 + r() * 0.6));
    // Ultra: ein echtes Boot statt Rumpf-Kiste + Kabinen-Kiste (gleichmäßig skaliert, nicht verzerrt)
    if (this.ultra) yachts.forEach((m) => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); m.decompose(p, q, sc); m.compose(p, q, new THREE.Vector3(1, 1, 1).multiplyScalar(0.9 + (sc.x - 1) * 0.6)); });
    const hm = this.instanced(this.ultra ? ultraBoat('motor') : hull, this.ultra ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: '#f4f6fa', roughness: 0.35 }), yachts, { shadow: false });
    const cm = this.ultra ? { setMatrixAt() {}, instanceMatrix: {} } : this.instanced(cabin, new THREE.MeshStandardMaterial({ color: '#2a3550', roughness: 0.2, metalness: 0.5 }), yachts, { shadow: false });
    let tt = 0;
    const base = yachts.map((m) => m.clone());
    const tmp = new THREE.Matrix4();
    this.animated.push((dt) => {
      tt += dt;
      base.forEach((m, i) => {
        tmp.makeRotationX(Math.sin(tt * 0.8 + i) * 0.03).premultiply(new THREE.Matrix4().makeTranslation(0, Math.sin(tt * 1.1 + i * 2) * 0.25, 0));
        const out = m.clone().multiply(tmp);
        hm.setMatrixAt(i, out);
        cm.setMatrixAt(i, out);
      });
      hm.instanceMatrix.needsUpdate = cm.instanceMatrix.needsUpdate = true;
    });

    // Leuchtturm auf einer Landzunge
    const lp = new THREE.Vector3(b.max.x + 120, 0, shoreZ + 30);
    const lh = new THREE.Group();
    const stripes = canvasTex(4, 64, (g) => { for (let y = 0; y < 64; y += 16) { g.fillStyle = '#d8323a'; g.fillRect(0, y, 4, 8); g.fillStyle = '#f4f4f4'; g.fillRect(0, y + 8, 4, 8); } });
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, 26, 16), stoff(new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6 }), 'putz', { m: 4 }));
    tower.position.y = 13;
    const echt = this.ultra || relief();   // mit Fotos auch auf Hoch die runden, zerklüfteten Felsen
    const rock = echt
      ? new THREE.Mesh(ultraRock(11, 4), rockMaterial('#77746e', 'fels', '#c9c2b4'))
      : new THREE.Mesh(new THREE.DodecahedronGeometry(10, 0), stoff(new THREE.MeshStandardMaterial({ color: '#6b6a66', roughness: 1, flatShading: true }), 'fels', { m: 6, natur: true, eigen: 0.3 }));
    if (echt) { rock.scale.set(14, 7, 12); rock.position.y = -1.5; } else rock.scale.set(1.4, 0.5, 1.2);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 2.5, 12), new THREE.MeshBasicMaterial({ color: '#fff4c0', toneMapped: false }));
    lamp.position.y = 27.5;
    const beam = new THREE.Mesh(new THREE.ConeGeometry(6, 70, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#fff4c0', transparent: true, opacity: this.night ? 0.12 : 0.04, depthWrite: false, side: THREE.DoubleSide }));
    beam.rotation.z = Math.PI / 2;
    beam.position.set(35, 0, 0);
    const pivot = new THREE.Group();
    pivot.position.y = 27.5;
    pivot.add(beam);
    lh.add(rock, tower, lamp, pivot);
    lh.position.copy(lp);
    lh.userData.dynamic = true;
    this.group.add(lh);
    this.animated.push((dt) => { pivot.rotation.y += dt * 0.8; });
  }

  // ------------------------------------------------------------ Hafen (Stadtkurs am Meer)

  #harbor() {
    this.#coast();
    const r = this.r;
    // Häuser in warmen Mittelmeer-Farben mit Fensterreihen (Abendlicht)
    const colors = ['#e8c9a0', '#f0dcc0', '#d9a88a', '#e6e0d0', '#c98f6f', '#f2e6b8'];
    const lit = ['#ffd88a', '#ffe9b8', '#ffc870'];
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    let mat;
    if (this.ultra) mat = medFacadeMaterial(r, this.night ? 0.45 : 0.22, this.night ? 1.4 : 0.9);
    else if (an()) { facadeTexture(r, '#bfa58a', lit).dispose(); mat = medFacadeMaterial(rng(77), this.night ? 0.45 : 0.22, this.night ? 1.4 : 0.9); }   // Zufall gleich weiterzählen, damit alle Häuser am selben Platz stehen
    else {
      const tex = facadeTexture(r, '#bfa58a', lit);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
      mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.18, roughness: 0.8 });
    }
    const list = [], cols = [];
    const c = new THREE.Color();
    for (let k = 0; k < 110; k++) {
      const p = this.spot(6, 260, 9, 30);
      if (!p || p.z > this.box.max.z + 10) continue;   // nicht ins Wasser
      const w = 12 + r() * 14, h = 10 + r() * 30, d = 12 + r() * 12;
      list.push(mtx(p.x, 0, p.z, Math.round(r() * 4) * Math.PI / 2, w, h, d));
      cols.push(c.set(colors[(r() * colors.length) | 0]).clone());
    }
    this.instanced(geo, mat, list, { colors: cols });
    // rote Ziegeldächer
    const roof = new THREE.ConeGeometry(0.75, 0.35, 4, 1);
    roof.rotateY(Math.PI / 4);
    roof.translate(0, 0.175, 0);
    const roofs = list.map((m) => {
      const pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
      m.decompose(pos, q, sc);
      return new THREE.Matrix4().compose(pos.setY(sc.y), q, new THREE.Vector3(sc.x * 1.02, 4 + sc.x * 0.12, sc.z * 1.02));
    });
    this.instanced(roof, eben(new THREE.MeshStandardMaterial({ color: '#b5523a', roughness: 0.85 }), 'dachrot', { m: 3, r: 1.4, eigen: 0.35 }), roofs);
    // Yachthafen: viele Boote dicht am Ufer, Stege
    const shoreZ = this.box.max.z + 70;
    const jetty = new THREE.BoxGeometry(3, 0.5, 40);
    jetty.translate(0, 0.25, 20);
    const jl = [];
    for (let x = this.box.min.x; x < this.box.max.x; x += 38) jl.push(mtx(x, 0, shoreZ + 2, 0));
    this.instanced(jetty, stoff(new THREE.MeshStandardMaterial({ color: '#8a6a4a', roughness: 0.9 }), 'bretter', { m: 2.6, r: 1.2 }), jl, { shadow: false });
    const hull = mergeGeometries([
      new THREE.BoxGeometry(3, 1.2, 10).translate(0, 0.3, 0),
      new THREE.BoxGeometry(2.2, 1.2, 4).translate(0, 1.4, -1),
    ]);
    const boats = [];
    for (let x = this.box.min.x + 8; x < this.box.max.x; x += 9.5) {
      if (r() < 0.25) continue;
      boats.push(mtx(x + (r() - 0.5) * 2, 0, shoreZ + 14 + r() * 22, (r() - 0.5) * 0.15, 0.8 + r() * 0.6, 1, 0.8 + r() * 0.6));
    }
    if (this.ultra) {
      // Ultra: abwechselnd Segelboote und Motoryachten, gleichmäßig skaliert, Bug zum Meer
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, side: THREE.DoubleSide });
      const sails = [], motors = [];
      boats.forEach((m, i) => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); m.decompose(p, q, sc); m.compose(p, q, new THREE.Vector3(1, 1, 1).multiplyScalar(0.85 + (sc.x - 0.8) * 0.4)); (i % 2 ? motors : sails).push(m); });
      this.instanced(ultraBoat('sail'), mat, sails, { shadow: false });
      this.instanced(ultraBoat('motor'), mat, motors, { shadow: false });
    } else {
      this.instanced(hull, new THREE.MeshStandardMaterial({ color: '#f4f6fa', roughness: 0.3 }), boats, { shadow: false });
      // Masten der Segelboote
      const mast = new THREE.CylinderGeometry(0.08, 0.08, 14, 5).translate(0, 7, 0);
      this.instanced(mast, new THREE.MeshStandardMaterial({ color: '#d8dde6' }), boats.filter((_, i) => i % 2 === 0), { shadow: false });
    }
  }

  // Tunnel über einem Teil der Strecke: Wände, Decke und Leuchtbänder (innen wird es dunkel durch den Schatten)
  #tunnel([a, b]) {
    const tr = this.track, list = [], lights = [];
    const W = tr.layout.wallDistance;
    const from = a * tr.length, to = b * tr.length, step = 5;
    for (let s = from; s < to; s += step) {
      const p = tr.pointAt(s), q = tr.pointAt(s + step);
      const mid = p.pos.clone().add(q.pos).multiplyScalar(0.5);
      const yaw = Math.atan2(q.pos.x - p.pos.x, q.pos.z - p.pos.z);
      const len = p.pos.distanceTo(q.pos) + 0.6;
      // Decke
      list.push(mtx(mid.x, 8, mid.z, yaw, 2 * W + 3, 1, len));
      // Wände links/rechts
      for (const sgn of [1, -1]) {
        const w = mid.clone().addScaledVector(p.side, sgn * (W + 1));
        list.push(mtx(w.x, 4, w.z, yaw, 1.5, 8, len));
      }
      if (Math.round(s / step) % 3 === 0) for (const sgn of [0.5, -0.5]) {
        const l = mid.clone().addScaledVector(p.side, sgn * tr.halfWidth);
        lights.push(mtx(l.x, 7.4, l.z, yaw, 0.5, 0.1, 2.4));
      }
    }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.instanced(geo, eben(new THREE.MeshStandardMaterial({ color: '#9a9488', roughness: 0.9 }), 'beton', { m: 4.5, r: 1.2, eigen: 0.3 }), list);
    this.instanced(geo, new THREE.MeshBasicMaterial({ color: '#ffe2a8', toneMapped: false }), lights, { shadow: false });
    // Portal-Schild am Eingang
    const p0 = tr.pointAt(from - 2);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, 3), new THREE.MeshBasicMaterial({ map: signTexture('TUNNEL', '#00E5FF'), side: THREE.DoubleSide, toneMapped: false }));
    sign.position.set(p0.pos.x, 9.5, p0.pos.z);
    sign.rotation.y = Math.atan2(p0.tangent.x, p0.tangent.z) + Math.PI;   // Schrift zeigt zu den ankommenden Autos
    this.group.add(sign);
  }

  // ------------------------------------------------------------ Wüste

  #desert() {
    const r = this.r;
    // Kakteen (Saguaro): Stamm + zwei Arme
    const parts = [
      new THREE.CylinderGeometry(0.45, 0.5, 7, 8).translate(0, 3.5, 0),
      new THREE.SphereGeometry(0.45, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 7, 0),
      new THREE.CylinderGeometry(0.3, 0.3, 1.6, 7).rotateZ(Math.PI / 2).translate(0.8, 3, 0),
      new THREE.CylinderGeometry(0.3, 0.3, 2.6, 7).translate(1.6, 4.2, 0),
      new THREE.CylinderGeometry(0.28, 0.28, 1.2, 7).rotateZ(Math.PI / 2).translate(-0.7, 4.2, 0),
      new THREE.CylinderGeometry(0.28, 0.28, 2, 7).translate(-1.3, 5.1, 0),
    ];
    const cactus = mergeGeometries(parts.map((p) => p.toNonIndexed()));
    const list = [], ulist = [];
    for (let k = 0; k < 120; k++) {
      const p = this.spot(4, 260, 2);
      if (!p) continue;
      const rot = r() * Math.PI * 2, a = r(), b = r(), c = r();
      list.push(mtx(p.x, 0, p.z, rot, 0.7 + a * 0.6, 0.6 + b * 0.8, 0.7 + c * 0.6));
      const sc = 0.75 + b * 0.5;   // Ultra: gleichmäßig skaliert (sonst werden die Rippen verzerrt)
      ulist.push(mtx(p.x, 0, p.z, rot, sc, sc, sc));
    }
    if (this.ultra) {
      // Ultra: drei Kaktus-Formen, Größe einheitlich (echte Saguaros sind nicht gestaucht)
      const mat = cactusMaterial(), by = [[], [], []];
      ulist.forEach((m, i) => by[i % 3].push(m));
      by.forEach((l, v) => this.instanced(ultraCactus(v), mat, l));
    } else this.instanced(cactus, stoff(new THREE.MeshStandardMaterial({ color: '#4f7d3a', roughness: 0.8 }), 'gras', { m: 1.6, k: 0.8, r: 1.4 }), list);

    // Tafelberge (Mesas): flache, kantige Felsblöcke in Rotbraun
    const mesa = new THREE.CylinderGeometry(1, 1.25, 1, 7, 1);
    mesa.translate(0, 0.5, 0);
    const mesas = [];
    for (let k = 0; k < 14; k++) {
      const p = this.spot(160, 900, 60);
      if (p) mesas.push(mtx(p.x, 0, p.z, r() * Math.PI, 30 + r() * 60, 25 + r() * 45, 30 + r() * 60));
    }
    if (this.ultra || relief()) this.instanced(ultraMesa(), stoff(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 'fels', { m: 18, k: 0.9, r: 1.6, natur: true, glanz: false }), mesas);
    else this.instanced(mesa, stoff(new THREE.MeshStandardMaterial({ color: '#b5603a', roughness: 1, flatShading: true }), 'fels', { m: 18, natur: true }), mesas);

    // Felsbogen (Arch) als Wahrzeichen
    const ap = this.spot(60, 240, 30);
    if (ap) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(16, 4.5, 6, 14, Math.PI), stoff(new THREE.MeshStandardMaterial({ color: '#c4693e', roughness: 1, flatShading: true }), 'fels', { m: 9, r: 1.8, natur: true, glanz: false }));
      arch.position.copy(ap);
      arch.rotation.y = r() * Math.PI;
      arch.castShadow = arch.receiveShadow = true;
      this.group.add(arch);
    }
    // Steine
    const stone = new THREE.DodecahedronGeometry(1, 0);
    const stones = [];
    for (let k = 0; k < 160; k++) {
      const p = this.spot(3, 220, 1);
      if (p) { const s = 0.4 + r() * 2.2; stones.push(mtx(p.x, s * 0.3, p.z, r() * 6, s, s * 0.6, s)); }
    }
    if (this.ultra || relief()) this.instanced(ultraRock(3, this.ultra ? 3 : 2), rockMaterial('#a87a52', 'fels', '#d9a273'), stones);
    else this.instanced(stone, stoff(new THREE.MeshStandardMaterial({ color: '#a77a55', roughness: 1, flatShading: true }), 'fels', { m: 5 }), stones);
  }

  // ------------------------------------------------------------ Berge

  #mountain() {
    const r = this.r;
    // dichter Nadelwald
    const pine = mergeGeometries([
      nr(new THREE.CylinderGeometry(0.25, 0.35, 2.5, 5).translate(0, 1.25, 0).toNonIndexed(), 'kiefer'),
      nr(new THREE.ConeGeometry(2.4, 5, 7).translate(0, 4.5, 0).toNonIndexed(), 'gras'),
      nr(new THREE.ConeGeometry(1.8, 4, 7).translate(0, 7, 0).toNonIndexed(), 'gras'),
      nr(new THREE.ConeGeometry(1.1, 3, 7).translate(0, 9.2, 0).toNonIndexed(), 'gras'),
    ]);
    const pines = [], colors = [];
    const c = new THREE.Color();
    for (let k = 0; k < 420; k++) {
      const p = this.spot(5, 420, 2.5, 12);
      if (!p) continue;
      const s = 0.7 + r() * 0.9;
      pines.push(mtx(p.x, 0, p.z, r() * 6, s, s * (0.9 + r() * 0.4), s));
      colors.push(c.setHSL(0.33 + r() * 0.05, 0.45, 0.17 + r() * 0.1).clone());
    }
    if (this.ultra && this.decor?.instance) {
      // Ultra: dieselben echten Tannen wie an der Strecke (Nadel-Zweige statt Kegel)
      const pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), e = new THREE.Euler();
      const list = pines.map((m) => { m.decompose(pos, q, sc); e.setFromQuaternion(q); return { pos: pos.clone(), yaw: e.y, scale: sc.x * 1.05 }; });
      this.decor.instance('TreePine', list, { parts: ultraTreeParts().pine, cell: 160, tint: true });
    } else this.instanced(pine, nadeln(), pines, { colors });
    // Felsen
    const rock = new THREE.DodecahedronGeometry(1, 0);
    const rocks = [];
    for (let k = 0; k < 60; k++) {
      const p = this.spot(8, 300, 5);
      if (p) { const s = 2 + r() * 6; rocks.push(mtx(p.x, s * 0.2, p.z, r() * 6, s, s * 0.7, s)); }
    }
    if (this.ultra || relief()) this.instanced(ultraRock(7, this.ultra ? 4 : 3), rockMaterial('#74767c', 'felsmoos', '#bdb8ad'), rocks);
    else this.instanced(rock, stoff(new THREE.MeshStandardMaterial({ color: '#7d8088', roughness: 1, flatShading: true }), 'felsmoos', { m: 6, natur: true }), rocks);
    // Berghütte mit Satteldach
    const hp = this.spot(30, 120, 12);
    if (hp && this.ultra) {
      const hut = ultraChalet();
      hut.position.copy(hp);
      hut.rotation.y = r() * Math.PI;
      this.group.add(hut);
    } else if (hp) {
      const hut = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 9), eben(new THREE.MeshStandardMaterial({ color: '#7a4b2a', roughness: 0.9 }), 'bretter', { m: 2.6, r: 1.3 }));
      body.position.y = 3;
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 7.6, 4.5, 4, 1).rotateY(Math.PI / 4).scale(1.25, 1, 0.95), eben(new THREE.MeshStandardMaterial({ color: '#3a3d45', roughness: 0.8 }), 'dachgrau', { m: 3, eigen: 0.5 }));
      roof.position.y = 8.2;
      const snow = new THREE.Mesh(roof.geometry.clone().scale(1.02, 0.35, 1.02), new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.6 }));
      snow.position.y = 9.6;
      hut.add(body, roof, snow);
      hut.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      hut.position.copy(hp);
      hut.rotation.y = r() * Math.PI;
      this.group.add(hut);
    }
    // Seilbahn: Masten + Seil + Gondel, die hin- und herfährt
    const a = this.spot(60, 200, 4), bpt = a && this.spot(200, 600, 4);
    if (a && bpt) {
      const mastGeo = new THREE.CylinderGeometry(0.5, 0.9, 24, 6).translate(0, 12, 0);
      const mastMat = new THREE.MeshStandardMaterial({ color: '#9aa1ad', metalness: 0.6, roughness: 0.4 });
      for (const p of [a, bpt]) { const m = new THREE.Mesh(mastGeo, mastMat); m.position.copy(p); m.castShadow = true; this.group.add(m); }
      const top = (p, h) => new THREE.Vector3(p.x, h, p.z);
      const ropeG = new THREE.BufferGeometry().setFromPoints([top(a, 24), top(bpt, 70)]);
      this.group.add(new THREE.Line(ropeG, new THREE.LineBasicMaterial({ color: '#30343c' })));
      bpt.y = 0;
      const gon = new THREE.Mesh(new THREE.BoxGeometry(3, 2.6, 3), new THREE.MeshStandardMaterial({ color: '#d8323a', roughness: 0.5 }));
      gon.userData.dynamic = true;   // bewegt sich -> nicht zusammenlegen
      this.group.add(gon);
      let t = 0;
      this.animated.push((dt) => {
        t += dt * 0.04;
        const f = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
        gon.position.lerpVectors(top(a, 21.5), top(bpt, 67.5), f);
      });
    }
  }

  // ------------------------------------------------------------ Luftfahrt über jeder Strecke

  // Werbe-Zeppelin: kreist langsam hoch über der Strecke, Schriftzug leuchtet nachts
  #blimp(opts) {
    const g = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: '#e9edf5', roughness: 0.45, metalness: 0.1 });
    const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16).scale(26, 7, 7), hullMat);
    g.add(hull);
    const gondola = new THREE.Mesh(new THREE.BoxGeometry(7, 2.2, 2.6), new THREE.MeshStandardMaterial({ color: '#1a1f2e', roughness: 0.6 }));
    gondola.position.y = -7.2;
    g.add(gondola);
    const finGeo = new THREE.BoxGeometry(6, 0.4, 5).translate(-3, 0, 0);
    const finMat = new THREE.MeshStandardMaterial({ color: '#FF2E88', roughness: 0.5 });
    for (let k = 0; k < 4; k++) {
      const f = new THREE.Mesh(finGeo, finMat);
      f.position.x = -20;
      f.rotation.x = k * Math.PI / 2;
      g.add(f);
    }
    // Schriftzug auf beiden Seiten
    const tex = canvasTex(1024, 256, (ctx, w, h) => {
      ctx.fillStyle = '#0A0E1A'; ctx.fillRect(0, 0, w, h);
      ctx.font = 'italic 900 150px "Barlow Condensed", "Arial Narrow", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = '#FF2E88'; ctx.shadowBlur = 30;
      ctx.fillStyle = '#ffffff'; ctx.fillText('APEX RUSH', w / 2, h / 2 + 6);
      ctx.fillStyle = '#00E5FF'; ctx.fillRect(0, h - 16, w, 16);
    });
    const signMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: !opts.night });
    for (const side of [-1, 1]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(30, 7.5), signMat);
      sign.position.z = side * 7.05;
      sign.rotation.y = side < 0 ? Math.PI : 0;
      sign.scale.x = side < 0 ? 1 : 1;
      g.add(sign);
    }
    const c = this.center, R = Math.max(this.box.max.x - this.box.min.x, this.box.max.z - this.box.min.z) * 0.55 + 120;
    let a = this.r() * Math.PI * 2;
    const H = 150;
    g.userData.dynamic = true;
    this.group.add(g);
    this.animated.push((dt) => {
      a += dt * 0.012;
      g.position.set(c.x + Math.cos(a) * R, H + Math.sin(a * 3) * 4, c.z + Math.sin(a) * R);
      g.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));   // Spitze zeigt in Flugrichtung (entlang des Kreises)
    });
  }

  // TV-Hubschrauber: fliegt dem Geschehen hinterher (folgt der Kamera mit Abstand), Rotor dreht, Blinklicht
  #helicopter(opts) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#2b3a55', roughness: 0.4, metalness: 0.3 });
    g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10).scale(2.4, 1.3, 1.3), bodyMat));
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.4, 6, 8).rotateZ(Math.PI / 2), bodyMat);
    tail.position.x = -4.6;
    g.add(tail);
    const rotor = new THREE.Mesh(new THREE.BoxGeometry(11, 0.06, 0.35), new THREE.MeshStandardMaterial({ color: '#111' }));
    const rotor2 = rotor.clone(); rotor2.rotation.y = Math.PI / 2;
    const hub = new THREE.Group(); hub.add(rotor, rotor2); hub.position.y = 1.5;
    g.add(hub);
    const skidGeo = new THREE.BoxGeometry(4, 0.12, 0.12);
    for (const z of [-0.9, 0.9]) { const sk = new THREE.Mesh(skidGeo, bodyMat); sk.position.set(0, -1.45, z); g.add(sk); }
    const blink = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2030', toneMapped: false }));
    blink.position.set(-7.4, 0.3, 0);
    g.add(blink);
    g.scale.setScalar(1.3);
    g.position.set(this.center.x, 60, this.center.z);
    g.userData.dynamic = true;
    this.group.add(g);
    const tgt = new THREE.Vector3(), look = new THREE.Vector3();
    let t = 0;
    this.animated.push((dt, cam) => {
      t += dt;
      hub.rotation.y += dt * 28;
      blink.visible = (t % 1.2) < 0.15;
      if (!cam) return;
      // Ziel: seitlich hinter der Kamera, 45 m hoch, leicht schwankend
      tgt.set(cam.position.x + Math.sin(t * 0.13) * 90, 45 + Math.sin(t * 0.4) * 3, cam.position.z + Math.cos(t * 0.13) * 90);
      const k = 1 - Math.exp(-dt * 0.35);
      const prev = g.position.clone();
      g.position.lerp(tgt, k);
      const v = g.position.clone().sub(prev);
      if (v.lengthSq() > 1e-6) {
        look.copy(g.position).add(v);
        const yaw = Math.atan2(-(look.z - g.position.z), look.x - g.position.x);
        g.rotation.y += Math.atan2(Math.sin(yaw - g.rotation.y), Math.cos(yaw - g.rotation.y)) * Math.min(1, dt * 2);
        g.rotation.z = THREE.MathUtils.clamp(-v.length() / Math.max(dt, 1e-3) * 0.01, -0.25, 0);
      }
    });
  }

  // ------------------------------------------------------------ Polar-Ring (Winter)

  #polar(opts) {
    const r = this.r;
    const snowMat = stoff(new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.75 }), 'schnee', { m: 5, k: 0.5, r: 1.1, natur: true, glanz: false });
    // Verschneite Tannen: dunkelgrüner Baum + Schneekappen auf den Ästen
    const tree = mergeGeometries([
      nr(new THREE.CylinderGeometry(0.25, 0.35, 2.5, 5).translate(0, 1.25, 0).toNonIndexed(), 'kiefer'),
      nr(new THREE.ConeGeometry(2.4, 5, 7).translate(0, 4.5, 0).toNonIndexed(), 'gras'),
      nr(new THREE.ConeGeometry(1.8, 4, 7).translate(0, 7, 0).toNonIndexed(), 'gras'),
      nr(new THREE.ConeGeometry(1.1, 3, 7).translate(0, 9.2, 0).toNonIndexed(), 'gras'),
    ]);
    const caps = mergeGeometries([
      new THREE.ConeGeometry(2.0, 2.2, 7).translate(0, 5.9, 0).toNonIndexed(),
      new THREE.ConeGeometry(1.5, 1.8, 7).translate(0, 8.1, 0).toNonIndexed(),
      new THREE.ConeGeometry(0.95, 1.5, 7).translate(0, 10.1, 0).toNonIndexed(),
    ]);
    const pines = [], colors = [];
    const c = new THREE.Color();
    for (let k = 0; k < 380; k++) {
      const p = this.spot(5, 420, 2.5, 12);
      if (!p) continue;
      const sc = 0.7 + r() * 0.9;
      pines.push(mtx(p.x, 0, p.z, r() * 6, sc, sc * (0.9 + r() * 0.4), sc));
      colors.push(c.setHSL(0.38 + r() * 0.05, 0.35, 0.13 + r() * 0.07).clone());
    }
    if (this.ultra && this.decor?.instance) {
      // Ultra: echte Tannen mit Nadel-Zweigen, Schnee liegt oben auf den Ästen
      const pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), e = new THREE.Euler();
      const list = pines.map((m) => { m.decompose(pos, q, sc); e.setFromQuaternion(q); return { pos: pos.clone(), yaw: e.y, scale: sc.x * 1.05 }; });
      this.decor.instance('TreePineSnow', list, { parts: ultraTreeParts().pineSnow, cell: 160, tint: true });
    } else {
      this.instanced(tree, nadeln(), pines, { colors });
      this.instanced(caps, snowMat, pines, { shadow: false });
    }
    // Schneehügel (weiche Haufen)
    const heap = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const heaps = [];
    for (let k = 0; k < 70; k++) {
      const p = this.spot(3, 260, 4);
      if (p) { const sc = 3 + r() * 7; heaps.push(mtx(p.x, 0, p.z, r() * 6, sc, sc * 0.35, sc * (0.7 + r() * 0.5))); }
    }
    this.instanced(heap, snowMat, heaps, { shadow: false });
    // Zugefrorener See (glatt und glänzend)
    const lp = this.spot(40, 220, 45);
    if (lp) {
      const lake = new THREE.Mesh(new THREE.CircleGeometry(42, 40), new THREE.MeshStandardMaterial({ color: '#a9d4ef', roughness: 0.08, metalness: 0.25 }));
      lake.rotation.x = -Math.PI / 2;
      lake.scale.set(1, 0.65, 1);
      lake.position.set(lp.x, 0.04, lp.z);
      lake.receiveShadow = true;
      this.group.add(lake);
    }
    // Schneemänner mit Karottennase und Schal (Teamfarben der Fans)
    const snowman = new THREE.Group();
    const ball = (rad, y) => { const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 10), snowMat); m.position.y = y; return m; };
    snowman.add(ball(1.1, 1.0), ball(0.8, 2.5), ball(0.55, 3.6));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.5, 6).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ff7a1a' }));
    nose.position.set(0, 3.6, 0.6);
    const eyeGeo = new THREE.SphereGeometry(0.06, 6, 4), eyeMat = new THREE.MeshStandardMaterial({ color: '#111' });
    for (const x of [-0.18, 0.18]) { const e = new THREE.Mesh(eyeGeo, eyeMat); e.position.set(x, 3.78, 0.5); snowman.add(e); }
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.55, 12), new THREE.MeshStandardMaterial({ color: '#1a1d26' }));
    hat.position.y = 4.25;
    snowman.add(nose, hat);
    const scarfCols = ['#e10600', '#00d2be', '#ff8000', '#3671c6', '#FF2E88'];
    for (let k = 0; k < 9; k++) {
      const p = this.spot(4, 70, 2);
      if (!p) continue;
      const m = snowman.clone();
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.14, 6, 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: scarfCols[k % scarfCols.length] }));
      scarf.position.y = 3.15;
      m.add(scarf);
      m.position.copy(p);
      const tp = this.track.project(p).sample.pos;   // Schneemann schaut zur Strecke
      m.lookAt(tp.x, 0, tp.z);
      m.scale.setScalar(0.9 + r() * 0.4);
      m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.group.add(m);
    }
    // Iglu-Dorf
    for (let k = 0; k < 4; k++) {
      const p = this.spot(25, 160, 7);
      if (!p) continue;
      const ig = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), snowMat);
      ig.position.copy(p);
      const door = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 3, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), snowMat);
      door.position.set(p.x + 4.6, 0, p.z);
      ig.castShadow = true;
      this.group.add(ig, door);
    }
    this.#aurora(opts);
    this.#snowfall();
  }

  // Nordlichter: grün-türkise Lichtvorhänge, die langsam wabern (nur abends/nachts sichtbar)
  #aurora(opts) {
    if (!opts.dark) return;
    const geo = new THREE.PlaneGeometry(2600, 420, 120, 1);
    const uni = { uTime: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: uni,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin(p.x * 0.004 + uTime * 0.15) * 160.0 + sin(p.x * 0.011 - uTime * 0.23) * 50.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float band = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
          float rays = 0.55 + 0.45 * sin(vUv.x * 160.0 + sin(vUv.x * 23.0 + uTime * 0.6) * 3.0);
          float fade = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
          vec3 col = mix(vec3(0.15, 1.0, 0.55), vec3(0.35, 0.55, 1.0), vUv.y);
          col = mix(col, vec3(0.9, 0.3, 0.8), smoothstep(0.75, 1.0, vUv.y) * 0.6);
          gl_FragColor = vec4(col * band * rays * fade * 0.55, 1.0);
        }`,
    });
    for (let k = 0; k < 2; k++) {
      const a = new THREE.Mesh(geo, mat);
      a.position.set(this.center.x + (k ? 400 : -300), 520 + k * 90, this.center.z - 1700 - k * 300);
      a.rotation.y = k ? 0.35 : -0.2;
      a.frustumCulled = false;
      a.renderOrder = -1;
      this.group.add(a);
    }
    this.animated.push((dt) => { uni.uTime.value += dt; });
  }

  // Schneefall: Flocken in einer Box, die mit der Kamera mitwandert (kostet fast nichts)
  #snowfall() {
    const N = 3500, BOX = 120;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = this.r() * BOX; pos[i * 3 + 1] = this.r() * 60; pos[i * 3 + 2] = this.r() * BOX;
      seed[i] = this.r();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const uni = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uScale: { value: 300 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: uni,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float uTime, uScale;
        uniform vec3 uCam;
        attribute float seed;
        varying float vA;
        void main() {
          vec3 p = position;
          p.y -= uTime * (1.6 + seed * 1.4);
          p.x += sin(uTime * 0.7 + seed * 30.0) * 1.5 + uTime * 0.8;
          p.z += cos(uTime * 0.5 + seed * 17.0) * 1.2;
          // in die Box um die Kamera falten
          p.xz = mod(p.xz - uCam.xz + ${(BOX / 2).toFixed(1)}, ${BOX.toFixed(1)}) + uCam.xz - ${(BOX / 2).toFixed(1)};
          p.y = mod(p.y - uCam.y + 20.0, 60.0) + uCam.y - 20.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(uScale * (0.06 + seed * 0.05) / -mv.z, 1.0, 9.0);
          vA = smoothstep(${(BOX / 2).toFixed(1)}, 15.0, length(mv.xyz));
        }`,
      fragmentShader: `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          gl_FragColor = vec4(1.0, 1.0, 1.0, (1.0 - d * 2.0) * 0.85 * vA);
        }`,
    });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false;
    this.group.add(pts);
    this.animated.push((dt, cam) => {
      uni.uTime.value += dt;
      if (cam) uni.uCam.value.copy(cam.position);
      uni.uScale.value = innerHeight * 0.6;
    });
  }

  // ------------------------------------------------------------ Park (Neon Ring)

  #park() {
    // Riesenrad mit leuchtenden Gondeln
    const p = this.spot(40, 160, 30);
    if (p) {
      const wheel = new THREE.Group();
      const R = 26;
      const ringMat = new THREE.MeshStandardMaterial({ color: '#dfe6f2', metalness: 0.7, roughness: 0.3 });
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.45, 8, 64), ringMat);
      const rim2 = rim.clone();
      rim.position.z = -1.5; rim2.position.z = 1.5;
      const spin = new THREE.Group();
      spin.add(rim, rim2);
      const spokes = [], gondolas = [];
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        spokes.push(new THREE.CylinderGeometry(0.15, 0.15, R, 4).translate(0, R / 2, 0).rotateZ(a).toNonIndexed());
        gondolas.push(a);
      }
      spin.add(new THREE.Mesh(mergeGeometries(spokes), ringMat));
      const neonRim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.6, 0.18, 6, 96), new THREE.MeshBasicMaterial({ color: '#FF2E88', toneMapped: false }));
      spin.add(neonRim);
      const gondMeshes = gondolas.map((a, k) => {
        const g = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 2.4), new THREE.MeshStandardMaterial({ color: k % 2 ? '#00E5FF' : '#FFC83D', emissive: k % 2 ? '#00E5FF' : '#FFC83D', emissiveIntensity: this.night ? 0.8 : 0.15 }));
        g.userData.a = a;
        wheel.add(g);
        return g;
      });
      const legGeo = new THREE.CylinderGeometry(0.5, 0.7, R * 1.25, 6);
      for (const [x, z] of [[-9, -3], [9, -3], [-9, 3], [9, 3]]) {
        const leg = new THREE.Mesh(legGeo, ringMat);
        leg.position.set(x / 2, R * 0.6, z);
        leg.rotation.z = Math.sign(x) * 0.32;
        wheel.add(leg);
      }
      spin.position.y = R + 4;
      wheel.add(spin);
      wheel.position.copy(p);
      const toTrack = this.track.project(p).sample.pos.clone().sub(p);
      wheel.rotation.y = Math.atan2(toTrack.x, toTrack.z) + Math.PI / 2;
      wheel.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      wheel.userData.dynamic = true;
      this.group.add(wheel);
      this.animated.push((dt) => {
        spin.rotation.z += dt * 0.08;
        for (const g of gondMeshes) {
          const a = g.userData.a + spin.rotation.z;
          g.position.set(-Math.sin(a) * R, R + 4 + Math.cos(a) * R - 2, 0);
        }
      });
    }
    // Hospitality-Zelte (weiße Spitzdächer)
    const tent = mergeGeometries([
      new THREE.CylinderGeometry(4, 4, 3, 6).translate(0, 1.5, 0).toNonIndexed(),
      new THREE.ConeGeometry(4.6, 3.5, 6).translate(0, 4.75, 0).toNonIndexed(),
    ]);
    const tents = [];
    for (let k = 0; k < 14; k++) {
      const q = this.spot(10, 90, 5);
      if (q) tents.push(mtx(q.x, 0, q.z, this.r() * Math.PI));
    }
    this.instanced(tent, new THREE.MeshStandardMaterial({ color: '#f2f4f8', roughness: 0.7 }), tents);
  }
}

// Ultra: Alpen-Chalet – Steinsockel, Balkenwände, Satteldach mit Überstand, Fenster mit Läden, Balkon, Kamin
function ultraChalet() {
  const g = new THREE.Group();
  g.name = 'UltraChalet';
  const W = 12, D = 9, base = 1.6, wall = 4.6, top = base + wall, ridge = 4.2, over = 1.3;
  const mat = (color, roughness = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const add = (geo, m, x = 0, y = 0, z = 0, shadow = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; g.add(o); return o; };
  // Steinsockel (Bruchstein über Vertex-Farben je Dreieck)
  const stone = new THREE.BoxGeometry(W + 0.3, base, D + 0.3, 12, 3, 9).toNonIndexed();
  const sp = stone.attributes.position, sc = new Float32Array(sp.count * 3);
  for (let i = 0; i < sp.count; i += 3) {
    const v = 0.1 + Math.random() * 0.09;
    for (let k = 0; k < 3; k++) { sc[(i + k) * 3] = v; sc[(i + k) * 3 + 1] = v * 0.97; sc[(i + k) * 3 + 2] = v * 0.92; }
  }
  stone.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  add(stone, eben(mat('#ffffff', 0.95, { vertexColors: true }), 'naturstein', { m: 2.6, r: 1.4, eigen: 0.6 }), 0, base / 2);
  // Holzwände: waagerechte Balken (abwechselnd etwas heller/dunkler)
  const logs = [], n = 10, lh = wall / n;
  for (let i = 0; i < n; i++) {
    const y = base + lh * (i + 0.5);
    const shade = i % 2 ? 1 : 0.88;
    for (const [w, d, x, z] of [[W, lh * 0.95, 0, D / 2], [W, lh * 0.95, 0, -D / 2], [lh * 0.95, D, W / 2, 0], [lh * 0.95, D, -W / 2, 0]]) {
      const b = new THREE.BoxGeometry(w + 0.5, lh * 0.92, d).translate(x, y, z).toNonIndexed();
      const c = new Float32Array(b.attributes.position.count * 3);
      for (let k = 0; k < c.length; k += 3) { c[k] = 0.2 * shade; c[k + 1] = 0.095 * shade; c[k + 2] = 0.04 * shade; }
      b.setAttribute('color', new THREE.BufferAttribute(c, 3));
      logs.push(b);
    }
  }
  // Giebel-Dreiecke (vorne/hinten)
  const gable = new THREE.BufferGeometry();
  const gp = [];
  for (const z of [D / 2, -D / 2]) gp.push(-W / 2, top, z, W / 2, top, z, 0, top + ridge, z);
  gable.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
  gable.setAttribute('color', new THREE.Float32BufferAttribute(new Array(18).fill(0).map((_, i) => [0.16, 0.08, 0.035][i % 3]), 3));
  gable.computeVertexNormals();
  logs.push(gable);
  add(mergeGeometries(logs.map((b) => { b.deleteAttribute('uv'); return b; })), stoff(mat('#ffffff', 0.85, { vertexColors: true, side: THREE.DoubleSide }), 'bretter', { m: 2.2, r: 1.2 }));
  // Satteldach: zwei Platten mit Überstand, dunkle Holzschindeln + Schneedecke obendrauf
  const slope = Math.atan2(ridge, W / 2), len = Math.hypot(W / 2, ridge) + over;
  const roofM = eben(mat('#3b2a20', 0.8), 'dachgrau', { m: 2.6, r: 1.3, eigen: 0.35 });
  for (const sgn of [1, -1]) {
    const cx = sgn * (len / 2 - over) * Math.cos(slope), cy = top + ridge - (len / 2 - over) * Math.sin(slope);
    const pl = add(new THREE.BoxGeometry(len, 0.35, D + over * 2), roofM, sgn * (W / 4 + over * 0.35), 0, 0);
    pl.position.set(sgn * Math.cos(slope) * (len / 2 - over * 0.2), top + ridge - Math.sin(slope) * (len / 2 - over * 0.2) + 0.1, 0);
    pl.rotation.z = -sgn * slope;
    void cx; void cy;
  }
  // Fenster mit Läden + Blumenkasten (beide Längsseiten), warmes Licht innen
  const glass = mat('#1b2430', 0.1, { metalness: 0.3, emissive: '#ffb860', emissiveIntensity: 0.25 });
  const frame = mat('#efe6d4', 0.7), shut = mat('#2f5a3a', 0.75), box = stoff(mat('#5a3a22', 0.9), 'bretter', { m: 1.8 }), flower = mat('#c8323a', 0.8);
  for (const z of [D / 2 + 0.2, -D / 2 - 0.2]) for (const x of [-3.6, 0, 3.6]) {
    const y = base + wall * 0.55, zs = Math.sign(z);
    add(new THREE.BoxGeometry(1.5, 1.4, 0.1), frame, x, y, z);
    add(new THREE.BoxGeometry(1.25, 1.15, 0.12), glass, x, y, z + zs * 0.02, false);
    add(new THREE.BoxGeometry(0.06, 1.15, 0.14), frame, x, y, z + zs * 0.03, false);
    add(new THREE.BoxGeometry(0.7, 1.4, 0.08), shut, x - 1.15, y, z + zs * 0.05);
    add(new THREE.BoxGeometry(0.7, 1.4, 0.08), shut, x + 1.15, y, z + zs * 0.05);
    add(new THREE.BoxGeometry(1.5, 0.3, 0.35), box, x, y - 0.85, z + zs * 0.2);
    add(new THREE.BoxGeometry(1.4, 0.18, 0.3), flower, x, y - 0.62, z + zs * 0.2, false);
  }
  // Balkon an der Giebelseite mit Geländer aus Brettern
  const bx = W / 2 + 1.1, by = base + wall * 0.72;
  add(new THREE.BoxGeometry(2.2, 0.2, D * 0.8), box, bx, by, 0);
  const rails = [];
  for (let i = 0; i <= 16; i++) rails.push(new THREE.BoxGeometry(0.08, 1.0, 0.22).translate(bx + 1.05, by + 0.6, -D * 0.4 + (D * 0.8 * i) / 16));
  rails.push(new THREE.BoxGeometry(0.14, 0.12, D * 0.8).translate(bx + 1.05, by + 1.12, 0));
  add(mergeGeometries(rails), mat('#6a4428', 0.85));
  for (const z of [-D * 0.38, D * 0.38]) add(new THREE.BoxGeometry(0.2, by - base, 0.2), box, bx + 0.9, base + (by - base) / 2, z);
  // Tür mit Vordach
  add(new THREE.BoxGeometry(0.1, 2.3, 1.3), mat('#3c2616', 0.8), -W / 2 - 0.22, base + 1.15, 1.6);
  add(new THREE.BoxGeometry(0.9, 0.12, 2.0), roofM, -W / 2 - 0.6, base + 2.7, 1.6);
  // Kamin (Stein) mit Schneehaube
  add(new THREE.BoxGeometry(0.9, 2.4, 0.9), eben(mat('#6d6862', 0.95), 'naturstein', { m: 2.2, r: 1.3 }), W * 0.22, top + ridge * 0.6 + 0.9, -D * 0.2);
  add(new THREE.BoxGeometry(1.15, 0.18, 1.15), roofM, W * 0.22, top + ridge * 0.6 + 2.2, -D * 0.2, false);
  // Brennholz-Stapel an der Wand
  const wood = [];
  for (let i = 0; i < 18; i++) wood.push(new THREE.CylinderGeometry(0.16, 0.16, 1.1, 6).rotateX(Math.PI / 2).translate(-2 + (i % 6) * 0.34, base * 0 + 0.2 + Math.floor(i / 6) * 0.3, -D / 2 - 0.9));
  add(mergeGeometries(wood.map((w) => w.toNonIndexed())), mat('#8a6440', 0.95));
  return g;
}
