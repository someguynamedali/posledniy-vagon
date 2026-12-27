// Магазин: слева фигура или оружие, справа товары. Выбранное сразу примеряется, но надевается только купленное
import { GOODS, GUN, TINT, PARTS, decode, encode, pic, paid } from './looks.js';
import { me, saveMe } from './net/editor.js';
import { wallet, buy, has, coins } from './wallet.js';
const $ = s => document.querySelector(s), nameOf = k => PARTS.find(p => p[0] === k)[1];
const SETS = [['Путеец', 0, 3], ['Проводник «Восхода»', 3, 6], ['Химзащита', 6, 9], ['Полярник', 9, 12], ['Рельсовая броня', 12, 15], ['Отдельно', 15, 16]];
export class Shop {
  constructor(game, editor) {
    this.game = game; this.ed = editor; this.on = false; this.tab = 'wear'; this.at = null;
    for (const b of $('#shTabs').children) b.addEventListener('click', () => { this.tab = b.dataset.k; this.at = null; this.o = decode(me.look); this.fill(); this.show(); $('#shList').scrollTop = 0; });
    $('#shBack').addEventListener('click', () => this.close()); $('#shGo').addEventListener('click', () => this.go());
  }
  open(done) { this.done = done; this.on = true; this.at = null; this.o = decode(me.look); this.ed.stage(true); this.ed.mirror.play(''); this.fill(); this.show(); $('#shList').scrollTop = 0; }
  close() { if (!this.on) return; this.on = false; clearTimeout(this.ft); this.ed.stage(false); document.activeElement?.blur?.(); this.done(); }
  worn(g) { return decode(me.look)[g.k] === g.v; }
  fill() {
    $('#shMoney').textContent = coins(wallet.m); for (const b of $('#shTabs').children) { const s = b.dataset.k === this.tab; b.classList.toggle('sel', s); b.setAttribute('aria-pressed', s); }
    const L = $('#shList'); L.textContent = ''; const groups = this.tab === 'wear' ? SETS.map(([n, a, b]) => [n, GOODS.slice(a, b)]) : Object.keys(GUN).map(k => [nameOf(k), GOODS.filter(g => g.k === k)]);
    for (const [n, list] of groups) { const h = document.createElement('h3'), box = document.createElement('div'); h.textContent = n; box.className = 'goods'; for (const g of list) { const b = document.createElement('button'), p = document.createElement('i'), t = document.createElement('b'), s = document.createElement('small'); b.dataset.id = g.id; p.innerHTML = pic(g.k, g.v, encode(this.tint(g, decode(me.look)))); t.textContent = g.n; b.append(p, t, s); b.addEventListener('click', () => this.pick(g)); box.append(b); } L.append(h, box); }
    this.marks();
  }
  marks() { for (const b of document.querySelectorAll('#shList button')) { const g = GOODS.find(g => g.id === b.dataset.id), own = has(g.id), on = this.worn(g); b.lastChild.textContent = on ? 'Надето' : own ? 'Куплено' : g.p + ' ж.'; if (on && GUN[g.k]) b.lastChild.textContent = 'Стоит'; b.className = [this.at === g ? 'sel' : '', own ? 'own' : '', !own && wallet.m < g.p ? 'far' : ''].join(' ').trim(); b.setAttribute('aria-pressed', this.at === g); } }
  // Вещь продаётся в своём цвете с листа референса. Купленная и перекрашенная остаётся в цвете игрока
  tint(g, o) { return !this.worn(g) && g.c != null && TINT[g.k] ? { ...o, [TINT[g.k]]: g.c } : o; }
  pick(g) { this.at = g; this.o = { ...this.tint(g, decode(me.look)), [g.k]: g.v }; this.marks(); this.show(); }
  show() {
    const g = this.at, own = g && has(g.id), on = g && this.worn(g), b = $('#shGo'), gun = g && GUN[g.k]; $('#shT').textContent = g ? g.n : this.tab === 'wear' ? 'Выберите вещь' : 'Выберите отделку'; $('#shD').textContent = g ? g.t : 'Жетоны дают за станции и главы. Настоящие деньги не нужны, на бой вещи не влияют.';
    b.hidden = !g; $('.shB').classList.toggle('idle', !g); if (g) { const less = g.p - wallet.m; b.disabled = !own && less > 0; b.textContent = on ? (gun ? 'Вернуть заводскую' : 'Снять') : own ? (gun ? 'Поставить' : 'Надеть') : less > 0 ? `Не хватает ${coins(less)}` : `Купить за ${g.p}`; }
    clearTimeout(this.ft); this.ft = setTimeout(() => { if (!this.on) return; const M = this.ed.mirror; if (gun || !g && this.tab === 'guns') { const k = gun || 'smg', key = Object.keys(GUN).find(q => GUN[q] === k); M.gun(k, this.o[key]); } else { M.gun(null); M.show(encode(this.o)); } }, 60);
  }
  go() {
    const g = this.at; if (!g) return; const now = decode(me.look); if (this.worn(g)) { now[g.k] = 0; this.o = { ...now }; this.game.sound.play('pick'); } else { const fresh = !has(g.id); if (fresh && !buy(g.id)) return; Object.assign(now, this.tint(g, now), { [g.k]: g.v }); this.o = { ...now }; this.game.sound.play(fresh ? 'power' : 'pick'); }
    me.look = encode(now); saveMe(); $('#shMoney').textContent = coins(wallet.m); this.marks(); this.show();
  }
}
