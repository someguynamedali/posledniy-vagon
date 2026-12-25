// Рюкзак, общее хранилище поезда и вещи на полу.
// Правила отдельно от экрана: любое изменение делает только do(). В одиночной игре и у хозяина оно выполняется сразу,
// гость отправляет просьбу хозяину и видит результат, когда тот подтвердил. Поэтому вещь не может раздвоиться или достаться двоим.
import * as THREE from 'three';
import { WPN } from './game.js';
import { raycast } from './level.js';
const $ = s => document.querySelector(s), hyp = Math.hypot;
export const GUN = ['pistol', 'shotgun', 'smg', 'rifle'], KIND = { pistol: 'ammo', shotgun: 'shells', smg: 'smga', rifle: 'rifa' };
// Сколько помещается в одну ячейку
const STACK = { pistol: 32, shotgun: 10, smg: 60, rifle: 10, med: 2, flares: 4 }, BOXN = { pistol: 192, shotgun: 60, smg: 360, rifle: 75, med: 10, flares: 12 }, FLOOR = 24;
const WHAT = { pistol: 'Патроны для пистолета', shotgun: 'Патроны для дробовика', smg: 'Патроны для ПП', rifle: 'Патроны для винтовки', med: 'Аптечка', flares: 'Сигнальные патроны' };
const D = (p, x = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/>${x}</svg>`;
const ICO = {
  g_pistol: D('M3 7h17v4h-9l-1 3H7l-2 6H2l2-9H3z'), g_shotgun: D('M1 11l5-2h17M6 12h11M6 9l-1 4-4 2z'), g_smg: D('M2 9h16v3h4M8 12l-1 6h3l1-6M13 12v7M2 9v6l4-3'), g_rifle: D('M1 14l5-4h17M6 13h7M9 6h7M10 6v4M15 6v4M6 10v3l-5 3z'),
  a_pistol: D('M5 20V9l2-4 2 4v11zM11 20V9l2-4 2 4v11zM17 20V9l1.500-3L20 9v11z'), a_shotgun: D('M5 4h5v13H5zM5 17h5v3H5zM14 4h5v13h-5zM14 17h5v3h-5z'), a_smg: D('M8 3h7l1 17H9zM8.500 8h7M9 13h7'), a_rifle: D('M4 20V10l2-7 2 7v10zM10 20V10l2-7 2 7v10zM16 20V10l2-7 2 7v10z'),
  med: D('M3 7h18v13H3zM8 7V4h8v3M12 10v7M8.500 13.500h7'), flares: D('M9 21V9h6v12zM12 6V2M7 6L5 4M17 6l2-2'), bolts: D('M8 3h8l4 6-4 6H8L4 9zM12 9m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M10 15v6h4v-6'), cans: D('M5 8l4-4h10v17H5zM10 4v3h6M9 11l6 6M15 11l-6 6'), parts: D('M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2'), rare: D('M12 2l8 7-8 13L4 9zM4 9h16M9 9l3 13 3-13'), fuel: D('M4 21V4h10v17M4 11h10M14 8h3l3 3v7a1.500 1.500 0 0 1-3 0v-4h-3'), note: D('M5 3h10l4 4v14H5zM8 10h8M8 14h8M8 18h5'), story: D('M8 12a4 4 0 1 1 3.500-6L21 6v4h-3v3h-3v-3h-3.500A4 4 0 0 1 8 12z')
};
const TABS = [['gun', 'Оружие'], ['med', 'Медицина'], ['res', 'Ресурсы'], ['story', 'Сюжет'], ['box', 'Хранилище']];
const box = G => { const b = G.box ||= {}; b.g ||= {}; return b; };

export class Bag {
  constructor(g) { this.g = g; this.floor = []; this.fk = ''; this.tab = 'gun'; this.sel = ''; this.q = 0; this.msg = ''; this.play = this.show = () => { }; this.dom(); }
  // ---------- Вместимость ----------
  // Оружие в руках, канистры, детали и сюжетные вещи места не занимают: из-за полного рюкзака нельзя застрять
  has(k, i = this.g.S.inv) { return k === 'med' || k === 'flares' ? i[k] : i.res[k]; }
  add(k, n, i = this.g.S.inv) { if (k === 'med' || k === 'flares') i[k] += n; else i.res[k] += n; }
  used(i = this.g.S.inv) { let n = 0; for (const k in STACK) n += Math.ceil(this.has(k, i) / STACK[k]); return n; }
  cap() { const S = this.g.S; return 10 + (S.G.up.store ? 5 : 0) + (S.run?.wag.includes('store') ? 7 : 0); }
  // Сколько ещё поместится. Неполная ячейка дополняется даже в полном рюкзаке
  fit(k, n = 1e9) { const h = this.has(k), st = STACK[k], free = Math.max(0, this.cap() - this.used()), lim = k === 'med' ? this.g.medMax() : k === 'flares' ? 1e9 : this.g.maxOf(k); return Math.max(0, Math.min(n, Math.ceil(h / st) * st - h + free * st, lim - h)); }
  // Награда: что не поместилось, ложится в хранилище поезда, а если и там полно, на пол. Возвращает взятое с собой
  gain(k, n) { const a = this.fit(k, n), b = box(this.g.S.G), r = Math.min(n - a, Math.max(0, BOXN[k] - (b[k] || 0))); if (a) this.add(k, a); if (r > 0) { b[k] = (b[k] || 0) + r; this.g.ui.toast(`В хранилище поезда: ${WHAT[k].toLowerCase()} (${r})`); } const l = n - a - Math.max(0, r); if (l > 0) { this.put(this.kind(k), l); this.g.ui.toast(`Некуда положить, оставлено рядом: ${WHAT[k].toLowerCase()} (${l})`); } return a; }
  // ---------- Вещи на полу ----------
  // Из раскладки станции сюда не попадает ничего: порядок её вещей одинаков у хозяина и гостя и не должен меняться
  lay() {
    const g = this.g, L = g.S.drops ||= [], k = JSON.stringify(L); if (g.stage.of === g.items && k === this.fk) return; this.fk = k; const old = new Map(this.floor.map(i => [i.id, i]));
    this.floor = L.map(d => { const o = old.get(d.i); if (o && o.d.q === d.q && o.lv === g.level) return o; const m = new THREE.Object3D(), i = { id: d.i, lv: g.level, d: { k: d.k, q: d.q, g: d.g, p: [d.x, 0, d.z] }, mesh: m, probe: { value: new THREE.Vector3() }, pos: new THREE.Vector3(d.x, .08, d.z) }; m.position.set(d.x, .01, d.z); m.rotation.y = (d.i * 1.7) % 6.28; g.level.probe(d.x, .3, d.z, i.probe.value); return i; });
    g.stage.fill(g.items, g.itemGeo, this.floor); g.refreshGlint();
  }
  spot() { const g = this.g, P = g.player, N = g.nav; for (const d of [.9, .6, 1.2]) for (const a of [0, .5, -.5, 1, -1, 1.7, -1.7, 2.6, 3.1]) { const x = P.x - Math.sin(P.yaw + a) * d, z = P.z - Math.cos(P.yaw + a) * d, c = N.cell(x, z); if (c < 0 || !N.free[c] || g.level.inTrain(x, 1, z) !== g.level.inTrain(P.x, 1, P.z)) continue; if (raycast(g.level.cols, P.x, .9, P.z, x - P.x, 0, z - P.z, q => q.occ)) continue; if ((g.S.drops || []).some(q => hyp(q.x - x, q.z - z) < .3)) continue; return [x, z]; } return [P.x, P.z]; }
  put(k, q, gun, at) { const S = this.g.S, L = S.drops ||= [], [x, z] = at || this.spot(), r = v => Math.round(v * 100) / 100, m = gun == null && L.find(d => d.k === k && hyp(d.x - x, d.z - z) < .7); if (m) m.q += q; else L.push({ i: S.dn = (S.dn || 0) + 1, k, q, x: r(x), z: r(z), ...(gun == null ? {} : { g: gun }) }); this.lay(); }
  // Чего не хватает, чтобы взять вещь. Пусто — можно
  no(d) { const k = this.unit(d.k); if (!k) return WPN[d.k] && d.g != null && this.g.S.inv[d.k] ? 'такое оружие уже есть' : ''; if (this.fit(k, 1)) return ''; const h = this.has(k), lim = k === 'med' ? this.g.medMax() : k === 'flares' ? 1e9 : this.g.maxOf(k); return h >= lim ? 'больше не унести' : 'рюкзак полон'; }
  unit(k) { return k === 'med' || k === 'flares' ? k : GUN.find(w => KIND[w] === k); }
  uses(near) {
    const out = [], g = this.g; if (!this.floor.length) return out; for (const i of this.floor) { if (near(i.pos.x, i.pos.z) || g.ride && !g.level.inTrain(i.pos.x, 1, i.pos.z)) continue; const d = i.d, u = this.unit(d.k), no = this.no(d), n = u ? `${WHAT[u]} (${d.q})` : WPN[d.k].name; out.push({ pos: i.pos, label: no ? `${n}: ${no}` : `Поднять: ${n}`, off: !!no, thin: true, act: () => this.pick(i.id) }); } return out;
  }
  pick(id) {
    const g = this.g, S = g.S, L = S.drops || [], d = L.find(q => q.i === id); if (!d || this.no(d)) return; const u = this.unit(d.k); if (u) { const n = this.fit(u, d.q); this.add(u, n); d.q -= n; g.ui.toast(`${WHAT[u]} +${n}${d.q ? '. Остальное не поместилось' : ''}`); if (d.q <= 0) L.splice(L.indexOf(d), 1); } else { L.splice(L.indexOf(d), 1); S.inv[d.k] = { mag: d.g }; g.give(d.k); g.ui.toast(WPN[d.k].name); }
    g.sound.play('pick'); this.lay(); g.ui.inv(g); if (this.open) this.draw();
  }
  // Поезд уходит: брошенное в вагоне убирают в хранилище, на станции остаётся брошенное снаружи
  sweep() { const g = this.g, S = g.S, b = box(S.G); for (const d of S.drops || []) { if (!g.level.inTrain(d.x, 1, d.z)) continue; const u = this.unit(d.k); if (u) b[u] = (b[u] || 0) + d.q; else if (!b.g[d.k]) b.g[d.k] = { mag: d.g }; else b[d.k] = (b[d.k] || 0) + d.g; } S.drops = []; }
  // ---------- Изменения ----------
  train() { const g = this.g, P = g.player; return !g.ch.noTrain && g.ch.n > 0 && g.level.inTrain(P.x, 1, P.z); }
  // Просьба игрока. a: equip, drop, put, get, give; k — что, w: 'g' — оружие, n — сколько, s — номер места, to — кому
  ask(a, o) { const N = this.g.net; this.msg = ''; if (N?.client) { N.op('bag', a, { i: o.k, w1: o.w1, n: o.n, s1: o.s, to: o.to }); this.busy = performance.now(); } else if (N) N.acting(() => this.do(a, o)); else this.do(a, o); this.draw(); }
  do(a, o) {
    const g = this.g, S = g.S, i = S.inv, k = o.k, gun = o.w1 === 'g', b = box(S.G), say = x => { g.ui.toast(x); if (g.net ? g.net.mine : true) this.msg = x; }; if (!(gun ? GUN.includes(k) : Object.hasOwn(STACK, k)) || g.player.hp <= 0) return; g.w.rel = g.w.heal = 0;
    const n = gun ? 1 : Math.max(0, Math.min(o.n | 0, a === 'get' ? b[k] || 0 : this.has(k))); if (!n) return;
    if (a === 'equip') { if (!gun || !i[k]) return; if (!i.slots.includes(k)) { if (!this.train()) return say('Сменить оружие со стойки можно только в поезде'); if (i.slots.length < 2) i.slots.push(k); else i.slots[o.s === 1 ? 1 : 0] = k; } i.cur = k; g.w.sw = 0; g.sound.play('mag'); }
    else if (a === 'get') { if (!this.train()) return; if (gun) { if (!b.g[k] || i[k]) return; i[k] = b.g[k]; delete b.g[k]; if (i.slots.length < 2) i.slots.push(k); i.cur ||= k; } else { const m = this.fit(k, n); if (!m) return say(`Не помещается: ${this.no({ k: this.kind(k) })}`); b[k] -= m; this.add(k, m); if (m < n) say(`Поместилось только ${m}`); } g.sound.play('pick'); }
    else {
      if (gun && (!i[k] || k === 'pistol')) return; let mag = gun ? i[k].mag : null;
      if (a === 'put') { if (!this.train()) return; if (gun) { if (b.g[k]) return say('В хранилище уже есть такое оружие'); b.g[k] = { mag }; } else { if ((b[k] || 0) + n > BOXN[k]) return say('В хранилище больше не помещается'); b[k] = (b[k] || 0) + n; } }
      else if (a === 'drop') { if ((S.drops || []).length >= FLOOR) return say('Вокруг слишком много вещей. Уберите лишнее в хранилище'); this.put(gun ? k : this.kind(k), n, mag); }
      else if (a === 'give') { const r = g.net?.gift?.(o.to, c => { if (gun) { if (g.S.inv[k]) return 'has'; const q = g.S.inv; q[k] = { mag }; if (q.slots.length < 2) q.slots.push(k); q.cur ||= k; } else { if (this.fit(k, n) < n) return 'full'; this.add(k, n); } g.ui.toast(`${c}: ${gun ? WPN[k].name : `${WHAT[k]} (${n})`} — вам`); g.sound.play('pick'); g.ui.inv(g); g.setView(); }); if (r) return say(r === 'full' ? 'У товарища нет места' : r === 'has' ? 'У товарища уже есть такое оружие' : 'Товарищ слишком далеко'); say('Передано'); }
      else return;
      if (gun) { i[k] = null; i.slots = i.slots.filter(q => q !== k); if (i.cur === k) { i.cur = i.slots[0] || null; g.w.sw = 0; } } else this.add(k, -n); g.sound.play('pick');
    }
    g.setView(); g.ui.inv(g); if (!g.net && this.train() && !g.ride && !g.def && !g.enemies.some(e => e.alive && e.state === 'chase')) g.checkpoint(true);
  }
  kind(k) { return KIND[k] || k; }
  // ---------- Экран ----------
  dom() { $('#bagX').addEventListener('click', () => this.shut()); $('#bBag').addEventListener('click', () => this.toggle()); const t = $('#bagTabs'); for (const [k, n] of TABS) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = n; b.addEventListener('click', () => { this.tab = k; this.sel = ''; this.q = 0; this.msg = ''; this.draw(); }); t.append(b); } }
  get open() { return $('#bag').classList.contains('on'); }
  toggle() { this.open ? this.shut() : this.show(); }
  start() { this.sel = ''; this.q = 0; this.msg = ''; if (this.tab === 'box' && !this.train()) this.tab = 'gun'; $('#bagW').textContent = this.g.net ? 'Мир не останавливается: враги могут подойти.' : 'Игра на паузе.'; this.g.ui.show('bag'); this.draw(); }
  shut(quiet) { if (!this.open) return; if (quiet) $('#bag').classList.remove('on'); else this.play(); }
  // Совместная игра: упавшему рюкзак закрывается, расстояние до товарища и ответы хозяина обновляются
  tick() { if (!this.open) return; if (this.g.player.hp <= 0) return this.shut(); const t = performance.now(); if (t - (this.dt || 0) < 250) return; this.dt = t; const k = this.key(); if (k !== this.dk) this.draw(); }
  key() { const g = this.g; return JSON.stringify([g.S.inv, g.S.G.box, g.S.G.parts, g.S.run?.rare, g.S.f.fuel, this.train(), g.net?.near?.() || 0, g.player.hp >= 100]); }
  story() { const g = this.g, L = [], N = g.ch.notes || {}, IT = g.ch.items || {}; for (const id in IT) { const d = IT[id], got = g.net?.client ? g.items[id] && !g.items[id].mesh.visible && !d.hidden : g.S.got.includes(id); if (!got) continue; if (d.k === 'note' && N[id]) L.push({ id: 'n' + id, ic: 'note', t: N[id][0], d: N[id][1] }); else if (d.k !== 'note' && d.n && !WPN[d.k] && !this.unit(d.k) && !['part', 'rare', 'can', 'bolts'].includes(d.k)) { const t = d.n.replace(/^(Взять|Снять|Забрать|Поднять|Подобрать)\s+/, ''); L.push({ id: 's' + id, ic: 'story', t: t[0].toUpperCase() + t.slice(1), d: 'Нужно для задания на этой остановке. Места не занимает, потерять или выбросить нельзя.' }); } } return L; }
  // Ячейки раздела: оружие по одному, припасы стопками
  cells() {
    const g = this.g, S = g.S, i = S.inv, b = box(S.G), L = [], stacks = (k, n, o) => { for (let j = 0; n > 0; j++, n -= STACK[k]) L.push({ ic: k === 'med' || k === 'flares' ? k : 'a_' + k, k, n: Math.min(n, STACK[k]), t: WHAT[k], ...o, id: o.id + k + j }); };
    if (this.tab === 'gun') { for (const k of GUN) if (i[k]) { const s = i.slots.indexOf(k); L.push({ id: 'g' + k, ic: 'g_' + k, k, gun: 1, s, n: i[k].mag, tag: s < 0 ? 'стойка' : String(s + 1), t: WPN[k].name, d: `Магазин ${i[k].mag} из ${g.magOf(k)}, запас ${i.res[k]}. ${s < 0 ? 'Лежит на стойке в мастерской.' : 'Быстрый слот ' + (s + 1) + '.'}` }); } for (const k of GUN) stacks(k, i.res[k], { id: 'a', d: i[k] ? '' : 'Такого оружия у вас пока нет.' }); stacks('flares', i.flares, { id: 'f', d: 'Светит и отвлекает врагов.' }); if (i.bolts) L.push({ id: 'bolts', ic: 'bolts', k: 'bolts', n: 0, t: 'Болты', d: 'Бросьте, чтобы отвлечь врага звуком. Не заканчиваются.' }); }
    else if (this.tab === 'med') stacks('med', i.med, { id: 'm', d: `Восстанавливает здоровье: +${S.G.crew.vera || g.ch.healer?.(g) ? 80 : 55}. Сейчас ${Math.ceil(g.player.hp)} из 100.` });
    else if (this.tab === 'res') { if (i.cans) L.push({ id: 'cans', ic: 'cans', n: i.cans, t: 'Канистра с топливом', d: 'Залейте в бак у локомотива. Без топлива поезд не уйдёт, поэтому выбросить её нельзя.' }); const T = g.net ? 'Общие на весь поезд.' : 'Хранятся в поезде.'; if (S.G.parts) L.push({ id: 'parts', ic: 'parts', n: S.G.parts, t: 'Детали', d: 'Для ремонта и улучшений в мастерской. ' + T }); if (S.run?.rare) L.push({ id: 'rare', ic: 'rare', n: S.run.rare, t: 'Редкие детали', d: 'Для усиления поезда. ' + T }); if (S.f.fuel) L.push({ id: 'fuel', ic: 'fuel', n: S.f.fuel, t: 'Топливо в баке', d: 'Уже залито в поезд.' }); }
    else if (this.tab === 'story') L.push(...this.story());
    else { for (const k of GUN) if (b.g[k]) L.push({ id: 'G' + k, ic: 'g_' + k, k, gun: 1, box: 1, n: b.g[k].mag, t: WPN[k].name, d: 'Лежит в хранилище поезда.' }); for (const k in STACK) stacks(k, b[k] || 0, { id: 'B', box: 1, d: 'Лежит в хранилище поезда.' }); }
    return L;
  }
  draw() {
    if (!this.open) return; const g = this.g, S = g.S, i = S.inv, tr = this.train(), used = this.used(), cap = this.cap(), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }; this.dk = this.key(); if (this.tab === 'box' && !tr) this.tab = 'gun';
    for (const b of $('#bagTabs').children) { b.classList.toggle('sel', b.dataset.k === this.tab); if (b.dataset.k === 'box') { b.disabled = !tr; b.title = tr ? '' : 'Открывается в поезде'; } } $('#bagN').textContent = `${used} из ${cap}`; $('#bagF').style.transform = `scaleX(${Math.min(1, used / cap)})`; $('#bagCap').classList.toggle('full', used >= cap);
    const L = this.cells(), G = $('#bagG'), y = G.scrollTop; let c = L.find(q => q.id === this.sel); if (!c && L.length) { c = L[0]; this.sel = c.id; this.q = 0; } G.textContent = ''; const pic = (b, q) => { b.insertAdjacentHTML('beforeend', ICO[q.ic]); };
    for (const q of L) { const b = el('button', 'cell' + (q === c ? ' sel' : '')); b.setAttribute('aria-label', q.t); pic(b, q); if (q.n) b.append(el('b', '', q.n)); if (q.tag) b.append(el('i', '', q.tag)); if (this.tab === 'story' || q.gun) { b.append(el('span', '', q.k === 'smg' ? 'ПП' : q.t)); b.classList.add('named'); } b.addEventListener('click', () => { this.sel = q.id; this.q = 0; this.msg = ''; this.draw(); }); G.append(b); }
    if (!L.length) G.append(el('p', 'none', { gun: 'Оружия пока нет.', med: 'Аптечек нет. Ищите их на станции.', res: 'Здесь появятся топливо и детали.', story: 'На этой остановке ещё ничего не найдено.', box: 'Хранилище пустое. Сюда можно сложить оружие, патроны и аптечки.' }[this.tab])); G.scrollTop = y;
    // Быстрые слоты: те же, что переключаются кнопками во время игры
    const Q = $('#bagQ'); Q.textContent = ''; for (let s = 0; s < 2; s++) { const k = i.slots[s], b = el('button', 'cell qs' + (k && k === i.cur ? ' cur' : '')); if (k) { pic(b, { ic: 'g_' + k }); b.append(el('b', '', i[k].mag)); } b.append(el('i', '', s + 1)); b.setAttribute('aria-label', k ? WPN[k].name : 'Пустой слот'); b.disabled = !k; b.addEventListener('click', () => { this.tab = 'gun'; this.sel = 'g' + k; this.q = 0; this.draw(); }); Q.append(b); } { const b = el('button', 'cell qs'); pic(b, { ic: 'med' }); b.append(el('b', '', i.med), el('i', '', 'H')); b.setAttribute('aria-label', 'Аптечка'); b.disabled = !i.med; b.addEventListener('click', () => { this.tab = 'med'; this.sel = ''; this.q = 0; this.draw(); }); Q.append(b); }
    // Описание и действия
    $('#bagT').textContent = c ? c.t : ''; $('#bagD').textContent = c?.d || ''; $('#bagM').textContent = this.msg; const A = $('#bagA'); A.textContent = ''; $('#bagS').hidden = true; if (!c) return; const act = (t, fn, off, m) => { const b = el('button', m || '', t); b.disabled = !!off; b.addEventListener('click', () => { if (this.g.net?.client && performance.now() - (this.busy || 0) < 350) return; fn(); }); A.append(b); return b; };
    const stack = Object.hasOwn(STACK, c.k) && !c.gun, n = stack ? this.q || c.n : 1, w1 = c.gun ? 'g' : '', sum = stack && n !== c.n ? ` (${n})` : '';
    if (stack && this.q) { $('#bagS').hidden = false; $('#bagSn').textContent = `${this.q} из ${c.n}`; const r = $('#bagSr'); r.min = 1; r.max = c.n; r.value = this.q; r.oninput = () => { this.q = +r.value; this.draw(); }; }
    const once = (a, o) => { const q = this.q; this.q = 0; this.ask(a, { k: c.k, w1, n: q || c.n || 1, ...o }); };
    if (c.box) { act('Взять' + sum, () => once('get'), c.gun && i[c.k], 'main'); if (c.gun && i[c.k]) $('#bagM').textContent ||= 'Такое оружие у вас уже есть.'; }
    if (c.k === 'med' && !c.box) act('Использовать', () => { this.shut(); g.heal(); }, g.player.hp >= 100, 'main'); if (c.k === 'flares' && !c.box) act('Использовать', () => { this.shut(); g.throwIt('flare'); }, !!g.flare, 'main'); if (c.k === 'bolts') { act('Использовать', () => { this.shut(); g.throwIt('bolt'); }, false, 'main'); return; }
    if (c.gun && !c.box) { if (c.s >= 0) act(i.cur === c.k ? 'В руках' : 'Экипировать', () => { g.switchWeapon(c.k); this.draw(); }, i.cur === c.k, 'main'); else if (i.slots.length < 2) act('Экипировать', () => once('equip', { s: 1 }), !tr, 'main'); else for (const s of [0, 1]) act(`В слот ${s + 1}`, () => once('equip', { s }), !tr, 'main'); if (c.s < 0 && !tr) $('#bagM').textContent ||= 'Сменить оружие со стойки можно в поезде.'; }
    if (!stack && !c.gun) return; if (stack && c.n > 1) act(this.q ? 'Целиком' : 'Разделить', () => { this.q = this.q ? 0 : Math.max(1, Math.floor(c.n / 2)); this.draw(); }); if (c.box) return;
    const own = c.k === 'pistol' && c.gun; if (own) { $('#bagM').textContent ||= 'Пистолет всегда остаётся с вами.'; return; } if (c.gun && c.s < 0 && !tr) return;
    for (const m of g.net?.near?.() || []) act(`Передать${sum}: ${m.name}`, () => once('give', { to: m.k })); if (g.net && !g.net.near().length) $('#bagM').textContent ||= 'Чтобы передать вещь, подойдите к товарищу.'; if (tr) act('В хранилище' + sum, () => once('put')); act('Выбросить' + sum, () => once('drop'));
  }
}
