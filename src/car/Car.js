import * as THREE from 'three';
import { BASE_CAR_STATS, TEAMS } from '../config.js?v=20261229103805';
import { CarPhysics } from './CarPhysics.js?v=20261229103805';
import { createCarModel, bakeStatic } from './CarModel.js?v=20261229103805';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Werte eines Autos aus Team-Multiplikatoren und Tuning/Bau-Boni zusammenrechnen.
// bonus: { speed, accel, grip, aero, brake, ers, surface } als Multiplikatoren (1 = neutral)
export function computeStats(teamId, bonus = {}) {
  const t = TEAMS[teamId]?.stats || { speed: 1, accel: 1, grip: 1 };
  const b = { speed: 1, accel: 1, grip: 1, aero: 1, brake: 1, ers: 1, surface: 1, ...bonus };
  return {
    ...BASE_CAR_STATS,
    maxSpeed: BASE_CAR_STATS.maxSpeed * t.speed * b.speed,
    acceleration: BASE_CAR_STATS.acceleration * t.accel * b.accel,
    grip: BASE_CAR_STATS.grip * t.grip * b.grip,
    aero: BASE_CAR_STATS.aero * b.aero,
    brakeDecel: BASE_CAR_STATS.brakeDecel * b.brake,
    ers: b.ers,
    surface: b.surface,
  };
}

const ERS_DRAIN = 0.16;      // pro Sekunde beim Boosten
const ERS_HARVEST = 0.11;    // pro Sekunde Vollbremsung

// Ein Auto im Spiel: 3D-Modell + Physik + Fahrer (Spieler oder KI).
// Der `controller` muss nur update(car, dt) -> { throttle, brake, steer, drs, boost } anbieten.
// Durchschnittsfarbe einer Textur (Reifen, Carbon): das Auto in der Ferne hat keine Texturen mehr
const tones = new WeakMap();
function mapTone(map) {
  if (!tones.has(map)) {
    const c = new THREE.Color(1, 1, 1);
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 8; const x = cv.getContext('2d', { willReadFrequently: true });
      x.drawImage(map.image, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0, a = 0;
      for (let i = 0; i < d.length; i += 4) { const w = d[i + 3] / 255; r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; a += w; }
      if (a > 1) c.setRGB(r / a / 255, g / a / 255, b / a / 255, map.colorSpace === THREE.SRGBColorSpace ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace);
    } catch { /* Bild noch nicht geladen: Farbe bleibt */ }
    tones.set(map, c);
  }
  return tones.get(map);
}
const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
// Punkte auf ein grobes Raster ziehen und zusammengefallene oder doppelte Dreiecke weglassen
function shadowShape(geo, cell = 0.12) {
  const p = geo.attributes.position, ids = new Map(), pos = [], idx = [], seen = new Set(), t = [0, 0, 0];
  for (let i = 0; i < p.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const x = Math.round(p.getX(i + k) / cell), y = Math.round(p.getY(i + k) / cell), z = Math.round(p.getZ(i + k) / cell), key = `${x},${y},${z}`;
      let id = ids.get(key); if (id === undefined) { id = pos.length / 3; ids.set(key, id); pos.push(x * cell, y * cell, z * cell); }
      t[k] = id;
    }
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
    const m = Math.min(...t), r = t.indexOf(m), key = `${m},${t[(r + 1) % 3]},${t[(r + 2) % 3]}`; if (seen.has(key)) continue;
    seen.add(key); idx.push(t[0], t[1], t[2]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.userData.voll = p.count / 3; return g;
}

export class Car {
  constructor({ teamId, livery, controller, track, stats, name, model: modelOpts, bare = false }) {
    this.id = (Car.nextId = (Car.nextId || 0) + 1);
    this.teamId = teamId;
    this.team = TEAMS[teamId] || { name: name || 'Team', short: 'YOU', colors: livery, number: 7 };
    this.name = name || this.team.name;
    this.track = track;
    this.controller = controller;
    this.physics = new CarPhysics(stats || computeStats(teamId));
    // bare: ohne F1-Karosserie (Polizei, Straßenautos bekommen gleich ihre eigene)
    const model = bare ? { root: new THREE.Group(), parts: {}, materials: {} } : bakeStatic(createCarModel(livery || this.team.colors, modelOpts || { number: this.team.number, text: this.team.name }));
    this.livery = livery || this.team.colors;
    this.object = new THREE.Group();
    this.body = model.root;
    this.object.add(this.body);
    this.parts = model.parts;
    this.materials = model.materials;
    this.wheelSpin = 0;
    this.controls = { throttle: 0, brake: 0, steer: 0 };
    this.proj = null;
    this.frozen = true;
    // DRS / ERS
    this.ers = 1;
    this.ersActive = false;
    this.drsOpen = false;
    this.drsAvailable = false;
    this.inDrsZone = false;
    this.flap = 0;
    this.#brakeDiscs();
    // Aufkleber (Nummer/Name) – aus der Ferne unsichtbar, also nicht zeichnen
    this.decals = [];
    this.body.traverse((o) => { if (o.isMesh && o.material.map && o.material.transparent) this.decals.push(o); });
    this.lodLevel = 0;
  }

  // Detailstufe nach Entfernung zur Kamera.
  // Nah: volles Modell (~30 Teile). Ab ~30 m: ein einziges zusammengefasstes Teil (gleiche Form und Farben)
  // – spart pro Auto fast 30 Zeichen-Aufträge (und das im Bild, im Schatten und in der Umgebungsverdeckung).
  // Mit kleinem Puffer, damit ein Auto an der Grenze nicht ständig hin- und herspringt.
  lod(camPos) {
    const d2 = this.object.position.distanceToSquared(camPos);
    const near = this.lodLevel === 2 ? 26 : 30, far = this.lodLevel === 2 ? 30 : 34;
    const level = d2 < near * near ? 0 : d2 < far * far || this.isPlayer || this.noFarLod ? 1 : 2;
    if (level === this.lodLevel) return;
    this.lodLevel = level;
    for (const d of this.decals) d.visible = level === 0;
    if (level === 2 && !this.far) this.far = this.#buildFar();
    if (this.far) { this.far.visible = level === 2; this.body.visible = level !== 2; }
  }

  prepareLod() {
    if (this.far || this.noFarLod || this.isPlayer) return;
    this.far = this.#buildFar();
    if (this.far) this.far.visible = this.lodLevel === 2;
  }

  #buildFar() {
    try {
      this.body.updateMatrixWorld(true);
      const inv = this.body.matrixWorld.clone().invert(), m = new THREE.Matrix4(), col = new THREE.Color();
      const geos = [];
      this.body.traverse((o) => {
        if (!o.isMesh || o.userData.holo) return;
        const mat = Array.isArray(o.material) ? o.material[0] : o.material;
        if (!mat || mat.transparent || mat.visible === false) return;
        let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        const vc = mat.vertexColors ? g.attributes.color : null;   // Farben, die schon in den Punkten stecken (Teamfarben)
        for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
        if (!g.attributes.normal) g.computeVertexNormals();
        g.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
        col.copy(mat.color || col.set('#888888')); if (mat.map) col.multiply(mapTone(mat.map));
        const n = g.attributes.position.count, c = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { c[i * 3] = col.r * (vc ? vc.getX(i) : 1); c[i * 3 + 1] = col.g * (vc ? vc.getY(i) : 1); c[i * 3 + 2] = col.b * (vc ? vc.getZ(i) : 1); }
        g.setAttribute('color', new THREE.BufferAttribute(c, 3));
        g.morphAttributes = {};
        geos.push(g);
      });
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) return null;
      // glänzender Lack (mit Klarlack in Ultra), damit der Wechsel nah/fern nicht auffällt
      const mat = this.ultraFar
        ? new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.08 })
        : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.28 });
      const mesh = new THREE.Mesh(merged, mat);
      // Schatten in der Ferne: vereinfachte Form (rund 10x weniger Dreiecke), im Bild selbst unsichtbar
      const sh = new THREE.Mesh(shadowShape(merged), SHADOW_ONLY); sh.castShadow = true; sh.receiveShadow = false; sh.name = 'CarFarShadow'; mesh.add(sh);
      mesh.castShadow = false;
      mesh.name = 'CarFar';
      mesh.matrixAutoUpdate = false;
      mesh.position.copy(this.body.position);
      mesh.updateMatrix();
      this.object.add(mesh);
      return mesh;
    } catch { this.noFarLod = true; return null; }
  }

  get color() {
    return this.team.colors.primary;
  }

  placeAt(s, lateral = 0) {
    const p = this.track.pointAt(s);
    const pos = p.pos.clone().addScaledVector(p.side, lateral);
    this.physics.reset(pos, Math.atan2(p.tangent.x, p.tangent.z));
    this.proj = this.track.project(pos);
    this.syncVisual(0);
  }

  resetToTrack() {
    this.placeAt(this.proj.s, this.track.at(this.proj.index).line || 0);
  }

  update(dt) {
    this.controls = this.controller.update(this, dt);
    if (this.frozen) this.controls = { throttle: 0, brake: 1, steer: this.controls.steer, hold: true };
    const c = this.controls, ph = this.physics;
    ph.isPlayerCar = this.isPlayer;

    // DRS: nur in der Zone, wenn freigegeben; Bremsen schließt ihn
    this.inDrsZone = this.track.inDrsZone(this.proj.s);
    if (!this.inDrsZone || c.brake > 0.2) this.drsOpen = false;
    else if (c.drs && this.drsAvailable) this.drsOpen = true;
    // ERS: Energie beim Bremsen sammeln, mit Boost verbrauchen
    this.ersActive = !!(c.boost && this.ers > 0.01 && c.throttle > 0 && !this.frozen);
    if (this.nitroMode) {
      // Nitro (Verfolgungsjagd): starker Schub, ca. 4 s voll; lädt nur langsam (Drift/Knapp-vorbei laden mehr)
      if (this.ersActive) this.ers = Math.max(0, this.ers - 0.25 * (this.nitroUse || 1) * dt); else this.ers = Math.min(1, this.ers + 0.025 * dt);
      ph.boostFactor = this.ersActive ? 1 + 0.28 * (this.nitroPow || 1) : 1;
      ph.accelBoost = this.ersActive ? 1 + 0.9 * (this.nitroPow || 1) : 1;
      ph.dragFactor = 1;
      this.physics.surface = 'road';
      this.proj = this.physics.step(dt, c, this.track, this.proj) || this.proj;
      return;
    }
    if (this.ersActive) this.ers = Math.max(0, this.ers - ERS_DRAIN * dt / (ph.stats.ers || 1));
    else this.ers = Math.min(1, this.ers + (c.brake * ERS_HARVEST + (c.throttle ? 0 : 0.015)) * dt * (ph.stats.ers || 1));

    // Windschatten (slipstream 0..1, von außen berechnet) und Raketenstart (launchBoost = Sekunden)
    const slip = this.slipstream || 0;
    if (this.launchBoost > 0) this.launchBoost -= dt;
    ph.boostFactor = 1 + (this.drsOpen ? 0.05 : 0) + (this.ersActive ? 0.035 * (ph.stats.ers || 1) : 0) + slip * 0.035;
    ph.accelBoost = (this.ersActive ? 1 + 0.35 * (ph.stats.ers || 1) : 1) * (this.launchBoost > 0 ? 1.3 : 1);
    ph.dragFactor = (this.drsOpen ? 0.72 : 1) * (1 - slip * 0.3);
    // Schaden am Frontflügel: weniger Höchsttempo (Luftwiderstand) – Haftung wird in Game abgezogen
    if (this.damage) ph.boostFactor -= this.damage * 0.035;

    this.physics.surface = this.track.surfaceAt(this.proj);
    this.proj = this.physics.step(dt, c, this.track, this.proj) || this.proj;
  }

  // Glühende Bremsscheiben: orange Ringe in den Felgen, nur sichtbar wenn heiß (kostet sonst nichts)
  #brakeDiscs() {
    // Radabdeckung (seit 2022) verdeckt die Scheibe: die Glut sieht man nur im schmalen Spalt zwischen Abdeckung und Felgenrand
    Car.discGeos ||= {};
    this.discMats = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: '#ff5a14', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.discs = [];
    this.heat = [0, 0];
    for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) {
      const w = this.parts[n];
      if (!w) continue;
      const front = n[6] === 'F' ? 0 : 1;
      const sx = Math.sign(w.position.x || 1);
      const box = new THREE.Box3().setFromObject(w);
      const rad = Math.round(Math.max(0.2, Math.min(0.45, (box.max.y - box.min.y) / 2)) * 100) / 100;
      const geo = Car.discGeos[rad] ||= new THREE.RingGeometry(rad * 0.6, rad * 0.675, 40).rotateY(Math.PI / 2);
      const m = new THREE.Mesh(geo, this.discMats[front]);
      const half = sx > 0 ? box.max.x - w.getWorldPosition(new THREE.Vector3()).x : w.getWorldPosition(new THREE.Vector3()).x - box.min.x;
      m.position.x = sx * (isFinite(half) && half > 0.05 && half < 0.4 ? half + 0.004 : 0.165);
      m.visible = false;
      m.renderOrder = 2;
      w.add(m);
      this.discs.push({ m, front });
    }
  }

  #heatDiscs(dt) {
    if (!this.discs?.length || !dt) return;
    const ph = this.physics, b = this.controls.brake || 0;
    const load = b * Math.min(1, Math.max(0, ph.speed) / 70);
    for (let i = 0; i < 2; i++) {
      // Vorne bremst stärker -> heißer; kühlt im Fahrtwind ab
      this.heat[i] = Math.max(0, Math.min(1, this.heat[i] + load * dt * (i ? 0.9 : 1.4) - dt * (0.18 + Math.max(0, ph.speed) * 0.004)));
      const h = this.heat[i];
      this.discMats[i].opacity = Math.min(0.85, Math.max(0, h - 0.15) * 1.1);
      this.discMats[i].color.setRGB(1, 0.18 + h * 0.22, 0.02 + h * 0.05);
    }
    for (const d of this.discs) d.m.visible = this.heat[d.front] > 0.17;
  }

  syncVisual(dt) {
    const ph = this.physics;
    this.#heatDiscs(dt);
    this.object.position.copy(ph.position);
    this.object.rotation.y = ph.yaw;
    // Neigung: Bremsen/Beschleunigen + Steigung der Fahrbahn (in Fahrtrichtung)
    const hill = ph.slope ? -Math.atan(ph.slope) * Math.sign(Math.cos(ph.yaw - (ph.trackYaw ?? ph.yaw)) || 1) : 0;
    const pitch = THREE.MathUtils.clamp(-ph.longAccel * 0.0012, -0.025, 0.02) + hill;
    const roll = THREE.MathUtils.clamp(ph.yawRate * ph.speed * 0.0006, -0.03, 0.03);
    const k = Math.min(1, dt * 8);
    if (ph.handbrakeOK || ph.weich) {   // Stadt-Autos: weiche Federung, die nachschaukelt
      const F = this.feder ||= { x: 0, z: 0, vx: 0, vz: 0 }, d = Math.min(dt, 1 / 30), cl = THREE.MathUtils.clamp, tx = cl(-ph.longAccel * 0.0036, -0.05, 0.045), tz = cl(ph.yawRate * ph.speed * 0.0021, -0.065, 0.065);
      if (ph.stoss > 2) { F.vx += (Math.random() - 0.5) * Math.min(1.1, ph.stoss * 0.07); F.vz += (Math.random() - 0.5) * Math.min(1.4, ph.stoss * 0.09); } ph.stoss = 0;
      F.vx += ((tx - F.x) * 95 - F.vx * 8.5) * d; F.vz += ((tz - F.z) * 80 - F.vz * 7.5) * d; F.x = cl(F.x + F.vx * d, -0.09, 0.09); F.z = cl(F.z + F.vz * d, -0.1, 0.1); this.body.rotation.x = F.x + hill; this.body.rotation.z = F.z;
    } else {
      this.body.rotation.x += (pitch - this.body.rotation.x) * k;
      this.body.rotation.z += (roll - this.body.rotation.z) * k;
    }
    this.body.position.y = ph.surface === 'curb' ? Math.sin(performance.now() * 0.09) * 0.012 * Math.min(1, ph.kmh / 80) : 0;
    this.wheelSpin += (ph.speed / 0.36) * dt;
    // Ultra: Felge + Reifenschrift verwischen bei Tempo (Drehwinkel während einer halben Bildzeit)
    if (this.wheelBlur) this.wheelBlur.value = Math.min(Math.PI * 2, (Math.abs(ph.speed) / 0.36) * (1 / 60) * 0.5);
    for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) {
      const w = this.parts[n];
      w.rotation.x = this.wheelSpin;
      if (n === 'Wheel_FL' || n === 'Wheel_FR') w.rotation.y = -ph.steer * 1.4;
    }
    // Kaputter Frontflügel: hängt schief nach unten und flattert bei Tempo
    const fw = this.parts.FrontWing;
    if (fw) {
      if (!fw.userData.base) fw.userData.base = { rx: fw.rotation.x, rz: fw.rotation.z, y: fw.position.y };
      const b = fw.userData.base, d = this.damage || 0;
      const flutter = d ? Math.sin(performance.now() * 0.045) * 0.012 * d * Math.min(1, ph.kmh / 150) : 0;
      fw.rotation.x = b.rx + d * 0.22 + flutter;
      fw.rotation.z = b.rz + d * 0.16;
      fw.position.y = b.y - d * 0.07;
    }
    // DRS-Klappe öffnet sich sichtbar
    this.flap += ((this.drsOpen ? 0.55 : 0) - this.flap) * Math.min(1, dt * 10);
    if (this.parts.RearWingFlap) this.parts.RearWingFlap.rotation.x = (this.parts.RearWingFlap.userData.baseRot || 0) + this.flap;
  }
}
