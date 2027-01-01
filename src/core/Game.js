import { Treff } from '../online/Treff.js?v=20270101133318';
import { ownSong } from '../audio/OwnSong.js?v=20270101133318';
import { fotoWarten, KLEINES_GERAET } from '../utils/foto.js?v=20270101133318';
import { StreetNet } from '../chase/StreetNet.js?v=20270101133318';
import { ultraRoad } from '../world/UltraRoad.js?v=20270101133318';
import { streetOptions } from '../ui/PursuitSetup.js?v=20270101133318';
import { PursuitSetup } from '../ui/PursuitSetup.js?v=20270101133318';
import { LifeSetup } from '../ui/LifeSetup.js?v=20270101133318';
import { GtShop } from '../ui/GtShop.js?v=20270101133318';
import { NEW_CITY } from '../flags.js?v=20270101133318';
import { prepareIslandCity } from '../chase/IslandCity.js?v=20270101133318';
import { Pursuit, getCity } from '../chase/Pursuit.js?v=20270101133318';
import { plan } from '../chase/BigCity.js?v=20270101133318';
import { prepareFollowerChase } from '../chase/FollowerChase.js?v=20270101133318';
import * as THREE from 'three';
import { geduldig, bisVollstaendig, lichtVorweg } from '../utils/geduld.js?v=20270101133318';
import { verdecktAn } from '../utils/verdeckt.js?v=20270101133318';
import { Takt } from '../utils/takt.js?v=20270101133318';
import { Controller } from './Controller.js?v=20270101133318';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RENDER, TRACK, PLAYER, TEAMS, COINS, CAR_MODELS, modelById, lapMultiplier } from '../config.js?v=20270101133318';
import { TRACK_LAYOUTS } from '../track/TrackLayouts.js?v=20270101133318';
import { Track } from '../track/Track.js?v=20270101133318';
import { Environment } from '../world/Environment.js?v=20270101133318';
import { TrackDecor, loadProps } from '../world/TrackDecor.js?v=20270101133318';
import { RaceLife } from '../world/RaceLife.js?v=20270101133318';
import { Scenery } from '../world/Scenery.js?v=20270101133318';
import { PostFX } from './PostFX.js?v=20270101133318';
import '../world/Wolkenschatten.js?v=20270101133318';
import { UltraDetail } from '../world/UltraDetail.js?v=20270101133318';
import { modelleLaden } from '../chase/Modelle.js?v=20270101133318';
import { fotoLaden, fotoFrei } from '../utils/foto.js?v=20270101133318';
import { NightLights } from '../world/NightLights.js?v=20270101133318';
import { LiveReflections } from '../world/LiveReflections.js?v=20270101133318';
import { addSponsorDecals } from '../car/SponsorDecals.js?v=20270101133318';
import { ultraPaint, ultraHelmet, tyreText } from '../car/UltraCar.js?v=20270101133318';
import { Radio } from '../ui/Radio.js?v=20270101133318';
import { ReplayRecorder, ReplayPlayer } from '../race/Replay.js?v=20270101133318';
import { Podium } from '../race/Podium.js?v=20270101133318';
import { GridFilm, FinishFilm } from '../race/RaceFilm.js?v=20270101133318';
import { Missions } from '../race/Missions.js?v=20270101133318';
import { Challenges } from '../progress/Challenges.js?v=20270101133318';
import { PitCrew } from '../race/PitCrew.js?v=20270101133318';
import { Zielfeier } from '../race/Feuerwerk.js?v=20270101133318';
import { simulateQualifying, showQualiResults, teamInfo, recordLaps } from '../race/Qualifying.js?v=20270101133318';
import { ChallengesView } from '../ui/ChallengesView.js?v=20270101133318';
import { EditorView } from '../ui/EditorView.js?v=20270101133318';
import { LicenseView } from '../ui/LicenseView.js?v=20270101133318';
import { News } from '../ui/News.js?v=20270101133318';
import { LicenseTest, testById } from '../race/License.js?v=20270101133318';
import { registerCustomTracks } from '../track/CustomTracks.js?v=20270101133318';
import { countRace } from '../online/Counter.js?v=20270101133318';
import { CockpitMirrors } from '../car/CockpitMirrors.js?v=20270101133318';
import { SteeringWheel } from '../car/SteeringWheel.js?v=20270101133318';
import { COMPOUNDS } from '../config.js?v=20270101133318';
import { SkidMarks, Smoke, computeSlipstream, rearWheels, frontWheels, LightTrail, fxColor } from '../race/RaceFX.js?v=20270101133318';
import { equipped } from '../progress/Cosmetics.js?v=20270101133318';
import { Sparks } from '../world/Sparks.js?v=20270101133318';
import { PlankSparks } from '../race/PlankSparks.js?v=20270101133318';
import { loadCarTemplate, setCarDetail } from '../car/CarModel.js?v=20270101133318';
import { Car } from '../car/Car.js?v=20270101133318';
import { PlayerController } from '../car/PlayerController.js?v=20270101133318';
import { AIController } from '../car/AIController.js?v=20270101133318';
import { resolveCollisions } from '../race/Collisions.js?v=20270101133318';
import { RaceManager } from '../race/RaceManager.js?v=20270101133318';
import { Wallet } from '../race/Wallet.js?v=20270101133318';
import { ChaseCamera } from './ChaseCamera.js?v=20270101133318';
import { Input } from './Input.js?v=20270101133318';
import { Audio } from './Audio.js?v=20270101133318';
import { Hud } from '../ui/Hud.js?v=20270101133318';
import { Settings, mobil } from './Settings.js?v=20270101133318';
import { SettingsMenu } from '../ui/SettingsMenu.js?v=20270101133318';
import { TouchControls } from '../ui/TouchControls.js?v=20270101133318';
import { Minimap } from '../ui/Minimap.js?v=20270101133318';
import { CoinDisplay } from '../ui/CoinDisplay.js?v=20270101133318';
import { formatTime } from '../utils/format.js?v=20270101133318';
import { loadSave, writeSave, levelInfo } from '../utils/storage.js?v=20270101133318';
import { Showroom } from '../world/Showroom.js?v=20270101133318';
import { Menu } from '../ui/Menu.js?v=20270101133318';
import { Online } from '../online/Online.js?v=20270101133318';
import { GarageView } from '../ui/Garage.js?v=20270101133318';
import { BuilderView } from '../ui/Builder.js?v=20270101133318';
import { ShopView } from '../ui/ShopView.js?v=20270101133318';
import { MusicView } from '../ui/MusicView.js?v=20270101133318';
import { Music } from '../audio/Music.js?v=20270101133318';
import { Friends, LIGHTS_SEQ } from '../online/Friends.js?v=20270101133318';
import { FriendsView } from '../ui/FriendsView.js?v=20270101133318';
import { TransferView } from '../ui/TransferView.js?v=20270101133318';
import { RaceSetupView } from '../ui/RaceSetup.js?v=20270101133318';
import { ChampionshipView } from '../ui/ChampionshipView.js?v=20270101133318';
import { Daily } from '../progress/Daily.js?v=20270101133318';
import { ACHIEVEMENTS, checkAchievements } from '../progress/Achievements.js?v=20270101133318';
import { addRound, standings, CHAMPION_BONUS, CALENDAR } from '../progress/Championship.js?v=20270101133318';
import { esc } from '../ui/Menu.js?v=20270101133318';
import { Ghost, MedalGhost } from '../race/Ghost.js?v=20270101133318';
import { PhotoMode } from '../ui/PhotoMode.js?v=20270101133318';
import { Onboarding } from '../ui/Onboarding.js?v=20270101133318';
import { setLang } from '../i18n/i18n.js?v=20270101133318';
import { RIMS, customBonus as partsBonus, customShape, DEFAULT_CUSTOM, normalizeCustom } from '../progress/Parts.js?v=20270101133318';
import { tuningBonus, totalLevel, tierOf, TUNING_PARTS } from '../progress/Tuning.js?v=20270101133318';
import { computeStats } from '../car/Car.js?v=20270101133318';
import { showRankProgress } from '../ui/RankProgress.js?v=20270101133318';
import { rankOf, rankedState, rankedBots, applyRankedResult, nextRankedTrack, RANKED_OPPONENTS, RANKED_LAPS } from '../race/Ranked.js?v=20270101133318';
import { RankedView } from '../ui/RankedView.js?v=20270101133318';
import { FriendList } from '../online/FriendList.js?v=20270101133318';
import { InviteToast } from '../ui/InviteToast.js?v=20270101133318';

const FIXED_DT = 1 / 120;
// Grafikspeicher einer Gruppe freigeben (Formen, Materialien, Texturen). Bereits geteilte Teile werden
// bei Bedarf von three.js einfach neu hochgeladen – aber nichts bleibt mehr dauerhaft liegen.
// Weicher Kontaktschatten direkt unter dem Auto (Umgebungslicht kommt da nicht hin).
// Das lässt das Auto auf dem Asphalt "stehen" statt darüber zu schweben.
let contactTex = null;
function contactShadow(car) {
  if (!contactTex) {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    const img = g.createImageData(64, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
      // abgerundetes Rechteck mit weichem Rand
      const dx = Math.max(0, Math.abs(x - 31.5) / 32 - 0.55) / 0.45, dy = Math.max(0, Math.abs(y - 63.5) / 64 - 0.72) / 0.28;
      const d = Math.min(1, Math.hypot(dx, dy));
      const a = Math.pow(1 - d, 2.2);
      img.data.set([0, 0, 0, Math.round(a * 255)], (y * 64 + x) * 4);
    }
    g.putImageData(img, 0, 0);
    contactTex = new THREE.CanvasTexture(c);
  }
  // Maße im eigenen Koordinatensystem messen (Drehung kurz auf 0)
  const o = car.object, keep = [o.position.clone(), o.rotation.y];
  o.position.set(0, 0, 0); o.rotation.y = 0; o.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(car.body);
  const size = box.getSize(new THREE.Vector3()), local = box.getCenter(new THREE.Vector3());
  o.position.copy(keep[0]); o.rotation.y = keep[1]; o.updateMatrixWorld(true);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, opacity: 0.72, depthWrite: false, fog: true }));
  m.rotation.x = -Math.PI / 2;
  m.scale.set(size.x * 1.12, size.z * 1.06, 1);   // Ebene liegt flach: ihre y-Achse zeigt entlang z
  m.position.set(local.x, 0.035, local.z);
  m.renderOrder = 1;
  m.name = 'ContactShadow';
  car.object.add(m);
}

function disposeTree(root) {
  const tex = new Set();
  root.traverse((o) => {
    o.geometry?.dispose?.();
    if (o.isLight || o.isInstancedMesh) o.dispose?.();   // Schattenbilder und Mengen-Daten
    o.skeleton?.dispose?.();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const k in m) if (m[k] && m[k].isTexture) tex.add(m[k]);
      m.dispose?.();
    }
  });
  tex.forEach((t) => t.dispose());
}
const DRIFT_MEDALS = [3000, 8000, 15000];   // Drift-Challenge: Bronze, Silber, Gold (Punkte in 60 s)

// Flügel-Setup: mehr Flügel = mehr Abtrieb/Grip, aber mehr Luftwiderstand (weniger Höchsttempo)
function applyWing(st, w) {
  if (!w) return st;
  return { ...st, aero: st.aero * (1 + 0.14 * w), grip: st.grip * (1 + 0.035 * w), maxSpeed: st.maxSpeed * (1 - 0.02 * w) };
}
const PIT = { s: 150, len: 12, time: 2.6, maxSpeed: 24 };   // Boxen-Feld: Position, Länge, Dauer, max. Einfahrt-Tempo (m/s)
const TYRE_WEAR = 4.2e-5;                                     // Verschleiß pro Meter (≈ 10 % pro Runde bei Medium)

// Das Spiel: verbindet Grafik, Strecke, Autos, Rennablauf, Sound, Coins und Anzeige.
export class Game {
  constructor(container) {
    this.container = container;
    this.settings = new Settings();
    this.lang = this.settings.data.lang;
    this.settings.onChange((path) => {
      if (path !== 'lang' || this.settings.data.lang === this.lang) return;
      this.lang = this.settings.data.lang;
      if (this.lang === 'en') setLang('en');
      else location.reload();   // zurück zu Deutsch = Originaltexte neu laden
    });
    // Einmalig: Ideallinie für alle einschalten (war früher versteckt und aus)
    try { if (!localStorage.getItem('f1spiel.mig.line')) { this.settings.set('race.racingLine', true); localStorage.setItem('f1spiel.mig.line', '1'); } } catch { /* ohne Speicher (privater Modus) */ }
    this.input = new Input(this.settings.data.controls);
    this.pad = new Controller(this);
    if (this.settings.abgestuerzt) setTimeout(() => this.toast('Grafik eine Stufe runter', 'Das Spiel war zu schwer für dein Gerät. Ändern: Einstellungen → Grafik'), 2500);
    this.audio = new Audio();
    this.music = new Music(this.audio);
    this.audio.setVolumes(this.settings.data.audio);
    this.save = loadSave();
    registerCustomTracks(this.save);
    if (normalizeCustom(this.save)) writeSave(this.save);
    this.save.stats.visits++;
    writeSave(this.save);
    this.online = new Online();
    this.friends = new Friends(this);
    this.friendList = new FriendList(this);
    this.friends.onChange(() => this.friendList.poke());
    // Hauptmenü: "Freunde"-Kachel aktuell halten (Raum verlassen, wer ist online)
    const mainRefresh = () => { if (this.inMenu && this.menu?.view === 'main' && !document.querySelector('.menu input:focus')) this.menu.render(); };
    this.friends.onChange(mainRefresh);
    this.friendList.onChange(() => { const n = this.friendList.onlineCount + '|' + this.friendList.newRequests; if (n !== this.lastOnlineN) { this.lastOnlineN = n; mainRefresh(); } });
    this.inviteToast = new InviteToast(this); this.treff = new Treff(this);
    this.online.push(this.save);
    this.inMenu = false;
    this.paused = false;
    this.started = false;
    this.frameCount = 0;
    this.#initRenderer();
    // Ton darf erst nach einer Nutzeraktion starten (Safari/iPad: nur bei Klick, Tipp oder Taste)
    const unlock = (e) => { this.audio.unlock(); if (e.type === 'click' || e.type === 'keydown') ownSong.unlock(); };   // eigenes Lied gleich mit freischalten
    for (const ev of ['keydown', 'click', 'touchend', 'pointerup']) addEventListener(ev, unlock, true);
    this.#watchScreen();
  }

  // App im Hintergrund: Ton und eigenes Lied anhalten, danach weiter. Handy hochkant (Bild verdeckt): Pause
  #watchScreen() {
    let ton = false, lied = false;
    document.addEventListener('visibilitychange', () => {
      const c = this.audio.ctx, el = ownSong.el;
      if (document.hidden) {
        ton = this.audio.running; if (ton) c.suspend().catch(() => {});
        lied = !!(ownSong.on && el && !el.paused); if (lied) el.pause();
      } else {
        if (ton) c.resume().catch(() => {});
        if (lied && ownSong.on && ownSong.el === el) el.play().catch(() => {});
        ton = lied = false;
      }
    });
    matchMedia('(orientation: portrait)').addEventListener?.('change', (e) => { if (e.matches && this.settings.touchMode && !this.inMenu && !this.replay) this.togglePause(true); });
  }

  #initRenderer() {
    const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // Shader-Prüfung kostet beim Laden viel Zeit -> nur beim Testen (?debug)
    r.debug.checkShaderErrors = location.search.includes('debug'); geduldig(r); if (location.search.includes('verdeckt')) verdecktAn(r, this);   // iPad und Handy erst, wenn es auf einem echten Gerät geprüft ist
    r.setPixelRatio(this.#pixelRatio());
    r.setSize(innerWidth, innerHeight);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.9;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = RENDER.shadows;
    r.shadowMap.type = this.settings.data.graphics.quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.container.appendChild(r.domElement);
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.3, 12000);
    addEventListener('resize', () => {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
      r.setSize(innerWidth, innerHeight);
      this.showroom?.resize();
      this.postfx?.resize();
    });
  }

  // Ultra: die Bildfläche (Canvas) bleibt immer gleich groß – die Automatik verkleinert nur die inneren
  // Bild-Puffer der Nachbearbeitung. Canvas-Größe ändern friert das Bild bis zu ~0,5 s ein (Ruckler!).
  #pixelRatio() {
    const ultra = this.settings.data.graphics.quality === 'ultra';
    return this.#basePixelRatio() * (ultra ? 1 : (this.dynScale || 1));
  }

  #applyDyn() {
    const pr = this.#pixelRatio();
    if (Math.abs(this.renderer.getPixelRatio() - pr) > 1e-3) this.renderer.setPixelRatio(pr);
    if (this.postfx) { this.postfx.scale = this.dynScale || 1; this.postfx.resize(); }
  }

  // Automatische Leistung: ruckelt es (unter ~45 FPS), wird die Auflösung schrittweise gesenkt,
  // läuft es lange flüssig, wieder erhöht. Abschaltbar in Einstellungen -> Grafik.
  // Ziel: gleichmäßige ~60 Bilder/s. Die gefundene Stufe wird pro Grafikstufe gemerkt, damit das nächste
  // Rennen gleich flüssig startet (sonst ruckelt es die ersten Sekunden, bis die Automatik nachregelt).
  #autoQuality(dt) {
    const q = this.settings.data.graphics.quality;
    if (this.settings.data.graphics.auto === false) { if (this.dynScale !== 1) { this.dynScale = 1; this.#applyDyn(); } return; }
    const a = (this.aq ||= { t: 0, n: 0, good: 0, q: null, slow: 0, aoGood: 0, clock: 0, lastChange: -99, lastUp: -99, upBlock: 0 });
    if (a.q !== q) {   // Grafikstufe gewechselt: gemerkte Auflösung dieser Stufe nehmen
      a.q = q; a.t = 0; a.n = 0; a.good = 0;
      let saved = 0; try { saved = +localStorage.getItem('f1spiel.dyn.' + q); } catch { /* ohne Speicher */ }
      const want = saved >= 0.5 && saved <= 1 ? saved : 1;
      if (want !== (this.dynScale || 1)) { this.dynScale = want; this.#applyDyn(); }
    }
    // Menü und Pausen zählen nicht (da läuft eine andere Szene)
    if (this.inMenu || this.paused || dt > 0.25) return;
    a.t += dt;
    a.n++;
    a.clock += dt;
    if (a.t < 1.5) return;
    const grenze = +this.settings.data.graphics.bilder || 60, fps = a.n / a.t / Math.min(1, grenze / 60);   // selbst auf 30 begrenzt: dann sind 30 gut
    a.t = 0; a.n = 0;
    const before = this.dynScale || 1;
    // Ultra: erst die teure Umgebungsverdeckung abschalten, dann erst die Auflösung senken
    // (ein unschärferes Bild fällt viel mehr auf als etwas weniger weiche Schatten in den Ecken)
    // Reihenfolge beim Sparen: 1. Live-Spiegelung einfrieren (letztes Bild bleibt im Lack – fällt kaum auf),
    // 2. Umgebungsverdeckung aus, 3. Auflösung runter. Beim Erholen umgekehrt.
    const ao = this.postfx?.ao, rf = this.reflect;
    if (rf && !rf.frozen && fps < 56) { rf.frozen = true; a.good = 0; a.slow = 0; return; }
    if (ao?.enabled && fps < 54) { ao.enabled = false; a.good = 0; a.slow = 0; return; }
    if (ao && !ao.enabled && fps > 78 && ++a.aoGood >= 3) { ao.enabled = true; a.aoGood = 0; return; }
    if (rf?.frozen && (!ao || ao.enabled) && fps > 74 && ++a.aoGood >= 3) { rf.frozen = false; a.aoGood = 0; return; }
    // Auflösung nicht hin- und herpendeln lassen: nach jeder Änderung 6 s Pause; wenn ein Hochschalten
    // gleich wieder zurückgenommen werden musste, 40 s lang nicht mehr hochschalten (jede Änderung kostet kurz).
    if (a.clock - a.lastChange < 6) { a.good = 0; a.slow = 0; return; }
    if (fps < 40) { this.dynScale = Math.max(0.5, before - 0.15); a.good = 0; }
    else if (fps < 54) { if (++a.slow >= 2) { this.dynScale = Math.max(0.5, before - 0.1); a.slow = 0; } a.good = 0; }
    else if (fps > 58.5) { a.slow = 0; if (++a.good >= 3 && before < 1 && a.clock > a.upBlock) { this.dynScale = Math.min(1, before + 0.05); a.good = 0; } }
    else { a.good = 0; a.slow = 0; }
    if (this.dynScale !== before) {
      this.dynScale = Math.round(this.dynScale * 100) / 100;
      if (this.dynScale > before) a.lastUp = a.clock;
      else if (a.clock - a.lastUp < 12) a.upBlock = a.clock + 40;
      a.lastChange = a.clock;
      this.#applyDyn();
      try { localStorage.setItem('f1spiel.dyn.' + q, String(this.dynScale)); } catch { /* egal */ }
    }
  }

  // Hitzeflimmern: Auspuff des eigenen Autos (nicht im Cockpit) + des nächsten Autos davor, als Bildposition
  #heatSpots() {
    const out = [], cam = this.camera, v = (this.heatV ||= new THREE.Vector3());
    const fov = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const add = (car, k) => {
      v.set(0, 0.5, -2.25);
      car.object.localToWorld(v);
      const dist = v.distanceTo(cam.position);
      if (dist < 2 || dist > 60) return;
      v.project(cam);
      if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) return;
      out.push({ x: v.x * 0.5 + 0.5, y: v.y * 0.5 + 0.5, r: Math.min(0.2, (0.6 / dist) / fov * 0.5), k: k * (1 - Math.max(0, dist - 35) / 25) });
    };
    const p = this.player;
    if (!p) return out;
    // eigenes Auto: kein Flimmern mehr (die Wolke lag über dem ganzen Auto und hat es "schlängeln" lassen)
    let best = null, bd = 60;
    for (const c of this.cars) {
      if (c === p || c.object.visible === false) continue;
      const d = c.physics.position.distanceTo(p.physics.position);
      if (d < bd && (c.physics.position.clone().sub(p.physics.position)).dot(p.physics.forward) > 0) { bd = d; best = c; }
    }
    if (best) add(best, 0.5);
    return out;
  }

  #basePixelRatio() { return this.#stufenRatio() * (this.settings.data.graphics.aufl || 100) / 100; }
  #stufenRatio() {
    const q = this.settings.data.graphics.quality;
    // Retina-Bildschirme (Pixelfaktor 2) würden sonst 4x so viele Pixel rechnen – kaum schärfer, aber viel
    // langsamer. Ultra glättet Kanten zusätzlich selbst (Multisampling + Nachschärfen), daher reicht 1.5.
    if (q === 'ultra') return Math.min(devicePixelRatio, mobil() ? 1.2 : 1.5);   // iPad auf Ultra: Nachbearbeitung läuft je Bildpunkt, darum etwas kleiner
    return q === 'low' ? Math.min(devicePixelRatio, 1) * 0.75 : q === 'medium' ? Math.min(devicePixelRatio, 1.15) : Math.min(devicePixelRatio, RENDER.pixelRatioMax);
  }

  async load(onProgress) {
    await Promise.all([loadCarTemplate((p) => onProgress?.(p * 0.8)), loadProps()]);
    this.chase = new ChaseCamera(this.camera, this.settings);
    this.hud = new Hud();
    this.radio = new Radio(this.audio);
    this.hud.setCamera(this.chase.modeName);
    this.buildWorld(TRACK);
    this.touch = new TouchControls(this.input, this.settings);
    this.settingsMenu = new SettingsMenu(this.settings, {
      onClose: () => this.input.enabled = true,
      onTestSound: () => this.audio.test(),
      onTilt: () => this.touch.enableTilt(),
    });
    this.settings.onChange(() => this.applySettings());
    this.coinUi = new CoinDisplay();
    this.coinUi.set(this.save.coins);
    this.coinUi.show(true);
    this.wallet = new Wallet(this.save, (e) => {
      this.coinUi.change(e);
      if (e.wanted > 0) this.audio.coin();
      else this.audio.coinLoss();
    });
    this.hud.setMuted(this.audio.muted);
    this.showroom = new Showroom(this.renderer);
    this.showroom.setQuality(this.settings.data.graphics.quality);
    this.menu = new Menu(this);
    this.menu.registerView('garage', new GarageView(this));
    this.menu.registerView('builder', new BuilderView(this));
    this.menu.registerView('music', new MusicView(this));
    this.menu.registerView('shop', new ShopView(this));
    this.menu.registerView('friends', new FriendsView(this));
    this.menu.registerView('transfer', new TransferView(this));
    this.menu.registerView('race', new RaceSetupView(this, 'race'));
    this.menu.registerView('timetrial', new RaceSetupView(this, 'timetrial'));
    this.menu.registerView('drift', new RaceSetupView(this, 'drift'));
    this.menu.registerView('championship', new ChampionshipView(this));
    this.menu.registerView('challenges', new ChallengesView(this));
    this.menu.registerView('editor', new EditorView(this));
    this.menu.registerView('license', new LicenseView(this));
    this.menu.registerView('knockout', new RaceSetupView(this, 'knockout'));
    this.menu.registerView('ranked', new RankedView(this));
    this.menu.registerView('pursuit', new PursuitSetup(this));
    this.menu.registerView('life', new LifeSetup(this));
    this.menu.registerView('gtshop', new GtShop(this));
    this.daily = new Daily(this);
    this.challenges = new Challenges(this);
    this.photo = new PhotoMode(this);
    this.input.onPress('photo', () => this.photo.toggle());

    this.input.onPress('camera', () => {
      if (this.replay) return;
      this.chase.next();
      this.hud.setCamera(this.chase.modeName);
    });
    this.input.onPress('reset', () => this.player && !this.paused && this.player.resetToTrack());
    this.input.onPress('pause', () => {
      if (this.inMenu) { if (this.menu.view !== 'main' && !this.settingsMenu.isOpen && !this.menu.heim()) { this.menu.show('main'); this.showPlayerCar(); } }
      else if (this.replay) this.stopReplay();
      else this.togglePause();
    });
    this.input.onPress('mute', () => this.#toggleMute());
    this.input.onPress('line', () => this.#toggleLine());
    this.input.onPress('horn', () => this.honk());
    this.input.onPress('map', () => this.settings.set('hud.minimap', !this.settings.data.hud.minimap));
    addEventListener('keydown', (e) => {
      if (e.code !== 'Enter' || e.target?.tagName === 'INPUT') return;
      if (!this.started) this.#pressStart();
      else if (this.license?.state === 'done' && !this.inMenu) this.startLicense(this.license.test.id);
      else if (this.race?.state === 'finished' && !this.inMenu && !document.querySelector('#finish').classList.contains('hidden')) {
        if (this.mode === 'friends') this.openMenu('friends');
        else if (this.raceOptions?.championship) this.openMenu('championship');
        else if (this.raceOptions?.ranked) this.startRanked();
        else this.startRace();
      }
    });
    document.querySelectorAll('[data-action]').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.audio.click();
        const a = b.dataset.action;
        if (a === 'start') this.#pressStart();
        if (a === 'restart') { if (this.pursuit?.online) this.openMenu('friends'); else if (this.pursuit) this.startPursuit(true); else if (this.mode === 'friends') this.openMenu('friends'); else if (this.raceOptions?.ranked) this.startRanked(); else this.startRace(); }
        if (a === 'resume') this.togglePause(false);
        if (a === 'replay') this.startReplay();
        if (a === 'pause') this.togglePause();
        if (a === 'mute') this.#toggleMute();
        if (a === 'settings') this.openSettings();
        if (a === 'device') this.settings.set('device', this.settings.touchMode ? 'pc' : 'touch');
        if (a === 'menu') { if (this.#fragtNach(b)) return; const fr = (this.mode === 'friends' || this.pursuit?.online) && this.friends.inRoom; if (this.pursuit?.wahl && (!fr || this.treff.an)) { this.togglePause(false); this.pursuit.wahl.zeige(); } else if (!fr && !this.altesMenue) this.menue(); else if (!fr && this.heimat && !this.pursuit?.lifeMap) this.heim(); else { this.heimat = false; this.withLoading('Zurück ins Menü …', () => this.openMenu(fr ? 'friends' : 'main')); } }
        if (a === 'champ-next') this.openMenu('championship');
        if (a === 'photo') { if (this.paused) this.togglePause(false); this.photo.toggle(); }
        if (a === 'line') this.#toggleLine();
        if (a === 'horn') this.honk();
      }));
    this.applySettings();
  }

  // Strecke + Umgebung bauen (bei jedem Streckenwechsel neu).
  // cond = { time: 'day'|'sunset'|'night', weather: 'clear'|'cloudy'|'rain' }
  buildWorld(trackId, cond = {}) {
    const layout = TRACK_LAYOUTS[trackId] || TRACK_LAYOUTS[TRACK];
    const theme = layout.theme || {};
    this.trackTheme = theme;
    const wahl = (v) => (v && v !== 'auto' ? v : null);   // auto = so, wie es zur Strecke gehört
    const time = wahl(cond.time) || theme.time || 'day', weather = wahl(cond.weather) || theme.weather || 'clear';
    const key = [trackId, time, weather, this.settings.data.graphics.quality].join('|');
    if (this.worldKey === key) return;
    this.disposeWorld();
    fotoFrei('stadt');   // Fotos der Stadt braucht das Rennen nicht
    this.scene = new THREE.Scene();
    if (!this.modelleVor) { this.modelleVor = true; setTimeout(() => { const q = this.settings.data.graphics.quality; modelleLaden(q); if (!KLEINES_GERAET) fotoWarten(['innen', 'figur', 'stadt'], q); }, 600); }   // schon auf der Startseite holen
    this.fotosF1 = fotoLaden('f1', this.settings.data.graphics.quality);   // vor dem Bau, damit die Materialien die Foto-Stufe kennen
    this.track = new Track(trackId, layout);
    if (this.settings.data.graphics.quality === 'ultra') ultraRoad(this.track);
    this.scene.add(this.track.group);
    this.decor = new TrackDecor(this.track, { scenery: theme.scenery, ultra: this.settings.data.graphics.quality === 'ultra', quality: this.settings.data.graphics.quality, night: time === 'night', dark: time !== 'day' });
    this.scene.add(this.decor.group);
    const center = new THREE.Vector3();
    layout.points.forEach(([x, z]) => center.add(new THREE.Vector3(x, 0, z)));
    center.divideScalar(layout.points.length);
    const q = this.settings.data.graphics.quality;
    this.env = new Environment(this.scene, this.renderer, center, { ...theme, time, weather, cloudOctaves: q === 'low' ? 2 : q === 'medium' ? 3 : 5, ultra: q === 'ultra', photo: q === 'high', mittel: q === 'medium' });
    // Eigene Landschaft je Strecke (Stadt, Küste, Wüste, Berge, Park)
    this.scenery = theme.scenery ? new Scenery(this.track, this.decor, theme.scenery, { night: time === 'night', dark: time !== 'day', ultra: this.settings.data.graphics.quality === 'ultra' }) : null;
    if (this.scenery) this.scene.add(this.scenery.group);
    this.life = null;
    if (q !== 'low') { try { this.life = new RaceLife(this.track, this.decor, { quality: q, scenery: theme.scenery || 'park', night: time === 'night', rain: weather === 'rain' }); this.scene.add(this.life.group); } catch (e) { console.error('RaceLife', e); } }
    this.exposure = this.renderer.toneMappingExposure;
    this.conditions = { time, weather, base: this.track.layout.grip || 1, grip: (weather === 'rain' ? 0.8 : 1) * (this.track.layout.grip || 1), wet: weather === 'rain' ? 1 : 0 };
    this.weatherDirty = false;
    this.track.setConditions({ wet: weather === 'rain', night: time === 'night' });
    this.sparks = new Sparks(this.scene);
    this.skids = new SkidMarks(this.scene);
    this.smoke = new Smoke(this.scene);
    // Unterboden-Funken (Hoch + Ultra)
    this.plank = q === 'high' || q === 'ultra' ? new PlankSparks(this.scene) : null;
    this.plank?.setNight(time === 'night');
    this.minimap = new Minimap(this.track, document.querySelector('#minimap canvas'));
    this.racingLine = this.track.buildRacingLineMesh();
    this.scene.add(this.racingLine);
    this.#pitBox();
    this.audio.raining = weather === 'rain';
    this.worldKey = key;   // erst jetzt: bricht der Bau ab, wird beim nächsten Versuch neu gebaut
    if (this.hud) this.applySettings();
  }

  // alte Welt (Strecke, Landschaft, Licht) freigeben – Autos räumt startRace auf
  disposeWorld() {
    if (!this.scene) return;
    for (const c of [...(this.allCars || []), ...(this.cars || [])]) this.scene.remove(c.object);
    this.life?.dispose(); this.life = null; this.feier?.dispose(); this.feier = null;
    disposeTree(this.scene);
    this.scene.environment?.dispose?.();
    this.env?.dispose?.();
    this.scene.background?.isTexture && this.scene.background.dispose();
    this.worldKey = null;
  }

  // 🚨 Verfolgungsjagd im Neon-Viertel (eigener Modus, kein Rennen)
  // Ladebildschirm zeigen, erst danach arbeiten (sonst friert das Bild ohne Erklärung ein).
  // fn darf ein Promise liefern; fail(e) wird bei einem Fehler aufgerufen.
  async withLoading(text, fn, fail = null) {
    if (this.loadingNow) return;
    this.loadingNow = true;
    const ld = document.querySelector('#loading'), hint = ld.querySelector('.hint'), bar = ld.querySelector('.bar');
    hint.textContent = text;
    bar.classList.add('run');
    ld.classList.remove('hidden');
    const paint = () => new Promise((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });
    await paint();
    try { lichtVorweg(this.renderer); await fn(); await bisVollstaendig(this.renderer); } catch (e) {
      console.error(e);
      if (fail) fail(e);
      hint.textContent = 'Das Laden hat nicht geklappt. Zurück ins Menü …';
      await new Promise((r) => setTimeout(r, 1600));
      if (!this.inMenu) try { this.openMenu('main'); } catch (e2) { console.error(e2); }
    }
    this.loadingNow = false;
    await paint();
    ld.classList.add('hidden');
    bar.classList.remove('run');
  }

  // Im Menü schon vorarbeiten: gewählte Karte laden/berechnen, solange man noch auswählt
  warmPursuit() {
    clearTimeout(this.warmT);
    this.warmT = setTimeout(async () => {
      const busy = () => !this.inMenu || this.loadingNow || this.menu.view !== 'pursuit';
      if (busy()) return;
      const map = this.#chaseMap();
      try {
        if (map === 'follower' && !this.fcChase && NEW_CITY) this.fcChase = await prepareIslandCity();
        if (map === 'big') plan();
        await new Promise((r) => setTimeout(r, 350));
        if (!busy() && (this.#chaseMap()) === map && (map !== 'follower' || this.fcChase?.island)) getCity(map === 'big' ? 'big' : map === 'follower' ? 'follower' : 'neon', this.settings.data.graphics.quality, map === 'follower' ? this.fcChase : null);
      } catch { /* wird beim Start nochmal versucht */ }
    }, 900);
  }

  // Eine Welt: nach Rennen, Drift oder Überfall geht es zurück in die Stadt, wenn man von dort gestartet ist
  heim() { return !this.altesMenue ? this.menue() : this.heimat ? this.stadt(this.heimOrt) : this.openMenu('main'); }
  // "Was willst du machen?" liegt über der Stadt: aus einem Rennen heraus erst zurück in die Stadt
  get altesMenue() { return /menue/.test(location.search); }
  menue() { if (this.pursuit?.wahl) return this.pursuit.wahl.zeige(); this.wahlAuf = true; return this.stadt(this.heimOrt); }
  // Mitten im Rennen oder Überfall: erst beim zweiten Tippen wirklich abbrechen
  #fragtNach(b) {
    if (!b.closest('#pause') || this.pursuit?.lifeMap || this.altesMenue || b.dataset.sicher) return false;
    const alt = b.textContent; b.dataset.sicher = '1'; b.textContent = 'Wirklich abbrechen?'; b.classList.add('sicher'); setTimeout(() => { delete b.dataset.sicher; b.textContent = alt; b.classList.remove('sicher'); }, 3500); return true;
  }
  stadt(ort = 'home') { this.heimat = true; this.heimOrt = ort || 'home'; return this.startPursuit(true, 'big'); }
  // Auswahl von einem Ort in der Stadt öffnen (bleibt = danach wieder in die Stadt)
  menueVonStadt(view, bleibt = true) { this.heimat = bleibt; return this.withLoading('Einen Moment …', () => this.openMenu(view)); }

  startPursuit(quick = false, life = this.pursuit?.lifeMap || null) {
    const street = !life && this.save.pursuit?.mode === 'street' ? streetOptions(this.save) : null;
    if (street) { ownSong.load(); ownSong.unlock(); }
    const map = street ? (street.place === 'neon' ? 'neon' : 'big') : life || this.save.pursuit?.map, follower = map === 'follower', big = map === 'big';
    return this.withLoading(`${big ? 'Apex City' : follower ? 'Follower City' : 'Neon-Viertel'} wird geladen …`, async () => {
      // Follower City: Stadt-Modell + Höhenkarte erst laden (einmal pro Sitzung)
      if (follower && !this.fcChase) this.fcChase = await (NEW_CITY ? prepareIslandCity() : prepareFollowerChase(this.renderer));
      { const q = this.settings.data.graphics.quality; await Promise.all([fotoWarten(life ? ['innen', 'figur', 'stadt'] : ['stadt', 'figur', 'innen'], q, 1.8), modelleLaden(q)]); } this.#buildPursuit(quick, null, life, street); if (this.wahlAuf && life) { try { this.pursuit?.wahl?.zeige(); } catch (e) { console.error(e); } } this.wahlAuf = false;
    });
  }

  // Der große Coup zu zweit (vom Host in der Freunde-Lobby gestartet)
  startCoupDuo(o) {
    if (this.loadingNow) { setTimeout(() => this.startCoupDuo(o), 100); return; }
    this.settingsMenu?.close?.();
    return this.withLoading(o.life ? `${o.life === 'follower' ? 'Follower City' : 'Apex City'} wird geladen …` : 'Der große Coup wird geladen …', async () => {
      if (o.life === 'follower' && !this.fcChase) this.fcChase = await (NEW_CITY ? prepareIslandCity() : prepareFollowerChase(this.renderer));
      await Promise.all([fotoWarten(['stadt', 'innen', 'figur'], this.settings.data.graphics.quality), modelleLaden(this.settings.data.graphics.quality)]); this.#buildPursuit(true, o, o.life || null);
    });
  }

  // Welche Stadt gerade ausgewählt ist (fürs Vorladen im Menü)
  #chaseMap() { const p = this.save.pursuit || {}; return p.mode === 'street' ? (['berg', 'hafen'].includes(p.street?.place) ? 'big' : 'neon') : p.map || 'neon'; }

  // Midnight Drift gegen einen Freund (vom Host in der Lobby gestartet): gleiche Startzahl = gleiche Strecke
  startStreetDuo(o) {
    if (this.loadingNow) { setTimeout(() => this.startStreetDuo(o), 100); return; }
    this.settingsMenu?.close?.();
    return this.withLoading(`${o.place === 'neon' ? 'Neon-Viertel' : 'Apex City'} wird geladen …`, async () => { await Promise.all([fotoWarten(['stadt', 'innen', 'figur'], this.settings.data.graphics.quality), modelleLaden(this.settings.data.graphics.quality)]); this.#buildPursuit(true, null, null, { type: o.type, place: o.place, seed: Math.floor(Number(o.go) % 1e9) || 1, net: new StreetNet(this, o) }); });
  }

  #buildPursuit(quick, duo = null, life = null, street = null) {
    const map = street ? (street.place === 'neon' ? 'neon' : 'big') : life || this.save.pursuit?.map;
    this.pursuit?.dispose();
    this.pursuit = null;
    setTimeout(() => this.friendList?.poke(), 0);
    this.music.stop();
    this.menu.hide();
    this.inMenu = false;
    document.body.classList.remove('in-menu');
    this.endFlyover(true);
    document.querySelector('#finish').classList.add('hidden');
    this.paused = false;
    document.querySelector('#pause').classList.add('hidden');
    this.ghost?.dispose(); this.ghost = null;
    this.medalGhost?.dispose(); this.medalGhost = null;
    this.trails?.forEach((t) => t.dispose(this.scene)); this.trails = null;
    this.replay?.dispose(); this.replay = null;
    if (this.podium) { this.podium.dispose(); this.podium = null; document.body.classList.remove('podium-mode'); }
    document.body.classList.remove('replay-mode');
    this.license?.dispose(); this.license = null;
    // Reste eines F1-Rennens (z. B. wenn ein Freund mitten im Rennen startet)
    this.gridFilm?.end(true); this.finishFilm?.end(); this.missions?.hide(); this.photo?.toggle(false);
    document.querySelector('#quali-ui')?.remove(); document.querySelector('#rankprog')?.remove();
    this.#clearRaceBoxes();
    this.#clearCars();
    this.race = null;
    fotoFrei('f1');   // Fotos der Rennstrecken braucht die Stadt nicht
    this.pursuit = new Pursuit(this, { quick, duo, life, street, big: (!!duo && !life) || map === 'big', follower: (!duo || life) && map === 'follower' ? this.fcChase : null });
    this.pursuit.start();
    if (street) this.music.play(street.boss != null ? 'lastboss' : 'midnight');
    this.started = true;
    this.pursuit.showAllForCompile(true);
    this.#precompile();
    this.pursuit.showAllForCompile(false);
  }

  // Alle Autos des letzten Rennens wegräumen, auch die im Knockout ausgeschiedenen
  #clearCars() {
    for (const c of new Set([...(this.allCars || []), ...(this.cars || [])])) { this.scene.remove(c.object); disposeTree(c.object); }
    this.allCars = []; this.cars = [];
  }

  // Drift-Uhr, Drift-Ergebnis und Tutorial-Karte wegräumen (hängen direkt an der Seite)
  #clearRaceBoxes() {
    document.querySelectorAll('#dc-hud, #dc-result, #dtut').forEach((e) => e.remove());
    document.querySelectorAll('.tut-glow').forEach((e) => e.classList.remove('tut-glow'));
    const dh = document.querySelector('#drift-hud'); if (dh) dh.className = '';
  }

  // Boxen-Feld auf der Start-Ziel-Geraden (Seite der Boxengebäude)
  #pitBox() {
    const tr = this.track, p = tr.pointAt(PIT.s);
    this.pitOffset = -(tr.halfWidth - 2.8);
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.strokeStyle = '#FFC83D';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 112, 240);
    ctx.fillStyle = 'rgba(255,200,61,.18)';
    ctx.fillRect(8, 8, 112, 240);
    ctx.fillStyle = '#FFC83D';
    ctx.font = 'italic 900 48px Arial Black, Arial';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(64, 128);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('PIT', 0, 16);
    ctx.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, PIT.len), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8 }));
    m.rotation.set(-Math.PI / 2, 0, Math.atan2(p.tangent.x, p.tangent.z));
    m.position.copy(p.pos).addScaledVector(p.side, this.pitOffset).setY(0.09);
    this.scene.add(m);
  }

  // Startbildschirm: erster Klick/Tipp schaltet Ton frei und startet das Rennen
  showPressStart() {
    document.querySelector('#press-start').classList.remove('hidden');
  }

  #pressStart() {
    if (this.started) return;
    this.started = true;
    this.audio.unlock();
    this.touch.start();   // Kippen zum Lenken braucht einen Tipp des Spielers
    document.querySelector('#press-start').classList.add('hidden');
    document.querySelector('#top-buttons').classList.remove('hidden');
    const stadt = this.save.profile.onboarded && this.save.profile.teamChosen && !/menue/.test(location.search);   // ?menue = im Menü starten (Tests)
    this.openMenu();
    this.news = new News(this);
    if (stadt) { this.stadt(); return; }
    const after = () => { this.daily?.check(); this.news.check(); if (!/menue/.test(location.search)) this.stadt(); };
    if (!this.save.profile.onboarded) new Onboarding(this, after);
    else if (!this.save.profile.teamChosen) new Onboarding(this, after, true);   // alte Spielstände: Team einmal wählen
    else after();
  }

  // ------------------------------------------------------------ Menü

  openMenu(view = 'main') {
    const vorher = !this.inMenu && !this.pursuit?.lifeMap;   // kommt gerade aus einem Rennen oder Überfall
    this.gridFilm?.end(true); this.finishFilm?.end(); this.missions?.hide();
    this.friendList?.poke();
    document.querySelector('#rankprog')?.remove();
    this.#clearRaceBoxes();
    this.endFlyover(true);
    document.querySelector('#quali-ui')?.remove();
    this.license?.dispose(); this.license = null;
    if (this.replay) { this.replay.dispose(); this.replay = null; document.body.classList.remove('replay-mode'); }
    if (this.podium) { this.podium.dispose(); this.podium = null; document.body.classList.remove('podium-mode'); }
    this.photo?.toggle(false);
    if (this.pursuit) { this.pursuit.dispose(); this.pursuit = null; this.worldKey = null; }
    clearInterval(this.friendsFinishTimer);
    if (this.mode === 'friends' && this.friends.racing) this.friends.backToLobby();
    this.ghost?.dispose();
    this.ghost = null;
    this.medalGhost?.dispose();
    this.medalGhost = null;
    this.paused = false;
    document.querySelector('#pause').classList.add('hidden');
    document.querySelector('#finish').classList.add('hidden');
    this.#clearCars();
    this.trails?.forEach((t) => t.dispose(this.scene));
    this.trails = null;
    this.race = null;
    this.player = null;
    this.inMenu = true;
    this.hud.show(false);
    document.body.classList.add('in-menu');
    this.applySettings();
    this.showPlayerCar();
    this.menu.show(view); if (view === 'friends' && vorher) this.treff?.zurueck();
  }

  // Im Menü läuft der ausgewählte Lobby-Song
  lobbyMusic() {
    if (!this.inMenu) return;
    const id = this.save.music?.selected;
    if (id) this.music.play(id); else this.music.stop();
  }

  // Freunde-Rennen: vom Host ausgelöst (auch mitten im Menü)
  startFriendsRace(o) {
    if (this.loadingNow) { setTimeout(() => this.startFriendsRace(o), 100); return; }   // lädt gerade etwas anderes -> gleich danach
    this.withLoading('Rennen mit Freunden wird geladen …', () => this.#friendsRace(o));
  }

  #friendsRace(o) {
    if (this.pursuit) { this.pursuit.dispose(); this.pursuit = null; this.worldKey = null; }   // direkt aus der Stadt gestartet
    this.music.stop();
    this.menu.hide();
    this.settingsMenu?.close?.();
    this.inMenu = false;
    document.body.classList.remove('in-menu');
    this.friendsMode = o.fmode || 'race';
    this.friendsEndAt = o.endAt || null;
    this.startRace({ mode: 'friends', track: o.track, laps: o.laps, time: o.time || 'day', weather: o.weather || 'clear', championship: null, ranked: false, gridOrder: null, driftChallenge: false, driftTutorial: false, tyre: null, wing: TRACK_LAYOUTS[o.track]?.wing ?? 0, friendsSlot: o.slot, friendsCount: o.count, lightsOut: o.lightsOut, flyUntil: o.lightsOut ? o.lightsOut - LIGHTS_SEQ * 1000 : null });
    this.friends.raceStarted();
    this.friendsMode = o.fmode || 'race';
    this.friendsEndAt = o.endAt || null;
    this.friendsWarn = 0;
  }

  // Freunde-Knockout: ich bin raus
  friendsOut(k) {
    if (!this.race || this.race.state !== 'racing') return;
    this.race.state = 'finished';
    const t = this.race.tracker(this.player);
    this.hud.message('RAUS!', 'lap', `Du warst in Runde ${k} Letzter`, 2400);
    this.race.onEvent({ type: 'finish', car: this.player, total: this.race.time, best: t.best, laps: t.laps, out: true });
  }

  // Freunde-Knockout: ein Freund ist raus
  friendsKnockedOut(name, left) {
    if (this.race?.state !== 'racing') return;
    this.hud.message(`${name.toUpperCase()} IST RAUS`, 'lap', `Noch ${left} im Rennen`, 1800);
    this.audio.cheer?.();
  }

  // Fahrschule: eine Prüfung starten
  startLicense(id) {
    const t = testById(id);
    if (!t) return;
    this.licenseId = id;
    this.startFromMenu('license', { track: t.track, time: t.time, weather: t.weather, laps: t.laps || 99, tyre: t.weather === 'rain' ? 'inter' : 'medium', wing: 0, championship: null, gridOrder: null });
  }

  startFromMenu(mode, extra = {}) {
    // Ranked nur, wenn ausdrücklich gewünscht; auch sonst nichts aus dem letzten Rennen mitnehmen (Reifen, Flügel, Tutorial …)
    if (this.pursuit) { this.pursuit.dispose(); this.pursuit = null; this.worldKey = null; }   // direkt aus der Stadt gestartet
    extra = { ranked: false, championship: null, laps: null, time: null, weather: null, tyre: null, medalGhost: 0, driftTutorial: false, wing: TRACK_LAYOUTS[extra.track || this.raceOptions?.track]?.wing ?? 0, ...extra };
    this.music.stop();
    this.menu.hide();
    this.inMenu = false;
    document.body.classList.remove('in-menu');
    if (mode === 'drift') {
      // beim allerersten Mal zuerst das Tutorial
      const tut = extra.tutorial || !this.save.driftTutDone;
      return this.#loadRace({ ...extra, mode: 'timetrial', gridOrder: null, laps: 99, medalGhost: 0, driftChallenge: !tut, driftTutorial: tut });
    }
    const quali = (mode === 'race' || mode === 'championship') && this.settings.data.race.grid === 'quali' && !extra.gridOrder && !extra.ranked;
    if (quali) return this.startQualifying(mode, { ...extra, driftChallenge: false });
    this.#loadRace({ mode, gridOrder: null, driftChallenge: false, ...extra });
  }

  // Rennen mit Ladebildschirm starten
  #loadRace(o) {
    const L = TRACK_LAYOUTS[o.track || this.raceOptions?.track || TRACK];
    return this.withLoading(`${L?.name || 'Strecke'} wird geladen …`, async () => { this.startRace(o); await Promise.race([this.fotosF1, new Promise((r) => setTimeout(r, 6000))]); });   // auf die Fotos warten, höchstens 6 Sekunden
  }

  // Nach Ranked: Rang-Abzeichen mit Fortschritts-Ring (füllt sich mit den RP, voll = nächster Rang)
  #rankUpFx(rr, race, tries = 0) {
    // erst wenn Siegerehrung vorbei ist und die Ergebnisliste zu sehen ist (sonst zu viel auf einmal)
    const finish = document.querySelector('#finish');
    if (this.inMenu || !race || this.race !== race) return;   // schon im nächsten Rennen
    if ((this.podium || finish.classList.contains('hidden')) && tries < 80) { setTimeout(() => this.#rankUpFx(rr, race, tries + 1), 500); return; }
    showRankProgress(this, rr);
  }

  // Ranked: zufällige Strecke, Bots so stark wie der eigene Rang (nicht einstellbar)
  startRanked() {
    const track = nextRankedTrack(this.raceOptions?.ranked ? this.raceOptions.track : null);
    this.rankedRound = null;
    this.startFromMenu('race', { track, time: 'auto', weather: 'auto', laps: RANKED_LAPS, tyre: null, wing: TRACK_LAYOUTS[track]?.wing ?? 0, medalGhost: 0, championship: null, gridOrder: null, ranked: true });
  }

  // Qualifying: eine Runde allein, dann Startaufstellung nach Zeit
  startQualifying(nextMode, extra = {}) {
    this.qualiNext = { mode: nextMode, extra };
    this.#loadRace({ ...extra, mode: 'quali', laps: 1, gridOrder: null }).then(() => this.#qualiIntro());
  }

  #qualiIntro() {
    if (this.inMenu || this.mode !== 'quali') return;
    this.hud.message('QUALIFYING', 'lap', 'Fahr eine schnelle Runde – sie bestimmt deinen Startplatz', 2600);
    setTimeout(() => this.radio?.say('Qualifying! Eine Runde, gib alles. Aber bleib innerhalb der weißen Linien.', { key: 'quali' }), 1800);
  }

  async #qualiFinish(lapTime) {
    const invalid = (this.limits?.strikes || 0) > 0;
    const rs = this.settings.data.race;
    const me = this.playerTeamId();
    const nAI = Math.min(rs.opponents, Object.keys(TEAMS).length - 1);
    const rivals = Object.keys(TEAMS).filter((t) => t !== me).sort(() => Math.random() - 0.5).slice(0, nAI);
    this.hud.message('Auswertung …', 'lap', 'Die anderen Teams fahren ihre Runden', 4000);
    const ai = await simulateQualifying(this.track, rivals.map((t) => ({ teamId: t, skill: 0.985 + Math.random() * 0.03 })), rs.difficulty, this.conditions.grip);
    if (this.mode !== 'quali' || this.inMenu) return;
    const list = ai.map((r) => ({ ...r, ...teamInfo(r.teamId) }));
    list.push({ teamId: me, time: lapTime, player: true, invalid, ...teamInfo(me), color: this.playerCarInfo().colors.primary });
    list.sort((a, b) => (a.invalid - b.invalid) || a.time - b.time);
    const pos = list.findIndex((r) => r.player) + 1;
    if (pos === 1 && !invalid) {
      this.wallet.add(35, 'Pole Position');
      this.audio.fanfare();
      this.save.stats.poles = (this.save.stats.poles || 0) + 1;
      writeSave(this.save);
      setTimeout(() => this.checkAchievements({}), 1200);
    }
    const { mode, extra } = this.qualiNext;
    showQualiResults(list, {
      playerName: this.playerCarInfo().name, invalid,
      onRace: () => this.#loadRace({ mode, ...extra, laps: extra.laps, gridOrder: list.map((r) => (r.player ? 'player' : r.teamId)) }),
      onRetry: () => this.startQualifying(mode, extra),
      onMenu: () => this.heim(),
    });
  }

  // Name, Farben und Werte des aktuell gewählten Autos
  playerCarInfo() {
    if (this.save.selectedCar === 'custom' && this.customCarInfo) return this.customCarInfo();
    const t = TEAMS[this.playerTeamId()], m = modelById(this.save.model);
    return { ...t, name: m.id === 'base' ? t.name : `${t.name} ${m.name}`, colors: { ...t.colors, ...(m.finish ? { finish: m.finish } : {}) }, stats: { speed: m.bonus, accel: m.bonus, grip: m.bonus } };
  }

  // Hupe (Taste H oder Knopf). Im Freunde-Modus hören es die anderen auch.
  honk(kind) {
    const h = kind || equipped(this.save, 'horn')?.horn;
    if (!h) return;
    const now = performance.now();
    if (!kind && now - (this.lastHonk || 0) < 700) return;
    this.lastHonk = now;
    this.audio.unlock?.();
    this.audio.horn(h);
    if (!kind && this.friends?.inRoom) this.friends.honk(h);
  }

  showPlayerCar() {
    this.friends?.inRoom && this.friends.refreshInfo();
    const info = this.playerCarInfo();
    this.showroom.showCar({ ...(info.livery || info.colors), ...this.#glow() }, { helmet: this.save.profile.helmet, ...this.#modelOpts(info) });
  }

  // Im Baukasten immer das eigene Auto zeigen
  // preview = { Platz: Teil-Id } zum Anprobieren, ohne zu kaufen
  showCustomCar(preview) {
    const info = this.customCarInfo(preview);
    this.showroom.showCar(info.livery, { helmet: this.save.profile.helmet, ...this.#modelOpts(info) });
  }

  #modelOpts(info) {
    return info.model || { number: info.number, text: info.name };
  }

  // Das eigene Auto als "Team"
  customCarInfo(preview) {
    const c = { ...DEFAULT_CUSTOM, ...(this.save.custom || {}) };
    c.parts = { ...DEFAULT_CUSTOM.parts, ...c.parts, ...(preview?.parts || {}) };
    for (const k of ['rim', 'finish', 'pattern']) if (preview?.[k]) c[k] = preview[k];
    const { shape, extras, missing, engine } = customShape(c);
    const b = partsBonus(c);
    return {
      name: c.name, short: 'YOU', number: this.save.profile.number,
      livery: { primary: c.primary, secondary: c.secondary, accent: c.accent, finish: c.finish, pattern: c.pattern, rim: RIMS.find((r) => r.id === c.rim) },
      colors: { primary: c.primary, secondary: c.secondary, accent: c.accent },
      stats: { speed: b.speed, accel: b.accel, grip: b.grip },
      model: { number: this.save.profile.number, text: c.name, shape, extras, missing, engine },
    };
  }

  customBonus() {
    return partsBonus({ ...DEFAULT_CUSTOM, ...(this.save.custom || {}) });
  }

  // Unterboden-Licht ab Tuning-Rang Bronze (Durchschnitt aller Teile)
  #glow() {
    const cg = equipped(this.save, 'glow');
    if (cg) return { glow: cg.color.startsWith('#') ? cg.color : '#' + fxColor(cg.color, 0).getHexString(), glowStrength: 1.3 };
    const avg = totalLevel(this.save, this.save.selectedCar) / TUNING_PARTS.length;
    if (avg < 10) return {};
    return { glow: tierOf(avg).color, glowStrength: avg / 50 };
  }

  // Werte des Spieler-Autos inkl. Tuning
  playerStats(teamId) {
    const m = modelById(this.save.model).bonus;
    let base = { speed: m, accel: m, grip: m };
    if (this.save.selectedCar === 'custom' && this.customBonus) {
      // Eigenes Auto: Teile + deine höchste Modell-Stufe + 3 % Extra -> voll ausgebaut immer das schnellste Auto
      const cb = this.customBonus(), top = Math.max(...(this.save.models || ['base']).map((id) => modelById(id).bonus)) * 1.03;
      base = { ...cb, speed: (cb.speed ?? 1) * top, accel: (cb.accel ?? 1) * top, grip: (cb.grip ?? 1) * top };
    }
    const tun = tuningBonus(this.save, this.save.selectedCar);
    const b = {};
    for (const k of Object.keys(tun)) b[k] = tun[k] * (base[k] ?? 1);
    return computeStats(teamId, b);
  }

  // Leistungs-Zahl fürs Menü (1.00 = Serien-Auto)
  performanceIndex() {
    const st = this.playerStats(this.playerTeamId());
    const base = computeStats('none');
    return (st.maxSpeed / base.maxSpeed + st.acceleration / base.acceleration + st.grip / base.grip + (st.brakeDecel / base.brakeDecel) * 0.5 + (st.aero / base.aero) * 0.3) / 3.8;
  }

  trackName(id) {
    return TRACK_LAYOUTS[id]?.name || id;
  }

  // Großes Banner in der Bildschirmmitte
  celebrate(text, sub = '') {
    const box = document.querySelector('#celebrate');
    const el = document.createElement('div');
    el.className = 'cb';
    el.textContent = text;
    if (sub) {
      const s = document.createElement('small');
      s.textContent = sub;
      el.appendChild(s);
    }
    box.appendChild(el);
    setTimeout(() => el.remove(), 2900);
  }

  // Coins sofort gutschreiben und speichern, aber erst später anzeigen: gibt die Funktion fürs Anzeigen zurück.
  // So geht nichts verloren, wenn man vor der Meldung das Spiel schließt.
  bookCoins(amount, reason) {
    const w = this.wallet, show = w.onChange; let info = null;
    w.onChange = (e) => { info = e; };
    try { w.add(amount, reason); } finally { w.onChange = show; }
    return () => info && show({ ...info, total: this.save.coins });
  }

  // Erfahrungspunkte; bei Level-Aufstieg gibt es Coins
  addXp(amount) {
    const before = levelInfo(this.save.profile.xp).level;
    this.save.profile.xp += Math.round(amount);
    const after = levelInfo(this.save.profile.xp).level;
    if (after > before) {
      const reward = 60 + after * 15, show = this.bookCoins(reward, `Level ${after}`);
      setTimeout(() => {
        this.celebrate(`Level ${after}!`, `+${reward} Coins`);
        show();
        this.audio.fanfare();
      }, 2600);
    }
    writeSave(this.save);
  }

  #toggleLine() {
    const on = !this.settings.data.race.racingLine;
    this.settings.set('race.racingLine', on);
    document.querySelectorAll('[data-action="line"]').forEach((b) => b.classList.toggle('off', !on));
  }

  #toggleMute() {
    this.audio.unlock();
    this.hud.setMuted(this.audio.toggleMute());
    this.#syncButtons();
  }

  openSettings() {
    if ((this.pursuit || (this.race && this.race.state !== 'finished')) && !this.paused) this.togglePause(true);
    this.input.enabled = false;
    this.settingsMenu.open(this.settings.touchMode && this.settingsMenu.tab === 'controls' ? 'touch' : undefined);
  }

  #syncButtons() {
    const mute = document.querySelector('[data-action="mute"]');
    mute.querySelector('.waves').classList.toggle('hidden', this.audio.muted);
    mute.querySelector('.x').classList.toggle('hidden', !this.audio.muted);
    mute.classList.toggle('attention', !this.audio.muted && this.started && !this.audio.running);
    document.querySelectorAll('.pz-mute').forEach((e) => (e.textContent = this.audio.muted ? 'Ton an' : 'Ton aus'));
    const touch = this.settings.touchMode;
    document.querySelector('.ic-phone').classList.toggle('hidden', touch);
    document.querySelector('.ic-pc').classList.toggle('hidden', !touch);
  }

  // Einstellungen anwenden (wird bei jeder Änderung aufgerufen)
  applySettings() {
    const d = this.settings.data;
    this.showroom?.setQuality(d.graphics.quality);
    setCarDetail(d.graphics.quality);   // gilt für alle Autos, die ab jetzt gebaut werden
    // nur wenn sich wirklich etwas ändert (jede Canvas-Größenänderung lässt das Bild kurz einfrieren)
    if (Math.abs(this.renderer.getPixelRatio() - this.#pixelRatio()) > 1e-3) this.renderer.setPixelRatio(this.#pixelRatio());
    const sq = d.graphics.schatten; this.env.sun.castShadow = sq !== 'aus';
    // Schattenauflösung je nach Grafikstufe
    const q = d.graphics.quality;
    const ms = sq === 'ultra' ? (mobil() ? 2048 : 4096) : sq === 'hoch' ? 2048 : 1024;
    const st = q === 'high' || q === 'ultra' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (this.renderer.shadowMap.type !== st) { this.renderer.shadowMap.type = st; this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); }); }
    // Ultra: Nachbearbeitung (Bloom, Kantenglättung, Farbkorrektur)
    if (q === 'ultra' && !this.postfx) { this.postfx = new PostFX(this.renderer, this.scene, this.camera, mobil()); this.postfx.scale = this.dynScale || 1; this.postfx.resize(); }
    if (q !== 'ultra' && this.postfx) { this.postfx.dispose(); this.postfx = null; }
    if (q !== 'ultra' && this.reflect) { this.reflect.dispose(); this.reflect = null; }
    if (this.reflect && !d.graphics.spiegel) { this.reflect.dispose(); this.reflect = null; }
    else if (!this.reflect && d.graphics.spiegel && q === 'ultra' && !mobil() && this.player?.body?.traverse && (this.pursuit || this.started) && !this.inMenu) { this.reflect = new LiveReflections(); this.reflect.attach(this.player); }
    if (this.postfx && this.aufl !== d.graphics.aufl) this.postfx.resize();
    this.aufl = d.graphics.aufl;
    this.reflectHide = null;   // Liste neu sammeln (Ultra-Gras kann neu gebaut worden sein)
    this.postfx?.setNight(!this.inMenu && this.env?.isNight);   // im Menü nie Nacht-Leuchten (z. B. nach der Verfolgungsjagd)
    if (this.track) { const shiny = q === 'ultra'; if (this.track.shinyWet !== shiny) { this.track.shinyWet = shiny; this.track.setWetness(this.track.wetK || 0); } }
    // Ultra-Details (Gras, Asphaltstruktur, Blendenflecke) passend zur aktuellen Strecke
    if (this.ultra && (q !== 'ultra' || this.ultra.track !== this.track)) { this.ultra.dispose(); this.ultra = null; }
    if (this.nightLights && (q !== 'ultra' || this.nightLights.track !== this.track)) { this.nightLights.dispose(); this.nightLights = null; }
    if (q === 'ultra' && !this.ultra && this.track && this.env && !this.pursuit && this.track.id !== 'pursuit' && this.worldKey && this.decor?.besideTrack) {   // nicht in der Polizei-Stadt (dort gibt es keine Rennstrecke)
      this.ultra = new UltraDetail({ scene: this.scene, track: this.track, decor: this.decor, env: this.env, scenery: this.trackTheme?.scenery });
      // Nachtrennen: Flutlicht-Masten + Lichtkegel auf der Strecke
      if (this.env.isNight && this.decor) this.nightLights = new NightLights({ scene: this.scene, track: this.track, decor: this.decor, env: this.env });
      this.track.setWetness(this.track.wetK || 0);   // neue Asphalt-Struktur an die Nässe anpassen
    }
    // Ultra: größerer, schärferer Schattenbereich
    const sc = this.env?.sun?.shadow.camera;
    if (sc) { const ext = sq === 'ultra' && !mobil() ? 70 : 45; if (sc.right !== ext) { sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.updateProjectionMatrix(); } }
    if (this.env.sun.shadow.mapSize.x !== ms) {
      this.env.sun.shadow.mapSize.set(ms, ms);
      this.env.sun.shadow.map?.dispose();
      this.env.sun.shadow.map = null;
    }
    for (const m of this.decor.crowdMeshes || []) m.visible = d.graphics.crowd;
    this.decor.crowdOn = d.graphics.crowd;
    document.querySelector('#speedlines').classList.toggle('hidden', !d.graphics.speedEffects);
    document.querySelector('#fps').classList.toggle('hidden', !d.graphics.fps && !d.graphics.ms);
    document.querySelector('#minimap').classList.toggle('hidden', !d.hud.minimap || !this.started || !!this.pursuit);
    this.minimap.rotate = d.hud.minimapRotate;
    this.racingLine.visible = d.race.racingLine;
    document.querySelectorAll('[data-action="line"]').forEach((b) => b.classList.toggle('off', !d.race.racingLine));
    this.hud.units = d.hud.units;
    this.audio.setVolumes(d.audio);
    this.input.bindings = d.controls;
    this.#syncButtons();
  }

  #precompile() {
    const shown = [];
    for (const c of this.cars) c.object.traverse((o) => { if (!o.visible) { o.visible = true; shown.push(o); } });
    try { this.renderer.compile(this.scene, this.camera); } catch { /* egal */ }
    for (const o of shown) o.visible = false;
  }

  // Neues Rennen. options.mode: 'race' (gegen KI) | 'timetrial' (allein)
  startRace(options = {}) {
    setTimeout(() => this.friendList?.poke(), 0);
    document.querySelector('#quali-ui')?.remove();
    document.querySelector('#rankprog')?.remove();
    this.license?.dispose(); this.license = null;
    this.#clearCars();
    this.#clearRaceBoxes();
    this.photo?.toggle(false);
    this.podiumDue = false;
    document.querySelector('#finish').classList.add('hidden');
    this.togglePause(false);
    this.mode = options.mode || this.mode || 'race';
    // Uhrzeiten und Startplatz aus einem Freunde-Rennen gelten nie für das nächste Rennen
    this.raceOptions = { ...(this.raceOptions || {}), lightsOut: null, flyUntil: null, friendsSlot: null, friendsCount: null, ...options };
    const ro = this.raceOptions;
    this.driftChallenge = ro.driftChallenge ? { total: 0, left: 60, done: false } : null;
    this.driftTut = ro.driftTutorial ? { step: 0, t: 0, hold: 0, ok: 0 } : null;
    this.drift = null;
    if (this.weatherDirty) this.worldKey = null;   // Regen aus dem letzten Rennen zurücksetzen
    this.buildWorld(ro.track || TRACK, { time: ro.time, weather: ro.weather });
    const rs = this.settings.data.race;

    const teamId = this.playerTeamId();
    document.documentElement.style.setProperty('--team', this.playerCarInfo().colors.primary || '#FF2E88');
    this.player = this.createPlayerCar(teamId);
    this.player.isPlayer = true;
    this.cars = [this.player];
    // Item-Shop-Effekte
    this.trails?.forEach((t) => t.dispose(this.scene));
    const tr = equipped(this.save, 'trail'), sm = equipped(this.save, 'smoke'), gl = equipped(this.save, 'glow');
    this.trails = tr ? [new LightTrail(this.scene, tr.color, -0.6), new LightTrail(this.scene, tr.color, 0.6)] : null;
    this.fxSmoke = sm ? sm.color : null;
    this.fxGlowRainbow = gl && !gl.color.startsWith('#') ? gl.color : null;
    document.querySelector('#horn-btn')?.classList.toggle('hidden', !equipped(this.save, 'horn'));
    // Lenkrad für die Cockpit-Kamera
    if (this.wheel) { this.wheel.group.removeFromParent(); this.wheel.group.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); }
    this.wheel = new SteeringWheel(this.playerCarInfo().colors.primary || '#FF2E88');
    this.wheel.group.position.set(0, 0.76, 0.52);   // nah vor dem Fahrer, wie beim echten Onboard-Bild
    this.wheel.group.rotation.set(-0.42, Math.PI, 0);
    this.wheel.group.scale.setScalar(1.12);
    this.mirrors?.dispose();
    this.mirrors = new CockpitMirrors(this.player.body || this.player.object);
    this.wheel.group.visible = false;
    (this.player.body || this.player.object).add(this.wheel.group);

    // Gegner: alle anderen Teams (zufällige Reihenfolge)
    const lic = this.mode === 'license' ? testById(this.licenseId) : null;
    const solo = this.mode === 'timetrial' || this.mode === 'friends' || this.mode === 'quali' || (lic && !lic.ai);
    const nAI = solo ? 0 : lic ? lic.ai : ro.ranked ? Math.min(RANKED_OPPONENTS, Object.keys(TEAMS).length - 1) : Math.min(rs.opponents, Object.keys(TEAMS).length - 1);
    const botLevel = ro.ranked ? rankedBots(rankOf(rankedState(this.save).rp).step) : rs.difficulty;
    let rivals = Object.keys(TEAMS).filter((t) => t !== teamId).sort(() => Math.random() - 0.5).slice(0, nAI);
    if (ro.gridOrder && !solo) rivals = ro.gridOrder.filter((t) => t !== 'player' && TEAMS[t] && t !== teamId);
    for (const t of rivals) {
      const ai = new AIController(botLevel, 0.985 + Math.random() * 0.03);
      const car = new Car({ teamId: t, controller: ai, track: this.track });
      this.cars.push(car);
    }
    for (const c of this.cars) if (c.controller.others) c.controller.others = this.cars;
    // rotes Regenlicht am Heck (blinkt bei Regen, wie in der echten F1)
    const rlGeo = new THREE.BoxGeometry(0.16, 0.08, 0.04), rlMat = new THREE.MeshBasicMaterial({ color: '#ff2020', toneMapped: false });
    for (const c of this.cars) {
      const rl = new THREE.Mesh(rlGeo, rlMat);
      rl.position.set(0, 0.42, -2.62);
      rl.visible = false;
      if (c.body) rl.position.add(c.body.position);
      c.object.add(rl);   // am Auto selbst (nicht an der Karosserie), damit es auch beim Fern-Modell blinkt
      c.rainLight = rl;
    }

    // Gegner-Boxenstopps: in Rennen ab 4 Runden fährt jeder Gegner einmal zur Box
    const knockout = this.mode === 'knockout';
    const totalLaps = knockout ? Math.max(2, this.cars.length - 1) : ro.laps || rs.laps;
    for (const c of this.cars) {
      c.pitTarget = null; c.pitStop = 0;
      c.pitPlan = null; c.tyres = 1;
      c.pitAt = 0.3 + Math.random() * 0.2;          // ab welchem Reifenzustand dieser Gegner reinfährt
      c.canPit = c !== this.player && !solo && !knockout;
    }

    // Boxencrew in Teamfarbe am PIT-Feld
    this.pitCrew?.dispose();
    this.pitCrew = null;
    if (this.mode !== 'quali' && this.mode !== 'friends') {
      const pp = this.track.pointAt(PIT.s);
      this.pitCrew = new PitCrew(this.scene, pp.pos.clone().addScaledVector(pp.side, this.pitOffset), pp.tangent, pp.side, this.playerCarInfo().colors.primary || '#FF2E88');
    }

    // Startaufstellung: 2 Reihen versetzt, 8 m Abstand
    const n = this.cars.length;
    let playerSlot = ro.ranked ? Math.floor(n * 0.6) : { back: n - 1, middle: Math.floor(n / 2), front: 0, random: Math.floor(Math.random() * n) }[rs.grid] ?? 0;
    if (ro.gridOrder && this.mode !== 'quali') playerSlot = Math.max(0, ro.gridOrder.indexOf('player'));
    const order = this.cars.slice(1);
    order.splice(playerSlot, 0, this.player);
    order.forEach((car, k) => {
      car.placeAt(this.track.length - 14 - k * 8, k % 2 ? 3.4 : -3.4);
      this.scene.add(car.object);
    });
    if (this.mode === 'friends') {
      const k = ro.friendsSlot || 0;
      this.player.placeAt(this.track.length - 14 - k * 8, k % 2 ? 3.4 : -3.4);
      playerSlot = k;
    }
    this.gridPos = playerSlot + 1;
    this.bestPos = this.gridPos;
    this.gridSlots = new Map(order.map((c, k) => [c, k + 1]));   // für "Fahrer des Tages"
    if (this.mode === 'friends') this.gridSlots = null;
    this.deltaRun = { cur: [], ref: loadDelta(this.track.id), t: 0 };
    this.posTrace = [[0, playerSlot + 1]];
    this.dotdPaid = false;
    this.hud?.delta(null);
    this.#pickRival(order);

    if (this.settings.data.graphics.quality === 'ultra') for (const c of this.cars) { ultraPaint(c.body); ultraHelmet(c.body); tyreText(c); }
    // Sponsoren-Aufkleber (Hoch + Ultra)
    { const q = this.settings.data.graphics.quality; if (q === 'high' || q === 'ultra') for (const c of this.cars) { try { addSponsorDecals(c, c.livery || {}, q === 'ultra'); } catch (e) { console.warn('Aufkleber', e); } } }
    // Ultra: Live-Spiegelungen der Umgebung auf dem eigenen Auto
    this.reflect?.dispose(); this.reflect = null;
    this.reflectHide = null;
    if (this.settings.data.graphics.quality === 'ultra' && this.settings.data.graphics.spiegel && !mobil()) { this.reflect = new LiveReflections(); this.reflect.attach(this.player); }
    if (this.settings.data.graphics.quality !== 'low') for (const c of this.cars) contactShadow(c);
    // Fern-Modelle der Gegner jetzt schon bauen (sonst kurzes Ruckeln, wenn sie das erste Mal weit weg sind)
    for (const c of this.cars) if (c !== this.player) { c.ultraFar = this.settings.data.graphics.quality === 'ultra'; c.prepareLod(); }
    // Alle Grafik-Programme jetzt übersetzen (auch für gerade unsichtbare Teile wie Fern-Modelle und Aufkleber).
    // Sonst übersetzt die Grafikkarte sie erst, wenn sie zum ersten Mal ins Bild kommen -> Ruckler mitten im Rennen.
    this.#precompile();
    this.race = new RaceManager({
      track: this.track, cars: this.cars, laps: totalLaps, mode: this.mode,
      onEvent: (e) => this.#onRaceEvent(e),
    });
    this.race.order = order;
    this.replay?.dispose(); this.replay = null;
    if (this.podium) { this.podium.dispose(); this.podium = null; document.body.classList.remove('podium-mode'); }
    document.body.classList.remove('replay-mode');
    if (this.life) this.life.group.visible = true;
    this.allCars = [...this.cars];   // bleibt vollständig, auch wenn im Knockout Autos ausscheiden
    this.recorder = new ReplayRecorder([...this.cars]);
    this.finishAt = null;
    for (const c of this.cars) {
      c.drsAvailable = this.mode === 'timetrial' || this.mode === 'quali' || n === 1;
      c.ers = 1;
      // Gegner starten im Regen mit Regenreifen, sonst Medium
      if (c !== this.player) c.compound = this.conditions.weather === 'rain' ? 'inter' : 'medium';
      c.physics.gripFactor = c === this.player ? this.conditions.grip : this.#aiGrip(c);
    }
    this.wallet.resetSession();
    this.skids.dispose(this.scene); this.skids = new SkidMarks(this.scene);
    this.launch = { pressedBefore: false, goAt: null, judged: false };
    this.radio?.clear();
    if (this.radio) this.radio.enabled = this.settings.data.hud.radio !== false;
    this.sectorSplit = 0;
    this.sessionSectors = [];
    this.hud.sectorCols = [];
    if (knockout) setTimeout(() => this.radio?.say('Knockout! Am Ende jeder Runde fliegt der Letzte raus. Bloß nicht Letzter sein!'), 2500);
    else if (this.conditions.weather === 'rain') setTimeout(() => this.radio?.say('Achtung, die Strecke ist nass. Früher bremsen!'), 2500);
    else if (this.conditions.time === 'night') setTimeout(() => this.radio?.say('Nachtrennen. Die Bremspunkte sind schwer zu sehen, pass auf.'), 2500);
    this.lapState = { crashed: false, offTrack: false, topSpeed: false };
    this.lastCrash = -99;
    this.raceCrashes = 0;
    this.crashCost = 0;
    this.limits = { strikes: 0, wasOn: true, last: -99 };
    this.#endVsc(true);
    this.vscUsed = false;
    this.battle = null;
    document.querySelector('#battle')?.classList.add('hidden');
    this.player.penalty = 0;
    this.player.damage = 0;
    this.rainWarned = false;
    this.dryWarned = false;
    // Wetterplan für wechselhaftes Wetter: Regen bei 30–50 %, manchmal trocknet es wieder ab
    this.weatherPlan = null;
    if (this.conditions.weather === 'changing') {
      // Im Freunde-Modus für alle gleich (fester Plan), sonst zufällig
      const fr = this.mode === 'friends';
      const rainAt = fr ? 0.4 : 0.3 + Math.random() * 0.2;
      const dryAt = fr ? null : Math.random() < 0.55 ? rainAt + 0.22 + Math.random() * 0.12 : null;
      this.weatherPlan = { rainAt, dryAt: dryAt && dryAt < 0.9 ? dryAt : null, state: 'dry' };
    }
    this.#radar();
    this.player.tyres = 1;
    this.player.compound = COMPOUNDS[ro.tyre] ? ro.tyre : (this.conditions.weather === 'rain' ? 'inter' : 'medium');
    this.hud.setCompound?.(COMPOUNDS[this.player.compound]);
    if (this.conditions.weather === 'rain' && this.player.compound !== 'inter') setTimeout(() => this.radio?.say('Slicks im Regen? Mutig! Pass in den Kurven auf.'), 6000);
    if (this.conditions.weather !== 'rain' && this.player.compound === 'inter') setTimeout(() => this.radio?.say('Regenreifen auf trockener Strecke, die werden schnell heiß.'), 6000);
    this.pit = null;
    this.pitUsed = false;
    this.ghost?.dispose();
    this.ghost = this.mode === 'timetrial' ? new Ghost(this.scene, this.track.id) : null;
    this.medalGhost?.dispose();
    this.medalGhost = null;
    // Kameraflug über die Strecke (nicht bei "Nochmal" auf derselben Strecke, nicht in Fahrschule/Quali)
    this.endFlyover(true); this.gridFilm?.end(true); this.finishFilm?.end();
    this.missions?.dispose(); this.missions = !solo && !lic && n > 2 ? new Missions(this) : null;
    if (ro.lightsOut) this.race.syncTo(ro.lightsOut);
    if (ro.flyUntil || (this.settings.data.race.flyover !== false && !['license', 'quali'].includes(this.mode) && this.lastFlyTrack !== this.track.id)) {
      this.lastFlyTrack = this.track.id;
      this.#startFlyover(ro.flyUntil);
      this.gridPending = !ro.flyUntil && !solo;
    }
    const ml = this.mode === 'timetrial' ? Math.max(0, Math.min(3, ro.medalGhost | 0)) : 0;
    if (ml && this.track.layout.medals) this.#loadMedalGhost(ml);
    this.cheer = 0; this.feier?.dispose(); this.feier = null;
    this.towerTimer = 0;
    this.hud.show(true);
    this.applySettings();
    this.hud.setLights(0);
    this.decor.setStartLights(0);
    this.chase.first = true; this.chase.tight = 0.62;   // Kamera bleibt auch bei Vollgas nah am Auto
    this.accumulator = 0;
    // Fahrschule: Prüfung ganz am Ende aufbauen (setzt Startpunkt und Tempo-Limits)
    if (lic) { this.license = new LicenseTest(this, lic); this.license.setup(); }
  }

  // Welches Team fährt der Spieler? (ab Etappe 4 aus dem Speicherstand)
  // ------------------------------------------------------------ Kameraflug vor dem Rennen
  // until = Uhrzeit (ms), bis zu der geflogen wird (Freunde-Modus: alle starten gleichzeitig); sonst ~8 s, überspringbar
  #startFlyover(until = null) {
    const L = this.track.length;
    this.flyover = { t: 0, dur: until ? Infinity : 5.5, until, s0: L * (0.15 + Math.random() * 0.2), side: Math.random() < 0.5 ? 1 : -1 };
    document.body.classList.add('flyover-mode');
    let el = document.querySelector('#flyover');
    if (!el) { el = document.createElement('div'); el.id = 'flyover'; document.body.appendChild(el); }
    const th = this.track.layout;
    el.innerHTML = `<div class="fo-title"><small>${this.mode === 'friends' ? ({ hotlap: 'Freunde · Schnellste Runde', knockout: 'Freunde · Knockout' }[this.friendsMode] || 'Freunde-Rennen') : 'Rennen'}</small><b>${th.name}</b>
      <span>${(L / 1000).toFixed(1).replace('.', ',')} km · ${this.mode === 'friends' && this.friendsMode === 'hotlap' ? `${Math.round((this.friendsEndAt - (until + 5600)) / 60000)} Minuten` : `${this.race.totalLaps} ${this.race.totalLaps === 1 ? 'Runde' : 'Runden'}`}</span></div>
      <div class="fo-hint">${until ? 'Gleich geht\'s los …' : 'Tippen zum Überspringen'}</div>`;
    el.classList.remove('hidden');
    if (!until) {
      this.flySkip = (e) => { if (e.type === 'keydown' && ['Escape'].includes(e.code)) return; this.gridPending = false; this.endFlyover(); };
      setTimeout(() => { if (!this.flyover) return; addEventListener('keydown', this.flySkip, true); el.addEventListener('pointerdown', this.flySkip); }, 400);
    }
  }

  endFlyover(silent = false) {
    if (!this.flyover) return;
    this.flyover = null;
    document.body.classList.remove('flyover-mode');
    const el = document.querySelector('#flyover');
    if (el) { el.classList.add('hidden'); el.removeEventListener('pointerdown', this.flySkip); }
    removeEventListener('keydown', this.flySkip, true);
    if (!silent) this.chase.update(1, this.player);   // Kamera sofort hinter das Auto
    if (!silent && this.gridPending && this.cars.length > 2) this.gridFilm = new GridFilm(this);
    this.gridPending = false;
  }

  #flyoverTick(dt) {
    const f = this.flyover;
    f.t += dt;
    const L = this.track.length;
    // langsamer Drohnenflug entlang der Strecke: hoch, seitlich versetzt, Blick nach vorne
    const s = f.s0 + f.t * 38;
    const p = this.track.pointAt(s), look = this.track.pointAt(s + 70);
    const wave = Math.sin(f.t * 0.35);
    const h = 26 + wave * 10, off = f.side * (34 + Math.cos(f.t * 0.27) * 14);
    this.camera.position.set(p.pos.x + p.side.x * off, h, p.pos.z + p.side.z * off);
    this.camera.lookAt(look.pos.x, 2, look.pos.z);
    if (this.camera.fov !== 55) { this.camera.fov = 55; this.camera.updateProjectionMatrix(); }
    for (const car of this.cars) car.syncVisual(0);
    this.decor.update(dt, p.pos, 0, this.camera.position);
    this.life?.update(dt, 0.3, this.camera.position);
    this.scenery?.update(dt, this.camera);
    this.env.follow(p.pos, this.camera, dt);
    this.sparks.update(dt);
    this.audio.update(this.player, Infinity, false);
    const left = f.until ? (f.until - Date.now()) / 1000 : f.dur - f.t;
    if (f.until) {
      // Freunde: alle fliegen bis zur gemeinsamen Startzeit, dann geht bei allen gleichzeitig die Ampel an
      const sec = Math.max(0, Math.ceil(left));
      if (sec !== f.sec) { f.sec = sec; const h = document.querySelector('#flyover .fo-hint'); if (h) h.textContent = `Alle Fahrer bereit · Startampel in ${sec} s`; }
    }
    if (left <= 0) this.endFlyover();
    if (L && s > f.s0 + L * 0.95) f.s0 -= L;   // endlos weiterfliegen
  }

  playerTeamId() {
    if (this.save.selectedCar === 'custom') return 'custom';
    return this.save.selectedCar && TEAMS[this.save.selectedCar] ? this.save.selectedCar : PLAYER.team;
  }

  createPlayerCar(teamId) {
    const info = this.playerCarInfo();
    return new Car({
      teamId, track: this.track, controller: new PlayerController(this.input, this.settings),
      livery: { ...(info.livery || info.colors), helmet: this.save.profile.helmet, ...this.#glow() },
      stats: applyWing(this.playerStats(teamId), this.raceOptions?.wing || 0), name: teamId === 'custom' ? info.name : this.save.profile.name,
      model: info.model || { number: this.save.profile.number, text: info.name },
    });
  }

  #onRaceEvent(e) {
    const best = this.save.bestLaps[this.track.id];
    if (e.type === 'light') {
      this.hud.setLights(e.count);
      this.decor.setStartLights(e.count);
      this.audio.startLight();
    }
    if (e.type === 'go') {
      this.ghost?.lapStarted();
      this.hud.lightsOut();
      this.decor.setStartLights(0);
      this.hud.message('LOS!', 'go', '', 1100);
      if (this.rival) { const rv = this.rival; setTimeout(() => this.rival === rv && this.radio?.say(this.rivalRevenge
        ? `Revanche! ${rv.team.name} hat dich letztes Mal geschlagen.`
        : `Dein Rivale heute: ${rv.team.name}. Lass ihn hinter dir!`, { key: 'rival' }), 2500); }
      this.audio.go();
      this.audio.cheer();
      if (this.cars.length > 1 && this.conditions.weather !== 'rain') this.life?.jets(this.playerCarInfo().colors.primary || '#ff2e88');
      this.cheer = 1;
    }
    if (this.mode === 'license') { this.license?.onEvent(e); return; }
    if ((e.type === 'sector' || e.type === 'lap') && e.car.isPlayer && this.race.state === 'racing') this.#sectorTime(e);
    if (e.type === 'lap' && e.car.isPlayer && this.ghost && this.ghost.lapFinished(e.time)) {
      setTimeout(() => this.hud.message('Neuer Geist', 'best', 'Fahr gegen deine Bestzeit!', 1600), 2300);
    }
    if (e.type === 'lap' && e.car.isPlayer && this.deltaRun) {
      const dr = this.deltaRun;
      if (dr.cur.length > 10 && (!dr.ref || e.time < dr.ref.time)) {
        dr.ref = { time: e.time, d: dr.cur.map((x) => +x.toFixed(3)) };
        saveDelta(this.track.id, dr.ref);
      }
      dr.cur = [];
    }
    if (e.type === 'lap' && e.car.isPlayer && this.race.state === 'racing') {
      const isRecord = best == null || e.time < best;
      this.save.stats.laps++;
      this.challenges.add('laps');
      if (!this.lapState.crashed && !this.lapState.offTrack) this.challenges.add('cleanLaps');
      this.wallet.add(COINS.lap, 'Runde');
      if (!this.lapState.crashed && !this.lapState.offTrack) this.wallet.add(COINS.cleanLap, 'Saubere Runde');
      if (isRecord) {
        this.save.bestLaps[this.track.id] = e.time;
        this.wallet.add(COINS.bestLap, 'Bestzeit');
      }
      if (this.mode === 'timetrial') this.#medalCheck(e.time);
      writeSave(this.save);
      this.lapState = { crashed: false, offTrack: false, topSpeed: false };
      if (e.lap < this.race.totalLaps) {
        const last = e.lap === this.race.totalLaps - 1;
        this.#radioLap(e, last, isRecord);
        this.hud.message(isRecord ? 'Bestzeit!' : last ? 'Letzte Runde' : `Runde ${e.lap + 1}`, isRecord ? 'best' : 'lap', formatTime(e.time), 2200);
      }
      this.cheer = 1;
    }
    if (e.type === 'fastest' && this.race.field > 1 && this.race.state === 'racing') {
      if (e.car.isPlayer) this.hud.message('Schnellste Runde', 'best', formatTime(e.time), 1800);
    }
    if (e.type === 'drs' && e.available) {
      this.hud.message('DRS frei', 'go', 'Taste E / DRS-Knopf', 1200);
      this.radio?.say('DRS ist frei. Klappe auf!', { key: 'drs', cooldown: 45 });
    }
    if (e.type === 'out') {
      const c = e.car;
      if (c.isPlayer) {
        this.hud.message('RAUS!', 'lap', 'Du warst Letzter', 2200);
        this.radio?.say('Das war knapp … leider raus. Nächstes Mal!', { key: 'out' });
      } else {
        this.hud.message(`${c.team.short} IST RAUS`, 'lap', `Noch ${e.left} im Rennen`, 1800);
        this.sparks.emit(c.physics.position.clone().setY(0.6), new THREE.Vector3(0, 1, 0), 30, 0.8, c.color);
        setTimeout(() => this.scene.remove(c.object), 1200);
        if (e.left === 2) this.radio?.say('Nur noch zwei! Letzte Runde – alles oder nichts!', { key: 'ko2' });
        else if (this.race.positionOf(this.player) === this.race.cars.length) this.radio?.say('Achtung, du bist Letzter! Du musst überholen!', { key: 'kolast', cooldown: 15 });
      }
    }
    if (e.type === 'finish' && this.mode === 'friends') return this.#friendsFinish(e, best);
    if (e.type === 'finish' && this.mode === 'quali') {
      this.finishAt = this.race.time;
      this.audio.cheer();
      return this.#qualiFinish(e.total ?? this.race.time);
    }
    if (e.type === 'finish') {
      const multi = this.race.field > 1;
      const pos = multi ? (this.race.results().find((r) => r.car === this.player)?.position ?? this.race.positionOf(this.player)) : 1;
      const lm = lapMultiplier(this.race.totalLaps);
      const base = multi ? COINS.positions[pos - 1] ?? 30 : COINS.raceFinish;
      if (lm > 1) setTimeout(this.bookCoins(Math.round(base * (lm - 1)), `Langstrecken-Bonus ×${String(lm).replace('.', ',')}`), 600);
      if (multi) {
        this.wallet.add(COINS.positions[pos - 1] ?? 30, `Platz ${pos}`);
        if (this.race.fastest.car === this.player) this.wallet.add(COINS.fastestLap, 'Schnellste Runde');
        this.#rivalResult(this.race.results());
        this.save.stats.wins = (this.save.stats.wins || 0) + (pos === 1 ? 1 : 0);
        this.save.stats.podiums = (this.save.stats.podiums || 0) + (pos <= 3 ? 1 : 0);
      } else this.wallet.add(COINS.raceFinish, 'Rennen beendet');
      if (this.mode === 'timetrial') this.save.stats.timeTrials++;
      countRace();
      this.addXp(this.race.totalLaps * 30 + (multi ? Math.max(0, 12 - pos) * 20 : 60));
      this.save.stats.races++;
      if (multi && pos <= 3) this.challenges.add('podium');
      if (multi && pos === 1) this.challenges.add('win');
      if (this.conditions.weather === 'rain') this.challenges.add('rain');
      if (!this.raceCrashes) this.challenges.add('noCrash');
      this.challenges.add('track', 1, { track: this.track.id });
      this.#championshipRound(multi);
      if (this.raceOptions?.ranked && multi) {
        // Platz auf der Ziellinie (ohne Strafzeit): wer vor mir schon im Ziel war
        const myFin = this.race.finish.get(this.player);
        const linePos = myFin == null ? pos : 1 + [...this.race.finish.entries()].filter(([c, t]) => c !== this.player && t < myFin).length;
        this.rankedRound = applyRankedResult(this.save, Math.min(pos, linePos), this.race.field, this.player.penalty || 0);
        if (this.rankedRound.coins) this.wallet.add(this.rankedRound.coins, 'Ranked-Bonus');
        const race = this.race; setTimeout(() => this.#rankUpFx(this.rankedRound, race), 900);   // Abzeichen mit RP-Ring (nach jedem Ranked-Rennen)
      }
      this.pendingAchievements = { finished: true, position: pos, grid: this.gridPos, cars: this.race.field, crashes: this.raceCrashes,
        quali: !!this.raceOptions.gridOrder, knockout: this.mode === 'knockout', track: this.track.id, vsc: this.vscUsed, penalty: this.player.penalty,
        difficulty: this.settings.data.race.difficulty, weather: this.conditions.weather, time: this.conditions.time };
      writeSave(this.save);
      this.online.push(this.save);
      this.audio.fanfare();
      this.audio.cheer();
      this.cheer = 1.5;
      this.finishAt = this.race.time;
      if (!e.out && this.conditions.weather !== 'rain') { this.feier?.dispose(); this.feier = new Zielfeier(this, multi && pos === 1); }
      // Siegerehrung für Platz 1–3 (danach erscheint die Ergebnisliste)
      if (multi && pos <= 3 && this.mode !== 'friends') {
        const top3 = this.race.results().slice(0, 3).map((r) => r.car), race = this.race;
        this.podiumDue = true;   // einmal entschieden: der Platz kann sich danach noch ändern (Strafzeit)
        setTimeout(() => {
          if (this.race !== race || this.inMenu) return;
          this.podiumDue = false;
          this.feier?.dispose(); this.feier = null;
          try { this.podium = new Podium(this, top3, { night: this.conditions.time === 'night' }); } catch (e) { console.error('Podium', e); document.querySelector('#finish').classList.remove('hidden'); return; }   // nie ohne Ergebnisliste hängen bleiben
          document.body.classList.add('podium-mode'); if (this.life) this.life.group.visible = false;
          if (pos === 1) this.radio?.say('Du hast gewonnen! Unglaublich, was für ein Rennen!', { key: 'win' });
        }, 2700);
      }
      this.missions?.hide();
      if (!e.out && multi && !this.license && this.mode !== 'friends') { this.finishFilm = new FinishFilm(this, pos); if (pos === 1 && this.conditions.weather !== 'rain') this.life?.jets(this.playerCarInfo().colors.primary || '#ff2e88'); }
      this.#showFinish(e, best);
      setTimeout(() => this.checkAchievements(this.pendingAchievements), 2600);
    }
  }

  // Wechselhaftes Wetter: Regen kommt (Funk warnt vorher), manchmal hört er wieder auf und die Strecke trocknet ab
  #weatherChange(dt = 0) {
    const plan = this.weatherPlan;
    if (!plan || !this.race) return;
    if (this.mode !== 'friends') this.#aiTyreStrategy(dt);
    const total = this.race.totalLaps * this.track.length;
    const leader = this.race.order[0] || this.player;
    const lead = this.race.progress(leader);
    const speed = Math.max(35, leader.physics.speed);
    plan.eta = null;
    if (plan.state === 'dry') {
      const at = total * plan.rainAt;
      plan.eta = (at - lead) / speed;
      if (!this.rainWarned && lead > at - 1200) {
        this.rainWarned = true;
        this.radio?.say('Achtung: Regen kommt gleich! Box für Regenreifen ist eine Option.', { key: 'rainwarn' });
      }
      if (lead >= at) {
        plan.state = 'rain';
        this.weatherDirty = true;
        this.conditions.weather = 'rain';
        this.env.startRain(8);
        this.audio.raining = true;
        this.hud.message('REGEN!', 'lap', 'Die Strecke wird nass', 1800);
        this.radio?.say(this.player.compound === 'inter' ? 'Regen! Gut, dass wir Regenreifen haben.' : 'Es regnet! Vorsicht in den Kurven, komm rein für Regenreifen.', { key: 'rain' });
      }
    } else if (plan.state === 'rain') {
      // Strecke wird in ~10 s richtig nass
      this.#setWet(Math.min(1, this.conditions.wet + dt / 10));

      if (plan.dryAt) {
        const at = total * plan.dryAt;
        plan.eta = (at - lead) / speed;
        if (!this.dryWarned && lead > at - 1000) {
          this.dryWarned = true;
          this.radio?.say('Der Regen hört bald auf. Die Strecke wird trocken – denk an Slicks!', { key: 'drywarn' });
        }
        if (lead >= at) {
          plan.state = 'drying';
          this.conditions.weather = 'cloudy';
          this.env.stopRain(12);
          this.audio.raining = false;
          this.hud.message('REGEN VORBEI', 'lap', 'Die Strecke trocknet ab', 1800);
          if (this.player.compound === 'inter') this.radio?.say('Es trocknet ab! Regenreifen werden gleich zu heiß – Box für Slicks?', { key: 'dry' });
        }
      }
    } else if (plan.state === 'drying') {
      // Trockene Linie: in ~70 s wieder voller Grip
      this.#setWet(Math.max(0, this.conditions.wet - dt / 70));

      if (this.conditions.wet <= 0) plan.state = 'done';
    }
  }

  // Rivale: ein Gegner pro Rennen, den man schlagen soll. Wer dich letztes Mal geschlagen hat,
  // bekommt die Revanche – sonst ein Auto, das knapp vor dir startet.
  #pickRival(order) {
    for (const c of this.cars) c.isRival = false;
    this.rival = null;
    if (!['race', 'knockout'].includes(this.mode) || order.length < 4) return;
    const me = order.indexOf(this.player);
    const ai = order.filter((c) => c !== this.player);
    let r = ai.find((c) => c.teamId === this.save.lastRival);
    this.rivalRevenge = !!r;
    if (!r) {
      const near = order.slice(Math.max(0, me - 3), me).filter((c) => c !== this.player);
      r = near.length ? near[Math.floor(Math.random() * near.length)] : ai[Math.floor(Math.random() * Math.min(3, ai.length))];
    }
    r.isRival = true;
    this.rival = r;
  }

  // Ergebnis gegen den Rivalen auszahlen
  #rivalResult(results) {
    if (!this.rival) return;
    const mine = results.find((x) => x.car === this.player)?.position ?? 99;
    const his = results.find((x) => x.car === this.rival)?.position ?? 99;
    if (mine < his) {
      this.wallet.add(this.rivalRevenge ? 70 : 50, this.rivalRevenge ? 'Revanche geglückt!' : 'Rivale geschlagen!');
      this.save.stats.rivalWins = (this.save.stats.rivalWins || 0) + 1;
      this.save.lastRival = null;
    } else {
      this.save.lastRival = this.rival.teamId;
    }
  }

  // Live-Delta: Zeit an jedem 10-m-Punkt der Runde merken und mit der besten Runde vergleichen
  #liveDelta(dt) {
    const dr = this.deltaRun;
    if (!dr || this.mode === 'license') return;
    const tr = this.race.tracker(this.player);
    if (tr.lapStart == null) return;
    const lt = tr.current(this.race.time), L = this.track.length;
    let d = this.player.proj.s;
    if (d > L - 100) d -= L;
    if (d < 0) return;
    const b = Math.floor(d / 10);
    while (dr.cur.length <= b && dr.cur.length < 2000) dr.cur.push(lt);
    dr.t -= dt;
    if (dr.t > 0) return;
    dr.t = 0.1;
    const ref = dr.ref?.d;
    if (!ref || b + 1 >= ref.length) return this.hud.delta(null);
    const f = d / 10 - b;
    this.hud.delta(lt - (ref[b] + (ref[b + 1] - ref[b]) * f));
  }

  // Medaillen-Geist vorbereiten: KI-Runde einmal pro Strecke aufzeichnen (dauert 1–2 s, läuft im Hintergrund)
  async #loadMedalGhost(level) {
    const track = this.track, key = `${track.id}|${this.conditions.grip.toFixed(2)}`;
    this.medalRecs ||= {};
    const rec = this.medalRecs[key] ||= await recordLaps(track, this.conditions.grip);
    if (!rec || this.track !== track || this.mode !== 'timetrial' || this.medalGhost) return;
    const target = track.layout.medals[3 - level];
    this.medalGhost = new MedalGhost(this.scene, rec, target, level);
    this.hud.message(`${['', 'Bronze', 'Silber', 'Gold'][level]}-Geist`, 'best', `Fährt ${formatTime(target)} – schaffst du das?`, 1600);
  }

  // Blaue Flaggen: Wer gleich überrundet wird, muss Platz machen (Gegner weichen aus, der Spieler bekommt eine Anzeige)
  #blueFlags(dt) {
    this.blueT = (this.blueT || 0) - dt;
    for (const c of this.cars) if (c.blueFlag > 0) c.blueFlag -= dt;
    if (this.blueT > 0) return;
    this.blueT = 0.25;
    const r = this.race, L = this.track.length;
    if (!['race', 'knockout'].includes(this.mode) || this.cars.length < 2) return;
    let playerBlue = null;
    const out = new Set((r.out || []).map((o) => o.car));
    for (const slow of this.cars) {
      if (r.finish.has(slow) || out.has(slow)) continue;
      const ps = r.progress(slow);
      for (const fast of this.cars) {
        if (fast === slow || out.has(fast)) continue;
        const pf = r.progress(fast);
        if (pf - ps < L * 0.6) continue;                 // nicht fast eine Runde voraus
        let gap = slow.proj.s - fast.proj.s;              // wie weit fährt der Schnelle hinter mir?
        if (gap < 0) gap += L;
        if (gap > 70) continue;
        slow.blueFlag = 3;
        slow.blueSide = Math.sign(slow.proj.offset - fast.proj.offset) || 1;
        if (slow === this.player) playerBlue = fast;
      }
    }
    const el = document.querySelector('#blue-flag');
    if (el) el.classList.toggle('hidden', !playerBlue);
    if (playerBlue) this.radio?.say(`Blaue Flagge! ${playerBlue.team.short} überrundet dich – lass ihn vorbei.`, { key: 'blue', cooldown: 25 });
  }

  #aiGrip(c) {
    const cp = COMPOUNDS[c.compound] || COMPOUNDS.medium, k = this.conditions.wet || 0;
    return (cp.grip + (0.8 * cp.wet - cp.grip) * k) * (this.conditions.base || 1);
  }

  // Gegner-Reifentaktik bei wechselndem Wetter (jede Sekunde geprüft):
  // nass -> Regenreifen, beim Abtrocknen (Nässe < 45 %) zurück auf Slicks. Manche pokern und bleiben draußen.
  #aiTyreStrategy(dt) {
    this.aiTyreT = (this.aiTyreT || 0) + dt;
    if (this.aiTyreT < 1) return;
    this.aiTyreT = 0;
    const plan = this.weatherPlan, wet = this.conditions.wet || 0;
    const want = plan.state === 'rain' && wet > 0.3 ? 'inter' : plan.state !== 'rain' && wet < 0.45 && plan.state !== 'dry' ? 'slick' : null;
    if (!want) return;
    let n = 0;
    for (const c of this.cars) {
      if (c === this.player || c.pitStop > 0) continue;
      const onInter = c.compound === 'inter';
      if ((want === 'inter') === onInter) {
        // schon richtig bereift: einen veralteten Plan streichen
        if (c.pitPlan && !c.pitPlan.done && c.pitPlan.compound) { c.pitPlan.done = true; c.pitTarget = null; }
        continue;
      }
      const pending = c.pitPlan && !c.pitPlan.done && c.pitPlan.compound;
      if (pending && (c.pitPlan.compound === 'inter') === (want === 'inter')) continue;
      const lap = this.race.tracker(c).lap;
      if (lap >= this.race.totalLaps - 1 && want !== 'inter') continue;   // kurz vor Schluss lohnt es nicht
      if (lap >= this.race.totalLaps) continue;
      c.tyreMood ??= Math.random();
      if (c.tyreMood < 0.12) continue;                                    // Poker: bleibt draußen
      c.pitPlan = { lap, done: false, compound: want === 'inter' ? 'inter' : c.tyreMood > 0.55 ? 'soft' : 'medium' };
      c.pitTarget = null;
      n++;
    }
    if (n && !plan['said' + want]) {
      plan['said' + want] = true;
      this.radio?.say(want === 'inter' ? 'Die anderen holen Regenreifen!' : 'Die ersten Gegner wechseln auf Slicks!', { key: 'aityre' + want, cooldown: 30 });
    }
  }

  #setWet(k) {
    if (Math.abs(k - this.conditions.wet) < 1e-4) return;
    this.conditions.wet = k;
    this.conditions.grip = (1 - 0.2 * k) * (this.conditions.base || 1);
    if (Math.round(k * 50) !== this.lastWetStep) { this.lastWetStep = Math.round(k * 50); this.track.setWetness(k); }
    for (const c of this.cars) if (c !== this.player) c.physics.gripFactor = this.#aiGrip(c);
  }

  // Wo steht die Sonne auf dem Bild? (für Sonnenstrahlen in Ultra) – k = Stärke 0..1
  #sunScreen() {
    const env = this.env, cam = this.camera;
    if (!env?.sunDir || env.isNight || env.nachtK > 0.3 || env.weather === 'rain' || env.sunDir.y < 0.02 || (this.tunnelK || 0) > 0.5) return { x: 0.5, y: 0.5, k: 0 };
    const v = (this.sunV ||= new THREE.Vector3()).copy(env.sunDir).multiplyScalar(Math.min(500, cam.far * 0.5)).add(cam.position).project(cam);
    if (v.z > 1) return { x: 0.5, y: 0.5, k: 0 };
    const x = v.x * 0.5 + 0.5, y = v.y * 0.5 + 0.5;
    const off = Math.max(0, Math.max(-x, x - 1, -y, y - 1));
    const k = Math.max(0, 1 - off * 3) * (env.weather === 'cloudy' ? 0.5 : 1);
    return { x, y, k };
  }

  // Wetter-Radar in der Rundenanzeige (nur bei wechselhaftem Wetter)
  #radar() {
    const el = document.querySelector('#radar');
    if (!el) return;
    const plan = this.weatherPlan;
    if (!plan || plan.state === 'done' || this.mode === 'friends') { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const t = plan.eta, fmt = (x) => x == null || x > 600 ? '' : x < 15 ? 'gleich' : `in ~${Math.floor(x / 60)}:${String(Math.round(x % 60)).padStart(2, '0')}`;
    let cls, txt;
    if (plan.state === 'dry') { cls = 'rain-soon'; txt = `Regen ${fmt(t) || 'kommt'}`; }
    else if (plan.state === 'rain') { cls = 'raining'; txt = plan.dryAt ? `Regen · trocken ${fmt(t) || 'bald'}` : 'Regen hält an'; }
    else { cls = 'drying'; txt = `Strecke trocknet · ${Math.round((1 - this.conditions.wet) * 100)} %`; }
    if (el.dataset.cls !== cls) { el.className = cls; el.dataset.cls = cls; }
    const sp = el.querySelector('span');
    if (sp.textContent !== txt) sp.textContent = txt;
  }

  // Zeitfahren-Medaillen: Bronze/Silber/Gold pro Strecke (einmalige Coin-Belohnung)
  #medalCheck(time) {
    const m = this.track.layout.medals;
    if (!m) return;
    const level = time <= m[0] ? 3 : time <= m[1] ? 2 : time <= m[2] ? 1 : 0;
    const medals = (this.save.medals ||= {});
    const had = medals[this.track.id] || 0;
    if (level <= had) {
      const next = m[2 - had];
      if (next && had < 3) setTimeout(() => this.hud.message(`Noch ${(time - next).toFixed(2)} s`, 'lap', `bis ${['Bronze', 'Silber', 'Gold'][had]}`, 1500), 2400);
      return;
    }
    medals[this.track.id] = level;
    const reward = [0, 90, 270, 630];
    this.wallet.add(reward[level] - reward[had], `${['', 'Bronze', 'Silber', 'Gold'][level]}-Medaille`);
    this.audio.fanfare();
    setTimeout(() => this.hud.message(`${['', 'Bronze', 'Silber', 'Gold'][level].toUpperCase()}-MEDAILLE!`, 'best', level < 3 ? `Nächstes Ziel: ${formatTime(m[2 - level])}` : 'Perfekt – schneller geht es kaum', 2600), 2300);
    writeSave(this.save);
    setTimeout(() => this.checkAchievements({}), 3000);
  }

  // TV-Grafik "Duell": zwei Autos innerhalb von 0,6 s – bevorzugt mit dem Spieler, sonst um die Führung
  #battleGraphic(dt) {
    const r = this.race, el = document.querySelector('#battle');
    if (!el || r.cars.length < 2 || (this.mode !== 'race' && this.mode !== 'knockout')) return;
    this.battle = this.battle || { t: 0, cool: 8, key: '' };
    const b = this.battle;
    if (b.t > 0) {
      b.t -= dt;
      if (b.t <= 0) el.classList.add('hidden');
      else if (b.pair) {
        const g = r.gapTo(b.pair[1], b.pair[0]);
        el.querySelector('.bt-gap').textContent = `${Math.max(0, g).toFixed(1)} s`;
      }
      return;
    }
    b.cool -= dt;
    if (b.cool > 0) return;
    const order = r.order, me = order.indexOf(this.player);
    const pairs = [];
    if (me > 0) pairs.push([order[me - 1], this.player]);
    if (me >= 0 && order[me + 1]) pairs.push([this.player, order[me + 1]]);
    if (order[1]) pairs.push([order[0], order[1]]);
    for (const [a, c] of pairs) {
      const gap = r.gapTo(c, a);
      if (gap > 0 && gap < 0.6 && !r.finish.has(a) && !r.finish.has(c)) {
        const pos = order.indexOf(a) + 1;
        b.pair = [a, c];
        b.t = 4.5;
        b.cool = 25;
        el.innerHTML = `<div class="bt-head">${pos === 1 ? 'Kampf um die Führung' : `Duell um P${pos}`}</div>
          <div class="bt-row"><i style="background:${a.color}"></i><b>${a.team.short}</b><span class="bt-vs">VS</span><b>${c.team.short}</b><i style="background:${c.color}"></i><span class="bt-gap">${gap.toFixed(1)} s</span></div>`;
        el.classList.remove('hidden');
        return;
      }
    }
    b.cool = 1;
  }

  // Gegner fahren in ihrer geplanten Runde an die Box: Spur wechseln, abbremsen, 3 s stehen, weiter
  #aiPits(dt) {
    for (const c of this.cars) {
      // Gegner-Reifen nutzen sich genauso ab wie deine (mit etwas Durchschnitts-Rutschen)
      if (c !== this.player && !c.frozen && c.canPit !== undefined) {
        const cp = COMPOUNDS[c.compound] || COMPOUNDS.medium;
        c.tyres = Math.max(0.2, (c.tyres ?? 1) - Math.max(0, c.physics.speed) * dt * TYRE_WEAR * cp.wear * 1.1);
        c.physics.gripFactor = this.#aiGrip(c) * (0.76 + 0.24 * (cp.wear > 1.5 ? Math.pow(c.tyres, 1.6) : c.tyres));
        const tr = this.race.tracker(c), left = this.race.totalLaps - tr.lap;
        if (c.canPit && (!c.pitPlan || c.pitPlan.done) && c.tyres < c.pitAt && left >= 2)
          c.pitPlan = { lap: tr.lap, done: false, compound: left > 6 ? 'medium' : 'soft' };
      }
      const plan = c.pitPlan;
      if (!plan || plan.done) continue;
      if (c.pitStop > 0) {
        c.pitStop -= dt;
        c.physics.velocity.multiplyScalar(0.8);
        if (c.pitStop <= 0) {
          c.frozen = false; c.pitTarget = null; plan.done = true;
          if (plan.compound) { c.compound = plan.compound; c.physics.gripFactor = this.#aiGrip(c); }
          c.tyres = 1;
        }
        continue;
      }
      const lap = this.race.tracker(c).lap;
      if (!c.pitTarget && lap >= plan.lap && lap < this.race.totalLaps) {
        let d = PIT.s - c.proj.s;
        if (d < 0) d += this.track.length;
        if (d > 330 && d < 900) {
          c.pitTarget = { s: PIT.s, offset: this.pitOffset };
          if (this.race.positionOf(c) < this.race.positionOf(this.player)) this.radio?.say(`${c.team.name} kommt an die Box!`, { key: 'aipit', cooldown: 20 });
        }
      }
      if (!c.pitTarget) continue;
      let d = PIT.s - c.proj.s;
      if (d < -8) d += this.track.length;
      if (d < 80) c.pitTarget.near = true;
      if (Math.abs(d) < 2.5 && c.physics.speed < 3) {
        c.pitStop = 2.8 + Math.random() * 1.2;
        c.frozen = true;
      } else if (c.pitTarget.near && d > 340 && d < this.track.length - 20) {
        // Box verpasst (z. B. blockiert): nächste Runde nochmal versuchen
        c.pitTarget = null;
        plan.lap = this.race.tracker(c).lap + 1;
        if (plan.lap >= this.race.totalLaps) plan.done = true;
      }
    }
  }

  // Virtuelles Safety Car: nach einem schweren Unfall müssen alle langsam fahren (wie in der echten F1).
  // Gelbe Anzeige, Gegner halten sich an 120 km/h. Wer zu schnell fährt, bekommt 5 Sekunden Strafe.
  #vscCheck(dt) {
    const r = this.race;
    if (!r || r.state !== 'racing' || this.cars.length < 3 || (this.mode !== 'race' && this.mode !== 'knockout')) return;
    if (!this.vsc) {
      if (this.vscUsed || r.totalLaps < 2) return;
      const lead = Math.max(...this.cars.map((c) => r.progress(c)));
      if (lead > (r.totalLaps - 0.6) * this.track.length || lead < 400) return;
      const hit = this.cars.find((c) => (c.maxHit || 0) > 17);
      for (const c of this.cars) c.maxHit = 0;
      if (!hit || Math.random() > 0.6) return;
      this.vscUsed = true;
      this.vsc = { t: 22 + Math.random() * 12, over: 0, warned: false, who: hit };
      for (const c of this.cars) { c.speedCap = 33.3; c.drsOpen = false; }
      document.querySelector('#vsc-ind').classList.remove('hidden');
      document.body.classList.add('vsc');
      this.hud.message('VIRTUAL SAFETY CAR', 'lap', 'Unfall! Langsam fahren: max 120 km/h', 2400);
      this.radio?.say(hit === this.player ? 'Das war heftig! VSC ist draußen. Bleib unter 120 km/h.' : `Unfall bei ${hit.team.name}! Virtual Safety Car – runter auf 120 km/h.`, { key: 'vsc' });
      this.track.setFlag?.('yellow'); this.life?.setFlag('yellow');
      this.audio.radioClick?.();
      return;
    }
    const v = this.vsc;
    v.t -= dt;
    if (v.t < 4 && !v.warned) { v.warned = true; this.radio?.say('VSC endet gleich – mach dich bereit!', { key: 'vscend' }); }
    // zu schnell?
    if (this.player.physics.kmh > 132) {
      v.over += dt;
      if (v.over > 2.5) {
        v.over = -4;
        this.player.penalty += 5;
        this.hud.message('+5 SEKUNDEN', 'lap', 'Zu schnell unter VSC', 1800);
        this.radio?.say('Strafe! Du warst unter VSC zu schnell.', { key: 'vscpen', cooldown: 8 });
      }
    } else v.over = Math.max(0, v.over - dt);
    if (v.t <= 0) {
      this.#endVsc();
      this.hud.message('GRÜN!', 'go', 'Rennen wieder frei', 1600);
      this.radio?.say('Grün, grün, grün! Vollgas!', { key: 'green' });
    }
  }

  #endVsc(silent = false) {
    this.vsc = null;
    for (const c of this.cars || []) c.speedCap = 0;
    document.querySelector('#vsc-ind')?.classList.add('hidden');
    document.body.classList.remove('vsc');
    if (!silent || this.track) this.track?.setFlag?.(null);
    this.life?.setFlag(null);
  }

  // Track Limits: Wer mit dem ganzen Auto neben der Strecke abkürzt, bekommt Verwarnungen.
  // Nach der 3. Verwarnung gibt es jedes Mal 5 Sekunden Strafe (wie in echt).
  #trackLimits(ph) {
    const L = this.limits;
    if (!L || this.mode === 'friends') return;
    const off = ph.surface === 'grass' || ph.surface === 'gravel';
    if (!off) { L.wasOn = true; return; }
    if (!L.wasOn || ph.kmh < 60 || this.race.time - L.last < 3) return;
    L.wasOn = false;
    L.last = this.race.time;
    L.strikes++;
    if (L.strikes <= 3) {
      this.hud.message('TRACK LIMITS', 'lap', `Verwarnung ${L.strikes}/3`, 1500);
      if (L.strikes === 3) this.radio?.say('Letzte Verwarnung für Track Limits! Bleib auf der Strecke.', { key: 'tl' });
    } else {
      this.player.penalty += 5;
      this.hud.message('+5 SEKUNDEN', 'lap', 'Strafe: Track Limits', 1800);
      this.radio?.say('5 Sekunden Strafe. Jetzt musst du pushen!', { key: 'tlp', cooldown: 10 });
    }
  }

  // Sektorzeiten: lila = Allzeit-Rekord dieser Strecke, grün = beste in diesem Rennen, gelb = langsamer
  #sectorTime(e) {
    const idx = e.type === 'lap' ? 2 : e.index - 1;
    const dur = e.time - (e.type === 'lap' ? this.sectorSplit : idx === 0 ? 0 : this.sectorSplit);
    this.sectorSplit = e.type === 'lap' ? 0 : e.time;
    if (dur <= 0 || !isFinite(dur)) return;
    const rec = (this.save.bestSectors ||= {})[this.track.id] ||= [];
    const prevRec = rec[idx], prevSes = this.sessionSectors[idx];
    let cls = 'yellow';
    if (prevRec == null || dur < prevRec) { cls = 'purple'; rec[idx] = dur; }
    else if (prevSes == null || dur < prevSes) cls = 'green';
    if (prevSes == null || dur < prevSes) this.sessionSectors[idx] = dur;
    this.hud.sectorCols[idx] = cls;
    const ref = prevRec ?? prevSes;
    this.hud.sector(idx, dur, cls, ref != null ? dur - ref : null);
    if (e.type === 'lap') setTimeout(() => (this.hud.sectorCols = []), 1500);
  }

  // Funk nach jeder Runde: Abstand nach vorne/hinten, letzte Runde, Bestzeit
  #radioLap(e, last, isRecord) {
    const r = this.race, R = this.radio;
    if (!R) return;
    if (isRecord && Math.random() < 0.7) return R.say('Lila! Das ist eine neue Bestzeit.', { key: 'rec' });
    if (last) return R.say(r.cars.length > 1 ? 'Letzte Runde. Gib alles!' : 'Letzte Runde, bring sie nach Hause.', { key: 'last' });
    if (r.cars.length < 2) return;
    if (this.rival && r.order.includes(this.rival) && Math.random() < 0.45) {
      const ahead = r.order.indexOf(this.rival) < r.order.indexOf(this.player);
      const g = ahead ? r.gapTo(this.player, this.rival) : r.gapTo(this.rival, this.player);
      if (g < 20) return R.say(ahead ? `Dein Rivale ${this.rival.team.short} ist ${g.toFixed(1)} Sekunden vor dir. Hol ihn dir!` : `Du bist vor deinem Rivalen, ${g.toFixed(1)} Sekunden. Halt ihn hinter dir!`, { key: 'gap', cooldown: 30 });
    }
    const i = r.order.indexOf(this.player);
    const ahead = r.order[i - 1], behind = r.order[i + 1];
    if (i === 0 && behind) R.say(`Du führst. Vorsprung ${r.gapTo(behind, this.player).toFixed(1)} Sekunden.`, { key: 'gap', cooldown: 30 });
    else if (ahead) {
      const g = r.gapTo(this.player, ahead);
      R.say(g < 1 ? `${ahead.team.short} ist direkt vor dir, ${g.toFixed(1)} Sekunden. Nutz den Windschatten!` : `Abstand zu P${i}: ${g.toFixed(1)} Sekunden. Push!`, { key: 'gap', cooldown: 30 });
    }
  }

  #endPodium() {
    this.podium.dispose();
    this.podium = null; if (this.life) this.life.group.visible = true;
    document.body.classList.remove('podium-mode');
    this.camera.fov = 65;
    this.camera.updateProjectionMatrix();
    document.querySelector('#finish').classList.remove('hidden');
  }

  // Replay nach dem Rennen starten/beenden
  startReplay() {
    if (!this.recorder || this.recorder.duration < 2) return;
    document.querySelector('#finish').classList.add('hidden');
    document.body.classList.add('replay-mode');
    this.wheel && (this.wheel.group.visible = false);
    if (this.mirrors) this.mirrors.group.visible = false;
    this.drift = null; this.driftChallenge = null; this.driftTut = null;
    document.querySelector('#dtut')?.remove(); document.querySelectorAll('.tut-glow').forEach((e) => e.classList.remove('tut-glow'));
    const dh = document.querySelector('#drift-hud'); if (dh) dh.className = '';
    if (this.camera.near !== 0.3) { this.camera.near = 0.3; this.camera.updateProjectionMatrix(); }
    this.replay = new ReplayPlayer(this, this.recorder);
  }

  stopReplay() {
    if (!this.replay) return;
    this.replay.dispose();
    this.replay = null;
    document.body.classList.remove('replay-mode');
    this.camera.fov = 65;
    this.camera.updateProjectionMatrix();
    this.chase.first = true;
    document.querySelector('#finish').classList.remove('hidden');
  }

  // Raketenstart: Gas genau beim Erlöschen der Ampel = Extra-Schub. Zu früh = durchdrehende Räder.
  #launchCheck() {
    const L = this.launch, c = this.player?.controls;
    if (!L || L.judged || !c) return;
    if (this.race.state === 'countdown') {
      if (c.throttle > 0.5 && this.race.lightsOn >= 5) L.pressedBefore = true;
      return;
    }
    if (L.goAt == null) L.goAt = this.race.time;
    const since = this.race.time - L.goAt;
    if (c.throttle > 0.5 || since > 0.6) {
      L.judged = true;
      if (since <= 0.25 && c.throttle > 0.5) {
        this.player.launchBoost = 1.6;
        this.hud.message('RAKETENSTART!', 'best', `Reaktion ${(since * 1000) | 0} ms`, 1400);
        if (this.mode !== 'license') this.wallet.add(6, 'Perfekter Start');
        this.challenges.add('rocket');
        this.radio?.say('Perfekter Start! Weiter so.');
      } else if (L.pressedBefore && since < 0.05) {
        this.player.launchBoost = 0;
        this.player.physics.wheelspin = 1;
        this.radio?.say('Zu viel Gas am Start, die Räder drehen durch.');
      }
    }
  }

  // Drift-Tutorial: Schritt für Schritt mit Anzeige; jeder Schritt wird grün, sobald er geschafft ist.
  #driftTutorialTick(dt, ph) {
    const tu = this.driftTut;
    if (!tu) return;
    const touch = this.settings.touchMode;
    const K = (pc, t) => (touch ? t : pc);
    const steps = [
      { t: 'Gib Gas!', s: K('Halte <kbd>W</kbd> gedrückt, bis du über 100 km/h fährst.', 'Halte das <b>Gas-Pedal</b> gedrückt, bis du über 100 km/h fährst.'), glow: ['.t-gas'], done: () => ph.kmh > 100 },
      { t: 'Bremsen + voll lenken!', s: K('Halte <kbd>S</kbd> <b>und</b> <kbd>A</kbd> oder <kbd>D</kbd> gleichzeitig – bis das Heck ausbricht.', 'Halte die <b>Bremse</b> und lenke <b>ganz</b> zur Seite – bis das Heck ausbricht.'), glow: ['.t-brake', '.t-steer', '.t-left', '.t-right'], done: () => ph.drifting || !!this.drift },
      { t: 'Gas + gegenlenken!', s: K('Lass <kbd>S</kbd> los, drück <kbd>W</kbd> und lenke <b>leicht in die andere Richtung</b>. Halte den Drift 2 Sekunden!', 'Lass die Bremse los, gib <b>Gas</b> und lenke <b>leicht in die andere Richtung</b>. Halte den Drift 2 Sekunden!'), glow: ['.t-gas', '.t-steer', '.t-left', '.t-right'], done: () => (this.drift?.t || 0) >= 2 },
      { t: 'Lenkung loslassen', s: 'Lass die Lenkung los – das Auto fängt sich, und deine Drift-Punkte werden zu Coins.', glow: [], done: () => !ph.drifting && !this.drift },
    ];
    let el = document.querySelector('#dtut');
    if (!el) { el = document.createElement('div'); el.id = 'dtut'; document.body.appendChild(el); }
    if (this.race.state !== 'racing' || this.paused) return;
    if (tu.step < steps.length) {
      const st = steps[tu.step];
      // wenn der Drift in Schritt 3 abbricht, zurück zu Schritt 2
      if (tu.step === 2 && !ph.drifting && !this.drift && tu.t > 0.3) { tu.step = 1; tu.t = 0; }
      tu.t += dt;
      if (st.done() && tu.t > 0.4) { tu.ok = 1.1; tu.step++; tu.t = 0; this.audio.coin?.(); }
    }
    tu.ok = Math.max(0, tu.ok - dt);
    const glowKey = this.settings.touchMode && tu.step < steps.length ? steps[tu.step].glow.join(',') : '';
    if (glowKey !== tu.glowKey) {
      tu.glowKey = glowKey;
      document.querySelectorAll('.tut-glow').forEach((e) => e.classList.remove('tut-glow'));
      if (glowKey) steps[tu.step].glow.forEach((q) => document.querySelectorAll(q).forEach((e) => e.classList.add('tut-glow')));
    }
    if (tu.step >= steps.length) {
      if (!tu.finished) {
        tu.finished = true;
        if (!this.save.driftTutDone) { this.save.driftTutDone = true; this.wallet.add(90, 'Drift-Tutorial'); writeSave(this.save); }
        el.innerHTML = `<div class="dt-card done"><b>Geschafft! 🎉</b><span>Du kannst driften. Jetzt hol dir Gold in der Drift-Challenge!</span>
          <div class="dt-btns"><button class="btn gold" data-dt="go">Drift-Challenge starten</button><button class="btn ghost" data-dt="again">Weiter üben</button></div></div>`;
        el.onclick = (e) => {
          const b = e.target.closest('[data-dt]');
          if (!b) return;
          if (b.dataset.dt === 'go') this.startRace({ driftTutorial: false, driftChallenge: true });
          else { tu.step = 0; tu.t = 0; tu.finished = false; el.onclick = null; }
        };
      }
      return;
    }
    const st = steps[tu.step];
    const html = `<div class="dt-card${tu.ok > 0 ? ' ok' : ''}">
        <div class="dt-steps">${steps.map((_, i) => `<i class="${i < tu.step ? 'done' : i === tu.step ? 'now' : ''}"></i>`).join('')}</div>
        <small>DRIFT-TUTORIAL · SCHRITT ${tu.step + 1}/${steps.length}</small>
        <b>${st.t}</b><span>${st.s}</span>
        ${tu.step === 1 && ph.kmh < 80 ? '<em>Zu langsam – erst wieder Gas geben!</em>' : ''}
      </div>`;
    if (html !== tu.html) { tu.html = html; el.innerHTML = html; }
  }

  // Drift-Challenge: 60 Sekunden so viele Drift-Punkte wie möglich, dann Medaille + Coins
  #driftChallengeTick(dt) {
    const dc = this.driftChallenge;
    let el = document.querySelector('#dc-hud');
    if (!dc) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'dc-hud'; document.body.appendChild(el); }
    if (this.race.state === 'racing' && !this.paused && !dc.done) dc.left = Math.max(0, dc.left - dt);
    const live = dc.total + (this.drift ? Math.round(this.drift.pts) : 0);
    const sec = Math.ceil(dc.left);
    el.innerHTML = `<small>DRIFT-CHALLENGE</small><b class="${sec <= 10 ? 'low' : ''}">0:${String(sec).padStart(2, '0')}</b><span>${live.toLocaleString('de-DE')} Punkte</span>`;
    if (dc.left > 0 || dc.done) return;
    // Zeit um: laufenden Drift noch werten, dann Ergebnis
    if (this.drift) { dc.total += Math.round(this.drift.pts); this.drift = null; }
    dc.done = true;
    const pts = dc.total, id = this.track.id;
    const medal = pts >= DRIFT_MEDALS[2] ? 3 : pts >= DRIFT_MEDALS[1] ? 2 : pts >= DRIFT_MEDALS[0] ? 1 : 0;
    const coins = [12, 60, 120, 240][medal];
    this.save.driftBest = this.save.driftBest || {};
    const best = this.save.driftBest[id] || 0, rec = pts > best;
    if (rec) this.save.driftBest[id] = pts;
    this.wallet.add(coins, 'Drift-Challenge');
    writeSave(this.save);
    this.togglePause(true);
    document.querySelector('#pause')?.classList.add('hidden');
    const names = ['Keine Medaille', 'Bronze', 'Silber', 'Gold'];
    const box = document.createElement('div');
    box.id = 'dc-result';
    box.innerHTML = `<div class="panel">
        <small>DRIFT-CHALLENGE · ${esc(this.trackName(id))}</small>
        <b class="dc-pts">${pts.toLocaleString('de-DE')}</b><span>Punkte</span>
        <div class="dc-medal m${medal}"><i class="md md${medal}"></i>${names[medal]}</div>
        ${rec ? '<div class="new-record">Neuer Rekord!</div>' : `<div class="muted">Rekord: ${best.toLocaleString('de-DE')}</div>`}
        <div class="muted">Bronze ${DRIFT_MEDALS[0].toLocaleString('de-DE')} · Silber ${DRIFT_MEDALS[1].toLocaleString('de-DE')} · Gold ${DRIFT_MEDALS[2].toLocaleString('de-DE')}</div>
        <div class="dc-coins">+${coins} Coins</div>
        <div class="dc-btns"><button class="btn gold" data-dc="again">Nochmal</button><button class="btn ghost" data-dc="menu">Menü</button></div>
      </div>`;
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-dc]');
      if (!b) return;
      box.remove();
      if (b.dataset.dc === 'again') this.startRace();
      else this.heim();
    });
    document.body.appendChild(box);
    this.audio.fanfare?.();
  }

  // Drift-Punkte: je schneller, querer und länger, desto mehr (Multiplikator alle 1,5 s bis ×5).
  // Ende des Drifts = Punkte werden zu Coins. Mauer berührt = Punkte weg.
  #driftScore(dt, ph) {
    let el = document.querySelector('#drift-hud');
    if (!el) { el = document.createElement('div'); el.id = 'drift-hud'; document.body.appendChild(el); }
    const show = (html, cls) => { el.innerHTML = html; el.className = cls; };
    if (ph.drifting && !this.paused) {
      const d = this.drift ||= { pts: 0, t: 0, mult: 1 };
      d.t += dt;
      d.mult = Math.min(5, 1 + Math.floor(d.t / 1.5));
      d.pts += dt * ph.kmh * Math.abs(ph.driftAngle) * 3 * d.mult;
      if (ph.wallHit > 1) {
        this.drift = null; ph.drifting = false;
        show('<b>DRIFT VERLOREN</b>', 'lost');
        clearTimeout(this.driftHide); this.driftHide = setTimeout(() => (el.className = ''), 1400);
        return;
      }
      show(`<small>DRIFT</small><b>${Math.round(d.pts).toLocaleString('de-DE')}</b><i>×${d.mult}</i>`, 'on');
    } else if (this.drift) {
      const pts = Math.round(this.drift.pts);
      this.drift = null;
      if (pts < 150) { el.className = ''; return; }
      const coins = Math.min(1500, Math.floor(pts / 20));   // 10x so viel wie früher (Wunsch 2026-12-20)
      if (coins > 0) this.wallet.add(coins, 'Drift');
      this.save.stats.bestDrift = Math.max(this.save.stats.bestDrift || 0, pts);
      this.save.stats.driftPts = (this.save.stats.driftPts || 0) + pts;
      if (this.driftChallenge) this.driftChallenge.total += pts;
      show(`<small>DRIFT</small><b>+${pts.toLocaleString('de-DE')}</b>${coins ? `<i>+${coins} Coins</i>` : ''}`, 'done');
      clearTimeout(this.driftHide); this.driftHide = setTimeout(() => (el.className = ''), 1600);
    }
  }

  // Reifenspuren + Qualm für alle Autos in Sichtweite
  #tyreEffects(dt) {
    const wet = (this.conditions.wet || 0) > 0.35;   // Gischt, solange die Strecke nass ist
    const blink = this.conditions.weather === 'rain' && Math.floor(performance.now() / 250) % 2 === 0;
    for (const car of this.cars) {
      if (car.rainLight) car.rainLight.visible = blink;
      const ph = car.physics, c = car.controls || {};
      if (car.object.visible === false || ph.position.distanceToSquared(this.camera.position) > 250 * 250) continue;
      const onRoad = ph.surface === 'road' || ph.surface === 'curb';
      const spin = ph.wheelspin || 0;
      const lock = c.brake > 0.75 && ph.speed > 22 ? (c.brake - 0.75) * 2.4 : 0;
      const slideAmt = Math.min(1, Math.abs(ph.lateral || 0) / 7) * (ph.speed > 12 ? 1 : 0);
      const rear = Math.max(spin, slideAmt), front = Math.max(lock, slideAmt * 0.6);
      if (onRoad) {
        const [r1, r2, sideR] = rearWheels(ph);
        this.skids.add(car.id + 'rl', r1, sideR, rear);
        this.skids.add(car.id + 'rr', r2, sideR, rear);
        const [f1, f2, sideF] = frontWheels(ph);
        this.skids.add(car.id + 'fl', f1, sideF, front);
        this.skids.add(car.id + 'fr', f2, sideF, front);
        const smoke = Math.max(spin, lock * 0.7, slideAmt * 0.8);
        if (smoke > 0.25 && Math.random() < smoke * dt * 40) {
          const sc = car === this.player && this.fxSmoke ? fxColor(this.fxSmoke, performance.now() / 1000) : null;
          this.smoke.emit(Math.random() < 0.5 ? r1 : r2, ph.velocity, sc ? Math.min(1, smoke * 1.4) : smoke, sc);
        }
        // Regen: Gischt hinter den Hinterrädern, je schneller desto mehr
        if (wet && ph.speed > 18) {
          const k = Math.min(1, (ph.speed - 18) / 60) * Math.min(1.4, this.conditions.wet || 1);
          let n = k * dt * 70;
          while (n > 0) {
            if (Math.random() < n) this.smoke.emit_spray(Math.random() < 0.5 ? r1 : r2, ph.velocity, k);
            n -= 1;
          }
          // hohe Fahne aus der Mitte (Diffusor) bei hohem Tempo
          if (ph.speed > 45 && Math.random() < k * dt * 22) this.smoke.emit_spray(r1.clone().lerp(r2, 0.5), ph.velocity, k, true);
        }
      }
    }
    // Windschatten-Anzeige
    const slip = this.player.slipstream || 0;
    document.body.classList.toggle('slipstream', slip > 0.25 && this.race.state === 'racing');
  }

  // Meisterschafts-Punkte eintragen
  #championshipRound(multi) {
    this.champRound = null;
    if (!this.raceOptions?.championship || !multi) return;
    const ch = this.save.championship;
    const results = this.race.results().map((r) => ({ id: r.car.isPlayer ? 'player' : r.car.teamId, position: r.position, fastest: this.race.fastest.car === r.car }));
    const round = addRound(ch, results);
    this.champRound = { pts: round.find((r) => r.id === 'player').pts, round: ch.round, done: ch.done };
    if (ch.done) {
      const pos = standings(ch).find((r) => r.id === 'player').position;
      this.champRound.final = pos;
      if (pos <= 3) {
        const bonus = CHAMPION_BONUS[pos - 1], show = this.bookCoins(bonus, pos === 1 ? 'Weltmeister-Bonus' : `Meisterschaft P${pos}`);
        setTimeout(() => {
          this.celebrate(pos === 1 ? 'Weltmeister!' : `Gesamt-Platz ${pos}`, `+${bonus.toLocaleString('de-DE')} Coins`);
          show();
          this.audio.fanfare();
        }, 3000);
        if (pos === 1) this.save.trophies = (this.save.trophies || 0) + 1;
      }
    }
    writeSave(this.save);
  }

  // Erfolge prüfen und neue anzeigen (mit Coin-Belohnung)
  checkAchievements(ctx) {
    const fresh = checkAchievements(this.save, ctx);
    fresh.forEach((a, i) => {
      const show = this.bookCoins(a.coins, `Erfolg: ${a.name}`);
      setTimeout(() => { this.toast(`🏅 ${a.name}`, `${a.desc} · +${a.coins} Coins`); show(); this.audio.fanfare(); }, i * 1600);
    });
    if (fresh.length) writeSave(this.save);
  }

  toast(title, sub) {
    const box = document.querySelector('#toasts');
    const el = document.createElement('div');
    el.className = 'toast';
    const b = document.createElement('b');
    b.textContent = title;
    const sm = document.createElement('small');
    sm.textContent = sub;
    el.append(b, sm);
    box.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  achievementsHtml() {
    const got = ACHIEVEMENTS.filter((a) => this.save.achievements[a.id]).length;
    return `<h3>Erfolge <small class="muted">${got} / ${ACHIEVEMENTS.length}</small></h3><div class="ach-grid">${ACHIEVEMENTS.map((a) => {
      const ok = !!this.save.achievements[a.id];
      return `<div class="ach ${ok ? 'ok' : ''}" title="${esc(a.desc)}"><span>${ok ? '🏅' : '🔒'}</span><div><b>${esc(a.name)}</b><small>${esc(a.desc)} · ${a.coins} Coins</small></div></div>`;
    }).join('')}</div>${this.save.trophies ? `<div class="trophies">${'🏆'.repeat(Math.min(10, this.save.trophies))} <small>${this.save.trophies}× Weltmeister</small></div>` : ''}`;
  }

  // Ziel im Freunde-Rennen: Platz unter den Freunden, Ergebnisliste aktualisiert sich live
  #friendsFinish(e, best) {
    this.paused = false; document.querySelector('#pause').classList.add('hidden');
    this.friends.finished(e.total);
    const st = this.friends.standings();
    const me = st.find((r) => r.me);
    const n = st.length, pos = me?.position || 1;
    if (n > 1) this.wallet.add(COINS.positions[pos - 1] ?? 30, `Freunde-Rennen Platz ${pos}`);
    else this.wallet.add(COINS.raceFinish, 'Rennen beendet');
    const lm = this.race?.totalLaps ? lapMultiplier(this.race.totalLaps) : 1;
    if (lm > 1) setTimeout(this.bookCoins(Math.round((n > 1 ? COINS.positions[pos - 1] ?? 30 : COINS.raceFinish) * (lm - 1)), `Langstrecken-Bonus ×${String(lm).replace('.', ',')}`), 600);
    if (n > 1 && pos === 1) this.save.stats.friendWins = (this.save.stats.friendWins || 0) + 1;
    this.save.stats.races++;
    this.addXp(this.race.totalLaps * 30 + (n > 1 ? Math.max(0, 8 - pos) * 25 : 40));
    writeSave(this.save);
    this.online.push(this.save);
    this.audio.fanfare();
    this.audio.cheer();
    this.cheer = 1.5;
    this.champRound = null;
    this.#showFinish(e, best);
    const f = document.querySelector('#finish');
    const draw = () => {
      const list = this.friends.standings();
      const m = list.find((r) => r.me);
      f.querySelector('.finish-pos').textContent = list.length < 2 ? 'ZIEL' : m.position === 1 ? 'SIEG!' : `PLATZ ${m.position}`;
      const lead = list.find((r) => r.fin != null)?.fin;
      const fm = this.friendsMode;
      f.querySelector('.results').innerHTML = list.map((r) => {
        const t = fm === 'hotlap' ? (r.best != null ? `Beste Runde ${formatTime(r.best)}` : 'keine Runde')
          : fm === 'knockout' && r.out ? `raus in Runde ${r.out}`
          : r.fin == null ? 'fährt noch …' : r.fin === lead ? formatTime(r.fin) : `+${(r.fin - lead).toFixed(3)}`;
        return `<div class="r ${r.me ? 'me' : ''}"><b>${r.position}</b><i style="background:${/^#[0-9a-f]{6}$/i.test(r.color) ? r.color : '#888'}"></i><span>${esc(r.name)}</span><span class="t2">${t}</span><span class="c"></span></div>`;
      }).join('');
    };
    draw();
    clearInterval(this.friendsFinishTimer);
    this.friendsFinishTimer = setInterval(draw, 1000);
  }

  #showFinish(e, previousBest) {
    const f = document.querySelector('#finish');
    f.querySelector('.total').textContent = formatTime(e.total + (this.player.penalty || 0)) + (this.player.penalty ? ` (+${this.player.penalty}s Strafe)` : '');
    f.querySelector('.best').textContent = formatTime(e.best);
    f.querySelector('.laps').innerHTML = e.laps
      .map((t, i) => `<div class="${t === e.best ? 'fast' : ''}">R${i + 1} &nbsp;${formatTime(t)}</div>`).join('');
    f.querySelector('.analysis').innerHTML = this.#analysisSvg(e.laps, this.race.field > 1 ? this.posTrace : null, this.race.field);
    f.querySelector('.record-slot').innerHTML = e.best != null && isFinite(e.best) && (previousBest == null || e.best < previousBest) ? '<div class="new-record">Neuer Streckenrekord</div>' : '';
    const multi = this.race.field > 1;
    const res = multi ? this.race.results() : [];
    const me = res.find((r) => r.car === this.player);
    f.querySelector('.finish-pos').textContent = multi ? (me.position === 1 ? 'SIEG!' : e.out ? `RAUS · PLATZ ${me.position}` : `PLATZ ${me.position}`) : 'ZIEL';
    f.querySelector('.results').innerHTML = res.map((r, i) => {
      const gap = r.out != null ? `Raus in R${r.out + 1}` : i === 0 ? formatTime(r.time) : `+${(r.time - res[0].time).toFixed(3)}`;
      const coins = Math.round((COINS.positions[r.position - 1] ?? 30) * lapMultiplier(this.race.totalLaps));
      return `<div class="r ${r.car === this.player ? 'me' : ''}"><b>${r.position}</b><i style="background:${r.car.color}"></i><span>${esc(r.car.team.name)}</span><span class="t2">${gap}</span><span class="c">${r.car === this.player ? '+' + coins : ''}</span></div>`;
    }).join('');
    const sum = this.wallet.sessionSummary();
    const fmt = (n) => `<b class="${n >= 0 ? 'plus' : 'minus'}">${n >= 0 ? '+' : ''}${n}</b>`;
    f.querySelector('.payout').innerHTML =
      sum.items.map((it) => `<div class="row"><span>${it.reason}${it.count > 1 ? ` ×${it.count}` : ''}</span>${fmt(it.amount)}</div>`).join('') +
      `<div class="row total"><span>Coins</span>${fmt(sum.total)}</div>`;
    f.querySelector('.dotd-slot').innerHTML = multi && this.gridSlots && !e.out ? this.#driverOfTheDay(res) : '';
    const cr = this.champRound;
    const rr = this.raceOptions?.ranked ? this.rankedRound : null;
    f.querySelector('.champ-slot').innerHTML = cr ? `<div class="champ-line">Meisterschaft: <b>+${cr.pts} Punkte</b> · Rennen ${cr.round}/${CALENDAR.length}${cr.done ? ` · Endstand Platz ${cr.final}` : ''}</div>`
      : rr ? `<div class="champ-line ranked-line" style="--rk:${rr.after.tier.color}">Ranked: <b class="${rr.d >= 0 ? 'plus' : 'minus'}">${rr.d >= 0 ? '+' : ''}${rr.d} RP</b>${rr.penalty ? ` (Platz ${rr.pos} auf der Strecke, −${rr.penalty} RP Strafe)` : ''} · ${rr.up ? `<b>AUFSTIEG!</b> ${rr.before.name} → <b>${rr.after.name}</b>` : rr.down ? `Abstieg: ${rr.before.name} → ${rr.after.name}` : `${rr.after.name} · ${rr.after.into}${rr.after.need ? ' / ' + rr.after.need : ''} RP`}</div>` : '';
    f.querySelector('[data-action="restart"]').classList.toggle('hidden', !!cr);
    f.querySelector('[data-action="restart"]').innerHTML = `${this.mode === 'friends' ? 'Zur Lobby' : this.raceOptions?.ranked ? 'Nächstes Ranked' : 'Nochmal'} <span class="key">Enter</span>`;
    f.querySelector('[data-action="champ-next"]').classList.toggle('hidden', !cr);
    const race = this.race;
    setTimeout(() => { if (this.race === race && !this.inMenu && !this.podium && !this.podiumDue) f.classList.remove('hidden'); }, this.finishFilm ? 2900 : 1800);
    // Spieler-Auto fährt vom Computer gesteuert weiter (Auslaufrunde)
    const ai = new AIController('easy');
    ai.others = this.cars;
    this.player.controller = ai;
  }

  // Fahrer des Tages: wer die meisten Plätze gutgemacht hat (bei Gleichstand: wer weiter vorne ist)
  #driverOfTheDay(res) {
    let best = null;
    for (const r of res) {
      if (r.out != null) continue;
      const gain = (this.gridSlots.get(r.car) || r.position) - r.position;
      if (!best || gain > best.gain || (gain === best.gain && r.position < best.r.position)) best = { r, gain };
    }
    if (!best || best.gain < 2) return '';
    const me = best.r.car === this.player;
    if (me && !this.dotdPaid) {
      this.dotdPaid = true;
      this.wallet.add(35, 'Fahrer des Tages');
      this.save.stats.dotd = (this.save.stats.dotd || 0) + 1;
      writeSave(this.save);
    }
    return `<div class="dotd ${me ? 'me' : ''}"><span class="star">★</span><span><b>Fahrer des Tages:</b> ${me ? 'DU!' : esc(best.r.car.team.name)}</span><span class="g">+${best.gain} Plätze${me ? ' · +150 Coins' : ''}</span></div>`;
  }

  // Rennanalyse: Positionsverlauf (Linie) und Rundenzeiten (Balken) als kleines SVG-Diagramm
  #analysisSvg(laps, trace, field) {
    const parts = [];
    if (trace && trace.length > 2) {
      const W = 420, H = 120, T = trace.at(-1)[0] || 1, n = Math.max(2, field);
      const x = (t) => 30 + (t / T) * (W - 40), y = (p) => 12 + ((p - 1) / (n - 1)) * (H - 28);
      let d = '';
      trace.forEach(([t, p], i) => { d += `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(p).toFixed(1)} `; });
      const grid = [1, Math.ceil(n / 2), n].map((p) => `<line x1="30" x2="${W - 10}" y1="${y(p)}" y2="${y(p)}" class="ag"/><text x="4" y="${y(p) + 4}" class="at">P${p}</text>`).join('');
      const last = trace.at(-1);
      parts.push(`<div class="an-box"><div class="label">Positionsverlauf</div><svg viewBox="0 0 ${W} ${H}" class="an-svg">${grid}
        <path d="${d}" class="ap"/><circle cx="${x(last[0])}" cy="${y(last[1])}" r="5" class="apd"/>
        <text x="${x(0)}" y="${H - 2}" class="at">Start P${trace[0][1]}</text><text x="${W - 10}" y="${H - 2}" text-anchor="end" class="at">Ziel P${last[1]}</text></svg></div>`);
    }
    const ok = laps.filter((t) => isFinite(t));
    if (ok.length > 1) {
      const W = 300, H = 120, min = Math.min(...ok), max = Math.max(...ok), span = Math.max(0.5, max - min);
      const bw = Math.min(34, (W - 20) / ok.length - 6);
      const bars = ok.map((t, i) => {
        const h = 22 + ((max - t) / span) * (H - 50);   // schnellere Runde = höherer Balken
        const bx = 10 + i * (bw + 6);
        return `<rect x="${bx}" y="${H - 16 - h}" width="${bw}" height="${h}" class="${t === min ? 'ab best' : 'ab'}"/><text x="${bx + bw / 2}" y="${H - 3}" text-anchor="middle" class="at">R${i + 1}</text>`;
      }).join('');
      parts.push(`<div class="an-box"><div class="label">Rundenzeiten · Bestzeit lila</div><svg viewBox="0 0 ${W} ${H}" class="an-svg">${bars}</svg></div>`);
    }
    return parts.join('');
  }

  // Reifen nutzen sich ab (mehr beim Rutschen); im PIT-Feld anhalten = neue Reifen + volle Batterie
  #tyresAndPit(dt) {
    const car = this.player, ph = car.physics;
    const slip = Math.min(3, Math.abs(ph.lateral) / 4);
    const cp = COMPOUNDS[car.compound] || COMPOUNDS.medium, wetK = this.conditions.wet || 0;
    const dryInter = car.compound === 'inter' ? 1 + 1.2 * Math.max(0, 1 - wetK * 2.5) : 1;   // Regenreifen überhitzen im Trockenen
    car.tyres = Math.max(0.2, car.tyres - Math.max(0, ph.speed) * dt * TYRE_WEAR * cp.wear * dryInter * (1 + slip));
    // Soft baut stärker ab, wenn er alt ist ("Cliff")
    const age = cp.wear > 1.5 ? Math.pow(car.tyres, 1.6) : car.tyres;
    // Nässe 0..1 mischt Trocken- und Nass-Grip (Abtrocknen = Übergang)
    ph.gripFactor = (cp.grip + (0.8 * cp.wet - cp.grip) * wetK) * (0.76 + 0.24 * age) * (1 - (car.damage || 0) * 0.12) * (this.conditions.base || 1);
    if (car.tyres < 0.45 && this.race.totalLaps - this.race.tracker(car).lap > 1) this.radio?.say('Die Reifen sind am Ende. Komm rein zur Box, gelbes Feld auf der Geraden.', { key: 'tyres', cooldown: 60 });
    const proj = car.proj;
    if (!proj) return;
    const inBox = Math.abs(proj.s - PIT.s) < PIT.len / 2 && Math.abs(proj.offset - this.pitOffset) < 2.6;
    this.pitCrew?.update(dt, !!this.pit, this.pit?.t ?? 0, this.race.time);
    if (this.pit) {
      this.pit.t -= dt;
      ph.velocity.multiplyScalar(0.9);
      if (this.pit.t <= 0) {
        car.frozen = false;
        car.tyres = 1;
        car.ers = 1;
        if (car.damage) {
          car.damage = 0;
          this.hud.message('Repariert!', 'go', 'Neuer Frontflügel', 1200);
          this.save.stats.repairs = (this.save.stats.repairs || 0) + 1;
        }
        // Strategie des Teams: Regen -> Intermediate, viele Runden übrig -> Hard, sonst Soft
        const left = this.race.totalLaps - this.race.tracker(car).lap;
        car.compound = this.conditions.weather === 'rain' ? 'inter' : left >= 4 ? 'hard' : 'soft';
        const cp = COMPOUNDS[car.compound];
        this.hud.setCompound(cp);
        this.pit = null;
        this.pitUsed = true;
        this.challenges.add('pit');
        this.hud.message('Neue Reifen!', 'go', `${cp.name} – gib Gas!`, 1400);
        this.radio?.say(`Boxenstopp erledigt, ${cp.name}-Reifen sind drauf. Push!`, { key: 'pit' });
      }
      return;
    }
    if (inBox && !this.pitUsed && ph.speed < PIT.maxSpeed && this.race.time > 5) {
      this.pit = { t: PIT.time + (car.damage ? 2.5 : 0) };   // Flügelwechsel dauert länger
      car.frozen = true;
      this.audio.pitStop();
      this.hud.message('Boxenstopp', 'lap', 'Reifenwechsel …', PIT.time * 1000);
    } else if (inBox && !this.pitUsed && ph.speed >= PIT.maxSpeed && !this.pitWarn) {
      this.pitWarn = true;
      this.hud.message('Zu schnell für die Box', 'lap', 'Unter 85 km/h einfahren', 1200);
      setTimeout(() => (this.pitWarn = false), 3000);
    }
    if (this.pitUsed && Math.abs(proj.s - PIT.s) > 300) this.pitUsed = false;
  }

  // Crash: Coins abziehen, Funken, Geräusch, Bildschirm-Blitz
  #handleImpact(impact, wallImpact = impact) {
    const ph = this.player.physics;
    this.license?.impact(impact, wallImpact);
    const cfg = COINS.crash;
    if (impact > 2) {
      const dir = ph.velocity.clone().setY(0).normalize();
      this.sparks.emit(ph.position.clone().addScaledVector(dir, 2), dir, Math.min(80, 10 + impact * 4), 0.6 + impact / 20);
      this.chase.bump(impact);
    }
    if (impact < cfg.minImpact || this.race.time - this.lastCrash < cfg.cooldown || this.race.state !== 'racing') {
      if (impact > 2) this.audio.crash(impact * 0.4);
      return;
    }
    this.lastCrash = this.race.time;
    this.raceCrashes++;
    this.lapState.crashed = true;
    this.save.stats.crashes++;
    // Coins kosten nur Einschläge in Mauer/Absperrung (Rempler von Bots sind gratis),
    // und pro Rennen höchstens CRASH_CAP – wer gewinnt, soll nie im Minus landen
    const CRASH_CAP = 100;
    const loss = wallImpact >= cfg.minImpact ? Math.min(CRASH_CAP - (this.crashCost || 0), Math.round(Math.min(cfg.max, Math.max(cfg.min, wallImpact * cfg.perImpact)))) : 0;
    if (this.mode !== 'license' && loss > 0) { this.crashCost = (this.crashCost || 0) + loss; this.wallet.add(-loss, 'Crash!'); }
    this.audio.crash(impact);
    // Harter Einschlag: Frontflügel beschädigt (Teile fliegen weg)
    // Flügelschaden: harter Mauer-Einschlag oder heftiger Zusammenstoß (leichtes Anstupsen nicht)
    if (wallImpact > 13 || impact > 22) {
      const before = this.player.damage || 0;
      this.player.damage = Math.min(1, before + impact / 45);
      const dir = ph.velocity.clone().setY(0).normalize();
      this.sparks.emit(ph.position.clone().addScaledVector(dir, 2.4), dir.negate(), 25, 0.9, '#1a1c22');
      this.sparks.emit(ph.position.clone().addScaledVector(dir, 2.4), dir, 15, 0.8, this.player.color);
      if (before < 0.3 && this.player.damage >= 0.3) {
        this.radio?.say('Der Frontflügel ist beschädigt! Komm rein zur Box, wir reparieren das.', { key: 'dmg', cooldown: 30 });
        this.hud.message('SCHADEN', 'lap', 'Frontflügel – Box zum Reparieren', 1600);
        return;
      }
    }
    if (impact > 10) this.radio?.say(['Alles okay? Weiterfahren, das Auto ist noch heil.', 'Uff, das war hart. Konzentrier dich!', 'Vorsicht mit den Mauern!'][Math.floor(Math.random() * 3)], { key: 'crash', cooldown: 25 });
    const flash = document.querySelector('#crash-flash');
    flash.classList.remove('on');
    void flash.offsetWidth;
    flash.classList.add('on');
  }

  togglePause(force) {
    if ((!this.race && !this.pursuit) || this.settingsMenu?.isOpen || this.inMenu) return;
    const want = force ?? !this.paused;
    if (want && (this.race?.state === 'finished' || this.pursuit?.over)) return;
    if (!want && document.querySelector('#dc-result')) return;   // Drift-Ergebnis: erst Nochmal oder Menü wählen
    this.paused = want;
    if (want && !this.pursuit?.online && this.pursuit?.sir) this.pursuit.sir.gn.gain.setTargetAtTime(0, this.audio.ctx.currentTime, 0.05);   // Sirene schweigt in der Pause
    document.querySelector('#pause').classList.toggle('hidden', !want);
  }

  // Der Browser hat dem Spiel die Grafikkarte weggenommen (zu heiß, zu wenig Speicher): Bescheid sagen statt stehen bleiben
  #watchGpu() {
    const c = this.renderer.domElement; let box = null;
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault(); this.gpuLost = true; if (box) return; try { if (mobil()) localStorage.setItem('apex.runter', '1'); } catch {}
      try { localStorage.setItem('f1spiel.lastError', JSON.stringify({ at: new Date().toISOString(), mode: this.pursuit ? 'chase' : this.mode, msg: 'Grafik verloren' })); } catch {}
      box = document.createElement('div'); box.className = 'gpu-lost'; box.innerHTML = '<div><h2>Kurze Pause</h2><p>Dein Gerät hat die Grafik angehalten, meistens weil es zu heiß ist. Coins und Fortschritt sind gespeichert.</p><button class="btn cyan">Neu laden</button></div>';
      box.querySelector('button').onclick = () => location.reload(); document.body.appendChild(box);
    });
    c.addEventListener('webglcontextrestored', () => location.reload());
  }

  run() {
    this.#watchGpu();
    let last = performance.now(), frames = 0, fpsT = 0, msSum = 0;
    const fpsEl = document.querySelector('#fps');
    // Ein Fehler in einem einzelnen Bild darf das Spiel nicht einfrieren: melden, merken, weiterlaufen
    let bad = 0;
    const takt = this.takt = new Takt();
    const frame = (now) => {
      if (takt.warten(now, this.loadingNow ? 0 : this.settings.data.graphics.bilder ?? 'auto')) { requestAnimationFrame(frame); return; }
      try { step(now); bad = 0; } catch (e) {
        if (bad++ < 3) { (window.reportError || console.error)(e); try { localStorage.setItem('f1spiel.lastError', JSON.stringify({ at: new Date().toISOString(), mode: this.pursuit ? 'chase' : this.mode, menu: !!this.inMenu, msg: String(e?.message || e), stack: String(e?.stack || '').slice(0, 900) })); } catch {} }
        requestAnimationFrame(frame);
      }
    };
    const step = (now) => {
      if (this.gpuLost) { requestAnimationFrame(frame); return; }
      const dt = Math.min(window.__testMaxDt || 0.1, (now - last) / 1000);   // __testMaxDt: nur für automatische Tests
      msSum += now - last;   // echte Bildzeit (ungekürzt) für die ms-Anzeige
      last = now;
      frames++;
      fpsT += dt;
      if (!document.hidden) this.#autoQuality(dt);
      if (!this.loadingNow) this.pad.update();
      if (fpsT > 0.5) {
        const g = this.settings.data.graphics, parts = [];
        if (g.fps || !g.ms) parts.push(`${Math.round(frames / fpsT)} FPS`);
        if (g.ms) parts.push(`${(msSum / frames).toFixed(1)} ms`);
        fpsEl.textContent = parts.join(' · ');
        frames = 0; fpsT = 0; msSum = 0;
      }
      if (this.loadingNow) { requestAnimationFrame(frame); return; }   // Ladebildschirm liegt darüber
      if (this.inMenu) {
        this.renderer.toneMappingExposure = 0.95;
        this.showroom.active = !this.settingsMenu.isOpen;
        // Ultra: Garage mit denselben Kamera-Effekten wie im Rennen (Leuchten, weiche Schatten, Farbkorrektur)
        this.showroom.draw = this.postfx ? (sc, cam, d) => { this.postfx.setScene(sc, cam); this.postfx.setDof(null); this.postfx.render(d, 0, 0, 0, null); } : null;
        this.showroom.render(dt);
        this.audio.update(null, Infinity, false);
        requestAnimationFrame(frame);
        return;
      }
      this.showroom.active = false;
      this.renderer.toneMappingExposure = this.exposure;
      if (this.pursuit) {
        if ((!this.paused || this.pursuit.online) && !this.photo.active) this.pursuit.update(dt);
        else if (this.photo.active) { this.photo.update(this.camera, this.player.physics.position); this.audio.update(this.player, Infinity, false); }
        else this.audio.update(this.player, Infinity, false);
      } else if (!this.race) {
        // Vor dem Start: Kamera fährt langsam um die Start-Brücke
        // Vor dem Start: langsamer Hubschrauber-Flug hoch über Start/Ziel (nicht durch Gebäude)
        const t = now / 1000, p = this.track.pointAt(this.track.length - 40);
        this.camera.position.set(p.pos.x + Math.cos(t * 0.06) * 120, 42 + Math.sin(t * 0.2) * 4, p.pos.z + Math.sin(t * 0.06) * 120);
        this.camera.lookAt(p.pos.x, 0, p.pos.z);
        this.scenery?.update(dt, this.camera);
      } else if (this.replay) {
        this.replay.update(dt);
        this.decor.update(dt, this.replay.focus.physics.position, 0, this.camera.position);
        this.life?.update(dt, 0.3, this.camera.position);
        this.scenery?.update(dt, this.camera);
        this.sparks.update(dt);
        this.smoke.update(dt, this.renderer.domElement.height);
        this.audio.update(this.player, Infinity, false);
      } else if (this.photo.active) {
        this.photo.update(this.camera, this.player.physics.position);
        this.audio.update(this.player, Infinity, false);
      } else if (this.flyover && (!this.paused || this.mode === 'friends')) {
        this.#flyoverTick(dt);
      } else if (this.gridFilm && !this.paused) {
        this.gridFilm.update(dt);
      } else if (!this.paused || this.mode === 'friends') {   // mit Freunden läuft das Rennen hinter dem Pause-Fenster weiter
        const ff = this.finishFilm;
        this.#tick(ff ? dt * ff.k : dt);
        if (ff) { if (this.podium) ff.end(); else ff.update(dt); }
        if (this.podium) { this.podium.update(dt, this.camera); if (this.podium.finished) this.#endPodium(); }
      }
      else this.audio.update(this.player, Infinity, false);
      // (jedes Bild – auch im Rennen: Wind im Gras, Fahnen, Regentropfen-Ringe)
      this.ultra?.update(dt);
      this.nightLights?.update(dt);
      this.ultra?.updateCamera(this.camera);
      if (this.reflect && this.player && !this.inMenu) {
        this.reflectHide ||= [...(this.decor?.crowdMeshes || []), ...(this.ultra?.grassCells || []), ...(this.decor?.treeLod || []).map((l) => l.near)];
        this.reflect.update(this.renderer, this.scene, this.reflectHide);
      }
      if (this.mirrors && this.player && !this.inMenu) this.mirrors.render(this.renderer, this.scene, this.player, [this.wheel?.group]);
      const tuer = this.pursuit?.tuer, bild = tuer?.aktiv && !this.pursuit.over ? tuer.vorBild(this.renderer, this.scene, this.camera, this.postfx) : null;   // offene Tür: Kamera steht vielleicht noch auf der anderen Seite
      const stadt = bild ? null : this.pursuit?.life?.nurZimmer?.(this.camera); if (stadt) for (const o of stadt) o.visible = false;   // im Zimmer sieht man die Stadt nicht
      if (this.pursuit) this.renderer.verdeckt?.dazu(this.scene);
      if (this.postfx) {
        this.postfx.setScene(bild || this.scene, this.camera);
        // Bewegungsunschärfe ab ~180 km/h, Tropfen auf der Linse bei Regen (nicht im Fotomodus, Replay, Podium)
        const live = this.player && (this.race || this.pursuit) && !this.paused && !this.photo.active && !this.replay && !this.podium && !this.inMenu;
        const fast = live ? Math.max(0, Math.min(1, (this.player.physics.kmh - 180) / 150)) : 0;
        const wet = live && this.conditions?.weather === 'rain' && this.chase.modeName !== 'Cockpit' ? 1 - (this.tunnelK || 0) : 0;
        const haze = this.trackTheme?.scenery === 'desert' && this.conditions?.time !== 'night' && this.conditions?.weather !== 'rain' ? 1 : 0;
        this.postfx.setDof(this.flyover ? 78 : this.photo.active && this.player ? this.camera.position.distanceTo(this.player.physics.position) : null);
        this.postfx.setHeat(live ? this.#heatSpots() : []);
        this.postfx.render(dt, fast * (this.settings.data.graphics.speedEffects ? 1 : 0), wet, haze, bild && tuer.kDrin ? null : this.#sunScreen());
      }
      else this.renderer.render(bild || this.scene, this.camera);
      if (stadt) for (const o of stadt) o.visible = true;
      if (this.nachBild) { const f = this.nachBild; this.nachBild = null; try { f(); } catch (e) { console.warn('Foto', e); } }   // Handy-Kamera
      if (bild) tuer.nachBild(this.renderer, this.camera);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  #tick(dt) {
    this.accumulator += dt;
    let impact = 0, wallImpact = 0;
    while (this.accumulator >= FIXED_DT) {
      this.race.update(FIXED_DT);
      if (this.race.state === 'racing' && this.cars.length > 1) computeSlipstream(this.cars);
      this.#launchCheck();
      for (const car of this.cars) {
        car.update(FIXED_DT);
        if (car.physics.wallHit > (car.maxHit || 0)) car.maxHit = car.physics.wallHit;
      }
      if (this.cars.length > 1) {
        const hits = resolveCollisions(this.cars);
        const h = hits.get(this.player);
        if (h) impact = Math.max(impact, h * 1.4);
        for (const [car, v] of hits) if (v > 3) this.sparks.emit(car.physics.position, car.physics.forward.negate(), 6, 0.4);
      }
      impact = Math.max(impact, this.player.physics.wallHit);
      wallImpact = Math.max(wallImpact, this.player.physics.wallHit);
      this.accumulator -= FIXED_DT;
    }
    for (const car of this.cars) car.lod(this.camera.position);
    // Aufnahme für das Replay (bis 4 s nach dem Zieleinlauf)
    if (this.race.state !== 'countdown' && this.recorder && (this.finishAt == null || this.race.time - this.finishAt < 4)) this.recorder.update(dt);
    // Überholen: Coins für jede neue Bestposition im Rennen
    if (this.race.state === 'racing' && this.cars.length > 1) {
      const pos = this.race.positionOf(this.player);
      // Positionsverlauf fürs Diagramm nach dem Rennen (jede Sekunde ein Punkt)
      if (!this.race.finish.has(this.player) && this.race.time >= (this.posTrace.at(-1)?.[0] ?? -1) + 1) this.posTrace.push([this.race.time, pos]);
      if (pos < this.bestPos && this.race.time > 2 && this.mode !== 'license') {
        this.wallet.add((this.bestPos - pos) * COINS.overtake, pos === 1 ? 'Führung!' : 'Überholt');
        if (pos === 1) this.radio?.say('Du führst das Rennen an! Fantastisch!', { key: 'lead', cooldown: 40 });
        else if (Math.random() < 0.35) this.radio?.say(`Stark! Du bist jetzt P${pos}.`, { key: 'ovt', cooldown: 25 });
        this.save.stats.overtakes += this.bestPos - pos;
        this.challenges.add('overtakes', this.bestPos - pos);
        this.bestPos = pos;
      }
    }
    const ph = this.player.physics;
    if (this.race.state === 'racing') {
      this.save.stats.km += Math.max(0, ph.speed) * dt / 1000;
      this.#tyresAndPit(dt);
      this.#liveDelta(dt);
      if (this.medalGhost) {
        const tr = this.race.tracker(this.player);
        this.medalGhost.update(tr.lap, tr.current(this.race.time), ph.position);
      }
      if (this.ghost) {
        const lt = this.race.tracker(this.player).current(this.race.time);
        this.ghost.record(this.player, lt);
        this.ghost.update(lt, ph.position);
      }
    }
    if (impact > 0) this.#handleImpact(impact, wallImpact);
    if (this.race.state === 'racing') {
      if (ph.surface === 'grass' || ph.surface === 'gravel') this.lapState.offTrack = true;
      this.#trackLimits(ph);
      this.#weatherChange(dt);
      this.license?.update(dt);
      this.radarT = (this.radarT || 0) + dt;
      if (this.radarT > 0.5) { this.radarT = 0; this.#radar(); }
      this.missions?.update(dt);
      this.#vscCheck(dt);
      this.#blueFlags(dt);
      this.#aiPits(dt);
      this.#battleGraphic(dt);
      if (ph.kmh > (this.save.stats.topSpeed || 0)) this.save.stats.topSpeed = Math.round(ph.kmh);
      if (ph.kmh >= 320 && !this.lapState.v320) { this.lapState.v320 = true; this.challenges.add('speed'); }
      if ((this.player.slipstream || 0) > 0.25) { this.slipAcc = (this.slipAcc || 0) + dt; if (this.slipAcc >= 1) { this.slipAcc -= 1; this.challenges.add('slip'); } }
      if (!this.lapState.topSpeed && ph.kmh >= COINS.topSpeed.kmh && this.mode !== 'license') {
        this.lapState.topSpeed = true;
        this.wallet.add(COINS.topSpeed.coins, `Über ${COINS.topSpeed.kmh} km/h`);
      }
    }
    // Staub im Kies/Rasen
    if ((ph.surface === 'gravel' || ph.surface === 'grass') && ph.kmh > 40 && Math.random() < 0.5) {
      this.sparks.emit(ph.position, ph.velocity.clone().normalize().negate(), 2, 0.3, ph.surface === 'gravel' ? '#d8c39a' : '#7fae5a');
    }

    for (const car of this.cars) car.syncVisual(dt);
    this.#tyreEffects(dt);
    this.sparks.update(dt);
    if (this.plank) {
      const rate = this.settings.data.graphics.quality === 'ultra' ? 1 : 0.45;
      if (this.race.state === 'racing' || this.race.state === 'finished') for (const c of this.cars) this.plank.car(c, dt, this.camera.position, rate);
      this.plank.setCamVel(this.chase.modeName === 'TV' ? null : ph.velocity);
      this.plank.update(dt);
    }
    this.smoke.update(dt, this.renderer.domElement.height);
    this.trails?.forEach((t) => t.update(dt, ph));
    this.#driftScore(dt, ph);
    this.#driftChallengeTick(dt);
    this.#driftTutorialTick(dt, ph);
    if (this.fxGlowRainbow) {
      const ug = this.player.object.getObjectByName('Underglow');
      if (ug) fxColor(this.fxGlowRainbow, performance.now() / 1000, ug.material.color);
    }
    this.cheer = Math.max(0, this.cheer - dt * 0.4);
    this.decor.update(dt, ph.position, this.cheer, this.camera.position);
    this.scenery?.update(dt, this.camera);
    this.life?.update(dt, this.cheer, this.camera.position);
    if (this.feier && !this.feier.update(dt)) { this.feier.dispose(); this.feier = null; }
    this.chase.update(dt, this.player);
    // Tunnel: Bild wird dunkler (Augen gewöhnen sich), Motor hallt
    const tun = this.track.layout.tunnel;
    const inTun = !!tun && this.player.proj && this.player.proj.s > tun[0] * this.track.length && this.player.proj.s < tun[1] * this.track.length;
    this.tunnelK = (this.tunnelK || 0) + ((inTun ? 1 : 0) - (this.tunnelK || 0)) * Math.min(1, dt * 2.5);
    this.renderer.toneMappingExposure = this.exposure * (1 - 0.35 * this.tunnelK);
    this.audio.tunnel = this.tunnelK;
    if (this.wheel) {
      this.wheel.group.visible = this.chase.modeName === 'Cockpit';
      // Halo würde in der Fahrer-Sicht die halbe Strecke verdecken -> dort ausblenden
      if (this.player.parts?.Halo) this.player.parts.Halo.visible = !this.wheel.group.visible;
      if (this.player.parts?.Mirrors) this.player.parts.Mirrors.visible = !this.wheel.group.visible;
      if (this.player.parts?.Driver) this.player.parts.Driver.visible = !this.wheel.group.visible;
      if (this.mirrors) this.mirrors.group.visible = this.wheel.group.visible && this.settings.data.graphics.quality !== 'low';
      // Im Cockpit kleinere Nah-Grenze, sonst schneidet die Kamera Lenkrad und Spiegel ab
      const near = this.wheel.group.visible ? 0.08 : 0.3;
      if (this.camera.near !== near) { this.camera.near = near; this.camera.updateProjectionMatrix(); }
      if (this.wheel.group.visible) this.wheel.update(dt, this.player, this.settings.data.hud.units === 'mph');
    }
    this.env.follow(ph.position, this.camera, dt);
    this.audio.update(this.player, this.decor.nearestGrandstand(ph.position), true, this.cars);
    if (this.settings.data.hud.minimap) {
      const dots = this.cars.map((c) => ({ x: c.physics.position.x, z: c.physics.position.z, yaw: c.physics.yaw, color: c.color, player: !!c.isPlayer }));
      if (this.mode === 'friends') dots.push(...this.friends.minimapCars());
      this.minimap.draw(dots, ph.yaw);
    }
    if (this.frameCount++ % 30 === 0) this.#syncButtons();
    this.towerTimer -= dt;
    const showTower = this.cars.length > 1 && this.settings.data.hud.positionTower;
    if (this.towerShown !== showTower) { this.towerShown = showTower; document.querySelector('#tower').classList.toggle('hidden', !showTower); }
    if (showTower && this.towerTimer <= 0) { this.towerTimer = 0.3; this.hud.updateTower(this.race, this.player); }
    const drsReady = !!(this.player.drsAvailable && this.player.inDrsZone);
    if (this.drsBtnReady !== drsReady) { this.drsBtnReady = drsReady; document.querySelector('.t-drs')?.classList.toggle('ready', drsReady); }
    const tracker = this.race.tracker(this.player);
    let position = this.race.positionOf(this.player), carCount = this.cars.length;
    if (this.mode === 'friends') {
      this.friends.update(dt);
      // Schnellste Runde: Zeit läuft ab -> bei allen gleichzeitig Schluss
      if (this.friendsMode === 'hotlap' && this.friendsEndAt && this.race.state === 'racing') {
        const left = (this.friendsEndAt - Date.now()) / 1000;
        for (const w of [60, 30, 10]) if (left <= w && this.friendsWarn < 100 - w && left > w - 2) { this.friendsWarn = 100 - w; this.hud.message(`NOCH ${w} SEKUNDEN`, 'go', 'Schnell noch eine Runde!', 1500); }
        if (left <= 0) {
          this.race.state = 'finished';
          const t = this.race.tracker(this.player);
          this.race.onEvent({ type: 'finish', car: this.player, total: this.race.time, best: t.best, laps: t.laps });
        }
      }
      const st = this.friends.standings();
      position = st.find((r) => r.me)?.position || 1;
      carCount = Math.max(1, st.length);
    }
    this.hud.update({
      car: this.player, tracker, totalLaps: this.race.totalLaps, raceTime: this.race.time,
      best: this.save.bestLaps[this.track.id] ?? null,
      position, carCount,
    });
    if (this.mode === 'friends' && this.friendsMode === 'hotlap' && this.friendsEndAt) {
      const left = Math.max(0, Math.ceil((this.friendsEndAt - Date.now()) / 1000));
      this.hud.el.lap.innerHTML = `ZEIT ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}<small> übrig</small>`;
    }
  }
}

// Beste Runde als Zeit-Profil (alle 10 m) – für das Live-Delta. Eigener Speicherplatz, nicht im Spielstand.
function loadDelta(id) {
  try {
    const v = JSON.parse(localStorage.getItem(`f1spiel.delta.${id}`) || 'null');
    if (v && typeof v.time === 'number' && Array.isArray(v.d) && v.d.length < 2000 && v.d.every((x) => typeof x === 'number')) return v;
  } catch { /* kaputt = keins */ }
  return null;
}
function saveDelta(id, v) {
  try { localStorage.setItem(`f1spiel.delta.${id}`, JSON.stringify(v)); } catch { /* voll – egal */ }
}
