// Общие детали локаций внутри глав: комнаты, двери-переходы, шкафы с рубильниками, доски с текстом.
import * as THREE from 'three';
export const p = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
export const RAD = { voice: 205 };
export const SUB = { noTrain: true, need: 0, cans: [], wavePts: [], notes: {}, spawns: {}, items: {}, locks: {}, faulty: [], objectives: () => [] };
export const vis = (g, k, on) => { const d = g.level.dyn[k]; if (d) d.mesh.visible = !!on; };
// mt — отделка стен. Комната: стороны n (z0), s (z1), w (x0), e (x1) — список проёмов [от, до, верх, низ] или 0, если стену строит сосед
export function room(K, name, x0, z0, x1, z1, o = {}) {
  const { st, M, wall, floor, ceil, frame, zone } = K, h = o.h || 3.2, w = { mat: M.concrete, tint: [.62, .62, .6], wain: [.36, .4, .42], wh: 1.2, t: .26, ...o.mt }; if (name) st.use(name);
  if (o.fl !== 0) floor(o.fl?.[0] ?? M.floor, o.fl?.[1] || [.6, .62, .6], x0, z0, x1, z1, o.y ?? .002); if (o.ce !== 0) ceil(o.ce?.[0] ?? M.concrete, o.ce?.[1] || [.46, .47, .47], x0, z0, x1, z1, h);
  for (const [k, ax, c, a, b] of [['n', 'x', z0, x0, x1], ['s', 'x', z1, x0, x1], ['w', 'z', x0, z0, z1], ['e', 'z', x1, z0, z1]]) { if (o[k] === 0) continue; const ops = (o[k] || []).map(v => [v[0], v[1], v[3] || 0, v[2] || 2.2]); wall(ax, c, a, b, h, ops, w); for (const v of ops) if (v[3] < h - .05 && !v[2]) frame(ax, c, v[0], v[1], v[3]); }
  zone(x0, z0, x1, z1, { y: h, kind: 'in', hum: .7, ...o.z });
}
// Облицовка чужой стены со стороны комнаты: x — грань, dir — куда смотрит
export function skin(K, x, dir, z0, z1, h, mat, tint, wain, wh = 1.2) { const { st } = K, a = Math.min(x, x + dir * .02), b = Math.max(x, x + dir * .02); st.box(mat, tint, a, wh, z0, b, h, z1); st.box(mat, wain, Math.min(x, x + dir * .03), 0, z0, Math.max(x, x + dir * .03), wh, z1); }
// Закрытая дверь-переход на глухой стене: за ней другая локация. dir — куда она смотрит
export function exit(K, axis, k, a, b, dir, text, o = {}) {
  const { st, M, DARK, STEEL, S, sign } = K, h = o.h || 2.2, t = o.tint || [.36, .46, .42], c = (a + b) / 2, w = b - a, X = axis === 'x', f = k + dir * .15;
  const q = (m, tint, u, y, v, W, H, D, r = .012) => X ? st.bbox(m, tint, u, y, f + dir * v, W, H, D, r) : st.bbox(m, tint, f + dir * v, y, u, D, H, W, r);
  for (const s of [-1, 1]) q(M.steel, [.4, .42, .42], c + s * (w / 2 + .07), h / 2, 0, .14, h, .16); q(M.steel, [.4, .42, .42], c, h + .07, 0, w + .28, .14, .16); q(M.metal, t, c, h / 2, 0, w, h, .06); q(M.metal, t.map(v => v * .82), c, h * .27, .035, w - .3, h * .34, .02); q(M.metal, t.map(v => v * .82), c, h * .73, .035, w - .3, h * .34, .02); q(M.hazard, [1, 1, 1], c, h * .5, .036, w, .12, .012, .004); q(M.steel, [.8, .72, .4], c + w * .36, 1.02, .07, .05, .3, .05); q(M.steel, DARK, c - w / 2 + .05, h * .8, .05, .05, .22, .05); q(M.steel, DARK, c - w / 2 + .05, h * .2, .05, .05, .22, .05);
  if (text) sign(S(text, { bg: o.bg || '#22563f', size: 34 }), axis, k + dir * .16, c, h + .36, o.sh || .3, dir);
}
// Рычаг: face — куда смотрит щит (n, s, e, w). Ход задаёт swing()
export function lever(K, id, face, x, y, z, tint = K.RED) {
  const X = face === 'n' || face === 's', s = face === 's' || face === 'e' ? 1 : -1, { M, STEEL } = K;
  K.dyn(id, q => { const at = (v, u, w) => X ? [u, w, v * s] : [v * s, w, u]; q.cyl(M.steel, STEEL, ...(X ? [-.06, 0, .03 * s] : [.03 * s, 0, -.06]), .045, .12, { axis: X ? 'x' : 'z', seg: 9 }); q.tube(M.steel, [.7, .7, .68], [at(.03, 0, 0), at(.12, 0, .3)], .02, { seg: 7 }); q.ball(M.paint, tint, ...at(.125, 0, .33), .05, .05, .05, { seg: 9, rows: 6 }); }, x, y, z, { sw: X ? 'x' : 'z', sg: X ? s : -s, px: X ? 0 : s * .4, pz: X ? s * .4 : 0 });
}
export function swing(g, id, on, dt, k = 6) { const d = g.level.dyn[id], t = on ? 2.3 * d.sg : 0; d.mesh.rotation[d.sw] += (t - d.mesh.rotation[d.sw]) * Math.min(1, dt * k); }
export const bulb = (K, id, x, y, z, c, r = .06, em = 2.6) => K.dyn(id, q => q.ball(K.M.white, c, 0, 0, 0, r, r, r * .8, { seg: 9, rows: 6, em }), x, y, z);
// Шкаф на стене: корпус, табличка, рычаг id, лампы id+'g' и id+'r'
export function cab(K, id, face, x, z, text, o = {}) {
  const { box, st, M, DARK, S, sign } = K, X = face === 'n' || face === 's', s = face === 's' || face === 'e' ? 1 : -1, w = o.w || 1, h = o.h || 1.5, d = o.d || .28, y = o.y ?? .55, t = o.tint || [.4, .48, .46], fx = X ? x : x + s * d, fz = X ? z + s * d : z;
  X ? box(M.metal, t, x - w / 2, y, Math.min(z, fz), x + w / 2, y + h, Math.max(z, fz)) : box(M.metal, t, Math.min(x, fx), y, z - w / 2, Math.max(x, fx), y + h, z + w / 2);
  const f = (u, v, W, H, D, m, c) => X ? st.cbox(m, c, x + u, v, fz + s * D / 2, W, H, D) : st.cbox(m, c, fx + s * D / 2, v, z + u, D, H, W); f(0, y + h * .42, w * .8, h * .62, .02, M.metal, t.map(v => v * .8)); f(0, y + h * .42, .16, .44, .05, M.metal, DARK);
  if (text) sign(S(text, { bg: o.bg || '#1d3b5c', fg: o.fg, size: o.size || 32 }), X ? 'x' : 'z', X ? fz + s * .014 : fx + s * .014, X ? x : z, y + h - .17, o.sh || .22, s);
  if (id) { const q = u => X ? [x + u, y + h * .42, fz + s * .05] : [fx + s * .05, y + h * .42, z + u]; lever(K, id, face, ...q(0), o.knob); if (o.lamp !== 0) { const c = q(w * .3); bulb(K, id + 'g', c[0], c[1] + .22, c[2], [.35, 1, .5]); bulb(K, id + 'r', c[0], c[1] + .22, c[2], [1, .25, .15]); } }
  if (X) K.st.tube(M.leather, [.1, .1, .11], [[x, y + h, z + s * .12], [x, Math.min(o.top || 3.1, y + h + 1), z + s * .1]], .04, { seg: 6 }); else K.st.tube(M.leather, [.1, .1, .11], [[x + s * .12, y + h, z], [x + s * .1, Math.min(o.top || 3.1, y + h + 1), z]], .04, { seg: 6 });
}
export const lampOf = (g, id, on) => { vis(g, id + 'g', on); vis(g, id + 'r', !on); };
// Доска с инструкцией
export function board(K, axis, k, a, y, h, dir, title, lines, o = {}) {
  const W = o.W || 340, H = o.H || 60 + lines.length * 29; K.sign(K.at.draw(W, H, (g, w, q) => { g.fillStyle = o.bg || '#d8d2bf'; g.fillRect(0, 0, w, q); g.strokeStyle = o.c || '#1d3b5c'; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, q - 8); g.fillStyle = o.c || '#1d3b5c'; g.font = '700 24px Arial'; g.fillText(title, 20, 36); g.font = '700 19px Arial'; lines.forEach((t, i) => { g.fillStyle = t[0] === '!' ? '#a8321f' : '#1d1a16'; g.fillText(t.replace(/^!/, ''), 20, 70 + i * 28); }); }), axis, k, a, y, h, dir);
}
// Шум, который отвлекает: звонок, динамик, сирена
export function lure(g, x, z, r, t = 6) { g.source(x, z); for (const e of g.enemies) if (e.alive && !e.def.boss && Math.hypot(e.x - x, e.z - z) < r) { if (e.def.blind) { e.hear(x, z); e.lureT = t; } else if (e.state === 'idle' || e.state === 'search') e.lure(x, z, t); } }
// Враги на местах с начала локации
export const seed = (g, ids) => { for (const k of ids) if (!g.S.spawned.includes(k)) g.S.spawned.push(k); };
export const calm = g => g.S.G.dec.slu === 'otboy';
