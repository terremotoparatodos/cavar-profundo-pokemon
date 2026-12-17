/* Protocolo de la sala en línea (versus). Mismo esquema que Letras Pokémon: PeerJS (WebRTC).
   El servidor público de PeerJS sólo presenta a los dispositivos; los mensajes viajan entre ellos.

   Autoridad: la pantalla principal (index.html / horizontal.html, la que se graba) guarda la partida,
   valida cada respuesta y calcula los bloques. Las PC de los jugadores (jugar.html) sólo mandan
   intenciones y muestran lo que reciben. Nunca se manda la respuesta de un jugador al otro antes de revelarla.

   Jugador → pantalla principal
     { t:'join', token, name }   ocupar o recuperar un lado (0 = izquierda, 1 = derecha)
     { t:'answer', text }        responder la pregunta actual
     { t:'typing', text }        lo que está escribiendo (sólo se usa si se termina el tiempo)
     { t:'ping' }                latido
   Pantalla principal → jugador
     { t:'state', ... }          foto de la partida para ese jugador (ver versus.js → stateFor)
     { t:'note', ok, msg }       respuesta a un 'answer' (aceptada o por qué no)
     { t:'error', msg } · { t:'pong' }
*/
(() => {
  const ROOM_PREFIX = 'cavar-pokemon-v1-';
  const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin 0/O ni 1/I/L
  const CODE_LENGTH = 5;
  const MAX_DEVICE_CHARS = 2000;
  const MAX_STATE_CHARS = 60000;
  const MAX_TEXT = 40;
  const MAX_NAME = 12;
  const PING_MS = 2000;
  const DEAD_MS = 8000;

  const randomInts = (n) => Array.from(crypto.getRandomValues(new Uint32Array(n)));
  const newRoomCode = () => randomInts(CODE_LENGTH).map((v) => CODE_CHARS[v % CODE_CHARS.length]).join('');
  function normalizeCode(text) {
    const clean = String(text || '').toUpperCase().split('').filter((ch) => CODE_CHARS.includes(ch)).join('');
    return clean.length === CODE_LENGTH ? clean : null;
  }
  const newToken = () => randomInts(4).map((v) => v.toString(36).padStart(7, '0')).join('');
  const isToken = (t) => typeof t === 'string' && /^[a-z0-9]{8,64}$/.test(t);
  const cleanText = (t) => (typeof t === 'string' ? t.slice(0, MAX_TEXT) : '');
  // Nombre visible: sin caracteres de control, recortado y en mayúsculas.
  const cleanName = (t) => (typeof t === 'string' ? t.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, MAX_NAME).toUpperCase() : '');

  function isMessage(msg, fromHost) {
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return false;
    try { return JSON.stringify(msg).length <= (fromHost ? MAX_STATE_CHARS : MAX_DEVICE_CHARS); } catch (_) { return false; }
  }

  // Enlace del rival: la misma pantalla (vertical u horizontal) en modo invitado.
  function playerUrl(code) {
    const url = new URL(location.href);
    url.search = `?sala=${code}${window.RED ? RED.extraLink() : ''}`;
    url.hash = '';
    return url.toString();
  }

  window.NET = { ROOM_PREFIX, CODE_LENGTH, MAX_NAME, PING_MS, DEAD_MS, newRoomCode, normalizeCode, newToken, isToken,
    cleanText, cleanName, isMessage, playerUrl };
})();
