import * as T from 'three';
import { Topf, box, cyl, ring } from '../world/Topf.js?v=20261231131609';
import { fotoFarben } from './Varianten.js?v=20261231131609';
import { fotoStoff } from '../utils/foto.js?v=20261231131609';

// Hafen: Containerbrücken aus Stahlfachwerk und ein Frachtschiff mit Aufbau, Reling, Rettungsbooten und Festmacherleinen.
const PI = Math.PI;
// Balken von Punkt a nach Punkt b
const strebe = (t, a, b, d, c) => { const v = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = v.length(), g = box(d, l, d); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())); t.add(g, c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };

export function kranGeo() {
  const t = new Topf(), R = '#d8572a', D = '#9c3a1b', G = '#c9ced4', S = '#2b2f36'; t.ort(); const B = (x, y, z, w, h, d, c) => t.add(box(w, h, d), c, x, y, z), s = (a, b, d = 0.45, c = R) => strebe(t, a, b, d, c);
  for (const x of [-7, 7]) for (const z of [-8, 8]) { B(x, 18, z, 1.3, 32, 1.3, R); B(x, 1.5, z, 1.7, 1.2, 5, S); for (const k of [-1.7, -0.6, 0.6, 1.7]) t.add(cyl(0.45, 0.45, 0.5, 14), '#14161a', x, 0.5, z + k, 0, 0, PI / 2); for (let k = 0; k < 4; k++) B(x, 2.6 + k * 0.7, z, 1.36, 0.35, 1.36, k % 2 ? '#1a1c20' : '#f0c02a'); }
  for (const z of [-8, 8]) { B(0, 12, z, 15.4, 1.3, 1.1, R); s([-7, 12.6, z], [7, 24, z]); s([7, 12.6, z], [-7, 24, z]); B(0, 24, z, 15.4, 0.9, 0.9, R); s([-7, 24, z], [0, 33, z]); s([7, 24, z], [0, 33, z]); }
  for (const x of [-7, 7]) { B(x, 33.4, 0, 1.3, 1.3, 17, R); B(x, 12, 0, 0.9, 0.9, 17, R); s([x, 24, -8], [x, 33, 0], 0.35); s([x, 24, 8], [x, 33, 0], 0.35); }
  // Ausleger: Gitterträger, Laufsteg mit Geländer
  for (const z of [-1.7, 1.7]) { B(14, 34.6, z, 70, 0.6, 0.6, R); B(14, 37.4, z, 70, 0.4, 0.4, R); for (let k = 0; k < 20; k++) { const x = -21 + k * 3.5; s([x, 34.8, z], [x + 1.75, 37.3, z], 0.24, D); s([x + 1.75, 37.3, z], [x + 3.5, 34.8, z], 0.24, D); } } for (let k = 0; k < 21; k++) B(-21 + k * 3.5, 37.4, 0, 0.25, 0.25, 3.4, D);
  B(14, 34.4, 2.9, 70, 0.12, 1.2, G); for (const y of [35, 35.5]) B(14, y, 3.45, 70, 0.07, 0.07, '#f0c02a'); for (let k = 0; k < 29; k++) B(-21 + k * 2.5, 35, 3.45, 0.07, 1.1, 0.07, '#f0c02a');
  // Mast mit Seilen, Maschinenhaus, Kabine
  for (const z of [-2, 2]) { s([5, 37, z], [3, 50, z * 0.4], 0.7); s([-3, 37, z], [3, 50, z * 0.4], 0.5); s([3, 50, z * 0.4], [34, 37.6, z], 0.16, S); s([3, 50, z * 0.4], [48, 37.6, z], 0.16, S); s([3, 50, z * 0.4], [-20, 37.6, z], 0.16, S); } B(3, 50, 0, 1.4, 0.7, 2.6, R); t.add(cyl(0.1, 0.1, 3, 6), G, 3, 51.8, 0); t.add(new T.SphereGeometry(0.35, 10, 8), '#ff4030', 3, 53.4, 0);
  B(-14, 39.4, 0, 8, 4, 5, '#e8ebee'); B(-14, 41.6, 0, 8.4, 0.4, 5.4, D); for (const x of [-16.5, -14, -11.5]) for (const z of [-2.53, 2.53]) B(x, 39.8, z, 1.2, 1.1, 0.06, '#27303b');
  B(34, 34, 0, 4.5, 1, 4.6, S); B(29.5, 32.4, 0, 2.6, 2.6, 2.6, '#e8ebee'); B(30.85, 32.2, 0, 0.08, 1.5, 2.3, '#1a2836'); B(29.5, 30.95, 0, 2.2, 0.08, 2.2, '#1a2836'); for (const z of [-1.2, 1.2]) B(29.5, 32.6, z * 1.09, 2, 1.1, 0.06, '#1a2836');
  // Greifer mit Container
  for (const x of [-1, 1]) for (const z of [-3.6, 3.6]) s([34 + x, 21, z], [34 + x, 34, z * 0.4], 0.09, S); B(34, 20.8, 0, 2.5, 0.5, 12, '#f0c02a'); B(34, 19.2, 0, 2.44, 2.58, 12.2, '#2a62a8'); for (let k = 0; k < 24; k++) for (const x of [-1.24, 1.24]) B(34 + x, 19.2, -5.8 + k * 0.5, 0.06, 2.3, 0.2, '#214f88');
  // Treppe am Bein
  for (let k = 0; k < 8; k++) { const y = 2 + k * 3.8, a = k % 2 ? 1 : -1; strebe(t, [-8.3, y, 8 - a * 2], [-8.3, y + 3.8, 8 + a * 2], 0.3, G); B(-8.3, y + 3.8, 8 + a * 2.3, 1, 0.1, 1.2, G); }
  const g = fotoFarben(t.mesh(new T.MeshBasicMaterial()).geometry, { [R]: 'fabrikblech', [D]: 'fabrikblech', '#2a62a8': 'fabrikblech', '#214f88': 'fabrikblech', '#e8ebee': 'wellblech' }); g.name = 'kran'; return g;   // das Foto-Material dazu setzt umlandBauen
}

export function schiff(low) {
  const G = new T.Group(), t = new Topf(), l = new Topf(); t.ort(); l.ort(); const B = (x, y, z, w, h, d, c, rx = 0, ry = 0, rz = 0) => t.add(box(w, h, d), c, x, y, z, rx, ry, rz), W = '#eef1f4', N = '#1c2c48';
  const form = (k) => { const s = new T.Shape(); s.moveTo(-12 * k, -70 * k); s.lineTo(12 * k, -70 * k); s.lineTo(12 * k, 48); s.quadraticCurveTo(10 * k, 68, 0, 78 * k); s.quadraticCurveTo(-10 * k, 68, -12 * k, 48); return s; };
  const rumpf = (k, h, y, c) => t.add(new T.ExtrudeGeometry(form(k), { depth: h, bevelEnabled: false, curveSegments: 14 }).rotateX(-PI / 2).scale(1, 1, 1), c, 0, y, 0);
  // Achtung: nach der Drehung zeigt der Bug nach -z
  rumpf(0.995, 3.4, -2.6, '#8f2a20'); rumpf(1, 0.35, 0.8, '#f2f4f6'); rumpf(0.998, 5.2, 1.15, N); rumpf(1.004, 0.3, 6.2, '#f2f4f6');
  // Reling rund ums Deck
  const P = form(0.985).getPoints(14), R = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; const n = Math.max(1, Math.round(a.distanceTo(b) / 3)); for (let k = 0; k < n; k++) R.push([a.x + (b.x - a.x) * k / n, -(a.y + (b.y - a.y) * k / n)]); }
  R.forEach(([x, z], i) => { const [u, v] = R[(i + 1) % R.length]; B(x, 7.05, z, 0.08, 1.2, 0.08, W); for (const y of [7.1, 7.6]) strebe(t, [x, y, z], [u, y, v], 0.06, W); });
  // Aufbau hinten: Stockwerke mit Fensterreihen, Brücke, Schornstein, Masten, Rettungsboote
  const z0 = 58; for (let k = 0; k < 5; k++) { const y = 7.9 + k * 2.8, w = 20 - k * 0.8; B(0, y, z0, w, 2.7, 13 - k * 0.6, W); B(0, y + 1.38, z0, w + 1.2, 0.16, 14 - k * 0.6, '#c9d0d7'); for (const s of [-1, 1]) { for (let q = 0; q < 9; q++) { const x = -w / 2 + 1.4 + q * (w - 2.8) / 8; (q % 3 === k % 3 ? l : t).add(box(0.95, 0.95, 0.08), q % 3 === k % 3 ? '#ffd890' : '#1d2b3a', x, y + 0.1, z0 + s * ((13 - k * 0.6) / 2 + 0.02)); } for (let q = 0; q < 5; q++) t.add(cyl(0.42, 0.42, 0.08, 14), '#1d2b3a', s * (w / 2 + 0.02), y + 0.1, z0 - 4.4 + q * 2.2, 0, 0, PI / 2); } }
  B(0, 22.2, z0 - 1, 25, 2.8, 5.5, W); B(0, 22.5, z0 - 3.8, 24, 1.5, 0.12, '#142130'); for (let q = 0; q < 13; q++) B(-12 + q * 2, 22.5, z0 - 3.86, 0.16, 1.6, 0.12, W); for (const s of [-1, 1]) B(s * 12.55, 22.5, z0 - 1.4, 0.1, 1.4, 4, '#142130'); B(0, 23.8, z0 - 1, 25.6, 0.25, 6.2, '#c9d0d7');
  t.add(cyl(1.9, 2.3, 7.5, 20), '#c8432e', 0, 25.4, z0 + 4.4); t.add(cyl(2.02, 2.08, 1.6, 20), W, 0, 26.6, z0 + 4.4); t.add(cyl(1.75, 1.9, 0.5, 20), '#15171b', 0, 29.3, z0 + 4.4); B(0, 27.6, z0 - 1, 0.35, 7.6, 0.35, W); B(0, 29.4, z0 - 1, 4.4, 0.2, 0.2, W); B(0, 28.2, z0 - 1.6, 3, 0.3, 0.3, '#c9d0d7', 0, 0.5); for (const x of [-7, 7]) t.add(new T.SphereGeometry(0.9, 14, 10), W, x, 24.9, z0); for (const [x, y] of [[-2, 29.6], [2, 29.6], [0, 31.5]]) l.add(new T.SphereGeometry(0.16, 8, 6), '#ffe9b8', x, y, z0 - 1);
  for (const s of [-1, 1]) { t.add(cyl(1.15, 1.15, 5.2, 14).scale(0.9, 1, 1), '#ff7a1a', s * 11, 12.2, z0 + 1, PI / 2); for (const q of [-1, 1]) { t.add(new T.SphereGeometry(1.15, 14, 10).scale(0.9, 1, 0.8), '#ff7a1a', s * 11, 12.2, z0 + 1 + q * 2.6); B(s * 10.6, 13.6, z0 + 1 + q * 2, 0.22, 3.4, 0.22, W); B(s * 11, 15.2, z0 + 1 + q * 2, 1.2, 0.2, 0.2, W); } B(s * 11.95, 12.3, z0 + 1, 0.08, 0.5, 3, '#142130'); }
  // Vordeck: Ankerwinde, Poller, Mast, Anker am Bug, Stützen zwischen den Containern
  for (const s of [-1, 1]) { t.add(cyl(0.8, 0.8, 1.6, 14), '#3c4654', s * 2.4, 7.4, -58, 0, 0, PI / 2); for (const q of [-0.85, 0.85]) t.add(cyl(1.1, 1.1, 0.12, 16), '#59636f', s * 2.4 + q, 7.4, -58, 0, 0, PI / 2); for (const z of [-50, -64, 48]) for (const q of [-0.5, 0.5]) t.add(cyl(0.28, 0.32, 1, 10), '#22272f', s * 9 * (z < -60 ? 0.5 : 1), 6.9, z + q); B(s * 7.6, 3.6, -61, 0.35, 2.4, 0.35, '#5a636d', 0, 0, 0); B(s * 7.75, 2.5, -61, 0.4, 0.4, 1.9, '#5a636d'); } B(0, 11.5, -64, 0.4, 10, 0.4, W); B(0, 13.5, -64, 2.6, 0.2, 0.2, W); l.add(new T.SphereGeometry(0.2, 8, 6), '#ffe9b8', 0, 16.7, -64);
  if (!low) for (let z = -50.5; z < 50; z += 13) for (const x of [-10.6, 10.6]) { B(x, 9.4, z, 0.4, 6, 0.4, '#59636f'); B(0, 6.65, z, 21, 0.2, 0.9, '#59636f'); }
  // Festmacherleinen, Fender und Gangway zur Kaimauer (Schiff liegt mit der linken Seite am Kai)
  for (const [z, d] of [[-60, -8], [-52, 9], [46, -9], [66, 7]]) { const a = [-10.5 * (z < -55 ? 0.62 : 1), 6.6, z], b = [-24, 0.4, z + d]; let v = a; for (let k = 1; k <= 8; k++) { const u = k / 8, p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - Math.sin(u * PI) * 0.8, a[2] + (b[2] - a[2]) * u]; strebe(t, v, p, 0.12, '#d9c9a0'); v = p; } }
  for (let z = -40; z < 50; z += 11) { t.add(ring(0.7, 0.28, 16), '#1a1b1f', -12.3, 1.2, z, 0, PI / 2); }
  const M = fotoStoff(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.12 }), 'stadt', null, { m: 3.6, k: 0.9, r: 0.8 }), a = t.mesh(M, true); fotoFarben(a.geometry, { [N]: 'beton', '#8f2a20': 'putzalt', [W]: 'beton', '#c8432e': 'beton', '#59636f': 'fabrikblech' }); G.add(a);   /* Rumpf: verwitterter Anstrich, unten fleckiger Rostschutz */ G.add(l.mesh(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new T.Color(1.5, 1.4, 1.2) })));
  // Schiffsname an Bug und Seite
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d'); x.font = 'italic 900 104px system-ui'; x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('APEX OCEAN', 512, 68); const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8; const nm = new T.MeshStandardMaterial({ map: tx, transparent: true, roughness: 0.6, depthWrite: false });
  for (const s of [-1, 1]) { const q = new T.Mesh(new T.PlaneGeometry(30, 3.75), nm); q.position.set(s * 12.06, 3.9, -24); q.rotation.y = s * PI / 2; G.add(q); }
  return G;
}
