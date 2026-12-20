import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Auto-Verbesserungen für Ultra (Rennen + Garage/Lobby)
// Ultra: Autolack bekommt eine Klarlack-Schicht (glänzende zweite Schicht über der Farbe, wie beim echten Auto)
export function ultraPaint(root) {
  const done = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const swap = (m) => {
      if (!m || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.map || m.transparent) return m;
      const n = m.name || '';
      const paint = /Livery|WheelCover|Helmet/i.test(n), carbon = /Carbon/i.test(n);
      if (!paint && !carbon) return m;
      if (done.has(m)) return done.get(m);
      const p = new THREE.MeshPhysicalMaterial();
      THREE.MeshStandardMaterial.prototype.copy.call(p, m);
      p.defines = { STANDARD: '', PHYSICAL: '' };
      p.onBeforeCompile = m.onBeforeCompile;
      p.customProgramCacheKey = m.customProgramCacheKey;
      p.clearcoat = paint ? 1 : 0.35;
      p.clearcoatRoughness = paint ? 0.035 : 0.3;
      if (paint) { p.roughness = Math.min(p.roughness, 0.42); p.metalness = Math.max(p.metalness, 0.35); }
      // Carbon: dunkel und seidenmatt (spiegelt den Himmel nur schwach), wie bei echten F1-Autos
      else { p.roughness = Math.max(p.roughness, 0.5); p.metalness = 0.15; p.color.multiplyScalar(0.8); }
      p.envMapIntensity = paint ? 1.15 : 0.6;
      done.set(m, p);
      return p;
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
}

// Ultra: echte Felge + Schrift an der Reifenflanke (wie bei echten Rennreifen, in der Farbe der Reifenmischung).
// Felge und Schrift liegen auf EINER Scheibe je Seite; beide Seiten eines Rades sind ein Teil
// -> 4 Zeichen-Aufträge pro Auto (nur in der Nähe sichtbar, wie die Startnummer).
const wheelTex = new Map();
function wheelTexture(compoundHex) {
  if (wheelTex.has(compoundHex)) return wheelTex.get(compoundHex);
  const S = 1024, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.translate(S / 2, S / 2);
  const R = S / 2, rim = R * (0.238 / 0.272);   // Felgenrand (in Pixeln)
  // Felge: dunkles Metall mit Speichen, heller Rand, Radmutter
  const base = g.createRadialGradient(0, 0, 0, 0, 0, rim);
  base.addColorStop(0, '#3a3d44'); base.addColorStop(0.7, '#1d1f24'); base.addColorStop(1, '#2b2e35');
  g.fillStyle = base; g.beginPath(); g.arc(0, 0, rim, 0, 7); g.fill();
  // tiefe Zwischenräume zwischen den Speichen (fast schwarz)
  g.fillStyle = '#07080a';
  const N = 10;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    g.beginPath();
    g.moveTo(Math.cos(a - 0.11) * rim * 0.34, Math.sin(a - 0.11) * rim * 0.34);
    g.lineTo(Math.cos(a - 0.2) * rim * 0.86, Math.sin(a - 0.2) * rim * 0.86);
    g.arc(0, 0, rim * 0.86, a - 0.2, a + 0.2);
    g.lineTo(Math.cos(a + 0.11) * rim * 0.34, Math.sin(a + 0.11) * rim * 0.34);
    g.closePath(); g.fill();
  }
  // Glanzlinie auf den Speichen
  g.strokeStyle = 'rgba(200,205,215,0.25)'; g.lineWidth = 3;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2;
    g.beginPath(); g.moveTo(Math.cos(a) * rim * 0.36, Math.sin(a) * rim * 0.36); g.lineTo(Math.cos(a) * rim * 0.85, Math.sin(a) * rim * 0.85); g.stroke();
  }
  // Felgenhorn (polierter Rand)
  g.lineWidth = rim * 0.07; g.strokeStyle = '#9aa0aa'; g.beginPath(); g.arc(0, 0, rim * 0.93, 0, 7); g.stroke();
  g.lineWidth = rim * 0.02; g.strokeStyle = '#d9dde3'; g.beginPath(); g.arc(0, 0, rim * 0.965, 0, 7); g.stroke();
  // Nabe + Zentralmutter
  g.fillStyle = '#121317'; g.beginPath(); g.arc(0, 0, rim * 0.33, 0, 7); g.fill();
  g.fillStyle = '#b8bcc4'; g.beginPath(); g.arc(0, 0, rim * 0.14, 0, 7); g.fill();
  g.fillStyle = '#e03030'; g.beginPath(); g.arc(0, 0, rim * 0.06, 0, 7); g.fill();
  // Reifenschrift im Ring zwischen r 0.248 und 0.272
  g.fillStyle = compoundHex;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const TR = R * (0.26 / 0.272), put = (txt, start, size) => {
    g.font = `900 ${size}px "Arial Black", Arial, sans-serif`;
    let a = start;
    for (const ch of txt) {
      const w = g.measureText(ch).width / TR;
      g.save(); g.rotate(a + w / 2); g.translate(0, -TR); g.fillText(ch, 0, 0); g.restore();
      a += w * 1.06;
    }
  };
  for (let k = 0; k < 2; k++) {
    put('APEX RUSH', k * Math.PI, 30);
    put('RACING SLICK', k * Math.PI + 1.15, 20);
  }
  // farbiger Streifen an der Flanke (wie bei echten Rennreifen)
  g.strokeStyle = compoundHex; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, R * (0.2495 / 0.272), 0, 7); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  wheelTex.set(compoundHex, t);
  return t;
}
export function tyreText(car) {
  let compound = null;
  car.body.traverse((o) => { if (o.isMesh && !compound) for (const m of [].concat(o.material)) if (m?.name === 'Compound') compound = m.color; });
  const hex = '#' + (compound ? compound.getHexString() : 'ffd400');
  const mat = new THREE.MeshStandardMaterial({ map: wheelTexture(hex), transparent: true, alphaTest: 0.3, roughness: 0.45, metalness: 0.5 });
  // Drehunschärfe: die Textur wird über den Winkel verschmiert, den das Rad in einer halben Bildzeit dreht
  const blur = { value: 0 };
  car.wheelBlur = blur;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBlur = blur;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBlur;')
      .replace('#include <map_fragment>', `
        vec4 sampledDiffuseColor;
        if (uBlur < 0.02) sampledDiffuseColor = texture2D(map, vMapUv);
        else {
          vec2 c = vMapUv - 0.5; sampledDiffuseColor = vec4(0.0);
          for (int i = 0; i < 12; i++) {
            float a = uBlur * (float(i) / 11.0 - 0.5), cs = cos(a), sn = sin(a);
            sampledDiffuseColor += texture2D(map, 0.5 + vec2(cs * c.x - sn * c.y, sn * c.x + cs * c.y));
          }
          sampledDiffuseColor /= 12.0;
        }
        diffuseColor *= sampledDiffuseColor;`);
  };
  mat.customProgramCacheKey = () => 'wheelBlur';
  for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) {
    const w = car.parts?.[n];
    if (!w) continue;
    let half = 0;
    w.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); half = Math.max(half, o.geometry.boundingBox.max.x); } });
    if (!half) continue;
    const sides = [1, -1].map((side) => {
      const d = new THREE.CircleGeometry(0.272, 48);
      d.rotateY(side * Math.PI / 2);
      d.translate(side * (half + 0.002), 0, 0);
      return d;
    });
    const disc = new THREE.Mesh(mergeGeometries(sides), mat);
    disc.name = 'TyreText';
    disc.visible = car.lodLevel === 0;
    car.decals?.push(disc);   // ab ~30 m ausblenden wie die Aufkleber
    w.add(disc);
  }
}

