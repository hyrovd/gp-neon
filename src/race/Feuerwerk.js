import * as THREE from 'three';

// Feuerwerk und Konfetti. Alles rechnet die Grafikkarte: beim Zünden werden nur Startwerte geschrieben, danach kostet es fast nichts.
const FARBEN = ['#ff2e88', '#ffd21f', '#20d5ff', '#ff5a1f', '#8a5bff', '#2bff88', '#ffffff', '#ff3040'], C = new THREE.Color(), D = new THREE.Vector3(), DD = new THREE.Vector3();

export class Feuerwerk {
  constructor(scene, { night = false, viele = true, gross = 1 } = {}) {
    this.gross = gross;
    this.n = viele ? 320 : 130; this.plaetze = viele ? 18 : 10; const N = this.n * this.plaetze; this.t = 0; this.next = 0; this.night = night; this.knall = [];
    const g = this.g = new THREE.BufferGeometry(); this.o = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.c = new Float32Array(N * 3); this.w = new Float32Array(N * 4).fill(-99);   // w: Start, Lebenszeit, Größe, Art
    g.setAttribute('position', new THREE.BufferAttribute(this.o, 3)); g.setAttribute('aV', new THREE.BufferAttribute(this.v, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.c, 3)); g.setAttribute('aW', new THREE.BufferAttribute(this.w, 4));
    this.uni = { uT: { value: 0 }, uH: { value: innerHeight }, uDeck: { value: night ? 0 : 0.9 } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.uni, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `uniform float uT, uH; attribute vec3 aV, aC; attribute vec4 aW; varying vec3 vC; varying float vA, vArt;
        void main() { float a = uT - aW.x, l = aW.y, k = a / l; vArt = aW.w;
          if (a < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; vC = vec3(0.0); return; }
          float br = aW.w > 1.5 ? 1.1 : 1.9; vec3 p = position + aV * (1.0 - exp(-br * a)) / br; p.y -= (aW.w > 1.5 ? -0.35 : 1.7) * a * a;
          float funkel = aW.w > 0.5 && aW.w < 1.5 ? step(0.35, fract(sin(floor(uT * 22.0) * 12.9 + position.x * 7.1 + aV.x * 31.7) * 43758.5)) : 1.0;
          vA = (1.0 - k * k) * mix(1.0, funkel, smoothstep(0.45, 0.6, k)); vC = mix(aC, vec3(1.0, 0.93, 0.75), (1.0 - smoothstep(0.0, 0.18, k)) * 0.8) ;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, aW.z * (aW.w > 1.5 ? 1.0 + k * 2.5 : 1.0 - k * 0.45) * uH * projectionMatrix[1][1] * 0.5 / max(0.1, -mv.z)); }`,
      fragmentShader: `uniform float uDeck; varying vec3 vC; varying float vA, vArt; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float k = 1.0 - d; float a = vA * (vArt > 1.5 ? k * k * 0.3 : k * k + pow(k, 6.0) * 2.0); vec3 c = vC * (vArt > 1.5 ? 1.0 : 1.7); gl_FragColor = vec4(c * a, a * (vArt > 1.5 ? 1.0 : uDeck)); }` });
    this.obj = new THREE.Points(g, this.mat); this.obj.frustumCulled = false; this.obj.renderOrder = 5; this.obj.name = 'Feuerwerk'; scene.add(this.obj);
  }
  // Rakete: steigt vom Boden auf und platzt oben. art: kugel, ring, palme, doppel
  rakete(x, y, z, hoehe = 45, art = null, warte = 0) {
    const n = this.n, a = this.next * n; this.next = (this.next + 1) % this.plaetze; art ||= ['kugel', 'kugel', 'ring', 'palme', 'doppel'][(Math.random() * 5) | 0];
    const steig = 0.9 + hoehe * 0.012, t0 = this.t + warte, f1 = FARBEN[(Math.random() * 8) | 0], f2 = FARBEN[(Math.random() * 8) | 0], spur = Math.round(n * 0.18), dx = (Math.random() - 0.5) * 6, dz = (Math.random() - 0.5) * 6, r = (17 + Math.random() * 12) * this.gross, neig = Math.random() * 0.8;
    for (let i = 0; i < n; i++) {
      const k = a + i;
      if (i < spur) { const u = i / spur, q = 1 - (1 - u) * (1 - u); this.o.set([x + dx * u, y + hoehe * q, z + dz * u], k * 3); this.v.set([(Math.random() - 0.5) * 1.2, -2, (Math.random() - 0.5) * 1.2], k * 3); C.set('#ffc46a').toArray(this.c, k * 3); this.w.set([t0 + u * steig, 0.6, 1.5 * this.gross, 0], k * 4); continue; }
      const zug = (i - spur) % 3;   // je Stern drei Punkte: Kopf und zwei nachziehende
      if (!zug) { if (art === 'ring') { const w = Math.random() * 6.283; DD.set(Math.cos(w), Math.sin(w) * neig, Math.sin(w)).normalize().multiplyScalar(r * 2.1); } else if (art === 'palme') { const w = Math.floor(Math.random() * 9) / 9 * 6.283; DD.set(Math.cos(w), 0.75 + Math.random() * 0.2, Math.sin(w)).multiplyScalar(r * 1.5 * (0.35 + Math.random() * 0.65)); } else { DD.randomDirection().multiplyScalar(r * 2 * (art === 'doppel' && i % 2 ? 0.5 : 0.92 + Math.random() * 0.1)); } } D.copy(DD);
      const rauch = !this.night && zug === 2 && i % 4 === 0; this.o.set([x + dx, y + hoehe, z + dz], k * 3); D.multiplyScalar(rauch ? 0.35 : 1).toArray(this.v, k * 3); C.set(rauch ? '#e9e4e6' : (art === 'doppel' ? DD.lengthSq() < r * r * 2 : zug === 1) ? f2 : f1).toArray(this.c, k * 3);
      this.w.set([t0 + steig + zug * 0.055, rauch ? 3.2 : (art === 'palme' ? 2.7 : 2.0) + Math.random() * 0.6, rauch ? 9 : [2.6, 1.9, 1.3][zug] * this.gross, rauch ? 2 : 1], k * 4);
    }
    for (const q of Object.values(this.g.attributes)) q.needsUpdate = true; this.knall.push(t0 + steig);
  }
  // Fontäne am Boden (Bühnenfeuerwerk)
  fontaene(x, y, z, farbe = '#ffd98a', dauer = 1.6) {
    const n = this.n, a = this.next * n; this.next = (this.next + 1) % this.plaetze;
    for (let i = 0; i < n; i++) { const k = a + i; this.o.set([x, y, z], k * 3); this.v.set([(Math.random() - 0.5) * 3, 9 + Math.random() * 6, (Math.random() - 0.5) * 3], k * 3); C.set(farbe).toArray(this.c, k * 3); this.w.set([this.t + i / n * dauer, 0.7 + Math.random() * 0.4, 0.22, 1], k * 4); }
    for (const q of Object.values(this.g.attributes)) q.needsUpdate = true;
  }
  update(dt, audio = null) { this.t += dt; this.uni.uT.value = this.t; this.uni.uH.value = innerHeight * Math.min(2, devicePixelRatio || 1); if (this.knall.length) this.knall = this.knall.filter((k) => { if (k > this.t) return true; audio?.firework?.(); return false; }); }
  dispose() { this.obj.removeFromParent(); this.g.dispose(); this.mat.dispose(); }
}

// Echte Papierschnipsel: drehen sich und segeln. ein Kanonenschlag = ein Bereich im Puffer
export class Konfetti {
  constructor(scene, anzahl = 900) {
    this.N = anzahl; this.t = 0; this.next = 0; const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(0.1, 0.15); g.index = q.index; g.setAttribute('position', q.attributes.position); this.o = new Float32Array(anzahl * 4).fill(-99); this.v = new Float32Array(anzahl * 4); this.c = new Float32Array(anzahl * 3);
    g.setAttribute('aO', new THREE.InstancedBufferAttribute(this.o, 4)); g.setAttribute('aV', new THREE.InstancedBufferAttribute(this.v, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(this.c, 3)); g.instanceCount = anzahl; this.g = g; this.uni = { uT: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.uni, side: THREE.DoubleSide,
      vertexShader: `uniform float uT; attribute vec4 aO, aV; attribute vec3 aC; varying vec3 vC;
        void main() { float a = uT - aO.w; if (a < 0.0 || a > 9.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vC = vec3(0.0); return; }
          float s = aV.w; vec3 p = aO.xyz + aV.xyz * (1.0 - exp(-2.2 * a)) / 2.2; p.y -= 1.25 * max(0.0, a - 0.45) * (0.8 + fract(s) * 0.5); p.x += sin(a * 2.1 + s) * 0.45; p.z += cos(a * 1.7 + s * 2.0) * 0.45; float boden = step(p.y, 0.06); p.y = max(p.y, 0.05);
          float w = mix(a * (4.0 + fract(s * 3.1) * 5.0) + s, s, boden), u = mix(a * (3.0 + fract(s * 7.7) * 4.0), 1.57, boden); vec3 q = position; q = vec3(q.x, q.y * cos(u), q.y * sin(u)); q = vec3(q.x * cos(w) - q.z * sin(w), q.y, q.x * sin(w) + q.z * cos(w));
          vC = aC * (0.62 + 0.55 * abs(cos(u))) ; gl_Position = projectionMatrix * modelViewMatrix * vec4(p + q, 1.0); }`,
      fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); #include <colorspace_fragment>\n }'.replace('; #include', ';\n#include') });
    this.obj = new THREE.Mesh(g, this.mat); this.obj.frustumCulled = false; this.obj.name = 'Konfetti'; scene.add(this.obj);
  }
  schuss(x, y, z, dx, dy, dz, kraft = 14, n = 150, streu = 0.35, farben = FARBEN) {
    for (let i = 0; i < n; i++) { const k = this.next; this.next = (this.next + 1) % this.N; const f = kraft * (0.45 + Math.random() * 0.75); this.o.set([x, y, z, this.t + Math.random() * 0.12], k * 4); this.v.set([(dx + (Math.random() - 0.5) * streu * 2) * f, (dy + (Math.random() - 0.5) * streu) * f, (dz + (Math.random() - 0.5) * streu * 2) * f, Math.random() * 60], k * 4); C.set(farben[(Math.random() * farben.length) | 0]).toArray(this.c, k * 3); }
    for (const a of ['aO', 'aV', 'aC']) this.g.attributes[a].needsUpdate = true;
  }
  update(dt) { this.t += dt; this.uni.uT.value = this.t; }
  dispose() { this.obj.removeFromParent(); this.g.dispose(); this.mat.dispose(); }
}

// Feier im Ziel: Kanonen links und rechts der Linie, Raketen hinter den Tribünen
export class Zielfeier {
  constructor(game, sieg) {
    this.g = game; this.t = 0; this.sieg = sieg; const night = game.conditions?.time === 'night', q = game.settings.data.graphics.quality, viele = q === 'high' || q === 'ultra'; this.fw = new Feuerwerk(game.scene, { night, viele, gross: 1.9 }); this.ko = new Konfetti(game.scene, viele ? 1200 : 500); this.viele = viele; this.k = 0; this.r = 0; this.dauer = sieg ? 11 : 7;
  }
  update(dt) {
    this.t += dt; const g = this.g, tr = g.track; this.fw.update(dt, g.audio); this.ko.update(dt);
    if (this.t > 0.05 && this.k < 3 && this.t > this.k * 1.1) { this.k++; for (const s of [-1, 1]) { const p = tr.pointAt(4 + this.k * 5), o = tr.halfWidth + 1.6; this.ko.schuss(p.pos.x + p.side.x * s * o, p.pos.y + 0.9, p.pos.z + p.side.z * s * o, -p.side.x * s * 0.62, 0.95, -p.side.z * s * 0.62, 17, this.viele ? 190 : 80); } g.audio?.firework?.(); }
    if ((this.r -= dt) <= 0 && this.t < this.dauer) { this.r = this.sieg ? 0.22 + Math.random() * 0.25 : 0.7 + Math.random() * 0.5; const p = tr.pointAt(60 + Math.random() * 300), s = Math.random() < 0.6 ? 1 : -1, o = tr.halfWidth + 40 + Math.random() * 70; this.fw.rakete(p.pos.x + p.side.x * s * o, 2, p.pos.z + p.side.z * s * o, 55 + Math.random() * 45); }
    return this.t < this.dauer + 5;
  }
  dispose() { this.fw.dispose(); this.ko.dispose(); }
}
