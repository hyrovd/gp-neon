import { freeOld } from '../utils/free.js?v=20261229094501';
import * as THREE from 'three';
import { vorwaermen, WEIT } from '../utils/vorwaermen.js?v=20261229094501';
import { lade } from '../ui/Lade.js?v=20261229094501';
import { buildStreetCar } from '../chase/StreetCar.js?v=20261229094501';
import { buildHelicopter } from '../chase/Figure.js?v=20261229094501';
import { buildingMaterial } from '../chase/City.js?v=20261229094501';
import { createCarModel } from '../car/CarModel.js?v=20261229094501';
import { isXmas, makeXmas } from './Xmas.js?v=20261229094501';
import { fotoLaden, fotoStoff } from '../utils/foto.js?v=20261229094501';

// Startseite: zwei laufende Filmszenen nebeneinander, getrennt durch eine schräge Kante.
// Links F1 im Sonnenuntergang, rechts die Flucht vor der Polizei bei Nacht.
// Beide Bilder teilen sich einen Canvas: eine Schnitt-Ebene durch die Kamera schneidet genau an der Kante ab.
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), M4 = new THREE.Matrix4(), COL = new THREE.Color();
export const SKEW = 0.045;   // Schräge der Kante (Anteil der Breite, oben + / unten -)

function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...o.repeat); }
  return t;
}
const glowTex = () => canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
const shadowTex = () => canvasTex(64, 128, (x) => { x.filter = 'blur(9px)'; x.fillStyle = '#000'; x.fillRect(14, 16, 36, 96); });
const lit = (r, g, b, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false, fog: false, ...o });
const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

// Himmel: Kugel mit Farbverlauf (Farben von unten nach oben)
function sky(stops, sun) {
  const g = new THREE.SphereGeometry(480, 48, 32), p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 480; let k = 0; while (k < stops.length - 2 && y > stops[k + 1][0]) k++;
    const [a, ca] = stops[k], [b, cb] = stops[k + 1]; COL.set(ca).lerp(new THREE.Color(cb), Math.max(0, Math.min(1, (y - a) / (b - a))));
    if (sun) { const d = V.set(p.getX(i), p.getY(i), p.getZ(i)).normalize().dot(sun); COL.lerp(new THREE.Color('#ffd9a0'), Math.max(0, d) ** 14 * 0.6); }
    c.set([COL.r, COL.g, COL.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -10; m.frustumCulled = false;
  return m;
}
function inst(geo, mat, list, colors) {
  const m = new THREE.InstancedMesh(geo, mat, list.length); m.frustumCulled = false;
  list.forEach((q, i) => { m.setMatrixAt(i, q.isMatrix4 ? q : new THREE.Matrix4().compose(new THREE.Vector3(q[0], q[1], q[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, q[6] || 0, 0)), new THREE.Vector3(q[3] ?? 1, q[4] ?? 1, q[5] ?? 1))); if (colors) m.setColorAt(i, COL.set(colors[i % colors.length])); });
  return m;
}

const DUNKEL = new THREE.Scene(); DUNKEL.background = new THREE.Color('#0b1020');   // ruhiger Hintergrund, bis die Startseite fertig ist
export class HomeStage {
  constructor(show, gtColors) {
    this.show = show; this.gtColors = gtColors; this.r = show.renderer; this.t = 0; this.split = 0.5; this.to = 0.5; this.hover = null; this.mode = 'home';
    this.glow = glowTex(); this.shadow = shadowTex(); this.low = show.quality === 'low'; this.fine = show.quality === 'high' || show.quality === 'ultra';
    fotoLaden('innen', show.quality);   // wartet nicht, die Fotos erscheinen später von selbst
    const pm = new THREE.PMREMGenerator(this.r); this.rts = []; this.ac = new AbortController();
    this.left = this.#track(pm); this.right = this.#street(pm); pm.dispose();
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || this.mode !== 'home') return;
      const h = e.target.closest?.('.hm-half'); this.#over(h ? (h.classList.contains('f1') ? 'f1' : 'police') : null);
    }, { signal: this.ac.signal });
  }
  #spiegelung(pm, e, blur, far) { const t = pm.fromScene(e, blur, 0.1, far); this.rts.push(t); freeOld(e); return t.texture; }
  // Alles freigeben (nur wenn die Grafikstufe wechselt); keep = Auto in der Garage
  dispose(keep) {
    this.ac.abort(); clearTimeout(this.gtT);
    for (const S of [this.left, this.right]) { freeOld(S.scene, keep); S.scene.traverse((o) => { if (o.isLight || o.isInstancedMesh) o.dispose?.(); }); }
    for (const t of this.rts) t.dispose();
  }
  // Neue Farben für den Neon GT: Lack sofort umfärben. Neon und Felgen brauchen ein neues Auto-Modell, das kommt gleich danach
  setGt(col = {}) {
    const a = this.gtColors || {}; if (a.primary === col.primary && a.glow === col.glow && a.rim === col.rim) return;
    this.gtColors = col; this.drawn = ''; const g = this.right.gt, u = g.userData; u.m.root.traverse((o) => { if (o.name === 'paint') o.material.color.set(col.primary); });
    if (a.glow === col.glow && a.rim === col.rim) return;
    clearTimeout(this.gtT); this.gtT = setTimeout(() => {
      const old = new THREE.Group(); old.add(u.m.root); if (u.unten) old.add(u.unten);
      u.m = buildStreetCar('gt', this.gtColors); g.add(u.m.root); u.unten = this.#unten(g, u.m.root); this.drawn = ''; freeOld(old, this.right.scene);
    }, 30);
  }
  #unten(g, root) { if (this.low) return null; const c = root.clone(); c.scale.y = -1; g.add(c); return c; }   // Spiegelbild in der nassen Straße
  #over(h) {
    if (h === this.hover) return; this.hover = h; document.documentElement.dataset.hm = h || '';
    if (h) this.onHover?.(h);
  }
  setMode(m) { if (m !== this.mode) { this.mode = m; this.hover = null; document.documentElement.dataset.hm = ''; } }

  #sprite(color, size, o = 1) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color, opacity: o, toneMapped: false, fog: false, ...add })); s.scale.setScalar(size); return s; }
  #drop(w, l, o = 0.9) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.shadow, transparent: true, opacity: o, depthWrite: false, fog: false })); m.position.y = 0.012; m.renderOrder = 1; return m; }

  // ------------------------------------------------------------ links: Rennstrecke im Abendlicht
  #track(pm) {
    const sc = new THREE.Scene(), sun = new THREE.Vector3(-0.42, 0.2, 0.88).normalize(), L = { scene: sc, cam: new THREE.PerspectiveCamera(34, 1, 0.1, 900), speed: 62, d: 0, shot: 0, st: 0 };
    const stops = [[-1, '#3a2a30'], [-0.02, '#ff9a5a'], [0.05, '#ffb271'], [0.16, '#f07a7e'], [0.34, '#8a5aa8'], [0.62, '#3a3f86'], [1, '#1a2358']];
    const dome = sky(stops, sun); sc.add(dome);
    // Umgebung für Spiegelungen im Lack: Abendhimmel + heller Streifen + dunkle Straße
    { const e = new THREE.Scene(); e.add(sky(stops, sun)); const q = new THREE.Mesh(new THREE.CircleGeometry(60, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2a2628' })); q.position.y = -2; e.add(q);
      const s = new THREE.Mesh(new THREE.SphereGeometry(7, 16, 12), lit(16, 10, 5)); s.position.copy(sun).multiplyScalar(70); e.add(s); const bx = new THREE.Mesh(new THREE.PlaneGeometry(50, 5), lit(2.4, 2, 1.8, { side: THREE.DoubleSide })); bx.position.set(0, 26, -6); bx.rotation.x = Math.PI / 2; e.add(bx); sc.environment = this.#spiegelung(pm, e, 0.015, 900); }
    sc.fog = new THREE.Fog('#f59a78', 60, 420);
    sc.add(new THREE.HemisphereLight('#d9b8e4', '#6a4638', 1.5));
    const key = new THREE.DirectionalLight('#ffb478', 4.2); key.position.copy(sun).multiplyScalar(30).setY(9); key.castShadow = this.fine; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -7, right: 7, top: 9, bottom: -9, near: 5, far: 60 }); key.shadow.bias = -0.0006; sc.add(key, key.target);
    const s1 = this.#sprite('#ffd9a0', 120, 0.9), s2 = this.#sprite('#fff3d8', 34, 1); for (const s of [s1, s2]) { s.position.copy(sun).multiplyScalar(440); s.renderOrder = -5; sc.add(s); }
    // bewegte Welt: alles wiederholt sich alle 60 m
    const W = L.world = new THREE.Group(), T = 60, n = 8, rep = (f) => { const o = []; for (let k = -3; k < n - 3; k++) o.push(...f(k * T)); return o; }; sc.add(W);
    const asphalt = canvasTex(512, 512, (x) => { x.fillStyle = '#4a474c'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 26000; i++) { const v = 50 + Math.random() * 60 | 0; x.fillStyle = `rgba(${v},${v},${v + 4},.5)`; x.fillRect(Math.random() * 512, Math.random() * 512, 1.6, 1.6); } for (const cx of [150, 230, 290, 370]) { const g = x.createLinearGradient(cx - 34, 0, cx + 34, 0); g.addColorStop(0, 'rgba(12,11,14,0)'); g.addColorStop(0.5, 'rgba(12,11,14,.5)'); g.addColorStop(1, 'rgba(12,11,14,0)'); x.fillStyle = g; x.fillRect(cx - 34, 0, 68, 512); } }, { repeat: [1, T * n / 12] });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(14, T * n).rotateX(-Math.PI / 2), fotoStoff(new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.62, metalness: 0, envMapIntensity: 0.7 }), 'innen', 'betonboden', { m: 5, k: 0.75, r: 0.8, lokal: true, glanz: false })); road.position.z = T * (n / 2 - 3); road.receiveShadow = true; W.add(road);
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(400, T * n).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4d5a2c', roughness: 1 })); grass.position.set(0, -0.06, road.position.z); W.add(grass);
    const white = new THREE.MeshStandardMaterial({ color: '#fff4ea', roughness: 0.6 });
    W.add(inst(new THREE.BoxGeometry(0.16, 0.02, T), white, rep((z) => [[-6.6, 0.005, z + T / 2], [6.6, 0.005, z + T / 2]])));
    { const l = [], c = []; for (let z = 0; z < T * n; z += 1.5) for (const s of [-1, 1]) { l.push([s * 7.35, 0.02, z - 3 * T + 0.75]); c.push((z / 1.5) % 2 ? '#e8202c' : '#f7f2ee'); } W.add(inst(new THREE.BoxGeometry(1.25, 0.1, 1.5), new THREE.MeshStandardMaterial({ roughness: 0.45 }), l, c)); }
    // Bande mit Werbung + Zaunpfosten
    const ads = canvasTex(2048, 128, (x) => { const A = [['APEX RUSH', '#ff2e88', '#fff'], ['NEON GT', '#0b0e18', '#00e5ff'], ['FULL THROTTLE', '#ffc83d', '#111'], ['APEX CITY', '#1634cb', '#fff']]; A.forEach(([t, b, f], i) => { x.fillStyle = b; x.fillRect(i * 512, 0, 512, 128); x.fillStyle = f; x.font = 'italic 900 74px "Barlow Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.fillText(t, i * 512 + 256, 90); }); }, { repeat: [T * n / 30, 1] });
    for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(T * n, 1.05), new THREE.MeshStandardMaterial({ map: ads, roughness: 0.5, side: THREE.DoubleSide })); b.rotation.y = -s * Math.PI / 2; b.position.set(s * 10.4, 0.56, road.position.z); W.add(b); }
    W.add(inst(new THREE.CylinderGeometry(0.05, 0.05, 4.4, 6), new THREE.MeshStandardMaterial({ color: '#8d8890', roughness: 0.4, metalness: 0.7 }), rep((z) => Array.from({ length: 20 }, (_, i) => [(i % 2 ? -1 : 1) * 10.7, 2.2, z + (i >> 1) * 6]))));
    // Tribünen mit Dach und Zuschauern
    const steel = fotoStoff(new THREE.MeshStandardMaterial({ color: '#3d3a48', roughness: 0.7 }), 'innen', 'beton', { m: 4, r: 0.8, lokal: true }), roof = new THREE.MeshStandardMaterial({ color: '#efe6e2', roughness: 0.5, side: THREE.DoubleSide }), rows = 9;
    W.add(inst(new THREE.BoxGeometry(1.2, 1, 52), steel, rep((z) => [-1, 1].flatMap((s) => Array.from({ length: rows }, (_, r) => [s * (14 + r * 1.2), (r * 0.62 + 0.9) / 2, z + 30, 1, r * 0.62 + 0.9, 1])))));
    W.add(inst(new THREE.BoxGeometry(13.5, 0.18, 54), roof, rep((z) => [[-19.5, 10.6, z + 30], [19.5, 10.6, z + 30]])));
    W.add(inst(new THREE.BoxGeometry(0.3, 11, 0.3), steel, rep((z) => [-1, 1].flatMap((s) => [4, 21, 39, 56].map((k) => [s * 25.4, 5.5, z + k])))));
    W.add(inst(new THREE.BoxGeometry(0.12, 0.12, 50), lit(3, 2.4, 1.7), rep((z) => [[-13.4, 10.45, z + 30], [13.4, 10.45, z + 30]])));
    { const l = [], c = [], P = ['#e8202c', '#ff8a00', '#ffffff', '#1c3fd0', '#00b3a4', '#ffd23a', '#22242c', '#ff2e88'], step = this.low ? 2.4 : 0.78; for (const z of rep((q) => [q])) for (const s of [-1, 1]) for (let r = 0; r < rows; r++) for (let k = 4.5; k < 55; k += step) if (Math.random() < 0.9) { l.push([s * (14 + r * 1.2), r * 0.62 + 1.28, z + k + Math.random() * 0.3, 1, 0.85 + Math.random() * 0.4, 1]); c.push(P[Math.random() * P.length | 0]); }
      const body = new THREE.CapsuleGeometry(0.17, 0.34, 2, 6), people = L.people = inst(body, new THREE.MeshStandardMaterial({ roughness: 0.9 }), l); l.forEach((_, i) => people.setColorAt(i, COL.set(c[i]))); W.add(people);
      const heads = inst(new THREE.SphereGeometry(0.13, 6, 5), new THREE.MeshStandardMaterial({ color: '#c98f6c', roughness: 0.8 }), l.map((q) => [q[0], q[1] + 0.46 * q[4], q[2]])); W.add(heads); }
    // Start-Brücke mit Ampel
    const ban = canvasTex(1024, 128, (x) => { x.fillStyle = '#0a0e1a'; x.fillRect(0, 0, 1024, 128); for (let i = 0; i < 64; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) { x.fillStyle = '#fff'; x.fillRect(i * 16, j * 12, 16, 12); x.fillRect(i * 16, 104 + j * 12, 16, 12); } x.fillStyle = '#ff2e88'; x.font = 'italic 900 78px "Barlow Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center'; x.fillText('APEX RUSH GRAND PRIX', 512, 92); });
    for (const k of [-2, 1, 4]) { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(20.4, 1.9, 0.7), [steel, steel, steel, steel, new THREE.MeshBasicMaterial({ map: ban }), new THREE.MeshBasicMaterial({ map: ban })]); b.position.y = 7.4; g.add(b); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), steel); p.position.set(s * 10, 3.5, 0); g.add(p); } g.position.z = k * T + 58; (L.arches ||= []).push(g); W.add(g); }
    // Fahnen auf den Dächern, Flutlicht, Wolken im Abendrot und Heißluftballons
    W.add(inst(new THREE.CylinderGeometry(0.04, 0.05, 3.4, 6), steel, rep((z) => [-1, 1].flatMap((s) => [8, 19, 30, 41, 52].map((k) => [s * 13.6, 12.3, z + k])))));
    W.add(inst(new THREE.PlaneGeometry(2.1, 1.15, 6, 1).translate(1.1, 0, 0), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), rep((z) => [-1, 1].flatMap((s) => [8, 19, 30, 41, 52].map((k) => [s * 13.6, 13.35, z + k, 1, 1, 1, 0.5 + k * 0.04]))), ['#ff2e88', '#ffc83d', '#00c2e0', '#f7f2ee', '#e8202c']));
    W.add(inst(new THREE.CylinderGeometry(0.18, 0.32, 25, 8), steel, rep((z) => [[-29, 12.5, z + 2], [29, 12.5, z + 2]]))); W.add(inst(new THREE.BoxGeometry(5, 2.2, 0.4), steel, rep((z) => [[-28.6, 25.4, z + 2, 1, 1, 1, 0.5], [28.6, 25.4, z + 2, 1, 1, 1, -0.5]])));
    W.add(inst(new THREE.SphereGeometry(0.42, 10, 8), lit(4, 3.4, 2.6), rep((z) => [-1, 1].flatMap((s) => Array.from({ length: 8 }, (_, i) => [s * 28.6 + ((i % 4) - 1.5) * 1.1, 25 + (i >> 2) * 0.95, z + 2 + (i % 2 ? 0.35 : -0.35)])))));
    if (!this.low) for (let k = 0; k < 16; k++) { const a = 0.35 + k * 0.42, q = this.#sprite(k % 3 ? '#ffb28f' : '#ffd7c2', 1, 0.2 + (k % 4) * 0.05); q.material.blending = THREE.NormalBlending; q.position.set(Math.cos(a) * 400, 78 + (k * 41 % 70), Math.sin(a) * 400); q.scale.set(150 + (k * 37 % 90), 20 + (k * 13 % 16), 1); q.renderOrder = -6; sc.add(q); }
    L.ballons = [['#e8202c', '#fff4ea', -62, 52, 150], ['#ffc83d', '#1c3fd0', 74, 66, 190], ['#00b3a4', '#ff2e88', -96, 74, -170], ['#7a4bff', '#ffd23a', 70, 48, -140]].map(([c1, c2, x, y, z]) => {
      const g = new THREE.Group(), hu = new THREE.SphereGeometry(7, 24, 16), p = hu.attributes.position, cc = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const Y = p.getY(i), f = Y < 0 ? 1 + Y / 7 * 0.42 : 1; COL.set(i % 25 % 6 < 3 ? c1 : c2); cc.set([COL.r, COL.g, COL.b], i * 3); p.setXYZ(i, p.getX(i) * f, Y < 0 ? Y * 1.3 : Y, p.getZ(i) * f); } hu.setAttribute('color', new THREE.BufferAttribute(cc, 3)); hu.computeVertexNormals();
      const ko = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.5, 1.8), new THREE.MeshStandardMaterial({ color: '#7a5230', roughness: 0.9 })); ko.position.y = -12.6; g.add(new THREE.Mesh(hu, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, fog: false })), ko, inst(new THREE.CylinderGeometry(0.04, 0.04, 4, 4), steel, [[-0.8, -10.4, -0.8], [0.8, -10.4, -0.8], [-0.8, -10.4, 0.8], [0.8, -10.4, 0.8]])); g.position.set(x, y, z); g.userData.y = y; sc.add(g); return g; });
    // Hügel am Horizont
    { const l = []; for (let k = 0; k < 26; k++) { const a = k / 26 * Math.PI * 2, r = 330 + (k % 3) * 25; l.push([Math.cos(a) * r, -14, Math.sin(a) * r, 80 + (k * 37 % 50), 34 + (k * 53 % 34), 80]); } sc.add(inst(new THREE.SphereGeometry(1, 16, 8), new THREE.MeshBasicMaterial({ color: '#7a4a66' }), l)); }
    // Gegner hinter dir
    const cars = L.cars = [];
    for (const [liv, x, z] of [[{ primary: '#00a19b', secondary: '#111419', accent: '#d8dce2' }, -2.7, -9.2], [{ primary: '#ff8000', secondary: '#15171c', accent: '#47c7fc' }, 2.2, -16.5]]) { const m = createCarModel(liv, { number: x < 0 ? 4 : 81, text: '' }), g = new THREE.Group(); g.add(m.root, this.#drop(3, 6.6)); g.position.set(x, 0, z); g.userData = { x, z, m }; sc.add(g); cars.push(g); }
    L.own = new THREE.Group(); sc.add(L.own);
    // Funken am Unterboden
    const N = 110, pos = new Float32Array(N * 3), sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); L.sp = Array.from({ length: N }, () => ({ l: 0, x: 0, y: -5, z: 0, vx: 0, vy: 0, vz: 0 }));
    L.sparks = new THREE.Points(sg, new THREE.PointsMaterial({ map: this.glow, color: new THREE.Color(4, 1.9, 0.6), size: 0.13, toneMapped: false, fog: false, ...add })); L.sparks.frustumCulled = false; sc.add(L.sparks);
    if (isXmas()) { const x = L.xmas = makeXmas(); for (const o of [...x.group.children]) if (o !== x.tree && !o.isPoints) o.removeFromParent(); sc.add(x.group); x.tree.scale.setScalar(1.9); }
    // Kamera: [von, nach, Blick auf, Öffnung]
    L.shots = [
      [[3.1, 0.62, 6.6], [2.3, 0.5, 5.7], [0, 0.62, 0.2], 36], [[5.6, 0.95, 3.4], [5.7, 0.8, 0.4], [0, 0.55, 0], 36],
      [[-2.4, 1.5, -6.6], [-1.5, 1.15, -6.0], [0.1, 0.9, 3], 44], [[-3.6, 3.4, 7.4], [-2.4, 2.2, 7.6], [0, 0.4, -1.2], 36]];
    return L;
  }

  // ------------------------------------------------------------ rechts: nasse Straße in der Nacht
  #street(pm) {
    const sc = new THREE.Scene(), R = { scene: sc, cam: new THREE.PerspectiveCamera(38, 1, 0.1, 700), speed: 25, d: 0, shot: 0, st: 0 }, night = [[-1, '#05060c'], [0, '#3b1d52'], [0.12, '#241a4e'], [0.4, '#0d1230'], [1, '#050818']];
    sc.add(R.dome = sky(night)); sc.fog = new THREE.Fog('#24153f', 45, 330);
    { const e = new THREE.Scene(); e.add(sky(night)); for (const [x, y, z, w, h, c] of [[-14, 7, 0, 60, 4, [5, 0.7, 2.6]], [14, 9, 0, 60, 3, [0.4, 3.6, 5]], [-14, 3, 10, 30, 1.2, [4, 2.2, 0.8]], [14, 3.4, -12, 30, 1.4, [3, 0.5, 4]]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit(...c, { side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y = Math.PI / 2; e.add(m); } const t = new THREE.Mesh(new THREE.PlaneGeometry(5, 60), lit(1.6, 1.7, 2.2, { side: THREE.DoubleSide })); t.position.y = 13; t.rotation.x = Math.PI / 2; e.add(t); sc.environment = this.#spiegelung(pm, e, 0.02, 700); }
    sc.add(new THREE.HemisphereLight('#7f8cff', '#40183a', 1.1));
    const LEN = 620, w = 7.5, Z0 = -110;
    // nasser Asphalt: halb durchsichtig über gespiegelten Lichtern und Autos
    const road = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, LEN).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8a8d98', transparent: true, opacity: 0.84, roughness: 0.3, metalness: 0.1, envMapIntensity: 0.9,
      map: canvasTex(512, 512, (x) => { x.fillStyle = '#26282f'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 20000; i++) { const v = 26 + Math.random() * 40 | 0; x.fillStyle = `rgba(${v},${v},${v + 8},.6)`; x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); } }, { repeat: [2, LEN / 8] }),
      roughnessMap: canvasTex(256, 256, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256); x.filter = 'blur(12px)'; for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(20,20,20,.8)'; x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, 12 + Math.random() * 26, 22 + Math.random() * 34, 0, 0, 7); x.fill(); } }, { repeat: [1, LEN / 26] }) }));
    fotoStoff(road.material, 'innen', 'betonboden', { m: 4, k: 0.85, r: 0.3, natur: true, glanz: false });
    road.position.set(0, 0, Z0 + LEN / 2); road.renderOrder = 0; sc.add(road);
    const deep = new THREE.Mesh(new THREE.PlaneGeometry(400, LEN * 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#07070d' })); deep.position.set(0, -26, road.position.z); sc.add(deep);
    const slab = fotoStoff(new THREE.MeshStandardMaterial({ color: '#4a4c57', roughness: 0.5, envMapIntensity: 0.6 }), 'innen', 'fliesen', { m: 2.4, r: 0.8 }); for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.BoxGeometry(5, 26, LEN), slab); q.position.set(s * (w + 2.5), -12.84, road.position.z); sc.add(q); }
    { const l = []; for (let z = Z0; z < Z0 + LEN; z += 9) l.push([0, 0.01, z]); sc.add(inst(new THREE.PlaneGeometry(0.17, 3.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#b9bccb' }), l)); const e = inst(new THREE.PlaneGeometry(0.14, LEN).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#9a9caa' }), [[-w + 0.4, 0.01, road.position.z], [w - 0.4, 0.01, road.position.z]]); sc.add(e); }
    // Häuser links und rechts
    const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), H = [], hc = [];
    for (const s of [-1, 1]) for (let z = Z0; z < Z0 + LEN;) { const d = 16 + rnd() * 16, h = 16 + rnd() * rnd() * 74; H.push([s * (w + 5 + 11), h / 2, z + d / 2, 22, h, d - 0.6]); hc.push(['#8a7f86', '#6f7a90', '#9a8f80', '#7d6a72'][rnd() * 4 | 0]); z += d; }
    sc.add(inst(new THREE.BoxGeometry(1, 1, 1), buildingMaterial(true), H, null)); { const m = sc.children[sc.children.length - 1]; hc.forEach((c, i) => m.setColorAt(i, COL.set(c))); }
    // Neon-Schilder (und ihr Spiegelbild in der nassen Straße)
    const words = ['NEON', '夜の街', 'APEX', 'ラーメン', 'TURBO', '自動車', 'NITRO', 'ホテル'], cols = ['#ff2e88', '#00e5ff', '#ffc83d', '#a259ff', '#39ff9a', '#ff5a3a', '#00b7ff', '#ff6ad5'];
    const signs = new THREE.Group(); words.forEach((t, k) => { const tex = canvasTex(128, 512, (x) => { x.fillStyle = '#0a0812'; x.fillRect(0, 0, 128, 512); x.strokeStyle = cols[k]; x.lineWidth = 7; x.strokeRect(9, 9, 110, 494); x.shadowColor = cols[k]; x.shadowBlur = 22; x.fillStyle = '#fff'; const ch = [...t], q = Math.min(96, 440 / ch.length); x.font = `900 ${q}px "Barlow Condensed", "Hiragino Sans", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; ch.forEach((c, i) => { for (let j = 0; j < 2; j++) x.fillText(c, 64, 256 + (i - (ch.length - 1) / 2) * q * 1.02); }); }); const m = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.9, 1.9, 1.9), side: THREE.DoubleSide, toneMapped: false }), l = []; for (let z = Z0 + 14 + k * 11; z < Z0 + LEN; z += 88) l.push([(k % 2 ? 1 : -1) * (w + 3.4), 7.6 + (k % 3) * 1.6, z]); const q = inst(new THREE.PlaneGeometry(1.7, 6.2), m, l); q.material.side = THREE.DoubleSide; signs.add(q); });
    sc.add(signs);
    const tubes = new THREE.Group(); [['#ff2e88', 1, 5.1], ['#00e5ff', -1, 5.3]].forEach(([c, s, y], i) => { const l = []; for (let z = Z0 + i * 20; z < Z0 + LEN; z += 40) l.push([s * (w + 4.92), y, z + 9]); tubes.add(inst(new THREE.BoxGeometry(0.1, 0.12, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.6), toneMapped: false }), l)); }); sc.add(tubes);
    // Laternen
    const lz = []; for (let z = Z0; z < Z0 + LEN; z += 26) lz.push(z); const pole = new THREE.MeshStandardMaterial({ color: '#23252e', roughness: 0.5, metalness: 0.6 }), lamps = new THREE.Group();
    sc.add(inst(new THREE.CylinderGeometry(0.07, 0.1, 7.2, 8), pole, lz.flatMap((z) => [[-w - 0.7, 3.6, z], [w + 0.7, 3.6, z + 13]]))); lamps.add(inst(new THREE.BoxGeometry(1.5, 0.09, 0.3), lit(3.6, 2.5, 1.4), lz.flatMap((z) => [[-w + 0.2, 7.2, z], [w - 0.2, 7.2, z + 13]]))); sc.add(lamps);
    { const g = new THREE.BufferGeometry(), p = []; for (const z of lz) p.push(-w + 0.2, 7.1, z, w - 0.2, 7.1, z + 13); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const q = new THREE.Points(g, new THREE.PointsMaterial({ map: this.glow, color: '#ffb468', size: 5, opacity: 0.75, toneMapped: false, fog: false, ...add })); q.frustumCulled = false; sc.add(q); }
    // Spiegelbild: dieselben leuchtenden Dinge, nach unten geklappt
    if (!this.low) { const mir = new THREE.Group(); mir.scale.y = -1; for (const g of [signs, tubes, lamps]) mir.add(g.clone()); sc.add(mir); }
    // Autos: Neon GT vorne, Polizei dahinter
    const roll = R.roll = new THREE.Group(); sc.add(roll); R.cars = [];
    const put = (kind, colors, x, z) => {
      const m = buildStreetCar(kind, colors), g = new THREE.Group(); g.add(m.root, this.#drop(2.9, 5.8)); g.position.set(x, 0, z); g.userData = { x, z, m }; roll.add(g); R.cars.push(g);
      g.userData.unten = this.#unten(g, m.root);
      for (const s of [-1, 1]) { const h = this.#sprite(kind === 'gt' ? '#cfe6ff' : '#fff2d8', 1.5, 0.75); h.position.set(s * 0.68, 0.62, 2.35); g.add(h); }
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 13).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.glow, color: '#9fc4ff', opacity: 0.34, toneMapped: false, ...add })); beam.position.set(0, 0.03, 8); g.add(beam); return g;
    };
    R.gt = put('gt', this.gtColors || {}, 0, 0); R.gt.userData.m.flames.visible = true;
    R.cops = [['interceptor', -2.5, -9.5], ['police', 2.5, -14.5]].map(([k, x, z]) => {
      const g = put(k, {}, x, z), y = g.userData.m.roofY + 0.09, bar = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.08, 0.3), pole); bar.position.set(0, y - 0.03, -0.25); g.add(bar);
      const l = [-1, 1].map((s) => { const c = s < 0 ? [6, 0.25, 0.3] : [0.3, 0.8, 7], b = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.13, 0.26), lit(...c)); b.position.set(s * 0.34, y + 0.06, -0.25); const f = this.#sprite(s < 0 ? '#ff2a3a' : '#2a6aff', 6, 0.9); f.position.set(s * 0.34, y + 0.1, -0.2); const f2 = this.#sprite(s < 0 ? '#ff2a3a' : '#2a6aff', 5, 0.4); f2.position.set(s * 0.6, -0.9, 0); g.add(b, f, f2); return [b, f, f2]; }); g.userData.l = l; return g;
    });
    R.flash = [new THREE.PointLight('#ff2a3a', 0, 34, 1.4), new THREE.PointLight('#2a6aff', 0, 34, 1.4)]; R.flash.forEach((p, i) => { p.position.set(i ? 3 : -3, 2.2, -8); roll.add(p); });
    // Hubschrauber mit Suchscheinwerfer
    const h = R.heli = buildHelicopter({ body: '#0c1226', stripe: '#e9edf8', text: 'POLIZEI' }); h.group.position.set(3.5, 11, -20); h.group.rotation.set(0.12, -0.12, 0.05); roll.add(h.group);
    const cone = R.cone = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 2.6, 1, 48, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTex(4, 128, (x) => { const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#555'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 4, 128); }), color: '#a9c8ff', opacity: 0.3, side: THREE.FrontSide, toneMapped: false, fog: false, ...add })); roll.add(cone);
    R.spot = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.glow, color: '#cfe0ff', opacity: 0.7, toneMapped: false, ...add })); R.spot.position.y = 0.04; roll.add(R.spot);
    R.sl = new THREE.PointLight('#cfe0ff', 26, 12, 1.6); roll.add(R.sl);
    const kl = new THREE.DirectionalLight('#ff7ac0', 1.5), k2 = new THREE.DirectionalLight('#5fd8ff', 1.9); kl.position.set(-8, 6, 5); k2.position.set(8, 6, 3); sc.add(kl, k2);
    // Regen
    if (!this.low) { const N = 700, p = new Float32Array(N * 6); for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 22, y = Math.random() * 11, z = (Math.random() - 0.5) * 34; p.set([x, y, z, x, y + 0.34, z + 0.16], i * 6); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); R.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#a9bcf0', transparent: true, opacity: 0.3, fog: false })); R.rain.frustumCulled = false; roll.add(R.rain); const r2 = R.rain2 = R.rain.clone(); r2.position.y = 11; roll.add(r2); }
    R.shots = [
      [[-2.7, 0.75, 7.6], [-1.9, 0.62, 6.6], [0.1, 1.05, -2], 38], [[6.4, 1.3, 4.6], [6.6, 1.0, 1.6], [0, 0.75, -1.4], 38],
      [[-2.9, 2.3, 9.4], [-1.5, 3.1, 10.4], [0.5, 2.7, -7], 44], [[2.3, 1.25, -8.0], [1.2, 1.0, -7.2], [0, 1.1, 4], 44]];
    return R;
  }

  #own() {   // dein eigenes Auto (gleiches Modell wie in der Garage)
    const key = `${this.show.ownRev}|${this.show.quality}`; if (key === this.ownKey || !this.show.lastCar) return; this.ownKey = key;
    const g = this.left.own, old = [...g.children]; g.clear(); const m = this.show.copyCar(g); this.left.me = m; g.add(this.#drop(3, 6.6)); for (const o of old) freeOld(o, g, this.show.car?.root, this.left.scene);
  }

  // ------------------------------------------------------------ jedes Bild
  #cut(S, dt, slow) {   // Kamerafahrt, danach Schnitt auf die nächste Einstellung
    const L = 7.5; S.st += dt; if (S.st > L && !slow) { S.st = 0; S.shot = (S.shot + 1) % S.shots.length; if (S === this.right) S.d = 0; }
    const [a, b, look, fov] = S.shots[S.shot], u = Math.min(1, S.st / L), k = u * u * (3 - 2 * u), c = S.cam, z = S === this.right ? S.d : 0, sh = 0.008;
    c.position.set(a[0] + (b[0] - a[0]) * k + Math.sin(this.t * 31) * sh, a[1] + (b[1] - a[1]) * k + Math.sin(this.t * 37 + 1) * sh, a[2] + (b[2] - a[2]) * k + z);
    c.lookAt(look[0], look[1], look[2] + z); c.fov = fov * (this.portrait ? 1.1 : 1) * (1 - 0.1 * this.zoom(S));
  }
  zoom(S) { return Math.max(0, ((S === this.left ? this.split : 1 - this.split) - 0.5) * 2); }

  #animate(dt) {
    const L = this.left, R = this.right, t = this.t;
    if (this.split > 0.001) {
      L.d += L.speed * dt; L.world.position.z = -(L.d % 60); L.ballons.forEach((g, i) => { g.position.y = g.userData.y + Math.sin(this.t * 0.35 + i * 1.9) * 2.5; g.rotation.y += dt * 0.06; }); const spin = L.speed * dt / 0.36;
      L.arches.forEach((g, i) => { g.position.z = ((i * 160 - (L.d % 480) + 480) % 480) - 100 - L.world.position.z; });
      const wheels = (m, s) => { for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) if (m?.parts[n]) m.parts[n].rotation.x += s; };
      wheels(L.me, spin); L.own.position.set(Math.sin(t * 0.7) * 0.25, Math.sin(t * 43) * 0.004, Math.sin(t * 0.5) * 0.3); L.own.rotation.y = Math.cos(t * 0.7) * 0.012;
      for (const g of L.cars) { const u = g.userData; wheels(u.m, spin); g.position.set(u.x + Math.sin(t * 0.6 + u.z) * 0.6, Math.sin(t * 41 + u.z) * 0.004, u.z + Math.sin(t * 0.37 + u.x) * 1.6); }
      const p = L.sparks.geometry.attributes.position, on = Math.sin(t * 1.3) > 0.1; L.sp.forEach((s, i) => { s.l -= dt; if (s.l <= 0 && on && Math.random() < 0.3) { s.l = 0.25 + Math.random() * 0.45; s.x = L.own.position.x + (Math.random() - 0.5) * 0.7; s.y = 0.04; s.z = -1.6; s.vx = (Math.random() - 0.5) * 3; s.vy = 0.6 + Math.random() * 2.6; s.vz = -14 - Math.random() * 22; } if (s.l > 0) { s.vy -= 8 * dt; s.x += s.vx * dt; s.y = Math.max(0.02, s.y + s.vy * dt); s.z += s.vz * dt; } else s.y = -9; p.setXYZ(i, s.x, s.y, s.z); }); p.needsUpdate = true;
      if (L.xmas) { L.xmas.tree.position.set(-8.9, 0, 210 - (L.d % 300)); L.xmas.update(Math.min(dt, 0.05), t); }
      this.#cut(L, dt, false);
    }
    if (this.split < 0.999) {
      R.d += R.speed * dt; const spin = R.speed * dt / 0.34; R.dome.position.z = R.d; R.roll.position.z = R.d;
      const drift = Math.sin(t * 0.55); R.gt.position.set(drift * 1.1, 0, Math.sin(t * 0.8) * 0.4); R.gt.rotation.y = -Math.cos(t * 0.55) * 0.09; R.gt.userData.m.flames.visible = Math.sin(t * 0.9) > -0.2; R.gt.userData.m.flames.scale.z = 0.8 + Math.random() * 0.6;
      R.cars.forEach((g, i) => { const u = g.userData; for (const n in u.m.parts) if (n.startsWith('Wheel')) u.m.parts[n].rotation.x += spin; if (i) { g.position.set(u.x + Math.sin(t * 0.7 + i * 2) * 0.7, 0, u.z + Math.sin(t * 0.43 + i) * 2); g.rotation.y = Math.cos(t * 0.7 + i * 2) * 0.05; } });
      R.cops.forEach((g, i) => { const a = Math.floor(t * 9 + i * 1.7) % 4; g.userData.l.forEach((q, k) => q.forEach((o) => { o.visible = k ? a >= 2 : a < 2; })); });
      const f = Math.floor(t * 9) % 4 < 2; R.flash[0].intensity = f ? 160 : 0; R.flash[1].intensity = f ? 0 : 200;
      const h = R.heli.group; h.position.set(3.2 + Math.sin(t * 0.5) * 2, 10.5 + Math.sin(t * 0.9) * 0.5, -17 + Math.sin(t * 0.31) * 2); R.heli.turn(dt, 1); R.heli.blink.visible = (t % 1.1) < 0.14;
      V.set(R.gt.position.x + Math.sin(t * 1.1) * 1.3, 0.04, R.gt.position.z + Math.sin(t * 0.7) * 1.6); R.spot.position.copy(V); R.sl.position.copy(V).setY(2.6); R.cone.position.copy(h.position).add(V2.set(0, 0.6, 1.8)); R.cone.lookAt(V.x, V.y, V.z + R.d); R.cone.scale.set(1, 1, R.cone.position.distanceTo(V));
      if (R.rain) { R.rain.position.y = -((t * 13) % 11); R.rain2.position.y = R.rain.position.y + 11; }
      this.#cut(R, dt, false);
    }
  }

  // beide Hälften im Hintergrund vorbereiten; so lange bleibt das letzte Bild stehen, die Knöpfe gehen trotzdem
  async #warm() { for (const S of [this.left, this.right]) if (!await vorwaermen(this.r, S.scene, S.cam, { schnitt: true, malen: 900, weiter: () => this.show.imBild() })) { this.wartet = null; return; } this.bereit = true; this.drawn = ''; }

  // eine Hälfte zeichnen: Bildmitte in die Hälfte schieben und an der Kante abschneiden
  #half(S, left, first) {
    const r = this.r, W = innerWidth, H = innerHeight, c = S.cam, s = this.split, P = this.portrait, k = P ? 0.02 : SKEW, a = left ? 0 : s, b = left ? s : 1;
    const mid = (a + b) / 2, sx = P ? 0 : W * (0.5 - mid), sy = P ? H * (0.5 - mid) : 0, big = this.mode !== 'home', nudge = big ? (left ? -0.17 : -0.2) : P ? 0 : left ? -0.045 : 0.06;
    c.aspect = W / H; c.setViewOffset(W, H, sx + W * nudge, sy + H * (big ? 0 : 0.1), W, H); c.updateMatrixWorld();
    r.clippingPlanes = WEIT;
    if (s > 0.001 && s < 0.999) {
      const n = s * 2 - 1, p = (x, y) => new THREE.Vector3(x, y, 0.5).unproject(c).sub(c.position);
      const A = P ? p(-1, -n - k * 2) : p(n + k * 2, 1), B = P ? p(1, -n + k * 2) : p(n - k * 2, -1), I = P ? p(0, 1 - mid * 2) : p(mid * 2 - 1, 0), N = A.cross(B).normalize(); if (N.dot(I) < 0) N.negate();
      (this.plane ||= new THREE.Plane()).setFromNormalAndCoplanarPoint(N, c.position); r.clippingPlanes = [this.plane];
      const e = k + 0.002; if (P) { const y0 = Math.max(0, 1 - b - (left ? e : 0)), y1 = Math.min(1, 1 - a + (left ? 0 : e)); r.setScissor(0, y0 * H, W, (y1 - y0) * H); } else { const x0 = Math.max(0, a - (left ? 0 : e)), x1 = Math.min(1, b + (left ? e : 0)); r.setScissor(x0 * W, 0, (x1 - x0) * W, H); }
      r.setScissorTest(true);
    }
    r.autoClear = first; r.render(S.scene, c); r.setScissorTest(false); r.clippingPlanes = [];
  }

  render(dt) {
    if (!this.bereit) { this.#own(); this.wartet ||= lade(this.#warm()); document.documentElement.style.setProperty('--s', `${this.split * 100}%`); const z = this.r.getRenderTarget(); this.r.setRenderTarget(null); this.r.render(DUNKEL, this.left.cam); this.r.setRenderTarget(z); return; }
    dt = Math.min(dt || 0.016, 0.05); this.portrait = innerHeight > innerWidth; this.#own();
    this.to = this.mode === 'f1' ? 1 : this.mode === 'police' ? 0 : this.hover === 'f1' ? 0.58 : this.hover === 'police' ? 0.42 : 0.5;
    const k = this.to - this.split, still = Math.abs(k) < 0.0006; this.split = still ? this.to : this.split + k * (1 - Math.exp(-dt * 7));
    if (this.low && still && this.drawn === `${this.to}|${innerWidth}|${innerHeight}|${this.ownKey}` ) return;   // schwache Geräte: Standbild
    this.drawn = still ? `${this.to}|${innerWidth}|${innerHeight}|${this.ownKey}` : ''; this.t += dt;
    document.documentElement.style.setProperty('--s', `${(this.split * 100).toFixed(2)}%`);
    this.#animate(this.low ? 0 : dt);
    const r = this.r, exp = r.toneMappingExposure, ac = r.autoClear; r.setRenderTarget(null); r.toneMappingExposure = 1;
    if (this.split > 0.001) this.#half(this.left, true, true);
    if (this.split < 0.999) this.#half(this.right, false, this.split <= 0.001);
    r.toneMappingExposure = exp; r.autoClear = ac;
  }
}
