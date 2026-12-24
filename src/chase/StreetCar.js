import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHAPES, buildShell, buildWheel, caliper, seam, path, section, lerpT, clean } from './CarLoft.js?v=20261224102530';

// Straßenautos für die Verfolgungsjagd (eigene Formen, gewölbte Karosserie aus CarLoft.js):
//  'gt' – "Neon GT" (Breitbau, Flügel, Neon, Nitro) · 'police' – Streifenwagen · 'interceptor' – Sport-Streifenwagen · 'swat' – Geländewagen
// Gibt { root, parts, roofY, flames } zurück; parts.Wheel_* drehen sich wie beim F1-Auto (Car.syncVisual).

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const sideText = (text, color) => canvasTex(512, 96, (x) => {
  x.font = '900 64px "Hiragino Sans", "Arial Black", sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color;
  x.fillText(text, 256, 52);
});

// Folierung an der Seite: schräge Streifen + Schriftzug
const livery = (accent) => canvasTex(512, 128, (x, w, h) => {
  x.save(); x.transform(1, 0, -0.55, 1, 0, 0);
  const grad = x.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(0.35, accent); grad.addColorStop(1, accent);
  x.fillStyle = grad;
  x.fillRect(120, 70, 520, 22);
  for (let i = 0; i < 5; i++) x.fillRect(150 + i * 36, 18, 18, 44);
  x.fillStyle = '#ffffff';
  x.fillRect(120, 96, 520, 5);
  x.restore();
  x.font = 'italic 900 50px "Arial Black", system-ui';
  x.fillStyle = '#ffffff'; x.textBaseline = 'middle';
  x.fillText('NEON', 330, 40);
});

let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  glowTex = canvasTex(64, 128, (x) => {
    const g = x.createRadialGradient(32, 64, 4, 32, 64, 60);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 128);
  });
  glowTex.colorSpace = THREE.NoColorSpace;
  return glowTex;
}

// Lack mit feinen Metallic-Flocken unter Klarlack
function paintMaterial(color, gt) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: gt ? 0.36 : 0.42, metalness: gt ? 0.55 : 0.15, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1 });
  if (gt) {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCarP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCarP;\nfloat fH(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }')
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        { vec3 c = floor(vCarP * 420.0); float fd = clamp(1.0 - length(fwidth(vCarP)) * 420.0 * 0.5, 0.0, 1.0), k = fH(c);
          diffuseColor.rgb *= 1.0 + fd * (k * 0.55 - 0.22); roughnessFactor = clamp(roughnessFactor + fd * (fH(c + 7.0) - 0.5) * 0.25, 0.08, 1.0); }`);
    };
    m.customProgramCacheKey = () => 'carFlake';
  }
  return m;
}
let hexTex = null;
const grilleTexture = () => (hexTex ||= (() => {
  const t = canvasTex(128, 128, (x) => { x.fillStyle = '#030304'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#2b2d33'; x.lineWidth = 3; for (let j = -1; j < 6; j++) for (let i = -1; i < 6; i++) { const cx = i * 25.6 + (j % 2 ? 12.8 : 0), cy = j * 25.6; x.beginPath(); for (let k = 0; k <= 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; x.lineTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14); } x.stroke(); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
})());

const rbox = (w, h, l, r = 0.03) => {   // Kasten mit runden Kanten
  const sh = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r;
  sh.absarc(a, b, r, 0, Math.PI / 2); sh.absarc(-a, b, r, Math.PI / 2, Math.PI); sh.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); sh.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
  return new THREE.ExtrudeGeometry(sh, { depth: l - r * 2, bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.6, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, -(l - r * 2) / 2);
};

// Jede Sorte + Farbe wird nur einmal gebaut, danach kopiert (gleiche Formen, eigene Räder) -> viel schnelleres Laden
const built = new Map();
export function buildStreetCar(kind = 'gt', colors = {}) {
  const key = `${kind}|${colors.primary}|${colors.glow}|${colors.rim}`;
  let t = built.get(key);
  if (!t) {
    t = makeModel(kind, colors); t.root.traverse((o) => { if (o.isMesh && !o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); });
    if (built.size > 24) built.delete(built.keys().next().value);
    built.set(key, t);
  }
  const root = t.root.clone(true), parts = {}, mats = new Map();
  const names = Object.keys(t.parts), at = names.map((n) => t.root.children.indexOf(t.parts[n]));
  names.forEach((n, i) => { parts[n] = root.children[at[i]]; });
  // eigener Lack usw. pro Auto beim Spieler-Auto (Ultra verändert ihn); Polizei und Verkehr teilen sich alles
  if (kind === 'gt') root.traverse((o) => { if (!o.isMesh) return; let m = mats.get(o.material); if (!m) { m = o.material.clone(); m.onBeforeCompile = o.material.onBeforeCompile; m.customProgramCacheKey = o.material.customProgramCacheKey; mats.set(o.material, m); } o.material = m; });
  return { root, parts, roofY: t.roofY, flames: root.children[t.root.children.indexOf(t.flames)] };
}

function makeModel(kind = 'gt', colors = {}) {
  const P = SHAPES[kind] || SHAPES.gt, gt = kind === 'gt', civil = kind === 'sedan' || kind === 'suv', cop = !gt && !civil, sport = P === SHAPES.gt, swat = kind === 'swat';
  const root = new THREE.Group(); root.name = 'StreetCar';
  const primary = colors.primary || (gt ? '#ff2e88' : swat ? '#15171c' : '#f4f6fa'), accent = colors.glow || (gt ? '#27e7ff' : '#ff2a2a');
  const std = (o) => new THREE.MeshStandardMaterial(o), lit = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });
  const M = {
    paint: paintMaterial(primary, gt), black: std({ color: '#0b0c0f', roughness: 0.5, metalness: 0.2 }), pillar: std({ color: '#050609', roughness: 0.12, metalness: 0.3 }), hole: std({ color: '#040405', roughness: 1, side: THREE.DoubleSide }),
    carbon: new THREE.MeshPhysicalMaterial({ color: '#101216', roughness: 0.42, metalness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.12, side: THREE.DoubleSide }), chrome: std({ color: '#d9dde6', roughness: 0.12, metalness: 1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#0a1016', roughness: 0.03, metalness: 0, transparent: true, opacity: swat ? 0.9 : 0.62, envMapIntensity: 1.3, clearcoat: 1, clearcoatRoughness: 0.02 }),
    lens: new THREE.MeshPhysicalMaterial({ color: '#cfe4f5', roughness: 0.04, transparent: true, opacity: 0.22, clearcoat: 1, envMapIntensity: 1.6 }), head: lit(3, 3.1, 3.4), drl: lit(1.9, 2.1, 2.5), tail: lit(3, 0.1, 0.13), tailDark: std({ color: '#5a0508', roughness: 0.15, emissive: '#ff1018', emissiveIntensity: 0.25 }), amber: std({ color: '#ff8a1a', roughness: 0.2, emissive: '#ff6a00', emissiveIntensity: 0.3 }),
    grille: std({ map: grilleTexture(), roughness: 0.5, metalness: 0.4 }), seat: std({ color: gt ? '#7a1020' : '#22252c', roughness: 0.8 }), dash: std({ color: '#15171b', roughness: 0.7 }), plate: std({ color: '#e8e8e0', roughness: 0.5 }), white: std({ color: '#f4f4f8', roughness: 0.3 }), screen: lit(0.25, 0.9, 1.3),
    tyre: std({ color: '#121315', roughness: 0.88 }), rim: std({ color: colors.rim || (gt ? '#b8913c' : swat ? '#1d1f23' : '#9aa0aa'), roughness: 0.24, metalness: 0.95 }), cap: std({ color: gt ? accent : '#777c86', roughness: 0.3, metalness: 0.8 }), disc: std({ color: '#8d9198', roughness: 0.35, metalness: 0.9 }), caliper: std({ color: gt ? '#e01f2d' : '#3c3f46', roughness: 0.4 }),
  };
  const B = buildShell(P, gt ? 1 : 0.6, cop && !swat ? 'pillar' : null), C = P.cab, [zr, zf] = P.L, W = P.W;
  const add = (m, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const n = clean(g); if (rx || ry || rz) n.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); n.translate(x, y, z); (B[m] ||= []).push(n); };
  const both = (f) => { f(1); f(-1); };
  const at = (z, v) => section(P, z, v), hoodY = (z) => lerpT(P.hood, z);

  // --- Fugen: Türen, Haube, Heckklappe, Tankdeckel
  const dz = [C.side[1] - 0.02, C.bpillar - 0.3], S = (l, n) => (B.hole ||= []).push(seam(P, path(l, n)));
  S([[dz[0], 0.5], [dz[0] + 0.05, 0.3], [dz[0], 0.06], [dz[1] + 0.18, 0.06], [dz[1], 0.3], [dz[1], 0.5]], 10);
  if (!sport) S([[C.bpillar, 0.52], [C.bpillar, 0.06]], 12);
  S([[C.z[1] - 0.02, 0.66], [zf - 0.3, 0.66], [zf - 0.16, 0.8], [zf - 0.14, 1]], 14);
  S([[C.z[0] + 0.05, 0.68], [zr + 0.1, 0.68], [zr + 0.05, 0.8]], 10);
  both((s) => { const [x, y] = at(dz[1] + 0.14, 0.44); add(sport ? 'carbon' : 'chrome', rbox(0.03, 0.028, 0.17, 0.01), s * (x + 0.008), y, dz[1] + 0.16); });
  // --- Außenspiegel
  both((s) => { const z = C.side[1] - 0.06, y = hoodY(z) + 0.13; add('black', new THREE.BoxGeometry(0.16, 0.025, 0.06), s * (W * 0.86), y - 0.05, z, 0, 0, s * 0.35); const m = new THREE.SphereGeometry(0.1, 14, 10); m.scale(1.05, 0.7, 0.75); add(gt ? 'carbon' : cop && !swat ? 'pillar' : 'paint', m, s * (W * 0.99), y, z); add('chrome', new THREE.CircleGeometry(0.066, 16).scale(1.15, 0.8, 1), s * (W * 0.99), y, z - 0.076, 0, Math.PI, 0); });
  // --- Front: Scheinwerfer mit Linse, LED-Bogen, Kühlergrill, Lufteinlässe
  const fy = at(zf, 0)[1], topF = hoodY(zf), fh = topF - fy, fw = at(zf, 0.3)[0];
  both((s) => {
    const z = zf - (sport ? 0.24 : 0.12), [x, y] = at(z, 0.58), hx = x * (sport ? 0.86 : 0.82), hy = y - (sport ? 0.035 : 0.05), ang = s * (sport ? 0.62 : 0.4);
    const w = sport ? 0.36 : 0.34, h = sport ? 0.1 : 0.15;
    add('black', rbox(w, h, 0.18, 0.035), s * hx, hy, z - 0.01, -0.22, ang, s * -0.1);
    for (const k of sport ? [-0.1, 0.02, 0.12] : [-0.07, 0.08]) { const c = new THREE.Vector3(k, 0, 0.09).applyEuler(new THREE.Euler(-0.22, ang, 0)); add('head', new THREE.SphereGeometry(sport ? 0.026 : 0.04, 12, 8), s * hx + c.x, hy + c.y, z + c.z); add('chrome', new THREE.TorusGeometry(sport ? 0.034 : 0.05, 0.008, 6, 16), s * hx + c.x, hy + c.y, z + c.z, 0, ang, 0); }
    const d = new THREE.Vector3(0, -h * 0.42, 0.1).applyEuler(new THREE.Euler(-0.22, ang, 0)); add('drl', new THREE.BoxGeometry(w * 0.92, 0.012, 0.012), s * hx + d.x, hy + d.y, z + d.z, -0.22, ang, s * -0.1);
    add('lens', rbox(w * 0.99, h * 0.98, 0.21, 0.035), s * hx, hy, z, -0.22, ang, s * -0.1);
    add('grille', rbox(fw * 0.4, fh * 0.42, 0.04, 0.02), s * fw * 0.72, fy + fh * 0.34, zf + (sport ? -0.07 : -0.02), 0, s * 0.5, 0);
    if (sport) for (const k of [0, 1]) add('carbon', rbox(0.2, 0.014, 0.16, 0.005), s * (W * 0.83), 0.33 + k * 0.1, zf - 0.27, 0, s * 0.35, s * (0.22 + k * 0.1));   // Flügelchen
  });
  { const g = rbox(fw * 0.95, fh * 0.46, 0.05, 0.03), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) * 6, p.getY(i) * 6); add('grille', g, 0, fy + fh * 0.36, zf + 0.022); }
  add(sport ? 'carbon' : 'black', rbox(W * 1.62, 0.03, 0.36, 0.012), 0, fy - 0.02, zf - 0.13);
  add('chrome', new THREE.CylinderGeometry(0.035, 0.035, 0.012, 18).rotateX(Math.PI / 2), 0, topF - fh * 0.2, zf + 0.03);
  // --- Heck: Leuchten, Diffusor, Auspuff, Kennzeichen
  const by = at(zr, 0)[1], bt = hoodY(zr), bw = at(zr, 0.55)[0];
  add('black', rbox(bw * 1.86, 0.105, 0.05, 0.03), 0, bt - 0.115, zr - 0.012);
  add('tail', rbox(bw * 1.76, 0.018, 0.03, 0.006), 0, bt - 0.095, zr - 0.035);
  both((s) => { for (let k = 0; k < (sport ? 3 : 2); k++) add('tail', sport ? rbox(0.085, 0.024, 0.03, 0.008) : new THREE.TorusGeometry(0.036, 0.011, 8, 20), s * (bw * 0.86 - k * 0.115), bt - 0.135, zr - 0.034); add('tailDark', rbox(bw * 0.42, 0.075, 0.03, 0.02), s * bw * 0.68, bt - 0.122, zr - 0.024); add('amber', rbox(0.05, 0.02, 0.02, 0.006), s * (bw * 0.42), bt - 0.14, zr - 0.036); });
  add('plate', rbox(0.5, 0.12, 0.012, 0.008), 0, by + 0.17, zr - 0.04); add('black', rbox(bw * 1.5, 0.15, 0.1, 0.03), 0, by + 0.045, zr + 0.01);
  const exY = by + 0.06, exZ = zr - 0.03, exX = sport ? [0.34, 0.5] : [0.52];
  both((s) => exX.forEach((x) => { const r = sport ? 0.056 : 0.038; add('chrome', new THREE.CylinderGeometry(r, r, 0.2, 20, 1, true).rotateX(Math.PI / 2), s * x, exY, exZ); add('chrome', new THREE.TorusGeometry(r, 0.007, 8, 20), s * x, exY, exZ - 0.1); add('hole', new THREE.CircleGeometry(r * 0.96, 18), s * x, exY, exZ - 0.06, 0, Math.PI, 0); }));
  both((s) => add(sport ? 'carbon' : 'black', rbox(0.06, 0.07, P.wheelZ[0] - P.wheelZ[1] - P.wheelR * 2 - 0.2, 0.015), s * (W * 0.95), lerpT(P.sill, 0) + 0.015, 0));
  // --- Innenraum: Sitze, Armaturenbrett, Lenkrad, Fahrer
  const fl = lerpT(P.sill, 0) + 0.1, sy = Math.min(hoodY(-0.2) - 0.32, Math.max(...C.h.map((q) => q[1])) - 0.87);
  add('dash', rbox(W * 1.35, 0.16, 0.34, 0.05), 0, hoodY(C.z[1] - 0.45) - 0.08, C.z[1] - 0.52); add('screen', new THREE.PlaneGeometry(0.2, 0.09), 0, hoodY(0) + 0.01, C.z[1] - 0.71, 0.2, Math.PI, 0);
  add('dash', new THREE.BoxGeometry(W * 1.45, 0.04, C.z[1] - C.z[0] - 0.9), 0, sy - 0.22, (C.z[0] + C.z[1]) / 2);
  both((s) => { const z = C.bpillar + 0.42; add('seat', rbox(0.46, 0.14, 0.5, 0.05), s * 0.36, sy, z); add('seat', rbox(0.46, 0.62, 0.13, 0.05), s * 0.36, sy + 0.32, z - 0.28, -0.22); add('seat', rbox(0.24, 0.15, 0.09, 0.04), s * 0.36, sy + 0.68, z - 0.37, -0.15); });
  { const z = C.bpillar + 0.36, x = 0.36; add('dash', new THREE.TorusGeometry(0.17, 0.016, 8, 24), x, sy + 0.33, z + 0.42, -0.35); add('dash', new THREE.CapsuleGeometry(0.17, 0.3, 4, 12), x, sy + 0.32, z - 0.08, -0.15); add(gt ? 'white' : 'black', new THREE.SphereGeometry(0.125, 16, 12), x, sy + 0.66, z - 0.1); add('pillar', new THREE.SphereGeometry(0.105, 14, 10, 0, Math.PI, 1.0, 0.75), x, sy + 0.66, z - 0.065); }
  const top = (z, x) => { let a = 0.6, b = 1; for (let k = 0; k < 18; k++) { const m = (a + b) / 2; section(P, z, m)[0] > Math.abs(x) ? a = m : b = m; } return section(P, z, a)[1]; };
  if (gt) {
    // Haube: zwei Luftauslässe + Lufthutze, Dach-Finne, Heckflügel mit Schwanenhals, Diffusorfinnen
    both((s) => { for (let k = 0; k < 4; k++) { const z = 1.42 - k * 0.09; add('hole', rbox(0.24, 0.006, 0.05, 0.002), s * 0.42, top(z, 0.42) + 0.002, z, 0.14, 0, s * -0.1); } });
    const sc = new THREE.SphereGeometry(0.28, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); sc.scale(0.95, 0.34, 1.25); add('paint', sc, 0, hoodY(1.1) - 0.022, 1.08, 0.13); add('grille', rbox(0.36, 0.055, 0.03, 0.02), 0, hoodY(1.38) + 0.028, 1.385);
    const wy = 1.23, wz = zr + 0.2, foil = new THREE.Shape(); foil.moveTo(0.21, 0.012); foil.quadraticCurveTo(0.12, 0.05, -0.05, 0.036); foil.lineTo(-0.23, 0.052); foil.lineTo(-0.23, 0.04); foil.quadraticCurveTo(-0.02, 0.0, 0.21, 0.0);
    add('carbon', new THREE.ExtrudeGeometry(foil, { depth: W * 1.88, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -W * 0.94).rotateY(-Math.PI / 2), 0, wy - 0.01, wz, 0.17);
    both((s) => { add('carbon', rbox(0.014, 0.15, 0.46, 0.005), s * W * 0.945, wy + 0.005, wz); const c = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.48, hoodY(wz + 0.1) - 0.02, wz + 0.06), new THREE.Vector3(s * 0.48, 1.12, wz + 0.22), new THREE.Vector3(s * 0.48, wy + 0.1, wz + 0.17), new THREE.Vector3(s * 0.48, wy + 0.05, wz + 0.02)]); add('black', new THREE.TubeGeometry(c, 14, 0.016, 6)); });
    for (let i = -3; i <= 3; i++) add('carbon', new THREE.BoxGeometry(0.012, 0.13, 0.4), i * 0.16, by - 0.02, zr + 0.17, -0.12);
    // Rennstreifen folgt genau der Karosserie
    const st = (z0, z1, f, wA, wB) => { const pos = [], ix = [], n = 40; for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n; for (const x of [wA, wB]) pos.push(x, f(z, x) + 0.0045, z); if (i) { const o = i * 2; ix.push(o - 2, o, o - 1, o - 1, o, o + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
    both((s) => { const a = s > 0 ? 0.05 : -0.2, b = s > 0 ? 0.2 : -0.05; add('white', st(C.z[1] - 0.02, zf - 0.02, top, a, b)); add('white', st(zr + 0.01, C.z[0] + 0.03, top, a, b)); add('white', st(C.rear + 0.02, C.screen - 0.02, (z) => lerpT(C.h, z) - 0.001, a, b)); });
  }
  if (cop) {   // Rammbügel, Antennen, Suchscheinwerfer
    const z = zf + 0.1, y0 = fy + 0.06, h = swat ? 0.5 : 0.38, tube = (pts, r = 0.028) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.2), 24, r, 8);
    add('black', tube([[-0.55, y0, z - 0.12], [-0.5, y0 + h * 0.9, z], [-0.3, y0 + h, z + 0.02], [0.3, y0 + h, z + 0.02], [0.5, y0 + h * 0.9, z], [0.55, y0, z - 0.12]])); add('black', tube([[-0.52, y0 + h * 0.45, z], [0.52, y0 + h * 0.45, z]])); both((s) => add('black', rbox(0.06, h * 1.05, 0.05, 0.015), s * 0.22, y0 + h * 0.5, z));
    add('black', new THREE.CylinderGeometry(0.004, 0.006, 0.6, 5), 0.3, hoodY(zr + 0.4) + 0.3, zr + 0.4, -0.25);
    both((s) => { add('chrome', new THREE.CylinderGeometry(0.05, 0.035, 0.09, 14).rotateX(Math.PI / 2), s * W * 0.84, hoodY(C.side[1]) + 0.2, C.side[1] + 0.05); });
    if (swat) { both((s) => add('black', rbox(0.05, 0.05, 2.1, 0.015), s * 0.6, 1.97, -0.75)); for (const zz of [-1.6, -0.9, -0.2]) add('black', rbox(1.2, 0.03, 0.05, 0.01), 0, 1.98, zz); add('black', new THREE.CylinderGeometry(0.38, 0.38, 0.24, 26).rotateX(Math.PI / 2), 0, 1.02, zr - 0.13); }
  }
  // --- alles pro Material zusammenfassen
  const GROUP = { black: 'dull', hole: 'dull', seat: 'dull', dash: 'dull', plate: 'dull', white: 'dull', amber: 'dull', tailDark: 'dull', tyre: 'dull', caliper: 'dull', chrome: 'metal', rim: 'metal', cap: 'metal', disc: 'metal', head: 'light', drl: 'light', tail: 'light', screen: 'light' };
  M.dull = std({ vertexColors: true, roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide }); M.metal = std({ vertexColors: true, roughness: 0.2, metalness: 0.95, side: THREE.DoubleSide }); M.light = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  // Teile mit ähnlichem Material zusammenlegen, Farbe in die Ecken -> wenige Zeichen-Aufträge
  const pack = (src) => { const o = {}; for (const [m, l] of Object.entries(src)) { const k = GROUP[m] || m; for (const g of l) { if (GROUP[m]) { const c = M[m].color, a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); } (o[k] ||= []).push(g); } } return o; };
  for (const [m, l] of Object.entries(pack(B))) { const mesh = new THREE.Mesh(mergeGeometries(l), M[m]); mesh.name = m; mesh.castShadow = !M[m].transparent && m !== 'light'; if (M[m].transparent) mesh.renderOrder = 2; root.add(mesh); }
  // --- Räder
  const parts = {};
  for (const [name, s, i] of [['Wheel_FL', 1, 0], ['Wheel_FR', -1, 0], ['Wheel_RL', 1, 1], ['Wheel_RR', -1, 1]]) {
    const w = new THREE.Group(), tw = P.tyreW[i]; w.position.set(s * P.track, P.wheelR, P.wheelZ[i]);
    for (const [m, l] of Object.entries(pack(buildWheel(P.wheelR, tw, s, gt ? { spokes: 10 } : { spokes: swat ? 6 : 5, twin: !swat, detail: 0.6 })))) { const mesh = new THREE.Mesh(mergeGeometries(l), M[m]); mesh.castShadow = m === 'dull'; w.add(mesh); }
    root.add(w); parts[name] = w;
    const cal = new THREE.Mesh(caliper(P.wheelR, s, tw), M.caliper); cal.position.copy(w.position); root.add(cal);
  }
  // --- Schrift/Folierung an den Türen (liegt an der gewölbten Tür an)
  const deco = (tex, zc, len, v0, v1) => { const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }); for (const s of [1, -1]) { const g = new THREE.PlaneGeometry(1, 1, 24, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i), z = zc - s * u * len, [x, y] = section(P, z, v0 + (v1 - v0) * (p.getY(i) + 0.5)); p.setXYZ(i, s * (x + 0.006), y, z); } g.computeVertexNormals(); const q = new THREE.Mesh(g, m); q.renderOrder = 1; root.add(q); } };
  if (gt) deco(livery(accent), 0.02, 1.75, 0.12, 0.47);
  else if (cop) deco(sideText(swat ? 'SPEZIAL · 特殊' : 'POLIZEI · 警察', swat ? '#ff3b3b' : '#ffffff'), 0, 1.7, swat ? 0.2 : 0.1, 0.4);
  if (gt) {
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 + 0.7, 5.0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(1.5), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, map: glowTexture() }));
    glow.position.y = 0.03; glow.renderOrder = 1; root.add(glow);
  }
  // --- Nitro-Flammen (nur sichtbar beim Boost)
  const flames = new THREE.Group(), fire = (r, g, b, o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), fA = fire(0.6, 1.4, 3.2, 0.85), fB = fire(2.4, 2.6, 3.2, 0.9);
  both((s) => exX.forEach((x) => { const c = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.7, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.35), fA), c2 = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.35, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.18), fB); c.position.set(s * x, exY, exZ - 0.1); c2.position.copy(c.position); flames.add(c, c2); }));
  flames.visible = false; root.add(flames);
  return { root, parts, roofY: Math.max(...C.h.map((q) => q[1])) + 0.02, flames };
}

// Ein bestehendes Car (Physik bleibt) bekommt die Straßenauto-Form
export function makeStreetCar(car, kind, colors) {
  const m = buildStreetCar(kind, colors);
  car.object.remove(car.body);
  car.body.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); });
  car.body = m.root;
  car.object.add(m.root);
  car.parts = m.parts;
  car.decals = [];
  car.discs = [];
  car.far?.removeFromParent(); car.far = null;
  car.noFarLod = true;
  car.roofY = m.roofY;
  car.flames = m.flames;
  car.streetKind = kind;
  return car;
}
