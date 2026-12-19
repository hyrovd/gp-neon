// Streckenlayouts. Jede Strecke ist eine geschlossene Kurve aus Kontrollpunkten [x, z] in Metern.
// Neue Strecken einfach hier hinzufügen und mit `python3 tools/check_track.py src/track/TrackLayouts.js` prüfen.
export const TRACK_LAYOUTS = {
  neonRing: {
    medals: [57.9, 60.3, 63.2],   // Zeitfahren: Gold, Silber, Bronze (Sekunden, aus KI-Runden berechnet)
    wing: 0,          // empfohlenes Flügel-Setup (-2 = wenig Abtrieb … +2 = viel)
    name: 'Neon Ring Grand Prix',
    short: 'Neon Ring',
    theme: { time: 'day', weather: 'clear', scenery: 'park' },
    width: 15,          // Fahrbahnbreite in Metern
    wallDistance: 24,   // Abstand der Leitplanken von der Mittellinie
    laps: 3,
    points: [
      [-380, 0], [-100, 0], [200, 0], [500, 0],
      [585, 12], [625, 75], [615, 160],
      [600, 260], [635, 350], [600, 430], [515, 425], [495, 340],
      [480, 260], [400, 225],
      [320, 260], [240, 225], [170, 250],
      [95, 235], [45, 280], [-20, 290],
      [-150, 285],
      [-350, 300], [-480, 250], [-525, 140], [-480, 45],
    ], // end-points
  },
  coast: {
    medals: [39.5, 41.1, 43.0],   // Zeitfahren: Gold, Silber, Bronze (Sekunden, aus KI-Runden berechnet)
    wing: 0,          // empfohlenes Flügel-Setup (-2 = wenig Abtrieb … +2 = viel)
    name: 'Küsten-Grand-Prix',
    short: 'Küste',
    theme: { time: 'sunset', weather: 'clear', scenery: 'coast', grass: '#b8d6a0', hillNear: '#4f8f8a', hillFar: '#2c5f8a', hillHeight: 0.7 },
    width: 15,
    wallDistance: 24,
    laps: 3,
    points: [
      [-250, 0], [50, 0], [350, 0], [430, 40], [450, 130], [400, 200], [300, 210], [220, 250], [200, 340],
      [120, 400], [0, 390], [-80, 320], [-180, 310], [-300, 330], [-420, 290], [-480, 190], [-470, 80], [-400, 20],
    ], // end-points
  },
  desert: {
    medals: [31.8, 33.0, 34.6],   // Zeitfahren: Gold, Silber, Bronze (Sekunden, aus KI-Runden berechnet)
    wing: -2,          // empfohlenes Flügel-Setup (-2 = wenig Abtrieb … +2 = viel)
    name: 'Wüsten-Speedway',
    short: 'Wüste',
    theme: { time: 'day', weather: 'clear', scenery: 'desert', grass: '#e8c890', hillNear: '#c98c55', hillFar: '#e6b98a', hillHeight: 1.3 },
    width: 16,
    wallDistance: 24,
    laps: 3,
    points: [
      [-300, 0], [0, 0], [300, 0], [420, 30], [480, 130], [440, 240], [320, 280], [0, 285], [-300, 280], [-420, 250], [-480, 150], [-430, 40],
    ], // end-points
  },
  mountain: {
    medals: [51.6, 53.7, 56.3],   // Zeitfahren: Gold, Silber, Bronze (Sekunden, aus KI-Runden berechnet)
    wing: 1,          // empfohlenes Flügel-Setup (-2 = wenig Abtrieb … +2 = viel)
    name: 'Bergpass-Ring',
    short: 'Bergpass',
    theme: { time: 'day', weather: 'cloudy', scenery: 'mountain', snow: true, grass: '#8fb878', hillNear: '#4d6b4a', hillFar: '#8d9db3', hillHeight: 3 },
    width: 14,
    wallDistance: 23,
    laps: 3,
    points: [
      [-200, 0], [100, 0], [250, 0], [340, 50], [340, 140], [270, 195], [215, 265], [250, 345], [335, 385], [345, 470], [250, 520],
      [120, 500], [60, 420], [-40, 380], [-150, 420], [-270, 410], [-330, 320], [-320, 220], [-360, 130], [-360, 50], [-300, 8],
    ], // end-points
  },
  city: {
    medals: [44.5, 46.2, 48.5],   // Zeitfahren: Gold, Silber, Bronze (Sekunden, aus KI-Runden berechnet)
    wing: 1,          // empfohlenes Flügel-Setup (-2 = wenig Abtrieb … +2 = viel)
    name: 'Neon-City Nachtrennen',
    short: 'Neon-City',
    theme: { time: 'night', weather: 'clear', scenery: 'city', grass: '#7c8a80', hillNear: '#1d2340', hillFar: '#2a1d48', hillHeight: 1.6 },
    width: 14,
    wallDistance: 22,
    laps: 3,
    points: [
      [-250, 0], [100, 0], [350, 0], [440, 50], [440, 140], [350, 180], [300, 240], [310, 310], [225, 370], [100, 370], [40, 300],
      [-60, 290], [-120, 355], [-230, 380], [-345, 320], [-385, 210], [-370, 110], [-320, 30],
    ], // end-points
  },
  harbor: {
    medals: [41.1, 42.7, 44.8],   // Zeitfahren: Gold, Silber, Bronze (Sekunden, aus KI-Runden berechnet)
    wing: 2,          // empfohlenes Flügel-Setup (-2 = wenig Abtrieb … +2 = viel)
    name: 'Hafen-Stadtkurs',
    short: 'Hafen',
    theme: { time: 'sunset', weather: 'clear', scenery: 'harbor', grass: '#9aa4a8', hillNear: '#5f7f8f', hillFar: '#3b5a7a', hillHeight: 1.1 },
    width: 13,
    wallDistance: 20,
    laps: 3,
    tunnel: [0.1, 0.2],   // Teil der Runde (0..1), der im Tunnel liegt
    points: [
      [-300, 0], [70, 0], [240, 0], [345, -55], [380, -170], [320, -260], [205, -285], [125, -340], [20, -390],
      [-105, -375], [-165, -300], [-120, -220], [-170, -155], [-300, -170], [-405, -125], [-430, -45], [-380, 5],
    ], // end-points
  },
  polar: {
    medals: [62.2, 64.6, 67.8],   // Zeitfahren: Gold, Silber, Bronze (Sekunden, aus KI-Runden berechnet)
    wing: 1,          // empfohlenes Flügel-Setup (-2 = wenig Abtrieb … +2 = viel)
    name: 'Polar-Ring',
    short: 'Polar',
    grip: 0.92,       // kalter Asphalt: etwas weniger Haftung
    theme: { time: 'sunset', weather: 'clear', scenery: 'polar', snow: true, grass: '#eef3fb', hillNear: '#c9d6e8', hillFar: '#8fa3c4', hillHeight: 2.2 },
    width: 14,
    wallDistance: 22,
    laps: 3,
    points: [
      [-250, 0], [100, 0], [300, 0], [420, 40], [470, 140], [430, 240], [330, 270], [240, 240], [160, 270], [130, 360], [190, 450], [300, 480], [380, 560],
      [340, 650], [220, 680], [60, 640], [-60, 560], [-120, 460], [-230, 420], [-360, 440], [-460, 380], [-490, 270], [-445, 170], [-480, 80], [-400, 15],
    ], // end-points
  },
  followerCity: {
    wing: 1,          // empfohlenes Flügel-Setup (-2 = wenig Abtrieb … +2 = viel)
    name: 'Follower City Grand Prix',
    short: 'Follower City',
    theme: { time: 'sunset', weather: 'clear', scenery: 'follower', hillNear: '#3d6f8a', hillFar: '#2c4f7a', hillHeight: 0.6 },
    // Stadtkurs wie Monaco: schmal, mitten durch die Stadt, mit Rampen (3. Zahl = Höhe in Metern)
    width: 9,
    wallDistance: 5.6,
    aiPace: 0.95,     // KI etwas vorsichtiger (enge Mauern)
    laps: 3,
    cityScale: 3,     // Stadt aus Blender (Part 23) wird 3x vergrößert
    // Inseln der Stadt (x, z, Radius in Metern): dort kommen keine Tribünen/Schilder hin
    islands: [[0, -201, 99], [6, 0, 108], [-75, 75, 66], [180, -99, 72], [-159, -27, 60], [-252, 138, 57], [-252, 291, 87], [-144, 141, 48], [-45, 294, 99], [-345, -36, 120], [114, 51, 39], [126, 126, 36]],
    // Im Fahrkorridor ausgeblendete Stadt-Teile: [x, z, halbe Breite x, halbe Länge z, ab Höhe, bis Höhe, Tunnel]
    // Tunnel = Innenwände sichtbar (man fährt durch Cocos Jacht hindurch)
    clipZones: [[126, 127.5, 6.4, 40, 4.92, 11.3, true], [0, -184, 2, 8, 0.2, 12], [-2, -126, 5, 12, 0.32, 2.2]],
    points: [
      [-100, 432, 0], [20, 430, 0], [95, 418, 0], [140, 385, 0], [146, 330, 0], [138, 270, 0],
      [128, 232, 0.2], [127, 200, 2.5], [126, 172, 4.8], [126, 130, 4.8], [125, 96, 4.8], [118, 74, 4.7],
      [100, 68, 3.6], [84, 45, 1.2], [78, 15, 0.2], [80, -20, 3], [83, -45, 6], [88, -70, 3.5],
      [95, -100, 0.3], [103, -140, 0], [106, -178, 0], [107, -200, 0], [92, -215, 0], [55, -218, 0],
      [15, -222, 0], [-14, -222, 0], [-30, -214, 0], [-33, -198, 0], [-26, -187, 0], [-10, -185, 0],
      [-2, -172, 0], [-1.5, -155, 0], [-0.5, -138, 0.25], [-4, -120, 0.25], [-20, -109, 0], [-60, -107, 0],
      [-120, -115, 0], [-180, -132, 0], [-236, -150, 0.6], [-286, -139, 1.3], [-345, -155, 1.3], [-404, -139, 1.3],
      [-446, -96, 1.3], [-462, -38, 1.3], [-458, 26, 1.3], [-412, 75, 1.3], [-345, 82, 1.3], [-310, 108, 1.3],
      [-305, 145, 1.3], [-290, 182, 1.3], [-300, 212, 1.3], [-336, 250, 1.3], [-343, 295, 1.3], [-322, 350, 1.3],
      [-280, 382, 1], [-235, 410, 0.4], [-190, 430, 0],
    ], // end-points
  },
};
