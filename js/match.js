// Armado de una partida: las 7 preguntas que salen para una semilla (igual en solo y en versus).
(() => {
  const N_PREGUNTAS = 7;
  const rng = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const newSeed = () => Math.floor(Math.random() * 900000) + 100000;

  // Se sortea un grupo (tipo × región, tipo × color, doble tipo…) y una pregunta dentro;
  // como mucho 2 por grupo y nunca el mismo tipo o región repetidos en la misma partida.
  // Nivel: 'facil' (tipos y colores) o 'dificil' (cruces raros). Se recuerda en este navegador.
  const NIVEL_KEY = 'cavar-nivel';
  const nivelValido = (n) => (n === 'dificil' ? 'dificil' : 'facil');
  let nivel = 'facil';
  try { nivel = nivelValido(localStorage.getItem(NIVEL_KEY)); } catch (_) { /* sin almacenamiento */ }

  function pickPrompts(seed, niv = 'dificil') {
    const r = rng(seed);
    const pool = nivelValido(niv) === 'facil' ? window.PROMPTS_FACIL : window.PROMPTS;
    const maxPorGrupo = nivelValido(niv) === 'facil' ? 3 : 2;
    const groups = new Map();
    for (const p of pool) { if (!groups.has(p.grupo)) groups.set(p.grupo, []); groups.get(p.grupo).push(p); }
    const used = new Map();
    const tokens = new Set();
    const out = [];
    for (let tries = 0; out.length < N_PREGUNTAS && tries < 500; tries++) {
      const names = [...groups.keys()].filter((g) => (used.get(g) || 0) < maxPorGrupo);
      const g = names[Math.floor(r() * names.length)];
      const list = groups.get(g);
      const p = list[Math.floor(r() * list.length)];
      const toks = (p.id.split(':')[1] || p.id).split('-');
      if (out.includes(p) || toks.some((t) => tokens.has(t))) continue;
      toks.forEach((t) => tokens.add(t));
      used.set(g, (used.get(g) || 0) + 1);
      out.push(p);
    }
    return out;
  }

  window.MATCH = {
    N_PREGUNTAS, pickPrompts, newSeed, nivelValido,
    get nivel() { return nivel; },
    set nivel(n) { nivel = nivelValido(n); try { localStorage.setItem(NIVEL_KEY, nivel); } catch (_) { /* */ } },
  };
})();
