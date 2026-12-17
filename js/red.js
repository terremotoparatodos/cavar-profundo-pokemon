// Elige cómo se conecta el versus:
//   servidor (recomendado): el servicio de salas (Proyectos/salas-pokemon, Cloudflare). La sala y la partida
//                           quedan guardadas allá: si alguien recarga, vuelve al mismo punto.
//   p2p (respaldo):         PeerJS directo entre las PC, como Letras. Se usa con ?red=p2p o si no hay servidor.
// ?servidor=ws://127.0.0.1:8787 → probar contra el servicio local (sólo se aceptan direcciones conocidas).
(() => {
  // Dirección del servicio publicado (vacía = el sitio usa PeerJS).
  const SALAS_URL = 'wss://salas-pokemon.gutiterremoto.workers.dev';
  const JUEGO = 'cavar-pokemon';

  const params = new URLSearchParams(location.search);
  // Sólo servidores propios: el local para probar o un *.workers.dev con wss (que un enlace no pueda mandar
  // los nombres y respuestas de los jugadores a cualquier lado).
  const valido = (u) => /^ws:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(u) || /^wss:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.workers\.dev$/.test(u);
  const pedido = (params.get('servidor') || '').replace(/\/$/, '');
  const servidor = params.get('red') === 'p2p' ? '' : (valido(pedido) ? pedido : SALAS_URL);
  const modo = servidor ? 'servidor' : 'p2p';

  window.RED = {
    modo,
    JUEGO,
    urlSala: (code) => `${servidor}/salas/${JUEGO}/${code}`,
    // Lo que hay que sumar al enlace del jugador para que use la misma red que la pantalla principal.
    extraLink: () => (modo === 'p2p' && SALAS_URL ? '&red=p2p' : (pedido && valido(pedido) && modo === 'servidor' ? `&servidor=${encodeURIComponent(pedido)}` : '')),
  };
  window.ROOM = modo === 'servidor' ? window.ROOM_SRV : window.ROOM_P2P;
  window.NETCLIENT = modo === 'servidor' ? window.NETCLIENT_SRV : window.NETCLIENT_P2P;
})();
