// Уровень: депо, станция, перрон, двор и поезд. Поезд неподвижен — при отправлении едет мир.
import * as THREE from 'three';
import { trainModel } from './train.js';
import { makeKit, contBox, doorLeaf, shutterLeaf } from './props.js';
export { contBox };
import { decorate, trainDecor } from './decor.js';
import { shell, room, solids, span, west, LOOK, WIN } from './run/wagons.js';
import { MAT as M, Builder, SignAtlas, G, makeMaterial, prepLights, lightAt, makeGlows, makeSky, dynGeo, dropMaterial, rng, segBox } from './gfx.js';
import { Recorder, weave, knit, knitSigns } from './forge.js';
import { Q } from './quality.js';
import { pace } from './pace.js';
const hyp = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z);

// Модели, одинаковые на всех станциях (двери поезда, улучшения), строятся один раз и живут до конца игры
const ETERNAL = {}, eternal = (id, f) => { const g = ETERNAL[id] ||= dynGeo(f); g.userData.keep = true; return g; };
export const TRAIN = { x0: -26, x1: -2, z0: 8.5, z1: 11.5 };
const GREEN = [.42, .52, .46], WALL = [.72, .74, .7], CEIL = [.55, .57, .56], STEEL = [.5, .54, .58], DARK = [.26, .28, .3], WOOD = [.72, .6, .48], CREAM = [.82, .77, .62], TRG = [.28, .44, .36], RED = [.62, .2, .16];
const C_MAIN = [.78, .93, 1], C_WARM = [1, .7, .4], C_PALE = [.80, .88, .90], C_EMG = [1, .36, .2], C_MOON = [.5, .68, .9], C_GREEN = [.45, 1, .7];

// Пробная сборка: считает стены, двери и точки, но не создаёт ни одной модели. Нужна проверке станций «Вечного рейса»
class Dry { constructor() { this.chunks = new Map(); this.cur = { name: 'main' }; this.q = 1; this.min = 0; } use(name) { this.cur = { name }; return this; } group(x, y, z, a, b, c, fn) { fn(this); return this; } fine() { return this; } turn(T, mir, fn) { fn(); } }
for (const k of Object.getOwnPropertyNames(Recorder.prototype)) if (!Object.hasOwn(Dry.prototype, k) && !['q', 'min', 'slim'].includes(k)) Dry.prototype[k] = function () { return this; };
const FLAT = { uv: [0, 0, 1, 1], ar: 3 }, dryAt = () => ({ text: () => ({ ...FLAT }), draw: () => ({ ...FLAT }) });

export async function buildLevel(ch, progress) {
  const dry = !progress; if (dry) progress = async () => {};
  const st = dry ? new Dry() : new Recorder(), tr = dry ? new Dry() : new Recorder(), rl = dry ? new Dry() : new Recorder(), lp = dry ? new Dry() : new Recorder(), at = dry ? dryAt() : new SignAtlas();
  const cols = [], lights = [], tLights = [], glows = [], tGlows = [], rnd = rng(11);
  const col = (x0, y0, z0, x1, y1, z1, o = {}) => { const c = { x0, y0, z0, x1, y1, z1, on: true, occ: o.occ !== false, tag: o.tag || '', mv: o.mv }; cols.push(c); return c; };
  const box = (mat, tint, x0, y0, z0, x1, y1, z1, o = {}) => { st.box(mat, tint, x0, y0, z0, x1, y1, z1, o); if (o.c !== false) col(x0, y0, z0, x1, y1, z1, o); };
  // Стена вдоль оси с проёмами [от, до, низ, верх]; низ окрашен «панелью»
  const wall = (axis, k, a0, a1, h, ops = [], { mat = M.plaster, tint = WALL, wain = GREEN, wh = 1.25, t = .24, y0 = 0 } = {}) => {
    const put = (a, b, lo, hi) => { if (b - a < .01 || hi - lo < .01) return; const f = (m, c, l, u) => axis === 'x' ? st.box(m, c, a, l, k - t / 2, b, u, k + t / 2) : st.box(m, c, k - t / 2, l, a, k + t / 2, u, b);
      if (wain && lo < wh && hi > wh) { f(mat, wain, lo, wh); f(mat, tint, wh, hi); } else f(mat, wain && hi <= wh ? wain : tint, lo, hi);
      axis === 'x' ? col(a, lo, k - t / 2, b, hi, k + t / 2) : col(k - t / 2, lo, a, k + t / 2, hi, b); };
    const pts = [...new Set([a0, a1, ...ops.flatMap(o => [o[0], o[1]])])].sort((p, q) => p - q);
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], here = ops.filter(o => o[0] <= a && o[1] >= b).sort((p, q) => p[2] - q[2]); let y = y0; for (const o of here) { put(a, b, y, o[2]); y = o[3]; } put(a, b, y, h); }
  };
  const floor = (mat, tint, x0, z0, x1, z1, y = 0, B = st) => B.quad([x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], mat, tint);
  const ceil = (mat, tint, x0, z0, x1, z1, y) => { st.quad([x0, y, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], mat, tint); };
  const snds = [], wx = [];
  const light = (x, y, z, g, i, r, c, o = {}) => { lights.push({ x, y: y - .15, z, g, i, r, c, down: o.down }); if (o.glow !== 0) glows.push({ x, y: y - .1, z, c: c.map(v => v * (o.glow || .55)), s: o.s || 1.5, g }); };
  // На станциях сетевой свет холодный: янтарь остаётся поезду, кострам и жилым углам
  const cool = (c, g) => c === C_WARM && g ? C_PALE : c;
  const tube = (x, y, z, g, i, r, c = C_MAIN, along = 'x', len = 1.3) => { c = cool(c, g); const a = along === 'x' ? len / 2 : .09, b = along === 'x' ? .09 : len / 2; const X = along === 'x'; kit.lod(() => st.group(x, y, z, X ? 0 : Math.PI / 2, 0, 0, q => { q.ext(M.paint, [.5, .52, .52], [[-.13, -.05], [-.05, .02], [.05, .02], [.13, -.05], [.12, -.06], [.04, -.02], [-.04, -.02], [-.12, -.06]], -len / 2, len / 2); for (const v of [-.045, .045]) q.cyl(M.white, c, -len / 2 + .05, -.055, v, .02, len - .1, { axis: 'x', seg: 7, em: 2.6, eg: g }); for (const e of [-1, 1]) q.cbox(M.metal, DARK, e * (len / 2 - .025), -.05, 0, .05, .06, .15); })); light(x, y - .1, z, g, i, r, c); };
  const pend = (x, y, z, g, i, r, c = C_MAIN, top = 6.8) => { c = cool(c, g); kit.lod(() => { st.loft(M.paint, [.2, .27, .26], [[y - .02, .33, .33, x, z], [y, .34, .34, x, z], [y + .06, .28, .28, x, z], [y + .13, .14, .14, x, z], [y + .2, .08, .08, x, z], [y + .3, .07, .07, x, z], [y + .32, .03, .03, x, z]], { seg: 14, caps: [0, 1] }); st.cyl(M.metal, DARK, x, y + .3, z, .014, Math.max(.05, top - y - .3), { seg: 5 }); st.ball(M.white, c, x, y + .01, z, .13, .1, .13, { seg: 10, rows: 6, em: 3, eg: g }); st.cyl(M.white, c, x, y + .03, z, .27, .004, { seg: 14, em: 1.1, eg: g }); }); light(x, y - .1, z, g, i, r, c, { s: 2.2 }); };
  const emg = (x, y, z, c = C_EMG, i = 1.4, r = 7) => { kit.lod(() => { st.cyl(M.metal, DARK, x, y + .08, z, .13, .05, { seg: 10 }); st.ball(M.white, c, x, y + .01, z, .075, .095, .075, { seg: 9, rows: 6, em: 2.4, eg: 2 }); for (const a of [.785, 2.356]) { const u = Math.cos(a) * .1, v = Math.sin(a) * .1; st.tube(M.steel, DARK, [[x - u, y + .08, z - v], [x - u, y - .04, z - v], [x - u * .5, y - .1, z - v * .5], [x + u * .5, y - .1, z + v * .5], [x + u, y - .04, z + v], [x + u, y + .08, z + v]], .007, { seg: 4 }); } }); light(x, y - .12, z, 2, i, r, c, { s: 1.1, glow: .8 }); };
  const sign0 = (s, axis, k, a, y, h, dir, B = st) => { const w = h * s.ar, o = { uv: s.uv, seg: 1.2 }, cur = B.cur.name; B.use('signs');
    if (axis === 'x') dir > 0 ? B.quad([a - w / 2, y - h / 2, k], [w, 0, 0], [0, h, 0], 0, [1, 1, 1], o) : B.quad([a + w / 2, y - h / 2, k], [-w, 0, 0], [0, h, 0], 0, [1, 1, 1], o);
    else dir > 0 ? B.quad([k, y - h / 2, a + w / 2], [0, 0, -w], [0, h, 0], 0, [1, 1, 1], o) : B.quad([k, y - h / 2, a - w / 2], [0, 0, w], [0, h, 0], 0, [1, 1, 1], o);
    B.use(cur); };
  const kit = makeKit({ st, col, sign: sign0, rng, WOOD, STEEL, hq: Q.hq, hmin: Q.hmin }), { sign, rail, fence, panes } = kit;

  // ================= СТАНЦИЯ ГЛАВЫ =================
  const S = (t, o) => { const s = at.text(t, o); s.plate = 1; return s; }, zones = [], occl = [], doorDefs = [], shutDefs = [], extra = {};
  const zone = (x0, z0, x1, z1, o = {}) => zones.push({ x0, z0, x1, z1, y: 99, ...o });
  const woods = (x0, x1, z0, z1, n, B = st) => { for (let i = 0; i < n; i++) { const x = x0 + (i + rnd()) * (x1 - x0) / n, z = z0 + rnd() * (z1 - z0), h = 5 + rnd() * 5; B.cyl(M.wood, [.24, .21, .2], x, 0, z, .13, h * .35, { seg: 5, caps: false }); for (let q = 0; q < 3; q++) B.cyl(M.dirt, [.14, .22, .19], x, h * (.18 + q * .26), z, h * (.2 - q * .05), h * .38, { seg: 6, r2: 0, caps: !q }); } };
  // Путь: край платформы, приямок, ограждение
  const track = (x0, x1, { edge = M.concrete, bars = true } = {}) => { floor(M.gravel, [.5, .48, .46], x0, 8.4, x1, 12.45, -1.1); st.quad([x0, -1.1, 8.4], [x1 - x0, 0, 0], [0, 1.1, 0], edge, [.5, .5, .5]); st.quad([x1, -1.1, 12.45], [x0 - x1, 0, 0], [0, 1.4, 0], M.concrete, [.4, .42, .42]); st.box(M.hazard, [1, 1, 1], x0, .001, 8.05, x1, .012, 8.4, { skip: 'BNSEW' }); for (const x of [-28.5, 4.5, 24]) if (x > x0 && x < x1) kit.ladder(x, -1.1, 8.4, 1.02, 0, 0); if (bars) { if (x0 < -26.1) rail(x0, -26.05, 8.2); if (x1 > -1.9) rail(-1.95, x1, 8.2); } };
  const door = (...a) => doorDefs.push(a), shutter = (id, o) => shutDefs.push({ id, ...o });
  const dynDefs = [], dyn = (id, fn, x = 0, y = 0, z = 0, o = {}) => dynDefs.push({ id, fn, x, y, z, ...o }); // подвижные предметы: строятся отдельным мешем
  const K = { dyn, st, at, col, wall, floor, ceil, light, lights, tube, pend, emg, S, ...kit, rnd, zone, occl, woods, track, door, shutter, extra, M, GREEN, WALL, CEIL, STEEL, DARK, WOOD, CREAM, TRG, RED, C_MAIN, C_WARM, C_EMG, C_MOON, C_GREEN };
  K.snd = (kind, x, z, r = 12) => snds.push({ kind, x, z, r }); K.wx = wx; K.raw = { cols, glows, zones, snds }; await progress(.02, 'Строим станцию'); await ch.build(K); st.use('deco'); decorate(ch.n, K); await progress(.2, 'Готовим поезд');
  const NT = !!ch.noTrain, nCols = cols.length, nLights = lights.length;
  // Неисправные лампы: сетевые светильники, которые изредка гаснут. Вместе с источником в группу 3 уходят ореол и — при сборке клеток — плафон
  for (const [bx, bz] of ch.faulty || []) { const l = lights.filter(l => l.g === 1).sort((a, b) => Math.hypot(a.x - bx, a.z - bz) - Math.hypot(b.x - bx, b.z - bz))[0]; if (!l) continue; l.g = 3; wx.push(l); for (const q of glows) if (Math.hypot(q.x - l.x, q.z - l.z) < .3 && q.g === 1) q.g = 3; }

  // ================= ПОЕЗД =================
  const { x0: X0, x1: X1, z0: Z0, z1: Z1 } = TRAIN, tcol = (x0, y0, z0, x1, y1, z1, o = {}) => col(x0, y0, z0, x1, y1, z1, { ...o, tag: 'train' });
  const tb = (m, c, x0, y0, z0, x1, y1, z1, o = {}) => { tr.box(m, c, x0, y0, z0, x1, y1, z1, o); if (o.c !== false) tcol(x0, y0, z0, x1, y1, z1, o); };
  tr.use('train');
  const INT = [.86, .72, .5], INW = [.6, .42, .28];
  // Продольная стенка: снаружи зелёная, внутри тёплая обшивка
  const side = (z, dir, x0, x1, ops, T = TRG) => { const pts = [...new Set([x0, x1, ...ops.flatMap(o => [o[0], o[1]])])].sort((a, b) => a - b); const p = (a, b, lo, hi) => { if (hi - lo < .01) return; const zo = dir > 0 ? [z, z + .07] : [z - .07, z], zi = dir > 0 ? [z + .07, z + .14] : [z - .14, z - .07]; const cut = (l, h, f) => { const ys = [lo, 1, 1.1, hi].filter(y => y >= lo && y <= hi).sort((a, b) => a - b); for (let i = 0; i < ys.length - 1; i++) if (ys[i + 1] > ys[i]) f(ys[i], ys[i + 1]); };
      cut(lo, hi, (l, h) => tr.box(M.metal, l === 1 && h === 1.1 ? RED : T, a, l, zo[0], b, h, zo[1])); cut(lo, hi, (l, h) => tr.box(M.wood, h <= 1 ? INW : INT, a, l, zi[0], b, h, zi[1])); tcol(a, lo, Math.min(zo[0], zi[0]), b, hi, Math.max(zo[1], zi[1])); };
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; let y = 0; for (const o of ops.filter(o => o[0] <= a && o[1] >= b)) { p(a, b, y, o[2]); y = o[3]; } p(a, b, y, 2.7); } };
  const cross = (x, z0, z1, ops = [], c = INT) => { const pts = [...new Set([z0, z1, ...ops.flatMap(o => [o[0], o[1]])])].sort((a, b) => a - b); for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; let y = 0; const put = (lo, hi) => { if (hi - lo > .01) tb(M.wood, c, x - .06, lo, a, x + .06, hi, b); }; for (const o of ops.filter(o => o[0] <= a && o[1] >= b)) { put(y, o[2]); y = o[3]; } put(y, 2.7); } };
  const cw = [[-25, -23.6], [-18.6, -17], [-16, -14.4]].map(w => [...w, 1.1, 2.05]), cwS = [[-25, -23.6], [-22, -20.6], [-18.6, -17], [-16, -14.4]].map(w => [...w, 1.1, 2.05]);
  side(Z0, 1, -26, -13.2, [...cw, [-21.6, -20.2, 0, 2.15]]); side(Z1, -1, -26, -13.2, cwS);
  side(Z0, 1, -12.4, -2, [[-11, -9.8, 1.2, 2], [-5.4, -4.1, 0, 2.15], [-3.7, -2.3, 1.1, 2.05]]); side(Z1, -1, -12.4, -2, [[-5.4, -4.1, 1.1, 2.05], [-3.7, -2.3, 1.1, 2.05]]);
  const pass = [[9.4, 10.6, 0, 2.1]]; tr.use('train');
  const wag = NT ? [] : ch.wag || [], NW = wag.length, LX = west(NW), end = (T, a, b, open) => { if (!open) return tb(M.metal, T, a, 0, Z0, b, 2.7, Z1); tb(M.metal, T, a, 0, Z0, b, 2.7, 9.4); tb(M.metal, T, a, 0, 10.6, b, 2.7, Z1); tb(M.metal, T, a, 2.1, 9.4, b, 2.7, 10.6); };
  end(TRG, -26.1, -26, NW); tb(M.metal, TRG, -13.2, 0, Z0, -13.1, 2.7, 9.4); tb(M.metal, TRG, -13.2, 0, 10.6, -13.1, 2.7, Z1); tb(M.metal, TRG, -13.2, 2.1, 9.4, -13.1, 2.7, 10.6); tb(M.metal, TRG, -12.5, 0, Z0, -12.4, 2.7, 9.4); tb(M.metal, TRG, -12.5, 0, 10.6, -12.4, 2.7, Z1); tb(M.metal, TRG, -12.5, 2.1, 9.4, -12.4, 2.7, 10.6);
  tb(M.cloth, [.2, .2, .22], -13.1, 0, 9.3, -12.5, 2.2, 9.42); tb(M.cloth, [.2, .2, .22], -13.1, 0, 10.58, -12.5, 2.2, 10.7); tr.box(M.cloth, [.2, .2, .22], -13.1, 2.1, 9.3, -12.5, 2.2, 10.7);
  floor(M.plate, [.5, .46, .42], -13.1, 9.4, -12.5, 10.6, .004, tr); floor(M.wood, [.62, .48, .36], -26, Z0, -13.1, Z1, .004, tr); floor(M.plate, [.48, .48, .48], -12.5, Z0, -2, Z1, .004, tr);
  for (const [a, b] of [[-26.15, -13.05], [-12.55, -1.9]]) col(a, 2.7, Z0, b, 3, Z1, { tag: 'train' });
  tcol(-2, 0, Z0, -.85, 1, Z1); tb(M.metal, TRG, -2, 0, Z0, -1.9, 1.05, Z1); tb(M.metal, TRG, -2, 2.1, Z0, -1.9, 2.7, Z1); tcol(-2, 1.05, Z0, -1.9, 2.1, Z1, { occ: false }); tcol(-13.1, 0, 8.45, -12.5, 1, 9.3, { occ: false });
  // Прицепные вагоны: стены, пол, крыша, переход и столкновения
  wag.forEach((t, i) => { const [a, b] = span(i), T = LOOK[t].t, ops = WIN[t].map(([p, q]) => [a + p, a + q, 1.1, 2.05]); side(Z0, 1, a + .1, b - .1, ops, T); side(Z1, -1, a + .1, b - .1, ops, T); end(T, b - .1, b, 1); end(T, a, a + .1, i < NW - 1); floor(M.wood, [.56, .44, .34], a, Z0, b, Z1, .004, tr); col(a - .15, 2.7, Z0, b + .15, 3, Z1, { tag: 'train' }); solids(tcol, a, t);
    floor(M.plate, [.5, .46, .42], b, 9.4, b + .6, 10.6, .004, tr); for (const [z0, z1] of [[9.3, 9.42], [10.58, 10.7]]) tb(M.cloth, [.2, .2, .22], b, 0, z0, b + .6, 2.2, z1); tr.box(M.cloth, [.2, .2, .22], b, 2.1, 9.3, b + .6, 2.2, 10.7); for (const z of [Z0 - .03, Z1 + .03]) sign(S(LOOK[t].s, { bg: '#2b2f31', size: 40, border: false }), 'x', z, a + 4.5, 2.38, .28, z < 10 ? -1 : 1, tr); tr.use('train'); });
  // Кабина
  cross(-6, 8.64, 11.36, [[8.75, 10, 0, 2.1]]);
  tcol(-2.75, 0, 8.7, -2.02, .92, 11.3); tcol(-3.85, 0, 10.05, -3.35, .9, 10.55, { occ: false });
  sign(at.draw(150, 200, (g, w, h) => { g.fillStyle = '#d8cda8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8c2f22'; g.lineWidth = 4; g.beginPath(); g.moveTo(20, 180); g.lineTo(60, 140); g.lineTo(50, 90); g.lineTo(100, 60); g.lineTo(125, 20); g.stroke(); g.fillStyle = '#222'; [[20, 180], [60, 140], [50, 90], [100, 60], [125, 20]].forEach(p => { g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.fill(); }); g.font = '700 16px Arial'; g.fillText('МАЯК', 62, 24); g.fillText('УЗЛОВАЯ', 34, 188); }), 'z', -5.93, 10.7, 1.6, .75, 1, tr);
  // Машинное отделение: дизель справа, проход слева
  tcol(-11.1, 0, 10.3, -6.6, 1.25, 11.3);
  // Горловина бака снаружи
  sign(S('ДИЗЕЛЬ', { bg: '#c79a24', fg: '#1b1a16', size: 34, h: 52 }), 'x', 8.47, -8, 1.32, .2, -1, tr); sign(S('ЧМЭ-041', { bg: '#2b4a3c', size: 48, border: false }), 'x', 8.47, -7.9, 2.35, .34, -1, tr); sign(S('СЛУЖЕБНЫЙ', { bg: '#2b4a3c', size: 44, border: false }), 'x', 8.47, -19.6, 2.38, .3, -1, tr);
  // Служебный вагон: койки, стол, верстак, печка, ящик
  tcol(-25.85, 0, 10.5, -23.9, .5, 11.36, { occ: false }); tcol(-18.4, 0, 10.6, -17, .76, 11.36, { occ: false }); for (const x of [-19, -16.4]) tcol(x - .25, 0, 10.7, x + .25, .5, 11.36, { occ: false });
  tcol(-15.6, 0, 10.7, -13.4, .85, 11.34); tcol(-23.4, .1, 10.8, -22.7, .9, 11.3); tcol(-25.8, 0, 8.68, -24.9, .6, 9.3, { occ: false });
  if (dry) { const doors = {}, sh = {}; for (const [id, axis, k, a, b, h] of doorDefs) doors[id] = { id, axis, k, a, b, col: axis === 'x' ? col(a, 0, k - .06, b, h, k + .06, { tag: 'door' }) : col(k - .06, 0, a, k + .06, h, b, { tag: 'door' }) }; for (const o of shutDefs) sh[o.id] = { ...o, col: o.lift ? col(o.x0, 0, o.z0, o.x1, 2.6, o.z1) : o.axis === 'z' ? col(o.k - .1, o.y0 || 0, o.a, o.k + .1, o.h || 3, o.b, { tag: 'door' }) : col(o.a, o.y0 || 0, o.k - .1, o.b, o.h || 3, o.k + .1, { tag: 'door' }) }; return { cols, doors, sh, zones, lights, extra, dyn: dynDefs }; }
  if (!NT) { const model = (name, q, min, slim = 0) => { tr.name = name; tr.q = q; tr.min = min; tr.slim = slim; trainModel(tr, { X0, X1, Z0, Z1, cw, cwS, glow: g => { if (name === 'hi') tGlows.push(g); }, ch: ch.n, open: NW }); wag.forEach((t, i) => { shell(tr, span(i)[0], t); room(tr, span(i)[0], t); }); }; model('hi', Q.hq, Q.hmin); model('lo', .45, .2); model('far', .36, .4, .085); tr.q = 1; tr.min = tr.slim = 0; await progress(.23); }
  tr.use('train');
  const tl = (x, z, i, r, g = 0, y = 2.62) => { tr.loft(M.steel, DARK, [[y - .015, .15, .15, x, z], [y - .005, .16, .16, x, z], [y + .04, .13, .13, x, z], [y + .09, .06, .06, x, z]], { seg: 12 }); tr.ball(M.white, [1, .8, .5], x, y - .02, z, .11, .06, .11, { seg: 10, rows: 5, em: 2.6, eg: g }); for (const q of [-.05, .05]) { tr.cbox(M.steel, DARK, x + q, y - .083, z, .008, .008, .2); tr.cbox(M.steel, DARK, x, y - .083, z + q, .2, .008, .008); } tLights.push({ x, y: y - .15, z, g, i, r, c: C_WARM }); tGlows.push({ x, y: y - .1, z, c: [.5, .32, .15], s: .8, g }); };
  tl(-3.8, 10, 1.7, 7); tl(-9.2, 9.2, 1.5, 7); tl(-15.6, 10, 1.7, 7.5); tl(-20.6, 10, 1.7, 7.5, ch.n > 4 && ch.n < 10 ? 3 : 0); tl(-24.6, 10, 1.2, 6); wag.forEach((t, i) => { const a = span(i)[0]; tl(a + 2.4, 10, 1.6, 7); tl(a + 6.6, 10, 1.6, 7); }); tLights.push({ x: -23.05, y: .5, z: 10.5, g: 0, i: .8, r: 4, c: [1, .4, .12] });
  trainDecor(tr, { M, sign, at, S, ch: ch.n, open: NW });
  for (const l of tLights) lights.push({ ...l, g: 0 }); // тёплый свет падает и на перрон депо

  // ================= ПЕЙЗАЖ (повтор каждые 12 м: в памяти один отрезок, остальные рисует видеокарта) =================
  const P = 12, N = NW ? 16 : 12, BX = NW ? -108 : -60, LT = ch.loop || 'forest', tun = LT === 'tunnel';
  for (let i = 0; i < (NT ? 0 : 1); i++) { const bx = i * P, r2 = rng(5);
    lp.use('near'); for (let k = 0; k < 16; k++) lp.box(M.wood, [.3, .26, .24], bx + k * .75, -1.08, 8.9, bx + k * .75 + .24, -1.0, 11.1, { skip: 'BNS' });
    lp.use('tree'); lp.quad([bx, -1.1, 14.2], [P, 0, 0], [0, 0, -8.4], M.gravel, [.44, .43, .42]);
    if (tun) { lp.quad([bx + P, -1.1, 13], [-P, 0, 0], [0, 6, 0], M.concrete, [.6, .6, .6]); lp.quad([bx, -1.1, 7], [P, 0, 0], [0, 6, 0], M.concrete, [.6, .6, .6]); lp.quad([bx, 4.9, 7], [P, 0, 0], [0, 0, 6], M.concrete, [.5, .5, .5]); for (const z of [7, 12.7]) lp.box(M.concrete, [.45, .45, .45], bx, -1.1, z, bx + .6, 4.9, z + .3); lp.box(M.rust, [.5, .42, .36], bx, 2.6, 12.75, bx + P, 2.8, 12.95); lp.cbox(M.white, [1, .7, .4], bx + 6, 3.4, 12.9, .5, .15, .1, { em: 2.2, eg: 0 }); continue; }
    lp.quad([bx, -.35, 40], [P, 0, 0], [0, 0, -26], LT === 'snow' ? M.plaster : M.dirt, LT === 'snow' ? [.62, .68, .74] : [.3, .34, .31]); lp.quad([bx, -.35, 5.8], [P, 0, 0], [0, 0, -30], LT === 'snow' ? M.plaster : M.dirt, LT === 'snow' ? [.62, .68, .74] : [.3, .34, .31]);
    const tree = (x, z, h) => { lp.cyl(M.wood, [.24, .21, .2], x, -.5, z, .13, h * .35, { seg: 5, caps: false, r2: .09 }); for (let q = 0; q < 3; q++) lp.cyl(M.dirt, LT === 'snow' ? [.42, .5, .52] : [.14, .22, .19], x, h * (.14 + q * .26), z, h * (.2 - q * .05), h * .38, { seg: 6, r2: 0, caps: false }); };
    if (LT === 'city') { const t = [[.5, .3, .24], [.3, .4, .46], [.46, .42, .3]]; for (let k = 0; k < 3; k++) { const z = 17 + k * 5, h = 3 + r2() * 7; lp.box(M.brick, t[k], bx + 1 + k, -.35, z, bx + 8 + k, h, z + 4, { seg: 3 }); const z2 = -1 - k * 6, h2 = 3 + r2() * 6; lp.box(M.metal, t[2 - k], bx + 2 - k, -.35, z2 - 4, bx + 9, h2, z2, { seg: 3 }); } lp.cyl(M.rust, [.5, .44, .4], bx + 10.5, -.35, 27, .5, 14, { seg: 8 }); }
    else for (let k = 0; k < (LT === 'snow' ? 4 : 7); k++) { tree(bx + r2() * P, 17 + r2() * 13, 5 + r2() * 5); tree(bx + r2() * P, 2.5 - r2() * 13, 5 + r2() * 5); }
    lp.cbox(M.wood, [.26, .23, .21], bx + 6, 3, 14.6, .2, 7, .2); lp.cbox(M.wood, [.26, .23, .21], bx + 6, 5.8, 14.6, .14, .14, 1.8); for (const z of [14, 15.2]) lp.box(M.white, [.1, .1, .1], bx, 5.95, z - .015, bx + P, 5.98, z + .015); }
  // рельсы под поездом не имеют шва — кладём в поезд
  for (const z of [9.24, 10.76]) rl.box(M.metal, [.55, .5, .46], BX, -1.0, z - .04, 90, -.94, z + .04, { seg: 12, skip: 'BNS' });

  if (NT) { cols.length = nCols; lights.length = nLights; tLights.length = tGlows.length = 0; tr.L = []; rl.L = []; lp.L = []; } // локация без поезда
  await progress(.25, 'Собираем модели');
  // ---------- Запекание ----------
  const occS = cols.filter(c => c.occ), occT = cols.filter(c => c.occ && c.tag === 'train').map(c => ({ ...c }));
  prepLights(lights, [...occS, ...occl]); prepLights(tLights, occT);
  const OUT = ch.out || { amb: [.075, .100, .125], fog: [.040, .058, .074, .042], kind: 'out' };
  const zoneAt = (x, z, y = 1) => { for (const q of zones) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && y < q.y) return q; return OUT; };
  // То же для расчёта целой клетки: перебираются только зоны, которые её задевают
  const ambCell = B => { const L = zones.filter(q => B.x1 + .1 > q.x0 && B.x0 - .1 < q.x1 && B.z1 + .1 > q.z0 && B.z0 - .1 < q.z1); return (x, y, z, ny, o) => { let c = OUT.amb; for (const q of L) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && y < q.y) { c = q.amb || OUT.amb; break; } const k = (.75 + .35 * ny) * (.7 + .3 * Math.min(1, Math.max(0, y) / 1.6)); o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; }; };
  const uSt = { value: new THREE.Vector4(1, 0, 1, 0) }, uTr = { value: new THREE.Vector4(1, 0, 1, 1) }, uLp = { value: new THREE.Vector4(1, 0, 0, 0) };
  const station = new THREE.Group(), train = new THREE.Group(), loop = new THREE.Group(), trees = new THREE.Group();
  G.uSign.value = at.texture(Q.sign);
  const mS = makeMaterial({ baked: true, group: uSt }), mSs = makeMaterial({ baked: true, sign: true, group: uSt }), mT = makeMaterial({ baked: true, group: uTr }), mTs = makeMaterial({ baked: true, sign: true, group: uTr }), mL = makeMaterial({ baked: true, group: uLp, row: true });
  // ---------- Клетки ----------
  // Стены, полы и мелочь одной клетки карты — один меш. Из пяти наборов треугольников каждый кадр рисуется два соседних
  const cells = [], groups = [station, train, loop, trees], net = (n, e, w, a, b, add) => { for (const g of e[w] || []) if (g > a && g < b) add(g); if (n) for (let k = Math.ceil(a / n); k * n < b; k++) if (k * n > a) add(k * n); }, G10 = (w, a, b, add) => net(10, {}, w, a, b, add); let tris = 0;
  const lay = async (set, lights, amb, mat, parent, o = {}) => { let i = 0; for (const q of set.cells) { const c = await knit(q, lights, amb); if (!c) continue; const m = new THREE.Mesh(c.g, mat); m.name = q.k; m.matrixAutoUpdate = false; m.frustumCulled = false; parent.add(m); tris += c.g.index.count / 3; const k = String(q.k); cells.push({ k, mesh: m, S: c.S, b: c.b, at: 0, tr: parent === train, inn: k[0] === 'i', ext: k[0] === 'e', und: k[0] === 'u', flat: !!o.flat }); if (o.p) await progress(o.p[0] + (o.p[1] - o.p[0]) * ++i / set.cells.length); } };
  const inTrain = NT ? () => false : (x, y, z) => x > LX && x < -1.95 && z > 8.56 && z < 11.44 && y < 2.75 && y > 0;
  { const set = await weave(st, { seg: Q.seg, rough: Q.rough, shy: Q.simple, lamps: wx, cell: (x, y, z) => Math.floor(x / 10) + ',' + Math.floor(z / 10), cuts: G10 }); await progress(.4, 'Считаем свет'); await lay(set, lights, ambCell, mS, station, { p: [.4, .72] }); const g = await knitSigns(set.signs, lights, ambCell, at.fit); if (g) { const m = new THREE.Mesh(g, mSs); m.name = 'signs'; station.add(m); } }
  if (!NT) {
    // Состав режем по вагонам: то, что за спиной, не рисуется. Снаружи его освещают и огни депо.
    // t — стены, i — обстановка вместе с потолком, порогами и торцевой дверью, e — снаружи, u — ходовая часть и дальний борт: с платформы и из вагона видны только в щели и через окна, поэтому на слабых профилях там всегда самая простая модель
    const cars = []; for (let x = -26.2; x > LX - 1; x -= 9.6) cars.push(x); const far = x => x > -26.2 ? -1 : Math.floor((-26.2 - x) / 9.6);
    const cell = (x, y, z, base) => base ? 't' + (x > -13.4 ? 0 : x > -26.2 ? 1 : 2 + far(x)) : (x > LX + .01 && x < -2 && z > 8.53 && z < 11.45 && y > -.01 && y < 2.74 ? 'i' : x < -2.1 && (y < -.08 || z > 11.45 && y < 2.72) ? 'u' : 'e') + (x > -2.1 ? 0 : x > -6 ? 1 : x > -12.6 ? 2 : x > -19.5 ? 3 : x > -26.2 || !NW ? 4 : 5 + far(x));
    const outer = lights.filter(l => !tLights.some(t => t.x === l.x && t.z === l.z)).map(l => ({ ...l, g: l.g === 0 ? 1 : l.g, i: l.g === 0 ? 0 : l.i })), tL = [...tLights, ...outer.filter(l => l.i)], amb = () => (x, y, z, ny, o) => { if (inTrain(x, y, z)) { o[0] = .10 + .02 * ny; o[1] = .078; o[2] = .055; } else { o[0] = .045; o[1] = .06; o[2] = .072; } };
    const set = await weave(tr, { seg: Math.max(.6, Q.seg * .7), rough: Q.rough + .4, cell, cuts: (w, a, b, add) => net(0, { 0: [-2.1, -6, -12.6, -13.4, -19.5, ...cars] }, w, a, b, add) }); await progress(.76); await lay(set, tL, amb, mT, train, { p: [.76, .88] }); const g = await knitSigns(set.signs, tL, amb, at.fit); if (g) { const m = new THREE.Mesh(g, mTs); m.name = 'signs'; train.add(m); }
    await lay(await weave(rl, { seg: 12, rough: 0, cell: x => 'r' + Math.floor(x / 20), cuts: (w, a, b, add) => net(20, {}, w, a, b, add) }), tL, amb, mT, train, { flat: true });
  }
  // Повтор пейзажа: меш хранит один отрезок, какие из N копий попадут в кадр — решает view()
  const rows = []; for (const q of (await weave(lp, { seg: 6, rough: 0, by: true, cuts: () => {} })).cells) { const c = await knit(q, [], () => (x, y, z, ny, o) => { const u = (.8 + .4 * ny) * (tun ? .55 : LT === 'snow' ? 1.15 : 1); o[0] = .085 * u; o[1] = .115 * u; o[2] = .14 * u; }); if (!c) continue; const g = new THREE.InstancedBufferGeometry(); g.setIndex(c.g.index); g.boundingSphere = c.g.boundingSphere; for (const k in c.g.attributes) g.setAttribute(k, c.g.attributes[k]); g.setAttribute('row', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N }, (_, i) => i * P), 1)); g.attributes.row.setUsage(THREE.DynamicDrawUsage); g.instanceCount = N; tris += g.index.count / 3 * N; const m = new THREE.Mesh(g, mL); m.name = q.k; m.matrixAutoUpdate = false; m.frustumCulled = false; (q.k === 'near' ? loop : trees).add(m); rows.push({ m, g, b: c.b }); }
  loop.position.x = BX; trees.position.x = 36;
  station.add(makeGlows(glows, uSt)); if (!NT) train.add(makeGlows(tGlows, uTr)); else train.visible = false;
  // Стёкла поезда — один прозрачный меш
  if (Q.glass) { const gl = new Builder(3); const pane = (x0, x1, z) => gl.quad([x0, 1.1, z], [x1 - x0, 0, 0], [0, .95, 0], 0, [.55, .7, .75]); for (const w of cw) pane(w[0], w[1], Z0 + .07); for (const w of cwS) pane(w[0], w[1], Z1 - .07); wag.forEach((t, i) => { for (const [p, q] of WIN[t]) for (const z of [Z0 + .07, Z1 - .07]) pane(span(i)[0] + p, span(i)[0] + q, z); }); pane(-3.7, -2.3, Z0 + .07); pane(-3.7, -2.3, Z1 - .07); pane(-5.4, -4.1, Z1 - .07); gl.quad([-1.96, 1.05, 11.4], [0, 0, -2.8], [0, 1.05, 0], 0, [.55, .7, .75]);
  const gm = makeMaterial({ alpha: .13, dynamic: { probe: { value: new THREE.Vector3(.35, .3, .22) } } }); gm.side = THREE.DoubleSide; const glass = new THREE.Mesh(gl.geometry(), gm); glass.renderOrder = 4; train.add(glass); }
  // Грязные стёкла станции — тоже один меш
  if (panes.length && Q.panes) { const wg = new Builder(3), D = [.62, .66, .62]; for (const [ax, k, a, b, y0, y1] of panes) ax === 'x' ? wg.quad([a, y0, k], [b - a, 0, 0], [0, y1 - y0, 0], M.dirt, D) : wg.quad([k, y0, a], [0, 0, b - a], [0, y1 - y0, 0], M.dirt, D); const wm = makeMaterial({ alpha: .34, dynamic: { probe: { value: new THREE.Vector3(.15, .185, .21) } } }); wm.side = THREE.DoubleSide; const w = new THREE.Mesh(wg.geometry(), wm); w.renderOrder = 3; station.add(w); }
  // Видимые улучшения поезда
  const upMat = makeMaterial({ dynamic: { probe: { value: new THREE.Vector3(.5, .38, .25) } } }), ups = {}, upm = (id, f) => { const m = new THREE.Mesh(eternal(id, f), upMat); m.visible = false; train.add(m); ups[id] = m; };
  upm('armor', B => { for (const [w, z] of [...cw.map(w => [w, Z0 - .03]), ...cwS.map(w => [w, Z1 + .03])]) { const c = (w[0] + w[1]) / 2, W = w[1] - w[0] + .26; for (const [y, h] of [[1.19, .24], [2, .17]]) { B.bbox(M.steel, [.5, .48, .46], c, y, z, W, h, .05, .014); for (const q of [-.45, -.15, .15, .45]) B.ball(M.steel, [.6, .58, .55], c + q * W, y, z + (z < 10 ? -.026 : .026), .018, .018, .01, { seg: 6, rows: 3 }); } } for (let i = 0; i < 5; i++) B.cbox(M.rust, [.6, .56, .52], -25 + i * 2.6, .55, Z1 + .04, 1.8, .8, .05); B.cbox(M.metal, [.55, .5, .46], -13.7, 1.2, 8.7, .9, 1.8, .04); });
  upm('store', B => { for (const y of [.7, 1.25]) B.cbox(M.wood, [.7, .56, .42], -19.4, y, 8.8, 1, .05, .3); for (let i = 0; i < 6; i++) B.cbox(M.rust, [[.5, .4, .3], [.36, .42, .46], [.55, .3, .2]][i % 3], -19.75 + (i % 3) * .34, i < 3 ? .83 : 1.38, 8.8, .26, .2, .22); });
  upm('lamps', B => { for (let i = 0; i < 9; i++) { B.cbox(M.metal, DARK, -25 + i * 1.3, 2.56, 11.2, 1.3, .015, .015); B.ball(M.white, [1, .8, .45], -25 + i * 1.3, 2.5, 11.2, .035, .045, .035, { seg: 6, rows: 4, em: 3 }); } });
  upm('tools', B => { B.bbox(M.paint, [.3, .4, .5], -13.85, 1, 11, .5, .3, .3, .02); B.cyl(M.metal, [.75, .72, .6], -14.55, .88, 10.95, .1, .16, { seg: 9 }); for (let i = 0; i < 4; i++) B.bbox(M.steel, [.85, .75, .45], -14.05 + i * .2, 1.42, 11.28, .05, .24 - i * .03, .02, .004); });
  upm('pump', B => { B.loft(M.steel, [.9, .7, .3], [[1.42, .2, .2, -9.35, 10.75], [1.45, .24, .24, -9.35, 10.75], [1.85, .24, .24, -9.35, 10.75], [1.93, .14, .14, -9.35, 10.75], [1.96, .05, .05, -9.35, 10.75]], { seg: 14 }); B.tube(M.steel, [.9, .7, .3], [[-9.12, 1.75, 10.75], [-8.5, 1.75, 10.7], [-7.4, 1.72, 10.6], [-7.3, 1.45, 10.6]], .05, { seg: 8 }); });

  // Личные вещи пассажиров: появляются по ходу их историй
  upm('sLida', B => { B.cyl(M.metal, [.62, .6, .55], -17.35, .765, 11.05, .1, .02, { seg: 12 }); B.cyl(M.cloth, [.3, .18, .14], -17.35, .77, 11.05, .08, .024, { seg: 12 }); });
  upm('sMisha', B => { B.at(-16.95, 1.16, 11.27, 0, 0, .1); B.cbox(M.metal, [.95, .82, .45], 0, 0, 0, .09, .11, .012); B.cbox(M.white, [.3, .5, .7], 0, .01, -.008, .05, .05, .004); B.end(); });
  upm('sPlate', B => { B.cbox(M.metal, [.95, .78, .4], -6.08, 2.32, 9.38, .02, .22, .62); for (let i = 0; i < 4; i++) B.cbox(M.metal, [.42, .34, .18], -6.095, 2.39 - i * .045, 9.38, .004, .014, .46); });
  upm('sBag', B => { B.box(M.cloth, [.6, .3, .24], -24.15, .55, 10.6, -23.92, .8, 10.95); B.cbox(M.white, [.95, .92, .86], -23.915, .69, 10.78, .012, .035, .12); B.cbox(M.white, [.95, .92, .86], -23.915, .69, 10.78, .012, .12, .035); });

  // ---------- Двери ----------
  const doors = {}; const dProbe = () => ({ value: new THREE.Vector3(.1, .1, .1) });
  const mkDoor = (id, axis, k, a, b, h, tint, open = 1, style = 'wood', parent = station) => { // петля в точке a
    const w = b - a, pr = dProbe(), geo = dynGeo(B => doorLeaf(B, w, h, tint, style === 'steel'), Q.hq);
    const m = new THREE.Mesh(geo, makeMaterial({ dynamic: { probe: pr } })), base = axis === 'x' ? 0 : -Math.PI / 2; m.position.set(axis === 'x' ? a : k, 0, axis === 'x' ? k : a); m.rotation.y = base; parent.add(m);
    const c = axis === 'x' ? col(a, 0, k - .06, b, h, k + .06, { tag: 'door' }) : col(k - .06, 0, a, k + .06, h, b, { tag: 'door' });
    const far = dynGeo(B => { B.cbox(style === 'steel' ? M.paint : M.wood, tint, w / 2, h / 2, 0, w - .03, h - .02, .055); B.cbox(M.steel, DARK, w - .09, h * .47, 0, .06, .2, .12); });
    return doors[id] = { id, near: geo, far, mesh: m, base, sw: open * 1.75, t: 0, open: false, col: c, probe: pr, pos: axis === 'x' ? new THREE.Vector3((a + b) / 2, 1.1, k) : new THREE.Vector3(k, 1.1, (a + b) / 2) }; };
  for (const a of doorDefs) mkDoor(...a);
  const slab = (geo, x, y, z, parent) => { const pr = dProbe(), m = new THREE.Mesh(geo, makeMaterial({ dynamic: { probe: pr } })); m.position.set(x, y, z); parent.add(m); return { mesh: m, probe: pr, t: 0, open: false }; };
  // Подъёмные ворота и шторки
  const sh = {}; for (const o of shutDefs) { if (o.lift) { const { id, x0, z0, x1, z1, tint = [.5, .3, .24] } = o, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, d = slab(dynGeo(B => contBox(B, tint, x1 - x0, z1 - z0)), cx, 0, cz, station); d.id = id; d.lift = o.lift; d.h = 2.6; d.dur = o.dur || 6; d.pos = new THREE.Vector3(cx, 1.4, z1 + .2); d.col = col(x0, 0, z0, x1, 2.6, z1); sh[id] = d; continue; } const { id, axis, k, a, b, h = 3, y0 = 0, tint = [.5, .53, .55] } = o, w = b - a; const d = slab(dynGeo(B => shutterLeaf(B, axis, w, h, y0, tint)), axis === 'z' ? k : (a + b) / 2, 0, axis === 'z' ? (a + b) / 2 : k, station);
    d.id = id; d.h = h; d.dur = o.dur || 3; d.pos = new THREE.Vector3(axis === 'z' ? k : (a + b) / 2, 1.4, axis === 'z' ? (a + b) / 2 : k); d.col = axis === 'z' ? col(k - .1, y0, a, k + .1, h, b, { tag: 'door' }) : col(a, y0, k - .1, b, h, k + .1, { tag: 'door' }); sh[id] = d; }
  const dyns = {}; for (const { id, fn, x, y, z, parent, ...o } of dynDefs) { const d = slab(dynGeo(fn), x, y, z, parent ? dyns[parent].mesh : station); d.id = id; Object.assign(d, o); if (o.ry) d.mesh.rotation.y = o.ry; dyns[id] = d; }
  const tdoor = (x0, x1) => { const d = slab(eternal('tdoor', B => { for (const [y, h] of [[.55, 1.1], [2.03, .2]]) B.bbox(M.paint, TRG, 0, y, 0, 1.4, h, .06, .012); for (const s of [-1, 1]) B.bbox(M.paint, TRG, s * .53, 1.52, 0, .34, .86, .06, .012); B.cbox(M.white, [.2, .27, .29], 0, 1.52, .004, .74, .86, .012); for (const f of [-1, 1]) { for (const y of [1.1, 1.93]) B.bbox(M.leather, [.13, .13, .14], 0, y, f * .032, .78, .035, .012, .004); for (const s of [-1, 1]) B.bbox(M.leather, [.13, .13, .14], s * .372, 1.515, f * .032, .035, .83, .012, .004); B.cbox(M.paint, RED, 0, 1.02, f * .033, 1.39, .09, .006); B.bbox(M.steel, STEEL, 0, .16, f * .034, 1.3, .24, .008, .003); B.tube(M.steel, [.85, .72, .36], [[.56, 1.0, f * .03], [.56, 1.02, f * .075], [.56, 1.38, f * .075], [.56, 1.4, f * .03]], .012, { seg: 6 }); B.cyl(M.steel, DARK, .56, .86, f > 0 ? .03 : -.036, .03, .006, { axis: 'z', seg: 9 }); for (const x of [-.3, 0, .3]) B.cbox(M.paint, [.22, .35, .29], x, .62, f * .034, .05, .56, .012); } }), (x0 + x1) / 2, 0, 8.56, train); d.x = (x0 + x1) / 2; d.pos = new THREE.Vector3(d.x, 1, 8.8); d.col = col(x0, 0, 8.5, x1, 2.15, 8.64, { tag: 'train' }); d.col.on = false; d.t = 1; d.open = true; d.mesh.position.x = d.x - 1.42; d.mesh.position.z = 8.46; return d; };
  const tdoors = [tdoor(-21.6, -20.2), tdoor(-5.4, -4.1)];

  const sky = makeSky();
  // ---------- Что и насколько подробно рисовать в этом кадре ----------
  // Клетку, которая не попала в поле зрения или целиком утонула в тумане, видеокарте не отдаём. Остальным выбираем вид по расстоянию:
  // 0 — мелочь и гладкие стены, 1 — упрощённая мелочь, 2 — ещё и крупная сетка стен, 3 — самые простые модели. Запас 1 м — чтобы вид не мигал на границе.
  // Поезд — самая плотная часть сцены, поэтому его радиусы короче (Q.train). Из вагона так же упрощается станция: она видна лишь через окна, а чужая обшивка не видна вовсе
  const PV = new THREE.Matrix4(), FR = new THREE.Frustum(), PL = new Float64Array(24), stat = { cells: 0, seen: 0 }, slabs = [...Object.values(sh), ...Object.values(dyns)], doorL = Object.values(doors), flat = L => { const a = new Float64Array(L.length * 6); L.forEach(({ b }, i) => a.set([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], i * 6)); return a; }, CB = flat(cells), RB = flat(rows);
  // Коробки клеток лежат подряд в одном массиве (i — начало нужной), ox — сдвиг группы по пути; away — квадрат расстояния
  const seen = (B, i, ox) => { for (let p = 0; p < 24; p += 4) { const nx = PL[p], ny = PL[p + 1], nz = PL[p + 2]; if (nx * (B[nx > 0 ? i + 3 : i] + ox) + ny * B[ny > 0 ? i + 4 : i + 1] + nz * B[nz > 0 ? i + 5 : i + 2] + PL[p + 3] < 0) return false; } return true; };
  const away = (B, i, x, z) => { const a = B[i] - x, b = x - B[i + 3], c = B[i + 2] - z, d = z - B[i + 5], dx = a > 0 ? a : b > 0 ? b : 0, dz = c > 0 ? c : d > 0 ? d : 0; return dx * dx + dz * dz; };
  const view = cam => {
    const { x, y, z } = cam.position, ins = inTrain(x, y, z), cut = Math.min(Q.view || 1e9, Math.max(22, 2.25 / G.uFogD.value)), sq = Q.simple, kT = Q.train, pit = z > 11.45 || z > 8.4 && (x > -1.9 || x < LX); FR.setFromProjectionMatrix(PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (let i = 0; i < 6; i++) { const q = FR.planes[i], n = q.normal, k = i * 4; PL[k] = n.x; PL[k + 1] = n.y; PL[k + 2] = n.z; PL[k + 3] = q.constant; } stat.cells = cells.length; let shown = 0;
    if (Q.view) G.uFar.value.set(Q.view * .7, Q.view * .97); else G.uFar.value.set(1e6, 2e6);
    sky.visible = sky.material.uniforms.uSkyK.value > .01; for (const g of groups) if (g.userData.x !== g.position.x) { g.userData.x = g.position.x; g.updateMatrix(); g.updateMatrixWorld(true); }
    const oS = station.position.x, oT = train.position.x; for (let i = 0; i < cells.length; i++) { const c = cells[i], m = c.mesh; if (!(c.tr ? train : station).visible) continue; const ox = c.tr ? oT : oS, d = Math.sqrt(away(CB, i * 6, x - ox, z)), S = c.S; let a = 0, b = 0;
      if ((d < cut || c.tr && !Q.view) && seen(CB, i * 6, ox) && !(c.tr && (ins ? c.ext && c.k !== 'e0' && d > .3 : sq && c.inn && d > 8))) {
        const R = (c.tr ? c.ext || c.und ? ins ? c.k === 'e0' ? 5 : -2 : 6 : c.inn ? ins ? 5 : 3.5 : 0 : ins ? 2.5 : 5) * Q.near, k = c.at, f = c.tr || ins ? kT : 1, w = sq && c.und && !pit ? 3 : d < R + (k < 1) ? 0 : c.flat || d < Q.base * f + (k < 2) ? 1 : d < Q.far * f * (sq && c.inn && !ins ? .55 : 1) + (k < 3) ? 2 : 3; c.at = w; a = S[w]; b = S[w + 2]; }
      if (m.visible = b > a) { m.geometry.setDrawRange(a, b - a); shown++; } } stat.seen = shown;
    for (let j = 0; j < rows.length; j++) { const r = rows[j], g = r.m.parent; if (!g.visible) continue; const q = r.g.attributes.row, v = q.array; let n = 0; for (let i = 0; i < N; i++) { const ox = g.position.x + i * P; if (away(RB, j * 6, x - ox, z) >= cut * cut || !seen(RB, j * 6, ox)) continue; if (v[n] !== i * P) { v[n] = i * P; q.needsUpdate = true; } n++; } r.g.instanceCount = n; r.m.visible = n > 0; }
    for (const q of doorL) { const m = q.mesh, d = hyp(q.pos.x - x, q.pos.z - z), g = d > Q.far + (m.geometry === q.far ? 0 : 1.5) ? q.far : q.near; if (g !== m.geometry) m.geometry = g; m.layers.mask = d < cut ? 1 : 0; }
    for (const q of slabs) { const m = q.mesh; if (m.parent !== station) continue; const s = m.geometry.boundingSphere, R = q.R ||= s.radius + s.center.length(); m.layers.mask = hyp(m.position.x + oS - x, m.position.z - z) - R < cut ? 1 : 0; }
  };
  // Свет в точке — для врагов, дверей и оружия
  const AIN = [.1, .078, .055], probe = (x, y, z, out) => { const inT = inTrain(x, y, z), g = (inT ? uTr : uSt).value; const a = inT ? AIN : zoneAt(x, z, y).amb || OUT.amb, k0 = g.x * (inT ? 1 : .75 * (.7 + .3 * Math.min(1, Math.max(0, y) / 1.6))); let r = a[0] * k0, gg = a[1] * k0, b = a[2] * k0, kx = 0, ky = .03, kz = 0; for (const l of inT ? tLights : lights) { const f = l.g === 0 ? g.x : l.g === 1 ? g.y : l.g === 2 ? g.z : g.w; if (f < .02) continue; const dx = l.x - x, dy = l.y - y, dz = l.z - z, q = dx * dx + dy * dy + dz * dz; if (q >= l.r * l.r) continue; const k = lightAt(l, x, y, z, null) * f * .6; r += l.c[0] * k; gg += l.c[1] * k; b += l.c[2] * k; const w = k / (Math.sqrt(q) || 1); kx += dx * w; ky += dy * w; kz += dz * w; } out.set(r, gg, b); if (out.dir) { const h = hyp(kx, ky, kz) || 1; out.dir.set(kx / h, ky / h, kz / h); } };
  await progress(.92, 'Расставляем вещи');
  cols.grid = new Grid(cols);
  for (const g of groups) g.matrixAutoUpdate = false;
  const meshes = () => { const L = []; for (const g of groups) g.traverse(o => { if (o.isMesh) L.push(o.geometry); }); for (const k in doors) L.push(doors[k].near, doors[k].far); return L; };
  return { dyn: dyns, view, stat, cells, meshes, q: Q.id, snds, wx, station, train, loop, trees, sky, cols, doors, sh, ups, extra, zoneAt, tun, LT, tdoors, probe, uSt, uTr, uLp, tris, inTrain, loopPeriod: P, lx: LX, base: BX, len: P * N, wag, dispose() { const drop = g => { if (g && !g.userData.keep) g.dispose(); }; for (const k in doors) { drop(doors[k].near); drop(doors[k].far); } for (const g of groups) { g.removeFromParent(); g.traverse(o => { drop(o.geometry); if (o.material) dropMaterial(o.material); }); } sky.removeFromParent(); G.uSign.value?.dispose(); cells.length = rows.length = slabs.length = 0; } };
}

// ---------- Навигационная сетка ----------
export class Nav {
  constructor(cols, b = {}) { this.cs = .5; const { x0 = -33, x1 = 35, z0 = -25, z1 = 14 } = b; this.ox = x0; this.oz = z0; this.w = Math.ceil((x1 - x0) * 2); this.h = Math.ceil((z1 - z0) * 2); this.cols = cols; this.free = new Uint8Array(this.w * this.h); this.q = new Int32Array(this.w * this.h); this.ver = 0; this.busy = false; this.rebuild(); }
  rebuild() { const R = .3; this.ver++; this.free.fill(1); for (const c of this.cols) { if (!c.on || c.y0 > 1.5 || c.y1 < .2) continue; const a = Math.max(0, Math.floor((c.x0 - R - this.ox) / .5)), b = Math.min(this.w - 1, Math.ceil((c.x1 + R - this.ox) / .5)), d = Math.max(0, Math.floor((c.z0 - R - this.oz) / .5)), e = Math.min(this.h - 1, Math.ceil((c.z1 + R - this.oz) / .5));
      for (let j = d; j <= e; j++) for (let i = a; i <= b; i++) { const x = this.ox + (i + .5) * .5, z = this.oz + (j + .5) * .5, dx = Math.max(c.x0 - x, 0, x - c.x1), dz = Math.max(c.z0 - z, 0, z - c.z1); if (dx * dx + dz * dz < R * R) this.free[j * this.w + i] = 0; } } }
  cell(x, z) { const i = Math.floor((x - this.ox) / .5), j = Math.floor((z - this.oz) / .5); return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i; }
  nearest(x, z) { const c = this.cell(x, z); if (c >= 0 && this.free[c]) return c; let best = -1, bd = 9; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const k = this.cell(x + i * .5, z + j * .5); if (k >= 0 && this.free[k]) { const cx = this.cx(k) - x, cz = this.cz(k) - z, d = cx * cx + cz * cz; if (d < bd) { bd = d; best = k; } } } return best; }
  cx(k) { return this.ox + (k % this.w + .5) * .5; } cz(k) { return this.oz + (Math.floor(k / this.w) + .5) * .5; }
  field(x, z, out) { out ||= new Int16Array(this.w * this.h); out.fill(-1); const s = this.nearest(x, z); if (s < 0) return out; const { w, q, free } = this; let a = 0, b = 0; q[b++] = s; out[s] = 0;
    while (a < b) { const k = q[a++], d = out[k] + 1, i = k % w; if (i > 0 && free[k - 1] && out[k - 1] < 0) { out[k - 1] = d; q[b++] = k - 1; } if (i < w - 1 && free[k + 1] && out[k + 1] < 0) { out[k + 1] = d; q[b++] = k + 1; } if (k >= w && free[k - w] && out[k - w] < 0) { out[k - w] = d; q[b++] = k - w; } if (k + w < free.length && free[k + w] && out[k + w] < 0) { out[k + w] = d; q[b++] = k + w; } } return out; }
  // То же поле порциями: волна идёт по запасному массиву back, рабочее поле тем временем остаётся целым. step(n) — ещё n клеток; true — готово
  start(s) { const n = this.w * this.h; this.back ||= new Int16Array(n); this.bq ||= new Int32Array(n); this.back.fill(-1); this.ba = this.bb = 0; this.bv = this.ver; this.bs = s; this.busy = s >= 0; if (s >= 0) { this.bq[this.bb++] = s; this.back[s] = 0; } }
  step(n) {
    if (this.bv !== this.ver) this.start(this.bs); const { w, bq: q, free, back: o } = this; let a = this.ba, b = this.bb; const end = Math.min(a + n, free.length);
    while (a < b && a < end) { const k = q[a++], d = o[k] + 1, i = k % w; if (i > 0 && free[k - 1] && o[k - 1] < 0) { o[k - 1] = d; q[b++] = k - 1; } if (i < w - 1 && free[k + 1] && o[k + 1] < 0) { o[k + 1] = d; q[b++] = k + 1; } if (k >= w && free[k - w] && o[k - w] < 0) { o[k - w] = d; q[b++] = k - w; } if (k + w < free.length && free[k + w] && o[k + w] < 0) { o[k + w] = d; q[b++] = k + w; } }
    this.ba = a; this.bb = b; if (a < b) return false; this.busy = false; return true;
  }
  clear(x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / .2); for (let i = 1; i <= n; i++) { const k = this.cell(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n); if (k < 0 || !this.free[k]) return false; } return true; }
  // Направление к источнику поля; спрямляет путь на несколько клеток вперёд
  dir(f, x, z, out) { let k = this.nearest(x, z); if (k < 0 || f[k] < 0) return false; if (f[k] === 0) { out.x = 0; out.z = 0; return true; } let tx = this.cx(k), tz = this.cz(k); const w = this.w;
    for (let s = 0; s < 7; s++) { let best = k; let n = k - 1; if (n >= 0 && f[n] >= 0 && f[n] < f[best]) best = n; n = k + 1; if (n < f.length && f[n] >= 0 && f[n] < f[best]) best = n; n = k - w; if (n >= 0 && f[n] >= 0 && f[n] < f[best]) best = n; n = k + w; if (n < f.length && f[n] >= 0 && f[n] < f[best]) best = n; if (best === k) break; k = best; const cx = this.cx(k), cz = this.cz(k); if (s > 0 && !this.clear(x, z, cx, cz)) break; tx = cx; tz = cz; }
    const dx = tx - x, dz = tz - z, l = Math.hypot(dx, dz) || 1; out.x = dx / l; out.z = dz / l; return true; }
}
// Вещь стоит ЗА стеной или высоким шкафом, а не на его полке: рукой её не достать, даже если до неё полметра
export const behind = (c, x, z) => c.y1 > 1.5 && c.y0 < .4 && !(x > c.x0 - .04 && x < c.x1 + .04 && z > c.z0 - .04 && z < c.z1 + .04);
export function raycast(cols, ox, oy, oz, dx, dy, dz, filter) { if (cols.grid) return cols.grid.ray(ox, oy, oz, dx, dy, dz, filter); let t = 2, hit = null; for (const c of cols) { if (!c.on || (filter && !filter(c))) continue; const k = segBox(ox, oy, oz, dx, dy, dz, c); if (k >= 0 && k < t) { t = k; hit = c; } } return hit ? { t, hit } : null; }


// ---------- Сетка столкновений ----------
// Коробки уровня разложены по клеткам 2 м. Луч обходит только клетки на своём пути и останавливается на первой стене, шаг врага или игрока
// смотрит в одну клетку. Подвижные коробки (mv) лежат в отдельном коротком списке. Ответы те же, что у полного перебора
const C = 2, REACH = .95;
export class Grid {
  constructor(cols) {
    this.cols = cols; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; const fix = [], mv = []; cols.forEach((q, i) => { if (q.mv) return mv.push(i); fix.push(i); a = Math.min(a, q.x0); b = Math.min(b, q.z0); c = Math.max(c, q.x1); d = Math.max(d, q.z1); }); if (!fix.length) a = b = c = d = 0;
    this.x = a - 1; this.z = b - 1; this.w = Math.ceil((c - a + 2) / C); this.h = Math.ceil((d - b + 2) / C); this.mv = Uint16Array.from(mv); this.mark = new Uint32Array(cols.length); this.tick = 0; this.out = { x: 0, z: 0 };
    [this.rs, this.rl] = this.fill(fix, .01); [this.ns, this.nl] = this.fill(fix.filter(i => cols[i].y0 <= 1.5 && cols[i].y1 >= .2), REACH);
  }
  // Списки клеток одним куском: номера коробок клетки k лежат в list[start[k] … start[k + 1]) по возрастанию
  fill(ids, pad) {
    const { w, h, cols } = this, n = new Int32Array(w * h + 1), each = fn => { for (const i of ids) { const q = cols[i], a = Math.max(0, Math.floor((q.x0 - pad - this.x) / C)), b = Math.min(w - 1, Math.floor((q.x1 + pad - this.x) / C)), c = Math.max(0, Math.floor((q.z0 - pad - this.z) / C)), d = Math.min(h - 1, Math.floor((q.z1 + pad - this.z) / C)); for (let j = c; j <= d; j++) for (let k = j * w + a; k <= j * w + b; k++) fn(k, i); } };
    each(k => { n[k + 1]++; }); for (let k = 0; k < w * h; k++) n[k + 1] += n[k]; const at = n.slice(), L = new Uint16Array(n[w * h]); each((k, i) => { L[at[k]++] = i; }); return [n, L];
  }
  ray(ox, oy, oz, dx, dy, dz, filter) {
    const { cols, mark, w, h, rs, rl, mv } = this, id = ++this.tick; let t = 2, hit = -1;
    for (let n = 0; n < mv.length; n++) { const i = mv[n], c = cols[i]; if (!c.on || filter && !filter(c)) continue; const k = segBox(ox, oy, oz, dx, dy, dz, c); if (k >= 0 && k < t) { t = k; hit = i; } }
    let i = Math.floor((ox - this.x) / C), j = Math.floor((oz - this.z) / C), at = 0; const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ex = dx ? C / Math.abs(dx) : 1e9, ez = dz ? C / Math.abs(dz) : 1e9; let tx = dx ? ((dx > 0 ? i + 1 : i) * C + this.x - ox) / dx : 1e9, tz = dz ? ((dz > 0 ? j + 1 : j) * C + this.z - oz) / dz : 1e9;
    while (at <= 1 && at <= t) {
      if (i >= 0 && i < w && j >= 0 && j < h) for (let n = rs[j * w + i], e = rs[j * w + i + 1]; n < e; n++) { const q = rl[n]; if (mark[q] === id) continue; mark[q] = id; const c = cols[q]; if (!c.on || filter && !filter(c)) continue; const k = segBox(ox, oy, oz, dx, dy, dz, c); if (k >= 0 && (k < t || k === t && q < hit)) { t = k; hit = q; } }
      if (tx < tz) { at = tx; tx += ex; i += sx; } else { at = tz; tz += ez; j += sz; }
    }
    return hit < 0 ? null : { t, hit: cols[hit] };
  }
  // Круг радиусом до 0,4 м выталкивается из коробок. Возвращает один и тот же объект: результат надо забрать сразу
  slide(x, z, r) {
    const { cols, w, h, ns, nl, mv, out } = this; for (let it = 0; it < 3; it++) { this.hitAny = false; const i = Math.floor((x - this.x) / C), j = Math.floor((z - this.z) / C); out.x = x; out.z = z; if (i >= 0 && i < w && j >= 0 && j < h) for (let n = ns[j * w + i], e = ns[j * w + i + 1]; n < e; n++) this.shove(cols[nl[n]], r); for (let n = 0; n < mv.length; n++) { const c = cols[mv[n]]; if (c.y0 <= 1.5 && c.y1 >= .2) this.shove(c, r); } x = out.x; z = out.z; if (!this.hitAny) break; } return out;
  }
  shove(c, r) {
    if (!c.on) return; const o = this.out, x = o.x, z = o.z, nx = x < c.x0 ? c.x0 : x > c.x1 ? c.x1 : x, nz = z < c.z0 ? c.z0 : z > c.z1 ? c.z1 : z, dx = x - nx, dz = z - nz, q = dx * dx + dz * dz; if (q >= r * r) return; this.hitAny = true;
    if (q > 1e-9) { const l = Math.sqrt(q), k = (r - l) / l; o.x = x + dx * k; o.z = z + dz * k; return; } const a = x - c.x0, b = c.x1 - x, d = z - c.z0, e = c.z1 - z, m = Math.min(a, b, d, e); if (m === a) o.x = c.x0 - r; else if (m === b) o.x = c.x1 + r; else if (m === d) o.z = c.z0 - r; else o.z = c.z1 + r;
  }
}
