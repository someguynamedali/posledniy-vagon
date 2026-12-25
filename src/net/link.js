// Связь по локальной сети. Комнату держит сервер внутри приложения хозяина (android/…/Room.java), интернет не нужен.
// Сообщение — короткий JSON. «~» в начале помечает снимок мира: устаревший снимок сервер заменяет свежим и не копит очередь.
// Голос идёт отдельными двоичными сообщениями: говорящий отправляет кусочек один раз, сервер комнаты приписывает его номер и раздаёт остальным.
// При затруднениях со связью голос выбрасывается, а не копится. «!p» — проверка, что соединение живо.
export const PROTO = 3, PORT = 41041; // версия обмена: телефоны с разными версиями игры не соединяются
// Сервер комнат в интернете: страница, открытая с него, берёт свой адрес, приложение и файл — адрес из online.json при сборке
export const cloud = () => window.__cloud || (window.LastWagonCloud ? location.origin : typeof ONLINE === 'string' ? ONLINE : ''), CODE = /^\d{6}$/, INVITE = /^(\d{6})([0-9a-f]{4})?$/;
const wss = () => cloud().replace(/^http/, 'ws');
export const native = () => window.LastWagonNet || null; // есть только в приложении: обычная страница слушать порт не умеет
const parse = s => { try { return JSON.parse(s); } catch { return null; } };

// Проверка соединения раз в две секунды. После долгой остановки страницы (загрузка, свёрнутая игра) тишина ничего не значит: отсчёт начинается заново
const pulse = (l, w, fn) => { let t = performance.now(); const id = setInterval(() => { const n = performance.now(); if (l.ws !== w) return clearInterval(id); if (n - t > 4500) l.heard = l.spoke = n; t = n; if (w.readyState === 1) fn(); }, 2000); return id; };

// Голос по одному соединению: туда — кусочек, обратно — номер говорящего и кусочек
// «!cКОДпричина» — сервер прощается: сам код закрытия по дороге может потеряться
const told = (w, m) => { if (typeof m !== 'string' || !m.startsWith('!c')) return false; const f = w.onclose; w.onclose = w.onmessage = null; try { w.close(); } catch { } f?.({ code: +m.slice(2, 6), reason: m.slice(6) }); return true; };
const speech = (l, s) => { if (!l.ok || l.ws.bufferedAmount > 24000) return false; l.ws.send(s); return true; }, heard = (l, d) => { const b = new Uint8Array(d); if (b.length > 1) l.on.voice?.(b[0], b.subarray(1)); };
export class HostLink {
  constructor(on) { this.on = on; this.ws = null; this.dead = false; this.sent = 0; this.t = 0; }
  start(max) { this.max = max; const r = parse(native().start(max)) || { error: 'Приложение не ответило' }; if (r.error) return r; this.info = r; this.connect(); return r; }
  connect() {
    if (this.dead) return; const s = parse(native().info()); if (!s?.open) { const r = parse(native().start(this.max)); if (!r || r.error) { setTimeout(() => this.connect(), 1500); return; } this.info = r; this.on.addr?.(r); this.on.fresh?.(true); } else this.info = s;
    const w = this.ws = new WebSocket(`ws://127.0.0.1:${this.info.port}/ws?host=${this.info.key}`);
    w.binaryType = 'arraybuffer'; w.onmessage = e => this.take(e.data);
    w.onclose = () => { if (this.ws !== w) return; this.up = false; this.on.down?.(); if (!this.dead) setTimeout(() => this.connect(), 800); };
  }
  take(m) { this.heard = performance.now(); if (typeof m !== 'string') return heard(this, m); if (m[0] === '!') { if (m.startsWith('!you')) { this.up = true; this.on.up?.(); } else if (m[1] === '+') this.on.join?.(+m.slice(2)); else if (m[1] === '-') this.on.leave?.(+m.slice(2)); return; } const o = parse(m.slice(1)); if (o) this.on.msg(+m[0], o); }
  get ok() { return this.ws?.readyState === 1; }
  // to: 0 — всем гостям, иначе номер гостя
  send(to, o) { if (this.ok) { const s = to + JSON.stringify(o); this.sent += s.length; this.t = performance.now(); this.ws.send(s); } }
  voice(s) { return speech(this, s); }
  // Номер игрока для сервера: до этого соединение голос не слышит и не передаёт
  name(id, k) { if (this.ok) this.ws.send('!k' + id + k); }
  snap(o) { if (this.ok) { const s = '0~' + JSON.stringify(o); this.sent += s.length; this.t = performance.now(); this.ws.send(s); } }
  kick(id) { if (this.ok) this.ws.send('!x' + id); }
  about(o) { if (this.ok) this.ws.send('!i' + JSON.stringify(o)); }
  stop() { this.dead = true; const w = this.ws; this.ws = null; setTimeout(() => { try { w?.close(); } catch { } try { native()?.stop(); } catch { } }, 250); } // прощальное сообщение успевает уйти
}

// То же для комнаты на сервере в интернете. После обрыва хозяин возвращается в свою комнату по коду и ключу
export class CloudHost extends HostLink {
  start(max) { this.max = max; this.t0 = performance.now(); this.connect(); }
  connect() {
    if (this.dead || this.rest) return; const w = this.ws = new WebSocket(`${wss()}/ws?make=${this.max}${this.code ? `&room=${this.code}&key=${this.key}` : ''}`), T = setTimeout(() => { if (w.readyState === 0) w.close(); }, 40000);
    w.binaryType = 'arraybuffer'; w.onmessage = e => { const m = e.data; if (told(w, m)) return; if (typeof m === 'string' && m.startsWith('!room ')) { let anew; [, this.code, this.key, this.tag, anew] = m.split(' '); this.on.addr?.(); if (anew === '1') this.on.fresh?.(true); } else this.take(m); };
    clearInterval(this.pt); this.heard = performance.now(); this.pt = pulse(this, w, () => { if (performance.now() - this.heard > 8000) this.lose(w); else w.send('!p'); });
    w.onclose = e => { clearTimeout(T); clearInterval(this.pt); if (this.ws !== w) return; const was = this.up; this.up = false; if (was) this.on.down?.(); if (this.dead) return; if (e.code === 4001 || e.code === 4008 || e.code === 4009 || !this.code && performance.now() - this.t0 > 75000) { this.dead = true; this.on.fail?.(e.code); return; } setTimeout(() => { if (this.ws === w) this.connect(); }, 1200); };
  }
  // Сеть пропала молча: браузер узнаёт об этом нескоро, поэтому соединение считается потерянным по тишине
  lose(w = this.ws) { const f = w?.onclose; if (!f) return; w.onclose = w.onmessage = null; try { w.close(); } catch { } f({ code: 0 }); }
  again() { this.rest = false; const w = this.ws; if (w) { w.onclose = w.onmessage = null; try { w.close(); } catch { } } this.connect(); }
  stop() { this.dead = true; const w = this.ws; this.ws = null; try { if (w?.readyState === 1) w.send('!q'); } catch { } setTimeout(() => { try { w?.close(); } catch { } }, 400); }
}

export class GuestLink {
  constructor(at, on, tag = '') { this.at = at; this.on = on; this.tag = tag; this.id = 0; this.heard = this.spoke = 0; this.got = 0; this.connect(); }
  connect() {
    const web = CODE.test(this.at), w = this.ws = new WebSocket(web ? `${wss()}/ws?code=${this.at}${this.tag && '&tag=' + this.tag}` : `ws://${this.at}/ws`); this.id = 0; clearTimeout(this.wt); this.wt = setTimeout(() => { if (w.readyState === 0) { w.onclose = null; try { w.close(); } catch { } if (this.ws === w) this.on.close(0); } }, web ? 40000 : 5000); /* бесплатный сервер может просыпаться почти минуту */
    w.binaryType = 'arraybuffer'; w.onmessage = e => { const m = e.data; if (told(w, m)) return; this.heard = performance.now(); if (typeof m !== 'string') { this.got += m.byteLength; return heard(this, m); } this.got += m.length; if (!m.startsWith('!p')) this.spoke = this.heard; // отклик сервера не значит, что жив хозяин
      if (m[0] === '!') { if (m.startsWith('!you')) { this.id = +m.slice(5); clearTimeout(this.wt); this.on.open(this.id); } else if (m.startsWith('!h')) this.on.host?.(m[2] === '+'); return; } const o = parse(m[0] === '~' ? m.slice(1) : m); if (o) this.on.msg(o, m[0] === '~'); };
    this.heard = this.spoke = performance.now(); clearInterval(this.pt); this.pt = pulse(this, w, () => { if (performance.now() - this.heard > 9000) { w.onclose = w.onmessage = null; try { w.close(); } catch { } this.ws = null; this.on.close(0); } else w.send('!p'); });
    w.onclose = e => { clearTimeout(this.wt); if (this.ws === w) { this.ws = null; this.on.close(e.code, e.reason); } };
  }
  get ok() { return this.ws?.readyState === 1; }
  send(o) { if (this.ok) this.ws.send(JSON.stringify(o)); }
  voice(s) { return speech(this, s); }
  close() { const w = this.ws; this.ws = null; clearTimeout(this.wt); clearInterval(this.pt); try { w?.close(); } catch { } }
}
// Адрес, набранный руками: «192.168.1.5», с портом, со ссылкой целиком
export function address(s) { const m = /^\s*(?:https?:\/\/|ws:\/\/)?((?:\d{1,3}\.){3}\d{1,3}|localhost)(?::(\d{2,5}))?(?:\/.*)?\s*$/i.exec(s || ''); if (!m || m[1] !== 'localhost' && m[1].split('.').some(v => +v > 255)) return ''; return `${m[1]}:${m[2] || PORT}`; }
