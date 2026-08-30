const http = require('http');
const fs = require('fs');
const path = require('path');

const mimes = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json',
  '.zip': 'application/zip',
};

const ROOT = __dirname;

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const fp = path.join(ROOT, url === '/' ? 'index.html' : url);
  fs.readFile(fp, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': mimes[path.extname(fp)] || 'text/plain' });
    res.end(data);
  });
}).listen(3001, () => {
  console.log('Landing page live at http://localhost:3001');
});
