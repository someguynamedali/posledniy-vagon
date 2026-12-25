// Темп кадров, автоматическое разрешение и диагностический счётчик. Решения принимаются по замерам, а не по названию телефона:
// раз в две секунды смотрим, какая доля кадров опоздала. Один плохой замер ничего не меняет, а неудачная попытка
// поднять качество удваивает паузу до следующей — поэтому картинка не «дышит». Если две ступени вниз кадр не ускорили,
// значит, занят процессор, а не видеочип: разрешение возвращается, мутная картинка тут не поможет.
const STEPS = [1, .88, .77, .68, .6, .53, .46];

export class Tempo {
  // res(s) — сменить разрешение (доля от высоты кадра профиля), weak() — профиль тяжёл даже на нижней границе разрешения
  constructor(gl, res, weak) { Object.assign(this, { gl, res, weak, P: 16.7, k: 1, s: 1, floor: .6, auto: true, cap: 'auto', last: 0, t0: 0, from: 0, hold: 0, wait: 20000, tried: -1e9, bad: 0, good: 0, heavy: 0, was: 0, top: 1, vain: 0, stuck: 0, dull: 90000, lo: 99, ln: 0, sync: null }); this.clear(); }
  clear() { this.n = this.late = this.sum = this.early = this.seen = 0; }
  // Первые кадры после загрузки, паузы или смены настроек — не замер
  settle(ms = 1500) { this.from = performance.now() + ms; this.bad = this.good = 0; this.clear(); }
  // Смена профиля или настроек вручную: начинаем с полного разрешения
  reset() { this.s = 1; this.k = Math.max(this.kMin, Math.min(this.k, this.kMax)); this.hold = 0; this.wait = 20000; this.tried = -1e9; this.heavy = this.was = this.vain = this.stuck = 0; this.dull = 90000; this.settle(); }
  // Новая локация — новая нагрузка: разрешаем попробовать снова, но помним прошлые неудачи
  place() { this.wait = Math.max(20000, this.wait / 4); this.hold = Math.min(this.hold, performance.now() + this.wait); this.stuck = this.was = this.vain = 0; this.settle(); }
  get kMax() { return Math.max(1, Math.round(33.3 / this.P)); }
  get kMin() { return this.cap === '30' ? this.kMax : this.cap === '60' ? Math.max(1, Math.round(16.7 / this.P)) : this.P < 10 ? 2 : 1; }
  // Вызывается на каждое обновление экрана; true — пора рисовать. least — наименьший промежуток, мс (меню и пауза рисуются реже)
  tick(ts, least = 0) {
    const d = ts - this.t0; this.t0 = ts; if (d > 5 && d < this.lo) this.lo = d; if (++this.ln >= 90) { if (this.lo < 40) this.P = Math.min(17, this.lo); this.lo = 99; this.ln = 0; }
    if (this.k < this.kMin) this.k = this.kMin; if (this.k > this.kMax) this.k = this.kMax;
    if (this.sync) { if (this.gl.getSyncParameter(this.sync, this.gl.SYNC_STATUS) === this.gl.SIGNALED) this.early++; this.seen++; this.gl.deleteSync(this.sync); this.sync = null; }
    if (ts - this.last < Math.max(least, this.P * this.k) - this.P * .5) return false; this.last = ts; return true;
  }
  // После отрисовки: метка в очереди видеочипа покажет, успел ли он до следующего обновления экрана
  drawn() { if (this.k > 1 && !this.sync) { try { this.sync = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0); this.gl.flush(); } catch { this.sync = null; } } }
  // raw — мс между показанными кадрами боя
  frame(raw) {
    const now = performance.now(); if (now < this.from || raw > 250) return; this.n++; this.sum += raw; if (raw > this.P * (this.k + .6)) this.late++; if (this.sum < 2000 || this.n < 15) return;
    const q = this.late / this.n, avg = this.sum / this.n, e = this.seen ? this.early / this.seen : -1; this.clear();
    if (q > .15) {
      this.good = 0; if (++this.bad < 2 && q < .6) return; this.bad = 0; if (now - this.tried < 60000) this.wait = Math.min(this.wait * 2, 600000); this.hold = now + this.wait;
      if (this.k < this.kMax) this.k++; else if (!this.lower(now, avg) && avg > 36 && ++this.heavy >= 3) { this.heavy = 0; this.weak(avg); } this.settle(700);
    } else if (q < .04) {
      this.bad = this.heavy = this.was = this.vain = 0; const up = this.auto && this.s < 1; if (++this.good < (up && this.k > 1 && e >= 0 && e < .75 ? 15 : 5) || now < this.hold) return; this.good = 0;
      if (up) this.set(this.next(-1)); else if (this.k > this.kMin && (e < 0 || e > .95)) this.k--; else return; this.tried = now; this.settle(700);
    } else this.good = 0;
  }
  // Ступень вниз по разрешению; false — некуда или незачем
  lower(now, avg) {
    if (!this.auto || now < this.stuck) return false; const less = this.next(1) >= this.floor - .02;
    if (this.was && avg > this.was * .97) this.vain++; else { this.vain = 0; this.top = this.s; } this.was = avg;
    if (this.vain > 1 || this.vain && !less) { this.stuck = now + (this.dull = Math.min(this.dull * 2, 1440000)); this.was = this.vain = 0; if (this.s < this.top) this.set(this.top); return false; }
    if (!less) return false; this.set(this.next(1)); return true;
  }
  next(d) { let i = 0; STEPS.forEach((v, k) => { if (Math.abs(v - this.s) < Math.abs(STEPS[i] - this.s)) i = k; }); return STEPS[Math.max(0, i + d)] ?? 0; }
  set(s) { this.s = Math.max(this.floor, s); this.res(this.s); }
}

// Счётчик: пишет два числа за кадр, всё остальное считает дважды в секунду и только когда он виден на экране
const N = 600;
export class Meter {
  constructor(el) { this.el = el; this.d = new Float32Array(N); this.tmp = new Float32Array(N); this.clear(); }
  clear() { this.n = 0; this.t = 0; this.logic = this.draw = 0; this.long = 0; }
  push(raw, logic, draw) { this.d[this.n++ % N] = raw; if (raw > 50) this.long++; this.logic += (logic - this.logic) * .08; this.draw += (draw - this.draw) * .08; }
  stats() { const n = Math.min(this.n, N), a = this.tmp.subarray(0, n); a.set(this.d.subarray(0, n)); a.sort(); let s = 0; for (const v of a) s += v; const w = Math.max(1, Math.round(n / 100)); let x = 0; for (let i = n - w; i < n; i++) x += a[i]; const at = p => a[Math.min(n - 1, Math.floor(n * p))] || 0; return { n, fps: n ? 1000 * n / s : 0, avg: n ? s / n : 0, med: at(.5), p95: at(.95), max: a[n - 1] || 0, low: n ? 1000 * w / x : 0, long: this.long }; }
  show(ts, info) { if (ts - this.t < 500) return; this.t = ts; const s = this.stats(), r = info(), f = (v, k = 0) => v.toFixed(k); this.el.textContent = `${f(s.fps)} к/с, просадки до ${f(s.low)} · темп ${r.pace}\nкадр ${f(s.avg, 1)} мс, 95% ${f(s.p95)}, худший ${f(s.max)}, длинных ${s.long}\nлогика ${f(this.logic, 1)} · отрисовка ${f(this.draw, 1)} мс · ${r.calls} выз. · ${f(r.tris / 1000)} тыс. тр.\n${r.w}×${r.h} (${f(r.s * 100)}%) · ${r.name}${r.heap ? ` · память ${f(r.heap)} МБ` : ''}\nгеометрия ${r.geo} · текстуры ${r.tex} · клетки ${r.cells}`; }
}
