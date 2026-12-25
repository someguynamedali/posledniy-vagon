// Щели, куда игрок протиснется, а враги и попутчики нет: между домом и оградой, за столом у двери. Безопасных нор на станции
// быть не должно, поэтому вход в каждую закрывается досками. Ищем заливкой: сетка .1 м (игрок) против сетки .5 м (враги).
import { Nav } from '../level.js';
import { TRAIN } from './put.js';
import { pace } from '../pace.js';
const { min, max, floor: fl, ceil } = Math, C = .1, R = .295, D = .8;

export async function gaps(cols, b, from = [-20.9, 7.4]) {
  const nav = new Nav(cols, b), f = nav.field(...from), x0 = b.x0 - .6, z0 = b.z0 - .6, w = ceil((b.x1 - b.x0 + 1.2) / C), h = ceil((b.z1 - b.z0 + 1.2) / C), free = new Uint8Array(w * h).fill(1), near = new Uint8Array(w * h);
  const I = x => fl((x - x0) / C), J = z => fl((z - z0) / C), X = i => x0 + (i + .5) * C, Z = j => z0 + (j + .5) * C;
  for (const c of cols) { if (!c.on || c.y0 > 1.5 || c.y1 < .2) continue; const i0 = max(0, I(c.x0 - R)), i1 = min(w - 1, I(c.x1 + R) + 1), j0 = max(0, J(c.z0 - R)), j1 = min(h - 1, J(c.z1 + R) + 1); for (let j = j0; j <= j1; j++) { const z = Z(j), dz = max(c.z0 - z, 0, z - c.z1); if (dz >= R) continue; for (let i = i0; i <= i1; i++) { const x = X(i), dx = max(c.x0 - x, 0, x - c.x1); if (dx * dx + dz * dz < R * R) free[j * w + i] = 0; } } }
  await pace.gap();
  for (let j = 0; j < nav.h; j++) for (let i = 0; i < nav.w;) { if (f[j * nav.w + i] < 0) { i++; continue; } let e = i; while (e + 1 < nav.w && f[j * nav.w + e + 1] >= 0) e++; const a = max(0, I(nav.ox + (i + .5) * .5 - D)), q = min(w - 1, I(nav.ox + (e + .5) * .5 + D)), z = nav.oz + (j + .5) * .5; for (let k = max(0, J(z - D)); k <= min(h - 1, J(z + D)); k++) near.fill(1, k * w + a, k * w + q + 1); i = e + 1; }
  await pace.gap();
  // Заливка по местам рядом с проходами; первая клетка дальше от них — горловина щели
  const seen = new Uint8Array(w * h), q = new Int32Array(w * h), out = []; let n = 0; const s = J(from[1]) * w + I(from[0]), M = []; if (!free[s]) return out; q[n++] = s; seen[s] = 1;
  const step = (k, go) => { const i = k % w; if (i) go(k - 1); if (i < w - 1) go(k + 1); if (k >= w) go(k - w); if (k + w < seen.length) go(k + w); };
  const spread = a => { if (seen[a] || !free[a]) return; seen[a] = 1; if (near[a]) q[n++] = a; else M.push(a); }; for (let c = 1; n; c++) { step(q[--n], spread); if (!(c & 4095)) await pace.gap(); }
  const mouth = new Set(M); while (mouth.size) { const [k0] = mouth, g = [k0]; mouth.delete(k0); for (let i = 0; i < g.length; i++) for (const a of [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1]) if (mouth.delete(g[i] + a)) g.push(g[i] + a);
    let area = g.length; n = 0; for (const k of g) q[n++] = k; while (n && area < 6000) step(q[--n], a => { if (seen[a] || !free[a] || near[a]) return; seen[a] = 1; area++; q[n++] = a; });
    await pace.gap(); if (area < 14) continue; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const k of g) { const x = X(k % w), z = Z(fl(k / w)); a0 = min(a0, x); a1 = max(a1, x); b0 = min(b0, z); b1 = max(b1, z); } out.push({ x0: a0, x1: a1, z0: b0, z1: b1, area: area * C * C }); }
  return out;
}

export async function seal(S, K, ch) {
  const { st, M } = K, { nd } = S, wood = ['village', 'depot', 'city'].includes(nd.type), T = wood ? [[.5, .42, .33], [.44, .37, .3], [.56, .46, .34]] : [[.46, .48, .48], [.4, .42, .43], [.5, .46, .36]]; const out = []; st.use('main');
  for (let pass = 0; pass < 3; pass++) { const L = await gaps([...K.raw.cols, TRAIN], ch.bounds); if (!L.length) break; for (const g of L) { const n = out.push([(g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2]); const ex = g.x1 - g.x0, ez = g.z1 - g.z0, e = .34;
    if (min(ex, ez) > .3) { const a = [g.x0 - .28, g.z0 - .28, g.x1 + .28, g.z1 + .28]; K.col(a[0], 0, a[1], a[2], 1, a[3], { occ: false }); const cx = (a[0] + a[2]) / 2, cz = (a[1] + a[3]) / 2, W = a[2] - a[0], Q = a[3] - a[1]; K.lod(() => { for (let i = 0; i < 4; i++) st.bbox(wood ? M.wood : M.metal, r2(T, i), cx + (i % 2 ? .06 : -.05), .13 + i * .22, cz + (i % 2 ? -.04 : .05), W * (1 - i * .09), .2, Q * (1 - i * .07), .02); }); continue; }
    const ax = ex >= ez, k = ax ? (g.z0 + g.z1) / 2 : (g.x0 + g.x1) / 2, u0 = (ax ? g.x0 : g.z0) - e, u1 = (ax ? g.x1 : g.z1) + e; ax ? K.col(u0, 0, k - .07, u1, 1.3, k + .07, { occ: false }) : K.col(k - .07, 0, u0, k + .07, 1.3, u1, { occ: false });
    const box = (m, c, u, y, v, l, h, d, tilt) => { ax ? st.at(u, y, k + v, 0, 0, tilt) : st.at(k + v, y, u, Math.PI / 2, 0, tilt); st.bbox(m, c, 0, 0, 0, l, h, d, .008); st.end(); }, mid = (u0 + u1) / 2, len = u1 - u0; K.lod(() => { for (const s of [-1, 1]) box(M.wood, [.34, .29, .25], mid + s * (len / 2 - .07), .64, .02, .09, 1.28, .09, 0); for (let i = 0; i < 4; i++) box(wood ? M.wood : M.metal, r2(T, i), mid, .22 + i * .31, -.05, len - .03, .2, .035, ((i * 7 + n) % 5 - 2) * .018); }); } }
  return out;
}
const r2 = (T, i) => T[i % T.length];
