// Sala en línea por el servicio de salas (pantalla principal). Misma interfaz que room-p2p.js:
//   { code, status, seats, connected(i), broadcast(), release(i), close(), save(data) }
// La sala, los lados y la última foto de la partida quedan guardados en el servicio; acá se guarda sólo el
// código y la clave de anfitrión (para volver a tomar la sala al recargar o al cambiar de orientación).
(() => {
  const KEY = 'cavar-sala-srv-v1';

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!raw || !NET.normalizeCode(raw.code)) return null;
      return { code: NET.normalizeCode(raw.code), clave: typeof raw.clave === 'string' ? raw.clave.slice(0, 64) : null };
    } catch (err) { console.warn('No se pudo leer la sala guardada:', err); return null; }
  }
  function store(v) {
    try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); }
    catch (err) { console.warn('No se pudo guardar la sala:', err); }
  }

  // hooks: { onChange(), onAnswer(seat, text) → {ok,msg}, onTyping(seat, text), stateFor(seat), onRestore(data) }
  // opts.lados: cuántos lados remotos (en el versus compartido, 1: el otro se juega en esta pantalla).
  function open(hooks, opts = {}) {
    const LADOS = Math.max(1, Math.min(2, Number(opts.lados) || 2));
    const prev = load();
    let code = prev ? prev.code : NET.newRoomCode();
    let clave = prev ? prev.clave : null;
    let ws = null, closed = false, retry = 0, retryTimer = null, restored = false;
    let status = { kind: 'connecting', text: 'Conectando con el servidor…' };
    const seats = Array.from({ length: LADOS }, () => ({ token: null, name: '', on: false }));
    const setStatus = (kind, text) => { status = { kind, text }; hooks.onChange(); };
    const send = (m) => { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; };

    function start() {
      clearTimeout(retryTimer);
      if (closed) return;
      setStatus('connecting', 'Conectando con el servidor…');
      try { ws = new WebSocket(RED.urlSala(code)); } catch (err) { console.warn('No se pudo abrir la sala:', err); return again(); }
      ws.onopen = () => { retry = 0; send({ t: 'hola', rol: 'host', clave }); };
      ws.onmessage = (e) => {
        if (e.data === 'pong') return;
        let m; try { m = JSON.parse(e.data); } catch (_) { return; }
        if (!NET.isMessage(m, true)) return;
        if (m.t === 'sala') {
          clave = m.clave;
          store({ code, clave });
          send({ t: 'config', maxLados: LADOS });
          applySeats(m.lados);
          setStatus('online', 'Sala abierta');
          if (!restored && m.guardado && hooks.onRestore) { restored = true; hooks.onRestore(m.guardado); }
          return;
        }
        if (m.t === 'lados') return applySeats(m.lados);
        if (m.t === 'de') return fromPlayer(Number(m.lado), m.data);
        if (m.t === 'error' && m.codigo === 'clave') {
          // El código quedó tomado por otra pantalla (sin nuestra clave): sala nueva.
          code = NET.newRoomCode(); clave = null; store(null);
          return;
        }
        if (m.t === 'error') console.warn('Sala:', m.msg);
      };
      ws.onclose = () => again();
      ws.onerror = () => { /* el cierre se encarga */ };
    }
    function again() {
      if (closed) return;
      seats.forEach((s) => { s.on = false; });
      setStatus('error', 'Sin conexión con el servidor. Reintentando…');
      retryTimer = setTimeout(start, Math.min(10000, 1000 * 2 ** retry++));
    }
    function applySeats(lados) {
      if (!Array.isArray(lados)) return;
      for (let i = 0; i < LADOS; i++) {
        const l = lados[i] || {};
        seats[i].token = l.ocupado ? 'ok' : null;
        seats[i].name = NET.cleanName(l.name) || '';
        seats[i].on = !!l.conectado;
      }
      hooks.onChange();
    }
    function fromPlayer(seat, data) {
      if (!(seat >= 0 && seat < LADOS) || !NET.isMessage(data)) return;
      if (data.t === 'answer') {
        const res = hooks.onAnswer(seat, NET.cleanText(data.text));
        if (res) send({ t: 'enviar', lado: seat, data: { t: 'note', ok: !!res.ok, msg: String(res.msg || '') } });
      } else if (data.t === 'typing') hooks.onTyping(seat, NET.cleanText(data.text));
    }

    const beat = setInterval(() => { if (ws && ws.readyState === 1) ws.send('ping'); }, 25000);
    setTimeout(start, 0); // después de devolver el objeto (los avisos ya lo pueden usar)

    return {
      get code() { return code; },
      get status() { return status; },
      seats,
      connected: (i) => !!seats[i].on,
      broadcast() {
        // La foto de cada jugador queda guardada en el servicio: si recarga, la recibe al volver.
        seats.forEach((s, i) => { if (s.token) send({ t: 'estado', lado: i, data: { t: 'state', room: code, you: i, ...hooks.stateFor(i) } }); });
      },
      save(data) { send({ t: 'guardar', data }); },
      release(i) { send({ t: 'liberar', lado: i }); },
      close() {
        send({ t: 'cerrar' });
        closed = true;
        clearInterval(beat);
        clearTimeout(retryTimer);
        store(null);
        setTimeout(() => { try { ws.close(); } catch (_) { /* ya cerrada */ } }, 300);
      },
    };
  }

  window.ROOM_SRV = { open, saved: () => load() };
})();
