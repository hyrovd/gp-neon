import * as T from 'three';
import { Topf, box, cyl, kugel, ring } from '../world/Topf.js?v=20261229094501';
import { NOISE, worldPos } from './NetCity.js?v=20261229094501';

// Follower City: jede Hauswand bekommt einen festen Stil (Fachwerk, Ziegel, Putz mit Steinsockel, Holzlatten, Naturstein).
// Dazu werden die hellen, senkrechten Flächen aus dem Modell zu Wänden zusammengesucht und der nächsten Haustür zugeordnet.
const h2 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export function hausStil(chunks, doors, S, CX, CY) {
  let wände = 0; const D = doors ? doors.filter((d) => !d.g) : null; if (D && !D.length) return 0;   // doors = null: Stil allein aus dem Ort des Hauses
  for (const { mesh } of chunks) {
    if (mesh.name !== 'matt') continue; const g = mesh.geometry; if (g.attributes.aStil) { wände += g.userData.stil || 0; continue; }
    const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, I = g.index; if (!C || !N || !I) continue;
    const ok = new Uint8Array(P.count); for (let i = 0; i < P.count; i++) ok[i] = Math.abs(N.getY(i)) < 0.2 && Math.min(C.getX(i), C.getY(i), C.getZ(i)) > 0.5 ? 1 : 0;
    const auf = new Int32Array(P.count).map((_, i) => i), wurzel = (i) => { while (auf[i] !== i) { auf[i] = auf[auf[i]]; i = auf[i]; } return i; }, eins = (a, b) => { a = wurzel(a); b = wurzel(b); if (a !== b) auf[b] = a; };
    const ort = new Map(), tri = []; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (!ok[a] || !ok[b] || !ok[c]) continue; tri.push(a); eins(a, b); eins(a, c); }
    const inTri = new Uint8Array(P.count); for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (ok[a] && ok[b] && ok[c]) inTri[a] = inTri[b] = inTri[c] = 1; }
    for (let i = 0; i < P.count; i++) if (inTri[i]) { const k = `${Math.round(P.getX(i) * 50)},${Math.round(P.getY(i) * 50)},${Math.round(P.getZ(i) * 50)},${Math.round(C.getX(i) * 20)}${Math.round(C.getZ(i) * 20)}`, q = ort.get(k); if (q === undefined) ort.set(k, i); else eins(q, i); }
    const B = new Map(); for (let i = 0; i < P.count; i++) if (inTri[i]) { const r = wurzel(i), b = B.get(r) || [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; B.set(r, b); const x = (P.getX(i) - CX) * S, y = P.getY(i) * S, z = (P.getZ(i) + CY) * S; b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y); b[4] = Math.min(b[4], z); b[5] = Math.max(b[5], z); }
    const stil = new Map(); for (const [r, b] of B) {
      const w = b[1] - b[0], d = b[5] - b[4], h = b[3] - b[2]; if (Math.max(w, d) < 5 || Math.max(w, d) > 40 || h < 4 || h > 24 || b[2] > (D ? 1.5 : 4)) continue; if (!D) { if (Math.min(w, d) < 4) continue; const x = Math.round((b[0] + b[1]) / 4), z = Math.round((b[4] + b[5]) / 4); stil.set(r, 1 + Math.floor(h2(x * 0.13, z * 0.17) * 5) + h2(z, x) * 0.9); wände++; continue; }
      let n = -1, nd = 1e9; const x = (b[0] + b[1]) / 2, z = (b[4] + b[5]) / 2; D.forEach((t, i) => { const e = Math.hypot(Math.max(b[0] - t.x, 0, t.x - b[1]), Math.max(b[4] - t.z, 0, t.z - b[5])) + Math.hypot(t.x - x, t.z - z) * 0.01; if (e < nd) { nd = e; n = i; } });
      if (nd < 3) { stil.set(r, 1 + Math.floor(h2(D[n].x * 0.13, D[n].z * 0.17) * 5) + h2(D[n].z, D[n].x) * 0.9); wände++; }
    }
    const a = new Float32Array(P.count); for (let i = 0; i < P.count; i++) if (inTri[i]) a[i] = stil.get(wurzel(i)) || 0;
    g.setAttribute('aStil', new T.BufferAttribute(a, 1)); g.userData.stil = stil.size;
  }
  return wände;
}

// Shader-Teil: verändert k (Helligkeit) und diffuseColor.rgb; q = Wand-Koordinaten in Metern, nah = 1 aus der Nähe
export const STIL_GLSL = `
  if (vStil > 0.9) {
    float art = floor(vStil + 0.02), z = fract(vStil + 0.02) / 0.92, lu = dot(c, vec3(0.33)); vec3 satt = clamp(mix(vec3(lu), c, 1.0 + 1.5 * step(0.04, lu - min(c.r, min(c.g, c.b)))), 0.02, 1.0);
    vec3 ton = z < 0.2 ? vec3(0.95, 0.78, 0.42) : z < 0.4 ? vec3(0.9, 0.55, 0.45) : z < 0.6 ? vec3(0.62, 0.8, 0.68) : z < 0.8 ? vec3(0.55, 0.72, 0.88) : vec3(0.95, 0.9, 0.8);
    float aa = fwidth(q.y) + fwidth(q.x); vec3 w = satt;
    if (art < 1.5) {
      w = vec3(0.93, 0.88, 0.76) * (0.9 + 0.12 * b); vec2 e = vec2(q.x / 2.4, (q.y - 0.3) / 2.75), i = floor(e), f = fract(e); vec2 m = min(f, 1.0 - f) * vec2(2.4, 2.75);
      float bk = 1.0 - smoothstep(0.13, 0.15 + aa, min(m.x, m.y)), hh = iH(i + 3.0); if (hh > 0.62) { float dg = hh > 0.81 ? f.x - f.y : f.x + f.y - 1.0; bk = max(bk, 1.0 - smoothstep(0.1, 0.12 + aa, abs(dg) * 1.7)); }
      vec3 hz = mix(vec3(0.17, 0.085, 0.04), vec3(0.24, 0.13, 0.06), iN(vec2(q.x * 2.0, q.y * 11.0))); w = mix(w * (1.0 - 0.25 * (1.0 - smoothstep(0.15, 0.4, min(m.x, m.y))) * nah), hz, bk);
    } else if (art < 2.5) {
      float r = floor(q.y / 0.24); vec2 s = vec2(q.x / 0.6 + 0.5 * mod(r, 2.0), q.y / 0.24), i = floor(s), f = fract(s); vec3 zg = z < 0.35 ? vec3(0.55, 0.19, 0.12) : z < 0.7 ? vec3(0.62, 0.36, 0.2) : vec3(0.7, 0.55, 0.4);
      float fu = 1.0 - smoothstep(0.03, 0.09, min(min(f.x, 1.0 - f.x) * 2.5, min(f.y, 1.0 - f.y))); w = zg * (0.74 + 0.5 * mix(0.5, iH(i), nah)); w = mix(w, vec3(0.72, 0.68, 0.62), fu * nah * 0.8);
      w = mix(w, vec3(0.82, 0.78, 0.7) * (0.9 + 0.2 * b), smoothstep(0.02, 0.0, abs(q.y - 6.0) - 0.16));
    } else if (art < 3.5) {
      w = ton * (0.86 + 0.14 * a + 0.1 * b);
    } else if (art < 4.5) {
      float r = q.y / 0.36, f = fract(r); vec3 lt = z < 0.3 ? vec3(0.52, 0.12, 0.09) : z < 0.55 ? vec3(0.26, 0.4, 0.5) : z < 0.8 ? vec3(0.88, 0.86, 0.8) : vec3(0.36, 0.45, 0.28);
      w = lt * (0.88 + 0.2 * iH(vec2(floor(r), 3.0)) * nah) * (0.86 + 0.2 * iN(vec2(q.x * 1.4, q.y * 16.0))); w *= mix(0.88, 0.62 + 0.42 * smoothstep(0.0, 0.16, f) * (1.0 - 0.25 * f), nah); w *= 1.0 - 0.4 * nah * (1.0 - smoothstep(0.01, 0.03, abs(fract(q.x / 3.4 + iH(vec2(floor(r), 7.0))) - 0.5) * 3.4));
    } else {
      vec2 s = q / vec2(1.05, 0.62); s.x += 0.37 * floor(s.y) + 0.2 * iN(q * 0.9); vec2 i = floor(s), f = fract(s); float fu = 1.0 - smoothstep(0.03, 0.12, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) + 0.05 * iN(q * 5.0) - 0.02);
      w = mix(vec3(0.55, 0.5, 0.43), vec3(0.72, 0.63, 0.5), iH(i)) * (0.78 + 0.3 * mix(0.5, iH(i + 9.0), nah) + 0.14 * b); w = mix(w, vec3(0.36, 0.33, 0.29), fu * nah * 0.75);
    }
    if (art > 2.5 && art < 4.5) {   // Steinsockel
      vec2 s = vec2(q.x / 1.1 + 0.5 * mod(floor(q.y / 0.5), 2.0), q.y / 0.5), f = fract(s); vec3 so = vec3(0.5, 0.47, 0.43) * (0.75 + 0.45 * iH(floor(s))) * (0.85 + 0.25 * b); so *= 1.0 - 0.5 * nah * (1.0 - smoothstep(0.03, 0.09, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)))); w = mix(w, so, smoothstep(1.02, 1.0, q.y)); w *= 1.0 - 0.35 * smoothstep(0.12, 0.0, abs(q.y - 1.0));
    }
    diffuseColor.rgb = w * 0.92;
  }`;

// Wände, Dächer, Blätter und Holz der Follower-City-Modelle (Freies Leben und F1-Strecke)
export function mattShader(sh) {
      worldPos(sh); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aStil; flat varying float vStil;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vStil = aStil;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; flat varying float vStil; ${NOISE}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 N = normalize((vec4(normal, 0.0) * viewMatrix).xyz), c = diffuseColor.rgb, p = vWp; float dist = length(vViewPosition), nah = 1.0 - smoothstep(25.0, 110.0, dist), up = abs(N.y);
          vec2 q = up > 0.6 ? p.xz : vec2(abs(N.x) > abs(N.z) ? p.z : p.x, p.y);
          float a = iN(q * 0.45), b = iN(q * 3.1), k = 1.0;
          bool leaf = c.g > c.r * 1.25 && c.g > c.b * 1.7 && c.g < 0.6, wood = c.r > c.g * 1.35 && c.g > c.b * 1.2 && c.r < 0.35;
          if (leaf) { vec2 lq = q * 4.6 + 0.6 * vec2(iN(q * 2.0), iN(q * 2.0 + 9.0)), li = floor(lq); float ld = 9.0, lh = 0.0; if (nah > 0.02) for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) { vec2 o = vec2(x, y), r = o + vec2(iH(li + o), iH(li + o + 40.0)) - fract(lq); float an = iH(li + o + 80.0) * 6.28; r = vec2(r.x * cos(an) - r.y * sin(an), r.x * sin(an) + r.y * cos(an)); float e = length(r * vec2(1.0, 1.9)); if (e < ld) { ld = e; lh = iH(li + o + 120.0); } }
            float l = mix(0.55, (0.35 + 0.8 * lh) * (1.0 - 0.75 * smoothstep(0.25, 0.8, ld)) + 0.25 * iN(q * 1.3), nah); k = mix(1.0, 0.45 + 1.0 * l, 0.35 + 0.65 * nah) * (0.72 + 0.4 * smoothstep(-0.6, 0.8, N.y)); normal = normalize(normal + (viewMatrix * vec4(iN(q * 4.0) - 0.5, iN(q * 4.0 + 17.0) - 0.5, iN(q * 4.0 + 31.0) - 0.5, 0.0)).xyz * 1.1 * nah); }
          else if (wood) k = 0.75 + 0.5 * mix(0.5, iN(vec2(q.x * 9.0, q.y * 0.9)), nah);
          else if (up > 0.25 && up < 0.93 && N.y > 0.0) {   // schräges Dach: Ziegelreihen
            float r = p.y / (0.34 * sqrt(max(0.05, 1.0 - up * up))) , ro = floor(r), hz = (abs(N.x) > abs(N.z) ? p.z : p.x) / 0.42 + 0.5 * mod(ro, 2.0), ff = fract(r), gg = fract(hz);
            k = mix(1.0, (0.78 + 0.34 * iH(vec2(floor(hz), ro))) * (0.62 + 0.45 * smoothstep(0.0, 0.3, ff)) * (0.75 + 0.25 * smoothstep(0.0, 0.1, min(gg, 1.0 - gg))), nah); }
          else if (up < 0.25) { k = 0.86 + 0.16 * a + 0.12 * mix(0.5, b, nah); k *= 1.0 - 0.13 * smoothstep(0.55, 0.85, iN(vec2(q.x * 1.3, q.y * 0.15))); ${STIL_GLSL} }
          else k = 0.85 + 0.3 * mix(0.5, b, nah);
          k *= mix(0.68, 1.0, smoothstep(0.0, 1.6, p.y));                     // unten dunkler (Schmutz, wenig Licht)
          diffuseColor.rgb *= k; }`);
}

// Haustüren: Rahmen, Füllungen, Klinke, Oberlicht, Laterne, Hausnummer, Briefkasten, Fußmatte
export function tuerTeile() {
  const m = new Topf(), l = new Topf(); m.ort(); l.ort(); const B = (x, y, z, w, h, d, c) => m.add(box(w, h, d), c, x, y + h / 2, z), dk = '#3a2a1e';
  for (const s of [-1, 1]) B(s * 1.12, 0, 0.03, 0.24, 4.85, 0.16, '#f4efe4'); B(0, 4.72, 0.03, 2.48, 0.24, 0.18, '#f4efe4'); B(0, 4.94, 0.12, 2.75, 0.1, 0.42, '#e2dac8');
  for (const s of [-1, 1]) for (const [y, h] of [[0.35, 1.15], [1.85, 1.2]]) { for (const q of [-0.33, 0.33]) B(s * 0.48 + q, y, 0.015, 0.05, h, 0.05, dk); for (const q of [0, h - 0.05]) B(s * 0.48, y + q, 0.015, 0.7, 0.05, 0.05, dk); }
  B(0, 3.3, 0.02, 1.6, 1.2, 0.05, dk); for (const s of [-1, 1]) l.add(box(0.68, 1.02, 0.03), '#ffcf85', s * 0.38, 3.9, 0.04); B(0, 0.02, 0.015, 1.9, 0.22, 0.04, '#b9924a'); B(0, 3.12, 0.03, 0.55, 0.1, 0.05, '#d8b25a');
  m.add(kugel(0.09, 12, 8), '#e0b95a', 0.78, 1.95, 0.12); B(0.78, 1.72, 0.03, 0.12, 0.45, 0.03, '#b9924a'); m.add(ring(0.14, 0.025, 16), '#e0b95a', 0, 2.5, 0.07);
  B(1.62, 3.35, 0.02, 0.2, 0.42, 0.06, '#22252c'); B(1.62, 3.72, 0.16, 0.06, 0.06, 0.32, '#22252c'); m.add(cyl(0.05, 0.2, 0.16, 6), '#22252c', 1.62, 3.68, 0.32); m.add(cyl(0.13, 0.13, 0.04, 6), '#22252c', 1.62, 3.24, 0.32); l.add(cyl(0.13, 0.1, 0.34, 6), '#ffd08a', 1.62, 3.43, 0.32);
  B(1.62, 2.35, 0.02, 0.46, 0.32, 0.05, '#27457a'); B(1.55, 2.43, 0.05, 0.05, 0.17, 0.02, '#ffffff'); B(1.68, 2.43, 0.05, 0.05, 0.17, 0.02, '#ffffff'); B(0, 0.1, 0.85, 1.5, 0.05, 0.85, '#6d5338'); for (const q of [-0.3, 0.3]) B(0, 0.12, 0.85 + q, 1.36, 0.04, 0.06, '#c9a46a');
  return { matt: m, licht: l };
}
