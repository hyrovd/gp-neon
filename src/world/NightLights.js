import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Ultra bei Nacht: Flutlicht wie bei echten Nachtrennen (Singapur, Bahrain).
// Dichte Reihen von Lichtmasten entlang der Strecke + eine "Lichtkarte": alle Lichtkegel werden einmal von oben
// in eine Textur gemalt. Jedes Material in der Szene liest dort ab, wie hell es an seiner Stelle beleuchtet wird.
// Kostet pro Pixel nur eine Texturabfrage – statt Hunderter echter Lichtquellen.

const SPACING = 44;      // Abstand der Masten (m), abwechselnd links/rechts
const HEIGHT = 15;       // Masthöhe (m)
const POOL_R = 40;       // Radius eines Lichtkegels auf dem Boden (m)

export class NightLights {
  constructor({ scene, track, decor, env }) {
    this.scene = scene;
    this.track = track;
    // mehr Kontrast: der Scheinwerfer, der dem Auto folgt, und das Mond-/Himmelslicht werden schwächer –
    // hell ist es jetzt dort, wo die Masten hinleuchten (wie bei echten Nachtrennen)
    this.env = env;
    this.saved = { flood: env?.flood?.intensity, hemi: env?.hemi?.intensity };
    if (env?.flood) env.flood.intensity *= 0.3;
    if (env?.hemi) env.hemi.intensity *= 0.75;
    this.group = new THREE.Group();
    this.group.name = 'NightLights';
    const poles = this.#placePoles(decor);
    this.#buildPoles(poles);
    this.uniforms = this.#lightMap(poles);
    scene.add(this.group);
    this.patched = new Map();   // Material -> wie es vorher war
    this.#patchScene();
    this.t = 0;
  }

  #placePoles(decor) {
    const tr = this.track, list = [];
    for (let s = 20, k = 0; s < tr.length; s += SPACING, k++) {
      const sign = k % 2 ? 1 : -1;
      const b = decor.besideTrack(s, sign, 4);
      // eigene, lockere Prüfung: nicht auf einem anderen Streckenstück und nicht in Gebäuden/Tribünen
      const pr = tr.project(b.pos);
      if (Math.abs(pr.offset) < 6 || (tr.hasHeights && pr.sample.h > 1.5)) continue;
      if (decor.occupied.some((o) => Math.hypot(b.pos.x - o.x, b.pos.z - o.z) < o.r * 0.8)) continue;
      // Lampe zielt auf die Fahrbahn: Lichtkegel-Mitte kurz vor der Mittellinie (auf der Mast-Seite)
      const mid = tr.pointAt(s).pos;
      list.push({ pos: b.pos, yaw: b.yaw, aim: mid.clone().lerp(b.pos, 0.12) });
    }
    return list;
  }

  #buildPoles(poles) {
    if (!poles.length) return;
    // Mast (schlank, dunkelgrau) + Querträger + Lampenkopf (leuchtet, Bloom macht den Schein)
    const mast = mergeGeometries([
      new THREE.CylinderGeometry(0.12, 0.2, HEIGHT, 6).translate(0, HEIGHT / 2, 0),
      new THREE.BoxGeometry(0.14, 0.14, 2.2).translate(0, HEIGHT - 0.2, 0.9),
    ]);
    const head = new THREE.BoxGeometry(1.4, 0.22, 0.9).translate(0, HEIGHT - 0.45, 1.8);
    const mMast = new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: 0.6, metalness: 0.5 });
    const mHead = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.85).multiplyScalar(4), toneMapped: false });
    const im = new THREE.InstancedMesh(mast, mMast, poles.length);
    const ih = new THREE.InstancedMesh(head, mHead, poles.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    poles.forEach((p, i) => {
      q.setFromAxisAngle(up, p.yaw);
      m.compose(p.pos, q, one);
      im.setMatrixAt(i, m);
      ih.setMatrixAt(i, m);
    });
    im.castShadow = false;
    ih.castShadow = false;
    im.computeBoundingSphere(); ih.computeBoundingSphere();
    ih.material.userData.noPool = true;
    this.group.add(im, ih);
  }

  #lightMap(poles) {
    const box = new THREE.Box3();
    this.track.samples.forEach((s) => box.expandByPoint(s.pos));
    box.expandByScalar(120);
    const sizeX = box.max.x - box.min.x, sizeZ = box.max.z - box.min.z;
    const S = 2048, sc = S / Math.max(sizeX, sizeZ);
    const c = document.createElement('canvas');
    c.width = Math.ceil(sizeX * sc); c.height = Math.ceil(sizeZ * sc);
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'lighter';
    for (const p of poles) {
      const x = (p.aim.x - box.min.x) * sc, y = (p.aim.z - box.min.z) * sc, r = POOL_R * sc;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      // weiche, realistische Abnahme (heller Kern, langer Ausläufer)
      gr.addColorStop(0, 'rgba(255,240,215,0.85)');
      gr.addColorStop(0.35, 'rgba(255,236,205,0.5)');
      gr.addColorStop(0.7, 'rgba(255,230,195,0.16)');
      gr.addColorStop(1, 'rgba(255,225,190,0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;   // Zeile 0 = kleinstes z (wie im Shader gerechnet)
    tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    return {
      uPoolMap: { value: tex },
      uPoolMin: { value: new THREE.Vector2(box.min.x, box.min.z) },
      uPoolSize: { value: new THREE.Vector2(c.width / sc, c.height / sc) },
      uPoolK: { value: 3.2 },
    };
  }

  // Jedes Standard-Material der Szene liest die Lichtkarte (neue Materialien werden später nachgezogen)
  #patchScene() {
    this.scene.traverse((o) => {
      if (!(o.isMesh || o.isInstancedMesh)) return;
      for (const m of [].concat(o.material || [])) this.#patch(m);
    });
  }

  #patch(m) {
    if (!m || !m.isMeshStandardMaterial || m.userData.noPool) return;
    // schon angehängt und nicht von jemand anderem (z. B. Ultra-Asphalt) überschrieben?
    if (this.patched.has(m) && m.onBeforeCompile === m.userData.poolHook) return;
    const U = this.uniforms;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
    this.patched.set(m, { prev, prevKey });
    m.onBeforeCompile = m.userData.poolHook = (sh, r) => {
      prev?.call(m, sh, r);
      Object.assign(sh.uniforms, U);
      if (sh.vertexShader.includes('vPoolW')) return;   // schon drin (Kette aus mehreren Hüllen)
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPoolW;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 pw = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              pw = instanceMatrix * pw;
            #endif
            vPoolW = (modelMatrix * pw).xyz; }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPoolW; uniform sampler2D uPoolMap; uniform vec2 uPoolMin, uPoolSize; uniform float uPoolK;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          {
            vec2 puv = (vPoolW.xz - uPoolMin) / uPoolSize;
            vec3 pool = texture2D(uPoolMap, puv).rgb * uPoolK;
            pool *= 1.0 - smoothstep(12.0, 26.0, vPoolW.y);                       // über den Lampen kein Licht
            vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
            pool *= 0.35 + 0.65 * max(dot(normal, upV), 0.0);                    // Böden voll, Wände weniger
            reflectedLight.directDiffuse += pool * diffuseColor.rgb;
            // Glanz der Lampen auf glatten Flächen (nasser Asphalt, Lack)
            reflectedLight.directSpecular += pool * 0.08 * (1.0 - roughnessFactor) * (1.0 - roughnessFactor);
          }`);
    };
    m.customProgramCacheKey = () => { const k = prevKey ? prevKey.call(m) : ''; return k.includes('|pool') ? k : k + '|pool'; };
    m.needsUpdate = true;
  }

  update(dt) {
    // neu gebaute Dinge (Autos, Ultra-Gras-Zellen) alle 2 s nachziehen
    this.t += dt;
    if (this.t > 2) { this.t = 0; this.#patchScene(); }
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    // Fertige Shader laufen weiter (Neubau wäre teuer) – das Licht wird einfach abgeschaltet und die Lichtkarte freigegeben
    this.uniforms.uPoolK.value = 0;
    this.uniforms.uPoolMap.value.dispose(); this.uniforms.uPoolMap.value = null;
    // Materialien, die es mehrmals gibt (Autos, Bauteile), bekommen ihren alten Umbau zurück – sonst stapelt sich bei jeder Nachtstrecke einer mehr
    for (const [m, { prev, prevKey }] of this.patched) {
      if (m.onBeforeCompile !== m.userData.poolHook) continue;
      m.onBeforeCompile = prev; m.customProgramCacheKey = prevKey; delete m.userData.poolHook;
    }
    if (this.env?.flood && this.saved.flood != null) this.env.flood.intensity = this.saved.flood;
    if (this.env?.hemi && this.saved.hemi != null) this.env.hemi.intensity = this.saved.hemi;
    this.patched.clear();
  }
}
