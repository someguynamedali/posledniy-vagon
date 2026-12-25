// Сервер комнат для игры через интернет. Раздаёт страницу с игрой и пересылает сообщения между хозяином и гостями.
// Мир по-прежнему ведёт устройство хозяина: сервер об игре ничего не знает и ничего не хранит на диске.
// Обмен тот же, что у комнаты внутри APK (android/…/Room.java); добавлены код комнаты и ключ хозяина.
//   /ws?make=2              хозяин открывает комнату      → «!room КОД КЛЮЧ», «!you 0»
//   /ws?room=КОД&key=КЛЮЧ&make=2   он же возвращается после обрыва, даже если сервер перезапускался
//   /ws?code=КОД            гость                         → «!you N»
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { gzipSync, brotliCompressSync, constants as Z } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const E = process.env, num = (k, d) => Number(E[k]) || d;
const PORT = num('PORT', 8080), ROOMS = num('MAX_ROOMS', 200), WAIT = num('HOST_WAIT_MS', 180000), QUIET = num('QUIET_MS', 20000), PING = num('PING_MS', 5000), PER_IP = num('PER_IP', 24);
const GUEST_MAX = 64 << 10, HOST_MAX = 2 << 20, QUEUE = 4 << 20, STALE = 24 << 10, CODE = /^\d{6}$/, KEY = /^[0-9a-f]{32}$/;

// ---------- Страница ----------
// Метка говорит игре, что она открыта с сервера комнат и адрес сервера — это адрес самой страницы
const html = Buffer.from(readFileSync(E.PAGE || fileURLToPath(new URL('../dist/index.html', import.meta.url)), 'utf8').replace('</title>', '</title><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-180.png"><link rel="icon" href="/icon-180.png">').replace('<script>', "<script>window.LastWagonCloud=1;try{navigator.serviceWorker&&navigator.serviceWorker.register('/sw.js').catch(function(){})}catch(e){}"));
// Чтобы игру можно было поставить на экран «Домой» на iPhone и из браузера Android
const here = f => readFileSync(new URL(f, import.meta.url)), FILES = {
  '/sw.js': ['text/javascript; charset=utf-8', here('sw.js')], '/icon-180.png': ['image/png', here('icon-180.png')], '/icon-512.png': ['image/png', here('icon-512.png')],
  '/manifest.webmanifest': ['application/manifest+json; charset=utf-8', Buffer.from(JSON.stringify({ name: 'Последний вагон', short_name: 'Последний вагон', lang: 'ru', start_url: '/', scope: '/', display: 'fullscreen', orientation: 'landscape', background_color: '#0a1013', theme_color: '#0a1013', icons: [180, 512].map(s => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png' })) }))],
};
const page = { '': html, gzip: gzipSync(html, { level: 9 }), br: brotliCompressSync(html, { params: { [Z.BROTLI_PARAM_QUALITY]: 9 } }) }, tag = createHash('sha256').update(html).digest('hex').slice(0, 16);
const server = http.createServer((q, r) => {
  const path = (q.url || '/').split('?')[0], end = (s, h, b) => { r.writeHead(s, { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...h }); r.end(q.method === 'HEAD' ? undefined : b); };
  if (q.method !== 'GET' && q.method !== 'HEAD') return end(405, {}, ''); if (path === '/health') return end(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }, 'ok');
  if (Object.hasOwn(FILES, path)) return end(200, { 'Content-Type': FILES[path][0], 'Cache-Control': 'no-cache', 'Content-Length': FILES[path][1].length }, FILES[path][1]);
  if (path !== '/' && path !== '/index.html') return end(404, { 'Content-Type': 'text/plain' }, '');
  const a = String(q.headers['accept-encoding'] || ''), c = /\bbr\b/.test(a) ? 'br' : /\bgzip\b/.test(a) ? 'gzip' : '', et = `"${tag}${c}"`, h = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ETag: et, Vary: 'Accept-Encoding' };
  if (q.headers['if-none-match'] === et) return end(304, h, ''); end(200, { ...h, ...(c && { 'Content-Encoding': c }), 'Content-Length': page[c].length }, page[c]);
});

// ---------- Комнаты ----------
const rooms = new Map(), ips = new Map(), bad = new Map();
// За посредником хостинга настоящий адрес приходит в заголовке. Он нужен только для ограничений и нигде не записывается
const ipOf = q => E.TRUST_PROXY ? String(q.headers['cf-connecting-ip'] || q.headers['x-forwarded-for'] || q.socket.remoteAddress).split(',')[0].trim() : q.socket.remoteAddress;
const put = (w, m) => { if (w?.readyState !== 1) return; if (w.bufferedAmount > QUEUE) { w.terminate(); return; } w.send(m); };
const each = (R, f) => { for (let i = 1; i <= R.max; i++) if (R.g[i]) f(R.g[i], i); };
const make = (code, key, max) => { const R = { code, key, max, host: null, g: [], locked: false, t: null }; rooms.set(code, R); return R; };
const shut = R => { clearTimeout(R.t); if (rooms.get(R.code) === R) rooms.delete(R.code); each(R, w => w.close(4001)); R.host?.close(4001); R.host = null; };
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
// Подбор чужого кода: после двадцати промахов за минуту адрес ждёт
const miss = ip => { const b = bad.get(ip) || { n: 0, t: Date.now() }; b.n++; bad.set(ip, b); }, blocked = ip => { const b = bad.get(ip); if (b && Date.now() - b.t > 60000) { bad.delete(ip); return false; } return !!b && b.n >= 20; };

const wss = new WebSocketServer({ noServer: true, maxPayload: HOST_MAX, perMessageDeflate: false });
server.on('upgrade', (q, s, head) => {
  s.on('error', () => { }); const u = new URL(q.url || '/', 'http://x'), ip = ipOf(q); if (u.pathname !== '/ws' || (ips.get(ip) || 0) >= PER_IP) { s.end('HTTP/1.1 ' + (u.pathname === '/ws' ? '429 Too Many Requests' : '404 Not Found') + '\r\nConnection: close\r\n\r\n'); return; }
  wss.handleUpgrade(q, s, head, w => { ips.set(ip, (ips.get(ip) || 0) + 1); w.heard = Date.now(); w.n = 0; w.b = 0; w.on('close', () => { const n = ips.get(ip) - 1; n > 0 ? ips.set(ip, n) : ips.delete(ip); }); w.on('error', () => { }); w.on('pong', () => { w.heard = Date.now(); }); const P = u.searchParams; P.has('code') ? guest(w, P.get('code'), ip) : host(w, P, ip); });
});

function host(w, P, ip) {
  const code = P.get('room') || '', key = P.get('key') || '', max = Math.max(1, Math.min(5, P.get('make') | 0 || 2)); let R = null;
  if (code) { if (!CODE.test(code) || !KEY.test(key) || blocked(ip)) return w.close(4008); R = rooms.get(code); if (R && !same(R.key, key)) { miss(ip); return w.close(4008); } }
  if (!R) { if (rooms.size >= ROOMS) return w.close(4009); let c = code; while (!c || !code && rooms.has(c)) c = String(randomInt(0, 1e6)).padStart(6, '0'); R = make(c, key || randomBytes(16).toString('hex'), max); }
  const old = R.host; R.host = w; clearTimeout(R.t); old?.close(4002); put(w, `!room ${R.code} ${R.key}`); put(w, '!you 0'); each(R, (g, i) => { put(w, '!+' + i); put(g, '!h+'); });
  w.on('message', (d, bin) => {
    w.heard = Date.now(); if (bin || !rate(w, d.length, 150, 400 << 10) || R.host !== w) return; const m = d.toString(); if (m.length < 2) return;
    if (m[0] === '!') { if (m === '!p') put(w, '!p'); else if (m[1] === 'x') R.g[+m[2]]?.close(4006); else if (m === '!l1') R.locked = true; else if (m === '!l0') R.locked = false; else if (m === '!q') shut(R); return; }
    const to = m.charCodeAt(0) - 48, body = m.slice(1), vol = body[0] === '~' || body[0] === '^', one = g => { if (g && !(vol && g.bufferedAmount > STALE)) put(g, body); }; // отставшему гостю старые снимки мира не копятся
    if (to === 0) each(R, one); else if (to > 0 && to <= R.max) one(R.g[to]);
  });
  w.on('close', () => { if (R.host !== w) return; R.host = null; each(R, g => put(g, '!h-')); R.t = setTimeout(() => shut(R), WAIT); });
}

function guest(w, code, ip) {
  if (blocked(ip)) return w.close(4010); const R = CODE.test(code) ? rooms.get(code) : null; if (!R) { miss(ip); return w.close(4007); } if (!R.host) return w.close(4003); if (R.locked) return w.close(4004);
  let i = 1; while (i <= R.max && R.g[i]) i++; if (i > R.max) return w.close(4005); R.g[i] = w; put(w, '!you ' + i); put(R.host, '!+' + i);
  w.on('message', (d, bin) => { w.heard = Date.now(); if (bin || d.length > GUEST_MAX || !rate(w, d.length, 120, 60 << 10)) return; if (R.g[i] !== w) return; const m = d.toString(); if (m === '!p') return put(w, '!p'); if (m[0] === '^' && R.host?.bufferedAmount > STALE) return; put(R.host, i + m); });
  w.on('close', () => { if (R.g[i] !== w) return; R.g[i] = null; put(R.host, '!-' + i); });
}
// Средний поток за пять секунд; кратковременный всплеск после обрыва допустим
function rate(w, bytes, perSec, bytesPerSec) { w.n++; w.b += bytes; if (w.n < perSec * 5 && w.b < bytesPerSec * 5 + HOST_MAX) return true; w.close(4011); return false; }

let k = 0; setInterval(() => { const t = Date.now(); k++; for (const w of wss.clients) { if (t - w.heard > QUIET) w.terminate(); else if (w.readyState === 1) w.ping(); if (k % Math.max(1, Math.round(5000 / PING)) === 0) w.n = w.b = 0; } for (const [i, b] of bad) if (t - b.t > 60000) bad.delete(i); }, PING);
server.headersTimeout = 10000; server.requestTimeout = 20000; server.listen(PORT, E.HOST || '0.0.0.0', () => console.log('Сервер комнат: порт', server.address().port, 'страница', (html.length / 1024 | 0) + ' КБ, сжатая', (page.br.length / 1024 | 0) + ' КБ'));
// Хостинг перезапускает сервер при обновлении: игроки переподключатся сами, комнату восстановит ключ хозяина
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { for (const w of wss.clients) w.close(1012); server.close(); setTimeout(() => process.exit(0), 800); });
