// Sprache umschalten ohne jede Datei umzubauen: Bei "English" werden alle Texte auf der Seite
// beim Anzeigen automatisch übersetzt (Wörterbuch in en.js). Deutsch = Original.
import EN from './en.js?v=20261228115527';

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CANVAS', 'svg']);   // hier nur title, Platzhalter usw. übersetzen, nie den Inhalt
const ATTRS = ['title', 'placeholder', 'aria-label'];
let re = null, map = null, observer = null, lang = 'de';
const done = new WeakMap();   // schon übersetzte Texte nicht nochmal übersetzen ("An" -> "On")

function build() {
  map = new Map();
  for (const [de, en] of Object.entries(EN)) if (de !== en) map.set(de.replace(/\s+/g, ' '), en);
  const keys = [...map.keys()].sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'));
  re = new RegExp(`(?<![A-Za-zÄÖÜäöüß])(?:${keys.join('|')})(?![A-Za-zÄÖÜäöüß])`, 'g');
}

export function t(text) {
  if (lang !== 'en' || !text || !/[A-Za-zÄÖÜäöü]/.test(text)) return text;
  if (!re) build();
  const exact = map.get(text.trim().replace(/\s+/g, ' '));
  if (exact != null) return text.replace(text.trim(), exact);
  return text.replace(re, (m) => map.get(m.replace(/\s+/g, ' ')) ?? m);
}

function translateNode(node) {
  if (node.nodeType === 3) {
    const v = node.nodeValue;
    if (done.get(node) === v) return;
    const n = t(v);
    done.set(node, n);
    if (n !== v) node.nodeValue = n;
    return;
  }
  if (node.nodeType !== 1) return;
  for (const a of ATTRS) {
    const v = node.getAttribute?.(a);
    if (!v) continue;
    const key = '__i18n_' + a;
    if (node[key] === v) continue;
    const n = t(v);
    node[key] = n;
    if (n !== v) node.setAttribute(a, n);
  }
  if (SKIP.has(node.nodeName)) return;
  for (let c = node.firstChild; c; c = c.nextSibling) translateNode(c);
}

export function getLang() { return lang; }

export function setLang(l) {
  lang = l === 'en' ? 'en' : 'de';
  document.documentElement.lang = lang;
  if (lang !== 'en') { observer?.disconnect(); observer = null; return; }
  translateNode(document.body);
  if (observer) return;
  observer = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') translateNode(m.target);
      else if (m.type === 'attributes') translateNode(m.target);
      else m.addedNodes.forEach(translateNode);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

// Beim Laden: gespeicherte Sprache anwenden
try { setLang(JSON.parse(localStorage.getItem('f1spiel.settings.v1') || '{}').lang); } catch { /* Standard: Deutsch */ }
