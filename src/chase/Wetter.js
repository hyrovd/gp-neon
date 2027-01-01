import * as THREE from 'three';

// Wetter in Apex City: ab und zu zieht ein Regenschauer durch (nur Aussehen und Ton, die Straße bleibt gleich griffig).
// Dazu der Zustand vom eigenen Auto: Schmutz sammelt sich, Regen wäscht ihn ab, Zusammenstöße machen Kratzer.
export const NASS = { value: 0 }, REGEN = { value: 0 }, WZEIT = { value: 0 };
export const DRECK = { value: 0 }, KRATZ = { value: 0 }, PERLEN = { value: 0 };

// Straße: braucht p, rd, far, iN, c, rRough
export const STRASSE_NASS = `
  if (uNassW > 0.001) { float st = uNassW * smoothstep(0.02, 0.06, rd), la = smoothstep(0.62 - 0.2 * uNassW, 0.7, iN(p * 0.33 + 14.0) * 0.7 + iN(p * 1.3 + 2.0) * 0.3);
    c *= 1.0 - st * (0.34 + 0.2 * la); rRough = mix(rRough, mix(0.34, 0.05, la), st); rWell = st * la; }`;
// Tropfenringe in den Pfützen (nah an der Kamera)
export const STRASSE_RINGE = `
  if (uRegenW > 0.01 && rWell > 0.05 && length(vViewPosition) < 26.0) { vec2 q0 = vWp.xz * 2.6, ns = vec2(0.0);
    for (int k = 0; k < 2; k++) { vec2 q = q0 + float(k) * 7.3, i = floor(q); float h = iH(i + 3.1), t = fract(uZeitW * 1.3 + h); vec2 d = fract(q) - 0.3 - 0.4 * vec2(iH(i + 1.7), iH(i + 5.3)); float l = length(d) + 0.0001, w = sin((l - t * 0.42) * 46.0) * exp(-abs(l - t * 0.42) * 22.0) * (1.0 - t); ns += d / l * w; }
    normal = normalize(normal + (viewMatrix * vec4(ns.x, 0.0, ns.y, 0.0)).xyz * 0.34 * uRegenW * rWell * (1.0 - length(vViewPosition) / 26.0)); }`;
export const strasseNass = (sh) => { sh.uniforms.uNassW = NASS; sh.uniforms.uRegenW = REGEN; sh.uniforms.uZeitW = WZEIT; };

// Autolack: braucht vCarP
export const lackZustand = (sh) => {
  sh.uniforms.uDreck = DRECK; sh.uniforms.uKratz = KRATZ; sh.uniforms.uPerlen = PERLEN;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying mat3 vCarN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarN = normalMatrix;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying mat3 vCarN; uniform float uDreck, uKratz, uPerlen; float gDreck, gKratz;
float wH(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(wH(i), wH(i + vec3(1,0,0)), f.x), mix(wH(i + vec3(0,1,0)), wH(i + vec3(1,1,0)), f.x), f.y), mix(mix(wH(i + vec3(0,0,1)), wH(i + vec3(1,0,1)), f.x), mix(wH(i + vec3(0,1,1)), wH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  gDreck = 0.0; gKratz = 0.0;
  float dre = max(uDreck, 0.13); { float n = wN(vCarP * 5.0) * 0.55 + wN(vCarP * 19.0) * 0.3 + wN(vCarP * 70.0) * 0.15; float hoch = 1.0 - smoothstep(0.12, 0.42 + 0.4 * dre, vCarP.y);
    gDreck = dre * clamp(smoothstep(0.32, 0.72, n * 0.62 + hoch * 0.52) * 0.9 + 0.08 * n, 0.0, 0.92);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.082, 0.058) * (0.7 + n * 0.6), gDreck); roughnessFactor = mix(roughnessFactor, 0.95, gDreck); metalnessFactor *= 1.0 - gDreck; }
  if (uKratz > 0.01) { float wo = smoothstep(0.62 - 0.22 * uKratz, 0.72, wN(vCarP * vec3(2.4, 3.2, 1.7) + 11.0)) * smoothstep(0.75, 0.35, vCarP.y);
    float li = max(wN(vec3(vCarP.x * 120.0, vCarP.y * 120.0, vCarP.z * 3.1)), wN(vec3(vCarP.x * 74.0 + vCarP.z * 9.0, vCarP.y * 74.0 + vCarP.z * 5.0, vCarP.z * 2.0 + 5.0))); gKratz = wo * uKratz * smoothstep(0.76, 0.86, li);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.37, 0.39), gKratz * 0.85); roughnessFactor = mix(roughnessFactor, 0.6, gKratz); }`)
    .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
  { float nh = 1.0 - smoothstep(2.0, 7.0, vViewPosition.z); if (nh > 0.0) { vec3 q = vCarP * 55.0; clearcoatNormal = normalize(clearcoatNormal + vCarN * (vec3(wN(q), wN(q + 31.0), wN(q + 67.0)) - 0.5) * 0.022 * nh); } }   // Orangenhaut im Klarlack
  if (uPerlen > 0.01) { float weit = 1.0 - smoothstep(3.0, 9.0, vViewPosition.z); if (weit > 0.0) { vec3 q = vCarP * 34.0, i = floor(q), d = fract(q) - 0.5 - 0.28 * (vec3(wH(i), wH(i + 4.0), wH(i + 9.0)) - 0.5); float r = 0.16 + 0.24 * wH(i + 2.0), l = length(d);
    if (wH(i + 6.0) < 0.55 * uPerlen && l < r) { vec3 g = vCarN * d; g -= dot(g, normal) * normal; float m = length(g); vec3 z = g * (0.75 * weit / r) * smoothstep(r, r * 0.8, l); normal = normalize(normal + z); clearcoatNormal = normalize(clearcoatNormal + z); } } }`)
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  material.clearcoat *= (1.0 - gDreck) * (1.0 - 0.8 * gKratz);');
};

export class Wetter {
  constructor(P, q) {
    this.P = P; this.k = 0; this.an = false; this.t = 0; this.bogen = 0; this.next = 70 + Math.random() * 80; this.blitzT = 9; this.hell = 0;
    const g = P.game, G = this.G = new THREE.Group(); G.name = 'Wetter'; g.scene.add(G); this.hi = q === 'high' || q === 'ultra';
    DRECK.value = 0; KRATZ.value = 0; NASS.value = REGEN.value = PERLEN.value = 0;
    // graue Wolkendecke, die sich vor den Himmel schiebt
    this.uK = { value: 0 }; this.uB = { value: 0 }; this.uL = { value: 1 }; const R = Math.min(g.camera.far * 0.9, 2600);
    this.decke = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { uK: this.uK, uB: this.uB, uL: this.uL, uT: WZEIT },
      vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vD; uniform float uK, uB, uL, uT;
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main() { vec3 d = normalize(vD); vec2 p = d.xz / (max(d.y, 0.0) + 0.16) * 1.5 + uT * 0.02; float n = n2(p) * 0.5 + n2(p * 2.3 + 4.0) * 0.27 + n2(p * 5.1 + 9.0) * 0.15 + n2(p * 11.0) * 0.08;
  vec3 c = mix(vec3(0.115, 0.135, 0.165), vec3(0.34, 0.375, 0.42), smoothstep(0.25, 0.75, n)); c = mix(vec3(0.3, 0.34, 0.385), c, smoothstep(0.0, 0.25, d.y)); c *= uL; c += uB * vec3(0.5, 0.55, 0.7) * n;
  gl_FragColor = vec4(c, uK * 0.96);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
    this.decke.renderOrder = -1; this.decke.frustumCulled = false; this.decke.visible = false; G.add(this.decke);
    if (!this.hi) return;
    // Spritzer am Boden: kleine Kronen rund um die Kamera
    const N = q === 'ultra' ? 900 : 450, sg = new THREE.InstancedBufferGeometry(), a = new Float32Array(N * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random();
    sg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); sg.setIndex([0, 1, 2, 0, 2, 3]); sg.setAttribute('aO', new THREE.InstancedBufferAttribute(a, 3)); sg.instanceCount = N;
    this.uC = { value: new THREE.Vector3() };
    this.spritz = new THREE.Mesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: WZEIT, uC: this.uC, uR: REGEN },
      vertexShader: `uniform float uT, uR; uniform vec3 uC; attribute vec3 aO; varying vec2 vP; varying float vT; void main() { float z = uT * 2.6 + aO.z * 9.0, n = floor(z); vT = fract(z); vec2 o = fract(aO.xy + n * vec2(0.381, 0.727)) * 44.0, m = uC.xz + mod(o - uC.xz, 44.0) - 22.0; vP = position.xy; float s = 0.045 + 0.03 * aO.x;
        vec4 v = viewMatrix * vec4(m.x, 0.03, m.y, 1.0); v.xy += position.xy * vec2(s, s * 1.3); gl_Position = aO.z < uR ? projectionMatrix * v : vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: 'varying vec2 vP; varying float vT; void main() { vec2 q = vec2(abs(vP.x), vP.y); float h = 0.7 * sin(min(vT * 3.3, 3.14)), a = 0.0; vec2 e = q - vec2(0.12 + 0.62 * vT, h * 0.7 + 0.08); a += exp(-dot(e, e) * 130.0); e = q - vec2(0.05 + 0.3 * vT, h + 0.1); a += exp(-dot(e, e) * 170.0); e = q * vec2(1.0, 4.0); a += exp(-dot(e, e) * 14.0) * 0.5; a *= (1.0 - vT) * 0.5; if (a < 0.015) discard; gl_FragColor = vec4(0.8, 0.86, 0.93, a); }' }));
    this.spritz.frustumCulled = false; this.spritz.visible = false; this.spritz.renderOrder = 4; G.add(this.spritz);
    // Tropfen als weiche Streifen in zwei Größen, statt der dünnen Linien
    const RN = q === 'ultra' ? 5200 : 2600, rg = new THREE.InstancedBufferGeometry(), ra = new Float32Array(RN * 4); for (let n = 0; n < ra.length; n++) ra[n] = Math.random();
    rg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); rg.setIndex([0, 1, 2, 0, 2, 3]); rg.setAttribute('aO', new THREE.InstancedBufferAttribute(ra, 4)); rg.instanceCount = RN;
    this.tropfen = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: WZEIT, uC: this.uC, uR: REGEN },
      vertexShader: `uniform float uT, uR; uniform vec3 uC; attribute vec4 aO; varying vec2 vP; varying float vA; void main() { vec3 B = vec3(26.0, 18.0, 26.0) * (aO.w > 0.45 ? 1.0 : 2.4), o = aO.xyz * B; o.y -= uT * (17.0 + aO.w * 6.0); o.x += uT * 1.6;
        vec3 w = uC + mod(o - uC, B) - B * 0.5; vec3 zur = w - uC; float d = length(zur); vec3 ach = normalize(vec3(-0.08, 1.0, 0.0)), q = normalize(cross(ach, zur)); float br = 0.0035 + d * 0.0007; vP = position.xy; vA = smoothstep(0.8, 2.5, d) * (1.0 - smoothstep(B.x * 0.36, B.x * 0.5, d));
        w += ach * position.y * (0.42 + aO.w * 0.3) + q * position.x * br; gl_Position = aO.x < uR && w.y > 0.0 ? projectionMatrix * viewMatrix * vec4(w, 1.0) : vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: 'varying vec2 vP; varying float vA; void main() { float a = (1.0 - vP.x * vP.x) * sin(vP.y * 3.14159) * vA * 0.36; if (a < 0.006) discard; gl_FragColor = vec4(0.78, 0.84, 0.92, a); }' }));
    this.tropfen.frustumCulled = false; this.tropfen.renderOrder = 6; this.tropfen.visible = false; G.add(this.tropfen);
    // Regenbogen nach dem Schauer, immer gegenüber der Sonne
    const s = g.env.sunDir, w = Math.atan2(-s.x, -s.z), r = R * 0.8;
    this.regenbogen = new THREE.Mesh(new THREE.RingGeometry(r * 0.6, r * 0.7, 96, 1, 0, Math.PI), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uB: { value: 0 }, r0: { value: r * 0.6 }, r1: { value: r * 0.7 } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vP; uniform float uB, r0, r1; void main() { float t = (length(vP) - r0) / (r1 - r0); vec3 c = clamp(vec3(1.5 - abs(t - 0.95) * 4.0, 1.4 - abs(t - 0.55) * 4.0, 1.5 - abs(t - 0.18) * 4.0), 0.0, 1.0); gl_FragColor = vec4(c, sin(t * 3.14159) * uB * 0.3 * smoothstep(0.0, 0.25, normalize(vP).y)); }' }));
    this.bw = new THREE.Vector3(Math.sin(w), 0, Math.cos(w)).multiplyScalar(r * 0.7); this.regenbogen.rotation.y = w; this.regenbogen.visible = false; this.regenbogen.frustumCulled = false; G.add(this.regenbogen);
  }
  // Regen kostet Leistung: er kommt nur, wenn das Spiel gerade flüssig läuft, und hört auf, sobald es dadurch ruckelt
  #tempo() {
    const g = this.P.game, n = performance.now(), m = (this.mess ||= { ab: n, zu: n, n: 0, gut: 0, lahm: 0 }); if (n - m.zu > 700) { m.ab = n; m.n = 0; } else m.n++; m.zu = n;
    if (n - m.ab < 1500) return; const ziel = Math.min(60, +g.settings.data.graphics.bilder || 60), q = m.n * 1000 / (n - m.ab) / ziel; m.ab = n; m.n = 0; m.q = q;
    m.gut = q > 0.93 && (g.dynScale || 1) >= 1 ? m.gut + 1 : 0; m.lahm = q < 0.85 || (g.dynScale || 1) < 0.9 ? m.lahm + 1 : 0;
    if (this.an && m.lahm >= 2) { this.schauer(false); this.next = 600; }   // zehn Minuten Ruhe, dann neu versuchen
  }
  // Regen an/aus (Überblendung in ein paar Sekunden)
  schauer(an, dauer) {
    const e = this.P.game.env; if (an === this.an) return; if (an && (e.rain || e.rainFade || e.dryFade)) { this.next = 5; return; }
    this.an = an; if (an) { this.next = dauer || 50 + Math.random() * 30; e.startRain(7); } else { this.next = 150 + Math.random() * 140; e.stopRain(9); }
  }
  update(dt) {
    const P = this.P, g = P.game, e = g.env, cam = g.camera.position, drin = !!(P.coup?.inside || P.life?.away); WZEIT.value = (WZEIT.value + dt) % 1000;
    this.#tempo();
    if (!P.over && !P.cine?.locked && (this.next -= dt) <= 0) { if (this.an || this.mess.gut >= 4) this.schauer(!this.an); else this.next = 15; }
    this.k += Math.max(-dt / 9, Math.min(dt / 7, (this.an ? 1 : 0) - this.k)); const k = this.k;
    NASS.value += ((this.an ? 1 : 0) - NASS.value) * (1 - Math.exp(-dt / (this.an ? 6 : 26))); if (!this.an && NASS.value < 0.004) NASS.value = 0;
    REGEN.value = k; PERLEN.value += ((this.an ? 1 : 0) - PERLEN.value) * (1 - Math.exp(-dt / (this.an ? 4 : 18)));
    this.G.visible = !drin; this.G.position.set(0, 0, 0); this.uK.value = k; this.decke.visible = k > 0.005; this.decke.position.copy(cam);
    // unter einem Dach fällt kein Regen ins Bild
    const dach = drin || (P.city.roofAt?.(cam.x, cam.z) || 0) > cam.y + 0.5; if (e.rain) e.rain.visible = !dach && !this.tropfen;
    if (k > 0 || this.hellZu) { g.renderer.toneMappingExposure = g.exposure * (1 - (this.hi ? 0.08 : 0.26) * k * (drin ? 0 : 1)); this.hellZu = k > 0; }   // bei Regen etwas dunkler
    g.audio.raining = k > 0.25 && !drin;
    if (this.spritz) { this.uC.value.copy(cam); this.spritz.visible = k > 0.05 && cam.y < 30; this.tropfen.visible = k > 0.02 && !dach; }
    // fernes Wetterleuchten: selten und weich
    this.hell = Math.max(0, this.hell - dt * 1.6); if (k > 0.9 && (this.blitzT -= dt) <= 0) { this.blitzT = 14 + Math.random() * 16; this.hell = 1; g.audio.donner?.(1.2 + Math.random() * 1.6); } this.uB.value = this.hell * this.hell;
    if (this.regenbogen) { this.bogen += Math.max(-dt / 12, Math.min(dt / 8, (!this.an && NASS.value > 0.12 ? 1 : 0) - this.bogen)); const b = this.regenbogen; { const s = e.sunDir, w = Math.atan2(-s.x, -s.z), l = this.bw.length(); this.bw.set(Math.sin(w) * l, 0, Math.cos(w) * l); b.rotation.y = w; } b.visible = this.bogen > 0.01 && !(e.nachtK > 0.4); b.material.uniforms.uB.value = this.bogen; b.position.set(cam.x + this.bw.x, -20, cam.z + this.bw.z); }
    // Auto: Staub beim Fahren, neben der Straße viel schneller, Regen wäscht
    const c = P.player, ph = c?.physics; if (!ph) return; const v = Math.abs(ph.speed || 0), off = ph.surface && ph.surface !== 'road' && ph.surface !== 'curb';
    DRECK.value = Math.max(0, Math.min(0.9, DRECK.value + v * dt * (off ? 0.0022 : 0.00016) - k * dt * 0.02));
    if (P.lastImpact > 3) KRATZ.value = Math.min(1, KRATZ.value + P.lastImpact * 0.006);
  }
  dispose() { this.G.removeFromParent(); this.G.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); NASS.value = REGEN.value = PERLEN.value = DRECK.value = KRATZ.value = 0; this.P.game.audio.raining = false; if (this.hellZu) this.P.game.renderer.toneMappingExposure = this.P.game.exposure; }
}
