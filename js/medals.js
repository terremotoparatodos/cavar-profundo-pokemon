// Fila o grilla de las 8 medallas de Kanto (apagadas hasta ganarlas). La usan solo y versus.
(() => {
  const { BADGES } = TERRAIN;

  function create(container, px = 104) {
    const slots = {};
    container.innerHTML = '';
    for (const b of BADGES) {
      const d = document.createElement('div');
      d.className = 'slot';
      const c = document.createElement('canvas');
      c.width = c.height = px;
      d.append(c);
      container.append(d);
      slots[b.key] = { d, g: c.getContext('2d') };
    }
    function render(items) {
      for (const b of BADGES) {
        const s = slots[b.key];
        const on = !!(items && items[b.key]);
        s.g.clearRect(0, 0, px, px);
        s.g.globalAlpha = on ? 1 : 0.18;
        TERRAIN.drawItem(s.g, b.key, px / 2, px / 2, px * 0.7);
        s.d.classList.toggle('ganada', on);
      }
    }
    function pop(key) {
      const d = slots[key].d;
      d.classList.remove('nuevo'); void d.offsetWidth; d.classList.add('nuevo');
    }
    render({});
    return { render, pop, el: (key) => slots[key].d };
  }

  const count = (items) => BADGES.filter((b) => items && items[b.key]).length;

  window.MEDALS = { create, count };
})();
