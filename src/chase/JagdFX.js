import * as THREE from 'three';
import { Topf, box } from '../world/Topf.js?v=20261231002123';
import { KRATZ } from './Wetter.js?v=20261231002123';
import { Smoke, SkidMarks } from '../race/RaceFX.js?v=20261231002123';

// Effekte der Verfolgungsjagd: Lichtbalken mit Blitzmuster, Lichtschein auf der Straße, Reifenqualm und -spuren,
// Funkenregen mit Streifen, Glassplitter und Dampf aus dem kaputten Auto.
let G = null;
function gemeinsam() {   // alle Polizeiautos teilen sich Formen und Materialien
  if (G) return G; const an = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false }), aus = new THREE.MeshStandardMaterial({ color: '#141a2a', roughness: 0.15, metalness: 0.2 });
  const leiste = (s, a, b) => { const t = new Topf(); for (let k = a; k < b; k++) { t.add(box(0.105, 0.062, 0.02), '#ffffff', s * (0.075 + k * 0.125), 0.045, 0.125); t.add(box(0.105, 0.062, 0.02), '#ffffff', s * (0.075 + k * 0.125), 0.045, -0.125); } if (b > 3) { t.add(box(0.03, 0.062, 0.16), '#ffffff', s * 0.68, 0.045, 0); } return t.mesh(aus).geometry; };
  const sockel = new Topf(); sockel.add(box(1.4, 0.03, 0.27), '#0b0d12', 0, -0.005, 0); sockel.add(box(1.36, 0.075, 0.22), '#10141f', 0, 0.045, 0); sockel.add(box(1.3, 0.012, 0.2), '#2b3346', 0, 0.089, 0); for (const s of [-1, 1]) sockel.add(box(0.05, 0.1, 0.16), '#0b0d12', s * 0.5, -0.05, 0);
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(255,255,255,.5)'); g.addColorStop(0.6, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const tex = new THREE.CanvasTexture(c);
  const pool = (col, o) => new THREE.MeshBasicMaterial({ map: tex, color: col, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 }), spr = (col) => new THREE.SpriteMaterial({ map: tex, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
  G = { rot: an(5, 0.25, 0.3), blau: an(0.25, 0.9, 6), weiss: an(3.4, 3.6, 4), aus, sockelMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.4 }), sockel: sockel.mesh(aus).geometry, la: leiste(-1, 0, 2), lb: leiste(-1, 2, 5), ra: leiste(1, 0, 2), rb: leiste(1, 2, 5),
    boden: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), pRot: pool(new THREE.Color(1.5, 0.08, 0.1), 0.55), pBlau: pool(new THREE.Color(0.08, 0.3, 1.9), 0.62), sRot: spr(new THREE.Color(3, 0.2, 0.2)), sBlau: spr(new THREE.Color(0.2, 0.6, 4)), sWeiss: spr(new THREE.Color(2.2, 2.4, 3)), gitter: new THREE.BoxGeometry(0.17, 0.05, 0.02) };
  return G;
}

export class Lichtbalken {
  constructor(car) {
    const m = gemeinsam(), top = (car.roofY || 1) + 0.035, z = car.roofY ? -0.25 : -0.35, o = car.object, M = (g, mat) => new THREE.Mesh(g, mat), b = new THREE.Group(); b.position.set(0, top, z); b.name = 'Lichtbalken';
    this.t = [M(m.la, m.aus), M(m.lb, m.aus), M(m.ra, m.aus), M(m.rb, m.aus)]; b.add(M(m.sockel, m.sockelMat), ...this.t); if (car.swat) b.scale.set(1.12, 1.25, 1.1);
    this.gitter = [-1, 1].map((s) => { const q = M(m.gitter, m.aus); q.position.set(s * 0.2, 0.52, car.swat ? 2.52 : car.fast ? 2.26 : 2.42); return q; });
    const sp = (mat, x, y, zz, s) => { const q = new THREE.Sprite(mat); q.position.set(x, y, zz); q.scale.setScalar(s); q.visible = false; return q; }; this.gl = sp(m.sRot, -0.4, top + 0.05, z, 2.8); this.gr = sp(m.sBlau, 0.4, top + 0.05, z, 2.8);
    const bo = (mat, x) => { const q = M(m.boden, mat); q.position.set(x, 0.05, -0.2); q.scale.set(9.5, 1, 11); q.visible = false; q.renderOrder = 2; return q; }; this.bl = bo(m.pRot, -2.6); this.br = bo(m.pBlau, 2.6);
    o.add(b, this.gl, this.gr, this.bl, this.br, ...this.gitter); this.m = m; this.id = car.id || 0;
  }
  tick(t, an) {
    const m = this.m, p = (t * 1.9 + this.id * 0.37) % 1, q = p * 8, takt = q | 0, blitz = q - takt < 0.62; let l = 0, r = 0;   // l/r: 1 innen, 2 außen, 3 ganz
    if (an && blitz) { if (takt === 0 || takt === 1) l = 3; else if (takt === 2 || takt === 3) r = 3; else if (takt === 4 || takt === 6) { l = 1; r = 2; } else { l = 2; r = 1; } }
    const w = an && takt >= 4 && blitz && ((t * 1.9 + this.id * 0.37) | 0) % 3 === 2; this.t[0].material = l & 1 ? (w ? m.weiss : m.rot) : m.aus; this.t[1].material = l & 2 ? m.rot : m.aus; this.t[2].material = r & 1 ? (w ? m.weiss : m.blau) : m.aus; this.t[3].material = r & 2 ? m.blau : m.aus;
    this.gl.visible = l > 0; this.gr.visible = r > 0; this.bl.visible = l === 3 || l === 2; this.br.visible = r === 3 || r === 2; this.gitter[0].material = l ? m.rot : m.aus; this.gitter[1].material = r ? m.blau : m.aus;
  }
}

// ------------------------------------------------------------ Funken als leuchtende Streifen, die am Boden abprallen, und Glassplitter
const MAX = 420, V = new THREE.Vector3(), W = new THREE.Vector3(), C = new THREE.Color();
class Streifen {
  constructor(scene) {
    this.p = new Float32Array(MAX * 3); this.v = new Float32Array(MAX * 3); this.l = new Float32Array(MAX); this.c = new Float32Array(MAX * 3); this.boden = new Float32Array(MAX); this.next = 0; this.lebt = 0;
    const g = this.g = new THREE.BufferGeometry(); this.P = new Float32Array(MAX * 6); this.K = new Float32Array(MAX * 6); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.K, 3).setUsage(THREE.DynamicDrawUsage));
    this.obj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.obj.frustumCulled = false; this.obj.visible = false; scene.add(this.obj);
  }
  los(p, dir, n, kraft, farbe = '#ffb347', y0 = 0) { C.set(farbe); for (let i = 0; i < n; i++) { const k = this.next; this.next = (k + 1) % MAX; this.p.set([p.x + (Math.random() - 0.5) * 0.3, p.y + (Math.random() - 0.5) * 0.25, p.z + (Math.random() - 0.5) * 0.3], k * 3); const f = kraft * (0.35 + Math.random() * 0.9); this.v.set([dir.x * f + (Math.random() - 0.5) * kraft * 0.7, dir.y * f + Math.random() * kraft * 0.45, dir.z * f + (Math.random() - 0.5) * kraft * 0.7], k * 3); this.l[k] = 0.35 + Math.random() * 0.75; C.toArray(this.c, k * 3); this.boden[k] = y0; } this.lebt = 1.3; }
  tick(dt) {
    if (this.lebt <= 0) { this.obj.visible = false; return; } this.lebt -= dt; this.obj.visible = true;
    for (let k = 0; k < MAX; k++) { const a = k * 3, b = k * 6; if (this.l[k] <= 0) { this.K.fill(0, b, b + 6); continue; } this.l[k] -= dt; this.v[a + 1] -= 12 * dt; for (let q = 0; q < 3; q++) this.p[a + q] += this.v[a + q] * dt; if (this.p[a + 1] < this.boden[k] + 0.03 && this.v[a + 1] < 0) { this.p[a + 1] = this.boden[k] + 0.03; this.v[a + 1] *= -0.42; this.v[a] *= 0.7; this.v[a + 2] *= 0.7; }
      const h = Math.min(1, this.l[k] * 2.4) * 2.6; for (let q = 0; q < 3; q++) { this.P[b + q] = this.p[a + q]; this.P[b + 3 + q] = this.p[a + q] - this.v[a + q] * 0.034; this.K[b + q] = this.c[a + q] * h; this.K[b + 3 + q] = this.c[a + q] * h * 0.12; } }
    this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true;
  }
}

export class JagdFX {
  constructor(P) {
    this.P = P; const s = P.game.scene, q = P.game.settings.data.graphics.quality; this.fein = q === 'high' || q === 'ultra'; this.rauch = new Smoke(s); this.spur = this.fein ? new SkidMarks(s) : null; this.funken = new Streifen(s); this.schaden = 0; this.dampf = 0; this.letzt = new Map(); this.uT = 0; if (P.game.env?.isNight) this.nacht = true;
  }
  // Räder: seitliches Rutschen, hartes Bremsen und Durchdrehen machen Qualm und Spuren
  #reifen(c, dt, ich) {
    const ph = c.physics, sp = Math.abs(ph.speed), seit = Math.abs(ph.velocity.dot(ph.right)), vor = this.letzt.get(c) || 0, brems = Math.max(0, (vor - sp) / Math.max(dt, 0.001)); this.letzt.set(c, sp); if (c.hop?.air) return;
    const start = ich && c.controls?.throttle > 0.8 && sp < 9 && sp > 0.6 ? 0.12 : 0, k = Math.min(1, Math.max(0, (seit - 2.1) / 5) + (brems > 16 && sp > 7 ? 0.45 : 0) + start), qualm = Math.max(0, k - 0.3) / 0.7; if (k < 0.05 || sp < 0.8) { if (this.spur) for (const s of [0, 1]) this.spur.add(c.id * 2 + s, V.set(0, -9, 0), ph.right, 0); return; }
    for (const s of [0, 1]) {
      W.copy(ph.position).addScaledVector(ph.forward, -1.35).addScaledVector(ph.right, s ? 0.82 : -0.82); this.spur?.add(c.id * 2 + s, W, ph.right, Math.min(1, k + 0.2)); if (Math.random() < qualm * dt * (ich ? 26 : 9)) { this.rauch.emit(W, ph.velocity, 0.35 + qualm * 0.4, this.nacht ? C.setRGB(0.66, 0.67, 0.74) : null); }
    }
  }
  // Aufprall: Funken in Fahrtrichtung, Glas bei starken Treffern
  aufprall(p, dir, staerke) { const y = this.boden(p); V.copy(p); V.y = y + 0.55; V.addScaledVector(dir, 1.7); this.funken.los(V, W.copy(dir).setY(0.25), Math.min(60, 10 + staerke * 2.2) | 0, Math.min(15, 4 + staerke * 0.5), '#ffb347', y); if (staerke > 9) { this.funken.los(V, W, 22, 7, '#bfe6ff', y); for (let i = 0; i < 5; i++) this.rauch.emit(V, p.clone().set(0, 0, 0), 0.5, C.setRGB(0.5, 0.48, 0.46)); } this.schaden = Math.min(1, this.schaden + Math.max(0, staerke - 5) * 0.012); }
  // Schleifen an der Wand: dauerhafter Funkenstreifen auf der Wandseite
  schleifen(ph, dt) { if (Math.random() > dt * 40) return; const s = Math.sign(this.wandSeite || 1); V.copy(ph.position).addScaledVector(ph.right, s * 1.0).addScaledVector(ph.forward, (Math.random() - 0.5) * 2.4); const y = this.boden(ph.position); V.y = y + 0.35; this.funken.los(V, W.copy(ph.velocity).normalize().multiplyScalar(-0.5).addScaledVector(ph.right, -s * 0.3), 5, 7, '#ffcf7a', y); }
  boden(p) { return p.y || 0; }
  update(dt) {
    const P = this.P, me = P.player, cam = P.game.camera.position; if (dt <= 0) return;
    if (P.driving && !P.crew?.aloft) { this.#reifen(me, dt, true); const ph = me.physics, i = P.lastImpact || 0; if (i > 3 && !(this.vorher > 3)) { this.aufprall(ph.position, ph.forward, i); if (i > 15 && P.time - (this.zeitlupe || -9) > 8 && !P.over && !P.race && P.cops.some((c) => !c.sleep && c.physics.position.distanceToSquared(ph.position) < 49)) { this.zeitlupe = P.time; P.cine.slow(0.28, 0.75); } } if (i > 0.4 && Math.abs(ph.speed) > 8) this.schleifen(ph, dt); this.vorher = i;
      // kaputtes Auto: Dampf aus der Haube, ab 70 % dunkler Rauch
      const kap = Math.max(KRATZ.value, this.schaden); if (kap > 0.55 && Math.random() < dt * (4 + kap * 9)) { V.copy(ph.position).addScaledVector(ph.forward, 1.5); V.y += 0.45; this.rauch.emit(V, ph.velocity, 0.3 + kap * 0.3, kap > 0.8 ? C.setRGB(0.2, 0.2, 0.21) : C.setRGB(0.72, 0.73, 0.75)); } }
    let n = 0; for (const c of P.cops) if (!c.sleep && !c.parked && n < 4 && c.physics.position.distanceToSquared(cam) < 3600) { n++; this.#reifen(c, dt, false); }
    this.rauch.update(dt); this.funken.tick(dt);
  }
}
