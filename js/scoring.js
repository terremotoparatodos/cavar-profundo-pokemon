// Puntuación: cuanta menos gente diría la respuesta, más bloques cava.
// No hay jugadores reales todavía: la "gente que lo diría" se estima con el interés de búsqueda 2026 (PokéTrends).
// share = (popularidad + piso)^K / suma de las válidas. Curva calcada del original:
//   ~1 de 2 → 5-6 · 1 de 4 → 8 · 1 de 10 → 10 · 1 de 100 → 17 · 1 de 1000 → 24 · más raro → 25
// La respuesta menos popular de cada pregunta es «Una en un millón»: 30 bloques.
(() => {
  const FLOOR = 0.05;
  const K = 1.5; // concentra la popularidad: la gente repite a los famosos más de lo que los busca
  const TIERS = [
    { min: 30, key: 'millon', nombre: 'Una en un millón', color: '#ff4fd8' },
    { min: 20, key: 'mitica', nombre: 'Mítica', color: '#ff5050' },
    { min: 16, key: 'legendaria', nombre: 'Legendaria', color: '#ffb31a' },
    { min: 12, key: 'rara', nombre: 'Rara', color: '#b26bff' },
    { min: 8, key: 'poco', nombre: 'Poco común', color: '#3fb6ff' },
    { min: 5, key: 'basica', nombre: 'Básica', color: '#9be36a' },
    { min: 0, key: 'nada', nombre: 'Nada', color: '#8a8a8a' },
  ];

  const MEDIAN_TARGET = 18; // la respuesta mediana de cada pregunta cae en Legendaria

  const rawBlocks = (share) => 10 + 7 * Math.log10(0.1 / share);
  const blocksForShare = (share, offset = 0) => Math.max(5, Math.min(25, Math.round(rawBlocks(share) - offset)));

  // Devuelve, para una pregunta, la tabla de valores del día: Map dex → {share, blocks}.
  // seed: elige entre empatadas en la popularidad mínima, para que la «una en un millón» varíe por partida.
  function valuePrompt(prompt, data, seed = 0) {
    const valid = data.filter(prompt.test);
    const total = valid.reduce((s, p) => s + Math.pow(p.p + FLOOR, K), 0);
    const shares = valid.map((p) => Math.pow(p.p + FLOOR, K) / total);
    // Como el original: en listas largas casi todo lo que se nombra es raro, así que todo cava unos bloques menos.
    const sorted = shares.map(rawBlocks).sort((a, b) => a - b);
    const offset = Math.max(0, sorted[Math.floor(sorted.length / 2)] - MEDIAN_TARGET);
    const values = new Map();
    valid.forEach((p, i) => {
      const share = shares[i];
      values.set(p.d, { share, blocks: blocksForShare(share, offset) });
    });
    const minP = Math.min(...valid.map((p) => p.p));
    const tied = valid.filter((p) => p.p === minP);
    const h = [...`${seed}|${prompt.id}`].reduce((a, ch) => Math.imul(a ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
    const rarest = tied.length ? tied[h % tied.length] : null;
    if (rarest) values.set(rarest.d, { share: values.get(rarest.d).share, blocks: 30 });
    return { valid, values, rarest };
  }

  const tierFor = (blocks) => TIERS.find((t) => blocks >= t.min);

  function shareText(share) {
    if (share >= 0.01) return `~${Math.round(share * 100)}% lo diría`;
    const n = Math.round(1 / share);
    return `~1 de cada ${n.toLocaleString('es-AR')} lo diría`;
  }

  const api = { blocksForShare, valuePrompt, tierFor, shareText, TIERS };
  if (typeof module !== 'undefined') module.exports = api;
  else window.SCORING = api;
})();
