import * as THREE from 'three';
import { Topf, box, cyl, kugel } from './Topf.js?v=20261230163028';
import { teile } from './F1Foto.js?v=20261230163028';

// Mehr Bauteile für die Tribünen (Hoch und Ultra): Verkleidung hinten und seitlich, Geländer, Dachträger, Strahler, Fahnen, Treppenturm.
// Eine Geometrie für alle Tribünen, gezeichnet als Instanzen je Streckenbereich. Maße wie das Grundmodell: 31 m breit, z von -9 bis 2, Dach auf 11 m.
export function baueTribuenen(liste, { ultra = false, night = false } = {}) {
  const G = new THREE.Group(), m = new Topf(), l = new Topf(), PI = Math.PI, F = ['#ff2e88', '#1b2030', '#20b8dc', '#1b2030', '#ffb800', '#1b2030']; G.name = 'TribuenenDetails';
  for (let k = 0; k < 6; k++) { m.mit('wellblech').add(box(5.1, 8.6, 0.12), F[k], -12.9 + k * 5.16, 5.2, -9.1).mit(); m.add(box(0.28, 10.4, 0.3), '#d8dde6', -15.48 + k * 5.16, 5.3, -9.2); } m.add(box(0.28, 10.4, 0.3), '#d8dde6', 15.48, 5.3, -9.2); m.add(box(31.2, 0.5, 0.2), '#f4f6fa', 0, 9.0, -9.2); m.add(box(31.2, 0.3, 0.2), '#f4f6fa', 0, 1.0, -9.2);
  for (const s of [-1, 1]) {
    // Seitenwand mit Streifen in Stufenform, Eckpfosten, Treppenturm
    m.mit('wellblech'); for (let k = 0; k < 7; k++) m.add(box(0.1, 1.3 + k * 0.62, 1.1), k % 2 ? '#262d40' : '#1b2030', s * 15.6, 0.9 + k * 0.31, -0.4 - k * 1.18); m.mit(); m.add(box(0.13, 0.34, 9.4), '#ff2e88', s * 15.62, 3.7, -4.3, 0.55); m.add(box(0.13, 0.12, 9.4), '#20d5ff', s * 15.62, 4.1, -4.3, 0.55);
    m.add(box(0.07, 0.07, 9.2), '#d8dde6', s * 15.35, 5.1, -4.2, 0.6); for (let k = 0; k < 6; k++) m.add(box(0.05, 1.0, 0.05), '#d8dde6', s * 15.35, 2.2 + k * 0.92, -0.8 - k * 1.4);
    m.mit('riffel'); for (let k = 0; k < 8; k++) m.add(box(1.5, 0.12, 0.7), '#9aa2ae', s * 14.4, 0.5 + k * 0.9, -9.8 - (k % 2) * 0.7); m.mit(); for (const z of [-9.5, -11]) for (const x of [13.6, 15.2]) m.add(box(0.1, 8.4, 0.1), '#d8dde6', s * x, 4.2, z); for (let k = 0; k < 4; k++) m.add(box(1.7, 0.06, 0.06), '#ffb800', s * 14.4, 2 + k * 1.9, -11);
    // Lautsprecher und Strahler am Dachrand
    m.add(box(0.7, 1.3, 0.6), '#14161c', s * 9, 9.6, 1.2, 0.4); m.add(box(0.7, 1.3, 0.6), '#14161c', s * 3, 9.6, 1.2, 0.4);
  }
  // Geländer vorne, Stoffbanner der Fans an der Brüstung
  for (let k = 0; k <= 15; k++) m.add(box(0.05, 0.9, 0.05), '#d8dde6', -15 + k * 2, 1.9, 0.32); m.add(box(30.4, 0.06, 0.06), '#d8dde6', 0, 2.35, 0.32); m.add(box(30.4, 0.04, 0.04), '#d8dde6', 0, 2.0, 0.32);
  // Dachträger (Ultra hat schon eigene), Leuchten, Fahnen
  if (!ultra) { for (let k = 0; k <= 6; k++) { m.add(box(0.2, 0.45, 10.4), '#aab2c0', -15 + k * 5, 10.35, -3.4); m.add(box(0.12, 4.0, 0.12), '#aab2c0', -15 + k * 5, 8.5, -6.7, -0.85); } m.add(box(31, 0.28, 0.2), '#aab2c0', 0, 10.4, 1.5); m.add(box(31, 0.28, 0.2), '#aab2c0', 0, 10.4, -3.5); m.add(box(31.2, 0.75, 0.12), '#ff2e88', 0, 10.85, 2.06); m.add(box(31.2, 0.14, 0.14), '#ffffff', 0, 10.5, 2.08); }
  for (let k = 0; k < 6; k++) l.add(box(3.4, 0.06, 0.24), night ? '#fff6e2' : '#b9bcc2', -12.5 + k * 5, 10.12, -1.6);
  for (let k = 0; k < 8; k++) { const x = -14.6 + k * 4.17, c = ['#ff2e88', '#ffffff', '#20b8dc', '#ffb800'][k % 4]; m.add(cyl(0.04, 0.05, 3, 5), '#e3e7ee', x, 12.6, 1.6); for (let j = 0; j < 4; j++) m.add(box(0.42, 0.95 - j * 0.03, 0.03), c, x + 0.24 + j * 0.4, 13.55 - j * 0.05, 1.6 + Math.sin(j * 1.5 + k) * 0.1, 0, Math.cos(j * 1.5 + k) * 0.4); }
  m.add(box(2.2, 0.15, 1.6), '#262d40', 6, 9.2, 2.3); m.add(box(2.2, 0.9, 0.06), '#262d40', 6, 9.7, 3.05); m.add(box(0.5, 0.4, 0.8), '#14161c', 6, 10.0, 2.7);
  const geo = [[m, teile(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 })), true], [l, new THREE.MeshBasicMaterial({ vertexColors: true, color: night ? new THREE.Color(2, 2, 2) : new THREE.Color(1, 1, 1) }), false]].map(([t, mat, s]) => [t.mesh(mat).geometry, mat, s]);
  const zellen = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), E = new THREE.Vector3(1, 1, 1); for (const g of liste) { const k = Math.floor(g.pos.x / 260) + '|' + Math.floor(g.pos.z / 260); (zellen.get(k) || zellen.set(k, []).get(k)).push(g); }
  for (const a of zellen.values()) for (const [g, mat, s] of geo) { const im = new THREE.InstancedMesh(g, mat, a.length); a.forEach((q, i) => im.setMatrixAt(i, M.compose(q.pos, Q.setFromAxisAngle(UP, q.yaw), E))); im.computeBoundingSphere(); im.castShadow = s; im.receiveShadow = true; G.add(im); }
  return G;
}

// Auf den Rasen gemalte Schriftzüge neben den Geraden
export function rasenLogos(track, seite = () => true) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 768; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'italic 900 150px "Arial Black", Arial, sans-serif';
  [['APEX RUSH', '#ffffff'], ['NEON COLA', '#ffe14a'], ['TURBO TYRES', '#ffffff']].forEach(([t, f], i) => { x.save(); x.translate(512, 128 + i * 256); x.scale(Math.min(1, 960 / x.measureText(t).width), 1.25); x.fillStyle = f; x.fillText(t, 0, 0); x.restore(); });
  const d = x.getImageData(0, 0, 1024, 768); for (let i = 3; i < d.data.length; i += 4) if (d.data[i]) d.data[i] *= 0.8 + Math.random() * 0.2; x.putImageData(d, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16; const P = [], U = [], I = []; let v = 0, n = 0, last = -1e9;
  for (let s = 40; s < track.length - 60; s += 20) for (const sg of [1, -1]) {
    if (s - last < 150) break; let ok = true; for (let q = 0; q <= 34; q += 4) { const a = track.at(Math.round((s + q) / track.ds)); if (Math.abs(a.curvature) > 1 / 260 || a.gravel || a.curb || a.h > 0.5 || (sg > 0 ? a.wallPlus : a.wallMinus) < track.halfWidth + 13) ok = false; } if (!ok || !seite(sg, s)) continue; last = s; const w = n++ % 3;
    for (let k = 0; k <= 8; k++) { const a = track.at(Math.round((s + k * 4.2) / track.ds)), u = sg > 0 ? k / 8 : 1 - k / 8; for (const [o, q] of [[track.halfWidth + 2.6, 0], [track.halfWidth + 12.8, 1]]) { P.push(a.pos.x + a.side.x * o * sg, 0.05 + a.h, a.pos.z + a.side.z * o * sg); U.push(sg > 0 ? 1 - u : 1 - u, 1 - (w + 1 - q) / 3); } if (k) { const p = v + (k - 1) * 2; I.push(...(sg > 0 ? [p, p + 2, p + 1, p + 1, p + 2, p + 3] : [p, p + 1, p + 2, p + 1, p + 3, p + 2])); } } v += 18;
  }
  if (!v) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const o = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.12, side: THREE.DoubleSide })); o.receiveShadow = true; o.renderOrder = 1; o.name = 'RasenLogos'; return o;
}
