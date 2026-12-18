// Escenario y orientación: vertical 1080×1920 (reels) u horizontal 1920×1080 (YouTube), con franja de cámara arriba.
// La orientación la fija cada página: <html data-orient="vertical|horizontal">.
//   vertical:   cámara 640 px (como la franja de cámaras de los reels); zona segura de TikTok/Reels/Shorts.
//   horizontal: cámaras 1920×482 (como el Buscaminas y Letras).
// ?camara=0 → sin franja · ?camara=N → otra altura · ?guias=1 → zonas que tapan las apps (sólo vertical).
(() => {
  const params = new URLSearchParams(location.search);
  const orient = document.documentElement.dataset.orient === 'horizontal' ? 'horizontal' : 'vertical';
  const W = orient === 'horizontal' ? 1920 : 1080;
  const H = orient === 'horizontal' ? 1080 : 1920;
  const camDefault = orient === 'horizontal' ? 482 : 640;
  const CAM = params.has('camara') ? Math.max(0, Math.min(H - 500, Number(params.get('camara')) || 0)) : camDefault;
  const GH = H - CAM;
  const BS = orient === 'horizontal' ? 64 : 90; // tamaño de bloque en pantalla

  const stage = document.getElementById('stage');
  stage.classList.add(orient);
  stage.classList.toggle('con-camara', CAM > 0);
  stage.style.setProperty('--cam', `${CAM}px`);
  stage.style.width = `${W}px`;
  stage.style.height = `${H}px`;
  const canvas = document.getElementById('mundo');
  canvas.width = W;
  canvas.height = GH;

  const fit = () => {
    const s = Math.min(innerWidth / W, innerHeight / H);
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  };
  addEventListener('resize', fit);
  fit();

  if (params.get('guias') === '1' && orient === 'vertical') {
    const g = document.createElement('div');
    g.id = 'guias';
    g.innerHTML = '<div style="left:0;right:0;top:0;height:160px"><span>arriba · apps</span></div>'
      + '<div style="left:0;right:0;bottom:0;height:400px"><span>abajo · texto, usuario, música</span></div>'
      + '<div style="right:0;width:170px;top:860px;bottom:400px"><span>botones</span></div>';
    stage.append(g);
  }

  // Carriles del mundo (en coordenadas del área de juego). shaftX = centro del pozo; diggerY = pies del excavador.
  // En vertical todo lo importante queda arriba de y local 880 y a la izquierda de x 910 (zona segura).
  // n: cantidad de jugadores del versus (2 o 3).
  function lanes(mode, n = 2) {
    if (orient === 'vertical') {
      const dy = CAM ? Math.min(740, Math.round(GH * 0.62)) : 1080;
      if (mode === 'versus') {
        // Más abajo que en solo: arriba van la pregunta, los nombres y las cartas.
        const vy = CAM ? Math.min(800, Math.round(GH * 0.66)) : 1180;
        if (n === 3) { // tres pozos dentro de la zona segura (el de la derecha llega al borde, su interfaz no)
          return [{ x: 0, w: 303, shaftX: 152, diggerY: vy, char: 'rojo' },
            { x: 303, w: 303, shaftX: 455, diggerY: vy, char: 'misty' },
            { x: 606, w: 474, shaftX: 758, diggerY: vy, char: 'azul' }];
        }
        return [{ x: 0, w: 540, shaftX: 270, diggerY: vy, char: 'rojo' },
          { x: 540, w: 540, shaftX: 790, diggerY: vy, char: 'misty' }];
      }
      return [{ x: 0, w: 1080, shaftX: 495, diggerY: dy, char: 'rojo' }];
    }
    const dy = Math.round(GH * 0.72);
    if (mode === 'versus' && n === 3) { // tres pozos a la izquierda, pregunta en la columna de la derecha
      return [{ x: 0, w: 480, shaftX: 240, diggerY: dy, char: 'rojo' },
        { x: 480, w: 480, shaftX: 720, diggerY: dy, char: 'misty' },
        { x: 960, w: 480, shaftX: 1200, diggerY: dy, char: 'azul' }];
    }
    if (mode === 'versus') {
      return [{ x: 0, w: 660, shaftX: 330, diggerY: dy, char: 'rojo' },
        { x: 1260, w: 660, shaftX: 1590, diggerY: dy, char: 'misty' }];
    }
    return [{ x: 0, w: 1920, shaftX: 1410, diggerY: dy, char: 'rojo' }];
  }

  // Tamaño de bloque del versus según la cantidad de pozos.
  const bsVersus = (n) => (n === 3 ? (orient === 'horizontal' ? 56 : 64) : BS);
  window.STAGE = { orient, W, H, CAM, GH, BS, params, lanes, bsVersus };
})();
