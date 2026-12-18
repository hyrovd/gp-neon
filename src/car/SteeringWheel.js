import * as THREE from 'three';

// F1-Lenkrad für die Cockpit-Kamera: Griffe, Karbon-Mitte, Schaltlichter und ein kleines Display
// mit Gang und Tempo. Dreht sich mit der Lenkung.
export class SteeringWheel {
  constructor(teamColor = '#FF2E88') {
    this.group = new THREE.Group();
    this.group.name = 'SteeringWheel';
    const carbon = new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.35, metalness: 0.4 });
    const grip = new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.95 });
    const accent = new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.4, metalness: 0.2 });
    this.spin = new THREE.Group();
    // Grundplatte (breit, oben flach wie beim echten F1-Lenkrad)
    const shape = new THREE.Shape();
    shape.moveTo(-0.13, 0.07); shape.lineTo(0.13, 0.07); shape.lineTo(0.15, 0.0); shape.lineTo(0.12, -0.08); shape.lineTo(-0.12, -0.08); shape.lineTo(-0.15, 0.0); shape.closePath();
    const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), carbon);
    plate.position.z = -0.0125;
    this.spin.add(plate);
    for (const x of [-1, 1]) {
      const g = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.11, 4, 10), grip);
      g.position.set(x * 0.165, -0.01, 0.005);
      g.rotation.z = x * 0.18;
      this.spin.add(g);
      // farbige Knöpfe
      for (let k = 0; k < 3; k++) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.01, 12), k === 1 ? accent : new THREE.MeshStandardMaterial({ color: ['#2bff88', '#00E5FF', '#FFC83D'][k], emissive: ['#2bff88', '#00E5FF', '#FFC83D'][k], emissiveIntensity: 0.4 }));
        b.rotation.x = Math.PI / 2;
        b.position.set(x * (0.085 + k * 0.012), -0.045 + k * 0.022, 0.022);
        this.spin.add(b);
      }
    }
    // Display
    this.cvs = document.createElement('canvas');
    this.cvs.width = 256; this.cvs.height = 128;
    this.tex = new THREE.CanvasTexture(this.cvs);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.065), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    screen.position.set(0, 0.0, 0.02);
    this.spin.add(screen);
    // Schaltlichter
    this.leds = [];
    for (let i = 0; i < 15; i++) {
      const col = i < 5 ? '#2bff88' : i < 10 ? '#ff2b3b' : '#3b8bff';
      const led = new THREE.Mesh(new THREE.CircleGeometry(0.0045, 8), new THREE.MeshBasicMaterial({ color: '#222', toneMapped: false }));
      led.userData.on = new THREE.Color(col);
      led.position.set(-0.084 + i * 0.012, 0.052, 0.02);
      this.spin.add(led);
      this.leds.push(led);
    }
    // Lenksäule
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.25, 8), carbon);
    col.rotation.x = Math.PI / 2;
    col.position.z = -0.13;
    this.group.add(this.spin, col);
    // Handschuhe
    const glove = new THREE.MeshStandardMaterial({ color: new THREE.Color(teamColor).lerp(new THREE.Color('#111318'), 0.55), roughness: 0.85 });
    for (const x of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), glove);
      h.scale.set(1, 1.35, 0.85);
      h.position.set(x * 0.168, -0.01, 0.028);
      this.spin.add(h);
    }
    this.group.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    this.acc = 0;
    this.lastKey = '';
  }

  update(dt, car, unitsMph = false) {
    const ph = car.physics;
    this.spin.rotation.z = -(ph.steer || 0) * 1.9;
    const lit = Math.round(Math.max(0, (ph.rpm - 0.55) / 0.43) * 15);
    this.leds.forEach((l, i) => l.material.color.copy(i < lit ? l.userData.on : new THREE.Color('#1a1a1a')));
    this.acc += dt;
    if (this.acc < 0.08) return;
    this.acc = 0;
    const kmh = Math.round(unitsMph ? ph.kmh * 0.6214 : ph.kmh);
    const key = `${ph.gear}|${kmh}|${Math.round((car.ers || 0) * 20)}|${car.drsOpen}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    const g = this.cvs.getContext('2d');
    g.fillStyle = '#05070c';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#ffffff';
    g.font = 'bold 84px "Barlow Condensed", sans-serif';
    g.textAlign = 'center';
    g.fillText(String(ph.gear), 128, 92);
    g.font = 'bold 30px "Barlow Condensed", sans-serif';
    g.textAlign = 'left';
    g.fillStyle = '#9fe8ff';
    g.fillText(String(kmh), 12, 40);
    g.fillStyle = car.drsOpen ? '#2bff88' : '#444';
    g.fillText('DRS', 196, 40);
    g.fillStyle = '#FFC83D';
    g.fillRect(12, 104, 232 * (car.ers || 0), 12);
    g.strokeStyle = '#555';
    g.strokeRect(12, 104, 232, 12);
    this.tex.needsUpdate = true;
  }
}
