// Acta de la partida del versus: todo lo que pasa, con su tiempo, para reconstruir la partida después
// (video vertical u horizontal) y sincronizarla con las cámaras en Premiere.
//
// Sincronización: la partida arranca con la cuenta «3, 2, 1, ¡A cavar!» con pitidos. El evento 'ya' marca el
// pitido largo del «¡A cavar!»: alineando ese pitido en tu grabación con el del video armado desde el acta,
// todo queda en tiempo real. Los tiempos `t` son milisegundos desde que arrancó la cuenta; `inicioEpoch` es la
// hora del reloj de la PC en ese momento (referencia aproximada).
// Eventos (t en ms):
//   cuenta {ms} · ya · pregunta {idx,id} · siguiente · final {profundidad,ganador} · abandono · retoma {phase,idx}
//   entrada {seat,text}   cada tecla del cuadro de la pantalla grabada (lo que se ve en el cuadro)
//   flecha {seat,key,text} moverse por las sugerencias con ↑/↓
//   escribe {seat,text}   lo que se muestra bajo el nombre de cada jugador («✍ …»), local y del rival
//   envia {seat,text}     cada intento de elegir · elige {seat,d,nombre,bloques} · rechazo {seat,text,motivo,d?}
//                         (motivo: desconocido | no-vale | repetido)
//   aviso {ok,msg}        mensaje que aparece bajo el cuadro de la pantalla grabada
//   cierra {motivo: todos|tiempo|enter (v2 anterior: ambos), elegidos, bloques, detalle[], unaEnUnMillon}
//   revela {profundidad, medallas} · conexion {seat,on} · sonido {on}
// Cabecera: semilla, nombres, tiempo, pantalla, y copia de cada pregunta (texto, válidas y bloques de cada
// respuesta), para que la repetición salga igual aunque el juego cambie después.
(() => {
  const KEY = 'cavar-actas-v1';
  const MAX_ACTAS = 5;
  let acta = null;
  let dirty = false;

  const now = () => Date.now(); // continuo aunque se recargue la página (performance.now() se reinicia)

  function all() {
    try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; }
    catch (err) { console.warn('No se pudieron leer las actas guardadas:', err); return []; }
  }
  function persist() {
    if (!acta || !dirty) return;
    dirty = false;
    try {
      const rest = all().filter((a) => a && a.seed !== acta.seed);
      localStorage.setItem(KEY, JSON.stringify([acta, ...rest].slice(0, MAX_ACTAS)));
    } catch (err) { console.warn('No se pudo guardar el acta:', err); }
  }
  setInterval(persist, 2000);
  addEventListener('beforeunload', persist);

  const VERSION = 2;

  window.ACTA = {
    // meta: { seed, orient, nombres:[a,b], tiempo }
    start(meta) {
      acta = { v: VERSION, juego: 'cavar-pokemon', inicioEpoch: now(), inicio: new Date().toISOString(), ...meta, eventos: [] };
      dirty = true;
      persist();
    },
    // Retomar el acta de esta partida tras recargar la pantalla principal.
    resume(seed) {
      const a = all().find((x) => x && x.seed === seed);
      if (a) acta = a; else acta = null;
      return !!acta;
    },
    log(e, data = {}) {
      if (!acta) return;
      acta.eventos.push({ t: now() - acta.inicioEpoch, e, ...data });
      dirty = true;
      if (e === 'final') persist();
    },
    get activa() { return !!acta; },
    download() {
      if (!acta) return false;
      persist();
      const blob = new Blob([JSON.stringify(acta, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      const fecha = acta.inicio.slice(0, 16).replace(/[-:T]/g, '');
      a.href = URL.createObjectURL(blob);
      a.download = `cavar-acta-${fecha}-${acta.seed}.json`;
      document.body.append(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      return true;
    },
  };
})();
