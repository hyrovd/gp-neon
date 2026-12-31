// Was komplett hinter Häusern und Wänden steckt, wird nicht gezeichnet.
// Die Grafikkarte meldet, ob von einem Teil etwas zu sehen war. Wenn nicht, wird es ausgelassen und nur noch sein unsichtbarer Kasten geprüft.
// Schatten bleiben immer vollständig. Im Zweifel wird gezeichnet. Bisher nur auf Hoch an: auf den anderen Stufen wich das Bild in der Ferne leicht ab.
import * as THREE from 'three';

const PRUEF = 8, KASTEN = 2, RUHE = 90, SELBST = 4;   // große Kacheln (Kasten ist fast immer irgendwo zu sehen): das Teil selbst alle 4 Bilder zeichnen und dabei prüfen
const BREIT = 40, NAH = 25;   // was näher ist (bei Tempo noch mehr), wird immer gezeichnet: sonst fehlt an der Ecke kurz die Straße   // sichtbare Teile alle 8 Bilder prüfen, kleine versteckte alle 2 mit einem Kasten; so viele Bilder Pause, wenn die Kamera im Kasten steht
export function verdecktAn(r, spiel) {
  const gl = r.getContext(); if (!gl.beginQuery || r.verdeckt) return;
  const malen = r.renderBufferDirect, Z = new WeakMap(), frei = [], M = new THREE.Matrix4(), B = new THREE.Box3(), C = new THREE.Vector3(), S = new THREE.Vector3(), alt = new THREE.Vector3(), weg = new THREE.Vector3();
  const v = r.verdeckt = { an: true, weg: 0, gemalt: 0, kaesten: 0, zuletzt: { weg: 0, gemalt: 0, kaesten: 0 } };
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, transparent: true }));
  box.name = 'Verdeckt'; box.frustumCulled = false; box.renderOrder = 1e9; box.matrixAutoUpdate = false; box.raycast = () => {};
  let bild = 0, liste = [], offen = [], tempo = 0, neu = true, nr = 0, zuviel = 0;
  const frage = (z, art, fn) => { const q = frei.pop() || gl.createQuery(); gl.beginQuery(art, q); try { fn(); } finally { gl.endQuery(art); } z.q = q; z.qBild = bild; offen.push(z); };
  // Antworten vom letzten Bild abholen, ohne zu warten
  const holen = () => {
    const rest = [];
    for (const z of offen) {
      if (!gl.getQueryParameter(z.q, gl.QUERY_RESULT_AVAILABLE)) { rest.push(z); continue; }
      const da = gl.getQueryParameter(z.q, gl.QUERY_RESULT) > 0; frei.push(z.q); z.q = null;
      if (z.nichts || z.qStand !== nr) { z.nichts = false; continue; }
      if (z.vomKasten) { if (da) { z.aus = false; if (bild - z.seit < 30) z.selbst = true; } }
      else if (da) z.aus = false; else if (!z.aus && bild >= z.ruhe) { const b = kasten(z.o); if (!b || b.isEmpty()) { z.ruhe = bild + RUHE; continue; } (z.kasten ||= new THREE.Box3()).copy(b).applyMatrix4(z.o.matrixWorld); if (nah(z)) { z.ruhe = bild + 15; continue; } z.aus = true; z.seit = bild; if (z.selbst === undefined) { z.kasten.getSize(S); z.selbst = Math.max(S.x, S.z) > BREIT; } }
    }
    offen = rest; zuviel = rest.length > 4000 ? zuviel + 1 : 0; if (zuviel > 60) v.an = false;   // Antworten kommen nie: lieber wieder alles zeichnen
  };
  const neuesBild = (cam) => {
    bild++; v.zuletzt = { weg: v.weg, gemalt: v.gemalt, kaesten: v.kaesten }; v.weg = v.gemalt = v.kaesten = 0; liste = [];
    cam.getWorldPosition(C); weg.subVectors(C, alt); alt.copy(C); tempo = weg.length(); if (tempo > 8) nr++;   // Kamera gesprungen: alles neu
    holen();
  };
  const kasten = (o) => {   // Kasten in der Welt; bei Mengen über alle Stücke
    const g = o.geometry; let k = o.isInstancedMesh ? o : g; const ver = o.isInstancedMesh ? o.instanceMatrix.version + o.count * 1e6 : 0;
    if (!k.boundingBox || (o.isInstancedMesh && o.userData.kVer !== ver)) { k.computeBoundingBox(); if (o.isInstancedMesh) { if (o.userData.kVer !== undefined) o.userData.kNeu = (o.userData.kNeu || 0) + 1; o.userData.kVer = ver; } }
    return k.boundingBox;
  };
  const nah = (z) => z.kasten.distanceToPoint(C) < NAH + tempo * 40;
  const pruefeKaesten = (cam, sc) => {
    for (const z of liste) {
      if (z.q) continue; const b = kasten(z.o); if (!b || b.isEmpty()) { z.aus = false; continue; }
      B.copy(b).applyMatrix4(z.o.matrixWorld); B.getCenter(S); B.expandByScalar(0.6 + tempo * 5 + S.distanceTo(C) * 0.012);
      if (B.distanceToPoint(C) < 1.5) { z.aus = false; z.selbst = true; z.ruhe = bild + RUHE; continue; }
      B.getCenter(S); M.makeTranslation(S); B.getSize(S); box.matrixWorld.copy(M).scale(S); box.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, box.matrixWorld);
      frage(z, gl.ANY_SAMPLES_PASSED_CONSERVATIVE, () => malen.call(r, cam, sc, box.geometry, box.material, box, null)); z.vomKasten = true; z.qStand = nr; z.nichts = !!box.userData.fehlt; v.kaesten++;
    }
    liste = [];
  };
  r.renderBufferDirect = function (cam, scene, geo, mat, obj, group) {
    const haupt = v.an && spiel.settings.data.graphics.quality === 'high' && spiel.pursuit && cam === spiel.camera && !r.nurFertige && !mat.isMeshDepthMaterial && !mat.isMeshDistanceMaterial;
    if (obj === box) { if (haupt && !spiel.scene.overrideMaterial) pruefeKaesten(cam, scene); return; }
    if (!haupt || scene !== spiel.scene || scene.overrideMaterial || !obj.isMesh || obj.isSkinnedMesh || !obj.frustumCulled || !mat.depthTest || obj.renderOrder > 1e6) return malen.call(r, cam, scene, geo, mat, obj, group);
    const rf = r.info.render.frame; if (rf !== v.rf) { v.rf = rf; neuesBild(cam); }
    if (obj.userData.kNeu > 3) return malen.call(r, cam, scene, geo, mat, obj, group);   // bewegt sich dauernd
    let L = Z.get(obj); if (!L) Z.set(obj, L = new Map()); const k = group ? group.start : -1; let z = L.get(k);
    if (!z) L.set(k, z = { o: obj, aus: false, q: null, ruhe: 0, seit: 0, letzt: -9, takt: (obj.id * 7 + k) % PRUEF, stand: nr });
    if (z.letzt < bild - 1 || z.stand !== nr) { z.aus = false; z.stand = nr; if (z.letzt < bild - 1) z.ruhe = Math.max(z.ruhe, bild + 2); }   // war nicht im Blick: erst mal zeichnen
    z.letzt = bild;
    if (z.aus && nah(z)) { z.aus = false; z.ruhe = bild + 15; }
    if (z.aus && !z.selbst) { v.weg++; if ((bild + z.takt) % KASTEN === 0) liste.push(z); return; }
    if (z.aus && (z.q || (bild + z.takt) % (tempo > 0.2 ? 2 : SELBST))) { v.weg++; return; }
    v.gemalt++;
    if (!z.aus && (z.q || bild < z.ruhe || (bild + z.takt) % PRUEF)) return malen.call(r, cam, scene, geo, mat, obj, group);
    frage(z, gl.ANY_SAMPLES_PASSED, () => malen.call(r, cam, scene, geo, mat, obj, group)); z.vomKasten = false; z.qStand = nr; z.nichts = !!obj.userData.fehlt;
  };
  v.dazu = (szene) => { if (box.parent !== szene) szene.add(box); };
}
