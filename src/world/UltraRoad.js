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
    const uniforms = { uDetail: { value: diff }, uRep: { value: new THREE.Vector2(across, along) } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoadUv;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRoadUv = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDetail; uniform vec2 uRep; varying vec2 vRoadUv;')
        .replace('#include <map_fragment>', `#include <map_fragment>
  {
    // Foto ist sehr dunkel (echtes Asphalt-Albedo, Mittel ≈ 0.011) -> auf Mittelwert 1 normieren,
    // so bleibt die Grundhelligkeit, aber Körnung, Flicken und Steinchen kommen dazu.
    vec3 det = clamp(texture2D(uDetail, vRoadUv * uRep).rgb / 0.011, 0.4, 1.8);
    // zweite, gröbere Lage (verdreht) bricht das Kachelmuster
    vec3 det2 = clamp(texture2D(uDetail, vRoadUv.yx * uRep.yx * 0.23 + 0.37).rgb / 0.011, 0.6, 1.5);
    diffuseColor.rgb *= mix(vec3(1.0), det, 0.45) * mix(vec3(1.0), det2, 0.25);
  }`);
    };
    mat.customProgramCacheKey = () => 'ultraRoad';
    mat.needsUpdate = true;
  }).catch((e) => console.warn('Asphalt-Foto nicht geladen', e));
}
