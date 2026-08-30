/**
 * dev-relay.js — DEV TOOL, not part of the shipped app.
 *
 * A zero-dependency, protocol-faithful mock of the Umbra desktop side so
 * app.html can be tested end-to-end without running the full umbra OS:
 *
 *   HTTP :9443  PwaServer (static PWA + REST: /api/pairing, /api/chat,
 *               /api/tasks, /api/devices, /api/voice/ptt, /api/consent…)
 *   WS   :9444  P2PConnectionManager (pair → paired, hello → welcome,
 *               then AES-256-GCM encrypted {type:'enc',enc} messages)
 *
 * The crypto is the real thing (ECDH P-256 → SHA-256 → AES-256-GCM,
 * {iv,tag,data,v:1} envelope) — identical to umbra's EncryptedChannel —
 * so app.html connects exactly as it would to a real desktop.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const ROOT = __dirname;
const WEB_PORT = 9443;
const SIGNAL_PORT = 9444;
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

// ── EncryptedChannel (faithful port of umbra's Node implementation) ──
function deriveSharedSecret(ownPrivateKey, peerPublicKeyPem) {
  const peer = crypto.createPublicKey(peerPublicKeyPem);
  return crypto.diffieHellman({ privateKey: ownPrivateKey, publicKey: peer });
}
class Channel {
  constructor(sharedSecret) {
    this.key = crypto.createHash('sha256').update(sharedSecret).digest();
  }
  encrypt(payload) {
    const plain = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: enc.toString('base64'), v: 1 };
  }
  decrypt(msg) {
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.key, Buffer.from(msg.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(msg.tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(msg.data, 'base64')), decipher.final()]).toString('utf8');
  }
}
const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const DESKTOP_PUBLIC_KEY_PEM = publicKey.export({ type: 'spki', format: 'pem' }).toString();
let nextSession = 1;
let sessionId = 'dev-' + Date.now();
let clients = 0;
let paired = 0;

function newPayload() {
  sessionId = 'dev-' + Date.now() + '-' + (nextSession++);
  return {
    sessionId,
    host: '127.0.0.1',
    port: SIGNAL_PORT,
    publicKeyPem: DESKTOP_PUBLIC_KEY_PEM,
    expiresAt: Date.now() + 5 * 60 * 1000,
    deviceId: 'umbra-devrelay'
  };
}

// ── tiny PNG generator for live-view frames (dev only) ──
function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let crc = -1;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  return (crc ^ -1) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function framePng() {
  const W = 640, H = 400;
  const px = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      // dark desktop background
      px[i] = 13; px[i + 1] = 16; px[i + 2] = 23; px[i + 3] = 255;
      // cyan progress bar along the bottom
      if (y > H - 14 && x < W * ((Date.now() / 1000) % 100) / 100) { px[i] = 0; px[i + 1] = 212; px[i + 2] = 255; }
      // violet "window" top-left
      if (x > 30 && x < 300 && y > 40 && y < 180) {
        if (y < 66) { px[i] = 29; px[i + 1] = 35; px[i + 2] = 48; }
        else if (y > 40 && y < 180) { px[i] = 20; px[i + 1] = 24; px[i + 2] = 33; }
      }
      // green "terminal" lines
      if (x > 40 && x < 290 && (y === 90 || y === 104 || y === 118)) { px[i] = 158; px[i + 1] = 206; px[i + 2] = 158; }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc(H * (W * 4 + 1));
  for (let y = 0; y < H; y++) {
    raw[y * (W * 4 + 1)] = 0;
    px.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

// ── raw WebSocket (RFC 6455, text frames only) ──
function wsAccept(key) { return crypto.createHash('sha1').update(key + WS_GUID).digest('base64'); }
function wsSend(socket, obj) {
  const payload = Buffer.from(JSON.stringify(obj));
  let header;
  if (payload.length < 126) header = Buffer.from([0x81, payload.length]);
  else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81; header[1] = 126; header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81; header[1] = 127; header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  socket.write(Buffer.concat([header, payload]));
}

// ── P2P connection manager (faithful to umbra's P2PConnectionManager) ──
function attachWs(socket) {
  let buf = Buffer.alloc(0);
  const client = { socket, deviceId: null, channel: null, subscribed: false, frameTimer: null };

  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const opcode = buf[0] & 0x0f;
      const masked = (buf[1] & 0x80) !== 0;
      let len = buf[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2); off = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2)); off = 10;
      }
      if (buf.length < off + (masked ? 4 : 0) + len) return;
      let payload = buf.subarray(off + (masked ? 4 : 0), off + (masked ? 4 : 0) + len);
      if (masked) {
        const mask = buf.subarray(off, off + 4);
        payload = Buffer.from(payload);
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      }
      buf = buf.subarray(off + (masked ? 4 : 0) + len);
      if (opcode === 0x8) { socket.end(); return; }
      if (opcode === 0x9) { wsSend(socket, { type: 'pong-frame' }); continue; } // ping → pong
      if (opcode === 0x1) handleMessage(client, payload.toString());
    }
  });
  socket.on('close', () => {
    if (client.frameTimer) clearInterval(client.frameTimer);
    clients = Math.max(0, clients - 1);
    if (client.channel) paired = Math.max(0, paired - 1);
  });
  socket.on('error', () => {});
  clients++;
}

function handleMessage(client, text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { return; }

  if (parsed.type === 'pair' && !client.channel) {
    try {
      const shared = deriveSharedSecret(privateKey, String(parsed.devicePublicKeyPem || ''));
      client.deviceId = 'device-' + crypto.randomBytes(6).toString('hex');
      client.channel = new Channel(shared);
      paired++;
      wsSend(client.socket, { type: 'paired', deviceId: client.deviceId, name: parsed.name || 'Phone' });
      console.log('PAIR ok:', client.deviceId);
      return;
    } catch (e) {
      wsSend(client.socket, { type: 'pair-failed', error: e.message });
      return;
    }
  }
  if (parsed.type === 'hello') {
    if (!client.channel) { wsSend(client.socket, { type: 'error', error: 'Device not paired' }); return; }
    wsSend(client.socket, {
      type: 'welcome',
      server: 'umbra-p2p',
      relayFps: 10,
      webrtc: false,
      stunServers: ['stun:stun.l.google.com:19302'],
      turnServers: []
    });
    return;
  }
  if (!client.channel || !parsed.enc) { wsSend(client.socket, { type: 'error', error: 'Not paired' }); return; }

  let inner;
  try { inner = JSON.parse(client.channel.decrypt(parsed.enc)); } catch (e) { return; }

  switch (inner.t) {
    case 'cmd':
      runCommand(client, inner);
      break;
    case 'frame': {
      const img = framePng().toString('base64');
      sendEnc(client, { t: 'frame', image: img, at: Date.now() });
      break;
    }
    case 'subscribe':
      client.subscribed = true;
      sendEnc(client, { t: 'subscribed', fps: 10 });
      if (!client.frameTimer) {
        client.frameTimer = setInterval(() => {
          if (!client.subscribed) { clearInterval(client.frameTimer); client.frameTimer = null; return; }
          sendEnc(client, { t: 'frame', image: framePng().toString('base64'), at: Date.now() });
        }, 100);
      }
      break;
    case 'unsubscribe':
      client.subscribed = false;
      break;
    case 'ping':
      sendEnc(client, { t: 'pong', at: Date.now() });
      break;
    case 'status':
      sendEnc(client, { t: 'status', status: getStatus() });
      break;
    default:
      sendEnc(client, { t: 'error', error: 'Unknown type: ' + inner.t });
  }
}

function sendEnc(client, payload) {
  if (!client.channel) return;
  try { wsSend(client.socket, { type: 'enc', enc: client.channel.encrypt(payload) }); } catch {}
}

function getStatus() {
  return { active: true, clients, pairedDevices: paired, stunServers: ['stun:stun.l.google.com:19302'], turnServers: [] };
}

function runCommand(client, msg) {
  const action = String(msg.action || '');
  const params = msg.params || {};
  const reqId = String(msg.reqId || '');
  let result;
  switch (action) {
    case 'status': result = JSON.stringify(getStatus()); break;
    case 'screenshot': result = 'Screenshot taken (' + framePng().length + ' bytes)'; break;
    case 'getSessions': result = JSON.stringify([{ id: 'sess-1', title: 'Dev relay session', created: Date.now() }]); break;
    case 'getMacros': result = '[]'; break;
    case 'getInfo': result = JSON.stringify({ title: 'Umbra Dev Relay', url: 'about:blank' }); break;
    case 'listTabs': result = JSON.stringify([]); break;
    case 'navigate': result = 'Navigated to ' + (params.url || '?'); break;
    case 'click': result = 'Clicked at (' + params.x + ',' + params.y + ')'; break;
    case 'submitTask': result = 'Task submitted: ' + (params.description || '').slice(0, 60); break;
    default: result = 'Dev relay handled action: ' + action;
  }
  console.log('CMD', action, '→', String(result).slice(0, 60));
  sendEnc(client, { t: 'result', reqId, ok: true, result });
}

// ── static + REST server on :9443 ──
const MIMES = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
  '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.zip': 'application/zip'
};
const webServer = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  const method = req.method || 'GET';

  const json = (code, body) => {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const readBody = () => new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString())); } catch { resolve({}); } });
  });

  // REST
  if (method === 'POST' && url === '/api/pairing') {
    const payload = newPayload();
    json(200, { payload, expiresInMs: payload.expiresAt - Date.now() });
    return;
  }
  if (method === 'POST' && url === '/api/chat') {
    readBody().then((b) => json(200, { dispatch: { taskId: 'dev-' + crypto.randomBytes(4).toString('hex'), target: 'dev-relay', message: b.message } }));
    return;
  }
  if (method === 'GET' && url === '/api/tasks') { json(200, { tasks: [] }); return; }
  if (method === 'GET' && url === '/api/devices') {
    json(200, { devices: { deviceLimit: 'unlimited', registered: [{ deviceId: 'device-1', name: 'Dev Relay', role: 'desktop', online: true }], plan: { name: 'Dev Relay', budgetUsd: Infinity } } });
    return;
  }
  if (method === 'GET' && url === '/api/voice/ptt') { json(200, { pushToTalk: { enabled: false, combo: '', capturing: false, micOk: false } }); return; }
  if (method === 'POST' && url === '/api/voice/ptt') {
    readBody().then((b) => json(200, { pushToTalk: { enabled: !!b.enabled, combo: b.combo || '', capturing: false, micOk: false } }));
    return;
  }
  if (url === '/api/consent') {
    if (method === 'GET') { json(200, { granted: [], armed: false }); return; }
    if (method === 'POST') { readBody().then(() => json(200, { result: 'granted' })); return; }
  }
  const taskCancel = url.match(/^\/api\/task\/([\w-]+)\/cancel$/);
  if (method === 'POST' && taskCancel) { json(200, { cancelled: taskCancel[1] }); return; }
  const taskRetry = url.match(/^\/api\/task\/([\w-]+)\/retry$/);
  if (method === 'POST' && taskRetry) { json(200, { retried: taskRetry[1] }); return; }
  if (method === 'GET' && url === '/health') { json(200, { ok: true, ...getStatus() }); return; }

  // WS upgrade
  if (req.headers.upgrade && String(req.headers.upgrade).toLowerCase() === 'websocket') {
    const key = req.headers['sec-websocket-key'];
    res.writeHead(101, { 'Upgrade': 'websocket', 'Connection': 'Upgrade', 'Sec-WebSocket-Accept': wsAccept(key) });
    attachWs(req.socket);
    return;
  }

  // static
  const fp = path.join(ROOT, url === '/' ? 'index.html' : url);
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIMES[path.extname(fp)] || 'text/plain', 'Cache-Control': 'no-store' });
    res.end(data);
  });
});

webServer.listen(WEB_PORT, () => console.log('Dev relay (PwaServer)  → http://localhost:' + WEB_PORT));
webServer.on('upgrade', (req, socket) => {
  // WS on the web server as well (same-origin auto-pair path uses it)
  if (String(req.headers.upgrade).toLowerCase() === 'websocket') {
    const key = req.headers['sec-websocket-key'];
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + wsAccept(key) + '\r\n\r\n');
    attachWs(socket);
  }
});
// Separate WS signaling listener on :9444 (like the real P2PConnectionManager)
const sigServer = http.createServer((req, res) => { res.writeHead(404); res.end(); });
sigServer.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + wsAccept(key) + '\r\n\r\n');
  attachWs(socket);
});
sigServer.listen(SIGNAL_PORT, () => console.log('Dev relay (P2P signaling) → ws://localhost:' + SIGNAL_PORT));
