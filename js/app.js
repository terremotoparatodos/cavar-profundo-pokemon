// Arranque: pantalla de inicio (solo o versus), sonido y teclas.
(() => {
  const $ = (id) => document.getElementById(id);
  const show = (id, on = true) => $(id).classList.toggle('oculto', !on);
  const world = WORLD.create($('mundo'), STAGE.W, STAGE.GH);

  let seed = Number(STAGE.params.get('semilla')) || MATCH.newSeed();
  TERRAIN.setSeed(seed);
  world.setLanes(STAGE.lanes('solo'), STAGE.BS);
  $('semilla-inicio').textContent = seed;
  $('tabla-tiers').innerHTML = '';
  for (const t of SCORING.TIERS.slice(0, -1)) {
    const b = document.createElement('b'); b.style.setProperty('--c', t.color); b.textContent = t.nombre;
    const s = document.createElement('span'); s.textContent = t.min === 30 ? '30 bloques' : `${t.min}+ bloques`;
    $('tabla-tiers').append(b, s);
  }

  function startSolo() {
    STAGE.params.set('semilla', seed);
    history.replaceState(null, '', `?${STAGE.params}`);
    SOLO.start(world, seed);
  }
  $('empezar').onclick = startSolo;
  $('versus-btn').onclick = () => VERSUS.openLobby(world);
  $('otra').onclick = () => {
    if (VERSUS.active) return VERSUS.rematch();
    seed = MATCH.newSeed();
    startSolo();
  };

  // Nivel (fácil: tipos y colores · difícil: cruces raros), en el inicio y en la sala de espera.
  const syncNivel = () => document.querySelectorAll('[data-nivel]').forEach((b) => b.classList.toggle('activo', b.dataset.nivel === MATCH.nivel));
  document.querySelectorAll('[data-nivel]').forEach((b) => { b.onclick = () => { MATCH.nivel = b.dataset.nivel; syncNivel(); }; });
  syncNivel();

  const muteBtn = $('mute');
  const syncMute = () => muteBtn.classList.toggle('off', AUDIO.muted);
  const logMute = () => { if (ACTA.activa) ACTA.log('sonido', { on: !AUDIO.muted }); };
  muteBtn.onclick = () => { AUDIO.toggle(); syncMute(); logMute(); };
  syncMute();

  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.key.toLowerCase() === 'm') { AUDIO.toggle(); syncMute(); logMute(); return; }
    if (VERSUS.active) { VERSUS.key(e); return; }
    if (SOLO.active) { SOLO.key(e); return; }
    if (e.key === 'Enter' && !$('inicio').classList.contains('oculto')) startSolo();
  });

  show('hotbar', false);
  show('hud', false);
  // ?sala=CÓDIGO → entrar como invitado al versus (la misma pantalla que la del anfitrión).
  const sala = NET.normalizeCode(STAGE.params.get('sala'));
  if (sala) VERSUS.join(world, sala); else VERSUS.resume(world);
})();
