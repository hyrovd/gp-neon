import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHAPES, buildShell, buildWheel, caliper, seam, path, section, lerpT, clean } from './CarLoft.js?v=20261229171901';
import { lackZustand } from './Wetter.js?v=20261229171901';
import { carbonStoff } from '../car/CarDetails.js?v=20261229171901';
import { fotoAn, fotoKey, fotoNr, fotoStoff } from '../utils/foto.js?v=20261229171901';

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
function paintMaterial(color, gt, accent, streife = false) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: gt ? 0.36 : 0.42, metalness: gt ? 0.55 : 0.15, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1 });
  if (gt) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uAcc = { value: new THREE.Color(accent) };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCarP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCarP; uniform vec3 uAcc;\nfloat fH(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }')
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        { vec3 c = floor(vCarP * 420.0); float fd = clamp(1.0 - length(fwidth(vCarP)) * 420.0 * 0.5, 0.0, 1.0), k = fH(c);
          // Folierung: dunkler Unterbau mit Neonkante, nach hinten löst sich der Lack in Dreiecke der Zierfarbe auf
          vec3 P0 = vCarP; vec2 g = vec2(P0.z, abs(P0.x) * 0.8 + P0.y) / 0.115; vec2 gi = floor(g), gf = fract(g); float tri = step(gf.x, mod(gi.x + gi.y, 2.0) < 0.5 ? gf.y : 1.0 - gf.y);
          float zz = smoothstep(0.35, -1.75, P0.z + (P0.y - 0.6) * 0.9), hh = fH(vec3(gi, tri + 1.0)), on = step(hh, zz * 1.15);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(uAcc * (0.75 + 0.4 * fH(vec3(gi, 9.0 + tri))), vec3(0.012, 0.013, 0.018), step(0.8, fH(vec3(gi, 4.0 + tri)))), on);
          float cut = 0.335 + 0.17 * smoothstep(0.55, -0.55, P0.z) - 0.05 * smoothstep(0.9, 1.9, P0.z), e = P0.y - cut, aw = fwidth(P0.y) + 0.0015;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.014, 0.015, 0.019), smoothstep(aw, -aw, e));
          diffuseColor.rgb = mix(diffuseColor.rgb, uAcc, smoothstep(0.009 + aw, 0.009, abs(e - 0.012)));
          diffuseColor.rgb *= 1.0 + fd * (k * 0.55 - 0.22); roughnessFactor = clamp(roughnessFactor + fd * (fH(c + 7.0) - 0.5) * 0.25, 0.08, 1.0); }`);
      lackZustand(sh);
    };
    m.customProgramCacheKey = () => 'carHyper';
  }
  if (streife) {   // Streifenwagen: dunkler Bug, dunkles Heck, weiße Türen, reflektierendes Schachbrett-Band
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCarP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCarP; float fStreif;')
        .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 q = vCarP; float aw = fwidth(q.z) + 0.002, sch = q.z + (q.y - 0.6) * 0.45, tuer = smoothstep(-1.12 - aw, -1.12 + aw, sch) * smoothstep(0.86 + aw, 0.86 - aw, sch);
          tuer = max(tuer, 1.0 - smoothstep(0.785, 0.79, q.y)); if (q.y > 1.12) tuer = 1.0; diffuseColor.rgb = mix(vec3(0.012, 0.016, 0.034), diffuseColor.rgb, tuer);
          float band = smoothstep(0.575, 0.58, q.y) * smoothstep(0.755, 0.75, q.y) * step(0.6, abs(q.x)); vec2 g = floor(vec2(q.z / 0.27, (q.y - 0.577) / 0.0875)); vec3 f = mod(g.x + g.y, 2.0) < 0.5 ? vec3(0.02, 0.16, 0.85) : vec3(0.95, 0.85, 0.06); diffuseColor.rgb = mix(diffuseColor.rgb, f, band);
          float linie = smoothstep(0.006 + aw, 0.006, abs(q.y - 0.565)) * step(0.6, abs(q.x)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.05, 0.3), linie); fStreif = band; }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (fStreif * 0.4 + 0.035);');
    };
    m.customProgramCacheKey = () => 'streife';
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
  const key = `${kind}|${colors.primary}|${colors.glow}|${colors.rim}|${fotoKey('figur')}`;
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
  return { root, parts, eye: t.eye, roofY: t.roofY, flames: root.children[t.root.children.indexOf(t.flames)] };
}

function makeModel(kind = 'gt', colors = {}) {
  const P = SHAPES[kind] || SHAPES.gt, gt = kind === 'gt' && P === SHAPES.gt, civil = kind === 'sedan' || kind === 'suv' || kind === 'coupe', cop = !gt && !civil, sport = gt || P === SHAPES.coupe, swat = kind === 'swat';
  const root = new THREE.Group(); root.name = 'StreetCar';
  const primary = colors.primary || (gt ? '#ff2e88' : swat ? '#15171c' : '#f4f6fa'), accent = colors.glow || (gt ? '#27e7ff' : '#ff2a2a');
  const std = (o) => new THREE.MeshStandardMaterial(o), lit = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });
  const M = {
    paint: paintMaterial(primary, gt, accent, cop && !swat), neon: lit(...new THREE.Color(accent).multiplyScalar(2.6).toArray()), black: std({ color: '#0b0c0f', roughness: 0.5, metalness: 0.2 }), pillar: std({ color: '#050609', roughness: 0.12, metalness: 0.3 }), hole: std({ color: '#040405', roughness: 1, side: THREE.DoubleSide }),
    carbon: new THREE.MeshPhysicalMaterial({ color: '#101216', roughness: 0.42, metalness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.12, side: THREE.DoubleSide }), chrome: std({ color: '#d9dde6', roughness: 0.12, metalness: 1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#0a1016', roughness: 0.03, metalness: 0, transparent: true, opacity: swat ? 0.9 : 0.62, envMapIntensity: 1.3, clearcoat: 1, clearcoatRoughness: 0.02 }),
    lens: new THREE.MeshPhysicalMaterial({ color: '#cfe4f5', roughness: 0.04, transparent: true, opacity: 0.22, clearcoat: 1, envMapIntensity: 1.6 }), head: lit(3, 3.1, 3.4), drl: lit(1.9, 2.1, 2.5), tail: lit(3, 0.1, 0.13), tailDark: std({ color: '#5a0508', roughness: 0.15, emissive: '#ff1018', emissiveIntensity: 0.25 }), amber: std({ color: '#ff8a1a', roughness: 0.2, emissive: '#ff6a00', emissiveIntensity: 0.3 }),
    grille: std({ map: grilleTexture(), roughness: 0.5, metalness: 0.4 }), seat: std({ color: gt ? '#7a1020' : '#22252c', roughness: 0.8 }), dash: std({ color: '#15171b', roughness: 0.7 }), plate: std({ color: '#e8e8e0', roughness: 0.5 }), white: std({ color: '#f4f4f8', roughness: 0.3 }), screen: lit(0.25, 0.9, 1.3),
    tyre: std({ color: '#121315', roughness: 0.88 }), rim: std({ color: colors.rim || (gt ? '#3a3d45' : swat ? '#1d1f23' : '#9aa0aa'), roughness: 0.24, metalness: 0.95 }), cap: std({ color: gt ? accent : '#777c86', roughness: 0.3, metalness: 0.8 }), disc: std({ color: '#8d9198', roughness: 0.35, metalness: 0.9 }), caliper: std({ color: gt ? '#e01f2d' : '#3c3f46', roughness: 0.4 }),
  };
  const foto = fotoAn('figur'); if (foto) { M.carbon.clearcoat = 1; M.carbon.clearcoatRoughness = 0.05; carbonStoff(M.carbon); }
  M.boden = M.dash;
  const B = buildShell(P, gt ? 1 : 0.6, null), C = P.cab, [zr, zf] = P.L, W = P.W;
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
  if (!gt) both((s) => {
    const z = zf - (sport ? 0.24 : 0.12), [x, y] = at(z, 0.58), hx = x * (sport ? 0.86 : 0.82), hy = y - (sport ? 0.035 : 0.05), ang = s * (sport ? 0.62 : 0.4);
    const w = sport ? 0.36 : 0.34, h = sport ? 0.1 : 0.15;
    add('black', rbox(w, h, 0.18, 0.035), s * hx, hy, z - 0.01, -0.22, ang, s * -0.1);
    for (const k of sport ? [-0.1, 0.02, 0.12] : [-0.07, 0.08]) { const c = new THREE.Vector3(k, 0, 0.09).applyEuler(new THREE.Euler(-0.22, ang, 0)); add('head', new THREE.SphereGeometry(sport ? 0.026 : 0.04, 12, 8), s * hx + c.x, hy + c.y, z + c.z); add('chrome', new THREE.TorusGeometry(sport ? 0.034 : 0.05, 0.008, 6, 16), s * hx + c.x, hy + c.y, z + c.z, 0, ang, 0); }
    const d = new THREE.Vector3(0, -h * 0.42, 0.1).applyEuler(new THREE.Euler(-0.22, ang, 0)); add('drl', new THREE.BoxGeometry(w * 0.92, 0.012, 0.012), s * hx + d.x, hy + d.y, z + d.z, -0.22, ang, s * -0.1);
    add('lens', rbox(w * 0.99, h * 0.98, 0.21, 0.035), s * hx, hy, z, -0.22, ang, s * -0.1);
    add('grille', rbox(fw * 0.4, fh * 0.42, 0.04, 0.02), s * fw * 0.72, fy + fh * 0.34, zf + (sport ? -0.07 : -0.02), 0, s * 0.5, 0);
    if (sport) for (const k of [0, 1]) add('carbon', rbox(0.2, 0.014, 0.16, 0.005), s * (W * 0.83), 0.33 + k * 0.1, zf - 0.27, 0, s * 0.35, s * (0.22 + k * 0.1));   // Flügelchen
  });
  if (!gt) { const g = rbox(fw * 0.95, fh * 0.46, 0.05, 0.03), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) * 6, p.getY(i) * 6); add('grille', g, 0, fy + fh * 0.36, zf + 0.022); }
  if (!gt) add(sport ? 'carbon' : 'black', rbox(W * 1.62, 0.03, 0.36, 0.012), 0, fy - 0.02, zf - 0.13);
  if (!gt) add('chrome', new THREE.CylinderGeometry(0.035, 0.035, 0.012, 18).rotateX(Math.PI / 2), 0, topF - fh * 0.2, zf + 0.03);
  // --- Heck: Leuchten, Diffusor, Auspuff, Kennzeichen
  const by = at(zr, 0)[1], bt = hoodY(zr), bw = at(zr, 0.55)[0];
  if (!gt) {
  add('black', rbox(bw * 1.86, 0.105, 0.05, 0.03), 0, bt - 0.115, zr - 0.012);
  add('tail', rbox(bw * 1.76, 0.018, 0.03, 0.006), 0, bt - 0.095, zr - 0.035);
  both((s) => { for (let k = 0; k < (sport ? 3 : 2); k++) add('tail', sport ? rbox(0.085, 0.024, 0.03, 0.008) : new THREE.TorusGeometry(0.036, 0.011, 8, 20), s * (bw * 0.86 - k * 0.115), bt - 0.135, zr - 0.034); add('tailDark', rbox(bw * 0.42, 0.075, 0.03, 0.02), s * bw * 0.68, bt - 0.122, zr - 0.024); add('amber', rbox(0.05, 0.02, 0.02, 0.006), s * (bw * 0.42), bt - 0.14, zr - 0.036); });
  add('plate', rbox(0.5, 0.12, 0.012, 0.008), 0, by + 0.17, zr - 0.04); add('black', rbox(bw * 1.5, 0.15, 0.1, 0.03), 0, by + 0.045, zr + 0.01);
  }
  const exY = gt ? by + 0.2 : by + 0.06, exZ = gt ? zr - 0.07 : zr - 0.03, exX = gt ? [0.1] : sport ? [0.34, 0.5] : [0.52];
  both((s) => exX.forEach((x) => { const r = gt ? 0.078 : sport ? 0.056 : 0.038; add('chrome', new THREE.CylinderGeometry(r, r, 0.2, 20, 1, true).rotateX(Math.PI / 2), s * x, exY, exZ); add('chrome', new THREE.TorusGeometry(r, 0.007, 8, 20), s * x, exY, exZ - 0.1); add('hole', new THREE.CircleGeometry(r * 0.96, 18), s * x, exY, exZ - 0.06, 0, Math.PI, 0); }));
  both((s) => add(sport ? 'carbon' : 'black', rbox(0.06, 0.07, P.wheelZ[0] - P.wheelZ[1] - P.wheelR * 2 - 0.2, 0.015), s * (W * 0.95), lerpT(P.sill, 0) + 0.015, 0));
  // --- Innenraum: Sitze, Armaturenbrett, Lenkrad, Fahrer
  const fl = lerpT(P.sill, 0) + 0.1, sy = Math.min(hoodY(-0.2) - 0.32, Math.max(...C.h.map((q) => q[1])) - 0.87);
  add('dash', rbox(W * 1.35, 0.16, 0.34, 0.05), 0, hoodY(C.z[1] - 0.45) - 0.08, C.z[1] - 0.52); add('screen', new THREE.PlaneGeometry(0.2, 0.09), 0, hoodY(0) + 0.01, C.z[1] - 0.71, 0.2, Math.PI, 0);
  add('boden', new THREE.BoxGeometry(W * 1.45, 0.04, C.z[1] - C.z[0] - 0.9), 0, sy - 0.22, (C.z[0] + C.z[1]) / 2);
  both((s) => { const z = C.bpillar + 0.42; add('seat', rbox(0.46, 0.14, 0.5, 0.05), s * 0.36, sy, z); add('seat', rbox(0.46, 0.62, 0.13, 0.05), s * 0.36, sy + 0.32, z - 0.28, -0.22); add('seat', rbox(0.24, 0.15, 0.09, 0.04), s * 0.36, sy + 0.68, z - 0.37, -0.15); });
  { const z = C.bpillar + 0.36, x = 0.36; add('drvD', new THREE.TorusGeometry(0.17, 0.016, 8, 24), x, sy + 0.33, z + 0.42, -0.35); add('drvD', new THREE.CapsuleGeometry(0.17, 0.3, 4, 12), x, sy + 0.32, z - 0.08, -0.15); add(gt ? 'drvW' : 'drvB', new THREE.SphereGeometry(0.125, 16, 12), x, sy + 0.66, z - 0.1); add('drvB', new THREE.SphereGeometry(0.105, 14, 10, 0, Math.PI, 1.0, 0.75), x, sy + 0.66, z - 0.065); }
  const top = (z, x) => { let a = 0.6, b = 1; for (let k = 0; k < 18; k++) { const m = (a + b) / 2; section(P, z, m)[0] > Math.abs(x) ? a = m : b = m; } return section(P, z, a)[1]; };
  if (gt) {
    const R = (m, pts, w, off = 0.004, n = 14) => (B[m] ||= []).push(seam(P, path(pts, n), w, section, off));   // Band, das an der Karosserie anliegt (beide Seiten)
    // Scheinwerfer: schmale dunkle Augen mit LED-Klinge und Haken
    R('black', [[2.2, 0.5], [1.98, 0.6], [1.56, 0.62]], 0.085); R('head', [[2.17, 0.53], [1.98, 0.625], [1.6, 0.645]], 0.024, 0.014); R('head', [[2.19, 0.52], [2.16, 0.36]], 0.022, 0.014, 6);
    for (let k = 0; k < 4; k++) R('drl', [[2.06 - k * 0.1, 0.575 + k * 0.005], [2.01 - k * 0.1, 0.578 + k * 0.005]], 0.022, 0.009, 2);
    // Front: breiter Schlund, Luftschlitze außen, Splitter mit Neonkante
    { const g = rbox(1.28, 0.105, 0.05, 0.02), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) * 6, p.getY(i) * 6); add('grille', g, 0, 0.245, zf + 0.018); }
    both((s) => { add('carbon', rbox(0.02, 0.14, 0.12, 0.006), s * 0.34, 0.24, zf + 0.02, 0, 0, s * -0.25); add('carbon', rbox(0.016, 0.17, 0.5, 0.005), s * W * 0.97, 0.21, zf - 0.38, 0, s * 0.1); for (const k of [0, 1]) add('carbon', rbox(0.24, 0.012, 0.17, 0.004), s * W * 0.93, 0.3 + k * 0.085, zf - 0.36 - k * 0.05, 0.08, s * 0.4, s * (0.28 + k * 0.1)); });
    add('carbon', rbox(W * 1.9, 0.022, 0.62, 0.008), 0, 0.115, zf - 0.2); add('neon', rbox(W * 1.8, 0.009, 0.012, 0.003), 0, 0.118, zf + 0.115);
    // Haube: große Auslässe mit Lamellen, Mittelgrat
    R('hole', [[1.74, 0.8], [1.26, 0.83]], 0.2, 0.012); for (let k = 0; k < 5; k++) R('carbon', [[1.7 - k * 0.1, 0.77], [1.66 - k * 0.1, 0.862]], 0.03, 0.022, 5);
    add('paint', rbox(0.05, 0.02, 0.9, 0.008), 0, top(1.7, 0) + 0.002, 1.7, 0.31);
    // Seite: Schlund vor dem Hinterrad mit Karbon-Klinge, Neonlinie, Schweller
    R('hole', [[-0.5, 0.33], [-0.9, 0.4]], 0.24); R('carbon', [[-0.3, 0.55], [-0.52, 0.42], [-0.6, 0.12]], 0.075, 0.035); R('neon', [[-0.3, 0.55], [-0.52, 0.42], [-0.6, 0.12]], 0.008, 0.041);
    both((s) => { add('carbon', rbox(0.2, 0.022, 1.95, 0.007), s * W * 0.93, 0.135, 0); add('neon', rbox(0.008, 0.009, 1.85, 0.002), s * (W * 0.93 + 0.104), 0.137, 0); add('carbon', rbox(0.014, 0.15, 0.4, 0.005), s * (W * 0.93 + 0.09), 0.2, -0.78, -0.12); });
    // Dach: Ansaughutze, Lamellen über dem Motor, Haifischflosse
    const rt = (z) => lerpT(C.h, z), rb = rbox(0.34, 0.1, 0.5, 0.04); add('carbon', rb, 0, rt(-0.32) + 0.03, -0.42, 0.04); add('hole', rbox(0.27, 0.06, 0.02, 0.012), 0, rt(-0.2) + 0.035, -0.168);
    for (let k = 0; k < 6; k++) { const z = -0.86 - k * 0.165; add('carbon', rbox(0.96 - k * 0.075, 0.014, 0.115, 0.004), 0, rt(z) + 0.016, z, 0.3); }
    { const f = new THREE.Shape(); f.moveTo(0.62, 0); f.quadraticCurveTo(0.1, 0.17, -0.55, 0.23); f.lineTo(-0.66, 0.23); f.lineTo(-0.5, -0.1); f.lineTo(0.5, -0.06); add('carbon', new THREE.ExtrudeGeometry(f, { depth: 0.016, bevelEnabled: false }).translate(0, 0, -0.008).rotateY(-Math.PI / 2), 0, rt(-1.15) + 0.0, -1.3); }
    // Heck: Lichtklinge über die ganze Breite, offenes Gitter, riesiger Diffusor
    { const g = rbox(bw * 1.84, 0.3, 0.05, 0.03), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) * 6, p.getY(i) * 6); add('grille', g, 0, bt - 0.22, zr - 0.02); }
    add('tail', rbox(bw * 1.8, 0.02, 0.03, 0.006), 0, bt - 0.085, zr - 0.05); both((s) => { add('tail', rbox(0.02, 0.15, 0.03, 0.006), s * bw * 0.89, bt - 0.155, zr - 0.05, 0, 0, s * -0.12); add('tail', rbox(0.3, 0.013, 0.03, 0.005), s * (bw * 0.89 - 0.17), bt - 0.232, zr - 0.05, 0, 0, s * 0.07); add('tailDark', rbox(0.34, 0.1, 0.02, 0.01), s * (bw * 0.89 - 0.2), bt - 0.155, zr - 0.042); });
    add('carbon', rbox(0.36, 0.23, 0.08, 0.04), 0, exY, zr - 0.02); add('plate', rbox(0.42, 0.1, 0.012, 0.006), 0, bt - 0.15, zr - 0.052);
    add('carbon', rbox(W * 1.72, 0.025, 0.72, 0.008), 0, 0.235, zr + 0.2, 0.24); for (let i = -4; i <= 4; i++) if (i) add('carbon', rbox(0.014, 0.2, 0.66, 0.004), i * 0.19, 0.22, zr + 0.12, 0.1); add('tail', rbox(0.07, 0.045, 0.03, 0.01), 0, 0.27, zr - 0.13);
    // Heckflügel: zwei Profile am Schwanenhals, Endplatten mit Neonkante, Leuchtstreifen
    const wy = 1.27, wz = zr + 0.16, foil = new THREE.Shape(); foil.moveTo(0.24, 0.014); foil.quadraticCurveTo(0.12, 0.06, -0.06, 0.04); foil.lineTo(-0.25, 0.06); foil.lineTo(-0.25, 0.046); foil.quadraticCurveTo(-0.02, 0.0, 0.24, 0.0);
    const wing = (k, w) => { const g = new THREE.ExtrudeGeometry(foil, { depth: w, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -w / 2).rotateY(-Math.PI / 2); g.scale(1, k, k); return g; };
    add('carbon', wing(1, W * 1.96), 0, wy, wz, 0.12); add('carbon', wing(0.5, W * 1.96), 0, wy + 0.1, wz - 0.24, 0.4); add('tail', rbox(W * 1.2, 0.01, 0.012, 0.003), 0, wy + 0.026, wz - 0.255);
    both((s) => { add('carbon', rbox(0.014, 0.27, 0.6, 0.005), s * W * 0.985, wy + 0.02, wz - 0.06); add('neon', rbox(0.017, 0.27, 0.01, 0.003), s * W * 0.985, wy + 0.02, wz - 0.362); add('neon', rbox(0.017, 0.01, 0.6, 0.003), s * W * 0.985, wy + 0.155, wz - 0.06);
      const c = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.42, hoodY(wz + 0.2) - 0.03, wz + 0.2), new THREE.Vector3(s * 0.42, 1.18, wz + 0.33), new THREE.Vector3(s * 0.42, wy + 0.13, wz + 0.2), new THREE.Vector3(s * 0.42, wy + 0.05, wz + 0.02)]); add('carbon', new THREE.TubeGeometry(c, 16, 0.02, 6)); });
  }
  if (cop) {   // Rammbügel, Antennen, Suchscheinwerfer
    const z = zf + 0.1, y0 = fy + 0.06, h = swat ? 0.5 : 0.38, tube = (pts, r = 0.028) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.2), 24, r, 8);
    add('black', tube([[-0.55, y0, z - 0.12], [-0.5, y0 + h * 0.9, z], [-0.3, y0 + h, z + 0.02], [0.3, y0 + h, z + 0.02], [0.5, y0 + h * 0.9, z], [0.55, y0, z - 0.12]])); add('black', tube([[-0.52, y0 + h * 0.45, z], [0.52, y0 + h * 0.45, z]])); both((s) => add('black', rbox(0.06, h * 1.05, 0.05, 0.015), s * 0.22, y0 + h * 0.5, z));
    add('black', new THREE.CylinderGeometry(0.004, 0.006, 0.6, 5), 0.3, hoodY(zr + 0.4) + 0.3, zr + 0.4, -0.25);
    both((s) => { add('chrome', new THREE.CylinderGeometry(0.05, 0.035, 0.09, 14).rotateX(Math.PI / 2), s * W * 0.84, hoodY(C.side[1]) + 0.2, C.side[1] + 0.05); });
    if (swat) { both((s) => add('black', rbox(0.05, 0.05, 2.1, 0.015), s * 0.6, 1.97, -0.75)); for (const zz of [-1.6, -0.9, -0.2]) add('black', rbox(1.2, 0.03, 0.05, 0.01), 0, 1.98, zz); add('black', new THREE.CylinderGeometry(0.38, 0.38, 0.24, 26).rotateX(Math.PI / 2), 0, 1.02, zr - 0.13); }
  }
  // --- alles pro Material zusammenfassen
  const GROUP = { boden: 'dull', drvD: 'driver', drvW: 'driver', drvB: 'driver', black: 'dull', hole: 'dull', seat: 'dull', dash: 'dull', plate: 'dull', white: 'dull', amber: 'dull', tailDark: 'dull', tyre: 'dull', caliper: 'dull', chrome: 'metal', rim: 'metal', cap: 'metal', disc: 'metal', head: 'light', neon: 'light', drl: 'light', tail: 'light', screen: 'driver' };
  M.dull = std({ vertexColors: true, roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide }); M.driver = M.dull; M.drvD = M.dash; M.drvW = M.white; M.drvB = M.black; M.metal = std({ vertexColors: true, roughness: 0.2, metalness: 0.95, side: THREE.DoubleSide }); M.light = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide });
  // Fotos je Ecke: Gummi auf den Reifen, Leder auf Sitzen und Armaturenbrett, Teppich oder Riffelblech am Boden
  const FOTO = { tyre: 'gummi', seat: 'leder', dash: 'leder', boden: swat ? 'gummimatte' : gt ? 'riffel' : 'teppich', drvD: 'jersey', black: 'gummimatte' }; fotoStoff(M.dull, 'figur', null, { m: 0.34, r: 1, lokal: true });
  // Teile mit ähnlichem Material zusammenlegen, Farbe in die Ecken -> wenige Zeichen-Aufträge
  const pack = (src) => { const o = {}; for (const [m, l] of Object.entries(src)) { const k = GROUP[m] || m; for (const g of l) { if (GROUP[m]) { const c = M[m].color, a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (foto && (k === 'dull' || k === 'driver')) fotoNr(g, 'figur', FOTO[m] || null); } (o[k] ||= []).push(g); } } return o; };
  for (const [m, l] of Object.entries(pack(B))) { const mesh = new THREE.Mesh(mergeGeometries(l), M[m]); mesh.name = m; mesh.castShadow = !M[m].transparent && m !== 'light'; if (M[m].transparent) mesh.renderOrder = 2; root.add(mesh); }
  // --- Räder
  const parts = {};
  for (const [name, s, i] of [['Wheel_FL', 1, 0], ['Wheel_FR', -1, 0], ['Wheel_RL', 1, 1], ['Wheel_RR', -1, 1]]) {
    const w = new THREE.Group(), tw = P.tyreW[i]; w.position.set(s * P.track, P.wheelR, P.wheelZ[i]);
    const WB = buildWheel(P.wheelR, tw, s, gt ? { spokes: 7 } : { spokes: swat ? 6 : 5, twin: !swat, detail: 0.6 });
    if (gt) WB.neon = [clean(new THREE.TorusGeometry(P.wheelR * 0.745, 0.0065, 6, 48).rotateY(Math.PI / 2).translate(s * tw * 0.5, 0, 0))];
    for (const [m, l] of Object.entries(pack(WB))) { const mesh = new THREE.Mesh(mergeGeometries(l), M[m]); mesh.castShadow = m === 'dull'; w.add(mesh); }
    root.add(w); parts[name] = w;
    const cal = new THREE.Mesh(caliper(P.wheelR, s, tw), M.caliper); cal.position.copy(w.position); root.add(cal);
  }
  // --- Schrift/Folierung an den Türen (liegt an der gewölbten Tür an)
  const deco = (tex, zc, len, v0, v1) => { const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }); for (const s of [1, -1]) { const g = new THREE.PlaneGeometry(1, 1, 24, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i), z = zc - s * u * len, [x, y] = section(P, z, v0 + (v1 - v0) * (p.getY(i) + 0.5)); p.setXYZ(i, s * (x + 0.006), y, z); } g.computeVertexNormals(); const q = new THREE.Mesh(g, m); q.renderOrder = 1; root.add(q); } };
  if (gt) deco(livery(accent), 0.36, 1.2, 0.2, 0.46);
  else if (cop) {
    deco(sideText(swat ? 'SPEZIAL · 特殊' : 'POLIZEI · 警察', swat ? '#ff3b3b' : '#0d1a44'), 0, 1.7, swat ? 0.2 : 0.1, 0.4);
    // Schrift auf Haube und Heckklappe, Kennung auf dem Dach (für den Hubschrauber)
    const oben = (text, col, z, w, l, dreh) => { const g = new THREE.PlaneGeometry(1, 1, 8, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * w * (dreh ? -1 : 1), zz = z - p.getY(i) * l * (dreh ? -1 : 1); p.setXYZ(i, x, top(zz, x) + 0.012, zz); } g.computeVertexNormals(); const q = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: sideText(text, col), transparent: true, depthWrite: false, roughness: 0.4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 })); q.renderOrder = 1; root.add(q); };
    oben(swat ? 'SPEZIAL' : 'POLIZEI', swat ? '#ff3b3b' : '#ffffff', zf - 0.62, 1.25, 0.26, true); oben(swat ? 'S-7' : sport ? 'V-12' : 'N-04', swat ? '#ff3b3b' : '#0d1a44', (C.z[0] + C.z[1]) / 2 - 0.62, 1.0, 0.24, false);
  }
  if (gt) {
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 + 0.7, 5.0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(1.5), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, map: glowTexture() }));
    glow.position.y = 0.03; glow.renderOrder = 1; root.add(glow);
  }
  // --- Nitro-Flammen (nur sichtbar beim Boost)
  const flames = new THREE.Group(), fire = (r, g, b, o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), fA = fire(0.6, 1.4, 3.2, 0.85), fB = fire(2.4, 2.6, 3.2, 0.9);
  both((s) => exX.forEach((x) => { const c = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.7, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.35), fA), c2 = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.35, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.18), fB); c.position.set(s * x, exY, exZ - 0.1); c2.position.copy(c.position); flames.add(c, c2); }));
  flames.visible = false; root.add(flames);
  return { root, parts, eye: [0.36, sy + 0.665, C.bpillar + 0.3], roofY: Math.max(...C.h.map((q) => q[1])) + 0.02, flames };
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
  car.eye = m.eye;
  car.flames = m.flames;
  car.streetKind = kind;
  return car;
}
