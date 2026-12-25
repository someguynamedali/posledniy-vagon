// Расстановка станции. Вещи, люди, пульты и враги ставятся только туда, куда игрок действительно может дойти от поезда:
// каждое место проверяется по той же сетке проходов, по которой ходят враги, и по той же линии взгляда, что и кнопка действия.
import { Nav, Grid, raycast, behind } from '../level.js';
import { cab } from '../ch/sub.js';
import { dice } from './plan.js';

const DOOR = [-20.9, 7.4], DOOR2 = [-4.75, 7.4], FX = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }, hyp = Math.hypot;
export const TRAIN = { x0: -26.1, x1: -1.9, z0: 8.5, z1: 11.5, y0: 0, y1: 3, on: true, occ: true, tag: 'train' };
const WHERE = { izba: 'в избе', barn: 'в сарае', shop: 'в магазине', clinic: 'в медпункте', post: 'на почте', station: 'в здании вокзала', dorm: 'в общежитии', flats: 'в жилом доме', mall: 'в универмаге', mess: 'в столовой', power: 'в щитовой', pumps: 'в насосной', garage: 'в гараже', store: 'на складе', ware: 'в пакгаузе', plant: 'в цеху', shed: 'в депо', boiler: 'в котельной', chapel: 'в часовне', club: 'в клубе', conts: 'среди контейнеров', garden: 'в огороде', square: 'на площади', cars: 'среди машин', tanks: 'у цистерн', siding: 'на запасном пути', graves: 'на старом кладбище', lumber: 'у штабелей', play: 'на детской площадке', ruin: 'в развалинах', trafo: 'у подстанции', crane: 'под краном', coal: 'у угольной кучи', market: 'на рынке', grove: 'в роще' };
export const isDoorCol = d => d.axis === 'x' ? { x0: d.a, x1: d.b, z0: d.k - .06, z1: d.k + .06, y0: 0, y1: d.h, on: true, occ: true, tag: 'door' } : { x0: d.k - .06, x1: d.k + .06, z0: d.a, z1: d.b, y0: 0, y1: d.h, on: true, occ: true, tag: 'door' };
// Можно ли взять вещь, стоя в свободной клетке: 1,45 м по полу и чистый взгляд. Возвращает длину пути от поезда или -1
export function reach(nav, f, cols, x, y, z, R = 1.45) {
  let best = -1, c = 0; const n = Math.ceil(R * 2) + 1, L = []; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const k = nav.cell(x + i * .5, z + j * .5); if (k < 0 || !nav.free[k] || f[k] < 0) continue; const cx = nav.cx(k), cz = nav.cz(k), d = hyp(cx - x, cz - z); if (d <= R) L.push([d, cx, cz, f[k]]); } L.sort((a, b) => a[0] - b[0]);
  for (const [d, cx, cz, q] of L.slice(0, 30)) { const h = raycast(cols, cx, 1.62, cz, x - cx, y - 1.62, z - cz, c => c.occ && c.tag !== 'door'); if (h && (1 - h.t) * d > (behind(h.hit, x, z) ? .08 : .5)) continue; if (++c > 1) return best; best = q * .5; } return -1;
}

export class Put {
  // self — двери, которые откроет само задание (их не нужно отпирать ключом)
  constructor(ch, S, K, salt) { Object.assign(this, { self: [], ch, S, K, nd: ch.node, A: S.A, names: S.names, r: dice(ch.node.seed, 'put', salt), goals: [], nk: 0, ids: [] }); this.locks = S.doors.filter(d => d.lock); this.open = new Set(); this.scan(); this.sealedRooms(); }
  // Сетка проходов: f — все двери открыты, g — запертые комнаты закрыты
  scan() { const C = this.C = [...this.K.raw.cols, TRAIN]; this.nav = new Nav(C, this.ch.bounds); this.f = this.nav.field(...DOOR); this.shut(); }
  // Сетка коробок для взглядов: строится при первой надобности, ответ тот же, что при полном переборе
  get walls() { this.C.grid ||= new Grid(this.C); return this.C; }
  shut() { this.nav2 = new Nav([...this.C, ...this.locks.map(isDoorCol)], this.ch.bounds); this.g = this.nav2.field(...DOOR); }
  sealedRooms() { this.rooms = this.A.rooms.map(R => ({ ...R, door: this.locks.find(d => d.room === R.id) })).filter(R => R.door && this.path((R.x0 + R.x1) / 2, (R.z0 + R.z1) / 2, 2) >= 0 && this.path((R.x0 + R.x1) / 2, (R.z0 + R.z1) / 2, 2, 1) < 0); for (const d of [...this.locks]) if (!this.rooms.some(R => R.door === d)) this.free(d); }
  free(d) { d.lock = false; this.locks = this.locks.filter(q => q !== d); this.shut(); } // обычная незапертая дверь
  path(x, z, R = 0, shut) { const N = shut ? this.nav2 : this.nav, f = shut ? this.g : this.f; if (!R) { const k = N.cell(x, z); return k < 0 || !N.free[k] ? -1 : f[k] < 0 ? -1 : f[k] * .5; } let b = -1, bd = 1e9; const n = Math.ceil(R * 2); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const k = N.cell(x + i * .5, z + j * .5); if (k < 0 || !N.free[k] || f[k] < 0) continue; const d = hyp(N.cx(k) - x, N.cz(k) - z); if (d <= R && d < bd) { bd = d; b = f[k] * .5; } } return b; }
  within(id, x, z) { const R = this.A.rooms.find(q => q.id === id); return R && x > R.x0 && x < R.x1 && z > R.z0 && z < R.z1; }
  locked(a) { return this.rooms.some(R => R.door.lock && (a.room === R.id || this.within(R.id, a.x, a.z))); }
  inside(x, z) { return this.K.raw.zones.some(q => q.kind === 'in' && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && !(q.x1 - q.x0 > 60)); }
  where(a) { const l = typeof a === 'number' ? a : a?.lot, n = this.names[l]; return this.nd.type === 'metro' && { dorm: 'в комнате отдыха', station: 'в дежурной' }[n] || WHERE[n] || 'на перроне'; }
  house(l) { return ['izba', 'barn', 'shop', 'clinic', 'post', 'station', 'dorm', 'flats', 'mall', 'mess', 'power', 'pumps', 'garage', 'store', 'ware', 'plant', 'shed', 'boiler', 'chapel', 'club'].includes(this.names[l]); }
  dist(kind, a) { if (a.d === undefined) a.d = kind === 'items' ? reach(this.nav, this.f, this.walls, a.x, a.y + .06, a.z) : kind === 'walls' ? this.path(a.x + FX[a.face][0] * .85, a.z + FX[a.face][1] * .85, .55) : this.path(a.x, a.z, kind === 'seats' ? 1.1 : 0); return a.d; }
  // Свободные места вида kind. Слишком строгие пожелания постепенно снимаются, обязательные — никогда
  list(kind, o = {}) {
    const base = this.A[kind].filter(a => !a.used && this.dist(kind, a) >= 0 && (o.room ? a.room === o.room : !this.locked(a)) && (!o.t || o.t.includes(a.t)) && (!o.ok || o.ok(a))); if (!base.length) return base;
    for (let k = 0; k < 4; k++) { const L = base.filter(a => (k > 2 || a.d >= (o.min || 0) * [1, .8, .5][k]) && (k > 1 || a.d <= (o.max || 1e3) * [1, 1.4][k]) && (k > 2 || !(o.not || []).includes(a.lot)) && (o.lot == null || k > 2 || a.lot === o.lot) && (k > 1 || !o.want || o.want(a))); if (L.length) return L; } return base;
  }
  take(a, R = .34) { for (const q of this.A.items) if (hyp(q.x - a.x, q.z - a.z) < R && Math.abs((q.y || 0) - (a.y || 0)) < .3) q.used = true; a.used = true; return a; }
  item(id, def, o = {}) { const L = this.list('items', o); if (!L.length) return null; const a = this.take(this.r.by(L, o.w || (() => 1))); this.ch.items[id] = { ...def, p: [+a.x.toFixed(3), a.y, +a.z.toFixed(3)] }; this.ids.push({ id, lot: a.lot, room: this.locked(a) ? a.room : '' }); return a; }
  seat(o = {}) { const L = this.list('seats', o); if (!L.length) return null; const a = this.r.by(L, o.w || (() => 1)); a.used = true; for (const s of this.A.spawns) if (hyp(s.x - a.x, s.z - a.z) < 1.4) s.used = true; return a; }
  clean(x0, z0, x1, z1) { for (const a of this.A.items) if (a.x > x0 - .25 && a.x < x1 + .25 && a.z > z0 - .25 && a.z < z1 + .25) a.used = true; for (const k of ['spawns', 'seats']) for (const a of this.A[k]) if (a.x > x0 - .5 && a.x < x1 + .5 && a.z > z0 - .5 && a.z < z1 + .5) a.used = true; }
  // Отрежет ли новый предмет хоть одну точку, до которой раньше можно было дойти (кроме места, которое он сам занимает)
  cuts(q) { const c = { y0: 0, y1: 1.2, on: true, occ: true, tag: '', ...q }, { nav, f } = this, F = new Nav([...this.C, c], this.ch.bounds).field(...DOOR); for (let i = 0; i < f.length; i++) if (f[i] >= 0 && F[i] < 0 && (Math.max(c.x0 - nav.cx(i), nav.cx(i) - c.x1) > .8 || Math.max(c.z0 - nav.cz(i), nav.cz(i) - c.z1) > .8)) return true; return false; }
  // Место под крупную вещь w × d: вокруг остаётся проход, и ни одна уже достижимая точка не отрезается
  big(w, d, o = {}) {
    const { r, S, nav, f } = this, m = o.m ?? .8, cells = []; for (let k = 0; k < f.length; k++) if (f[k] >= 0) cells.push(k); const open = cells.length; if (!open) return null;
    for (let pass = 0; pass < 3; pass++) for (let n = 0; n < 150; n++) {
      const k = cells[Math.floor(r.f() * open)]; let x = nav.cx(k), z = nav.cz(k); if (o.near) { const R = (o.R || 6) * (1 + pass); x = o.near[0] + r.u(-R, R); z = o.near[1] + r.u(-R, R); }
      const q = this.path(x, z); if (q < 0 || pass < 2 && (q < (o.min || 0) || q > (o.max || 1e3))) continue; if (o.out && pass < 2 && this.inside(x, z)) continue; if (o.in && pass < 2 && !this.inside(x, z)) continue; if (z > 7.2 - d / 2) continue; if (this.locked({ x, z })) continue; if (o.not && pass < 2 && o.not.some(p => hyp(p.x - x, p.z - z) < (o.apart || 9))) continue; const M = pass > 1 ? m * .75 : m;
      if (!S.empty(x - w / 2 - M, z - d / 2 - M, x + w / 2 + M, z + d / 2 + M, 0)) continue;
      const c = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }; if (this.cuts(c)) continue;
      S.hold(c.x0 - .5, c.z0 - .5, c.x1 + .5, c.z1 + .5); this.clean(c.x0, c.z0, c.x1, c.z1); let lot = -1, bd = 7; for (const k2 of ['items', 'spawns']) for (const a of this.A[k2]) { const e = hyp(a.x - x, a.z - z); if (e < bd) { bd = e; lot = a.lot; } } return { x: +x.toFixed(2), z: +z.toFixed(2), lot, d: q };
    } return null;
  }
  // Шкаф с рычагом: на стене, а если стены нет, на отдельной бетонной стойке
  cab(id, text, o = {}) {
    const { K, r } = this; let L = this.list('walls', o); for (let n = 0; n < 6 && L.length; n++) { const a = r.by(L, o.w || (() => 1)), [fx, fz] = FX[a.face], w = (o.cab?.w || 1) / 2, d = .1 + (o.cab?.d || .28), e = [a.x + fx * d, a.z + fz * d]; if (this.cuts(fx ? { x0: Math.min(a.x, e[0]), x1: Math.max(a.x, e[0]), z0: a.z - w, z1: a.z + w } : { x0: a.x - w, x1: a.x + w, z0: Math.min(a.z, e[1]), z1: Math.max(a.z, e[1]) })) { a.used = true; L = L.filter(q => q !== a); continue; } a.used = true; for (const q of this.A.walls) if (hyp(q.x - a.x, q.z - a.z) < 1.5) q.used = true; const X = a.x + fx * .1, Z = a.z + fz * .1; K.st.use('main'); cab(K, id, a.face, X, Z, text, { top: 2.9, ...o.cab }); this.clean(Math.min(a.x, e[0]) - .1, Math.min(a.z, e[1]) - .1, Math.max(a.x, e[0]) + .1, Math.max(a.z, e[1]) + .1); this.scan(); return this.spot(id, a, X + fx * .36, 1.18, Z + fz * .36, a.face); }
    const q = this.big(1.2, .5, { min: o.min, max: o.max, not: o.apart }); if (!q) return null; return this.post(id, text, q, o);
  }
  post(id, text, q, o = {}) { const { K } = this; K.st.use('main'); K.box(K.M.concrete, [.55, .56, .55], q.x - .6, 0, q.z - .2, q.x + .6, 2.15, q.z, { occ: false }); cab(K, id, 's', q.x, q.z, text, { top: 2.1, ...o.cab }); this.scan(); return this.spot(id, q, q.x, 1.18, q.z + .36, 's'); }
  spot(id, a, x, y, z, face) { return { id, p: [x, y, z], face, lot: a.lot, d: a.d, x, z }; }
  goal(id, x, z, o = {}) { this.goals.push({ id, x, z, ...o }); }
  // ---------- Замки ----------
  sealed(o = {}) { const L = this.rooms.filter(R => R.door.lock && !R.busy && (!o.ok || o.ok(R))); if (!L.length) return null; const R = this.r.pick(L); R.busy = 1; return R; }
  key(R, name, o = {}) { const a = this.item('k_' + R.door.id, { k: 'key', n: name || 'Взять ключ' }, { min: 10, not: [R.lot], ok: q => !this.locked(q), ...o }); return a; }
  // Враги: не в стене, не у поезда и не на виду у того, кто только что вышел из вагона
  away(a) { return hyp(a.x - DOOR[0], a.z - 8.5) > 12 && hyp(a.x - DOOR2[0], a.z - 8.5) > 12 && a.d > 9; }
  hidden(a) { return !this.sees(DOOR, a) && !this.sees(DOOR2, a); }
  sees(o, a) { return !raycast(this.walls, o[0], 1.6, 8.2, a.x - o[0], -.3, a.z - 8.2, c => c.occ && c.tag !== 'train'); }
  foes(types, o = {}) {
    const ids = [], P = o.pre || 'e'; let mate = null; types.forEach((type, i) => { const by = o.pack && i % 3 ? mate : null, w = a => (this.hidden(a) ? 3 : hyp(a.x - DOOR[0], a.z - 8) > 24 ? .4 : 0) * (by ? 1 / (1 + hyp(a.x - by.x, a.z - by.z)) ** 3 : o.near ? 1 / (1 + hyp(a.x - o.near[0], a.z - o.near[1])) ** 2 : this.r.u(.4, 1) * (ids.some(k => hyp(this.ch.spawns[k].x - a.x, this.ch.spawns[k].z - a.z) < 5) ? .12 : 1)); const L = this.list('spawns', { ...o, ok: a => this.away(a) && w(a) > 0 && (!o.ok || o.ok(a)) }); if (!L.length) return; const a = this.r.by(L, w); a.used = true; for (const q of this.A.spawns) if (hyp(q.x - a.x, q.z - a.z) < 1.1) q.used = true; const id = P + (i + 1); this.ch.spawns[id] = { type, x: +a.x.toFixed(2), z: +a.z.toFixed(2), yaw: a.yaw, lot: a.lot, ...(o.each?.(type, i) || {}) }; if (!this.ch.spawns[id].sleep) this.ch.spawns[id].yaw += Math.PI; mate = this.ch.spawns[id]; ids.push(id); }); return ids;
  }
  // Точки, откуда приходят враги: дальние, по разным сторонам, не у самого поезда
  gates(n = 12) { const { nav, f, r } = this, L = []; for (let k = 0; k < f.length; k++) if (f[k] > 40) L.push(k); const out = []; for (let i = 0; i < 700 && out.length < n; i++) { const k = L[Math.floor(r.f() * L.length)]; if (k == null) break; const x = nav.cx(k), z = nav.cz(k), gap = i < 350 ? 9 : 5; if (hyp(Math.max(-26 - x, 0, x + 2), z - 9) < 13 && i < 500) continue; if (out.some(p => hyp(p[0] - x, p[1] - z) < gap) || this.locked({ x, z }) || this.path(x, z, 0, 1) < 0) continue; let c = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (this.path(x + a * .6, z + b * .6) >= 0) c++; if (c < 4) continue; out.push([+x.toFixed(2), +z.toFixed(2)]); } return out; }
  far(x, z, min) { const F = this.nav.field(x, z), W = this.ch.wavePts; let b = null, bd = -1; for (const p of W) { const k = this.nav.cell(...p); if (k < 0) continue; const d = F[k] * .5; if (d > bd) { bd = d; b = p; } } return bd >= min || b ? b : null; }
  // Откуда выйдет преследователь: далеко от игрока и не ближе к поезду, чем сам игрок
  chase(x, z) { const F = this.nav.field(x, z), D = this.path(x, z, 2) , L = []; for (const p of this.ch.wavePts) { const k = this.nav.cell(...p); if (k < 0 || F[k] < 0) continue; const a = F[k] * .5, b = this.f[k] * .5; L.push([Math.min(a, 34) + Math.min(0, b - Math.max(0, D)) * 1.2 - (a < 16 ? 40 : 0), p]); } return L.sort((a, b) => b[0] - a[0])[0]?.[1] || null; }
  rw() { return dice(this.nd.seed, 'wv'); }
  between(a, b) { const F = this.nav.field(a.x, a.z), k = this.nav.nearest(b.x, b.z); return k < 0 || F[k] < 0 ? 40 : F[k] * .5; }
}
