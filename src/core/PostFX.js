import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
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
    uSun: { value: new THREE.Vector2(0.5, 0.8) }, uSunK: { value: 0 }, uStreak: { value: 0 }, tDirt: { value: null },
    // Hitzeflimmern hinter Auspuffen: (x, y, Radius) im Bild, Stärke
    uHeatA: { value: new THREE.Vector4(0, 0, 0.01, 0) }, uHeatB: { value: new THREE.Vector4(0, 0, 0.01, 0) },
    // Tiefe der Szene: Tempo-Unschärfe nur für Nahes (Ferne/Himmel/Sterne bleiben scharf wie bei echter Kamera)
    tDepth: { value: null }, uNear: { value: 0.3 }, uFar: { value: 12000 }, uHasDepth: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDepth; uniform float uNear, uFar, uHasDepth;
    uniform sampler2D tDiffuse, tDirt; uniform float uVignette, uSat, uSpeed, uRain, uTime, uAspect, uHaze, uSunK, uStreak; uniform vec2 uSun; uniform vec4 uHeatA, uHeatB; varying vec2 vUv;
    // heiße Abgase: flimmernde Luft über/hinter dem Auspuff (nach oben ausgezogen)
    vec2 heat(vec2 uv, vec4 h, float t) {
      if (h.w < 0.01) return vec2(0.0);
      vec2 d = (uv - h.xy) / h.z; d.x *= uAspect; d.y -= 1.2;           // Wolke sitzt über dem Heck (nicht auf dem Auto)
      float w = exp(-(d.x * d.x * 2.5 + d.y * d.y * 1.2)) * h.w;
      // feines, schnelles Flirren statt großer Wellen
      return vec2(sin(uv.y * 1400.0 + t * 31.0), cos(uv.x * 1100.0 + t * 23.0)) * h.z * 0.012 * w;
    }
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
        if (uHasDepth > 0.5) {                                    // nur Fernes flimmert (Autos/Mauern in der Nähe bleiben ruhig)
          float hd = texture2D(tDepth, uv).x;
          band *= smoothstep(40.0, 90.0, uNear * uFar / (uFar - hd * (uFar - uNear)));
        }
        uv.x += sin(uv.y * 260.0 + uTime * 7.0) * 0.0013 * band * uHaze;
        uv.y += cos(uv.x * 190.0 + uTime * 5.0) * 0.0007 * band * uHaze;
      }
      uv += heat(uv, uHeatA, uTime) + heat(uv, uHeatB, uTime);
      vec2 dc = uv - 0.5;
      // Bewegungsunschärfe bei hohem Tempo: Bildränder werden zur Mitte hin verwischt
      vec4 c;
      float edge = smoothstep(0.04, 0.32, dot(dc, dc));
      if (uHasDepth > 0.5 && uSpeed > 0.01) {
        float d = texture2D(tDepth, uv).x;
        float z = uNear * uFar / (uFar - d * (uFar - uNear));     // Abstand in Metern
        edge *= clamp(30.0 / max(z, 1.0), 0.0, 1.0);               // Bewegungsunschärfe ~ 1/Abstand
        edge *= smoothstep(2.2, 4.0, z);                           // eigenes Auto/Cockpit fährt mit der Kamera mit -> scharf
      }
      float moving = clamp(uSpeed * edge * 3.0, 0.0, 1.0);   // wo verwischt wird: nicht schärfen, keine Farbsäume (sonst Geisterbilder)
      if (uSpeed > 0.01) {
        vec2 stepv = dc * 0.018 * uSpeed * edge;
        c = vec4(0.0);
        // zufälliger Versatz je Pixel -> weiche Wischspur statt 8 sichtbarer Kopien (die wirkten wie Flecken)
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uTime * 7.1);
        for (int i = 0; i < 8; i++) c += texture2D(tDiffuse, uv - stepv * (float(i) + j));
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
        // Schmutz und Staub auf der Kameralinse leuchten auf, wenn die Sonne ins Bild scheint
        float sunNear = smoothstep(1.1, 0.0, length((vUv - uSun) * vec2(uAspect, 1.0)));
        c.rgb += texture2D(tDirt, vUv).rgb * vec3(1.0, 0.88, 0.7) * sunNear * sunNear * 0.32 * uSunK;
      }
      // leichte Farbsäume am Bildrand (echte Objektive)
      // Nachschärfen (wie eine scharfe Kamera-Linse)
      vec2 px = vec2(1.0 / (720.0 * uAspect), 1.0 / 720.0);
      vec3 blur = (texture2D(tDiffuse, uv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(px.x, 0.0)).rgb
                 + texture2D(tDiffuse, uv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, uv - vec2(0.0, px.y)).rgb) * 0.25;
      c.rgb += (c.rgb - blur) * 0.35 * (1.0 - moving);
      // Anamorphe Lichtstreifen: sehr helle Lichter ziehen waagerechte Streifen (Kino-Look)
      // (nur nachts – tagsüber gibt es kaum so helle Lichter, spart 20 Bildabfragen pro Pixel)
      if (uStreak > 0.01) {
        vec3 streak = vec3(0.0);
        for (int i = 1; i <= 10; i++) {
          float o = float(i) * 0.012;
          vec3 a = texture2D(tDiffuse, uv + vec2(o, 0.0)).rgb, b = texture2D(tDiffuse, uv - vec2(o, 0.0)).rgb;
          streak += (max(a - 0.92, 0.0) + max(b - 0.92, 0.0)) * (1.0 - float(i) / 11.0);
        }
        c.rgb += streak * vec3(0.55, 0.75, 1.0) * 0.22 * uStreak;
      }
      float ca = dot(dc, dc) * 0.004 * (1.0 - moving);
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
  // leicht = Handy/iPad: ohne Umgebungsverdeckung, Leuchten in halber Größe, Kantenglättung 2x
  constructor(renderer, scene, camera, leicht = false) {
    this.renderer = renderer;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    // Effekt-Puffer OHNE Kantenglättung: nur die Szene selbst wird mit 4x MSAA gezeichnet (MSAAScenePass).
    // Vorher lief jeder Effekt-Durchgang auf 4x-Puffern + Auflösen -> ~10 ms pro Bild verschenkt.
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType });
    this.camera = camera;
    this.composer = new EffectComposer(renderer, target);
    this.renderPass = new MSAAScenePass(scene, camera, size.x, size.y, leicht ? 2 : 4);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.42, 0.55, 0.86);
    this.composer.addPass(this.renderPass);
    // Umgebungsverdeckung (GTAO): weiche, dunkle Schatten in Ecken, unter dem Auto, an Tribünen und Wänden.
    // Himmel, Wolken, Regen und Durchsichtiges werden dabei ausgeblendet (sonst gibt es Bildfehler am Himmel).
    // Läuft in halber Auflösung (weiche Schatten brauchen keine volle Schärfe) -> ~4x schneller
    // Schnell: GTAO nimmt das Tiefenbild, das beim normalen Zeichnen sowieso entsteht (Normalen daraus berechnet),
    // statt die ganze Szene ein zweites Mal zu zeichnen (das kostete ~11 ms pro Bild).
    this.depthTex = this.renderPass.rt.depthTexture;
    if (!leicht) {
    this.ao = new GTAOPass(scene, camera, Math.ceil(size.x / 2), Math.ceil(size.y / 2));
    this.ao.setGBuffer(this.renderPass.rt.depthTexture);
    const aoSize = this.ao.setSize.bind(this.ao);
    this.ao.setSize = (w, h) => aoSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.ao.blendIntensity = 0.9;
    this.ao.updateGtaoMaterial({ radius: 1.4, distanceExponent: 1.6, thickness: 2.5, scale: 1.1, samples: 8, distanceFallOff: 1, screenSpaceRadius: false });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 8 });
    const aoRender = this.ao.render.bind(this.ao);
    this.ao.render = (...a) => aoRender(...a);
    this.composer.addPass(this.ao);
    } else { const g = this.bloom.setSize.bind(this.bloom); this.bloom.setSize = (w, h) => g(Math.ceil(w / 2), Math.ceil(h / 2)); }
    this.composer.addPass(this.bloom);
    // Tiefenunschärfe wie bei einer Kamera (Menü, Kameraflug, Fotomodus)
    this.bokeh = new BokehPass(scene, camera, { focus: 8, aperture: 0.0016, maxblur: 0.009 });
    this.bokeh.enabled = false;
    this.composer.addPass(this.bokeh);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPassLite(GradeShader);
    this.grade.uniforms.tDirt.value = dirtTexture();
    this.composer.addPass(this.grade);
  }

  // focus = Abstand zur scharfen Stelle (m) oder null = aus
  setDof(focus) {
    this.bokeh.enabled = focus != null;
    if (focus != null) this.bokeh.uniforms.focus.value += (focus - this.bokeh.uniforms.focus.value) * 0.2;
  }

  // Dinge, die keine Verdeckung werfen/bekommen sollen (einmal pro Szene gesammelt, alle 8 s aufgefrischt)
  #aoHidden() {
    const now = performance.now();
    if (this.aoList && this.aoScene === this.renderPass.scene && now - this.aoT < 8000) return this.aoList;
    this.aoScene = this.renderPass.scene; this.aoT = now;
    const list = [];
    // (auch gerade versteckte Dinge sammeln: z. B. Zuschauer-Detailstufen werden später sichtbar)
    this.aoScene.traverse((o) => {
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (o.isPoints || o.isSprite || o.isLine || (m && (m.transparent || m.isShaderMaterial || m.depthWrite === false || m.alphaTest > 0 || m.userData.noAO)) || /sky|cloud|rain/i.test(o.name || '')) list.push(o);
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
    const k = +night || 0;   // auch Zwischenwerte (Abenddämmerung)
    this.grade.uniforms.uStreak.value = k;
    this.bloom.strength = 0.16 + 0.39 * k;
    this.bloom.radius = 0.2 + 0.3 * k;
    this.bloom.threshold = 0.9 + 5.1 * (1 - k) ** 2;
  }

  resize() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    // scale < 1: innere Puffer kleiner (Automatik), der letzte Schritt zieht das Bild auf die volle Fläche
    const k = this.scale || 1, w = Math.max(64, Math.round(size.x * k)), h = Math.max(64, Math.round(size.y * k));
    if (w === this.lastW && h === this.lastH) return;
    this.lastW = w; this.lastH = h;
    this.composer.setPixelRatio(1);
    this.composer.setSize(w, h);
    this.ao?.setSize(w, h);   // (halbiert intern)
  }

  // speed: 0..1 (Tempo), rain: 0..1 (Tropfen auf der Linse)
  // heat = [{x, y, r, k}, ...] bis zu 2 Auspuffe im Bild (oder leer)
  setHeat(list = []) {
    const u = this.grade.uniforms;
    [u.uHeatA, u.uHeatB].forEach((h, i) => { const e = list[i]; if (e) h.value.set(e.x, e.y, e.r, e.k); else h.value.w = 0; });
  }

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
    if (this.depthTex && this.camera) { u.tDepth.value = this.depthTex; u.uHasDepth.value = 1; u.uNear.value = this.camera.near; u.uFar.value = this.camera.far; }
    this.composer.render(dt);
  }

  dispose() {
    this.composer.dispose();
  }
}

// Linsenschmutz: weiche Flecken, Staubpünktchen und ein paar Wischspuren (einmal gemalt)
function dirtTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 288;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 512, 288);
  g.globalCompositeOperation = 'lighter';
  const blob = (x, y, r, a) => {
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(255,255,255,${a})`); grd.addColorStop(0.6, `rgba(255,255,255,${a * 0.35})`); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  };
  for (let i = 0; i < 40; i++) blob(Math.random() * 512, Math.random() * 288, 10 + Math.random() * 45, 0.05 + Math.random() * 0.12);
  for (let i = 0; i < 260; i++) blob(Math.random() * 512, Math.random() * 288, 1 + Math.random() * 3.5, 0.15 + Math.random() * 0.35);
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 6; i++) {
    g.lineWidth = 8 + Math.random() * 20;
    g.beginPath();
    const x = Math.random() * 512, y = Math.random() * 288;
    g.arc(x, y + 300, 300 + Math.random() * 60, -Math.PI / 2 - 0.4, -Math.PI / 2 + 0.4);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  return t;
}

// Kleiner eigener Shader-Pass (spart den Import von ShaderPass + CopyShader)
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Zeichnet die Szene mit 4x Kantenglättung in einen eigenen Puffer (mit Tiefen-Textur für GTAO)
// und kopiert das geglättete Bild einmal in die (billigen) Effekt-Puffer.
class MSAAScenePass extends Pass {
  constructor(scene, camera, w, h, samples = 4) {
    super();
    this.scene = scene; this.camera = camera;
    this.needsSwap = false;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
    this.rt.depthTexture = new THREE.DepthTexture(w, h);
    this.rt.depthTexture.type = THREE.UnsignedIntType;
    this.copy = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: this.rt.texture }, tTief: { value: this.rt.depthTexture }, uP: { value: new THREE.Matrix4() }, uPi: { value: new THREE.Matrix4() }, uOben: { value: new THREE.Vector3(0, 1, 0) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // Spiegelungen: Die Straße schreibt in den Alpha-Wert, wie nass sie ist (1 = trocken). Nur dort wird ein Strahl durchs Tiefenbild verfolgt.
      fragmentShader: `uniform sampler2D tSrc, tTief; uniform mat4 uP, uPi; uniform vec3 uOben; varying vec2 vUv;
        // ein einziges ungültiges Pixel (NaN/unendlich) würde durch das Leuchten zu einem großen schwarzen Viereck
        vec4 heil(vec4 c) { bvec4 a = isnan(c), b = isinf(c); return any(a) || any(b) ? vec4(0.0, 0.0, 0.0, 1.0) : clamp(c, 0.0, 6.0e4); }
        vec3 ort(vec2 uv, float d) { vec4 q = uPi * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
        vec3 bild(vec3 p) { vec4 q = uP * vec4(p, 1.0); return q.xyz / q.w * 0.5 + 0.5; }
        void main() {
          vec4 c = heil(texture2D(tSrc, vUv)); float nass = clamp((1.0 - c.a) / 0.9, 0.0, 1.0);
          if (nass > 0.03) {
            float d0 = texture2D(tTief, vUv).x;
            if (d0 < 0.99999) {
              vec3 p = ort(vUv, d0), v = normalize(p), r = reflect(v, uOben), h = p + uOben * 0.02, a = h; float t = 0.12, f = 0.02 + 0.98 * pow(1.0 - clamp(-dot(v, uOben), 0.0, 1.0), 5.0), k = 0.0; vec2 z = vec2(-1.0);
              float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); t *= 0.8 + 0.4 * j;
              for (int i = 0; i < 44; i++) {
                vec3 q = h + r * t, s = bild(q); if (q.z > -0.1 || s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) break;
                float ds = texture2D(tTief, s.xy).x;
                if (ds >= 0.99999) z = s.xy;   // Himmel: gilt, wenn sonst nichts getroffen wird
                else { z = vec2(-1.0); float sz = ort(s.xy, ds).z, u = sz - q.z; if (u > 0.0 && u < 0.6 + t * 0.35) {   // getroffen: genauer nachsuchen
                  vec3 b = q; for (int m = 0; m < 5; m++) { vec3 n = (a + b) * 0.5, sn = bild(n); if (ort(sn.xy, texture2D(tTief, sn.xy).x).z > n.z) b = n; else a = n; } z = bild(b).xy; k = 1.0; break; } }
                a = q; t *= 1.17;
              }
              if (z.x >= 0.0) { vec2 e = smoothstep(vec2(0.0), vec2(0.07), z) * smoothstep(vec2(0.0), vec2(0.07), 1.0 - z); vec3 s = min(heil(texture2D(tSrc, z)).rgb, vec3(6.0)); c.rgb = mix(c.rgb, s, nass * e.x * e.y * clamp(f * 1.25 + 0.06, 0.0, 0.88)); }
            }
          }
          gl_FragColor = vec4(c.rgb, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    }));
  }
  setSize(w, h) { this.rt.setSize(w, h); }
  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    { const u = this.copy.material.uniforms, k = this.camera; u.uP.value.copy(k.projectionMatrix); u.uPi.value.copy(k.projectionMatrixInverse); u.uOben.value.set(0, 1, 0).transformDirection(k.matrixWorldInverse); }
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    this.copy.render(renderer);
  }
  dispose() { this.rt.dispose(); this.copy.material.dispose(); this.copy.dispose(); }
}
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
