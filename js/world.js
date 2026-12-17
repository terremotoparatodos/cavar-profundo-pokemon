// Mundo: dibuja uno o más carriles (pozos) sobre el canvas, cada uno con su cámara, excavador y profundidad.
// Solo = 1 carril; versus = 2 carriles lado a lado. Todos usan el mismo terreno (misma semilla = mismo pozo).
(() => {
  const { SHAFT, ITEMS } = TERRAIN;

  function create(canvas, W, GH) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    let lanes = [];
    const parts = [];
    const flyers = [];
    const t0 = performance.now();

    // defs: [{ x, w, shaftX, diggerY, char }], bs: tamaño de bloque en pantalla.
    function setLanes(defs, bs) {
      lanes = defs.map((d) => ({ ...d, bs, k: bs / 90, depth: 0, camY: 0, swing: 0, shake: 0 }));
      parts.length = 0;
      flyers.length = 0;
    }

    function drawLane(L, t) {
      const { x, w, shaftX, diggerY, bs, k } = L;
      L.camY += (L.depth - L.camY) * 0.12;
      const sx = (Math.random() - 0.5) * L.shake, sy = (Math.random() - 0.5) * L.shake;
      L.shake *= 0.85;
      L.swing *= 0.82;
      ctx.save();
      ctx.beginPath(); ctx.rect(x, 0, w, GH); ctx.clip();
      ctx.translate(sx, sy);
      ctx.fillStyle = '#000';
      ctx.fillRect(x - 20, -20, w + 40, GH + 40);
      const rowY = (r) => diggerY + (r - L.camY) * bs;
      TERRAIN.drawSky(ctx, x - 20, w + 40, rowY(0), k);
      const colX = (c) => shaftX - bs / 2 + (c - SHAFT) * bs;
      const c0 = SHAFT - Math.ceil((shaftX - bs / 2 - x) / bs) - 1;
      const c1 = SHAFT + Math.ceil((x + w - (shaftX + bs / 2)) / bs) + 1;
      const r0 = Math.floor(L.camY - diggerY / bs) - 1, r1 = Math.ceil(L.camY + (GH - diggerY) / bs) + 1;
      for (let r = Math.max(0, r0); r <= r1; r++) {
        const layer = TERRAIN.layerAt(r);
        const y = rowY(r);
        for (let c = c0; c <= c1; c++) {
          const dug = (c === SHAFT && r < L.depth) || TERRAIN.isCaveAir(c, r);
          const v = Math.floor(TERRAIN.hash(c, r, 5) * 4);
          ctx.drawImage(TERRAIN.blockTex(layer, v, r === 0, dug), colX(c), y, bs + 0.5, bs + 0.5);
          if (c === SHAFT && !dug) { const it = TERRAIN.itemAt(r); if (it) TERRAIN.drawItem(ctx, it.key, colX(c) + bs / 2, y + bs / 2, 56 * k); }
          if (r > 2 && c !== SHAFT && !dug && TERRAIN.hash(c, r, 21) < 0.015) {
            TERRAIN.drawItem(ctx, ITEMS[Math.floor(TERRAIN.hash(c, r, 22) * ITEMS.length)].key, colX(c) + bs / 2, y + bs / 2, 48 * k);
          }
        }
        const dist = Math.abs(r - L.camY);
        if (r > 8) { ctx.fillStyle = `rgba(0,0,0,${Math.min(0.75, Math.max(0, (dist - 3) * 0.09))})`; ctx.fillRect(x - 20, y, w + 40, bs + 1); }
      }
      if (L.depth > 8) {
        const g = ctx.createRadialGradient(shaftX, diggerY, 40 * k, shaftX, diggerY, 520 * k);
        g.addColorStop(0, 'rgba(255,230,150,0.18)'); g.addColorStop(1, 'rgba(255,230,150,0)');
        ctx.fillStyle = g; ctx.fillRect(x, 0, w, GH);
      }
      ctx.save();
      ctx.translate(shaftX, rowY(L.depth));
      ctx.scale(k, k);
      TERRAIN.drawDigger(ctx, 0, 0, L.swing, t, L.char);
      ctx.restore();
      ctx.restore();
    }

    function frame(now) {
      const t = (now - t0) / 1000;
      ctx.fillStyle = '#0b0a10';
      ctx.fillRect(0, 0, W, GH);
      for (const L of lanes) drawLane(L, t);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.vy += 0.9; p.x += p.vx; p.y += p.vy; p.life--;
        ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, p.s, p.s);
        if (p.life <= 0) parts.splice(i, 1);
      }
      for (let i = flyers.length - 1; i >= 0; i--) {
        const f = flyers[i];
        f.k = Math.min(1, f.k + 0.045);
        const e = f.k * f.k;
        const x = f.x + (f.tx - f.x) * e, y = f.y + (f.ty - f.y) * e - Math.sin(f.k * Math.PI) * 200 * f.s;
        TERRAIN.drawItem(ctx, f.key, x, y, (64 + Math.sin(f.k * Math.PI) * 40) * f.s);
        if (f.k >= 1) { flyers.splice(i, 1); f.done(); }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    // Un bloque más para el carril i (fila r = profundidad anterior): partículas y sacudida.
    function hit(i, r, combo) {
      const L = lanes[i];
      L.swing = 1;
      L.shake = (14 + Math.min(combo, 20)) * L.k;
      const layer = TERRAIN.layerAt(r);
      const y = L.diggerY + (r - L.camY) * L.bs + L.bs / 2;
      for (let n = 0; n < 14; n++) {
        const f = 0.6 + Math.random() * 0.5;
        parts.push({ x: L.shaftX, y, vx: (Math.random() - 0.5) * 22 * L.k, vy: -Math.random() * 18 * L.k, s: (10 + Math.random() * 10) * L.k,
          life: 30 + Math.random() * 20, c: `rgb(${layer.base.map((v) => Math.round(v * f + 20)).join(',')})` });
      }
    }

    // Medalla que sale del pozo del carril i y vuela hasta el elemento destino.
    function fly(key, i, r, targetEl, done) {
      const L = lanes[i];
      const rect = targetEl.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
      const sc = cr.width / W;
      flyers.push({ key, x: L.shaftX, y: L.diggerY + (r - L.camY) * L.bs + L.bs / 2,
        tx: (rect.left - cr.left + rect.width / 2) / sc, ty: (rect.top - cr.top + rect.height / 2) / sc, k: 0, s: L.k, done });
    }

    return { setLanes, lane: (i) => lanes[i], hit, fly };
  }

  window.WORLD = { create };
})();
