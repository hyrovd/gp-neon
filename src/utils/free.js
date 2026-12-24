// Altes Modell aus dem Grafikspeicher räumen. Was 'keep' noch benutzt (geteilte Teile), bleibt drin.
function parts(root, geo, tex) {
  root?.traverse?.((o) => {
    if (o.geometry) geo.add(o.geometry);
    for (const m of [o.material].flat()) if (m) for (const k in m) if (m[k]?.isTexture) tex.add(m[k]);
  });
}
export function freeOld(old, ...keep) {
  if (!old) return;
  const g = new Set(), t = new Set(), kg = new Set(), kt = new Set();
  parts(old, g, t); for (const k of keep) parts(k, kg, kt);
  for (const x of g) if (!kg.has(x)) x.dispose();
  for (const x of t) if (!kt.has(x)) x.dispose();
}
