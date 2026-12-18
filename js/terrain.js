// Dibujo del pozo: capas, bloques con textura propia, objetos enterrados, excavador, partículas.
// Arte propio hecho con primitivas de canvas (nada copiado de los juegos).
(() => {
  const COLS = 12;
  const BS = 90; // tamaño de bloque en px (1080 / 12)
  const SUB = 6; // píxeles por lado de cada bloque
  const SHAFT = 5; // columna que se cava

  // Capas: desde qué fila empiezan (cada una da una medalla). Máximo posible: 7 × 30 = 210.
  // Calibrado con simulaciones: la 8.ª medalla (160) la logra ~1 de cada 4 expertos y nadie diciendo lo primero que sale.
  const LAYERS = [
    { from: 0, key: 'pradera', nombre: 'la Pradera', base: [92, 61, 38], top: [86, 176, 64] },
    { from: 6, key: 'roca', nombre: 'la Roca', base: [122, 122, 128] },
    { from: 18, key: 'cueva', nombre: 'la Cueva', base: [86, 84, 94] },
    { from: 34, key: 'fosiles', nombre: 'la Zona de Fósiles', base: [150, 122, 84] },
    { from: 54, key: 'cristales', nombre: 'la Gruta de Cristales', base: [58, 72, 112] },
    { from: 78, key: 'magma', nombre: 'el Corazón de Magma', base: [70, 34, 30] },
    { from: 104, key: 'ruinas', nombre: 'las Ruinas Antiguas', base: [96, 86, 60] },
    { from: 132, key: 'distorsion', nombre: 'la Distorsión', base: [40, 22, 58] },
    { from: 160, key: 'nucleo', nombre: 'el Núcleo', base: [20, 16, 26] },
  ];
  const layerAt = (r) => { let l = LAYERS[0]; for (const x of LAYERS) if (r >= x.from) l = x; return l; };

  // Hash determinista por celda (misma partida = mismo pozo).
  let SEED = 1;
  const hash = (a, b, c = 0) => {
    let h = (a * 374761393 + b * 668265263 + c * 2147483647 + SEED * 982451653) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  const ORE = {
    pradera: [[60, 40, 24], 0.0], roca: [[40, 40, 44], 0.12], cueva: [[210, 180, 150], 0.12],
    fosiles: [[236, 226, 200], 0.1], cristales: [[120, 220, 255], 0.16], magma: [[255, 120, 30], 0.18],
    ruinas: [[230, 200, 90], 0.1], distorsion: [[190, 90, 255], 0.16], nucleo: [[255, 80, 200], 0.2],
  };

  // Objetos enterrados (columna del pozo): se recolectan al cavar.
  const ITEMS = [
    { key: 'fosil', nombre: 'Fósil' }, { key: 'fuego', nombre: 'Piedra Fuego' }, { key: 'agua', nombre: 'Piedra Agua' },
    { key: 'trueno', nombre: 'Piedra Trueno' }, { key: 'hoja', nombre: 'Piedra Hoja' }, { key: 'lunar', nombre: 'Piedra Lunar' },
    { key: 'ball', nombre: 'Poké Ball' }, { key: 'esfera', nombre: 'Esfera' },
  ];
  const itemAt = (r) => {
    if (r < 3 || hash(SHAFT, r, 7) > 0.13) return null;
    const l = layerAt(r).key;
    if (l === 'fosiles' && hash(r, 1, 9) < 0.6) return ITEMS[0];
    if (l === 'cristales' && hash(r, 2, 9) < 0.5) return ITEMS[7];
    return ITEMS[Math.floor(hash(r, 3, 9) * ITEMS.length)];
  };


  // Medallas de Kanto (dibujo propio en 10×10, un carácter por píxel; '.' = vacío).
  // Se gana una por capa, en el orden de los gimnasios.
  const BADGES = [
    { key: 'm-roca', nombre: 'Medalla Roca', capa: 'roca', pal: { a: '#5a5a62', b: '#9a9aa6', c: '#d4d4de' },
      map: ['...aaaa...', '..abbbba..', '.abccbbba.', 'abccbbbbba', 'abcbbbbbba', 'abbbbbbbba', 'abbbbbbbaa', '.abbbbbaa.', '..abbbaa..', '...aaaa...'] },
    { key: 'm-cascada', nombre: 'Medalla Cascada', capa: 'cueva', pal: { a: '#1b4fb0', b: '#3d8cff', c: '#bfe4ff' },
      map: ['....aa....', '...abba...', '...abba...', '..abcbba..', '.abcbbbba.', '.abcbbbba.', 'abcbbbbbba', 'abbbbbbbba', '.abbbbbba.', '..aaaaaa..'] },
    { key: 'm-trueno', nombre: 'Medalla Trueno', capa: 'fosiles', pal: { a: '#a8460c', b: '#ff8a1f', c: '#ffe04a' },
      map: ['..aa..aa..', '.abba.bba.', 'abbbaabbba', 'abbccccbba', '.abcaacba.', '.abcaacba.', 'abbccccbba', 'abbbaabbba', '.abba.bba.', '..aa..aa..'] },
    { key: 'm-arcoiris', nombre: 'Medalla Arcoíris', capa: 'cristales', pal: { r: '#ff4a4a', y: '#ffd93a', g: '#3fc25a', u: '#3d8cff', p: '#b25aff', w: '#ffffff' },
      map: ['...rr.yy..', '..rrrryyy.', '.prrryyyy.', 'pppprryyy.', 'ppppwwggg.', '.uuuwwgggg', '.uuuuugggg', '.uuuuuggg.', '..uuu.gg..', '..........'] },
    { key: 'm-alma', nombre: 'Medalla Alma', capa: 'magma', pal: { a: '#b02a6a', b: '#ff5aa8', c: '#ffc4e0' },
      map: ['.aaa..aaa.', 'abbba.abba', 'abcbbabbba', 'abcbbbbbba', 'abbbbbbbba', '.abbbbbba.', '..abbbba..', '...abba...', '....aa....', '..........'] },
    { key: 'm-pantano', nombre: 'Medalla Pantano', capa: 'ruinas', pal: { a: '#9a7a10', b: '#ffd23a', c: '#fff3b0', d: '#c99a1a' },
      map: ['...aaaa...', '.aabbbbaa.', '.abbddbba.', 'abbdaadbba', 'abda..adba', 'abda..adba', 'abbdaadbba', '.abbddbba.', '.aabbbbaa.', '...aaaa...'] },
    { key: 'm-volcan', nombre: 'Medalla Volcán', capa: 'distorsion', pal: { a: '#8a1010', b: '#ff3a1a', c: '#ffb01a', d: '#fff07a' },
      map: ['....a.....', '...aba....', '...abba.a.', '..abbbaaba', '.abbcbbbba', '.abccbcbba', 'abbcdccbba', 'abccddcbba', '.abccccba.', '..aaaaaa..'] },
    { key: 'm-tierra', nombre: 'Medalla Tierra', capa: 'nucleo', pal: { a: '#16602a', b: '#3fc25a', c: '#b6f07a' },
      map: ['....aa....', '...abba...', '..abcbba..', '.abcbbbba.', 'abcbbbbbba', 'abbbbbbbba', '.abbbbbba.', '..abbbba..', '...abba...', '....aa....'] },
  ];
  const BADGE_BY_KEY = Object.fromEntries(BADGES.map((b) => [b.key, b]));
  const badgeForLayer = (layerKey) => BADGES.find((b) => b.capa === layerKey) || null;

  function drawBadge(ctx, key, cx, cy, s) {
    const b = BADGE_BY_KEY[key];
    const px = s / 10;
    ctx.save();
    ctx.translate(cx - s / 2, cy - s / 2);
    // sombra
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    b.map.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') ctx.fillRect(x * px + px * 0.6, y * px + px * 0.6, px + 0.5, px + 0.5); }));
    b.map.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      ctx.fillStyle = b.pal[ch];
      ctx.fillRect(x * px, y * px, px + 0.5, px + 0.5);
    }));
    ctx.restore();
  }

  function drawItem(ctx, key, cx, cy, s) {
    if (key.startsWith('m-')) return drawBadge(ctx, key, cx, cy, s);
    ctx.save();
    ctx.translate(cx, cy);
    const px = s / 8;
    const sq = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x * px, y * px, w * px, h * px); };
    if (key === 'fosil') {
      sq(-3, -3, 6, 6, '#d9cdb0'); sq(-2, -2, 4, 4, '#a8987a'); sq(-1, -1, 2, 2, '#d9cdb0'); sq(0, -1, 1, 1, '#7d6e55');
      sq(-3, -3, 1, 1, '#7d6e55'); sq(2, 2, 1, 1, '#7d6e55');
    } else if (key === 'ball') {
      sq(-3, -3, 6, 3, '#e8402c'); sq(-3, 0, 6, 3, '#f2f2f2'); sq(-3, -1, 6, 1, '#222'); sq(-1, -1, 2, 2, '#222');
      sq(-0.5, -0.5, 1, 1, '#fff'); sq(-2, -3, 1, 1, '#ff8a6a');
    } else if (key === 'esfera') {
      sq(-2, -3, 4, 6, '#6fe0ff'); sq(-3, -2, 6, 4, '#6fe0ff'); sq(-1, -2, 2, 2, '#e8fbff'); sq(1, 1, 1, 1, '#2a9ac0');
    } else {
      const col = { fuego: ['#ff7a1a', '#ffd04a'], agua: ['#2e7bff', '#9fd0ff'], trueno: ['#ffd400', '#fff6a0'],
        hoja: ['#2fa64a', '#a6f07a'], lunar: ['#3a3550', '#8c84b0'] }[key];
      sq(-1, -3, 2, 1, col[0]); sq(-2, -2, 4, 4, col[0]); sq(-3, -1, 6, 2, col[0]); sq(-1, 2, 2, 1, col[0]);
      sq(-1, -2, 1, 2, col[1]);
    }
    ctx.restore();
  }

  // Texturas precalculadas: (capa × 4 variantes) → canvas BS×BS.
  const texCache = new Map();
  const shade = (rgb, f) => `rgb(${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * f)))).join(',')})`;
  function blockTex(layer, variant, topRow, dug) {
    const k = `${layer.key}|${variant}|${topRow ? 1 : 0}|${dug ? 1 : 0}`;
    if (texCache.has(k)) return texCache.get(k);
    const c = document.createElement('canvas');
    c.width = c.height = BS;
    const g = c.getContext('2d');
    const p = BS / SUB;
    const [oreRgb, oreP] = ORE[layer.key];
    for (let y = 0; y < SUB; y++) for (let x = 0; x < SUB; x++) {
      const n = hash(x + variant * 31, y + variant * 17, 3);
      let rgb = layer.base;
      let f = 0.82 + n * 0.3;
      if (topRow && layer.top && (y < 2 || (y === 2 && n < 0.4))) { rgb = layer.top; f = 0.85 + n * 0.25; }
      else if (!dug && hash(x, y, variant + 50) < oreP) { rgb = oreRgb; f = 0.9 + n * 0.2; }
      if (layer.key === 'ruinas' && !dug && (y % 3 === 2 || (x === (y < 3 ? 2 : 5)))) f *= 0.7; // ladrillos
      if (dug) f *= 0.42;
      g.fillStyle = shade(rgb, f);
      g.fillRect(x * p, y * p, p + 0.5, p + 0.5);
    }
    if (!dug) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, BS - 3, BS, 3); g.fillRect(BS - 3, 0, 3, BS); }
    texCache.set(k, c);
    return c;
  }

  const isCaveAir = (c, r) => {
    if (c === SHAFT || r < 4) return false;
    const n = hash(Math.floor(c / 2), Math.floor(r / 2), 11) * 0.6 + hash(c, r, 12) * 0.4;
    return n > (layerAt(r).key === 'cueva' ? 0.72 : 0.8);
  };

  // Cielo sobre la superficie. x0/w: franja horizontal a pintar; yTop: posición en pantalla de la fila 0.
  function drawSky(ctx, x0, w, yTop, k = 1) {
    if (yTop <= 0) return;
    const grad = ctx.createLinearGradient(0, yTop - 900 * k, 0, yTop);
    grad.addColorStop(0, '#5fb4ff'); grad.addColorStop(1, '#bfe6ff');
    ctx.fillStyle = grad;
    ctx.fillRect(x0, 0, w, yTop);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const [fx, y, s] of [[0.13, 220, 1], [0.65, 140, 1.4], [0.86, 320, 0.8]]) {
      const cx = x0 + fx * w, cy = yTop - (600 - y) * k, sk = s * k;
      ctx.fillRect(cx, cy, 120 * sk, 30 * sk); ctx.fillRect(cx + 25 * sk, cy - 22 * sk, 70 * sk, 26 * sk);
    }
  }

  // Excavador al estilo de Rojo (Rojo Fuego/Verde Hoja), dibujo propio en 12×16 píxeles.
  const TRAINER = [
    '...RRRRR....',
    '..RRWWWRR...',
    '.RRRWWWRRR..',
    '.KRRRRRRRRRR',
    '.KKSSSSSKK..',
    '.KSSESSESK..',
    '.KKSSSSSKK..',
    '...SSSSS....',
    '.YBBDDDBBY..',
    'YBBBDDDBBBY.',
    'SBBBDDDBBBS.',
    'S.BBDDDBB.S.',
    '..JJJJJJJ...',
    '..JJJ.JJJ...',
    '..JJJ.JJJ...',
    '.rrW...Wrr..',
  ];
  const TRAINER_PAL = { R: '#e3262b', W: '#f4f4f4', K: '#1c1a22', S: '#f3c39a', E: '#20202a', B: '#2f6fd6',
    D: '#262630', Y: '#f2c21e', J: '#2a3d74', r: '#d8262b' };

  // Segunda jugadora del versus, al estilo de Misty: pelo naranja con colita de costado, top amarillo con
  // tiradores rojos, short azul y zapatillas rojas. Dibujo propio en 12×16.
  const MISTY = [
    '...OOOOO....',
    '..OOOOOOOO..',
    '.OOOOOOOOOO.',
    '.OOSSSSOOOOO',
    '.OSSSSSSOOOO',
    '.OSESSESO.OO',
    '..SSSSSSS..O',
    '...SSRSS....',
    '..YRYYYRY...',
    '.SYRYYYRYS..',
    '.S.YYYYY.S..',
    '.S.SSSSS.S..',
    '..BBBBBBB...',
    '..SSS.SSS...',
    '..SSS.SSS...',
    '.rrW...Wrr..',
  ];
  const MISTY_PAL = { O: '#f0682a', S: '#f3c39a', E: '#20202a', R: '#e3262b', Y: '#ffd12a', B: '#3d6fd6', r: '#d8262b', W: '#f4f4f4' };
  // Tercer jugador del versus, al estilo de Gary/Azul (el rival de Rojo): pelo castaño en punta, remera violeta,
  // collar, pantalón oscuro. Dibujo propio en 12×16.
  const GARY = [
    '...H.H.H....',
    '..HHHHHHH...',
    '.HHHHHHHHH..',
    'HHHHHHHHHHH.',
    '.HHSSSSSHH..',
    '.HSSESSESH..',
    '..SSSSSSS...',
    '...SSSSS....',
    '..PPPGPPP...',
    '.PPPPPPPPP..',
    'SPPPPPPPPPS.',
    'S.PPPPPPP.S.',
    '..NNNNNNN...',
    '..NNN.NNN...',
    '..NNN.NNN...',
    '.bbb...bbb..',
  ];
  const GARY_PAL = { H: '#a0602c', S: '#f3c39a', E: '#20202a', P: '#7a4fc0', G: '#d8d8e0', N: '#2b2b3a', b: '#5a3a22' };
  const CHARS = { rojo: [TRAINER, TRAINER_PAL], misty: [MISTY, MISTY_PAL], azul: [GARY, GARY_PAL] };

  function drawDigger(ctx, cx, footY, swing, t, char = 'rojo') {
    const [MAP, PAL] = CHARS[char] || CHARS.rojo;
    const p = 8;
    const bob = Math.round(Math.sin(t * 6) * 0.6);
    ctx.save();
    ctx.translate(cx - 6 * p, footY - 16 * p);
    MAP.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      ctx.fillStyle = PAL[ch];
      const dy = y < 12 ? bob : 0; // cabeza y torso respiran, las piernas no
      ctx.fillRect(x * p, (y + dy) * p, p, p);
    }));
    // pico en la mano derecha
    ctx.save();
    ctx.translate(10.5 * p, (10.5 + bob) * p);
    ctx.rotate(-1.1 + swing * 1.9);
    ctx.fillStyle = '#8a5a2b'; ctx.fillRect(0, -3, 7 * p, 6);
    ctx.fillStyle = '#c8d0d8'; ctx.fillRect(6 * p, -3 * p, 2 * p, 6 * p);
    ctx.fillStyle = '#8f99a3'; ctx.fillRect(6 * p, -3 * p, p, p); ctx.fillRect(6 * p, 2 * p, p, p);
    ctx.restore();
    ctx.restore();
  }

  window.TERRAIN = { COLS, BS, SHAFT, LAYERS, ITEMS, BADGES, badgeForLayer, layerAt, itemAt, drawItem, blockTex, isCaveAir, drawSky, drawDigger,
    hash: (...a) => hash(...a), setSeed: (s) => { SEED = s; texCache.clear(); } };
})();
