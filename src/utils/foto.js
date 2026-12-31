import * as THREE from 'three';
import { lade } from '../ui/Lade.js?v=20261231140354';
import { MITTEL } from './fotoListe.js?v=20261231140354';

// Foto-Topf: echte Fotos (Poly Haven, CC0) für Boden, Wände, Dächer … Ein Topf = ein Stapel Bilder in EINER Textur (Farbe) + EINER (Relief + Glanz).
// Die Shader holen sich ihr Foto über die Weltposition. Bis der Topf geladen ist (uFA = 0), sieht alles aus wie ohne Fotos.
// Stufen: 0 Niedrig = aus · 1 Mittel = kleine Farbbilder ohne Relief · 2 Hoch, 3 Ultra = volle Bilder mit Relief
export const TOEPFE = {
  stadt: ['asphalt', 'gehweg', 'platten', 'pflaster', 'kopfstein', 'gras', 'erde', 'sand', 'fels', 'kies', 'ziegelrot', 'ziegelhell', 'ziegelalt', 'putz', 'putzalt', 'beton', 'betonboden', 'naturstein', 'bruchstein', 'dachrot', 'dachgrau', 'schindel', 'bretter', 'bretterhell', 'wellblech', 'fabrikblech', 'rinde', 'kiefer', 'palme', 'schnee',
    'ziegeldunkel', 'ziegelgelb', 'ziegelweiss', 'ziegelbraun', 'ziegelmoos', 'ziegelfabrik', 'ziegelmuster', 'sandblock', 'sandstein', 'schichtstein', 'betonrissig', 'betonplatten', 'betonfassade', 'betonschicht', 'putzgelb', 'putzblau', 'putzrot', 'stuck', 'putzgrob', 'putzkaputt', 'schiefer', 'dachton', 'bitumen', 'holzblau', 'holzgruen', 'rolltor', 'rost', 'rostwelle', 'containerblech', 'asphaltflick', 'asphaltgrob', 'asphaltneu', 'asphaltbox', 'klinker', 'fischgrat', 'gehwegalt', 'gehweghex', 'kopfmoos', 'kopfbunt', 'rasenstein', 'laub', 'waldboden', 'matsch', 'matschspur', 'trocken', 'graslang', 'grastrocken', 'grasfels', 'graswild', 'kiesel', 'strandnass', 'sandwellen', 'flusskies', 'felsgrau', 'felswand', 'klippe', 'felsriss', 'moosfels', 'schneefest', 'schneefeld', 'schneespur', 'rindeweide', 'rindeplatane', 'rindeeiche', 'rindekirsche', 'rindetanne', 'eukalyptus', 'blechplatte', 'blechblau', 'gitterrost', 'gummimatte', 'garagenboden', 'paneel', 'laminat', 'terrakotta'],
  innen: ['marmor', 'fliesen', 'schach', 'parkett', 'edelholz', 'eiche', 'teppich', 'samt', 'leder', 'wandputz', 'beton', 'betonboden', 'riffel', 'stahl', 'ziegelrot', 'naturstein', 'bretterhell', 'wolle',
    'marmorhell', 'marmorader', 'terrazzo', 'granit', 'fliesenblau', 'fliesenweiss', 'fischparkett', 'diagparkett', 'laminat', 'dielendunkel', 'nussbaum', 'kirschholz', 'rosenholz', 'paneel', 'tapetealt', 'decke', 'garagenboden', 'terrakotta', 'lederweiss', 'lederbraun', 'blumenstoff', 'karo', 'boucle', 'cord', 'leinen', 'gummimatte', 'blechplatte', 'blechblau', 'gitterrost', 'ziegeldunkel', 'ziegelweiss', 'sandstein', 'stuck', 'putzgrob', 'betonschicht', 'rolltor', 'klinker'],
  f1: ['asphalt', 'asphaltAlt', 'beton', 'betonboden', 'gehweg', 'pflaster', 'gras', 'erde', 'kies', 'sand', 'fels', 'felsmoos', 'schnee', 'ziegelrot', 'ziegelhell', 'putz', 'naturstein', 'dachrot', 'dachgrau', 'bretter', 'wellblech', 'fabrikblech', 'stahl', 'riffel', 'rinde', 'kiefer', 'palme', 'gummi',
    'asphaltbox', 'asphaltneu', 'asphaltflick', 'betonplatten', 'betonschicht', 'garagenboden', 'ziegelfabrik', 'sandblock', 'stuck', 'graslang', 'graswild', 'grastrocken', 'laub', 'waldboden', 'matsch', 'felsgrau', 'felswand', 'klippe', 'moosfels', 'schneefest', 'schneefeld', 'kiesel', 'strandnass', 'schiefer', 'dachton', 'rolltor', 'blechplatte', 'containerblech', 'gummimatte', 'rindetanne', 'rindeeiche'],
  figur: ['jeans', 'jersey', 'wolle', 'leder', 'gummi', 'riffel', 'teppich', 'samt',
    'blumenstoff', 'karo', 'boucle', 'cord', 'frottee', 'fleece', 'strick', 'melange', 'denimhell', 'leinen', 'popeline', 'lederbraun', 'lederweiss', 'gummimatte'],
};
const GROSS = { figur: 512 };   // größte Bildgröße je Topf (sonst 1024)
// Handy und iPad haben wenig Grafikspeicher: dort nur eine Auswahl, der Rest nimmt das ähnlichste Bild
const KLEIN = typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || /Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1) ? 2 : 1;   // Handy und iPad: halbe Bildgröße, sonst reicht der Speicher nicht
const STATT = { ziegelbraun: 'ziegelrot', ziegelmoos: 'ziegelalt', ziegelmuster: 'ziegelrot', sandblock: 'ziegelhell', schichtstein: 'naturstein', betonfassade: 'beton', betonschicht: 'beton', putzblau: 'putz', putzrot: 'putzalt', stuck: 'putz', putzgrob: 'putzkaputt', schiefer: 'dachgrau', dachton: 'dachrot', bitumen: 'betonboden', holzgruen: 'holzblau', rostwelle: 'wellblech', containerblech: 'wellblech', asphaltgrob: 'asphaltneu', asphaltbox: 'asphaltflick', klinker: 'naturstein', kopfmoos: 'kopfstein', kopfbunt: 'kopfstein', rasenstein: 'pflaster', waldboden: 'laub', matschspur: 'matsch', graslang: 'gras', grasfels: 'graswild', sandwellen: 'sand', flusskies: 'kies', felsgrau: 'fels', klippe: 'felswand', felsriss: 'fels', moosfels: 'fels', schneefeld: 'schnee', schneespur: 'schnee', rindeweide: 'rinde', rindeplatane: 'rinde', rindekirsche: 'rinde', rindetanne: 'kiefer', eukalyptus: 'rinde', gitterrost: 'fabrikblech', laminat: 'bretterhell', paneel: 'bretter', terrakotta: 'platten', garagenboden: 'betonboden', gummimatte: 'betonboden', blechblau: 'fabrikblech',
  marmorader: 'marmor', terrazzo: 'fliesen', fliesenblau: 'fliesen', diagparkett: 'parkett', dielendunkel: 'eiche', kirschholz: 'eiche', rosenholz: 'edelholz', decke: 'wandputz', lederbraun: 'leder', cord: 'wolle', leinen: 'teppich', ziegelweiss: 'ziegelrot', sandstein: 'naturstein', strick: 'wolle', melange: 'jersey', popeline: 'jersey', lederweiss: 'leder', frottee: 'teppich' };
for (const [t, l] of Object.entries(TOEPFE)) { const alias = {}; if (KLEIN > 1) TOEPFE[t] = l.filter((n) => { const e = STATT[n]; if (e && l.includes(e)) { alias[n] = e; return false; } return true; }); Object.defineProperty(TOEPFE[t], 'nr', { value: (n) => TOEPFE[t].indexOf(alias[n] || n) }); }
export const fotoStufe = (q) => ({ low: 0, medium: 1, high: 2, ultra: 3 }[q] ?? 2);

const leer = (r, g, b) => { const t = new THREE.DataArrayTexture(new Uint8Array([r, g, b, 255]), 1, 1, 1); t.needsUpdate = true; return t; };
const topf = {};   // name -> { uFC, uFN, uFA, stufe, laden, nr = Nummer des letzten Ladens, S/N = Bildgröße Farbe/Relief }
const holTopf = (name) => (topf[name] ||= { uFC: { value: leer(128, 128, 128) }, uFN: { value: leer(128, 128, 200) }, uFA: { value: 0 }, stufe: 0, laden: null, nr: 0, S: 0, N: 0 });

// Bild auspacken: läuft in Neben-Arbeitern, damit das Spiel dabei nicht stockt; geht das nicht, hier auf dem Hauptfaden
const BC1 = `(P, s) => {   // Farbbild auf ein Achtel verdichten (S3TC, 4x4-Blöcke), mit allen kleineren Stufen
  const aus = [], L565 = (r, g, b) => ((r * 31 / 255 + 0.5) | 0) << 11 | ((g * 63 / 255 + 0.5) | 0) << 5 | ((b * 31 / 255 + 0.5) | 0);
  for (let w = s; ; w >>= 1) {
    const n = Math.max(1, w >> 2), D = new Uint8Array(n * n * 8);
    for (let by = 0; by < n; by++) for (let bx = 0; bx < n; bx++) {
      let lo = 1e9, hi = -1, li = 0, ho = 0; for (let k = 0; k < 16; k++) { const i = (Math.min(w - 1, by * 4 + (k >> 2)) * w + Math.min(w - 1, bx * 4 + (k & 3))) * 4, l = P[i] * 2 + P[i + 1] * 4 + P[i + 2]; if (l < lo) { lo = l; li = i; } if (l > hi) { hi = l; ho = i; } }
      let r0 = P[ho], g0 = P[ho + 1], b0 = P[ho + 2], r1 = P[li], g1 = P[li + 1], b1 = P[li + 2]; const e = 0.06, dr = r0 - r1, dg = g0 - g1, db = b0 - b1; r0 -= dr * e; g0 -= dg * e; b0 -= db * e; r1 += dr * e; g1 += dg * e; b1 += db * e;
      let c0 = L565(r0, g0, b0), c1 = L565(r1, g1, b1), idx = 0; if (c0 < c1) { let t = c0; c0 = c1; c1 = t; t = r0; r0 = r1; r1 = t; t = g0; g0 = g1; g1 = t; t = b0; b0 = b1; b1 = t; }
      if (c0 !== c1) { const x = r0 - r1, y = g0 - g1, z = b0 - b1, f = 3 / (x * x + y * y + z * z || 1); for (let k = 15; k >= 0; k--) { const i = (Math.min(w - 1, by * 4 + (k >> 2)) * w + Math.min(w - 1, bx * 4 + (k & 3))) * 4, t = ((P[i] - r1) * x + (P[i + 1] - g1) * y + (P[i + 2] - b1) * z) * f; idx = idx << 2 | (t < 0.5 ? 1 : t < 1.5 ? 3 : t < 2.5 ? 2 : 0); } }
      const o = (by * n + bx) * 8; D[o] = c0 & 255; D[o + 1] = c0 >> 8; D[o + 2] = c1 & 255; D[o + 3] = c1 >> 8; D[o + 4] = idx & 255; D[o + 5] = idx >> 8 & 255; D[o + 6] = idx >> 16 & 255; D[o + 7] = idx >>> 24;
    }
    aus.push(D); if (w === 1) break; const h = w >> 1, Q = new Uint8Array(h * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) { const a = (y * 2 * w + x * 2) * 4, b = a + w * 4, q = (y * h + x) * 4; for (let k = 0; k < 3; k++) Q[q + k] = (P[a + k] + P[a + 4 + k] + P[b + k] + P[b + 4 + k] + 2) >> 2; } P = Q;
  }
  const g = new Uint8Array(aus.reduce((a, b) => a + b.length, 0)); let o = 0; for (const d of aus) { g.set(d, o); o += d.length; } return g;
}`;
const DICHT = (() => { if (KLEIN > 1) return false; try { const g = document.createElement('canvas').getContext('webgl2'), ok = !!(g?.getExtension('WEBGL_compressed_texture_s3tc') && g.getExtension('WEBGL_compressed_texture_s3tc_srgb')); g?.getExtension('WEBGL_lose_context')?.loseContext(); return ok; } catch { return false; } })();
const stufen = (s) => { const L = []; let o = 0; for (let w = s; ; w >>= 1) { const n = Math.max(1, w >> 2) ** 2 * 8; L.push([w, o, n]); o += n; if (w === 1) return L; } };
const AUSPACKEN = `async (b64, typ, s) => {
  const B = atob(b64), u = new Uint8Array(B.length); for (let i = 0; i < u.length; i++) u[i] = B.charCodeAt(i);
  const bm = await createImageBitmap(new Blob([u], { type: 'image/' + typ }), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: s, resizeHeight: s, resizeQuality: 'high' });
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(s, s) : Object.assign(document.createElement('canvas'), { width: s, height: s }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bm, 0, 0); bm.close(); return x.getImageData(0, 0, s, s).data; }`;
async function hier(b64, typ, s) {   // gleicher Ablauf wie AUSPACKEN
  const B = atob(b64), u = new Uint8Array(B.length); for (let i = 0; i < u.length; i++) u[i] = B.charCodeAt(i);
  const bm = await createImageBitmap(new Blob([u], { type: 'image/' + typ }), { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: s, resizeHeight: s, resizeQuality: 'high' });
  const c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bm, 0, 0); bm.close(); return x.getImageData(0, 0, s, s).data;
}
let helfer = null, nr = 0; const offen = new Map(), schlange = [[], [], []];   // eigene Figur, dann Fotos der Stadt, dann Bilder der Modelle
const verteile = () => { for (;;) { const w = helfer.reduce((a, b) => ((b.zahl || 0) < (a.zahl || 0) ? b : a)); if ((w.zahl || 0) >= 6) return; const a = schlange[0].shift() || schlange[1].shift() || schlange[2].shift(); if (!a) return; w.zahl = (w.zahl || 0) + 1; w.postMessage(a); } };
function arbeiter() {
  if (helfer) return helfer;
  try {
    if (typeof OffscreenCanvas === 'undefined') throw 0;
    const url = URL.createObjectURL(new Blob([`const bc = ${BC1}, f = ${AUSPACKEN}; onmessage = async (e) => { const [id, a, b, c, v] = e.data; try { let d = await f(a, b, c); if (v) d = bc(d, c); postMessage([id, d], [d.buffer]); } catch (x) { postMessage([id, null]); } };`], { type: 'text/javascript' }));
    helfer = Array.from({ length: Math.max(1, Math.min(KLEIN > 1 ? 3 : 6, (navigator.hardwareConcurrency || 4) - 3)) }, () => { const w = new Worker(url); w.onmessage = (e) => { w.zahl--; if (helfer.length) verteile(); const o = offen.get(e.data[0]); offen.delete(e.data[0]); o?.(e.data[1]); }; w.onerror = () => { helfer = []; for (const o of offen.values()) o(null); offen.clear(); for (const q of schlange) q.length = 0; }; return w; });
  } catch { helfer = []; }
  return helfer;
}
let bcHier = null;
async function bild(b64, typ, s, v = false, spaeter = 1) {
  const H = arbeiter(); if (H.length) { const d = await new Promise((ok) => { const id = ++nr; offen.set(id, ok); schlange[spaeter].push([id, b64, typ, s, v]); verteile(); }); if (d) return d; }
  const d = await hier(b64, typ, s); return v ? (bcHier ||= (0, eval)(BC1))(d, s) : d;
}
const stapel = (n, s, farbe, dicht) => {
  if (dicht) { const t = new THREE.CompressedArrayTexture(stufen(s).map(([w, , k]) => ({ data: new Uint8Array(k * n), width: w, height: w })), s, s, n, THREE.RGB_S3TC_DXT1_Format); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t; }
  const t = new THREE.DataArrayTexture(new Uint8Array(s * s * 4 * n), s, s, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  if (KLEIN > 1) t.onUpdate = () => { t.image.data = null; t.onUpdate = null; };   // Handy und iPad: liegt auf der Grafikkarte -> Kopie im Arbeitsspeicher weg. Danach nie nur dispose(), sondern leeren()
  if (farbe) t.colorSpace = THREE.SRGBColorSpace; return t;
};

// Eigener Stapel aus gepackten Bildern (z. B. Autos): liste = [webp als Text, …]
// vorab: diese Nummern zuerst; sobald sie da sind, kommt der Stapel schon ins Spiel (früh), der Rest ist bis dahin grau
export async function bildStapel(liste, S, vorab = [], frueh = null) {
  const v = DICHT && S >= 512, SL = stufen(S), C = stapel(liste.length, S, true, v), grau = [0x10, 0x84, 0x10, 0x84, 0, 0, 0, 0];
  if (vorab.length) { if (v) for (const m of C.mipmaps) { const q = new Uint32Array(m.data.buffer), w = new Uint32Array(new Uint8Array(grau).buffer); for (let i = 0; i < q.length; i += 2) { q[i] = w[0]; q[i + 1] = w[1]; } } else C.image.data.fill(130); }
  const hol = async (i, spaeter) => { const a = await bild(liste[i], 'webp', S, v, spaeter); if (v) SL.forEach(([, o, k], e) => C.mipmaps[e].data.set(a.subarray(o, o + k), i * k)); else C.image.data?.set(a, i * S * S * 4); };
  const erst = Promise.all(vorab.map((i) => hol(i, 0))), rest = Promise.all(liste.map((_, i) => (vorab.includes(i) ? null : hol(i, 2))));
  if (vorab.length && KLEIN === 1) { await erst; C.needsUpdate = true; frueh?.(C); }
  await Promise.all([erst, rest]); C.needsUpdate = true; return C;
}
export const KLEINES_GERAET = KLEIN > 1;

// Modelle laden: Formen sofort, auf die Bilder höchstens 1,5 s warten. Was dann fehlt, ist kurz grau und kommt von selbst nach.
export function modellLader({ dateien, auspacken, bilder, u, setz, name, vorab = [], hoch = 512, leer = [128, 126, 122] }) {
  let S0 = 0, p = null, nr = 0;
  return (q) => {
    const S = q === 'low' ? 0 : q === 'medium' || KLEINES_GERAET ? 512 : q === 'ultra' ? 1024 : hoch; if (S === S0 && (p || !S)) return p || Promise.resolve();
    S0 = S; const n = ++nr; if (!S) { p = null; setz(0); return Promise.resolve(); }
    return (p = (async () => {
      const R = await Promise.all(dateien()); if (n !== nr) return; auspacken(R);
      if (!u.value) { u.value = new THREE.DataArrayTexture(new Uint8Array([...leer, 255]), 1, 1, 1); u.value.needsUpdate = true; } setz(S);
      const rein = (t) => { if (n !== nr) { if (u.value !== t) t.dispose(); return; } if (u.value !== t) { u.value.dispose(); u.value = t; } };
      let frueh; const da = new Promise((ok) => { frueh = (t) => { rein(t); ok(); }; });
      const T = lade(bildStapel(R.flatMap(bilder), S, vorab, frueh).then(rein).catch((e) => console.warn('Bilder nicht geladen', name, e)));
      await Promise.race([T, da, new Promise((ok) => setTimeout(ok, vorab.length ? 3000 : 1200))]);
    })().catch((e) => { console.warn('Modelle nicht geladen', name, e); if (n === nr) { p = null; S0 = -1; setz(0); } }));
  };
}

// Handy und iPad: höchstens drei Bilder gleichzeitig, und als Text holen statt als Modul (Module bleiben für immer im Speicher). So bleibt der Berg beim Laden klein, sonst macht Safari die Seite zu.
let frei = 3; const wartet = [];
async function fotoDatei(n) {
  if (KLEIN === 1) return import(`../../assets/tex/foto/${n}.js`);
  if (frei > 0) frei--; else await new Promise((ok) => wartet.push(ok));
  let weg = false; const fertig = () => { if (weg) return; weg = true; if (wartet.length) wartet.shift()(); else frei++; };
  try {
    const r = await fetch(new URL(`../../assets/tex/foto/${n}.js`, import.meta.url)); if (!r.ok) throw 0;
    const s = await r.text(), hol = (k) => { const m = `export const ${k} = '`, a = s.indexOf(m), b = a + m.length; return a < 0 ? null : s.slice(b, s.indexOf("'", b)); };
    const c = hol('c'); if (!c || c.length < 99) throw 0; return { c, n: hol('n'), fertig };
  } catch { try { return { ...(await import(`../../assets/tex/foto/${n}.js`)), fertig }; } catch (e) { fertig(); throw e; } }
}
// Topf laden (einmal je Stufe). Vor dem Bau der Materialien aufrufen, damit die Stufe feststeht.
export function fotoLaden(name, quality) {
  const T = holTopf(name), st = fotoStufe(quality); if (!st) { leeren(...Object.keys(topf)); return Promise.resolve(); }
  const GR = KLEIN > 1 && name !== 'stadt', S = st === 1 || GR ? 256 : (GROSS[name] || 1024) / KLEIN, N = st === 1 || GR ? 0 : 512 / KLEIN; T.stufe = st;
  if (T.laden && T.S === S && T.N === N) return T.laden;   // Farbe UND Relief müssen passen
  const nr = ++T.nr; T.S = S; T.N = N;   // nur das neueste Laden darf seine Bilder einsetzen
  const L = TOEPFE[name];
  return (T.laden = lade((async () => {
    const v = DICHT && S >= 512, SL = stufen(S), C = stapel(L.length, S, true, v), R = N ? stapel(L.length, N, false) : null;
    await Promise.all(L.map(async (n, i) => {
      const m = await fotoDatei(n), fertig = m.fertig || (() => {}); if (T.nr !== nr) { fertig(); return; }
      const [a, b] = await Promise.all([bild(m.c, 'webp', S, v), N ? bild(m.n, 'jpeg', N) : null]); if (v) SL.forEach(([, o, k], e) => C.mipmaps[e].data.set(a.subarray(o, o + k), i * k)); else C.image.data.set(a, i * S * S * 4); if (b) R.image.data.set(b, i * N * N * 4); fertig();
    }));
    if (T.nr !== nr) return;
    C.needsUpdate = true; T.uFC.value.dispose(); T.uFC.value = C; T.uFN.value.dispose(); if (R) R.needsUpdate = true; T.uFN.value = R || leer(128, 128, 200); T.uFA.value = 1;
  })().catch((e) => { console.warn('Fotos nicht geladen', name, e); frei = 3; while (wartet.length) wartet.shift()(); if (T.nr === nr) { T.laden = null; T.S = T.N = 0; } })));
}
// Topf ganz leeren (Speicher frei); alles sieht dann aus wie ohne Fotos, bis fotoLaden ihn wieder füllt
function leeren(...namen) {
  for (const n of namen) {
    const T = topf[n]; if (!T) continue; T.stufe = 0; if (!T.laden) continue;
    T.nr++; T.laden = null; T.S = T.N = 0; T.uFA.value = 0; T.uFC.value.dispose(); T.uFN.value.dispose(); T.uFC.value = leer(128, 128, 128); T.uFN.value = leer(128, 128, 200);
  }
}
// Grafikspeicher eines Topfs freigeben (z. B. Stadt beim F1-Rennen).
// PC: die Kopie im Arbeitsspeicher bleibt, die Grafikkarte holt sie sich bei Bedarf wieder. Handy und iPad: Stadt ganz leeren und später neu laden;
// 'f1' bleibt dort, weil Berge und Boden der Stadt (Environment) dieselben Fotos benutzen.
export function fotoFrei(...namen) {
  for (const n of namen) {
    const T = topf[n]; if (!T) continue;
    if (KLEIN > 1) { if (n !== 'f1') leeren(n); } else if (T.uFA.value > 0) { T.uFC.value.dispose(); T.uFN.value.dispose(); }
  }
}
// fürs Ladebild: wartet auf die Töpfe, aber höchstens s Sekunden
export const fotoWarten = (namen, quality, s = 6) => Promise.race([Promise.all(namen.map((n) => fotoLaden(n, quality))), new Promise((ok) => setTimeout(ok, s * 1000))]);
export const fotoAn = (name) => holTopf(name).stufe > 0;
export const fotoKey = (name) => 'foto' + name + (holTopf(name).stufe > 1 ? 'R' : holTopf(name).stufe);
// Nummer eines Fotos im Topf (für GLSL)
export const F = (name, foto) => { const i = TOEPFE[name].nr(foto); if (i < 0) throw new Error(`Foto fehlt im Topf ${name}: ${foto}`); return String(i); };
// eins aus einer Liste, je nach Zahl x zwischen 0 und 1 (für GLSL) -> gleichmäßig verteilt
export const Fw = (name, liste, x) => liste.map((n, i) => (i < liste.length - 1 ? `${x} < ${((i + 1) / liste.length).toFixed(4)} ? ${F(name, n)} : ` : F(name, n))).join('');
// Abwechslung beim Bauen: fotoSaat(zahl) vor einem Haus, Baum … aufrufen, dann nimmt es ein anderes, passendes Bild
const AUCH = { ziegelrot: ['ziegelfabrik', 'ziegelmuster', 'ziegeldunkel'], ziegelhell: ['sandstein', 'sandblock', 'ziegelgelb'], ziegelalt: ['ziegelmoos', 'ziegelbraun'], naturstein: ['schichtstein', 'klinker', 'sandstein'], putz: ['stuck', 'putzgelb', 'putzrot', 'putzblau'], putzalt: ['putzkaputt', 'putzgrob'], beton: ['betonschicht', 'betonplatten', 'betonrissig'], dachrot: ['dachton', 'schindel'], dachgrau: ['schiefer', 'bitumen'], bretter: ['holzblau', 'holzgruen', 'paneel'], bretterhell: ['laminat'], wellblech: ['rolltor', 'containerblech', 'rostwelle'], fabrikblech: ['blechplatte', 'blechblau', 'gitterrost'], rinde: ['rindeweide', 'rindeplatane', 'rindeeiche', 'rindekirsche', 'eukalyptus'], kiefer: ['rindetanne'], fels: ['felsgrau', 'felswand', 'felsriss', 'moosfels'], pflaster: ['fischgrat', 'gehwegalt'] };
let saat = -1; export const fotoSaat = (s = -1) => { saat = s < 0 ? -1 : Math.floor(s); };
const wechsel = (name, foto) => { const l = saat >= 0 && name === 'stadt' && AUCH[foto]; if (!l) return foto; const i = saat % (l.length + 1); return i ? l[i - 1] : foto; };

// Uniforms + GLSL-Funktionen. Im Shader zuerst fotoQ(...) aufrufen (setzt Lage und Schärfe), dann foto()/fotoNatur() mischen.
//   vec3 foto(vec3 farbe, int nr, float meter, float kraft, float relief)       Muster mit Ordnung (Ziegel, Platten); farbe = mittlere Farbe
//   vec3 fotoNatur(…gleich…)                                                    zwei verdrehte Größen gemischt, keine sichtbare Wiederholung
//   fMW[nr] = eigene mittlere Farbe des Fotos
export function fotoGlsl(name) {
  const L = TOEPFE[name], rel = holTopf(name).stufe > 1;
  return `
uniform sampler2DArray uFC; uniform float uFA; ${rel ? 'uniform sampler2DArray uFN;' : ''}
uniform vec3 fMW[${L.length}];
vec2 fQ, fDx, fDy; vec3 fT, fB, fWN; float fR;
void fotoQ(vec2 q, vec2 dx, vec2 dy, vec3 T, vec3 B) { fQ = q; fDx = dx; fDy = dy; fT = T; fB = B; fWN = vec3(0.0); fR = -1.0; }
void fotoWelt(vec3 p, vec3 n) { vec3 a = abs(n), dx = dFdx(p), dy = dFdy(p); if (a.y > max(a.x, a.z) && a.x > a.z && a.y < 0.985 * length(n)) fotoQ(p.zx, dx.zx, dy.zx, vec3(0.0, 0.0, 1.0), vec3(1.0, 0.0, 0.0)); else if (a.y > max(a.x, a.z)) fotoQ(p.xz, dx.xz, dy.xz, vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0)); else if (a.x > a.z) fotoQ(p.zy, dx.zy, dy.zy, vec3(0.0, 0.0, 1.0), vec3(0.0, 1.0, 0.0)); else fotoQ(p.xy, dx.xy, dy.xy, vec3(1.0, 0.0, 0.0), vec3(0.0, 1.0, 0.0)); }
vec3 foto(vec3 c, int l, float m, float k, float r) {
  if (uFA < 0.5) return c; float s = 1.0 / m; vec3 u = vec3(fQ * s, float(l)), t = textureGrad(uFC, u, fDx * s, fDy * s).rgb / fMW[l];
  ${rel ? 'vec3 n = textureGrad(uFN, u, fDx * s, fDy * s).rgb; fWN = (fT * (n.x * 2.0 - 1.0) + fB * (n.y * 2.0 - 1.0)) * r; fR = n.z;' : ''}
  return c * mix(vec3(1.0), t, k); }
float fHs(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float fNs(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fHs(i), fHs(i + vec2(1, 0)), f.x), mix(fHs(i + vec2(0, 1)), fHs(i + vec2(1, 1)), f.x), f.y); }
vec3 fotoNatur(vec3 c, int l, float m, float k, float r) {
  if (uFA < 0.5) return c; float s = 1.0 / m, d = max(length(fDx), length(fDy)) * s, w = max(0.55 * smoothstep(0.35, 0.65, fNs(fQ * s * 0.55 + 7.0)), smoothstep(0.006, 0.05, d)); const mat2 M = mat2(0.7986, 0.6018, -0.6018, 0.7986) * 0.21;   // weit weg: großes Muster, sonst sieht man die Kacheln
  vec3 a = vec3(fQ * s, float(l)), b = vec3(M * fQ * s + 0.37, float(l)), t = mix(textureGrad(uFC, a, fDx * s, fDy * s).rgb, textureGrad(uFC, b, M * fDx * s, M * fDy * s).rgb, w) / fMW[l];
  ${rel ? `vec3 n = textureGrad(uFN, a, fDx * s, fDy * s).rgb; vec2 h = n.xy * 2.0 - 1.0; if (w > 0.02) { vec3 o = textureGrad(uFN, b, M * fDx * s, M * fDy * s).rgb; h = mix(h, transpose(M) * (o.xy * 2.0 - 1.0) * 4.76, w); n.z = mix(n.z, o.z, w); } fWN = (fT * h.x + fB * h.y) * r; fR = n.z;` : ''}
  return c * mix(vec3(1.0), t, k); }
`;
}
// nach dem Umbau des Shaders: Uniforms anhängen, Relief und Glanz einsetzen. an: GLSL-Faktor (z. B. "1.0 - winGlass")
export function fotoEinbau(sh, name, { an = '1.0', glanz = true, lokal = false } = {}) {
  const T = holTopf(name); sh.uniforms.uFC = T.uFC; sh.uniforms.uFA = T.uFA; sh.uniforms.fMW = { value: TOEPFE[name].map((n) => new THREE.Vector3(...MITTEL[n])) }; sh.uniforms.uFN = T.uFN; if (T.stufe < 2) return;   // uFN immer mitgeben: beim Hin- und Herschalten der Grafik nimmt three das alte Programm mit Relief wieder
  if (lokal) {   // Relief dreht sich mit dem Ding mit
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nflat varying mat3 vFoM;').replace('#include <project_vertex>', '#include <project_vertex>\n  vFoM = normalMatrix;\n  #ifdef USE_INSTANCING\n  vFoM = normalMatrix * mat3(instanceMatrix);\n  #endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nflat varying mat3 vFoM;');
  }
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n  if (uFA > 0.5) normal = normalize(normal + ${lokal ? '(vFoM * fWN)' : '(viewMatrix * vec4(fWN, 0.0)).xyz'} * (${an}));`);
  if (glanz) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n  if (uFA > 0.5 && fR >= 0.0) roughnessFactor = mix(roughnessFactor, clamp(fR, 0.12, 1.0), 0.75 * (${an}));`);
}

// Beliebiges Standard-Material mit einem Foto belegen; hängt sich hinter vorhandene Shader-Umbauten.
//   nr:     Name eines Fotos ODER null -> je Ecke aus dem Attribut aFo (siehe fotoNr), Ecken ohne Foto = -1
//   m:      Meter je Bild · k: Kraft der Farbe 0…1 · r: Relief · natur: ohne sichtbare Wiederholung · lokal: mitbewegte Dinge (Autos, Figuren, Möbel)
//   eigen:  0 = Farbe des Materials bleibt (Foto färbt nur Muster) … 1 = Farbe kommt ganz vom Foto
export function fotoStoff(mat, name, nr, { m = 2, k = 1, r = 1, natur = false, lokal = false, eigen = 0, glanz = true } = {}) {
  if (!fotoAn(name) || mat.userData.foto) return mat; mat.userData.foto = true;
  const vor = mat.onBeforeCompile, key = mat.customProgramCacheKey, hatKey = key !== THREE.Material.prototype.customProgramCacheKey, K = [fotoKey(name), nr, m, k, r, natur, lokal, eigen, glanz].join('/');
  const orig = vor.toString();
  mat.onBeforeCompile = (sh, ren) => {
    vor.call(mat, sh, ren);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vFoP, vFoN; ${nr ? '' : 'attribute float aFo; flat varying float vFo;'}`).replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 fp = vec4(transformed, 1.0); vec3 fn = objectNormal; ${nr ? '' : 'vFo = aFo;'}
    ${lokal ? '' : `#ifdef USE_INSTANCING
    fp = instanceMatrix * fp; fn = mat3(instanceMatrix) * fn;
    #endif
    fp = modelMatrix * fp; fn = mat3(modelMatrix) * fn;`}
    vFoP = fp.xyz; vFoN = fn; }`);
    const l = nr ? F(name, nr) : 'int(vFo + 0.5)';
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFoP, vFoN; ${nr ? '' : 'flat varying float vFo;'}\n${fotoGlsl(name)}`).replace('#include <color_fragment>', `#include <color_fragment>
  { fotoWelt(vFoP, vFoN); ${nr ? '' : 'if (vFo > -0.5)'} diffuseColor.rgb = ${natur ? 'fotoNatur' : 'foto'}(mix(diffuseColor.rgb, fMW[${l}], ${eigen.toFixed(2)} * uFA), ${l}, ${m.toFixed(2)}, ${k.toFixed(2)}, ${r.toFixed(2)}); }`);
    fotoEinbau(sh, name, { glanz, lokal });
  };
  mat.customProgramCacheKey = () => K + (hatKey ? key.call(mat) : orig);
  return mat;
}
// Allen Ecken einer Geometrie ein Foto zuweisen (für verschmolzene Teile); foto = null -> ohne Foto
export function fotoNr(geo, name, foto) { const n = geo.attributes.position.count; geo.setAttribute('aFo', new THREE.BufferAttribute(new Float32Array(n).fill(foto ? TOEPFE[name].nr(wechsel(name, foto)) : -1), 1)); return geo; }
