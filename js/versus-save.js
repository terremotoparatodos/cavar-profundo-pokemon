// Foto de la partida del versus para guardarla en el servicio de salas y retomarla si la pantalla principal
// recarga. Sólo números e ids (preguntas por id, Pokémon por n.º de Pokédex); al volver se rearma todo.
(() => {
  const D = window.POKEDATA;
  const num = (v, min, max) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.round(Number(v)))) : min);

  // phase 'cavando' se guarda como 'resultado' con la profundidad final (la animación no importa).
  function pack(V) {
    return {
      v: 1,
      seed: V.seed,
      nivel: V.nivel,
      idx: V.idx,
      phase: V.phase === 'cavando' ? 'resultado' : V.phase,
      players: V.players.map((p) => ({
        depth: p.final != null ? p.final : p.depth,
        locked: p.locked ? p.locked.d : 0,
        answers: p.answers.map((a) => ({ q: a.prompt.id, d: a.p ? a.p.d : 0, b: a.blocks, s: a.share || 0 })),
        last: p.last ? { d: p.last.p ? p.last.p.d : 0, b: p.last.blocks, s: p.last.share || 0, raw: String(p.last.raw || '').slice(0, 40) } : null,
      })),
    };
  }

  // Devuelve { seed, idx, phase, prompts, players } listo para usar, o null si la foto no sirve.
  function unpack(g) {
    if (!g || g.v !== 1 || !Array.isArray(g.players) || g.players.length < 2 || g.players.length > 3) return null;
    if (!['cuenta', 'pregunta', 'resultado', 'final'].includes(g.phase)) return null;
    const seed = num(g.seed, 1, 1e9);
    const nivel = g.nivel === 'facil' ? 'facil' : 'dificil'; // partidas viejas (sin nivel) eran difíciles
    const prompts = MATCH.pickPrompts(seed, nivel);
    const idx = num(g.idx, 0, prompts.length - 1);
    const byId = new Map(PROMPTS.map((p) => [p.id, p]));
    const rarestCache = new Map();
    const rarest = (pr) => {
      if (!rarestCache.has(pr.id)) rarestCache.set(pr.id, SCORING.valuePrompt(pr, D, seed).rarest);
      return rarestCache.get(pr.id);
    };
    const poke = (d) => (Number(d) > 0 ? NAMES.byDex(Number(d)) || null : null);
    const players = g.players.map((gp) => {
      const answers = (Array.isArray(gp.answers) ? gp.answers : []).slice(0, prompts.length).map((a) => {
        const pr = byId.get(a && a.q);
        if (!pr) return null;
        const blocks = num(a.b, 0, 30);
        return { prompt: pr, p: poke(a.d), blocks, tier: SCORING.tierFor(blocks), share: Number(a.s) || 0, rarest: rarest(pr) };
      }).filter(Boolean);
      // Las medallas salen de la profundidad: cada una se gana al llegar a su capa.
      const depth = num(gp.depth, 0, 210);
      const items = {};
      for (const L of TERRAIN.LAYERS) {
        const b = L.from > 0 && depth >= L.from ? TERRAIN.badgeForLayer(L.key) : null;
        if (b) items[b.key] = 1;
      }
      const l = gp.last;
      const last = l ? { p: poke(l.d), blocks: num(l.b, 0, 30), tier: SCORING.tierFor(num(l.b, 0, 30)), share: Number(l.s) || 0, raw: String(l.raw || '') } : null;
      return { depth, items, answers, locked: poke(gp.locked), typing: '', last, final: null };
    });
    return { seed, nivel, idx, phase: g.phase, prompts, players };
  }

  window.VSAVE = { pack, unpack };
})();
