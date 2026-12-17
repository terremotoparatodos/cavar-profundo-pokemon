// Versus en línea (pantalla principal): dos jugadores, cada uno desde su PC (jugar.html), responden la misma
// pregunta a la vez sin ver la del otro; después cavan los dos juntos, cada uno en su pozo. Gana el más hondo.
// Esta pantalla es la autoridad: valida respuestas y calcula bloques. Nombres siempre con textContent.
(() => {
  const { N_PREGUNTAS } = MATCH;
  const D = window.POKEDATA;
  const $ = (id) => document.getElementById(id);
  const show = (id, on = true) => $(id).classList.toggle('oculto', !on);
  const TIEMPO = STAGE.params.has('tiempo') ? Number(STAGE.params.get('tiempo')) : 20; // ?tiempo=0 → sin reloj
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  let world = null, room = null;
  const V = { phase: 'off', seed: 0, prompts: [], idx: 0, valued: null, deadline: 0, players: [] };
  const newPlayer = () => ({ depth: 0, items: {}, answers: [], locked: null, typing: '', last: null });

  // ---------- DOM del versus (se arma una vez) ----------
  const ui = { lados: [] };
  function buildUi() {
    if (ui.root) return;
    ui.root = $('versus');
    ui.panel = el('div', 'vs-panel');
    ui.n = el('div', 'vs-n'); ui.q = el('div', 'vs-q');
    ui.reloj = el('div', 'reloj vs-reloj'); ui.barra = el('div', 'reloj-barra'); ui.num = el('span', 'reloj-num');
    ui.reloj.append(ui.barra, ui.num);
    ui.estado = el('div', 'vs-estado');
    ui.panel.append(ui.n, ui.q, ui.reloj, ui.estado);
    ui.sig = el('button', 'vs-siguiente oculto', 'Siguiente pregunta ▸');
    ui.sig.onclick = next;
    ui.root.append(ui.panel, ui.sig);
    const lanes = STAGE.lanes('versus');
    lanes.forEach((L, i) => {
      const lado = el('div', `vs-lado lado-${i}`);
      lado.style.left = `${L.x}px`; lado.style.width = `${L.w}px`;
      const tag = el('div', 'vs-tag'); const nombre = el('span', 'vs-nombre'); const prof = el('span', 'vs-prof', '0');
      const listo = el('span', 'vs-listo');
      tag.append(nombre, prof, listo);
      const carta = CARD.build(el('div', 'carta vs-carta oculto'));
      const toast = el('div', 'vs-toast oculto');
      const med = el('div', 'vs-medallas');
      lado.append(tag, carta, toast, med);
      ui.root.append(lado);
      ui.lados.push({ lado, nombre, prof, listo, carta, toast, medals: MEDALS.create(med, 64), toastTimer: 0 });
    });
  }

  // ---------- sala de espera ----------
  function openLobby(w) {
    world = w;
    buildUi();
    V.phase = 'lobby';
    V.players = [newPlayer(), newPlayer()];
    show('inicio', false); show('final', false); show('hud', false); show('lobby');
    $('stage').classList.add('modo-versus');
    if (!room) room = ROOM.open({ onChange: renderLobby, onAnswer, onTyping, stateFor, onRestore: restore });
    renderLobby();
  }

  function renderLobby() {
    if (!room) return;
    if (V.phase !== 'lobby') { room.broadcast(); renderSeats(); return; }
    const code = room.code || '·····';
    $('lobby-codigo').textContent = code;
    $('lobby-link').textContent = room.code ? NET.playerUrl(room.code) : '';
    $('lobby-estado').textContent = room.status.text;
    $('lobby-aviso').classList.toggle('oculto', !/^(file:|http:\/\/(localhost|127\.0\.0\.1))/.test(location.href));
    const ul = $('lobby-lados');
    ul.innerHTML = '';
    room.seats.forEach((s, i) => {
      const li = el('li', room.connected(i) ? 'on' : (s.token ? 'off' : 'libre'));
      li.append(el('b', '', i === 0 ? 'IZQUIERDA' : 'DERECHA'), el('span', '', s.token ? s.name : 'esperando jugador…'));
      if (s.token) {
        li.append(el('i', '', room.connected(i) ? '● conectado' : '○ desconectado'));
        const lib = el('button', 'liberar', 'Liberar');
        lib.title = 'Liberar este lado para que entre otra persona';
        lib.onclick = () => room.release(i);
        li.append(lib);
      }
      ul.append(li);
    });
    $('lobby-empezar').disabled = !ready();
    room.broadcast();
  }
  const ready = () => room && room.seats.every((s, i) => s.token && room.connected(i));

  // Guarda la partida en el servicio de salas (en P2P no hace nada). Se llama en cada cambio de fase.
  const save = () => { if (room && room.save && V.phase !== 'lobby') room.save(VSAVE.pack(V)); };

  // Al recargar la pantalla principal: si el servicio tenía una partida guardada, se retoma en el mismo punto.
  function restore(g) {
    const r = VSAVE.unpack(g);
    if (!r || !world) return;
    V.seed = r.seed;
    TERRAIN.setSeed(r.seed);
    world.setLanes(STAGE.lanes('versus'), STAGE.BS);
    V.prompts = r.prompts;
    V.idx = r.idx;
    V.players = r.players;
    V.players.forEach((p, i) => { const L = world.lane(i); L.depth = p.depth; L.camY = p.depth; ui.lados[i].medals.render(p.items); });
    show('lobby', false); show('final', false); show('versus');
    if (r.phase === 'final') return finish();
    if (r.phase === 'pregunta') {
      const locked = V.players.map((p) => p.locked);
      ask(); // la pregunta vuelve a arrancar con el reloj entero; lo ya elegido se conserva
      V.players.forEach((p, i) => { p.locked = locked[i]; });
      renderSeats(); room.broadcast(); save();
      return;
    }
    const pr = V.prompts[V.idx];
    V.valued = SCORING.valuePrompt(pr, D, V.seed);
    ui.n.textContent = `Pregunta ${V.idx + 1} de ${N_PREGUNTAS}`;
    ui.q.textContent = pr.texto;
    ui.reloj.classList.add('oculto');
    V.players.forEach((p, i) => {
      if (!p.last) return;
      const u = ui.lados[i];
      CARD.fill(u.carta, p.last.p, p.last.raw);
      u.carta.classList.remove('oculto');
      CARD.reveal(u.carta, p.last, false);
    });
    V.phase = 'resultado';
    const [a, b] = V.players;
    ui.estado.textContent = a.depth === b.depth ? 'Van empatados' : `Va ganando ${room.seats[a.depth > b.depth ? 0 : 1].name}`;
    ui.sig.textContent = V.idx + 1 < N_PREGUNTAS ? 'Siguiente pregunta ▸' : 'Ver quién ganó ▸';
    ui.sig.classList.remove('oculto');
    renderSeats();
    room.broadcast();
  }

  // ---------- partida ----------
  function start() {
    if (!ready()) return;
    V.seed = MATCH.newSeed();
    TERRAIN.setSeed(V.seed);
    world.setLanes(STAGE.lanes('versus'), STAGE.BS);
    V.prompts = MATCH.pickPrompts(V.seed);
    V.idx = 0;
    V.players = [newPlayer(), newPlayer()];
    ui.lados.forEach((u) => u.medals.render({}));
    show('lobby', false); show('final', false); show('versus');
    AUDIO.unlock();
    ask();
  }

  function ask() {
    const pr = V.prompts[V.idx];
    V.valued = SCORING.valuePrompt(pr, D, V.seed);
    V.phase = 'pregunta';
    V.players.forEach((p) => { p.locked = null; p.typing = ''; p.last = null; });
    ui.n.textContent = `Pregunta ${V.idx + 1} de ${N_PREGUNTAS}`;
    ui.q.textContent = pr.texto;
    ui.reloj.classList.toggle('oculto', !(TIEMPO > 0));
    V.deadline = TIEMPO > 0 ? performance.now() + TIEMPO * 1000 : 0;
    ui.sig.classList.add('oculto');
    ui.lados.forEach((u) => u.carta.classList.add('oculto'));
    renderSeats();
    room.broadcast();
    save();
  }

  function renderSeats() {
    if (!ui.root) return;
    ui.lados.forEach((u, i) => {
      const s = room.seats[i], p = V.players[i];
      u.nombre.textContent = s.name || `JUGADOR ${i + 1}`;
      u.prof.textContent = p ? p.depth : 0;
      const enPregunta = V.phase === 'pregunta';
      u.listo.textContent = !room.connected(i) ? 'desconectado' : (enPregunta ? (p.locked ? '✓ listo' : 'pensando…') : '');
      u.listo.className = `vs-listo ${p && p.locked && enPregunta ? 'ok' : ''}`;
    });
    if (V.phase === 'pregunta') {
      const n = V.players.filter((p) => p.locked).length;
      ui.estado.textContent = n === 2 ? '¡Los dos respondieron!' : (n === 1 ? 'Falta uno…' : 'Respondan desde su PC');
    }
  }

  let lastSec = -1;
  setInterval(() => {
    if (V.phase !== 'pregunta' || !V.deadline) return;
    const left = Math.max(0, V.deadline - performance.now());
    ui.barra.style.transform = `scaleX(${left / (TIEMPO * 1000)})`;
    const sec = Math.ceil(left / 1000);
    ui.num.textContent = sec;
    if (sec !== lastSec && sec <= 5 && sec > 0) AUDIO.SFX.tick();
    lastSec = sec;
    if (left <= 0) closeQuestion();
  }, 50);

  // Respuesta de un jugador: se valida acá y se le contesta sólo a él.
  function onAnswer(seat, text) {
    if (V.phase !== 'pregunta') return { ok: false, msg: 'Ahora no se puede responder.' };
    const p = V.players[seat];
    if (p.locked) return { ok: false, msg: 'Ya respondiste esta pregunta.' };
    const poke = NAMES.resolve(text);
    if (!poke) return { ok: false, msg: 'No conozco ese Pokémon' };
    if (!V.valued.values.has(poke.d)) return { ok: false, msg: `${NAMES.label(poke)} no vale acá` };
    p.locked = poke;
    AUDIO.SFX.item();
    renderSeats();
    room.broadcast();
    save();
    if (V.players.every((x) => x.locked)) setTimeout(closeQuestion, 600);
    return { ok: true, msg: `¡${NAMES.label(poke)}! Esperando al otro…` };
  }
  function onTyping(seat, text) { if (V.phase === 'pregunta') V.players[seat].typing = text; }

  // Cierra la pregunta: quien no respondió juega lo que tenía escrito (como el original); después cavan los dos.
  function closeQuestion() {
    if (V.phase !== 'pregunta') return;
    V.phase = 'cavando';
    ui.reloj.classList.add('oculto');
    ui.estado.textContent = '¡A cavar!';
    V.players.forEach((p) => {
      if (!p.locked) {
        const poke = NAMES.resolve(p.typing, true);
        if (poke && V.valued.values.has(poke.d)) p.locked = poke;
      }
      const val = p.locked ? V.valued.values.get(p.locked.d) : null;
      const blocks = val ? val.blocks : 0;
      p.last = { p: p.locked, blocks, tier: SCORING.tierFor(blocks), share: val ? val.share : 0, raw: p.typing };
      p.answers.push({ prompt: V.prompts[V.idx], p: p.locked, blocks, tier: p.last.tier, share: p.last.share, rarest: V.valued.rarest });
      p.final = p.depth + blocks; // profundidad al terminar de cavar (para la foto guardada)
    });
    renderSeats();
    room.broadcast();
    save();
    let pending = 2;
    const doneOne = () => { if (--pending === 0) revealBoth(); };
    if (V.players.every((p) => !p.last.blocks)) AUDIO.SFX.zero();
    V.players.forEach((p, i) => {
      const u = ui.lados[i];
      CARD.fill(u.carta, p.last.p, p.last.raw);
      u.carta.classList.remove('oculto');
      DIG.run(world, i, p, p.last.blocks, {
        onBlock: (n) => { CARD.count(u.carta, n); u.prof.textContent = p.depth; },
        onLayer: (layer, badge, r) => {
          laneToast(i, badge ? badge.nombre : `¡${layer.nombre}!`);
          if (badge) world.fly(badge.key, i, r, u.medals.el(badge.key), () => { u.medals.render(p.items); u.medals.pop(badge.key); });
        },
        onDone: doneOne,
      });
    });
  }

  function laneToast(i, txt) {
    const u = ui.lados[i];
    u.toast.textContent = txt;
    u.toast.classList.remove('oculto');
    u.toast.style.animation = 'none'; void u.toast.offsetWidth; u.toast.style.animation = '';
    clearTimeout(u.toastTimer);
    u.toastTimer = setTimeout(() => u.toast.classList.add('oculto'), 2000);
  }

  function revealBoth() {
    V.players.forEach((p, i) => CARD.reveal(ui.lados[i].carta, p.last, false));
    const best = Math.max(...V.players.map((p) => p.last.blocks));
    const tier = SCORING.tierFor(best);
    if (best) AUDIO.SFX.tier(SCORING.TIERS.length - 2 - SCORING.TIERS.indexOf(tier));
    V.phase = 'resultado';
    const [a, b] = V.players;
    ui.estado.textContent = a.depth === b.depth ? 'Van empatados' : `Va ganando ${room.seats[a.depth > b.depth ? 0 : 1].name}`;
    ui.sig.textContent = V.idx + 1 < N_PREGUNTAS ? 'Siguiente pregunta ▸' : 'Ver quién ganó ▸';
    ui.sig.classList.remove('oculto');
    V.players.forEach((p) => { p.final = null; });
    renderSeats();
    room.broadcast();
    save();
  }

  function next() {
    if (V.phase !== 'resultado') return;
    V.idx++;
    if (V.idx < N_PREGUNTAS) return ask();
    finish();
  }

  function finish() {
    V.phase = 'final';
    ui.sig.classList.add('oculto');
    const [a, b] = V.players;
    const winner = a.depth === b.depth ? -1 : (a.depth > b.depth ? 0 : 1);
    const t = $('final-titulo');
    t.innerHTML = '';
    if (winner < 0) t.append('¡EMPATE!');
    else { const sp = el('span', '', room.seats[winner].name); t.append('¡Ganó ', sp, '!'); }
    $('final-total').textContent = V.players.map((p, i) => `${room.seats[i].name}: ${p.depth} bloques · ${MEDALS.count(p.items)}/8`).join('\n');
    const cols = $('final-versus');
    cols.innerHTML = '';
    V.players.forEach((p, i) => {
      const col = el('div', `vs-col ${winner === i ? 'gano' : ''}`);
      col.append(el('h3', '', `${room.seats[i].name} · ${p.depth}`));
      const ol = el('ol', 'final-lista');
      CARD.summary(ol, p.answers, true);
      col.append(ol);
      cols.append(col);
    });
    show('final-lista', false); show('final-versus'); show('versus', false);
    $('otra').textContent = 'Revancha';
    $('semilla-final').textContent = V.seed;
    show('final');
    AUDIO.SFX.end();
    room.broadcast();
    save();
  }

  // Foto de la partida para la PC de un jugador (sin respuestas ajenas antes de revelarlas).
  function stateFor(i) {
    const revealed = V.phase === 'resultado' || V.phase === 'final';
    const pr = V.prompts[V.idx];
    return {
      phase: V.phase,
      idx: V.idx,
      total: N_PREGUNTAS,
      prompt: V.phase === 'pregunta' || V.phase === 'cavando' || V.phase === 'resultado' ? pr && pr.texto : null,
      timeLeft: V.phase === 'pregunta' && V.deadline ? Math.max(0, Math.round(V.deadline - performance.now())) : null,
      tiempo: TIEMPO,
      mine: V.players[i] && V.players[i].locked ? NAMES.label(V.players[i].locked) : null,
      winner: V.phase === 'final' ? (V.players[0].depth === V.players[1].depth ? -1 : (V.players[0].depth > V.players[1].depth ? 0 : 1)) : null,
      players: room.seats.map((s, j) => {
        const p = V.players[j] || newPlayer();
        const last = revealed && p.last ? { nombre: p.last.p ? NAMES.label(p.last.p) : 'Sin respuesta', d: p.last.p ? p.last.p.d : 0,
          blocks: p.last.blocks, tier: p.last.tier.nombre, color: p.last.tier.color, share: p.last.share } : null;
        return { name: s.name || `JUGADOR ${j + 1}`, connected: room.connected(j), answered: !!p.locked, depth: p.depth,
          medals: MEDALS.count(p.items), last };
      }),
    };
  }

  $('lobby-empezar').onclick = start;

  // Cierra la sala (borra el código guardado) y vuelve al inicio.
  function closeRoom() {
    if (room) room.close();
    room = null;
    V.phase = 'off';
    $('stage').classList.remove('modo-versus');
    show('lobby', false); show('versus', false); show('final', false); show('inicio');
    world.setLanes(STAGE.lanes('solo'), STAGE.BS);
  }
  $('lobby-cerrar').onclick = closeRoom;

  window.VERSUS = {
    openLobby,
    // Al cargar la página: si había una sala abierta en este navegador, volver a ella con el mismo código.
    resume(w) { if (ROOM.saved()) openLobby(w); },
    get active() { return V.phase !== 'off'; },
    rematch() {
      if (V.phase !== 'final') return;
      if (room.save) room.save(null); // la revancha arranca de cero
      show('final', false); show('lobby'); V.phase = 'lobby'; renderLobby();
    },
    key(e) {
      if (e.key !== 'Enter') return false;
      if (V.phase === 'lobby') start();
      else if (V.phase === 'pregunta') closeQuestion(); // cerrar la pregunta antes del tiempo
      else if (V.phase === 'resultado') next();
      else return false;
      return true;
    },
  };
})();
