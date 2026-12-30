import { BAHN, ST } from './Stadion.js?v=20261230235453';
import * as T from 'three';
import { himmelFoto, himmelHdr } from '../world/Environment.js?v=20261230235453';
import { LICHT, LICHTKARTE, SCHEINWERFER } from '../world/Wolkenschatten.js?v=20261230235453';

// Echtes Tageslicht in Apex City: Die Sonne wandert über den Himmel, Schatten, Farben und Spiegelungen wandern mit,
// abends wird es golden, nachts leuchten Mond, Fenster, Laternen und Scheinwerfer.
// Die Uhr hängt an der Computeruhr: Freunde haben ohne Absprache dieselbe Tageszeit. Ein Tag dauert 24 Minuten (17 hell, 7 dunkel).
export const TAG_SEK = 1440, HELL = 0.7;
export const ABEND = { value: 0 };                 // 0 Tag … 1 Nacht, auch für Fenster (City.js, Haeuser.js)
export const UHR = { fest: +(/[?&]uhr=([\d.]+)/.exec(globalThis.location?.search || '')?.[1] ?? NaN) };   // zum Testen: ?uhr=23 hält die Tageszeit fest
const ausStunde = (h) => (h >= 6 && h < 20 ? (h - 6) / 14 * HELL : HELL + ((h + 4) % 24) / 10 * (1 - HELL));
export const stunde = (u) => (u < HELL ? 6 + u / HELL * 14 : (20 + (u - HELL) / (1 - HELL) * 10) % 24);
const jetzt = () => (UHR.fest >= 0 ? ausStunde(UHR.fest) : (Date.now() / 1000 % TAG_SEK) / TAG_SEK);
const weich = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;
const bahn = (w, v) => v.set(Math.cos(w), Math.sin(w) * 0.73, Math.sin(w) * 0.683).normalize();
const FARBE = { warm: new T.Color('#ffdca8'), tief: new T.Color('#ff7a2e'), mond: new T.Color('#9db8ff'), hemiAbend: new T.Color('#f0a9b4'), hemiNacht: new T.Color('#3b4d92'), bodenNacht: new T.Color('#1b1a26'), dunstAbend: new T.Color('#e8957c'), dunstNacht: new T.Color('#0f1734'), regen: new T.Color('#7d8894') };
// Himmel aus zwei Fotos (Tag, Abendrot), gedreht zur echten Sonne, dazu gerechnete Nacht. HDR = Fassung für die Spiegelungen.
const HIMMEL = `uniform sampler2D tTag, tAbend; uniform vec3 uSonne, uMond, uDunst; uniform vec4 uK; uniform vec2 uDreh; varying vec3 vDir;
float hh(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() { vec3 d = normalize(vDir); float u = atan(d.z, d.x) * 0.15915494 + 0.5, v = asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5, l; vec3 c, tg = vec3(0.0), ab = vec3(0.0);
  #ifdef HDR
  float tv = clamp(v, 0.002, 0.998);
  #else
  float tv = clamp(((v < 0.5 ? v : 0.5 + pow((v - 0.5) * 2.0, 0.72) * 0.5) - 0.45) / 0.55, 0.002, 0.998);
  #endif
  tg = textureLod(tTag, vec2(fract(u - uDreh.x), tv), 0.0).rgb; ab = textureLod(tAbend, vec2(fract(u - uDreh.y), tv), 0.0).rgb;
  float zur = max(dot(d, uSonne), 0.0), tief = 1.0 - smoothstep(0.0, 0.4, d.y);
  #ifndef HDR
  tg = mix(vec3(dot(tg, vec3(0.3, 0.59, 0.11))), tg, 1.12); l = dot(ab, vec3(0.3, 0.59, 0.11)); ab = mix(vec3(l), ab, 1.35);
  ab *= mix(vec3(1.0), vec3(0.72, 0.78, 1.05), smoothstep(0.15, 0.8, d.y)); ab *= mix(vec3(1.0), vec3(1.6, 0.86, 0.4), clamp(pow(zur, 5.0) * (0.6 + tief * 0.7) + tief * 0.3, 0.0, 1.0) * (0.4 + l * 0.8));
  // Verlauf wie an einem Sommerabend: Orange am Rand, Rosa darüber, oben Blau; die Wolken des Fotos bleiben
  vec3 ver = mix(mix(vec3(1.5, 0.72, 0.34), vec3(1.25, 0.6, 0.68), smoothstep(0.02, 0.22, d.y)), vec3(0.42, 0.52, 1.0), smoothstep(0.2, 0.75, d.y)); ver = mix(ver, vec3(1.9, 0.82, 0.26), pow(zur, 3.0) * (1.0 - smoothstep(0.05, 0.6, d.y)) * 0.85); ab = mix(ab, ver * (0.2 + 1.0 * dot(ab, vec3(0.3, 0.59, 0.11))), 0.75);
  #endif
  c = mix(ab, tg, uK.x);
  float hoch = pow(clamp(d.y, 0.0, 1.0), 0.5);
  vec3 n = mix(vec3(0.05, 0.065, 0.14), vec3(0.01, 0.016, 0.05), hoch) + vec3(0.13, 0.08, 0.05) * exp(-max(d.y, 0.0) * 14.0);
  #ifdef HDR
  n *= 1.7; c *= mix(1.0, 0.55, 1.0 - uK.x);
  #else
  float m = max(dot(d, uMond), 0.0); n += vec3(0.5, 0.58, 0.75) * (pow(m, 40.0) * 0.07 + pow(m, 400.0) * 0.28); n = mix(n, vec3(1.0, 1.0, 0.94), smoothstep(0.99935, 0.9995, m));
  vec3 q = d * 210.0, z = floor(q); float s = hh(z); vec3 r = fract(q) - 0.5 - 0.5 * (vec3(hh(z + 3.0), hh(z + 7.0), hh(z + 13.0)) - 0.5); n += vec3(0.9, 0.95, 1.0) * step(0.985, s) * smoothstep(0.24, 0.0, length(r)) * smoothstep(0.03, 0.3, d.y) * (0.3 + 0.7 * hh(z + 5.0));
  c += vec3(1.0, 0.82, 0.55) * (pow(zur, 900.0) * 0.9 + pow(zur, 60.0) * 0.16) * uK.z * step(-0.02, d.y);
  #endif
  c = mix(c, n, uK.y);
  #ifdef HDR
  c = min(c, vec3(30000.0)); if (d.y < 0.0) c = mix(c, c * 0.6, smoothstep(0.0, -0.2, d.y));
  gl_FragColor = vec4(c, 1.0);
  #else
  c = mix(uDunst, c, smoothstep(0.47, 0.52, v)); gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  #endif
}`;
// Farben der Nachtlichter (Rot, Grün, Blau): Laternen warm, Orte in ihrer Neonfarbe
const WARM = [1, 0.7, 0.4], NEON = { juwelier: [0.35, 0.8, 1.15], bank: [1.1, 0.8, 0.4], casino: [1.2, 0.3, 0.7], disco: [0.9, 0.3, 1.25], drift: [1.15, 0.3, 1.0], korb: [1.05, 0.95, 0.8], skate: [0.35, 1.05, 0.95], kart: [1.15, 0.45, 0.25], rennen: [1.15, 0.4, 0.3], sonst: [1, 0.78, 0.52] };
const azimut = (v) => Math.atan2(v.z, v.x) / (Math.PI * 2);
const MITTE = { tag: 0.604 - 0.5, abend: 0.6457 - 0.5 };   // wo die Sonne in den Fotos steht

export class Tageslicht {
  constructor(P) {
    this.P = P; const g = P.game, e = this.e = g.env, s = g.scene; this.g = g; this.sonne = new T.Vector3(); this.mond = new T.Vector3(); this.zu = 1;
    this.b = { sonne: e.sun.color.clone(), sonneI: e.sun.intensity, hemi: e.hemi.color.clone(), boden: e.hemi.groundColor.clone(), hemiI: e.hemi.intensity, dunst: s.fog.color.clone(), nah: s.fog.near, fern: s.fog.far, hell: g.exposure,
      berge: (e.hillGroup?.children || []).map((m) => ({ u: m.material.uniforms, f: m.material.uniforms.uFog.value.clone(), d: m.material.uniforms.uDim.value })) };
    this.lampen = [P.city.lampKopf, P.city.stationLamp].filter(Boolean).map((m) => [m, m.userData.tagFarbe ||= m.color.clone()]);
    this.#karte(P.city); this.uK = new T.Vector4(1, 0, 1, 0); this.uDreh = new T.Vector2(); this.licht = new T.Vector3(); this.tmp = new T.Color();
    const u = () => ({ tTag: { value: null }, tAbend: { value: null }, uSonne: { value: this.sonne }, uMond: { value: this.mond }, uDunst: { value: s.fog.color }, uK: { value: this.uK }, uDreh: { value: this.uDreh } });
    const bau = (HDR) => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: !HDR, fog: false, defines: HDR ? { HDR: 1 } : {}, uniforms: u(), fragmentShader: HIMMEL, vertexShader: `varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = ${HDR ? 'p' : 'p.xyww'}; }` });
    this.kuppel = new T.Mesh(new T.SphereGeometry(1, 48, 24), bau(false)); this.kuppel.name = 'SkyTag'; this.kuppel.frustumCulled = false; this.kuppel.renderOrder = -10; this.kuppel.visible = false;
    this.kuppel.onBeforeRender = (r, sc, cam) => { this.kuppel.position.copy(cam.position); this.kuppel.scale.setScalar(cam.far * 0.9); this.kuppel.updateMatrixWorld(); }; s.add(this.kuppel);
    Promise.all([himmelFoto('day'), himmelFoto('sunset')]).then(([a, b]) => { if (this.aus) return; const q = this.kuppel.material.uniforms; q.tTag.value = a; q.tAbend.value = b; this.himmelDa = true; }).catch((x) => console.warn('Himmel nicht geladen', x));
    this.spiegel = new T.Mesh(new T.SphereGeometry(5, 32, 16), bau(true)); this.raum = new T.Scene(); this.raum.add(this.spiegel); this.pm = new T.PMREMGenerator(g.renderer);
    const gut = e.photoSkyOn; Promise.all(gut ? [himmelHdr('day'), himmelHdr('sunset')] : [himmelFoto('day'), himmelFoto('sunset')]).then(([a, b]) => {
      if (this.aus) return; const m = this.spiegel; if (!gut) m.material.fragmentShader = m.material.fragmentShader.replace('clamp(v, 0.002, 0.998)', 'clamp((v - 0.45) / 0.55, 0.002, 0.998)');
      m.material.uniforms.tTag.value = a; m.material.uniforms.tAbend.value = b; m.material.needsUpdate = true; this.lichtDa = true; this.hAlt = 9; this.tAlt = 0;
    }).catch((x) => console.warn('Himmelslicht nicht geladen', x));
    this.update(0, true);
  }
  // Lichtkarte: wie hell die Laternen jede Stelle der Stadt machen (2 Meter fein)
  #karte(c) {
    const N = 1024, W = Math.max(c.w, c.h) * c.cell, d = new Uint8Array(N * N * 4), k = W / N, R = Math.ceil(19 / k);
    this.leben = this.P.life?.leben; const mehr = (this.leben?.orte || []).flatMap((o) => [[-3, 3], [3, 3], [0, 5]].map(([a, b]) => ({ x: o.x + a * Math.cos(o.yaw) + b * Math.sin(o.yaw), z: o.z - a * Math.sin(o.yaw) + b * Math.cos(o.yaw), frei: 0.3 }))).concat((this.P.life?.doors || []).map((d) => ({ x: d.sx, z: d.sz, yaw: 0, frei: 0.4 }))).concat(c.stadion ? BAHN.P.filter((_, i) => i % Math.max(1, Math.round(BAHN.n / BAHN.len * 9)) === 0).map((p) => ({ x: ST.x + p.x, z: ST.z + p.z, yaw: 0, frei: 0.9 })) : []);   // Marktstände, Foodtrucks und Straßenkunst haben eigene Lampen
    this.gasse = this.P.coup?.ein?.orte || null; if (this.gasse) for (const q of Object.values(this.gasse)) if (q) mehr.push({ x: q.x, z: q.z, yaw: 0, frei: 0.45 });   // Lampen an den Eingängen beim Überfall
    const f1 = this.P.life?.welt?.f1; if (f1?.welt) for (const [x, z] of [[-9, -4], [0, -4], [9, -4], [-9, 5], [0, 5], [9, 5], [-9, 15], [0, 15], [9, 15]]) { const q = f1.welt(x, z); mehr.push({ x: q.x, z: q.z, yaw: 0, frei: 0.8 }); }   // Boxengarage und Fahrerlager
    // Neonlicht: jeder Ort zum Mitmachen leuchtet nachts in seiner Farbe
    const ziele = this.P.life?.welt?.ziele || []; this.zielN = ziele.length;
    for (const o of ziele) { const t = o.tuer, x = t ? t.sx : o.x, z = t ? t.sz : o.z, yaw = (t ? t.yaw : o.yaw) || 0; if (!Number.isFinite(x + z)) continue; const f = NEON[o.id] || NEON.sonst; for (const q of [1, 6]) mehr.push({ x: x + Math.sin(yaw) * q, z: z + Math.cos(yaw) * q, yaw: 0, frei: q === 1 ? 0.5 : 0.36, f }); }
    for (const o of [...(c.lampen || []), ...mehr]) { const F = o.f || WARM; const x = (o.x - (o.frei ? 0 : 1.6 * Math.cos(o.yaw)) - c.ox) / k, z = (o.z + (o.frei ? 0 : 1.6 * Math.sin(o.yaw)) - c.oz) / k; for (let j = Math.floor(z) - R; j <= z + R; j++) for (let i = Math.floor(x) - R; i <= x + R; i++) { if (i < 0 || j < 0 || i >= N || j >= N) continue; const r = Math.hypot(i + 0.5 - x, j + 0.5 - z) * k; if (r < 19) { const v = 190 * (o.frei || 1) / (1 + (r / 6.5) ** 2) ** 2 * (1 - (r / 19) ** 2), n = (j * N + i) * 4; for (let q = 0; q < 3; q++) d[n + q] = Math.min(255, d[n + q] + v * F[q]); } } }
    LICHTKARTE.dispose(); LICHTKARTE.image = { data: d, width: N, height: N }; LICHTKARTE.needsUpdate = true; this.lage = [c.ox, c.oz, 1 / W];
  }
  get drin() { return !!(this.P.coup?.inside || this.P.life?.inside); }
  // Spiegelungen und Umgebungslicht aus dem aktuellen Himmel neu rechnen (nur wenn sich genug geändert hat)
  #umgebung(h) {
    if (!this.lichtDa && (this.nacht < 0.9 || this.drin)) return; const machen   // Fotos noch nicht geladen: nachts reicht der gerechnete Himmel
      = () => { const r = this.g.renderer, a = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; const t = this.pm.fromScene(this.raum, 0, 0.1, 50); r.shadowMap.autoUpdate = a; return t; };
    if (!this.innen && this.lichtDa) { const k = this.uK.clone(), d = this.uDreh.clone(); this.uK.set(1, 0, 1, 0); this.uDreh.set(0, 0); this.innen = machen(); this.uK.copy(k); this.uDreh.copy(d); this.hAlt = 9; }
    const az = this.uDreh.x, n = performance.now(); if (!this.aussen || (Math.abs(h - this.hAlt) > 0.03 || Math.abs(Math.sin((az - this.azAlt) * Math.PI)) > 0.05) && n - this.tAlt > 1200) { const alt = this.aussen; this.aussen = machen(); alt?.dispose(); this.hAlt = h; this.azAlt = az; this.tAlt = n; }
    this.g.scene.environment = (this.drin && this.innen || this.aussen).texture;
  }
  update(dt, sofort) {
    const { g, e, b, P } = this, u = jetzt(), w = u < HELL ? Math.PI * u / HELL : Math.PI * (1 + (u - HELL) / (1 - HELL)), regen = P.wetter?.k || 0, f = g.scene.fog; this.u = u; if (!f) return;
    bahn(w, this.sonne); bahn(w + Math.PI, this.mond); const hoehe = this.sonne.y; this.zu = sofort ? (this.drin ? 0 : 1) : Math.max(0, Math.min(1, this.zu + (this.drin ? -dt : dt) * 1.6));   // im Zimmer ist das Licht immer an
    const z = this.zu, nacht = (1 - weich(-0.16, 0.07, hoehe)), abend = 1 - weich(0.08, 0.36, hoehe), N = nacht * z, A = abend * z;
    this.uK.set(1 - abend, nacht, 1 - nacht, 0); this.kuppel.visible = !!this.himmelDa || nacht > 0.95; const az = azimut(this.sonne); this.uDreh.set(az - MITTE.tag, az - MITTE.abend); this.nacht = nacht; ABEND.value = nacht;
    // Sonne oder Mond: ein Licht mit Schatten, gewechselt wird, wenn beide dunkel sind
    const mond = hoehe < -0.05, l = this.licht.copy(mond ? this.mond : this.sonne); l.y = Math.max(l.y, 0.13); e.sunDir.copy(l.normalize());
    const sI = mond ? 1.15 * weich(-0.05, -0.2, hoehe) : b.sonneI * weich(-0.04, 0.16, hoehe) * (1 + 0.2 * abend), I = this.drin ? b.sonneI : sI; e.sun.intensity = I * (1 - 0.6 * regen);
    if (mond) e.sun.color.copy(FARBE.mond); else e.sun.color.copy(b.sonne).lerp(FARBE.warm, 0.35).lerp(FARBE.tief, (1 - weich(0.04, 0.5, hoehe)) * 0.9); if (this.drin) e.sun.color.copy(b.sonne);
    e.hemi.color.copy(b.hemi).lerp(FARBE.hemiAbend, A * 0.6).lerp(FARBE.hemiNacht, N); e.hemi.groundColor.copy(b.boden).lerp(FARBE.bodenNacht, N); e.hemi.intensity = mix(b.hemiI * (1 + 0.18 * z), 1.35, N);
    f.color.copy(b.dunst).lerp(FARBE.dunstAbend, abend * 0.8).lerp(FARBE.dunstNacht, nacht).lerp(FARBE.regen, 0.6 * regen * (1 - 0.8 * nacht)); f.near = b.nah * (1 - 0.5 * regen); f.far = b.fern * (1 - 0.45 * regen);
    for (const q of b.berge) { q.u.uFog.value.copy(q.f).lerp(FARBE.dunstAbend, abend * 0.7).lerp(FARBE.dunstNacht, nacht); q.u.uDim.value = q.d * mix(1, 0.1, nacht); q.u.uSun.value.copy(e.sunDir); }
    g.exposure = b.hell * mix(1, 1.3, N); if (!(regen > 0)) g.renderer.toneMappingExposure = g.exposure;
    e.nachtK = nacht; g.postfx?.setNight(N); for (const [m, c] of this.lampen) m.color.copy(c).multiplyScalar(mix(0.3, 1.15, nacht)); if (P.wetter?.uL) P.wetter.uL.value = mix(1, 0.12, nacht);
    for (const o of [e.skyDome, e.skyMesh, e.clouds, e.stars]) if (o && this.kuppel.visible) o.visible = false;
    if ((P.life?.leben && P.life.leben !== this.leben) || (P.coup?.ein?.orte || null) !== this.gasse || (P.life?.welt?.ziele?.length || 0) !== this.zielN) this.#karte(P.city);
    LICHT.set(this.lage, 1);
    LICHT[0] = weich(0.25, 0.8, nacht); if (LICHT[0] > 0) this.#scheinwerfer();
    this.#umgebung(hoehe);
  }
  // die nächsten Autos leuchten wirklich nach vorn
  #scheinwerfer() {
    const P = this.P, k = this.g.camera.position, L = []; const nimm = (p, yaw, d) => { if (d < 120) L.push([d, p.x + Math.sin(yaw) * 2.1, p.y + 0.72, p.z + Math.cos(yaw) * 2.1, yaw]); };
    const s = P.strasse?.physics; if (s) nimm(s.position, s.yaw, P.crew?.mode === 'foot' ? 1e9 : -1); for (const a of P.traffic?.cars || []) if (a.rp && !a.knock) nimm(a.rp, a.ry, Math.hypot(a.rp.x - k.x, a.rp.z - k.z));
    L.sort((a, b) => a[0] - b[0]); for (let i = 0; i < SCHEINWERFER; i++) { const q = L[i], o = (i * 2 + 1) * 4; if (q) { LICHT[o] = q[1]; LICHT[o + 1] = q[2]; LICHT[o + 2] = q[3]; LICHT[o + 4] = Math.sin(q[4]); LICHT[o + 5] = -0.03; LICHT[o + 6] = Math.cos(q[4]); } else LICHT[o + 1] = -9999; }
  }
  dispose() { this.aus = true; LICHT.fill(0); ABEND.value = 0; for (const [m, c] of this.lampen) m.color.copy(c); this.kuppel.removeFromParent(); this.kuppel.geometry.dispose(); this.kuppel.material.dispose(); this.g.postfx?.setNight(0); if (this.e) this.e.nachtK = 0; this.g.exposure = this.b.hell; this.innen?.dispose(); this.aussen?.dispose(); this.pm?.dispose(); this.spiegel?.geometry.dispose(); this.spiegel?.material.dispose(); }
}
