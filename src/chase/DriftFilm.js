import * as THREE from 'three';
import { buildFigure, fotoNachFarbe, person } from './Figure.js?v=20261228104715';
import { driftDeko } from './DriftDeko.js?v=20261228104715';
import { fotoAn, fotoLaden, fotoStoff } from '../utils/foto.js?v=20261228104715';

// Der Anfang von "Midnight Drift" (etwa 12 Sekunden): Parkhaus, Gegner, Startlinie, Fahne.
const V = (x, y, z) => new THREE.Vector3(x, y, z), GX = 2600, HEX = (c, k) => new THREE.Color(c).multiplyScalar(k);

export class DriftFilm {
  constructor(R) { this.R = R; this.P = R.P; this.t = 0; this.set = this.#garage(); this.#people(); this.P.game.scene.add(this.set); this.fleet = this.P.crew.fleet.splice(0); for (const c of this.fleet) c.object.visible = false; this.cars = this.fleet.filter((c) => c.streetKind !== 'bike').slice(0, 6); this.#park(); }

  // ------------------------------------------------------------ Parkhaus: Säulen, Neonröhren, glänzender Boden
  #garage() {
    fotoLaden('stadt', this.P.game.settings.data.graphics.quality);
    const G = new THREE.Group(); G.name = 'DriftGarage'; G.position.x = GX; const std = (c, r = 0.9, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, envMapIntensity: 0.25 }), neon = (c, k = 2) => new THREE.MeshBasicMaterial({ color: HEX(c, k), toneMapped: false });
    // Boden mit gemalten Lichtspiegelungen der Röhren
    const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const x = c.getContext('2d'); x.fillStyle = '#14151c'; x.fillRect(0, 0, 512, 1024);
    for (let k = 0; k < 900; k++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '90,95,120'},.06)`; x.beginPath(); x.arc(Math.random() * 512, Math.random() * 1024, 2 + Math.random() * 22, 0, 7); x.fill(); }
    x.globalCompositeOperation = 'lighter'; for (let k = 0; k < 8; k++) for (const [px, col] of [[150, '255,46,136'], [362, '39,215,255']]) { const y = 64 + k * 128, g = x.createRadialGradient(px, y, 4, px, y, 120); g.addColorStop(0, `rgba(${col},.5)`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(px - 120, y - 120, 240, 240); }
    x.globalCompositeOperation = 'source-over'; x.strokeStyle = 'rgba(235,235,245,.65)'; x.lineWidth = 4; for (let k = 0; k <= 14; k++) for (const a of [0, 392]) { x.beginPath(); x.moveTo(a, k * 73); x.lineTo(a + 120, k * 73); x.stroke(); }
    const ft = new THREE.CanvasTexture(c); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 8;
    const add = (g, m, a, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(a, y, z); G.add(o); return o; };
    add(new THREE.PlaneGeometry(26, 64).rotateX(-Math.PI / 2), this.floor = new THREE.MeshStandardMaterial({ color: '#6a6a74', envMapIntensity: 0.25, map: ft, emissiveMap: ft, emissive: '#ffffff', emissiveIntensity: 0.8, roughness: 0.25, metalness: 0.2 }), 0, 0.01, 0);
    if (fotoAn('stadt')) {   // die Lichtflecken am Boden leuchten selbst: auch dort soll man den Beton sehen
      const fm = this.floor; fm.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'vec3 fVor = max(diffuseColor.rgb, vec3(0.0005));\n#include <color_fragment>\nvec3 fMal = clamp(diffuseColor.rgb / fVor, 0.0, 2.2);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= fMal;'); };
      fm.customProgramCacheKey = () => 'driftBoden'; fotoStoff(fm, 'stadt', 'betonboden', { m: 4.5, r: 0.55, natur: true, glanz: false });
    }
    const beton = (m, n = 'beton', o = {}) => fotoStoff(m, 'stadt', n, { m: 3.2, r: 1.1, glanz: false, ...o });
    add(new THREE.BoxGeometry(26, 0.4, 64), beton(std('#2b2d36'), 'betonboden', { natur: true }), 0, 4.5, 0); const wall = beton(std('#343744'), 'ziegelalt', { m: 2.6 }); for (const s of [1, -1]) add(new THREE.BoxGeometry(0.4, 4.6, 64), wall, s * 13, 2.2, 0); for (const s of [1, -1]) add(new THREE.BoxGeometry(26, 4.6, 0.4), wall, 0, 2.2, s * 32);
    const pil = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 4.4, 0.8), beton(std('#50545f')), 14), band = new THREE.InstancedMesh(new THREE.BoxGeometry(0.84, 0.35, 0.84), neon('#ffd23a', 0.7), 14), tA = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.1, 6), neon('#ff2e88', 2.6), 8), tB = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.1, 6), neon('#27d7ff', 2.4), 8), m = new THREE.Matrix4();
    for (let k = 0; k < 14; k++) { const px = k % 2 ? 5.6 : -5.6, z = -27 + Math.floor(k / 2) * 9; pil.setMatrixAt(k, m.makeTranslation(px, 2.2, z)); band.setMatrixAt(k, m.makeTranslation(px, 1.1, z)); } for (let k = 0; k < 8; k++) { tA.setMatrixAt(k, m.makeTranslation(-3.2, 4.2, -28 + k * 8)); tB.setMatrixAt(k, m.makeTranslation(3.2, 4.2, -28 + k * 8)); } G.add(pil, band, tA, tB);
    // Leuchtschrift an der Rückwand
    const s = document.createElement('canvas'); s.width = 1024; s.height = 256; const y = s.getContext('2d'); y.textAlign = 'center'; y.textBaseline = 'middle'; y.font = 'italic 900 118px system-ui'; for (const [b, col, w] of [[44, '#ff2e88', 0], [18, '#ff2e88', 0], [6, '#ffd9ea', 1]]) { y.shadowColor = '#ff2e88'; y.shadowBlur = b; y.fillStyle = w ? '#fff' : col; y.fillText('MIDNIGHT DRIFT', 512, 100, 980); } y.shadowColor = '#27e7ff'; y.shadowBlur = 20; y.fillStyle = '#c9fbff'; y.font = '900 62px "Hiragino Sans",sans-serif'; y.fillText('真夜中ドリフト', 512, 205); const st = new THREE.CanvasTexture(s); st.colorSpace = THREE.SRGBColorSpace;
    add(new THREE.PlaneGeometry(13, 3.25), new THREE.MeshBasicMaterial({ map: st, transparent: true, toneMapped: false, color: HEX('#ffffff', 1.5) }), 0, 2.5, 31.7).rotation.y = Math.PI; driftDeko(G);
    if (fotoAn('stadt')) for (const o of G.children) if (o.material.isMeshStandardMaterial && o.material.vertexColors && !o.material.userData.foto) { fotoNachFarbe(o.geometry, 'stadt', { '#3b3e49': 'beton', '#6a717c': 'wellblech', '#59606c': 'wellblech' }); fotoStoff(o.material, 'stadt', null, { m: 2.2, r: 0.9 }); }
    return G;
  }
  #people() {
    const low = this.P.game.settings.data.graphics.quality === 'low'; this.crowd = Array.from({ length: low ? 5 : 10 }, (_, k) => { const f = buildFigure(person(k * 3 + 2)); this.P.game.scene.add(f.root); return { f, pose: ['cheer', 'clap', 'dance', 'talk', 'point'][k % 5], on: true }; });
    const b = this.boss = buildFigure({ ...person(this.R.rv.look ?? 7), kind: 'guest', top: 'suit', shirt: '#1c1e28', trim: this.R.rv.col, pants: '#15161c' }); this.P.game.scene.add(b.root);
    const s = this.starter = buildFigure({ ...person(4), kind: 'guest' }); this.flags = [s.joints.armR, s.joints.armL].map((a) => { const g = new THREE.Group(), p = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.75, 6), new THREE.MeshStandardMaterial({ color: '#ddd' })), c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#111'; x.fillRect(i * 16, j * 16, 16, 16); } const t = new THREE.CanvasTexture(c), f = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.42).translate(0.28, 0, 0), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); p.position.y = -0.3; f.position.y = -0.46; g.add(p, f); a.hand.add(g); return g; }); this.P.game.scene.add(s.root); s.root.visible = b.root.visible = false;
  }
  // Tuning-Autos links und rechts im Parkhaus, Leute dazwischen
  #park() {
    this.cars.forEach((c, k) => { const s = k % 2 ? 1 : -1; c.object.visible = true; c.object.position.set(GX + s * 9.2, 0, -14 + Math.floor(k / 2) * 9 + 4.5); c.object.rotation.set(0, -s * Math.PI / 2, 0); });
    this.crowd.forEach((p, k) => { const s = k % 2 ? 1 : -1; p.f.root.position.set(GX + s * (4.3 + (k % 3) * 0.35), 0, -15 + Math.floor(k / 2) * 6.6 + (k % 2) * 1.8); p.f.root.rotation.y = -s * Math.PI / 2 + (k % 3 - 1) * 0.3; });
  }
  at(q, f, r) { return V(q.x + Math.sin(q.yaw) * f - Math.cos(q.yaw) * r, 0, q.z + Math.cos(q.yaw) * f + Math.sin(q.yaw) * r); }
  // Leute und Starter an die Startlinie stellen
  startLine() {
    if (this.atLine) return; this.atLine = true; const q = this.R.way.pts[this.R.way.start]; this.set.visible = false; for (const c of this.cars) c.object.visible = false; this.boss.root.visible = false;
    this.crowd.forEach((p, k) => { const s = k % 2 ? 1 : -1, a = this.at(q, -1 + Math.floor(k / 2) * 2.3, s * (7.9 + (k % 3) * 0.3)); p.f.root.position.copy(a); p.f.root.rotation.y = q.yaw + s * Math.PI / 2 + (k % 3 - 1) * 0.3; });
    const a = this.at(q, 6.5, 0); this.starter.root.position.copy(a); this.starter.root.rotation.y = q.yaw + Math.PI; this.starter.root.visible = true; this.pose = 'cheer';
  }
  drop() { this.pose = 'land'; this.dropT = 0; }

  play(done) {
    const R = this.R, P = this.P, me = R.me, rv = R.rival, q = R.way.pts[R.way.start], a = P.game.audio, set = (c, x, z, y, sp = 0) => { const ph = c.physics; ph.position.set(x, 0, z); ph.yaw = y; ph.speed = sp; ph.velocity.set(Math.sin(y) * sp, 0, Math.cos(y) * sp); c.object.position.copy(ph.position); c.object.rotation.y = y; };
    P.game.music.level = 0; const hemi = P.game.env.hemi, h0 = hemi.intensity, c0 = hemi.color.clone(), g0 = hemi.groundColor.clone(), sun = P.game.env.sun, s0 = sun?.intensity ?? 0, light = (v) => { hemi.intensity = v; if (sun) sun.intensity = v === h0 ? s0 : 0; if (v === h0) { hemi.color.copy(c0); hemi.groundColor.copy(g0); } else { hemi.color.set('#cdd3ff'); hemi.groundColor.set('#8a5a8c'); } }, bx = GX - 1.4, bz = 21; let rev = 0; const gas = (k) => { if (rev < k) { rev = k; a.rev?.(); a.whoosh?.(); } };
    if (R.o.boss != null) setTimeout(() => P.banner(R.rv.name.toUpperCase(), R.rv.title, 2), 5600);
    const line = () => { light(h0); R.line(); this.startLine(); };
    P.cine.play({ lock: true, end: () => { line(); done(); }, shots: [
      { t: 3.8, k: 1, start: () => { light(P.big ? 1.1 : 2.6); this.floor.emissiveIntensity = P.big ? 0.45 : 0.8; if (P.big) this.floor.envMapIntensity = 0.015;   // tagsüber spiegelt sich sonst der helle Himmel im Boden
        set(me, GX, -26, 0, 5); set(rv, bx, bz, Math.PI); this.boss.root.visible = true; this.boss.root.position.set(bx + 1.7, 0, bz - 0.8); this.boss.root.rotation.y = Math.PI; }, tick: (dt, u) => { set(me, GX, -26 + u * 21, 0, 5.5); this.bp = 'talk'; }, cam: (u, o) => { const z = -26 + u * 21; o.pos.set(GX - 2.6 + u * 1.1, 0.75 + u * 0.5, z + 7.5 - u * 1.5); o.look.set(GX + 0.4, 0.85, z); o.fov = 52; o.roll = 0.03; } },
      { t: 1.6, k: 0.6, tick: (dt, u) => { set(me, GX, -5 + u * 5, 0, 4); }, cam: (u, o) => { const z = -5 + u * 5; o.pos.set(GX + 1.5, 1.5, z - 5.5); o.look.set(GX - 0.4, 1.2, z + 14); o.fov = 48 - u * 4; } },
      { t: 2.2, k: 0.7, start: () => gas(1), tick: (dt, u) => { set(rv, bx, bz, Math.PI); this.bp = u > 0.45 ? 'point' : null; if (u > 0.3 && Math.random() < 0.4) R.puff(rv, 0.6); }, cam: (u, o) => { o.pos.set(bx + 2.9 - u * 0.7, 1.35 - u * 0.15, bz - 4.6 + u * 0.7); o.look.set(bx + 1.1, 1.15, bz - 0.6); o.fov = 40 - u * 6; o.roll = -0.03; } },
      { t: 1.5, k: 0.8, start: () => { line(); gas(2); }, tick: (dt, u) => { if (Math.random() < 0.5) R.puff(u < 0.5 ? me : rv, 0.6); }, cam: (u, o) => { const p = this.at(q, -4.6 + u * 1.6, 0.2); o.pos.set(p.x, 0.42, p.z); const l = this.at(q, 3, 0); o.look.set(l.x, 0.9, l.z); o.fov = 58; } },
      { t: 1.2, k: 0.8, cam: (u, o) => { const p = this.at(q, 5.6, 1.6 - u * 1.2); o.pos.set(p.x, 0.8 + u * 0.35, p.z); const l = this.at(q, -0.5, 0); o.look.set(l.x, 0.7, l.z); o.fov = 62 - u * 6; } },
    ] }); this.lightBack = () => light(h0);
  }
  finish(txt) { const P = this.P, c = this.R.me, p = c.physics.position, y = c.physics.yaw; P.banner(txt, '', 2.4); P.cine.play({ lock: true, shots: [{ t: 2.5, k: this.R.net ? 1 : 0.35, cam: P.cine.orbit(p, 7.2, 1.6, y + 0.5, y + 1.5, 46, 0.7) }] }); }

  update(dt) {
    this.t += dt; const R = this.R, P = R.me.physics.position, near = (r) => Math.hypot(r.position.x - P.x, r.position.z - P.z) < 70;
    if (!R.zebra) for (const p of this.crowd) { const v = p.f.root.visible = near(p.f.root); if (v) p.f.animate(dt, 0, p.pose); }
    if (this.boss.root.visible) this.boss.animate(dt, 0, this.bp || null);
    const s = this.starter; if (s.root.visible) { if (this.dropT != null) { this.dropT += dt; if (this.dropT > 0.5) { this.pose = 'cheer'; const q = R.way.pts[R.way.start]; const a = this.at(q, 6.5, Math.min(1, (this.dropT - 0.5) * 1.2) * 0.0); s.root.position.x = a.x; s.root.position.z = a.z; } if (!near(s.root)) s.root.visible = false; } s.animate(dt, 0, this.pose); }
  }
  showAll(on) { for (const [k, o] of [this.starter.root, this.boss.root].entries()) { if (on) { (this.was ||= [])[k] = o.visible; o.visible = true; } else o.visible = this.was?.[k] ?? o.visible; } }
  dispose() { this.lightBack?.(); for (const o of [...this.crowd.map((p) => p.f), this.boss, this.starter]) o.root.removeFromParent(); this.set.removeFromParent(); }
}
