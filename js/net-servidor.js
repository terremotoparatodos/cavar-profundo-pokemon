// Conexión de la PC de un jugador por el servicio de salas. Misma interfaz que net-p2p.js:
//   connect(code, { onOpen, onMessage, onStatus }) → { send }
// Traduce el protocolo del juego ({t:'join'}, {t:'answer'}…) al del servicio y viceversa.
(() => {
  function connect(code, handlers) {
    let ws = null, closed = false, retry = 0, retryTimer = null;
    const status = (kind, text) => handlers.onStatus && handlers.onStatus(kind, text);
    const raw = (m) => { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; };

    function start() {
      clearTimeout(retryTimer);
      if (closed) return;
      status('connecting', 'Conectando con la sala…');
      try { ws = new WebSocket(RED.urlSala(code)); } catch (err) { console.warn('No se pudo abrir la sala:', err); return again('Sin conexión. Reintentando…'); }
      ws.onopen = () => { retry = 0; handlers.onOpen && handlers.onOpen(); };
      ws.onmessage = (e) => {
        if (e.data === 'pong') return;
        let m; try { m = JSON.parse(e.data); } catch (_) { return; }
        if (!NET.isMessage(m, true)) return;
        switch (m.t) {
          case 'sentado': return status('online', 'Conectado');
          case 'estado': case 'suelto':
            if (NET.isMessage(m.data, true)) handlers.onMessage(m.data);
            return;
          case 'host':
            return m.conectado ? status('online', 'Conectado')
              : status('error', 'No hay sala con ese código abierta en la pantalla principal (¿la cerraron o recargaron?). Esperando…');
          case 'error':
            return handlers.onMessage({ t: 'error', msg: String(m.msg || 'Error') });
          default:
        }
      };
      ws.onclose = () => again('Se cortó la conexión con la sala. Reintentando…');
      ws.onerror = () => { /* el cierre se encarga */ };
    }
    function again(text) {
      if (closed) return;
      status('error', text);
      retryTimer = setTimeout(start, Math.min(10000, 1000 * 2 ** retry++));
    }

    setInterval(() => { if (ws && ws.readyState === 1) ws.send('ping'); }, 25000);
    addEventListener('beforeunload', () => { closed = true; try { ws.close(); } catch (_) { /* */ } });
    start();

    return {
      send(msg) {
        if (!msg || typeof msg !== 'object') return false;
        if (msg.t === 'join') return raw({ t: 'hola', rol: 'jugador', token: msg.token, name: msg.name });
        if (msg.t === 'ping') return true; // el latido lo maneja el servicio
        return raw({ t: 'msg', data: msg });
      },
    };
  }

  window.NETCLIENT_SRV = { connect };
})();
