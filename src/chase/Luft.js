import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Leben in der Luft über Apex City (nur Hoch und Ultra): Tauben, die auffliegen, Vogelschwärme, fallende Blätter, Dampf aus Gullys.
// Alles bewegt sich im Shader oder in kleinen Mengen, damit es fast nichts kostet.
const T = THREE, M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler();
const h1 = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const farbe = (g, c) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
// Flügelschlag: Eckpunkte weit außen (|x|) gehen auf und ab; aF = [Phase, 0 sitzt … 1 fliegt]
function vogelMaterial(uT) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: T.DoubleSide });
  m.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; attribute vec2 aF;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float w = max(abs(position.x) - 0.045, 0.0); float a = sin(uT * 17.0 + aF.x) * 0.95 + 0.15; transformed.x = sign(position.x) * (min(abs(position.x), 0.045) + w * mix(0.12, cos(a), aF.y)); transformed.y += w * sin(a) * aF.y; }'); };
  m.customProgramCacheKey = () => 'vogel'; return m;
}
const vogel = (rumpf, kopf, fluegel) => {
  const l = [farbe(new T.IcosahedronGeometry(0.09, 1).scale(0.75, 0.8, 1.6), rumpf), farbe(new T.IcosahedronGeometry(0.048, 1).translate(0, 0.085, 0.13), kopf), farbe(new T.ConeGeometry(0.014, 0.05, 5).rotateX(Math.PI / 2).translate(0, 0.08, 0.19), '#d9a64a'), farbe(new T.BoxGeometry(0.075, 0.012, 0.14).translate(0, 0.0, -0.19), fluegel)];
  for (const s of [-1, 1]) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([s * 0.045, 0.03, 0.08, s * 0.045, 0.03, -0.09, s * 0.22, 0.03, -0.05, s * 0.045, 0.03, 0.08, s * 0.22, 0.03, -0.05, s * 0.22, 0.03, 0.09, s * 0.22, 0.03, 0.09, s * 0.22, 0.03, -0.05, s * 0.4, 0.03, -0.03], 3)); g.computeVertexNormals(); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(18), 2)); l.push(farbe(g, fluegel)); }
  return mergeGeometries(l);
};

export class Luft {
  constructor(P0, ultra) {
    this.P = P0; this.uT = { value: 0 }; const C = P0.city, G = this.G = new T.Group(); G.name = 'Luft'; C.group.add(G); this.t = 0;
    // --- Tauben: Gruppen auf freien Plätzen am Gehweg und im Park
    const N = ultra ? 14 : 9, plaetze = []; for (let k = 0; k < 400 && plaetze.length < N; k++) { const x = -290 + h1(k) * 580, z = -190 + h1(k + 0.5) * 380; if (C.isFree(x, z, 2) && (C.onRoad ? !C.onRoad(x, z) : Math.min(Math.abs(((x + 300) % 100 + 100) % 100 - 50), 99) < 42 && Math.min(Math.abs(((z + 200) % 100 + 100) % 100 - 50), 99) < 42)) plaetze.push([x, z]); }
    this.gruppen = plaetze.map(([x, z], g) => ({ x, z, weg: 0, v: Array.from({ length: 9 }, (_, i) => { const a = h1(g * 31 + i) * 6.28, r = 0.4 + h1(g * 17 + i) * 2.4; return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: h1(g + i * 3) * 6.28, p: h1(g * 7 + i) * 6.28, w: h1(i * 5 + g) * 6.28, s: 5 + h1(i + g * 3) * 4 }; }) }));
    const n = this.gruppen.length * 9, geo = vogel('#8d949e', '#4c5866', '#a9b0b8'); this.aF = new T.InstancedBufferAttribute(new Float32Array(n * 2), 2); geo.setAttribute('aF', this.aF);
    this.tauben = new T.InstancedMesh(geo, vogelMaterial(this.uT), n); this.tauben.frustumCulled = false; this.tauben.castShadow = ultra; G.add(this.tauben); const C1 = new T.Color(); for (let i = 0; i < n; i++) this.tauben.setColorAt(i, C1.setScalar(0.7 + h1(i) * 0.6));
    // --- Schwärme hoch über der Stadt
    const m = ultra ? 60 : 30, g2 = vogel('#2b3038', '#2b3038', '#3a404a').scale(2.4, 2.4, 2.4), f2 = new Float32Array(m * 2); for (let i = 0; i < m; i++) { f2[i * 2] = i * 1.7; f2[i * 2 + 1] = 1; } g2.setAttribute('aF', new T.InstancedBufferAttribute(f2, 2)); const u2 = this.u2 = { value: 0 };
    this.schwarm = new T.InstancedMesh(g2, vogelMaterial(u2), m); this.schwarm.frustumCulled = false; G.add(this.schwarm);
    // --- Blätter: Kasten um die Kamera, alles im Shader
    const B = ultra ? 420 : 200, bl = new T.InstancedBufferGeometry(); bl.setAttribute('position', new T.Float32BufferAttribute([-0.05, 0, 0, 0, 0, 0.09, 0.05, 0, 0, -0.05, 0, 0, 0.05, 0, 0, 0, 0, -0.07], 3)); const o = new Float32Array(B * 4); for (let i = 0; i < o.length; i++) o[i] = h1(i * 1.31 + 7); bl.setAttribute('aO', new T.InstancedBufferAttribute(o, 4)); bl.instanceCount = B;
    this.uL = { value: 0 }; this.uH = { value: 1 }; this.uC = { value: new T.Vector3() }; const mb = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { uT: this.uT, uC: this.uC, uL: this.uL, uH: this.uH }, vertexShader: `uniform float uT, uL; uniform vec3 uC; attribute vec4 aO; varying vec3 vC; varying float vA;
      void main() { vec3 B = vec3(46.0, 14.0, 46.0); vec3 q = aO.xyz * B; q.y -= uT * (0.55 + aO.w * 0.5); q.x += uT * 0.7 + sin(uT * 1.3 + aO.w * 40.0) * 0.7; q.z += sin(uT * 1.1 + aO.x * 50.0) * 0.6; vec3 o = vec3(uC.x - 23.0, -0.05, uC.z - 23.0); q = mod(q - o, B) + o;
      float a = uT * (1.5 + aO.w * 3.0) + aO.x * 30.0, b = aO.y * 6.28; vec3 p = position * (0.7 + aO.z); p = vec3(p.x, p.z * sin(a), p.z * cos(a)); p = vec3(p.x * cos(b) - p.z * sin(b), p.y + p.x * sin(a * 0.7) * 0.6, p.x * sin(b) + p.z * cos(b));
      float d = distance(q.xz, uC.xz); vA = (1.0 - smoothstep(16.0, 22.5, d)) * smoothstep(0.7, 1.6, distance(q, uC)) * step(fract(aO.w * 7.3 + aO.x), uL * 0.45); p *= vA; vC = mix(vec3(0.42, 0.5, 0.12), aO.w > 0.6 ? vec3(0.78, 0.38, 0.08) : vec3(0.72, 0.62, 0.14), aO.z); gl_Position = projectionMatrix * viewMatrix * vec4(q + p, 1.0); }`,
      fragmentShader: 'uniform float uH; varying vec3 vC; varying float vA; void main() { if (vA < 0.02) discard; gl_FragColor = vec4(vC * uH, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    this.blatt = new T.Mesh(bl, mb); this.blatt.frustumCulled = false; G.add(this.blatt);
    // --- Dampf: weiche Scheiben, die aus Gullys aufsteigen (an Kreuzungen der Innenstadt)
    const orte = []; for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) if (h1(i * 13 + j * 7) < 0.45) orte.push([-300 + i * 100 + 3.6, -200 + j * 100 - 9]); const K = 14, dg = new T.InstancedBufferGeometry(); dg.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); const d = new Float32Array(orte.length * K * 4); orte.forEach(([x, z], a) => { for (let i = 0; i < K; i++) d.set([x, z, i / K, h1(a * 9 + i)], (a * K + i) * 4); }); dg.setAttribute('aO', new T.InstancedBufferAttribute(d, 4)); dg.instanceCount = orte.length * K;
    const md = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: this.uT }, vertexShader: `uniform float uT; attribute vec4 aO; varying vec2 vP; varying float vA; void main() { float t = fract(aO.z + uT * 0.16), r = 0.25 + t * 1.5; vec3 c = vec3(aO.x + t * t * 1.4 + sin(uT * 0.8 + aO.w * 9.0) * 0.25 * t, t * 4.2, aO.y + sin(uT * 0.6 + aO.w * 20.0) * 0.3 * t); vec4 v = viewMatrix * vec4(c, 1.0); vA = smoothstep(0.0, 0.12, t) * (1.0 - t) * (1.0 - t) * (1.0 - smoothstep(90.0, 130.0, -v.z)) * smoothstep(1.5, 5.0, -v.z); v.xy += position.xy * r; vP = position.xy; gl_Position = projectionMatrix * v; }`,
      fragmentShader: 'varying vec2 vP; varying float vA; void main() { float a = exp(-dot(vP, vP) * 3.2) - 0.04; if (a * vA < 0.004) discard; gl_FragColor = vec4(vec3(0.93, 0.95, 0.98), a * vA * 0.42); }' });
    this.dampf = new T.Mesh(dg, md); this.dampf.frustumCulled = false; this.dampf.renderOrder = 5; G.add(this.dampf);
  }
  update(dt) {
    const P0 = this.P, cam = P0.game.camera.position, t = this.t += Math.min(dt, 0.1); this.uT.value = t; this.u2.value = t * 0.45; this.uC.value.copy(cam); this.G.visible = !P0.coup?.inside;
    { const x = cam.x, z = cam.z, wald = cam.y < 60 && z < 440 && z > -780 && x < 600 && x > -545; this.uL.value += ((wald ? 1 : 0) - this.uL.value) * Math.min(1, dt * 1.5); this.uH.value = 1 - 0.9 * (P0.game.env?.nachtK || 0); }   // Blätter nur, wo Bäume stehen, und nachts nicht leuchtend
    if (!this.G.visible) return; const pp = P0.player.physics.position, wk = P0.crew?.mode === 'foot' ? P0.crew.walker.physics.position : pp; let i = 0;
    for (const g of this.gruppen) {
      const d = Math.hypot(wk.x - g.x, wk.z - g.z); if (!g.weg && d < (wk === pp ? 13 : 5.5)) { g.weg = 0.001; g.rx = (g.x - wk.x) / (d || 1); g.rz = (g.z - wk.z) / (d || 1); if (d < 13) P0.game.audio.flatter?.(); }
      if (g.weg) { g.weg += dt; if (g.weg > 22 && Math.hypot(cam.x - g.x, cam.z - g.z) > 32) g.weg = 0; }
      const f = g.weg;
      for (const v of g.v) {
        const k = Math.max(0, f - v.p * 0.06), fl = Math.min(1, k * 4), s = v.s * k; let x = g.x + v.x, z = g.z + v.z, y = 0.03, yaw = v.y, nick = 0;
        if (fl) { const a = v.w * 0.16 - 0.5; x += (g.rx * Math.cos(a) - g.rz * Math.sin(a)) * s; z += (g.rz * Math.cos(a) + g.rx * Math.sin(a)) * s; y += 5.5 * k - 0.05 * k * k * (k < 8 ? 1 : 0); yaw = Math.atan2(g.rx * Math.cos(a) - g.rz * Math.sin(a), g.rz * Math.cos(a) + g.rx * Math.sin(a)); nick = -0.35 * fl; }
        else { const q = (t * 0.35 + v.p) % 6.28, geh = Math.sin(q) > 0.3 ? 1 : 0; x += Math.sin(q + v.p) * 0.35; z += Math.cos(q * 0.7 + v.w) * 0.35; yaw = v.y + Math.sin(q) * 1.2; nick = geh ? 0 : Math.max(0, Math.sin(t * 5 + v.p * 3)) * 0.6; }
        this.aF.array[i * 2] = v.p * 5; this.aF.array[i * 2 + 1] = fl; const gr = f > 14 ? 0 : 1.15; M.compose(P.set(x, y + 0.06, z), Q.setFromEuler(E.set(nick, yaw, 0, 'YXZ')), S.setScalar(gr)); this.tauben.setMatrixAt(i++, M);
      }
    }
    this.aF.needsUpdate = true; this.tauben.instanceMatrix.needsUpdate = true;
    const n = this.schwarm.count; for (let k = 0; k < n; k++) { const gr = Math.floor(k / 15), a = t * (0.05 + gr * 0.008) + gr * 1.9 - (k % 15) * 0.011, r = 130 + gr * 55, q = k % 15, sx = (q % 2 ? 1 : -1) * Math.ceil(q / 2) * 2.4; P.set(Math.cos(a) * (r + sx) + gr * 30 - 60, 95 + gr * 14 + Math.sin(t * 0.7 + k) * 1.5, Math.sin(a) * (r + sx)); this.schwarm.setMatrixAt(k, M.compose(P, Q.setFromEuler(E.set(0, -a, 0.2, 'YXZ')), S.setScalar(1))); }
    this.schwarm.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.G.removeFromParent(); this.G.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
