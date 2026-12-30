// Весь звук синтезируется на лету: файлов нет.
// Узлы используются повторно: «дорожка» (громкость, глушение расстоянием, панорама) и «голос» (фильтр с огибающей) после звука
// возвращаются в запас. Одновременно звучит не больше max дорожек, постоянные слои без громкости отключены от вывода.
export class Sound {
  constructor() { this.ctx = null; this.vol = .8; this.on = false; this.lx = 0; this.lz = 0; this.yaw = 0; this.voiceEnd = 0; this.max = 22; this.live = []; this.tracks = [[], []]; this.units = [[], []]; this.mus = null; this.swept = 0; this.made = 0; }
  start() { // вызывать из обработчика нажатия
    this.want = true; if (this.ctx) { this.wakeUp(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      const c = this.ctx = new AC({ latencyHint: 'interactive' }); this.master = c.createGain(); this.master.gain.value = this.vol;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; this.master.connect(comp); comp.connect(c.destination);
      const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
      this.amb = c.createGain(); this.amb.connect(this.master); this.ambient(); this.on = true; this.wakeUp();
      // iPhone после звонка или сворачивания разрешает звук только по касанию: пробуем снова при каждом, пока не зазвучит
      for (const t of ['touchend', 'click', 'keydown']) addEventListener(t, () => { if (this.want && c.state !== 'running') this.wakeUp(); }, { capture: true, passive: true });
    } catch (e) { this.ctx = null; }
  }
  setVol(v) { this.vol = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, .05); }
  wakeUp() { try { this.ctx?.resume?.()?.catch?.(() => { }); } catch { } } suspend() { this.want = false; try { this.ctx?.suspend?.()?.catch?.(() => { }); } catch { } } resume() { this.want = true; this.wakeUp(); }
  listener(x, z, yaw) { this.lx = x; this.lz = z; this.yaw = yaw; }
  // Дорожка вывода с панорамой и затуханием по расстоянию. null — звука не будет: его не слышно или всё занято более громкими.
  // Собственные звуки игрока (без места) звучат всегда, уступает самый тихий из дальних
  out(pos, gain = 1, range = 26) {
    const c = this.ctx, t = c.currentTime; let v = gain, k = 1, right = 0, front = 1; this.sweep(t);
    if (pos) { const dx = pos.x - this.lx, dz = pos.z - this.lz, d = Math.sqrt(dx * dx + dz * dz); k = Math.max(0, 1 - d / range); v = gain * k * k; if (v < .004) return null; if (d > .1) { const s = Math.sin(this.yaw), q = Math.cos(this.yaw); right = (dx * q - dz * s) / d; front = (-dx * s - dz * q) / d; } }
    let n = 0, low = null; for (const o of this.live) if (!o.cut) { n++; if (o.pos && (!low || o.v < low.v)) low = o; } if (n >= this.max) { if (pos && (!low || low.v >= v)) return null; if (low) this.fade(low, t); }
    const o = this.tracks[pos ? 1 : 0].pop() || this.track(!!pos), G = o.g.gain; G.cancelScheduledValues(0); G.value = v; o.v = v; o.end = t + .05; o.cut = false; if (pos) { o.lp.frequency.value = (700 + 11000 * k) * (front < 0 ? .55 : 1); if (o.p) o.p.pan.value = right * .85; } o.tail.connect(this.master); this.live.push(o); return o;
  }
  track(pos) { const c = this.ctx, o = { pos, g: c.createGain(), lp: null, p: null, tail: null, u: [], v: 0, end: 0, cut: false }; this.made++; o.tail = o.g; if (pos) { o.lp = o.tail = c.createBiquadFilter(); o.lp.type = 'lowpass'; o.g.connect(o.lp); if (c.createStereoPanner) { o.p = o.tail = c.createStereoPanner(); o.lp.connect(o.p); } } return o; }
  unit(k, o) { let u = this.units[k].pop(); if (!u) { const c = this.ctx; this.made++; u = { k, e: c.createGain(), b: null, s: null }; if (!k) { u.b = c.createBiquadFilter(); u.b.connect(u.e); } } o.u.push(u); u.e.connect(o.g); return u; }
  // Отзвучавшее отключается от вывода и возвращается в запас
  sweep(t) { const L = this.live; let n = 0; for (let i = 0; i < L.length; i++) { const o = L[i]; if (o.end > t) { L[n++] = o; continue; } o.tail.disconnect(); for (const u of o.u) { u.e.disconnect(); u.s?.disconnect(); u.s = null; if (u.k >= 0 && this.units[u.k].length < 48) this.units[u.k].push(u); } o.u.length = 0; const T = this.tracks[o.pos ? 1 : 0]; if (T.length < 16) T.push(o); if (o === this.mus) this.mus = null; } L.length = n; this.swept = t; }
  fade(o, t, k = .015) { o.cut = true; o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, k); const e = t + k * 6; if (e < o.end) { for (const u of o.u) try { u.s?.stop(e); } catch { } o.end = e; } }
  // Станция осталась позади: всё, что звучало на ней, замолкает
  hush() { if (!this.on) return; const t = this.ctx.currentTime; for (const o of this.live) if (o.pos && !o.cut) this.fade(o, t, .05); this.musicOff(); }
  env(e, T, a, d, g) { const G = e.gain; G.cancelScheduledValues(0); G.setValueAtTime(.0001, T); G.exponentialRampToValueAtTime(g, T + a); G.exponentialRampToValueAtTime(.0001, T + a + d); }
  nz(o, { t = 0, a = .002, d = .15, f = 1000, f2 = f, q = .8, type = 'bandpass', g = 1 } = {}) {
    if (!o) return; const c = this.ctx, T = c.currentTime + t, E = T + a + d, u = this.unit(0, o), s = u.s = c.createBufferSource(), b = u.b, F = b.frequency; s.buffer = this.noise; s.loop = true; if (b.type !== type) b.type = type; b.Q.value = q; F.cancelScheduledValues(0); F.setValueAtTime(f, T); F.exponentialRampToValueAtTime(Math.max(30, f2), E);
    this.env(u.e, T, a, d, g); s.connect(b); s.start(T, Math.random()); s.stop(E + .05); if (E + .06 > o.end) o.end = E + .06;
  }
  tone(o, { t = 0, a = .003, d = .2, f = 200, f2 = f, type = 'sine', g = 1, vib = 0, vf = 6 } = {}) {
    if (!o) return; const c = this.ctx, T = c.currentTime + t, E = T + a + d, u = this.unit(1, o), s = u.s = c.createOscillator(); s.type = type; s.frequency.setValueAtTime(f, T); s.frequency.exponentialRampToValueAtTime(Math.max(18, f2), E); this.env(u.e, T, a, d, g);
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vf; lg.gain.value = vib; l.connect(lg); lg.connect(s.frequency); l.start(T); l.stop(E + .05); }
    s.connect(u.e); s.start(T); s.stop(E + .05); if (E + .06 > o.end) o.end = E + .06;
  }
  play(name, pos, k = 1) {
    if (!this.on || this.ctx.state !== 'running') return; const f = SFX[name]; if (f) f(this, pos, k);
  }
  ambient() {
    const c = this.ctx, mk = (f, type, q) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); s.start(0, Math.random()); return this.layer(g, g.gain, b.frequency); };
    const osc = (f, type, lpf) => { const s = c.createOscillator(); s.type = type; s.frequency.value = f; const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = lpf; const g = c.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); s.start(); return this.layer(g, g.gain, s.frequency); };
    this.L = { wind: mk(320, 'bandpass', .7), hum: osc(100, 'sawtooth', 210), drone: osc(41, 'triangle', 160), drone2: osc(43.6, 'triangle', 160), fear: osc(55, 'sawtooth', 120), eng: osc(34, 'sawtooth', 190), eng2: osc(51, 'square', 120), engN: mk(170, 'lowpass', .5), static: mk(2200, 'bandpass', .6), rain: mk(2600, 'highpass', .4), rain2: mk(620, 'bandpass', .6) };
    // постоянный гул щитов
    { const g = c.createGain(), p = c.createStereoPanner?.() || null, b = c.createBiquadFilter(); g.gain.value = 0; b.type = 'bandpass'; b.frequency.value = 200; b.Q.value = 1.2; for (const [f, w] of [[100, 'sawtooth'], [200.6, 'triangle']]) { const o = c.createOscillator(); o.type = w; o.frequency.value = f; o.connect(b); o.start(); } b.connect(g); if (p) g.connect(p); this.sp = this.layer(p || g, g.gain, p ? p.pan : null); }
  }
  // Постоянный слой: g — громкость, f — высота или панорама. К выводу подключён, только пока его слышно
  layer(node, g, f) { return { node, g, f, v: 0, w: null, on: false, off: 0 }; }
  level(L, v, k, t) {
    if (v < .0005) v = 0; if (v === L.v || v && L.v && Math.abs(v - L.v) < L.v * .015) { if (!v && L.on && t > L.off) { L.on = false; L.node.disconnect(); } return; }
    if (!L.on) { L.on = true; L.node.connect(this.amb); } L.v = v; L.off = t + k * 7 + .3; L.g.setTargetAtTime(v, t, k);
  }
  bend(L, v, eps, k, t) { if (L.on && (L.w === null || Math.abs(v - L.w) > eps)) { L.w = v; L.f.setTargetAtTime(v, t, k); } }
  // Плавные слои: значения 0..1
  layers(o) { if (!this.on) return; const t = this.ctx.currentTime, L = this.L, D = o.drone ?? 1, rn = o.rain || 0; if (t > this.swept + .25) this.sweep(t);
    this.level(L.wind, .02 + .10 * (o.wind || 0) * (1 + .5 * Math.sin(t * .37) * Math.sin(t * .9)), .5, t); this.level(L.rain, .055 * rn * (o.roof ? .25 : 1), .5, t); this.level(L.rain2, .06 * rn * (o.roof ? 1.5 : .6), .5, t); this.level(L.hum, .025 * (o.hum || 0), .5, t); this.level(L.drone, .10 * D, .5, t); this.level(L.drone2, .09 * D, .5, t); this.level(L.fear, .13 * (o.fear || 0) * (.6 + .4 * Math.sin(t * 7)), .06, t); this.level(L.static, .035 * (o.static || 0) * (.6 + .4 * Math.sin(t * 13)), .1, t);
    const e = o.engine || 0, r = o.rpm || 0, p = .55 + .45 * Math.sin(t * (14 + r * 16)); this.level(L.eng, .20 * e * p, .02, t); this.level(L.eng2, .06 * e, .1, t); this.level(L.engN, .20 * e * (.6 + .4 * p), .03, t); this.bend(L.eng, 28 + r * 26, .1, .3, t); this.bend(L.eng2, 42 + r * 39, .1, .3, t); }
  // Приглушение фона: бой, важная реплика, пауза перед событием. Враги и сигналы идут мимо этой шины
  duck(v) { if (this.on && Math.abs(v - (this.dv ?? 1)) > .02) { this.dv = v; this.amb.gain.setTargetAtTime(v, this.ctx.currentTime, v < .3 ? .35 : .6); } }
  // Гул ближайшего щита или трансформатора: один постоянный узел с панорамой. s = null — рядом ничего не гудит
  spot(s, r = 1, q = 1) { if (!this.on) return; const t = this.ctx.currentTime; let v = 0, p = 0; if (s) { const dx = s.x - this.lx, dz = s.z - this.lz, d = Math.sqrt(dx * dx + dz * dz), k = Math.max(0, 1 - d / r); v = .11 * k * k * q; p = d > .1 ? (dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)) / d * .85 : 0; } this.level(this.sp, v, .25, t); if (this.sp.f) this.bend(this.sp, p, .02, .12, t); }
  // Короткая тихая фраза: в поезде теплее, на станции холоднее
  music(warm) { if (!this.on || this.mus) return; const o = this.mus = this.out(null, 1), t = this.ctx.currentTime; o.g.gain.value = 0; o.g.gain.setTargetAtTime(.5, t, .5); const N = warm ? [[0, 220], [2.6, 261.6], [5.2, 329.6], [8.4, 293.7], [12, 246.9], [15.4, 220]] : [[0, 196], [3.6, 233.1], [8, 207.7], [13, 155.6]]; for (const [w, f] of N) { this.tone(o, { t: w, a: .05, d: 4.2, f, type: 'triangle', g: .085 }); this.tone(o, { t: w, a: .02, d: 2.4, f: f * 2.003, g: .03 }); } for (const f of warm ? [110, 164.8] : [98, 116.5]) this.tone(o, { a: 6, d: 14, f, g: .07 }); }
  musicOff() { const o = this.mus; if (o && !o.cut) this.fade(o, this.ctx.currentTime, .5); }
  // «Голос» в радио: формантный лепет через узкую полосу
  voice(dur, { pitch = 112, pos = null, gain = .5, range = 18 } = {}) {
    if (!this.on) return; const o = this.out(pos, gain, range); if (!o) return; const c = this.ctx, T = c.currentTime + .05, bp = c.createBiquadFilter(), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 420; bp.type = 'lowpass'; bp.frequency.value = 2400; hp.connect(bp); bp.connect(o.g);
    const s = c.createOscillator(); s.type = 'sawtooth'; const e = c.createGain(); e.gain.value = 0; const F = [[700, 1150], [400, 1950], [480, 900], [320, 720], [600, 1700], [300, 2200]], f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(); f1.type = f2.type = 'bandpass'; f1.Q.value = 6; f2.Q.value = 9; s.connect(e); e.connect(f1); e.connect(f2); f1.connect(hp); f2.connect(hp);
    let t = T; while (t < T + dur - .25) { const w = 2 + Math.random() * 4 | 0; for (let i = 0; i < w; i++) { const L = .1 + Math.random() * .1, v = F[Math.random() * 6 | 0]; s.frequency.setTargetAtTime(pitch * (.9 + Math.random() * .28 - (t - T) / dur * .12), t, .03); f1.frequency.setTargetAtTime(v[0], t, .02); f2.frequency.setTargetAtTime(v[1], t, .02); e.gain.setTargetAtTime(1.4, t, .015); e.gain.setTargetAtTime(.12, t + L * .7, .02); if (Math.random() < .4) this.nz(o, { t: t - c.currentTime, d: .06, f: 3200, g: .18 }); t += L; } e.gain.setTargetAtTime(0, t, .02); t += .1 + Math.random() * .22; }
    s.start(T); s.stop(T + dur + .3); o.u.push({ k: -1, e: bp, s }); if (T + dur + .4 > o.end) o.end = T + dur + .4;
  }
}
const SFX = {
  step(a, p, k) { const o = a.out(p, .30 * k); a.nz(o, { d: .07, f: 260 + Math.random() * 120, f2: 120, g: .9, type: 'lowpass' }); a.nz(o, { t: .02, d: .05, f: 1500 + Math.random() * 700, g: .25 }); },
  stepM(a, p, k) { const o = a.out(p, .32 * k); a.nz(o, { d: .06, f: 300, f2: 140, g: .8, type: 'lowpass' }); a.tone(o, { d: .13, f: 210 + Math.random() * 60, f2: 170, g: .18, type: 'triangle' }); },
  stepS(a, p, k) { const o = a.out(p, .3 * k); a.nz(o, { d: .16, f: 700 + Math.random() * 500, f2: 1500, q: .8, g: .8 }); a.nz(o, { t: .03, d: .1, f: 260, f2: 120, g: .7, type: 'lowpass' }); a.tone(o, { t: .07, d: .06, f: 520 + Math.random() * 300, f2: 900, g: .1 }); },
  stepG(a, p, k) { const o = a.out(p, .3 * k); for (let i = 0; i < 3; i++) a.nz(o, { t: i * .025, d: .05, f: 900 + Math.random() * 1600, g: .5 }); },
  pistol(a, p) { const o = a.out(p, .8, 50); a.nz(o, { a: .001, d: .22, f: 2600, f2: 300, q: .4, g: 1.6 }); a.nz(o, { a: .001, d: .5, f: 600, f2: 90, type: 'lowpass', g: .8 }); a.tone(o, { d: .13, f: 190, f2: 45, g: 1.2 }); },
  shotgun(a, p) { const o = a.out(p, 1, 60); a.nz(o, { a: .001, d: .35, f: 1700, f2: 160, q: .3, g: 2.2 }); a.nz(o, { a: .001, d: .85, f: 500, f2: 60, type: 'lowpass', g: 1.3 }); a.tone(o, { d: .24, f: 130, f2: 30, g: 1.7 }); },
  smg(a, p) { const o = a.out(p, .6, 50); a.nz(o, { a: .001, d: .11, f: 2300, f2: 420, q: .5, g: 1.5 }); a.tone(o, { d: .08, f: 170, f2: 55, g: .9 }); },
  rifle(a, p) { const o = a.out(p, 1, 70); a.nz(o, { a: .001, d: .28, f: 3200, f2: 200, q: .3, g: 2 }); a.nz(o, { a: .001, d: 1.1, f: 700, f2: 70, type: 'lowpass', g: 1 }); a.tone(o, { d: .16, f: 230, f2: 40, g: 1.3 }); },
  flare(a, p) { const o = a.out(p, .7, 40); a.nz(o, { a: .01, d: 1.4, f: 1200, f2: 4200, g: .8 }); a.tone(o, { d: .2, f: 150, f2: 60, g: .8 }); },
  click(a, p) { const o = a.out(p, .7, 24); for (let i = 0; i < 9; i++) a.nz(o, { t: i * (.05 + i * .006), d: .025, f: 1700 + i * 60, q: 6, g: 1.4 }); a.tone(o, { t: .5, a: .1, d: .5, f: 210, f2: 120, type: 'triangle', g: .25, vib: 20, vf: 18 }); },
  clank(a, p) { const o = a.out(p, .8, 34); for (const t of [0, .16, .27]) { a.tone(o, { t, d: .2, f: 1300 - t * 900, f2: 900, type: 'triangle', g: .5 }); a.nz(o, { t, d: .05, f: 2600, g: .6 }); } },
  brake(a) { const o = a.out(null, .5); a.nz(o, { a: .8, d: 6, f: 3400, f2: 2300, q: 7, g: .7 }); a.nz(o, { a: .5, d: 6.5, f: 500, f2: 200, g: .5 }); },
  bell(a, p) { const o = a.out(p, .6, 60); for (let i = 0; i < 3; i++) for (const f of [612, 1231, 1890]) a.tone(o, { t: i * .7, d: 1, f, g: .22 }); },
  pump(a) { const o = a.out(null, .35); a.nz(o, { d: .07, f: 1400, g: 1 }); a.nz(o, { t: .16, d: .08, f: 1900, g: 1.1 }); },
  empty(a) { a.nz(a.out(null, .3), { d: .03, f: 3000, q: 3, g: 1 }); },
  mag(a) { const o = a.out(null, .32); a.nz(o, { d: .05, f: 1700, q: 2, g: 1 }); a.tone(o, { d: .05, f: 420, f2: 300, type: 'square', g: .1 }); },
  slide(a) { const o = a.out(null, .38); a.nz(o, { d: .05, f: 2300, q: 2, g: 1 }); a.nz(o, { t: .08, d: .06, f: 1500, q: 2, g: 1.2 }); },
  swing(a) { a.nz(a.out(null, .35), { a: .05, d: .15, f: 500, f2: 1100, g: .9 }); },
  thump(a, p, k) { const o = a.out(p, .7 * k, 30); a.tone(o, { d: .22, f: 105, f2: 40, g: 1 }); a.nz(o, { d: .12, f: 400, f2: 120, type: 'lowpass', g: .9 }); },
  bang(a, p, k) { const o = a.out(p, .9 * k, 45); a.tone(o, { d: .7, f: 82, f2: 34, g: 1 }); a.nz(o, { d: .5, f: 900, f2: 130, type: 'lowpass', g: 1.1 }); a.tone(o, { d: .9, f: 227, f2: 219, type: 'triangle', g: .2 }); a.tone(o, { d: .7, f: 341, f2: 333, type: 'triangle', g: .13 }); },
  hit(a, p) { const o = a.out(p, .55); a.nz(o, { d: .08, f: 700, f2: 220, type: 'lowpass', g: 1.2 }); a.nz(o, { t: .015, d: .09, f: 1500, g: .3 }); },
  tick(a) { a.tone(a.out(null, .12), { d: .03, f: 1900, type: 'square', g: .6 }); },
  wall(a, p) { const o = a.out(p, .4); a.nz(o, { d: .06, f: 3400, g: .8 }); a.tone(o, { d: .16, f: 2100 + Math.random() * 900, f2: 700, g: .12 }); },
  hurt(a) { const o = a.out(null, .6); a.nz(o, { d: .16, f: 420, f2: 150, type: 'lowpass', g: 1.5 }); a.tone(o, { d: .2, f: 170, f2: 95, type: 'sawtooth', g: .25 }); },
  heal(a) { const o = a.out(null, .35); a.nz(o, { a: .1, d: .3, f: 1500, g: .5 }); a.tone(o, { t: .35, a: .05, d: .4, f: 320, f2: 420, g: .3 }); },
  pick(a) { const o = a.out(null, .3); a.nz(o, { d: .06, f: 1100, g: .8 }); a.tone(o, { t: .03, d: .12, f: 520, f2: 690, type: 'triangle', g: .5 }); },
  paper(a) { const o = a.out(null, .3); for (let i = 0; i < 4; i++) a.nz(o, { t: i * .06, d: .06, f: 2800 + Math.random() * 1800, g: .5 }); },
  door(a, p) { const o = a.out(p, .5); a.nz(o, { d: .05, f: 1300, g: .8 }); a.tone(o, { t: .1, a: .15, d: .55, f: 190, f2: 290, type: 'sawtooth', g: .10, vib: 22, vf: 13 }); a.nz(o, { t: .75, d: .12, f: 260, type: 'lowpass', g: .7 }); },
  locked(a, p) { const o = a.out(p, .5); for (const t of [0, .12, .22]) a.nz(o, { t, d: .05, f: 900, q: 2, g: 1 }); },
  slam(a, p) { const o = a.out(p, 1, 45); a.nz(o, { d: .35, f: 700, f2: 90, type: 'lowpass', g: 1.8 }); a.tone(o, { d: .35, f: 95, f2: 38, g: 1.4 }); },
  lever(a, p) { const o = a.out(p, .7); a.nz(o, { d: .08, f: 600, g: 1 }); a.tone(o, { d: .25, f: 150, f2: 70, type: 'square', g: .3 }); a.nz(o, { t: .14, d: .1, f: 1300, g: .8 }); },
  gate(a, p) { const o = a.out(p, .8, 60); a.tone(o, { a: .3, d: 4.6, f: 62, f2: 74, type: 'sawtooth', g: .4, vib: 6, vf: 11 }); for (let i = 0; i < 26; i++) a.nz(o, { t: .2 + i * .18, d: .08, f: 900 + Math.random() * 900, q: 2, g: .5 }); a.nz(o, { t: 4.9, d: .4, f: 300, type: 'lowpass', g: 1.6 }); },
  power(a) { const o = a.out(null, .7); a.nz(o, { d: .1, f: 1800, g: 1 }); a.tone(o, { a: .7, d: 1.6, f: 38, f2: 118, type: 'sawtooth', g: .4 }); a.tone(o, { t: .1, a: .2, d: 1.2, f: 100, type: 'square', g: .12 }); },
  down(a) { const o = a.out(null, .7); a.tone(o, { a: .02, d: 1.5, f: 118, f2: 25, type: 'sawtooth', g: .5 }); a.nz(o, { d: .2, f: 500, type: 'lowpass', g: 1 }); },
  spark(a, p) { const o = a.out(p, .4); for (let i = 0; i < 5; i++) a.nz(o, { t: Math.random() * .3, d: .03, f: 3000 + Math.random() * 3000, g: .9 }); },
  pour(a, p) { const o = a.out(p, .6); for (let i = 0; i < 14; i++) a.tone(o, { t: i * .13 + Math.random() * .05, d: .12, f: 240 + Math.random() * 180 + i * 12, f2: 420 + i * 16, g: .22 }); a.nz(o, { a: .2, d: 1.7, f: 700, f2: 1300, g: .4 }); },
  crank(a, p) { const o = a.out(p, .8, 40); for (let i = 0; i < 9; i++) { a.tone(o, { t: i * .24, d: .17, f: 66 + i * 2, f2: 44, type: 'sawtooth', g: .6 }); a.nz(o, { t: i * .24, d: .1, f: 380, type: 'lowpass', g: .7 }); } },
  stall(a, p) { const o = a.out(p, 1, 60); for (let i = 0; i < 6; i++) a.tone(o, { t: i * i * .035, d: .16, f: 70 - i * 6, f2: 30, type: 'sawtooth', g: .8 }); a.nz(o, { t: 1.2, a: .05, d: 1.4, f: 3600, f2: 1200, g: .5 }); },
  growl(a, p) { const o = a.out(p, .75, 24), f = 62 + Math.random() * 18; a.tone(o, { a: .15, d: .9, f, f2: f * .75, type: 'sawtooth', g: .5, vib: 14, vf: 21 }); a.nz(o, { a: .2, d: .8, f: 420, f2: 260, q: 2, g: .8 }); },
  moan(a, p) { const o = a.out(p, .6, 20), f = 95 + Math.random() * 25; a.tone(o, { a: .4, d: 1.3, f, f2: f * .7, type: 'triangle', g: .5, vib: 5, vf: 5 }); a.nz(o, { a: .4, d: 1.2, f: 500, f2: 300, q: 3, g: .5 }); },
  scream(a, p) { const o = a.out(p, 1.05, 46); a.tone(o, { a: .06, d: .95, f: 620, f2: 1150, type: 'sawtooth', g: .35, vib: 90, vf: 29 }); a.tone(o, { a: .1, d: .9, f: 910, f2: 1430, type: 'square', g: .12, vib: 130, vf: 37 }); a.nz(o, { a: .06, d: .9, f: 2100, f2: 3000, q: 1.6, g: .8 }); },
  attack(a, p) { const o = a.out(p, .7); a.tone(o, { a: .03, d: .3, f: 150, f2: 85, type: 'sawtooth', g: .5, vib: 25, vf: 27 }); a.nz(o, { a: .04, d: .25, f: 800, f2: 400, g: .8 }); },
  die(a, p) { const o = a.out(p, .8); a.tone(o, { a: .03, d: .9, f: 190, f2: 48, type: 'sawtooth', g: .4, vib: 18, vf: 17 }); a.nz(o, { t: .5, d: .25, f: 250, type: 'lowpass', g: 1.3 }); },
  siren(a, p, k) { const o = a.out(p, .5 * (k || 1), 80); for (let i = 0; i < 2; i++) { a.tone(o, { t: i * 2.1, a: .8, d: 1.3, f: 300, f2: 560, type: 'triangle', g: .3 }); a.tone(o, { t: i * 2.1, a: .8, d: 1.3, f: 302, f2: 566, type: 'sawtooth', g: .05 }); } },
  knock(a, p, k) { const o = a.out(p, .8 * (k || 1), 30); for (let i = 0; i < 3; i++) { a.nz(o, { t: i * .36, d: .07, f: 520, f2: 170, type: 'lowpass', g: 1.5 }); a.tone(o, { t: i * .36, d: .1, f: 175, f2: 92, g: .6 }); } },
  meow(a, p, k) { const o = a.out(p, .4 * (k || 1), 16); a.tone(o, { a: .07, d: .16, f: 480, f2: 800, type: 'sawtooth', g: .12 }); a.tone(o, { t: .2, a: .03, d: .42, f: 800, f2: 430, type: 'sawtooth', g: .12, vib: 14, vf: 9 }); a.tone(o, { t: .05, a: .07, d: .5, f: 960, f2: 860, g: .06 }); },
  thunder(a, p, k) { const o = a.out(null, .8 * (k || 1)); a.nz(o, { a: .03, d: .6, f: 700, f2: 90, type: 'lowpass', g: .5 }); for (let i = 0; i < 4; i++) a.nz(o, { t: .2 + i * .55, a: .15, d: 1.2, f: 190, f2: 50, type: 'lowpass', g: .7 - i * .13 }); },
  shot2(a, p) { const o = a.out(p, .5, 60); a.nz(o, { d: .12, f: 1500, f2: 300, type: 'lowpass', g: 1 }); a.tone(o, { d: .16, f: 150, f2: 50, g: .7 }); },
  chime(a, p) { const o = a.out(p, .35, 60); [523, 659, 784, 659].forEach((f, i) => a.tone(o, { t: i * .42, a: .01, d: .9, f: f * .985, g: .5 })); },
  call(a, p) { const o = a.out(p, .4, 22); for (let i = 0; i < 2; i++) a.nz(o, { t: i * .3, d: .16, f: 1900, q: 3, g: .8 }); a.tone(o, { t: .7, d: .1, f: 980, type: 'square', g: .1 }); },
  horn(a) { const o = a.out(null, .6); for (const f of [233, 294, 349]) a.tone(o, { a: .12, d: 1.9, f, f2: f * .985, type: 'sawtooth', g: .16 }); a.nz(o, { a: .1, d: 1.8, f: 900, g: .16 }); },
  joint(a) { const o = a.out(null, .32); a.tone(o, { d: .1, f: 120, f2: 60, g: 1 }); a.tone(o, { t: .13, d: .1, f: 110, f2: 55, g: .9 }); a.nz(o, { d: .05, f: 1300, g: .3 }); a.nz(o, { t: .13, d: .05, f: 1300, g: .3 }); },
  sting(a) { const o = a.out(null, .5); a.tone(o, { a: .02, d: 1.8, f: 311, f2: 300, type: 'sawtooth', g: .12 }); a.tone(o, { a: .02, d: 1.8, f: 330, f2: 322, type: 'sawtooth', g: .12 }); a.tone(o, { d: 1.2, f: 62, f2: 40, g: 1 }); },
  creak(a, p) { const o = a.out(p, .45); a.tone(o, { a: .2, d: .8, f: 260 + Math.random() * 90, f2: 200, type: 'sawtooth', g: .09, vib: 34, vf: 11 }); },
  // ---------- Новые враги ----------
  blast(a, p) { const o = a.out(p, 1.3, 70); a.nz(o, { a: .001, d: .5, f: 1500, f2: 110, q: .3, g: 2.2 }); a.nz(o, { a: .002, d: 1.7, f: 420, f2: 45, type: 'lowpass', g: 1.9 }); a.tone(o, { d: .6, f: 105, f2: 24, g: 2 }); for (let i = 0; i < 5; i++) a.nz(o, { t: .25 + Math.random() * .8, d: .05, f: 2200 + Math.random() * 2500, q: 2, g: .35 }); },
  hiss(a, p, k) { const o = a.out(p, .85 * k, 30); a.nz(o, { a: .9 * k, d: .5, f: 2200, f2: 6200, q: .9, g: 1 }); a.tone(o, { a: 1 * k, d: .3, f: 90, f2: 330, type: 'sawtooth', g: .3, vib: 16, vf: 24 }); for (let i = 0; i < 5; i++) a.nz(o, { t: i * .24 * (1 - i * .09), d: .05, f: 900, q: 3, g: .8 }); },
  coals(a, p) { const o = a.out(p, .55, 20); a.tone(o, { a: .25, d: 1, f: 52, f2: 44, type: 'sawtooth', g: .5, vib: 9, vf: 13 }); for (let i = 0; i < 7; i++) a.nz(o, { t: Math.random() * 1.1, d: .03, f: 1500 + Math.random() * 3000, q: 2, g: .55 }); a.nz(o, { a: .3, d: .9, f: 380, f2: 240, q: 1.5, g: .5 }); },
  announce(a, p) { const o = a.out(p, .8, 48); [660, 523, 784].forEach((f, i) => a.tone(o, { t: i * .16, a: .01, d: .34, f, type: 'triangle', g: .4 })); a.tone(o, { t: .1, a: .3, d: 1.6, f: 1480, f2: 1720, g: .05 }); a.voice(1.4, { pitch: 88, pos: p, range: 44, gain: .9 }); },
  crackle(a, p) { const o = a.out(p, .4, 22); for (let i = 0; i < 6; i++) a.nz(o, { t: i * .12 + Math.random() * .06, d: .05 + Math.random() * .08, f: 1700 + Math.random() * 1300, q: 1.6, g: .7 }); a.tone(o, { t: .2, a: .1, d: .5, f: 1240, f2: 880, g: .1, vib: 60, vf: 7 }); },
  rasp(a, p) { const o = a.out(p, .55, 18); for (const t of [0, .45, .8]) { a.nz(o, { t, a: .12, d: .26, f: 900, f2: 1500, q: 2.4, g: .7 }); a.tone(o, { t, a: .1, d: .26, f: 128, f2: 96, type: 'sawtooth', g: .22, vib: 20, vf: 31 }); } },
  scrape(a, p, k) { const o = a.out(p, .3 * k, 20); a.nz(o, { a: .06, d: .26, f: 480, f2: 260, q: .8, g: 1 }); a.nz(o, { d: .05, f: 1500, q: 2, g: .6 }); },
  gurgle(a, p) { const o = a.out(p, .55, 20); for (let i = 0; i < 8; i++) a.tone(o, { t: i * .11 + Math.random() * .05, d: .11, f: 120 + Math.random() * 130, f2: 260 + Math.random() * 140, g: .4 }); a.nz(o, { a: .2, d: .8, f: 340, f2: 200, q: 1.5, g: .5 }); },
  spit(a, p) { const o = a.out(p, .8, 28); a.nz(o, { a: .01, d: .2, f: 700, f2: 1700, q: .7, g: 1.2 }); a.tone(o, { d: .22, f: 230, f2: 90, type: 'sawtooth', g: .4, vib: 20, vf: 40 }); },
  splat(a, p) { const o = a.out(p, .7, 24); a.nz(o, { d: .16, f: 520, f2: 170, type: 'lowpass', g: 1.5 }); for (let i = 0; i < 4; i++) a.tone(o, { t: .04 + i * .06, d: .07, f: 300 + Math.random() * 200, f2: 520, g: .2 }); },
  ice(a, p, k) { const o = a.out(p, .32 * k, 20); a.nz(o, { d: .04, f: 5200, q: 3, g: 1 }); a.nz(o, { t: .05, d: .09, f: 2600, q: 2, g: .7 }); a.tone(o, { d: .09, f: 2100 + Math.random() * 900, f2: 1500, type: 'triangle', g: .1 }); },
  snap(a, p, k) { const o = a.out(p, .6 * k, 26); for (let i = 0; i < 5; i++) a.nz(o, { t: i * .035 + Math.random() * .02, d: .05, f: 3000 + Math.random() * 3500, q: 4, g: 1 }); a.tone(o, { d: .3, f: 1500, f2: 2350, type: 'triangle', g: .12 }); },
  shatter(a, p) { const o = a.out(p, .95, 34); a.nz(o, { a: .001, d: .3, f: 4200, f2: 1500, q: .6, g: 1.6 }); for (let i = 0; i < 12; i++) a.tone(o, { t: .03 + Math.random() * .5, d: .16, f: 1800 + Math.random() * 3600, f2: 1500 + Math.random() * 2000, type: 'triangle', g: .13 }); a.tone(o, { d: .2, f: 160, f2: 60, g: .7 }); },
  // ---------- Атмосфера ----------
  stepT(a, p, k) { const o = a.out(p, .30 * k); a.tone(o, { d: .09, f: 125 + Math.random() * 25, f2: 72, g: .7 }); a.nz(o, { d: .06, f: 420, f2: 180, g: .6, type: 'lowpass' }); if (Math.random() < .16) a.tone(o, { t: .04, a: .03, d: .14, f: 330 + Math.random() * 80, f2: 290, type: 'sawtooth', g: .03, vib: 18, vf: 14 }); },
  drip(a, p, k) { const o = a.out(p, .3 * k, 14), f = 900 + Math.random() * 700; a.tone(o, { d: .05, f, f2: f * 1.7, g: .5 }); a.tone(o, { t: .06, d: .18, f: f * .62, f2: f * .9, g: .16 }); },
  tink(a, p, k) { const o = a.out(p, .3 * k, 22); a.nz(o, { d: .03, f: 4200, q: 3, g: .7 }); a.tone(o, { t: .02, d: .5, f: 2350, f2: 2290, g: .06 }); a.tone(o, { d: .3, f: 118, f2: 60, type: 'triangle', g: .25 }); },
  groan(a, p, k) { const o = a.out(p, .34 * k, 42), f = 74 + Math.random() * 30; a.tone(o, { a: .5, d: 1.9, f, f2: f * .82, type: 'sawtooth', g: .22, vib: 7, vf: 5 }); a.tone(o, { t: .3, a: .4, d: 1.4, f: f * 4.1, f2: f * 3.6, type: 'triangle', g: .08, vib: 16, vf: 9 }); },
  wire(a, p, k) { const o = a.out(p, .22 * k, 20), f = 300 + Math.random() * 90; a.tone(o, { a: .7, d: 2.1, f, f2: f * 1.12, g: .22, vib: 9, vf: 3.4 }); a.nz(o, { a: .6, d: 1.8, f: 700, f2: 480, q: 3, g: .3 }); },
  mumble(a, p, k) { a.voice(1.4 + Math.random() * 1.8, { pitch: 96 + Math.random() * 60, pos: p, gain: .13 * k, range: 12 }); a.nz(a.out(p, .1 * k, 12), { a: .2, d: 2.4, f: 2100, q: .7, g: .5 }); },
  ember(a, p) { const o = a.out(p, .2, 12); for (let i = 0; i < 3; i++) a.nz(o, { t: Math.random() * .5, d: .02, f: 1500 + Math.random() * 2600, q: 2, g: .8 }); },
  rattle(a, p, k) { const o = a.out(p, .14 * k, 14), f = 2300 + Math.random() * 700; for (let i = 0; i < 6; i++) a.tone(o, { t: i * .055 + Math.random() * .02, d: .07, f: f * (i % 2 ? 1.21 : 1), g: .4 * (1 - i * .13) }); },
  boom(a, p) { const o = a.out(p, 2.2, 95); a.tone(o, { d: 1.1, f: 74, f2: 36, g: 1 }); a.nz(o, { d: .4, f: 700, f2: 120, type: 'lowpass', g: 1 }); a.tone(o, { d: 1.9, f: 196, f2: 190, type: 'triangle', g: .3 }); a.tone(o, { d: 1.4, f: 287, f2: 281, type: 'triangle', g: .18 }); },
  valve(a, p) { const o = a.out(p, .5); a.nz(o, { a: .04, d: 1.7, f: 3800, f2: 1500, g: .9 }); a.nz(o, { d: .08, f: 700, g: .8 }); },
};
