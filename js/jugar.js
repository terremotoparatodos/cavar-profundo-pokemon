// PC del jugador en el versus: entra a la sala, responde y ve el resultado.
// La pantalla principal decide todo; acá sólo se mandan intenciones. Textos de la red siempre con textContent.
(() => {
  const $ = (id) => document.getElementById(id);
  const show = (id, on = true) => $(id).classList.toggle('oculto', !on);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const TOKEN_KEY = 'cavar-jugador-token';
  const NAME_KEY = 'cavar-jugador-nombre';

  // Token por pestaña (sessionStorage): sobrevive a recargar, y dos pestañas de la misma PC no se pisan el lado.
  let token = null;
  try { token = sessionStorage.getItem(TOKEN_KEY); } catch (_) { /* sin almacenamiento: token nuevo */ }
  if (!NET.isToken(token)) { token = NET.newToken(); try { sessionStorage.setItem(TOKEN_KEY, token); } catch (_) { /* idem */ } }

  const params = new URLSearchParams(location.search);
  $('codigo').value = NET.normalizeCode(params.get('sala')) || '';
  try { $('nombre').value = localStorage.getItem(NAME_KEY) || ''; } catch (_) { /* idem */ }

  let client = null, S = null, deadlineAt = 0, lastPromptKey = '';
  let everOnline = null; // null = todavía sin intentos fallidos

  function enter() {
    const code = NET.normalizeCode($('codigo').value);
    const name = NET.cleanName($('nombre').value);
    if (!code) { $('conexion').textContent = 'El código tiene 5 letras.'; return; }
    try { localStorage.setItem(NAME_KEY, name); } catch (_) { /* idem */ }
    params.set('sala', code); // conserva el resto (p. ej. &servidor=) para que una recarga use la misma red
    history.replaceState(null, '', `?${params}`);
    show('entrar', false); show('juego');
    $('espera').textContent = 'Conectando…';
    client = NETCLIENT.connect(code, {
      onOpen: () => client.send({ t: 'join', token, name }),
      onStatus: (kind, text) => {
        $('conexion').textContent = text;
        $('conexion').className = `estado ${kind}`;
        // Sin conexión: el marcador queda apagado (puede estar viejo) y se ofrece cambiar de código.
        $('juego').classList.toggle('sin-conexion', kind !== 'online');
        show('cambiar', kind !== 'online' && everOnline !== null);
        if (kind === 'error') {
          everOnline = everOnline || false;
          $('espera').textContent = /No hay sala/.test(text)
            ? `No encuentro la sala ${code}. Fijate que la pantalla principal tenga el versus abierto con ese código. Sigo intentando…`
            : 'Se perdió la conexión con la pantalla principal. Sigo intentando…';
          show('espera'); show('pregunta', false); show('resultado', false);
          show('cambiar');
        }
        if (kind === 'online') everOnline = true;
      },
      onMessage,
    });
  }

  function onMessage(msg) {
    if (msg.t === 'state') return render(msg);
    if (msg.t === 'note') {
      $('nota').textContent = String(msg.msg || '');
      $('nota').className = msg.ok ? 'ok' : 'mal';
      if (msg.ok) { $('respuesta').disabled = true; $('picar').disabled = true; $('sugerencias').innerHTML = ''; }
      return;
    }
    if (msg.t === 'error') { $('espera').textContent = String(msg.msg || 'Error'); show('espera'); }
  }

  function render(st) {
    S = st;
    const me = Number(st.you);
    const players = Array.isArray(st.players) ? st.players.slice(0, 2) : [];
    // Marcador: los dos nombres y su profundidad.
    const m = $('marcador');
    m.innerHTML = '';
    players.forEach((p, i) => {
      const d = el('div', `jug ${i === me ? 'yo' : ''} lado-${i}`);
      d.append(el('b', '', String(p.name || '')), el('span', 'prof', `${Number(p.depth) || 0} bloques`),
        el('span', 'med', `${Number(p.medals) || 0}/8 medallas`));
      const estado = !p.connected ? 'desconectado' : (st.phase === 'pregunta' ? (p.answered ? '✓ listo' : 'pensando…') : '');
      if (estado) d.append(el('i', p.connected ? '' : 'off', estado));
      m.append(d);
    });

    const phase = st.phase;
    show('pregunta', phase === 'pregunta');
    show('resultado', phase === 'resultado' || phase === 'final' || phase === 'cavando');
    show('espera', phase === 'lobby' || phase === 'off');
    if (phase === 'lobby') $('espera').textContent = players.length === 2 && players.every((p) => p.connected) && players[1 - me] && players[1 - me].name
      ? 'Listos los dos. Esperando que empiece la partida…' : 'Esperando al otro jugador…';

    if (phase === 'pregunta') {
      const key = `${st.idx}|${st.prompt}`;
      $('pregunta-n').textContent = `Pregunta ${Number(st.idx) + 1} de ${Number(st.total) || 7}`;
      $('pregunta-texto').textContent = String(st.prompt || '');
      if (key !== lastPromptKey) {
        lastPromptKey = key;
        $('respuesta').value = ''; $('respuesta').disabled = false; $('picar').disabled = false;
        $('nota').textContent = ''; $('sugerencias').innerHTML = '';
        setTimeout(() => $('respuesta').focus(), 50);
      }
      if (st.mine) { $('respuesta').disabled = true; $('picar').disabled = true; $('nota').textContent = `Elegiste ${st.mine}. Esperando al otro…`; $('nota').className = 'ok'; }
      deadlineAt = st.timeLeft != null ? performance.now() + Number(st.timeLeft) : 0;
      show('reloj', !!deadlineAt);
    }

    if (phase === 'cavando') { $('resultado').textContent = '¡Cavando! Mirá la pantalla…'; }
    if (phase === 'resultado' || phase === 'final') renderResult(st, me, players);
  }

  function renderResult(st, me, players) {
    const r = $('resultado');
    r.innerHTML = '';
    if (st.phase === 'final') {
      const w = Number(st.winner);
      r.append(el('h2', '', w < 0 ? '¡Empate!' : (w === me ? '¡Ganaste!' : `Ganó ${players[w] ? players[w].name : ''}`)));
    }
    players.forEach((p, i) => {
      if (!p.last) return;
      const c = el('div', `res ${i === me ? 'yo' : ''}`);
      c.style.setProperty('--c', String(p.last.color || '#555'));
      const img = el('img');
      if (Number(p.last.d) > 0) img.src = `portraits/${Number(p.last.d)}.png`;
      const t = el('div');
      t.append(el('div', 'quien', String(p.name || '')), el('div', 'nombre', String(p.last.nombre || '')),
        el('div', 'bloques', `+${Number(p.last.blocks) || 0} · ${String(p.last.tier || '')}`));
      c.append(img, t);
      r.append(c);
    });
    if (st.phase === 'resultado') r.append(el('p', 'ayuda', 'Esperando la próxima pregunta…'));
  }

  // Reloj local (la pantalla principal manda el tiempo que queda; al llegar a 0 cierra ella).
  setInterval(() => {
    if (!S || S.phase !== 'pregunta' || !deadlineAt) return;
    const left = Math.max(0, deadlineAt - performance.now());
    $('reloj-barra').style.transform = `scaleX(${Math.min(1, left / ((Number(S.tiempo) || 20) * 1000))})`;
    $('reloj-num').textContent = Math.ceil(left / 1000);
  }, 100);

  // ---------- respuesta ----------
  const input = $('respuesta');
  const sug = $('sugerencias');
  let typingTimer = 0;
  function submit() {
    const text = input.value.trim();
    if (!text || !client || input.disabled) return;
    client.send({ t: 'answer', text });
  }
  function suggest() {
    sug.innerHTML = '';
    NAMES.suggest(input.value).forEach((p) => {
      const li = el('li', '', NAMES.label(p));
      li.onmousedown = (e) => { e.preventDefault(); input.value = p.es; sug.innerHTML = ''; submit(); };
      sug.append(li);
    });
  }
  input.addEventListener('input', () => {
    $('nota').textContent = '';
    suggest();
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => client && client.send({ t: 'typing', text: input.value }), 250);
  });
  input.addEventListener('keydown', (e) => {
    const items = [...sug.children];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!items.length) return;
      const cur = items.findIndex((li) => li.classList.contains('activa'));
      items.forEach((li) => li.classList.remove('activa'));
      const n = e.key === 'ArrowDown' ? (cur + 1) % items.length : (cur - 1 + items.length) % items.length;
      items[n].classList.add('activa');
      input.value = NAMES.resolve(items[n].textContent.replace(/ \(.*\)$/, '')).es;
    } else if (e.key === 'Enter') { e.preventDefault(); submit(); }
  });
  $('picar').onclick = submit;
  $('entrar-btn').onclick = enter;
  // Cambiar de sala: vuelve al formulario (recarga sin el código para cortar la conexión vieja).
  $('cambiar').onclick = () => { location.href = 'jugar.html'; };
  $('nombre').addEventListener('keydown', (e) => { if (e.key === 'Enter') enter(); });
  if ($('codigo').value && $('nombre').value) enter();
})();
