// Жетоны: деньги, которые зарабатываются только в игре. Настоящие деньги нигде не используются.
// Кошелёк лежит на устройстве игрока отдельно от сохранений: поражение, новая игра и чужая комната его не трогают.
// Платят на рубежах: станция рейса пройдена, глава закончена. У каждой выплаты свой номер, второй раз она не засчитывается
import { store } from './game.js';
import { GOODS, paid } from './looks.js';
const KEY = 'last-wagon-wallet', START = 120, N = (v, b) => Math.max(0, Math.min(b, Math.round(+v) || 0));
export const wallet = { m: START, own: [], ids: [], ch: [], all: 0 };
export function loadWallet() {
  try { const o = JSON.parse(store.get(KEY) || 'null'); if (o && o.v === 1) { wallet.m = N(o.m, 1e6); wallet.all = N(o.all, 1e7); wallet.own = GOODS.map(g => g.id).filter(id => (o.own || []).includes(id)); wallet.ids = (o.ids || []).filter(s => typeof s === 'string').slice(-80); wallet.ch = (o.ch || []).filter(n => n > 0 && n < 9); } } catch { }
  return wallet;
}
const save = () => store.set(KEY, JSON.stringify({ v: 1, ...wallet }));
export const has = id => wallet.own.includes(id);
export const mine = (k, v) => !paid(k, v) || has(k + v);
// Покупка: true — вещь теперь у игрока. Второй раз та же вещь не продаётся
export function buy(id) { const g = GOODS.find(g => g.id === id); if (!g || has(id) || wallet.m < g.p) return false; wallet.m -= g.p; wallet.own.push(id); save(); return true; }
// Сколько платят. o — итог рубежа, его же хозяин комнаты рассылает остальным: { id, ch } — глава, { id, idx } — станция рейса
export function count(o, seen = wallet.ch) {
  const L = [], add = (t, v) => v > 0 && L.push([t, v]), ch = N(o.ch, 8), idx = N(o.idx, 1e5);
  if (ch) { const again = seen.includes(ch); add(ch > 7 ? 'Скрытая остановка' : 'Глава ' + ch, again ? 50 : 120); add('Локации', N(o.loc, 4) * 25); if (o.end) add('Финал', again ? 80 : 250); } else { add('Станция', 40); if (o.hard) add('Трудные условия', 15); if (idx && idx % 5 === 0) add('Каждая пятая', 50); }
  add('Враги', N(o.dead, ch ? 60 : 25) * 2); add('Находки', N(o.got, ch ? 60 : 25)); return L;
}
export function earn(o) {
  const id = String(o?.id || '').slice(0, 40); if (!id || wallet.ids.includes(id)) return null; const L = count(o), sum = L.reduce((a, l) => a + l[1], 0); wallet.ids = [...wallet.ids, id].slice(-80); if (o.ch && !wallet.ch.includes(+o.ch)) wallet.ch.push(+o.ch); wallet.m = Math.min(1e6, wallet.m + sum); wallet.all += sum; save(); return { sum, L };
}
export const coins = n => { const d = n % 10, h = n % 100; return `${n} ${d === 1 && h !== 11 ? 'жетон' : d > 1 && d < 5 && (h < 12 || h > 14) ? 'жетона' : 'жетонов'}`; };
