import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCarModel } from '../car/CarModel.js?v=20261219215014';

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
    s.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.55;
    pmrem.dispose();
    s.background = new THREE.Color('#05070d');
    s.fog = new THREE.Fog('#05070d', 16, 34);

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
      s.add(post);
    }
    // Leuchtfeld an der Decke (Softbox), spiegelt sich im Lack
    const box = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }));
    box.rotation.x = Math.PI / 2;
    box.position.set(0, 8.5, 0);
    s.add(box);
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

  // livery = Teamfarben; parts = gewählte Bauteile (Etappe 6)
  showCar(livery, opts = {}) {
    if (this.car) this.turntable.remove(this.car.root);
    this.car = createCarModel({ ...livery, helmet: opts.helmet || livery.helmet }, opts);
    this.car.root.position.y = 0.12;
    this.turntable.add(this.car.root);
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

  // Freunde-Lobby wie in Fortnite: alle Autos nebeneinander, freie Plätze mit Leuchtring.
  // slots = [{ key, livery, num, text, me } | null] oder null = normale Garage
  setLineup(slots) {
    if (!slots) {
      if (this.lineup) { this.lineup.group.removeFromParent(); this.lineup = null; }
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
    const sig = slots.map((x) => (x ? `${x.key}|${x.livery.primary}|${x.livery.secondary}|${x.livery.accent}|${x.num}|${x.text}` : '-')).join(';');
    if (sig === L.sig) return;
    L.sig = sig;
    const n = slots.length, gap = 3.1;
    L.pos = slots.map((_, i) => {
      // V-Form: Mitte vorne, Seiten etwas weiter hinten
      const x = (i - (n - 1) / 2) * gap;
      return new THREE.Vector3(x, 0, -Math.abs(x) * 0.28);
    });
    for (const r of L.rings) r.removeFromParent();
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
      const id = `${sl.key}|${sl.livery.primary}|${sl.livery.secondary}|${sl.livery.accent}|${sl.num}|${sl.text}`;
      keep.add(id);
      let m = L.cars.get(id);
      if (!m) {
        m = createCarModel({ ...sl.livery }, { number: sl.num, text: sl.text });
        L.cars.set(id, m);
        L.group.add(m.root);
      }
      m.root.position.set(p.x, 0.02, p.z);
      m.root.rotation.y = 0.35 * Math.sign(-p.x) * Math.min(1, Math.abs(p.x) / 6);
    });
    for (const [id, m] of L.cars) if (!keep.has(id)) { m.root.removeFromParent(); L.cars.delete(id); }
  }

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

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  render(dt) {
    if (this.lineup) {
      // Lobby: Kamera von vorne auf die ganze Reihe
      const n = this.lineup.pos?.length || 4, t = performance.now() / 1000;
      if (this.car) this.car.root.visible = false;
      const portrait = innerWidth < innerHeight;
      const dist = (portrait ? 9 : 5.2) + n * (portrait ? 2.6 : 1.55);
      this.camera.position.set(Math.sin(t * 0.15) * 0.8, 2.3 + Math.sin(t * 0.3) * 0.1, dist);
      this.camera.lookAt(0, 0.5, -0.6);
      this.camera.setViewOffset(innerWidth, innerHeight, -innerWidth * this.offsetX, innerHeight * this.offsetY, innerWidth, innerHeight);
      for (const r of this.lineup.rings) if (r.userData.empty) r.material.opacity = 0.35 + 0.3 * Math.sin(t * 3);
      this.renderer.render(this.scene, this.camera);
      this.#placeTags();
      return;
    }
    if (this.autoRotate) this.angle += dt * 0.25;
    this.turntable.rotation.y = this.angle;
    const dist = innerWidth < innerHeight ? 13 : 9.5;
    const t = performance.now() / 1000;
    this.camera.position.set(Math.sin(0.5) * dist, 2.6 + Math.sin(t * 0.3) * 0.15, Math.cos(0.5) * dist);
    this.camera.lookAt(this.focus);
    // Auto im Bild verschieben (Menü steht links)
    this.camera.setViewOffset(innerWidth, innerHeight, -innerWidth * this.offsetX, innerHeight * this.offsetY, innerWidth, innerHeight);
    this.renderer.render(this.scene, this.camera);
  }
}
