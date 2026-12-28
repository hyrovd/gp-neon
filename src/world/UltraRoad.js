import * as THREE from 'three';

// Ultra: echter Asphalt (Foto + Rillen/Körnung als Normal Map) über der Fahrbahn.
// Die bisherige Textur (Markierungen, Gummispuren) bleibt – das Foto kommt als feines Detail darüber.
let cache = null, detTex = null;

// Straßen-Details, einmal vorgemalt (112 m lang, ganze Breite, wiederholt sich):
// r = Helligkeit (0.5 = unverändert), g = Glanz (0.5 = unverändert), b = weiße Linie bleibt (1) / abgerieben (0)
function detailTexture() {
  if (detTex) return detTex;
  const W = 512, H = 2048, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  x.fillStyle = 'rgb(128,128,255)'; x.fillRect(0, 0, W, H);
  const mpx = H / 112;                       // Bildpunkte pro Meter entlang
  // Flicken: rechteckige Ausbesserungen (dunkler, etwas glatter) mit dunkler Fuge
  for (let i = 0; i < 5; i++) {
    const w = (0.12 + rnd() * 0.3) * W, h = (3 + rnd() * 12) * mpx, px = rnd() * (W - w), py = rnd() * (H - h);
    x.fillStyle = `rgb(${114 + rnd() * 10 | 0},${138 + rnd() * 8 | 0},255)`; x.fillRect(px, py, w, h);
    x.strokeStyle = 'rgb(84,124,255)'; x.lineWidth = 1.2; x.strokeRect(px, py, w, h);
  }
  // Teer-Schlangen: vergossene Risse, gewunden, glänzend schwarz – meist längs, manche quer, mit Abzweigen
  const snake = (sx, sy, ang, len, wid) => {
    x.strokeStyle = 'rgb(26,215,255)'; x.lineWidth = wid; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(sx, sy);
    let px = sx, py = sy, a = ang;
    for (let k = 0; k < len; k++) {
      a += (rnd() - 0.5) * 0.9;
      px += Math.sin(a) * 6; py += Math.cos(a) * 6 * 1.6;
      x.lineTo(px, py);
      if (rnd() < 0.04 && wid > 2) snake(px, py, a + (rnd() < 0.5 ? 1.3 : -1.3), 6 + rnd() * 10 | 0, wid * 0.7);
    }
    x.stroke();
  };
  for (let i = 0; i < 10; i++) snake(rnd() * W, rnd() * H, (rnd() < 0.7 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.6, 20 + rnd() * 40 | 0, 2.2 + rnd() * 1.2);
  // feine offene Risse an den Rändern (dort fährt keiner, Asphalt altert)
  x.strokeStyle = 'rgb(88,110,255)';
  for (let i = 0; i < 26; i++) {
    const side = rnd() < 0.5, px0 = side ? rnd() * W * 0.14 : W - rnd() * W * 0.14;
    x.lineWidth = 0.8; x.beginPath();
    let px = px0, py = rnd() * H; x.moveTo(px, py);
    for (let k = 0; k < 8; k++) { px += (rnd() - 0.5) * 10; py += 4 + rnd() * 8; x.lineTo(px, py); }
    x.stroke();
  }
  // Ölflecken (weich, dunkel, leicht glänzend) – vor allem in der Mitte
  for (let i = 0; i < 9; i++) {
    const px = W * (0.3 + rnd() * 0.4), py = rnd() * H, r = 6 + rnd() * 16;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(84,170,255,0.7)'); g.addColorStop(1, 'rgba(128,128,255,0)');
    x.fillStyle = g; x.beginPath(); x.ellipse(px, py, r, r * 1.6, 0, 0, Math.PI * 2); x.fill();
  }
  // Abrieb der weißen Linien (nur b): Flecken, wo die Farbe abgeplatzt ist
  const img = x.getImageData(0, 0, W, H), d = img.data;
  const blot = new Float32Array(64 * 256);
  for (let i = 0; i < blot.length; i++) blot[i] = rnd();
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
    const u = xx / W;
    if (!(u < 0.05 || u > 0.95)) continue;
    const bx = xx >> 3, by = y >> 3, n = blot[(bx & 63) + (by & 255) * 64] * 0.6 + rnd() * 0.4;
    d[(y * W + xx) * 4 + 2] = n < 0.22 ? 40 : n < 0.3 ? 160 : 255;
  }
  x.putImageData(img, 0, 0);
  detTex = new THREE.CanvasTexture(c);
  detTex.wrapS = THREE.ClampToEdgeWrapping; detTex.wrapT = THREE.RepeatWrapping;
  detTex.colorSpace = THREE.NoColorSpace;
  detTex.anisotropy = 8;
  return detTex;
}
function loadTex(mod, srgb) {
  return import(mod).then((m) => new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const t = new THREE.Texture(img);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 8;
      t.generateMipmaps = true;
      t.needsUpdate = true;
      res(t);
    };
    img.onerror = rej;
    img.src = 'data:image/jpeg;base64,' + m.default;
  }));
}

// Pro Fahrbahn-Ecke: wo liegt die Ideallinie (0..1 quer) und wie stark wird hier gebremst (0..1)?
export function lineAttributes(track) {
  const road = track.group?.children.find((o) => o.name === 'Road');
  if (!road || road.geometry.attributes.aLine) return;
  const smp = track.samples, n = smp.length, hw = track.halfWidth, v = track.speedProfile;
  const cnt = road.geometry.attributes.position.count;
  const line = new Float32Array(cnt), brake = new Float32Array(cnt);
  const bk = new Float32Array(n);
  if (v) {
    const look = Math.max(1, Math.round(60 / track.ds));
    for (let i = 0; i < n; i++) { const dv = v[i] - v[(i + look) % n]; bk[i] = Math.max(0, Math.min(1, (dv / Math.max(10, v[i]) - 0.08) * 3)); }
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < n; i++) bk[i] = (bk[(i - 1 + n) % n] + bk[i] * 2 + bk[(i + 1) % n]) / 4;
  }
  for (let k = 0; k < cnt / 2; k++) {
    const i = k % n, u = 0.5 - (smp[i].line || 0) / (2 * hw);
    line[k * 2] = line[k * 2 + 1] = u;
    brake[k * 2] = brake[k * 2 + 1] = bk[i];
  }
  road.geometry.setAttribute('aLine', new THREE.BufferAttribute(line, 1));
  road.geometry.setAttribute('aBrake', new THREE.BufferAttribute(brake, 1));
}

export function ultraRoad(track) {
  cache ||= Promise.all([loadTex('../../assets/tex/asphalt_diff.js', true), loadTex('../../assets/tex/asphalt_nor.js', false)]);
  return cache.then(([diff, nor]) => {
    const mat = track.roadMat;
    if (!mat) return;
    // Fahrbahn-UV: u = quer (0..1 über die ganze Breite), v = Meter / 14 -> Foto-Kachel = 1,2 m (feine Körnung)
    const across = track.layout.width / 1.2, along = 14 / 1.2;
    const n = nor.clone(); n.needsUpdate = true; n.repeat.set(across, along);
    mat.normalMap = n;
    mat.normalScale = new THREE.Vector2(0.7, 0.7);
    lineAttributes(track);
    track.wetU ||= { value: track.wetK || 0 };
    track.timeU ||= { value: 0 };
    const uniforms = { uWet: track.wetU, uRoadTime: track.timeU, uDetail: { value: diff }, uRoadDet: { value: detailTexture() }, uRep: { value: new THREE.Vector2(across, along) }, uWidth: { value: track.layout.width } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoadUv; attribute float aLine, aBrake; varying float vLine, vBrake;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRoadUv = uv; vLine = aLine; vBrake = aBrake;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uDetail, uRoadDet; uniform vec2 uRep; uniform float uWidth, uWet, uRoadTime; float roadPuddle; vec2 roadM; varying vec2 vRoadUv; varying float vLine, vBrake;
float rH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }   // ohne sin: schneller
float rN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rH(i), rH(i + vec2(1, 0)), f.x), mix(rH(i + vec2(0, 1)), rH(i + vec2(1, 1)), f.x), f.y); }
float rF2(vec2 p) { return rN(p) * 0.62 + rN(p * 2.03 + 7.1) * 0.38; }   // 2 Stufen: reicht unter der Foto-Körnung
float rF(vec2 p) { return rN(p) * 0.5 + rN(p * 2.03 + 7.1) * 0.25 + rN(p * 4.1 + 3.3) * 0.125 + rN(p * 8.3 + 1.7) * 0.0625; }
float roadRub, roadSeal;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
  {
    // Ultra-Asphalt komplett neu: nur die weißen Linien aus der alten Textur bleiben
    float lum = dot(diffuseColor.rgb / max(diffuse, vec3(0.01)), vec3(0.333));
    float line = smoothstep(0.35, 0.6, lum);
    vec2 m = vec2(vRoadUv.x * uWidth, vRoadUv.y * 14.0);        // Meter: quer, entlang
#ifdef ROAD_DETAIL
    // Details aus der vorgemalten Textur (1 Zugriff): r = hell/dunkel, g = Glanz, b = Linien-Abrieb
    vec4 rdet = texture2D(uRoadDet, vec2(vRoadUv.x, vRoadUv.y * (14.0 / 112.0)));
    line *= rdet.b;
#endif
    float u = vRoadUv.x;
    // feine Körnung (Foto, 1 m Kachel) – wenig Kontrast, in der Ferne glatt
    // nur feine Körnung: Foto durch seine eigene unscharfe Version teilen (Hochpass) -> keine großen Flecken
    vec2 duv = vRoadUv * uRep;
    float g0 = dot(texture2D(uDetail, duv).rgb, vec3(0.333));
    float gb = dot(texture2D(uDetail, duv, 4.0).rgb, vec3(0.333));
    float g = g0 / max(gb, 0.002);
    float grain = mix(1.0, clamp(g, 0.5, 1.6), 0.5);
    // Splitt: einzelne hellere Steinchen (fein, nur nah sichtbar dank Mipmaps/Abstand)
    float camD = length(vViewPosition);
    float chip = step(0.93, rH(floor(m * 55.0))) * (1.0 - smoothstep(4.0, 18.0, camD));
    grain *= 1.0 + chip * 0.22;
    // große Flecken: Ausbesserungen, ältere/neuere Asphalt-Abschnitte
#ifdef ROAD_DETAIL
    float macro = rF2(m * vec2(0.09, 0.03));
#else
    float macro = rF(m * vec2(0.09, 0.03));
#endif
    float patchy = smoothstep(0.62, 0.66, rN(m * vec2(0.05, 0.012) + 11.0));
    // Ideallinie (echte Linie der Strecke: außen – innen – außen) dunkler vom Gummi, mit längs gezogenen Reifenspuren
    float wander = (rN(vec2(m.y * 0.006, 3.0)) - 0.5) * 0.08;
    float dl = (u - vLine - wander) * uWidth;                      // Meter neben der Ideallinie
    float band = 1.0 - smoothstep(0.9, 2.6, abs(dl));
#ifdef ROAD_DETAIL
    float streak = rF2(vec2(m.x * 3.2, m.y * 0.05));
#else
    float streak = rF(vec2(m.x * 3.2, m.y * 0.05));
#endif
    roadRub = clamp(band * (0.55 + 0.6 * streak), 0.0, 1.0);
    // Bremszonen: schwarze Blockier-Spuren (Reifenpaare ~1,6 m auseinander), einzelne Striche unterschiedlich lang
    float skid = 0.0;
    if (vBrake > 0.02) {
      for (int k = 0; k < 3; k++) {
        float fk = float(k);
        float off = (rN(vec2(m.y * 0.015, fk * 7.0)) - 0.5) * 1.6;
        float tyre = exp(-pow((abs(dl - off) - 0.8) / 0.11, 2.0));
        float on = smoothstep(0.55, 0.62, rN(vec2(m.y * 0.04 + fk * 31.0, fk)));
        skid += tyre * on;
      }
      skid = clamp(skid * vBrake, 0.0, 1.0);
      roadRub = max(roadRub, skid);
    }
    // Ränder: staubig und heller (dort fährt keiner)
    float edge = smoothstep(0.16, 0.03, min(u, 1.0 - u));
    vec3 asph = vec3(0.052, 0.054, 0.058);
    asph *= 0.8 + 0.4 * macro;
    asph *= mix(1.0, 0.84, patchy);
    asph *= 1.0 - 0.38 * roadRub;
    asph *= 1.0 - 0.45 * skid;
    asph = mix(asph, vec3(0.11, 0.104, 0.096), edge * 0.6);
#ifdef ROAD_DETAIL
    asph *= rdet.r * 2.0;
    roadSeal = rdet.g * 2.0 - 1.0;          // >0 glänzender (Teer, frischer Flicken), <0 stumpfer
#else
    roadSeal = 0.0;
#endif
    diffuseColor.rgb = mix(asph * diffuse * 1.25, diffuseColor.rgb, line);
    // Pfützen bei Regen: in Senken (Rauschen) und am Rand, wo das Wasser hinläuft – spiegelglatt, dunkler
    roadPuddle = 0.0; roadM = m;
    if (uWet > 0.01) {
      float pn = rF(m * vec2(0.22, 0.09) + 3.7);
      float pud = smoothstep(0.6, 0.66, pn + edge * 0.18 - roadRub * 0.08);
      roadPuddle = pud * uWet;
      diffuseColor.rgb *= 1.0 - 0.35 * roadPuddle;
    }
  }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor - roadRub * 0.12 - roadSeal * 0.4, 0.05, 1.0);
  roughnessFactor = mix(roughnessFactor, 0.03, roadPuddle);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  if (roadPuddle > 0.01) {
    // Regentropfen: in jeder 40-cm-Zelle schlägt regelmäßig ein Tropfen ein -> sich ausbreitender Ring
    vec3 wn = vec3(0.0, 1.0, 0.0);
    float camD = length(vViewPosition);
    if (camD < 45.0) {
      for (int k = 0; k < 2; k++) {
        vec2 q = roadM * 2.5 + float(k) * 0.37;
        vec2 cell = floor(q), f = fract(q) - 0.5;
        vec2 c0 = vec2(rH(cell + float(k) * 7.0), rH(cell + 3.1 + float(k))) - 0.5;
        float t = fract(uRoadTime * 1.1 + rH(cell + 9.7 + float(k)));
        vec2 d = f - c0 * 0.6;
        float r = length(d), rad = t * 0.45;
        float ring = exp(-pow((r - rad) / 0.022, 2.0)) * (1.0 - t) * (1.0 - t) * smoothstep(0.02, 0.08, rad);
        wn.xz += (r > 0.001 ? d / r : vec2(0.0)) * ring * 0.35;
      }
      wn = normalize(wn);
    }
    vec3 wv = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
    normal = normalize(mix(normal, wv, roadPuddle * 0.9));
  }`);
    };
    mat.defines = { ...(mat.defines || {}), ROAD_DETAIL: '' };   // vorgemalte Details: Flicken, Teer-Risse, Ölflecken, abgefahrene Linien
    mat.customProgramCacheKey = () => 'ultraRoad' + ('ROAD_DETAIL' in mat.defines ? 'D' : '');
    mat.needsUpdate = true;
    track.setWetness?.(track.wetK || 0);   // Nässe gilt auch für die neue Struktur (sonst Moiré-Wellen auf nasser Straße)
  }).catch((e) => console.warn('Asphalt-Foto nicht geladen', e));
}
