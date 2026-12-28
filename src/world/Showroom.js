import { freeOld } from '../utils/free.js?v=20261228184605';
import * as THREE from 'three';
import { vorwaermen } from '../utils/vorwaermen.js?v=20261228184605';
import { lade } from '../ui/Lade.js?v=20261228184605';
import { makeXmas, isXmas } from './Xmas.js?v=20261228184605';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { createCarModel } from '../car/CarModel.js?v=20261228184605';
import { ultraPaint, ultraHelmet, tyreText } from '../car/UltraCar.js?v=20261228184605';
import { addSponsorDecals } from '../car/SponsorDecals.js?v=20261228184605';
import { HomeStage } from './HomeStage.js?v=20261228184605';
import { baueWerkstatt } from './Werkstatt.js?v=20261228184605';
import { F, fotoAn, fotoEinbau, fotoGlsl, fotoKey, fotoLaden, fotoStoff } from '../utils/foto.js?v=20261228184605';

// Weicher Schatten direkt unter dem Auto (Reifen stehen auf dem Boden statt zu schweben)
let contactTex = null;
function contactTexture() {
  if (contactTex) return contactTex;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
    const dx = Math.max(0, Math.abs(x - 31.5) / 32 - 0.5) / 0.5, dy = Math.max(0, Math.abs(y - 63.5) / 64 - 0.7) / 0.3;
    const a = Math.pow(1 - Math.min(1, Math.hypot(dx, dy)), 2);
    img.data.set([0, 0, 0, Math.round(a * 255)], (y * 64 + x) * 4);
  }
  g.putImageData(img, 0, 0);
  contactTex = new THREE.CanvasTexture(c);
  return contactTex;
}

// Bodenraster (feine Fugen)
function gridTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#7d8599';
  g.fillRect(0, 0, 128, 2);
  g.fillRect(0, 0, 2, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Weicher runder Lichtfleck
function radialTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  r.addColorStop(0, 'rgba(255,255,255,0.55)');
  r.addColorStop(0.5, 'rgba(255,255,255,0.18)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Garage für die Menüs: Auto auf einer Drehscheibe mit Neon-Ring, Scheinwerfern und Spiegelboden.
// Foto-Studio als Spiegel-Umgebung: dunkler Raum, eine große Softbox über dem Auto,
// zwei hohe Lichtstreifen links/rechts, ein schmaler Streifen hinten und ein heller Boden-Schimmer.
// Das sind die typischen langen Lichtkanten, die man von Auto-Fotos kennt.
function studioScene() {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color('#030407');
  const lit = (w, h, color, k, pos, rot) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.rotation.set(...rot);
    sc.add(m);
  };
  lit(9, 3.2, '#ffffff', 5, [0, 6, 0], [Math.PI / 2, 0, 0]);          // Softbox oben
  lit(1.0, 5.5, '#f4f6ff', 4, [-6.5, 2.8, 0.5], [0, Math.PI / 2, 0]);   // Streifen links
  lit(1.0, 5.5, '#fff4ea', 4, [6.5, 2.8, -0.5], [0, -Math.PI / 2, 0]);  // Streifen rechts
  lit(7, 0.5, '#ffffff', 3, [0, 3.2, -7], [0, 0, 0]);                   // Kante hinten
  lit(7, 0.5, '#ffffff', 2, [0, 2.2, 7.5], [0, Math.PI, 0]);            // Kante vorne
  lit(30, 30, '#1a1d26', 1, [0, -0.5, 0], [-Math.PI / 2, 0, 0]);        // Boden (leicht hell)
  return sc;
}

// Backsteinwand auf dem Bogen (Radius r): das Foto läuft um die Rundung, ohne Naht und ohne Stauchung
function ziegelBogen(mat, r) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vZP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvZP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vZP;\n${fotoGlsl('innen')}`).replace('#include <color_fragment>', `#include <color_fragment>
  { float w = atan(-vZP.x, -vZP.z); vec2 q = vec2(w * ${r.toFixed(1)}, vZP.y); fotoQ(q, dFdx(q), dFdy(q), vec3(-cos(w), 0.0, sin(w)), vec3(0.0, 1.0, 0.0)); diffuseColor.rgb = foto(diffuseColor.rgb, ${F('innen', 'ziegelrot')}, 2.6, 1.0, 1.2); }`);
    fotoEinbau(sh, 'innen');
  };
  const k = fotoKey('innen'); mat.customProgramCacheKey = () => 'ziegelBogen' + k; return mat;
}

export class Showroom {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#06080f');
    this.scene.fog = new THREE.Fog('#06080f', 14, 40);
    this.camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 100);
    this.angle = 0.6;
    this.drag = null;
    this.autoRotate = true;
    this.focus = new THREE.Vector3(0, 0.55, 0);
    this.offsetX = 0;          // Auto im Bild nach rechts schieben (Platz für Menü links)
    this.offsetY = 0;          // Auto nach oben schieben (Baukasten unten im Hochformat)
    this.#build();
    this.#controls();
  }

  #build() {
    const s = this.scene;
    // Spiegelungen im Lack: weiches Studio-Licht als Umgebung
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.roomEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.studioEnv = pmrem.fromScene(studioScene(), 0.02).texture;
    s.environment = this.roomEnv;
    s.environmentIntensity = 0.55;
    pmrem.dispose();
    s.background = new THREE.Color('#05070d');
    s.fog = new THREE.Fog('#05070d', 20, 44);

    s.add(new THREE.HemisphereLight('#a9bcff', '#120a16', 0.35));
    const key = new THREE.SpotLight('#ffffff', 260, 30, 0.55, 0.6);
    key.position.set(3, 9, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    s.add(key);
    // Kantenlichter in Teamfarben (links/rechts hinten)
    const rimA = new THREE.SpotLight('#FF2E88', 55, 24, 0.45, 0.9);
    rimA.position.set(-7, 4, -5);
    const rimB = new THREE.SpotLight('#00E5FF', 70, 24, 0.45, 0.9);
    rimB.position.set(7, 4, -4);
    s.add(rimA, rimB);
    this.lights = { key, pink: rimA, cyan: rimB };

    // Boden: dunkler Lack mit feinem Fliesenraster, glänzend
    const floorTex = gridTexture();
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(24, 24);
    floorTex.anisotropy = 8;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#0d1120', map: floorTex, roughness: 0.28, metalness: 0.55 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    // Teile, die ab Mittel ein echtes Foto bekommen: [Mesh, Bauplan]. Umgeschaltet wird in setQuality, Niedrig behält das alte Material
    const std = (o) => new THREE.MeshStandardMaterial(o), teile = this.fotoTeile = [[floor, () => fotoStoff(std({ color: '#3a3c43', roughness: 0.42, metalness: 0.15 }), 'innen', 'betonboden', { m: 4.5, r: 0.8, natur: true })]];

    // Lichtpfütze unter dem Auto
    const pool = new THREE.Mesh(new THREE.CircleGeometry(5.5, 64), new THREE.MeshBasicMaterial({ map: radialTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.005;
    s.add(pool);
    this.pool = pool;

    // Drehteller: flach, gebürstetes Metall, feine Leuchtkante
    this.turntable = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.48, 0.08, 96), new THREE.MeshStandardMaterial({ color: '#1a2033', roughness: 0.35, metalness: 0.85 }));
    disc.position.y = 0.04;
    disc.receiveShadow = true;
    this.turntable.add(disc);
    this.disc = disc;
    s.add(this.turntable);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(3.47, 0.018, 6, 160), new THREE.MeshBasicMaterial({ color: '#00E5FF' }));
    edge.rotation.x = Math.PI / 2;
    edge.position.y = 0.075;
    s.add(edge);
    this.edge = edge;

    // Rückwand: gebogene Paneele mit waagerechten LED-Leisten
    const wallMat = new THREE.MeshStandardMaterial({ color: '#0a0d18', roughness: 0.6, metalness: 0.3, side: THREE.BackSide });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 9, 64, 1, true, Math.PI * 0.62, Math.PI * 0.76), wallMat);
    wall.position.y = 4.5;
    s.add(wall);
    teile.push([wall, () => ziegelBogen(std({ color: '#4d342c', roughness: 0.85, side: THREE.BackSide }), 15)], [disc, () => fotoStoff(std({ color: '#2a2f3c', roughness: 0.35, metalness: 0.85 }), 'innen', 'riffel', { m: 0.9, k: 0.7, lokal: true })]);
    this.leds = [];
    for (const [y, w] of [[0.9, 0.05], [2.6, 0.035], [6.2, 0.05]]) {
      const led = new THREE.Mesh(new THREE.CylinderGeometry(14.9, 14.9, w, 64, 1, true, Math.PI * 0.62, Math.PI * 0.76),
        new THREE.MeshBasicMaterial({ color: y === 2.6 ? '#FF2E88' : '#00E5FF', side: THREE.BackSide, transparent: true, opacity: 0.9 }));
      led.position.y = y;
      s.add(led);
      this.leds.push(led);
    }
    // Senkrechte Wandträger
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI * 0.62 + (k / 8) * Math.PI * 0.76;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 9, 0.35), new THREE.MeshStandardMaterial({ color: '#111627', roughness: 0.5, metalness: 0.6 }));
      post.position.set(Math.sin(a) * 14.7, 4.5, Math.cos(a) * 14.7);
      s.add(post); teile.push([post, () => (this.pfosten ||= {})[fotoKey('innen')] ||= fotoStoff(std({ color: '#3b3e48', roughness: 0.7, metalness: 0.1 }), 'innen', 'beton', { m: 2.4 })]);
    }
    // Leuchtfeld an der Decke (Softbox), spiegelt sich im Lack
    const box = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }));
    box.rotation.x = Math.PI / 2;
    box.position.set(0, 8.5, 0);
    s.add(box);

    this.werkstatt = baueWerkstatt(); s.add(this.werkstatt); teile.push(...this.werkstatt.userData.foto);

    // Weihnachten: Christbaum neben dem Auto, Socken am Boden, Schnee
    if (isXmas()) { this.xmas = makeXmas(); s.add(this.xmas.group); }
  }

  #xmasFrame(dt) {
    const x = this.xmas;
    if (!x) return;
    const n = this.lineup?.pos?.length || 0;
    // neben der Auto-Reihe bzw. neben dem Drehteller (rechts hinten)
    if (n) x.tree.position.set(((n - 1) / 2) * 3.1 + 1.9, 0, -3.4);
    else x.tree.position.set(2.2, 0, -5.2);
    x.update(Math.min(dt || 0.016, 0.05), performance.now() / 1000);
  }

  #controls() {
    // Auto mit Maus/Finger drehen
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      this.drag = { x: e.clientX, a: this.angle };
      this.autoRotate = false;
    });
    addEventListener('pointermove', (e) => {
      if (this.drag) this.angle = this.drag.a - (e.clientX - this.drag.x) * 0.008;
    });
    addEventListener('pointerup', () => {
      if (this.drag) setTimeout(() => (this.autoRotate = true), 2500);
      this.drag = null;
    });
  }

  // Grafikstufe: Hoch/Ultra = Spiegelboden, Klarlack, Felgen, Aufkleber (wie im Rennen)
  setQuality(q) {
    this.quality = q; for (const t of ['innen', 'figur']) fotoLaden(t, q);   // lädt nebenbei, die Fotos erscheinen, sobald sie da sind
    const fancy = q === 'high' || q === 'ultra';
    if (fancy && !this.mirror) {
      // echter Spiegel im Drehteller, darüber halbdurchsichtiges poliertes Metall -> sanfte Spiegelung
      const pr = Math.min(devicePixelRatio, 1.5);
      this.mirror = new Reflector(new THREE.CircleGeometry(3.4, 96), { textureWidth: innerWidth * pr * 0.6, textureHeight: innerHeight * pr * 0.6, color: 0x8a90a0 });
      this.mirror.rotation.x = -Math.PI / 2;
      this.mirror.position.y = 0.081;
      this.turntable.add(this.mirror);
      this.discTop = new THREE.Mesh(new THREE.CircleGeometry(3.4, 96), new THREE.MeshStandardMaterial({ color: '#141a2a', roughness: 0.3, metalness: 0.7, transparent: true, opacity: 0.72, depthWrite: false }));
      this.discTop.rotation.x = -Math.PI / 2;
      this.discTop.position.y = 0.083;
      this.discTop.receiveShadow = true;
      this.turntable.add(this.discTop); this.fotoTeile.push([this.discTop, () => fotoStoff(new THREE.MeshStandardMaterial({ color: '#20242f', roughness: 0.3, metalness: 0.7, transparent: true, opacity: 0.78, depthWrite: false }), 'innen', 'riffel', { m: 0.9, k: 0.7, r: 0.9, lokal: true })]); this.fotoStand = null;
    }
    this.#fotos();
    if (this.mirror) this.mirror.visible = this.discTop.visible = fancy;
    // Hoch/Ultra: Foto-Studio mit großen Leuchtflächen -> lange, weiche Lichtreflexe im Lack
    this.scene.environment = fancy ? this.studioEnv : this.roomEnv;
    this.scene.environmentIntensity = q === 'ultra' ? 1.0 : fancy ? 0.8 : 0.55;
    if (this.lastCar && this.lastCar.q !== q) this.showCar(...this.lastCar.args);
  }

  // Foto-Materialien je Grafikstufe einsetzen (jede Stufe wird nur einmal gebaut)
  #fotos() {
    const k = fotoAn('innen') ? fotoKey('innen') : ''; if (k === this.fotoStand) return; this.fotoStand = k;
    for (const t of this.fotoTeile) { const M = (t[2] ||= { '': t[0].material }); t[0].material = M[k] ||= t[1](); }
  }

  // livery = Teamfarben; parts = gewählte Bauteile (Etappe 6)
  showCar(livery, opts = {}) {
    const old = this.car?.root; if (old) this.turntable.remove(old);
    this.lastCar = { args: [livery, opts], q: this.quality };
    this.ownRev = (this.ownRev || 0) + 1;   // eigenes Auto geändert -> auch in der Lobby-Reihe neu bauen
    this.car = createCarModel({ ...livery, helmet: opts.helmet || livery.helmet }, opts);
    this.car.root.position.y = 0.12;
    this.turntable.add(this.car.root);
    this.#upgrade(this.car, livery, -0.032);
    freeOld(old, this.car.root, this.stage?.left.scene, this.turntable);
    // Licht und Leuchtkanten passen sich den Teamfarben an
    const main = /^#f{6}$/i.test(livery.primary) || /^#0{6}$/.test(livery.primary) ? '#FF2E88' : livery.primary;
    const acc = livery.accent || '#00E5FF';
    this.lights.pink.color.set(main);
    this.lights.cyan.color.set(acc);
    this.edge.material.color.set(acc);
    this.leds[0].material.color.set(acc);
    this.leds[2].material.color.set(acc);
    this.leds[1].material.color.set(main);
    this.pool.material.color.set(acc).lerp(new THREE.Color('#ffffff'), 0.6);
  }

  // Ultra/Hoch: Auto genauso schön wie im Rennen (Klarlack, Carbon, Felgen + Reifenschrift, Sponsoren)
  #upgrade(model, livery, shadowY) {
    const q = this.quality;
    const par = model.root.parent, keepRot = par.rotation.y;
    par.rotation.y = 0; par.updateMatrixWorld(true);
    try { this.#upgradeInner(model, livery, shadowY, q); } finally { par.rotation.y = keepRot; par.updateMatrixWorld(true); }
  }

  #upgradeInner(model, livery, shadowY, q) {
    // Kontaktschatten (alle Stufen außer Niedrig)
    if (q !== 'low') {
      const box = new THREE.Box3().setFromObject(model.root);
      const size = box.getSize(new THREE.Vector3());
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: contactTexture(), transparent: true, opacity: 0.85, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2;
      sh.scale.set(size.x * 0.95, size.z * 0.98, 1);
      sh.position.set(0, shadowY, 0);
      sh.renderOrder = 3;
      model.root.add(sh);
    }
    if (q !== 'high' && q !== 'ultra') return;
    const fake = { body: model.root, object: model.root.parent, parts: model.parts, lodLevel: 0, decals: [], team: { name: livery.primary + (livery.secondary || '') } };
    try {
      if (q === 'ultra') { ultraPaint(model.root); ultraHelmet(model.root); tyreText(fake); }
      addSponsorDecals(fake, livery, q === 'ultra');
    } catch (e) { console.warn('Garage-Auto', e); }
  }

  // Startseite: 'home' = zwei Filmszenen, 'f1'/'police' = nur eine davon (Hintergrund der Auswahl), null = Garage
  setStage(mode, gtColors) {
    this.stageMode = mode;
    if (!mode) return;
    const key = this.quality;
    if (this.stage && this.stageKey !== key) { this.stage.dispose(this.car?.root); this.stage = null; }
    if (!this.stage) { this.stage = new HomeStage(this, gtColors); this.stageKey = key; this.stage.split = mode === 'f1' ? 1 : mode === 'police' ? 0 : 0.5; this.stage.onHover = this.onHover; }
    this.stage.setGt(gtColors); this.stage.setMode(mode);
  }

  // Auto eines anderen Teams (F1-Gelände in der Stadt)
  teamAuto(colors) { return createCarModel(colors, {}).root; }

  // Kopie des eigenen Autos für andere Szenen
  copyCar(group) {
    const [lv, op] = this.lastCar.args, m = createCarModel({ ...lv, helmet: op.helmet || lv.helmet }, op);
    group.add(m.root);
    this.#upgrade(m, lv, -0.008);
    return m;
  }

  // Freunde-Lobby wie in Fortnite: alle Autos nebeneinander, freie Plätze mit Leuchtring.
  // slots = [{ key, livery, num, text, me } | null] oder null = normale Garage
  setLineup(slots) {
    if (!slots) {
      if (this.lineup) { const g = this.lineup.group; this.lineup = null; this.#weg(g); }
      this.turntable.visible = this.edge.visible = this.pool.visible = true;
      if (this.car) this.car.root.visible = true;
      return;
    }
    if (!this.lineup) {
      this.lineup = { group: new THREE.Group(), cars: new Map(), rings: [], sig: '' };
      this.scene.add(this.lineup.group);
    }
    this.turntable.visible = this.edge.visible = this.pool.visible = false;
    const L = this.lineup;
    const idOf = (x) => (x.own && this.lastCar ? `own|${this.ownRev}|${this.quality}` : `${x.key}|${x.livery.primary}|${x.livery.secondary}|${x.livery.accent}|${x.num}|${x.text}`);
    const sig = slots.map((x) => (x ? idOf(x) : '-')).join(';');
    if (sig === L.sig) return;
    L.sig = sig;
    const n = slots.length, gap = 3.1;
    L.pos = slots.map((_, i) => {
      // V-Form: Mitte vorne, Seiten etwas weiter hinten
      const x = (i - (n - 1) / 2) * gap;
      return new THREE.Vector3(x, 0, -Math.abs(x) * 0.28);
    });
    for (const r of L.rings) this.#weg(r);
    L.rings = [];
    const keep = new Set();
    slots.forEach((sl, i) => {
      const p = L.pos[i];
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.36, 64), new THREE.MeshBasicMaterial({ color: sl ? sl.livery.accent || '#00E5FF' : '#3b4566', transparent: true, opacity: sl ? 0.9 : 0.55, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, 0.02, p.z);
      ring.userData.empty = !sl;
      const glow = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), new THREE.MeshBasicMaterial({ map: this.pool.material.map, color: sl ? sl.livery.primary : '#2a3350', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: sl ? 0.45 : 0.2 }));
      glow.rotation.x = -Math.PI / 2;
      glow.position.set(p.x, 0.01, p.z);
      L.group.add(ring, glow);
      L.rings.push(ring, glow);
      if (!sl) return;
      const id = idOf(sl);
      keep.add(id);
      let m = L.cars.get(id);
      if (!m) {
        // eigenes Auto: genau das Modell aus der Garage (eigenes Modell, Helm, Glanz …)
        const [lv, op] = sl.own && this.lastCar ? this.lastCar.args : [{ ...sl.livery }, { number: sl.num, text: sl.text }];
        m = createCarModel({ ...lv, helmet: op.helmet || lv.helmet }, op);
        L.cars.set(id, m);
        L.group.add(m.root);
        this.#upgrade(m, lv, -0.008);
      }
      m.root.position.set(p.x, 0.02, p.z);
      m.root.rotation.y = 0.35 * Math.sign(-p.x) * Math.min(1, Math.abs(p.x) / 6);
    });
    for (const [id, m] of L.cars) if (!keep.has(id)) { L.cars.delete(id); this.#weg(m.root); }
  }

  // Teil entfernen und Grafikspeicher freigeben (was Garage oder Startseite noch brauchen, bleibt)
  #weg(o) { o.removeFromParent(); freeOld(o, this.scene, this.stage?.left.scene); }

  // Namensschilder über den Lobby-Autos: HTML-Elemente mit data-slot an die richtige Stelle schieben
  #placeTags() {
    const L = this.lineup;
    if (!L?.pos) return;
    const v = new THREE.Vector3();
    for (const el of document.querySelectorAll('.lu-tag[data-slot]')) {
      const p = L.pos[+el.dataset.slot];
      if (!p) { el.style.display = 'none'; continue; }
      v.set(p.x, el.classList.contains('lu-plus') ? 0.75 : 1.75, p.z).project(this.camera);
      el.style.display = v.z < 1 ? '' : 'none';
      el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * innerWidth}px, ${((1 - v.y) / 2) * innerHeight}px)`;
    }
  }

  // Freier Streifen neben dem Lobby-Menü (Querformat, sonst null)
  #lineupFree(portrait) {
    if (portrait) return null;
    const now = performance.now();
    if (!this.freeAt || now - this.freeAt > 400 || this.freeW !== innerWidth) {
      this.freeAt = now; this.freeW = innerWidth; const b = document.querySelector('.view-main .lu-go'), r = b?.getBoundingClientRect(), bar = document.querySelector('.party-bar')?.getBoundingClientRect();
      const l = r?.width ? r.right + 10 : 0, e = bar?.width ? Math.max(bar.right, innerWidth - 50) : innerWidth - 12; this.freeBox = l > innerWidth * 0.3 && e - l > 150 ? { l, r: e } : null;
      // Freunde-Lobby: Reihe links neben die Einstellungen, sonst liegt ein '+' unter dem Menue oder ausserhalb
      const s = document.querySelector('.view-friends .lu-side')?.getBoundingClientRect(); if (s?.width && s.left > 300) this.freeBox = { l: 12, r: s.left - 10 };
    }
    return this.freeBox;
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  // Wird das Menü gerade gezeichnet? Sobald ein Spiel lädt oder läuft, hört das Vorbereiten auf
  imBild() { return performance.now() - (this.bildZeit || 0) < 2000; }

  // Garage schon vorbereiten, während man noch auf der Startseite ist
  #warm() {
    const k = `${this.quality}|${this.fotoStand}`; if (this.warmKey === k) return this.warmOk;
    if (!this.car) return true;
    this.warmKey = k; this.warmOk = false; lade(vorwaermen(this.renderer, this.scene, this.camera, { weiter: () => this.imBild() })).then((ok) => { if (this.warmKey !== k) return; if (ok) this.warmOk = true; else this.warmKey = ''; });
    return false;
  }

  render(dt) {
    this.bildZeit = performance.now();
    if (this.stageMode) { this.stage.render(dt); if (this.stage.bereit) this.#warm(); return; }
    if (!this.#warm()) return;   // kurz das letzte Bild stehen lassen statt alles anzuhalten
    if (this.lineup) {
      // Lobby: Kamera von vorne auf die ganze Reihe
      const n = this.lineup.pos?.length || 4, t = performance.now() / 1000;
      if (this.car) this.car.root.visible = false;
      const portrait = innerWidth < innerHeight;
      let dist = (portrait ? 9 : 5.2) + n * (portrait ? 2.6 : 1.55) + (this.lineupExtra || 0) + (this.lineupFar ? 2.6 : 0), ox = this.offsetX, zoom = 1;
      const free = this.#lineupFree(portrait);   // Handy quer: ganze Reihe in den freien Platz neben dem Menü setzen
      if (free) { const P = this.lineup.pos, wide = (P ? P[P.length - 1].x - P[0].x : 0) + 2.9, px = free.r - free.l; zoom = Math.min(1, dist * 2 * Math.tan(this.camera.fov * Math.PI / 360) * px / (wide * innerHeight)); ox = ((free.l + free.r) / 2) / innerWidth - 0.5; }
      this.camera.position.set(Math.sin(t * 0.15) * (free ? 0.25 : 0.8), 2.3 + Math.sin(t * 0.3) * 0.1, dist);
      this.camera.lookAt(0, 0.5, -0.6);
      this.camera.zoom = zoom;   // zoomen statt wegfahren, sonst verschwinden die Autos im Nebel
      this.camera.setViewOffset(innerWidth, innerHeight, -innerWidth * ox, innerHeight * this.offsetY, innerWidth, innerHeight);
      for (const r of this.lineup.rings) if (r.userData.empty) r.material.opacity = 0.35 + 0.3 * Math.sin(t * 3);
      this.#xmasFrame(dt);
      (this.draw ? this.draw(this.scene, this.camera, dt) : this.renderer.render(this.scene, this.camera));
      this.#placeTags();
      return;
    }
    if (this.autoRotate) this.angle += dt * 0.25;
    this.#xmasFrame(dt);
    this.turntable.rotation.y = this.angle;
    const dist = innerWidth < innerHeight ? 13 : 9.5;
    const t = performance.now() / 1000;
    this.camera.position.set(Math.sin(0.5) * dist, 2.6 + Math.sin(t * 0.3) * 0.15, Math.cos(0.5) * dist);
    this.camera.lookAt(this.focus);
    // Auto im Bild verschieben (Menü steht links)
    this.camera.zoom = 1;
    this.camera.setViewOffset(innerWidth, innerHeight, -innerWidth * this.offsetX, innerHeight * this.offsetY, innerWidth, innerHeight);
    (this.draw ? this.draw(this.scene, this.camera, dt) : this.renderer.render(this.scene, this.camera));
  }
}
