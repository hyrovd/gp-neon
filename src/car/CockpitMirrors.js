import * as THREE from 'three';

// Echte Rückspiegel in der Fahrer-Sicht: eine kleine Kamera schaut nach hinten, ihr Bild erscheint
// (gespiegelt) in zwei Spiegeln links und rechts. Wird nur im Cockpit und nicht bei "Niedrig" gerendert.
export class CockpitMirrors {
  constructor(parent) {
    this.rt = new THREE.WebGLRenderTarget(320, 120, { samples: 0 });
    this.rt.texture.colorSpace = THREE.SRGBColorSpace;
    this.cam = new THREE.PerspectiveCamera(42, 320 / 120, 0.5, 900);
    this.group = new THREE.Group();
    this.group.name = 'CockpitMirrors';
    this.group.visible = false;
    const frameMat = new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.5 });
    for (const side of [-1, 1]) {
      // jeder Spiegel zeigt seine Hälfte des Rückblicks, seitenverkehrt wie ein echter Spiegel
      const geo = new THREE.PlaneGeometry(0.2, 0.085);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (side < 0 ? 0.5 : 1) - uv.getX(i) * 0.5);
      const glass = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.rt.texture, toneMapped: false }));
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.11, 0.03), frameMat);
      const holder = new THREE.Group();
      holder.add(frame);
      glass.position.z = -0.016;
      glass.rotation.y = Math.PI;      // zeigt zum Fahrer
      holder.add(glass);
      holder.position.set(side * 0.5, 0.78, 0.56);
      holder.rotation.y = -side * 0.12;  // leicht zum Fahrer gedreht
      this.group.add(holder);
    }
    parent.add(this.group);
    this.frame = 0;
  }

  // Rückblick rendern (jedes zweite Bild reicht)
  render(renderer, scene, car, hide = []) {
    if (!this.group.visible) return;
    if (this.frame++ % 2) return;
    const ph = car.physics, fwd = ph.forward;
    this.cam.position.copy(ph.position).addScaledVector(fwd, -0.6).setY(ph.position.y + 1.05);
    this.cam.lookAt(this.cam.position.clone().addScaledVector(fwd, -30).setY(ph.position.y + 0.6));
    const vis = hide.map((o) => o && o.visible);
    hide.forEach((o) => o && (o.visible = false));
    this.group.visible = false;
    const prev = renderer.getRenderTarget(), shadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt);
    renderer.render(scene, this.cam);
    renderer.setRenderTarget(prev);
    renderer.shadowMap.autoUpdate = shadow;
    this.group.visible = true;
    hide.forEach((o, i) => o && (o.visible = vis[i]));
  }

  dispose() {
    this.group.removeFromParent();
    this.rt.dispose();
  }
}
