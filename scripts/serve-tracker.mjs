import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = 5174;

const ROUTES = {
  '/': { file: path.join(ROOT, 'tracker', 'index.html'), type: 'text/html; charset=utf-8' },
  '/index.html': { file: path.join(ROOT, 'tracker', 'index.html'), type: 'text/html; charset=utf-8' },
  '/data/upd-osm.json': { file: path.join(ROOT, 'src', 'data', 'upd-osm.json'), type: 'application/json; charset=utf-8' },
  '/data/progressStatus.json': { file: path.join(ROOT, 'src', 'data', 'progressStatus.json'), type: 'application/json; charset=utf-8' }
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const entry = ROUTES[urlPath];
  if (!entry) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  fs.readFile(entry.file, (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Error reading ' + path.basename(entry.file));
      return;
    }
    res.writeHead(200, {
      'Content-Type': entry.type,
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`UP Diliman 2D Progress Tracker running at http://127.0.0.1:${PORT}/`);
});
