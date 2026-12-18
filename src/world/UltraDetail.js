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
  const s = hc.width, src = hc.getContext('2d').getImageData(0, 0, s, s).data;
  const out = document.createElement('canvas');
  out.width = out.height = s;
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(s, s);
  const h = (x, y) => src[(((y + s) % s) * s + ((x + s) % s)) * 4] / 255;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const n = new THREE.Vector3(-dx, -dy, 1).normalize();
      const i = (y * s + x) * 4;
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
      const key = `${Math.floor(v.x / 200)},${Math.floor(v.z / 200)}`;
      (cells.get(key) || cells.set(key, []).get(key)).push(x);
    }
    for (const arr of cells.values()) {
      const im = new THREE.InstancedMesh(geo, mat, arr.length);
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
