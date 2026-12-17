// Arma js/data.js a partir de las cachés locales (.cache/):
//   showdown-pokedex.json  → tipos, color, grupos huevo, evoluciones, etiquetas, altura, peso, stats
//   search-2026.json       → interés de búsqueda 2026 (PokéTrends · Google Trends, CC BY 4.0) = popularidad
//   letras-game-data.js    → nombre en español (PokéAPI)
// Sólo especies base (n.º 1–1025); las formas no cuentan como respuestas aparte.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cache = (f) => join(root, '.cache', f);

const dex = JSON.parse(readFileSync(cache('showdown-pokedex.json'), 'utf8'));
const search = JSON.parse(readFileSync(cache('search-2026.json'), 'utf8'));
const letrasTxt = readFileSync(cache('letras-game-data.js'), 'utf8');
const letras = JSON.parse(letrasTxt.slice(letrasTxt.indexOf('{'), letrasTxt.lastIndexOf('}') + 1));

const pop = new Map(search.scores.map((s) => [s.id, s.score]));
// Sin dato en PokéTrends (Seedot, Deoxys, Keldeo, Bidoof): no son raros, así que reciben la mediana.
const sortedPop = search.scores.map((s) => s.score).sort((a, b) => a - b);
const MEDIAN_POP = sortedPop[Math.floor(sortedPop.length / 2)];
// Showdown no etiqueta como paradoja a los cuatro de los DLC.
const EXTRA_PARADOX = new Set([1020, 1021, 1022, 1023]);
const esName = new Map(letras.pokemon.map((p) => [p[0], p[1]]));

const TYPES = { Normal: 'normal', Fire: 'fuego', Water: 'agua', Grass: 'planta', Electric: 'electrico', Ice: 'hielo',
  Fighting: 'lucha', Poison: 'veneno', Ground: 'tierra', Flying: 'volador', Psychic: 'psiquico', Bug: 'bicho',
  Rock: 'roca', Ghost: 'fantasma', Dragon: 'dragon', Dark: 'siniestro', Steel: 'acero', Fairy: 'hada' };
const COLORS = { Red: 'rojo', Blue: 'azul', Yellow: 'amarillo', Green: 'verde', Black: 'negro', Brown: 'marron',
  Purple: 'morado', Gray: 'gris', White: 'blanco', Pink: 'rosa' };
const GEN_END = [151, 251, 386, 493, 649, 721, 809, 905, 1025];
const gen = (n) => GEN_END.findIndex((end) => n <= end) + 1;

// Iniciales de las 9 generaciones (las tres etapas).
const STARTERS = new Set([1,2,3,4,5,6,7,8,9, 152,153,154,155,156,157,158,159,160, 252,253,254,255,256,257,258,259,260,
  387,388,389,390,391,392,393,394,395, 495,496,497,498,499,500,501,502,503, 650,651,652,653,654,655,656,657,658,
  722,723,724,725,726,727,728,729,730, 810,811,812,813,814,815,816,817,818, 906,907,908,909,910,911,912,913,914]);

const byNum = new Map();
for (const e of Object.values(dex)) {
  if (e.num < 1 || e.num > 1025 || e.forme) continue;
  if (!byNum.has(e.num)) byNum.set(e.num, e);
}

const rows = [];
let missingPop = 0;
for (let n = 1; n <= 1025; n++) {
  const e = byNum.get(n);
  if (!e) throw new Error(`Falta la especie ${n} en showdown-pokedex.json`);
  const tags = e.tags || [];
  const bst = Object.values(e.baseStats).reduce((a, b) => a + b, 0);
  const evoStage = e.prevo ? (byNum.get(n) && (Object.values(dex).find((x) => x.name === e.prevo)?.prevo ? 3 : 2)) : 1;
  if (!pop.has(n)) missingPop++;
  rows.push({
    d: n,
    n: e.name,
    es: esName.get(n) || e.name,
    t: e.types.map((t) => TYPES[t]),
    c: COLORS[e.color],
    g: gen(n),
    eg: e.eggGroups || [],
    leg: tags.includes('Restricted Legendary') || tags.includes('Sub-Legendary') ? 1 : 0,
    mit: tags.includes('Mythical') ? 1 : 0,
    pa: tags.includes('Paradox') || EXTRA_PARADOX.has(n) ? 1 : 0,
    ub: tags.includes('Ultra Beast') ? 1 : 0,
    ini: STARTERS.has(n) ? 1 : 0,
    ev: e.evos && e.evos.length ? 1 : 0, // evoluciona
    pv: e.prevo ? 1 : 0, // tiene preevolución
    st: evoStage,
    h: e.heightm,
    w: e.weightkg,
    b: bst,
    p: Math.round((pop.get(n) ?? MEDIAN_POP) * 1000) / 1000,
  });
}

const header = `// Generado por scripts/build-data.mjs — no editar a mano.
// d = n.º Pokédex · n = nombre EN · es = nombre ES · t = tipos · c = color · g = generación · eg = grupos huevo
// leg/mit/pa/ub/ini = legendario/singular/paradoja/ultraente/inicial · ev = evoluciona · pv = tiene preevolución
// st = etapa evolutiva · h = altura (m) · w = peso (kg) · b = total de stats base
// p = interés de búsqueda 2026 (PokéTrends · Google Trends, CC BY 4.0) = popularidad
`;
writeFileSync(join(root, 'js/data.js'), header + 'window.POKEDATA = [\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n];\n');
console.log(`data.js: ${rows.length} especies, ${missingPop} sin dato de popularidad (reciben la mediana)`);
