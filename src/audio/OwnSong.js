// "Eigenes Lied" für Midnight Drift: eine Musikdatei vom eigenen Gerät.
// Sie liegt nur im Browser-Speicher dieses Geräts (IndexedDB) und wird nie verschickt oder hochgeladen.
const DB = 'apexrush-song', MAX = 30 * 1024 * 1024;
const open = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, f) => { const db = await open(); try { return await new Promise((ok, no) => { const t = db.transaction('s', mode), q = f(t.objectStore('s')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { db.close(); } };

export const ownSong = {
  name: null, el: null, loaded: null,
  load() { return this.loaded ||= tx('readonly', (s) => s.get('song')).then((v) => { if (v?.data) this._use(v); }).catch(() => {}); },
  _use(v) { this.clear(); this.name = v.name; this.url = URL.createObjectURL(new Blob([v.data], { type: v.type })); const a = this.el = new Audio(); a.preload = 'auto'; a.loop = true; a.src = this.url; },
  clear() { this.stop(); if (this.node) this.node.disconnect(); if (this.url) URL.revokeObjectURL(this.url); this.node = this.el = this.url = null; this.name = null; },
  async set(file) {
    if (!file) return 'Keine Datei gewählt'; if (file.size > MAX) return 'Die Datei ist zu groß (höchstens 30 MB)'; if (!/^audio\//.test(file.type) && !/\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(file.name)) return 'Das ist keine Musikdatei';
    const v = { name: file.name.replace(/\.[^.]+$/, '').slice(0, 40), type: file.type || 'audio/mpeg', data: await file.arrayBuffer() };
    const url = URL.createObjectURL(file), ok = await new Promise((r) => { const a = new Audio(); a.onloadedmetadata = () => r(true); a.onerror = () => r(false); setTimeout(() => r(false), 6000); a.src = url; }); URL.revokeObjectURL(url); if (!ok) return 'Diese Datei kann der Browser nicht abspielen';
    this._use(v); this.loaded = Promise.resolve(); try { await tx('readwrite', (s) => s.put(v, 'song')); } catch { return 'Gilt nur bis du das Spiel schließt (kein Speicherplatz)'; } return null;
  },
  async remove() { this.clear(); await tx('readwrite', (s) => s.delete('song')).catch(() => {}); },
  // Beim Antippen einmal stumm anspielen, sonst sperren Handys den Ton später
  unlock() { const a = this.el; if (!a || this.on || this.frei === a) return; a.muted = true; a.play().then(() => { this.frei = a; if (!this.on) { a.pause(); a.currentTime = 0; } a.muted = false; }).catch(() => { a.muted = false; }); },
  // kaputt() läuft, wenn das Gerät das Lied trotzdem sperrt
  play(audio, kaputt) {
    const a = this.el, c = audio.ctx; if (!a || !c) return false; if (!this.node) { this.node = c.createMediaElementSource(a); this.gain = c.createGain(); this.node.connect(this.gain).connect(audio.musicBus); }
    this.gain.gain.cancelScheduledValues(c.currentTime); this.gain.gain.setValueAtTime(0.9, c.currentTime); a.muted = false; a.currentTime = 0; a.playbackRate = 1; this.on = true; a.play().catch(() => { if (!this.on || this.el !== a) return; this.on = false; kaputt?.(); }); return true;
  },
  rate(v) { if (this.on && this.el) this.el.playbackRate = v; },
  stop() { const a = this.el; if (!a || !this.on) return; this.on = false; a.pause(); },
  fade(audio) { if (!this.on) return; const c = audio.ctx; this.gain.gain.setTargetAtTime(0, c.currentTime, 0.7); setTimeout(() => this.stop(), 2600); },
};
