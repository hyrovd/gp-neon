import * as THREE from 'three';
import { ultraTreeParts } from './UltraTrees.js?v=20261228145448';
import { baueTribuenen, rasenLogos } from './Tribuene.js?v=20261228145448';
import { Boxengasse, boxenPlatz } from './Boxengasse.js?v=20261228145448';
import { buildUltraCrowd } from './UltraCrowd.js?v=20261228145448';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadModel } from '../utils/models.js?v=20261228145448';
import { gravelTexture, adTexture } from '../utils/textures.js?v=20261228145448';
import { an, stoff, prop, gummi, randErde, strasse } from './F1Foto.js?v=20261228145448';

// Streckenbauten aus blender/build_props.py automatisch entlang der Strecke platzieren:
// Start-Brücke, Boxengebäude, Tribünen mit Publikum, Kiesbetten, Reifenstapel, Werbetafeln, Flutlicht, Bäume.

// Muss zu den Maßen in blender/build_props.py passen
const GRANDSTAND = { length: 30, rows: 10, stepD: 0.8, stepH: 0.55, baseH: 1.0, depth: 12 };

const ADS = [
  ['APEX RUSH', '#FF2E88', '#ffffff', '#00E5FF'],
  ['TURBO COLA', '#d01030', '#ffffff', '#FFC83D'],
  ['PIXEL ENERGY', '#00a86b', '#ffffff', '#FFC83D'],
  ['HYPER FUEL', '#1d3cff', '#ffffff', '#FF2E88'],
  ['VOLTEX', '#8A2BE2', '#ffffff', '#00E5FF'],
  ['NEON TYRES', '#111111', '#FFC83D', '#FF2E88'],
  ['ZOOM', '#ff7a00', '#0A0E1A', '#ffffff'],
];

const CROWD_COLORS = ['#FF2E88', '#00E5FF', '#FFC83D', '#ffffff', '#DB0A40', '#FF8000', '#1634CB', '#00594F', '#222222', '#DC0000', '#C6CBD0'];

let props = null;
export async function loadProps() {
  if (!props) props = (await loadModel('props')).scene;
  return props;
}

// Teile eines Bauwerks mit gleichem Material zu EINER Form zusammenfassen (weniger Zeichen-Aufträge:
// eine Tribüne hatte z. B. 8 Teile -> 8 Aufträge je Bereich, jetzt nur noch so viele wie Materialien)
function mergeByMaterial(meshes) {
  const groups = new Map();
  for (const m of meshes) {
    if (Array.isArray(m.material)) { groups.set(Symbol(), [m]); continue; }
    const k = m.material.uuid;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(m);
  }
  const out = [];
  for (const list of groups.values()) {
    if (list.length === 1) { out.push(list[0]); continue; }
    try {
      const geos = list.map((m) => {
        const g = m.geometry.clone();
        if (m.local) g.applyMatrix4(m.local);
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
        g.morphAttributes = {};
        return g.index ? g : g;
      });
      const allIdx = geos.every((g) => g.index), noIdx = geos.every((g) => !g.index);
      const fixed = allIdx || noIdx ? geos : geos.map((g) => (g.index ? g.toNonIndexed() : g));
      const keys = (g) => Object.keys(g.attributes).sort().join();
      if (!fixed.every((g) => keys(g) === keys(fixed[0]))) throw new Error('attr');
      const merged = mergeGeometries(fixed, false);
      if (!merged) throw new Error('merge');
      out.push({ geometry: merged, material: list[0].material, local: null });
    } catch { out.push(...list); }
  }
  return out;
}

// Objekte in Bereiche (Raster) aufteilen
function chunk(items, posOf, size = 260) {
  const cells = new Map();
  for (const it of items) {
    const p = posOf(it);
    const key = Math.floor(p.x / size) + ',' + Math.floor(p.z / size);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(it);
  }
  return [...cells.values()];
}

export class TrackDecor {
  constructor(track, opts = {}) {
    this.track = track;
    this.scenery = opts.scenery || null;   // Landschaft bestimmt, welche Bäume passen
    this.ultra = !!opts.ultra;
    this.q = opts.quality || 'high'; this.licht = { night: !!opts.night, dark: !!opts.dark };
    // echte Menschen auf nahen Tribünen: Ultra immer, Hoch nur am Computer (Handys sparen)
    this.echt = this.ultra || (this.q === 'high' && !matchMedia('(pointer: coarse)').matches);
    this.group = new THREE.Group();
    this.group.name = 'Decor';
    this.occupied = [];        // belegte Flächen: { x, z, r }
    this.grandstands = [];     // Positionen für Publikums-Sound und Jubel
    this.crowds = [];
    this.startLights = [];
    this.time = 0;

    // Tunnel freihalten (dort kommen keine Tribünen, Bäume oder Schilder hin)
    const tun = track.layout.tunnel;
    if (tun) {
      for (let s = tun[0] * track.length - 20; s < tun[1] * track.length + 20; s += 8) {
        for (const sign of [1, -1]) this.occupy(this.besideTrack(s, sign, 6).pos, 14);
      }
    }
    // Follower City: Inseln freihalten (dort stehen die Häuser aus Blender)
    for (const [x, z, r] of track.layout.islands || []) this.occupy(new THREE.Vector3(x, 0, z), r);
    this.#fotos();
    this.#gantry();
    this.#pitBuilding();
    this.#grandstands();
    this.#gravel();
    this.#tireWalls();
    this.#billboards();
    this.#floodlights();
    this.#trees();
  }

  // ------------------------------------------------------------ Hilfen

  // Echte Fotos auf Fahrbahn, Curbs und Mauern (Ultra hat eigenen Asphalt und eigene Curbs)
  #fotos() {
    if (!an()) return; const tr = this.track;
    if (!this.ultra) { strasse(tr); stoff(tr.curbMat, 'beton', { m: 1.7, k: 0.6, r: 0.8, glanz: false }); }
    stoff(tr.barrierMat, 'beton', { m: 3, k: 0.85, r: 0.9 });
    if (!this.scenery || ['park', 'coast', 'mountain'].includes(this.scenery)) { const e = randErde(tr); if (e) this.group.add(e); }
  }

  prop(name) {
    const src = props.getObjectByName(name);
    const o = src.clone(true);
    o.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        if (!Array.isArray(m.material)) m.material = prop(m.material);
      }
    });
    return o;
  }

  // Position neben der Strecke: s = Streckenmeter, sign = Seite (+1/-1), extra = Abstand hinter der Leitplanke
  besideTrack(s, sign, extra) {
    const p = this.track.pointAt(s);
    const proj = this.track.project(p.pos);
    const wall = sign > 0 ? proj.sample.wallPlus : proj.sample.wallMinus;
    const pos = p.pos.clone().addScaledVector(p.side, sign * (wall + extra));
    const face = p.side.clone().multiplyScalar(-sign); // Vorderseite schaut zur Strecke
    return { pos, yaw: Math.atan2(face.x, face.z), tangent: p.tangent };
  }

  // Ist an dieser Stelle Platz? (kein anderes Streckenstück und kein anderes Bauwerk zu nah)
  isFree(points, margin = 4) {
    // auf Strecken mit Höhen: nichts neben Rampen/Hochstraßen bauen (stünde sonst in der Luft oder darunter)
    if (this.track.hasHeights && points.some((pt) => this.track.project(pt).sample.h > 1.5)) return false;
    for (const pt of points) {
      const pr = this.track.project(pt);
      if (Math.abs(pr.offset) < this.track.layout.wallDistance + margin) return false;
      for (const o of this.occupied) if (Math.hypot(pt.x - o.x, pt.z - o.z) < o.r) return false;
    }
    return true;
  }

  // Grundriss-Punkte eines Bauteils (Länge entlang lokal X, Tiefe nach lokal -Z)
  footprint(pos, yaw, length, depth) {
    const pts = [];
    const ax = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const back = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    for (const fx of [-0.5, 0, 0.5]) for (const fz of [0, 0.5, 1]) {
      pts.push(pos.clone().addScaledVector(ax, fx * length).addScaledVector(back, fz * depth));
    }
    return pts;
  }

  occupy(pos, r) {
    this.occupied.push({ x: pos.x, z: pos.z, r });
  }

  place(obj, pos, yaw) {
    obj.position.copy(pos);
    obj.rotation.y = yaw;
    this.group.add(obj);
    return obj;
  }

  // Viele gleiche Objekte effizient zeichnen: ein Draw-Call je Material UND je Bereich der Strecke.
  // Bereiche außerhalb des Bildes werden von Three.js gar nicht gezeichnet (Frustum Culling).
  instance(name, transforms, { shadows = true, parts = null, cell = 0, tint = false } = {}) {
    const meshes = [];
    if (parts) meshes.push(...parts);
    else {
      const src = props.getObjectByName(name);
      src.updateMatrixWorld(true);
      const inv = src.matrixWorld.clone().invert();
      src.traverse((m) => { if (m.isMesh) meshes.push({ geometry: m.geometry, material: prop(m.material), local: inv.clone().multiply(m.matrixWorld) }); });
      meshes.splice(0, meshes.length, ...mergeByMaterial(meshes));
    }
    const up = new THREE.Vector3(0, 1, 0);
    for (const cellItems of (cell ? chunk(transforms, (t) => t.pos, cell) : [transforms])) {
      const cell = cellItems;
      for (const m of meshes) {
        const inst = new THREE.InstancedMesh(m.geometry, m.material, cell.length);
        cell.forEach((t, i) => {
          const mat = new THREE.Matrix4().compose(t.pos, new THREE.Quaternion().setFromAxisAngle(up, t.yaw), new THREE.Vector3().setScalar(t.scale || 1));
          inst.setMatrixAt(i, m.local ? mat.multiply(m.local) : mat);
        });
        if (tint) {
          const c = new THREE.Color();
          cell.forEach((t, i) => { const a = Math.sin(t.pos.x * 0.13 + t.pos.z * 0.07), b = Math.sin(t.pos.x * 0.31 - t.pos.z * 0.19); inst.setColorAt(i, c.setRGB(0.9 + a * 0.1 + b * 0.08, 0.94 + b * 0.1, 0.82 + a * 0.12)); });
        }
        inst.computeBoundingSphere();
        inst.castShadow = shadows;
        inst.receiveShadow = true;
        if (m.customDepthMaterial) inst.customDepthMaterial = m.customDepthMaterial;
        this.group.add(inst);
        if (m.far) {
          // Fern-Version für diesen Bereich (gleiche Plätze und Farben), umgeschaltet nach Kamera-Abstand
          const far = new THREE.InstancedMesh(m.far, m.material, cell.length);
          far.instanceMatrix.copy(inst.instanceMatrix);
          if (inst.instanceColor) far.instanceColor = inst.instanceColor;
          far.computeBoundingSphere();
          far.castShadow = shadows; far.receiveShadow = true;
          if (m.customDepthMaterial) far.customDepthMaterial = m.customDepthMaterial;
          far.visible = false;
          this.group.add(far);
          const c = new THREE.Vector3();
          cell.forEach((t) => c.add(t.pos));
          c.divideScalar(cell.length);
          let r = 0;
          cell.forEach((t) => { r = Math.max(r, Math.hypot(t.pos.x - c.x, t.pos.z - c.z)); });
          (this.treeLod ||= []).push({ near: inst, far, c, r });
        }
      }
    }
  }

  // ------------------------------------------------------------ Bauwerke

  #gantry() {
    const p = this.track.pointAt(0);
    const g = this.prop('Gantry');
    const face = p.tangent.clone().negate(); // Lichter schauen den ankommenden Autos entgegen
    this.place(g, p.pos, Math.atan2(face.x, face.z));
    // Schriftzug vorne und hinten
    const tex = adTexture('APEX RUSH  ·  START / ZIEL', '#0A0E1A', '#ffffff', '#FF2E88');
    for (const side of [1, -1]) {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(40, 1.15), new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.35 }));
      banner.position.set(0, 8.4, side * 0.66);
      if (side < 0) banner.rotation.y = Math.PI;
      g.add(banner);
    }
    for (let i = 1; i <= 5; i++) {
      const l = this.prop(`StartLight_${i}`);
      l.traverse((m) => {
        if (m.isMesh) m.material = new THREE.MeshStandardMaterial({ color: '#2a0508', emissive: '#ff1020', emissiveIntensity: 0, roughness: 0.3 });
      });
      g.add(l);
      this.startLights.push(l);
    }
    this.occupy(p.pos, 8);
  }

  setStartLights(count) {
    this.startLights.forEach((l, i) => l.traverse((m) => {
      if (m.isMesh) m.material.emissiveIntensity = i < count ? 4 : 0;
    }));
  }

  #pitBuilding() {
    // Boxengebäude an der Start-Ziel-Geraden, gegenüber den Tribünen
    const sign = -1;
    const { pos, yaw } = this.besideTrack(150, sign, 10);
    if (this.q !== 'low' && boxenPlatz(this.track)) {
      this.boxen = new Boxengasse(this.track, this, { quality: this.q, ...this.licht }); this.group.add(this.boxen.group);
      const c = Math.cos(yaw), s = Math.sin(yaw); for (let x = -72; x <= 88; x += 16) for (const z of [-6, -30, -54]) this.occupy(new THREE.Vector3(pos.x + c * x + s * z, 0, pos.z - s * x + c * z), 17);
      return;
    }
    this.place(this.prop('PitBuilding'), pos, yaw);
    this.occupy(pos.clone(), 40);
    // Boxengasse (Asphalt zwischen Leitplanke und Garagen)
    const tr = this.track;
    const idx = [];
    for (let s = 105; s <= 200; s += tr.ds) idx.push(Math.round(s / tr.ds));
    const geo = tr.ribbon(idx, (smp) => -(smp.wallMinus + 0.3), (smp) => -(smp.wallMinus + 10), 0.03, 14, false);
    const lane = new THREE.Mesh(geo, stoff(new THREE.MeshStandardMaterial({ color: '#2b2d33', roughness: 0.9 }), 'asphaltAlt', { m: 6, natur: true, eigen: 0.4 }));
    lane.receiveShadow = true;
    this.group.add(lane);
  }

  #grandstands() {
    const tr = this.track;
    const L = GRANDSTAND.length + 1;
    const spots = [];
    // Lange Reihe an der Start-Ziel-Geraden
    for (let s = -L * 1.5; s < 420; s += L) spots.push({ s, sign: 1 });
    // An jeder engen Kurve eine Tribüne auf der Außenseite
    let last = -1e9;
    tr.samples.forEach((smp) => {
      if (Math.abs(smp.curvature) > 1 / 70 && smp.s - last > 220) {
        last = smp.s;
        const sign = smp.curvature > 0 ? -1 : 1;
        spots.push({ s: smp.s - L * 0.6, sign }, { s: smp.s + L * 0.6, sign });
      }
    });
    for (const { s, sign } of spots) {
      const { pos, yaw } = this.besideTrack(s, sign, 4);
      const fp = this.footprint(pos, yaw, GRANDSTAND.length, GRANDSTAND.depth);
      if (!this.isFree(fp, 3)) continue;
      fp.forEach((p) => this.occupy(p, 9));
      this.grandstands.push({ pos: pos.clone(), yaw });
    }
    // alle Tribünen als Instanzen: ein Draw-Call je Bauteil und Streckenbereich statt ~8 je Tribüne
    if (this.grandstands.length) this.instance('Grandstand', this.grandstands, { cell: 320 });
    if (this.grandstands.length && (this.q === 'high' || this.ultra)) this.group.add(baueTribuenen(this.grandstands, { ultra: this.ultra, night: this.licht.night }));
    if (this.q !== 'low' && this.scenery !== 'follower') { const l = rasenLogos(tr, (sg, s) => !(sg < 0 && this.boxen && s < 100)); if (l) this.group.add(l); }
    this.#crowd();
  }

  // Zuschauer als bunte Figuren (InstancedMesh: tausende Figuren, ein Draw-Call).
  // Wenige Ecken pro Figur; das Hüpfen rechnet die Grafikkarte (kein Update pro Bild nötig).
  #crowd() {
    const G = GRANDSTAND;
    this.crowdUniforms = { uTime: { value: 0 }, uCar: { value: new THREE.Vector3(1e5, 0, 1e5) }, uCheer: { value: 0 }, uLift: { value: 0 } };
    // je Tribüne eine Gruppe (für Ultra: nah = echte Menschen, weit weg = einfache Figuren)
    const stands = this.grandstands;
    const nearestStand = (p) => { let bi = 0, bd = Infinity; stands.forEach((g, i) => { const d = (g.pos.x - p.x) ** 2 + (g.pos.z - p.z) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi; };
    const byStand = (items, posOf) => { const out = stands.map(() => []); for (const it of items) out[nearestStand(posOf(it))].push(it); return out.filter((a) => a.length); };
    let near = null, nearCount = 0;
    if (this.echt) {
      // Ultra: echte Menschen (Beine, Arme, Köpfe, Haare, Kappen, Fahnen …), siehe UltraCrowd.js
      const { meshes, count } = buildUltraCrowd({ grandstands: this.grandstands, G, colors: CROWD_COLORS, uniforms: this.crowdUniforms, chunk: byStand });
      near = meshes; nearCount = count;
      for (const mesh of meshes) this.group.add(mesh);
    }
    const perRow = Math.floor((G.length - 1) / 0.62);
    const body = new THREE.CylinderGeometry(0.13, 0.2, 0.62, 5, 1, true).toNonIndexed();
    body.translate(0, 0.31, 0);
    const head = new THREE.OctahedronGeometry(0.14, 0);
    head.translate(0, 0.76, 0);
    const geo = mergeGeometries([body, head]);
    const mat = new THREE.MeshLambertMaterial();
    mat.userData.noAO = true;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.crowdUniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPhase;\nuniform float uTime, uCheer;\nuniform vec3 uCar;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float amp = (1.0 - smoothstep(60.0, 140.0, distance(ip.xz, uCar.xz))) * (0.1 + uCheer * 0.25);
          transformed.y += max(0.0, sin(uTime * (7.0 + uCheer * 4.0) + aPhase)) * amp;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uLift;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uLift;');
    };
    mat.customProgramCacheKey = () => 'simpleCrowd';
    const color = new THREE.Color();
    const people = [];
    for (const gs of this.grandstands) {
      const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), gs.yaw);
      for (let r = 0; r < G.rows; r++) {
        for (let k = 0; k < perRow; k++) {
          if (Math.random() < 0.12) continue; // ein paar freie Plätze
          const local = new THREE.Vector3(-G.length / 2 + 0.7 + k * 0.62 + (Math.random() - 0.5) * 0.15, G.baseH + r * G.stepH, -(r + 0.55) * G.stepD);
          people.push({ pos: local.applyQuaternion(rot).add(gs.pos), rot });
        }
      }
    }
    this.crowdMeshes = [];
    for (const cell of (near ? byStand : chunk)(people, (p) => p.pos)) {
      const g = geo.clone();
      const phases = new Float32Array(cell.length);
      const mesh = new THREE.InstancedMesh(g, mat, cell.length);
      cell.forEach((p, n) => {
        phases[n] = Math.random() * 10;
        mesh.setMatrixAt(n, new THREE.Matrix4().compose(p.pos, p.rot, new THREE.Vector3(1, 1, 1)));
        mesh.setColorAt(n, color.set(CROWD_COLORS[(Math.random() * CROWD_COLORS.length) | 0]));
      });
      g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
      mesh.computeBoundingSphere();
      mesh.boundingSphere.radius += 1;   // Hüpfen
      mesh.castShadow = false;
      this.crowdMeshes.push(mesh);
      this.group.add(mesh);
    }
    this.crowdMesh = this.crowdMeshes[0] || null;
    this.crowdCount = people.length;
    if (near) {
      // Paare je Tribüne: nah (unter ~140 m) die echten Menschen, sonst die einfachen Figuren
      // (aus der Entfernung sieht man keinen Unterschied, spart aber Millionen Dreiecke)
      const far = this.crowdMeshes;
      this.crowdLod = stands.map((g) => ({ pos: g.pos, near: [], far: [] }));
      for (const m of near) { m.computeBoundingSphere?.(); this.crowdLod[nearestStand(m.boundingSphere.center)].near.push(m); }
      for (const m of far) this.crowdLod[nearestStand(m.boundingSphere.center)].far.push(m);
      for (const m of near) m.visible = false;   // bis zum ersten update(): einfache Figuren
      this.crowdMeshes = [...near, ...far];
      this.crowdMesh = near[0] || null;
      this.crowdCount = nearCount;
    }
  }

  #gravel() {
    const tr = this.track, tex = gravelTexture();
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 });
    this.gravelMat = stoff(mat, 'kies', { m: 2.8, r: 1.5, natur: true, eigen: 0.7, glanz: false });
    for (const sign of [1, -1]) {
      let run = [];
      const flush = () => {
        if (run.length > 3) {
          const inner = (smp) => sign * tr.curbOuter;
          const outer = (smp) => sign * ((sign > 0 ? smp.wallPlus : smp.wallMinus) - 0.5);
          const geo = sign > 0 ? tr.ribbon(run, outer, inner, 0.04, 6, false) : tr.ribbon(run, inner, outer, 0.04, 6, false);
          const m = new THREE.Mesh(geo, mat);
          m.receiveShadow = true;
          this.group.add(m);
        }
        run = [];
      };
      const start = tr.samples.findIndex((s) => s.gravel !== sign);
      for (let k = 0; k <= tr.samples.length; k++) {
        const smp = tr.at(start + k);
        if (smp.gravel === sign && k < tr.samples.length) run.push(smp.i);
        else flush();
      }
    }
  }

  // Reifenstapel vor der Leitplanke auf der Kurvenaußenseite
  #tireWalls() {
    const tr = this.track, list = [];
    for (let i = 0; i < tr.samples.length; i++) {
      const smp = tr.samples[i];
      if (!smp.gravel) continue;
      const wall = smp.gravel > 0 ? smp.wallPlus : smp.wallMinus;
      const pos = smp.pos.clone().addScaledVector(smp.side, smp.gravel * (wall - 0.45));
      list.push({ pos, yaw: Math.atan2(-smp.tangent.z, smp.tangent.x) }); // Modul-Länge entlang der Strecke
    }
    // Eigene, sparsame Form: je Säule ein schwarzer Zylinder + weißes Band (statt 9 einzelner Reifen)
    const src = props.getObjectByName('TireStack');
    const mats = {};
    src.traverse((m) => { if (m.isMesh) mats[m.material.name] = m.material; });
    const cols = [-0.66, 0, 0.66];
    const tire = mergeGeometries(cols.map((x) => {
      const g = new THREE.CylinderGeometry(0.33, 0.33, 0.78, 9, 1, false).toNonIndexed();
      g.translate(x, 0.39, 0);
      return g;
    }));
    const band = mergeGeometries(cols.map((x) => {
      const g = new THREE.CylinderGeometry(0.336, 0.336, 0.24, 9, 1, true).toNonIndexed();
      g.translate(x, 0.39, 0);
      return g;
    }));
    this.instance('TireStack', list, { cell: 260, parts: [
      { geometry: tire, material: gummi(mats.Tire || new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.9 })) },
      { geometry: band, material: mats.TireBand || new THREE.MeshStandardMaterial({ color: '#eee', roughness: 0.7 }) },
    ] });
  }

  #billboards() {
    const tr = this.track;
    let n = 0;
    for (let s = 60; s < tr.length - 60; s += 130) {
      const p = tr.project(tr.pointAt(s).pos);
      if (Math.abs(p.sample.curvature) > 1 / 300) continue;
      const sign = n % 2 ? 1 : -1;
      const { pos, yaw } = this.besideTrack(s, sign, 2.5);
      if (!this.isFree(this.footprint(pos, yaw, 12, 1), 1)) continue;
      const b = this.place(this.prop('Billboard'), pos, yaw);
      const face = this.prop('BillboardFace');
      const [text, bg, fg, acc] = ADS[n % ADS.length];
      const tex = adTexture(text, bg, fg, acc);
      tex.flipY = false; // glTF-UVs
      face.traverse((m) => {
        if (m.isMesh) m.material = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.25, roughness: 0.5 });
      });
      b.add(face);
      this.occupy(pos, 7);
      n++;
    }
  }

  #floodlights() {
    const tr = this.track, list = [];
    for (let s = 100; s < tr.length; s += 210) {
      const sign = Math.round(s / 210) % 2 ? 1 : -1;
      const { pos, yaw } = this.besideTrack(s, sign, 7);
      if (!this.isFree([pos], 2)) continue;
      list.push({ pos, yaw });
      this.occupy(pos, 4);
    }
    this.instance('Floodlight', list);
  }

  #trees() {
    if (this.scenery === 'follower') return;   // Bäume gibt es auf den Inseln schon
    const tr = this.track;
    const box = new THREE.Box3();
    tr.samples.forEach((s) => box.expandByPoint(s.pos));
    box.expandByScalar(280);
    const pine = [], round = [];
    // Wüste: keine Bäume (dort gibt es Kakteen), Stadt: wenige, Küste: nicht im Meer
    const want = this.scenery === 'desert' || this.scenery === 'polar' ? 0 : this.scenery === 'city' ? 90 : this.scenery === 'harbor' ? 70 : 420;
    const shoreZ = box.max.z - 280 + 70 - 8;
    let tries = 0;
    while (pine.length + round.length < want && tries++ < 6000) {
      const pos = new THREE.Vector3(THREE.MathUtils.lerp(box.min.x, box.max.x, Math.random()), 0, THREE.MathUtils.lerp(box.min.z, box.max.z, Math.random()));
      if ((this.scenery === 'coast' || this.scenery === 'harbor') && pos.z > shoreZ - 40) continue;
      if (!this.isFree([pos], 14)) continue;
      const t = { pos, yaw: Math.random() * Math.PI * 2, scale: 0.8 + Math.random() * 0.7 };
      (Math.random() < (this.scenery === 'coast' || this.scenery === 'harbor' ? 0.25 : this.scenery === 'mountain' ? 0.85 : 0.6) ? pine : round).push(t);
      this.occupy(pos, 3);
    }
    if (this.ultra) {
      // Ultra: detaillierte Bäume, jeder Baum mit leicht anderer Farbe, nach Bereichen getrennt (Culling)
      const u = ultraTreeParts();
      this.treeWind = u.wind;
      if (pine.length) this.instance('TreePine', pine, { parts: u.pine, cell: 140, tint: true });
      if (round.length) this.instance('TreeRound', round, { parts: u.round, cell: 140, tint: true });
      return;
    }
    if (pine.length) this.instance('TreePine', pine);
    if (round.length) this.instance('TreeRound', round);
  }

  // ------------------------------------------------------------ Animation

  // Publikum hüpft, wenn ein Auto in der Nähe vorbeifährt
  update(dt, carPos, cheer = 0, camPos = carPos) {
    this.time += dt;
    if (this.treeWind) this.treeWind.uTime.value = this.time;
    // Bäume: nahe Bereiche voll, ferne Bereiche einfach (alle ~0,2 s prüfen)
    if (this.treeLod && (this.lodT = (this.lodT || 0) + dt) > 0.2) {
      this.lodT = 0;
      for (const l of this.treeLod) {
        const near = Math.hypot(l.c.x - camPos.x, l.c.z - camPos.z) - l.r < 130;
        l.near.visible = near; l.far.visible = !near;
      }
    }
    this.boxen?.update(dt, carPos, cheer);
    if (!this.crowdUniforms) return;
    this.crowdUniforms.uTime.value = this.time;
    this.crowdUniforms.uCar.value.copy(carPos);
    this.crowdUniforms.uCheer.value = cheer;
    if (this.crowdLod && this.crowdOn !== false) {
      for (const l of this.crowdLod) {
        const isNear = Math.hypot(l.pos.x - camPos.x, l.pos.z - camPos.z) < (this.ultra ? 150 : 75);
        for (const m of l.near) m.visible = isNear;
        for (const m of l.far) m.visible = !isNear;
      }
    }
  }

  // Abstand zur nächsten Tribüne (für den Publikums-Sound)
  nearestGrandstand(pos) {
    let d = Infinity;
    for (const g of this.grandstands) d = Math.min(d, g.pos.distanceTo(pos));
    return d;
  }
}
