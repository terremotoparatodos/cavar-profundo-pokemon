// Renderiza la repetición de un acta a video, cuadro por cuadro, con Chrome en segundo plano y reloj virtual
// (sale fluido aunque la PC esté ocupada). Sin dependencias: habla con Chrome por el protocolo de DevTools.
//
//   node scripts/render-acta.mjs --acta .cache/actas/x.json --out D:/Claude/cavar-reels/x [--orient vertical]
//        [--fps 30] [--max-seg N] [--desde-seg N] [--base http://localhost:5380] [--chrome "C:/Program Files/Google/Chrome/Application/chrome.exe"]
//
// Necesita el sitio servido en --base (p. ej. python -m http.server 5380). Deja:
//   <out>.mp4  video (sin audio) · <out>.wav  sonidos del juego (con los pitidos de la cuenta)
//   <out>.json duración y tramos del acta que se muestran (para cortar la grabación igual)
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const acta = arg('acta');
const out = arg('out');
if (!acta || !out) { console.error('Uso: --acta <json> --out <ruta sin extensión>'); process.exit(1); }
const orient = arg('orient', 'vertical');
const fps = Number(arg('fps', 30));
const base = arg('base', 'http://localhost:5380');
const chromePath = arg('chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe');
const [W, H] = orient === 'horizontal' ? [1920, 1080] : [1080, 1920];
const port = 9300 + Math.floor(Math.random() * 500);
const actaUrl = relative(resolve('.'), resolve(acta)).replace(/\\/g, '/');
const pageUrl = `${base}/repeticion.html?acta=${encodeURIComponent(actaUrl)}&orient=${orient}`;

const perfil = mkdtempSync(join(tmpdir(), 'render-acta-'));
const chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${perfil}`,
  `--window-size=${W},${H}`, '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-gpu-vsync', 'about:blank'],
{ stdio: 'ignore' });
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

async function conectar() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' });
      if (r.ok) return (await r.json()).webSocketDebuggerUrl;
    } catch (_) { /* todavía arrancando */ }
    await pausa(200);
  }
  throw new Error('Chrome no respondió');
}

let ws, seq = 0;
const pend = new Map(), oyentes = new Map();
const cdp = (method, params = {}) => new Promise((res, rej) => {
  const id = ++seq; pend.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params }));
});
const una = (evento) => new Promise((res) => oyentes.set(evento, res));
const evaluar = async (expr) => {
  const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

try {
  ws = new WebSocket(await conectar());
  await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { const p = pend.get(d.id); pend.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
    else if (d.method && oyentes.has(d.method)) { const f = oyentes.get(d.method); oyentes.delete(d.method); f(d.params); }
  };
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  const cargada = una('Page.loadEventFired');
  await cdp('Page.navigate', { url: pageUrl });
  await cargada;
  const info = await evaluar('window.__repe.listo');
  await pausa(500); // imágenes y fuentes
  const maxSeg = Number(arg('max-seg', 0)); // para probar: renderizar sólo los primeros N segundos
  const cuadros = Math.ceil(((maxSeg ? Math.min(maxSeg * 1000, info.duracionMs) : info.duracionMs) / 1000) * fps);
  console.log(`Acta ${info.seed} (${info.nombres.join(', ')}): ${(info.duracionMs / 1000).toFixed(1)} s → ${cuadros} cuadros`);

  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(fps), `${out}.mp4`],
  { stdio: ['pipe', 'inherit', 'inherit'] });

  // Reloj virtual: el tiempo de la página (JS, animaciones CSS, requestAnimationFrame) avanza sólo cuando lo pedimos.
  await cdp('Emulation.setVirtualTimePolicy', { policy: 'pause' });
  await evaluar('window.__repe.iniciar()');
  const paso = 1000 / fps;
  // --desde-seg N: avanzar sin capturar hasta N s (para rehacer sólo el final); el video empieza ahí.
  const desde = Number(arg('desde-seg', 0));
  let primero = 0;
  if (desde > 0) {
    primero = Math.round(desde * fps);
    for (let f = 0; f < primero; f += fps) {
      const vence = una('Emulation.virtualTimeBudgetExpired');
      await cdp('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: Math.min(fps, primero - f) * paso });
      await vence;
    }
  }
  const t0 = Date.now();
  for (let f = primero; f < cuadros; f++) {
    const vence = una('Emulation.virtualTimeBudgetExpired');
    await cdp('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: paso });
    await vence;
    const { data } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 93, captureBeyondViewport: false });
    if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
    if (f % (fps * 10) === 0) {
      const seg = (Date.now() - t0) / 1000;
      process.stdout.write(`  ${(f / fps).toFixed(0)} s de ${(cuadros / fps).toFixed(0)} · ${(f / Math.max(seg, 0.01)).toFixed(1)} cuadros/s\n`);
    }
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));

  await cdp('Emulation.setVirtualTimePolicy', { policy: 'advance' }); // el audio offline necesita reloj real
  const wav = await evaluar('window.__repe.audioWav()');
  writeFileSync(`${out}.wav`, Buffer.from(wav, 'base64'));
  writeFileSync(`${out}.json`, JSON.stringify({ ...info, fps, orient, acta }, null, 1));
  console.log(`Listo: ${out}.mp4 · .wav · .json (${((Date.now() - t0) / 60000).toFixed(1)} min)`);
} finally {
  try { ws && ws.close(); } catch (_) { /* */ }
  chrome.kill();
  await pausa(500);
  try { rmSync(perfil, { recursive: true, force: true }); } catch (_) { /* Chrome a veces tarda en soltar el perfil */ }
}
