import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Echte Menschen auf den Tribünen – nur für die Grafikstufe Ultra.
// Jede Figur: Schuhe, Beine, Hüfte, Oberkörper, Schultern, Arme mit Händen, Hals, Kopf mit Haaren
// (+ Kappe, lange Haare, Fahne oder Handy, je nach Person ein- oder ausgeblendet).
// Alles steckt in EINER Geometrie -> weiterhin nur ein Draw-Call pro Streckenbereich.
// Farben (Haut, Haare, Hose, Shirt …) und alle Bewegungen rechnet die Grafikkarte:
// Gewicht verlagern, Kopf dreht sich zum Auto, Arme hoch und winken, klatschen, Fahne schwenken, filmen.

// Material-Nummern (welche Farbe eine Ecke bekommt)
const SKIN = 0, SHIRT = 1, PANTS = 2, SHOE = 3, HAIR = 4, CAP = 5, FLAG = 6, FLAG2 = 7, PHONE = 8, LOWLEG = 9, LOWARM = 10, LONGHAIR = 11, POLE = 12;
// Körperteile (was sich wie bewegt)
const BODY = 0, ARM_L = 1, ARM_R = 2, HEAD = 3;

const SHOULDER_Y = 1.43, SHOULDER_X = 0.2, ELBOW_Y = 1.12;

// Röhre aus Ringen: [y, rx, rz, mat, cx, cz, ao]; rx = 0 -> Spitze (ein Punkt)
function tube(rings, n, part, opts = {}) {
  const { off = 0, x0 = 0 } = opts;
  const pos = [], pm = [], idx = [], starts = [];
  for (const [y, rx, rz, m, cx = 0, cz = 0, ao = 1] of rings) {
    starts.push(pos.length / 3);
    if (rx === 0) { pos.push(x0 + cx, y, cz); pm.push(typeof m === 'function' ? m(Math.PI / 2, y) : m, part, ao); continue; }
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2;
      pos.push(x0 + cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz);
      pm.push(typeof m === 'function' ? m(a, y) : m, part, ao);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    const pa = rings[r][1] === 0, pb = rings[r + 1][1] === 0;
    const A = (i) => starts[r] + (pa ? 0 : i % n), B = (i) => starts[r + 1] + (pb ? 0 : i % n);
    for (let i = 0; i < n; i++) {
      if (!pa) idx.push(A(i), B(i), A(i + 1));
      if (!pb) idx.push(A(i + 1), B(i), B(i + 1));
    }
  }
  return finish(pos, pm, idx);
}

// Viereck (p0..p3 gegen den Uhrzeigersinn von vorne gesehen), wahlweise beidseitig
function quads(rowsOfPoints, mats, part, both = false) {
  const pos = [], pm = [], idx = [];
  const rows = rowsOfPoints.length, cols = rowsOfPoints[0].length;
  rowsOfPoints.forEach((row, r) => row.forEach((p, c) => { pos.push(p[0], p[1], p[2]); pm.push(mats(r, c), part, 1); }));
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      idx.push(a, b, e, a, e, d);
    }
  }
  let g = finish(pos, pm, idx);
  if (both) {
    // Rückseite: gleiche Punkte, umgedrehte Reihenfolge (eigene Ecken, damit die Normalen stimmen)
    const back = finish(pos.slice(), pm.slice(), idx.slice().reverse());
    g = mergeGeometries([g, back]);
  }
  return g;
}

function finish(pos, pm, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aPM', new THREE.Float32BufferAttribute(pm, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Eine stehende Person, Füße bei y = 0, schaut nach +z (zur Strecke), ca. 1,8 m groß
export function ultraPersonGeometry() {
  const parts = [];
  // Beine mit Schuhen (vorne länger = Fußspitze)
  for (const sx of [-1, 1]) {
    parts.push(tube([
      [0.0, 0.05, 0.12, SHOE, 0, 0.05, 0.6],
      [0.09, 0.05, 0.1, SHOE, 0, 0.03, 0.7],
      [0.12, 0.045, 0.05, LOWLEG, 0, 0, 0.75],
      [0.5, 0.058, 0.062, LOWLEG, 0, 0.01, 0.85],
      [0.9, 0.085, 0.09, PANTS, 0, 0, 0.95],
    ], 4, BODY, { off: Math.PI / 4, x0: sx * 0.095 }));
  }
  // Hüfte (Hose) + Oberkörper (Shirt), Schultern breit, Brust etwas nach vorne
  parts.push(tube([
    [0.84, 0.16, 0.105, PANTS, 0, 0, 0.8],
    [1.0, 0.155, 0.1, PANTS],
    [1.0, 0.155, 0.1, SHIRT, 0, 0, 0.9],
    [1.12, 0.145, 0.098, SHIRT],
    [1.3, 0.172, 0.115, SHIRT, 0, 0.012],
    [1.43, 0.2, 0.1, SHIRT, 0, -0.005],
    [1.49, 0.07, 0.06, SHIRT, 0, -0.01, 0.85],
  ], 6, BODY));
  // Hals + Kopf (ganz Haut – Haare, Augen, Brauen und Mund malt der Pixel-Shader), kleine Nase
  parts.push(tube([
    [1.45, 0.05, 0.05, SKIN, 0, -0.01, 0.6],
    [1.565, 0.05, 0.052, SKIN, 0, -0.01, 0.7],
    [1.6, 0.068, 0.08, SKIN, 0, 0.012, 0.85],
    [1.67, 0.088, 0.1, SKIN, 0, 0.008],
    [1.745, 0.088, 0.1, SKIN, 0, -0.004],
    [1.8, 0.062, 0.072, SKIN, 0, -0.012],
    [1.828, 0, 0, SKIN, 0, -0.015],
  ], 6, HEAD, { off: Math.PI / 6 }));
  // Kappe (Schirm nach vorne) – nur bei Kappen-Trägern sichtbar
  parts.push(tube([
    [1.725, 0.1, 0.11, CAP, 0, -0.002, 0.85],
    [1.8, 0.078, 0.09, CAP, 0, -0.01],
    [1.845, 0, 0, CAP, 0, -0.012],
  ], 6, HEAD, { off: Math.PI / 6 }));
  parts.push(quads([
    [[-0.075, 1.738, 0.09], [0.075, 1.738, 0.09]],
    [[-0.07, 1.728, 0.18], [0.07, 1.728, 0.18]],
  ], () => CAP, HEAD, true));
  // lange Haare hinten (nur bei manchen)
  parts.push(quads([
    [[0.09, 1.76, -0.065], [0, 1.78, -0.11], [-0.09, 1.76, -0.065]],
    [[0.1, 1.6, -0.075], [0, 1.6, -0.12], [-0.1, 1.6, -0.075]],
    [[0.095, 1.42, -0.09], [0, 1.42, -0.12], [-0.095, 1.42, -0.09]],
  ], () => LONGHAIR, HEAD, true));
  // Arme: Ärmel (Shirt), Unterarm (Haut oder langer Ärmel), Hand
  for (const [sx, part] of [[1, ARM_L], [-1, ARM_R]]) {
    parts.push(tube([
      [1.47, 0.064, 0.064, SHIRT, 0, -0.005],
      [1.27, 0.06, 0.062, SHIRT],
      [1.25, 0.05, 0.052, LOWARM],
      [ELBOW_Y, 0.045, 0.047, LOWARM],
      [0.9, 0.034, 0.038, LOWARM],
      [0.87, 0.032, 0.048, SKIN, 0, 0.005],
      [0.79, 0, 0, SKIN, 0, 0.01, 0.85],
    ], 4, part, { off: Math.PI / 4, x0: sx * (SHOULDER_X + 0.005) }));
  }
  // Fahne in der rechten Hand: Stange hängt in Ruhe nach unten, Tuch zur Seite (zweifarbig, beidseitig)
  const px = -(SHOULDER_X + 0.005), fy0 = 0.35, fy1 = -0.45;
  parts.push(quads([
    [[px + 0.008, 0.84, 0], [px - 0.008, 0.84, 0]],
    [[px + 0.008, fy1 - 0.08, 0], [px - 0.008, fy1 - 0.08, 0]],
  ], () => POLE, ARM_R, true));
  const cols = [0, 0.22, 0.44, 0.66];
  parts.push(quads([
    cols.map((d) => [px - d, fy0, 0]),
    cols.map((d) => [px - d, (fy0 + fy1) / 2, 0]),
  ], () => FLAG, ARM_R, true));
  parts.push(quads([
    cols.map((d) => [px - d, (fy0 + fy1) / 2, 0]),
    cols.map((d) => [px - d, fy1, 0]),
  ], () => FLAG2, ARM_R, true));
  // Handy (in Ruhe waagerecht unter der Hand -> beim Filmen senkrecht vor dem Gesicht)
  parts.push(quads([
    [[px - 0.035, 0.785, 0.07], [px + 0.035, 0.785, 0.07]],
    [[px - 0.035, 0.785, -0.07], [px + 0.035, 0.785, -0.07]],
  ], () => PHONE, ARM_R, true));
  return mergeGeometries(parts);
}

// Material: Lambert (günstig), Farben + Bewegung im Shader
export function ultraCrowdMaterial(uniforms) {
  const mat = new THREE.MeshLambertMaterial();
  mat.userData.noAO = true;   // in der Verdeckungs-Berechnung weglassen (dort ohne Bewegung, kostet viel)
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aPM;
        attribute vec4 aSkin, aHair, aPants, aInfo;
        attribute vec3 aCap;
        uniform float uTime, uCheer;
        uniform vec3 uCar;
        varying vec3 vRest, vHairC;
        varying vec2 vHead;
        varying float vFlag;
        vec3 vivid(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0) * 0.85 + 0.04; }
        mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
        mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
        mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
        bool isM(float m, float k) { return abs(m - k) < 0.5; }`)
      .replace('#include <color_vertex>', `
        float cm = aPM.x;
        vec3 cc = aSkin.rgb;
        vFlag = isM(cm, 6.0) || isM(cm, 7.0) ? 1.0 : 0.0;
        if (isM(cm, 1.0)) cc = instanceColor.rgb;
        else if (isM(cm, 6.0)) cc = vivid(fract(aInfo.x * 2.31));
        else if (isM(cm, 7.0)) cc = fract(aInfo.x * 5.13) > 0.45 ? vec3(0.92) : vivid(fract(aInfo.x * 2.31 + 0.5));
        else if (isM(cm, 2.0)) cc = aPants.rgb;
        else if (isM(cm, 3.0)) cc = fract(aInfo.x * 3.7) > 0.7 ? vec3(0.75) : vec3(0.035);
        else if (isM(cm, 4.0) || isM(cm, 11.0)) cc = aHair.rgb;
        else if (isM(cm, 5.0)) cc = aCap;
        else if (isM(cm, 8.0)) cc = vec3(0.02);
        else if (isM(cm, 9.0)) cc = aPants.w > 0.5 ? aSkin.rgb : aPants.rgb;
        else if (isM(cm, 10.0)) cc = aSkin.w > 0.5 ? instanceColor.rgb : aSkin.rgb;
        else if (isM(cm, 12.0)) cc = vec3(0.5);
        vColor = cc * aPM.z;
        // Kopfhaut: Pixel-Shader malt Haare + Gesicht
        vRest = position;
        vHairC = aHair.rgb;
        vHead = vec2(isM(cm, 0.0) && aPM.y > 2.5 ? 1.0 : 0.0, aInfo.y);`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float ph = aInfo.x, kind = aInfo.y, act = aInfo.z, energy = aInfo.w;
        float part = aPM.y, pm = aPM.x;
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float dCar = distance(ip.xz, uCar.xz);
        // Aufregung: Auto in der Nähe + Jubel-Momente (Überholen, Ziel)
        float ex = clamp((1.0 - smoothstep(35.0, 130.0, dCar)) * (0.5 + uCheer) * energy * 1.5, 0.0, 1.0);
        // jeder hat seine eigene Schwelle -> Arme sind entweder unten oder richtig oben (nicht halb)
        float th = 0.15 + fract(ph * 1.37) * 0.5;
        float up = smoothstep(th, th + 0.12, ex);
        float t = uTime;
        // Kopf schaut zum Auto (sonst gemütlich umherschauen)
        vec3 ld = transpose(mat3(instanceMatrix)) * (uCar - ip);
        float follow = 1.0 - smoothstep(90.0, 260.0, dCar);
        float lookA = mix(sin(t * 0.23 + ph * 1.7) * 0.5 + sin(t * 0.61 + ph) * 0.15, clamp(atan(ld.x, ld.z), -1.25, 1.25), follow);
        mat3 mHead = rotY(lookA * 0.75) * rotX(-0.06 + sin(t * 0.4 + ph) * 0.05);
        mat3 mTwist = rotY(lookA * 0.25);
        float lean = sin(t * (0.45 + fract(ph) * 0.3) + ph) * 0.03;
        // Arme: raise = seitlich hoch, fwd = nach vorne (negativ), bend = Ellbogen
        float side = part < 1.5 ? 1.0 : -1.0;
        float raise = 0.09 + sin(t * 0.7 + ph) * 0.02, fwd = 0.04, bend = 0.18, inw = 0.0;
        float wave = sin(t * 9.0 + ph * 3.0);
        if (act < 0.5) {                       // normal: beide Arme hoch und jubeln
          raise = mix(raise, 2.55 + fract(ph * 2.71) * 0.4 + wave * 0.16 * side, up); fwd = mix(fwd, -0.12, up); bend = mix(bend, 0.4 + wave * 0.25, up);
        } else if (act < 1.5) {                // Arme verschränkt, klatscht wenn Autos kommen
          float clap = 0.5 + 0.5 * sin(t * 15.0 + ph);
          raise = mix(-0.1, -0.05, up); fwd = mix(-0.22, -0.95, up); bend = mix(1.65, 1.1, up);
          inw = mix(1.15, 0.55 + clap * 0.45, up);   // Unterarme nach innen: verschränkt bzw. Hände klatschen zusammen
        } else if (act < 2.5) {                // winkt mit rechts
          if (part > 1.5) { raise = mix(raise, 2.3 + wave * 0.35, up); fwd = mix(fwd, -0.4, up); bend = mix(bend, 0.5 + wave * 0.25, up); }
          else { raise = mix(raise, 0.45, up); bend = mix(bend, 1.9, up); fwd = mix(fwd, 0.25, up); }
        } else if (act < 3.5) {                // Fahne hoch und schwenken
          if (part > 1.5) { raise = 2.55 + sin(t * 4.0 + ph) * (0.12 + 0.4 * up); fwd = -0.2; bend = 0.3; }
        } else {                                // filmt mit dem Handy, wenn ein Auto kommt
          if (part > 1.5) { float f = max(follow, up); raise = mix(raise, 0.25, f); fwd = mix(fwd, -1.45, f); bend = mix(bend, 0.5, f); }
        }
        mat3 mShoulder = rotZ(raise * side) * rotX(fwd);
        mat3 mElbow = rotY(-inw * side) * rotX(-bend);
        float lowArm = position.y < ${(ELBOW_Y + 0.01).toFixed(3)} ? 1.0 : 0.0;
        float hop = max(0.0, sin(t * (7.0 + uCheer * 4.0) + ph)) * 0.06 * up * energy;
        if (part > 0.5 && part < 2.5) { if (lowArm > 0.5) objectNormal = mElbow * objectNormal; objectNormal = mShoulder * objectNormal; }
        if (part > 2.5) objectNormal = mHead * objectNormal;
        if (part > 0.5 || position.y > 1.0) objectNormal = mTwist * objectNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        // ausgeblendete Teile (Kappe, lange Haare, Fahne, Handy) auf einen Punkt zusammenfallen lassen
        bool hide = (isM(pm, 5.0) && !isM(kind, 2.0)) || (isM(pm, 11.0) && !isM(kind, 1.0))
          || ((isM(pm, 6.0) || isM(pm, 7.0) || isM(pm, 12.0)) && !isM(act, 3.0)) || (isM(pm, 8.0) && !isM(act, 4.0));
        if (hide) transformed = vec3(0.0, 1.2, 0.0);
        else {
          // Fahnentuch flattert (je weiter von der Stange, desto mehr)
          if (isM(pm, 6.0) || isM(pm, 7.0)) {
            float d = -${(SHOULDER_X + 0.005).toFixed(3)} - position.x;
            transformed.z += sin(t * (7.0 + up * 4.0) + ph - d * 7.0) * d * 0.35;
            transformed.y += sin(t * 5.0 + ph - d * 5.0) * d * 0.06;
          }
          if (part > 0.5 && part < 2.5) {
            vec3 sp = vec3(side * ${SHOULDER_X.toFixed(3)}, ${SHOULDER_Y.toFixed(3)}, 0.0);
            vec3 ep = vec3(side * ${(SHOULDER_X + 0.005).toFixed(3)}, ${ELBOW_Y.toFixed(3)}, 0.0);
            if (lowArm > 0.5) transformed = ep + mElbow * (transformed - ep);
            transformed = sp + mShoulder * (transformed - sp);
          }
          if (part > 2.5) { vec3 np = vec3(0.0, 1.53, -0.01); transformed = np + mHead * (transformed - np); }
          float tw = part > 0.5 ? 1.0 : smoothstep(0.9, 1.4, position.y);
          transformed = mix(transformed, mTwist * transformed, tw);
          // Gewicht verlagern: oben mehr als unten (Füße bleiben stehen)
          float lw = smoothstep(0.0, 1.0, position.y);
          transformed.x += sin(lean) * transformed.y * lw;
          transformed.y += hop;
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uLift;
        varying vec3 vRest, vHairC;
        varying vec2 vHead;
        varying float vFlag;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vHead.x > 0.5) {
          vec3 p = vRest - vec3(0.0, 1.69, 0.0);
          float fr = p.z / max(length(p.xz), 1e-3);           // 1 = vorne, -1 = hinten
          // Haaransatz: vorne hoch (Stirn), hinten tief; lange Haare noch tiefer
          float low = vHead.y > 0.5 && vHead.y < 1.5 ? -0.13 : -0.07;
          float h = mix(0.052, low, 1.0 - smoothstep(-0.55, 0.45, fr));
          float hair = smoothstep(h - 0.004, h + 0.004, p.y);
          // Gesicht (nur vorne): Augen, Brauen, Mund
          float face = smoothstep(0.45, 0.75, fr);
          float ax = abs(p.x);
          float eye = 1.0 - smoothstep(0.6, 1.0, length(vec2((ax - 0.031) / 0.016, (p.y - 0.008) / 0.009)));
          float brow = 1.0 - smoothstep(0.6, 1.0, length(vec2((ax - 0.032) / 0.022, (p.y - 0.03) / 0.006)));
          float mouth = 1.0 - smoothstep(0.6, 1.0, length(vec2(p.x / 0.024, (p.y + 0.052) / 0.0065)));
          diffuseColor.rgb *= 1.0 - face * (eye * 0.8 + mouth * 0.45);
          diffuseColor.rgb = mix(diffuseColor.rgb, vHairC, face * brow * 0.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, vHairC, hair);
        }`)
      // etwas mehr Umgebungslicht (Licht vom hellen Tribünenboden), sonst sind Leute unterm Dach zu dunkel
      .replace('#include <lights_fragment_end>', 'irradiance *= 1.4;\n#include <lights_fragment_end>')
      // Nachts: Flutlicht unter dem Tribünendach beleuchtet die Leute
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (uLift + vFlag * 0.3);');   // Fahnen: Licht scheint durch den Stoff
  };
  mat.customProgramCacheKey = () => 'ultraCrowd4';
  return mat;
}

// ------------------------------------------------------------ Aussehen der Leute

const SKINS = ['#f3d2b8', '#eec1a0', '#e0ac85', '#d29a6e', '#c68642', '#a8693e', '#8d5524', '#6b3e20', '#4a2a17', '#f6d9c4'];
const HAIRS = ['#151110', '#1f1610', '#2e1f14', '#3d2818', '#5a3b22', '#7a5532', '#a8814f', '#cfae78', '#7a3518', '#8d8a85', '#c9c5bd'];
const PANTS_C = ['#2c3a55', '#34486b', '#1f2a3e', '#46597a', '#1b1b1d', '#2a2a2d', '#55585e', '#8b7d5e', '#6d6550', '#3a3f35', '#c9c2b2'];
const CASUAL = ['#f2f2f0', '#f2f2f0', '#1d1d1f', '#1d1d1f', '#8a8d91', '#1f2a44', '#b3202a', '#8fb3d9', '#5b6142', '#cdbb98', '#e0712b', '#e8c547', '#2f7d4a', '#e58fae', '#6b1f2e', '#3f6fb5'];

const pick = (a) => a[(Math.random() * a.length) | 0];

// Baut alle Zuschauer (Ultra). Gibt { meshes, count } zurück.
export function buildUltraCrowd({ grandstands, G, colors, uniforms, chunk }) {
  const base = ultraPersonGeometry();
  const mat = ultraCrowdMaterial(uniforms);
  const perRow = Math.floor((G.length - 1) / 0.62);
  const tmp = new THREE.Color();
  const people = [];
  for (const gs of grandstands) {
    // Fan-Blöcke: Abschnitte der Tribüne in Teamfarbe
    const blocks = [];
    for (let b = 0; b < 6; b++) blocks.push(Math.random() < 0.6 ? pick(colors) : null);
    for (let r = 0; r < G.rows; r++) {
      for (let k = 0; k < perRow; k++) {
        if (Math.random() < 0.12) continue; // ein paar freie Plätze
        const local = new THREE.Vector3(-G.length / 2 + 0.7 + k * 0.62 + (Math.random() - 0.5) * 0.15, G.baseH + r * G.stepH, -(r + 0.55) * G.stepD + (Math.random() - 0.5) * 0.1);
        const yaw = gs.yaw + (Math.random() - 0.5) * 0.4;
        const team = blocks[Math.min(5, Math.floor((k / perRow) * 6))];
        people.push({ pos: local.applyAxisAngle(new THREE.Vector3(0, 1, 0), gs.yaw).add(gs.pos), yaw, team });
      }
    }
  }
  const meshes = [];
  const q = new THREE.Quaternion(), s = new THREE.Vector3(), m = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0);
  const lin = (hex, v = 0) => tmp.set(hex).offsetHSL(0, 0, v).toArray();
  for (const cell of chunk(people, (p) => p.pos)) {
    const g = base.clone();
    const n = cell.length;
    const skin = new Float32Array(n * 4), hair = new Float32Array(n * 4), pants = new Float32Array(n * 4), info = new Float32Array(n * 4), cap = new Float32Array(n * 3);
    const mesh = new THREE.InstancedMesh(g, mat, n);
    cell.forEach((p, i) => {
      const fan = p.team && Math.random() < 0.66;
      const r = Math.random();
      const act = r < 0.05 ? 3 : r < 0.1 ? 4 : r < 0.25 ? 1 : r < 0.45 ? 2 : 0;
      // Fahnen immer in Teamfarbe (Shirt-Farbe = Fahnenfarbe)
      const shirt = fan || (act === 3 && p.team) ? p.team : act === 3 ? pick(colors) : (Math.random() < 0.45 ? pick(CASUAL) : pick(colors));
      mesh.setColorAt(i, tmp.set(shirt).offsetHSL(0, 0, (Math.random() - 0.5) * 0.08));
      const sk = lin(pick(SKINS), (Math.random() - 0.5) * 0.04);
      skin.set([...sk, Math.random() < 0.25 ? 1 : 0], i * 4);          // w: lange Ärmel
      const kind = fan && Math.random() < 0.45 ? 2 : (() => { const r = Math.random(); return r < 0.22 ? 2 : r < 0.5 ? 1 : r < 0.6 ? 3 : 0; })();
      const hc = kind === 3 ? tmp.fromArray(sk).multiplyScalar(0.75).toArray() : lin(pick(HAIRS));
      hair.set([...hc, 0], i * 4);
      pants.set([...lin(pick(PANTS_C)), Math.random() < 0.3 ? 1 : 0], i * 4); // w: kurze Hose
      cap.set(fan || Math.random() < 0.4 ? tmp.set(shirt).toArray() : lin(pick([...colors, '#ffffff', '#1d1d1f'])), i * 3);
      if (act === 3 || (fan && Math.random() < 0.15)) cap.set([1, 1, 1], i * 3);  // weißer Fahnenstreifen / weiße Kappe
      info.set([Math.random() * 20, kind, act, 0.35 + Math.random() * 0.65], i * 4);
      const child = Math.random() < 0.04;
      const h = child ? 0.72 : 0.9 + Math.random() * 0.14, w = h * (0.88 + Math.random() * 0.26);
      mesh.setMatrixAt(i, m.compose(p.pos, q.setFromAxisAngle(Y, p.yaw), s.set(w, h, w * (0.95 + Math.random() * 0.15))));
    });
    g.setAttribute('aSkin', new THREE.InstancedBufferAttribute(skin, 4));
    g.setAttribute('aHair', new THREE.InstancedBufferAttribute(hair, 4));
    g.setAttribute('aPants', new THREE.InstancedBufferAttribute(pants, 4));
    g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4));
    g.setAttribute('aCap', new THREE.InstancedBufferAttribute(cap, 3));
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += 2;   // Arme, Fahnen, Hüpfen
    mesh.castShadow = false;
    // Nicht in Hilfs-Bildern mit Ersatz-Material (Umgebungsverdeckung, Tiefe): dort fehlt die Bewegung,
    // die Figuren stünden in Ruhehaltung mit allen Extras (Fahnen hängen nach unten) -> dunkle Flecken.
    mesh.onBeforeRender = (r, sc, cam, geo, mt) => { if (mt !== mat) { mesh.userData.n = mesh.count; mesh.count = 0; } };
    mesh.onAfterRender = (r, sc, cam, geo, mt) => { if (mt !== mat) mesh.count = mesh.userData.n; };
    meshes.push(mesh);
  }
  return { meshes, count: people.length };
}
