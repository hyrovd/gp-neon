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
    const uniforms = { uDetail: { value: diff }, uRep: { value: new THREE.Vector2(across, along) }, uWidth: { value: track.layout.width } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoadUv;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRoadUv = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uDetail; uniform vec2 uRep; uniform float uWidth; varying vec2 vRoadUv;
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
    // Ideallinie: in der Mitte dunkler (Gummi), mit längs gezogenen Reifenspuren
    float wander = (rN(vec2(m.y * 0.006, 3.0)) - 0.5) * 0.35;
    float band = 1.0 - smoothstep(0.1, 0.32, abs(u - 0.5 - wander * 0.5));
    float streak = rF(vec2(m.x * 3.2, m.y * 0.05));
    roadRub = clamp(band * (0.55 + 0.6 * streak) , 0.0, 1.0);
    // Ränder: staubig und heller (dort fährt keiner)
    float edge = smoothstep(0.16, 0.03, min(u, 1.0 - u));
    vec3 asph = vec3(0.052, 0.054, 0.058);
    asph *= 0.8 + 0.4 * macro;
    asph *= mix(1.0, 0.84, patchy);
    asph *= 1.0 - 0.38 * roadRub;
    asph = mix(asph, vec3(0.11, 0.104, 0.096), edge * 0.6);
    asph *= grain;
    diffuseColor.rgb = mix(asph * diffuse * 1.25, diffuseColor.rgb, line);
  }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor - roadRub * 0.12, 0.05, 1.0);`);
    };
    mat.customProgramCacheKey = () => 'ultraRoad';
    mat.needsUpdate = true;
    track.setWetness?.(track.wetK || 0);   // Nässe gilt auch für die neue Struktur (sonst Moiré-Wellen auf nasser Straße)
  }).catch((e) => console.warn('Asphalt-Foto nicht geladen', e));
}
