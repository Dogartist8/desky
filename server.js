// Relay server: run on any public host (put Caddy/nginx in front for HTTPS/WSS)
// npm i ws && node server.js
const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const rooms = new Map();
const srv = http.createServer((q, r) => {
  if (q.url.split('?')[0] === '/') {
    r.writeHead(200, { 'Content-Type': 'text/html' });
    fs.createReadStream(path.join(__dirname, 'viewer.html')).pipe(r);
  } else { r.writeHead(404); r.end(); }
});
const wss = new WebSocketServer({ server: srv, maxPayload: 16 << 20 });
wss.on('connection', (ws, req) => {
  const u = new URL(req.url, 'http://x');
  const role = u.pathname.slice(1), code = u.searchParams.get('code') || '';
  if (code.length < 8) return ws.close();
  let room = rooms.get(code);
  if (role === 'host') {
    if (room && room.host) return ws.close();
    room = room || { host: null, viewers: new Set() };
    room.host = ws; rooms.set(code, room);
    ws.on('message', (d, bin) => {
      if (!bin) return;
      const key = d[0] === 1;
      for (const v of room.viewers) {
        if (v.bufferedAmount > 2e6) v.needKey = true;   // slow viewer: drop until next keyframe
        if (v.needKey && !key) continue;
        v.needKey = false; v.send(d, { binary: true });
      }
    });
    ws.on('close', () => { room.viewers.forEach(v => v.close()); rooms.delete(code); });
  } else if (role === 'view') {
    if (!room || !room.host) return ws.close(4004, 'no host');
    ws.needKey = true; room.viewers.add(ws);
    ws.on('message', (d, bin) => { if (!bin && room.host.readyState === 1) room.host.send(d.toString()); });
    ws.on('close', () => room.viewers.delete(ws));
  } else ws.close();
});
srv.listen(process.env.PORT || 8080, () => console.log('relay on', process.env.PORT || 8080));
