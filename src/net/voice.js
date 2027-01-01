// Голосовой чат. Звук идёт по тому же соединению, что и игра: онлайн через сервер комнат, локально напрямую через телефон хозяина, поэтому интернет ему не нужен.
// Речь сжимается вчетверо (ADPCM, 16 кГц, около 8 КБ/с). Разговор нигде не записывается и не сохраняется: кусочек в 40 мс уходит собеседнику и сразу забывается.
const $ = s => document.querySelector(s), RATE = 16000, N = 640, now = () => performance.now();
// ---------- Сжатие ----------
const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767], IDX = [-1, -1, -1, -1, 2, 4, 6, 8];
const next = (s, c) => { const st = STEP[s.i]; let d = st >> 3; if (c & 4) d += st; if (c & 2) d += st >> 1; if (c & 1) d += st >> 2; s.p = Math.max(-32768, Math.min(32767, s.p + (c & 8 ? -d : d))); s.i = Math.max(0, Math.min(88, s.i + IDX[c & 7])); };
// Кусочек несёт своё начальное состояние: потеря соседнего его не портит
export function pack(pcm, s, seq) { const b = new Uint8Array(4 + pcm.length / 2); b[0] = seq & 255; b[1] = s.p & 255; b[2] = s.p >> 8 & 255; b[3] = s.i; for (let k = 0; k < pcm.length; k++) { const x = Math.max(-32768, Math.min(32767, Math.round(pcm[k] * 32767))); let d = x - s.p, c = 0, st = STEP[s.i]; if (d < 0) { c = 8; d = -d; } if (d >= st) { c |= 4; d -= st; } if (d >= st >> 1) { c |= 2; d -= st >> 1; } if (d >= st >> 2) c |= 1; next(s, c); b[4 + (k >> 1)] |= k & 1 ? c << 4 : c; } return b; }
export function unpack(q) { if (q.length !== 4 + N / 2) return null; const s = { p: (q[1] | q[2] << 8) << 16 >> 16, i: Math.min(88, q[3]) }, o = new Float32Array(N); for (let k = 0; k < N; k++) { const v = q[4 + (k >> 1)]; next(s, k & 1 ? v >> 4 : v & 15); o[k] = s.p / 32768; } return { seq: q[0], pcm: o }; }
// Захват в звуковом потоке (адрес data:, а не blob: — страница приложения открыта из файла, и blob там не загрузится): частота телефона приводится к 16 кГц усреднением
const WORK = `registerProcessor('lw-mic',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(${N});this.n=0;this.s=0;this.c=0;this.f=0}process(I){const x=I[0][0];if(x){const r=sampleRate/${RATE};for(let i=0;i<x.length;i++){this.s+=x[i];this.c++;this.f++;if(this.f>=r){this.f-=r;this.b[this.n++]=this.s/this.c;this.s=this.c=0;if(this.n===${N}){this.port.postMessage(this.b);this.n=0}}}}return true}})`;
const level = a => { let s = 0; for (let i = 0; i < a.length; i += 2) s += a[i] * a[i]; return Math.sqrt(s * 2 / a.length); };
const ICON = '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';

export class Voice {
  constructor(app) {
    this.app = app; this.st = 'off'; this.err = ''; this.muted = new Set(); this.from = new Map(); this.held = this.open = false; this.sentT = this.gotT = -1e9; this.on = false; this.stat = { sent: 0, got: 0, played: 0, late: 0, gaps: 0 };
    app.input.onMic = v => this.press(v); const b = $('#rmTalk'); for (const [t, v] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false], ['pointerleave', false]]) b.addEventListener(t, e => { e.preventDefault(); if (v || this.held) this.press(v); });
    for (const q of ['#rmMic', '#paMic']) $(q).addEventListener('click', () => this.st === 'on' ? this.disable() : this.enable());
    addEventListener('keydown', e => { if (e.code === 'KeyB' && !e.repeat && this.keyOk()) this.press(true); }); addEventListener('keyup', e => { if (e.code === 'KeyB') this.press(false); }); addEventListener('blur', () => { if (this.held) this.press(false); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.stream) { this.back = this.st === 'on'; this.release(); if (this.back && this.on) this.app.net?.mic?.('off'); } } else if (this.back) { this.back = false; if (this.on) this.enable(true); } });
  }
  get hold() { return this.app.game.settings.vmode !== 'toggle'; } get talking() { return this.st === 'on' && (this.hold ? this.held : this.open); }
  keyOk() { return this.on && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || ''); }
  // Комната открылась или закрылась. Вне комнаты микрофон не слушает никто
  live(v) { this.on = v; if (!v) { this.disable(); this.from.forEach(q => { try { q.g?.disconnect(); } catch { } }); this.from.clear(); this.muted.clear(); clearInterval(this.iv); this.sentT = this.gotT = -1e9; } else { clearInterval(this.iv); this.iv = setInterval(() => this.show(), 120); } this.show(); }
  // ---------- Микрофон ----------
  // Разрешение спрашивается только здесь: игрок сам включает голосовой чат
  async enable(quiet) {
    if (this.st === 'ask' || this.st === 'on' || !this.on) return; const D = navigator.mediaDevices; this.app.game.sound.start();
    if (!D?.getUserMedia) return this.fail(window.isSecureContext === false ? 'Эта страница открыта по адресу без шифрования (http://), и браузер не даёт ей микрофон. Слышать товарищей вы можете. Чтобы говорить без интернета, установите приложение для Android.' : 'Этот браузер не даёт доступ к микрофону. Слышать товарищей вы можете.', 'none');
    this.st = 'ask'; this.err = ''; this.show(); const id = this.id = (this.id || 0) + 1; let s;
    try { s = await D.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); } catch (e) { if (id !== this.id) return; const n = e?.name; return this.fail(n === 'NotAllowedError' || n === 'SecurityError' ? 'Доступ к микрофону запрещён. ' + (window.LastWagonNet ? 'Разрешите его в настройках телефона: Приложения → Последний вагон → Разрешения → Микрофон.' : 'Разрешите его в настройках сайта: значок слева от адреса страницы.') + ' Игра работает и без микрофона.' : n === 'NotFoundError' ? 'Микрофон не найден. Слышать товарищей вы можете.' : 'Микрофон занят другим приложением или не отвечает. Закройте звонки и диктофон и попробуйте снова.', n === 'NotAllowedError' ? 'denied' : 'none'); }
    if (id !== this.id || !this.on) { s.getTracks().forEach(t => t.stop()); return; } this.stream = s; try { await this.wire(s); } catch (e) { console.warn(e); this.release(); return this.fail('Не удалось подключить микрофон к игре. Перезапустите игру и попробуйте снова.', 'none'); } if (id !== this.id || !this.on) return this.release();
    for (const t of s.getAudioTracks()) { t.onended = () => { if (this.stream === s) { this.release(); this.fail('Микрофон отключился. Включите голосовой чат ещё раз.', 'none'); } }; } this.st = 'on'; this.tell(); this.gate(); if (!quiet) this.app.ui.toast(this.hold ? 'Микрофон готов: удерживайте кнопку, чтобы говорить' : 'Микрофон готов: нажмите кнопку, чтобы говорить'); this.show();
  }
  async wire(s) {
    const c = this.app.game.sound.ctx; if (!c) throw Error('нет звука'); const src = c.createMediaStreamSource(s), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6800; src.connect(lp); this.nodes = [src, lp]; this.enc = { p: 0, i: 0 };
    const zero = c.createGain(); zero.gain.value = 0; zero.connect(c.destination); this.nodes.push(zero); // без выхода браузер не гонит звук через обработчик
    if (c.audioWorklet && window.AudioWorkletNode) { const u = 'data:text/javascript,' + encodeURIComponent(WORK); try { if (!c.lwMic) { await c.audioWorklet.addModule(u); c.lwMic = 1; } const n = new AudioWorkletNode(c, 'lw-mic', { numberOfInputs: 1, numberOfOutputs: 1 }); n.port.onmessage = e => this.frame(e.data); lp.connect(n); n.connect(zero); this.nodes.push(n); return; } catch (e) { console.info(e); } }
    const p = c.createScriptProcessor(2048, 1, 1), r = c.sampleRate / RATE, b = new Float32Array(N); let n = 0, sum = 0, k = 0, f = 0; p.onaudioprocess = e => { const x = e.inputBuffer.getChannelData(0); for (let i = 0; i < x.length; i++) { sum += x[i]; k++; if (++f >= r) { f -= r; b[n++] = sum / k; sum = k = 0; if (n === N) { this.frame(b); n = 0; } } } }; lp.connect(p); p.connect(zero); this.nodes.push(p);
  }
  // Молчим — дорожка выключена и на телефоне: звук не попадает даже в игру
  gate() { const v = this.talking; for (const t of this.stream?.getAudioTracks() || []) t.enabled = v; if (!v) this.sentT = -1e9; }
  frame(a) {
    if (!this.talking || !this.on) return; const l = level(a), t = now(); if (l > .006) this.loudT = t; if (!this.hold && t - (this.loudT || 0) > 500) return; // в режиме переключателя тишина не передаётся
    const n = this.app.net; if (n?.voice?.(pack(a, this.enc, this.seq = (this.seq || 0) + 1))) { this.stat.sent++; this.sentT = t; if (!this.firstT) this.firstT = t; } }
  release() { for (const n of this.nodes || []) try { n.port && (n.port.onmessage = null); n.onaudioprocess = null; n.disconnect(); } catch { } this.nodes = null; const s = this.stream; this.stream = null; s?.getTracks().forEach(t => t.stop()); if (this.st === 'on') this.st = 'off'; this.held = this.open = false; this.firstT = 0; }
  disable() { this.id = (this.id || 0) + 1; this.back = false; this.release(); const was = this.st; this.st = 'off'; this.err = ''; if (this.on || was !== 'off') this.tell(); this.show(); }
  fail(x, st) { this.st = st; this.err = x; this.tell(); this.show(); const id = document.querySelector('.screen.on')?.id; if (id !== 'room' && id !== 'pause') this.app.ui.hint(x); }
  tell() { if (this.on) this.app.net?.mic?.(this.st); }
  press(v) { if (!this.on) return; if (v && this.st !== 'on') { this.enable(); return; } if (this.hold) this.held = v; else if (v) this.open = !this.open; this.gate(); if (!v || !this.talking) this.firstT = 0; this.show(); }
  // ---------- Чужой голос ----------
  mute(k) { this.muted.has(k) ? this.muted.delete(k) : this.muted.add(k); this.show(); }
  // Номер достался другому человеку: прежняя громкость и «заглушить» к нему не относятся
  forget(k) { const q = this.from.get(k); if (q) try { q.g?.disconnect(); } catch { } this.from.delete(k); this.muted.delete(k); }
  heard() { this.gotT = now(); } // собеседник подтвердил, что голос у него звучит
  volume() { const v = this.app.game.settings.vvol; for (const q of this.from.values()) if (q.g) q.g.gain.value = v; }
  hear(k, s) {
    const d = unpack(s), S = this.app.game.sound, c = S.ctx; if (!d) return; this.stat.got++; let q = this.from.get(k); if (!q) this.from.set(k, q = { at: 0, lead: .1, f: 0, last: 0, t: -1e9, ack: 0 }); if (this.muted.has(k)) return; if (!c || c.state !== 'running' || this.app.game.settings.vvol <= 0) return;
    if (!q.g || q.c !== c) { q.c = c; q.g = c.createGain(); q.g.gain.value = this.app.game.settings.vvol; q.g.connect(c.destination); q.at = 0; }
    // Запас растёт, когда кусочки опаздывают, и понемногу уменьшается обратно
    const t = c.currentTime; if (q.at < t + .005) { if (q.at && t - q.at < .5) { q.lead = Math.min(.4, q.lead + .05); this.stat.gaps++; } q.at = t + q.lead; q.last = 0; } else { q.lead = Math.max(.08, q.lead - .0006); if (q.at - t > q.lead + .45) { this.stat.late++; return; } }
    // Частота устройства получается плавным пересчётом без стыков между кусочками
    const r = RATE / c.sampleRate, L = []; let f = q.f; for (; f < N; f += r) { const i = Math.floor(f), a = i ? d.pcm[i - 1] : q.last; L.push(a + (d.pcm[i] - a) * (f - i)); } q.f = f - N; q.last = d.pcm[N - 1]; const b = c.createBuffer(1, L.length, c.sampleRate); b.getChannelData(0).set(L); const n = c.createBufferSource(); n.buffer = b; n.connect(q.g); n.start(q.at); n.onended = () => n.disconnect(); q.at += L.length / c.sampleRate; this.stat.played++;
    const w = now(); if (level(d.pcm) > .004) q.t = w; if (w - q.ack > 900) { q.ack = w; this.app.net?.got?.(k); }
  }
  // ---------- Видно, кто говорит ----------
  speaks(k) { return now() - (this.from.get(k)?.t ?? -1e9) < 350; }
  // off, ask, denied, none — микрофон не работает; on — готов; send — звук уходит; heard — собеседник его слышит
  state() { if (this.st !== 'on') return this.st; const t = now(); return t - this.sentT > 300 ? 'on' : t - this.gotT < 1600 ? 'heard' : 'send'; }
  show() {
    const s = this.on ? this.state() : 'off', own = this.app.net ? this.app.net.client ? this.app.net.k : 0 : -1, k = s + this.hold + this.err; for (const e of document.querySelectorAll('[data-who]')) { const w = +e.dataset.who, v = w === own ? s === 'send' || s === 'heard' : this.speaks(w); if (e.classList.contains('talk') !== v) e.classList.toggle('talk', v); } if (k === this.sk) return; this.sk = k;
    const b = $('.btn.mic'), T = { off: 'Микрофон', ask: 'Разрешите доступ', denied: 'Нет доступа', none: 'Недоступен', on: this.hold ? 'Говорить' : 'Микрофон', send: 'Передаётся', heard: 'Вас слышно' }[s]; b.className = 'btn mic v-' + s; b.lastElementChild.textContent = T; $('#micK').className = 'v-' + s; $('#micK').lastChild.textContent = T;
    for (const q of ['#rmMic', '#paMic']) $(q).textContent = this.st === 'on' ? 'Выключить микрофон' : s === 'ask' ? 'Ждём разрешения…' : 'Включить микрофон'; $('#rmTalk').hidden = this.st !== 'on'; $('#rmTalk').textContent = s === 'heard' ? 'Вас слышно' : s === 'send' ? 'Голос передаётся' : this.hold ? 'Удерживайте и говорите' : this.open ? 'Микрофон открыт' : 'Нажмите, чтобы говорить'; $('#rmTalk').classList.toggle('hot', s === 'send' || s === 'heard'); $('#rmVo').textContent = $('#paVo').textContent = this.err;
  }
}
export { ICON };
