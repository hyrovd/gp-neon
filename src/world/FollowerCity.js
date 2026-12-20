import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Follower City: die Stadt aus der Insta-Serie (Blender, Stand Part 23) als Kulisse.
// Die Datei wird einmal geladen und dann für jedes Rennen wiederverwendet.
let cache = null;

export function preloadFollowerCity() {
  if (!cache) {
    const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
    const loader = new GLTFLoader().setDRACOLoader(draco);
    // Stadt liegt als JS-Modul vor (funktioniert auf GitHub und claude.ai) und wird erst bei Bedarf geladen
    cache = import('../../assets/follower/stadt.model.js?v=20261220064749')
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
    sharedMats.set(k, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: m.roughness ?? 1, metalness: m.metalness ?? 0, side: m.side,
      emissive: e !== '0' ? m.emissive.clone() : 0x000000, emissiveIntensity: e !== '0' ? m.emissiveIntensity : 1,
    }));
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
        const e = m.emissive && m.emissiveIntensity > 0 ? m.emissive.getHexString() + (m.emissiveIntensity).toFixed(1) : '0';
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
    out.add(mesh);
  }
  return out;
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
    if (L.clipZones?.length) clipCity(c, L.clipZones);
  }).catch((e) => console.warn('Follower City konnte nicht geladen werden', e));

  // Damm unter der Strecke: Beton von Leitplanke zu Leitplanke, mit Seitenwand bis ins Wasser
  const all = track.samples.map((s) => s.i);
  const deck = new THREE.Mesh(track.ribbon(all, (s) => s.wallPlus + 1.5, (s) => -(s.wallMinus + 1.5), -0.06, 30, true),
    new THREE.MeshStandardMaterial({ color: '#8b8e95', roughness: 0.95 }));
  deck.receiveShadow = true;
  group.add(deck);
  const sideMat = new THREE.MeshStandardMaterial({ color: '#6d7078', roughness: 1, side: THREE.DoubleSide });
  for (const sign of [1, -1]) {
    const off = (s) => sign * ((sign > 0 ? s.wallPlus : s.wallMinus) + 1.5);
    group.add(new THREE.Mesh(track.ribbon(all, off, off, (s, k) => (k ? -0.06 : s.h > 2.5 ? -1.0 : -1.6 - s.h), 30, true), sideMat));
  }

  // Fangzaun über den Leitplanken (Maschendraht, durchsichtig) mit Pfosten
  const tex = fenceTexture();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  const fenceMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.5 });
  const posts = [];
  for (const sign of [1, -1]) {
    const off = (s) => sign * ((sign > 0 ? s.wallPlus : s.wallMinus) + 0.35);
    const g = track.ribbon(all, off, off, (s, k) => (k ? 1.1 : 4.6), 3.5, true);
    // Textur: u entlang der Strecke, v nach oben
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), i % 2 ? 0 : 1);
    group.add(new THREE.Mesh(g, fenceMat));
    for (let s = 0; s < track.length; s += 7) {
      const smp = track.at(Math.round(s / track.ds));
      const o = off(smp);
      posts.push(new THREE.Matrix4().makeTranslation(smp.pos.x + smp.side.x * o, 2.85 + smp.h, smp.pos.z + smp.side.z * o));
    }
  }
  const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 3.6, 6), new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.6, roughness: 0.4 }), posts.length);
  posts.forEach((m, i) => post.setMatrixAt(i, m));
  group.add(post);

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
      const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 1, 2.6), new THREE.MeshStandardMaterial({ color: '#8d9098', roughness: 0.95 }), pil.length);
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
    const platMat = new THREE.MeshStandardMaterial({ color: '#7f8289', roughness: 1 });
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
        nm.onBeforeCompile = (sh) => {
          Object.assign(sh.uniforms, uniforms);
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCutP;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvCutP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vCutP; uniform vec3 uCutC[${N}]; uniform vec3 uCutH[${N}];`)
            .replace('void main() {', `void main() {
  for (int i = 0; i < ${N}; i++) { vec3 d = abs(vCutP - uCutC[i]) - uCutH[i]; if (max(d.x, max(d.y, d.z)) < 0.0) discard; }`);
        };
        nm.customProgramCacheKey = () => 'fcclip' + (tunnel ? 't' : '');
        patched.set(key, nm);
      }
      return patched.get(key);
    });
    m.material = Array.isArray(m.material) ? out : out[0];
  });
}

function fenceTexture() {
  // Maschendraht: feine Rauten (≈ 20 cm) aus dünnem, verzinktem Draht – man sieht gut hindurch
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(150,157,166,1)';
  g.lineWidth = 1.15;
  for (let i = -128; i < 256; i += 8) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke();
    g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke();
  }
  g.fillStyle = 'rgba(175,181,190,1)';
  g.fillRect(0, 0, 128, 3); g.fillRect(0, 125, 128, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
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
