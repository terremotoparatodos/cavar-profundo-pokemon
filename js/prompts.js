// Banco de preguntas: cruces de dos condiciones (tipo × región, tipo × color, tipo × letra, doble tipo, región × color)
// y algunas sueltas. Sólo entran las que tienen entre MIN y MAX respuestas válidas, para que ninguna pregunta
// tenga cientos de opciones. Sólo especies base: formas regionales, megas, etc. no cuentan aparte.
(() => {
  const MIN = 10;
  const MAX = 45;
  const D = window.POKEDATA;

  const TIPOS = {
    normal: 'Normal', fuego: 'Fuego', agua: 'Agua', planta: 'Planta', electrico: 'Eléctrico', hielo: 'Hielo',
    lucha: 'Lucha', veneno: 'Veneno', tierra: 'Tierra', volador: 'Volador', psiquico: 'Psíquico', bicho: 'Bicho',
    roca: 'Roca', fantasma: 'Fantasma', dragon: 'Dragón', siniestro: 'Siniestro', acero: 'Acero', hada: 'Hada',
  };
  const COLORES = { rojo: 'rojo', azul: 'azul', amarillo: 'amarillo', verde: 'verde', negro: 'negro',
    marron: 'marrón', morado: 'violeta', gris: 'gris', blanco: 'blanco', rosa: 'rosa' };
  const REGIONES = ['Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Teselia', 'Kalos', 'Alola', 'Galar', 'Paldea'];
  const LETRAS = 'ABCDEGHKLMPRST';

  const tipo = (t) => (p) => p.t.includes(t);
  const candidatos = [];
  const add = (id, texto, test) => candidatos.push({ id, texto, test });

  for (const [k, v] of Object.entries(TIPOS)) {
    REGIONES.forEach((reg, i) => add(`tipo-region:${k}-${i + 1}`, `Nombrá un Pokémon de tipo ${v} de ${reg}`,
      (p) => p.t.includes(k) && p.g === i + 1));
    for (const [c, cv] of Object.entries(COLORES)) {
      add(`tipo-color:${k}-${c}`, `Nombrá un Pokémon de tipo ${v} y color ${cv}`, (p) => p.t.includes(k) && p.c === c);
    }
    for (const l of LETRAS) {
      add(`tipo-letra:${k}-${l}`, `Nombrá un Pokémon de tipo ${v} que empiece con ${l}`,
        (p) => p.t.includes(k) && (p.n[0] === l || p.es[0] === l));
    }
  }
  const tipos = Object.keys(TIPOS);
  for (let i = 0; i < tipos.length; i++) for (let j = i + 1; j < tipos.length; j++) {
    const a = tipos[i], b = tipos[j];
    add(`doble:${a}-${b}`, `Nombrá un Pokémon que sea de tipo ${TIPOS[a]} y ${TIPOS[b]} a la vez`,
      (p) => p.t.includes(a) && p.t.includes(b));
  }
  REGIONES.forEach((reg, i) => {
    for (const [c, cv] of Object.entries(COLORES)) {
      add(`region-color:${i + 1}-${c}`, `Nombrá un Pokémon de ${reg} de color ${cv}`, (p) => p.g === i + 1 && p.c === c);
    }
    add(`region-leg:${i + 1}`, `Nombrá un legendario o singular de ${reg}`, (p) => p.g === i + 1 && (p.leg || p.mit));
    add(`region-final:${i + 1}`, `Nombrá la tercera etapa de una evolución de ${reg}`, (p) => p.g === i + 1 && p.st === 3);
  });
  for (const [k, v] of Object.entries(TIPOS)) {
    add(`inicial-tipo:${k}`, `Nombrá un Pokémon inicial de tipo ${v} (cualquier etapa)`, (p) => p.ini && p.t.includes(k));
    add(`puro:${k}`, `Nombrá un Pokémon de tipo ${v} puro`, (p) => p.t.length === 1 && p.t[0] === k);
  }
  add('pesado', 'Nombrá un Pokémon que pese más de 400 kg', (p) => p.w > 400);
  add('liviano', 'Nombrá un Pokémon que pese menos de 1 kg', (p) => p.w < 1);
  add('alto', 'Nombrá un Pokémon que mida más de 4 metros', (p) => p.h > 4);
  add('bst-600', 'Nombrá un Pokémon con 600 o más de stats base (sin legendarios)', (p) => p.b >= 600 && !p.leg && !p.mit);
  add('paradoja', 'Nombrá un Pokémon paradoja', (p) => p.pa);
  add('ultraente', 'Nombrá un ultraente', (p) => p.ub);

  // Grupos para elegir variado: primero se sortea el grupo y después una pregunta dentro.
  const GRUPO = { 'tipo-region': 'tipo-region', 'tipo-color': 'tipo-color', 'tipo-letra': 'tipo-letra', doble: 'doble',
    'region-color': 'region-color', 'region-final': 'evoluciones', 'inicial-tipo': 'evoluciones', 'region-leg': 'especial',
    puro: 'puro' };
  const P = [];
  for (const c of candidatos) {
    const n = D.filter(c.test).length;
    if (n >= MIN && n <= MAX) P.push({ ...c, kind: c.id.split(':')[0], grupo: GRUPO[c.id.split(':')[0]] || 'especial', n });
  }
  window.PROMPTS = P; // nivel difícil

  // Nivel fácil: sólo tipo, sólo color, o tipo y color cuando hay muchas respuestas (sin regiones, letras ni dobles tipos).
  const FACIL_MIN_TIPO_COLOR = 15;
  const F = [];
  for (const [k, v] of Object.entries(TIPOS)) {
    const test = tipo(k);
    F.push({ id: `tipo:${k}`, texto: `Nombrá un Pokémon de tipo ${v}`, test, kind: 'tipo', grupo: 'tipo', n: D.filter(test).length });
  }
  for (const [c, cv] of Object.entries(COLORES)) {
    const test = (p) => p.c === c;
    F.push({ id: `color:${c}`, texto: `Nombrá un Pokémon de color ${cv}`, test, kind: 'color', grupo: 'color', n: D.filter(test).length });
  }
  for (const c of candidatos) {
    if (!c.id.startsWith('tipo-color:')) continue;
    const n = D.filter(c.test).length;
    if (n >= FACIL_MIN_TIPO_COLOR) F.push({ ...c, kind: 'tipo-color', grupo: 'tipo-color', n });
  }
  window.PROMPTS_FACIL = F;
})();
