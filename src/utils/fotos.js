// Fotos vom Handy im Spiel: bleiben nur in diesem Browser (IndexedDB), nichts wird hochgeladen.
const auf = () => new Promise((ja, nein) => { const r = indexedDB.open('apexrush.fotos', 1); r.onupgradeneeded = () => r.result.createObjectStore('f', { keyPath: 'id' }); r.onsuccess = () => ja(r.result); r.onerror = () => nein(r.error); });
const tu = async (art, fn) => { const d = await auf(); try { return await new Promise((ja, nein) => { const x = d.transaction('f', art), r = fn(x.objectStore('f')); x.oncomplete = () => ja(r?.result); x.onerror = x.onabort = () => nein(x.error); }); } finally { d.close(); } };
export const MAX_FOTOS = 40;
export const fotoListe = async () => ((await tu('readonly', (s) => s.getAll())) || []).filter((f) => f.id !== 'hg').sort((a, b) => b.t - a.t);
export const fotoHolen = (id) => tu('readonly', (s) => s.get(id));
export const fotoWeg = (id) => tu('readwrite', (s) => s.delete(id));
export async function fotoSichern(blob, id = `f${Date.now()}`) { await tu('readwrite', (s) => s.put({ id, t: Date.now(), blob })); if (id !== 'hg') for (const f of (await fotoListe()).slice(MAX_FOTOS)) await fotoWeg(f.id); return id; }
// eigenes Bild kleiner machen (Hintergrund)
export async function fotoKlein(datei, max = 900) { const b = await createImageBitmap(datei), k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close(); return new Promise((ja) => c.toBlob(ja, 'image/jpeg', 0.85)); }
