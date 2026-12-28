// Kleines Lade-Zeichen: zeigt sich immer, wenn im Hintergrund etwas lädt. Dreht sich auch weiter, wenn das Spiel kurz rechnet.
const offen = new Set(); let el = null, uhr = 0;
function zeigen() {
  clearTimeout(uhr);
  if (offen.size) uhr = setTimeout(() => {   // ganz kurzes Laden nicht aufblitzen lassen
    if (!el) { el = document.createElement('div'); el.id = 'lade-zeichen'; el.innerHTML = '<i></i><span>Lädt …</span>'; document.body.appendChild(el); }
    el.classList.add('an');
  }, 150);
  else uhr = setTimeout(() => el?.classList.remove('an'), 250);
}
export function lade(arbeit) {
  const k = {}; offen.add(k); zeigen();
  const weg = () => { offen.delete(k); zeigen(); };
  Promise.resolve(arbeit).then(weg, weg); return arbeit;
}
