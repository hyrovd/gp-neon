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
    const frameMat = new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.35, metalness: 0.3 });
    for (const side of [-1, 1]) {
      // jeder Spiegel zeigt seine Hälfte des Rückblicks, seitenverkehrt wie ein echter Spiegel
      const geo = new THREE.PlaneGeometry(0.2, 0.085);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (side < 0 ? 0.5 : 1) - uv.getX(i) * 0.5);
      const glass = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.rt.texture, toneMapped: false }));
      // Gehäuse: abgerundeter Rahmen + tropfenförmige Schale nach vorne + schmaler Halter
      const rr = new THREE.Shape(), w = 0.118, h = 0.054, r = 0.022;
      rr.moveTo(-w + r, -h); rr.lineTo(w - r, -h); rr.quadraticCurveTo(w, -h, w, -h + r); rr.lineTo(w, h - r); rr.quadraticCurveTo(w, h, w - r, h);
      rr.lineTo(-w + r, h); rr.quadraticCurveTo(-w, h, -w, h - r); rr.lineTo(-w, -h + r); rr.quadraticCurveTo(-w, -h, -w + r, -h);
      const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(rr, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 6 }), frameMat);
      frame.position.z = -0.02;
      const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), frameMat);
      shell.scale.set(0.118, 0.045, 0.054);
      shell.rotation.x = Math.PI / 2;
      shell.position.z = 0.0;
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.07, 0.03), frameMat);
      stalk.position.set(side * 0.02, -0.085, 0.02);
      stalk.rotation.z = side * 0.35;
      const holder = new THREE.Group();
      holder.add(frame, shell, stalk);
      glass.position.z = -0.0245;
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
