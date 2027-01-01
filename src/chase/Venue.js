import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildFigure, person } from './Figure.js?v=20270101230446';
import { innenStoff } from './Raeume.js?v=20270101230446';
import { fotoAn } from '../utils/foto.js?v=20270101230446';

// Einrichtung und Leute für Bank und Casino (der Juwelier hat nachts zu und steht in Coup.js).
// Alle Koordinaten sind Raum-Koordinaten: Tür bei z = 0, nach innen negativ.
const T = THREE, face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const canvas = (w, h, f, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...rep); } return t; };

// ------------------------------------------------------------ Leute im Raum
export class People {
  constructor(coup) { this.c = coup; this.list = []; this.frame = 0; this.low = coup.p.game.settings.data.graphics.quality === 'low'; }
  add(x, z, yaw, pose, kind = 'guest', o = {}) {
    const n = this.list.length; if (this.low && kind === 'guest' && n % 2) { this.list.push(null); return null; }
    const seated = pose === 'play' || pose === 'slot', f = buildFigure(person(n + 3 + this.c.level * 5, kind, seated || o.suit));
    f.root.position.set(x, o.y || 0.02, z); f.root.rotation.y = yaw; this.c.room.add(f.root); for (let k = 0; k < 14; k++) f.animate(0.05, 0, pose);
    const p = { f, x, z, yaw, pose, kind, home: [x, z, yaw], v: 0, state: 'da', walk: o.walk || null, wi: 0, wait: 0, seated, r: n }; this.list.push(p); return p;
  }
  alarm() { for (const p of this.list) if (p && p.state === 'da') { p.state = p.kind === 'clerk' || p.kind === 'croupier' || p.r % 3 === 0 ? 'duck' : 'flucht'; p.wait = 0.15 + (p.r % 7) * 0.14; p.f.gaze = 0; } }
  // x, z = Spieler; liefert true, wenn ihn jemand im Personalbereich bemerkt
  tick(dt, x, z, duck, speed, staff) {
    this.frame++; let seen = false; const C = this.c, cam = C.p.game.camera.position, ox = C.place.x, oz = C.place.z;
    for (const p of this.list) {
      if (!p || p.state === 'weg') continue;
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); let pose = p.pose, v = 0, yaw = p.yaw;
      if (p.state === 'flucht') {
        if ((p.wait -= dt) > 0) { pose = 'cower'; } else {
          const tx = Math.abs(p.x) < 1.6 ? 0 : 0, tz = 0.6; let a = Math.atan2(tx - p.x, tz - p.z); v = 4.4 + (p.r % 5) * 0.35; pose = 'panic';
          for (const w of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1]) { const qx = p.x + Math.sin(a + w) * 0.8 + ox, qz = p.z + Math.cos(a + w) * 0.8 + oz; if (!C.solids.some((b) => !b.off && qx > b.x0 - 0.3 && qx < b.x1 + 0.3 && qz > b.z0 - 0.3 && qz < b.z1 + 0.3)) { if (p.side && w && Math.sign(w) !== p.side && Math.abs(w) < 1.4) continue; if (w) p.side = Math.sign(w); else p.side = 0; a += w; break; } }
          p.yaw += wrap(a - p.yaw) * Math.min(1, dt * 8); p.v += (v - p.v) * Math.min(1, dt * 5); p.x += Math.sin(a) * p.v * dt; p.z += Math.cos(a) * p.v * dt; v = p.v; yaw = p.yaw; p.t = (p.t || 0) + dt;
          if (p.z > -0.9 || p.t > 14) { p.state = 'weg'; p.f.root.visible = false; continue; }
        }
      } else if (p.state === 'duck') pose = (p.wait -= dt) > 0 ? p.pose : 'cower';
      else {
        if (p.walk) {   // schlendert zwischen ein paar Punkten
          if (p.wait > 0) { p.wait -= dt; pose = p.wi % 2 ? 'drink' : null; } else { const [tx, tz] = p.walk[p.wi], e = Math.hypot(tx - p.x, tz - p.z); if (e < 0.3) { p.wi = (p.wi + 1) % p.walk.length; p.wait = 2.5 + (p.r % 4); } else { const a = Math.atan2(tx - p.x, tz - p.z); v = 1.15; p.yaw += wrap(a - p.yaw) * Math.min(1, dt * 5); p.x += Math.sin(a) * v * dt; p.z += Math.cos(a) * v * dt; yaw = p.yaw; pose = null; } }
        }
        // Blicke: wer nah ist, schaut kurz herüber
        const rel = wrap(Math.atan2(dx, dz) - p.yaw), notice = d < 4.2 && Math.abs(rel) < 1.4 && (speed > 5.2 || d < 2.2); p.f.gaze = notice ? rel : p.pose === 'drink' ? Math.sin(C.time * 0.3 + p.r) * 0.6 : 0;
        if (p.kind !== 'guest' && staff && !duck && d < 3.4 && speed > 0.6) { seen = true; p.f.gaze = rel; }
      }
      if (d < 0.62 && d > 0.01 && !p.seated && p.state === 'da') { const w = C.p.crew.walker.physics.position, k = (0.62 - d) / d; w.x += dx * k; w.z += dz * k; }
      p.f.root.position.x = p.x; p.f.root.position.z = p.z; p.f.root.rotation.y = yaw;
      const far = Math.hypot(p.x + ox - cam.x, p.z + oz - cam.z); p.acc = (p.acc || 0) + dt; if (far < 15 || (this.frame + p.r) % (far < 28 ? 2 : 4) === 0) { p.f.animate(p.acc, v, pose); p.acc = 0; }
    }
    return seen;
  }
  // knapper Zustand für den zweiten Spieler: nur "Alarm" zählt, der Rest läuft bei beiden gleich
}

const stoolGeo = () => mergeGeometries([new T.CylinderGeometry(0.21, 0.19, 0.09, 18).translate(0, 0.47, 0), new T.CylinderGeometry(0.03, 0.03, 0.44, 8).translate(0, 0.22, 0), new T.CylinderGeometry(0.2, 0.22, 0.03, 18).translate(0, 0.015, 0)]);
const inst = (G, geo, mat, list, cols) => { if (!list.length) return null; const m = new T.InstancedMesh(geo, mat, list.length), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), C = new T.Color(); list.forEach(([x, y, z, ry = 0, s = 1], i) => { m.setMatrixAt(i, M.compose(new T.Vector3(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), new T.Vector3(s, s, s))); if (cols) m.setColorAt(i, C.set(cols[i % cols.length])); }); m.computeBoundingSphere(); G.add(m); return m; };

// ------------------------------------------------------------ Bank: Schalterhalle, Büro des Filialleiters, dahinter Laserflur + Tresor
export function buildBank(C, { box, mat, gold, dark, W, zA }) {
  const G = C.room, P = C.people = new People(C), L = () => C.solids[C.solids.length - 1], wood = innenStoff(mat('#4a2f1d', { roughness: 0.35 }), 'nussbaum'), marble = innenStoff(mat('#ece7dc', { roughness: 0.18 }), 'marmorader', { g: 0.5 }), wandM = () => innenStoff(mat(C.c.wall), C.wandF), glass = new T.MeshPhysicalMaterial({ color: '#d6ecf4', transparent: true, opacity: 0.16, roughness: 0.03, depthWrite: false });
  // Boden: helle Marmorplatten mit Messingfugen
  C.floor.material.map = canvas(512, 512, (x) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#d9d2c3' : '#e9e4d8'; x.fillRect(i * 256, j * 256, 256, 256); for (let k = 0; k < 9; k++) { x.strokeStyle = `rgba(120,108,92,${0.05 + Math.random() * 0.13})`; x.lineWidth = 0.6 + Math.random() * 2; let a = i * 256 + Math.random() * 230, b = j * 256; x.beginPath(); x.moveTo(a, b); while (b < j * 256 + 256) { a = Math.max(i * 256, Math.min(i * 256 + 256, a + (Math.random() - 0.45) * 40)); b += 20; x.lineTo(a, b); } x.stroke(); } x.strokeStyle = 'rgba(170,132,60,.6)'; x.lineWidth = 3; x.strokeRect(i * 256, j * 256, 256, 256); } }, [C.place.w / 5, C.place.d / 5]); C.floor.material.roughness = 0.14; innenStoff(C.floor.material, 'schach', { m: 5 / 2.4, k: 0.42, g: 0.5, ver: [C.place.w / 2 + 0.02, 0, 0.355 - C.place.d / 2] });   // Fugen der Foto-Platten liegen genau auf den Messingfugen
  const c0 = -5.5, c1 = 14, cz = -9.8, X = W - 6.2;   // Schalter von … bis …, X = Wand des Büros
  box(c0, c1, cz - 0.75, cz, 1.08, wood); L().h = 1.08; box(c0 - 0.1, c1 + 0.1, cz - 0.85, cz + 0.1, 0.07, marble, { y: 1.08, deco: true }); box(c0, c1, cz + 0.005, cz + 0.02, 0.05, gold, { y: 0.92, deco: true }); box(c0, c1, cz + 0.005, cz + 0.03, 0.14, dark, { deco: true });
  const N = 4, step = (c1 - c0) / N, bars = [], scr = canvas(256, 160, (x) => { x.fillStyle = '#0c2338'; x.fillRect(0, 0, 256, 160); x.fillStyle = '#7fd8ff'; x.font = '700 20px system-ui'; x.fillText('APEX BANK', 14, 30); for (let k = 0; k < 6; k++) { x.fillStyle = k % 2 ? '#1f4c6e' : '#2b678f'; x.fillRect(14, 46 + k * 17, 120 + (k * 47) % 90, 10); } }), scrM = new T.MeshBasicMaterial({ map: scr });
  for (let k = 0; k < N; k++) {
    const a = c0 + (k + 0.5) * step; for (const s of [-1, 1]) box(a + s * step / 2 - 0.04, a + s * step / 2 + 0.04, cz - 0.42, cz - 0.34, 1.15, gold, { y: 1.15, deco: true });
    const g = box(a - step / 2 + 0.05, a + step / 2 - 0.05, cz - 0.4, cz - 0.36, 0.8, glass, { y: 1.42, deco: true }); g.renderOrder = 5;
    const m = new T.Mesh(new T.PlaneGeometry(0.52, 0.33), scrM); m.position.set(a + 0.62, 1.36, cz - 0.6); m.rotation.y = Math.PI + 0.35; G.add(m); box(a + 0.36, a + 0.88, cz - 0.6, cz - 0.56, 0.36, dark, { y: 1.18, deco: true });
    const no = new T.Mesh(new T.PlaneGeometry(0.62, 0.3), new T.MeshBasicMaterial({ map: canvas(128, 64, (x) => { x.fillStyle = '#10141c'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#ffcf5a'; x.font = '900 38px system-ui'; x.textAlign = 'center'; x.fillText(String(k + 1), 64, 46); }) })); no.position.set(a, 2.45, cz - 0.3); G.add(no);
    P.add(a, cz - 1.25, 0, 'type', 'clerk'); if (k !== 2) P.add(a - 0.15, cz + 0.95, Math.PI + 0.1 * (k - 1), k ? 'drink' : null, 'guest', { suit: k === 1 });
  }
  void bars; box(c0, c1, cz - 0.42, cz - 0.34, 0.09, gold, { y: 2.26, deco: true });
  // Warteschlange mit Absperrbändern
  const posts = []; for (const [a, b] of [[1, -3.6], [4, -3.6], [7, -3.6], [1, -5.6], [4, -5.6], [7, -5.6]]) posts.push([a, 0, b]);
  inst(G, mergeGeometries([new T.CylinderGeometry(0.03, 0.03, 0.95, 10).translate(0, 0.48, 0), new T.CylinderGeometry(0.17, 0.19, 0.04, 20).translate(0, 0.02, 0), new T.SphereGeometry(0.05, 12, 8).translate(0, 0.97, 0)]), gold, posts);
  const rope = innenStoff(mat('#8d1229', { roughness: 0.9 }), 'samt'); for (const b of [-3.6, -5.6]) for (const a of [1, 4]) { const q = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(a, 0.9, b), new T.Vector3(a + 1.5, 0.68, b), new T.Vector3(a + 3, 0.9, b)]), 14, 0.025, 7), rope); G.add(q); }
  for (const b of [-3.6, -5.6]) C.solids.push({ x0: 0.92 + C.place.x, x1: 7.08 + C.place.x, z0: b - 0.08 + C.place.z, z1: b + 0.08 + C.place.z, low: true, seil: true });   // Absperrseile: fest, aber man sieht durch
  for (let k = 0; k < 4; k++) P.add(6.4 - k * 1.45, -4.6 + (k % 2) * 0.15, Math.PI / 2, k === 1 ? 'talk' : null, 'guest');
  // Sitzecke + Pflanzen + Schreibpult
  const sofa = innenStoff(mat('#24405a', { roughness: 0.85 }), 'leder'), leaf = mat('#3f7a43', { roughness: 0.8 }), pot = innenStoff(mat('#c9bfae', { roughness: 0.5 }), 'beton');
  box(-19.6, -16.2, -3.2, -2.2, 0.42, sofa); L().h = 0.85; box(-19.6, -16.2, -2.4, -2.1, 0.85, sofa, { deco: true }); box(-18.7, -17.1, -5.2, -4.4, 0.4, wood); L().h = 0.45; P.add(-18.6, -2.75, Math.PI, 'play', 'guest', { y: -0.03 });
  const leaves = []; for (const [a, b] of [[-20.3, -7.6], [20.2, -1.3], [-3.4, -0.9], [3.4, -0.9]]) { const q = new T.Mesh(new T.CylinderGeometry(0.34, 0.26, 0.55, 18), pot); q.position.set(a, 0.28, b); G.add(q); C.solids.push({ x0: a - 0.35 + C.place.x, x1: a + 0.35 + C.place.x, z0: b - 0.35 + C.place.z, z1: b + 0.35 + C.place.z, low: true, h: 1.4 }); for (let k = 0; k < 9; k++) leaves.push([a, 0.5, b, k * 0.7, 0.8 + (k % 3) * 0.2]); }
  inst(G, new T.SphereGeometry(0.5, 7, 5).scale(0.13, 1, 0.05).translate(0, 0.45, 0).rotateX(0.42), leaf, leaves);
  // Säulen
  for (const a of [-9.6, 0, 9.6]) for (const s of [-1.6]) { const q = new T.Mesh(new T.CylinderGeometry(0.42, 0.48, C.HI, 24), marble); q.position.set(a + (a ? 0 : -9.6 * 0), C.HI / 2, s - 5.2); if (!a) { q.geometry.dispose(); continue; } G.add(q); for (const y of [0.14, C.HI - 0.18]) { const r = new T.Mesh(new T.CylinderGeometry(0.62, 0.62, 0.28, 24), gold); r.position.set(a, y, s - 5.2); G.add(r); } C.solids.push({ x0: a - 0.45 + C.place.x, x1: a + 0.45 + C.place.x, z0: s - 5.65 + C.place.z, z1: s - 4.75 + C.place.z }); }
  // Büro mit Glaswand: Tür zur Personalseite, Karte auf dem Schreibtisch
  // Beratung hinter Glas: zwei Schreibtische mit Beratern und Kunden
  box(X, X + 0.12, -9.8, 0, 0.9, wood); L().low = false; { const g = box(X, X + 0.08, -9.8, 0, 2.3, glass, { y: 0.9, deco: true }); g.renderOrder = 5; } box(X, X + 0.12, -9.8, 0, C.HI - 3.2, wandM(), { y: 3.2, deco: true }); for (const z of [-9.7, -4.9, -0.4]) box(X - 0.02, X + 0.14, z - 0.05, z + 0.05, 3.2, gold, { deco: true });
  box(X + 0.1, W, -4.95, -4.87, 1.5, wood); for (const z of [-2.7, -7.4]) { box(X + 2, X + 4.4, z - 0.45, z + 0.45, 0.76, wood); box(X + 1.9, X + 4.5, z - 0.5, z + 0.5, 0.05, marble, { y: 0.76, deco: true }); box(X + 3.7, X + 4.2, z - 0.1, z - 0.06, 0.36, dark, { y: 0.88, deco: true }); for (const s of [-1, 1]) { box(X + 2.8, X + 3.4, z + s * 1.15 - 0.27, z + s * 1.15 + 0.27, 0.46, dark, { deco: true }); box(X + 2.8, X + 3.4, z + s * 1.42 - 0.04, z + s * 1.42 + 0.04, 0.98, dark, { deco: true }); } P.add(X + 3.1, z - 1.1, 0, 'play', 'clerk', { y: -0.02 }); P.add(X + 3.1, z + 1.1, Math.PI, 'play', 'guest', { y: -0.02 }); }
  // Kurstafel über den Schaltern, Geldautomaten an der Eingangswand, Teppich, Sicherheitsschleuse
  { const b = new T.Mesh(new T.PlaneGeometry(9.6, 0.86), new T.MeshBasicMaterial({ map: canvas(1024, 92, (x) => { x.fillStyle = '#07131f'; x.fillRect(0, 0, 1024, 92); x.font = '800 30px system-ui'; [['GOLD', '2.418', 1], ['SILBER', '31,20', 0], ['APEX', '128,40', 1], ['TURBO', '64,75', 1], ['HAFEN', '19,08', 0]].forEach(([a, c, u], k) => { x.fillStyle = '#d6e8f5'; x.fillText(a, 22 + k * 202, 38); x.fillStyle = u ? '#4dff9a' : '#ff6a5a'; x.fillText((u ? '▲ ' : '▼ ') + c, 22 + k * 202, 76); }); }) })); b.position.set((c0 + c1) / 2, 3.02, cz - 0.28); G.add(b); box((c0 + c1) / 2 - 4.9, (c0 + c1) / 2 + 4.9, cz - 0.4, cz - 0.3, 0.98, dark, { y: 2.53, deco: true }); }
  for (const a of [-7.8, -6.3, -4.8]) { box(a - 0.5, a + 0.5, -0.95, -0.32, 2.1, innenStoff(mat('#23324a', { roughness: 0.4 }), 'stahl')); const m = new T.Mesh(new T.PlaneGeometry(0.62, 0.42), scrM); m.position.set(a, 1.5, -0.96); m.rotation.y = Math.PI; G.add(m); box(a - 0.36, a + 0.36, -1.12, -0.95, 0.06, gold, { y: 1.02, deco: true }); } P.add(-7.8, -1.75, 0, 'type', 'guest'); P.add(-4.8, -1.8, 0, 'type', 'guest');
  box(-1.7, 1.7, -3.3, -0.4, 0.03, innenStoff(mat('#1d3558', { roughness: 0.98 }), 'teppich'), { deco: true }); for (const s of [-1, 1]) { box(s * 1.05 - 0.09, s * 1.05 + 0.09, -2.5, -1.95, 2.25, dark); box(s * 0.95 - 0.02, s * 0.95 + 0.02, -2.4, -2.05, 1.7, new T.MeshBasicMaterial({ color: new T.Color(0.3, 1.8, 0.8), toneMapped: false }), { y: 0.3, deco: true }); } box(-1.14, 1.14, -2.5, -1.95, 0.16, dark, { y: 2.25, deco: true });
  box(X, X + 0.1, zA + 0.2, -13.6, 0.9, wood); { const g = box(X, X + 0.08, zA + 0.2, -13.6, 2.1, glass, { y: 0.9, deco: true }); g.renderOrder = 5; } box(X, W, -9.9, -9.8, C.HI, wandM()); box(X, X + 0.1, -11.4, -9.8, C.HI, wandM()); box(X, X + 0.1, -13.6, -11.4, C.HI - 2.5, wandM(), { y: 2.5, deco: true });
  box(X + 2.2, X + 4.6, -14.6, -13.5, 0.78, wood); L().h = 0.8; box(X + 2.9, X + 3.5, -14.3, -14.26, 0.38, dark, { y: 0.86, deco: true }); const sg = new T.Mesh(new T.PlaneGeometry(1.9, 0.4), new T.MeshBasicMaterial({ transparent: true, map: canvas(256, 54, (x) => { x.fillStyle = '#d8b25a'; x.font = '800 30px system-ui'; x.textAlign = 'center'; x.fillText('FILIALLEITER', 128, 38); }) })); sg.position.set(X - 0.02, 2.9, -12.5); sg.rotation.y = -Math.PI / 2; G.add(sg);
  C.cardAt = [X + 3.9, -14.0]; C.cardY = 1.1;
  // Personalbereich: hinter dem Schalter + Büro
  C.staff = (x, z) => z < cz - 0.2; C.hint = 'Misch dich unter die Leute und renn nicht. Die Karte liegt im Büro hinter den Schaltern: dort ducken!';
  C.spots = [[W - 0.3, -10.1, X - 7, -14], [-W + 0.3, zA + 0.6, -6, -12], [X - 0.3, zA + 0.5, 4, -12], [c0 + 9, zA + 0.5, c0 + 2, -11.5], [-W + 0.3, -9, C.gx, zA]]; if (C.spots[0]) C.spots[0] = [X - 0.3, -10.3, 6, -14.5];
  C.paths = [[[-9, -2.4], [-9.4, -8.6], [-12.6, -14.2], [-16.5, -9.5], [-14, -4.2]], [[10.5, -2.9], [-3.5, -2.9], [-4, -7.4], [10.8, -7.4]]];
}

// ------------------------------------------------------------ Casino: Kartentische, Roulette, Automaten, Bar, Kasse -> Lagerraum
export function buildCasino(C, { box, mat, gold, dark, W, zA }) {
  const G = C.room, P = C.people = new People(C), S = C.solids, L = () => S[S.length - 1], X0 = C.place.x, Z0 = C.place.z, wood = innenStoff(mat('#3a1f14', { roughness: 0.28 }), 'rosenholz'), felt = innenStoff(mat('#14603a', { roughness: 0.96 }), 'wolle'), leather = innenStoff(mat('#5a1020', { roughness: 0.5 }), 'leder'), neon = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b), toneMapped: false });
  C.floor.material.map = canvas(512, 512, (x) => { x.fillStyle = '#5c0f24'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const a = i * 128 + 64 * (j % 2), b = j * 128 + 64; x.strokeStyle = 'rgba(230,180,80,.55)'; x.lineWidth = 5; x.beginPath(); x.ellipse(a, b, 44, 44, 0, 0, 7); x.stroke(); x.fillStyle = 'rgba(30,70,120,.55)'; for (let k = 0; k < 6; k++) { x.beginPath(); x.ellipse(a + Math.cos(k * 1.047) * 25, b + Math.sin(k * 1.047) * 25, 15, 7, k * 1.047, 0, 7); x.fill(); } x.fillStyle = '#e2b550'; x.beginPath(); x.arc(a, b, 8, 0, 7); x.fill(); } for (let k = 0; k < 9000; k++) { x.fillStyle = k % 2 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.04)'; x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); } }, [C.place.w / 6, C.place.d / 6]); C.floor.material.roughness = 0.95; C.floor.material.metalness = 0; innenStoff(C.floor.material, 'teppich', { k: 0.75, r: 1.2 });
  const stools = [], cards = [], chips = [], cc = ['#d7263d', '#2a57c9', '#22985a', '#15171c', '#e9e4da'];
  const chipPile = (x, y, z, n) => { for (let k = 0; k < n; k++) for (let h = 0; h < 2 + (k * 5) % 5; h++) chips.push([x + (k % 3) * 0.055, y + h * 0.0105, z + Math.floor(k / 3) * 0.055]); };
  // Karten-Tische: halbrund, Croupier an der geraden Seite, Gäste im Bogen. a = Blickrichtung des Croupiers
  const half = (x, z, a, n) => {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = a; const rim = new T.Mesh(new T.CylinderGeometry(1.62, 1.5, 0.13, 40, 1, false, -Math.PI / 2, Math.PI), wood), top = new T.Mesh(new T.CylinderGeometry(1.46, 1.46, 0.02, 40, 1, false, -Math.PI / 2, Math.PI), felt), leg = new T.Mesh(new T.CylinderGeometry(0.28, 0.5, 0.72, 20), wood); rim.position.y = 0.78; top.position.y = 0.852; leg.position.set(0, 0.36, 0.5); const arc = new T.Mesh(new T.TorusGeometry(0.95, 0.008, 5, 40, Math.PI).rotateX(Math.PI / 2), gold); arc.position.y = 0.864; g.add(rim, top, leg, arc); G.add(g);
    const s = Math.sin(a), c = Math.cos(a), at = (r, f) => [x + r * c + f * s, z - r * s + f * c]; { const q = at(0, 0.7); S.push({ x0: q[0] - 1.35 + X0, x1: q[0] + 1.35 + X0, z0: q[1] - 1.15 + Z0, z1: q[1] + 1.15 + Z0, low: true, h: 0.95 }); }
    { const q = at(0, -0.42); P.add(q[0], q[1], a, 'deal', 'croupier'); }
    for (let k = 0; k < n; k++) { const b = (k + 0.5) / n * Math.PI, r = -Math.cos(b) * 2.02, f = Math.sin(b) * 2.02, q = at(r, f), m = at(r * 0.56, f * 0.56); stools.push([q[0], 0, q[1]]); if (k !== 1 || n < 4) P.add(q[0], q[1], face(q[0], q[1], x, z), 'play', 'guest'); cards.push([m[0], 0.867, m[1], a + b], [m[0] + 0.05, 0.869, m[1] + 0.03, a + b + 0.2]); const h = at(r * 0.63 - 0.14, f * 0.63); chipPile(h[0], 0.868, h[1], 4 + k); }
    const d = at(-0.1, 0.32); for (let k = 0; k < 3; k++) cards.push([d[0] + k * 0.08 * c, 0.867, d[1] - k * 0.08 * s, a]);
  };
  half(-7, -4.2, 0, 4); half(-13.6, -4.4, 0.2, 4); half(-7.4, -10.4, 0, 5);
  // Roulette
  const rx = 4.2, rz = -6.6, rt = canvas(512, 256, (x) => { x.fillStyle = '#14603a'; x.fillRect(0, 0, 512, 256); x.strokeStyle = '#f3ead0'; x.lineWidth = 3; x.font = '800 24px system-ui'; x.textAlign = 'center'; const red = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]; for (let k = 0; k < 36; k++) { const a = 40 + Math.floor(k / 3) * 36, b = 150 - (k % 3) * 44; x.fillStyle = red.includes(k + 1) ? '#b3182e' : '#15161a'; x.fillRect(a, b, 36, 44); x.strokeRect(a, b, 36, 44); x.fillStyle = '#fff'; x.fillText(k + 1, a + 18, b + 31); } for (let k = 0; k < 3; k++) { x.strokeRect(40 + k * 144, 198, 144, 34); x.fillStyle = '#f3ead0'; x.fillText(['1–12', '13–24', '25–36'][k], 112 + k * 144, 224); } });
  box(rx - 2.4, rx + 2.4, rz - 0.85, rz + 0.85, 0.78, wood); L().h = 0.95; box(rx - 2.5, rx + 2.5, rz - 0.95, rz + 0.95, 0.09, leather, { y: 0.78, deco: true }); const rp = new T.Mesh(new T.PlaneGeometry(3.3, 1.5).rotateX(-Math.PI / 2), innenStoff(new T.MeshStandardMaterial({ map: rt, roughness: 0.95 }), 'wolle', { k: 0.6 })); rp.position.set(rx + 0.7, 0.875, rz); G.add(rp);
  const wt = canvas(256, 256, (x) => { x.translate(128, 128); for (let k = 0; k < 37; k++) { x.fillStyle = !k ? '#1a8a4a' : k % 2 ? '#b3182e' : '#15161a'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 122, k / 37 * 6.2832, (k + 1) / 37 * 6.2832); x.fill(); } x.fillStyle = '#6b3f1f'; x.beginPath(); x.arc(0, 0, 74, 0, 7); x.fill(); x.strokeStyle = '#e2b550'; x.lineWidth = 6; x.stroke(); });
  const wh = C.wheelR = new T.Group(), bowl = new T.Mesh(new T.CylinderGeometry(0.72, 0.66, 0.12, 40), wood), disc = new T.Mesh(new T.CircleGeometry(0.62, 40).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: wt, roughness: 0.3 })), hub = new T.Mesh(new T.ConeGeometry(0.09, 0.2, 16), gold), bl = C.ballR = new T.Mesh(new T.SphereGeometry(0.022, 10, 8), mat('#ffffff', { roughness: 0.1 })); bowl.position.y = 0.92; disc.position.y = 0.985; hub.position.y = 1.07; wh.add(disc, hub); const wg = new T.Group(); wg.position.set(rx - 1.6, 0, rz); wg.add(bowl, wh, bl); G.add(wg);
  P.add(rx - 0.3, rz - 1.35, 0, 'deal', 'croupier'); for (const [a, b, p] of [[-1.2, 1.45, 'clap'], [0.1, 1.5, null], [1.2, 1.4, 'clap'], [2.2, 1.45, 'drink'], [2.95, 0.1, 'talk']]) P.add(rx + a, rz + b, face(a, b, 0, 0), p, 'guest'); for (let k = 0; k < 8; k++) chipPile(rx - 0.3 + (k * 0.53) % 2.6, 0.88, rz - 0.5 + (k * 0.37) % 1, 2 + k % 3);
  // Automaten: Reihe links an der Wand + Insel in der Mitte
  const face1 = [0, 1, 2].map((n) => canvas(128, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, ['#ff4d8d', '#3bc8ff', '#ffb02e'][n]); g.addColorStop(1, ['#4a0c5c', '#0c2a6e', '#7a1520'][n]); x.fillStyle = g; x.fillRect(0, 0, 128, 256); x.fillStyle = '#fff'; x.font = '900 23px system-ui'; x.textAlign = 'center'; x.fillText(['LUCKY 7', 'TURBO', 'JACKPOT'][n], 64, 36); x.fillStyle = '#fdfaf0'; x.fillRect(12, 74, 104, 66); x.font = '900 44px system-ui'; for (let k = 0; k < 3; k++) { x.fillStyle = ['#d7263d', '#2a57c9', '#e09a1a'][(n + k) % 3]; x.fillText(['7', '♦', '★'][(n + k) % 3], 30 + k * 34, 123); } x.fillStyle = 'rgba(255,255,255,.85)'; for (let k = 0; k < 12; k++) { x.beginPath(); x.arc(10 + k * 10, 58, 3, 0, 7); x.fill(); } })), fm = face1.map((m) => new T.MeshBasicMaterial({ map: m, color: new T.Color(1.35, 1.35, 1.35) }));
  C.slotM = fm; const slot = (x, z, a, k) => { const s = Math.sin(a), c = Math.cos(a), g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = a; const b = new T.Mesh(new T.BoxGeometry(0.82, 1.85, 0.62), dark), f = new T.Mesh(new T.PlaneGeometry(0.7, 1.15), fm[k % 3]), d = new T.Mesh(new T.BoxGeometry(0.8, 0.08, 0.3), gold), top = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.16, 14), neon(3, k % 2 ? 0.6 : 2, 0.4)); b.position.y = 0.925; f.position.set(0, 1.22, 0.315); d.position.set(0, 0.72, 0.4); top.position.y = 1.94; g.add(b, f, d, top); G.add(g); S.push({ x0: x - (Math.abs(c) * 0.42 + Math.abs(s) * 0.34) + X0, x1: x + (Math.abs(c) * 0.42 + Math.abs(s) * 0.34) + X0, z0: z - (Math.abs(s) * 0.42 + Math.abs(c) * 0.34) + Z0, z1: z + (Math.abs(s) * 0.42 + Math.abs(c) * 0.34) + Z0 }); const q = [x + s * 1.02, z + c * 1.02]; stools.push([q[0], 0.05, q[1]]); if (k % 3 !== 1) P.add(q[0], q[1], a + Math.PI, 'slot', 'guest'); };
  for (let k = 0; k < 7; k++) slot(-W + 0.45, -2.6 - k * 1.75, Math.PI / 2, k); for (let k = 0; k < 4; k++) { slot(12.4 + k * 1.05, -3.4, 0, k + 1); slot(12.4 + k * 1.05, -4.1, Math.PI, k + 2); }
  // Bar rechts
  const bx = W - 4.6; box(bx, bx + 0.75, -13.2, -3, 1.08, wood); L().h = 1.1; box(bx - 0.12, bx + 0.87, -13.3, -2.9, 0.07, innenStoff(mat('#16171c', { roughness: 0.08, metalness: 0.3 }), 'granit', { g: 0.4 }), { y: 1.08, deco: true }); box(bx - 0.02, bx - 0.005, -13.2, -3, 0.06, neon(2.6, 0.4, 1.6), { y: 0.2, deco: true });
  const bot = [], bg = new T.CylinderGeometry(0.035, 0.045, 0.24, 10).translate(0, 0.12, 0); for (let r = 0; r < 3; r++) { box(W - 0.55, W - 0.05, -13, -3.2, 0.05, wood, { y: 1.15 + r * 0.55, deco: true }); box(W - 0.08, W - 0.05, -13, -3.2, 0.04, neon(0.5, 1.3, 2.6), { y: 1.12 + r * 0.55, deco: true }); for (let k = 0; k < 26; k++) bot.push([W - 0.3, 1.2 + r * 0.55, -12.8 + k * 0.37]); } inst(G, bg, new T.MeshPhysicalMaterial({ roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 }), bot, ['#1f6b3a', '#a8541a', '#c9d9e6', '#6a1428', '#d8a83a']);
  P.add(W - 1.9, -6.2, -Math.PI / 2, 'drink', 'croupier'); P.add(W - 1.9, -10.6, -Math.PI / 2, 'type', 'croupier'); for (let k = 0; k < 5; k++) P.add(bx - 0.62, -4.2 - k * 1.9, k % 2 ? Math.PI / 2 : 0.6, k % 2 ? 'drink' : 'talk', 'guest');
  // Kasse mit Gitter, dahinter liegt die Karte
  const kx = 5.2, kz = -14.1; box(kx - 3, kx + 3, kz - 0.7, kz, 1.05, wood); L().h = 1.1; box(kx - 3.1, kx + 3.1, kz - 0.8, kz + 0.1, 0.06, gold, { y: 1.05, deco: true }); const gb = []; for (let k = 0; k <= 24; k++) gb.push([kx - 3 + k * 0.25, 1.1, kz - 0.35]); inst(G, new T.CylinderGeometry(0.014, 0.014, 1.25, 6).translate(0, 0.625, 0), gold, gb); box(kx - 3.05, kx + 3.05, kz - 0.42, kz - 0.28, 0.42, wood, { y: 2.35, deco: true });
  const ks = new T.Mesh(new T.PlaneGeometry(2.6, 0.4), new T.MeshBasicMaterial({ transparent: true, toneMapped: false, map: canvas(512, 80, (x) => { x.fillStyle = '#ffd76a'; x.font = '900 58px system-ui'; x.textAlign = 'center'; x.fillText('★ KASSE ★', 256, 60); }) })); ks.position.set(kx, 2.56, kz - 0.27); G.add(ks); P.add(kx - 1.4, kz - 1.15, 0, 'type', 'clerk'); P.add(kx - 1.3, kz + 0.95, Math.PI, null, 'guest'); P.add(kx + 0.3, kz + 1.1, Math.PI, 'drink', 'guest');
  box(kx + 3, kx + 3.1, zA + 0.2, kz, 2.3, wood); box(kx + 1.1, kx + 2.6, zA + 0.25, zA + 0.85, 0.85, dark); L().h = 0.9; C.cardAt = [kx + 1.8, zA + 0.6]; C.cardY = 1.15;
  // Neon-Schriftzug und Kronleuchter-Ringe
  const nm = new T.Mesh(new T.PlaneGeometry(9, 1.3), new T.MeshBasicMaterial({ transparent: true, toneMapped: false, color: new T.Color(1.9, 1.9, 1.9), map: canvas(1024, 148, (x) => { x.font = 'italic 900 112px Georgia, serif'; x.textAlign = 'center'; x.shadowColor = '#ff2e88'; x.shadowBlur = 26; x.fillStyle = '#ffd1e4'; x.fillText('Apex Casino', 512, 108); x.fillText('Apex Casino', 512, 108); }) })); nm.position.set(-6, 3.85, zA + 0.24); G.add(nm);
  const bulbs = []; for (const [a, b] of [[-7, -7], [4.2, -6.6], [15, -8]]) { const r = new T.Mesh(new T.TorusGeometry(1.7, 0.05, 8, 44).rotateX(Math.PI / 2), gold); r.position.set(a, C.HI - 0.9, b); G.add(r); for (let k = 0; k < 20; k++) bulbs.push([a + Math.cos(k * 0.314) * 1.7, C.HI - 0.82, b + Math.sin(k * 0.314) * 1.7]); } inst(G, new T.SphereGeometry(0.055, 8, 6), neon(4, 3, 1.7), bulbs);
  inst(G, stoolGeo(), leather, stools); inst(G, new T.BoxGeometry(0.063, 0.003, 0.088), mat('#ffffff', { roughness: 0.4 }), cards); inst(G, new T.CylinderGeometry(0.021, 0.021, 0.01, 12), mat('#ffffff', { roughness: 0.45 }), chips, cc);
  P.add(1, -2.4, 0, null, 'guest', { walk: [[1, -2.4], [9.4, -3], [9.6, -9.6], [0.4, -10.8]] }); P.add(18, -9, 0, null, 'guest', { walk: [[18.6, -9.4], [11, -10.4], [10.6, -6.2]] }); P.add(-2, -8, 0, null, 'croupier', { walk: [[-2.4, -7.4], [-2.4, -1.8], [-10.4, -7.4]] });
  C.staff = (x, z) => x > kx - 3.2 && x < kx + 3.2 && z < kz - 0.3; C.hint = 'Misch dich unter die Gäste und renn nicht. Die Karte liegt hinter der Kasse: dort ducken!';
  C.spots = [[kx + 2.9, zA + 0.5, kx - 1.5, kz + 2], [-W + 0.4, zA + 0.6, C.gx + 3, zA + 3.5], [kx - 3.4, zA + 0.5, kx - 9, zA + 3], [W - 0.4, zA + 0.6, 12, -13], [W * 0.5, zA + 0.5, 9, -13]];
  C.paths = [[[-3.2, -12.8], [-14, -13], [-14.6, -15.6], [0.4, -12.6], [0.2, -9.8]], [[10.2, -11.6], [20, -12.6], [20.4, -6], [9.8, -5.4]]];
}

// ------------------------------------------------------------ Tresorraum / Lagerraum hinten
export function buildStore(C, { box, mat, gold, dark, W, D, zA, zB }) {
  const hx = -C.place.w / 2 + 5, mz = (zA + zB) / 2;   // Notausgang hinten, Hintertür links im Gang: dort bleibt die Wand frei
  const G = C.room, casino = C.c.id === 'casino', M = [], H = [], fo = fotoAn('innen');
  if (fo) {   // Flur und hinterer Raum: Betonwände (hauchdünn vor der Saalwand), im Flur Riffelblech
    const bt = innenStoff(mat('#9b9d9a', { roughness: 0.85 }), 'betonschicht'), gx = C.gx; box(W - 0.006, W, -D, zA - 0.2, C.HI, bt, { deco: true }); for (const [a, b, y] of [[-D, mz - 0.65, 0], [mz + 0.65, zA - 0.2, 0], [mz - 0.65, mz + 0.65, 2.37]]) box(-W, -W + 0.006, a, b, C.HI - y, bt, { y, deco: true });
    for (const [a, b, y] of [[-W, hx - 0.7, 0], [hx + 0.7, W, 0], [hx - 0.7, hx + 0.7, 2.37]]) box(a, b, -D, -D + 0.006, C.HI - y, bt, { y, deco: true }); box(-W, gx - 1.5, zA - 0.206, zA - 0.2, C.HI, bt, { deco: true }); box(gx + 1.5, W, zA - 0.206, zA - 0.2, C.HI, bt, { deco: true }); box(gx - 1.5, gx + 1.5, zA - 0.206, zA - 0.2, C.HI - 3.6, bt, { y: 3.6, deco: true });
    const r = new T.Mesh(new T.PlaneGeometry(W * 2, zA - zB).rotateX(-Math.PI / 2), innenStoff(mat('#6a7078', { roughness: 0.5, metalness: 0.35 }), 'riffel')); r.position.set(0, 0.026, (zA + zB) / 2); r.receiveShadow = true; G.add(r);
  }
  // Flur und hinterer Raum: glatter Betonboden statt Teppich/Marmor
  if (C.open || fo) { const zF = fo ? zB : zA, t = canvas(256, 256, (x) => { x.fillStyle = '#6d7178'; x.fillRect(0, 0, 256, 256); for (let k = 0; k < 2600; k++) { x.fillStyle = `rgba(${k % 2 ? '255,255,255' : '0,0,0'},${Math.random() * 0.07})`; x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 4, 1 + Math.random() * 3); } x.strokeStyle = 'rgba(30,32,36,.5)'; x.strokeRect(0, 0, 256, 256); }, [W / 2, (D + zF) / 4]), f = new T.Mesh(new T.PlaneGeometry(W * 2, D + zF).rotateX(-Math.PI / 2), innenStoff(new T.MeshStandardMaterial({ map: t, roughness: 0.42, metalness: 0.1 }), 'betonboden')); f.position.set(0, 0.026, (zF - D) / 2); G.add(f); }
  // Wände im Saal: Holzverkleidung, Goldleiste, Wandlampen und Bilder
  if (C.open) {
    const pan = innenStoff(mat(casino ? '#3b1018' : '#5a3c26', { roughness: 0.45 }), 'paneel'), lamp = new T.MeshBasicMaterial({ color: new T.Color(3.2, 2.4, 1.3), toneMapped: false }), lamps = [], frames = [], hh = casino ? 1.5 : 1.15, side = casino ? [1] : [-1];
    const strip = (x0, x1, z0, z1) => { box(x0, x1, z0, z1, hh, pan, { deco: true }); box(x0 - 0.015, x1 + 0.015, z0 - 0.015, z1 + 0.015, 0.07, gold, { y: hh, deco: true }); };
    for (const s of [-1, 1]) { strip(s > 0 ? W - 0.05 : -W, s > 0 ? W : -W + 0.05, zA + 0.2, 0); strip(s > 0 ? 2 : -W, s > 0 ? W : -2, -0.35, -0.3); }
    strip(C.gx + 1.6, casino ? 1.9 : W, zA + 0.2, zA + 0.25); if (casino) strip(8.4, W, zA + 0.2, zA + 0.25);
    for (const s of side) for (let k = 0; k < 4; k++) lamps.push([s * (W - 0.14), 2.7, -2.4 - k * 4.2]); for (let k = 0; k < 6; k++) { const x = C.gx + 5 + k * (W - C.gx - 9) / 5; if (casino && x > 1 && x < 9.4 || !casino && x > -7.6) continue;   // Bank: dort steht die Holzwand aus Halle.js
      lamps.push([x, 2.7, zA + 0.32]); frames.push(x); }
    inst(G, new T.CylinderGeometry(0.09, 0.15, 0.32, 14, 1, true), lamp, lamps); inst(G, new T.CylinderGeometry(0.03, 0.05, 0.22, 10).translate(0, -0.24, 0), gold, lamps);
    const art = [0, 1, 2].map((n) => new T.MeshStandardMaterial({ roughness: 0.6, map: canvas(192, 128, (x) => { const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, ['#f0a35a', '#3a6ea5', '#e9d9b0'][n]); g.addColorStop(1, ['#6b2148', '#0f2740', '#9c5a2e'][n]); x.fillStyle = g; x.fillRect(0, 0, 192, 128); for (let k = 0; k < 9; k++) { x.fillStyle = `hsla(${n * 90 + k * 22},60%,${30 + k * 5}%,.75)`; x.beginPath(); x.moveTo(k * 24 - 20, 128); x.lineTo(k * 24 + 12, 40 + (k * 37) % 60); x.lineTo(k * 24 + 50, 128); x.fill(); } }) }));
    frames.forEach((x, k) => { if (k === frames.length - 1 || casino && k < 2) return; const a = x + 1.35; if (casino && a > 0.6 && a < 9.6) return; box(a - 0.82, a + 0.82, zA + 0.2, zA + 0.26, 1.16, gold, { y: 2.0, deco: true }); const m = new T.Mesh(new T.PlaneGeometry(1.5, 1.02), art[k % 3]); m.position.set(a, 2.58, zA + 0.275); G.add(m); });
  }
  if (casino) {   // Lagerraum: Regale mit Kisten, Chip-Koffer, Getränke
    const wood = innenStoff(mat('#9a6a3a', { roughness: 0.9 }), 'laminat'), rack = innenStoff(mat('#4c535d', { roughness: 0.5, metalness: 0.5 }), 'stahl');
    for (const s of [-1]) for (let k = 0; k < 3; k++) { const x = s * (W - 1.2), z = zB - 2.2 - k * 3.1; if (z < -D + 1.6) break; box(x - 0.55, x + 0.55, z - 1.3, z + 1.3, 2.3, rack); G.children[G.children.length - 1].visible = false; for (const y of [0.1, 0.85, 1.6, 2.3]) box(x - 0.55, x + 0.55, z - 1.3, z + 1.3, 0.05, rack, { y, deco: true }); for (const a of [-0.52, 0.52]) for (const b of [-1.27, 1.27]) box(x + a - 0.03, x + a + 0.03, z + b - 0.03, z + b + 0.03, 2.35, rack, { deco: true }); for (let q = 0; q < 9; q++) M.push([x, [0.36, 1.11, 1.86][Math.floor(q / 3)], z - 0.8 + (q % 3) * 0.8, (q * 1.7) % 0.3]); }
    for (const [a, b] of [[-6, zB - 3], [-5.1, zB - 3.2], [-5.5, zB - 2.2], [3.5, zB - 2.6]]) M.push([a, 0.27, b, a * 0.3], [a + 0.1, 0.78, b, a * 0.7]); C.solids.push({ x0: -6.5 + C.place.x, x1: -4.6 + C.place.x, z0: zB - 3.6 + C.place.z, z1: zB - 1.8 + C.place.z, low: true, h: 1.05 }, { x0: 3.15 + C.place.x, x1: 3.95 + C.place.x, z0: zB - 2.95 + C.place.z, z1: zB - 2.25 + C.place.z, low: true, h: 1.05 });
    inst(G, new T.BoxGeometry(0.62, 0.5, 0.56), wood, M, ['#b0804a', '#8f6236', '#c29560', '#7c6a58']);
  } else {        // Wand aus Schließfächern
    const t = canvas(256, 256, (x) => { x.fillStyle = '#7f8791'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) { const g = x.createLinearGradient(0, j * 32, 0, j * 32 + 32); g.addColorStop(0, '#c3c9d1'); g.addColorStop(1, '#8d949e'); x.fillStyle = g; x.fillRect(i * 64 + 2, j * 32 + 2, 60, 28); x.fillStyle = '#d8b25a'; x.beginPath(); x.arc(i * 64 + 48, j * 32 + 16, 4, 0, 7); x.fill(); x.fillStyle = '#3a3f47'; x.fillRect(i * 64 + 8, j * 32 + 11, 18, 8); } }, [1, 1]);
    for (const s of [-1, 1]) { const len = D + zB - 0.6, q = t.clone(); q.wrapS = q.wrapT = T.RepeatWrapping; q.repeat.set(len / 1.6, 2); const m = new T.Mesh(new T.PlaneGeometry(len, 3), innenStoff(new T.MeshStandardMaterial({ map: q, roughness: 0.3, metalness: 0.7 }), 'stahl', { k: 0.7 })); m.position.set(s * (W - 0.06), 1.7, (zB - D) / 2); m.rotation.y = -s * Math.PI / 2; G.add(m); }
    if (C.c.id === 'bank') for (const a of [-9, -4.5]) { box(a - 1, a + 1, zB - 4.2, zB - 3, 0.8, dark); C.solids[C.solids.length - 1].h = 0.8; for (let k = 0; k < 24; k++) H.push([a - 0.75 + (k % 6) * 0.3, 0.84 + Math.floor(k / 12) * 0.08, zB - 3.85 + Math.floor((k % 12) / 6) * 0.3]); } inst(G, new T.BoxGeometry(0.24, 0.07, 0.11), gold, H);
  }
  // Rückwand und Decke: volle Regale bzw. Schließfächer, Schilder, Lichtbänder, Laufstreifen (alles flach an der Wand)
  {
    const back = -D + 0.06, w = W - 0.6, sign = (txt, bg, fg, x, y, sw, sh) => { const q = new T.Mesh(new T.PlaneGeometry(sw, sh), new T.MeshStandardMaterial({ roughness: 0.6, map: canvas(512, Math.round(512 * sh / sw), (c) => { const h = c.canvas.height; c.fillStyle = bg; c.fillRect(0, 0, 512, h); c.strokeStyle = fg; c.lineWidth = 8; c.strokeRect(10, 10, 492, h - 20); c.fillStyle = fg; c.font = `900 ${Math.round(h * 0.42)}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 256, h / 2 + 4, 470); }) })); q.position.set(x + (C.vx || 0), y, back + 0.05); G.add(q); };
    const strip = new T.MeshBasicMaterial({ color: new T.Color(2.3, 2.4, 2.6), toneMapped: false }), mid = (zB - D) / 2;
    for (const x of [-W * 0.5, 0, W * 0.5]) box(x - 0.09, x + 0.09, mid - 2.6, mid + 2.6, 0.04, strip, { y: 3.32, deco: true });
    const line = mat('#e9b41c', { roughness: 0.8 }); for (const s of [-1, 1]) box(-w, w, mid + s * 1.5 - 0.05, mid + s * 1.5 + 0.05, 0.01, line, { y: 0.03, deco: true });
    if (casino) {
      const rack = innenStoff(mat('#4c535d', { roughness: 0.5, metalness: 0.5 }), 'stahl'), cases = [], cc = [], bottles = [], bc = [];
      const weg = (x, r) => Math.abs(x - hx) < 0.9 + r; for (const y of [0.5, 1.15, 1.8, 2.45]) for (const [a, b] of [[-w, hx - 0.92], [hx + 0.92, w]]) if (b > a) box(a, b, -D + 0.02, -D + 0.42, 0.04, rack, { y, deco: true });
      for (let x = -w; x <= w; x += 2.2) if (!weg(x, 0.03)) box(x - 0.03, x + 0.03, -D + 0.02, -D + 0.42, 2.7, rack, { deco: true });
      let n = 0; for (const y of [0.54, 1.19, 1.84]) for (let x = -w + 0.45; x < w - 0.3; x += 0.62, n++) { if (weg(x, 0.27)) continue; const k = (n * 7) % 11; if (k < 6) { cases.push([x, y + 0.18, -D + 0.22, 0, 1]); cc.push(['#c0263c', '#1f7a4d', '#24559c', '#d8a43a', '#6b3fa0', '#b0804a'][k]); } else if (k < 10) for (const d of [-0.16, 0, 0.16]) { bottles.push([x + d, y + 0.17, -D + 0.22]); bc.push(['#2f6b3a', '#8a4a1c', '#c9d6dc', '#7a1f2c'][k - 6]); } }
      inst(G, new T.BoxGeometry(0.5, 0.34, 0.32), innenStoff(mat('#ffffff', { roughness: 0.55 }), 'lederbraun'), cases, cc); inst(G, new T.BoxGeometry(0.12, 0.05, 0.015), gold, cases.map(([x, y]) => [x, y + 0.05, -D + 0.39]));
      inst(G, new T.CylinderGeometry(0.022, 0.05, 0.34, 10), mat('#ffffff', { roughness: 0.15 }), bottles, bc);
      sign('LAGER · NUR PERSONAL', '#7a1f2c', '#f4d58a', 0, 2.82, 3.4, 0.42);
    } else {
      const m = innenStoff(new T.MeshStandardMaterial({ roughness: 0.3, metalness: 0.7, map: canvas(256, 256, (x) => { x.fillStyle = '#7f8791'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) { const g = x.createLinearGradient(0, j * 32, 0, j * 32 + 32); g.addColorStop(0, (i * 3 + j) % 7 ? '#c3c9d1' : '#e2c06a'); g.addColorStop(1, (i * 3 + j) % 7 ? '#8d949e' : '#a9842f'); x.fillStyle = g; x.fillRect(i * 64 + 2, j * 32 + 2, 60, 28); x.fillStyle = '#2a2e35'; x.fillRect(i * 64 + 8, j * 32 + 8, 18, 8); x.fillStyle = '#d8b25a'; x.beginPath(); x.arc(i * 64 + 48, j * 32 + 16, 4, 0, 7); x.fill(); } }, [w * 2 / 1.6, 2]) }), 'stahl', { k: 0.7 });
      for (const [a, b, y0] of [[-w, hx - 0.88, 0.2], [hx + 0.88, w, 0.2], [hx - 0.88, hx + 0.88, 2.56]]) if (b > a) { const g = new T.PlaneGeometry(b - a, 3.2 - y0), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, (a + U.getX(i) * (b - a) + w) / (2 * w), (y0 + U.getY(i) * (3.2 - y0) - 0.2) / 3); const q = new T.Mesh(g, m); q.position.set((a + b) / 2, (y0 + 3.2) / 2, back); G.add(q); } sign('TRESORRAUM', '#14233d', '#f0cf7a', 0, 2.95, 3, 0.42);
    }
  }
  // Flur: Spinde, Rohre, Warnstreifen
  const hz = canvas(128, 32, (x) => { x.fillStyle = '#e9b41c'; x.fillRect(0, 0, 128, 32); x.fillStyle = '#16171b'; for (let k = -1; k < 5; k++) { x.beginPath(); x.moveTo(k * 32, 32); x.lineTo(k * 32 + 16, 32); x.lineTo(k * 32 + 32, 0); x.lineTo(k * 32 + 16, 0); x.fill(); } }, [W * 0.9, 1]), st = new T.Mesh(new T.PlaneGeometry(W * 1.9, 0.18), new T.MeshStandardMaterial({ map: hz, roughness: 0.7 })); st.position.set(0, 0.9, zB + 0.27); G.add(st);
  const lk = []; for (let k = 0; k < 7; k++) lk.push([-W + 0.35, 1, zB + 0.6 + k * 0.62]); inst(G, new T.BoxGeometry(0.5, 2, 0.58), innenStoff(mat('#3f5a72', { roughness: 0.45, metalness: 0.4 }), 'stahl'), lk.filter((q) => q[2] < zA - 0.5 && Math.abs(q[2] - mz) > 1.15 && C.solids.push({ x0: q[0] - 0.25 + C.place.x, x1: q[0] + 0.25 + C.place.x, z0: q[2] - 0.29 + C.place.z, z1: q[2] + 0.29 + C.place.z })));
}
