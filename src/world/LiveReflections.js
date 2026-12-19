import * as THREE from 'three';

// Ultra: echte Spiegelungen auf dem eigenen Auto. Eine kleine Rundum-Kamera (Würfel, 6 Seiten) sitzt im Auto
// und fotografiert die Umgebung – Tribünen, Bäume, Brücken, Himmel und Gegner ziehen dann über den Lack.
// Damit es nicht ruckelt, wird pro Bild nur EINE Würfelseite neu gezeichnet (alle 6 Bilder ist der Würfel neu).
// Die Seiten schauen nur 90° weit, also zeichnet jede nur einen kleinen Teil der Strecke.
export class LiveReflections {
  constructor(size = 128) {
    // (weiche/scharfe Spiegelstufen rechnet three.js daraus selbst – keine Mipmaps nötig)
    this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter });
    this.cube = new THREE.CubeCamera(0.5, 12000, this.rt);
    this.face = 0;
    this.mats = new Set();
  }

  // Alle Lack-/Carbon-/Chrom-Materialien des Autos bekommen die Live-Spiegelung
  attach(car) {
    this.detach();
    this.car = car;
    car.body.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        if (!m || !m.isMeshStandardMaterial || m.transparent) continue;
        if (m.metalness < 0.2 && m.roughness > 0.5 && !m.isMeshPhysicalMaterial) continue;   // matte Teile brauchen es nicht
        this.mats.add(m);
        m.userData.liveOld = m.envMap;
        m.envMap = this.rt.texture;
        m.needsUpdate = true;
      }
    });
  }

  detach() {
    for (const m of this.mats) { m.envMap = m.userData.liveOld || null; m.needsUpdate = true; }
    this.mats.clear();
    this.car = null;
  }

  // Jedes Bild: eine Seite des Würfels neu zeichnen
  update(renderer, scene) {
    const car = this.car;
    if (!car || !car.object.parent) return;
    const cam = this.cube;
    if (cam.coordinateSystem !== renderer.coordinateSystem) { cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem(); }
    cam.position.copy(car.object.position).setY(car.object.position.y + 0.7);
    cam.updateMatrixWorld();
    const faceCam = cam.children[this.face];
    const prevRT = renderer.getRenderTarget(), prevXr = renderer.xr.enabled, shadow = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;   // Schatten sind schon fürs Hauptbild berechnet
    car.object.visible = false;               // das Auto soll sich nicht selbst spiegeln
    renderer.setRenderTarget(this.rt, this.face);
    renderer.render(scene, faceCam);
    car.object.visible = true;
    renderer.setRenderTarget(prevRT);
    renderer.shadowMap.autoUpdate = shadow;
    renderer.xr.enabled = prevXr;
    if (this.face === 5) this.rt.texture.needsPMREMUpdate = true;   // three.js macht daraus weiche/scharfe Spiegelstufen
    this.face = (this.face + 1) % 6;
  }

  dispose() {
    this.detach();
    this.rt.dispose();
  }
}
