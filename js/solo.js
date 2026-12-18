// Modo solo: 7 preguntas → respuesta → cavado → carta con la rareza → final.
(() => {
  const D = window.POKEDATA;
  const { N_PREGUNTAS } = MATCH;
  const $ = (id) => document.getElementById(id);
  const show = (id, on = true) => $(id).classList.toggle('oculto', !on);
  const TIEMPO = STAGE.params.has('tiempo') ? Number(STAGE.params.get('tiempo')) : 20; // ?tiempo=0 → sin reloj

  const G = { state: 'off', seed: 0, prompts: [], idx: 0, depth: 0, answers: [], items: {}, valued: null, deadline: 0 };
  let world = null;
  let medals = null;

  let toastTimer = 0;
  function toast(txt) {
    const el = $('toast');
    el.textContent = txt;
    show('toast');
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => show('toast', false), 2200);
  }
  function updateHud() {
    $('prof').textContent = G.depth;
    $('hud-capa').textContent = TERRAIN.layerAt(Math.max(0, G.depth - 1)).nombre.replace(/^(la|el|las) /, '').toUpperCase();
    $('hud-pregunta').textContent = G.state === 'final' ? '' : `${Math.min(G.idx + 1, N_PREGUNTAS)}/${N_PREGUNTAS}`;
  }

  function start(w, seed) {
    world = w;
    G.seed = seed;
    TERRAIN.setSeed(seed);
    world.setLanes(STAGE.lanes('solo'), STAGE.BS);
    medals = medals || MEDALS.create($('hotbar'));
    G.prompts = MATCH.pickPrompts(seed, MATCH.nivel);
    G.idx = 0; G.depth = 0; G.answers = []; G.items = {};
    medals.render(G.items);
    show('inicio', false); show('final', false); show('hotbar'); show('hud');
    show('otra'); show('acta-btn', false); $('otra').textContent = 'Jugar otra vez';
    $('semilla-final').textContent = seed;
    AUDIO.unlock();
    ask();
  }

  function ask() {
    const pr = G.prompts[G.idx];
    G.valued = SCORING.valuePrompt(pr, D, G.seed);
    G.state = 'pregunta';
    $('consigna-n').textContent = `Pregunta ${G.idx + 1} de ${N_PREGUNTAS}`;
    $('consigna').textContent = pr.texto;
    $('respuesta').value = '';
    $('aviso').textContent = '';
    $('sugerencias').innerHTML = '';
    show('carta', false); show('siguiente', false); show('panel');
    show('reloj', TIEMPO > 0);
    G.deadline = TIEMPO > 0 ? performance.now() + TIEMPO * 1000 : 0;
    updateHud();
    setTimeout(() => $('respuesta').focus(), 50);
  }

  let lastSec = -1;
  setInterval(() => {
    if (G.state !== 'pregunta' || !G.deadline) return;
    const left = Math.max(0, G.deadline - performance.now());
    $('reloj-barra').style.transform = `scaleX(${left / (TIEMPO * 1000)})`;
    const sec = Math.ceil(left / 1000);
    $('reloj-num').textContent = sec;
    if (sec !== lastSec && sec <= 5 && sec > 0) AUDIO.SFX.tick();
    lastSec = sec;
    if (left <= 0) submit(true);
  }, 50);

  function fail(msg) {
    $('aviso').textContent = msg;
    const p = $('panel');
    p.classList.remove('sacudir'); void p.offsetWidth; p.classList.add('sacudir');
    AUDIO.SFX.wrong();
  }

  function submit(timeUp = false) {
    if (G.state !== 'pregunta') return;
    const text = $('respuesta').value;
    const sel = document.querySelector('#sugerencias li.activa');
    const p = sel ? NAMES.byDex(Number(sel.dataset.d)) : NAMES.resolve(text, timeUp);
    const values = G.valued.values;
    if (!timeUp) {
      if (!text.trim() && !sel) return;
      if (!p) return fail('No conozco ese Pokémon');
      if (!values.has(p.d)) return fail(`${NAMES.label(p)} no vale acá`);
    }
    const valid = p && values.has(p.d);
    dig(valid ? p : null, valid ? values.get(p.d) : null, text);
  }

  function dig(p, val, rawText) {
    G.state = 'cavando';
    show('panel', false);
    const blocks = val ? val.blocks : 0;
    const tier = SCORING.tierFor(blocks);
    G.answers.push({ prompt: G.prompts[G.idx], p, blocks, tier, share: val?.share, rarest: G.valued.rarest });
    CARD.fill($('carta'), p, rawText);
    show('carta');
    if (!blocks) AUDIO.SFX.zero();
    const player = { depth: G.depth, items: G.items };
    DIG.run(world, 0, player, blocks, {
      onBlock: (done) => { G.depth = player.depth; CARD.count($('carta'), done); updateHud(); },
      onLayer: (layer, badge, r) => {
        toast(badge ? `¡Llegaste a ${layer.nombre}! · ${badge.nombre}` : `¡Llegaste a ${layer.nombre}!`);
        if (badge) { AUDIO.SFX.item(); world.fly(badge.key, 0, r, medals.el(badge.key), () => { medals.render(G.items); medals.pop(badge.key); }); }
      },
      onDone: reveal,
    });
  }

  function reveal() {
    const a = G.answers[G.answers.length - 1];
    CARD.reveal($('carta'), a);
    G.state = 'resultado';
    $('siguiente').textContent = G.idx + 1 < N_PREGUNTAS ? 'Siguiente pregunta ▸' : 'Ver resultado ▸';
    show('siguiente');
  }

  function next() {
    if (G.state !== 'resultado') return;
    G.idx++;
    if (G.idx < N_PREGUNTAS) return ask();
    finish();
  }

  function finish() {
    G.state = 'final';
    show('carta', false); show('siguiente', false);
    $('final-titulo').innerHTML = '';
    $('final-titulo').append('¡Llegaste a', document.createElement('br'));
    const sp = document.createElement('span');
    sp.textContent = `${TERRAIN.layerAt(Math.max(0, G.depth - 1)).nombre}!`;
    $('final-titulo').append(sp);
    $('final-total').textContent = `${G.depth} bloques · ${MEDALS.count(G.items)}/8 medallas`;
    CARD.summary($('final-lista'), G.answers);
    show('final-lista');
    updateHud();
    show('hotbar', false);
    show('final');
    AUDIO.SFX.end();
  }

  // ---------- entrada ----------
  const input = $('respuesta');
  const sug = $('sugerencias');
  input.addEventListener('input', () => { AUDIO.SFX.type(); $('aviso').textContent = ''; CARD.suggestions(sug, input.value, submit, input); });
  input.addEventListener('keydown', (e) => {
    if (CARD.suggestKeys(e, sug, input)) return;
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
  });
  $('picar').onclick = () => submit();
  $('siguiente').onclick = next;

  window.SOLO = {
    start,
    get active() { return G.state !== 'off'; },
    stop() { G.state = 'off'; show('panel', false); show('carta', false); show('siguiente', false); show('hotbar', false); },
    key(e) { if (e.key === 'Enter' && G.state === 'resultado') { next(); return true; } return false; },
    get seed() { return G.seed; },
  };
})();
