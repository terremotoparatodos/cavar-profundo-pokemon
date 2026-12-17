// Carta de la respuesta (retrato, bloques, rareza), resumen final y sugerencias del buscador.
// Todo texto de usuarios o de la red se pone con textContent (nunca innerHTML).
(() => {
  const q = (el, sel) => el.querySelector(sel);

  // Arma el contenido de una carta vacía (div.carta).
  function build(el) {
    el.innerHTML = '<img class="carta-img" alt=""><div class="carta-texto"><div class="carta-nombre"></div>'
      + '<div class="carta-bloques">+0</div><div class="carta-share"></div></div><div class="carta-tier"></div>';
    return el;
  }

  function fill(el, p, rawText) {
    if (!q(el, '.carta-img')) build(el);
    el.style.setProperty('--tier', '#555');
    el.classList.remove('millon');
    const img = q(el, '.carta-img');
    img.src = p ? NAMES.portrait(p) : '';
    img.style.visibility = p ? 'visible' : 'hidden';
    const raw = String(rawText || '').trim();
    q(el, '.carta-nombre').textContent = p ? NAMES.label(p) : (raw ? `«${raw}» no vale` : 'Sin respuesta');
    q(el, '.carta-bloques').textContent = '+0';
    q(el, '.carta-share').textContent = '';
    q(el, '.carta-tier').className = 'carta-tier';
    q(el, '.carta-tier').textContent = '';
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  }

  const count = (el, n) => { q(el, '.carta-bloques').textContent = `+${n}`; };

  // a: { blocks, tier, share }. sound=false para no repetir la fanfarria (versus: suena una vez).
  function reveal(el, a, sound = true) {
    el.style.setProperty('--tier', a.tier.color);
    const tierEl = q(el, '.carta-tier');
    tierEl.textContent = a.tier.nombre.toUpperCase();
    tierEl.className = 'carta-tier sello';
    if (a.blocks === 30) el.classList.add('millon');
    q(el, '.carta-bloques').textContent = `+${a.blocks}`;
    q(el, '.carta-share').textContent = a.share ? SCORING.shareText(a.share) : '0 bloques';
    if (sound) {
      const rank = SCORING.TIERS.length - 2 - SCORING.TIERS.indexOf(a.tier);
      if (a.blocks) AUDIO.SFX.tier(rank);
    }
  }

  // Lista final: pregunta, respuesta, «una en un millón» y bloques.
  function summary(ol, answers, compact = false) {
    ol.innerHTML = '';
    for (const a of answers) {
      const li = document.createElement('li');
      li.style.setProperty('--c', a.tier.color);
      const img = document.createElement('img');
      if (a.p) img.src = NAMES.portrait(a.p);
      const mid = document.createElement('div');
      if (!compact) { const qq = document.createElement('div'); qq.className = 'q'; qq.textContent = a.prompt.texto; mid.append(qq); }
      const an = document.createElement('div'); an.className = 'a'; an.textContent = a.p ? NAMES.label(a.p) : '—';
      mid.append(an);
      if (!compact) {
        const m = document.createElement('div'); m.className = 'm';
        m.textContent = a.blocks === 30 ? '¡La encontraste! Una en un millón' : `Una en un millón: ${NAMES.label(a.rarest)}`;
        mid.append(m);
      }
      const b = document.createElement('div'); b.className = 'b'; b.textContent = `+${a.blocks}`;
      li.append(img, mid, b);
      ol.append(li);
    }
  }

  // Sugerencias bajo el campo de respuesta. Clic = responder con esa.
  function suggestions(ul, text, submit, input) {
    ul.innerHTML = '';
    NAMES.suggest(text).forEach((p, i) => {
      const li = document.createElement('li');
      li.textContent = NAMES.label(p);
      li.dataset.d = p.d;
      if (i === 0 && NAMES.norm(text) === NAMES.norm(p.es)) li.classList.add('activa');
      li.onmousedown = (e) => { e.preventDefault(); input.value = p.es; ul.innerHTML = ''; submit(); };
      ul.append(li);
    });
  }
  // Flechas arriba/abajo para moverse por las sugerencias. Devuelve true si consumió la tecla.
  function suggestKeys(e, ul, input) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return false;
    e.preventDefault();
    const items = [...ul.children];
    if (!items.length) return true;
    const cur = items.findIndex((li) => li.classList.contains('activa'));
    items.forEach((li) => li.classList.remove('activa'));
    const n = e.key === 'ArrowDown' ? (cur + 1) % items.length : (cur - 1 + items.length) % items.length;
    items[n].classList.add('activa');
    input.value = NAMES.byDex(Number(items[n].dataset.d)).es;
    return true;
  }

  window.CARD = { build, fill, count, reveal, summary, suggestions, suggestKeys };
})();
