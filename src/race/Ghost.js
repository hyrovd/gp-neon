import * as THREE from 'three';
import { createCarModel } from '../car/CarModel.js?v=20261228194806';

// Geister-Auto fürs Zeitfahren: zeichnet die Runde auf (20× pro Sekunde) und spielt die beste Runde halb-durchsichtig ab.
const RATE = 20;
const key = (trackId) => `f1spiel.ghost.${trackId}`;

export class Ghost {
  constructor(scene, trackId) {
    this.scene = scene;
    this.trackId = trackId;
    this.rec = [];
    this.best = load(trackId);   // { time, data: [x, z, yaw, ...] }
    this.model = null;
    if (this.best) this.#makeModel();
  }

  #makeModel() {
    const m = createCarModel({ primary: '#9ff6ff', secondary: '#4fd8ff', accent: '#ffffff' });
    m.root.traverse((o) => {
      if (!o.isMesh) return;
      o.material = new THREE.MeshBasicMaterial({ color: '#7ef4ff', transparent: true, opacity: 0.28, depthWrite: false });
      o.castShadow = false;
    });
    this.model = m.root;
    this.model.visible = false;
    this.scene.add(this.model);
  }

  // Jede Runde neu aufnehmen
  lapStarted() {
    this.rec = [];
    this.nextSample = 0;
  }

  record(car, lapTime) {
    if (lapTime < this.nextSample) return;
    this.nextSample = lapTime + 1 / RATE;
    const p = car.physics;
    this.rec.push(+p.position.x.toFixed(2), +p.position.z.toFixed(2), +p.yaw.toFixed(3));
  }

  // Runde fertig: schneller als der Geist? Dann wird sie der neue Geist.
  lapFinished(lapTime) {
    const improved = !this.best || lapTime < this.best.time;
    if (improved && this.rec.length > RATE * 3 * 3) {
      this.best = { time: lapTime, data: this.rec };
      try { localStorage.setItem(key(this.trackId), JSON.stringify(this.best)); } catch { /* voll */ }
      if (!this.model) this.#makeModel();
    }
    this.lapStarted();
    return improved;
  }

  // Geist an die Stelle bewegen, an der er nach `lapTime` Sekunden war
  update(lapTime, playerPos) {
    if (!this.model || !this.best) return;
    const d = this.best.data, n = d.length / 3;
    const f = lapTime * RATE, i = Math.floor(f);
    if (i >= n - 1) { this.model.visible = false; return; }
    const t = f - i, a = i * 3, b = a + 3;
    let dy = d[b + 2] - d[a + 2];
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.model.position.set(d[a] + (d[b] - d[a]) * t, 0, d[a + 1] + (d[b + 1] - d[a + 1]) * t);
    this.model.rotation.y = d[a + 2] + dy * t;
    // Ausblenden, wenn der Geist direkt im Spieler-Auto steckt
    this.model.visible = this.model.position.distanceTo(playerPos) > 3;
  }

  // Abstand zum Geist in Sekunden (positiv = langsamer als der Geist)
  dispose() {
    if (this.model) weg(this.scene, this.model);
  }
}

// Geist entfernen und seine eigenen Farben freigeben (die Formen teilt er sich mit den echten Autos)
function weg(scene, model) {
  scene.remove(model);
  model.traverse((o) => { if (o.isMesh) o.material.dispose(); });
}

function load(trackId) {
  try {
    const g = JSON.parse(localStorage.getItem(key(trackId)) || 'null');
    return g && Array.isArray(g.data) ? g : null;
  } catch {
    return null;
  }
}

// Medaillen-Geist: eine aufgezeichnete KI-Runde, abgespielt genau im Tempo der Medaillen-Zeit.
// Runde 1 = stehender Start, ab Runde 2 = fliegende Runde.
export class MedalGhost {
  constructor(scene, rec, target, level) {
    this.scene = scene;
    this.rec = rec;
    this.k = rec.times[1] / target;              // > 1 = schneller abspielen als aufgenommen
    const col = ['#cd7f32', '#c8d2e0', '#ffc83d'][level - 1];
    const m = createCarModel({ primary: col, secondary: col, accent: '#ffffff' });
    m.root.traverse((o) => {
      if (!o.isMesh) return;
      o.material = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.34, depthWrite: false });
      o.castShadow = false;
    });
    this.model = m.root;
    this.model.visible = false;
    scene.add(this.model);
  }

  update(lap, lapTime, playerPos) {
    const d = this.rec.data[lap < 1 ? 0 : 1], n = d.length / 3;   // lap = abgeschlossene Runden
    const f = lapTime * 20 * this.k, i = Math.floor(f);
    if (i >= n - 1 || i < 0) { this.model.visible = false; return; }
    const t = f - i, a = i * 3, b = a + 3;
    let dy = d[b + 2] - d[a + 2];
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.model.position.set(d[a] + (d[b] - d[a]) * t, 0, d[a + 1] + (d[b + 1] - d[a + 1]) * t);
    this.model.rotation.y = d[a + 2] + dy * t;
    this.model.visible = this.model.position.distanceTo(playerPos) > 3;
  }

  dispose() {
    weg(this.scene, this.model);
  }
}
