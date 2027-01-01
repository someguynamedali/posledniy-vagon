// «Вечный рейс» в игре: карта путей, отправление и прибытие, пассажиры, вагоны, погода.
// Всё, что должно пережить перезагрузку, лежит в S.run (рейс) и S.f (станция). Здесь только поведение.
import * as THREE from 'three';
import { G, dynGeo, makeMaterial, dropMaterial } from '../gfx.js';
import { NAMES, SEATS, RIGS, Npc } from '../enemies.js';
import { raycast } from '../level.js';
import { vis } from '../ch/sub.js';
import { dice, KINDS, TYPES, TIMES, WX, TASKS, FOES, COND, cond, WAGS, has, skill, cost, need, seats, tankCap, tier, waves, offers, weight, consist, MAXW } from './plan.js';
import { FOLK, SKILL, who } from './folk.js';
import { fuel, pay, medCap, send } from './tasks.js';
import { span, west, SPOT, SEAT4, turret } from './wagons.js';
import { road } from './road.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), hyp = Math.hypot, R = (a, b) => a + Math.random() * (b - a), MAP = [-5.93, 1.6, 10.7], LEVER = [-2.55, 1.1, 9.4], TANK = [-8, .8, 8.4], BASE = [[-16.4, 11.05, Math.PI, 1], [-11.75, 9.3, 0, 0], [-24.4, 10.9, Math.PI, 1]];
const rigOf = p => p.gen ? (p.w ? 'gf' : 'gm') + (p.v || 0) : p.id, tell = (g, L, who1) => { for (const [w, t] of L) g.say(w === 0 ? 'Вы' : w === 1 ? who1 : w, t); };
export const plural = (n, a, b, c) => { const d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a : d > 1 && d < 5 && (h < 12 || h > 14) ? b : c; };
const kan = n => `${n} ${plural(n, 'канистра', 'канистры', 'канистр')}`;
export const save = g => { if (g.player.hp > 0) g.checkpoint(true); g.updateObjectives(); };
let TG = null; // модель турели одна на всю игру

export function attach(ch, run) {
  const nd = ch.node, T = () => ch.task, wet = { rain: .8, storm: 1 }[nd.wx] || 0, W0 = west(run.wag.length); let own = null, tur = null, lx = null, lh = 0, tk = 0, flash = 0, zt = R(8, 18), hintT = 0;
  if (run.wag.length) { ch.bounds.x0 = Math.floor(W0) - 1; ch.west = -64; }
  ch.src = run; ch.need = need(run); ch.needNow = g => ch.need = need(g.S.run); ch.sight = { fog: .7, storm: .75, snow: .85, rain: .9 }[nd.wx] || 1; if (cond(nd, 'keen')) ch.sight *= 1.35; ch.mute = { rain: .8, storm: .65, snow: .9 }[nd.wx] || 1;
  // Фигуры, которые понадобятся здесь: остальные выгружаются из видеопамяти
  ch.bodies = [...run.pax.map(rigOf), ...(nd.guest ? [rigOf(nd.guest)] : []), 'gm0', 'gm1', 'gf0', 'gf1'].filter((b, i, L) => L.indexOf(b) === i && (!/^g[mf]\d$/.test(b) || ['trader', 'camp'].includes(nd.task) || run.pax.some(p => rigOf(p) === b) || nd.guest && rigOf(nd.guest) === b));
  const cansLeft = g => ch.cans.filter(q => !g.S.got.includes(q[0])), have = g => g.S.f.fuel + g.cans(), picked = g => g.S.run.opts[g.S.run.way], isPax = (g, id) => g.S.run.pax.find(p => p.id === id);

  // ---------- Люди в поезде ----------
  ch.seatAll = g => {
    const run = g.S.run, L = [...BASE], k = run.wag.indexOf('live'); if (k >= 0) for (const q of SEAT4) L.push([span(k)[0] + q, 11.0, Math.PI, 1]); own ||= { ...ch.talk };
    run.pax.forEach((p, i) => { SEATS[p.id] = L[i % L.length]; NAMES[p.id] = who(p).n; RIGS[p.id] = rigOf(p); if (!g.npcs.some(n => n.id === p.id)) g.npcs.push(new Npc(g, p.id)); ch.talk[p.id] = g => { const n = g.npcs.find(n => n.id === p.id); return n && !g.level.inTrain(n.x, 1, n.z) && own[p.id] ? own[p.id](g) : chat(g, p.id); }; });
  };
  const next = (g, p) => { const W = who(p); return !p.ill && p.step < W.tale.length && g.S.run.idx > (p.last ?? 0) ? W.tale[p.step] : null; };
  // Разговор в поезде: болезнь важнее всего, потом следующая глава истории, потом обычные слова
  const owe = g => { const o = g.S.run?.owe; if (!o) return; delete g.S.run.owe; pay(g, o); save(g); }; // подарок за рассказ: обещан в сохранении, поэтому не пропадёт, если игру закрыть на полуслове
  const chat = (g, id) => {
    const S = g.S, p = isPax(g, id), W = who(p), a = W.w ? 'а' : ''; if (p.ill) { if (!S.inv.med) return [[1, p.ill > 2 ? 'Плохо мне. Если на той станции есть люди, я, пожалуй, сойду.' : 'Знобит. Ничего, посижу у печки.'], [0, 'Найду аптечку.']]; S.inv.med--; p.ill = 0; g.sound.play('heal'); g.ui.inv(g); g.ui.toast(`${W.n}: здоров${a}`); g.later(.1, () => save(g)); return [[0, 'Пейте. И не спорьте.'], [1, `Отпустило… Спасибо. Я уже ехать дальше не надеял${W.w ? 'ась' : 'ся'}.`]]; }
    const t = next(g, p); if (t) { p.step++; p.last = S.run.idx; if (p.step >= W.tale.length) { const gift = { 1: { rare: 1 }, 2: { med: 1, rare: 1 }, 3: { rare: 1, ammo: 1 } }[FOLK[id]?.gift || 1]; S.run.owe = gift; g.later(t.reduce((a, l) => a + 1.4 + l[1].length * .062, 0), () => owe(g)); g.later(.1, () => save(g)); S.run.gifts = [...(S.run.gifts || []), id]; } else g.later(.1, () => save(g)); return t; }
    p.q = (p.q || 0) + 1; return [[1, W.idle[(p.q + S.run.idx) % W.idle.length]]];
  };
  ch.npcLabel = (g, n) => { const p = isPax(g, n.id); if (p && g.level.inTrain(n.x, 1, n.z)) return p.ill ? (g.S.inv.med ? `${NAMES[n.id]}: отдать аптечку` : `${NAMES[n.id]} болеет: нужна аптечка`) : next(g, p) ? `Выслушать: ${NAMES[n.id]}` : `${NAMES[n.id]}: перекинуться словом`; if (n.id === T().id && T().label) return T().label; if (nd.guest && n.id === nd.guest.id && !g.S.f.guest) return T().ask?.(g) || `Позвать в поезд: ${NAMES[n.id]}`; return `Поговорить: ${NAMES[n.id]}`; };

  // ---------- Станция открыта: люди, враги, лампы ----------
  const people = g => { const t = T(); if (nd.guest) { NAMES[nd.guest.id] = who(nd.guest).n; RIGS[nd.guest.id] = rigOf(nd.guest); } if (t.rig) { RIGS[t.id] = t.rig; NAMES[t.id] = t.title; } Object.assign(NAMES, t.names); Object.assign(RIGS, t.rigs); };
  const open = g => { for (const id of ch.mob) if (!g.S.spawned.includes(id)) g.S.spawned.push(id); T().enter?.(g); };
  const power = g => { const k = nd.pow === 'on' || nd.pow === 'task' && g.S.f.power ? 1 : 0; g.pow = g.powT = k; };
  ch.enter = g => {
    const S = g.S; people(g); const t = T(); own ||= { ...ch.talk }; if (t.talk) for (const id of Object.keys(t.names || { [t.id]: 1 })) ch.talk[id] = own[id] = g => t.talk(g, id); if (t.talk && nd.guest && nd.task === 'camp') ch.talk[nd.guest.id] = own[nd.guest.id] = g => t.talk(g, nd.guest.id);
    power(g); g.lightTarget = null; flash = 0; if (S.menu) return; if (S.run.owe) g.later(2, () => owe(g)); g.mask = ch.mute; ch.needNow(g); ch.seatAll(g); mount(g); cat(g);
    if (S.ph === 'st') { credit(g); open(g); g.engine = S.f.ready ? 1 : 0; if (S.run.idx === 1 && g.once('go')) begin(g); } else { const n = [...S.spawned]; t.enter?.(g); S.spawned = n; g.npcs = g.npcs.filter(q => isPax(g, q.id) || (q.rig.dispose(), false)); road.enter(g, ch); }
  };
  // Первые минуты рейса: кто рядом, что делать
  const begin = g => { g.later(1.6, () => { g.ui.place(ch.place); tell(g, who(g.S.run.pax[0]).intro, NAMES.savva); tell(g, T().hello || [], 'Вы'); g.ui.hint('Найдите топливо, выберите направление на карте в кабине и заводите двигатель. Конечной станции нет.'); }); };
  ch.arrive = g => { credit(g); open(g); for (const id of g.S.spawned) if (!g.S.dead.includes(id) && !g.enemies.some(e => e.id === id)) g.spawnNow(id, true); g.refreshProbes(); const S = g.S, news = g.credits || []; g.credits = null; news.forEach((n, i) => i < 3 && tell(g, n.say ? [n.say] : [], '')); if (g.once('hi')) { tell(g, T().hello || [], 'Вы'); const c = nd.cond?.[0]; if (c) tell(g, [['Вы', FEEL[c]]], 'Вы'); } if (skill(S.run, 'scout') && ch.best) { const p = S.run.pax.find(p => p.sk === 'scout'); g.say(NAMES[p.id], `Вижу кое-что стоящее ${ch.P?.where?.(ch.P.ids.find(q => q.id === ch.best)) || 'неподалёку'}. Отметила.`, 3); } g.checkpoint(true); };

  // ---------- Перегон засчитывается один раз, по прибытии ----------
  const credit = g => {
    const S = g.S, run = S.run; if (run.idx < 2 || !g.once('arr')) return; const r = dice(run.seed, 'leg', run.idx), out = [], say = (w, t) => out.push({ say: [w, t] }), c = S.G.cond, k0 = Math.floor(run.km / 100); run.km += nd.km; run.stops++; g.each(() => { g.player.hp = Math.max(g.player.hp, 1); });
    // Износ в дороге: чем длиннее перегон и тяжелее состав, тем заметнее
    const w = nd.km / 12 * (1 + weight(run) * .5); c.eng = Math.max(8, c.eng - r.u(3, 6) * w); c.hull = Math.max(8, c.hull - r.u(2, 5) * w * (run.up.plow ? .4 : 1)); c.el = Math.min(100, Math.max(8, c.el - (S.G.up.lamps ? 0 : r.u(3, 6) * w) + (skill(run, 'wire') ? 18 : 0)));
    if (skill(run, 'keeper')) { S.G.parts++; g.ui.toast('Кладовщик нашёл деталь'); } g.each(() => { if (skill(run, 'cook')) g.player.hp = 100; if (has(run, 'med') && run.idx % 2 === 0 && S.inv.med < medCap(run)) { S.inv.med++; g.ui.toast('Медпункт собрал аптечку'); } });
    // Болезни. Их лечат фельдшер, медпункт или аптечка. Кого не вылечили за три перегона, тот сходит
    const cure = has(run, 'med') || skill(run, 'medic'); for (const p of [...run.pax]) if (p.ill) { if (cure) { p.ill = 0; g.ui.toast(`${who(p).n}: на поправку`); } else if (++p.ill > 3) { run.pax = run.pax.filter(q => q !== p); run.lost++; drop(g, p); say(who(p).n, `Дальше я не поеду, сил нет. Тут, говорят, есть врач. Счастливой дороги.`); } }
    if (run.idx > 4 && !has(run, 'live') && !skill(run, 'cook') && !run.pax.some(p => p.ill) && r.ok({ snow: .3, rain: .24, storm: .24 }[nd.wx] || .12)) { const L = run.pax.filter(p => p.sk !== 'medic'); if (L.length) { const p = r.pick(L); p.ill = 1; say(who(p).n, 'Что-то меня знобит. Наверное, от окна надуло.'); } }
    // Попутчики выходят на своей станции и оставляют что-нибудь на память
    for (const p of [...run.pax]) if (p.gen && --p.left <= 0) { run.pax = run.pax.filter(q => q !== p); drop(g, p); say(who(p).n, 'Моя станция. Возьмите, у меня второго не будет, но вам нужнее.'); const gift = r.pick([{ parts: 2 }, { med: 1 }, { ammo: 1 }, { rare: 1 }, { fuel: 1 }]); pay(g, gift); }
    if (Math.floor(run.km / 100) > k0) { run.rare++; out.unshift({ say: ['Вы', `${Math.floor(run.km / 100) * 100} километров. На столбе чья-то гайка на верёвочке: «Проехавшим».`] }); g.ui.toast('Редкая деталь +1'); }
    g.credits = out; g.record(); g.ui.inv(g);
  };
  const drop = (g, p) => { g.npcs = g.npcs.filter(n => n.id !== p.id || (n.rig.dispose(), false)); };

  // ---------- Цели ----------
  ch.goals = g => {
    const S = g.S, run = S.run, f = S.f, must = [], opt = [], tail = []; if (S.menu) return []; ch.needNow(g); const late = T().short && !T().short(g) && !f.ready; for (const q of T().obj?.(g) || []) (/^По желанию/.test(q[0]) ? opt : late ? tail : must).push(q); const n = ch.need, h = have(g), L = cansLeft(g), way = picked(g), blocked = T().block?.(g);
    if (f.ready) { const go = [T().short?.(g) ? 'Смотритель идёт за вами! Рычаг отправления в кабине' : 'Отправляйтесь: рычаг в кабине', V(...LEVER)], keep = T().short && must.length; return keep ? [...must, go] : [go, ...must.map(q => ['По желанию: ' + q[0], q[1]]), ...opt].slice(0, 4); }
    if (!way) must.push(['Выберите направление на карте в кабине', V(...MAP)]); const can = q => { const p = ch.items[q[0]].p; return V(p[0], .4, p[2]); };
    if (f.fuel < n) { if (h >= n) must.push(['Залейте топливо в бак локомотива', V(...TANK)]); else if (L.length) must.push([`Топливо ${h}/${n}: канистра ${L[0][1]}`, can(L[0])]); else must.push(['Накачайте топливо ручным насосом у поезда', V(...ch.pump)]); } else if (way && !blocked) must.push([T().obj && must.length ? 'По желанию: запустите двигатель из кабины' : 'Запустите двигатель из кабины', V(...LEVER)]);
    if (f.fuel >= n && L.length && h < tankCap(run) + 2) opt.push([`По желанию: запасная канистра ${L[0][1]}`, can(L[0])]); if (skill(run, 'scout') && ch.best && !S.got.includes(ch.best)) opt.push([`По желанию: находка разведчицы${best(g)}`, V(...ch.items[ch.best].p)]); if (f.mark && !S.got.includes(ch.best) && !skill(run, 'scout') && ch.best) opt.push([`По желанию: тайник из радиопередачи${best(g)}`, V(...ch.items[ch.best].p)]);
    if (ch.bench && S.G.parts && Math.min(S.G.cond.eng, S.G.cond.hull, S.G.cond.el) < 80 && !f.fixed) opt.push(['По желанию: ремонтный стенд, деталь чинит вдвое больше', V(ch.bench.x, 1.1, ch.bench.z)]); const ill = run.pax.find(p => p.ill); if (ill && S.inv.med) opt.push([`По желанию: ${who(ill).n} болеет, отдайте аптечку`, null]);
    must.push(...tail); const M = must.filter(q => !/^По желанию/.test(q[0])), O = [...must.filter(q => /^По желанию/.test(q[0])), ...opt]; return [...M, ...O].slice(0, 5);
  };

  // ---------- Действия ----------
  ch.interact = (g, add, ride) => {
    const S = g.S, run = S.run, f = S.f; if (!run || S.menu) return; ch.needNow(g); inside(g, add, ride); if (ride) { add(...MAP, 'Журнал рейса', () => log(g)); road.use(g, add, ride); return; }
    add(...MAP, f.ready || g.def ? 'Журнал рейса' : picked(g) ? 'Карта путей: сменить направление' : 'Карта путей: выбрать направление', () => f.ready || g.def ? log(g) : map(g)); T().use?.(g, add); if (g.def) return;
    if (nd.pow === 'task' && !f.kol) add(...ch.kol, f.power ? 'Набрать топлива из колонки (+2)' : 'Колонка: нет электричества', () => { f.kol = 1; fuel(g, 2); save(g); }, { off: !f.power, hold: 1.8, r: 2 });
    if (!f.ready && have(g) < ch.need && !cansLeft(g).length) add(...ch.pump, 'Качать топливо из цистерны под перроном', () => { const q = [ch.pump[0], ch.pump[2]]; g.evSite({ x: q[0], z: q[1] - .6, r: 6, dur: 18, noise: 26, task: 'Качаем топливо вручную', away: 'Насос встал: вернитесь к рычагу.', waves: nd.risk ? [[45, 'w']] : [], mark: [...ch.pump], done: () => { fuel(g, 1); save(g); } }); }, { hold: 1, r: 2.2 });
    if (ch.bench) { const c = S.G.cond, k = ['eng', 'hull', 'el'].reduce((a, b) => c[a] <= c[b] ? a : b), full = c[k] >= 100; add(ch.bench.x, 1.1, ch.bench.z, full ? 'Поезд полностью исправен' : S.G.parts ? `Починить ${{ eng: 'двигатель', hull: 'корпус', el: 'электрику' }[k]} на стенде: 1 деталь, +50%` : 'Ремонтный стенд: нужны детали', () => { S.G.parts--; c[k] = Math.min(100, c[k] + 50); if (c[k] > 90) f.fixed = 1; g.sound.play('clank', ch.bench); g.ui.toast('Починено'); save(g); }, { off: full || !S.G.parts, hold: .8, r: 2.3 }); }
  };
  // Вагоны: в каждом своё дело
  const inside = (g, add, ride) => {
    const S = g.S, run = S.run, f = S.f, P = g.player; run.wag.forEach((w, i) => {
      const x0 = span(i)[0], q = SPOT[w], at = [x0 + q[0], q[1], q[2]]; if (Math.abs(P.x - at[0]) > 4) return;
      if (w === 'work') add(...at, `Верстак мастерской: деталей ${S.G.parts}, редких ${run.rare}`, () => { g.reading = true; g.input.reset(); g.ui.workshop(g, () => { g.reading = false; g.input.reset(); g.setView(); g.ui.inv(g); }); });
      if (w === 'store') add(...at, f.wst ? 'Запас на эту станцию уже взят' : 'Взять припасы со стеллажа', () => { f.wst = 1; pay(g, { ammo: 1, ...(run.idx % 3 ? {} : { flares: 1 }) }); save(g); }, { off: !!f.wst, hold: .8 });
      if (w === 'med') add(...at, f.wmed ? 'Койка: на этой станции вы уже лечились' : P.hp >= 100 ? 'Койка медпункта: вы здоровы' : 'Прилечь под капельницу', () => { f.wmed = 1; P.hp = 100; g.sound.play('heal'); g.ui.inv(g); g.ui.toast('Здоровье восстановлено'); save(g); }, { off: !!f.wmed || P.hp >= 100, hold: 1.4 });
      if (w === 'live') add(...at, f.wtea ? 'Самовар остывает' : 'Налить чаю', () => { f.wtea = 1; P.hp = Math.min(100, P.hp + 25); g.sound.play('pour', { x: at[0], z: at[2] }); g.ui.inv(g); const p = run.pax.find(p => !p.ill); if (p) g.say(who(p).n, who(p).idle[run.idx % 3]); save(g); }, { off: !!f.wtea, hold: .8 });
      if (w === 'guard') add(...at, f.wgun ? 'Турель заряжена' : 'Взять патроны из турельного запаса', () => { f.wgun = 1; pay(g, { ammo: 1 }); save(g); }, { off: !!f.wgun, hold: .8 });
    });
  };
  ch.canStart = g => !picked(g) ? 'Сначала выберите направление на карте' : T().block?.(g) || '';

  // ---------- Карта путей и журнал ----------
  const lines = (g, o) => {
    const run = g.S.run, known = run.node.news, t = TASKS[o.task], hid = o.kind === 'signal' && !known, foes = o.foes.map(f => FOES[f].toLowerCase()); return [`${TYPES[o.type].n}${o.type === 'metro' ? '' : `, ${TIMES[o.time]}${o.wx === 'clear' ? '' : ', ' + WX[o.wx]}`}`, `Дело: ${hid ? 'неизвестно' : t.n.toLowerCase()}${o.wt && !hid ? ` (${WAGS[o.wt].n.toLowerCase()})` : ''}`, `Угрозы: ${o.risk ? `${['', 'слабые', 'серьёзные', 'очень серьёзные'][o.risk]}, ${foes.join(', ')}${o.cond.length ? hid ? '; остальное неизвестно' : '; ' + o.cond.map(k => COND[k]).join(', ') : ''}` : 'не замечены'}`, `Добыча: ${['', 'небольшая', 'средняя', 'богатая, редкие детали'][o.loot]}`].join('\n');
  };
  const map = g => {
    const run = g.S.run, S = g.S; g.panel('Карта путей', () => { const o = picked(g), h = have(g); return `${run.km ? `Позади ${run.km} км. ` : ''}Топливо: ${S.f.fuel} в баке${S.inv.cans ? ` и ${S.inv.cans} в руках` : ''}, бак вмещает ${tankCap(run)}.${o ? (h >= cost(run, o.km) ? ' На выбранный путь хватает.' : ` На выбранный путь нужно ещё ${cost(run, o.km) - h}.`) : ''}`; }, run.opts.map((o, i) => () => ({ t: `${i + 1}. ${KINDS[o.kind].t}`, d: `${o.name}\n${['safe', 'risk'].includes(o.kind) || innerHeight < 480 ? '' : KINDS[o.kind].d + '\n'}${lines(g, o)}`, right: `${o.km} км · ${kan(cost(run, o.km))}`, sel: run.way === i, fn: () => { run.way = i; g.sound.play('tick'); save(g); } })), 'Готово', { cls: 'routes', draw: el => track(el, g) });
  };
  const log = g => {
    const run = g.S.run, S = g.S, B = g.best(); const L = run.wag.map(w => WAGS[w].n.toLowerCase()); g.panel('Журнал рейса', `${g.ride ? `Впереди: ${nd.name}, ${TYPES[nd.type].n.toLowerCase()}. ` : ''}Позади ${run.km} км и ${run.stops} ${plural(run.stops, 'остановка', 'остановки', 'остановок')}, спасено людей: ${run.saved}. Лучший рейс: ${Math.max(B.km, run.km)} км.\nВагоны: ${L.length ? L.join(', ') : 'только служебный'}. Редкие детали: ${run.rare}.${picked(g) && !g.ride ? `\nСледующая: ${picked(g).name}.` : ''}`, run.pax.map(p => () => { const W = who(p); return { t: `${W.n}${p.ill ? ' (болеет)' : ''}`, d: p.gen ? `Попутчик, едет ещё ${p.left} ${plural(p.left, 'остановку', 'остановки', 'остановок')}` : `${SKILL[p.sk][0]}: ${SKILL[p.sk][1][0].toLowerCase() + SKILL[p.sk][1].slice(1)}`, right: p.gen ? '' : p.ill ? 'умение не действует' : '', off: true, fn: () => { } }; }), 'Закрыть', { cls: 'log', draw: el => track(el, g) });
  };
  // Схема: позади точки, впереди развилка
  const track = (el, g) => {
    const run = g.S.run, hist = run.hist.slice(-5), n = hist.length, X = i => 24 + i * 46, x0 = X(n - 1), c = { safe: '#8fc7a0', risk: '#e0563a', signal: '#8fc4e8', repair: '#f0c63c', trade: '#d9a6e0', wagon: '#e8b88a' }; let s = `<line x1="6" y1="40" x2="${x0}" y2="40" class="r"/>`; hist.forEach((h, i) => { s += `<circle cx="${X(i)}" cy="40" r="${i === n - 1 ? 8 : 5}" class="${i === n - 1 ? 'now' : 'old'}"/>`; });
    const m = run.opts.length, max = Math.max(...run.opts.map(o => o.km)); run.opts.forEach((o, i) => { const y = m === 1 ? 40 : 13 + 54 * i / (m - 1), x = x0 + 80 + o.km / max * 190, on = run.way === i; s += `<path d="M${x0} 40 C${x0 + 45} 40 ${x0 + 35} ${y} ${x0 + 80} ${y} L${x} ${y}" class="r${on ? ' on' : ''}"/><circle cx="${x}" cy="${y}" r="7" fill="${c[o.kind]}"/><text x="${x + 13}" y="${y + 5}">${i + 1}. ${o.km} км</text>`; }); el.innerHTML = `<svg viewBox="0 0 600 80" role="img" aria-label="Схема путей">${s}</svg>`;
  };
  ch.track = track;
  // Сведения от торговца: ещё одно направление или точные угрозы
  const third = g => { const run = g.S.run; if (run.opts.length > 2) return false; const old = run.up.radio; run.up.radio = 1; const L = offers(run); if (!old) delete run.up.radio; if (!L[2]) return false; L[2].n = 2; run.opts.push(L[2]); g.ui.toast('На карте новое направление'); return true; };
  ch.news = g => { g.S.run.node.news = 1; if (!third(g)) g.ui.toast('Сигналы на карте расшифрованы'); };
  ch.onUp = (g, k) => { if (k === 'radio') third(g); ch.needNow(g); save(g); };

  // ---------- Запуск двигателя ----------
  ch.defNow = g => {
    const S = g.S, f = S.f, t = T(), r = dice(nd.seed, 'def', S.run.idx), soft = t.short?.(g), hush = t.hush && !f.loud; if (soft) return { dur: 13, waves: [], quiet: 1, text: 'Ну же, ну! Он уже близко!' }; if (hush) return { dur: 22, waves: [], quiet: 1, text: 'Тихо, тихо… Заводись вполголоса.' }; if (!nd.risk) return { dur: 12, waves: [], quiet: 1, text: 'Прогреем, и в путь.' };
    let L = waves(nd, nd.i, r); if (skill(S.run, 'gunner')) L = L.filter((_, i) => i % 3 !== 2); const c = t.cut?.(g) || 0; if (c) L = L.slice(0, Math.max(0, L.length - c)); return { dur: [16, 42, 66, 84][nd.risk], waves: L, stall: nd.risk > 1 ? r.i(42, 62) : 0, text: L.length ? 'Сейчас услышат. Держимся у поезда!' : 'Кажется, никого. Прогреем, и в путь.' };
  };
  ch.onStart = g => { const S = g.S, p = S.run.pax.find(p => p.sk === 'gunner' && !p.ill); if (p && nd.risk) g.say(NAMES[p.id], 'Прикрою. Не высовывайся зря.', 2.2); if (T().obj?.(g).some(q => !/^По желанию/.test(q[0])) && !T().short) g.ui.hint('Дело на станции не закончено. Уехать можно и так, но награда останется здесь.'); };
  ch.onReady = g => { T().ready?.(g); if (g.S.inv.cans) g.ui.hint('Канистры в руках поедут с вами: до двух штук.'); };
  ch.onPower = g => { power(g); g.powT = 1; }; ch.onKill = (g, e) => T().kill?.(g, e); ch.onSpot = (g, e) => { T().spot?.(g, e); if (e && cond(nd, 'pack')) for (const q of g.enemies) if (q !== e && q.alive && q.state === 'idle' && hyp(q.x - e.x, q.z - e.z) < 9) { const P = g.close(e.x, e.z); q.hear(P.x, P.z); } }; ch.onTake = (g, id, d) => { const run = g.S.run; if (cond(nd, 'trap')) trap(g, id, d); if (['shotgun', 'smg', 'rifle'].includes(d.k) && !run.guns.includes(d.k)) { run.guns.push(d.k); g.S.inv.res[d.k] = Math.max(g.S.inv.res[d.k], { shotgun: 5, smg: 30, rifle: 5 }[d.k]); g.ui.inv(g); } if (d.k === 'can') return; g.later(.05, () => save(g)); };
  ch.soft = g => (has(g.S.run, 'guard') ? .5 : 1) * (skill(g.S.run, 'sapper') ? .67 : 1); ch.healer = g => skill(g.S.run, 'medic'); ch.wires = g => skill(g.S.run, 'wire');

  // ---------- В пути ----------
  ch.onDepart = g => { g.lightTarget = null; const o = picked(g), d = g.level.dyn.lone; lx = d ? d.mesh.position.x : null; if (d && !g.S.run.hook) g.later(3, () => g.say('Вы', 'Вагон впереди без сцепки. Дотолкаем до разъезда и оставим там.', 2.6)); if (o) g.say('Вы', g.S.run.idx % 4 === 1 ? `Следующая ${o.name}. Дальше видно будет.` : `Курс на ${o.name}.`, 2.4); };
  ch.rideObj = (g, Q) => road.obj(g, Q) || (Q.in ? Q.d != null ? [[`Прибываем: ${nd.name}`, null]] : Q.ok ? [['Можно прибывать: рычаг тормоза в кабине', V(...LEVER)]] : [[`Впереди ${nd.name}, ${nd.km} км`, null]] : [['Поезд в пути', null]]);
  ch.rideIn = (g, Q, dt) => road.step(g, Q, dt, ch); ch.rideOut = (g, Q) => { if (lx != null) { const x = Math.max(lx, .2 + Q.s); if (x > lx && !lh && lx > .3) { lh = 1; g.sound.play('bang', { x: 0, z: 10 }); g.shake = .35; } g.level.dyn.lone.mesh.position.x = x; } for (const n of g.npcs) if (!isPax(g, n.id)) n.rig.root.position.x = n.x - Q.s; if (Q.s > 70) g.npcs = g.npcs.filter(n => isPax(g, n.id) || (n.rig.dispose(), false)); if (Q.t > 8.5 && (!g.queue.length && !g.sub || Q.t > 13)) g.nextStop(); };

  const FEEL = { pack: 'Следы кучей. Поодиночке они тут не ходят.', echo: 'Гулко здесь. Каждый выстрел за версту слышно.', keen: 'Место открытое. Заметят раньше, чем подойду.', rush: 'Натоптано со всех сторон. Заведу дизель, и полезут разом.', bare: 'Склады пустые. Патроны беречь.', trap: 'Добро лежит на виду. Так не бывает.', roam: 'Следы свежие и во все стороны. Бродят.' };
  // Где лежит лучшая вещь станции и заперта ли она: без этого отметка за закрытой дверью сбивает с толку
  const best = g => { const q = ch.P?.ids.find(q => q.id === ch.best), R = q?.room && ch.P.rooms.find(R => R.id === q.room); return q ? ` ${ch.P.where(q)}${R && ch.locks[R.door.id] && !g.S.doors.includes(R.door.id) ? ', за запертой дверью' : ''}` : ''; };
  // Засада: пока вещь лежала, её караулили. Не больше двух раз за станцию
  const trap = (g, id, d) => { const f = g.S.f; if (g.ride || g.def || (f.tr || 0) > 1 || !(d.k === 'rare' || d.k === 'part' && d.q > 1 || GUNS.includes(d.k))) return; f.tr = (f.tr || 0) + 1; const L = nd.foes.filter(k => k !== 'k' && k !== 'l'), a = L.includes('r') ? 'r' : L[0] || 'w', b = L.find(k => k !== a) || 'w'; g.later(.7, () => { if (g.player.hp <= 0) return; send(g, a); if (f.tr > 1 || S5(g)) send(g, b); g.sound.play('stepM', { x: g.player.x + 6, z: g.player.z }, 1.4); g.say('Вы', f.tr > 1 ? 'Опять засада!' : 'Засада! Ждали, пока возьму.', 1.8); }); }, S5 = g => g.S.run.idx > 12, GUNS = ['shotgun', 'smg', 'rifle'];
  // Гулкое место: на каждую дюжину выстрелов приходит ещё один, но не больше трёх за станцию
  const echo = g => { const S = g.S, f = S.f, n = S.st.shots; f.sh ??= n; if (n - f.sh < 12 || g.def || (f.en || 0) >= (S.run.idx > 15 ? 3 : 2)) return; f.sh = n; const L = nd.foes.filter(k => k !== 'k' && k !== 'l'); if (g.enemies.filter(e => e.alive).length >= g.cap || !send(g, L[(f.en || 0) % L.length] || 'w')) { f.sh = n - 8; return; } f.en = (f.en || 0) + 1; g.say('Вы', f.en > 1 ? 'Ещё один. Меньше надо шуметь.' : 'Выстрелы услышали. Кто-то идёт.', 2); };
  // ---------- Каждый кадр ----------
  ch.upd = (g, dt) => {
    const S = g.S; if (!S.run || S.menu) return; if (!g.ride) { T().upd?.(g, dt); if (cond(nd, 'echo')) echo(g); } if (tur) aim(g, dt); if (kit) kit.step(g, dt); storm(g, dt);
    if (S.run.up.light && !g.ride && !g.def && !g.flare) g.lightTarget = [-13, 4.4, 5.4, 15, .95, .9, .74]; else if (g.lightTarget?.[1] === 4.4) g.lightTarget = null;
    // Гроза: одна мягкая вспышка раз в полминуты, гром приходит позже
    if (nd.wx === 'storm' && nd.type !== 'metro') { zt -= dt; if (zt < 0) { zt = R(16, 34); flash = 1; g.net?.fx('flash'); g.later(R(.7, 2.6), () => g.sound.play('thunder', null, R(.6, 1))); } }
  };
  const storm = (g, dt) => {
    if (flash > 0) { flash = Math.max(0, flash - dt * 2); const z = g.level.inTrain(g.player.x, 1, g.player.z) || g.level.zoneAt(g.player.x, g.player.z).kind === 'in'; G.uGain.value = g.settings.gain * (1 + flash * flash * (z ? .1 : .45)); }
  };
  // Телефон гостя повторяет только вид: турель, кот, вспышки. Всё остальное присылает хозяин
  ch.show = g => { mount(g); cat(g); flash = 0; }; ch.view = (g, dt) => { if (tur) aim(g, dt); kit?.step(g, dt); storm(g, dt); }; ch.flash = () => { flash = 1; };
  // Турель защитного вагона стреляет, пока греется двигатель
  const mount = g => { unmount(); const i = g.S.run.wag.indexOf('guard'); if (i < 0) return; TG ||= dynGeo(turret); const pr = { value: V(.2, .2, .2) }, m = new THREE.Mesh(TG, makeMaterial({ dynamic: { probe: pr } })); m.position.set(span(i)[0] + 4.5, 3.26, 10); m.rotation.y = Math.PI; g.scene.add(m); g.level.probe(m.position.x, 2, 7.6, pr.value); pr.value.addScalar(.06); tur = m; tk = 1; }, unmount = () => { if (tur) { tur.removeFromParent(); dropMaterial(tur.material); tur = null; } };
  const aim = (g, dt) => { const m = tur, p = m.position; let b = null, bd = 27; if (g.def) for (const e of g.enemies) { if (!e.alive || e.state === 'idle' || e.def.boss) continue; const d = hyp(e.x - p.x, e.z - p.z); if (d < bd && !raycast(g.level.cols, p.x, 3.5, p.z, e.x - p.x, -2.2, e.z - p.z, c => c.occ && c.tag !== 'train')) { b = e; bd = d; } } const t = b ? Math.atan2(b.x - p.x, b.z - p.z) : Math.PI + Math.sin(g.time * .4) * .5, a = Math.atan2(Math.sin(t - m.rotation.y), Math.cos(t - m.rotation.y)); m.rotation.y += a * Math.min(1, dt * (b ? 5 : 1.2)); m.rotation.x = b ? .16 : 0; tk -= dt; if (b && tk < 0 && Math.abs(a) < .2) { tk = 1.5; if (!g.net?.client) g.sound.play('shot2', p); g.puff(p.x + Math.sin(t) * 1.2, 3.5, p.z + Math.cos(t) * 1.2, 4, [1, .8, .4], 1.4, .05); if (g.net?.client) return; g.autoHit = 1; b.damage(26, (b.x - p.x) / bd, (b.z - p.z) / bd, false); g.autoHit = 0; } }; // метка на прицеле — только за свои выстрелы
  // Кот. Появляется однажды и остаётся
  let kit = null; const cat = g => { kit?.off(); kit = g.S.run.cat ? road.cat(g) : null; }; ch.catNow = cat;
  ch.leave = g => { unmount(); kit?.off(); kit = null; road.leave(g); g.lightTarget = null; G.uGain.value = g.settings.gain; };
  return ch;
}
