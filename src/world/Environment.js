import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { grassTexture, sandTexture, concreteTexture } from '../utils/textures.js';
import { RENDER } from '../config.js';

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
    if (this.weather === 'rain') this.#rain();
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
    const tex = kind === 'desert' ? sandTexture() : kind === 'city' || kind === 'harbor' ? concreteTexture() : grassTexture();
    const rep = kind === 'city' || kind === 'harbor' ? 400 : 160;
    tex.repeat.set(rep, rep);
    const g = new THREE.PlaneGeometry(6000, 6000);
    g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
    if (this.opts.grass && kind !== 'desert' && kind !== 'city' && kind !== 'harbor') mat.color.set(this.opts.grass);
    const ground = new THREE.Mesh(g, mat);
    ground.position.copy(this.center).setY(-0.02);
    ground.receiveShadow = true;
    this.scene.add(ground);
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
    this.#rain();
    this.rain.material.opacity = 0;
    this.rainFade = { t: 0, dur: fade, sun: this.sun.intensity, fogNear: this.scene.fog.near, fogFar: this.scene.fog.far, fogCol: this.scene.fog.color.clone() };
    this.weather = 'rain';
  }

  #rainFadeStep(dt) {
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
    this.sun.position.copy(target).addScaledVector(this.sunDir.y > 0.05 ? this.sunDir : new THREE.Vector3(0.3, 1, 0.2).normalize(), 200);
    this.sun.target.position.copy(target);
    if (this.flood) {
      this.flood.position.set(target.x + 10, 55, target.z + 10);
      this.flood.target.position.copy(target);
    }
    this.#rainFadeStep(dt);
    if (this.rain && camera) {
      this.rainT = (this.rainT + dt * 38) % 60;
      this.rain.position.set(camera.position.x, camera.position.y - 50 - this.rainT, camera.position.z);
    }
  }
}
