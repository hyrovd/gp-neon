import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildWheel, clean } from '../chase/CarLoft.js?v=20270101133318';
import { fotoAn } from '../utils/foto.js?v=20270101133318';

// Sichtcarbon: echtes 2x2-Köper-Gewebe, berechnet aus der Lage im Auto (die Teile haben keine UV). Jedes Faserbündel glänzt nur quer zu
// seiner Richtung, deshalb kippen Kette und Schuss je nach Blick zwischen hell und dunkel. Mittlere Entfernung: weiche Köper-Streifen, fern: glatt.
// maske = true: nur Ecken mit aCa = 1 (zusammengefasste Teile mit mehreren Materialien)
export function carbonStoff(mat, maske = false) {
  if (!fotoAn('figur') || mat.userData.carbon) return mat; mat.userData.carbon = true;
  const vor = mat.onBeforeCompile, key = mat.customProgramCacheKey, alt = key === THREE.Material.prototype.customProgramCacheKey ? vor.toString() : null;
  mat.onBeforeCompile = (sh, r) => {
    vor.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vCaP, vCaN; varying mat3 vCaM; ${maske ? 'attribute float aCa; varying float vCaK;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvCaP = position; vCaN = normal; vCaM = normalMatrix; ${maske ? 'vCaK = aCa;' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vCaP, vCaN; varying mat3 vCaM; ${maske ? 'varying float vCaK;' : ''}\nvec3 caN; float caAn, caW;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  caN = vec3(0.0); caAn = ${maske ? 'step(0.5, vCaK)' : '1.0'}; caW = 0.5;
  { vec3 an = abs(vCaN), A = vec3(1.0, 0.0, 0.0), B = vec3(0.0, 1.0, 0.0); vec2 q = vCaP.xy;
    if (an.x > an.y && an.x > an.z) { q = vCaP.zy; A = vec3(0.0, 0.0, 1.0); } else if (an.y > an.z) { q = vCaP.xz; B = vec3(0.0, 0.0, 1.0); }
    q *= 62.0; float px = length(fwidth(q)), nah = 1.0 - smoothstep(0.45, 1.0, px), mittel = 1.0 - smoothstep(1.3, 2.8, px);
    if (caAn > 0.5) {
      vec2 c = floor(q), f = q - c; float s = mod(c.x + c.y, 4.0); bool kette = s < 2.0;
      float t = kette ? (s + f.y) * 0.5 : (s - 2.0 + f.x) * 0.5, quer = (kette ? f.x : f.y) - 0.5;
      caW = mix(0.5, mix(0.5 + 0.5 * sin((q.x + q.y - 0.5) * 1.5708), kette ? 1.0 : 0.0, nah), mittel);
      vec3 H = normalize(normalize(vViewPosition) + normalize((viewMatrix * vec4(0.35, 0.8, 0.3, 0.0)).xyz) + vec3(0.0, 0.0, 0.001));
      float ha = dot(normalize(vCaM * A), H), hb = dot(normalize(vCaM * B), H); ha = pow(max(0.0, 1.0 - ha * ha), 6.0); hb = pow(max(0.0, 1.0 - hb * hb), 6.0);
      float glanz = mix(ha * 0.72, hb, caW), rund = mix(0.8, (0.45 + 0.55 * sqrt(max(0.0, 1.0 - 3.6 * quer * quer))) * (0.7 + 0.3 * sin(t * 3.14159)), nah);
      float faser = mix(1.0, 0.88 + 0.24 * fract(sin(floor((quer + 0.5) * 7.0) * 12.99 + dot(c, vec2(7.13, 3.71))) * 437.5), nah * (1.0 - smoothstep(0.08, 0.2, px)));
      diffuseColor.rgb = vec3(0.92, 0.96, 1.06) * (0.007 + (0.014 + 0.085 * glanz) * rund * faser * (0.6 + 0.4 * caW));
      caN = (kette ? A : B) * quer * 0.85 * nah + (kette ? B : A) * (t - 0.5) * 0.4 * nah;
    } }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  if (caAn > 0.5) roughnessFactor = mix(0.44, 0.3, caW);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  if (caAn > 0.5) normal = normalize(normal + vCaM * caN);');
  };
  mat.customProgramCacheKey = () => 'carbon' + (maske ? 'M' : '') + (alt ?? key.call(mat));
  return mat;
}

// Feine Bauteile fürs F1-Auto. Sie kommen EINMAL in die Modell-Vorlage und benutzen deren Materialien
// (Carbon, Dark, Metal, Rim, Livery_*). Beim Zusammenfassen (bakeStatic) landen sie in den vorhandenen
// Gruppen -> viel mehr Details, aber fast keine zusätzlichen Zeichen-Aufträge.
export function enhanceTemplate(root) {
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert(), M = {}, B = new Map();
  root.traverse((o) => { if (o.isMesh) M[o.material.name] ||= o.material; });
  M.RainLight = new THREE.MeshStandardMaterial({ name: 'RainLight', color: '#ff1a1a', emissive: '#ff1212', emissiveIntensity: 1.6, roughness: 0.4 });
  const find = (n) => root.getObjectByName(n) || root;
  // Geometrie in Auto-Koordinaten sammeln, am Ende je Bauteil + Material ein Mesh
  const add = (part, mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const n = clean(g); n.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); n.translate(x, y, z);
    const k = part + '|' + (M[mat] ? mat : 'Carbon'); if (!B.has(k)) B.set(k, []); B.get(k).push(n);
  };
  const box = (w, h, l) => new THREE.BoxGeometry(w, h, l), both = (f) => { f(1); f(-1); };
  const tube = (p, r, n = 12, k = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))), n, r, k);

  // --- Strahlen auf die Karosserie: Fugen, Nieten und Schrift liegen genau auf der Oberfläche
  const ray = new THREE.Raycaster(), meshes = (n) => { const l = []; find(n).traverse((o) => { if (o.isMesh) l.push(o); }); return l; };
  const hit = (list, o, d) => {
    ray.set(new THREE.Vector3(...o).applyMatrix4(root.matrixWorld), new THREE.Vector3(...d).transformDirection(root.matrixWorld));
    const h = ray.intersectObjects(list, false)[0]; if (!h) return null;
    return { p: h.point.clone().applyMatrix4(rootInv), n: h.face.normal.clone().transformDirection(h.object.matrixWorld).transformDirection(rootInv) };
  };
  const strip = (part, list, pts, w = 0.005, mat = 'Dark') => {   // pts: [ursprung, richtung]
    const q = pts.map(([o, d]) => hit(list, o, d)), pos = [], ix = [];
    for (let i = 1; i < q.length; i++) {
      const a = q[i - 1], b = q[i]; if (!a || !b || a.p.distanceTo(b.p) > 0.14) continue;
      const c = b.p.clone().sub(a.p).cross(a.n).normalize().multiplyScalar(w / 2), o = pos.length / 3;
      for (const [e, s] of [[a, 1], [a, -1], [b, 1], [b, -1]]) pos.push(...e.p.clone().addScaledVector(e.n, 0.002).addScaledVector(c, s).toArray());
      ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o, o + 2, o + 1, o + 1, o + 2, o + 3);
    }
    if (!ix.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (!(n.getX(i) || n.getY(i) || n.getZ(i))) n.setXYZ(i, 0, 1, 0);
    add(part, mat, g);
  };
  const N = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
  const hoop = (part, list, z, y, r, a0, a1, n = 26) => strip(part, list, N(a0, a1, n).map((a) => [[Math.sin(a) * r, y + Math.cos(a) * r, z], [-Math.sin(a), -Math.cos(a), 0]]));
  const ch = meshes('Chassis'), no = meshes('Nose'), pod = meshes('Sidepods');

  hoop('Nose', no, 1.03, 0.4, 1, -2, 2); hoop('Nose', no, 2.3, 0.22, 1, -2, 2, 20);
  for (const z of [0.82, -0.5, -1.35, -2.1]) hoop('Chassis', ch, z, 0.5, 1.2, -1.7, 1.7);
  both((s) => {
    strip('Chassis', ch, N(-2.1, -0.5, 26).map((z) => [[s * 1.2, 0.62, z], [-s, 0, 0]]));
    strip('Sidepods', pod, N(-1.8, 0.35, 30).map((z) => [[s * 0.52, 1.4, z], [0, -1, 0]]));
    for (const z of [-0.2, -1.2]) strip('Sidepods', pod, N(0.25, 0.79, 14).map((x) => [[s * x, 1.4, z], [0, -1, 0]]));
    // Kühl-Lamellen oben auf dem Seitenkasten
    for (let i = 0; i < 7; i++) strip('Sidepods', pod, N(0.4 - i * 0.012, 0.62 - i * 0.02, 5).map((x) => [[s * x, 1.4, -0.55 - i * 0.075], [0, -1, 0]]), 0.026);
    // Nieten
    const riv = (part, list, o, d) => { const h = hit(list, o, d); if (h) add(part, 'Metal', new THREE.SphereGeometry(0.006, 5, 4), h.p.x, h.p.y, h.p.z); };
    for (const z of N(-2.0, -0.6, 9)) riv('Chassis', ch, [s * 1.2, 0.645, z], [-s, 0, 0]);
    for (const x of [0.05, 0.12]) for (const z of [0.98, 1.08]) riv(z > 1 ? 'Nose' : 'Chassis', z > 1 ? no : ch, [s * x, 1.5, z], [0, -1, 0]);
  });

  // --- flache Enden runden: Nasenspitze und Heck mit Auspuff
  const end = (list, front) => {   // Rand der flachen Endfläche messen
    let zE = front ? -9 : 9; const v = new THREE.Vector3(), all = [];
    for (const o of list) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(rootInv); all.push(v.clone()); zE = front ? Math.max(zE, v.z) : Math.min(zE, v.z); } }
    const b = new THREE.Box3().setFromPoints(all.filter((q) => Math.abs(q.z - zE) < 0.004)); return { z: zE, c: b.getCenter(new THREE.Vector3()), s: b.getSize(new THREE.Vector3()).multiplyScalar(0.5) };
  };
  { const e = end(no, true), g = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2); g.scale(e.s.x, e.s.y, 0.07); add('Nose', 'Livery_Accent', g, e.c.x, e.c.y, e.z - 0.001); add('Nose', 'Metal', new THREE.CylinderGeometry(0.004, 0.006, 0.09, 6).rotateX(Math.PI / 2), 0, e.c.y + 0.01, e.z + 0.1); }
  { const e = end(ch, false), r = Math.min(e.s.x, e.s.y) * 0.92;
    add('Chassis', 'Carbon', new THREE.CylinderGeometry(r * 0.86, r * 1.06, 0.12, 24, 1, true).rotateX(-Math.PI / 2), e.c.x, e.c.y, e.z - 0.04);
    add('Chassis', 'Dark', new THREE.CircleGeometry(r * 0.98, 24).rotateY(Math.PI), e.c.x, e.c.y, e.z - 0.012);
    for (const k of [1, 0.72]) add('Chassis', 'Metal', new THREE.TorusGeometry(r * 0.86 * k, 0.008, 6, 24), e.c.x, e.c.y, e.z - 0.1 + (1 - k) * 0.1);
    add('Chassis', 'Carbon', box(0.11, 0.17, 0.06), 0, 0.29, e.z - 0.03);
    for (let i = 0; i < 4; i++) add('Chassis', 'RainLight', box(0.075, 0.024, 0.012), 0, 0.235 + i * 0.036, e.z - 0.064); }

  // --- Cockpit: Kopfpolster, Lenkrad mit Display, Gurte; Windabweiser
  both((s) => { add('Chassis', 'Dark', new THREE.CapsuleGeometry(0.036, 0.3, 4, 8).rotateX(Math.PI / 2), s * 0.178, 0.775, 0.06); add('Driver', 'Livery_Accent', box(0.035, 0.006, 0.2), s * 0.065, 0.735, 0.14, 0.35); });
  add('Driver', 'Dark', box(0.2, 0.1, 0.03), 0, 0.7, 0.46, -0.45); add('Driver', 'Livery_Secondary', box(0.085, 0.045, 0.006), 0, 0.715, 0.442, -0.45);
  both((s) => { add('Driver', 'Carbon', new THREE.CapsuleGeometry(0.017, 0.08, 4, 8), s * 0.12, 0.7, 0.46, -0.45); add('Driver', 'Livery_Accent', box(0.011, 0.011, 0.008), s * 0.06, 0.738, 0.43); add('Driver', 'Livery_Accent', new THREE.CylinderGeometry(0.008, 0.008, 0.008, 8).rotateX(Math.PI / 2), s * 0.075, 0.69, 0.446); });
  // --- Kamera-Kapseln an der Nase, Antenne, Staurohr
  both((s) => { const h = hit(no, [s * 1, 0.4, 1.7], [-s, 0, 0]); if (h) { add('Nose', 'Carbon', box(0.07, 0.012, 0.05), h.p.x + s * 0.03, 0.4, 1.7); add('Nose', 'Dark', new THREE.CapsuleGeometry(0.019, 0.08, 4, 8).rotateX(Math.PI / 2), h.p.x + s * 0.07, 0.4, 1.7); } });
  { const h = hit(ch, [0, 1.6, 0.86], [0, -1, 0]); if (h) { add('Chassis', 'Dark', new THREE.CylinderGeometry(0.003, 0.005, 0.16, 5), 0, h.p.y + 0.08, 0.86); add('Chassis', 'Metal', new THREE.CylinderGeometry(0.004, 0.004, 0.1, 6).rotateX(Math.PI / 2), 0, h.p.y + 0.09, 0.78); } }

  // --- Frontflügel: Stützen, Leitbleche, Klappenhalter, Fußplatten
  both((s) => {
    add('FrontWing', 'Carbon', box(0.012, 0.13, 0.26), s * 0.095, 0.17, 2.6);
    add('FrontWing', 'Carbon', box(0.13, 0.008, 0.36), s * 1.0, 0.045, 2.56);
    add('FrontWing', 'Livery_Accent', box(0.12, 0.006, 0.2), s * 1.045, 0.17, 2.5, -0.35, 0, s * 0.12);
    add('FrontWing', 'Carbon', box(0.1, 0.006, 0.16), s * 1.035, 0.24, 2.42, -0.45, 0, s * 0.12);
    for (const x of [0.28, 0.52, 0.76]) { add('FrontWing', 'Carbon', box(0.007, 0.05, 0.16), s * x, 0.2, 2.45, -0.4); add('FrontWing', 'Carbon', box(0.006, 0.06, 0.2), s * x, 0.05, 2.6); }
    add('FrontWing', 'Carbon', new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8), s * 0.3, 0.27, 2.4);
  });
  // --- Unterboden: Einlass-Leitbleche, Kantenflügel, Schlitze, Diffusor-Finnen
  both((s) => {
    for (let i = 0; i < 4; i++) add('Floor', 'Carbon', box(0.008, 0.17 - i * 0.015, 0.34), s * (0.42 + i * 0.11), 0.17, 1.0 - i * 0.05, 0, s * (0.06 + i * 0.06), 0);
    add('Floor', 'Carbon', box(0.05, 0.008, 1.7), s * 0.845, 0.125, -0.5, 0, 0, s * 0.35); add('Floor', 'Metal', box(0.006, 0.006, 1.7), s * 0.868, 0.134, -0.5);
    for (let i = 0; i < 6; i++) { add('Floor', 'Carbon', box(0.04, 0.05, 0.007), s * 0.84, 0.1, 0.25 - i * 0.3); add('Floor', 'Dark', box(0.1, 0.004, 0.018), s * 0.76, 0.102, 0.1 - i * 0.3, 0, s * 0.5, 0); }
    for (const x of [0.16, 0.32, 0.48]) add('Floor', 'Carbon', box(0.008, 0.17, 0.42), s * x, 0.16, -2.3, 0.18, s * 0.06, 0);
  });
  // --- Seitenkasten: Einlass-Rahmen + Kühler-Gitter, Leitflügel
  both((s) => {
    const t = new THREE.TorusGeometry(0.105, 0.014, 6, 26); t.scale(1.5, 0.9, 1); add('Sidepods', 'Carbon', t, s * 0.54, 0.44, 0.462);
    for (let i = -3; i <= 3; i++) add('Sidepods', 'Metal', box(0.004, 0.15 - Math.abs(i) * 0.016, 0.006), s * (0.54 + i * 0.038), 0.44, 0.464);
    for (let i = -1; i <= 1; i++) add('Sidepods', 'Metal', box(0.26 - Math.abs(i) * 0.05, 0.004, 0.006), s * 0.54, 0.44 + i * 0.045, 0.464);
    add('Sidepods', 'Carbon', tube([[s * 0.74, 0.12, 0.56], [s * 0.82, 0.32, 0.54], [s * 0.76, 0.55, 0.46], [s * 0.6, 0.585, 0.42]], 0.011));
  });
  // --- Bremsbelüftung innen an den Rädern (steht still)
  both((s) => { for (const [x, z, r] of [[0.635, 1.72, 0.17], [0.545, -1.88, 0.18]]) { add('Suspension', 'Carbon', new THREE.CylinderGeometry(r, r * 0.92, 0.03, 20).rotateZ(Math.PI / 2), s * x, 0.36, z); add('Suspension', 'Carbon', box(0.07, 0.15, 0.09), s * (x - 0.035), 0.4, z + 0.11, -0.2); add('Suspension', 'Dark', box(0.05, 0.12, 0.004), s * (x - 0.035), 0.41, z + 0.158, -0.2); } });
  // --- Heckflügel: DRS-Antrieb, Halter, Lamellen, Lichtstreifen an den Endplatten
  add('RearWing', 'Carbon', new THREE.CapsuleGeometry(0.02, 0.13, 4, 8).rotateX(Math.PI / 2), 0, 1.02, -2.5); add('RearWing', 'Metal', new THREE.CylinderGeometry(0.007, 0.007, 0.1, 6).rotateX(Math.PI / 2), 0, 1.02, -2.6);
  both((s) => {
    add('RearWing', 'RainLight', box(0.008, 0.2, 0.012), s * 0.522, 0.74, -2.765);
    for (let i = 0; i < 5; i++) add('RearWing', 'Dark', box(0.003, 0.008, 0.13), s * 0.5245, 1.08 - i * 0.022, -2.42 - i * 0.006, 0.12);
    add('RearWing', 'Metal', box(0.012, 0.05, 0.1), s * 0.25, 0.93, -2.54);
  });

  // --- Räder komplett neu: runde Reifenschulter, tiefe Felge mit Doppelspeichen, Bremsscheibe, Zentralmutter
  const slot = { tyre: 'Tire', rim: 'Rim', cap: 'Metal', disc: 'Metal', hole: 'Dark', ring: 'Compound', cover: 'WheelCover' };
  for (const [name, s] of [['Wheel_FL', 1], ['Wheel_FR', -1], ['Wheel_RL', 1], ['Wheel_RR', -1]]) {
    const w = root.getObjectByName(name); if (!w) continue;
    const bb = new THREE.Box3(), old = []; w.traverse((o) => { if (o.isMesh) { old.push(o); if (o.material.name === 'Tire') bb.setFromObject(o); } });
    bb.applyMatrix4(rootInv); const c = bb.getCenter(new THREE.Vector3()), tw = bb.max.x - bb.min.x, R = (bb.max.y - bb.min.y) / 2;
    const p = buildWheel(R, tw, s, { spokes: 9, rr: 0.661, treads: false, detail: 0.75 }), X = s * tw / 2;
    p.ring = [1, -1].map((k) => clean(new THREE.RingGeometry(R * 0.7, R * 0.722, 44).rotateY(k * Math.PI / 2).translate(k * (tw * 0.51 + 0.003), 0, 0)));
    p.cover = [clean(new THREE.TorusGeometry(R * 0.6, 0.008, 6, 40).rotateY(Math.PI / 2).translate(X * 0.93, 0, 0))];
    (p.hole ||= []).push(clean(new THREE.CircleGeometry(R * 0.62, 32).rotateY(-s * Math.PI / 2).translate(-X * 0.7, 0, 0)), clean(new THREE.CircleGeometry(R * 0.62, 32).rotateY(s * Math.PI / 2).translate(-X * 0.68, 0, 0)));
    for (const o of old) o.removeFromParent();
    for (const [m, l] of Object.entries(p)) for (const g of l) add(name, slot[m], g, c.x, c.y, c.z);
  }

  for (const [k, l] of B) {
    const [part, mat] = k.split('|'), parent = find(part), host = parent.isMesh ? parent.parent : parent, g = mergeGeometries(l);
    g.deleteAttribute('uv'); g.applyMatrix4(host.matrixWorld.clone().invert().multiply(root.matrixWorld));
    const m = new THREE.Mesh(g, M[mat]); m.name = 'Detail_' + part + '_' + mat; host.add(m);
  }

  // --- Schriftfläche: Teamname auf der Motorhaube, Nummer auf der Nase (eine Textur, ein Zeichen-Auftrag)
  const deco = [], patch = (list, at, u0, u1, nx, ny) => {
    const pos = [], uv = [], ix = [], bad = new Set();
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const a = i / nx, b = j / ny, h = hit(list, ...at(a, b)), n = pos.length / 3; if (!h) { bad.add(n); pos.push(0, 0, 0); } else pos.push(...h.p.addScaledVector(h.n, 0.004).toArray()); uv.push(u0 + (u1 - u0) * a, b); if (i && j) ix.push([n - nx - 2, n - nx - 1, n - 1], [n - nx - 1, n, n - 1]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix.filter((t) => !t.some((q) => bad.has(q))).flat()); g.computeVertexNormals(); deco.push(g.toNonIndexed());
  };
  patch(ch, (a, b) => [[1.4, 0.655 + b * 0.16, -0.42 - a * 0.95], [-1, 0, 0]], 0, 0.75, 20, 5);
  patch(ch, (a, b) => [[-1.4, 0.655 + b * 0.16, -1.37 + a * 0.95], [1, 0, 0]], 0, 0.75, 20, 5);
  patch(no, (a, b) => [[(a - 0.5) * 0.17, 1.5, 1.62 - (b - 0.5) * 0.2], [0, -1, 0]], 0.77, 0.98, 6, 6);
  const good = deco.filter((g) => g.attributes.position.count > 2);
  root.userData.bodyText = good.length ? mergeGeometries(good) : null;
}

// Teamname + Nummer auf dem Auto (Farbe je nach Lack hell/dunkel)
export function addBodyText(root, geo, number, text, livery) {
  if (!geo) return;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 192; const x = c.getContext('2d');
  const lum = new THREE.Color(livery.primary), l = lum.r * 0.3 + lum.g * 0.59 + lum.b * 0.11;
  x.fillStyle = l > 0.35 ? '#111318' : '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const t = String(text || 'APEX RUSH').toUpperCase().slice(0, 18); let s = 130;
  do { x.font = `italic 900 ${s}px "Arial Black", Arial, sans-serif`; s -= 6; } while (x.measureText(t).width > 700 && s > 30);
  x.fillText(t, 384, 100); if (number != null) { x.font = '900 150px "Arial Black", Arial, sans-serif'; x.fillText(String(number), 896, 104, 200); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.name = 'BodyText'; m.renderOrder = 1; root.add(m);
}
