// PeerJS (Verbindung von Browser zu Browser) wird einmal nachgeladen.
// integrity = Prüfsumme: der Browser führt die Datei nur aus, wenn sie exakt dieser geprüften Version entspricht.
const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const PEERJS_SRI = 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR';

let loading = null;
export function loadPeerJS() {
  if (window.Peer) return Promise.resolve(window.Peer);
  loading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = PEERJS_URL;
    s.integrity = PEERJS_SRI;
    s.crossOrigin = 'anonymous';
    s.onload = () => (window.Peer ? resolve(window.Peer) : reject(new Error('peerjs')));
    s.onerror = () => { loading = null; reject(new Error('Keine Internet-Verbindung zum Vermittlungsdienst.')); };
    document.head.appendChild(s);
  });
  return loading;
}
