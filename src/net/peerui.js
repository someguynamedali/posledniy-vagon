// Интерфейс далёкого игрока. Логика станции на телефоне хозяина обращается к нему как к обычному экрану,
// а он пересылает гостю готовые надписи и строки панелей. Кнопки остаются здесь: гость присылает только номер строки.
import { UI } from '../ui.js';
const COMMON = /^(Детали|Редкая|Топливо|Канистра|Бак|Починено|На карте|Сигналы|Поезд)/;
export const shared = t => COMMON.test(t);
export class PeerUI extends UI {
  constructor(net, c) { super(); this.net = net; this.c = c; this.id = 0; this.v = null; this.dirty = false; this.gk = ''; }
  tell(o) { this.net.to(this.c, o); }
  size() { } set() { } show() { } tasks() { } sub() { } saved() { } use() { } threat() { } dead() { } frame() { } place() { } first() { } scroll() { return 0; }
  inv() { this.c.dirty = 1; }
  toast(x) { if (!this.net.actor) return this.net.ui.toast(x); this.tell({ t: 'toast', x }); if (shared(x)) this.net.others(this.c, `${this.c.name}: ${x}`); }
  hint(x) { if (!this.net.actor) return this.net.ui.hint(x); this.tell({ t: 'hint', x }); } mark(h) { this.tell({ t: 'mark', h: h ? 1 : 0 }); }
  hurt() { const d = this.net.game.dmgDir; this.tell({ t: 'hurt', x: d?.x, z: d?.z }); }
  train(c, hit) { if (hit) this.net.ui.train(c, hit); }
  gauge(n, k = 0, c = '') { const q = n ? n + c + Math.round(k * 20) : ''; if (q !== this.gk) { this.gk = q; this.tell({ t: 'gauge', a: n ? [n, Math.round(k * 100) / 100, c] : [] }); } }
  note(title, text, done) { this.noteDone = () => { if (!this.noteDone) return; this.noteDone = null; done(); }; this.tell({ t: 'note', a: title, b: text }); }
  clear() { this.noteDone = null; if (this.panel) this.shut(); this.flush(); }
  // Панель собирается теми же функциями, что и на экране хозяина: выбор, список, мастерская
  open(title, text) { this.panel = true; this.id++; this.v = { t: 'view', id: this.id, a: title, b: text, c: '', L: [], F: [] }; this.dirty = true; }
  shut() { this.panel = false; this.close = null; this.keys = null; this.v = null; this.dirty = true; }
  cls(c) { this.v.c = c; } h3(t) { this.v.L.push(['h', t]); } pic() { this.v.L.push(['p']); }
  btn(t, small, right, fn, off) { const r = ['b', t, small || 0, right || 0, off ? 1 : 0, '']; this.v.F[this.v.L.length] = off ? null : fn; this.v.L.push(r); return { set className(c) { r[5] = c; }, classList: { toggle: (c, on) => { if (on) r[5] = c; } } }; }
  flush() { if (!this.dirty) return; this.dirty = false; const v = this.v; this.tell(v ? { t: 'view', id: v.id, a: v.a, b: v.b, c: v.c, L: v.L, x: this.close ? 1 : 0 } : { t: 'shut' }); }
  choice(a, b, o) { if (this.net.camp) this.net.say(this.c, `${a}: решает ${this.c.name}`); super.choice(a, b, o); }
  // Нажатие принимается только с той панели, что сейчас открыта: двойное касание ничего не купит дважды
  press(id, i) { const f = this.v && this.v.id === id && this.v.F[i]; if (f) f(); }
}
