// Versus en línea con UNA pantalla compartida.
//   Anfitrión (la pantalla que se graba): crea la sala, juega su lado (izquierda) en esta misma pantalla y decide
//     todo (valida respuestas, calcula bloques, guarda la partida y el acta).
//   Invitado (?sala=CÓDIGO): ve exactamente la misma pantalla, armada desde la foto que manda el anfitrión, y
//     juega su lado (derecha) desde acá.
// Los dos ven en vivo lo que escribe y elige el otro; no se puede elegir el Pokémon que ya eligió el otro.
// La partida arranca con «3, 2, 1, ¡A cavar!» (marca de sincronización del acta). Nombres siempre con textContent.
(() => {
  const { N_PREGUNTAS } = MATCH;
  const D = window.POKEDATA;
  const $ = (id) => document.getElementById(id);
  const show = (id, on = true) => $(id).classList.toggle('oculto', !on);
  const TIEMPO = STAGE.params.has('tiempo') ? Number(STAGE.params.get('tiempo')) : 20; // ?tiempo=0 → sin reloj
  const CUENTA_MS = 3600;
  const NAME_KEY = 'cavar-jugador-nombre';
  const TOKEN_KEY = 'cavar-jugador-token';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  let world = null, room = null, client = null;
  let ROLE = 'off'; // 'host' | 'remote'
  let REPLAY = false; // repetición desde el acta: los pasos los da el acta, no los relojes
  let mySeat = 0;
  const V = { phase: 'off', nivel: 'facil', seed: 0, prompts: [], idx: 0, valued: null, deadline: 0, cuentaHasta: 0, players: [] };
  const names = ['', '', ''];
  const online = [false, false, false];
  const newPlayer = () => ({ depth: 0, items: {}, answers: [], locked: null, typing: '', last: null, final: null });
  const isHost = () => ROLE === 'host';
  const seatName = (i) => names[i] || `JUGADOR ${i + 1}`;
  const readName = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch (_) { return ''; } };
  const writeName = (n) => { try { localStorage.setItem(NAME_KEY, n); } catch (_) { /* sin almacenamiento */ } };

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
    // Entrada de respuesta de quien mira esta pantalla (su propio lado).
    ui.entrada = el('div', 'vs-entrada');
    const fila = el('div', 'vs-fila');
    ui.input = el('input', 'vs-input');
    Object.assign(ui.input, { autocomplete: 'off', spellcheck: false, placeholder: 'Escribí un Pokémon…', maxLength: 40 });
    ui.picar = el('button', 'vs-picar', 'Picar');
    fila.append(ui.input, ui.picar);
    ui.sug = el('ul', 'vs-sug');
    ui.aviso = el('div', 'vs-aviso');
    ui.entrada.append(fila, ui.sug, ui.aviso);
    ui.panel.append(ui.n, ui.q, ui.reloj, ui.estado, ui.entrada);
    ui.sig = el('button', 'vs-siguiente oculto', 'Siguiente pregunta ▸');
    ui.sig.onclick = next;
    ui.cuenta = el('div', 'vs-cuenta oculto');
    ui.root.append(ui.panel, ui.sig, ui.cuenta);
    buildLanes(2);
    // Entrada: escribir, sugerencias, elegir.
    let tTimer = 0;
    ui.input.addEventListener('input', () => {
      if (isHost()) ACTA.log('entrada', { seat: mySeat, text: ui.input.value });
      ui.aviso.textContent = '';
      CARD.suggestions(ui.sug, ui.input.value, submitLocal, ui.input);
      clearTimeout(tTimer);
      tTimer = setTimeout(() => typingLocal(ui.input.value), 120);
    });
    ui.input.addEventListener('keydown', (e) => {
      if (CARD.suggestKeys(e, ui.sug, ui.input)) {
        if (isHost()) ACTA.log('flecha', { seat: mySeat, key: e.key, text: ui.input.value });
        return;
      }
      if (e.key === 'Enter') { e.preventDefault(); submitLocal(); }
    });
    ui.picar.onclick = submitLocal;
  }

  // Un carril por jugador (2 o 3): nombre, carta, aviso y medallas.
  function buildLanes(n) {
    if (ui.lados.length === n) return;
    ui.lados.forEach((u) => u.lado.remove());
    ui.lados = [];
    $('stage').classList.toggle('tres', n === 3);
    STAGE.lanes('versus', n).forEach((L, i) => {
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
  const esperando = () => (V.players.length > 2 ? 'Esperando a los demás…' : 'Esperando al otro…');
  const others = (seat) => V.players.map((p, j) => [p, j]).filter(([, j]) => j !== seat);
  // Índices de quienes van primeros (más hondo); más de uno = empate.
  const leaders = () => { const m = Math.max(...V.players.map((p) => p.depth)); return V.players.map((p, i) => (p.depth === m ? i : -1)).filter((i) => i >= 0); };

  function setNote(ok, msg) {
    if (isHost() && (msg || '') !== ui.aviso.textContent) ACTA.log('aviso', { ok: !!ok, msg: msg || '' });
    ui.aviso.textContent = msg || '';
    ui.aviso.className = `vs-aviso ${ok ? 'ok' : 'mal'}`;
    if (!ok && msg) AUDIO.SFX.wrong();
  }
  function typingLocal(text) {
    if (V.phase !== 'pregunta') return;
    if (isHost()) onTyping(mySeat, NET.cleanText(text));
    else if (client) client.send({ t: 'typing', text });
  }
  function submitLocal() {
    const text = ui.input.value.trim();
    if (!text || V.phase !== 'pregunta' || ui.input.disabled) return;
    ui.sug.innerHTML = '';
    if (isHost()) { const r = onAnswer(mySeat, NET.cleanText(text)); setNote(r.ok, r.msg); }
    else if (client) client.send({ t: 'answer', text });
  }

  // ---------- vista (común a todas las pantallas) ----------
  function renderSeats() {
    if (!ui.root) return;
    ui.lados.forEach((u, i) => {
      const p = V.players[i] || newPlayer();
      u.nombre.textContent = seatName(i) + (i === mySeat ? ' (vos)' : '');
      u.prof.textContent = p.depth;
      let txt = '', cls = '';
      if (!online[i]) { txt = 'desconectado'; cls = 'off'; }
      else if (V.phase === 'pregunta') {
        if (p.locked) { txt = `✓ ${NAMES.label(p.locked)}`; cls = 'ok'; }
        else if (p.typing) { txt = `✍ ${p.typing}`; cls = 'escribe'; }
        else txt = 'pensando…';
      }
      u.listo.textContent = txt;
      u.listo.className = `vs-listo ${cls}`;
    });
    if (V.phase === 'pregunta') {
      const n = V.players.filter((p) => p.locked).length;
      const faltan = V.players.length - n;
      ui.estado.textContent = !faltan ? '¡Todos eligieron!' : (n === 0 ? 'Elijan: no vale repetir lo de otro' : (faltan === 1 ? 'Falta uno…' : `Faltan ${faltan}…`));
    }
    const me = V.players[mySeat];
    const puede = V.phase === 'pregunta' && me && !me.locked;
    ui.entrada.classList.toggle('oculto', V.phase !== 'pregunta');
    ui.input.disabled = !puede;
    ui.picar.disabled = !puede;
    if (me && me.locked && V.phase === 'pregunta') setNote(true, `Elegiste ${NAMES.label(me.locked)}. ${esperando()}`);
  }

  function questionView() {
    const pr = V.prompts[V.idx];
    ui.n.textContent = `Pregunta ${V.idx + 1} de ${N_PREGUNTAS}`;
    ui.q.textContent = pr.texto;
    ui.reloj.classList.toggle('oculto', !(TIEMPO > 0));
    ui.sig.classList.add('oculto');
    ui.cuenta.classList.add('oculto');
    ui.lados.forEach((u) => u.carta.classList.add('oculto'));
    ui.input.value = ''; ui.sug.innerHTML = ''; setNote(true, '');
    renderSeats();
    setTimeout(() => { if (!ui.input.disabled) ui.input.focus(); }, 50);
  }

  function setupMatch(seed, idx, players, nivel) {
    V.seed = seed;
    V.nivel = MATCH.nivelValido(nivel);
    TERRAIN.setSeed(seed);
    V.prompts = MATCH.pickPrompts(seed, V.nivel);
    V.idx = idx;
    V.valued = SCORING.valuePrompt(V.prompts[idx], D, seed);
    V.players = players;
    buildLanes(players.length);
    world.setLanes(STAGE.lanes('versus', players.length), STAGE.bsVersus(players.length));
    V.players.forEach((p, i) => { const L = world.lane(i); L.depth = p.depth; L.camY = p.depth; ui.lados[i].medals.render(p.items); });
    show('lobby', false); show('final', false); show('unirse', false); show('versus');
  }

  function cuentaView(msLeft) {
    V.phase = 'cuenta';
    ui.n.textContent = 'Pregunta 1 de ' + N_PREGUNTAS;
    ui.q.textContent = '¡Prepárense!';
    ui.estado.textContent = '';
    ui.reloj.classList.add('oculto');
    ui.entrada.classList.add('oculto');
    ui.cuenta.classList.remove('oculto');
    renderSeats(); // nombres visibles desde la cuenta
    const fin = performance.now() + msLeft;
    let last = null;
    const paso = () => {
      if (V.phase !== 'cuenta') return ui.cuenta.classList.add('oculto');
      const left = fin - performance.now();
      const n = left > 2400 ? 3 : left > 1200 ? 2 : left > 0 ? 1 : 0;
      if (n !== last) {
        last = n;
        ui.cuenta.textContent = n ? String(n) : '¡A CAVAR!';
        ui.cuenta.style.animation = 'none'; void ui.cuenta.offsetWidth; ui.cuenta.style.animation = '';
        AUDIO.SFX.cuenta(n);
      }
      if (n > 0) requestAnimationFrame(paso);
    };
    paso();
  }

  // ---------- anfitrión: sala de espera ----------
  function openLobby(w) {
    world = w;
    ROLE = 'host';
    mySeat = 0;
    buildUi();
    V.phase = 'lobby';
    V.players = [];
    show('inicio', false); show('final', false); show('hud', false); show('lobby');
    $('stage').classList.add('modo-versus');
    $('lobby-nombre').value = readName();
    if (!room) {
      room = ROOM.open({
        onChange,
        onAnswer: (r, text) => onAnswer(r + 1, text),
        onTyping: (r, text) => onTyping(r + 1, text),
        stateFor: (r) => ({ you: r + 1, snap: snap() }),
        onRestore: hostRestore,
      }, { lados: 2 });
    }
    renderLobby();
  }
  function syncNames() {
    if (!isHost() || !room) return;
    names[0] = NET.cleanName($('lobby-nombre').value) || readName().toUpperCase() || 'JUGADOR 1';
    online[0] = true;
    room.seats.forEach((s, r) => { names[r + 1] = s.token ? s.name : ''; online[r + 1] = room.connected(r); });
  }
  function onChange() {
    const antes = online[1];
    syncNames();
    if (antes !== online[1] && V.phase !== 'lobby') ACTA.log('conexion', { seat: 1, on: online[1] });
    if (V.phase === 'lobby') renderLobby(); else { renderSeats(); broadcast(); }
  }
  const ready = () => room && room.seats.some((s, r) => s.token && room.connected(r));
  // Juegan los rivales conectados al empezar: el primero siempre; el segundo, si está (partida de 3).
  const jugadores = () => (room.seats[1] && room.seats[1].token && room.connected(1) && room.seats[0].token && room.connected(0) ? 3 : 2);

  function renderLobby() {
    if (!room) return;
    syncNames();
    $('lobby-codigo').textContent = room.code || '·····';
    $('lobby-link').textContent = room.code ? NET.playerUrl(room.code) : '';
    $('lobby-estado').textContent = room.status.text;
    $('lobby-aviso').classList.toggle('oculto', !/^(file:|http:\/\/(localhost|127\.0\.0\.1))/.test(location.href));
    const ul = $('lobby-lados');
    ul.innerHTML = '';
    room.seats.forEach((s, r) => {
      const li = el('li', room.connected(r) ? 'on' : (s.token ? 'off' : 'libre'));
      li.append(el('b', '', r === 0 ? 'RIVAL 1' : 'RIVAL 2'), el('span', '', s.token ? s.name : (r === 0 ? 'esperando jugador…' : 'opcional (partida de 3)')));
      if (s.token) {
        li.append(el('i', '', room.connected(r) ? '● conectado' : '○ desconectado'));
        const lib = el('button', 'liberar', 'Liberar');
        lib.title = 'Liberar el lado para que entre otra persona';
        lib.onclick = () => room.release(r);
        li.append(lib);
      }
      ul.append(li);
    });
    $('lobby-empezar').disabled = !ready();
    broadcast();
  }

  let bTimer = 0;
  const broadcast = () => { if (isHost() && room) room.broadcast(); };
  const broadcastSoon = () => { clearTimeout(bTimer); bTimer = setTimeout(broadcast, 120); };
  const save = () => { if (isHost() && room && room.save && V.phase !== 'lobby') room.save(VSAVE.pack(V)); };

  // Foto para el invitado: la partida completa + lo que escribe cada uno + reloj.
  function snap() {
    return {
      ...(V.phase === 'lobby' || V.phase === 'off' ? { v: 1, phase: 'lobby' } : VSAVE.pack(V)),
      names: names.slice(), on: online.slice(),
      typing: V.players.map((p) => (p ? p.typing : '')),
      timeLeft: V.phase === 'pregunta' && V.deadline ? Math.max(0, Math.round(V.deadline - performance.now())) : null,
      cuenta: V.phase === 'cuenta' ? Math.max(0, Math.round(V.cuentaHasta - performance.now())) : 0,
    };
  }

  // ---------- anfitrión: partida ----------
  function start() {
    if (!isHost() || !ready()) return;
    syncNames();
    writeName(names[0]);
    const seed = MATCH.newSeed();
    setupMatch(seed, 0, Array.from({ length: jugadores() }, newPlayer), MATCH.nivel);
    AUDIO.unlock();
    ACTA.start({
      seed, nivel: V.nivel, orient: STAGE.orient, nombres: names.slice(), tiempo: TIEMPO, cuentaMs: CUENTA_MS, red: RED.modo,
      pantalla: { ancho: STAGE.W, alto: STAGE.H, camara: STAGE.CAM }, url: location.search,
      preguntas: V.prompts.map((p) => p.id),
      // Copia del contenido, para que la repetición salga igual aunque el juego cambie después.
      detallePreguntas: V.prompts.map((p) => {
        const v = SCORING.valuePrompt(p, D, seed);
        return { id: p.id, texto: p.texto, validas: v.valid.length, unaEnUnMillon: v.rarest ? v.rarest.d : 0,
          valores: Object.fromEntries([...v.values].map(([d, x]) => [d, x.blocks])) };
      }),
    });
    cuenta(CUENTA_MS);
  }
  function cuenta(ms) {
    V.cuentaHasta = performance.now() + ms;
    ACTA.log('cuenta', { ms });
    cuentaView(ms);
    broadcast(); save();
    setTimeout(() => { if (!REPLAY && V.phase === 'cuenta') { ACTA.log('ya'); ask(); } }, ms);
  }

  function ask() {
    V.valued = SCORING.valuePrompt(V.prompts[V.idx], D, V.seed);
    V.phase = 'pregunta';
    V.players.forEach((p) => { p.locked = null; p.typing = ''; p.last = null; p.final = null; });
    V.deadline = TIEMPO > 0 ? performance.now() + TIEMPO * 1000 : 0;
    questionView();
    ACTA.log('pregunta', { idx: V.idx, id: V.prompts[V.idx].id });
    broadcast(); save();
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
    if (left <= 0 && isHost() && !REPLAY) closeQuestion('tiempo');
  }, 50);

  // Respuesta de un jugador (anfitrión): se valida acá. No vale el Pokémon que ya eligió el otro.
  function onAnswer(seat, text) {
    if (V.phase !== 'pregunta') return { ok: false, msg: 'Ahora no se puede responder.' };
    const p = V.players[seat];
    if (!p) return { ok: false, msg: 'Esta partida empezó sin vos: mirá y entrás en la próxima.' };
    ACTA.log('envia', { seat, text });
    if (p.locked) return { ok: false, msg: 'Ya elegiste en esta pregunta.' };
    // Intento rechazado: queda en el acta (motivo: desconocido | no-vale | repetido) para mostrarlo en la repetición.
    const rechazo = (motivo, msg, poke) => {
      ACTA.log('rechazo', { seat, text, motivo, ...(poke ? { d: poke.d } : {}) });
      return { ok: false, msg };
    };
    const poke = NAMES.resolve(text);
    if (!poke) return rechazo('desconocido', 'No conozco ese Pokémon');
    if (!V.valued.values.has(poke.d)) return rechazo('no-vale', `${NAMES.label(poke)} no vale acá`, poke);
    const dueño = others(seat).find(([o]) => o.locked && o.locked.d === poke.d);
    if (dueño) return rechazo('repetido', `${NAMES.label(poke)} ya lo eligió ${seatName(dueño[1])}`, poke);
    p.locked = poke;
    p.typing = '';
    ACTA.log('elige', { seat, d: poke.d, nombre: NAMES.label(poke), bloques: V.valued.values.get(poke.d).blocks });
    AUDIO.SFX.item();
    renderSeats();
    broadcast(); save();
    if (!REPLAY && V.players.every((x) => x.locked)) setTimeout(() => closeQuestion('todos'), 700);
    return { ok: true, msg: `Elegiste ${NAMES.label(poke)}. ${esperando()}` };
  }
  function onTyping(seat, text) {
    if (V.phase !== 'pregunta' || V.players[seat].locked) return;
    if (V.players[seat].typing === text) return;
    V.players[seat].typing = text;
    ACTA.log('escribe', { seat, text });
    renderSeats();
    broadcastSoon();
  }

  // Cierra la pregunta (anfitrión): quien no eligió juega lo que tenía escrito, si vale y no es el del otro.
  // motivo: 'todos' (eligieron todos) · 'tiempo' (se terminó el reloj) · 'enter' (lo cerró el anfitrión).
  function closeQuestion(motivo = 'enter') {
    if (!isHost() || V.phase !== 'pregunta') return;
    const escrito = V.players.map((p) => p.typing);
    const porTiempo = V.players.map(() => false);
    V.players.forEach((p, i) => {
      if (p.locked) return;
      const poke = NAMES.resolve(p.typing, true);
      const tomado = others(i).some(([o]) => o.locked && o.locked.d === poke?.d);
      if (poke && V.valued.values.has(poke.d) && !tomado) { p.locked = poke; porTiempo[i] = true; }
    });
    digAndShow();
    ACTA.log('cierra', {
      motivo,
      elegidos: V.players.map((p) => (p.locked ? p.locked.d : 0)),
      bloques: V.players.map((p) => p.last.blocks),
      detalle: V.players.map((p, i) => ({
        d: p.locked ? p.locked.d : 0,
        nombre: p.locked ? NAMES.label(p.locked) : null,
        escrito: escrito[i],
        porTiempo: porTiempo[i],
        bloques: p.last.blocks,
        rareza: p.last.tier.nombre,
        share: Math.round((p.last.share || 0) * 1e6) / 1e6,
        profundidadAntes: p.depth,
        profundidadDespues: p.final,
      })),
      unaEnUnMillon: V.valued.rarest ? V.valued.rarest.d : 0,
    });
    broadcast(); save();
  }

  // Cava todos los pozos a la vez con lo elegido (igual en todas las pantallas: los bloques salen de la semilla).
  function digAndShow() {
    V.phase = 'cavando';
    ui.reloj.classList.add('oculto');
    ui.entrada.classList.add('oculto');
    ui.estado.textContent = '¡A cavar!';
    V.players.forEach((p) => {
      const val = p.locked ? V.valued.values.get(p.locked.d) : null;
      const blocks = val ? val.blocks : 0;
      p.last = { p: p.locked, blocks, tier: SCORING.tierFor(blocks), share: val ? val.share : 0, raw: p.typing };
      p.answers.push({ prompt: V.prompts[V.idx], p: p.locked, blocks, tier: p.last.tier, share: p.last.share, rarest: V.valued.rarest });
      p.final = p.depth + blocks;
      p.typing = '';
    });
    renderSeats();
    let pending = V.players.length;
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

  function resultView() {
    const lid = leaders();
    ui.estado.textContent = lid.length > 1 ? 'Van empatados' : `Va ganando ${seatName(lid[0])}`;
    ui.sig.textContent = V.idx + 1 < N_PREGUNTAS ? 'Siguiente pregunta ▸' : 'Ver quién ganó ▸';
    ui.sig.classList.toggle('oculto', !isHost()); // avanza el anfitrión
    if (!isHost()) ui.estado.textContent += ` · esperando a ${seatName(0)}`;
    renderSeats();
  }
  function revealBoth() {
    V.players.forEach((p, i) => CARD.reveal(ui.lados[i].carta, p.last, false));
    const best = Math.max(...V.players.map((p) => p.last.blocks));
    if (best) AUDIO.SFX.tier(SCORING.TIERS.length - 2 - SCORING.TIERS.indexOf(SCORING.tierFor(best)));
    V.phase = 'resultado';
    V.players.forEach((p) => { p.final = null; });
    resultView();
    if (isHost()) { ACTA.log('revela', { profundidad: V.players.map((p) => p.depth), medallas: V.players.map((p) => MEDALS.count(p.items)) }); broadcast(); save(); }
  }

  function next() {
    if (!isHost() || V.phase !== 'resultado') return;
    ACTA.log('siguiente');
    V.idx++;
    if (V.idx < N_PREGUNTAS) return ask();
    finish();
  }

  function finish() {
    V.phase = 'final';
    ui.sig.classList.add('oculto');
    const lid = leaders();
    const winner = lid.length > 1 ? -1 : lid[0];
    const t = $('final-titulo');
    t.innerHTML = '';
    if (winner < 0) t.append('¡EMPATE!');
    else { const sp = el('span', '', seatName(winner)); t.append('¡Ganó ', sp, '!'); }
    $('final-total').textContent = V.players.map((p, i) => `${seatName(i)}: ${p.depth} bloques · ${MEDALS.count(p.items)}/8`).join('\n');
    const cols = $('final-versus');
    cols.innerHTML = '';
    V.players.forEach((p, i) => {
      const col = el('div', `vs-col ${winner === i ? 'gano' : ''}`);
      col.append(el('h3', '', `${seatName(i)} · ${p.depth}`));
      const ol = el('ol', 'final-lista');
      CARD.summary(ol, p.answers, true);
      col.append(ol);
      cols.append(col);
    });
    show('final-lista', false); show('final-versus'); show('versus', false);
    $('otra').textContent = 'Revancha';
    show('otra', isHost());
    show('acta-btn', isHost() && ACTA.activa);
    $('semilla-final').textContent = V.seed;
    show('final');
    AUDIO.SFX.end();
    if (isHost()) { ACTA.log('final', { profundidad: V.players.map((p) => p.depth), ganador: winner }); broadcast(); save(); }
  }

  // Anfitrión que recarga: el servicio devuelve la partida guardada y se retoma en el mismo punto.
  function hostRestore(g) {
    const r = VSAVE.unpack(g);
    if (!r || !world) return;
    syncNames();
    setupMatch(r.seed, r.idx, r.players, r.nivel);
    ACTA.resume(r.seed);
    ACTA.log('retoma', { phase: r.phase, idx: r.idx, profundidad: r.players.map((p) => p.depth) });
    if (r.phase === 'cuenta') return cuenta(CUENTA_MS);
    if (r.phase === 'final') return finish();
    if (r.phase === 'pregunta') {
      const locked = V.players.map((p) => p.locked);
      ask(); // la pregunta vuelve a arrancar con el reloj entero; lo ya elegido se conserva
      V.players.forEach((p, i) => { p.locked = locked[i]; });
      renderSeats(); broadcast(); save();
      return;
    }
    showResultsFromState();
    broadcast();
  }
  function showResultsFromState() {
    const pr = V.prompts[V.idx];
    V.valued = SCORING.valuePrompt(pr, D, V.seed);
    ui.n.textContent = `Pregunta ${V.idx + 1} de ${N_PREGUNTAS}`;
    ui.q.textContent = pr.texto;
    ui.reloj.classList.add('oculto');
    ui.cuenta.classList.add('oculto');
    V.players.forEach((p, i) => {
      const u = ui.lados[i];
      if (!p.last) { u.carta.classList.add('oculto'); return; }
      CARD.fill(u.carta, p.last.p, p.last.raw);
      u.carta.classList.remove('oculto');
      CARD.reveal(u.carta, p.last, false);
    });
    V.phase = 'resultado';
    resultView();
  }

  // ---------- invitado: entrar y espejar ----------
  function join(w, code) {
    world = w;
    ROLE = 'remote';
    mySeat = 1;
    buildUi();
    $('stage').classList.add('modo-versus');
    show('inicio', false); show('hud', false); show('unirse');
    $('unirse-codigo').textContent = code;
    $('unirse-nombre').value = readName();
    const entrar = () => {
      const name = NET.cleanName($('unirse-nombre').value);
      if (!name) { $('unirse-aviso').textContent = 'Poné tu nombre.'; return; }
      writeName(name);
      AUDIO.unlock();
      let token = null;
      try { token = sessionStorage.getItem(TOKEN_KEY); } catch (_) { /* */ }
      if (!NET.isToken(token)) { token = NET.newToken(); try { sessionStorage.setItem(TOKEN_KEY, token); } catch (_) { /* */ } }
      show('unirse', false);
      waitingView(`Conectando con la sala ${code}…`);
      client = NETCLIENT.connect(code, {
        onOpen: () => client.send({ t: 'join', token, name }),
        onStatus: (kind, text) => {
          const r = $('red-estado');
          r.textContent = kind === 'online' ? '' : text;
          r.className = kind === 'online' ? 'oculto' : `red-${kind}`;
        },
        onMessage: (m) => {
          if (m.t === 'state' && m.snap) { mySeat = [1, 2].includes(Number(m.you)) ? Number(m.you) : 1; applySnap(m.snap); }
          else if (m.t === 'note') setNote(!!m.ok, String(m.msg || ''));
          else if (m.t === 'error') { const r = $('red-estado'); r.textContent = String(m.msg || 'Error'); r.className = 'red-error'; }
        },
      });
    };
    $('unirse-btn').onclick = entrar;
    $('unirse-nombre').onkeydown = (e) => { if (e.key === 'Enter') entrar(); };
  }
  function waitingView(text) {
    V.phase = 'lobby';
    show('final', false); show('versus');
    ui.n.textContent = 'VERSUS';
    ui.q.textContent = text;
    ui.estado.textContent = '';
    ui.reloj.classList.add('oculto');
    ui.entrada.classList.add('oculto');
    ui.sig.classList.add('oculto');
    ui.lados.forEach((u) => u.carta.classList.add('oculto'));
    renderSeats();
  }

  // Aplica la foto del anfitrión: avanza la vista igual que en su pantalla (o la rearma si quedó desfasada).
  function applySnap(s) {
    if (!s || typeof s !== 'object') return;
    (Array.isArray(s.names) ? s.names : []).slice(0, 3).forEach((n, i) => { names[i] = NET.cleanName(n); });
    (Array.isArray(s.on) ? s.on : []).slice(0, 3).forEach((o, i) => { online[i] = !!o; });
    const typing = Array.isArray(s.typing) ? s.typing.slice(0, 3).map((t) => NET.cleanText(t)) : [];
    if (s.phase === 'lobby' || !s.seed) return waitingView(`Esperando que ${seatName(0)} empiece la partida…`);
    if (s.phase === 'final' && V.phase === 'final' && V.seed === s.seed) return;
    const r = VSAVE.unpack(s);
    if (!r) return;
    const same = V.seed === r.seed && V.players.length === r.players.length;
    if (V.phase === 'cavando' && same && r.idx === V.idx) return; // animando: la foto ya la vamos a alcanzar
    if (r.phase === 'cuenta') {
      if (!(same && V.phase === 'cuenta')) { setupMatch(r.seed, 0, r.players, r.nivel); cuentaView(Number(s.cuenta) || 0); }
      return;
    }
    if (same && V.phase === 'cuenta' && r.phase === 'pregunta' && r.idx === 0) { V.idx = 0; startQuestionRemote(s, r, typing); return; }
    if (same && V.phase === 'resultado' && r.phase === 'pregunta' && r.idx === V.idx + 1) { V.idx = r.idx; startQuestionRemote(s, r, typing); return; }
    if (same && V.phase === 'pregunta' && r.phase === 'pregunta' && r.idx === V.idx) { updateQuestionRemote(s, r, typing); return; }
    if (same && V.phase === 'pregunta' && r.phase === 'resultado' && r.idx === V.idx) {
      V.players.forEach((p, i) => { p.locked = r.players[i].last ? r.players[i].last.p : null; p.typing = ''; });
      digAndShow();
      return;
    }
    if (same && V.phase === 'resultado' && r.phase === 'final') return finish();
    if (same && V.phase === r.phase && r.idx === V.idx) { renderSeats(); return; }
    // Desfasado (entró tarde, recargó, se perdió un paso): rearmar todo desde la foto.
    setupMatch(r.seed, r.idx, r.players, r.nivel);
    if (r.phase === 'final') return finish();
    if (r.phase === 'pregunta') return startQuestionRemote(s, r, typing);
    showResultsFromState();
  }
  function startQuestionRemote(s, r, typing) {
    V.valued = SCORING.valuePrompt(V.prompts[V.idx], D, V.seed);
    V.phase = 'pregunta';
    V.players.forEach((p, i) => { p.locked = r.players[i].locked; p.typing = typing[i] || ''; p.last = null; p.final = null; });
    V.deadline = s.timeLeft != null ? performance.now() + Number(s.timeLeft) : 0;
    questionView();
  }
  function updateQuestionRemote(s, r, typing) {
    V.players.forEach((p, i) => { p.locked = r.players[i].locked; p.typing = typing[i] || ''; });
    if (s.timeLeft != null) V.deadline = performance.now() + Number(s.timeLeft);
    renderSeats();
  }

  // ---------- botones ----------
  $('lobby-empezar').onclick = start;
  $('lobby-nombre').addEventListener('input', () => { if (isHost()) { syncNames(); broadcastSoon(); } });
  $('acta-btn').onclick = () => ACTA.download();
  function closeRoom() {
    if (room) room.close();
    room = null;
    ROLE = 'off';
    V.phase = 'off';
    $('stage').classList.remove('modo-versus');
    show('lobby', false); show('versus', false); show('final', false); show('inicio');
    world.setLanes(STAGE.lanes('solo'), STAGE.BS);
  }
  $('lobby-cerrar').onclick = closeRoom;

  // ---------- repetición (repeticion.html): reproduce un acta en esta pantalla, paso a paso ----------
  function replay(w, acta) {
    world = w;
    ROLE = 'host';
    REPLAY = true;
    mySeat = 0;
    buildUi();
    $('stage').classList.add('modo-versus');
    show('inicio', false); show('hud', false);
    const n = (acta.nombres || []).length;
    for (let i = 0; i < 3; i++) { names[i] = NET.cleanName((acta.nombres || [])[i] || ''); online[i] = i < n; }
    setupMatch(acta.seed, 0, Array.from({ length: n }, newPlayer), acta.nivel || 'dificil');
    const poke = (d) => (Number(d) > 0 ? NAMES.byDex(Number(d)) : null);
    const pendientes = []; // pasos que esperan a que termine de cavar (p. ej. 'siguiente')
    setInterval(() => { while (pendientes.length && pendientes[0]()) pendientes.shift(); }, 20);
    return function paso(e) {
      switch (e.e) {
        case 'cuenta': return cuentaView(Number(e.ms) || CUENTA_MS);
        case 'ya': return ask();
        case 'entrada':
          if (e.seat !== mySeat || V.phase !== 'pregunta') return;
          ui.input.value = String(e.text || '');
          ui.aviso.textContent = '';
          return CARD.suggestions(ui.sug, ui.input.value, () => {}, ui.input);
        case 'flecha':
          if (e.seat !== mySeat) return;
          return CARD.suggestKeys({ key: e.key, preventDefault() {} }, ui.sug, ui.input);
        case 'escribe': return onTyping(e.seat, NET.cleanText(e.text));
        case 'envia': {
          if (V.phase !== 'pregunta') return;
          ui.sug.innerHTML = e.seat === mySeat ? '' : ui.sug.innerHTML;
          const r = onAnswer(e.seat, NET.cleanText(e.text));
          if (e.seat === mySeat) setNote(r.ok, r.msg);
          return;
        }
        case 'cierra':
          if (V.phase !== 'pregunta') return;
          // Lo elegido sale del acta (incluye lo resuelto al terminarse el tiempo).
          V.players.forEach((p, i) => { p.locked = poke((e.elegidos || [])[i]); p.typing = ''; });
          return closeQuestion(e.motivo || 'tiempo');
        case 'siguiente':
          pendientes.push(() => { if (V.phase !== 'resultado') return false; next(); return true; });
          return;
        case 'conexion': online[e.seat] = !!e.on; return renderSeats();
        default:
      }
    };
  }

  window.VERSUS = {
    replay,
    openLobby,
    join,
    // Al cargar la página: si había una sala abierta en este navegador, volver a ella con el mismo código.
    resume(w) { if (ROOM.saved()) openLobby(w); },
    get active() { return V.phase !== 'off' || ROLE !== 'off'; },
    rematch() {
      if (!isHost() || V.phase !== 'final') return;
      if (room.save) room.save(null); // la revancha arranca de cero
      show('final', false); show('versus', false); show('lobby'); V.phase = 'lobby'; renderLobby();
    },
    key(e) {
      // Escape (anfitrión): terminar la partida en curso y volver a la sala de espera, con el mismo código.
      if (isHost() && e.key === 'Escape' && !['lobby', 'off'].includes(V.phase)) {
        if (!confirm('¿Terminar esta partida y volver a la sala de espera?')) return true;
        ACTA.log('abandono');
        V.phase = 'lobby';
        V.players = [];
        if (room && room.save) room.save(null);
        show('final', false); show('versus', false); show('lobby');
        renderLobby();
        return true;
      }
      if (!isHost() || e.key !== 'Enter') return false;
      if (V.phase === 'lobby') start();
      else if (V.phase === 'pregunta') closeQuestion('enter'); // cerrar la pregunta antes del tiempo
      else if (V.phase === 'resultado') next();
      else return false;
      return true;
    },
  };
})();
