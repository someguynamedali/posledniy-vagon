// Телефон хозяина ведёт весь мир: врагов, добычу, задания, поезд. Гости присылают движение и действия, обратно получают снимки.
// У каждого игрока свой набор состояния; пока выполняется действие гостя, игра временно смотрит его глазами (as).
import { Party, Track, Clock, GUNS, STATES, WPN, cm, mr } from './party.js';
import { PeerUI, shared } from './peerui.js';
import { UI } from '../ui.js';
import { NAMES, RIGS } from '../enemies.js';
import { store, keyAt, placeOf } from '../game.js';
import { PROTO } from './link.js';
import { cleanText, allow } from './chat.js';

export const MAX = 6; // вместе с хозяином. Решает только хозяин: он отвечает на «здравствуйте» по одному, поэтому двое не займут одно последнее место
export const COOP = 'last-wagon-coop-1', CAMP = 'last-wagon-coop-camp-1', RATE = 1 / 12, DOWN = 60, REVIVE = 40;
const KEYS = ['player', 'w', 'ui', 'input', 'reading', 'dead', 'dmgDir', 'throwCd', 'boxCd', 'hold', 'useL', 'useT', 'hurtT', 'onNote', 'shake'], PF = ['slept', 'box', 'wst', 'wmed', 'wtea', 'wgun'];
// Звуки, которые слышит только сам игрок, и звуки, которые каждый телефон создаёт сам
const OWN = new Set(['pistol', 'shotgun', 'smg', 'rifle', 'step', 'stepG', 'stepM', 'stepT', 'mag', 'slide', 'pump', 'empty', 'swing', 'heal', 'hurt', 'tick', 'pick', 'paper', 'thump', 'flare', 'sting', 'clank', 'locked']), LOCAL = new Set(['step', 'joint', 'scrape', 'ice']);
// Места в проходе вагонов: там всегда свободно. Каждому своё, чтобы шестеро не появились в одной точке
const SPOTS = [[-13.8, 9.9], [-15.2, 9.7], [-16.6, 9.9], [-18, 9.7], [-19.4, 9.9], [-20.8, 9.7], [-22.2, 9.9], [-23.6, 9.7], [-12.4, 9.7], [-11, 9.9]], HOLD = 60000;
// Насколько крепче враги, когда играют 1, 2 … 6 человек. Одновременно на экране их больше не становится: это предел слабых телефонов
const TOUGH = [1, 1, 1.25, 1.45, 1.6, 1.75, 1.9];
const hyp = Math.hypot, num = (v, a = -200, b = 200) => Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : 0, copy = o => JSON.parse(JSON.stringify(o)), kit = () => ({ pistol: { mag: 8 }, shotgun: null, smg: null, rifle: null, slots: ['pistol'], res: { pistol: 32, shotgun: 0, smg: 0, rifle: 0 }, med: 1, cans: 0, cur: 'pistol', flares: 0, bolts: 1 });
// Начальный набор в кампании: то же оружие, что нашла команда, и немного патронов. В первой главе не найдено ничего, и рюкзак пуст
const LOAD = { pistol: 32, shotgun: 8, smg: 60, rifle: 6 }, MAGS = { pistol: 8, shotgun: 5, smg: 30, rifle: 5 };
const gear = (i, G) => { const L = Object.keys(LOAD).filter(k => i[k] || G.guns?.includes(k)), o = { slots: [...new Set([...(i.slots || []).filter(k => L.includes(k)), ...L])].slice(0, 2), res: {}, med: L.length ? 1 : 0, cans: 0, flares: 0, bolts: i.bolts ? 1 : 0, had: [...L] }; for (const k in LOAD) { o[k] = L.includes(k) ? { mag: MAGS[k] } : null; o.res[k] = o[k] ? LOAD[k] : 0; } o.cur = o.slots[0] || null; return o; };
// Куда встают товарищи вокруг точки прихода
const RING = [[.8, 0], [-.8, 0], [0, .8], [0, -.8], [.8, .8], [-.8, -.8], [.8, -.8], [-.8, .8], [1.5, 0]];
const people = L => L.length < 2 ? L[0] || '' : L.slice(0, -1).join(', ') + ' и ' + L[L.length - 1];

export class Host extends Party {
  constructor(app, me, max = MAX) {
    super(app); this.max = max; this.playing = this.live = false; this.last = {}; this.dyn = new Map(); this.en = new Map(); this.nid = 0; this.n = 0; this.acc = 0; this.snd = []; this.clips = []; this.puffs = []; this.lobs = []; this.actor = null; this.local = 0; this.dirtyAll = 0; this.over = 0; this.vote = null; this.saved = {}; this.kt = new Map(); this.uid = 0; this.stat = { snap: 0, max: 0 }; this.frozen = false;
    this.host = { k: 0, id: 0, token: me.token, name: me.name || 'Машинист', look: me.look, on: true, ready: true, P: this.game.player, pf: {}, left: 0 }; this.all = [this.host]; this.cur = this.host; this.fc = this.host; this.by = {}; this.patch();
  }
  get client() { return false; } get mine() { return this.cur === this.host; } get remote() { return this.cur !== this.host; }
  peers() { return this.all.filter(c => c !== this.host); }
  up(c) { return c.on && !c.busy && !c.away && c.P.hp > 0; }
  // ---------- Чьими глазами смотрит игра ----------
  out(c) { const g = this.game; for (const k of KEYS) c[k] = g[k]; c.inv = g.S.inv; for (const k of PF) c.pf[k] = g.S.f[k]; }
  in(c) { const g = this.game; for (const k of KEYS) g[k] = c[k]; g.S.inv = c.inv; for (const k of PF) if (c.pf[k] === undefined) delete g.S.f[k]; else g.S.f[k] = c.pf[k]; this.cur = c; }
  as(c, fn) { c ||= this.host; const o = this.cur; if (o === c) return fn(); this.out(o); this.in(c); try { return fn(); } finally { this.out(c); this.in(o); } }
  with(c, a, fn) { const b = this.actor; this.actor = a; try { return this.as(c, fn); } finally { this.actor = b; } }
  act(c, fn) { this.dirtyAll = 1; return this.with(c, c, fn); }
  acting(fn) { this.act(this.host, fn); }
  bind(fn) { const c = this.cur, a = this.actor; return () => this.with(c, a, fn); }
  each(fn) { for (const c of this.all) if (c.on) this.with(c, c, fn); } // и тем, кто ещё загружается
  // ---------- Игроки для мира ----------
  folk() { const L = this.fl ||= []; L.length = 0; for (const c of this.all) if (this.up(c)) L.push(c.P); return L; }
  target(e) { const g = this.game, t = e.tg; if (t && this.up(t) && g.time < e.tgT) return t.P; let b = null, bd = 1e9; for (const c of this.all) if (this.up(c)) { const d = hyp(c.P.x - e.x, c.P.z - e.z) * (c === t ? .7 : 1) + (c.safe > g.time ? 40 : 0); if (d < bd) { bd = d; b = c; } } e.tg = b; e.tgT = g.time + .5; return b ? b.P : this.host.P; }
  hurt(P, n, e) { const c = this.all.find(c => c.P === P); if (c && this.up(c) && !(c.safe > this.game.time)) this.with(c, c, () => this.game.hurtPlayer(n, e)); }
  slow(P, k, t) { const c = this.all.find(c => c.P === P); if (!c || !this.up(c) || c.safe > this.game.time) return; if (c !== this.host) return this.to(c, { t: 'slow', k, s: t }); P.slowK = P.slowT > 0 ? Math.min(P.slowK, k) : k; P.slowT = Math.max(P.slowT || 0, t); UI.prototype.tar.call(this.ui, true); }
  lob(q) { if (this.playing && this.live && this.lobs.length < 8) this.lobs.push([cm(q.x), cm(q.y), cm(q.z), cm(q.vx), cm(q.vy), cm(q.vz)]); } // летящий мазут гость рисует сам, попадание решает хозяин
  // Сложность считается по тем, кто сейчас действительно в игре: не по местам в комнате и не по отключившимся
  get crew() { let n = 0; for (const c of this.all) if (c.on) n++; return Math.max(1, n); }
  get tough() { return TOUGH[Math.min(6, this.crew)]; }
  // Втроём и больше: нападающих прибавляется, но приходят они по очереди. Вдвоём волны прежние
  more(W) { const n = Math.round(W.length * .15 * (this.crew - 2)); if (n < 1) return W; const L = W.map(q => [...q]); for (let i = 0; i < n; i++) { const a = W[Math.floor((i + .5) * W.length / n)]; L.push([Math.min(96, a[0] + 5), 'pdf'.includes(a[1]) ? 'w' : a[1]]); } return L.sort((a, b) => a[0] - b[0]); }
  // Находки делятся на всех, поэтому в большой компании патронов в них больше
  get plenty() { return 1 + .2 * Math.max(0, this.crew - 2); }
  // Врагов одновременно — не больше, чем тянет самый слабый телефон в комнате
  get cap() { let n = this.game.maxEnemies; for (const c of this.all) if (c.on && c.en) n = Math.min(n, c.en); return n; }
  cans() { return this.all.reduce((a, c) => a + ((c === this.cur ? this.game.S.inv : c.inv)?.cans || 0), 0); }
  // Поле погони своё у каждого игрока; волны считаются по очереди, нагрузка та же, что и в одиночной игре
  chase(dt) {
    const g = this.game, N = g.nav; g.fieldT -= dt; if (N.busy) { if (N.step(Math.ceil(dt * 160000))) { const c = this.fc, f = c.P.field; c.P.field = N.back; N.back = f && f.length === N.back.length && f !== g.noiseField ? f : new Int16Array(N.w * N.h); c.fC = N.bs; c.fV = N.ver; if (c === this.host) { g.playerField = c.P.field; g.fieldC = N.bs; g.fieldV = N.ver; } } return; }
    if (g.fieldT > 0) return; const L = this.all.filter(c => this.up(c)); g.fieldT = .28 / Math.max(1, L.length); if (!g.enemies.length || !L.length) return; const c = this.fc = L[(L.indexOf(this.fc) + 1) % L.length], k = N.nearest(c.P.x, c.P.z); if (k < 0) { c.P.field?.fill(-1); c.fC = -1; } else if (k !== c.fC || c.fV !== N.ver || !c.P.field) N.start(k);
  }
  // ---------- Голос ----------
  // Раздаёт его сервер комнаты: хозяин отправляет свою речь один раз и чужую не пересылает
  voice(s) { return this.peers().some(c => c.on) && this.link.voice(s); } mic(v) { this.host.mic = v; this.room(); }
  got(k) { const c = this.peers().find(c => c.k === k), t = performance.now(); if (c && t - (c.vg || 0) > 500) { c.vg = t; this.to(c, { t: 'vgot' }); } }
  hears(k, s) { if (this.all.some(c => c.k === k && c.on)) this.app.voice.hear(k, s); }
  // Был ли в этом рейсе товарищ, который не ушёл сам
  get company() { return this.peers().some(c => c.on || !c.gone); }
  // ---------- Комната ----------
  open(link) { this.link = link; this.hb = setInterval(() => { if (link.ok && performance.now() - link.t > 900) link.send(0, { t: 'hb' }); if (link.ok && ++this.hbN % 3 === 0) { for (const c of this.peers()) if (c.on) this.to(c, { t: 'pi', n: Math.round(performance.now()) }); if (!this.playing) this.room(); } }, 1000); this.hbN = 0; }
  // Отказ: причина успевает дойти, потом соединение закрывается. Место за это время мог занять другой — его не трогаем
  no(id, x) { this.link.send(id, { t: 'no', x }); this.kill(id, 400); }
  kill(id, ms) { clearTimeout(this.kt.get(id)); this.kt.set(id, setTimeout(() => { this.kt.delete(id); this.link?.kick(id); }, ms)); }
  spare(id) { clearTimeout(this.kt.get(id)); this.kt.delete(id); }
  // Соединение появилось. Кто не представился, место не занимает
  join(id) { this.miss?.delete(id); this.spare(id); if (!this.by[id]) this.kill(id, 12000); }
  // Хозяин вернулся после обрыва. fresh — комната на сервере создана заново: прежних соединений нет, товарищи представятся ещё раз.
  // Иначе сервер перечисляет, кто остался; остальные ушли, пока хозяина не было
  back(fresh) { const L = Object.keys(this.by).map(Number); if (fresh) { this.mute = 1; for (const id of L) this.leave(id); this.mute = 0; return; } const M = this.miss = new Set(L); setTimeout(() => { if (this.miss === M) { this.miss = null; for (const id of M) this.leave(id); } }, 1500); }
  hello(id, o) {
    this.spare(id); const no = x => this.no(id, x); if (o.v !== PROTO) return no(o.v > PROTO ? 'Версии игры не совпадают: у хозяина комнаты старая. Хозяину нужно обновить игру.' : 'Версии игры не совпадают: у вас старая. Обновите игру и откройте приглашение снова.');
    const token = String(o.token || '').slice(0, 24) || 'g' + id, t = performance.now(); if (token === this.host.token) return no('Вы хозяин этой комнаты. Она открыта в другой вкладке или окне: играйте там.');
    const old = this.by[id]; if (old && old.token !== token) this.leave(id); let c = this.peers().find(c => c.token === token); const O = this.all.filter(q => q !== c), on = O.filter(q => q.on).length;
    if (on >= this.max) return no(`Комната заполнена: заняты все места (${this.max}).`); if (on + O.filter(q => !q.on && !q.gone && t - q.offT < HOLD).length >= this.max) return no('Комната заполнена: последнее место ждёт игрока, у которого пропала связь. Попробуйте через минуту.');
    // Тот же человек открыл игру ещё раз: персонаж остаётся один и переходит к новому соединению
    if (c?.on && c.id !== id) { delete this.by[c.id]; this.no(c.id, 'Игра открыта в другом окне: вы продолжаете там. Здесь соединение закрыто.'); }
    const M = this.saved[token], fresh = !c; if (fresh) { while (this.all.length > 9) this.forget(this.peers().filter(q => !q.on).sort((a, b) => a.offT - b.offT)[0]); let k = 1; while (this.all.some(q => q.k === k)) k++; c = { k, u: ++this.uid, token, inv: M?.inv ? copy(M.inv) : this.kit(), pf: { ...M?.pf }, left: 0, P: this.body(M), w: { cd: 0, rel: 0, kick: 0, sw: 1, ads: 0, melee: 0, heal: 0 }, reading: false, dead: 0, dmgDir: null, throwCd: 0, boxCd: 0, hold: 0, useL: null, useT: 0, hurtT: 0, onNote: null, shake: 0, seq: 0, tq: 0 }; c.player = c.P; c.ui = new PeerUI(this, c); this.all.push(c); }
    this.arm(c.inv); if (!this.stay(c, fresh ? M?.x == null : !c.on && c.at !== keyAt(this.game.ch))) Object.assign(c.P, this.spot(c));
    c.id = id; this.by[id] = c; c.on = true; c.gone = 0; c.mic = 'off'; c.rtt = 0; c.away = false; c.busy = this.playing; c.ready = false; c.touch = !!o.touch; c.en = num(o.en, 2, 9); c.input = { touch: c.touch, reset() { }, lock() { }, unlock() { }, pressed: new Set(), keys: new Set() }; c.look = String(o.look || '').slice(0, 24); let n = String(o.name || '').slice(0, 14) || 'Игрок'; if (this.all.some(q => q !== c && q.name === n)) n = n.slice(0, 12) + ' ' + (c.k + 1); c.name = n; c.clock = new Clock(); c.tr = new Track([2, 3]); const m = this.mate(c.k); m.name = n; m.look = c.look; m.hk = '';
    this.link.name(id, c.k); this.to(c, { t: 'ok', k: c.k, max: this.max, c: this.link.code ? this.link.code + (this.link.tag || '') : '' }); { const L = this.app.chat.L.filter(m => m.k !== undefined).slice(-40); if (L.length) this.to(c, { t: 'chats', L: L.map(m => ({ k: m.k, n: m.own ? this.host.name : m.n, x: m.x })) }); } this.room(); if (this.playing) { this.ui.toast(fresh && !M ? `${n} входит в игру` : `${n} возвращается в игру`); if (this.live) this.go(c, this.now(c)); else c.wait = 1; }
  }
  // Можно ли оставить игрока там, где он был: та же станция, не в стене, не в уехавшем поезде и рядом никто не поджидает
  stay(c, lost) { if (lost) return false; if (!this.live) return true; const g = this.game, P = c.P, N = g.nav, k = N.cell(P.x, P.z); return k >= 0 && !!N.free[k] && (!g.ride || g.level.inTrain(P.x, 1, P.z)) && !g.enemies.some(e => e.alive && hyp(e.x - P.x, e.z - P.z) < 5); }
  // ---------- Кампания ----------
  get camp() { return this.playing && !this.game.S.run; }
  get bagOf() { return this.mine ? this.game.S.inv : this.host.inv; }
  kit() { return this.camp ? gear(this.bagOf, this.game.S.G) : kit(); }
  // Вернувшийся посреди главы получает сюжетное оружие, найденное без него
  arm(i) { if (!this.camp || !i) return; const q = gear(this.bagOf, this.game.S.G); i.had ||= []; for (const k of q.had) if (!i.had.includes(k)) { i.had.push(k); if (i[k]) continue; i[k] = q[k]; i.res[k] = Math.max(i.res[k], q.res[k]); if (i.slots.length < 2) i.slots.push(k); i.cur ||= k; } if (q.bolts) i.bolts = 1; }
  // Свободная клетка рядом с товарищем, до которой от него можно дойти. Некому помочь — рядом с контрольной точкой
  beside(c) {
    const g = this.game, N = g.nav, seat = g.ch.seat?.(g); if (seat) return seat; const L = this.all.filter(q => q !== c && this.up(q)).sort((a, b) => hyp(a.P.x - c.P.x, a.P.z - c.P.z) - hyp(b.P.x - c.P.x, b.P.z - c.P.z)), a = L[0]?.P || g.S, O = this.all.filter(q => q !== c && (q.on || q === this.host)).map(q => q.P), s = N.nearest(a.x, a.z); if (s < 0) return { x: a.x, z: a.z, yaw: a.yaw };
    const Q = [s], seen = new Set(Q); let b = s, bd = -1; for (let i = 0; i < Q.length && i < 160; i++) { const k = Q[i], x = N.cx(k), z = N.cz(k); let d = 1.1; for (const P of O) d = Math.min(d, hyp(P.x - x, P.z - z)); if (d > bd + .15 && N.clear(a.x, a.z, x, z)) { bd = d; b = k; if (d >= .85) break; } for (const n of [k - 1, k + 1, k - N.w, k + N.w]) if (n >= 0 && N.free[n] && !seen.has(n)) { seen.add(n); Q.push(n); } } return { x: N.cx(b), z: N.cz(b), yaw: a.yaw };
  }
  // Товарищ загрузился на новом месте: проверить, что он не в стене, не за ней и не на голове у другого
  settle(c) { const g = this.game; if (!this.camp || !this.live || c === this.host || !this.up(c)) return; const P = c.P, N = g.nav, k = N.cell(P.x, P.z), h = this.host.P, ok = k >= 0 && N.free[k] && (!g.ride || g.level.inTrain(P.x, 1, P.z)) && !this.all.some(q => q !== c && q.on && hyp(q.P.x - P.x, q.P.z - P.z) < .45) && (!c.hop || N.clear(h.x, h.z, P.x, P.z)); c.hop = 0; if (ok) return; const s = this.spot(c); this.place(c, s.x, s.z, s.yaw); }
  // Места, где срабатывает сюжет, замечают каждого игрока, а не только хозяина
  trig() { const g = this.game; for (const c of [...this.all]) if (this.up(c) && g.mode === 'play') this.tell(c, () => g.ch.trig?.(g, c.P, g.S.f)); }
  live1(fn) { for (const c of [...this.all]) if (this.up(c)) this.tell(c, () => fn(c.P)); }
  tell(c, fn) { const t = this.teller; this.teller = c; try { this.with(c, null, fn); } finally { this.teller = t; } }
  // Переход в другую часть станции: идут только все вместе
  mayWalk(to, x, z, yaw, before) {
    if (this.vote?.done) return true; if (this.stuck('Уходим только вместе')) return false; const L = this.all.filter(c => c.on), by = this.actor || this.host; if (L.length < 2) { this.voted(1); return true; } if (this.vote && this.vote.to !== to) this.voted(1);
    if (!this.vote) { this.vote = { ok: new Set(), t: 30, to, fn: () => this.game.travel(to, x, z, yaw, 1, before) }; this.say(by, `${by.name} у перехода. Нажмите «Готов идти»: пойдём все вместе`, 'Ждём остальных: им нужно нажать «Готов идти».'); } this.vote.ok.add(by); this.voted(); return false;
  }
  // Кто мешает уйти: загружается, свернул игру или лежит
  stuck(w, more) { const bad = (f, t) => { const L = this.all.filter(c => (c.on || c.busy) && f(c)).map(c => c.name); if (L.length) this.all1(`${w}. ${t}: ${people(L)}.`); return L.length; }; return bad(c => c.busy, 'Ещё загружается') || bad(c => c.away, 'Игра свёрнута') || bad(c => c.P.hp <= 0, 'Нужна помощь') || more && bad(...more); }
  // Вся команда приходит в одну точку. Точное место каждого проверит settle
  hop(S) { this.pack(S); let i = 0; for (const k in S.mates) { const m = S.mates[k], o = RING[i++ % RING.length]; Object.assign(m, { x: S.x + o[0], z: S.z + o[1], yaw: S.yaw, hp: Math.max(40, m.hp) }); } for (const c of this.peers()) c.hop = 1; }
  // Свободное место в поезде: подальше от врагов и не на голове у товарища
  spot(c, train) {
    if (this.camp && this.live && !train && !this.game.ride) return this.beside(c); const g = this.game, N = this.live && g.nav, E = this.live ? g.enemies.filter(e => e.alive && Number.isFinite(e.x)) : [], O = this.all.filter(q => q !== c && (q.on || q === this.host)).map(q => q === this.host && !this.live ? { x: SPOTS[0][0], z: SPOTS[0][1] } : q.P); let b = SPOTS[0], bs = -1e9;
    SPOTS.forEach(([x, z], i) => { if (N && !N.free[N.cell(x, z)]) return; let d = 1.2, e = 8; for (const P of O) d = Math.min(d, hyp(P.x - x, P.z - z)); for (const q of E) e = Math.min(e, hyp(q.x - x, q.z - z)); const s = d * 8 + e * 2 - i * .1; if (s > bs) { bs = s; b = SPOTS[i]; } }); return { x: b[0], z: b[1], yaw: 1.95 };
  }
  // Ушедший насовсем не занимает строку в списке; его вещи ждут в сохранении рейса
  keep(c) { const P = c.P; return { name: c.name, look: c.look, inv: copy(c.inv), pf: { ...c.pf }, hp: P.hp, x: P.x, z: P.z, yaw: P.yaw }; }
  forget(c) { if (!c) return; delete this.saved[c.token]; this.saved[c.token] = this.keep(c); this.all = this.all.filter(q => q !== c); this.drop(c.k); if (this.fc === c) this.fc = this.host; }
  // Чат: хозяин подписывает и рассылает всем, в том числе тем, кто ещё загружается
  chat(x, c = this.host) { x = cleanText(x); if (!x) return; if (!allow(c)) { const o = { t: 'chat', x: 'Слишком часто. Подождите пару секунд.' }; c === this.host ? this.app.chat.add(o) : this.to(c, o); return; } const o = { t: 'chat', k: c.k, n: c.name, x }; this.app.chat.add(o); for (const q of this.peers()) if (q.on) this.to(q, o); }
  body(M) { return { x: M?.x ?? SPOTS[0][0], z: M?.z ?? SPOTS[0][1], y: 1.62, yaw: M?.yaw ?? 1.95, pitch: 0, hp: Math.max(55, M?.hp ?? 100), light: true, sneaking: true, running: false, speed: 0, bob: 0, vx: 0, vz: 0, field: null }; }
  leave(id) {
    this.spare(id); const c = this.by[id]; if (!c) return; delete this.by[id]; c.on = false; c.busy = false; c.wait = 0; c.offT = performance.now(); c.at = this.live ? keyAt(this.game.ch) : ''; if (!this.playing) { this.all = this.all.filter(q => q !== c); this.drop(c.k); this.room(); return; }
    const g = this.game; c.ui.panel = false; c.ui.v = c.ui.close = c.ui.noteDone = null; c.ui.dirty = false; c.reading = false; { const n = c.onNote, a = c.asked; c.onNote = c.asked = null; if (n) this.act(this.host, n); if (a) this.act(this.host, () => g.ask(...a)); } /* запись или вопрос, от которых зависит сюжет, не пропадают вместе с игроком */ if (c.inv.cans) { const n = c.inv.cans; c.inv.cans = 0; (this.mine ? g.S.inv : this.host.inv).cans += n; this.ui.toast(`Канистры теперь у вас: ${n}`); } if (!this.mute) this.all1t(c.bye ? `${c.name} покидает игру` : `${c.name}: связь потеряна`); c.gone = c.bye; c.bye = 0; if (c.gone) this.forget(c); this.dirtyAll = 1; this.room(); this.voted();
  }
  room() { const L = this.all.filter(c => c.on || this.playing).map(c => ({ k: c.k, u: c.u || 0, name: c.name, look: c.look, ready: c === this.host || c.ready ? 1 : 0, on: c.on ? 1 : 0, mic: c.mic || 'off', ms: c.rtt || 0 })); this.link?.send(0, { t: 'room', L, playing: this.playing ? 1 : 0, max: this.max, about: this.about || '', kind: this.kind || '', what: this.what || '' }); this.app.room(L); this.link?.about({ name: this.host.name, playing: this.playing ? 1 : 0, about: this.about || '', v: PROTO }); }
  pay(o) { for (const c of this.peers()) this.to(c, { t: 'pay', o }); }
  to(c, o) { if (c.on) this.link.send(c.id, o); } // Одно сообщение на всех, раздаёт его сервер. Кто ещё загружается, лишнее пропускает и потом получает всё целиком
  toIn(o) { if (this.all.some(c => c.on && c !== this.host && !c.busy)) this.link.send(0, o); }
  all1t(x) { UI.prototype.toast.call(this.ui, x); this.toIn({ t: 'toast', x }); }
  others(c, x) { if (c !== this.host) UI.prototype.toast.call(this.ui, x); for (const q of this.peers()) if (q !== c && !q.busy) this.to(q, { t: 'toast', x }); }
  // ---------- Рейс и станции ----------
  start(S) { this.saved = S.mates || {}; let n = 0; for (const c of this.peers()) { if (!S.run && !this.saved[c.token]) { const o = RING[n++ % RING.length]; c.inv = gear(S.inv, S.G); c.pf = {}; Object.assign(c.P, this.body(), S.ph === 'in' ? { x: SPOTS[n][0], z: SPOTS[n][1] } : { x: S.x + o[0], z: S.z + o[1], yaw: S.yaw }); c.hop = 1; } const M = this.saved[c.token]; if (M) { c.inv = copy(M.inv); c.pf = { ...M.pf }; Object.assign(c.P, this.body(M), M.x == null ? this.spot(c) : null); } } this.playing = true; this.vote = null; this.room(); }
  // Станция известна: гости начинают строить её одновременно с хозяином
  station(run) { this.live = false; this.last = {}; this.dyn.clear(); this.en.clear(); this.snd.length = this.clips.length = this.puffs.length = 0; const s = run ? this.game.runSave() : this.game.campSave(); this.voted(1); this.about = this.app.title(s); this.room(); for (const c of this.peers()) if (c.on) { const M = s.mates?.[c.token]; this.go(c, { ...s, inv: M?.inv || c.inv, hp: M?.hp ?? c.P.hp, x: M?.x ?? c.P.x, z: M?.z ?? c.P.z, yaw: M?.yaw ?? c.P.yaw }); } }
  now(c) { return this.as(null, () => { const S = this.game.S, P = c.P; return { ...S, inv: c.inv, hp: P.hp, x: P.x, z: P.z, yaw: P.yaw }; }); }
  go(c, S) { c.wait = 0; c.busy = true; c.tr.clear(); c.tq++; c.seq = 0; this.to(c, { t: 'go', S: { ...S, mates: undefined }, tq: c.tq }); }
  // next — переезд: место на прежней станции больше ничего не значит, кроме места в поезде
  pack(S, next) { const M = { ...this.saved }, inT = P => this.game.level.inTrain(P.x, 1, P.z); if (next) for (const k in M) { const { x, z, ...m } = M[k]; M[k] = { ...m, pf: {} }; } for (const c of this.peers()) { const P = c.P, m = this.keep(c); if (next) { m.inv.cans = Math.min(2, m.inv.cans); m.pf = {}; m.hp = Math.max(60, P.hp); if (!inT(P)) Object.assign(m, this.spot(c, true)); } delete M[c.token]; M[c.token] = m; } for (const k of Object.keys(M).slice(0, -8)) delete M[k]; this.saved = M; S.mates = M; }
  restore() { const g = this.game, M = g.S.mates || {}; this.cur = this.host; this.host.asked = null; for (const c of this.peers()) { const m = M[c.token]; c.P.m = {}; c.asked = null; if (m) { c.inv = copy(m.inv); c.pf = { ...m.pf }; Object.assign(c.P, this.body(m), m.x == null ? this.spot(c) : null); } c.safe = 0; c.P.hp = Math.max(55, c.P.hp); c.P.field = null; c.fC = -1; c.fell = 0; c.left = 0; c.reading = false; c.onNote = null; c.ui.clear(); c.throwCd = c.boxCd = 0; g.spare(c.inv); c.dirty = 1; } this.host.fell = 0; this.host.left = 0; this.over = 0; }
  applied() { const g = this.game; g.player.field = g.playerField; this.host.fC = g.fieldC; this.host.fV = g.fieldV; this.live = true; this.last = {}; this.dyn.clear(); this.en.clear(); this.acc = 1; for (const c of this.peers()) if (c.on && !c.busy && this.same(c) && !this.again) this.settle(c); if (this.again) { this.again = 0; for (const c of this.peers()) if (c.on) this.go(c, this.now(c)); } for (const c of this.peers()) if (c.on && c.wait) { if (!this.stay(c)) Object.assign(c.P, this.spot(c)); this.go(c, this.now(c)); } }
  same(c) { if (c.sig === this.sig()) return true; this.to(c, { t: 'bye', x: 'На этом телефоне станция собралась не так, как у хозяина. Обновите браузер или приложение на обоих телефонах. На следующей станции можно подключиться снова.' }); return false; }
  sig() { const g = this.game; let h = g.level.cols.length; for (const k of Object.keys(g.items)) for (let i = 0; i < k.length; i++) h = h * 31 + k.charCodeAt(i) | 0; return h; }
  // ---------- Упавшие ----------
  step(dt) {
    const g = this.game; for (const c of this.all) {
      if (c !== this.host) { c.throwCd -= dt; c.boxCd = Math.max(0, c.boxCd - dt); } if (c.P.hp > 0) { if (c.fell) { c.fell = 0; c.left = 0; } continue; }
      if (!c.fell) { c.fell = 1; c.left = DOWN; this.say(c, `${c.name} падает! Подойдите и поднимите`, 'Вы упали. Товарищ может вас поднять.'); this.voted(1); } c.left = Math.max(0, c.left - dt); if (c.left <= 0 && c.on && this.all.some(q => this.up(q))) this.wake(c);
    }
    const L = this.all.filter(c => c.on && !c.busy); if (L.length && L.every(c => c.P.hp <= 0)) { if ((this.over += dt) > 3.2) { this.over = 0; this.again = 1; g.retry(); this.all1('Все упали. Вернулись к контрольной точке.'); } } else this.over = 0;
  }
  // Сообщение: одно самому игроку, другое остальным
  say(c, others, own) { for (const q of this.all) { const x = q === c ? own : others; if (!x || !q.on || q.busy) continue; if (q === this.host) UI.prototype.hint.call(this.ui, x); else this.to(q, { t: 'hint', x }); } } all1(x) { this.say(null, x); }
  wake(c) { const s = this.spot(c); this.place(c, s.x, s.z, this.camp ? s.yaw : 1.57); c.safe = this.game.time + 3; c.P.hp = 35; c.fell = 0; c.dirty = 1; if (c === this.host) { this.game.dead = 0; UI.prototype.inv.call(this.ui, this.game); } this.camp && !this.game.ride ? this.say(c, `${c.name} снова на ногах`, 'Товарищ привёл вас в чувство. Перевяжитесь.') : this.say(c, `${c.name} приходит в себя в вагоне`, 'Вас дотащили до вагона. Передохните и перевяжитесь.'); }
  place(c, x, z, yaw) { Object.assign(c.P, { x, z, yaw, vx: 0, vz: 0 }); if (c !== this.host) { c.tq++; c.tr.clear(); this.to(c, { t: 'pos', x, z, yaw, tq: c.tq }); } }
  warp(c, s, x, z) { const P = c.P; P.x = P.x * s + x; P.z = P.z * s + z; if (s < 0) P.yaw += Math.PI; c.tq++; c.tr.clear(); this.to(c, { t: 'hop', s, x, z, tq: c.tq }); }
  fallen() { return this.peers().filter(c => c.P.hp <= 0).map(c => c.P); }
  revive(c) { if (c.P.hp > 0) return; c.P.hp = REVIVE; c.fell = 0; c.left = 0; c.dirty = 1; const by = this.actor || this.host; if (c === this.host) { this.game.dead = 0; UI.prototype.inv.call(this.ui, this.game); } this.game.sound.play('heal', c.P); this.say(c, `${by.name}: ${c.name} снова на ногах`, `${by.name} помогает вам встать.`); }
  // Лежащего товарища можно поднять: действие видно рядом с ним
  use(add) { for (const c of this.all) if (c !== this.cur && c.on && !c.busy && c.P.hp <= 0) add(c.P.x, .55, c.P.z, `Поднять: ${c.name}`, () => this.revive(c), { hold: 2.6, r: 2.3 }); }
  // Кому можно передать вещь прямо сейчас. Обе стороны меняются за один раз на телефоне хозяина
  near() { const P = this.game.player; return this.all.filter(c => c !== this.cur && this.up(c) && hyp(c.P.x - P.x, c.P.z - P.z) < 2.6).map(c => ({ k: c.k, name: c.name })); }
  gift(k, fn) { if (!this.near().some(q => q.k === k)) return 'far'; const c = this.all.find(c => c.k === k), by = this.cur.name, r = this.with(c, c, () => fn(by)); c.dirty = 1; return r; }
  // ---------- Отправление ----------
  // Поезд трогается, только когда все в вагоне и каждый нажал «Готов»
  mayGo() {
    const g = this.game; if (this.stuck('Поезд никого не бросит', [c => !g.level.inTrain(c.P.x, 1, c.P.z), 'Не в поезде'])) return false;
    const L = this.all.filter(c => c.on), by = this.actor || this.host; if (L.length < 2 || this.vote?.done) { this.voted(1); return true; } if (this.vote?.fn) this.voted(1); if (!this.vote) { this.vote = { ok: new Set(), t: 30 }; this.say(by, `${by.name} у рычага. Нажмите «Готов ехать», если всё собрали`, 'Ждём остальных: им нужно нажать «Готов ехать».'); } this.vote.ok.add(by); this.voted(); return false;
  }
  voted(off) {
    if (off) { if (this.vote) { this.vote = null; this.ask(); this.toIn({ t: 'vote' }); } return; } const v = this.vote; if (!v) return; const L = this.all.filter(c => c.on), n = L.filter(c => v.ok.has(c)).length;
    if (n === L.length) { v.done = 1; this.act([...v.ok][0], v.fn || (() => this.game.evDepart())); this.voted(1); return; } const o = c => ({ n, all: L.length, me: v.ok.has(c) ? 1 : 0, w: v.fn ? 1 : 0 }); this.ask(o(this.host)); for (const c of L) if (c !== this.host) this.to(c, { t: 'vote', v: o(c) });
  }
  yes(c = this.host) { if (this.vote && c.P.hp > 0 && (this.vote.fn || this.game.level.inTrain(c.P.x, 1, c.P.z))) { this.vote.ok.add(c); this.voted(); } }
  // ---------- Сообщения гостей ----------
  msg(id, o) {
    const c = this.by[id]; if (!c) { if (o.t === 'hello') this.hello(id, o); return; } if (Array.isArray(o)) return this.pose1(c, o);
    const g0 = this.game; switch (o.t) {
      case 'en': c.en = num(o.v, 2, 9); return; case 'chat': return this.chat(o.x, c); case 'hello': return this.hello(id, o); case 'mic': c.mic = ['on', 'denied', 'none'].includes(o.v) ? o.v : 'off'; this.room(); return; case 'po': { const v = performance.now() - o.n; if (v >= 0 && v < 20000) c.rtt = Math.max(1, Math.round(c.rtt ? c.rtt * .6 + v * .4 : v)); return; } case 'vgot': if (o.k === 0) this.app.voice.heard(); else this.got(o.k); return; case 'ready': c.ready = !!o.v; this.room(); return; case 'look': c.look = String(o.look || '').slice(0, 24); c.name = String(o.name || c.name).slice(0, 14); { const m = this.mate(c.k); m.look = c.look; m.name = c.name; m.hk = ''; } this.room(); return;
      case 'away': c.away = !!o.v; if (this.playing && !c.busy) this.say(c, c.away ? `Игра свёрнута: ${c.name}. Поезд подождёт` : `${c.name} снова в игре`); this.dirtyAll = 1; if (c.away) this.voted(1); return; case 'bye': c.bye = 1; return; case 'yes': return this.yes(c);
      case 'in': if (o.tq !== c.tq) return; c.sig = o.sig; if (this.live && !this.same(c)) return; c.busy = false; c.dirty = 1; c.pk = c.ok = null; c.ui.gk = '-'; c.safe = g0.time + 4; if (this.live) for (const n in this.last) this.to(c, { t: 'sec', n, v: JSON.parse(this.last[n]) }); if (this.live && this.dyn.size) this.to(c, { t: 'dyn', L: [...this.dyn].map(([k, v]) => [k, ...JSON.parse(v)]) }); this.settle(c); this.say(c, `${c.name} в игре`); return;
    }
    if (!this.playing || !this.live || c.busy || this.frozen) return; const g = this.game;
    switch (o.t) {
      case 'op': c.seq = o.s; c.dirty = 1; if (c.P.hp > 0) this.did(c, o); return;
      case 'use': if (c.P.hp <= 0) return; this.act(c, () => { const u = g.findUse(true), v = u && u.label === o.l ? u : g.useL?.find(q => q.label === o.l && hyp(q.pos.x - c.P.x, q.pos.z - c.P.z) < (q.r || 1.9) + .6); g.useL = null; if (v && !v.off) v.act(); }); c.dirty = 1; c.pk = null; c.ui.flush(); return;
      case 'btn': this.act(c, () => c.ui.press(o.id, o.i)); c.dirty = 1; c.ui.flush(); return; case 'close': this.act(c, () => c.ui.close?.()); c.dirty = 1; c.ui.flush(); return; case 'noted': this.act(c, () => c.ui.noteDone?.()); c.ui.flush(); return;
    }
  }
  // Положение гостя: [время, x, z, yaw, pitch, признаки, оружие, шум, номер перемещения]
  pose1(c, a) { if (c.busy || a[8] !== c.tq) return; const P = c.P, t = num(a[0], 0, 1e12), x = num(a[1], -3e4, 3e4) / 100, z = num(a[2], -3e4, 3e4) / 100, f = a[5] | 0, dt = Math.max(.02, (t - (c.pt || 0)) / 1000); c.clock.hear(t); P.speed = P.speed * .5 + Math.min(6, hyp(x - P.x, z - P.z) / dt) * .5; c.pt = t; if (P.hp > 0) { P.x = x; P.z = z; } P.yaw = num(a[3], -9000, 9000) / 1000; P.pitch = num(a[4], -2000, 2000) / 1000; P.y = 1.62; P.light = !!(f & 2); P.running = !!(f & 4); P.sneaking = !!(f & 8); P.vx = P.vz = 0; c.tr.push(t, [P.x, P.z, P.yaw, P.pitch, a[6] | 0, f & 1]); if (a[7] > 0 && this.live) { this.as(c, () => this.game.noise(P.x, P.z, num(a[7], 0, 40))); } }
  // Действия с оружием. Гость показывает их сразу, но патроны, попадания и урон подтверждает хозяин
  did(c, o) {
    const g = this.game, i = c.inv, P = c.P; switch (o.k) {
      case 'shot': { const k = o.w, W = WPN[k]; if (!W || !i[k] || i[k].mag < 1) return; i[k].mag--; this.clips.push([c.k, 'shot', k]); this.clip(c.k, 'shot', k); this.act(c, () => { g.S.st.shots++; let any = false; for (const h of (Array.isArray(o.h) ? o.h.slice(0, 8) : [])) { const e = this.en.get(h[0]); if (!e?.alive) continue; any = true; e.damage(num(h[1], 0, W.dmg * W.pel * W.head * 2.1), num(h[2], -1, 1), num(h[3], -1, 1), !!h[4]); } if (any) g.S.st.hits++; g.noise(P.x, P.z, W.noise); }); return; }
      case 'rel': { const k = o.w; if (!i[k]) return; const n = Math.max(0, Math.min(o.n | 0, i.res[k], g.magOf(k) - i[k].mag)); i[k].mag += n; i.res[k] -= n; return; }
      case 'sw': if (i.slots.includes(o.w) && i[o.w]) i.cur = o.w; return;
      case 'heal': if (i.med > 0) { i.med--; P.hp = Math.min(100, P.hp + g.cure()); } return;
      case 'hit': this.act(c, () => g.bash()); return;
      case 'bag': if (['equip', 'drop', 'put', 'get', 'give'].includes(o.w)) this.act(c, () => g.bag.do(o.w, { k: String(o.i), w1: o.w1 === 'g' ? 'g' : '', n: num(o.n, 0, 9999), s: o.s1 | 0, to: o.to | 0 })); return;
      case 'throw': { const f = o.w === 'flare'; if (f ? !i.flares || g.flare || g.shots.some(q => q.kind === 'flare') : !i.bolts || c.throwCd > 0) return; if (f) i.flares--; else c.throwCd = 1.4; const v = o.v || []; g.shots.push({ kind: f ? 'flare' : 'bolt', x: P.x, y: 1.5, z: P.z, vx: num(v[0], -20, 20), vy: num(v[1], -20, 20), vz: num(v[2], -20, 20), t: 0, n: 0 }); g.sound.play(f ? 'flare' : 'swing', P); return; }
      case 'clip': this.clips.push([c.k, o.w, num(o.d, 0, 4)]); this.clip(c.k, o.w, num(o.d, 0, 4)); return;
    }
  }
  // Своё оружие хозяина: товарищи видят выстрел и перезарядку
  shot(k) { this.clips.push([0, 'shot', k]); } anim(k, d = 0) { if (this.mine) this.clips.push([0, k, d]); }
  fx(k) { this.clips.push([-1, k]); }
  // ---------- Каждый кадр ----------
  frame(dt) {
    for (const c of this.peers()) { const m = this.mates.get(c.k); if (!m) continue; m.on = c.on; m.busy = c.busy; m.away = c.away; m.hp = c.P.hp; m.left = c.left; this.pose(m, c.on ? c.tr.at(c.clock.now(110)) : null, dt); } this.hud(); this.big(this.host.P.hp <= 0 && this.host.left ? this.over ? 'Все упали. Возвращаемся к контрольной точке…' : `Вы упали. Товарищ может вас поднять: ${Math.ceil(this.host.left)} с` : '');
    if (this.vote && (this.vote.t -= dt) < 0) { const w = this.vote.fn; this.voted(1); this.all1(w ? 'Остаёмся: не все нажали «Готов идти».' : 'Отправление отложено: не все нажали «Готов ехать».'); }
    this.acc += dt; if (this.acc < RATE) return; this.acc = Math.min(this.acc - RATE, RATE); if (this.live && this.link.ok) this.tick();
  }
  tick() {
    const g = this.game, n = ++this.n, P = this.peers().filter(c => c.on && !c.busy); if (!P.length) { this.snd.length = this.clips.length = this.puffs.length = 0; return; }
    const s = this.snapshot(); this.link.snap(s); if (this.snd.length || this.clips.length || this.puffs.length || this.lobs.length) { this.toIn({ t: 'ev', s: this.snd, a: this.clips, p: this.puffs, ...(this.lobs.length ? { b: this.lobs } : {}) }); this.snd = []; this.clips = []; this.puffs = []; this.lobs = []; }
    const S = g.S, all = this.dirtyAll; this.dirtyAll = 0; this.sec('doors', this.doors()); this.sec('drops', S.drops || []); this.sec('it', Object.values(g.items).map(i => i.mesh.visible ? 1 : 0).join('')); this.sec('col', this.moved()); if (all || n % 2) { this.sec('npc', g.npcs.map(q => [q.id, NAMES[q.id] || '', RIGS[q.id] || q.id, cm(q.x), cm(q.z), mr(q.rig.root.rotation.y), q.rig.sit ? 1 : 0, cm(q.rig.sitY || 0)])); this.dyns(); }
    const R = [() => { const f = { ...S.f }; for (const k of PF) delete f[k]; this.sec('f', f); }, () => this.sec('G', S.G), () => { if (!S.run) return; const { hist, plans, names, ...run } = S.run; this.sec('run', { ...run, hist: hist.slice(-6) }); }, () => { const T = L => (L || []).map(q => q[1] ? [q[0], cm(q[1].x), cm(q[1].y), cm(q[1].z)] : [q[0]]); if (!g.ch.eyes) return this.sec('obj', T(g.targets)); /* задача зависит от того, где стоит игрок */ for (const c of P) { const v = this.as(c, () => T(g.objectives())), k = JSON.stringify(v); if (c.ok !== k) { c.ok = k; this.to(c, { t: 'sec', n: 'obj', v }); } } }]; if (all) R.forEach(f => f()); else R[n % 4]();
    const turn = P.length > 3 ? 3 : 2; for (const c of P) { if (all || (n + c.k) % turn === 0) this.prompt(c); /* подсказки считаются по очереди: чем больше гостей, тем реже каждому */ c.ui.flush(); if (c.dirty) { c.dirty = 0; this.to(c, { t: 'inv', i: c.inv, s: c.seq, hp: c.P.hp }); } }
  }
  prompt(c) { const g = this.game, u = c.P.hp > 0 && !c.reading && !c.away ? this.as(c, () => { const u = g.findUse(true); g.useL = null; return u; }) : null, v = u ? [u.label, u.hold || 0, u.off ? 1 : 0] : 0, k = JSON.stringify(v); if (k !== c.pk) { c.pk = k; this.to(c, { t: 'use', u: v }); } }
  sec(n, v) { const j = JSON.stringify(v); if (this.last[n] === j) return; this.last[n] = j; this.toIn({ t: 'sec', n, v }); }
  // Двери и ворота. Некоторые ворота открывает сама глава, в сохранённом списке их нет
  doors() { const S = this.game.S, H = this.game.level.sh, L = S.doors.filter(k => !k.startsWith('sh:') || H[k.slice(3)]?.open !== false); for (const k in H) if (H[k].open && !L.includes('sh:' + k)) L.push('sh:' + k); return L; }
  // Сдвинутые и отключённые преграды: круг в депо, составы в порту, вода на ступенях. Номера одинаковы у хозяина и гостя
  moved() { const L = this.game.level, o = []; for (const [i, on, x0, x1, z0, z1] of L.mob || []) { const c = L.cols[i]; if (c.on !== on || c.x0 !== x0 || c.x1 !== x1 || c.z0 !== z0 || c.z1 !== z1) o.push([i, c.on ? 1 : 0, cm(c.x0), cm(c.x1), cm(c.z0), cm(c.z1)]); } return o; }
  // Подвижные детали станции: уходит только то, что сдвинулось
  dyns() { const L = [], D = this.game.level.dyn; for (const k in D) { const m = D[k].mesh, p = m.position, r = m.rotation, v = [cm(p.x), cm(p.y), cm(p.z), Math.round(r.x * 100), Math.round(r.y * 100), Math.round(r.z * 100), m.visible ? 1 : 0], s = m.scale; if (s.x !== 1 || s.y !== 1 || s.z !== 1) v.push(cm(s.x), cm(s.y), cm(s.z)); const j = JSON.stringify(v); if (this.dyn.get(k) !== j) { this.dyn.set(k, j); L.push([k, ...v]); } } if (L.length) this.toIn({ t: 'dyn', L }); }
  // Снимок мира. Каждый снимок полный: потерянный или заменённый ничего не портит
  snapshot() {
    const g = this.game, R = g.ride, D = g.def, i = g.S.inv, o = { t: Math.round(performance.now()), p: [], e: [], w: [Math.round(g.powT * 10), Math.round((g.engine || 0) * 100), Math.round((g.rpm || 0) * 100), Math.round(g.flick * 10), Math.round((g.trainDark || 0) * 10), Math.round((g.staticT || 0) * 10), cm(g.wind || 0), g.gust ? 1 : 0, Math.round((g.ch.haze?.(g) || 0) * 1000)] };
    for (const c of this.all) { if (!c.on || c.busy) continue; const P = c.P, gun = GUNS.indexOf(c === this.host ? i.cur || '' : c.inv.cur || ''); o.p.push([c.k, cm(P.x), cm(P.z), mr(P.yaw), mr(P.pitch), Math.ceil(P.hp), gun, (c === this.host ? g.w.ads > .5 : c.tr.last()?.[5]) ? 1 : 0, Math.ceil(c.left), c.away ? 1 : 0]); }
    for (const e of g.enemies) { if (!e.alive && e.t > 2) continue; if (!e.nid) e.nid = ++this.nid; if (this.en.get(e.nid) !== e) this.en.set(e.nid, e); if (e.type === 'c') o.e.push([e.nid, 'c', e.slot, STATES.indexOf(e.state)]); else o.e.push([e.nid, e.type, cm(e.x), cm(e.z), mr(e.yaw), STATES.indexOf(e.state), Math.round(e.speed * 10), (e.seen > .15 ? 1 : 0) + (e.left ? 2 : 0) + (e.fall < 0 ? 4 : 0) + (e.sleep ? 8 : 0) + (e.cold ? 16 : 0)]); }
    if (R) o.r = [R.in ? 1 : 0, cm(R.v), cm(R.s), R.d == null ? null : cm(R.d)]; if (D) o.d = [D.site ? 1 : 0, D.stall ? 1 : 0, Math.floor(D.p)]; if (g.lightTarget) o.l = g.lightTarget.map(v => Math.round(v * 100) / 100); if (g.shots.length) o.s = g.shots.slice(0, 3).map(q => [cm(q.x), cm(q.y), cm(q.z)]); if (g.flare) o.f = [cm(g.flare.x), cm(g.flare.y), cm(g.flare.z), Math.round(g.flare.t * 10)];
    if (g.phantoms.length) o.h = g.phantoms.map(p => [p.id ||= ++this.nid, p.rig.type, cm(p.x), cm(p.z), mr(p.rig.root.rotation.y), (p.stare ? 1 : 0) + (p.rig.sit ? 2 : 0) + (p.parent ? 4 : 0) + (p.still ? 8 : 0), cm(p.rig.root.scale.x), cm(p.lum ?? .05)]); const x = this.app.ghost(); if (x != null) o.g = cm(x); return o;
  }
  // ---------- Экран и звук хозяина ----------
  // Общие надписи и звуки мира уходят гостям, личные остаются тому, кто действует
  patch() {
    const ui = this.ui, U = UI.prototype, g = this.game, s = g.sound, N = this, P = s.play;
    ui.toast = x => { U.toast.call(ui, x); if (!N.playing) return; if (!N.actor) N.toIn({ t: 'toast', x }); else if (N.actor === N.host && shared(x)) N.others(N.host, `${N.host.name}: ${x}`); }; ui.saved = ok => U.toast.call(ui, ok ? 'Прогресс сохранён' : 'Контрольная точка (до закрытия страницы)');
    ui.hint = x => { U.hint.call(ui, x); if (N.playing && !N.actor) N.toIn({ t: 'hint', x }); }; ui.place = x => { U.place.call(ui, x); if (N.playing) N.toIn({ t: 'place', x }); }; ui.train = (c, hit) => { U.train.call(ui, c, hit); if (hit) N.toIn({ t: 'hit' }); };
    ui.sub = (w, x) => { const q = g.sub, by = q?.by, nm = c => w === 'Вы' && by && by !== c ? by.name : w; U.sub.call(ui, w && nm(N.host), x); if (w && q && N.playing) for (const c of N.peers()) if (!c.busy) N.to(c, { t: 'sub', w: nm(c), n: w, x, d: Math.round(q.dur * 10) / 10, v: q.voice || 0, p: q.pos ? [q.pos.x, q.pos.z] : 0 }); };
    ui.choice = (a, b, o) => { if (!N.actor || N.camp) for (const c of N.peers()) if (!c.busy) N.to(c, { t: 'hint', x: `${a}: решает ${N.host.name}` }); U.choice.call(ui, a, b, o); };
    s.play = (n, p, k = 1) => { if (N.remote) { if (OWN.has(n) && !p) { N.to(N.cur, { t: 'snd', n, k }); return; } } P.call(s, n, p, k); if (N.playing && N.live && !N.local && !LOCAL.has(n) && (p || !OWN.has(n)) && N.snd.length < 24) N.snd.push(p ? [n, cm(p.x), cm(p.z), Math.round(k * 100)] : [n, null, null, Math.round(k * 100)]); };
  }
  quiet(fn) { this.local++; try { fn(); } finally { this.local--; } }
  puff(a) { if (this.local || !this.live || a[3] < 2 || this.puffs.length > 5) return; const [x, y, z, n, c, sp, size, up] = a; this.puffs.push([cm(x), cm(y), cm(z), n, ...c.map(cm), Math.round(sp * 10), Math.round(size * 1000), Math.round(up * 10)]); }
  // ---------- Сон и выход ----------
  // Кампания пройдена: финал видят все, комната остаётся
  finish(a, b) { const g = this.game, st = g.S.st; for (const c of this.peers()) this.to(c, { t: 'end', a, b, st }); this.voted(1); this.playing = this.live = false; this.calm(); this.saved = {}; for (const c of this.peers()) { c.ready = c.busy = false; c.wait = 0; if (!c.on) { this.all = this.all.filter(q => q !== c); this.drop(c.k); } } this.about = ''; this.room(); this.app.over(a, b, st); }
  sleep(v) { this.link?.send(0, { t: v ? 'sleep' : 'wake' }); }
  end(x) { clearInterval(this.hb); for (const t of this.kt.values()) clearTimeout(t); this.kt.clear(); const s = this.game.sound; this.as(null, () => { }); if (this.playing && this.live && this.game.player.hp > 0) this.game.checkpoint(); store.flush(); this.link?.send(0, { t: 'bye', x: x || 'Хозяин закончил игру. Прогресс сохранён на его телефоне.' }); this.link?.stop(); for (const k of ['toast', 'saved', 'hint', 'place', 'train', 'sub', 'choice']) delete this.ui[k]; delete s.play; super.end(); }
}
