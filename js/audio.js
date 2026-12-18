// Sonidos sintetizados con WebAudio (sin archivos ni samples de terceros).
(() => {
  let ctx = null;
  let muted = localStorage.getItem('cavar-mute') === '1';
  // Render fuera de tiempo real (repetición desde el acta): contexto offline y tiempo base de cada sonido.
  let offline = null, base = 0;
  const ac = () => offline || (ctx ||= new (window.AudioContext || window.webkitAudioContext)());
  const startAt = (a, at) => (offline ? base : a.currentTime) + at;
  const silenced = () => muted && !offline;

  function tone(freq, dur, { type = 'square', vol = 0.12, at = 0, slide = 0 } = {}) {
    if (silenced()) return;
    const a = ac();
    const t0 = startAt(a, at);
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(a.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function noise(dur, { vol = 0.25, freq = 900, at = 0 } = {}) {
    if (silenced()) return;
    const a = ac();
    const t0 = startAt(a, at);
    const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const src = a.createBufferSource();
    src.buffer = buf;
    const f = a.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
    const g = a.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(a.destination);
    src.start(t0);
  }

  const SFX = {
    hit(depth) { noise(0.09, { freq: 500 + Math.min(depth, 200) * 6, vol: 0.35 }); tone(120 - Math.min(depth, 200) * 0.3, 0.06, { type: 'triangle', vol: 0.15 }); },
    item() { [880, 1175, 1568].forEach((f, i) => tone(f, 0.12, { at: i * 0.07, vol: 0.08 })); },
    layer() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, { at: i * 0.09, type: 'triangle', vol: 0.12 })); },
    tick() { tone(1400, 0.04, { vol: 0.05 }); },
    wrong() { tone(220, 0.18, { type: 'sawtooth', vol: 0.08, slide: -90 }); },
    type() { tone(2200 + Math.random() * 400, 0.015, { vol: 0.02 }); },
    tier(rank) {
      // rank 0 (básica) … 5 (una en un millón): fanfarria más larga cuanto más rara.
      const scale = [392, 494, 587, 784, 988, 1175, 1568];
      for (let i = 0; i <= rank + 1; i++) tone(scale[i], 0.16, { at: i * 0.08, vol: 0.1 });
      if (rank >= 4) [1568, 1976, 2349].forEach((f, i) => tone(f, 0.35, { at: 0.6 + i * 0.12, type: 'triangle', vol: 0.09 }));
    },
    zero() { tone(300, 0.25, { type: 'triangle', vol: 0.1, slide: -200 }); },
    // Cuenta regresiva del versus: pitidos cortos (3, 2, 1) y uno largo y agudo en «¡A cavar!» (marca de sincronización).
    cuenta(n) { if (n > 0) tone(880, 0.16, { type: 'square', vol: 0.14 }); else tone(1320, 0.5, { type: 'square', vol: 0.16 }); },
    end() { [523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, { at: i * 0.12, type: 'triangle', vol: 0.12 })); },
  };

  window.AUDIO = {
    SFX,
    get muted() { return muted; },
    toggle() { muted = !muted; localStorage.setItem('cavar-mute', muted ? '1' : '0'); return muted; },
    unlock() { if (!muted && !offline) ac().resume(); },
    // log: [{ t (ms), name, args }] → AudioBuffer con todos los sonidos en su momento (para la repetición).
    async renderOffline(log, durMs, sampleRate = 48000) {
      offline = new OfflineAudioContext(2, Math.ceil(sampleRate * durMs / 1000), sampleRate);
      try {
        for (const ev of log) { base = ev.t / 1000; if (SFX[ev.name]) SFX[ev.name](...(ev.args || [])); }
        return await offline.startRendering();
      } finally { offline = null; base = 0; }
    },
  };
})();
