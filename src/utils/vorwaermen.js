import * as THREE from 'three';

// Grafik-Programme im Hintergrund vorbereiten. Ohne das wartet der Browser beim ersten Zeichnen auf jedes einzeln und das Bild steht sekundenlang.
export const WEIT = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6)];   // Schnittebene, die nichts abschneidet: gleiche Programme mit und ohne Schnitt
let rt = null, wieSchirm = null;
// Ohne Effekte malt das Spiel direkt auf den Bildschirm: dafür ein winziges Bild mit genau denselben Farb-Einstellungen, sonst wird das falsche Programm vorbereitet
const schirmBild = (r) => { if (!wieSchirm) { wieSchirm = new THREE.WebGLRenderTarget(4, 4, { samples: 4 }); wieSchirm.isXRRenderTarget = true; wieSchirm.texture.internalFormat = 'RGBA8'; } wieSchirm.texture.colorSpace = r.outputColorSpace; return wieSchirm; };
export async function vorwaermen(r, scene, cam, { schnitt = false, ms = 9000, malen = 6000, weiter = () => true, haeppchen = false, schirm = false, vorher = () => {}, nachher = () => {} } = {}) {
  const pause = (t) => new Promise((f) => setTimeout(f, t)), info = (window.__warm = { stuecke: 0, max: {} }), mess = (n, t) => { info.max[n] = Math.max(info.max[n] || 0, Math.round(performance.now() - t)); };
  if (haeppchen) await inHaeppchen(r, scene, cam, { schirm, weiter, vorher, nachher, pause, info, mess });
  const alt = r.getRenderTarget(), ebenen = r.clippingPlanes, auto = r.autoClear; rt ||= new THREE.WebGLRenderTarget(4, 4);
  if (!haeppchen) { vorher();
  try {
    r.clippingPlanes = schnitt ? WEIT : []; r.setRenderTarget(rt); r.render(new THREE.Scene(), cam);   // leeres Bild: stellt die Zahl der Schnittebenen ein
    for (const ziel of [rt, null]) { r.setRenderTarget(ziel); r.compile(scene, cam); }                 // einmal für Spiegel und Effekte, einmal für das Bild selbst
  } catch (e) { console.warn('Vorbereiten', e); } finally { nachher(); r.setRenderTarget(alt); r.clippingPlanes = ebenen; r.autoClear = auto; } }
  const ende = performance.now() + ms;
  while (weiter() && performance.now() < ende && !r.info.programs.every((p) => p.isReady())) await pause(25);
  // Alles einmal winzig und unsichtbar zeichnen, immer nur ein paar Teile pro Bild: so kommen auch Formen und Bilder schon auf die Grafikkarte
  const teile = []; vorher(); scene.traverseVisible((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !o.isReflector) teile.push(o); }); const drin = new Set(teile); scene.traverse((o) => { if (o.userData.vorab && !drin.has(o)) teile.push(o); }); nachher();   // vorab: gerade unsichtbar, wird aber gleich gebraucht (Verkehr)
  const malBild = schirm ? schirmBild(r) : rt, auge = cam.clone(), px = new Uint8Array(4); auge.layers.set(31); const schluss = performance.now() + malen;
  let zaeh = false; info.teile = teile.length; const tM = performance.now();
  for (let i = 0; weiter() && i < teile.length && performance.now() < schluss;) {
    const t0 = performance.now(), z = r.getRenderTarget(), e = r.clippingPlanes, s = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = !!haeppchen; r.clippingPlanes = schnitt ? WEIT : []; r.setRenderTarget(malBild); vorher();
    scene.traverse((o) => { if (o.isLight) o.layers.enable(31); });
    try {
      while (i < teile.length && performance.now() - t0 < 9) {
        const l = teile.slice(i, i += zaeh ? 1 : 6), c = l.map((o) => o.frustumCulled), sv = l.map((o) => [o.visible, o.count]); for (const o of l) { if (o.userData.vorab) { o.visible = true; if (o.isInstancedMesh && !o.count) o.count = 1; } o.layers.enable(31); o.frustumCulled = false; }
        const t1 = performance.now(); try { r.render(scene, auge); if (schirm) { r.setRenderTarget(rt); r.readRenderTargetPixels(rt, 0, 0, 1, 1, px); r.setRenderTarget(malBild); } else r.readRenderTargetPixels(rt, 0, 0, 1, 1, px); } finally { zaeh = performance.now() - t1 > 25; info.fertig = i; info.sek = Math.round((performance.now() - tM) / 100) / 10; if (performance.now() - t1 > 60) (info.schwer ||= []).push([Math.round(performance.now() - t1), ...l.map((o) => o.name || o.material?.type || o.type)].join(' ')); mess('malen', t1); l.forEach((o, k) => { o.layers.disable(31); o.frustumCulled = c[k]; if (o.userData.vorab) { o.visible = sv[k][0]; if (o.isInstancedMesh) o.count = sv[k][1]; } }); }
      }
    } catch (x) { console.warn('Vorbereiten', x); i = teile.length; } finally { nachher(); r.setRenderTarget(z); r.clippingPlanes = e; r.shadowMap.autoUpdate = s; if (haeppchen) r.shadowMap.needsUpdate = true; }   // Schatten gleich mit vorbereiten
    await pause(8);
  }
  return weiter();   // false = abgebrochen, später nochmal
}

// Wie oben, aber immer nur ein paar Materialien pro Bild, damit das Spiel dabei weiterläuft
async function inHaeppchen(r, scene, cam, { schirm, weiter, vorher, nachher, pause, info, mess }) {
  rt ||= new THREE.WebGLRenderTarget(4, 4); const art = new Map();
  scene.traverse((o) => { for (const m of [o.material].flat()) if (m) { const k = [m.uuid, o.isInstancedMesh, !!o.instanceColor, o.isSkinnedMesh, o.receiveShadow, Object.keys(o.geometry?.attributes || {})].join(); if (!art.has(k)) art.set(k, o); } });
  const L = [...art.values()]; info.stuecke = L.length;
  for (const ziel of schirm ? [null] : [rt, null]) for (let i = 0;   /* ohne Effekte gibt es keine Spiegelbilder: halb so viele Programme */ i < L.length && weiter();) {
    const t = performance.now(), alt = r.getRenderTarget(); vorher();
    try { r.setRenderTarget(ziel); while (i < L.length && performance.now() - t < 8) { const o = L[i++], kinder = o.children; o.children = []; const t1 = performance.now(); try { r.compile(o, cam, scene); } finally { o.children = kinder; mess('uebersetzen', t1); } } }
    catch (e) { console.warn('Vorbereiten', e); i = L.length; } finally { nachher(); r.setRenderTarget(alt); }
    await pause(8);
  }
}
