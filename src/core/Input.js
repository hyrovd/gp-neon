// Eingabe: Tastatur + virtuelle Tasten (Touch-Knöpfe) + analoges Lenken (Kippen).
// `isDown('throttle')` fragt eine Aktion ab, `onPress('reset', fn)` reagiert auf einen Tastendruck.
export class Input {
  constructor(bindings) {
    this.bindings = bindings;      // { aktion: [KeyboardEvent.code, ...] } – aus den Einstellungen
    this.keys = new Set();
    this.virtual = new Set();      // gedrückte Touch-Knöpfe
    this.stick = null;             // Joystick zum Laufen: { x, y, run }
    this.analogSteer = null;       // -1..1 beim Kippen, sonst null
    this.listeners = {};
    this.enabled = true;
    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      // Beim Tippen in Textfeldern (Name, Startnummer) keine Spiel-Tasten auslösen
      const tg = e.target;
      if (tg && (tg.tagName === 'TEXTAREA' || (tg.tagName === 'INPUT' && /^(text|number|search|)$/.test(tg.type)))) {
        if (e.code === 'Enter') tg.blur();
        return;
      }
      const action = this.actionFor(e.code);
      if (action) e.preventDefault();
      if (!this.keys.has(e.code) && action) this.fire(action);
      if (e.code === 'Space' && !e.repeat) this.sprungT = performance.now();   // kurzer Tipp zählt auch, wenn die Taste vor dem nächsten Bild schon wieder los ist
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => {
      this.keys.clear();
      this.virtual.clear();
    });
  }
  actionFor(code) {
    return Object.keys(this.bindings).find((a) => this.bindings[a].includes(code));
  }
  isDown(action) {
    return this.virtual.has(action) || (this.bindings[action] || []).some((c) => this.keys.has(c));
  }
  fire(action) {
    (this.listeners[action] || []).forEach((fn) => fn());
  }
  press(action, down) {
    if (down) {
      if (action === 'jump' && !this.virtual.has(action)) this.sprungT = performance.now();
      if (!this.virtual.has(action)) this.fire(action);
      this.virtual.add(action);
    } else this.virtual.delete(action);
  }
  onPress(action, fn) {
    (this.listeners[action] ||= []).push(fn);
  }
}
