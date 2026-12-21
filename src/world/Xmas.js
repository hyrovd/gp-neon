import * as THREE from 'three';

// 🎄 Weihnachten auf der Startseite: Christbaum mit Lichterkette, Geschenke, Weihnachtssocken am Boden, leichter Schnee.
// Nur vom 1. Dezember bis 6. Januar.
export function isXmas(d = new Date()) {
  const m = d.getMonth(), day = d.getDate();
  return m === 11 || (m === 0 && day <= 6);
}

export function makeXmas() {
  const group = new THREE.Group();
  group.name = 'Xmas';

  // ---- Christbaum
  const tree = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({ color: '#1d5a32', roughness: 0.85, flatShading: true });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.6, 10), new THREE.MeshStandardMaterial({ color: '#5a3a22', roughness: 0.9 }));
  trunk.position.y = 0.3;
  tree.add(trunk);
  const tiers = [[1.35, 1.3, 0.55], [1.1, 1.15, 1.2], [0.82, 1.0, 1.8], [0.52, 0.85, 2.35]];
  for (const [r, h, y] of tiers) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14, 1), green);
    c.position.y = y + h / 2;
    c.castShadow = true;
    tree.add(c);
  }
  // Stern oben
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.11 : 0.26;
    i ? sh.lineTo(Math.cos(a) * r, -Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, -Math.sin(a) * r);
  }
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false }).center(),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 0.6), toneMapped: false }));
  star.position.y = 3.35;
  tree.add(star);
  // Kugeln + Lichterkette auf der Kegel-Oberfläche
  const onTree = (u, a, inset = 0.02) => {
    // u 0..1 von unten nach oben -> Ebene
    const k = Math.min(tiers.length - 1, Math.floor(u * tiers.length)), [r, h, y] = tiers[k];
    const f = u * tiers.length - k, yy = y + f * h * 0.85, rr = r * (1 - f * 0.85) - inset;
    return new THREE.Vector3(Math.cos(a) * rr, yy, Math.sin(a) * rr);
  };
  const ballCols = ['#d4142a', '#e6b422', '#2a6bd1', '#d8dbe3', '#d4142a', '#e6b422'];
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 12, 8), new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.7 }), 30);
  const mtx = new THREE.Matrix4(), col = new THREE.Color();
  for (let i = 0; i < 30; i++) {
    const p = onTree(((i * 0.618) % 1) * 0.92 + 0.02, i * 2.4);
    balls.setMatrixAt(i, mtx.makeTranslation(p.x, p.y - 0.05, p.z));
    balls.setColorAt(i, col.set(ballCols[i % ballCols.length]));
  }
  tree.add(balls);
  const NL = 56;
  const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), NL);
  for (let i = 0; i < NL; i++) {
    const u = i / NL, p = onTree(u * 0.97, u * Math.PI * 2 * 5.5, -0.01);
    lights.setMatrixAt(i, mtx.makeTranslation(p.x, p.y, p.z));
    lights.setColorAt(i, col.setRGB(2, 1.6, 0.8));
  }
  tree.add(lights);
  // Geschenke unter dem Baum
  const gifts = [[0.75, 0.45, 0.6, '#d4142a', '#f2d16b', 0.9, 0.5], [-0.8, 0.35, 0.5, '#2a6bd1', '#ffffff', -0.6, 0.7], [0.15, 0.3, 0.45, '#1f8a4a', '#d4142a', 0.2, 1.05], [-0.2, 0.5, 0.42, '#7b2cff', '#f2d16b', -1.0, -0.4]];
  for (const [x, h, w, c1, c2, z, ry] of gifts) {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshStandardMaterial({ color: c1, roughness: 0.5 }));
    box.position.y = h / 2;
    box.castShadow = true;
    const rib = new THREE.MeshStandardMaterial({ color: c2, roughness: 0.35, metalness: 0.3 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, h + 0.01, 0.07), rib); r1.position.y = h / 2;
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, h + 0.01, w + 0.01), rib); r2.position.y = h / 2;
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 12), rib); bow.position.y = h + 0.05;
    g.add(box, r1, r2, bow);
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    tree.add(g);
  }
  const glow = new THREE.PointLight('#ffb36a', 6, 7, 2);
  glow.position.set(0, 1.8, 0.8);
  tree.add(glow);
  group.add(tree);

  // ---- Weihnachtssocken (liegen am Boden)
  const sock = new THREE.Shape();
  sock.moveTo(0, 0.78); sock.lineTo(0.34, 0.78); sock.lineTo(0.34, 0.3);
  sock.quadraticCurveTo(0.36, 0.16, 0.52, 0.12); sock.quadraticCurveTo(0.66, 0.08, 0.64, -0.04);
  sock.quadraticCurveTo(0.6, -0.14, 0.4, -0.12); sock.lineTo(0.12, -0.1);
  sock.quadraticCurveTo(-0.02, -0.08, 0, 0.12); sock.lineTo(0, 0.78);
  const sockGeo = new THREE.ExtrudeGeometry(sock, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 8 });
  const cuffGeo = new THREE.BoxGeometry(0.44, 0.16, 0.2).translate(0.17, 0.78, 0.05);
  const white = new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.95 });
  const sockCols = ['#c8102e', '#1f7a3a', '#c8102e', '#b8142a', '#1f7a3a', '#c8102e'];
  const socks = [[-1.7, 3.4, 0.5], [1.8, 3.9, -0.6], [4.4, 2.3, 2.4], [-3.6, 1.7, -2.2], [5.6, -0.6, 0.9], [3.0, -3.4, 2.0]];
  const bell = new THREE.MeshStandardMaterial({ color: '#e6b422', roughness: 0.2, metalness: 0.9 });
  socks.forEach(([x, z, ry], i) => {
    const s = new THREE.Group();
    const body = new THREE.Mesh(sockGeo, new THREE.MeshStandardMaterial({ color: sockCols[i], roughness: 0.9 }));
    const cuff = new THREE.Mesh(cuffGeo, white);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), bell);
    b.position.set(0.17, 0.66, 0.16);
    s.add(body, cuff, b);
    s.scale.setScalar(0.95);
    // hingelegt, leicht angelehnt (so erkennt man die Socken-Form von vorne)
    s.rotation.set(-Math.PI / 2 + 0.55, 0, 0);
    const w = new THREE.Group();
    w.add(s);
    s.position.set(-0.3, 0.12, 0);
    w.rotation.y = ry;
    w.position.set(x, 0, z);
    group.add(w);
    s.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  });

  // ---- leichter Schnee
  const N = 500, pos = new Float32Array(N * 3), speed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 26; pos[i * 3 + 1] = Math.random() * 9; pos[i * 3 + 2] = (Math.random() - 0.5) * 18 + 2;
    speed[i] = 0.35 + Math.random() * 0.5;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.07, transparent: true, opacity: 0.85, depthWrite: false }));
  snow.frustumCulled = false;
  group.add(snow);

  return {
    group, tree,
    update(dt, t) {
      // Lichterkette funkelt
      for (let i = 0; i < NL; i++) {
        const k = 0.45 + 0.55 * Math.max(0, Math.sin(t * 2.2 + i * 1.7));
        const c = i % 4;
        lights.setColorAt(i, c === 0 ? col.setRGB(2.2 * k, 0.35 * k, 0.3 * k) : c === 1 ? col.setRGB(2 * k, 1.6 * k, 0.6 * k) : c === 2 ? col.setRGB(0.4 * k, 1.2 * k, 2.4 * k) : col.setRGB(0.5 * k, 2 * k, 0.6 * k));
      }
      lights.instanceColor.needsUpdate = true;
      star.rotation.y = Math.sin(t * 0.8) * 0.4;
      const a = snowGeo.attributes.position;
      for (let i = 0; i < N; i++) {
        let y = a.array[i * 3 + 1] - speed[i] * dt;
        if (y < 0) y += 9;
        a.array[i * 3 + 1] = y;
        a.array[i * 3] += Math.sin(t * 0.7 + i) * dt * 0.08;
      }
      a.needsUpdate = true;
    },
  };
}
