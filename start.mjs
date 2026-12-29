// Local launcher distributed in the standalone expedition ZIP. Node 22+, no packages.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const port = Number(process.env.CAJAS_PORT || process.env.SVG_WORKBENCH_PORT || 8794);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid player port.');
const files = new Set(JSON.parse(await readFile(new URL('./files.json', import.meta.url), 'utf8')));
const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css',
  js: 'text/javascript',
  mjs: 'text/javascript',
  gltf: 'model/gltf+json',
  json: 'application/json',
  bin: 'application/octet-stream',
  glb: 'model/gltf-binary',
  mp3: 'audio/mpeg',
  webp: 'image/webp',
  png: 'image/png',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  md: 'text/plain; charset=utf-8',
  txt: 'text/plain',
};
const home = '/experiments/flight/';
const atlas = '/docs/waterways/';
const server = createServer(async (req, res) => {
  if (req.method !== 'GET' || !['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)) {
    res.writeHead(403);
    res.end();
    return;
  }
  const { pathname, search } = new URL(req.url, 'http://127.0.0.1:' + port);
  if (['/', '/experiments', '/experiments/', '/experiments/flight'].includes(pathname)) {
    res.writeHead(302, { Location: home + search });
    res.end();
    return;
  }
  if (pathname === '/docs/waterways') {
    res.writeHead(302, { Location: atlas + search });
    res.end();
    return;
  }
  const file = [home, atlas].includes(pathname) ? pathname + 'index.html' : pathname;
  if (!files.has(file)) {
    res.writeHead(file === home + 'data/scenery.json' ? 204 : 404);
    res.end();
    return;
  }
  try {
    const data = await readFile(new URL('.' + file, import.meta.url));
    // Only the two local, read-only field walks may appear inside the game.
    const inPlayer = (file === home + 'botanical/index.html' || file === home + 'llaviucu/index.html')
      && new URLSearchParams(search).has('inPlayer');
    res.writeHead(200, {
      'Content-Type': types[file.slice(file.lastIndexOf('.') + 1)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'self'; connect-src 'self' blob:; img-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors " + (inPlayer ? "'self'" : "'none'"),
    });
    res.end(data);
  } catch {
    res.writeHead(file === home + 'data/scenery.json' ? 204 : 404);
    res.end();
  }
});
server.on('error', (err) => {
  console.error('Could not start the local player:', err.message);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => console.log('Cajas Flight World · http://127.0.0.1:' + port + home));
