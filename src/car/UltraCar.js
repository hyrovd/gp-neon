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
      else { p.roughness = 0.42; p.metalness = 0.25; p.color.setRGB(0.028, 0.029, 0.034); }
      p.envMapIntensity = paint ? 1.15 : 0.6;
      if (carbon) carbonWeave(p);
      done.set(m, p);
      return p;
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
}

// Ultra: Carbon bekommt das echte Köper-Geflecht (2x2-Twill). Die Teile haben keine UV ->
// Muster aus der Position im Auto, Ebene nach der stärksten Normalen-Richtung gewählt.
// In der Ferne blendet das Muster aus (sonst flimmert es).
function carbonWeave(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCP; varying vec3 vCN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCP = position; vCN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCP; varying vec3 vCN;\nfloat cWeave;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 an = abs(vCN);
        vec2 uv = an.x > an.y && an.x > an.z ? vCP.zy : (an.y > an.z ? vCP.xz : vCP.xy);
        vec2 q = uv * 55.0;
        vec2 cell = floor(q), f = fract(q);
        bool warp = mod(cell.x + cell.y, 4.0) < 2.0;
        float along = warp ? f.y : f.x, across = warp ? f.x : f.y;
        float tow = 0.75 + 0.25 * sin(across * 3.14159);          // gewölbtes Faserbündel
        float fade = clamp(1.6 - length(fwidth(q)) * 1.4, 0.0, 1.0);
        cWeave = mix(0.5, (warp ? 1.0 : 0.55) * tow, fade);
        diffuseColor.rgb *= mix(1.0, 0.45 + 1.3 * cWeave, fade); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (1.5 - cWeave * 1.0), 0.05, 1.0);');
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (key ? key() : '') + 'carbonW';
}

// Ultra: Helm mit Design + Visier mit schillernder Beschichtung (Regenbogen-Schimmer wie bei echten Visieren).
// Die Auto-Teile sind pro Material zusammengefasst (ohne UV) -> das Helm-Muster wird im Shader aus der
// Richtung vom Helm-Mittelpunkt berechnet: heller Kuppel-Streifen, Welle an der Seite, dunkler Kinnbereich.
export function ultraHelmet(root) {
  const done = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const m = o.material, n = m.name || '';
    if (/Helmet/.test(n) && !m.userData.helmet) {
      o.geometry.computeBoundingSphere();
      const c = o.geometry.boundingSphere.center.clone();
      const key = n + c.toArray().map((x) => x.toFixed(2)).join();
      if (!done.has(key)) {
        const h = m.clone();
        h.userData.helmet = true;
        const base = m.color.clone(), hsl = {};
        base.getHSL(hsl);
        const light = hsl.l > 0.55 ? new THREE.Color('#15171d') : new THREE.Color('#f2f2ee');
        const dark = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.1), hsl.l * 0.3);
        h.color.set('#ffffff');
        h.onBeforeCompile = (sh) => {
          sh.uniforms.uHC = { value: c }; sh.uniforms.uBase = { value: base }; sh.uniforms.uLight = { value: light }; sh.uniforms.uDark = { value: dark };
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHP;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHP = position;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHP; uniform vec3 uHC, uBase, uLight, uDark;')
            .replace('#include <color_fragment>', `#include <color_fragment>
            { vec3 d = normalize(vHP - uHC);
              float az = atan(d.x, d.z);
              vec3 col = uBase;
              float wave = 0.12 + 0.08 * sin(az * 2.0);
              col = mix(col, uLight, smoothstep(0.035, 0.02, abs(d.y - wave)));
              col = mix(col, uDark, smoothstep(0.012, 0.004, abs(d.y - wave + 0.05)));
              col = mix(col, uLight, smoothstep(0.83, 0.85, d.y));
              col = mix(col, uDark, smoothstep(0.80, 0.81, d.y) * (1.0 - smoothstep(0.82, 0.83, d.y)));
              col = mix(col, uDark * 0.6, smoothstep(-0.25, -0.45, d.y));
              diffuseColor.rgb *= col; }`);
        };
        h.customProgramCacheKey = () => 'helmet';
        done.set(key, h);
      }
      o.material = done.get(key);
    } else if (/Visor/.test(n) && !m.userData.visor) {
      if (!done.has('visor')) {
        const v = new THREE.MeshPhysicalMaterial({ name: n, color: '#0a0a0c', roughness: 0.04, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.02,
          iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [250, 650], envMapIntensity: 1.6 });
        v.userData.visor = true;
        done.set('visor', v);
      }
      o.material = done.get('visor');
    }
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
  const mat = new THREE.MeshStandardMaterial({ map: wheelTexture(hex), transparent: true, alphaTest: 0.03, depthWrite: false, roughness: 0.45, metalness: 0.5 });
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
        // im Stand sieht man die echte 3D-Felge, erst bei Tempo die verwischte Scheibe davor
        sampledDiffuseColor.a *= mix(smoothstep(0.0, 0.5, uBlur), 1.0, step(0.445, length(vMapUv - 0.5)));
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

