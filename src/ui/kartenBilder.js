// Bilder für die Auswahlkarten (echte Aufnahmen aus dem Spiel). Sie werden erst geladen, wenn man eine Auswahlseite öffnet.
let da = null;
export const kartenBilder = () => (da ||= import('./bilder.js?v=20261228104715').then(({ BILD }) => {
  const s = document.createElement('style'); s.textContent = `:root{${Object.entries(BILD).map(([k, v]) => `--b-${k}:url(${v})`).join(';')}}`; document.head.append(s); document.documentElement.classList.add('bilder');
}).catch(() => { da = null; }));
