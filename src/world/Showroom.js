import * as THREE from 'three';
import { createCarModel } from '../car/CarModel.js';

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
    s.add(new THREE.HemisphereLight('#9fb5ff', '#1a0f20', 0.5));
    const key = new THREE.SpotLight('#ffffff', 220, 30, 0.6, 0.5);
    key.position.set(4, 8, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    s.add(key);
    const pink = new THREE.PointLight('#FF2E88', 40, 14);
    pink.position.set(-5, 2, -3);
    const cyan = new THREE.PointLight('#00E5FF', 40, 14);
    cyan.position.set(5, 2, -4);
    s.add(pink, cyan);
    this.lights = { key, pink, cyan };

    // Boden
    const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: '#0b0e18', roughness: 0.35, metalness: 0.6 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    // Drehscheibe
    this.turntable = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.7, 0.12, 64), new THREE.MeshStandardMaterial({ color: '#141a2b', roughness: 0.4, metalness: 0.7 }));
    disc.position.y = 0.06;
    disc.receiveShadow = true;
    this.turntable.add(disc);
    s.add(this.turntable);
    // Neon-Ringe
    const ring = (r, color) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 8, 128), new THREE.MeshBasicMaterial({ color }));
      m.rotation.x = Math.PI / 2;
      m.position.y = 0.13;
      return m;
    };
    s.add(ring(3.72, '#FF2E88'), ring(4.4, '#00E5FF'));
    // Hintergrund: Leuchtstreifen an der Wand
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 5, 0.12), new THREE.MeshBasicMaterial({ color: i % 2 ? '#00E5FF' : '#FF2E88' }));
      bar.position.set(Math.cos(a) * 16, 2.5, Math.sin(a) * 16);
      s.add(bar);
    }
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
    this.lights.pink.color.set(livery.primary === '#FFFFFF' ? '#FF2E88' : livery.primary);
    this.lights.cyan.color.set(livery.accent || '#00E5FF');
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  render(dt) {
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
