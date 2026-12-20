import * as THREE from 'three';

// Straßenautos für die Verfolgungsjagd (eigene Formen, aus Seitenprofilen gebaut):
//  'gt'     – flacher Sportwagen "Neon GT" (für den Spieler, mit Unterboden-Leuchten)
//  'police' – Streifenwagen (unten schwarz, oben weiß – wie in Japan), Blaulicht kommt von Pursuit
//  'swat'   – dunkler, hoher Wagen der Spezialeinheit
// Gibt { root, parts, roofY } zurück; parts.Wheel_* drehen sich wie beim F1-Auto (Car.syncVisual).

const PROFILES = {
  // [z, y] Seitenlinie von hinten unten im Uhrzeigersinn; Länge ~4.5 m
  gt: {
    width: 1.92, wheelR: 0.34, wheelZ: [1.42, -1.38], track: 0.83,
    body: [[-2.28, 0.32], [-2.33, 0.72], [-2.2, 0.98], [-1.35, 1.02], [-0.72, 1.24], [0.25, 1.26], [0.98, 0.99], [2.02, 0.8], [2.32, 0.6], [2.3, 0.32]],
    glass: [[-1.32, 1.0], [-0.72, 1.235], [0.24, 1.255], [0.95, 0.99]],
    belt: 0.98, spoiler: true,
  },
  police: {
    width: 1.84, wheelR: 0.33, wheelZ: [1.48, -1.45], track: 0.8,
    body: [[-2.4, 0.32], [-2.45, 0.86], [-2.3, 1.0], [-1.55, 1.04], [-1.05, 1.46], [0.55, 1.48], [1.2, 1.06], [2.25, 0.92], [2.45, 0.66], [2.42, 0.32]],
    glass: [[-1.5, 1.03], [-1.03, 1.44], [0.54, 1.46], [1.15, 1.05]],
    belt: 1.0, lower: 0.72,
  },
};
PROFILES.swat = { ...PROFILES.police, body: PROFILES.police.body.map(([z, y]) => [z, y > 0.5 ? y * 1.12 : y]), glass: PROFILES.police.glass.map(([z, y]) => [z, y * 1.12]), belt: 1.12, lower: 0 };

function extrude(points, width, bevel = 0.06) {
  const sh = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)));
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4 });
  g.rotateY(-Math.PI / 2);                // Profil-x -> Auto-z, Breite -> x
  g.translate((width - bevel * 2) / 2, 0, 0);
  g.computeVertexNormals();
  return g;
}

function sideText(text, color, bg) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 96;
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, 512, 96); }
  x.font = '900 64px "Hiragino Sans", "Arial Black", sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = color;
  x.fillText(text, 256, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function buildStreetCar(kind = 'gt', colors = {}) {
  const P = PROFILES[kind] || PROFILES.gt;
  const root = new THREE.Group();
  root.name = 'StreetCar';
  const W = P.width;
  const primary = colors.primary || (kind === 'gt' ? '#ff2e88' : kind === 'swat' ? '#1a1d24' : '#f4f6fa');
  const paint = kind === 'gt'
    ? new THREE.MeshPhysicalMaterial({ color: primary, roughness: 0.28, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.06 })
    : new THREE.MeshStandardMaterial({ color: primary, roughness: 0.35, metalness: 0.35 });
  // Unterteil bis zur Fensterlinie (Motorhaube, Kofferraum), darüber schmalere Glaskabine + Dach
  const clip = P.belt + 0.05;
  const body = new THREE.Mesh(extrude(P.body.map(([z, y]) => [z, Math.min(y, clip)]), W), paint);
  body.castShadow = true;
  body.name = 'Body';
  root.add(body);
  // Streifenwagen: untere Hälfte schwarz (eigene Hülle, minimal breiter)
  if (P.lower) {
    const low = P.body.filter(([, y]) => y <= P.lower + 0.2).map(([z, y]) => [z, Math.min(y, P.lower)]);
    root.add(new THREE.Mesh(extrude(low, W + 0.012, 0.065), new THREE.MeshStandardMaterial({ color: '#0d0f14', roughness: 0.3, metalness: 0.4 })));
  }
  // Glaskabine (dunkel, spiegelnd), nach oben eingezogen
  const G = P.glass;
  const cab = G.concat([[G[G.length - 1][0] + 0.05, clip - 0.06], [G[0][0] - 0.05, clip - 0.06]]);
  const glass = new THREE.Mesh(extrude(cab, W - 0.2, 0.05), new THREE.MeshStandardMaterial({ color: '#04060a', roughness: 0.08, metalness: 0.15, envMapIntensity: 0.6 }));
  glass.castShadow = true;
  root.add(glass);
  // Dach in Wagenfarbe
  const roof = [[G[1][0] + 0.06, G[1][1] - 0.025], [G[1][0] + 0.1, G[1][1] + 0.025], [G[2][0] - 0.1, G[2][1] + 0.025], [G[2][0] - 0.06, G[2][1] - 0.025]];
  root.add(new THREE.Mesh(extrude(roof, W - 0.16, 0.02), paint));
  // Räder: Reifen + Felge, drehbar (Gruppe = Drehpunkt in der Radmitte)
  const tyreGeo = new THREE.CylinderGeometry(P.wheelR, P.wheelR, 0.26, 20).rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(P.wheelR * 0.68, P.wheelR * 0.68, 0.27, 10).rotateZ(Math.PI / 2);
  const tyreMat = new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: kind === 'gt' ? '#c9ced8' : '#8a8f99', roughness: 0.25, metalness: 0.9 });
  const parts = {};
  for (const [name, x, z] of [['Wheel_FL', 1, P.wheelZ[0]], ['Wheel_FR', -1, P.wheelZ[0]], ['Wheel_RL', 1, P.wheelZ[1]], ['Wheel_RR', -1, P.wheelZ[1]]]) {
    const w = new THREE.Group();
    w.position.set(x * P.track, P.wheelR, z);
    const t = new THREE.Mesh(tyreGeo, tyreMat), r = new THREE.Mesh(rimGeo, rimMat);
    // Speichen-Andeutung, damit man das Drehen sieht
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.275, P.wheelR * 1.2, 0.07), rimMat);
    t.castShadow = true;
    w.add(t, r, spoke);
    root.add(w);
    parts[name] = w;
  }
  // Lichter: Scheinwerfer vorne (weiß), Leuchtband hinten (rot)
  const head = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.6, 2.9), toneMapped: false });
  const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.15, 0.2), toneMapped: false });
  const front = P.body[P.body.length - 2], back = P.body[1];
  for (const s of [1, -1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.06), head);
    h.position.set(s * (W / 2 - 0.3), front[1] - 0.04, front[0] - 0.05);
    h.rotation.x = -0.35;
    root.add(h);
  }
  const tl = new THREE.Mesh(new THREE.BoxGeometry(W - 0.25, 0.06, 0.05), tail);
  tl.position.set(0, back[1] - 0.06, back[0] - 0.02);
  root.add(tl);
  // Heckflügel (GT)
  if (P.spoiler) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.04, 0.32), paint);
    wing.position.set(0, 1.12, -2.08);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.12), tyreMat);
    for (const s of [1, -1]) { const c = st.clone(); c.position.set(s * 0.6, 1.04, -2.08); root.add(c); }
    root.add(wing);
    // Neon-Unterboden-Leuchten
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.6, 4.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(colors.glow || '#27e7ff').multiplyScalar(1.4), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, map: glowTexture() }));
    glow.position.y = 0.03;
    glow.renderOrder = 1;
    root.add(glow);
  }
  // Aufschrift an den Türen
  if (kind !== 'gt') {
    const tex = sideText(kind === 'swat' ? 'SPEZIAL · 特殊' : 'POLIZEI · 警察', kind === 'swat' ? '#ff3b3b' : '#0c1d4a');
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    for (const s of [1, -1]) {
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.36), m);
      pl.position.set(s * (W / 2 + 0.012), 0.86, 0.05);
      pl.rotation.y = s * Math.PI / 2;
      root.add(pl);
    }
  }
  const roofY = Math.max(G[1][1], G[2][1]) + 0.03;
  return { root, parts, roofY };
}

let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 64, 4, 32, 64, 60);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 128);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

// Ein bestehendes Car (Physik bleibt) bekommt die Straßenauto-Form
export function makeStreetCar(car, kind, colors) {
  const m = buildStreetCar(kind, colors);
  car.object.remove(car.body);
  car.body.traverse((o) => { if (o.isMesh) o.geometry?.dispose?.(); });
  car.body = m.root;
  car.object.add(m.root);
  car.parts = m.parts;
  car.decals = [];
  car.discs = [];
  car.far?.removeFromParent(); car.far = null;
  car.roofY = m.roofY;
  car.streetKind = kind;
  return car;
}
