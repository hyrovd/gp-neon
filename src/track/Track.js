import * as THREE from 'three';
import { BASE_CAR_STATS } from '../config.js?v=20261220121513';
import { asphaltTexture, curbTexture, barrierTexture, checkerTexture } from '../utils/textures.js?v=20261220121513';

const SAMPLE_SPACING = 2; // Meter zwischen zwei Streckenpunkten
const CURB_WIDTH = 1.6;
const CURB_CURVATURE = 1 / 320; // ab diesem Kurvenradius bekommt die Kurve Curbs

// Eine Rennstrecke: baut die 3D-Teile und beantwortet Fragen wie
// "Wo auf der Strecke ist das Auto?" oder "Auf welchem Untergrund fährt es?".
export class Track {
  constructor(id, layout) {
    this.id = id;
    this.layout = layout;
    this.halfWidth = layout.width / 2;
    this.group = new THREE.Group();
    this.group.name = 'Track';
    this.#sample();
    this.#racingLine();
    this.#speedProfile();
    this.#drsZones();
    this.#buildRoad();
    this.#buildCurbs();
    this.#buildBarriers();
    this.#buildStartLine();
  }

  // ------------------------------------------------------------ Geometrie berechnen

  #sample() {
    const curve = new THREE.CatmullRomCurve3(
      this.layout.points.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
    this.length = curve.getLength();
    const n = Math.round(this.length / SAMPLE_SPACING);
    this.ds = this.length / n;
    this.samples = [];
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const pos = curve.getPointAt(u);
      const tangent = curve.getTangentAt(u).setY(0).normalize();
      const side = new THREE.Vector3(-tangent.z, 0, tangent.x); // seitliche Richtung
      this.samples.push({ i, s: i * this.ds, pos, tangent, side, curvature: 0, wallPlus: 0, wallMinus: 0, curb: false });
    }
    this.#heights();
    // Krümmung: positiv = Kurve geht Richtung +side
    for (const smp of this.samples) {
      const next = this.at(smp.i + 1), prev = this.at(smp.i - 1);
      smp.curvature = next.tangent.clone().sub(prev.tangent).dot(smp.side) / (2 * this.ds);
    }
    // Leitplankenabstand: auf der Kurveninnenseite nie weiter als der Radius erlaubt
    const W = this.layout.wallDistance;
    const raw = this.samples.map((smp) => {
      const r = 1 / Math.max(Math.abs(smp.curvature), 1e-6);
      const inner = Math.min(W, Math.max(this.halfWidth + CURB_WIDTH + 2, r * 0.75));
      return smp.curvature > 0 ? [inner, W] : [W, inner];
    });
    const win = 15;
    for (const smp of this.samples) {
      let a = W, b = W, curb = 0;
      for (let k = -win; k <= win; k++) {
        const j = (smp.i + k + this.samples.length) % this.samples.length;
        a = Math.min(a, raw[j][0]);
        b = Math.min(b, raw[j][1]);
        if (Math.abs(this.samples[j].curvature) > CURB_CURVATURE) curb++;
      }
      smp.wallPlus = a;
      smp.wallMinus = b;
      smp.curb = curb > 4;
    }
    // Kiesbett auf der Kurvenaußenseite (enge Kurven), etwas länger als die Kurve selbst
    for (const smp of this.samples) {
      smp.gravel = 0;
      for (let k = -25; k <= 12; k++) {
        const o = this.at(smp.i + k);
        if (Math.abs(o.curvature) > 1 / 140) { smp.gravel = o.curvature > 0 ? -1 : 1; break; }
      }
    }
  }

  // Höhen (optional): Punkte dürfen eine dritte Zahl haben = Höhe in Metern.
  // Zwischen den Punkten weich (S-Kurve) verbunden; daraus Steigung je Abtastpunkt.
  #heights() {
    const pts = this.layout.points, n = this.samples.length;
    this.hasHeights = pts.some((p) => p[2]);
    for (const smp of this.samples) { smp.h = 0; smp.slope = 0; }
    if (!this.hasHeights) return;
    // Abtastpunkt, der jedem Kontrollpunkt am nächsten liegt
    const keys = pts.map(([x, z, h = 0]) => {
      let best = 0, bd = Infinity;
      for (const smp of this.samples) { const d = (smp.pos.x - x) ** 2 + (smp.pos.z - z) ** 2; if (d < bd) { bd = d; best = smp.i; } }
      return { i: best, h };
    }).sort((a, b) => a.i - b.i);
    for (let k = 0; k < keys.length; k++) {
      const a = keys[k], b = keys[(k + 1) % keys.length];
      const span = ((b.i - a.i + n) % n) || n;
      for (let j = 0; j <= span; j++) {
        const t = j / span, e = t * t * (3 - 2 * t);
        this.at(a.i + j).h = a.h + (b.h - a.h) * e;
      }
    }
    // leicht glätten, dann Steigung
    for (let pass = 0; pass < 3; pass++) {
      const hs = this.samples.map((smp) => smp.h);
      for (let i = 0; i < n; i++) this.samples[i].h = (hs[(i - 1 + n) % n] + hs[i] * 2 + hs[(i + 1) % n]) / 4;
    }
    for (let i = 0; i < n; i++) this.samples[i].slope = (this.at(i + 1).h - this.at(i - 1).h) / (2 * this.ds);
  }

  // Höhe und Steigung der Fahrbahn bei Streckenmeter s
  heightAt(s) {
    if (!this.hasHeights) return 0;
    const f = (((s % this.length) + this.length) % this.length) / this.ds;
    const i = Math.floor(f), t = f - i;
    return this.at(i).h * (1 - t) + this.at(i + 1).h * t;
  }
  slopeAt(s) {
    if (!this.hasHeights) return 0;
    return this.at(Math.round(s / this.ds)).slope;
  }

  // Ideallinie: Mittellinie so lange glätten, wie die Fahrbahn es erlaubt (≈ minimale Krümmung)
  #racingLine() {
    const n = this.samples.length, max = this.halfWidth - 1.8;
    const off = new Float32Array(n);
    const px = new Float32Array(n), pz = new Float32Array(n);
    this.samples.forEach((s, i) => { px[i] = s.pos.x; pz[i] = s.pos.z; });
    for (let it = 0; it < 400; it++) {
      for (let i = 0; i < n; i++) {
        const a = (i - 1 + n) % n, b = (i + 1) % n, s = this.samples[i];
        const mx = (px[a] + px[b]) / 2, mz = (pz[a] + pz[b]) / 2;
        let o = (mx - s.pos.x) * s.side.x + (mz - s.pos.z) * s.side.z;
        o = Math.max(-max, Math.min(max, o));
        off[i] = o;
        px[i] = s.pos.x + s.side.x * o;
        pz[i] = s.pos.z + s.side.z * o;
      }
    }
    this.samples.forEach((s, i) => (s.line = off[i]));
    // Krümmung der Ideallinie
    for (let i = 0; i < n; i++) {
      const a = (i - 3 + n) % n, b = (i + 3) % n;
      const ax = px[i] - px[a], az = pz[i] - pz[a], bx = px[b] - px[i], bz = pz[b] - pz[i];
      const cross = ax * bz - az * bx;
      const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), lc = Math.hypot(px[b] - px[a], pz[b] - pz[a]);
      this.samples[i].lineCurv = (2 * Math.abs(cross)) / Math.max(1e-6, la * lb * lc);
    }
  }

  // Wie schnell kann ein Basis-Auto an jeder Stelle fahren? (Kurventempo + Bremspunkte)
  #speedProfile() {
    const st = BASE_CAR_STATS, n = this.samples.length;
    const v = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const k = this.samples[i].lineCurv;
      const denom = k - st.grip * st.aero;
      v[i] = denom <= 0 ? st.maxSpeed * 1.3 : Math.min(st.maxSpeed * 1.3, Math.sqrt(st.grip / denom));
    }
    // Bremsweg: Bremse wird mit Abtrieb stärker (wie in CarPhysics), mit Sicherheitsreserve
    const decelAt = (sp) => (st.brakeDecel * 0.6 * Math.sqrt(1 + st.aero * sp * sp) + st.drag * sp * sp + st.rolling) * 0.85;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = n - 1; i >= 0; i--) {
        const nx = v[(i + 1) % n];
        v[i] = Math.min(v[i], Math.sqrt(nx * nx + 2 * decelAt(nx) * this.ds));
      }
    }
    this.speedProfile = v;
  }

  // DRS-Zonen: lange Geraden. Erkennungspunkt 80 m vor der Zone.
  #drsZones() {
    const n = this.samples.length, straight = this.samples.map((s) => s.lineCurv < 1 / 450);
    const start = straight.findIndex((x) => !x);
    this.drsZones = [];
    let run = null;
    for (let k = 1; k <= n; k++) {
      const i = (start + k) % n;
      if (straight[i] && k < n) run ??= { from: k };
      else if (run) {
        const len = (k - run.from) * this.ds;
        if (len > 300) {
          const from = ((start + run.from) * this.ds + 40) % this.length;
          this.drsZones.push({ from, to: (from + len - 110 + this.length) % this.length, detect: (from - 80 + this.length) % this.length });
        }
        run = null;
      }
    }
  }

  inDrsZone(s) {
    return this.drsZones.some((z) => (z.from < z.to ? s >= z.from && s <= z.to : s >= z.from || s <= z.to));
  }

  // Zieltempo an Position s (ein Stück vorausschauen, damit rechtzeitig gebremst wird)
  targetSpeed(s, speed = 0, gripFactor = 1) {
    const i = Math.round((s + 4 + speed * 0.12) / this.ds);
    return this.speedProfile[((i % this.samples.length) + this.samples.length) % this.samples.length] * Math.sqrt(gripFactor);
  }

  // Flaggen: gelbe Leuchtstreifen an den Leitplanken (VSC), null = normal
  setFlag(flag) {
    const m = this.barrierMat;
    if (!m || (!flag && !this.flagBase)) return;
    if (!this.flagBase) this.flagBase = { e: m.emissive.clone(), i: m.emissiveIntensity, map: m.emissiveMap };
    if (flag === 'yellow') {
      m.emissive.set('#ffcc00');
      m.emissiveMap = m.map;
      m.emissiveIntensity = 0.9;
    } else {
      m.emissive.copy(this.flagBase.e);
      m.emissiveIntensity = this.flagBase.i;
      m.emissiveMap = this.flagBase.map;
      this.flagBase = null;
    }
    m.needsUpdate = true;
  }

  // Nasse Straße glänzt, nachts leuchten die Neon-Streifen der Leitplanken
  // Nässe 0..1 (Strecke trocknet langsam ab)
  setWetness(k) {
    if (!this.roadMat) return;
    this.wetK = k;
    // Ultra: nasser Asphalt spiegelt stärker (Himmel und Lichter glänzen auf der Straße)
    // (nicht zu glatt: sonst spiegelt der helle Regenhimmel die ganze Straße weiß wie Eis)
    this.roadMat.roughness = 0.92 - (this.shinyWet ? 0.52 : 0.42) * k;
    this.roadMat.metalness = (this.shinyWet ? 0.06 : 0.08) * k;
    const d = this.shinyWet ? 0.68 : 0.584;
    this.roadMat.color.setRGB(1 - d * k, 1 - (d - 0.02) * k, 1 - (d - 0.05) * k);
    // Wasser füllt die Rillen im Asphalt: Oberfläche wird glatter (sonst spiegeln die Rillen als Wellen-Streifen)
    const ns = this.roadMat.normalScale;
    if (ns) {
      if (this.nsVec !== ns) { this.nsVec = ns; this.nsBase = ns.x; }   // Ultra ersetzt den Vektor -> neu merken
      ns.setScalar(this.nsBase * (1 - 0.8 * k));
    }
    // Pfützen (Ultra-Asphalt liest diesen Wert) + nasse, glänzende Curbs
    (this.wetU ||= { value: 0 }).value = k;
    const c = this.curbMat;
    if (c) {
      if (c.userData.dryRough === undefined || c.userData.dryMap !== c.map) { c.userData.dryRough = c.roughness; c.userData.dryMap = c.map; c.userData.dryCol = c.color.clone(); }
      c.roughness = c.userData.dryRough * (1 - 0.6 * k);
      c.color.copy(c.userData.dryCol).multiplyScalar(1 - 0.18 * k);
    }
  }

  setConditions({ wet = false, night = false } = {}) {
    this.setWetness(wet ? 1 : 0);
    if (this.barrierMat) {
      this.barrierMat.emissive.set(night ? '#ffffff' : '#000000');
      this.barrierMat.emissiveMap = night ? this.barrierMat.map : null;
      this.barrierMat.emissiveIntensity = night ? 0.6 : 0;
      this.barrierMat.needsUpdate = true;
    }
  }

  at(i) {
    const n = this.samples.length;
    return this.samples[((i % n) + n) % n];
  }

  // Position auf der Strecke bei Distanz s (Meter ab Startlinie)
  pointAt(s) {
    const f = (((s % this.length) + this.length) % this.length) / this.ds;
    const i = Math.floor(f), t = f - i;
    const a = this.at(i), b = this.at(i + 1);
    const tangent = a.tangent.clone().lerp(b.tangent, t).normalize();
    const pos = a.pos.clone().lerp(b.pos, t);
    if (this.hasHeights) pos.y = a.h * (1 - t) + b.h * t;   // Rampen/Brücken
    return { pos, tangent, side: new THREE.Vector3(-tangent.z, 0, tangent.x) };
  }

  // Projiziert eine Weltposition auf die Strecke. `hint` = letzter Index (schnelle lokale Suche).
  project(pos, hint = null) {
    const n = this.samples.length;
    let best = -1, bestD = Infinity;
    const range = hint == null ? [0, n] : [hint - 40, hint + 40];
    for (let k = range[0]; k < range[1]; k++) {
      const smp = this.at(k);
      const d = (smp.pos.x - pos.x) ** 2 + (smp.pos.z - pos.z) ** 2;
      if (d < bestD) { bestD = d; best = smp.i; }
    }
    const smp = this.samples[best];
    const dx = pos.x - smp.pos.x, dz = pos.z - smp.pos.z;
    const along = dx * smp.tangent.x + dz * smp.tangent.z;
    const offset = dx * smp.side.x + dz * smp.side.z;
    const s = (smp.s + along + this.length) % this.length;
    return { index: best, s, offset, sample: smp };
  }

  surfaceAt(proj) {
    const o = Math.abs(proj.offset);
    if (o <= this.halfWidth) return 'road';
    if (o <= this.halfWidth + CURB_WIDTH && proj.sample.curb) return 'curb';
    if (proj.sample.gravel === Math.sign(proj.offset)) return 'gravel';
    return 'grass';
  }

  // Abstand vom Kurven-Innenrand, ab dem Kies beginnt
  get curbOuter() {
    return this.halfWidth + CURB_WIDTH;
  }

  wallFor(proj) {
    return proj.offset >= 0 ? proj.sample.wallPlus : proj.sample.wallMinus;
  }

  // ------------------------------------------------------------ 3D-Teile bauen

  // Erzeugt ein Band entlang der Strecke zwischen zwei seitlichen Abständen.
  ribbon(indices, offA, offB, y, vScale, closed) {
    const pos = [], uv = [], idx = [];
    const list = closed ? [...indices, indices[0]] : indices;
    list.forEach((i, k) => {
      const smp = this.at(i);
      const a = typeof offA === 'function' ? offA(smp) : offA;
      const b = typeof offB === 'function' ? offB(smp) : offB;
      const ya = (typeof y === 'function' ? y(smp, 0) : y) + smp.h;
      const yb = (typeof y === 'function' ? y(smp, 1) : y) + smp.h;
      pos.push(smp.pos.x + smp.side.x * a, ya, smp.pos.z + smp.side.z * a);
      pos.push(smp.pos.x + smp.side.x * b, yb, smp.pos.z + smp.side.z * b);
      const v = (closed && k === list.length - 1 ? this.length : smp.s) / vScale;
      uv.push(0, v, 1, v);
      if (k > 0) {
        const p = (k - 1) * 2;
        idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // Auf Bergstrecken: Normale direkt aus der Steigung (aus den langen, schmalen Dreiecken berechnet
    // schwankt sie von Reihe zu Reihe – auf nasser, glänzender Straße sieht man das als Querstreifen)
    if (this.hasHeights && typeof y !== 'function') {
      const nrm = g.attributes.normal;
      list.forEach((i, k) => {
        const smp = this.at(i), sl = smp.slope || 0;
        const nx = -smp.tangent.x * sl, nz = -smp.tangent.z * sl, len = Math.hypot(nx, 1, nz);
        nrm.setXYZ(k * 2, nx / len, 1 / len, nz / len);
        nrm.setXYZ(k * 2 + 1, nx / len, 1 / len, nz / len);
      });
    }
    return g;
  }

  #all() {
    return this.samples.map((s) => s.i);
  }

  #buildRoad() {
    const tex = asphaltTexture();
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2 });
    this.roadMat = mat;
    const road = new THREE.Mesh(this.ribbon(this.#all(), this.halfWidth, -this.halfWidth, 0.06, 14, true), mat);
    road.receiveShadow = true;
    road.name = 'Road';
    this.group.add(road);
  }

  #buildCurbs() {
    const mat = new THREE.MeshStandardMaterial({ map: curbTexture(), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3 });
    this.curbMat = mat;
    const n = this.samples.length;
    // zusammenhängende Abschnitte mit Curbs finden
    const start = this.samples.findIndex((s) => !s.curb);
    let run = [];
    const flush = () => {
      if (run.length > 2) {
        for (const sign of [1, -1]) {
          const a = this.halfWidth * sign, b = (this.halfWidth + CURB_WIDTH) * sign;
          const geo = this.ribbon(run, sign > 0 ? b : a, sign > 0 ? a : b, (smp, edge) => 0.08 + (edge === (sign > 0 ? 0 : 1) ? 0.06 : 0), 5, false);
          const m = new THREE.Mesh(geo, mat);
          m.receiveShadow = true;
          this.group.add(m);
        }
      }
      run = [];
    };
    for (let k = 0; k <= n; k++) {
      const smp = this.at(start + k);
      if (smp.curb && k < n) run.push(smp.i);
      else flush();
    }
  }

  #buildBarriers() {
    const tex = barrierTexture();
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide });
    // Rückseite der Mauer (von außerhalb der Strecke): schlichter Beton statt spiegelverkehrter Werbung.
    // aToTrack = Richtung von der Mauer zur Strecke; steht die Kamera auf der anderen Seite -> Beton.
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aToTrack; varying vec2 vToTrack; varying vec3 vWallW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvToTrack = aToTrack; vWallW = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vToTrack; varying vec3 vWallW;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          if (dot(cameraPosition.xz - vWallW.xz, vToTrack) < 0.0) diffuseColor.rgb = vec3(0.36, 0.36, 0.35);`);
    };
    mat.customProgramCacheKey = () => 'barrierBack';
    this.barrierMat = mat;
    const H = 1.2;
    for (const sign of [1, -1]) {
      const off = (smp) => (sign > 0 ? smp.wallPlus : -smp.wallMinus);
      // vertikales Band: gleicher Abstand, unterschiedliche Höhe
      const pos = [], uv = [], idx = [];
      const list = [...this.#all(), 0];
      list.forEach((i, k) => {
        const smp = this.at(i);
        const o = off(smp);
        const x = smp.pos.x + smp.side.x * o, z = smp.pos.z + smp.side.z * o;
        pos.push(x, smp.h, z, x, smp.h + H, z);
        // auf einer Seite Textur umdrehen, damit Schrift von der Strecke aus lesbar ist
        const u = (k === list.length - 1 ? this.length : smp.s) / 12 * (sign > 0 ? -1 : 1);
        uv.push(u, 0, u, 1);
        if (k > 0) {
          const p = (k - 1) * 2;
          idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      const tt = [];
      list.forEach((i) => { const smp = this.at(i); tt.push(-sign * smp.side.x, -sign * smp.side.z, -sign * smp.side.x, -sign * smp.side.z); });
      g.setAttribute('aToTrack', new THREE.Float32BufferAttribute(tt, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    }
  }

  // Ideallinie zum Einblenden (grün = Gas, gelb = Rollen, rot = Bremsen)
  buildRacingLineMesh() {
    // Ideallinie wie in echten Rennspielen: halbdurchsichtiges Band mit Pfeilen (Chevrons),
    // grün = Gas, gelb = vom Gas gehen, rot = bremsen. Weiche Ränder, direkt vor der Kamera ausgeblendet.
    const n = this.samples.length, v = this.speedProfile;
    const pos = [], col = [], uv = [], idx = [];
    const c = new THREE.Color();
    for (let k = 0; k <= n; k++) {
      const i = k % n, smp = this.samples[i];
      const ahead = v[(i + 6) % n];
      const braking = v[i] - ahead > 0.6, coast = v[i] - ahead > 0.1;
      c.set(braking ? '#ff2a4a' : coast ? '#ffd23d' : '#2bff88');
      for (const w of [-0.7, 0.7]) {
        const o = smp.line + w;
        pos.push(smp.pos.x + smp.side.x * o, 0.1 + smp.h, smp.pos.z + smp.side.z * o);
        col.push(c.r, c.g, c.b);
        uv.push(w / 0.7, k === n ? this.length : smp.s);
      }
      if (k > 0) { const p = (k - 1) * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, vertexColors: true,
      vertexShader: `varying vec3 vC; varying vec2 vUv; varying float vD;
        void main(){ vC = color; vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying vec2 vUv; varying float vD;
        void main(){
          float x = abs(vUv.x);
          float edge = 1.0 - smoothstep(0.55, 1.0, x);
          float ch = fract(vUv.y / 2.4 + x * 0.32);
          float chev = smoothstep(0.0, 0.06, ch) * (1.0 - smoothstep(0.3, 0.38, ch));
          float a = edge * (0.16 + 0.46 * chev);
          a *= smoothstep(3.0, 11.0, vD) * (1.0 - smoothstep(150.0, 260.0, vD));
          if (a < 0.004) discard;
          gl_FragColor = vec4(vC, a);
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(g, mat);
    m.name = 'RacingLine';
    return m;
  }

  #buildStartLine() {
    const p = this.pointAt(0);
    const geo = new THREE.PlaneGeometry(this.layout.width, 2.5);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ map: checkerTexture(16, 2), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4 });
    const line = new THREE.Mesh(geo, mat);
    line.position.copy(p.pos).setY(0.075 + this.heightAt(0));
    line.rotation.y = Math.atan2(p.tangent.x, p.tangent.z);
    line.receiveShadow = true;
    this.group.add(line);
  }
}
