// Внешность игрока: списки вариантов и цветов. По сети и в сохранение идёт только короткий код из номеров.
// На характеристики внешность не влияет. Новые варианты добавляются в конец списков: старые коды остаются верными.
export const SKINS = [[.8, .61, .5], [.93, .77, .67], [.86, .68, .57], [.72, .53, .4], [.58, .41, .3], [.43, .3, .22], [.31, .21, .16]];
export const HAIRS = [[.3, .22, .16], [.13, .11, .11], [.5, .32, .18], [.56, .27, .15], [.8, .63, .36], [.74, .73, .71], [.36, .12, .12], [.22, .34, .5]];
export const DYES = [[.36, .43, .47], [.2, .25, .36], [.24, .26, .3], [.16, .16, .18], [.33, .39, .25], [.5, .43, .31], [.62, .47, .24], [.6, .2, .17], [.72, .38, .14], [.27, .46, .46], [.44, .3, .5], [.78, .76, .7]];
export const HIDES = [[.19, .15, .13], [.42, .26, .17], [.11, .11, .12], [.56, .43, .28], [.35, .16, .13], [.7, .69, .66]];
// Поле кода: [ключ, название, варианты или палитра]
export const PARTS = [
  ['face', 'Лицо', ['Спокойное', 'Мягкое', 'С бородой', 'С усами', 'Острое', 'Широкое']],
  ['skin', 'Оттенок кожи', SKINS],
  ['hair', 'Причёска', ['Короткая', 'Ёжик', 'Каре', 'Хвост', 'Кудри', 'Без волос']],
  ['hairC', 'Цвет волос', HAIRS],
  ['coat', 'Куртка', ['Форменная', 'Ватник', 'Толстовка', 'Длинное пальто', 'Жилет']],
  ['coatC', 'Цвет куртки', DYES],
  ['legs', 'Штаны', ['Прямые', 'С карманами', 'Широкие']],
  ['legsC', 'Цвет штанов', DYES],
  ['boot', 'Обувь', ['Ботинки', 'Сапоги', 'Кеды']],
  ['bootC', 'Цвет обуви', HIDES],
  ['hat', 'Головной убор', ['Нет', 'Фуражка', 'Вязаная шапка', 'Ушанка', 'Кепка', 'Каска']],
  ['hatC', 'Цвет убора', DYES],
  ['acc', 'Аксессуар', ['Нет', 'Очки', 'Шарф', 'Рюкзак', 'Наушники', 'Значок и фонарик']],
];
export const isTint = p => Array.isArray(p[2][0]);
export const BASE = '0000000200100';
// Код читается с проверкой: чужое устройство могло прислать что угодно
export function decode(code) { const s = typeof code === 'string' ? code : '', o = {}; PARTS.forEach(([k, , L], i) => { const v = parseInt(s[i], 36); o[k] = v >= 0 && v < L.length ? v : parseInt(BASE[i], 36); }); return o; }
export const encode = o => PARTS.map(([k, , L]) => Math.max(0, Math.min(L.length - 1, o[k] | 0)).toString(36)).join('');
export const tidy = code => encode(decode(code));
export const random = () => encode(Object.fromEntries(PARTS.map(([k, , L]) => [k, Math.random() * L.length | 0])));
export const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
// Цвета рук и рукавов от первого лица
export const sleeves = code => { const o = decode(code), c = DYES[o.coatC], s = SKINS[o.skin]; return { skin: s, coat: o.coat === 4 ? c.map(v => Math.min(1, v * .55 + .3)) : c, plain: o.coatC === 0 && o.coat !== 4 }; };
// Портрет для списка игроков: рисуется только из проверенных номеров, чужой текст сюда не попадает
export function portrait(code) {
  const o = decode(code), c = a => `rgb(${a.map(v => Math.round(Math.pow(v, .8) * 255)).join()})`, sk = c(SKINS[o.skin]), h = c(HAIRS[o.hairC]), ct = c(DYES[o.coatC]), ht = c(DYES[o.hatC]), dk = c(DYES[o.coatC].map(v => v * .6));
  const hair = ['<path d="M13 17q-1-10 11-10t11 10l-3-4q-8 2-16 0z"/>', '<path d="M14 15q1-7 10-7t10 7q-10-3-20 0z"/>', '<path d="M12 26q-2-19 12-19t12 19l-4 1 1-13q-9 2-18 0l1 13z"/>', '<path d="M13 17q-1-10 11-10t11 10l-3-4q-8 2-16 0zM33 12q6 3 4 13l-3-2q1-6-2-9z"/>', '<path d="M12 18q-3-4 1-7 1-5 7-4 5-3 8 1 6-1 6 5 4 3 1 6l-3-5q-8 2-16 0z"/>', ''][o.hair], hat = ['', '<path d="M12 13q12-5 24 0l1-5q-13-6-26 0zM11 14h26l-1 2.500H12z"/>', '<path d="M12 15q0-10 12-10t12 10zM11 13h26v4H11z"/>', '<path d="M11 14q1-9 13-9t13 9v3H11zM10 14h5v11h-3zM38 14h-5v11h3z"/>', '<path d="M13 14q1-8 12-8 10 0 10 8H9q0-2 4-2z"/>', '<path d="M12 14q0-9 12-9t12 9zM10 13h28v3H10z"/>'][o.hat];
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke="none"><path fill="${ct}" d="M6 48q0-14 12-15h12q12 1 12 15z"/><path fill="${dk}" d="M18 33l6 7 6-7-1 15H19z"/><path fill="${sk}" d="M20 27h8v7l-4 4-4-4z"/><ellipse cx="24" cy="20" rx="${o.face === 5 ? 10.5 : o.face === 4 ? 8.6 : 9.500}" ry="11" fill="${sk}"/><g fill="${h}">${hair}${o.face === 2 ? '<path d="M15 21q1 11 9 11t9-11q-2 5-5 4h-8q-3 1-5-4z"/>' : o.face === 3 ? '<path d="M19 25q5-3 10 0v2q-5-2-10 0z"/>' : ''}</g><g fill="${ht}">${hat}</g><path fill="#14191b" d="M19 19h2.500v2.500H19zM26.500 19H29v2.500h-2.500z"/>${o.acc === 1 ? '<path fill="none" stroke="#14191b" stroke-width="1.300" d="M17 18h6v4.500h-6zM25 18h6v4.500h-6zM23 20h2"/>' : o.acc === 2 ? `<path fill="${ht}" d="M16 32q8 5 16 0l1 4q-9 5-18 0z"/>` : ''}</g></svg>`;
}
