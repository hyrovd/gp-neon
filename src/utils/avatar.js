// Profilbild: aus der Galerie wählen, quadratisch zuschneiden und klein speichern (passt in den Spielstand
// und wird im Freunde-Modus mitgeschickt). Nur echte kleine JPEG-Bilder werden angezeigt.
export const AVATAR_MAX = 3000;   // Zeichen (Base64) – klein halten, wird oft übers Netz geschickt

export function validAvatar(v) {
  return typeof v === 'string' && v.length <= AVATAR_MAX && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null;
}

// Datei -> kleines quadratisches JPEG (data-URL) oder Fehler
export async function makeAvatar(file) {
  if (!file || !/^image\//.test(file.type)) throw new Error('Das ist kein Bild.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Bild konnte nicht geladen werden.')); i.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    for (const [size, q] of [[56, 0.7], [48, 0.6], [40, 0.55], [32, 0.5]]) {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      const d = c.toDataURL('image/jpeg', q);
      if (validAvatar(d)) return d;
    }
    throw new Error('Bild ist zu groß.');
  } finally { URL.revokeObjectURL(url); }
}
