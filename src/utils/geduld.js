// Teile, deren Grafik-Programm noch übersetzt wird, kurz auslassen, statt das ganze Bild anzuhalten.
// three fragt ein Programm beim ersten Zeichnen ab, und diese Abfrage wartet, bis es fertig ist (nach einem Update zusammen fast eine Minute).
import * as THREE from 'three';

const HALT = { halt: true }, FERTIG = 0x91B1, HOECHSTENS = 45000;   // COMPLETION_STATUS_KHR; nach 45 s lieber doch warten
export function geduldig(r) {
  const gl = r.getContext(); if (!gl.getExtension('KHR_parallel_shader_compile')) return;
  const seit = new WeakMap(), frage = gl.getProgramParameter.bind(gl), malen = r.renderBufferDirect; let an = false;
  r.ausgelassen = 0;
  // Himmelslicht (768 breit) ist auf dem Handy fast so breit wie das Bild: deshalb auch das Seitenverhältnis prüfen, sonst fehlt Licht und draußen ist es dunkel
  const wieBild = (z) => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; return !z.isWebGLCubeRenderTarget && z.width >= w * 0.9 && Math.abs((z.width * h) / (z.height * w) - 1) < 0.03; };
  gl.getProgramParameter = (p, was) => {
    if (an && was !== FERTIG && !frage(p, FERTIG)) { const t = performance.now(), s = seit.get(p); if (!s) seit.set(p, t); if (!s || t - s < HOECHSTENS) throw HALT; }
    return frage(p, was);
  };
  r.renderBufferDirect = function (cam, scene, geo, mat, obj, group) {
    const z = r.getRenderTarget(), schatten = mat.isMeshDepthMaterial || mat.isMeshDistanceMaterial;   // Schatten werden jedes Bild neu gemalt; Spiegelbilder und Effekte müssen vollständig sein
    if (!schatten && !r.nurFertige && ((mat.isShaderMaterial && !cam.isPerspectiveCamera) || (z && z.width > 4 && !wieBild(z)))) return malen.call(r, cam, scene, geo, mat, obj, group);
    an = true; try { malen.call(r, cam, scene, geo, mat, obj, group); obj.userData.fehlt = false; } catch (e) { if (e !== HALT) throw e; r.ausgelassen++; obj.userData.fehlt = true; } finally { an = false; }
  };
}
// Die Rechner fürs Himmelslicht einmal vorweg übersetzen und behalten. Sonst stellen sie sich hinter der ganzen Stadt an und das Bild steht so lange.
let licht = null;
export function lichtVorweg(r) { if (licht) return; licht = new THREE.PMREMGenerator(r); licht.compileEquirectangularShader(); const a = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; const weg = THREE.Material.prototype.dispose; THREE.Material.prototype.dispose = function () { if (this.name !== 'PMREM.Background') weg.call(this); };   // dieses Programm behalten, sonst wird es bei jedem neuen Himmelslicht neu gebaut und das Bild steht
  try { licht.fromScene(new THREE.Scene(), 0.04).dispose(); } finally { THREE.Material.prototype.dispose = weg; } r.shadowMap.autoUpdate = a; }
// Warten, bis ein paar Bilder nacheinander nichts mehr fehlt
export async function bisVollstaendig(r, ms = 30000) {
  if (r.ausgelassen === undefined) return; const ende = performance.now() + ms; let gut = 0;
  while (gut < 3 && performance.now() < ende) { const a = r.ausgelassen; await new Promise((f) => { const t = setTimeout(f, 200); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); f(); })); }); gut = r.ausgelassen === a ? gut + 1 : 0; }
}
