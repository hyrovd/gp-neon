// Einheitliche Linien-Symbole (SVG) statt Emojis – sehen auf allen Geräten gleich aus.
// icon('garage') -> '<svg …>'   Farbe = currentColor
const P = {
  friends: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.4 3-5.2 6-5.2s5.4 1.8 6 5.2"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 13.8c2.4.2 4 1.7 4.5 4.6"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M12 13.5l3 2M9.5 3h5M12 3v3"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v3M8 20h8M9.5 17h5v3h-5z"/>',
  wrench: '<path d="M14.5 4.5a4.5 4.5 0 0 0-5.6 5.6L3.5 15.5a2.1 2.1 0 0 0 3 3l5.4-5.4a4.5 4.5 0 0 0 5.6-5.6l-2.7 2.7-2.6-.4-.4-2.6z"/>',
  build: '<path d="M4 20h16M6 20V10l6-5 6 5v10"/><path d="M10 20v-5h4v5"/>',
  car: '<path d="M2.5 14.5h19M5 14.5l1.2-3.2 4.3-1.3h4l3.4 1.6 1.6 2.9"/><circle cx="7" cy="16.5" r="2"/><circle cx="17.5" cy="16.5" r="2"/><path d="M2.5 11.5v3M21.5 12v2.5M10.5 10l.6-1.8h2.2"/>',
  music: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  user: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c.9-4 3.8-6.2 7.5-6.2s6.6 2.2 7.5 6.2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
  engine: '<path d="M4 9h3l2-2h5l2 2h2v3h2v4h-2v2h-4l-2 2H8l-1-2H4z"/><path d="M10 11l-1.5 3H11l-1.5 3"/>',
  gearbox: '<circle cx="6" cy="6" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="12" cy="18" r="2"/><path d="M6 8v8M12 8v8M18 8v4H6"/>',
  ers: '<path d="M13 2 5 13.5h6L10 22l8-11.5h-6z"/>',
  aero: '<path d="M2.5 15c5-.5 10-3 13-7.5M2.5 15h19M21.5 15c-1-3-3-5.5-6-7.5M7 15v3.5M17 15v3.5"/>',
  tyres: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3.5v5M12 15.5v5M3.5 12h5M15.5 12h5"/>',
  brakes: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2"/><path d="M5.5 7a9 9 0 0 1 4-3"/><path d="M15 3.7a8.6 8.6 0 0 1 5 5" stroke-width="3.2"/>',
  suspension: '<path d="M12 3v3M12 18v3"/><path d="M8 6h8M8 18h8"/><path d="M12 6l3 1.5-6 3 6 3-6 3 3 1.5"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2a4 4 0 1 0 0 5.6"/>',
  flag: '<path d="M5 21V4M5 4h13l-2.5 4L18 12H5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  check: '<path d="M4.5 12.5l5 5 10-11"/>',
  gift: '<rect x="3.5" y="9" width="17" height="11.5" rx="1"/><path d="M2.5 9h19v-3h-19zM12 6v14.5M12 6c-1.5-3.5-5-3.5-5-1.5S9.5 6 12 6c2.5 0 5 0 5-1.5S13.5 2.5 12 6"/>',
  eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  upload: '<path d="M12 15V3.5M7 8.5l5-5 5 5M4 14.5v5h16v-5"/>',
  download: '<path d="M12 3.5V15M7 10l5 5 5-5M4 14.5v5h16v-5"/>',
  key: '<circle cx="7.5" cy="14.5" r="4"/><path d="M10.5 11.5 20 2M16 6l3 3M14 8l2.5 2.5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.2" r="1" fill="currentColor"/>',
  crown: '<path d="M3.5 18.5h17M4 16 3 7l5 4 4-6 4 6 5-4-1 9z"/>',
  warn: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  siren: '<path d="M6 17v-5a6 6 0 0 1 12 0v5"/><path d="M4 17h16v3H4z"/><path d="M12 2.5v2M4.2 5.2l1.4 1.4M19.8 5.2l-1.4 1.4M2 11h2M20 11h2"/><path d="M10 12a2 2 0 0 1 2-2"/>',
  fire: '<path d="M12 21c-4 0-6.5-2.7-6.5-6.2 0-4 3.5-5.8 3.5-9.8 3 1.5 5 4 5 6.5 1-1 1.5-2.2 1.5-3.5 2 1.8 3 4.3 3 6.8 0 3.5-2.5 6.2-6.5 6.2z"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
};

export function icon(name, cls = '') {
  const p = P[name];
  if (!p) return '';
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}
