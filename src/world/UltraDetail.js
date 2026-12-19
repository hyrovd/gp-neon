import * as THREE from 'three';

// Zusätzliche Details nur für die Grafikstufe "Ultra" (starker PC):
// - Asphalt mit Oberflächenstruktur (Normal- und Rauheitskarte), nasse Straße spiegelt
// - 3D-Grasbüschel neben der Strecke, die sich im Wind bewegen
// - Blendenflecke (Lens Flare), wenn man in die Sonne schaut
// Alles hängt an einer Gruppe und wird beim Umschalten wieder entfernt.

function noiseCanvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  return c;
}

// Höhenrauschen -> Normalenkarte (Sobel)
function normalFromHeight(hc, strength = 2.2) {
  const W = hc.width, H = hc.height, src = hc.getContext('2d').getImageData(0, 0, W, H).data;
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(W, H);
  const h = (x, y) => src[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  const n = new THREE.Vector3();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      n.set(-dx, -dy, 1).normalize();
      const i = (y * W + x) * 4;
      img.data[i] = (n.x * 0.5 + 0.5) * 255;
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

let roadMaps = null;
function getRoadMaps() {
  if (roadMaps) return roadMaps;
  // Körniger Asphalt: viele kleine Steinchen + ein paar Flicken und Risse
  const height = noiseCanvas(512, (g, s) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60000; i++) {
      const v = 90 + Math.random() * 90;
      g.fillStyle = `rgb(${v},${v},${v})`;
      const r = Math.random() * 1.6 + 0.4;
      g.fillRect(Math.random() * s, Math.random() * s, r, r);
    }
    g.strokeStyle = 'rgba(40,40,40,0.8)';
    g.lineWidth = 1.2;
    for (let k = 0; k < 6; k++) {
      g.beginPath();
      let x = Math.random() * s, y = Math.random() * s;
      g.moveTo(x, y);
      for (let j = 0; j < 12; j++) { x += (Math.random() - 0.5) * 30; y += Math.random() * 20; g.lineTo(x, y); }
      g.stroke();
    }
  });
  const normal = new THREE.CanvasTexture(normalFromHeight(height));
  // Rauheit: Ideallinie glatter (abgefahrener Gummi), Rand rauer
  const rough = new THREE.CanvasTexture(noiseCanvas(256, (g, s) => {
    const grd = g.createLinearGradient(0, 0, s, 0);
    grd.addColorStop(0, '#f2f2f2');
    grd.addColorStop(0.5, '#b8b8b8');
    grd.addColorStop(1, '#f2f2f2');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i++) {
      const v = 170 + Math.random() * 85;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  }));
  for (const t of [normal, rough]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  roadMaps = { normal, rough };
  return roadMaps;
}

// Curb-Bilder (gleiche Aufteilung wie das einfache Curb-Bild: oben rot, unten weiß; quer symmetrisch)
let curbMaps = null;
function getCurbMaps() {
  if (curbMaps) return curbMaps;
  const W = 128, H = 1024, rnd = Math.random;
  const color = document.createElement('canvas');
  color.width = W; color.height = H;
  const g = color.getContext('2d');
  // Grundfarben mit leichter Fleckigkeit
  g.fillStyle = '#b80f22'; g.fillRect(0, 0, W, H / 2);
  g.fillStyle = '#e6e6e2'; g.fillRect(0, H / 2, W, H / 2);
  // feine Fleckigkeit (Farbe bleibt satt: nur etwas dunkler/heller, kein Grau)
  for (let i = 0; i < 350; i++) {
    const y = rnd() * H, red = y < H / 2;
    g.fillStyle = red ? `rgba(${60 + rnd() * 40},0,${8 + rnd() * 10},${0.08 + rnd() * 0.12})` : `rgba(${120 + rnd() * 40},${120 + rnd() * 40},${118 + rnd() * 40},${0.06 + rnd() * 0.12})`;
    g.fillRect(rnd() * W, y, 1 + rnd() * 2, 3 + rnd() * 8);
  }
  // abgeplatzter Lack (grauer Beton schaut durch), eher an den Rändern
  for (let i = 0; i < 45; i++) {
    const edge = rnd() < 0.85, x = edge ? (rnd() < 0.5 ? rnd() * W * 0.18 : W - rnd() * W * 0.18) : rnd() * W;
    g.fillStyle = `rgba(${105 + rnd() * 25},${103 + rnd() * 25},${100 + rnd() * 25},${0.45 + rnd() * 0.35})`;
    g.beginPath(); g.ellipse(x, rnd() * H, 1 + rnd() * 3, 2 + rnd() * 6, 0, 0, 7); g.fill();
  }
  // Gummistreifen der Reifen (in Fahrtrichtung)
  for (let i = 0; i < 14; i++) {
    const x = W * (0.25 + rnd() * 0.5), y0 = rnd() * H, len = 80 + rnd() * 400;
    const grd = g.createLinearGradient(0, y0, 0, y0 + len);
    grd.addColorStop(0, 'rgba(20,20,20,0)'); grd.addColorStop(0.5, `rgba(20,20,20,${0.1 + rnd() * 0.15})`); grd.addColorStop(1, 'rgba(20,20,20,0)');
    g.fillStyle = grd; g.fillRect(x, y0, 4 + rnd() * 10, len);
  }
  // Schmutz am Rand
  for (const side of [0, 1]) {
    const grd = g.createLinearGradient(side ? W : 0, 0, side ? W - 22 : 22, 0);
    grd.addColorStop(0, 'rgba(70,60,45,0.55)'); grd.addColorStop(1, 'rgba(70,60,45,0)');
    g.fillStyle = grd; g.fillRect(side ? W - 22 : 0, 0, 22, H);
  }
  // Höhenbild: Rillen quer (alle ~25 cm) + Wölbung zur Mitte + feine Körnung
  const hc = document.createElement('canvas');
  hc.width = W; hc.height = H;
  const h = hc.getContext('2d'), img = h.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, ridge = Math.pow(Math.abs(Math.sin((y / H) * Math.PI * 20)), 0.6);
    const dome = Math.sin(u * Math.PI);
    const v = 60 + dome * 90 + ridge * 40;
    const i = (y * W + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(255, v)); img.data[i + 3] = 255;
  }
  h.putImageData(img, 0, 0);
  const normal = new THREE.CanvasTexture(normalFromHeight(hc, 1.1));
  // Rauheit: Lack glatt, Gummi/Schmutz matt
  const rough = new THREE.CanvasTexture(noiseCanvas(64, (rg, s) => {
    rg.fillStyle = '#9a9a9a'; rg.fillRect(0, 0, s, s);
    for (let i = 0; i < 500; i++) { const v = 150 + rnd() * 100; rg.fillStyle = `rgb(${v},${v},${v})`; rg.fillRect(rnd() * s, rnd() * s, 2, 2); }
  }));
  const tex = new THREE.CanvasTexture(color);
  tex.colorSpace = THREE.SRGBColorSpace;
  for (const t of [tex, normal, rough]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; }
  curbMaps = { color: tex, normal, rough };
  return curbMaps;
}

function flareTexture(size, inner, outer) {
  const c = noiseCanvas(size, (g, s) => {
    const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, inner);
    grd.addColorStop(0.25, outer);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class UltraDetail {
  constructor({ scene, track, decor, env, scenery }) {
    this.group = new THREE.Group();
    this.group.name = 'UltraDetail';
    this.track = track;
    this.env = env;
    this.uni = { uTime: { value: 0 } };
    this.#road();
    this.#curbs();
    if (scenery !== 'desert' && scenery !== 'city' && scenery !== 'polar' && scenery !== 'harbor') this.#grass(decor, scenery);
    if (!env.isNight) this.#flare();
    scene.add(this.group);
    this.scene = scene;
    // gestochen scharfe Texturen auch aus flachem Winkel (Asphalt, Curbs, Werbetafeln)
    scene.traverse((o) => {
      for (const m of [].concat(o.material || [])) for (const k of ['map', 'normalMap', 'roughnessMap']) {
        const t = m[k];
        if (t && t.anisotropy < 16) { t.anisotropy = 16; t.needsUpdate = true; }
      }
    });
  }

  update(dt) {
    this.uni.uTime.value += dt;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.isMesh || o.isInstancedMesh) { o.geometry.dispose(); } });
    // Straße zurück auf normal
    const m = this.track.roadMat;
    if (m && this.oldRoad) { Object.assign(m, this.oldRoad); m.needsUpdate = true; }
    const c = this.track.curbMat;
    if (c && this.oldCurb) { Object.assign(c, this.oldCurb); c.needsUpdate = true; }
  }

  // Curbs wie echt: abgefahrener Lack, Gummistreifen, Schmutz an den Rändern, Rillen quer zur Fahrtrichtung
  // und eine leichte Wölbung (über eine Normalenkarte – keine zusätzlichen Ecken nötig)
  #curbs() {
    const m = this.track.curbMat;
    if (!m) return;
    const maps = getCurbMaps();
    this.oldCurb = { map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap, roughness: m.roughness };
    m.map = maps.color;
    m.normalMap = maps.normal;
    m.normalScale = new THREE.Vector2(1, 1);
    m.roughness = 0.62;
    m.needsUpdate = true;
  }

  #road() {
    const m = this.track.roadMat;
    if (!m) return;
    const { normal, rough } = getRoadMaps();
    this.oldRoad = { normalMap: m.normalMap, roughnessMap: m.roughnessMap };
    m.normalMap = normal;
    m.normalScale = new THREE.Vector2(0.55, 0.55);
    m.roughnessMap = rough;
    m.needsUpdate = true;
  }

  // Grasbüschel: 6 schmale Halme pro Büschel, im Wind wiegend (Shader), nur nahe der Strecke
  #grass(decor, scenery) {
    const blades = [];
    for (let k = 0; k < 6; k++) {
      const g = new THREE.PlaneGeometry(0.09, 0.55 + Math.random() * 0.35, 1, 3);
      g.translate(0, g.parameters.height / 2, 0);
      g.rotateY(Math.random() * Math.PI);
      g.translate((Math.random() - 0.5) * 0.35, 0, (Math.random() - 0.5) * 0.35);
      blades.push(g);
    }
    const geo = mergeSimple(blades);
    const mat = new THREE.MeshStandardMaterial({ color: scenery === 'mountain' ? '#4f7a36' : '#5a8f3a', roughness: 0.9, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.uni.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 wp0 = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sway = sin(uTime * 1.8 + wp0.x * 0.35 + wp0.z * 0.27) * 0.12 + sin(uTime * 3.1 + wp0.x) * 0.04;
          transformed.x += sway * position.y * position.y * 2.0;`);
      // Halme unten dunkler, oben heller
      sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvGrassH = position.y;');
      sh.vertexShader = 'varying float vGrassH;\n' + sh.vertexShader;
      sh.fragmentShader = 'varying float vGrassH;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.55 + vGrassH * 0.9;');
    };
    const tr = this.track, list = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let s = 0; s < tr.length; s += 0.7) {
      for (const sign of [1, -1]) {
        for (let n = 0; n < 2; n++) {
          const extra = 1.5 + Math.random() * 26;
          const p = decor.besideTrack(s + Math.random() * 1.1, sign, extra);
          if (!decor.isFree([p.pos], 1.2)) continue;
          const sc = 0.7 + Math.random() * 0.8;
          m.compose(p.pos, q.setFromAxisAngle(up, Math.random() * 6.28), new THREE.Vector3(sc, sc, sc));
          list.push(m.clone());
        }
      }
    }
    // in Stücken, damit nur sichtbares Gras gezeichnet wird
    const cells = new Map();
    const v = new THREE.Vector3();
    for (const x of list) {
      v.setFromMatrixPosition(x);
      const key = `${Math.floor(v.x / 90)},${Math.floor(v.z / 90)}`;
      (cells.get(key) || cells.set(key, []).get(key)).push(x);
    }
    this.grassCells = [];
    for (const arr of cells.values()) {
      const im = new THREE.InstancedMesh(geo, mat, arr.length);
      this.grassCells.push(im);
      arr.forEach((x, i) => im.setMatrixAt(i, x));
      im.computeBoundingSphere();
      im.receiveShadow = true;
      this.group.add(im);
    }
    this.grassCount = list.length;
  }

  // Eigene Blendenflecke: Sprites auf der Linie Sonne -> Bildmitte (funktioniert auch mit Nachbearbeitung)
  #flare() {
    const glow = flareTexture(256, 'rgba(255,250,235,1)', 'rgba(255,220,160,0.35)');
    const ring = flareTexture(128, 'rgba(255,255,255,0)', 'rgba(170,200,255,0.5)');
    const defs = [[glow, 0.55, 0, 0.9], [ring, 0.06, 0.45, 0.35], [ring, 0.1, 0.7, 0.3], [ring, 0.16, 1.05, 0.22], [ring, 0.07, 1.35, 0.3]];
    this.flares = defs.map(([map, size, dist, op]) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: op }));
      sp.userData = { size, dist, op };
      sp.renderOrder = 999;
      sp.frustumCulled = false;
      this.group.add(sp);
      return sp;
    });
  }

  // jedes Bild: Sonne auf den Bildschirm projizieren und Flecke entlang der Achse verteilen
  updateCamera(camera) {
    // Gras nur in der Nähe zeichnen (weiter weg sieht man die Halme eh nicht -> spart viele Dreiecke)
    if (this.grassCells) {
      const cp = camera.position;
      for (const im of this.grassCells) {
        const bs = im.boundingSphere, d = Math.hypot(bs.center.x - cp.x, bs.center.z - cp.z) - bs.radius;
        im.visible = d < 110;
      }
    }
    if (!this.flares) return;
    const sun = this.env.sunDir.clone().multiplyScalar(5000).add(camera.position).project(camera);
    const vis = sun.z < 1 && Math.abs(sun.x) < 1.3 && Math.abs(sun.y) < 1.3;
    const fade = vis ? THREE.MathUtils.clamp(1.3 - Math.hypot(sun.x, sun.y) * 0.75, 0, 1) : 0;
    const ndc = new THREE.Vector3();
    for (const sp of this.flares) {
      const { size, dist, op } = sp.userData;
      sp.visible = fade > 0.01;
      if (!sp.visible) continue;
      ndc.set(sun.x * (1 - dist * 2), sun.y * (1 - dist * 2), 0.5).unproject(camera);
      const dir = ndc.sub(camera.position).normalize();
      sp.position.copy(camera.position).addScaledVector(dir, 2);
      const h = 2 * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      sp.scale.setScalar(size * h);
      sp.material.opacity = op * fade;
    }
  }
}

// kleine Variante von mergeGeometries für gleichartige Geometrien (position/normal/uv + index)
function mergeSimple(geos) {
  const pos = [], nor = [], uv = [], idx = [];
  let off = 0;
  for (const g of geos) {
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    uv.push(...g.attributes.uv.array);
    for (const i of g.index.array) idx.push(i + off);
    off += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}
