import * as THREE from 'three';
import { Topf, box, cyl } from '../world/Topf.js?v=20261230110113';
import { fest, HAUT } from '../world/Leute.js?v=20261230110113';
import { reifen } from '../world/Boxengasse.js?v=20261230110113';

// Boxencrew am PIT-Feld: Mechaniker in Teamfarbe, Ampel ("Lollipop") vor dem Auto.
// Beim Stopp laufen sie an die Räder (Schlagschrauber!), die Ampel springt von Rot auf Grün.
// Wartet sonst neben der Box.

const MAT = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
// Mechaniker mit Helm: stehend (wartet) und kniend (arbeitet), dazu Werkzeug je Aufgabe
function person(color, art, mat, n) {
  const g = new THREE.Group(), dunkel = new THREE.Color(color).getHSL({}).l < 0.25, o = { shirt: color, hose: dunkel ? '#3a404c' : '#1c1f27', haut: '#15171c', helm: n === 8 ? '#ffc83d' : dunkel ? '#eef1f6' : '#23262e', lang: true }, steh = new Topf(), knie = new Topf();
  steh.fertig(fest({ ...o, pose: art === 'reifen' ? 'tragen' : 'steh' })); knie.fertig(fest({ ...o, pose: art === 'heber' ? 'tragen' : 'knie', bueck: art === 'heber' ? 0.35 : 0 }));
  if (art === 'reifen') { reifen(steh, 0, 1.12, 0.52, '#ff3040'); reifen(knie, 0, 0.36, 0.62, '#ff3040'); }
  if (art === 'schrauber') { for (const [t, y, z] of [[steh, 0.86, 0.12], [knie, 0.62, 0.6]]) { t.add(cyl(0.05, 0.05, 0.3, 10), '#ffc83d', -0.16, y, z, Math.PI / 2); t.add(box(0.05, 0.2, 0.07), '#20242e', -0.16, y - 0.12, z - 0.08); t.add(cyl(0.015, 0.015, 0.7, 5), '#20d5ff', -0.2, y - 0.2, z - 0.45, 1.0); } }
  if (art === 'heber') for (const t of [steh, knie]) { t.add(box(0.5, 0.08, 1.3), '#d8231f', 0, 0.12, 0.95); t.add(cyl(0.03, 0.03, 1.1, 8), '#d8dde6', 0, 0.55, 0.45, -0.5); for (const q of [-1, 1]) t.add(cyl(0.1, 0.1, 0.06, 12), '#15171c', q * 0.26, 0.1, 0.45, 0, 0, Math.PI / 2); }
  g.steh = steh.mesh(mat, true); g.knie = knie.mesh(mat, true); g.knie.visible = false; g.add(g.steh, g.knie); return g;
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
    const mat = MAT(); let nr = 0;
    const wheels = [[1.75, 1], [1.75, -1], [-1.65, 1], [-1.65, -1]];
    for (const [f, s] of wheels) {
      for (let k = 0; k < 2; k++) {
        const p = person(color, k ? 'reifen' : 'schrauber', mat, nr++);
        const work = this.#at(f + (k ? 0.35 : -0.35), s * 1.45);
        const wait = this.#at(f * 0.8 + (k ? 0.5 : -0.5), -4.2 - k * 0.6);   // wartet an der Boxenmauer
        p.position.copy(wait);
        p.userData = { work, wait, phase: Math.random() * 6, dreh: Math.atan2(-this.side.x * s, -this.side.z * s) };
        this.group.add(p);
        this.crew.push(p);
      }
    }
    // Front-Wagenheber-Mann und Ampel vor dem Auto
    const jack = person(color, 'heber', mat, nr++);
    jack.userData = { work: this.#at(3.4, 0), wait: this.#at(4.2, -4.4), phase: 0, dreh: Math.atan2(-this.t.x, -this.t.z) };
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
    this.zurStrecke = Math.atan2(this.side.x, this.side.z); for (const p of this.crew) p.rotation.y = this.zurStrecke;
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
      p.steh.visible = !busy; p.knie.visible = busy; const ziel = busy ? u.dreh : stop ? Math.atan2(target.x - p.position.x, target.z - p.position.z) : this.zurStrecke; let d = ziel - p.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); p.rotation.y += d * Math.min(1, dt * 12);
      p.position.y = busy ? Math.abs(Math.sin(time * 30 + u.phase)) * 0.012 : stop ? Math.abs(Math.sin(time * 14 + u.phase)) * 0.06 : Math.abs(Math.sin(time * 2 + u.phase)) * 0.008;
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
