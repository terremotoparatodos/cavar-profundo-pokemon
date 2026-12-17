// Sala en línea por PeerJS (respaldo: ?red=p2p). Pantalla principal (la que se graba). Basada en la de Letras Pokémon.
// Asigna los dos lados (0 = izquierda, 1 = derecha) a las PC de los jugadores, los recupera con su token
// si recargan, valida todo lo que llega y le pasa a versus.js sólo intenciones limpias.
// El código y los lados se guardan en este navegador: al recargar o al pasar de vertical a horizontal la sala
// se reabre con el mismo código y cada jugador recupera su lado solo. «Cerrar sala» lo borra.
(() => {
  const ID_RETRIES = 6; // tras recargar, el servidor tarda en liberar el id anterior
  const ROOM_KEY = 'cavar-sala-v1';

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(ROOM_KEY) || 'null');
      if (!raw || !NET.normalizeCode(raw.code)) return null;
      const seats = Array.isArray(raw.seats) ? raw.seats.slice(0, 2).map((x) => ({
        token: x && NET.isToken(x.token) ? x.token : null, name: x ? NET.cleanName(x.name) : '' })) : [];
      return { code: NET.normalizeCode(raw.code), seats };
    } catch (err) { console.warn('No se pudo leer la sala guardada:', err); return null; }
  }
  const saved = () => load();

  // hooks: { onChange(), onAnswer(seat, text) → {ok, msg}, onTyping(seat, text), stateFor(seat) → objeto }
  // opts.lados: cuántos lados remotos tiene la sala (en el versus compartido, 1: el otro se juega en esta pantalla).
  function open(hooks, opts = {}) {
    const LADOS = Math.max(1, Math.min(2, Number(opts.lados) || 2));
    const prev = load();
    let peer = null, code = prev ? prev.code : null, idRetries = 0, retryTimer = null, closed = false;
    let status = { kind: 'connecting', text: 'Conectando con el servidor…' };
    const conns = new Set();
    const seats = Array.from({ length: LADOS }, (_, i) => ({ conn: null, token: prev && prev.seats[i] ? prev.seats[i].token : null,
      name: prev && prev.seats[i] ? prev.seats[i].name : '' }));

    function save() {
      if (closed || !code) return;
      try { localStorage.setItem(ROOM_KEY, JSON.stringify({ code, seats: seats.map((x) => ({ token: x.token, name: x.name })) })); }
      catch (err) { console.warn('No se pudo guardar la sala:', err); }
    }

    const setStatus = (kind, text) => { status = { kind, text }; hooks.onChange(); };
    const reply = (conn, msg) => { if (conn && conn.open) conn.send(msg); };

    function start(existing) {
      clearTimeout(retryTimer);
      if (closed) return;
      if (typeof window.Peer !== 'function') return setStatus('error', 'No se pudo cargar la librería de conexión (vendor/peerjs.min.js).');
      code = existing || code || NET.newRoomCode();
      setStatus('connecting', 'Conectando con el servidor…');
      peer = new window.Peer(NET.ROOM_PREFIX + code, { debug: 1 });
      peer.on('open', () => { idRetries = 0; save(); setStatus('online', 'Sala abierta'); });
      peer.on('connection', onConnection);
      peer.on('disconnected', () => { if (peer && !peer.destroyed) { setStatus('connecting', 'Reconectando con el servidor…'); peer.reconnect(); } });
      peer.on('error', (err) => {
        console.warn('Error en la sala en línea:', err.type, err);
        if (err.type === 'unavailable-id') {
          destroyPeer();
          if (idRetries++ < ID_RETRIES) { setStatus('connecting', 'Recuperando la sala…'); retryTimer = setTimeout(() => start(code), 3000); }
          else { code = null; setStatus('connecting', 'Código en uso: creando otro…'); retryTimer = setTimeout(() => start(), 500); }
          return;
        }
        if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
          destroyPeer();
          setStatus('error', 'Sin conexión con el servidor. Reintentando…');
          retryTimer = setTimeout(() => start(code), 5000);
          return;
        }
        if (err.type === 'browser-incompatible') setStatus('error', 'Este navegador no permite jugar en línea.');
      });
    }
    function destroyPeer() { if (peer && !peer.destroyed) peer.destroy(); peer = null; }

    function onConnection(conn) {
      conn.seat = null;
      conn.lastSeen = Date.now();
      conn.on('open', () => { conn.lastSeen = Date.now(); conns.add(conn); });
      conn.on('data', (msg) => { conn.lastSeen = Date.now(); handle(conn, msg); });
      conn.on('close', () => drop(conn));
      conn.on('error', (err) => { console.warn('Error en la conexión de un jugador:', err); drop(conn); });
    }
    function drop(conn) {
      if (!conns.has(conn)) return;
      conns.delete(conn);
      if (conn.open) conn.close();
      if (conn.seat != null && seats[conn.seat].conn === conn) seats[conn.seat].conn = null; // el lado queda reservado a su token
      hooks.onChange();
    }

    function handle(conn, msg) {
      if (!NET.isMessage(msg)) return;
      switch (msg.t) {
        case 'ping': return reply(conn, { t: 'pong' });
        case 'join': return join(conn, msg);
        case 'answer': {
          if (conn.seat == null) return;
          const res = hooks.onAnswer(conn.seat, NET.cleanText(msg.text));
          if (res) reply(conn, { t: 'note', ok: !!res.ok, msg: String(res.msg || '') });
          return;
        }
        case 'typing':
          if (conn.seat != null) hooks.onTyping(conn.seat, NET.cleanText(msg.text));
          return;
        default:
      }
    }

    function join(conn, msg) {
      if (!NET.isToken(msg.token)) return reply(conn, { t: 'error', msg: 'Pedido inválido.' });
      const name = NET.cleanName(msg.name);
      // Recuperar el lado con el mismo token; si no, el primer lado libre.
      let seat = seats.findIndex((s) => s.token === msg.token);
      if (seat < 0) seat = seats.findIndex((s) => !s.token);
      if (seat < 0) return reply(conn, { t: 'error', msg: 'La sala ya tiene dos jugadores.' });
      const s = seats[seat];
      if (s.conn && s.conn !== conn && s.conn.open) s.conn.close();
      s.conn = conn; s.token = msg.token;
      s.name = name || s.name || `JUGADOR ${seat + 1}`;
      conn.seat = seat;
      save();
      hooks.onChange();
    }

    // Manda a cada jugador su foto de la partida.
    function broadcast() {
      seats.forEach((s, i) => { if (s.conn && s.conn.open) reply(s.conn, { t: 'state', room: code, you: i, ...hooks.stateFor(i) }); });
    }

    // Latido: libera conexiones mudas (el lado sigue reservado para que vuelva).
    const beat = setInterval(() => {
      const now = Date.now();
      for (const c of [...conns]) if (now - c.lastSeen > NET.DEAD_MS) drop(c);
    }, NET.PING_MS);

    // Libera un lado (para que entre otra persona).
    function release(i) {
      const s = seats[i];
      if (s.conn) { s.conn.seat = null; if (s.conn.open) { reply(s.conn, { t: 'error', msg: 'La pantalla principal liberó tu lado.' }); s.conn.close(); } }
      s.conn = null; s.token = null; s.name = '';
      save();
      hooks.onChange();
    }

    function close() {
      try { localStorage.removeItem(ROOM_KEY); } catch (err) { console.warn('No se pudo borrar la sala guardada:', err); }
      closed = true;
      clearInterval(beat);
      clearTimeout(retryTimer);
      for (const c of conns) c.close();
      conns.clear();
      destroyPeer();
    }

    setTimeout(() => start(), 0); // arranca después de devolver el objeto (los avisos ya lo pueden usar)
    return {
      get code() { return code; },
      get status() { return status; },
      seats,
      connected: (i) => !!(seats[i].conn && seats[i].conn.open),
      broadcast,
      release,
      close,
    };
  }

  window.ROOM_P2P = { open, saved, save() {} }; // save: en P2P la partida no se guarda afuera
})();
