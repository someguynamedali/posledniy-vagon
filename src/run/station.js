// Станция «Вечного рейса»: собирает локацию из плана, модулей и задания, проверяет её и отдаёт движку как обычную главу.
import { dice, TYPES, keyOf } from './plan.js';
import { Site, F } from './place.js';
import { Put, reach, isDoorCol, TRAIN } from './put.js';
import { T, keyLock } from './tasks.js';
import { loot, squad, cond } from './plan.js';
import { LORE } from './lore.js';
import { Nav, Grid, buildLevel } from '../level.js';
import { pace } from '../pace.js';
import { PLANS, PLATFORMS, PLAT, border, voids, spare } from './types.js';
import { lone } from './wagons.js';
import { attach } from './mode.js';
import { seal } from './seal.js';
const SPARE = 99;

// ---------- Время суток и погода ----------
const DAY = { night: { amb: [.075, .1, .125], fog: [.04, .058, .074, .040], k: 1, inn: [.055, .052, .045] }, dusk: { amb: [.135, .112, .122], fog: [.098, .068, .070, .032], k: .4, inn: [.066, .058, .05] }, dawn: { amb: [.175, .162, .16], fog: [.19, .146, .125, .031], k: .25, inn: [.074, .07, .062] }, gray: { amb: [.25, .266, .275], fog: [.2, .218, .228, .027], k: 0, inn: [.09, .092, .088] } };
export function envOf(nd) {
  if (nd.type === 'metro') return { amb: [.034, .041, .043], fog: [.011, .015, .017, .035], sky: 0, inn: [.04, .042, .038], kind: 'in' };
  const d = DAY[nd.time], w = nd.wx, q = { clear: [1, 1, 1], fog: [1.25, 1.95, 1], rain: [.95, 1.3, .94], snow: [1.35, 1.15, 1.2], storm: [.8, 1.35, .86] }[w]; return { amb: d.amb.map(v => v * q[2]), fog: [...d.fog.slice(0, 3).map(v => v * q[0]), Math.min(.085, d.fog[3] * q[1])], sky: w === 'clear' ? d.k : 0, inn: d.inn, kind: 'out' };
}

export function station(run, salt) {
  const nd = { ...run.node, salt }, r = dice(nd.seed, 'lay', salt), plan = salt >= SPARE ? spare(nd.type, nd.type === 'metro' ? 1 : 0) : PLANS[nd.type][nd.plan || 0], env = envOf(nd), W0 = run.wag.length ? -64 : -33, Z = plan.z; nd.inAmb = env.inn;
  const ch = { n: 90, run: true, key: keyOf(run, salt), node: nd, title: nd.name, place: nd.name, label: 'Остановка ' + run.idx, loop: nd.loop, bounds: { x0: -33, x1: 35, z0: Z, z1: 14 }, out: { amb: env.amb, fog: env.fog, kind: env.kind }, fog: env.fog, skyK: env.sky, items: {}, notes: {}, spawns: {}, wavePts: [], cans: [], locks: {}, talk: {}, wag: run.wag, objectives: () => [], pump: [-11.2, 1.05, 7.35], kol: [-13.7, 1.1, 7.2] };
  // Сборка идёт порциями: между ними браузер успевает ответить на касания и показать полосу загрузки (см. pace.js)
  ch.build = async K => {
    const S = new Site(K, r, nd), { st, M } = K; S.F = F; S.under = plan.u; ch.S = S; const tn = nd.type === 'metro', sn = nd.wx === 'snow';
    // Путь и то, что за поездом
    st.use('track'); K.track(W0, 34, { bars: false }); K.rail(-33, -26.05, 8.2); K.rail(-1.95, 35, 8.2); K.col(35, -1.1, 8.1, 36.2, 5, 12.9);
    if (tn) { st.quad([34, -1.1, 12.4], [W0 - 34, 0, 0], [0, 6.1, 0], M.concrete, [.5, .5, .5]); K.ceil(M.concrete, [.46, .47, .47], W0, 1, 35, 12.45, 5); K.col(W0, -1.1, 12.4, 35, 5, 12.7); K.ceil(M.concrete, [.42, .43, .43], -33, Z, 35, 1, 4.2); K.occl.push({ x0: -33, y0: 4.2, z0: Z, x1: 35, y1: 4.4, z1: 1 }); K.zone(-33, Z, 35, 12.5, { amb: env.amb, fog: env.fog, kind: 'in', hum: .8 }); const L = [[-22.6, -19.2], [-6.6, -3.4], [r.u(4, 8), 0], [r.u(17, 26), 0]].map(([a, b]) => [a, b || a + r.pick([1.6, 3.2, 4.6]), 0, 2.9]); K.wall('x', 1, -33, 35, 5, L, { mat: M.tile, tint: r.pick([[.8, .8, .72], [.66, .74, .74], [.74, .68, .6]]), wain: r.pick([[.4, .5, .52], [.5, .4, .34], [.36, .46, .4]]), wh: 1.6 }); for (const [a, b, , h] of L) { K.frame('x', 1, a, b, h); S.hold(a - .2, -1.4, b + .2, 3); } }
    else { const g = sn ? [M.plaster, [.6, .66, .72]] : [M.dirt, [.3, .32, .3]]; st.quad([W0 - 14, .3, 40], [62 - W0, 0, 0], [0, 0, -27.55], g[0], g[1], { seg: 4 }); K.col(W0, -1.1, 12.45, 35, 4, 12.9); if (nd.type === 'village' || nd.type === 'depot') K.woods(W0 - 12, 46, 16, 34, 34); else for (let x = W0 - 10; x < 44;) { const w = r.u(7, 15), h = r.u(4, 12); st.box(r.ok(.5) ? M.brick : M.metal, r.pick([[.42, .34, .3], [.36, .4, .42], [.44, .42, .36]]), x, 0, r.u(18, 25), x + w, h, 32, { seg: 3, skip: 'B' }); x += w + r.u(2, 7); } if (W0 < -40) { st.quad([W0 - 14, -.03, 8.4], [-19 - W0, 0, 0], [0, 0, Z - 8.4], g[0], g[1], { seg: 2.5 }); K.woods(W0 - 8, -36, -12, 5, 12); } }
    // Участок целиком, иногда отражённый
    await pace.gap();
    S.place(-33, Z, 35, 1, 0, r.ok(.5), (w, d) => { const n0 = K.raw.cols.length; for (const [x, z, a, b] of plan.f(S, w, d)) S.spot(x, z, a, b, 'street'); S.edge = Math.min(...K.raw.cols.slice(n0).filter(c => c.x1 - c.x0 > 4 || c.z1 - c.z0 > 4).map(c => c.z0)); if (salt < SPARE) voids(S, w, d, nd.type === 'city' ? 7 : 9); });
    await pace.gap(); const B = Math.max(Z, Math.floor(Z + Math.max(0, S.edge - (tn ? 2.4 : 3.2)))); ch.bounds.z0 = B;
    // Ручной насос и колонка у самого поезда: место под них держим свободным
    S.hold(-14.4, 5.9, -10.5, 8.4); S.hold(-9.4, 6.2, -6.6, 8.4); S.hold(-10.2, 3.2, -8.2, 4.9); st.use('main'); K.box(M.concrete, [.5, .5, .48], -11.6, 0, 7.15, -10.8, .14, 7.75, { occ: false }); K.lod(() => { st.cyl(M.paint, [.7, .5, .18], -11.2, .14, 7.45, .13, .8, { seg: 12 }); st.cyl(M.paint, [.7, .5, .18], -11.2, .94, 7.45, .19, .1, { seg: 12 }); st.tube(M.steel, [.6, .6, .58], [[-11.2, 1.0, 7.45], [-10.95, 1.3, 7.45], [-10.62, 1.38, 7.45]], .025, { seg: 7 }); st.tube(M.leather, [.14, .14, .15], [[-11.2, .5, 7.6], [-11.2, .3, 7.95], [-10.4, .05, 8.2], [-9, .06, 8.35]], .04, { seg: 7 }); }); K.col(-11.45, 0, 7.2, -10.95, 1.05, 7.7, { occ: false });
    if (nd.pow === 'task') { K.box(M.paint, [.62, .2, .16], -14.05, 0, 7, -13.35, 1.7, 7.5, { occ: false }); K.lod(() => { st.bbox(M.white, [.9, .88, .8], -13.7, 1.32, 6.99, .5, .3, .02, .01); st.bbox(M.white, [.9, .88, .8], -13.7, 1.32, 7.51, .5, .3, .02, .01); st.tube(M.leather, [.12, .12, .13], [[-13.33, 1.2, 7.25], [-13.1, .8, 7.3], [-13.2, .35, 7.35], [-13.33, .5, 7.3]], .03, { seg: 7 }); }); K.sign(K.S('ТОПЛИВО', { size: 34, bg: '#8a1f18', border: false }), 'x', 6.985, -13.7, .85, .16, -1); K.sign(K.S('ТОПЛИВО', { size: 34, bg: '#8a1f18', border: false }), 'x', 7.515, -13.7, .85, .16, 1); }
    // Табличка с названием ставится раньше остального, чтобы её не закрыли столбы
    st.use('main'); const nm = K.S(nd.name.toUpperCase(), { size: 46, h: 76, bg: r.pick(['#1d3b5c', '#22563f', '#2a2f33', '#6a2a20']) }); for (const x0 of [-15, 11]) { let x = x0; while (!tn && !S.empty(x - 1.7, 1.3, x + 1.7, 1.7, .1) && x < x0 + 9) x += .8; if (!tn) { S.hold(x - 2, 1.2, x + 2, 2.6); for (const s of [-1.5, 1.5]) K.box(M.metal, [.34, .36, .38], x + s - .05, 0, 1.4, x + s + .05, 3.1, 1.5, { occ: false }); } K.sign(nm, 'x', tn ? 1.14 : 1.52, x, tn ? 3.5 : 2.75, .62, 1); if (!tn) K.sign(nm, 'x', 1.38, x, 2.75, .62, -1); }
    await pace.gap(); PLATFORMS[r.pick(PLAT[nd.type])].f(S, W0); st.use('edge'); border(S, nd.type, 'x', B, -33, 35, 1); border(S, nd.type, 'z', -33, B, 8.4, 1); border(S, nd.type, 'z', 35, B, 8.4, -1); st.use('main');
    await pace.gap(); ch.sealed = await seal(S, K, ch); await arrange(ch, S, K, salt); S.hang(); if (ch.lone) K.dyn('lone', q => lone(q, ch.lone.t), ch.lone.x, 0, 10, { px: 4, pz: -3 }); ch.done?.();
  };
  return attach(ch, run);
}

// ---------- Что лежит, кто бродит, что заперто ----------
const AM = { pistol: ['ammo', 9], shotgun: ['shells', 4], smg: ['smga', 22], rifle: ['rifa', 4] }, GUN = { shotgun: 'дробовик', smg: 'пистолет-пулемёт', rifle: 'винтовку' };
async function arrange(ch, S, K, salt) {
  const nd = ch.node, P = ch.P = new Put(ch, S, K, salt), { r } = P; await pace.gap(); ch.wavePts = P.gates(); await pace.gap(); const task = ch.task = T[nd.task](P), lots = () => P.ids.slice(-4).map(q => q.lot);
  // Ремонтная станция без задания на ремонт: стенд уже работает
  if (nd.kind === 'repair' && nd.task !== 'fix') { const q = P.big(2.2, .8, { min: 6, max: 40 }) || P.big(2.2, .8, { m: .6 }); if (q) { K.st.use('main'); S.place(q.x - 1.1, q.z - .4, q.x + 1.1, q.z + .4, 0, 0, () => F.workbench.f({ K: S.K, H: S.H, r, S, h: 3.2 })); K.sign(K.S('РЕМОНТНЫЙ СТЕНД', { size: 28, bg: '#5a4a1c' }), 'x', q.z + .42, q.x, .6, .18, 1); P.scan(); ch.bench = q; P.goal('bench', q.x, q.z, { R: 1.8 }); } }
  // Топливо: первая канистра рядом, остальные дальше и в разных местах. За запертую дверь не попадает никогда
  for (let i = 0; i < nd.cans; i++) { const id = 'can' + (i + 1), a = P.item(id, { k: 'can', n: 'Взять канистру' }, { min: [7, 18, 28, 14, 22][i], max: i ? 90 : 30, not: lots(), ok: a => a.t === 'floor' || a.y < .95 && a.t !== 'high' }); if (a) ch.cans.push([id, P.where(a)]); else throw Error('некуда поставить канистру'); await pace.gap(); }
  // Закрытые комнаты с добычей: одна или две, остальные двери обычные
  const L = loot(nd, r), keep = r.mix(P.rooms.filter(R => R.door.lock && !R.busy && P.list('items', { room: R.id }).length > 1)).slice(0, nd.loot > 1 || r.ok(.35) ? 2 : 1); for (const R of [...P.rooms]) if (R.door.lock && !R.busy && !keep.includes(R)) P.free(R.door);
  ch.vaults = keep.map(R => { const e = nd.pow === 'task' && r.ok(.5); if (e) { const w = ch.locks[R.door.id] = 1; keyLock(P, R, { wait: g => g.S.f.power ? { label: 'Открыть: замок под током', act: () => g.openDoor(R.door.id) } : 0, name: 'Электрозамок: выломать (шумно)' }); } else { const a = P.key(R, 'Взять ключ от кладовой'); keyLock(P, R); if (!a) P.free(R.door); } return R.id; });
  await pace.gap(); const put = (id, def, o) => P.item(id, def, { not: lots(), ...o }), boxed = keep.filter(R => R.door.lock); let n = 0; const next = p => p + (++n);
  // Оружие и редкие детали — подальше; половина добычи за запертыми дверями лежит там, где её ждёшь
  if (nd.gun) put('gun', { k: nd.gun, n: 'Взять ' + GUN[nd.gun] }, { min: 20, t: ['top', 'high', 'med'] }); for (let i = 0; i < L.rare; i++) { const R = boxed[i]; put(next('rr'), { k: 'rare', q: 1 }, R ? { room: R.id } : { min: 26 }); } boxed.forEach((R, i) => { put(next('bx'), { k: 'part', q: 2 }, { room: R.id }); if (P.list('items', { room: R.id }).length > 1) { const g = r.pick(nd.arm); put(next('ba'), { k: AM[g][0], q: AM[g][1] * (cond(nd, 'bare') ? 1 : 2) }, { room: R.id }); } });
  await pace.gap(); let q = L.part; while (q > 0) { const k = Math.min(q, r.i(1, 2)); q -= k; put(next('pt'), { k: 'part', q: k }, { min: 8 }); } for (let i = 0; i < L.ammo; i++) put(next('am'), { k: 'ammo', q: r.i(8, 10) }, { min: i ? 8 : 4 }); const alt = [...nd.arm.filter(g => g !== 'pistol'), ...(nd.gun ? [nd.gun] : [])]; for (let i = 0; i < L.alt; i++) { const g = alt.length ? r.pick(alt) : 'pistol', [k, c] = AM[g]; put(next('al'), { k, q: c }, { min: 10 }); }
  for (let i = 0; i < L.med; i++) put(next('md'), { k: 'med' }, { min: 8, w: a => a.t === 'med' ? 8 : 1 }); if (L.flares) put('fl', { k: 'flares', q: 2 }, { min: 10 }); if (nd.lore != null && LORE[nd.lore]) { const a = put('lore', { k: 'note', n: 'Прочитать записку' }, { min: 8, t: ['top', 'high', 'med'] }); if (a) ch.notes.lore = LORE[nd.lore]; }
  // Враги. У заданий с собственными врагами общий отряд меньше, поэтому вместе их никогда не больше семи
  await pace.gap(); const own = task.own || 0, Q = squad(nd, nd.i, r).slice(0, own ? Math.max(0, Math.min(2, 7 - own)) : 7); ch.mob = P.foes(Q, { pack: cond(nd, 'pack'), each: t => t === 'w' && r.ok(.16) ? { sleep: true } : cond(nd, 'roam') ? { roam: true } : {} });
  await pace.gap(); P.scan(); ch.wavePts = ch.wavePts.filter(([x, z]) => P.path(x, z) >= 0); ch.best = Object.keys(ch.items).find(k => ch.items[k].k === 'rare' && !ch.items[k].hidden) || (nd.gun ? 'gun' : Object.keys(ch.items).find(k => ch.items[k].k === 'part' && ch.items[k].q > 1)) || '';
}

// ---------- Проверка готовой станции ----------
// Отдельная от расстановки: проходит станцию заново, как игрок. Двери открываются только при наличии ключа, вещи берутся только
// оттуда, докуда хватает руки и взгляда. Возвращает список найденных ошибок
export async function verify(ch, lv) {
  const E = [], cols = [...lv.cols.filter(c => c.tag !== 'door'), { ...TRAIN }], locked = Object.keys(ch.locks), leaf = id => lv.doors[id]?.col, open = new Set(), have = new Set(), done = new Set(), goals = ch.P.goals; let nav, f; cols.grid = new Grid(cols);
  const mesh = () => { nav = new Nav([...cols, ...locked.filter(id => !open.has(id)).map(leaf).filter(Boolean)], ch.bounds); f = nav.field(-20.9, 7.4); }, near = (x, z, R) => { let b = false; const n = Math.ceil(R * 2) + 1; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const k = nav.cell(x + i * .5, z + j * .5); if (k >= 0 && nav.free[k] && f[k] >= 0 && Math.hypot(nav.cx(k) - x, nav.cz(k) - z) <= R) b = true; } return b; };
  mesh(); for (const [x, z, t] of [[-4.75, 7.4, 'вторая дверь поезда'], [-8, 7.4, 'горловина бака'], [ch.pump[0], ch.pump[2] - .9, 'ручной насос']]) if (!near(x, z, 1.1)) E.push('недоступно: ' + t);
  for (let k = 0; k < 9; k++) { let ch1 = 0; await pace.gap(); for (const id in ch.items) if (!have.has(id)) { await pace.gap(); const p = ch.items[id].p; if (reach(nav, f, cols, p[0], p[1] + (ch.items[id].k === 'can' ? .3 : .06), p[2], 1.6) >= 0) { have.add(id); ch1 = 1; } } for (const q of goals) if (!done.has(q.id) && near(q.x, q.z, q.R || 1.5)) { done.add(q.id); ch1 = 1; } for (const id of locked) if (!open.has(id) && (have.has('k_' + id) || ch.P.self.includes(id))) { open.add(id); ch1 = 1; } if (ch1) mesh(); else break; }
  // Ломать двери можно всегда, но задание и топливо должны решаться и без этого
  for (const [id] of ch.cans) if (!have.has(id)) E.push('канистра недоступна: ' + id); if (ch.cans.length < ch.node.cans) E.push('не хватает канистр'); for (const q of goals) if (!done.has(q.id)) E.push('цель недоступна: ' + q.id); for (const id in ch.items) if (id.startsWith('k_') && !have.has(id)) E.push('ключ за своей дверью: ' + id);
  await pace.gap(); for (const id of locked) open.add(id); mesh(); for (const id in ch.items) if (!have.has(id)) { const p = ch.items[id].p; if (reach(nav, f, cols, p[0], p[1] + .06, p[2], 1.6) < 0) E.push('вещь недоступна: ' + id); }
  for (const id in ch.spawns) { const s = ch.spawns[id], k = nav.cell(s.x, s.z); if (k < 0 || !nav.free[k]) E.push('враг в стене: ' + id); else if (f[k] < 0) E.push('враг отрезан: ' + id); if (id !== 'boss' && Math.min(Math.hypot(s.x + 20.9, s.z - 8.5), Math.hypot(s.x + 4.75, s.z - 8.5)) < 10) E.push('враг у поезда: ' + id); }
  if (ch.wavePts.length < 5) E.push('мало подходов: ' + ch.wavePts.length); for (const [x, z] of ch.wavePts) { const k = nav.cell(x, z); if (k < 0 || !nav.free[k] || f[k] < 0) E.push('подход в стене'); } let area = 0; for (let k = 0; k < f.length; k++) if (f[k] >= 0) area++; if (area < 1400) E.push('слишком тесно: ' + area); ch.area = area / 4; return E;
}

// Подбор раскладки: пробуем по порядку, пока проверка не пройдёт. Номер удачной попытки хранится в сохранении, поэтому перезагрузка даёт ту же станцию.
// Если за семь попыток не вышло, берётся запасная станция: простая, собранная вручную и заведомо проходимая
export const stat = { tries: 0, spare: 0, last: [] };
export async function makeStation(run, log) {
  if (run.node.salt >= 0) return station(run, run.node.salt); for (let k = 0; k <= 6; k++) { stat.tries++; let E; try { const ch = station(run, k), lv = await buildLevel(ch, null); E = await verify(ch, lv); ch.P = null; } catch (e) { E = [String(e?.message || e)]; if (log) console.log(e.stack); } if (!E.length) { run.node.salt = k; return station(run, k); } stat.last = E; log?.push?.([k, E]); }
  stat.spare++; run.node.salt = await spareSalt(run); return station(run, run.node.salt);
}
// Планировка запасной станции всегда одна и та же, но вещи и задание на ней расставляются заново, поэтому и её проходим проверкой
export async function spareSalt(run) { for (let k = 0; k < 8; k++) try { const ch = station(run, SPARE + k), lv = await buildLevel(ch, null); if (!(await verify(ch, lv)).length) return SPARE + k; } catch (e) { stat.last = [String(e?.message || e)]; } return SPARE; }
