import * as THREE from 'three';

// Ultra: Luftperspektive statt einfachem Nebel.
// - Dunst setzt sanft (exponentiell) ein statt als harte Linie -> Tiefe wie auf einem Foto
// - Richtung Sonne leuchtet der Dunst warm (Licht wird in der Luft gestreut), von der Sonne weg kühler blau
// - ferne Dinge verlieren Sättigung (wie in echt)
// Technisch: Ultra-Nebel ist ein normaler THREE.Fog mit isFogExp2 = true. Damit bekommt jedes Material
// automatisch das eigene Programm (FOG_EXP2), alle anderen Grafikstufen bleiben unverändert.
let patched = false;
export function patchAtmosphere() {
  if (patched) return;
  patched = true;
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n\tvarying float vFogDepth;\n\t#ifdef FOG_EXP2\n\t\tvarying vec3 vFogView;\n\t#endif\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n\tvFogDepth = - mvPosition.z;\n\t#ifdef FOG_EXP2\n\t\tvFogView = mvPosition.xyz;\n\t#endif\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  #ifdef FOG_EXP2
    uniform float fogDensity; uniform float fogNear; uniform float fogFar;
    varying vec3 vFogView;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
#endif`;
  C.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogD = max(vFogDepth - fogNear * 0.25, 0.0) / max(fogFar - fogNear, 1.0);
    float fogFactor = clamp(1.0 - exp(-fogD * fogD * 2.6 - fogD * 0.55), 0.0, 1.0);
    vec3 fogC = fogColor;
    #if NUM_DIR_LIGHTS > 0 && (defined(STANDARD) || defined(LAMBERT) || defined(PHONG) || defined(TOON))
      float sunA = max(dot(normalize(vFogView), directionalLights[0].direction), 0.0);
      vec3 sunC = directionalLights[0].color / max(max(directionalLights[0].color.r, directionalLights[0].color.g), 0.001);
      fogC = mix(fogC * vec3(0.92, 0.96, 1.04), fogC * 0.7 + sunC * 0.42, pow(sunA, 5.0) * 0.85);
    #endif
    float atmoLum = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(atmoLum), fogFactor * 0.35);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, fogFactor);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
  #endif
#endif`;
}

// Macht aus dem Nebel der Szene den Ultra-Nebel (Nah/Fern bleiben, z. B. für Regen-Übergänge)
export function ultraFog(fog) {
  if (!fog || !fog.isFog) return;
  patchAtmosphere();
  fog.isFogExp2 = true;
}
