import * as THREE from 'three';

// Grafik-Programme im Hintergrund vorbereiten. Ohne das wartet der Browser beim ersten Zeichnen auf jedes einzeln und das Bild steht sekundenlang.
export const WEIT = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6)];   // Schnittebene, die nichts abschneidet: gleiche Programme mit und ohne Schnitt
let rt = null;
export async function vorwaermen(r, scene, cam, { schnitt = false, ms = 9000, malen = 6000, weiter = () => true } = {}) {
  const alt = r.getRenderTarget(), ebenen = r.clippingPlanes, auto = r.autoClear; rt ||= new THREE.WebGLRenderTarget(4, 4);
  try {
    r.clippingPlanes = schnitt ? WEIT : []; r.setRenderTarget(rt); r.render(new THREE.Scene(), cam);   // leeres Bild: stellt die Zahl der Schnittebenen ein
    for (const ziel of [rt, null]) { r.setRenderTarget(ziel); r.compile(scene, cam); }                 // einmal für Spiegel und Effekte, einmal für das Bild selbst
  } catch (e) { console.warn('Vorbereiten', e); } finally { r.setRenderTarget(alt); r.clippingPlanes = ebenen; r.autoClear = auto; }
  const ende = performance.now() + ms;
  const pause = (t) => new Promise((f) => setTimeout(f, t));
  while (weiter() && performance.now() < ende && !r.info.programs.every((p) => p.isReady())) await pause(25);
  // Alles einmal winzig und unsichtbar zeichnen, immer nur ein paar Teile pro Bild: so kommen auch Formen und Bilder schon auf die Grafikkarte
  const teile = []; scene.traverseVisible((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !o.isReflector) teile.push(o); });
  const auge = cam.clone(), px = new Uint8Array(4); auge.layers.set(31); const schluss = performance.now() + malen;
  for (let i = 0; weiter() && i < teile.length && performance.now() < schluss;) {
    const t0 = performance.now(), z = r.getRenderTarget(), e = r.clippingPlanes, s = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.clippingPlanes = schnitt ? WEIT : []; r.setRenderTarget(rt);
    scene.traverse((o) => { if (o.isLight) o.layers.enable(31); });
    try {
      while (i < teile.length && performance.now() - t0 < 9) {
        const l = teile.slice(i, i += 6), c = l.map((o) => o.frustumCulled); for (const o of l) { o.layers.enable(31); o.frustumCulled = false; }
        try { r.render(scene, auge); r.readRenderTargetPixels(rt, 0, 0, 1, 1, px); } finally { l.forEach((o, k) => { o.layers.disable(31); o.frustumCulled = c[k]; }); }
      }
    } catch (x) { console.warn('Vorbereiten', x); i = teile.length; } finally { r.setRenderTarget(z); r.clippingPlanes = e; r.shadowMap.autoUpdate = s; }
    await pause(8);
  }
  return weiter();   // false = abgebrochen, später nochmal
}
