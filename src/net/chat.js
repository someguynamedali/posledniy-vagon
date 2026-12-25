// Чат комнаты. Сообщения идут через хозяина: он подписывает их именем отправителя и рассылает всем, поэтому порядок у всех одинаковый.
// Работает и онлайн, и по Wi-Fi. Нигде не сохраняется: хозяин помнит последние строки, только пока открыта комната.
const $ = s => document.querySelector(s), LONG = 120, KEEP = 40, SHOW = 4;
export const QUICK = ['Иди сюда', 'Помоги!', 'Враги!', 'Жди меня', 'Поехали', 'Нужны патроны', 'Нужна аптечка', 'Да', 'Нет', 'Спасибо'];
// Чужое устройство могло прислать что угодно: управляющие и невидимые знаки убираются, на экран текст попадает только как текст
export const cleanText = s => typeof s === 'string' ? s.slice(0, 400).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim().slice(0, LONG) : '';
// Не больше пяти сообщений подряд, дальше одно в две секунды
export const allow = c => { const t = performance.now(); c.chatN = Math.min(5, (c.chatN ?? 5) + (t - (c.chatT || t)) / 2000); c.chatT = t; if (c.chatN < 1) return false; c.chatN--; return true; };
export class Chat {
  constructor(app) {
    this.app = app; this.L = []; this.unread = 0; this.from = ''; const box = $('#chQuick'); for (const q of QUICK) { const b = document.createElement('button'); b.type = 'button'; b.textContent = q; b.addEventListener('click', () => this.send(q)); box.append(b); }
    $('#bChat').addEventListener('click', () => this.open()); $('#rmChat').addEventListener('click', () => this.open()); $('#chClose').addEventListener('click', () => this.shut()); $('#chForm').addEventListener('submit', e => { e.preventDefault(); this.send($('#chIn').value); });
    addEventListener('keydown', e => { if (this.on) { if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.shut(); } else e.stopPropagation(); return; } if (e.code === 'Enter' && !e.repeat && this.free()) { e.preventDefault(); this.open(); } }, true);
  }
  get on() { return $('#chat').classList.contains('on'); }
  free() { const g = this.app.game, u = this.app.ui; return !!this.app.net && g.mode === 'play' && !g.held && !g.reading && !u.panel && !u.noteDone; }
  live(v) { document.body.classList.toggle('coop', v); if (!v) { this.L.length = 0; this.unread = 0; this.from = ''; $('#chIn').value = ''; this.draw(); $('#chatLog').textContent = ''; } }
  open() {
    const a = this.app, g = a.game, id = document.querySelector('.screen.on')?.id || ''; if (!a.net || (id ? id !== 'room' : !this.free())) return; this.from = id; if (!id) { g.held = true; a.input.active = false; a.input.reset(); a.input.unlock(); }
    $('#chWarn').textContent = id ? '' : 'Мир не останавливается, пока открыт чат.'; this.unread = 0; $('#chatLog').textContent = ''; this.draw(); a.ui.show('chat'); if (!a.input.touch) $('#chIn').focus();
  }
  shut() { if (!this.on) return; $('#chIn').blur(); if (this.from) this.app.ui.show(this.from); else this.app.play(); }
  send(x) { x = cleanText(x); if (!x) return; const n = this.app.net; if (!n) return; if (n.client && !this.app.link?.ok) return this.add({ x: 'Нет связи, сообщение не отправлено.' }); $('#chIn').value = ''; n.chat(x); if (n.client) { clearTimeout(this.wt); this.wt = setTimeout(() => this.add({ x: 'Сообщение не дошло. Проверьте связь; если она есть, хозяину нужно обновить игру.' }), 6000); } if (!this.from && this.on) this.shut(); }
  // o: { k — номер игрока, n — имя, x — текст }; без номера — пояснение самой игры
  add(o, quiet) {
    const own = o.k !== undefined && o.k === (this.app.net?.client ? this.app.net.k : 0); if (own || o.k === undefined) clearTimeout(this.wt); const m = { k: o.k, n: String(o.n || '').slice(0, 14), x: cleanText(o.x), own }; if (!m.x) return; this.L.push(m); if (this.L.length > KEEP) this.L.shift();
    if (!quiet) { if (!this.on) { if (!own) this.unread++; const g = $('#chatLog'), li = this.row(m); g.append(li); while (g.children.length > SHOW) g.firstChild.remove(); setTimeout(() => li.remove(), 9000); } if (!own && m.k !== undefined) { this.app.net?.speak?.(m.k, m.x); this.app.game.sound.play('tick', null, .7); } } this.draw();
  }
  all(L) { if (!Array.isArray(L)) return; this.L.length = 0; for (const o of L.slice(-KEEP)) if (o && typeof o === 'object') this.add(o, true); this.draw(); }
  row(m) { const li = document.createElement('li'); if (m.k === undefined) li.className = 'sys'; else { const b = document.createElement('b'); b.textContent = m.own ? 'Вы' : m.n; if (m.own) li.className = 'own'; li.append(b, ' '); } li.append(m.x); return li; }
  draw() { const n = this.unread; $('#chN').hidden = !n; $('#chN').textContent = n > 9 ? '9+' : n; $('#rmChat').textContent = n ? `Чат (${n})` : 'Чат'; const l = this.L[this.L.length - 1], r = $('#rmSaid'); r.textContent = ''; if (l) r.append(...this.row(l).childNodes); if (!this.on && !n) return; const u = $('#chList'); u.textContent = ''; if (!this.L.length) { const li = document.createElement('li'); li.className = 'sys'; li.textContent = 'Пока пусто. Нажмите готовую фразу или напишите своё.'; u.append(li); } for (const m of this.L) u.append(this.row(m)); u.scrollTop = u.scrollHeight; }
}
