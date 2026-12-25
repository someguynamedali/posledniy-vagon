// Профили графики. Каждое число здесь меняет настоящую нагрузку: движок читает эту таблицу, а не название профиля.
//   h, hMin — высота внутреннего кадра 3D в пикселях и нижняя граница автоматического разрешения (интерфейс всегда в полном)
//   view    — предел дальности, м (0 — только туман станции); у предела туман быстро густеет, обрыва не видно
//   near, base, far — радиусы: ближняя мелочь (множитель), гладкое освещение стен, самые простые модели
//   train   — множитель base и far для поезда, а из вагона — и для станции за окном
//   seg, rough — шаг сетки для света, м: вблизи и вдали; hq, hmin — подробность ближних моделей и порог мелочи
//   simple  — лёгкий шейдер: туман, ореол фонаря и контровой свет считаются в вершинах, расчёт в половинной точности
//   gun     — блик на оружии; pts — вспышки и подвижный свет; body — дальности упрощения тел, м;
//   crowd — сколько фигур одновременно могут быть самыми подробными, если вплотную собралась толпа
export const PROFILES = {
  vlow: { name: 'Очень низкое', h: 320, hMin: 220, view: 30, near: .42, base: 7, far: 11, train: .45, seg: 1.25, rough: 2.6, hq: .7, hmin: .05, simple: 1, gun: 0, pts: 0, body: [4.5, 9], crowd: 2, en: 4, fx: 0, parts: 30, mist: 10, shadow: 0, glow: .2, motes: 0, sign: .5, grade: 0, glass: 0, panes: 0, voices: 10, item: 16, tex: 1 },
  low: { name: 'Низкое', h: 400, hMin: 280, view: 42, near: .55, base: 8.5, far: 13, train: .6, seg: 1, rough: 2.2, hq: 1, hmin: 0, simple: 1, gun: 1, pts: 0, body: [6, 12], crowd: 3, en: 4, fx: 0, parts: 50, mist: 24, shadow: 1, glow: .3, motes: 90, sign: .75, grade: 0, glass: 0, panes: 1, voices: 14, item: 20, tex: 1 },
  med: { name: 'Среднее', h: 560, hMin: 360, view: 0, near: .85, base: 11, far: 18, train: 1, seg: .85, rough: 1.8, hq: 1, hmin: 0, simple: 0, gun: 1, pts: 1, body: [8.5, 17], crowd: 5, en: 5, fx: 1, parts: 90, mist: 56, shadow: 1, glow: .5, motes: 220, sign: 1, grade: 1, glass: 1, panes: 1, voices: 22, item: 30, tex: 1 },
  high: { name: 'Высокое', h: 900, hMin: 540, view: 0, near: 1.25, base: 16, far: 26, train: 1, seg: .85, rough: 1.8, hq: 1, hmin: 0, simple: 0, gun: 1, pts: 1, body: [12, 24], crowd: 99, en: 5, fx: 2, parts: 90, mist: 56, shadow: 1, glow: .5, motes: 220, sign: 1, grade: 1, glass: 1, panes: 1, voices: 28, item: 45, tex: 1 },
};
export const ORDER = ['vlow', 'low', 'med', 'high'];
export const Q = { id: 'med', ...PROFILES.med }; // действующий профиль
export const useProfile = id => Object.assign(Q, PROFILES[id], { id });
