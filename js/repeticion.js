// Repetición de una partida del versus desde su acta, para armar videos (vertical u horizontal).
// La maneja scripts/render-acta.mjs con Chrome en segundo plano y reloj virtual (cuadro por cuadro), pero también
// se puede abrir a mano: repeticion.html?acta=URL-del-json (arranca sola con ?auto=1).
//
// Pausas largas entre preguntas (más de PAUSA_MAX ms sin jugar, p. ej. alguien se desconectó) se acortan a
// PAUSA_QUEDA ms; los tramos que quedan del acta se informan en `tramos` para cortar la grabación igual.
(() => {
  const PAUSA_MAX = 15000;
  const PAUSA_QUEDA = 5000;
  const COLA_FINAL = 7000; // tiempo de pantalla final al terminar
  const params = new URLSearchParams(location.search);
  const world = WORLD.create(document.getElementById('mundo'), STAGE.W, STAGE.GH);

  // Los sonidos no se escuchan acá: se anotan con su tiempo y se arman después fuera de tiempo real.
  const originales = { ...AUDIO.SFX };
  const sonidos = [];
  let t0 = null;
  for (const k of Object.keys(AUDIO.SFX)) {
    AUDIO.SFX[k] = (...args) => { if (t0 != null) sonidos.push({ t: performance.now() - t0, name: k, args }); };
  }

  // Comprime las pausas largas que no son juego (después de un resultado / desconexión / recarga).
  function planificar(eventos) {
    const out = [];
    const tramos = []; // [desde, hasta] en tiempo del acta que sí se muestran
    let shift = 0, prev = null, desde = 0, entreRondas = false;
    for (const e of eventos) {
      if (prev && entreRondas && e.t - prev.t > PAUSA_MAX) {
        const corteDesde = prev.t + PAUSA_QUEDA;
        tramos.push([desde, corteDesde]);
        desde = e.t;
        shift += e.t - corteDesde;
      }
      out.push({ ...e, tv: e.t - shift });
      if (['revela', 'conexion', 'retoma', 'final'].includes(e.e)) entreRondas = true;
      if (['pregunta', 'siguiente'].includes(e.e)) entreRondas = false;
      prev = e;
    }
    const ultimo = out.length ? out[out.length - 1] : { t: 0, tv: 0 };
    tramos.push([desde, ultimo.t + COLA_FINAL]);
    return { eventos: out, tramos, duracionMs: ultimo.tv + COLA_FINAL };
  }

  function wav(buffer) {
    const ch = buffer.numberOfChannels, sr = buffer.sampleRate, len = buffer.length;
    const dv = new DataView(new ArrayBuffer(44 + len * ch * 2));
    const str = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); dv.setUint32(4, 36 + len * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, sr, true);
    dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); str(36, 'data');
    dv.setUint32(40, len * ch * 2, true);
    const datos = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
    let o = 44;
    for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { dv.setInt16(o, Math.max(-1, Math.min(1, datos[c][i])) * 0x7fff, true); o += 2; }
    let bin = '';
    const bytes = new Uint8Array(dv.buffer);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  let plan = null, paso = null;
  const listo = (async () => {
    const url = params.get('acta');
    if (!url) throw new Error('Falta ?acta=URL');
    const acta = await (await fetch(url, { cache: 'no-store' })).json();
    if (!acta || !Array.isArray(acta.eventos)) throw new Error('El archivo no es un acta');
    await document.fonts.ready;
    plan = planificar(acta.eventos);
    paso = VERSUS.replay(world, acta);
    return { duracionMs: plan.duracionMs, tramos: plan.tramos, nombres: acta.nombres, seed: acta.seed };
  })();

  window.__repe = {
    listo,
    iniciar() {
      t0 = performance.now();
      for (const e of plan.eventos) setTimeout(() => paso(e), Math.max(0, e.tv));
    },
    sonidos: () => sonidos.slice(),
    // Audio de la repetición (WAV en base64), con los pitidos de sincronización en su lugar.
    async audioWav() {
      Object.assign(AUDIO.SFX, originales);
      const buf = await AUDIO.renderOffline(sonidos, plan.duracionMs);
      return wav(buf);
    },
  };
  if (params.get('auto') === '1') listo.then(() => window.__repe.iniciar());
})();
