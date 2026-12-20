import * as THREE from 'three';

// Effekte und Extras im Rennen:
// - Reifenspuren auf dem Asphalt (beim Bremsen, Durchdrehen und Rutschen)
// - Reifenqualm (grauer Rauch)
// - Windschatten: hinter einem anderen Auto weniger Luftwiderstand
// Alles in Pools mit fester Größe, damit es auch in langen Rennen nicht langsamer wird.

const MAX_MARKS = 2400;   // Segmente (je 2 Dreiecke)
const MAX_SMOKE = 420;

export class SkidMarks {
  constructor(scene) {
    this.pos = new Float32Array(MAX_MARKS * 4 * 3);
    this.alpha = new Float32Array(MAX_MARKS * 4);
    const idx = new Uint32Array(MAX_MARKS * 6);
    for (let i = 0; i < MAX_MARKS; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6,
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.02,0.02,0.025, vA); }',
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.next = 0;
    this.last = new Map();   // pro Rad: letzte Position
  }

  // key = eindeutig pro Rad, p = Position am Boden, side = Querrichtung, strength 0..1
  add(key, p, side, strength) {
    const prev = this.last.get(key);
    this.last.set(key, p.clone());
    if (!prev || strength < 0.05) { if (strength < 0.05) this.last.delete(key); return; }
    if (prev.distanceToSquared(p) < 0.25 || prev.distanceToSquared(p) > 16) return;
    const w = 0.17, i = this.next;
    this.next = (this.next + 1) % MAX_MARKS;
    const y0 = 0.075 + (prev.y || 0), y1 = 0.075 + (p.y || 0);   // Höhe der Fahrbahn (Rampen/Brücken)
    const quad = [prev.x - side.x * w, y0, prev.z - side.z * w, prev.x + side.x * w, y0, prev.z + side.z * w,
      p.x - side.x * w, y1, p.z - side.z * w, p.x + side.x * w, y1, p.z + side.z * w];
    this.pos.set(quad, i * 12);
    const a = Math.min(0.75, 0.25 + strength * 0.6);
    this.alpha.set([a, a, a, a], i * 4);
    const ga = this.mesh.geometry.attributes;
    ga.position.needsUpdate = true;
    ga.alpha.needsUpdate = true;
  }

  dispose(scene) {
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
  }
}

// Rauch-Textur: mehrere weiche Kugeln übereinander -> wolkiger Puff statt glatter Scheibe
let puffTex = null;
function puffTexture() {
  if (puffTex) return puffTex;
  // Rauch statt Watte: Rauschen in mehreren Stufen (fasrige Schwaden) * weicher Rand.
  // R = Rauschen (zum Ausfransen beim Verblassen), A = Deckkraft
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S);
  const grid = (n) => { const a = new Float32Array((n + 1) * (n + 1)); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; };
  const octs = [[4, 0.5, grid(4)], [8, 0.27, grid(8)], [16, 0.15, grid(16)], [32, 0.08, grid(32)]];
  const val = (gr, n, x, y) => {
    const fx = x * n, fy = y * n, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), w = n + 1;
    const a = gr[iy * w + ix], b = gr[iy * w + ix + 1], cc = gr[(iy + 1) * w + ix], d = gr[(iy + 1) * w + ix + 1];
    return a + (b - a) * sx + (cc - a) * sy + (a - b - cc + d) * sx * sy;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S;
    let nz = 0;
    for (const [n, amp, gr] of octs) nz += val(gr, n, u, v) * amp;
    nz = Math.min(1, Math.max(0, (nz - 0.25) * 1.7));
    const d = Math.hypot(u - 0.5, v - 0.5) * 2;
    const fall = Math.max(0, 1 - d * d) ** 1.3;
    const i = (y * S + x) * 4;
    img.data[i] = Math.round(nz * 255); img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.round(Math.min(1, fall * (0.35 + nz * 0.9)) * 255);
  }
  g.putImageData(img, 0, 0);
  puffTex = new THREE.CanvasTexture(c);
  return puffTex;
}

// Reifenqualm: echte, zur Kamera gedrehte Rauchwolken (Instanzen), drehen sich langsam,
// laufen zum Boden hin weich aus (keine harte Kante, wo der Rauch den Asphalt schneidet)
export class Smoke {
  constructor(scene) {
    this.pos = new Float32Array(MAX_SMOKE * 3);
    this.vel = new Float32Array(MAX_SMOKE * 3);
    this.life = new Float32Array(MAX_SMOKE);
    this.size = new Float32Array(MAX_SMOKE);
    this.op = new Float32Array(MAX_SMOKE);
    this.rot = new Float32Array(MAX_SMOKE);
    this.ground = new Float32Array(MAX_SMOKE);
    this.grow = new Float32Array(MAX_SMOKE).fill(3.2);
    this.fade = new Float32Array(MAX_SMOKE).fill(0.28);
    this.col = new Float32Array(MAX_SMOKE * 3).fill(0.82);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const inst = (arr, n) => new THREE.InstancedBufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', inst(this.pos, 3));
    g.setAttribute('iSize', inst(this.size, 1));
    g.setAttribute('iOp', inst(this.op, 1));
    g.setAttribute('iCol', inst(this.col, 3));
    g.setAttribute('iRot', inst(this.rot, 1));
    g.setAttribute('iGround', inst(this.ground, 1));
    g.instanceCount = MAX_SMOKE;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: puffTexture() } },
      transparent: true, depthWrite: false, fog: false,
      vertexShader: `attribute vec3 iPos, iCol; attribute float iSize, iOp, iRot, iGround;
        varying vec2 vUv; varying float vOp, vH, vTop; varying vec3 vCol;
        void main(){
          vUv = uv; vCol = iCol;
          float c = cos(iRot), s = sin(iRot);
          vec2 off = vec2(c * position.x - s * position.y, s * position.x + c * position.y) * iSize;
          vec4 mv = viewMatrix * vec4(iPos, 1.0);
          mv.xy += off;
          vOp = iOp * smoothstep(0.8, 2.5 + iSize * 0.3, -mv.z);   // direkt vor der Linse ausblenden (sonst weißer Fleck)
          // Weltposition dieser Ecke (für das weiche Auslaufen am Boden)
          vec3 w = iPos + transpose(mat3(viewMatrix)) * vec3(off, 0.0);
          vH = w.y - iGround;
          vTop = position.y + 0.5;
          gl_Position = projectionMatrix * mv;
          // erloschene Wolke: gar nicht zeichnen (sonst kostet jede unsichtbare Riesen-Wolke Rechenzeit)
          if (iOp < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vOp, vH, vTop; varying vec3 vCol;
        void main(){
          vec4 t = texture2D(map, vUv);
          // beim Verblassen fransen die Schwaden aus (dünne Stellen verschwinden zuerst)
          float fray = smoothstep(0.55 - vOp * 0.9, 0.85, t.r + 0.25);
          float a = t.a * fray * vOp * smoothstep(0.0, 0.9, vH);
          if (a < 0.003) discard;
          gl_FragColor = vec4(vCol * (0.82 + 0.25 * vTop), a);
        }`,
    });
    this.points = new THREE.Mesh(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
    this.next = 0;
  }

  emit(p, vel, amount = 1, color = null) {
    const i = this.next;
    if (color) this.col.set([color.r, color.g, color.b], i * 3); else this.col.set([0.86, 0.86, 0.87], i * 3);
    this.next = (this.next + 1) % MAX_SMOKE;
    const gy = p.y || 0;
    this.pos.set([p.x + (Math.random() - 0.5) * 0.4, gy + 0.35, p.z + (Math.random() - 0.5) * 0.4], i * 3);
    this.vel.set([vel.x * 0.25 + (Math.random() - 0.5), 0.6 + Math.random() * 0.8, vel.z * 0.25 + (Math.random() - 0.5)], i * 3);
    this.ground[i] = gy + 0.05;
    this.rot[i] = Math.random() * Math.PI * 2;
    this.life[i] = 1.6 + Math.random() * 0.8;
    this.size[i] = 1.1;
    this.op[i] = 0.55 * amount;
    this.grow[i] = 3.2;
    this.fade[i] = 0.28;
  }

  // Regen-Gischt: feiner Wassernebel, der vom Reifen hochgewirbelt wird, mit dem Auto mitzieht
  // (Sog) und schnell breit wird – hinter schnellen Autos eine lange, hohe Nebelfahne
  emit_spray(p, vel, amount = 1, high = false) {
    const i = this.next;
    this.next = (this.next + 1) % MAX_SMOKE;
    const gy = p.y || 0;
    this.col.set([0.76, 0.78, 0.81], i * 3);
    this.pos.set([p.x + (Math.random() - 0.5) * 0.3, gy + (high ? 0.55 : 0.3), p.z + (Math.random() - 0.5) * 0.3], i * 3);
    const up = high ? 1.6 + Math.random() * 1.2 : 0.8 + Math.random() * 1.0;
    this.vel.set([vel.x * 0.55 + (Math.random() - 0.5) * 1.6, up, vel.z * 0.55 + (Math.random() - 0.5) * 1.6], i * 3);
    this.ground[i] = gy - 0.4;
    this.rot[i] = Math.random() * Math.PI * 2;
    this.life[i] = 0.7 + Math.random() * 0.6;
    this.size[i] = high ? 1.2 : 0.8;
    this.op[i] = (high ? 0.34 : 0.5) * Math.min(1, amount + 0.25);
    this.grow[i] = high ? 5.5 : 4.2;
    this.fade[i] = 0.25;
  }

  update(dt) {
    let hi = -1;
    for (let i = 0; i < MAX_SMOKE; i++) {
      if (this.life[i] <= 0) { this.op[i] = 0; continue; }
      hi = i;
      this.life[i] -= dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.vel[i * 3] *= 0.96;
      this.vel[i * 3 + 2] *= 0.96;
      this.rot[i] += dt * 0.4 * (i % 2 ? 1 : -1);
      this.size[i] += dt * this.grow[i];
      this.op[i] = Math.max(0, this.op[i] - dt * this.fade[i]);
    }
    // nur bis zur letzten lebenden Wolke zeichnen
    this.points.geometry.instanceCount = hi + 1;
    this.points.visible = hi >= 0;
    const a = this.points.geometry.attributes;
    a.iPos.needsUpdate = a.iSize.needsUpdate = a.iOp.needsUpdate = a.iCol.needsUpdate = a.iRot.needsUpdate = a.iGround.needsUpdate = true;
  }

  dispose(scene) {
    scene.remove(this.points);
    this.points.geometry.dispose();
  }
}

// Windschatten: Wie stark fährt ein Auto im Sog eines anderen? (0..1)
// Nah dahinter (bis ~45 m), fast in einer Linie, und schnell genug.
const tmp = new THREE.Vector3();
export function computeSlipstream(cars) {
  for (const car of cars) {
    const ph = car.physics;
    let best = 0;
    if (ph.speed > 30) {
      for (const other of cars) {
        if (other === car) continue;
        tmp.subVectors(other.physics.position, ph.position);
        const ahead = tmp.dot(ph.forward);
        if (ahead < 3 || ahead > 45) continue;
        const lateral = Math.abs(tmp.x * ph.forward.z - tmp.z * ph.forward.x);
        if (lateral > 2.6) continue;
        if (other.physics.forward.dot(ph.forward) < 0.9) continue;
        const v = (1 - (ahead - 3) / 42) * (1 - lateral / 2.6);
        best = Math.max(best, v);
      }
    }
    // weich ein- und ausblenden
    car.slipstream = (car.slipstream || 0) + (best - (car.slipstream || 0)) * 0.08;
  }
}

// Räder hinten (für Spuren und Rauch)
const side = new THREE.Vector3();
export function rearWheels(ph) {
  side.set(ph.forward.z, 0, -ph.forward.x);
  const back = ph.position.clone().addScaledVector(ph.forward, -1.75);
  return [back.clone().addScaledVector(side, 0.78), back.clone().addScaledVector(side, -0.78), side.clone()];
}
export function frontWheels(ph) {
  side.set(ph.forward.z, 0, -ph.forward.x);
  const f = ph.position.clone().addScaledVector(ph.forward, 1.85);
  return [f.clone().addScaledVector(side, 0.8), f.clone().addScaledVector(side, -0.8), side.clone()];
}


// Farbe für Shop-Effekte: feste Farbe oder bewegt (Regenbogen, Feuer, Blitz)
const _fx = new THREE.Color();
export function fxColor(spec, t, out = _fx) {
  if (spec === 'rainbow') return out.setHSL((t * 0.35) % 1, 1, 0.55);
  if (spec === 'fire') return out.setHSL(0.02 + 0.09 * (0.5 + 0.5 * Math.sin(t * 9)), 1, 0.5 + 0.08 * Math.sin(t * 23));
  if (spec === 'ice') return out.setHSL(0.53 + 0.04 * Math.sin(t * 3), 0.9, 0.72 + 0.12 * Math.sin(t * 11));
  if (spec === 'toxic') return out.setHSL(0.28 + 0.06 * Math.sin(t * 2.5), 1, 0.5 + 0.1 * Math.sin(t * 7));
  if (spec === 'aurora') return out.setHSL(0.38 + 0.22 * (0.5 + 0.5 * Math.sin(t * 1.3)), 1, 0.55);
  if (spec === 'galaxy') { const k = 0.5 + 0.5 * Math.sin(t * 1.7); return Math.sin(t * 37) > 0.93 ? out.set('#ffffff') : out.setHSL(0.72 + 0.16 * k, 1, 0.42 + 0.12 * k); }
  if (spec === 'plasma') return out.setHSL((0.55 + 0.35 * (0.5 + 0.5 * Math.sin(t * 4))) % 1, 1, 0.55 + 0.15 * Math.sin(t * 19));
  if (spec === 'storm') return Math.sin(t * 31) > 0.6 ? out.set('#ffffff') : out.set('#4d8bff');
  return out.set(spec);
}

// Lichtspur hinter dem Auto (wie Tron): leuchtendes Band, das hinter dem Heck verblasst
const TRAIL_N = 34;
export class LightTrail {
  constructor(scene, spec, offset = 0) {
    this.spec = spec;
    this.offset = offset;     // seitlich versetzt (z. B. linkes/rechtes Flügel-Ende)
    this.pts = [];          // { l, r, t }
    const pos = new Float32Array(TRAIL_N * 2 * 3), col = new Float32Array(TRAIL_N * 2 * 4);
    const idx = [];
    for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
    this.acc = 0;
    this.time = 0;
  }

  update(dt, ph) {
    this.time += dt;
    this.acc += dt;
    const on = ph.speed > 22;
    if (this.acc > 0.03) {
      this.acc = 0;
      const fx = ph.forward.x, fz = ph.forward.z;
      const bx = ph.position.x - fx * 2.45 + fz * this.offset, bz = ph.position.z - fz * 2.45 - fx * this.offset;
      // flaches Band auf Höhe der Hinterräder; wird nach hinten schmaler (siehe unten)
      this.pts.unshift(on ? { c: [bx, 0.78, bz], s: [fz, -fx], t: this.time } : null);
      if (this.pts.length > TRAIL_N) this.pts.length = TRAIL_N;
    }
    const pos = this.mesh.geometry.attributes.position, col = this.mesh.geometry.attributes.color;
    for (let i = 0; i < TRAIL_N; i++) {
      let p = this.pts[i];
      const q = p;
      if (!p) for (let k = i - 1; k >= 0 && !p; k--) p = this.pts[k];   // Lücke -> am letzten Punkt zusammenfalten
      if (!p) { pos.setXYZ(i * 2, 0, -999, 0); pos.setXYZ(i * 2 + 1, 0, -999, 0); continue; }
      const w = 0.09 * (1 - i / TRAIL_N) + 0.015;
      pos.setXYZ(i * 2, p.c[0] - p.s[0] * w, p.c[1], p.c[2] - p.s[1] * w);
      pos.setXYZ(i * 2 + 1, p.c[0] + p.s[0] * w, p.c[1], p.c[2] + p.s[1] * w);
      const c = fxColor(this.spec, this.time - i * 0.11);
      const a = q ? Math.pow(1 - i / TRAIL_N, 1.3) : 0;
      col.setXYZW(i * 2, c.r, c.g, c.b, a);
      col.setXYZW(i * 2 + 1, c.r, c.g, c.b, a);
    }
    pos.needsUpdate = col.needsUpdate = true;
  }

  dispose(scene) {
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
