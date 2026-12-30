// «Вечный рейс»: план пути. Чистая логика без графики — её можно прогнать тысячи раз отдельно от игры.
// Всё случайное выводится из зерна рейса и номера станции, а принятые решения лежат в сохранении:
// перезагрузка возвращает ту же станцию, те же маршруты и ту же добычу.
import { meet } from './folk.js';
export const VER = 1;
export const hash = (...a) => { let h = 2166136261; for (const v of a) { const s = v + '|'; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } } h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return h >>> 0; };
export function dice(...a) {
  let s = hash(...a); const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const r = { f, i: (a, b) => a + Math.floor(f() * (b - a + 1)), u: (a, b) => a + f() * (b - a), ok: p => f() < p, pick: L => L[Math.floor(f() * L.length)], mix: L => { L = [...L]; for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; },
    by: (L, w) => { const W = L.map(w), t = W.reduce((a, b) => a + Math.max(0, b), 0); if (!(t > 0)) return L[0]; let q = f() * t; for (let i = 0; i < L.length; i++) { q -= Math.max(0, W[i]); if (q < 0) return L[i]; } return L[L.length - 1]; } }; return r;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- Типы остановок ----------
const two = (A, B) => r => `${r.pick(A)} ${r.pick(B)}`;
export const TYPES = {
  village: { n: 'Деревня', name: two(['Малые', 'Старые', 'Верхние', 'Сухие', 'Дальние', 'Кривые', 'Тихие', 'Горелые', 'Белые', 'Лесные'], ['Броды', 'Ключи', 'Выселки', 'Пруды', 'Горки', 'Дворы', 'Липы', 'Омуты', 'Ветлы', 'Колодцы']) },
  depot: { n: 'Депо', name: r => r.ok(.5) ? `Депо «${r.pick(['Северное', 'Узловое', 'Восточное', 'Кольцевое', 'Угольное', 'Резервное', 'Закатное', 'Паровозное'])}»` : `${r.pick(['Путевая база', 'Пост ремонта', 'Тяговая часть'])} ${r.i(11, 98)}` },
  works: { n: 'Промзона', name: r => `${r.pick(['Литейный', 'Трубный', 'Кирпичный', 'Насосный', 'Вагонный', 'Стекольный', 'Цементный', 'Моторный'])} завод ${r.pick(['«Прогресс»', '«Рубеж»', '«Маховик»', '«Молния»', '«Горн»', '«Опора»', '№ 6', '№ 14', '№ 31'])}` },
  cargo: { n: 'Грузовой терминал', name: r => `${r.pick(['Терминал', 'Грузовой двор', 'Контейнерная', 'Перевалка'])} ${r.pick(['«Юг»', '«Затон»', '«Север»', '«Причал»', '«Транзит»', '«Весы»', '7', '12', '19', '26'])}` },
  metro: { n: 'Тоннельная станция', name: r => r.ok(.6) ? `${r.pick(['Глубокая', 'Подгорная', 'Перегонная', 'Каменная', 'Гулкая', 'Нижняя', 'Слепая', 'Кварцевая'])}${r.ok(.35) ? '-' + r.i(2, 4) : ''}` : `Подземный пост ${r.i(12, 89)}` },
  city: { n: 'Заброшенный город', name: r => r.pick(['Туманогорск', 'Краснолинейск', 'Светломорье', 'Стальгорск', 'Полустанск', 'Новопутейск', 'Ветроград', 'Старомостье', 'Белопутье', 'Горноводск', 'Тихомирск', 'Рельсовск', 'Каменнополь', 'Заозёрский']) },
};
export const TIMES = { night: 'ночь', dusk: 'сумерки', dawn: 'рассвет', gray: 'пасмурный день' };
export const WX = { clear: 'без осадков', fog: 'густой туман', rain: 'дождь', snow: 'снегопад', storm: 'гроза' };
const LOOPS = { village: 'forest', depot: 'forest', works: 'city', cargo: 'city', metro: 'tunnel', city: 'city' };

// ---------- Чем направления отличаются друг от друга ----------
export const KINDS = {
  safe: { t: 'Тихая ветка', d: 'Безопаснее, но ресурсов мало' },
  risk: { t: 'Опасный участок', d: 'Опаснее, зато есть редкие детали' },
  signal: { t: 'Сигнал выживших', d: 'Кто-то передаёт координаты и просит помощи' },
  repair: { t: 'Ремонтная станция', d: 'Стенды и инструмент: поезд можно подлатать' },
  trade: { t: 'Торговец', d: 'Обмен деталей на топливо, лекарства и сведения' },
  wagon: { t: 'Брошенный вагон', d: 'На запасном пути стоит целый вагон' },
};
// Задания станций. p — характер: fight, look (исследование), calm. k — у каких направлений бывает. m — с какой ступени сложности
export const TASKS = {
  rescue: { n: 'Спасение человека', p: 'look', k: ['signal'], m: 0 },
  signal: { n: 'Источник сигнала', p: 'look', k: ['signal', 'safe'], m: 0 },
  power: { n: 'Восстановление питания', p: 'look', k: ['safe', 'risk', 'repair'], m: 0 },
  track: { n: 'Разблокировка путей', p: 'look', k: ['safe', 'risk'], m: 0 },
  cargo: { n: 'Поиск груза', p: 'look', k: ['safe', 'risk'], m: 0 },
  fix: { n: 'Ремонт оборудования', p: 'look', k: ['repair', 'safe'], m: 0 },
  defend: { n: 'Оборона запуска', p: 'fight', k: ['risk'], m: 1 },
  pump: { n: 'Перекачка топлива', p: 'fight', k: ['risk', 'safe'], m: 1 },
  nest: { n: 'Зачистка здания', p: 'fight', k: ['risk'], m: 0 },
  siren: { n: 'Воющая сирена', p: 'fight', k: ['risk'], m: 1 },
  quiet: { n: 'Тихий проход', p: 'look', k: ['risk'], m: 2 },
  hunt: { n: 'Погоня Смотрителя', p: 'fight', k: ['risk'], m: 3 },
  trader: { n: 'Торг', p: 'calm', k: ['trade'], m: 0 },
  camp: { n: 'Лагерь у костра', p: 'calm', k: ['safe', 'signal'], m: 0 },
  echo: { n: 'Пустая станция', p: 'calm', k: ['safe'], m: 0 },
  wagon: { n: 'Прицепка вагона', p: 'look', k: ['wagon'], m: 0 },
};
// Условия станции. Каждое меняет поведение игрока: где стрелять, когда заводить, сколько брать
export const COND = { pack: 'держатся стаями', echo: 'идут на выстрелы', keen: 'замечают издалека', rush: 'при запуске нападают разом', trap: 'у добычи засада', roam: 'бродят по всей станции', bare: 'патронов почти нет' };
export const cond = (nd, k) => !!nd.cond?.includes(k);
export const FOES = { w: 'Бродяги', r: 'Бегуны', l: 'Слухачи', p: 'Панцирники', k: 'Смотритель', z: 'Ползуны', g: 'Кочегары', s: 'Мазутники', f: 'Стылые', d: 'Дикторы' };

// ---------- Вагоны ----------
export const MAXW = 3;
export const WAGS = {
  work: { n: 'Мастерская', kg: .16, d: 'Деталь чинит на 40 % вместо 25. Из деталей можно делать патроны, аптечки и усиления второго уровня.' },
  store: { n: 'Склад', kg: .2, d: 'Бак больше на 3 канистры, запас патронов больше в полтора раза, аптечек помещается 6.' },
  med: { n: 'Медпункт', kg: .14, d: 'Раненые пассажиры выздоравливают в пути, а койка лечит на каждой станции. Раз в две остановки собирается аптечка.' },
  live: { n: 'Жилой', kg: .18, d: 'Ещё четыре места для пассажиров. В тепле люди не заболевают в дороге.' },
  guard: { n: 'Защитный', kg: .28, d: 'Поезд получает вдвое меньше повреждений, а при запуске двигателя с крыши стреляет турель.' },
};

// Усиления поезда в рейсе: [ключ, детали, редкие, название, что даёт, нужна ли мастерская]
export const RUPS = [
  ['radio', 4, 1, 'Дальняя антенна', 'На карте путей всегда три направления'],
  ['econ', 7, 2, 'Экономичные форсунки', 'Расход топлива меньше на пятую часть'],
  ['tank', 5, 1, 'Дополнительный бак', 'Помещается на две канистры больше'],
  ['plow', 6, 1, 'Путеочиститель', 'Завалы не страшны, корпус меньше изнашивается в дороге'],
  ['light', 3, 1, 'Прожектор на крыше', 'Освещает перрон, пока поезд стоит'],
  ['dmg', 8, 3, 'Усиленные патроны', 'Урон любого оружия выше на 20%', 1],
  ['vest', 8, 3, 'Бронежилет', 'Каждая рана легче на четверть', 1],
];
// ---------- Экономика ----------
export const has = (run, w) => run.wag.includes(w);
export const skill = (run, k) => run.pax.some(p => p.sk === k && !p.ill);
// Состав следующего перегона: прицепленный здесь вагон уже весит, хотя войти в него можно только со следующей остановки
export const consist = run => { const L = run.wag.filter((_, i) => i !== run.drop); if (run.hook) L.push(run.hook); return L.slice(0, MAXW); };
export const weight = run => consist(run).reduce((a, w) => a + WAGS[w].kg, 0);
export const tankCap = run => 5 + (has(run, 'store') ? 3 : 0) + (run.up.tank ? 2 : 0);
export const seats = run => 3 + (has(run, 'live') ? 4 : 0);
export const cost = (run, km) => { const c = Math.max(1, Math.round(km / 8 * (1 + weight(run)) * (1 - (run.up.econ ? .2 : 0) - (skill(run, 'stoker') ? .1 : 0)))); return c > 2 && skill(run, 'path') ? c - 1 : c; };
// Ступень сложности растёт до пятой и там останавливается: дальше меняются сочетания, а не цифры
export const tier = i => clamp(Math.floor((i - 1) / 3), 0, 5);

// ---------- Рейс ----------
export const newRun = (seed, first) => { const run = { v: VER, seed, idx: 0, km: 0, stops: 0, saved: 0, lost: 0, tank: 2, rare: 0, guns: ['pistol'], reads: [], hook: '', drop: -1, low: 0, up: {}, wag: [], pax: first ? [first] : [], met: first ? [first.id] : [], hist: [], names: [], plans: {}, pity: { signal: 0, trade: 0, repair: 0, wagon: 0 }, clock: 0, wx: 'clear', road: '', node: null, opts: [], way: null }; const r = dice(seed, 'first');
  const o = make(run, r, 1, { kind: 'safe', type: r.pick(['village', 'depot', 'cargo']), task: r.pick(['power', 'track', 'cargo']), risk: 1, loot: 2, km: 0 }); o.time = 'night'; o.wx = 'clear'; enter(run, o); return run; };
function make(run, r, i, q) {
  const t = tier(i), o = { ...q }, T = TASKS[o.task]; o.name = ''; for (let n = 0; n < 12; n++) { o.name = TYPES[o.type].name(r); if (!run.names.includes(o.name)) break; }
  o.loop = LOOPS[o.type]; const under = o.type === 'metro';
  // Время суток идёт вместе с дорогой: за рейс сменяются сумерки, ночь, рассвет и серый день
  const c = (run.clock + Math.round(o.km / 9) + r.i(0, 1)) % 8; o.time = under ? 'night' : ['dusk', 'night', 'night', 'night', 'dawn', 'gray', 'gray', 'dusk'][c]; o.ck = c;
  o.wx = under ? 'clear' : r.by(['clear', 'fog', 'rain', 'snow', 'storm'], w => ({ clear: 4, fog: 2.2, rain: 2, snow: 1.6, storm: t > 0 ? 1.2 : 0 }[w]) * (run.wx === w && w !== 'clear' ? .35 : 1)); if (o.wx === 'snow' && LOOPS[o.type] === 'forest') o.loop = 'snow';
  // Кто встретится: набор меняется от станции к станции, здоровье врагов не растёт никогда
  const calm = T.p === 'calm'; if (calm) o.risk = 0; const pool = ['w']; if (t >= 1 || o.risk > 1) pool.push('r'); if (t >= 2) pool.push('l'); if (t >= 3) pool.push('p'); let foes = [];
  if (o.risk > 0) { const n = Math.min(pool.length, o.risk > 1 ? 2 + (t > 3 || t > 2 && r.ok(.5) ? 1 : 0) : r.ok(.45) ? 2 : 1); foes = r.mix(pool).slice(0, n); if (t > 2 && o.risk > 1 && !foes.includes('r') && !foes.includes('l')) foes[foes.length - 1] = r.pick(['r', 'l']); if (o.task === 'quiet' && !foes.includes('l')) foes[0] = 'l'; if (o.task === 'hunt') foes = [...foes.filter(f => f !== 'p').slice(0, 1), 'k']; if (foes.every(f => f === 'l' || f === 'k')) foes.unshift('w');
    // Новые враги добавляются отдельным жребием, поэтому прежние станции выпадают так же, как раньше. Разных видов на остановке не больше трёх, не считая Смотрителя
    if (i > 2 && o.task !== 'hunt') { const x = dice(run.seed, 'foe', i, o.kind), Q = ['z', ...(i > 4 ? ['g', 's'] : []), ...(i > 7 ? ['f'] : []), ...(i > 10 ? ['d'] : [])].filter(f => o.task !== 'quiet' || f !== 'g' && f !== 'd'), W = f => (run.foe?.includes(f) ? .4 : 1.2) * (f === 'f' && o.wx === 'snow' ? 3 : 1); const put = () => { const f = x.by(Q, W); if (foes.includes(f)) return; const w = foes.indexOf('w'); if (foes.length < 3) foes.push(f); else foes[w >= 0 ? w : foes.length - 1] = f; }; if (x.ok([0, .5, .7, .85][o.risk])) { put(); if (o.risk > 1 && t > 2 && x.ok(.45)) put(); } } }
  // Чем дальше, тем больше условий сходится на одной станции: сложнее не толпа, а сочетание
  const nc = o.risk > 1 ? [0, 0, 1, 1, 2, 2][t] + (o.risk > 2 && i > 27 ? 1 : 0) : o.risk && t > 3 ? 1 : 0, soft = ['quiet', 'hunt'].includes(o.task); o.cond = r.mix(Object.keys(COND).filter(k => !(soft && (k === 'echo' || k === 'rush')) && !(o.task === 'siren' && k === 'echo'))).slice(0, nc);
  o.foes = foes; o.pow = o.task === 'power' ? 'task' : calm ? 'on' : r.by(['on', 'off'], w => w === 'on' ? 3 : o.risk); return o;
}
const recent = (run, k, n) => run.hist.slice(-n).map(h => h[k]);
// Два-три направления. Среди них всегда есть короткое и посильное; после тяжёлых станций — передышка
export function offers(run) {
  const i = run.idx + 1, r = dice(run.seed, 'way', i), t = tier(i), out = [], last = run.hist.slice(-2), tired = last.length > 1 && last.every(h => h.p > 1) || last.length && last[last.length - 1].p > 2;
  const types = new Set(), tasks = new Set(), nearT = recent(run, 'y', 2), nearK = recent(run, 't', 3), cap = tankCap(run);
  const type = () => { const L = Object.keys(TYPES).filter(y => !types.has(y) && y !== nearT[nearT.length - 1]), y = r.by(L, y => nearT.includes(y) ? .25 : run.hist.slice(-5).some(h => h.y === y) ? .8 : 1.6); types.add(y); return y; };
  const task = (kind, f = () => true) => { const all = Object.keys(TASKS).filter(k => TASKS[k].k.includes(kind) && TASKS[k].m <= t && f(k)); let L = all.filter(k => !tasks.has(k) && !nearK.includes(k)); if (!L.length) L = all.filter(k => !tasks.has(k) && k !== nearK[nearK.length - 1]); if (!L.length) L = all; const k = r.by(L, k => run.hist.slice(-8).some(h => h.t === k) ? .6 : 1.5); tasks.add(k); return k; };
  const add = (kind, q) => { const o = { kind, type: type(), ...q }; o.task ||= task(kind); while (o.km > 7 && cost(run, o.km) > cap) o.km--; out.push(make(run, r, i, o)); };
  // Тихая ветка
  const lowPace = run.hist.slice(-1).some(h => TASKS[h.t].p === 'calm'); add('safe', { km: r.i(6, 11), risk: tired ? r.i(0, 1) : 1, loot: 1, task: task('safe', k => tired ? TASKS[k].p !== 'fight' : !(lowPace && TASKS[k].p === 'calm')) });
  // Опасный участок. Подряд более двух тяжёлых не предлагаем: вместо него будет особое направление
  const hard = !(tired && last.length > 1) && i > 1; if (hard) add('risk', { km: r.i(13, 26), risk: t > 1 && r.ok(.45) ? 3 : 2, loot: 3 });
  // Особое направление: чем дольше не выпадало, тем вероятнее
  const P = run.pity, full = run.pax.length >= seats(run), last1 = nearK[nearK.length - 1], sp = ['signal', 'trade', 'repair', 'wagon'].filter(k => run.hist[run.hist.length - 1]?.k !== k && Object.keys(TASKS).some(q => TASKS[q].k.includes(k) && TASKS[q].m <= t && !tasks.has(q) && q !== last1)), w = k => (.4 + P[k]) * (k === 'signal' ? (full ? .5 : 1.3) : k === 'wagon' ? (run.wag.length >= MAXW ? .25 : i < 3 ? 0 : 1.2) : k === 'trade' ? (i < 3 ? .2 : 1) : (run.low ? 2 : .8));
  if (out.length < 2 || skill(run, 'radio') || run.up.radio || i < 5 || r.ok(.72)) { const k = i === 2 ? 'signal' : i === 3 && !run.wag.length ? 'wagon' : r.by(sp, w); add(k, { km: r.i(9, 18), risk: k === 'trade' ? 0 : tired ? 1 : r.i(1, 2), loot: 2, wt: k === 'wagon' ? r.by(Object.keys(WAGS), x => run.wag.includes(x) ? 0 : 1) : undefined, ...(k === 'signal' ? { task: i === 2 || !full && last1 !== 'rescue' && r.ok(.7) ? 'rescue' : task('signal') } : {}) }); }
  if (out.length > 2 && out[2].task === 'rescue' && full && run.hist.slice(-1).some(h => h.t === 'rescue')) out.pop();
  out.forEach((o, k) => { o.n = k; }); return out;
}
// Сколько канистр положить на станции: хватит хотя бы на ближайший перегон, даже если прицепить ещё вагон
export function cansFor(run) { const c = run.opts.map(o => cost(run, o.km)), lo = Math.min(...c), hi = Math.max(...c), n = run.node; return clamp(Math.max(lo - run.tank + 1, hi - run.tank, n.loot > 1 ? 2 : 1), 1, 5); }
export function enter(run, o) {
  run.idx++; run.node = { ...o, i: run.idx, seed: hash(run.seed, 'st', run.idx, o.n || 0), salt: -1 }; const pr = dice(run.node.seed, 'pl'), lp = run.plans[o.type]; run.node.plan = run.plans[o.type] = lp == null ? pr.i(0, 2) : (lp + pr.i(1, 2)) % 3; run.clock = o.ck || 0; run.wx = o.wx; run.names = [...run.names, o.name].slice(-24); run.hist = [...run.hist, { y: o.type, t: o.task, k: o.kind, p: o.risk }].slice(-10);
  for (const k in run.pity) run.pity[k] = o.kind === k ? 0 : run.pity[k] + .35; // Что и для какого оружия лежит на станции, решается при въезде: от снаряжения внутри станции раскладка не зависит
  const G = run.guns, nx = ['shotgun', 'smg', 'rifle'].find(g => !G.includes(g)), at = { shotgun: 2, smg: 5, rifle: 9 }[nx]; run.node.arm = [...G]; // оружие, для которого кладём патроны
  run.node.gun = nx && run.idx >= at && (o.loot > 1 || run.idx > at + 1) ? nx : '';
  if (['rescue', 'signal', 'camp'].includes(o.task)) run.node.guest = meet(run, dice(run.node.seed, 'who'));
  // Записки не повторяются, пока не кончатся
  { const r = dice(run.node.seed, 'lore'), n = 28, L = [...Array(n).keys()].filter(i => !run.reads.includes(i)); run.node.lore = r.ok(.75) ? r.pick(L.length ? L : [...Array(n).keys()]) : null; if (run.node.lore != null) run.reads = [...run.reads, run.node.lore].slice(-22); }
  run.foe = o.foes.filter(f => 'zgsfd'.includes(f)); run.way = null; run.opts = offers(run); run.node.cans = cansFor(run); return run;
}
// Отправление: топливо списано, станция выбрана. Километры и остановка засчитываются по прибытии
export function depart(run) { const o = run.opts[run.way]; if (!o) return null; run.tank = Math.max(0, run.tank - cost(run, o.km)); run.wag = consist(run); run.hook = ''; run.drop = -1; return enter(run, o); }
export const need = run => { const L = run.way == null ? run.opts : [run.opts[run.way]]; return Math.min(...L.map(o => cost(run, o.km))); };
export const keyOf = (run, salt = run.node.salt) => [run.v, run.seed, run.idx, run.node.seed, run.node.type, run.node.task, salt, run.wag.join('.')].join(':');

// Что лежит на станции: количество по уровню добычи. Редкие детали — только там, где рискованно или обещано
export function loot(nd, r) {
  const L = nd.loot, t = tier(nd.i || 1), n = (a, b) => r.i(a, b), o = { ammo: L > 1 ? n(3, 4) : n(2, 3), alt: L > 1 ? n(2, 3) : 1, med: L > 1 ? n(1, 2) : r.ok(.6) ? 1 : 0, part: [0, 2, 3, 4][L] + (r.ok(.4) ? 1 : 0), rare: L > 2 ? n(1, 2) : L > 1 && r.ok(.25) ? 1 : 0, flares: r.ok(.3) ? 1 : 0, note: r.ok(.7) ? 1 : 0 }; if (nd.risk > 2) { o.ammo++; o.med++; } if (t > 2) o.ammo--; if (cond(nd, 'bare')) { o.ammo = 1; o.alt = Math.max(0, o.alt - 1); o.part++; } return o;
}
// Чем дальше, тем реже простые бродяги. Кого расставить: общий вес ограничен, поэтому двадцатая станция отличается составом, а не толпой
export function squad(nd, i, r) {
  const t = tier(i), W = { w: 1, r: 1.4, l: 1.5, p: 2.2, z: 1.2, g: 1.5, s: 1.6, f: 1.8, d: 1.7 }, F = nd.foes.filter(f => f !== 'k'); if (!F.length || !nd.risk) return []; let b = [0, 2, 4, 5.6][nd.risk] + Math.min(1.6, t * .4) - (cond(nd, 'trap') ? 1.6 : 0); const H = { w: Math.max(.6, 3 - .5 * t), r: 2, l: 1.5 + .15 * t, p: .8 + .15 * t, z: 1.7, g: 1.3, s: 1.3, f: 1.1, d: 1 }; const out = [], cap = nd.risk > 2 ? 7 : nd.risk > 1 ? 6 : 3; let p = 0;
  while (b > .8 && out.length < cap) { const L = F.filter(f => W[f] <= b + .3 && !(f === 'p' && p >= 2) && !(f === 'd' && out.includes('d')) && !('gsf'.includes(f) && out.filter(q => q === f).length > 1)); if (!L.length) break; const f = r.by(L, f => H[f]); if (f === 'p') p++; out.push(f); b -= W[f]; } return out;
}
export function waves(nd, i, r) {
  const t = tier(i), F = nd.foes.filter(f => f !== 'k' && f !== 'l'), n = nd.risk ? Math.min(7, [0, 2, 4, 5][nd.risk] + (nd.task === 'defend' ? 2 : 0) + (t > 2 ? 1 : 0)) : 0; if (!F.length) F.push('w'); const out = []; let p = 0, at = 0;
  // Число нападающих то же, но дальше по дороге они приходят по двое и по трое с разных сторон
  const g = n ? Math.min(3, (nd.risk > 1 && t > 2 ? 2 : 1) + (cond(nd, 'rush') ? 1 : 0)) : 1, m = Math.ceil(n / g);
  for (let k = 0; k < n; k++) { let f = r.by(F, f => ({ w: Math.max(.8, 3 - .5 * t), r: 2, p: .7, z: 1.5, g: 1.1, s: 1, f: .8, d: .5 }[f])); if ((f === 'p' || f === 'd') && p++) f = 'w'; if (k % g === 0) at = Math.round(6 + k / g * 78 / m + r.i(0, 5)); else at++; out.push([at, f]); } return out;
}
