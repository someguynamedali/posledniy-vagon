// Какой режим совместной игры сейчас возможен. Правило одно: есть интернет — только онлайн; интернета нет, но есть общая сеть — только локально;
// нет ни того ни другого — одиночная игра. Значку Wi-Fi и navigator.onLine не верим: проверяем настоящими запросами с ограниченным ожиданием.
// Неисправный сервер — это не отсутствие интернета: тогда показываем ошибку и ждём «Повторить», а на локальную игру сами не переходим.
import { cloud, native } from './link.js';
const wait = ms => new Promise(r => setTimeout(r, ms)), now = () => performance.now(), parse = s => { try { return JSON.parse(s); } catch { return null; } };
// Небольшие адреса, которые отвечают пустотой. Достаточно одного ответа: любой из них может быть закрыт в вашей стране или сети
const PROBES = ['https://www.gstatic.com/generate_204', 'https://cp.cloudflare.com/generate_204', 'https://ya.ru/favicon.ico'];
const FAST = 4500, WAKE = 65000; // бесплатный сервер после простоя просыпается почти минуту
async function ask(url, ms, o) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms), t0 = now(); try { return await fetch(url, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: c.signal, ...o }); } catch { return now() - t0 > ms - 60 ? 'slow' : 'no'; } finally { clearTimeout(t); } }
// ok — работает; busy — отвечает посредник, а сам сервер ещё не готов; slow — молчит; no — соединения нет
async function health(ms) { const r = await ask(cloud() + '/health', ms); if (typeof r === 'string') return r; if (r.ok) return (await r.text().catch(() => '')).trim() === 'ok' ? 'ok' : 'no'; return r.status >= 500 ? 'busy' : 'no'; }
const internet = () => new Promise(done => { const L = window.__probes || PROBES; let n = L.length; if (!n) return done(false); for (const u of L) ask(u + (u.includes('?') ? '' : '?' + Date.now()), FAST, { mode: 'no-cors' }).then(r => { if (typeof r !== 'string') done(true); else if (!--n) done(false); }); });

export class Wire {
  constructor(on) { this.on = on; this.s = { mode: 'check', net: false, lan: null }; this.job = null; this.n = 0; }
  get mode() { return this.s.mode; }
  set(o) { this.s = { ...this.s, ...o }; this.on?.(this.s); }
  // Каждый вызов — новая проверка; одновременные вызовы получают один и тот же ответ
  check() { return this.job ||= this.run().finally(() => { this.job = null; }); }
  stop() { this.n++; } // меню закрыли: ждать пробуждения сервера больше незачем
  async run() {
    const id = ++this.n, live = () => id === this.n; try { native()?.wifi(false); } catch { } this.set({ mode: 'check', t0: now() });
    const has = !!cloud(), lanP = this.lan(), srvP = has ? health(FAST) : Promise.resolve('no'), netP = has ? internet() : Promise.resolve(false);
    let r = await Promise.race([srvP.then(v => v === 'ok' ? v : new Promise(() => { })), netP]); const yes = r === true; if (r !== 'ok') { r = await srvP; if (r !== 'ok' && !yes && !(has && this.valid())) r = 'none'; } const lan = await lanP; if (!live()) return this.s;
    if (r === 'ok') return this.end({ mode: 'online', net: true, lan }); if (r === 'none' || !has) return this.end({ mode: lan.can ? 'lan' : 'none', net: false, lan });
    // Интернет есть, сервер не ответил сразу: он может просыпаться
    const t0 = now(); let bad = r === 'no' ? 1 : 0; this.set({ mode: 'wake', net: true, lan, t0 });
    while (live() && now() - t0 < (window.__wake || WAKE) && bad < 3) { if (r !== 'slow') await wait(1500); if (!live()) break; r = await health(Math.min(20000, Math.max(3000, (window.__wake || WAKE) - (now() - t0)))); if (r === 'ok') return live() ? this.end({ mode: 'online' }) : this.s; if (r === 'no') { bad++; if (bad > 1 && !await internet() && !this.valid()) return live() ? this.end({ mode: lan.can ? 'lan' : 'none', net: false }) : this.s; } }
    return live() ? this.end({ mode: 'down' }) : this.s;
  }
  end(o) { this.set(o); return this.s; }
  // Android сам проверяет сети. Этому признаку верим только в одну сторону: он помогает, если наши адреса закрыты
  valid() { try { return !!parse(native()?.net?.())?.valid; } catch { return false; } }
  // can: 'host' — можно и создавать, и подключаться; 'join' — только подключаться; '' — локальная игра с этой страницы невозможна
  async lan() {
    const n = native(); if (n) { let q = null; try { q = parse(n.net ? n.net() : n.info()); } catch { } const addrs = (q?.addrs || []).filter(a => a !== '127.0.0.1'); return { can: addrs.length ? 'host' : '', addrs, why: addrs.length ? '' : 'Wi-Fi не подключён, точка доступа выключена.' }; }
    if (location.protocol === 'https:') return { can: '', addrs: [], why: 'Страница открыта из интернета: браузер не пускает её в локальную сеть. Для игры без интернета откройте адрес с экрана хозяина (он начинается с «http://») или поставьте приложение для Android.' };
    if (location.protocol === 'http:' && !window.LastWagonCloud) { const r = await ask('/room', 2500), j = typeof r === 'string' || !r.ok ? null : await r.json().catch(() => null); return j?.game === 'last-wagon' ? { can: 'join', addrs: [location.host] } : { can: '', addrs: [], why: 'Телефон хозяина не отвечает по этому адресу.' }; }
    return await this.iface() ? { can: 'join', addrs: [] } : { can: '', addrs: [], why: 'Устройство не подключено к локальной сети.' };
  }
  // Обычная страница не видит адресов, но узнаёт, есть ли вообще сетевое подключение
  iface() { return new Promise(done => { if (!window.RTCPeerConnection) return done(true); let p; const end = v => { try { p.close(); } catch { } done(v); }; try { p = new RTCPeerConnection({ iceServers: [] }); p.createDataChannel('x'); p.onicecandidate = e => { if (e.candidate?.candidate) end(true); else if (!e.candidate) end(false); }; p.createOffer().then(o => p.setLocalDescription(o)).catch(() => end(true)); setTimeout(() => end(false), 1500); } catch { end(true); } }); }
}
