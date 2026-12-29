import * as THREE from 'three';

// Eigene Licht-Bausteine für alle Standard-Materialien:
// 1. Wolkenschatten: weiche Flecken, in denen weniger Sonnenlicht ankommt (nur Grafikstufen mit Schatten, Zimmer ab x 4500 ausgenommen).
// 2. Echtes Nachtlicht: Laternen (Lichtkarte der Stadt) und Auto-Scheinwerfer beleuchten Straße, Autos, Menschen und Häuser.
export const SCHEINWERFER = 4;
// [0] = Stärke, Ursprung x, Ursprung z, 1 / Größe der Lichtkarte; danach je Auto zwei Felder: Ort x, y, z und Richtung x, y, z. Ein Feld für alle Materialien (three kopiert es nicht).
export const LICHT = new Float32Array((SCHEINWERFER * 2 + 1) * 4);
export const LICHTKARTE = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat);
LICHTKARTE.minFilter = LICHTKARTE.magFilter = THREE.LinearFilter; LICHTKARTE.unpackAlignment = 1; LICHTKARTE.needsUpdate = true; LICHTKARTE.clone = () => LICHTKARTE;

const C = THREE.ShaderChunk, alt = 'getDirectionalLightInfo( directionalLight, directLight );';
if (C.lights_fragment_begin.includes(alt) && !C.lights_fragment_begin.includes('wolkeSchatten')) {
  for (const k of ['standard', 'physical']) { THREE.ShaderLib[k].uniforms.uLicht = { value: LICHT }; THREE.ShaderLib[k].uniforms.tLicht = { value: LICHTKARTE }; }
  C.lights_pars_begin += `
#if NUM_DIR_LIGHT_SHADOWS > 0
float wolkeSchatten(vec3 vp) { vec3 w = cameraPosition + vp * mat3(viewMatrix); vec2 q = w.xz * 0.011; float n = sin(q.x + 1.7 * sin(q.y * 0.73 + 1.0)) * sin(q.y * 1.13 + 1.4 * sin(q.x * 0.61)) + 0.22 * sin(q.x * 3.7 + q.y * 2.9); return abs(w.x) > 4500.0 ? 1.0 : 1.0 - 0.5 * smoothstep(0.22, 0.62, n); }   // ohne Rauschen: übersetzt schneller
#endif
#ifdef STANDARD
uniform vec4 uLicht[${SCHEINWERFER * 2 + 1}]; uniform sampler2D tLicht;
// Keine Verzweigung, keine Schleife, Bild ohne Ableitungen: sonst übersetzt der Browser jedes Material bis zu fünfmal langsamer
float strahl(vec3 w, vec3 n, vec3 o, vec3 r) { vec3 d = w - o; float q = dot(d, d) + 0.01; d *= inversesqrt(q); return clamp((dot(d, r) - 0.78) * 5.3, 0.0, 1.0) * clamp(1.0 - q * 0.00033, 0.0, 1.0) / (1.0 + q * 0.008) * (0.35 + 0.65 * max(-dot(n, d), 0.0)); }
vec3 nachtLicht(vec3 vp, vec3 vn) {
  vec3 w = cameraPosition + vp * mat3(viewMatrix), n = vn * mat3(viewMatrix);
  float a = textureLod(tLicht, (w.xz - uLicht[0].yz) * uLicht[0].w, 0.0).r * clamp((10.0 - w.y) * 0.143, 0.0, 1.0) * (0.45 + 0.55 * max(n.y, 0.0));
  float b = ${Array.from({ length: SCHEINWERFER }, (_, i) => `strahl(w, n, uLicht[${i * 2 + 1}].xyz, uLicht[${i * 2 + 2}].xyz)`).join(' + ')};
  return (vec3(13.0, 9.1, 5.2) * a + vec3(22.0, 20.7, 18.0) * b) * uLicht[0].x * step(abs(w.x), 4500.0);
}
#endif`;
  C.lights_fragment_begin = C.lights_fragment_begin.replace(alt, `${alt}\n\t\t#if NUM_DIR_LIGHT_SHADOWS > 0 && UNROLLED_LOOP_INDEX == 0\n\t\tdirectLight.color *= wolkeSchatten( geometryPosition );\n\t\t#endif`)
    + '\n#ifdef STANDARD\nreflectedLight.directDiffuse += nachtLicht( geometryPosition, geometryNormal ) * BRDF_Lambert( material.diffuseColor );\n#endif';
}
