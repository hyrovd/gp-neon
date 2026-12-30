import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { grassTexture, sandTexture, snowTexture, concreteTexture } from '../utils/textures.js?v=20261230190452';
import { RENDER } from '../config.js?v=20261230190452';
import { ultraFog } from './UltraAtmosphere.js?v=20261230190452';
import { fotoGlsl, fotoEinbau } from '../utils/foto.js?v=20261230190452';
import { an, boden, relief, L } from './F1Foto.js?v=20261230190452';

const hdriCache = {};   // Himmelsfotos nur einmal laden

// Ultra-Boden: bricht das Kachelmuster und macht den Rasen echt –
// gemähte Streifen (wie an echten Rennstrecken), große Farbflecken, zweite Textur-Ebene in anderem Maßstab.
const GROUND_NOISE = `
  float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float gNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y);
  }
  float gFbm(vec2 p) { return gNoise(p) * 0.55 + gNoise(p * 2.13) * 0.28 + gNoise(p * 4.37) * 0.17; }`;
// Ultra: echtes Gras-Foto als feine Struktur nah am Auto (wird einmal geladen, von allen Böden geteilt)
const GRASS_PHOTO = { tex: { value: null }, on: { value: 0 } };
let grassPhotoLoading = null;
function loadGrassPhoto() {
  grassPhotoLoading ||= import('../../assets/tex/grass_diff.js?v=20261230190452').then((m) => {
    const img = new Image();
    img.onload = () => {
      const t = new THREE.Texture(img);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 8;
      t.needsUpdate = true;
      GRASS_PHOTO.tex.value = t;
      GRASS_PHOTO.on.value = 1;
    };
    img.src = 'data:image/jpeg;base64,' + m.default;
  }).catch((e) => console.warn('Gras-Foto nicht geladen', e));
}

function realGround(mat, kind, foto = false) {
  const grass = !kind || kind === 'park' || kind === 'coast' || kind === 'mountain' || kind === 'grass';
  const snow = kind === 'polar';
  if (grass) loadGrassPhoto();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGrassPhoto = GRASS_PHOTO.tex;
    sh.uniforms.uGrassOn = GRASS_PHOTO.on;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW;\nuniform sampler2D uGrassPhoto; uniform float uGrassOn;' + GROUND_NOISE)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec2 w = vGW.xz;
          float camD = length(vGW - cameraPosition);
          // zweite Ebene der Textur in ganz anderem Maßstab -> kein sichtbares Kachelmuster
          vec3 det = texture2D(map, w * 0.021 + 0.37).rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * det * 1.9, 0.4);
          // große, weiche Farbflecken (trockenere / sattere Stellen)
          float big = gFbm(w * 0.011), mid = gFbm(w * 0.06);
          ${grass
            ? 'diffuseColor.rgb *= vec3(0.50, 0.56, 0.40) * mix(vec3(0.80, 0.88, 0.72), vec3(1.12, 1.06, 0.84), big) * mix(0.88, 1.07, mid); diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.72) * vec3(1.06, 1.0, 0.8);'
            : 'diffuseColor.rgb *= 0.78 * mix(0.84, 1.1, big) * mix(0.93, 1.05, mid);'}
          ${grass ? `
          // gemähte Streifen, die in der Ferne weich verschwinden (sonst flimmert es)
          float st = smoothstep(0.46, 0.54, fract(dot(w, vec2(0.866, 0.5)) / 11.0));
          float fade = 1.0 - smoothstep(180.0, 700.0, camD);
          diffuseColor.rgb *= mix(1.0, mix(0.86, 1.09, st), fade);
          // echtes Gras-Foto: Halme, Blätter, Erde – nur die Helligkeit, nah am Auto (weiter weg flimmert es)
          if (uGrassOn > 0.5) {
            vec3 gp = texture2D(uGrassPhoto, w * 0.5).rgb;
            gp = gp * gp;                                        // grob linear
            float gl = dot(gp, vec3(0.299, 0.587, 0.114)) / 0.25;
            float nearK = 1.0 - smoothstep(25.0, 160.0, camD);
            diffuseColor.rgb *= mix(1.0, clamp(gl, 0.35, 1.9), 0.6 * nearK);
          }` : ''}
          // in der Ferne etwas dunkler und blauer (Luft zwischen Auge und Boden)
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.92, 1.0), smoothstep(300.0, 1600.0, camD) * 0.6);
          ${snow ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.93), 0.55);   // Schnee: hell, leicht kühl' : ''}
        }`);
    if (snow) {
      // Schnee: Verwehungen (große Wellen) + vom Wind geformte Riffel (nah), Licht/Schatten daraus;
      // funkelnde Eiskristalle in der Nähe (wechseln, wenn sich die Kamera bewegt)
      sh.fragmentShader = sh.fragmentShader
        .replace('float gFbm(vec2 p) { return gNoise(p) * 0.55 + gNoise(p * 2.13) * 0.28 + gNoise(p * 4.37) * 0.17; }', `float gFbm(vec2 p) { return gNoise(p) * 0.55 + gNoise(p * 2.13) * 0.28 + gNoise(p * 4.37) * 0.17; }
          float snowH(vec2 w, float nearK) {
            float h = gFbm(w * 0.045) * 1.6 + gFbm(w * 0.17 + 3.0) * 0.25;
            h += sin(dot(w, vec2(0.8, 0.6)) * 2.4 + gFbm(w * 0.35) * 6.0) * 0.035 * nearK;
            return h;
          }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            vec2 w = vGW.xz; float camD = length(vGW - cameraPosition);
            float nearK = 1.0 - smoothstep(20.0, 70.0, camD);
            float e = 0.25 + camD * 0.004;
            float h0 = snowH(w, nearK), hx = snowH(w + vec2(e, 0.0), nearK), hz = snowH(w + vec2(0.0, e), nearK);
            vec3 nW = normalize(vec3(-(hx - h0) / e, 1.0, -(hz - h0) / e));
            normal = normalize((viewMatrix * vec4(nW${foto ? ' + (uFA > 0.5 ? fWN * nearK : vec3(0.0))' : ''}, 0.0)).xyz);
          }`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          {
            vec2 w = vGW.xz; float camD = length(vGW - cameraPosition);
            vec2 cell = floor(w * 14.0);
            float sp = step(0.985, gHash(cell + floor(cameraPosition.xz * 0.7)));
            sp *= smoothstep(0.32, 0.12, length(fract(w * 14.0) - 0.5));
            totalEmissiveRadiance += vec3(0.9, 0.95, 1.0) * sp * (1.0 - smoothstep(6.0, 28.0, camD)) * 2.5;
          }`);
    }
  };
  mat.customProgramCacheKey = () => 'realGround' + (grass ? 1 : 0) + (snow ? 's' : '') + (foto ? 'f' : '');
}

// Himmelsfotos für Ultra (Poly Haven, CC0): Lage der Sonne im Bild (u = links→rechts, v = oben→unten)
// und Farbe am Horizont (für den Nebel). Die Sonne im Spiel wird genau dorthin gedreht.
const SKY_PHOTO = {
  day:    { sunU: 0.604, sunV: 0.2367, horizon: [0.601, 0.618, 0.677], bright: 1.0 },
  sunset: { sunU: 0.6457, sunV: 0.457, horizon: [0.58, 0.527, 0.48], bright: 1.0 },
};
const skyCache = {};
// Himmelsfoto als Bild (auch für Tageslicht.js)
export const himmelFoto = (which) => (skyCache[which] ||= import(`../../assets/hdri/${which}.sky.js`).then((m) => new Promise((res, rej) => {
  const img = new Image();
  img.onload = () => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; res(t); };
  img.onerror = rej;
  img.src = 'data:image/jpeg;base64,' + m.default;
})));
// dasselbe mit echten Helligkeiten: Quelle für Umgebungslicht und Spiegelungen
export const himmelHdr = (which) => (hdriCache[which] ||= import(`../../assets/hdri/${which}.hdr.js`).then(async (m) => {
  const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(m.default), (c) => c.charCodeAt(0))]));
  try { return await new RGBELoader().loadAsync(url); } finally { URL.revokeObjectURL(url); }
}));

// Tageszeiten: Sonnenstand, Himmel, Licht, Nebel
export const TIMES = {
  day:    { name: 'Tag',          elevation: 32, azimuth: 135, turbidity: 6,  rayleigh: 1.6, sun: ['#fff1dd', 2.6], hemi: ['#cfe3ff', '#3a5a2a', 0.6], fog: '#b9c8dc', exposure: 0.9, env: 1 },
  sunset: { name: 'Abendrot',     elevation: 4,  azimuth: 250, turbidity: 10, rayleigh: 3.2, sun: ['#ffb070', 2.2], hemi: ['#ffc6a0', '#3a2a2a', 0.5], fog: '#d89a7a', exposure: 0.85, env: 0.8 },
  night:  { name: 'Nacht',        elevation: -8, azimuth: 200, turbidity: 2,  rayleigh: 0.4, sun: ['#9db8ff', 0.7], hemi: ['#3a4a80', '#101018', 0.75], fog: '#0b1022', exposure: 1.15, env: 0.35, night: true },
};

export const WEATHER = {
  clear: { name: 'Sonnig', grip: 1 },
  cloudy: { name: 'Bewölkt', grip: 1 },
  rain: { name: 'Regen', grip: 0.8 },
  changing: { name: 'Wechselhaft', grip: 1 },   // startet bewölkt, dann kommt Regen
};

// Himmel, Sonne, Licht, Nebel, Rasen, Hügel am Horizont – je nach Strecke, Tageszeit und Wetter.
export class Environment {
  // opts = { time, weather, grass, hillNear, hillFar }
  constructor(scene, renderer, center = new THREE.Vector3(), opts = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.center = center;
    this.time = TIMES[opts.time] || TIMES.day;
    this.weather = opts.weather || 'clear';
    // Nacht-Bergfarben (fast schwarz, z. B. Neon-City) bei Tag durch natürliche ersetzen
    if (!this.time.night && opts.hillNear) {
      const c = new THREE.Color(opts.hillNear), lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
      if (lum < 0.05) opts = { ...opts, hillNear: '#56705a', hillFar: '#8c9db2' };
    }
    this.opts = opts;
    this.sunDir = new THREE.Vector3();
    const photo = opts.ultra || opts.photo;   // photo: Himmelsfoto + echte Spiegelungen schon auf 'Hoch'
    this.photoSkyOn = !!photo && !this.time.night && (this.weather === 'clear' || this.weather === 'cloudy');
    this.#sky(renderer);
    if (this.photoSkyOn) this.#photoSun();
    this.#lights();
    this.#ground();
    this.#hills();
    this.#clouds();
    if (this.weather === 'rain') this.#rain();
    if (photo) this.#photoSky(renderer);
    if (this.photoSkyOn) this.#skyDome();
    if (photo) {
      if (opts.ultra) ultraFog(this.scene.fog);   // Luftperspektive (Dunst + Sonnenstreuung)
      // klare Luft: Dunst erst weiter weg, leicht bläulich (sonst wirkt alles milchig)
      if (this.weather === 'clear' && !this.time.night) {
        this.scene.fog.near *= 1.3; this.scene.fog.far *= 1.55;
        this.scene.fog.color.lerp(new THREE.Color().setRGB(0.42, 0.55, 0.74, THREE.SRGBColorSpace), 0.35);
      }
      // Berge: Dunst in derselben Farbe wie die Luft (bläulich statt grau-weiß), etwas weniger dicht
      // Tag, klar: ferne Berge blaugrau und etwas dunkler als der Himmel dahinter (echte Luftperspektive) –
      // sonst liegen sie als weiße Nebelwand vor dem kräftig blauen Himmel
      const clearDay = this.weather === 'clear' && !this.time.night && this.time !== TIMES.sunset;
      const hillFog = this.scene.fog.color.clone();
      if (clearDay) hillFog.lerp(new THREE.Color().setRGB(0.36, 0.5, 0.72, THREE.SRGBColorSpace), 0.6).multiplyScalar(0.82);
      this.hillGroup?.children.forEach((m, i) => {
        m.material.uniforms.uFog.value = hillFog.clone();
        if (this.weather === 'clear' && !this.time.night) m.material.uniforms.uHaze.value = [0.06, 0.16, 0.4][i] ?? 0.4;
        // hinterster Ring: Grundfarbe dunkler (blaugrau) statt hell-pastell – wirkt als ferne Bergkette, nicht als Nebel
        if (clearDay && i === 2 && this.opts.scenery !== 'desert') m.material.uniforms.uBase.value.multiplyScalar(0.75);
      });
    }
  }

  // Sonne im Spiel = Sonne im Foto (gleiche Formel wie three.js für Panoramabilder) + Nebel in Horizontfarbe
  #photoSun() {
    const meta = SKY_PHOTO[this.time === TIMES.sunset ? 'sunset' : 'day'];
    const a = (meta.sunU - 0.5) * Math.PI * 2, e = Math.PI * (0.5 - meta.sunV);
    this.sunDir.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).normalize();
    this.photoFog = new THREE.Color().setRGB(...meta.horizon, THREE.SRGBColorSpace);
    if (this.weather === 'cloudy') this.photoFog.lerp(new THREE.Color('#9aa3ad'), 0.3);
    this.scene.fog.color.copy(this.photoFog);
  }

  // Ultra: echtes Himmelsfoto als Kuppel (statt gerechnetem Himmel). Sonne/Schatten passen zum Foto.
  #skyDome() {
    const which = this.time === TIMES.sunset ? 'sunset' : 'day', meta = SKY_PHOTO[which];
    const fog = this.photoFog;
    const myScene = this.scene;
    himmelFoto(which).then((tex) => {
      if (this.scene !== myScene || this.disposed) return;
      const mat = new THREE.ShaderMaterial({
        depthWrite: false, side: THREE.BackSide, fog: false,
        uniforms: { uMap: { value: tex }, uFog: { value: (this.scene.fog?.color || fog).clone() }, uBright: { value: meta.bright * (this.weather === 'cloudy' ? 0.85 : 1) }, uGrey: { value: this.weather === 'cloudy' ? 0.35 : 0 },
          uSunset: { value: which === 'sunset' ? (this.weather === 'cloudy' ? 0.5 : 1) : 0 }, uSunDir: { value: this.sunDir.clone() }, uWarm: { value: this.opts.warmSky || 0 } },
        vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
        fragmentShader: `uniform sampler2D uMap; uniform vec3 uFog, uSunDir; uniform float uBright, uGrey, uSunset, uWarm; varying vec3 vDir;
          void main(){
            vec3 d = normalize(vDir);
            float u = atan(d.z, d.x) * 0.15915494 + 0.5;
            float v = asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5;    // 1 = oben, 0.5 = Horizont
            // Höhe etwas stauchen: mehr blauer Himmel + Wolken im Blickfeld, weniger weißer Dunst am Horizont
            float e = max(v - 0.5, 0.0) * 2.0;
            float vv = v < 0.5 ? v : 0.5 + pow(e, 0.72) * 0.5;
            float tv = (vv - 0.45) / 0.55;                                 // Bild enthält nur v 0.45 … 1
            vec3 c = texture2D(uMap, vec2(u, clamp(tv, 0.002, 0.998))).rgb * uBright;
            c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), uGrey);
            c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.12);         // etwas kräftigeres Himmelsblau
            // Abendrot: das Foto ist sehr blass-lila -> Glut um die Sonne, orange Wolkenunterseiten, tieferes Blau oben
            if (uSunset > 0.0) {
              float l = dot(c, vec3(0.3, 0.59, 0.11));
              float toSun = max(dot(d, normalize(uSunDir)), 0.0);
              float glow = pow(toSun, 6.0) * 0.9 + pow(toSun, 40.0) * 0.8;
              float low = 1.0 - smoothstep(0.0, 0.35, d.y);                 // Horizontnähe
              vec3 warm = vec3(1.0, 0.52, 0.22);
              vec3 g = mix(vec3(l), c, 1.35);                                // kräftigere Farben
              g = mix(g, g * vec3(0.72, 0.78, 1.05), smoothstep(0.15, 0.8, d.y));   // Zenit kühler/dunkler
              g *= mix(vec3(1.0), warm * 1.6, clamp(glow * (0.5 + low * 0.6) + low * 0.25, 0.0, 1.0) * (0.4 + l * 0.8));
              g = (g - 0.45) * 1.12 + 0.45;                                  // mehr Kontrast in den Wolken
              c = mix(c, max(g, 0.0), uSunset);
            }
            // goldene Stunde: ringsum warmes Glühen am Horizont, nach oben sanft blau-rosa
            if (uWarm > 0.0) { float h = max(d.y, 0.0), l2 = dot(c, vec3(0.3, 0.59, 0.11)), to = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(uSunDir.xz));
              vec3 sky = mix(mix(vec3(1.0, 0.62, 0.36), vec3(0.93, 0.56, 0.5), 1.0 - to), mix(vec3(0.42, 0.5, 0.74), vec3(0.3, 0.42, 0.7), smoothstep(0.3, 0.9, h)), smoothstep(0.02, 0.38, h));
              vec3 cl = mix(vec3(0.62, 0.42, 0.5), vec3(1.15, 0.72, 0.5), smoothstep(0.2, 0.6, l2)); c = mix(c, mix(sky, sky * 0.45 + cl * 0.6, smoothstep(0.03, 0.2, h) * smoothstep(0.24, 0.5, l2)), uWarm); }
            // unten in die Nebelfarbe übergehen (kein harter Rand hinter den Hügeln)
            c = mix(uFog, c, smoothstep(0.47, 0.52, v));
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), mat);
      dome.name = 'SkyPhoto';
      dome.frustumCulled = false;
      dome.renderOrder = -10;
      dome.onBeforeRender = (r, sc, cam) => { dome.position.copy(cam.position); dome.scale.setScalar(cam.far * 0.9); dome.updateMatrixWorld(); };
      this.scene.add(dome);
      this.skyDome = dome;
      if (this.skyMesh) this.skyMesh.visible = false;
      if (this.clouds) this.clouds.visible = false;
    }).catch((e) => console.warn('Himmelsfoto nicht geladen', e));
  }

  // Ultra: echtes Himmelsfoto (HDRI, Poly Haven, CC0) als Licht- und Spiegelquelle.
  // Lack, Fenster und Chrom spiegeln dann echte Wolken – der größte Schritt weg vom "3D-Programm"-Look.
  #photoSky(renderer) {
    const T = this.time, which = T.night ? 'night' : T === TIMES.sunset ? 'sunset' : 'day';
    const myScene = this.scene;
    himmelHdr(which).then((tex) => {
      if (this.scene !== myScene || this.disposed) return;
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(renderer);
      const rt = pmrem.fromEquirectangular(tex), env = rt.texture; this.envRT.push(rt);
      pmrem.dispose();
      const wet = this.weather !== 'clear';
      this.scene.environment = env;
      this.scene.environmentIntensity = (T.night ? 0.55 : which === 'sunset' ? 0.9 : 1.05) * (wet ? 0.75 : 1);
      this.photoEnv = true;
      // three r160 kennt scene.environmentIntensity noch nicht -> beim Abendrot das Umgebungslicht je Material dämpfen (Lack und Glas bleiben spiegelnd)
      if (which === 'sunset' && this.opts.scenery === 'follower') this.scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && m.metalness < 0.5 && m.envMapIntensity === 1) m.envMapIntensity = 0.4; });
    }).catch((e) => console.warn('Himmelsfoto nicht geladen', e));
  }

  // Wolkendecke: eine große Fläche hoch oben mit Rausch-Shader (wandert langsam mit dem Wind).
  // Dichte je nach Wetter; Farbe je nach Tageszeit; Unterseite dunkler, zur Sonne hin heller.
  #clouds() {
    const T = this.time, w = this.weather;
    const cover = { clear: 0.32, cloudy: 0.68, rain: 0.92, changing: 0.55 }[w] ?? 0.32;
    const lit = new THREE.Color(T.night ? '#28304a' : T === TIMES.sunset ? '#ffd6a8' : '#ffffff');
    const shade = new THREE.Color(T.night ? '#0c1020' : T === TIMES.sunset ? '#b88aa8' : w === 'rain' ? '#6f7780' : '#b5bfcc');
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      defines: { OCT: this.opts.cloudOctaves || 5 },
      uniforms: {
        uTime: { value: 0 }, uCover: { value: cover }, uLit: { value: lit }, uShade: { value: shade },
        uSun: { value: this.sunDir.clone() }, uCenter: { value: new THREE.Vector3() }, uAlpha: { value: T.night ? 0.55 : 0.95 },
      },
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform float uTime, uCover, uAlpha; uniform vec3 uLit, uShade, uSun, uCenter; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < OCT; i++) { v += a * n(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
        void main(){
          vec2 p = vW.xz / 1400.0 + vec2(uTime * 0.004, uTime * 0.0015);
          float d = fbm(p);
          float th = 0.72 - uCover * 0.45;
          float c = smoothstep(th, th + 0.2, d);
          float toSun = fbm(p + uSun.xz * 0.06);
          float light = clamp(0.55 + (d - toSun) * 3.0, 0.0, 1.0);
          vec3 col = mix(uShade, uLit, light * (1.0 - c * 0.35));
          float dist = length(vW.xz - uCenter.xz);
          float fade = 1.0 - smoothstep(2600.0, 5200.0, dist);
          gl_FragColor = vec4(col, c * fade * uAlpha);
        }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(11000, 11000), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(this.center.x, 650, this.center.z);
    m.renderOrder = -1;
    m.frustumCulled = false;
    this.clouds = m;
    this.scene.add(m);
  }

  get isNight() {
    return !!this.time.night;
  }

  // Himmels-Spiegelungen freigeben (sind je etwa 6 MB groß)
  envRT = [];
  dispose() { this.disposed = true; for (const r of this.envRT) r.dispose(); this.envRT = []; }

  #sky(renderer) {
    const T = this.time, wet = this.weather !== 'clear';
    const sky = new Sky();
    this.skyMesh = sky;
    sky.scale.setScalar(10000);
    const u = sky.material.uniforms;
    u.turbidity.value = wet ? 18 : T.turbidity;
    u.rayleigh.value = wet ? T.rayleigh * 0.4 : T.rayleigh;
    u.mieCoefficient.value = wet ? 0.02 : 0.004;
    u.mieDirectionalG.value = 0.85;
    this.sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - T.elevation), THREE.MathUtils.degToRad(T.azimuth));
    u.sunPosition.value.copy(this.sunDir);
    if (T.night) {
      // Nachthimmel: tiefes Blau-Schwarz, am Horizont warmer Schimmer (Flutlicht/Stadt), dazu der Mond.
      // (Der Tageshimmel-Shader sieht unter dem Horizont nur grau-braun aus.)
      const md = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 32), THREE.MathUtils.degToRad(T.azimuth + 160));
      this.moonDir = md;
      sky.material = new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        uniforms: { uMoon: { value: md }, uWet: { value: wet ? 1 : 0 } },
        vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p; gl_Position.z = gl_Position.w; }`,
        fragmentShader: `
          uniform vec3 uMoon; uniform float uWet; varying vec3 vD;
          void main(){
            vec3 d = normalize(vD);
            float e = d.y;
            vec3 zen = vec3(0.004, 0.008, 0.024), hor = vec3(0.03, 0.045, 0.09);
            vec3 col = mix(hor, zen, pow(clamp(e, 0.0, 1.0), 0.5));
            col += vec3(0.11, 0.07, 0.05) * exp(-max(e, 0.0) * 18.0);          // Lichtschein am Horizont
            float m = max(dot(d, uMoon), 0.0);
            col += vec3(0.5, 0.58, 0.75) * (pow(m, 40.0) * 0.06 + pow(m, 400.0) * 0.25) * (1.0 - uWet * 0.8);   // Mondhof
            float disk = smoothstep(0.99955, 0.99965, m);
            col = mix(col, vec3(1.6, 1.62, 1.55), disk * (1.0 - uWet));
            col = mix(col, vec3(0.05, 0.055, 0.07), uWet * 0.6);
            if (e < 0.0) col = mix(col, hor * 0.6, smoothstep(0.0, -0.1, e));
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }`,
      });
    }
    this.scene.add(sky);
    if (T.night) this.#stars();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.add(sky.clone());
    if (T.night) envScene.background = new THREE.Color('#1a2448');
    const rt = pmrem.fromScene(envScene); this.envRT.push(rt); pmrem.dispose();
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = T.env;
    const fog = new THREE.Color(T.fog);
    if (wet) fog.lerp(new THREE.Color('#7d8894'), T.night ? 0.15 : 0.6);
    this.scene.fog = new THREE.Fog(fog, wet ? RENDER.fogNear * 0.5 : RENDER.fogNear, wet ? RENDER.fogFar * 0.55 : RENDER.fogFar);
    if (T.night) this.scene.background = new THREE.Color('#050816');
    renderer.toneMappingExposure = T.exposure * (wet && !T.night ? 0.85 : 1);
  }

  #stars() {
    // Sterne unterschiedlich hell und leicht farbig (bläulich bis warm), zum Horizont hin weniger (Dunst)
    const n = this.weather === 'clear' ? 2600 : 500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().setFromSphericalCoords(4500, Math.acos(Math.random() * 0.92 + 0.08), Math.random() * Math.PI * 2);
      pos.set([v.x + this.center.x, v.y, v.z + this.center.z], i * 3);
      const b = Math.pow(Math.random(), 2.6) * (0.35 + 0.65 * v.y / 4500), t = Math.random();
      col.set([b * (0.8 + t * 0.25), b * 0.9, b * (1.05 - t * 0.25)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ vertexColors: true, size: 2.0, sizeAttenuation: false, fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.scene.add(this.stars);
  }

  #lights() {
    const T = this.time, wet = this.weather !== 'clear';
    const hemi = new THREE.HemisphereLight(T.hemi[0], T.hemi[1], T.hemi[2] * (wet ? 1.2 : 1));
    this.scene.add(hemi);
    this.hemi = hemi;
    const sun = new THREE.DirectionalLight(T.sun[0], T.sun[1] * (wet ? 0.35 : 1));
    sun.castShadow = RENDER.shadows;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera;
    c.left = c.bottom = -45;
    c.right = c.top = 45;
    c.near = 1;
    c.far = 400;
    sun.shadow.bias = -0.00012;   // mal 400 m Tiefe = 5 cm, mehr löst die Schatten sichtbar von den Füßen
    sun.shadow.normalBias = 0.03;
    this.sun = sun;
    this.scene.add(sun, sun.target);
    // Bei Nacht: weiches Flutlicht von oben, das dem Auto folgt
    if (T.night) {
      this.flood = new THREE.SpotLight('#eaf2ff', 900, 160, 0.9, 0.6, 1.4);
      this.scene.add(this.flood, this.flood.target);
    }
  }

  #ground() {
    // Boden passend zur Landschaft: Sand (Wüste), Beton (Stadt), sonst Rasen
    const kind = this.opts.scenery;
    if (kind === 'follower') return this.#sea();
    const tex = kind === 'desert' ? sandTexture() : kind === 'polar' ? snowTexture() : kind === 'city' || kind === 'harbor' ? concreteTexture() : grassTexture();
    const rep = kind === 'city' || kind === 'harbor' ? 400 : 160;
    tex.repeat.set(rep, rep);
    // In 100-m-Kacheln geteilt: riesige Dreiecke führen auf manchen Grafikchips (v. a. Handys)
    // zu ungenauer Tiefe – dann schimmert der Boden durch die Straße.
    const g = new THREE.PlaneGeometry(6000, 6000, 60, 60);
    g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
    if (this.opts.grass && kind !== 'desert' && kind !== 'city' && kind !== 'harbor' && kind !== 'polar') mat.color.set(this.opts.grass);
    // echte Fotos ersetzen den gemalten Boden (Schnee auf Ultra behält Verwehungen und Glitzern); auf Hoch malt RaceLife die Mähstreifen
    const fo = an();
    if (this.opts.ultra && (!fo || kind === 'polar')) realGround(mat, kind, fo && relief());
    if (fo) boden(mat, kind, { ultra: !!this.opts.ultra, streifen: !this.opts.photo });
    const ground = new THREE.Mesh(g, mat);
    ground.name = 'Ground';
    ground.position.copy(this.center).setY(-0.02);
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  // Follower City: statt Wiese ein großes Meer mit Wellen (die Inseln kommen aus Blender)
  #sea() {
    const g = new THREE.PlaneGeometry(6000, 6000, 60, 60);
    g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: '#1f6f9a', roughness: 0.15, metalness: 0.2 });
    const uni = { uTime: { value: 0 } };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uni.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;\nuniform float uTime;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float w1 = sin(vWp.x * 0.09 + uTime * 1.3) * cos(vWp.z * 0.07 - uTime * 0.9);
          float w2 = sin(vWp.x * 0.31 - uTime * 2.1 + vWp.z * 0.23);
          vec3 wn = normalize(vec3(w1 * 0.12 + w2 * 0.05, 1.0, w2 * 0.08 - w1 * 0.06));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);`);
    };
    this.seaTime = uni.uTime;
    const sea = new THREE.Mesh(g, mat);
    sea.position.copy(this.center).setY(-0.9);
    sea.receiveShadow = true;
    this.scene.add(sea);
  }

  // Hügelkette rund um die Strecke
  // Ultra: echte Bergketten statt flacher Silhouetten – Grate und Täler aus Rauschen, Sonnenlicht von der Seite
  // (eine Flanke hell, eine im Schatten), Wald unten, Fels oben, Schnee auf hohen Gipfeln, Dunst in der Ferne.
  #hillsUltra() {
    const segA = 540, segV = 14, R = 1450;
    const hs = this.opts.hillHeight ?? 1;
    const dim = this.time.night ? 0.12 : this.time === TIMES.sunset ? 0.7 : this.weather === 'rain' ? 0.72 : 1;
    const near = new THREE.Color(this.opts.hillNear || '#55784a'), far = new THREE.Color(this.opts.hillFar || '#9fb3c8');
    const fogC = new THREE.Color(this.time.fog);
    const n1 = (a, k) => Math.sin(a * 3 + k) * 0.5 + Math.sin(a * 7.3 + k * 2.1) * 0.28 + Math.sin(a * 17.1 + k * 0.7) * 0.13 + Math.sin(a * 41.7 + k) * 0.06 + Math.sin(a * 97.3 + k * 3) * 0.03;
    const group = new THREE.Group();
    group.name = 'Hills';
    const fo = an();   // Fotos für Fels, Moos und Schnee auf den Hängen
    for (let ring = 0; ring < 3; ring++) {
      const pos = [], idx = [], uvh = [];
      const radius = R + ring * 420;
      for (let i = 0; i <= segA; i++) {
        const a = (i / segA) * Math.PI * 2;
        const peak = Math.max(30, (95 + ring * 85 + 95 * n1(a, ring * 1.7)) * hs);
        for (let v = 0; v <= segV; v++) {
          const t = v / segV;
          // Profil: unten breit, oben schmaler Grat; Grat leicht gezackt
          const y = -6 + peak * Math.pow(t, 0.85) * (1 + Math.sin(a * 211 + v) * 0.004 * t);
          const r = radius + (1 - t) * (-260 - ring * 60) + Math.sin(a * 23 + t * 5) * 18;
          pos.push(this.center.x + Math.cos(a) * r, y, this.center.z + Math.sin(a) * r);
          uvh.push(y / Math.max(1, 330 * hs), ring);
          if (i > 0 && v > 0) {
            const b = i * (segV + 1) + v, p = (i - 1) * (segV + 1) + v;
            idx.push(p - 1, b - 1, p, b - 1, b, p);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aH', new THREE.Float32BufferAttribute(uvh, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const base = near.clone().lerp(far, ring / 2);
      const mat = new THREE.ShaderMaterial({
        side: THREE.DoubleSide, fog: false, defines: this.opts.mittel ? { SPAR: 1 } : {},
        uniforms: {
          uBase: { value: base }, uFog: { value: fogC }, uSun: { value: this.sunDir.clone() }, uDim: { value: dim },
          uHaze: { value: this.opts.mittel ? 0.1 + ring * 0.17 : 0.18 + ring * 0.27 }, uSnow: { value: this.opts.scenery === 'polar' ? 2 : this.opts.snow ? 1 : 0 }, uArid: { value: this.opts.scenery === 'desert' ? 1 : 0 }, uCenter: { value: this.center.clone() },
        },
        vertexShader: `attribute vec2 aH; varying vec2 vH; varying vec3 vW, vN;
          void main() { vH = aH; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform vec3 uBase, uFog, uSun, uCenter; uniform float uDim, uHaze, uSnow, uArid; varying vec2 vH; varying vec3 vW, vN;${fo ? fotoGlsl('f1') : ''}
          float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
          #ifdef SPAR
          float fbm(vec2 p) { return nz(p) * 0.6 + nz(p * 2.07) * 0.34 + 0.03; }
          float fb2(vec2 p) { return nz(p * 1.25) * 0.86 + 0.07; }
          #else
          float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += nz(p) * a; p *= 2.07; a *= 0.5; } return s + 0.03; }
          float fb2(vec2 p) { return nz(p) * 0.62 + nz(p * 2.07 + 5.3) * 0.38; }
          #endif
          void main() {
            // Flächen-Normale aus der Geometrie + feine Rinnen/Grate aus Rauschen
            // weiche Normale (keine Facetten-Streifen); Rückseite zur Kamera drehen
            vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
            vec2 q = vec2(atan(vW.z - uCenter.z, vW.x - uCenter.x) * 260.0, vW.y * 0.09);
            // Erosionsrinnen: senkrecht gestreckt (Wasser läuft den Hang hinunter)
            // (Maßstab: q.x 1 ≈ 5,6 m, q.y 1 ≈ 11 m – Rinnen ~60 m breit, Grate ~30 m: aus 1,5 km gut sichtbar, ohne zu flimmern)
            float gul = fbm(q * vec2(0.09, 0.06));
            float rid = 1.0 - abs(fb2(q * vec2(0.19, 0.09) + 4.0) * 2.0 - 1.0);   // scharfe Grate
            n = normalize(n + vec3(gul - 0.5, 0.0, rid - 0.5) * 0.7);
            float sun = clamp(dot(n, normalize(uSun)) * 0.6 + 0.55, 0.25, 1.25);
            float h = vH.x;
            // Wald: viele einzelne Baumkronen (helle Kuppen, dunkle Lücken), Lichtungen dazwischen
            float crowns = fb2(q * vec2(0.9, 0.55)) * 0.6 + fb2(q * vec2(0.3, 0.2) + 2.0) * 0.4;   // Baumgruppen statt Einzelbäume (Einzelbäume < 1 Pixel)
            float glade = smoothstep(0.58, 0.68, fb2(q * vec2(0.06, 0.05) + 9.0));
            vec3 forest = uBase * vec3(0.5, 0.68, 0.5) * (0.55 + crowns * 0.75);
            forest = mix(forest, uBase * vec3(0.95, 1.0, 0.72), glade * 0.6);
            // Fels mit leichten Gesteinsschichten (schräg liegende Bänder) + Flecken
            float strata = sin(vW.y * 0.11 + gul * 6.0) * 0.5 + 0.5;
            // (Fels etwas dunkler als früher: helle Gipfel wirkten aus der Ferne wie eine weiße Nebelwand)
            vec3 rock = mix(vec3(0.33, 0.33, 0.35), vec3(0.5, 0.47, 0.43), fb2(q * vec2(0.4, 0.3)) * 0.7 + strata * 0.3);
            // Baumgrenze in echten Metern: niedrige grüne Hügel sind bis oben bewaldet (grauer Fels auf 250-m-Hügeln
            // sah aus der Ferne wie ein Nebelschleier aus), nur echte Berge bekommen Felsgipfel
            float rockK = smoothstep(260.0, 460.0, vW.y + (gul - 0.5) * 140.0);
            if (uArid > 0.5) {
              // Wüste: kein Wald – Sandhänge unten, roter Sandstein mit Schichten oben (wie die Tafelberge)
              forest = uBase * (0.82 + crowns * 0.22);
              vec3 sandstone = mix(vec3(0.55, 0.3, 0.19), vec3(0.78, 0.52, 0.34), strata * 0.7 + fb2(q * vec2(0.4, 0.3)) * 0.3);
              rock = sandstone * (0.85 + rid * 0.2);
              rockK = smoothstep(0.22, 0.5, h + (gul - 0.5) * 0.3);
            }
            vec3 c = mix(forest, rock, rockK);
            // Schnee bleibt in den Rinnen länger liegen als auf den Graten
            float snowK = uSnow * smoothstep(0.5, 0.6, h + (gul - 0.5) * 0.35 - rid * 0.08);
            c = mix(c, vec3(0.93, 0.95, 1.0), snowK);
            if (uSnow > 1.5) {   // Polar: alles verschneit, dunkler Fels an steilen Graten, unten Nadelwald
              vec3 sn = mix(vec3(0.62, 0.72, 0.9), vec3(0.96, 0.98, 1.0), smoothstep(0.3, 0.7, gul));
              vec3 fe = mix(vec3(0.2, 0.23, 0.3), vec3(0.4, 0.42, 0.48), strata * 0.5 + crowns * 0.5);
              float fk = nz(q * vec2(0.55, 0.16) + 3.0) * 0.45 + nz(q * vec2(1.6, 0.4)) * 0.3 + nz(q * vec2(0.13, 0.1) + 7.0) * 0.45;   // schmale, senkrechte Felsrippen
              c = mix(sn, fe, smoothstep(0.7, 0.86, fk + (h - 0.4) * 0.12) * 0.85);
              c = mix(c, vec3(0.13, 0.22, 0.22) * (0.6 + crowns * 0.8), smoothstep(0.24, 0.1, h + (gul - 0.5) * 0.25) * smoothstep(0.3, 0.5, crowns + glade * 0.2) * 0.85);
            }
            ${fo ? `if (uFA > 0.5) {   // Foto rund um den Ring gelegt (60 Bilder), ein Zugriff: vorher wählen, welches
              vec2 o = vW.xz - uCenter.xz; float R = length(o), s = 1450.0 / R; vec2 t = vec2(-o.y, o.x) / R; vec3 dx = dFdx(vW), dy = dFdy(vW);
              fotoQ(vec2(atan(o.y, o.x) * 1450.0, vW.y * 1.7), vec2(dot(t, dx.xz) * s, dx.y * 1.7), vec2(dot(t, dy.xz) * s, dy.y * 1.7), vec3(t.x, 0.0, t.y), vec3(0.0, 1.0, 0.0));
              int l = uSnow > 1.5 ? (c.r + c.g < 1.15 ? ${L('fels')} : ${L('schnee')}) : snowK > 0.5 ? ${L('schnee')} : uArid > 0.5 || rockK > 0.5 ? ${L('fels')} : ${L('felsmoos')};
              c = fotoNatur(c, l, 151.844, 0.85, 1.0); ${relief() ? 'n = normalize(n + fWN); sun = clamp(dot(n, normalize(uSun)) * 0.6 + 0.55, 0.25, 1.25);' : ''}
            }` : ''}
            c *= sun * uDim;
            // Luftperspektive: je weiter weg und je höher, desto mehr Dunst
            c = mix(c, uFog * uDim * 1.05, clamp(uHaze + h * 0.15, 0.0, 0.92));
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      });
      if (fo) fotoEinbau(mat, 'f1', { glanz: false });
      const m = new THREE.Mesh(g, mat);
      m.name = 'Hills';
      group.add(m);
    }
    this.scene.add(group);
    this.hillGroup = group;
  }

  #hills() {
    if (this.opts.ultra || this.opts.photo || this.opts.mittel) return this.#hillsUltra();   // ab Mittel echte Berge (Mittel mit sparsamem Shader)
    const seg = 180, R = 1500;
    const pos = [], col = [], idx = [];
    const near = new THREE.Color(this.opts.hillNear || '#6f9a63'), far = new THREE.Color(this.opts.hillFar || '#a9bfd4');
    const dim = this.time.night ? 0.12 : this.time === TIMES.sunset ? 0.65 : this.weather === 'rain' ? 0.7 : 1;
    const tint = new THREE.Color(this.time.fog);
    for (let ring = 0; ring < 3; ring++) {
      const radius = R + ring * 350;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const hs = this.opts.hillHeight ?? 1;
        const h = (60 + ring * 70 + 70 * Math.sin(a * 3 + ring) + 45 * Math.sin(a * 7 + ring * 2) + 20 * Math.sin(a * 17)) * hs;
        const x = this.center.x + Math.cos(a) * radius, z = this.center.z + Math.sin(a) * radius;
        const c = near.clone().lerp(far, ring / 2).multiplyScalar(dim).lerp(tint, this.time.night ? 0.1 : 0.15);
        pos.push(x, -5, z, x, Math.max(20, h), z);
        const topC = c.clone().offsetHSL(0, -0.05, 0.05);
        if (this.opts.snow) topC.lerp(new THREE.Color('#f2f6ff').multiplyScalar(dim), THREE.MathUtils.smoothstep(h, 330 * (this.opts.hillHeight ?? 1) * 0.55, 330 * (this.opts.hillHeight ?? 1) * 0.8));   // Schneegipfel
        col.push(...c.clone().offsetHSL(0, 0, -0.08).toArray(), ...topC.toArray());
        if (i > 0) {
          const b = ring * (seg + 1) * 2 + (i - 1) * 2;
          idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
    this.scene.add(m);
  }

  // Regen: Tropfen fallen in einem Kasten um die Kamera
  // Regen setzt mitten im Rennen ein ("Wechselhaft"): Tropfen langsam einblenden, Licht dunkler, Nebel dichter
  startRain(fade = 6) {
    if (this.rain) return;
    this.dryState = { sun: this.sun.intensity, fogNear: this.scene.fog.near, fogFar: this.scene.fog.far, fogCol: this.scene.fog.color.clone(), cover: this.cloudTarget };
    this.#rain();
    this.rain.material.opacity = 0;
    this.cloudTarget = 0.92;
    this.rainFade = { t: 0, dur: fade, sun: this.sun.intensity, fogNear: this.scene.fog.near, fogFar: this.scene.fog.far, fogCol: this.scene.fog.color.clone() };
    this.weather = 'rain';
  }

  // Regen hört auf: Licht und Sicht kommen langsam zurück
  stopRain(fade = 10) {
    if (!this.rain || !this.dryState) return;
    this.dryFade = { t: 0, dur: fade, from: { sun: this.sun.intensity, fogNear: this.scene.fog.near, fogFar: this.scene.fog.far, fogCol: this.scene.fog.color.clone(), op: this.rain.material.opacity } };
    this.rainFade = null;
    this.cloudTarget = 0.5;
    this.weather = 'cloudy';
  }

  #dryFadeStep(dt) {
    const f = this.dryFade;
    if (!f) return;
    f.t = Math.min(f.dur, f.t + dt);
    const k = f.t / f.dur, d = this.dryState, a = f.from;
    this.rain.material.opacity = a.op * (1 - k);
    this.sun.intensity = a.sun + (d.sun - a.sun) * k;
    this.scene.fog.near = a.fogNear + (d.fogNear - a.fogNear) * k;
    this.scene.fog.far = a.fogFar + (d.fogFar - a.fogFar) * k;
    this.scene.fog.color.copy(a.fogCol).lerp(d.fogCol, k);
    if (k >= 1) {
      this.dryFade = null;
      this.rain.parent?.remove(this.rain);
      this.rain.geometry?.dispose();
      this.rain = null;
    }
  }

  #rainFadeStep(dt) {
    this.#dryFadeStep(dt);
    const f = this.rainFade;
    if (!f) return;
    f.t = Math.min(f.dur, f.t + dt);
    const k = f.t / f.dur;
    this.rain.material.opacity = 0.35 * k;
    this.sun.intensity = f.sun * (1 - 0.6 * k);
    this.scene.fog.near = f.fogNear * (1 - 0.5 * k);
    this.scene.fog.far = f.fogFar * (1 - 0.45 * k);
    this.scene.fog.color.copy(f.fogCol).lerp(new THREE.Color('#7d8894'), this.isNight ? 0.15 * k : 0.6 * k);
    if (k >= 1) this.rainFade = null;
  }

  #rain() {
    // Jeder Tropfen zweimal (60 m versetzt), damit das Weiterschieben nahtlos ist
    const n = 3000, pos = new Float32Array(n * 12);
    for (let i = 0; i < n; i++) {
      const x = (Math.random() - 0.5) * 140, y = Math.random() * 60, z = (Math.random() - 0.5) * 140;
      pos.set([x, y, z, x + 0.05, y - 0.9, z, x, y + 60, z, x + 0.05, y + 59.1, z], i * 12);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#c8d6ea', transparent: true, opacity: 0.35, fog: false }));
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
    this.rainT = 0;
  }

  // Schatten-Licht und Effekte folgen dem Spieler-Auto / der Kamera
  follow(target, camera, dt = 0.016) {
    if (this.seaTime) this.seaTime.value += dt;
    this.sun.position.copy(target).addScaledVector(this.sunDir.y > 0.05 ? this.sunDir : new THREE.Vector3(0.3, 1, 0.2).normalize(), 200);
    this.sun.target.position.copy(target);
    if (this.flood) {
      this.flood.position.set(target.x + 10, 55, target.z + 10);
      this.flood.target.position.copy(target);
    }
    this.#rainFadeStep(dt);
    if (this.clouds) {
      const u = this.clouds.material.uniforms;
      u.uTime.value += dt;
      this.clouds.position.x = target.x; this.clouds.position.z = target.z;
      u.uCenter.value.copy(target);
      if (this.cloudTarget != null) u.uCover.value += (this.cloudTarget - u.uCover.value) * Math.min(1, dt * 0.3);
    }
    if (this.rain && camera) {
      this.rainT = (this.rainT + dt * 38) % 60;
      this.rain.position.set(camera.position.x, camera.position.y - 50 - this.rainT, camera.position.z);
    }
  }
}
