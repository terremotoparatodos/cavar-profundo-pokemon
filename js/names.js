// Nombres de Pokémon: normalización, búsqueda con erratas, sugerencias y etiquetas.
// La usan la pantalla principal y la pantalla del jugador (jugar.html).
(() => {
  const D = window.POKEDATA;
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const byName = new Map();
  for (const p of D) { byName.set(norm(p.es), p); if (!byName.has(norm(p.n))) byName.set(norm(p.n), p); }
  const keys = [...byName.keys()];
  const byDex = new Map(D.map((p) => [p.d, p]));

  function lev(a, b) {
    const m = a.length, n = b.length;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }

  // Exacto, o el nombre más cercano si la diferencia es chica (erratas). loose: al terminarse el tiempo.
  function resolve(text, loose = false) {
    const k = norm(text);
    if (!k) return null;
    if (byName.has(k)) return byName.get(k);
    let best = null, bd = Infinity;
    for (const nm of keys) { const d = lev(k, nm); if (d < bd) { bd = d; best = nm; } }
    const limit = loose ? Math.max(2, Math.ceil(k.length / 2)) : (k.length >= 5 ? 2 : 1);
    return bd <= limit ? byName.get(best) : null;
  }

  // Hasta n especies cuyo nombre (ES o EN) empieza con lo escrito.
  function suggest(text, n = 5) {
    const k = norm(text);
    if (k.length < 2) return [];
    const hits = [];
    for (const p of D) {
      if (norm(p.es).startsWith(k) || norm(p.n).startsWith(k)) hits.push(p);
      if (hits.length >= n) break;
    }
    return hits;
  }

  const label = (p) => (p.es !== p.n ? `${p.es} (${p.n})` : p.es);
  const portrait = (p) => `portraits/${p.d}.png`;

  window.NAMES = { norm, resolve, suggest, label, portrait, byDex: (d) => byDex.get(d) };
})();
