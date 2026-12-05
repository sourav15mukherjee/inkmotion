// Tiny static server rooted at the kit folder. Scenes, runtime, fonts and audio are all served from here.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, listVideos } from './util.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8',
};

export function startServer(port = 0) {
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      let p = decodeURIComponent(url.pathname);
      if (p === '/') {
        const v = listVideos();
        res.writeHead(302, { location: `/engine/runtime/stage.html${v.length ? `?video=${v[v.length - 1]}` : ''}` });
        return res.end();
      }
      if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
      if (p === '/__videos') {
        res.writeHead(200, { 'content-type': MIME['.json'] });
        return res.end(JSON.stringify(listVideos()));
      }
      if (p.startsWith('/__icon/')) {   // icon probe: 204 instead of 404 so missing names stay quiet
        const f = path.join(ROOT, 'node_modules', 'lucide-static', 'icons', path.basename(p).replace(/[^a-z0-9-]/gi, '') + '.svg');
        if (!fs.existsSync(f)) { res.writeHead(204); return res.end(); }
        res.writeHead(200, { 'content-type': MIME['.svg'], 'cache-control': 'max-age=3600' });
        return fs.createReadStream(f).pipe(res);
      }
      const file = path.normalize(path.join(ROOT, p));
      if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end('forbidden'); }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
      const stat = fs.statSync(file);
      const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
      const headers = { 'content-type': type, 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
      const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
      if (range) {
        const start = range[1] ? parseInt(range[1], 10) : 0;
        const end = range[2] ? Math.min(parseInt(range[2], 10), stat.size - 1) : stat.size - 1;
        res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${stat.size}`, 'content-length': end - start + 1 });
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, { ...headers, 'content-length': stat.size });
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      res.writeHead(500); res.end(String(e));
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const { port: actual } = server.address();
      resolve({ port: actual, url: `http://127.0.0.1:${actual}`, close: () => new Promise((r) => server.close(r)) });
    });
  });
}
