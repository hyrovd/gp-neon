// Lobby-Musik: jeder Song ist nur ein Rezept (Tempo, Tonart, Akkorde, Rhythmus, Klangfarben).
// Die Musik selbst erzeugt src/audio/Music.js live im Browser.
// Neuen Song hinzufügen = einen Eintrag hier ergänzen.
//
// drums: 16 Zeichen pro Takt.  k = Bassdrum, s = Snare, c = Klatschen, h = Hi-Hat, o = offene Hi-Hat
// bass:  16 Zeichen.  1 = Grundton, 5 = Quinte, 8 = Oktave, 3 = Terz, . = Pause
// prog:  Akkord-Stufen (0 = Grundakkord) – ein Akkord pro Takt
// lead:  Melodie-Stil (density = wie viele Noten, oct = Oktave, step = 8tel/16tel, seed = Zufalls-Melodie)

export const MUSIC_TRACKS = [
  {
    id: 'neon', name: 'Neon Nights', genre: 'Synthwave', price: 0, color: '#FF2E88',
    desc: 'Retro-Synths unter Neonlicht.',
    bpm: 100, root: 45, scale: 'minor', prog: [0, 5, 3, 4],
    drums: { k: 'k...k...k...k...', s: '....s.......s...', h: '..h...h...h...h.' },
    bass: '1.1.1.1.1.1.1.8.', bassWave: 'sawtooth', bassCut: 600,
    pad: { wave: 'sawtooth', vol: 0.05, cut: 1400 },
    lead: { wave: 'square', vol: 0.05, density: 0.45, oct: 2, step: 2, seed: 7, cut: 2400 },
    arp: { wave: 'triangle', vol: 0.035, oct: 2 },
    delay: 0.35,
  },
  {
    id: 'techno', name: 'Startampel', genre: 'Techno', price: 800, color: '#ff4d4d',
    desc: 'Harter Beat wie fünf rote Lichter.',
    bpm: 128, root: 40, scale: 'minor', prog: [0, 0, 5, 6],
    drums: { k: 'k...k...k...k...', s: '....c.......c...', h: '..o...o...o...o.' },
    bass: '.1.1.1.1.1.1.1.5', bassWave: 'sawtooth', bassCut: 450,
    pad: null,
    lead: { wave: 'sawtooth', vol: 0.04, density: 0.3, oct: 2, step: 1, seed: 21, cut: 1800 },
    arp: { wave: 'square', vol: 0.03, oct: 3 },
    delay: 0.25,
  },
  {
    id: 'lofi', name: 'Boxengasse Chill', genre: 'Lo-Fi', price: 1200, color: '#b18cff',
    desc: 'Entspannt warten, bis die Reifen gewechselt sind.',
    bpm: 78, root: 50, scale: 'major7', prog: [0, 5, 1, 4],
    drums: { k: 'k......k..k.....', s: '....s.......s...', h: 'h.h.h.h.h.h.h.hh' },
    bass: '1...5...1..3.5..', bassWave: 'sine', bassCut: 400,
    pad: { wave: 'triangle', vol: 0.07, cut: 900 },
    lead: { wave: 'sine', vol: 0.06, density: 0.35, oct: 1, step: 2, seed: 3, cut: 1600 },
    arp: null, swing: 0.12, delay: 0.3, lofi: true,
  },
  {
    id: 'chip', name: '8-Bit Grand Prix', genre: 'Chiptune', price: 2000, color: '#2bff88',
    desc: 'Wie ein Rennspiel von 1989.',
    bpm: 140, root: 48, scale: 'major', prog: [0, 4, 5, 3],
    drums: { k: 'k.....k.k.......', s: '....s.......s..s', h: 'h.h.h.h.h.h.h.h.' },
    bass: '1.8.1.8.1.8.5.8.', bassWave: 'triangle', bassCut: 3000,
    pad: null,
    lead: { wave: 'square', vol: 0.05, density: 0.7, oct: 2, step: 1, seed: 11, cut: 6000 },
    arp: { wave: 'square', vol: 0.025, oct: 3 },
    delay: 0.1,
  },
  {
    id: 'rock', name: 'Pole Position', genre: 'Rock', price: 3000, color: '#FFC83D',
    desc: 'Verzerrte Gitarren-Synths, volle Power.',
    bpm: 150, root: 40, scale: 'minor', prog: [0, 6, 5, 6],
    drums: { k: 'k.k...k.k.k...k.', s: '....s.......s...', h: 'hhhhhhhhhhhhhhhh' },
    bass: '1111111111115555', bassWave: 'sawtooth', bassCut: 900,
    pad: { wave: 'sawtooth', vol: 0.06, cut: 2200, power: true },
    lead: { wave: 'sawtooth', vol: 0.045, density: 0.5, oct: 2, step: 2, seed: 33, cut: 3000 },
    arp: null, delay: 0.15,
  },
  {
    id: 'funk', name: 'Sunset Coast', genre: 'Funk & Disco', price: 4500, color: '#ff8a3d',
    desc: 'Küstenstraße bei Sonnenuntergang.',
    bpm: 112, root: 43, scale: 'dorian', prog: [0, 3, 0, 4],
    drums: { k: 'k...k...k...k...', s: '....c.......c...', h: '..o...o...o...o.' },
    bass: '1.8.1..81.5.8.3.', bassWave: 'square', bassCut: 700,
    pad: { wave: 'square', vol: 0.035, cut: 1500, stab: true },
    lead: { wave: 'triangle', vol: 0.06, density: 0.5, oct: 2, step: 2, seed: 5, cut: 3500 },
    arp: null, swing: 0.06, delay: 0.2,
  },
  {
    id: 'dnb', name: 'Nachtrennen', genre: 'Drum & Bass', price: 6500, color: '#00E5FF',
    desc: 'Schnell, dunkel, Flutlicht.',
    bpm: 172, root: 41, scale: 'minor', prog: [0, 0, 5, 3],
    drums: { k: 'k.........k.....', s: '....s.......s...', h: 'h.hhh.hhh.hhh.hh' },
    bass: '1.......5...3...', bassWave: 'sine', bassCut: 300, bassLong: true,
    pad: { wave: 'sawtooth', vol: 0.04, cut: 800 },
    lead: { wave: 'triangle', vol: 0.045, density: 0.25, oct: 2, step: 2, seed: 44, cut: 2500 },
    arp: { wave: 'sine', vol: 0.03, oct: 3 },
    delay: 0.4,
  },
  {
    id: 'anthem', name: 'Siegerpodest', genre: 'Hymne', price: 9000, color: '#ffffff',
    desc: 'Für den Moment ganz oben.',
    bpm: 90, root: 48, scale: 'major', prog: [0, 4, 5, 3],
    drums: { k: 'k.......k.......', s: '........s.......', h: '....h.......h...' },
    bass: '1.......5.......', bassWave: 'triangle', bassCut: 800, bassLong: true,
    pad: { wave: 'sawtooth', vol: 0.07, cut: 1800, brass: true },
    lead: { wave: 'sawtooth', vol: 0.05, density: 0.4, oct: 2, step: 4, seed: 2, cut: 2600 },
    arp: { wave: 'triangle', vol: 0.03, oct: 3 },
    delay: 0.3,
  },
  {
    id: 'trance', name: 'Champion Gold', genre: 'Epic Trance', price: 15000, color: '#FFC83D',
    desc: 'Nur für echte Weltmeister.',
    bpm: 138, root: 45, scale: 'minor', prog: [0, 5, 2, 6],
    drums: { k: 'k...k...k...k...', s: '....c.......c...', h: '..o...o...o...o.' },
    bass: '.1.1.1.1.1.1.1.1', bassWave: 'sawtooth', bassCut: 700,
    pad: { wave: 'sawtooth', vol: 0.06, cut: 2600 },
    lead: { wave: 'sawtooth', vol: 0.045, density: 0.6, oct: 2, step: 1, seed: 99, cut: 4000, supersaw: true },
    arp: { wave: 'square', vol: 0.03, oct: 3 },
    delay: 0.4,
  },
];

// Eigene Lieder für die Straßenrennen (street): laufen nur dort, nicht im Laden
export const STREET_TRACKS = [
  {
    id: 'midnight', name: 'Midnight Drift', street: true, sub: true, bell: true, bpm: 104, root: 45, scale: 'insen', prog: [0, 0, 1, 0],
    drums: { k: 'k..k..k...k.....', s: '....c.......c..c', h: 'h.h.h.h.h.h.hhh.' }, taiko: '..........t.t...t.....t...t.t.tt',
    bass: '1..1..1...8.1...', dirt: 1, pad: null, lead: { wave: 'triangle', vol: 0.085, oct: 2, cut: 5000 }, delay: 0.32,
    riff: ['0...3.4.3...1.0.', '0...3.4.6...4.3.', '3...1.0.3.4.1...', '0.1.3...4.3.1.0.'],
  },
  {
    id: 'parkdeck', name: 'Parkdeck', street: true, sub: true, bell: true, bpm: 84, root: 43, scale: 'insen', prog: [0, 0, 2, 1],
    drums: { k: 'k......k..k.....', s: '....c.......c...', h: 'h..hh..hh..hh.h.' }, taiko: '................t.......t.......',
    bass: '1......1..5.....', dirt: 0.5, pad: { wave: 'triangle', vol: 0.035, cut: 700 }, lead: { wave: 'triangle', vol: 0.055, oct: 2, cut: 4000 }, delay: 0.4,
    riff: ['0.....3...4.....', '3.....1.........', '4.....3...1.....', '0...............'],
  },
  {
    id: 'lastboss', name: 'Last Boss', street: true, sub: true, bell: true, bpm: 136, root: 40, scale: 'insen', prog: [0, 1, 0, 3],
    drums: { k: 'k..k..k.k..k..k.', s: '....s.......s...', h: 'hhhhhhhhhhhhhhhh' }, taiko: 't.....t...t...t.t.t...t.t.t.tttt',
    bass: '1..1..1.1..1..8.', dirt: 2.4, pad: { wave: 'sawtooth', vol: 0.022, cut: 600 }, lead: { wave: 'triangle', vol: 0.075, oct: 2, cut: 5000 }, delay: 0.22,
    riff: ['0.0.4.3.0.0.6.4.', '1.1.4.3.1.1.3.0.', '0.0.4.3.0.0.6.8.', '6.4.3.1.6.4.3.1.'],
  },
];

export const SCALES = {
  insen: [0, 1, 5, 7, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  major7: [0, 2, 4, 5, 7, 9, 11],
};

export function findTrack(id) {
  return MUSIC_TRACKS.find((t) => t.id === id) || STREET_TRACKS.find((t) => t.id === id) || null;
}
