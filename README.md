# ¡Cavá más hondo! (Pokémon)

**Jugar:** [vertical](https://terremotoparatodos.github.io/cavar-profundo-pokemon/) · [horizontal](https://terremotoparatodos.github.io/cavar-profundo-pokemon/horizontal.html) · versus: el rival abre el enlace que da la sala (`?sala=CÓDIGO`).

Juego para reels inspirado en [Minellion](https://minellion.io) (HydroMC): 7 preguntas, nombrás un Pokémon que
encaje y, cuanta menos gente lo diría, más bloques cava tu pico. HTML sin build, escenario vertical 1080×1920.

- `index.html` + `css/` + `js/` — la app. Abrirla servida (por ejemplo `python -m http.server 5380`).
- `js/data.js` — generado por `node scripts/build-data.mjs` a partir de `.cache/` (no versionada):
  `showdown-pokedex.json` (del Comparador), `search-2026.json` y `letras-game-data.js` (de Letras).
- `js/prompts.js` — preguntas como cruces de dos condiciones (tipo × región, tipo × color, tipo × letra, doble tipo,
  región × color, iniciales, etapas finales…); sólo entran las que tienen entre 10 y 45 respuestas (hoy 239).
  Cada partida sortea un grupo y una pregunta dentro, máximo 2 por grupo, sin repetir tipo ni región.
- `js/scoring.js` — rareza: popularidad = interés de búsqueda 2026 (PokéTrends). share ∝ popularidad^1.5;
  bloques con la curva del original (1 de 10 → 10, 1 de 100 → 17, 1 de 1000 → 24, máx. 25), compensada para que
  la respuesta mediana de cada pregunta caiga en Legendaria. La menos popular es «Una en un millón» (30).
- `portraits/` — retratos PMD copiados del Comparador (no versionados).

Arriba hay una franja verde de 640 px para la cámara (como la franja de cámaras de los reels); el juego ocupa
los 1280 px de abajo. `?camara=0` lo pone a pantalla completa, `?camara=720` cambia el alto.
Con cámara, todo lo que se lee o se toca queda dentro de la zona segura de TikTok / Reels / Shorts (sin los
400 px de abajo ni los 170 px de la derecha); debajo sólo hay terreno. `?guias=1` muestra esas zonas (no grabar con eso).

Medallas: cada capa debajo de la Pradera (6, 18, 34, 54, 78, 104, 132 y 160 bloques) da una medalla de Kanto, en el orden de los gimnasios (Roca, Cascada,
Trueno, Arcoíris, Alma, Pantano, Volcán, Tierra), que aparece en la columna de la izquierda. Calibrado con
simulaciones: la 8.ª la logra ~1 de cada 4 jugadores expertos y nadie que diga sólo lo primero que se le ocurre. El excavador está
inspirado en Rojo de Rojo Fuego. Medallas y excavador son dibujo propio en pixel art, no sprites del juego.

URL: `?semilla=N` repite las mismas preguntas · `?tiempo=0` sin reloj · `?tiempo=30` otro límite. Tecla M: sonido.

## Versiones y versus

| Página | Formato |
|---|---|
| `index.html` | Vertical 1080×1920 (reels): cámara 640 px arriba, zona segura de TikTok/Reels/Shorts |
| `horizontal.html` | Horizontal 1920×1080 (YouTube): cámaras 1920×482 arriba, como el Buscaminas |
| `index.html?sala=CÓDIGO` | Rival en el versus (misma pantalla; `jugar.html` redirige acá) |

Las dos pantallas principales usan la misma estructura (`js/markup.js`) y cambian sólo la orientación.

**Versus en línea, pantalla compartida:**
1. En la pantalla que se graba (vertical u horizontal): **Versus en línea**, tu nombre, y pasale al rival el enlace
   (`index.html?sala=CÓDIGO` u `horizontal.html?sala=CÓDIGO`) o el código de 5 letras.
2. Cada rival (uno o dos) abre el enlace en su PC, pone su nombre y ve **la misma pantalla**: Rojo (anfitrión),
   Misty (rival 1) y, en partidas de a 3, Gary (rival 2). Se empieza con los que estén conectados. Cada uno escribe en su propio cuadro, debajo de la pregunta.
3. **Empezar** (o Enter): «3, 2, 1, ¡A cavar!» con pitidos. Los dos ven en vivo lo que escribe y elige el otro, y
   **no se puede elegir el Pokémon que ya eligió otro**. Al elegir los dos (o al terminarse el tiempo, con lo que
   cada uno tenía escrito) cavan juntos. Gana el que llega más hondo. El anfitrión avanza con Enter o el botón;
   Enter también cierra la pregunta antes de tiempo. **Escape** termina la partida y vuelve a la sala (mismo código); para una sala nueva, **Cerrar sala** en la sala de espera. Al final, **Revancha** y **Descargar acta**.

**Nivel:** **Fácil** (por defecto: preguntas por tipo, por color, o tipo y color con al menos 15 respuestas) o
**Difícil** (cruces de 10 a 45 respuestas: región, letra, doble tipo…). Se elige en el inicio y en la sala de espera;
queda en la partida guardada y en el acta.

**Video desde el acta:** `repeticion.html?acta=URL` vuelve a jugar la partida tal cual (vertical por defecto,
`&orient=horizontal`). Para exportarla cuadro por cuadro con reloj virtual (sale fluida aunque la PC esté ocupada):
`node scripts/render-acta.mjs --acta .cache/actas/x.json --out D:/ruta/x` → `x.mp4` (sin audio), `x.wav` (sonidos del
juego, con los pitidos de la cuenta) y `x.json` (duración y tramos del acta que se muestran: las pausas largas entre
preguntas se acortan). Requiere el sitio servido en `http://localhost:5380`.

**Versiones:** los `<script>` y `<link>` de `index.html` / `horizontal.html` llevan `?v=…`; cambiarlo en cada
publicación para que ningún navegador mezcle archivos viejos y nuevos.

**Acta y sincronización:** la pantalla principal anota cada evento con su milisegundo, para recrear la pantalla
grabada tal cual: la cuenta y el «¡A cavar!», cada tecla del cuadro, las flechas en las sugerencias, lo que se ve
escribir a cada uno, cada envío, elecciones y rechazos (no vale, repetido, desconocido), los avisos, cada cierre
(motivo, Pokémon, bloques, rareza, si fue por tiempo), resultados, desconexiones, recargas y sonido; además copia el
texto y los valores de cada pregunta (la lista completa está en `js/acta.js`) en `cavar-acta-<fecha>-<semilla>.json`; también queda en el navegador
(últimas 5). Los tiempos se cuentan desde el inicio de la cuenta; el evento `ya` es el pitido largo del «¡A cavar!»:
alineando ese pitido con el de la grabación de cámara se sincroniza el video que se arme desde el acta.
**No silenciar el sonido** en la pantalla que se graba, para que el pitido quede en la grabación.

**Red:** `js/red.js` elige entre el **servicio de salas** (proyecto `salas-pokemon`, Cloudflare: la sala y la partida
quedan guardadas allá y si la pantalla principal o un jugador recargan, vuelven al mismo punto) y **PeerJS**
(respaldo, `?red=p2p`; el enlace del rival lo hereda). El servicio está en `wss://salas-pokemon.gutiterremoto.workers.dev` (`SALAS_URL`; vacía = PeerJS). Para probar contra el
servicio local: `?servidor=ws://127.0.0.1:8787` (el enlace del jugador lo hereda).

La pantalla principal es la autoridad: valida las respuestas y calcula los bloques; los jugadores sólo mandan
intenciones. Para jugar desde dos PC distintas, la pantalla principal y la del rival tienen que abrirse desde la
versión publicada (GitHub Pages): abiertas desde `localhost`, el enlace sólo sirve en la misma PC.

Código: `stage.js` (formato) · `world.js` (pozos) · `dig.js` · `medals.js` · `card.js` · `names.js` · `match.js` ·
`solo.js` · `versus.js` + `versus-save.js` (partida guardada) · `red.js` · `room-servidor.js` / `room-p2p.js` (sala) ·
`net-protocol.js` · `net-servidor.js` / `net-p2p.js` (invitado) · `acta.js` · `app.js`. `jugar.html` sólo redirige.

Créditos: PeerJS (MIT); retratos [PMDCollab/SpriteCollab](https://github.com/PMDCollab/SpriteCollab) (CC BY-NC 4.0);
popularidad [PokéTrends](https://poke-trends.com/methodology) (Google Trends, CC BY 4.0); datos de especies
Pokémon Showdown (MIT) y PokéAPI. Fuente Press Start 2P (OFL). Terreno, objetos, excavador y sonidos: propios.
Pokémon es marca de Nintendo / Game Freak / The Pokémon Company. Mecánica inspirada en Minellion de HydroMC.
