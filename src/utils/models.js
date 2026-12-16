import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Lädt ein gepacktes Blender-Modell (assets/models/<name>.model.js, erzeugt von tools/pack_models.py).
export async function loadModel(name) {
  const { default: b64 } = await import(`../../assets/models/${name}.model.js`);
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new Promise((resolve, reject) => new GLTFLoader().parse(bin.buffer, '', resolve, reject));
}
