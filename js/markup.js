// Estructura de la pantalla principal, compartida por index.html (vertical) y horizontal.html.
// Sólo texto fijo: lo dinámico se completa después con textContent.
document.getElementById('stage').innerHTML = `
  <div id="camara"></div>
  <div id="juego">
    <canvas id="mundo"></canvas>

    <div id="hud" class="oculto">
      <div id="hud-pregunta"></div>
      <div id="hud-capa"></div>
      <div id="hud-prof"><span id="prof">0</span> <small>bloques</small></div>
    </div>

    <div id="panel" class="oculto">
      <div id="consigna-n"></div>
      <div id="consigna"></div>
      <div id="consigna-sub">Cuanta menos gente lo diga, más hondo cavás</div>
      <div id="fila-respuesta">
        <input id="respuesta" autocomplete="off" spellcheck="false" placeholder="Escribí un Pokémon…">
        <button id="picar">Picar</button>
      </div>
      <ul id="sugerencias"></ul>
      <div id="reloj" class="reloj"><div id="reloj-barra" class="reloj-barra"></div><span id="reloj-num" class="reloj-num"></span></div>
      <div id="aviso"></div>
    </div>

    <div id="carta" class="carta oculto"></div>
    <button id="siguiente" class="oculto">Siguiente pregunta ▸</button>
    <div id="toast" class="oculto"></div>
    <div id="hotbar"></div>

    <div id="versus" class="oculto"></div>

    <div id="inicio" class="pantalla">
      <h1>¡CAVÁ<br> MÁS<br> HONDO!</h1>
      <p class="sub">7 preguntas Pokémon.<br> Cuanta menos gente diga tu respuesta,<br> más profundo cava tu pico.</p>
      <div class="tiers" id="tabla-tiers"></div>
      <div class="nivel">Nivel <button data-nivel="facil">Fácil</button><button data-nivel="dificil">Difícil</button></div>
      <div class="botones">
        <button id="empezar">Jugar solo</button>
        <button id="versus-btn">Versus en línea</button>
      </div>
      <p class="semilla">Partida n.º <span id="semilla-inicio"></span></p>
    </div>

    <div id="lobby" class="pantalla oculto">
      <h2>VERSUS</h2>
      <p class="sub">Cada uno entra desde su PC con este código:</p>
      <div id="lobby-codigo">·····</div>
      <div id="lobby-link"></div>
      <div id="lobby-estado"></div>
      <p id="lobby-aviso" class="oculto">Abierta desde esta PC (localhost): el enlace sólo sirve acá. Para jugar desde otra PC, abrí la versión publicada.</p>
      <label id="lobby-yo">Tu nombre <input id="lobby-nombre" maxlength="12" autocomplete="off" spellcheck="false" placeholder="Hasta 12 letras"></label>
      <ul id="lobby-lados"></ul>
      <div class="nivel">Nivel <button data-nivel="facil">Fácil</button><button data-nivel="dificil">Difícil</button></div>
      <div class="botones">
        <button id="lobby-empezar" disabled>Empezar</button>
        <button id="lobby-cerrar">Cerrar sala</button>
      </div>
    </div>

    <div id="unirse" class="pantalla oculto">
      <h2>VERSUS</h2>
      <p class="sub">Entrás a la sala <b id="unirse-codigo"></b></p>
      <label>Tu nombre <input id="unirse-nombre" maxlength="12" autocomplete="off" spellcheck="false" placeholder="Hasta 12 letras"></label>
      <button id="unirse-btn">Entrar</button>
      <p id="unirse-aviso" class="semilla"></p>
    </div>

    <div id="final" class="pantalla oculto">
      <h2 id="final-titulo"></h2>
      <div id="final-total"></div>
      <ol id="final-lista" class="final-lista"></ol>
      <div id="final-versus" class="oculto"></div>
      <div class="botones">
        <button id="otra">Jugar otra vez</button>
        <button id="acta-btn" class="oculto">Descargar acta</button>
      </div>
      <p class="semilla">Partida n.º <span id="semilla-final"></span></p>
    </div>

    <div id="red-estado" class="oculto"></div>
    <button id="mute" title="Sonido (M)">♪</button>
  </div>`;
