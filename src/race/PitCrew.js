import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Boxencrew am PIT-Feld: Mechaniker in Teamfarbe, Ampel ("Lollipop") vor dem Auto.
// Beim Stopp laufen sie an die Räder (Schlagschrauber!), die Ampel springt von Rot auf Grün.
// Wartet sonst neben der Box.

function person(color) {
  const parts = [
    new THREE.CylinderGeometry(0.2, 0.24, 0.75, 7).translate(0, 1.05, 0),   // Oberkörper
    new THREE.CylinderGeometry(0.09, 0.09, 0.7, 5).translate(-0.11, 0.35, 0),  // Beine
    new THREE.CylinderGeometry(0.09, 0.09, 0.7, 5).translate(0.11, 0.35, 0),
  ];
  const body = mergeGeometries(parts);
  const helmet = new THREE.SphereGeometry(0.17, 10, 8).translate(0, 1.58, 0);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(body, new THREE.MeshStandardMaterial({ color, roughness: 0.6 })));
  g.add(new THREE.Mesh(helmet, new THREE.MeshStandardMaterial({ color: '#f2f2f2', roughness: 0.25, metalness: 0.2 })));
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export class PitCrew {
  // pos = Mitte des PIT-Felds, tangent = Fahrtrichtung, side = seitlich (zur Boxengasse = -side)
  constructor(scene, pos, tangent, side, color = '#FF2E88') {
    this.scene = scene;
    this.group = new THREE.Group();
    this.center = pos.clone();
    this.t = tangent.clone().normalize();
    this.side = side.clone().normalize();
    this.crew = [];
    // 4 Räder: vorne/hinten links/rechts (relativ zur Feldmitte), jeweils 2 Leute
    const wheels = [[1.75, 1], [1.75, -1], [-1.65, 1], [-1.65, -1]];
    for (const [f, s] of wheels) {
      for (let k = 0; k < 2; k++) {
        const p = person(color);
        const work = this.#at(f + (k ? 0.35 : -0.35), s * 1.45);
        const wait = this.#at(f * 0.8 + (k ? 0.5 : -0.5), -4.2 - k * 0.6);   // wartet an der Boxenmauer
        p.position.copy(wait);
        p.userData = { work, wait, phase: Math.random() * 6 };
        this.group.add(p);
        this.crew.push(p);
      }
    }
    // Front-Wagenheber-Mann und Ampel vor dem Auto
    const jack = person(color);
    jack.userData = { work: this.#at(3.4, 0), wait: this.#at(4.2, -4.4), phase: 0 };
    jack.position.copy(jack.userData.wait);
    this.group.add(jack);
    this.crew.push(jack);
    // Signal-Ständer direkt vor dem Auto (neben der Fahrlinie): Lampe zeigt zum Fahrer
    const poleMat = new THREE.MeshStandardMaterial({ color: '#30343c', metalness: 0.6, roughness: 0.4 });
    const post = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.7, 0.1), poleMat);
    pole.position.y = 0.85;
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.2), poleMat);
    box.position.y = 1.85;
    this.lamp = new THREE.Mesh(new THREE.CircleGeometry(0.17, 18), new THREE.MeshBasicMaterial({ color: '#ff2030', toneMapped: false }));
    this.lamp.position.set(0, 1.85, 0.11);
    post.add(pole, box, this.lamp);
    post.position.copy(this.#at(4.4, -3.0));
    // Vorderseite (lokal +z) zeigt gegen die Fahrtrichtung, also zum ankommenden Auto
    post.rotation.y = Math.atan2(-this.t.x, -this.t.z);
    this.post = post;
    this.group.add(post);
    // alle schauen zur Strecke
    for (const p of this.crew) p.rotation.y = Math.atan2(this.side.x, this.side.z);
    this.active = false;
    this.done = false;
    scene.add(this.group);
  }

  #at(along, lateral) {
    return this.center.clone().addScaledVector(this.t, along).addScaledVector(this.side, lateral).setY(0);
  }

  // stop: true während des Boxenstopps; left = Sekunden bis fertig
  update(dt, stop, left = 0, time = 0) {
    for (const p of this.crew) {
      const u = p.userData, target = stop ? u.work : u.wait;
      p.position.lerp(target, Math.min(1, dt * (stop ? 9 : 3)));
      // Arbeiten: ducken und wackeln (Schlagschrauber), sonst leicht wippen
      const busy = stop && p.position.distanceTo(u.work) < 0.4;
      p.scale.y += ((busy ? 0.7 : 1) - p.scale.y) * Math.min(1, dt * 10);
      p.position.y = busy ? Math.abs(Math.sin(time * 30 + u.phase)) * 0.03 : Math.abs(Math.sin(time * 2 + u.phase)) * 0.02;
    }
    // Ampel: rot während des Stopps, grün in der letzten halben Sekunde und danach kurz
    const green = !stop || left < 0.4;
    this.lamp.material.color.set(green ? '#20ff60' : '#ff2030');
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
  }
}
