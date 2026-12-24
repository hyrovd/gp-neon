import * as THREE from 'three';
import { preloadFollowerCity } from '../world/FollowerCity.js?v=20261224142234';

// Follower City als Verfolgungsjagd-Karte.
// Einmal von oben "fotografiert" (Höhenkarte): daraus wissen wir, wo Häuser stehen (Kollision),
// wo Wasser ist und wie hoch der Boden liegt. Die Inseln liegen unterschiedlich hoch -> im Shader
// wird alles auf Straßenhöhe gezogen, damit Autos überall flach fahren können.

export const FC_SCALE = 3.4;
// Ausschnitt des Modells (Modell-Einheiten)
const MX0 = -160, MX1 = 92, MZ0 = -104, MZ1 = 138;
const RES = 1024;            // Höhenkarte
const GRES = 256;            // geglätteter Boden
const CX = (MX0 + MX1) / 2, CZ = (MZ0 + MZ1) / 2;
export const FC_OFFSET = { x: -CX * FC_SCALE, z: -CZ * FC_SCALE };
const EMPTY = -99;

let prep = null;

// Modell laden + Höhenkarte rendern (nur einmal pro Sitzung)
export function prepareFollowerChase(renderer) {
  if (!prep) prep = preloadFollowerCity().then((model) => ({ model, ...heightData(renderer, model) })).catch((e) => { prep = null; throw e; });
  return prep;
}

function heightData(renderer, model) {
  const rt = new THREE.WebGLRenderTarget(RES, RES, { type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: true });
  const scene = new THREE.Scene();
  scene.add(model);
  scene.overrideMaterial = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: 'varying float h; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); h = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying float h; void main(){ gl_FragColor = vec4(h, 0.0, 0.0, 1.0); }',
  });
  // Blick von oben: Bild-x = Modell-x, Bild-y = Modell-z
  const hw = (MX1 - MX0) / 2, hd = (MZ1 - MZ0) / 2;
  const cam = new THREE.OrthographicCamera(-hw, hw, hd, -hd, 1, 400);
  cam.position.set(CX, 200, CZ);
  cam.up.set(0, 0, 1);
  cam.lookAt(CX, 0, CZ);
  cam.updateMatrixWorld(true);
  const prevRT = renderer.getRenderTarget(), prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  const prevAuto = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(new THREE.Color(EMPTY, 0, 0), 1);
  renderer.clear();
  renderer.render(scene, cam);
  const px = new Float32Array(RES * RES * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, RES, RES, px);
  renderer.setRenderTarget(prevRT);
  renderer.setClearColor(prevClear, prevAlpha);
  renderer.shadowMap.autoUpdate = prevAuto;
  rt.dispose();
  scene.remove(model);
  // Pixel-Reihenfolge herausfinden: zwei Punkte projizieren
  const a = new THREE.Vector3(MX0 + 1, 0, MZ0 + 1).project(cam), b = new THREE.Vector3(MX1 - 1, 0, MZ1 - 1).project(cam);
  const flipX = a.x > b.x, flipZ = a.y > b.y;   // NDC y wächst nach oben = Zeile wächst
  const H = new Float32Array(RES * RES);
  for (let r = 0; r < RES; r++) for (let c = 0; c < RES; c++) {
    const v = px[(r * RES + c) * 4];
    const ix = flipX ? RES - 1 - c : c, iz = flipZ ? RES - 1 - r : r;
    H[iz * RES + ix] = v < EMPTY + 1 ? EMPTY : v;
  }
  return { H, G: groundField(H) };
}

// Bodenhöhe ohne Häuser: nur "flache" Pixel zählen, stark weichgezeichnet (normierte Unschärfe)
function groundField(H) {
  const f = RES / GRES;
  let sum = new Float32Array(GRES * GRES), cnt = new Float32Array(GRES * GRES);
  for (let z = 0; z < RES; z++) for (let x = 0; x < RES; x++) {
    const h = H[z * RES + x];
    if (h < -0.4 || h > 0.85) continue;          // Wasser / Häuser / Bäume nicht
    const k = Math.floor(z / f) * GRES + Math.floor(x / f);
    sum[k] += h; cnt[k]++;
  }
  // Wasser zählt leicht mit Höhe 0 (Brücken dazwischen liegen dann flach)
  for (let k = 0; k < sum.length; k++) if (cnt[k] === 0) { cnt[k] = 0.05; sum[k] = 0; }
  const blur = (src) => {
    const R = 8, out = new Float32Array(src.length), tmp = new Float32Array(src.length);
    for (let z = 0; z < GRES; z++) for (let x = 0; x < GRES; x++) {
      let s = 0; for (let d = -R; d <= R; d++) s += src[z * GRES + Math.min(GRES - 1, Math.max(0, x + d))]; tmp[z * GRES + x] = s;
    }
    for (let z = 0; z < GRES; z++) for (let x = 0; x < GRES; x++) {
      let s = 0; for (let d = -R; d <= R; d++) s += tmp[Math.min(GRES - 1, Math.max(0, z + d)) * GRES + x]; out[z * GRES + x] = s;
    }
    return out;
  };
  for (let pass = 0; pass < 2; pass++) { sum = blur(sum); cnt = blur(cnt); }
  const G = new Float32Array(GRES * GRES);
  for (let k = 0; k < G.length; k++) G[k] = Math.max(0, sum[k] / cnt[k]);
  return G;
}

// Welt (m) -> Modell
const toModel = (x, z) => [(x - FC_OFFSET.x) / FC_SCALE, (z - FC_OFFSET.z) / FC_SCALE];

// Abfragen auf den Daten
export function fcSampler({ H, G }) {
  const hAt = (mx, mz) => {
    const ix = Math.floor((mx - MX0) / (MX1 - MX0) * RES), iz = Math.floor((mz - MZ0) / (MZ1 - MZ0) * RES);
    if (ix < 0 || iz < 0 || ix >= RES || iz >= RES) return EMPTY;
    return H[iz * RES + ix];
  };
  const gAt = (mx, mz) => {
    const fx = (mx - MX0) / (MX1 - MX0) * GRES - 0.5, fz = (mz - MZ0) / (MZ1 - MZ0) * GRES - 0.5;
    const x0 = Math.max(0, Math.min(GRES - 2, Math.floor(fx))), z0 = Math.max(0, Math.min(GRES - 2, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - x0)), tz = Math.max(0, Math.min(1, fz - z0));
    const g = (a, b) => G[b * GRES + a];
    return (g(x0, z0) * (1 - tx) + g(x0 + 1, z0) * tx) * (1 - tz) + (g(x0, z0 + 1) * (1 - tx) + g(x0 + 1, z0 + 1) * tx) * tz;
  };
  // Welt-Abfrage: Höhe über dem (flach gezogenen) Boden in Metern; null = Wasser
  const f = (x, z) => {
    const [mx, mz] = toModel(x, z);
    const h = hAt(mx, mz);
    if (h === EMPTY || h < -0.4) return null;
    return (h - gAt(mx, mz)) * FC_SCALE;
  };
  f.groundModel = gAt;   // Bodenhöhe in Modell-Einheiten
  return f;
}

// Textur des Bodenfelds (für den Shader, der alles flach zieht)
export const G_MAX = 1.5;   // Modell-Einheiten (in 8 Bit gespeichert)
export function groundTexture(G) {
  const u = new Uint8Array(G.length);
  for (let k = 0; k < G.length; k++) u[k] = Math.round(Math.min(1, G[k] / G_MAX) * 255);
  const t = new THREE.DataTexture(u, GRES, GRES, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

export const FC_BOUNDS = { MX0, MX1, MZ0, MZ1 };
