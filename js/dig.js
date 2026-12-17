// Animación de cavar N bloques en un carril: golpe por bloque, medalla al entrar en cada capa.
// player: { depth, items } (se actualiza acá). cb: { onBlock(done), onLayer(layer, badge, r), onDone() }.
(() => {
  function run(world, laneIdx, player, blocks, cb = {}) {
    if (!blocks) { setTimeout(() => cb.onDone && cb.onDone(), 700); return; }
    const step = Math.max(55, Math.min(150, 2600 / blocks));
    let done = 0;
    const tick = () => {
      const r = player.depth;
      const before = TERRAIN.layerAt(r);
      player.depth++; done++;
      world.lane(laneIdx).depth = player.depth;
      world.hit(laneIdx, r, done);
      AUDIO.SFX.hit(r);
      const after = TERRAIN.layerAt(player.depth);
      if (after !== before && player.depth === after.from) {
        const badge = TERRAIN.badgeForLayer(after.key);
        if (badge) player.items[badge.key] = (player.items[badge.key] || 0) + 1; // cuenta ya; el vuelo es visual
        AUDIO.SFX.layer();
        cb.onLayer && cb.onLayer(after, badge, r);
      }
      cb.onBlock && cb.onBlock(done);
      if (done < blocks) setTimeout(tick, step); else setTimeout(() => cb.onDone && cb.onDone(), 350);
    };
    setTimeout(tick, 400);
  }

  window.DIG = { run };
})();
