// Редактор внешности: строки выбора и вращаемое зеркало. Всё хранится на устройстве одним коротким кодом
import { PARTS, GUN, isTint, decode, encode, tidy, random, cleanName, BASE } from '../looks.js';
import { mine } from '../wallet.js';
import { Mirror } from './mirror.js';
import { store } from '../game.js';
const $ = s => document.querySelector(s), KEY = 'last-wagon-look', css = c => `rgb(${c.map(v => Math.round(Math.min(1, v ** .72) * 245)).join()})`;
const ACTS = [['', 'Стоит'], ['walk', 'Идёт'], ['run', 'Бежит'], ['aim', 'Целится'], ['fire', 'Стреляет'], ['load', 'Перезаряжает'], ['fall', 'Падает']];
// Профиль игрока: имя, внешность и постоянный номер, по которому хозяин узнаёт вернувшегося
export const me = { name: '', look: BASE, token: '' };
export function loadMe() { try { const o = JSON.parse(store.get(KEY) || '{}'); me.name = cleanName(o.name); me.look = tidy(o.look || BASE); me.token = /^[a-z0-9]{12,24}$/.test(o.token) ? o.token : ''; } catch { } if (!me.token) { const a = new Uint8Array(16); crypto.getRandomValues(a); me.token = [...a].map(v => (v % 36).toString(36)).join(''); saveMe(); } return me; }
export const saveMe = () => store.set(KEY, JSON.stringify(me));
export class Editor {
  constructor(game) {
    this.game = game; this.on = this.live = false; this.done = () => { }; for (const id of ['#lookPic', '#shPic']) { const pic = $(id); let x = null; pic.addEventListener('pointerdown', e => { x = e.clientX; pic.setPointerCapture?.(e.pointerId); }); pic.addEventListener('pointermove', e => { if (x === null) return; this.mirror?.drag(e.clientX - x); x = e.clientX; }); for (const t of ['pointerup', 'pointercancel']) pic.addEventListener(t, () => { x = null; }); }
    $('#lookOk').addEventListener('click', () => this.close()); $('#lookRnd').addEventListener('click', () => { this.o = decode(random(id => mine(id.replace(/\d+$/, ''), +/\d+$/.exec(id)[0]), encode(this.o))); this.rows(); this.fresh(); });
    $('#lookName').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
    const A = $('#lookActs'); for (const [k, t] of ACTS) { const b = document.createElement('button'); b.textContent = t; b.addEventListener('click', () => { this.mirror?.play(k); for (const q of A.children) q.classList.toggle('sel', q === b); }); A.append(b); }
  }
  // Одна сцена с фигурой на редактор и магазин: открыта она или нет
  stage(on) { if (on) { this.mirror ||= new Mirror(this.game); this.live = true; } else { this.live = false; this.mirror.close(); } }
  open(done) { this.done = done; this.o = decode(me.look); this.stage(true); this.mirror.gun(null); this.mirror.play(''); [...$('#lookActs').children].forEach((b, i) => b.classList.toggle('sel', !i)); this.mirror.show(me.look); $('#lookName').value = me.name; this.rows(); this.on = true; $('.lookR').scrollTop = 0; }
  // Чужого в списках нет: вещи из магазина появляются здесь после покупки
  rows() {
    const L = $('#lookRows'); L.textContent = ''; for (const p of PARTS) { const [k, n, V] = p, has = isTint(p) ? null : V.map((_, i) => i).filter(i => mine(k, i)); if (GUN[k] && has.length < 2) continue; const d = document.createElement('div'), t = document.createElement('span'); t.textContent = n; d.append(t);
      if (isTint(p)) { const w = document.createElement('div'); w.className = 'sw'; V.forEach((c, i) => { const b = document.createElement('button'), e = document.createElement('i'); e.style.background = css(c); b.append(e); b.setAttribute('aria-label', `${n} ${i + 1}`); b.classList.toggle('sel', this.o[k] === i); b.addEventListener('click', () => { this.o[k] = i; [...w.children].forEach((q, j) => q.classList.toggle('sel', j === i)); this.fresh(); }); w.append(b); }); d.append(w); }
      else { const w = document.createElement('div'), b = document.createElement('b'); w.className = 'step'; const go = s => { this.o[k] = has[(Math.max(0, has.indexOf(this.o[k])) + s + has.length) % has.length]; b.textContent = V[this.o[k]]; if (GUN[k]) this.mirror.gun(GUN[k], this.o[k]); else this.mirror.gun(null); this.fresh(); }, mk = (s, c, a) => { const q = document.createElement('button'); q.textContent = c; q.setAttribute('aria-label', `${n}: ${a}`); q.addEventListener('click', () => go(s)); return q; }; b.textContent = V[this.o[k]]; w.append(mk(-1, '‹', 'назад'), b, mk(1, '›', 'дальше')); d.append(w); } L.append(d); }
  }
  // Модель пересобирается, когда пальцы остановились: быстрые нажатия не копят работу
  fresh() { clearTimeout(this.ft); this.ft = setTimeout(() => { if (this.on) this.mirror.show(encode(this.o)); }, 90); }
  update(dt) { this.mirror.update(dt); }
  close() { if (!this.on) return; clearTimeout(this.ft); this.on = false; me.name = cleanName($('#lookName').value); me.look = encode(this.o); saveMe(); this.stage(false); document.activeElement?.blur?.(); this.done(); }
}
