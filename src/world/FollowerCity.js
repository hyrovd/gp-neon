import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hausStil, mattShader } from '../chase/InselHaus.js?v=20261228145448';
import { fotoGlsl, fotoEinbau, fotoKey } from '../utils/foto.js?v=20261228145448';
import { an, stoff, eben, lage, L as F, LAGE } from './F1Foto.js?v=20261228145448';

// Follower City: die Stadt aus der Insta-Serie (Blender, Stand Part 23) als Kulisse.
// Die Datei wird einmal geladen und dann für jedes Rennen wiederverwendet.
let cache = null;

export function preloadFollowerCity() {
  if (!cache) {
    const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
    const loader = new GLTFLoader().setDRACOLoader(draco);
    // Stadt liegt als JS-Modul vor (funktioniert auf GitHub und claude.ai) und wird erst bei Bedarf geladen
    cache = import('../../assets/follower/stadt.model.js?v=20261228145448')
      .then((m) => {
        const bin = atob(m.default);
        const buf = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        return loader.parseAsync(buf.buffer, '');
      })
      .then((g) => bake(g.scene)).catch((e) => { cache = null; throw e; });
  }
  return cache;
}

// gemeinsames Material für zusammengelegte einfarbige Teile
const sharedMats = new Map();
function shared(m, e) {
  const k = `${(m.roughness ?? 1).toFixed(1)}|${(m.metalness ?? 0).toFixed(1)}|${e}|${m.side}`;
  if (!sharedMats.has(k)) {
    const matt = e === '0' && (m.roughness ?? 1) >= 0.45 && (m.metalness ?? 0) < 0.35, mat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: m.roughness ?? 1, metalness: m.metalness ?? 0, side: m.side,
      emissive: e !== '0' ? m.emissive.clone() : 0x000000, emissiveIntensity: e !== '0' ? m.emissiveIntensity : 1,
    });
    if (matt) { mat.onBeforeCompile = mattShader; mat.customProgramCacheKey = () => 'fcMatt1'; mat.userData.matt = true; }
    sharedMats.set(k, mat);
  }
  return sharedMats.get(k);
}

// Tausende Einzelteile -> wenige große Meshes (eins pro Material), sonst ruckelt es
function bake(root) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const n = (o.name || '').toLowerCase();
    if (n.startsWith('sea') || n.startsWith('ocean')) return;   // eigenes Meer im Spiel
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const parts = mats.length > 1 && g.groups.length ? g.groups.map((gr) => [gr, mats[gr.materialIndex]]) : [[null, mats[0]]];
    for (const [gr, m] of parts) {
      let gg = g;
      if (gr) {
        const idx = g.index.array.slice(gr.start, gr.start + gr.count);
        gg = g.clone(); gg.setIndex(Array.from(idx)); gg.clearGroups();
      }
      // Einfarbige Materialien (ohne Bild, nicht durchsichtig) mit gleichem Glanz zusammenlegen:
      // die Farbe wandert in die Ecken (vertex colors). Dazu nach Stadtvierteln (120 m) trennen,
      // damit Schatten und Ausblenden außerhalb des Bildes weiter funktionieren.
      if (!m.map && !m.transparent && !m.emissiveMap && m.isMeshStandardMaterial) {
        gg = gg === g ? g.clone() : gg;
        if (gg.attributes.uv) gg.deleteAttribute('uv');
        const n = gg.attributes.position.count, c = new Float32Array(n * 3), old = gg.attributes.color;
        for (let i = 0; i < n; i++) {
          c[i * 3] = m.color.r * (old ? old.getX(i) : 1);
          c[i * 3 + 1] = m.color.g * (old ? old.getY(i) : 1);
          c[i * 3 + 2] = m.color.b * (old ? old.getZ(i) : 1);
        }
        gg.setAttribute('color', new THREE.BufferAttribute(c, 3));
        gg.computeBoundingSphere();
        const ce = gg.boundingSphere.center, cell = Math.floor(ce.x / 120) + ',' + Math.floor(ce.z / 120);
        const e = m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() ? m.emissive.getHexString() + (m.emissiveIntensity).toFixed(1) : '0';
        const key = `vc|${(m.roughness ?? 1).toFixed(1)}|${(m.metalness ?? 0).toFixed(1)}|${e}|${m.side}|${cell}`;
        if (!groups.has(key)) groups.set(key, { m: shared(m, e), list: [] });
        groups.get(key).list.push(gg);
        continue;
      }
      const key = m.uuid + '|' + Object.keys(gg.attributes).sort().join(',');
      if (!groups.has(key)) groups.set(key, { m, list: [] });
      groups.get(key).list.push(gg);
    }
  });
  const out = new THREE.Group();
  out.name = 'FollowerCity';
  for (const { m, list } of groups.values()) {
    const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (!geo) continue;
    geo.computeBoundingSphere();
    if (m.map) m.map.anisotropy = 4;
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = geo.boundingSphere.radius < 90;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    if (m.userData.matt) hausStil([{ mesh: { name: 'matt', geometry: geo } }], null, 3, 0, 0);
    out.add(mesh);
  }
  return out;
}

// Häuser, Dächer, Wiesen und Wege der Stadt mit echten Fotos (nur F1; Freies Leben behält sein eigenes Material).
// Der Haus-Stil (aStil) ist derselbe wie im gemalten Muster: Fachwerk, Ziegel, Putz, Holz, Naturstein.
const HAUS = () => `
  { vec3 c = diffuseColor.rgb, N = normalize(vFoN), p = vFoP; float up = abs(N.y), lu = max(c.r, max(c.g, c.b)), bk = 0.0;
    bool laub = c.g > c.r * 1.25 && c.g > c.b * 1.7 && c.g < 0.6, holz = c.r > c.g * 1.35 && c.g > c.b * 1.2 && c.r < 0.35, dach = !laub && !holz && up > 0.25 && up < 0.93 && N.y > 0.0;
    if (dach) fotoDach(p, N); else fotoWelt(p, N); vec2 q = fQ; float n1 = fNs(q * 0.45), n2 = fNs(q * 2.3);
    int l = ${F('putz')}; float m = 3.6, k = 1.0, r = 0.9; vec3 b = c;
    if (laub) { l = ${F('gras')}; m = up > 0.93 ? 3.2 : 2.4; r = 1.6; b = c * (0.7 + 0.5 * n1); }
    else if (holz) { l = ${F('bretter')}; m = 2.4; r = 1.2; }
    else if (dach) { l = c.r > c.b * 1.5 ? ${F('dachrot')} : ${F('dachgrau')}; m = 3.0; r = 1.5; b = c * (0.85 + 0.25 * n1); }
    else if (up < 0.25) {
      if (vStil > 0.9) {
        float art = floor(vStil + 0.02), z = fract(vStil + 0.02) / 0.92; bool sockel = art > 2.5 && art < 4.5 && q.y < 1.0;
        vec3 ton = z < 0.2 ? vec3(0.87, 0.68, 0.34) : z < 0.4 ? vec3(0.82, 0.46, 0.36) : z < 0.6 ? vec3(0.52, 0.7, 0.58) : z < 0.8 ? vec3(0.46, 0.62, 0.78) : vec3(0.87, 0.82, 0.7);
        if (sockel || art > 4.5) { l = ${F('naturstein')}; m = 3.2; r = 1.4; b = sockel ? vec3(0.42, 0.38, 0.33) : z < 0.5 ? vec3(0.56, 0.47, 0.35) : vec3(0.62, 0.57, 0.48); }
        else if (art < 1.5) { b = vec3(0.84, 0.78, 0.64); vec2 e = vec2(q.x / 2.4, (q.y - 0.3) / 2.75), i = floor(e), f = fract(e), g = min(f, 1.0 - f) * vec2(2.4, 2.75); float aa = max(length(fDx), length(fDy)), hh = fHs(i + 3.0);   // Fachwerk: Balken über dem Putz
          bk = 1.0 - smoothstep(0.13, 0.15 + aa, min(g.x, g.y)); if (hh > 0.62) bk = max(bk, 1.0 - smoothstep(0.1, 0.12 + aa, abs(hh > 0.81 ? f.x - f.y : f.x + f.y - 1.0) * 1.7)); }
        else if (art < 2.5) { l = z < 0.7 ? ${F('ziegelrot')} : ${F('ziegelhell')}; m = z < 0.7 ? 3.1 : 3.6; r = 1.4; b = z < 0.35 ? vec3(0.44, 0.16, 0.105) : z < 0.7 ? vec3(0.52, 0.29, 0.17) : vec3(0.62, 0.48, 0.33); }
        else if (art < 3.5) b = ton;
        else { l = ${F('bretter')}; m = 2.8; r = 1.4; b = z < 0.3 ? vec3(0.44, 0.1, 0.075) : z < 0.55 ? vec3(0.22, 0.34, 0.43) : z < 0.8 ? vec3(0.76, 0.74, 0.68) : vec3(0.3, 0.38, 0.23); }
        b *= 0.88 + 0.2 * n1;
      } else { l = lu > 0.3 ? ${F('putz')} : ${F('beton')}; k = 0.8; }
    } else if (up > 0.6) {   // Boden: Sand, dunkle Straße, helle Platten
      bool sand = c.r > c.b * 1.35 && c.r >= c.g; l = sand ? ${F('sand')} : lu < 0.13 ? ${F('asphaltAlt')} : ${F('gehweg')}; m = sand ? 4.0 : lu < 0.13 ? 7.0 : 3.2; r = 1.0; b = c * (0.85 + 0.25 * n1);
    } else k = 0.7;
    c = foto(b, l, m, k, r);
    if (bk > 0.0) { c = mix(c, mix(vec3(0.13, 0.065, 0.03), vec3(0.24, 0.13, 0.06), fNs(vec2(q.x * 2.0, q.y * 11.0))), bk); fWN *= 1.0 - bk; }
    c *= mix(0.68, 1.0, smoothstep(0.0, 1.6, p.y)) * (1.0 - 0.12 * smoothstep(0.55, 0.85, fNs(vec2(q.x * 1.3, q.y * 0.15))) * step(up, 0.25));   // unten Schmutz, an Wänden Regenspuren
    diffuseColor.rgb = c; }`;
const hausFotos = new Map();
function hausFoto(mat) {
  const k = mat.uuid + fotoKey('f1');
  if (!hausFotos.has(k)) {
    const m = mat.clone(), fk = fotoKey('f1'), ein = HAUS(), glsl = fotoGlsl('f1'); hausFotos.set(k, m);
    m.onBeforeCompile = (sh) => {
      lage(sh, { extra: 'attribute float aStil; flat varying float vStil;', setz: 'vStil = aStil;' });
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFoP, vFoN; flat varying float vStil;\n${glsl}${LAGE}`).replace('#include <color_fragment>', `#include <color_fragment>${ein}`);
      fotoEinbau(sh, 'f1');
    };
    m.customProgramCacheKey = () => 'fcFoto' + fk;
  }
  return hausFotos.get(k);
}

export function buildFollowerCity(scenery) {
  const { track, group } = scenery;
  const L = track.layout;
  const S = L.cityScale || 3;
  const holder = new THREE.Group();
  holder.scale.setScalar(S);
  holder.position.y = -0.1 * S;
  group.add(holder);
  preloadFollowerCity().then((city) => {
    const c = city.clone();
    holder.add(c);
    if (an()) c.traverse((o) => { if (o.material?.userData?.matt && o.geometry.attributes.aStil) o.material = hausFoto(o.material); });
    c.traverse((o) => { if (o.material?.isMeshStandardMaterial) o.material.envMapIntensity = 0.4; });   // sonst zu hell durch das Himmelslicht
    if (L.clipZones?.length) clipCity(c, L.clipZones);
  }).catch((e) => console.warn('Follower City konnte nicht geladen werden', e));

  // Damm unter der Strecke: Beton von Leitplanke zu Leitplanke, mit Seitenwand bis ins Wasser
  const all = track.samples.map((s) => s.i);
  const deck = new THREE.Mesh(track.ribbon(all, (s) => s.wallPlus + 1.5, (s) => -(s.wallMinus + 1.5), -0.06, 30, true),
    stoff(new THREE.MeshStandardMaterial({ color: '#8b8e95', roughness: 0.95 }), 'betonboden', { m: 6, r: 0.8, natur: true, eigen: 0.25 }));
  deck.receiveShadow = true;
  group.add(deck);
  const sideMat = stoff(new THREE.MeshStandardMaterial({ color: '#6d7078', roughness: 1, side: THREE.DoubleSide }), 'beton', { m: 4, r: 1.1, eigen: 0.4 });
  for (const sign of [1, -1]) {
    const off = (s) => sign * ((sign > 0 ? s.wallPlus : s.wallMinus) + 1.5);
    group.add(new THREE.Mesh(track.ribbon(all, off, off, (s, k) => (k ? -0.06 : s.h > 2.5 ? -1.0 : -1.6 - s.h), 30, true), sideMat));
  }

  // (kein Fangzaun: man soll die Häuser sehen – die Leitplanken begrenzen die Strecke weiterhin)

  // Hochstraße: Betonpfeiler unter allen Abschnitten, die höher als 2,5 m liegen
  if (track.hasHeights) {
    const pil = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let s = 0; s < track.length; s += 16) {
      const smp = track.at(Math.round(s / track.ds));
      if (smp.h < 2.5) continue;
      const hgt = smp.h - 1.6 + 3;                 // von 3 m unter Wasser bis unter die Fahrbahnplatte
      for (const o of [-(smp.wallMinus * 0.55), smp.wallPlus * 0.55]) {
        q.setFromAxisAngle(up, Math.atan2(smp.tangent.x, smp.tangent.z));
        pil.push(new THREE.Matrix4().compose(new THREE.Vector3(smp.pos.x + smp.side.x * o, -3 + hgt / 2, smp.pos.z + smp.side.z * o), q, new THREE.Vector3(1, hgt, 1)));
      }
    }
    if (pil.length) {
      const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 1, 2.6), eben(new THREE.MeshStandardMaterial({ color: '#8d9098', roughness: 0.95 }), 'beton', { m: 4, r: 1.1, eigen: 0.3 }), pil.length);
      pil.forEach((m, i) => pm.setMatrixAt(i, m));
      pm.castShadow = true; pm.receiveShadow = true;
      group.add(pm);
    }
  }

  // Willkommens-Schild hoch über der Startgeraden (nach dem Start sichtbar)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(36, 9), new THREE.MeshBasicMaterial({ map: welcomeTexture(), transparent: true, side: THREE.DoubleSide }));
  const smp = track.at(Math.round(330 / track.ds));
  const o = smp.wallPlus + 4;
  sign.position.set(smp.pos.x + smp.side.x * o, 13 + smp.h, smp.pos.z + smp.side.z * o);
  sign.lookAt(smp.pos.x - smp.tangent.x * 80, 11, smp.pos.z - smp.tangent.z * 80);
  group.add(sign);
  const poleGeo = new THREE.CylinderGeometry(0.25, 0.25, 9, 8).translate(0, 4.5, 0);
  for (const k of [-14, 14]) {
    const pole = new THREE.Mesh(poleGeo, new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.6 }));
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(sign.quaternion);
    pole.position.copy(sign.position).addScaledVector(right, k).setY(0);
    group.add(pole);
  }

  // Tribünen, Boxen, Schilder stehen im Wasser -> Beton-Plattform darunter
  const decor = scenery.decor;
  if (decor) {
    const platMat = stoff(new THREE.MeshStandardMaterial({ color: '#7f8289', roughness: 1 }), 'betonboden', { m: 5, r: 0.8, natur: true, eigen: 0.25 });
    const box = new THREE.Box3(), size = new THREE.Vector3(), c = new THREE.Vector3();
    decor.group.updateMatrixWorld(true);
    // Kästen aller Bauten sammeln (gebündelte Tribünen = viele Exemplare in einem InstancedMesh)
    const boxes = [];
    const im = new THREE.Matrix4();
    decor.group.traverse((ch) => {
      if (ch.isInstancedMesh) {
        if (!ch.geometry.boundingBox) ch.geometry.computeBoundingBox();
        for (let i = 0; i < ch.count; i++) {
          ch.getMatrixAt(i, im);
          boxes.push(ch.geometry.boundingBox.clone().applyMatrix4(im.premultiply(ch.matrixWorld)));
        }
      }
    });
    for (const ch of decor.group.children) {
      if (ch.isInstancedMesh) continue;
      let inst = false;
      ch.traverse((o) => { if (o.isInstancedMesh) inst = true; });
      if (inst) continue;
      boxes.push(new THREE.Box3().setFromObject(ch));
    }
    for (const bx of boxes) {
      if (bx.isEmpty()) continue;
      bx.getSize(size); bx.getCenter(c);
      if (size.y < 2.5 || size.x * size.z < 20 || size.x > 120 || size.z > 120) continue;
      const pl = new THREE.Mesh(new THREE.BoxGeometry(size.x + 3, 1.6, size.z + 3), platMat);
      pl.position.set(c.x, -0.82, c.z);
      pl.receiveShadow = true;
      group.add(pl);
    }
  }
}

// Stadt-Teile im Fahrkorridor ausblenden (Shader verwirft Pixel in den Kästen).
// Tunnel-Kästen: betroffene Teile beidseitig zeichnen, damit man innen die Wände sieht.
function clipCity(root, zones) {
  const N = 4, z = zones.slice(0, N);
  const C = [], Hs = [];
  for (let i = 0; i < N; i++) {
    const q = z[i];
    C.push(q ? new THREE.Vector3(q[0], (q[4] + q[5]) / 2, q[1]) : new THREE.Vector3(0, -999, 0));
    Hs.push(q ? new THREE.Vector3(q[2], (q[5] - q[4]) / 2, q[3]) : new THREE.Vector3(0, 0, 0));
  }
  const uniforms = { uCutC: { value: C }, uCutH: { value: Hs } };
  const patched = new Map();
  const box = new THREE.Box3(), zb = new THREE.Box3();
  (root.parent || root).updateMatrixWorld(true);
  root.traverse((m) => {
    if (!m.isMesh || !m.material) return;
    box.setFromObject(m);
    let hit = false, tunnel = false;
    z.forEach((q, i) => {
      zb.min.set(q[0] - q[2], q[4], q[1] - q[3]); zb.max.set(q[0] + q[2], q[5], q[1] + q[3]);
      if (box.intersectsBox(zb)) { hit = true; if (q[6]) tunnel = true; }
    });
    if (!hit) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const out = mats.map((mat) => {
      const key = mat.uuid + (tunnel ? 't' : '');
      if (!patched.has(key)) {
        const nm = mat.clone();
        if (tunnel) nm.side = THREE.DoubleSide;
        const vor = mat.userData.matt ? mat.onBeforeCompile : null, vorKey = mat.userData.matt ? mat.customProgramCacheKey() : '';
        nm.onBeforeCompile = (sh, r) => {
          vor?.(sh, r);
          Object.assign(sh.uniforms, uniforms);
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCutP;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvCutP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vCutP; uniform vec3 uCutC[${N}]; uniform vec3 uCutH[${N}];`)
            .replace('void main() {', `void main() {
  for (int i = 0; i < ${N}; i++) { vec3 d = abs(vCutP - uCutC[i]) - uCutH[i]; if (max(d.x, max(d.y, d.z)) < 0.0) discard; }`);
        };
        nm.customProgramCacheKey = () => 'fcclip' + (tunnel ? 't' : '') + (vor ? 'm' + vorKey : '');
        patched.set(key, nm);
      }
      return patched.get(key);
    });
    m.material = Array.isArray(m.material) ? out : out[0];
  });
}

function welcomeTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 1024, 0);
  gr.addColorStop(0, '#ff2e88'); gr.addColorStop(1, '#7b2cff');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 92px system-ui, sans-serif';
  g.fillText('WELCOME TO', 512, 105);
  g.font = '900 104px system-ui, sans-serif';
  g.fillText('FOLLOWER CITY', 512, 215);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
