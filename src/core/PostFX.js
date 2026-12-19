import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

// Ultra-Grafik: Nachbearbeitung nach dem Rendern.
// - Bloom: helle Stellen (Sonne, Neon, Lichter, Funken) strahlen weich aus
// - Kantenglättung über einen Multisample-Puffer (sonst wären Kanten mit Nachbearbeitung pixelig)
// - Vignette + leichte Farbkorrektur wie bei einer TV-Kamera
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uVignette: { value: 0.28 }, uSat: { value: 1.08 },
    uSpeed: { value: 0 }, uRain: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1.7 }, uHaze: { value: 0 },
    uSun: { value: new THREE.Vector2(0.5, 0.8) }, uSunK: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uVignette, uSat, uSpeed, uRain, uTime, uAspect, uHaze, uSunK; uniform vec2 uSun; varying vec2 vUv;
    float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    // Regentropfen auf der Kameralinse: Raster aus Zellen, in jeder ein Tropfen, der langsam herunterläuft
    vec2 drops(vec2 uv, float t, float scale){
      vec2 a = vec2(uAspect, 1.0);
      vec2 st = uv * a * scale;
      vec2 id = floor(st);
      float n = h21(id);
      st.y += t * (0.05 + n * 0.12);            // Tropfen rutschen
      id = floor(st);
      vec2 f = fract(st) - 0.5;
      float r = h21(id + 7.1);
      vec2 c = vec2((r - 0.5) * 0.6, (h21(id + 3.3) - 0.5) * 0.6);
      float life = fract(t * 0.15 + r);         // Tropfen kommen und verschwinden
      float rad = 0.12 + 0.18 * r;
      float d = length((f - c) * vec2(1.0, 1.25));
      float m = smoothstep(rad, rad * 0.55, d) * smoothstep(1.0, 0.7, life) * step(0.62, r);
      return (f - c) * m * 0.9;
    }
    void main(){
      vec2 uv = vUv;
      // Regen auf der Linse: Bild hinter den Tropfen wird verzerrt (wie durch eine kleine Linse)
      if (uRain > 0.01) {
        vec2 o = drops(uv, uTime, 9.0) + drops(uv * 1.7 + 3.1, uTime * 1.3, 9.0) * 0.6;
        uv -= o * 0.035 * uRain;
      }
      // Hitzeflimmern über heißem Asphalt (Wüste): nur im Streifen um den Horizont
      if (uHaze > 0.01) {
        float band = smoothstep(0.36, 0.5, uv.y) * smoothstep(0.66, 0.52, uv.y);
        uv.x += sin(uv.y * 260.0 + uTime * 7.0) * 0.0013 * band * uHaze;
        uv.y += cos(uv.x * 190.0 + uTime * 5.0) * 0.0007 * band * uHaze;
      }
      vec2 dc = uv - 0.5;
      // Bewegungsunschärfe bei hohem Tempo: Bildränder werden zur Mitte hin verwischt
      vec4 c;
      if (uSpeed > 0.01) {
        float edge = smoothstep(0.04, 0.32, dot(dc, dc));
        vec2 stepv = dc * 0.018 * uSpeed * edge;
        c = vec4(0.0);
        for (int i = 0; i < 8; i++) c += texture2D(tDiffuse, uv - stepv * float(i));
        c /= 8.0;
      } else c = texture2D(tDiffuse, uv);
      // Sonnenstrahlen: helle Stellen nahe der Sonne werden zur Sonne hin verschmiert.
      // Was davor steht (Tribünen, Bäume, Autos), wirft so sichtbare Lichtstrahlen.
      if (uSunK > 0.01) {
        vec2 dir = (uSun - uv) / 30.0;
        vec2 p = uv;
        float acc = 0.0, w = 1.0;
        for (int i = 0; i < 30; i++) {
          p += dir;
          vec3 sc = texture2D(tDiffuse, clamp(p, 0.001, 0.999)).rgb;
          float near = smoothstep(0.42, 0.0, length((p - uSun) * vec2(uAspect, 1.0)));
          acc += max(0.0, dot(sc, vec3(0.3, 0.59, 0.11)) - 0.78) * near * w;
          w *= 0.955;
        }
        c.rgb += vec3(1.0, 0.86, 0.64) * acc * 0.075 * uSunK;
      }
      // leichte Farbsäume am Bildrand (echte Objektive)
      // Nachschärfen (wie eine scharfe Kamera-Linse)
      vec2 px = vec2(1.0 / (720.0 * uAspect), 1.0 / 720.0);
      vec3 blur = (texture2D(tDiffuse, uv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(px.x, 0.0)).rgb
                 + texture2D(tDiffuse, uv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, uv - vec2(0.0, px.y)).rgb) * 0.25;
      c.rgb += (c.rgb - blur) * 0.35;
      // Anamorphe Lichtstreifen: sehr helle Lichter ziehen waagerechte Streifen (Kino-Look)
      vec3 streak = vec3(0.0);
      for (int i = 1; i <= 10; i++) {
        float o = float(i) * 0.012;
        vec3 a = texture2D(tDiffuse, uv + vec2(o, 0.0)).rgb, b = texture2D(tDiffuse, uv - vec2(o, 0.0)).rgb;
        streak += (max(a - 0.92, 0.0) + max(b - 0.92, 0.0)) * (1.0 - float(i) / 11.0);
      }
      c.rgb += streak * vec3(0.55, 0.75, 1.0) * 0.22;
      float ca = dot(dc, dc) * 0.006;
      c.r = mix(c.r, texture2D(tDiffuse, uv + dc * ca).r, 0.6);
      c.b = mix(c.b, texture2D(tDiffuse, uv - dc * ca).b, 0.6);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, uSat);
      // filmische Kurve: tiefere Schatten, weiche Lichter, leicht warme Mitten
      c.rgb = clamp(c.rgb, 0.0, 1.0);
      c.rgb = c.rgb * c.rgb * (3.0 - 2.0 * c.rgb) * 0.35 + c.rgb * 0.65;
      c.rgb *= vec3(1.02, 1.0, 0.97);
      c.rgb *= 1.0 - uVignette * smoothstep(0.25, 0.85, dot(dc, dc) * 2.2);
      // feines Filmkorn
      c.rgb += (h21(uv * 1000.0 + fract(uTime * 13.0)) - 0.5) * 0.018;
      gl_FragColor = c;
    }`,
};

export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.camera = camera;
    this.composer = new EffectComposer(renderer, target);
    this.renderPass = new RenderPass(scene, camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.42, 0.55, 0.86);
    this.composer.addPass(this.renderPass);
    // Umgebungsverdeckung (GTAO): weiche, dunkle Schatten in Ecken, unter dem Auto, an Tribünen und Wänden.
    // Himmel, Wolken, Regen und Durchsichtiges werden dabei ausgeblendet (sonst gibt es Bildfehler am Himmel).
    this.ao = new GTAOPass(scene, camera, size.x, size.y);
    this.ao.blendIntensity = 0.9;
    this.ao.updateGtaoMaterial({ radius: 1.4, distanceExponent: 1.6, thickness: 2.5, scale: 1.1, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    const aoRender = this.ao.render.bind(this.ao);
    this.ao.render = (...a) => {
      const hidden = this.#aoHidden();
      for (const o of hidden) o.visible = false;
      try { aoRender(...a); } finally { for (const o of hidden) o.visible = true; }
    };
    this.composer.addPass(this.ao);
    this.composer.addPass(this.bloom);
    // Tiefenunschärfe wie bei einer Kamera (Menü, Kameraflug, Fotomodus)
    this.bokeh = new BokehPass(scene, camera, { focus: 8, aperture: 0.0016, maxblur: 0.009 });
    this.bokeh.enabled = false;
    this.composer.addPass(this.bokeh);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPassLite(GradeShader);
    this.composer.addPass(this.grade);
  }

  // focus = Abstand zur scharfen Stelle (m) oder null = aus
  setDof(focus) {
    this.bokeh.enabled = focus != null;
    if (focus != null) this.bokeh.uniforms.focus.value += (focus - this.bokeh.uniforms.focus.value) * 0.2;
  }

  // Dinge, die keine Verdeckung werfen/bekommen sollen (einmal pro Szene gesammelt, alle 2 s aufgefrischt)
  #aoHidden() {
    const now = performance.now();
    if (this.aoList && this.aoScene === this.renderPass.scene && now - this.aoT < 2000) return this.aoList;
    this.aoScene = this.renderPass.scene; this.aoT = now;
    const list = [];
    this.aoScene.traverse((o) => {
      if (!o.visible) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (o.isPoints || o.isSprite || o.isLine || (m && (m.transparent || m.isShaderMaterial || m.depthWrite === false)) || /sky|cloud|rain/i.test(o.name || '')) list.push(o);
    });
    return (this.aoList = list);
  }

  setScene(scene, camera) {
    if (this.ao) { this.ao.scene = scene; this.ao.camera = camera; }
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    this.camera = camera;
    this.bokeh.scene = scene; this.bokeh.camera = camera;
  }

  setNight(night) {
    // Tag: nur die Sonne und sehr helle Stellen strahlen; Nacht: Neon und Lichter
    // Tag: der Himmel ist im HDR-Bild sehr hell – eine niedrige Schwelle legt sonst einen milchigen Schleier
    // über alles. Darum tagsüber nur die wirklich grellen Stellen (Sonne, Glanzlichter auf Lack/Chrom).
    this.bloom.strength = night ? 0.55 : 0.16;
    this.bloom.radius = night ? 0.5 : 0.2;
    this.bloom.threshold = night ? 0.9 : 6.0;
  }

  resize() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.composer.setPixelRatio(1);
    this.composer.setSize(size.x, size.y);
    this.ao?.setSize(size.x, size.y);
  }

  // speed: 0..1 (Tempo), rain: 0..1 (Tropfen auf der Linse)
  render(dt, speed = 0, rain = 0, haze = 0, sun = null) {
    const u = this.grade.uniforms;
    const sk = sun ? sun.k : 0;
    if (sun) u.uSun.value.set(sun.x, sun.y);
    u.uSunK.value += (sk - u.uSunK.value) * Math.min(1, dt * 3);
    u.uHaze.value = haze;
    u.uTime.value += dt;
    u.uSpeed.value += (speed - u.uSpeed.value) * Math.min(1, dt * 4);
    u.uRain.value += (rain - u.uRain.value) * Math.min(1, dt * 0.8);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    u.uAspect.value = size.x / Math.max(1, size.y);
    this.composer.render(dt);
  }

  dispose() {
    this.composer.dispose();
  }
}

// Kleiner eigener Shader-Pass (spart den Import von ShaderPass + CopyShader)
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
class ShaderPassLite extends Pass {
  constructor(shader) {
    super();
    this.uniforms = THREE.UniformsUtils.clone(shader.uniforms);
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: shader.vertexShader, fragmentShader: shader.fragmentShader, depthTest: false, depthWrite: false });
    this.fsQuad = new FullScreenQuad(this.material);
  }
  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.fsQuad.render(renderer);
  }
  dispose() { this.material.dispose(); this.fsQuad.dispose(); }
}
