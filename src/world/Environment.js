import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { grassTexture, sandTexture, snowTexture, concreteTexture } from '../utils/textures.js?v=20261219113341';
import { RENDER } from '../config.js?v=20261219113341';

const hdriCache = {};   // Himmelsfotos nur einmal laden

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
    this.opts = opts;
    this.sunDir = new THREE.Vector3();
    this.#sky(renderer);
    this.#lights();
    this.#ground();
    this.#hills();
    this.#clouds();
    if (this.weather === 'rain') this.#rain();
    if (opts.ultra) this.#photoSky(renderer);
  }

  // Ultra: echtes Himmelsfoto (HDRI, Poly Haven, CC0) als Licht- und Spiegelquelle.
  // Lack, Fenster und Chrom spiegeln dann echte Wolken – der größte Schritt weg vom "3D-Programm"-Look.
  #photoSky(renderer) {
    const T = this.time, which = T.night ? 'night' : T === TIMES.sunset ? 'sunset' : 'day';
    const myScene = this.scene;
    hdriCache[which] ||= import(`../../assets/hdri/${which}.hdr.js`).then(async (m) => {
      const bin = Uint8Array.from(atob(m.default), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bin]));
      try { return await new RGBELoader().loadAsync(url); } finally { URL.revokeObjectURL(url); }
    });
    hdriCache[which].then((tex) => {
      if (this.scene !== myScene || this.disposed) return;
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(renderer);
      const env = pmrem.fromEquirectangular(tex).texture;
      pmrem.dispose();
      const wet = this.weather !== 'clear';
      this.scene.environment = env;
      this.scene.environmentIntensity = (T.night ? 0.55 : which === 'sunset' ? 0.9 : 1.05) * (wet ? 0.75 : 1);
      this.photoEnv = true;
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

  #sky(renderer) {
    const T = this.time, wet = this.weather !== 'clear';
    const sky = new Sky();
    sky.scale.setScalar(10000);
    const u = sky.material.uniforms;
    u.turbidity.value = wet ? 18 : T.turbidity;
    u.rayleigh.value = wet ? T.rayleigh * 0.4 : T.rayleigh;
    u.mieCoefficient.value = wet ? 0.02 : 0.004;
    u.mieDirectionalG.value = 0.85;
    this.sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - T.elevation), THREE.MathUtils.degToRad(T.azimuth));
    u.sunPosition.value.copy(this.sunDir);
    this.scene.add(sky);
    if (T.night) this.#stars();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.add(sky.clone());
    if (T.night) envScene.background = new THREE.Color('#1a2448');
    this.scene.environment = pmrem.fromScene(envScene).texture;
    this.scene.environmentIntensity = T.env;
    const fog = new THREE.Color(T.fog);
    if (wet) fog.lerp(new THREE.Color('#7d8894'), T.night ? 0.15 : 0.6);
    this.scene.fog = new THREE.Fog(fog, wet ? RENDER.fogNear * 0.5 : RENDER.fogNear, wet ? RENDER.fogFar * 0.55 : RENDER.fogFar);
    if (T.night) this.scene.background = new THREE.Color('#050816');
    renderer.toneMappingExposure = T.exposure * (wet && !T.night ? 0.85 : 1);
  }

  #stars() {
    const n = 1500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().setFromSphericalCoords(4500, Math.random() * Math.PI * 0.45, Math.random() * Math.PI * 2);
      pos.set([v.x + this.center.x, v.y, v.z + this.center.z], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, fog: false })));
  }

  #lights() {
    const T = this.time, wet = this.weather !== 'clear';
    const hemi = new THREE.HemisphereLight(T.hemi[0], T.hemi[1], T.hemi[2] * (wet ? 1.2 : 1));
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(T.sun[0], T.sun[1] * (wet ? 0.35 : 1));
    sun.castShadow = RENDER.shadows;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera;
    c.left = c.bottom = -45;
    c.right = c.top = 45;
    c.near = 1;
    c.far = 400;
    sun.shadow.bias = -0.0004;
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
    const ground = new THREE.Mesh(g, mat);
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
  #hills() {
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
