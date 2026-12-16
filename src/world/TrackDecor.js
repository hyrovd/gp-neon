import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadModel } from '../utils/models.js';
import { gravelTexture, adTexture } from '../utils/textures.js';

// Streckenbauten aus blender/build_props.py automatisch entlang der Strecke platzieren:
// Start-Brücke, Boxengebäude, Tribünen mit Publikum, Kiesbetten, Reifenstapel, Werbetafeln, Flutlicht, Bäume.

// Muss zu den Maßen in blender/build_props.py passen
const GRANDSTAND = { length: 30, rows: 10, stepD: 0.8, stepH: 0.55, baseH: 1.0, depth: 12 };

const ADS = [
  ['GP NEON', '#FF2E88', '#ffffff', '#00E5FF'],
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

export class TrackDecor {
  constructor(track) {
    this.track = track;
    this.group = new THREE.Group();
    this.group.name = 'Decor';
    this.occupied = [];        // belegte Flächen: { x, z, r }
    this.grandstands = [];     // Positionen für Publikums-Sound und Jubel
    this.crowds = [];
    this.startLights = [];
    this.time = 0;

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

  prop(name) {
    const src = props.getObjectByName(name);
    const o = src.clone(true);
    o.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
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

  // Viele gleiche Objekte effizient zeichnen (ein Draw-Call je Material)
  instance(name, transforms, { shadows = true } = {}) {
    const src = props.getObjectByName(name);
    src.updateMatrixWorld(true);
    const inv = src.matrixWorld.clone().invert();
    src.traverse((m) => {
      if (!m.isMesh) return;
      const local = inv.clone().multiply(m.matrixWorld);
      const inst = new THREE.InstancedMesh(m.geometry, m.material, transforms.length);
      transforms.forEach((t, i) => {
        const mat = new THREE.Matrix4().compose(t.pos, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.yaw),
          new THREE.Vector3().setScalar(t.scale || 1));
        inst.setMatrixAt(i, mat.multiply(local));
      });
      inst.castShadow = shadows;
      inst.receiveShadow = true;
      this.group.add(inst);
    });
  }

  // ------------------------------------------------------------ Bauwerke

  #gantry() {
    const p = this.track.pointAt(0);
    const g = this.prop('Gantry');
    const face = p.tangent.clone().negate(); // Lichter schauen den ankommenden Autos entgegen
    this.place(g, p.pos, Math.atan2(face.x, face.z));
    // Schriftzug vorne und hinten
    const tex = adTexture('GP NEON  ·  START / ZIEL', '#0A0E1A', '#ffffff', '#FF2E88');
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
    this.place(this.prop('PitBuilding'), pos, yaw);
    this.occupy(pos.clone(), 40);
    // Boxengasse (Asphalt zwischen Leitplanke und Garagen)
    const tr = this.track;
    const idx = [];
    for (let s = 105; s <= 200; s += tr.ds) idx.push(Math.round(s / tr.ds));
    const geo = tr.ribbon(idx, (smp) => -(smp.wallMinus + 0.3), (smp) => -(smp.wallMinus + 10), 0.03, 14, false);
    const lane = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#2b2d33', roughness: 0.9 }));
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
      this.place(this.prop('Grandstand'), pos, yaw);
      fp.forEach((p) => this.occupy(p, 9));
      this.grandstands.push({ pos: pos.clone(), yaw });
    }
    this.#crowd();
  }

  // Zuschauer als bunte Figuren (InstancedMesh: tausende Figuren, ein Draw-Call).
  // Wenige Ecken pro Figur; das Hüpfen rechnet die Grafikkarte (kein Update pro Bild nötig).
  #crowd() {
    const G = GRANDSTAND;
    const perRow = Math.floor((G.length - 1) / 0.62);
    const count = this.grandstands.length * G.rows * perRow;
    const body = new THREE.CylinderGeometry(0.13, 0.2, 0.62, 5, 1, true).toNonIndexed();
    body.translate(0, 0.31, 0);
    const head = new THREE.OctahedronGeometry(0.14, 0);
    head.translate(0, 0.76, 0);
    const geo = mergeGeometries([body, head]);
    const phases = new Float32Array(count);
    const mat = new THREE.MeshLambertMaterial();
    this.crowdUniforms = { uTime: { value: 0 }, uCar: { value: new THREE.Vector3(1e5, 0, 1e5) }, uCheer: { value: 0 } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.crowdUniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPhase;\nuniform float uTime, uCheer;\nuniform vec3 uCar;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float amp = (1.0 - smoothstep(60.0, 140.0, distance(ip.xz, uCar.xz))) * (0.1 + uCheer * 0.25);
          transformed.y += max(0.0, sin(uTime * (7.0 + uCheer * 4.0) + aPhase)) * amp;`);
    };
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    const color = new THREE.Color();
    let i = 0;
    for (const gs of this.grandstands) {
      const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), gs.yaw);
      for (let r = 0; r < G.rows; r++) {
        for (let k = 0; k < perRow; k++) {
          if (Math.random() < 0.12) continue; // ein paar freie Plätze
          const local = new THREE.Vector3(-G.length / 2 + 0.7 + k * 0.62 + (Math.random() - 0.5) * 0.15, G.baseH + r * G.stepH, -(r + 0.55) * G.stepD);
          const pos = local.applyQuaternion(rot).add(gs.pos);
          phases[i] = Math.random() * 10;
          mesh.setMatrixAt(i, new THREE.Matrix4().compose(pos, rot, new THREE.Vector3(1, 1, 1)));
          mesh.setColorAt(i, color.set(CROWD_COLORS[(Math.random() * CROWD_COLORS.length) | 0]));
          i++;
        }
      }
    }
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    mesh.count = i;
    mesh.castShadow = false;
    this.crowdMesh = mesh;
    this.crowdCount = i;
    this.group.add(mesh);
  }

  #gravel() {
    const tr = this.track, tex = gravelTexture();
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 });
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
    this.instance('TireStack', list);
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
    const tr = this.track;
    const box = new THREE.Box3();
    tr.samples.forEach((s) => box.expandByPoint(s.pos));
    box.expandByScalar(280);
    const pine = [], round = [];
    let tries = 0;
    while (pine.length + round.length < 420 && tries++ < 6000) {
      const pos = new THREE.Vector3(THREE.MathUtils.lerp(box.min.x, box.max.x, Math.random()), 0, THREE.MathUtils.lerp(box.min.z, box.max.z, Math.random()));
      if (!this.isFree([pos], 14)) continue;
      const t = { pos, yaw: Math.random() * Math.PI * 2, scale: 0.8 + Math.random() * 0.7 };
      (Math.random() < 0.6 ? pine : round).push(t);
      this.occupy(pos, 3);
    }
    this.instance('TreePine', pine);
    this.instance('TreeRound', round);
  }

  // ------------------------------------------------------------ Animation

  // Publikum hüpft, wenn ein Auto in der Nähe vorbeifährt
  update(dt, carPos, cheer = 0) {
    this.time += dt;
    if (!this.crowdUniforms) return;
    this.crowdUniforms.uTime.value = this.time;
    this.crowdUniforms.uCar.value.copy(carPos);
    this.crowdUniforms.uCheer.value = cheer;
  }

  // Abstand zur nächsten Tribüne (für den Publikums-Sound)
  nearestGrandstand(pos) {
    let d = Infinity;
    for (const g of this.grandstands) d = Math.min(d, g.pos.distanceTo(pos));
    return d;
  }
}
