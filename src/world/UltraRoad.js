import * as THREE from 'three';

// Ultra: echter Asphalt (Foto + Rillen/Körnung als Normal Map) über der Fahrbahn.
// Die bisherige Textur (Markierungen, Gummispuren) bleibt – das Foto kommt als feines Detail darüber.
let cache = null;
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
function lineAttributes(track) {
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
    const uniforms = { uWet: track.wetU, uRoadTime: track.timeU, uDetail: { value: diff }, uRep: { value: new THREE.Vector2(across, along) }, uWidth: { value: track.layout.width } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoadUv; attribute float aLine, aBrake; varying float vLine, vBrake;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRoadUv = uv; vLine = aLine; vBrake = aBrake;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uDetail; uniform vec2 uRep; uniform float uWidth, uWet, uRoadTime; float roadPuddle; vec2 roadM; varying vec2 vRoadUv; varying float vLine, vBrake;
float rH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rH(i), rH(i + vec2(1, 0)), f.x), mix(rH(i + vec2(0, 1)), rH(i + vec2(1, 1)), f.x), f.y); }
float rF(vec2 p) { return rN(p) * 0.5 + rN(p * 2.03 + 7.1) * 0.25 + rN(p * 4.1 + 3.3) * 0.125 + rN(p * 8.3 + 1.7) * 0.0625; }
float roadRub;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
  {
    // Ultra-Asphalt komplett neu: nur die weißen Linien aus der alten Textur bleiben
    float lum = dot(diffuseColor.rgb / max(diffuse, vec3(0.01)), vec3(0.333));
    float line = smoothstep(0.35, 0.6, lum);
    vec2 m = vec2(vRoadUv.x * uWidth, vRoadUv.y * 14.0);        // Meter: quer, entlang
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
    float macro = rF(m * vec2(0.09, 0.03));
    float patchy = smoothstep(0.62, 0.66, rN(m * vec2(0.05, 0.012) + 11.0));
    // Ideallinie (echte Linie der Strecke: außen – innen – außen) dunkler vom Gummi, mit längs gezogenen Reifenspuren
    float wander = (rN(vec2(m.y * 0.006, 3.0)) - 0.5) * 0.08;
    float dl = (u - vLine - wander) * uWidth;                      // Meter neben der Ideallinie
    float band = 1.0 - smoothstep(0.9, 2.6, abs(dl));
    float streak = rF(vec2(m.x * 3.2, m.y * 0.05));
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
    asph *= grain;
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
  roughnessFactor = clamp(roughnessFactor - roadRub * 0.12, 0.05, 1.0);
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
    mat.customProgramCacheKey = () => 'ultraRoad';
    mat.needsUpdate = true;
    track.setWetness?.(track.wetK || 0);   // Nässe gilt auch für die neue Struktur (sonst Moiré-Wellen auf nasser Straße)
  }).catch((e) => console.warn('Asphalt-Foto nicht geladen', e));
}
