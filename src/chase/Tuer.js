import * as T from 'three';
import { vorwaermen } from '../utils/vorwaermen.js?v=20261231132308';
import { lade } from '../ui/Lade.js?v=20261231132308';
import { innenStoff } from './Raeume.js?v=20261231132308';

// Echte Türen: Die Tür schwingt auf, man sieht hindurch und läuft selbst hinein, ohne schwarzes Bild.
// Zimmer und Straße liegen an verschiedenen Orten. In der offenen Tür hängt ein "Fenster", das live zeigt, was dahinter liegt.
// Wer über die Schwelle geht, wird genau dort versetzt. Kamera und Figur werden mitgerechnet, deshalb merkt man davon nichts.
//   a = Tür an der Straße, i = dieselbe Tür im Zimmer: { x, y, z, yaw } mit yaw = Richtung nach DRAUSSEN
const NAH = 0.42, V = new T.Vector3(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Punkt in Tür-Koordinaten: s = Meter vor der Tür (hinter der Schwelle negativ), t = seitlich, y = Höhe über der Schwelle
export const lage = (o, x, y, z) => { const S = Math.sin(o.yaw), C = Math.cos(o.yaw), dx = x - o.x, dz = z - o.z; return { s: dx * S + dz * C, t: dx * C - dz * S, y: y - o.y }; };
const ort = (o, l, v) => { const S = Math.sin(o.yaw), C = Math.cos(o.yaw); return v.set(o.x + l.t * C + l.s * S, o.y + l.y, o.z - l.t * S + l.s * C); };
export const hinueber = (von, nach, p, v = new T.Vector3()) => ort(nach, lage(von, p.x, p.y, p.z), v);

// Türblatt mit Scharnier links (von draußen gesehen rechts/links egal, es schwingt immer vom Spieler weg)
export function blatt(w, h, { farbe = '#6b3f22', glas = '#ffb45a', breit = 1 } = {}) {
  const G = new T.Group(), holz = farbe === '#6b3f22' ? innenStoff(new T.MeshStandardMaterial({ color: farbe, roughness: 0.55 }), 'nussbaum') : new T.MeshStandardMaterial({ color: farbe, roughness: 0.55 }), gold = new T.MeshStandardMaterial({ color: '#e8c34a', metalness: 0.9, roughness: 0.25 }), gl = new T.MeshStandardMaterial({ color: '#5d7684', emissive: glas, emissiveIntensity: 0.22, roughness: 0.08, metalness: 0.45 }), n = breit > 1 ? 2 : 1, b = w / n;
  for (let k = 0; k < n; k++) {
    const F = new T.Group(), sd = k ? -1 : 1, add = (bw, bh, bd, x, y, z, m) => { const q = new T.Mesh(new T.BoxGeometry(bw, bh, bd), m); q.position.set(x, y, z); q.castShadow = true; F.add(q); };
    F.position.x = -sd * w / 2; add(b - 0.01, h - 0.02, 0.07, sd * b / 2, h / 2, 0, holz); const f = b * 0.32; for (const s of [-1, 1]) add(f, h * 0.36, 0.085, sd * b / 2 + s * b * 0.23, h * 0.67, 0, gl); for (const s of [-1, 1]) { const x = sd * b / 2 + s * b * 0.23, y = h * 0.67, H = h * 0.36; add(0.03, H, 0.1, x, y, 0, holz); add(f, 0.03, 0.1, x, y, 0, holz); }   // Glas mit Sprossen
   
    for (const s of [-1, 1]) { add(b * 0.72, h * 0.22, 0.012, sd * b / 2, h * 0.24, s * 0.036, holz); add(0.045, 0.26, 0.05, sd * (b - 0.12), h * 0.43, s * 0.075, gold); }
    F.userData.sd = sd; G.add(F);
  }
  // k = 0 zu … 1 offen, seite = +1 nach draußen, -1 nach drinnen
  G.dreh = (k, seite) => { for (const F of G.children) F.rotation.y = -F.userData.sd * seite * k * 1.5; };
  return G;
}

const STOFF = {
  vertexShader: 'varying vec4 vP; void main() { vP = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = vP; }',
  fragmentShader: 'uniform sampler2D tB; varying vec4 vP; void main() { gl_FragColor = texture2D(tB, vP.xy / vP.w * 0.5 + 0.5); }',
};

// ein einziges Material für alle Türen: jedes neue müsste die Grafikkarte erst übersetzen, dann steht das Bild
const BILD = new T.ShaderMaterial({ ...STOFF, uniforms: { tB: { value: null } }, side: T.DoubleSide, toneMapped: false });
export const tuerProbe = () => new T.Mesh(new T.PlaneGeometry(0.01, 0.01), BILD);

export class Tuer {
  // o: a, i, w, h, blattA, blattI (Türblätter), drin() -> ist der Spieler drinnen?, wechsel(rein), licht(an) Zimmerlampen, dinge() -> alles, was im Zimmer zu sehen ist, zu() wenn fertig, schloss (feste Wand im Zimmer), vonDraussen
  constructor(P, o) {
    Object.assign(this, o); this.P = P; this.k = 0; this.t = 0; this.weg = 0; this.rein = !o.drin(); this.seite = this.rein ? -1 : 1; this.aktiv = true; const g = P.game;
    this.szene = new T.Scene(); this.szene.background = new T.Color('#0b0c10'); this.mat = BILD;
    const geo = new T.BoxGeometry(o.w, o.h, 0.7), fenster = (e, s) => { const q = new T.Mesh(geo, this.mat); q.position.set(e.x + Math.sin(e.yaw) * s, e.y + o.h / 2, e.z + Math.cos(e.yaw) * s); q.rotation.y = e.yaw; q.frustumCulled = false; q.visible = false; q.updateMatrixWorld(); return q; };
    this.fA = fenster(o.a, -0.35 + 0.004); this.fI = fenster(o.i, 0.35 - 0.004); g.scene.add(this.fA);
    this.cam2 = new T.PerspectiveCamera(); this.camLogik = { p: new T.Vector3(), q: new T.Quaternion() };
    // gleiche Lichter wie beim normalen Zimmer, sonst müsste die Grafikkarte alles neu übersetzen
    const weg = o.ohne?.() || []; this.lichter = []; g.scene.traverseVisible((l) => { if (!l.isLight || o.lampen.includes(l)) return; for (let p = l; p; p = p.parent) if (weg.includes(p)) return; this.lichter.push(l); });
    if (o.schloss) o.schloss.off = true; g.audio.tuer?.(true);
  }
  get welt() { return this.drin() ? this.i : this.a; }
  // Wo steht der Spieler (oder die Kamera), von der Straße aus gerechnet?
  aussen(p, v = new T.Vector3()) { return this.drin() ? hinueber(this.i, this.a, p, v) : v.copy(p); }

  // ------------------------------------------------------------ Laufen: in der offenen Tür gibt es keine Hauswand
  frei(p, r = 0.34) {
    if (!this.aktiv || this.k < 0.45 || this.drin()) return false; const l = lage(this.a, p.x, p.y, p.z), hw = this.w / 2; if (l.s > (this.tief || 1.1) || l.s < -1 || Math.abs(l.t) > hw + (l.s > 0.45 ? 0.25 : 0)) return false;
    if (l.s < 0.45) { const m = hw - r, t = Math.max(-m, Math.min(m, l.t)); if (t !== l.t) { l.t = t; const y = p.y; ort(this.a, l, p); p.y = y; } } return true;
  }
  // Stufe vor der Tür
  stufe(p) { if (this.drin() || !this.stufeH) return 0; const l = lage(this.a, p.x, 0, p.z); if (Math.abs(l.t) > this.w / 2 + 0.4 || l.s < -1.2) return 0; return this.stufeH * Math.max(0, Math.min(1, (this.stufeS + 0.3 - l.s) / 0.3)); }

  // ------------------------------------------------------------ Kamera: Blick vom Spieler zum Punkt (x, y, z), geht er durch die offene Tür?
  durch(p, x, y, z, rand = 0) {
    const W = this.welt, a = lage(W, p.x, p.y + 1.3, p.z), b = lage(W, x, y, z); if (a.s > 0 === b.s > 0) return 0; const u = a.s / (a.s - b.s), t = a.t + (b.t - a.t) * u, h = a.y + (b.y - a.y) * u;
    return this.k > 0.3 && Math.abs(t) < this.w / 2 - rand && h > 0 && h < this.h - rand ? 1 : -1;   // 1 = durch die Tür, -1 = durch die Wand
  }
  // blockiert? wandA / wandI prüfen einen Punkt draußen bzw. drinnen
  sperrt(p, x, y, z, wandA, wandI) {
    const d = this.durch(p, x, y, z, 0.14), drin = this.drin(); if (!d) { const l = lage(this.welt, x, y, z); if (Math.abs(l.s) < 0.6 && Math.abs(l.t) < this.w / 2 - 0.1 && l.y < this.h || !drin && this.#vorDerTuer(l)) return false; return drin ? wandI(x, y, z) : wandA(x, y, z); } if (d < 0) return true;
    hinueber(drin ? this.i : this.a, drin ? this.a : this.i, V.set(x, y, z), V); const l = lage(drin ? this.a : this.i, V.x, V.y, V.z); if (Math.abs(l.s) < 0.55 || drin && this.#vorDerTuer(l)) return false; return drin ? wandA(V.x, V.y, V.z) : wandI(V.x, V.y, V.z);
  }

  // Die Karte der Hauswände ist grob (2 Meter), direkt vor großen Türen steht deshalb scheinbar noch Wand
  #vorDerTuer(l) { return !!this.tief && l.s > 0 && l.s < this.tief + 0.6 && Math.abs(l.t) < this.w / 2 + l.s * 0.6 && l.y < 4.5; }

  update(dt) {
    if (!this.aktiv) return; const C = this.P.crew, ph = C.walker.physics, p = ph.position, l = lage(this.welt, p.x, p.y, p.z), drin = this.drin(); this.t += dt;
    if (drin ? l.s > 0 : l.s < 0) {   // über die Schwelle: Ort wechseln, alles dreht sich mit
      if (Math.abs(l.t) < this.w / 2 + 0.3 && Math.abs(l.s) < 1.5) this.#hin(drin ? this.i : this.a, drin ? this.a : this.i, !drin);
    }
    const jetzt = lage(this.welt, p.x, p.y, p.z), weit = Math.abs(jetzt.s) > 2.3 || Math.abs(jetzt.t) > 2.6, c = this.P.game.camera.position, kamDa = !this.durch(p, c.x, c.y, c.z);
    this.weg = (weit && kamDa) || C.mode !== 'foot' ? this.weg + dt : 0; if (this.weg > 0.15 && this.t > 0.8) this.schliesst = true; else if (!weit) this.schliesst = false;
    const alt = this.k; this.k = Math.max(0, Math.min(1, this.k + dt * (this.schliesst ? -2.6 : 2.1))); const e = this.k * this.k * (3 - 2 * this.k);
    this.blattA.visible = this.seite > 0; this.blattI.visible = this.seite < 0; this.blattA.dreh(e, this.seite); this.blattI.dreh(e, this.seite);
    if (this.schliesst && this.k <= 0) { if (alt > 0) this.P.game.audio.tuer?.(false); this.ende(); }
  }
  #hin(von, nach, rein) {
    const C = this.P.crew, ph = C.walker.physics, d = wrap(nach.yaw - von.yaw), v = ph.velocity, S = Math.sin(d), K = Math.cos(d), hop = ph.hop || 0;
    hinueber(von, nach, ph.position, ph.position); const vx = v.x * K + v.z * S; v.z = v.z * K - v.x * S; v.x = vx; ph.yaw = wrap(ph.yaw + d); C.camYaw = wrap(C.camYaw + d); hinueber(von, nach, C.camLook, C.camLook); hinueber(von, nach, C.camPos, C.camPos);
    const cam = this.P.game.camera; hinueber(von, nach, cam.position, cam.position); cam.quaternion.premultiply(Q.setFromAxisAngle(Y, d)); if (hop) ph.hopY = ph.position.y; C.lastX = ph.position.x; C.lastZ = ph.position.z;
    this.wechsel(rein); const o = C.walker.object; o.position.copy(ph.position); o.rotation.y = ph.yaw;
  }
  // sofort zu (Springen übers Handy, Verlassen des Modus)
  ende() {
    if (!this.aktiv) return; this.aktiv = false; this.k = 0; this.blattA.dreh(0, 1); this.blattI.dreh(0, 1); this.blattA.visible = this.blattI.visible = true; if (this.schloss) this.schloss.off = false; this.fA.removeFromParent(); this.fA.geometry.dispose(); this.mat.uniforms.tB.value = null; this.rt?.dispose(); this.szene.children = []; this.fertig?.();
  }

  // ------------------------------------------------------------ Zeichnen: erst das Bild hinter der Tür, dann das Hauptbild. Gibt die Szene fürs Hauptbild zurück.
  #figur(drin) { const o = this.P.crew.walker.object, ph = this.P.crew.walker.physics, d = this.drin(); if (drin === d) { o.position.copy(ph.position); o.rotation.y = ph.yaw; } else { const [v, n] = d ? [this.i, this.a] : [this.a, this.i]; hinueber(v, n, ph.position, o.position); o.rotation.y = ph.yaw + n.yaw - v.yaw; } o.updateMatrixWorld(true); }
  // Welt "drin" einstellen: Lampen, Sonne, Figur
  #stelle(drin) { this.licht(drin); this.sonne.intensity = drin ? 0 : this.sonneI; this.#figur(drin); }
  vorBild(r, szene, cam, post) {
    const g = this.P.game, drin = this.drin(), W = this.welt, p = this.P.crew.walker.physics.position; this.sonne = g.env.sun; this.sonneI = this.sonne.intensity; this.camLogik.p.copy(cam.position); this.camLogik.q.copy(cam.quaternion);
    // In welcher Welt steht die Kamera?
    let l = lage(W, cam.position.x, cam.position.y, cam.position.z); const du = this.durch(p, cam.position.x, cam.position.y, cam.position.z), blick = cam.getWorldDirection(V), raus = blick.x * Math.sin(W.yaw) + blick.z * Math.cos(W.yaw);
    const film = this.P.cine?.shot; let kDrin = film ? !film.out && drin : du > 0 ? !drin : drin; if (!film && Math.abs(l.s) < NAH && Math.abs(l.t) < this.w / 2 && l.y < this.h) kDrin = raus < 0;
    this.kDrin = kDrin; if (kDrin !== drin && !film) { const [v, n] = drin ? [this.i, this.a] : [this.a, this.i]; hinueber(v, n, cam.position, cam.position); cam.quaternion.premultiply(Q.setFromAxisAngle(Y, n.yaw - v.yaw)); } cam.updateMatrixWorld();
    const S = this.szene; S.environment = szene.environment; S.fog = szene.fog; S.children = [...this.lichter, ...this.lampen, this.sonne.target, ...this.dinge(), this.P.crew.walker.object, this.fI].filter((q, k, A) => q && A.indexOf(q) === k);
    // Sieht man die Tür überhaupt und schaut man auf die richtige Seite?
    const E = kDrin ? this.i : this.a, F = kDrin ? this.a : this.i; l = lage(E, cam.position.x, cam.position.y, cam.position.z); const vorn = kDrin ? l.s < 0 : l.s > 0, f = kDrin ? this.fI : this.fA; this.fA.visible = this.fI.visible = false;
    let sicht = vorn && this.k > 0 && !film; if (sicht) { this.fr ||= new T.Frustum(); this.box ||= new T.Box3(); this.box.setFromObject(f); this.fr.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert())); sicht = this.fr.intersectsBox(this.box); }
    const auto = r.shadowMap.autoUpdate, tafel = this.tafel?.() || [], zeig = (an) => { for (const m of tafel) m.visible = an; };   // Glastafel am Haus: von hinten gesehen wäre sie im Weg
    if (sicht) {
      const c2 = this.cam2, ziel = post?.renderPass?.rt, gr = ziel ? { x: ziel.width, y: ziel.height } : r.getDrawingBufferSize(new T.Vector2()), q = this.guete ?? 1, w = Math.max(2, Math.round(gr.x * q)), h = Math.max(2, Math.round(gr.y * q));
      if (!this.rt) { this.rt = new T.WebGLRenderTarget(w, h, { samples: 4, type: ziel ? T.HalfFloatType : T.UnsignedByteType }); if (!ziel) { this.rt.isXRRenderTarget = true; this.rt.texture.internalFormat = 'RGBA8'; this.rt.texture.colorSpace = r.outputColorSpace; } this.mat.uniforms.tB.value = this.rt.texture; }   // ohne Ultra: genau dieselben Farben wie auf dem Bildschirm
      if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
      hinueber(E, F, cam.position, c2.position); c2.quaternion.copy(cam.quaternion).premultiply(Q.setFromAxisAngle(Y, F.yaw - E.yaw)); c2.fov = cam.fov; c2.aspect = cam.aspect; c2.far = cam.far; c2.updateMatrixWorld();
      // alles vor der Tür weglassen: nähste Ecke der Tür bestimmt, ab wo gezeichnet wird
      let nah = 1e9; const zx = new T.Vector3(0, 0, -1).applyQuaternion(c2.quaternion), e = new T.Vector3(); for (const t of [-1, 1]) for (const y of [0, 1]) nah = Math.min(nah, ort(F, { s: 0, t: t * this.w / 2, y: y * this.h }, e).sub(c2.position).dot(zx)); c2.near = Math.max(cam.near, nah - 0.12); c2.updateProjectionMatrix();
      this.#stelle(!kDrin); r.shadowMap.autoUpdate = kDrin && auto; const alt = r.getRenderTarget(); r.setRenderTarget(this.rt); r.clear(); zeig(!kDrin); r.render(kDrin ? szene : S, c2); zeig(true); r.setRenderTarget(alt); f.visible = true;
    }
    if (!kDrin && l.s < 0.45) zeig(false); this.#stelle(kDrin); r.shadowMap.autoUpdate = kDrin ? false : auto; this.autoAlt = auto; return kDrin ? S : szene;
  }
  nachBild(r, cam) { this.fA.visible = this.fI.visible = false; for (const m of this.tafel?.() || []) m.visible = true; r.shadowMap.autoUpdate = this.autoAlt; this.sonne.intensity = this.sonneI; this.licht(this.drin()); this.#figur(this.drin()); cam.position.copy(this.camLogik.p); cam.quaternion.copy(this.camLogik.q); cam.updateMatrixWorld(); }
}

// Zimmer hinter einer Tür schon vorbereiten, damit das Bild beim ersten Öffnen nicht stehen bleibt
export async function zimmerBereit(P, { raum, lampen, licht, weiter }) {
  const g = P.game; for (let k = 0; k < 200 && (g.loadingNow || g.pursuit !== P); k++) await new Promise((f) => setTimeout(f, 150)); if (g.pursuit !== P || !weiter()) return;
  const S = new T.Scene(), L = []; g.scene.traverseVisible((l) => { if (l.isLight && !lampen.includes(l)) L.push(l); }); S.environment = g.scene.environment; S.fog = g.scene.fog; S.children = [...L, ...lampen, raum, tuerProbe()];
  await lade(vorwaermen(g.renderer, S, g.camera, { haeppchen: true, schirm: !g.postfx, malen: 5000, weiter: () => weiter() && !g.loadingNow, vorher: () => licht(true), nachher: () => licht(false) })); S.children = [];
}
