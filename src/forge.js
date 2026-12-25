// Кузница станций. Глава описывает станцию вызовами строителя, а Recorder их только запоминает — это быстро. Потом weave()
// маленькими порциями превращает команды в вершины и раскладывает по клеткам карты, а knit() считает для клетки свет.
// Клетка — один меш на все виды: в буфере индексов подряд лежат пять частей, и вид выбирается отрезком этого буфера.
import * as THREE from 'three';
import { Builder, bend, poseM, segBox, nearBox } from './gfx.js';
import { pace } from './pace.js';

const PRIM = ['quad', 'box', 'cyl', 'ball', 'skin', 'loft', 'tube', 'ext'];
export const LV = { hi: 0, lo: 2, far: 4 }; // части клетки: 0 мелочь вблизи, 1 стены и полы, 2 упрощённая мелочь, 3 они же с крупной сеткой, 4 самые простые модели
const BASE = 1, ROUGH = 3, MAX = 10.5; // предметы не длиннее MAX целиком принадлежат одной клетке

// ---------- Запись команд ----------
export class Recorder {
  constructor() { this.L = []; this.name = ''; this.id = 0; this.A = null; this.M = null; this.gy = 0; this.flip = false; this._q = 1; this._min = 0; this._slim = 0; this._x = null; this.cur = { name: 'main' }; }
  get q() { return this._q; } set q(v) { this._q = v; this._x = null; }
  get min() { return this._min; } set min(v) { this._min = v; this._x = null; }
  get slim() { return this._slim; } set slim(v) { this._slim = v; this._x = null; }
  // Обстоятельства команды: кусок, предмет, подробность и матрица. Соседние команды делят один и тот же объект
  ctx() { return this._x ||= { name: this.cur.name, id: this.id, q: this._q, min: this._min, slim: this._slim, gy: this.gy, air: !!this.M, A: this.M ? (this.A ? this.A.clone().multiply(this.M) : this.M) : this.A, flip: this.flip, r: null }; }
  use(name) { if (name !== this.cur.name) { this.cur = { name }; this._x = null; } return this; }
  tag(id) { this.id = id; this._x = null; }
  at(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { this.M = poseM(x, y, z, ry, rx, rz); this._x = null; return this; }
  end() { this.M = null; this._x = null; return this; }
  group(x, y, z, ry, rx, rz, fn, { mirror = false, s = 1 } = {}) { const { A, M, gy, flip } = this, T = poseM(x, y, z, ry, rx, rz, s); if (mirror) T.multiply(new THREE.Matrix4().makeScale(-1, 1, 1)); if (M) T.premultiply(M); if (A) T.premultiply(A); this.A = T; this.M = null; this.gy = M || rx || rz || s !== 1 ? NaN : gy + y; this.flip = flip !== !!mirror; this._x = null; fn(this); this.A = A; this.M = M; this.gy = gy; this.flip = flip; this._x = null; return this; }
  // Поворот и отражение целого модуля станции: всё, что построит fn, встанет на своё место сразу
  turn(T, mir, fn) { const { A, flip } = this; this.A = A ? T.clone().premultiply(A) : T; this.flip = flip !== !!mir; this._x = null; fn(); this.A = A; this.flip = flip; this._x = null; }
  fine(fn) { if (this._q >= 1) fn(this); return this; }
  small(a, b, c, o) { return Builder.prototype.small.call(this, a, b, c, o); }
  cbox(mat, tint, cx, cy, cz, sx, sy, sz, o) { if (!this.small(sx, sy, sz, o)) this.L.push('box', this.ctx(), [mat, tint, cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, o]); }
  bbox(mat, tint, cx, cy, cz, sx, sy, sz, b, o) { if (this._q < 1) return this.cbox(mat, tint, cx, cy, cz, sx, sy, sz, o); this.L.push('bbox', this.ctx(), [mat, tint, cx, cy, cz, sx, sy, sz, b, o]); }
}
for (const k of PRIM) Recorder.prototype[k] = function (...a) { this.L.push(k, this.ctx(), a); };

// ---------- Накопитель части клетки: вершины сразу в том виде, в каком уйдут в видеопамять ----------
class Part {
  constructor(sign = false, cap = 192) { this.sign = sign; this.n = 0; this.ni = 0; this.pos = new Float32Array(cap * 3); this.nor = new Int8Array(cap * 4); this.uv = new (sign ? Float32Array : Int16Array)(cap * 2); this.tl = new Uint8Array(cap * 4); this.em = new Uint8Array(cap * 2); this.idx = new Uint32Array(cap * 2); }
  room(n, k) { const g = (key, need) => { const a = this[key]; if (a.length >= need) return; const b = new a.constructor(Math.max(need, a.length * 2)); b.set(a); this[key] = b; }; n += this.n; k += this.ni; if (n * 3 > this.pos.length) { g('pos', n * 3); g('nor', n * 4); g('uv', n * 2); g('tl', n * 4); g('em', n * 2); } g('idx', k); }
  vert(c, i, U, V, lamps) {
    const n = this.n++, a = n * 3, b = n * 4, d = n * 2, j = i * 3, u = i * 2, P = this.pos; P[a] = c.pos[j]; P[a + 1] = c.pos[j + 1]; P[a + 2] = c.pos[j + 2]; const N = this.nor, T = this.tl;
    for (let k = 0; k < 3; k++) { const q = c.nor[j + k] * 127; N[b + k] = q < 0 ? q - .5 : q + .5; const t = c.tint[j + k]; T[b + k] = t >= 1 ? 204 : t <= 0 ? 0 : t * 204 + .5; } T[b + 3] = c.lay[i];
    if (this.sign) { this.uv[d] = c.uv[u]; this.uv[d + 1] = c.uv[u + 1]; } else { this.uv[d] = Math.max(-32767, Math.min(32767, Math.round((c.uv[u] - U) * 512))); this.uv[d + 1] = Math.max(-32767, Math.min(32767, Math.round((c.uv[u + 1] - V) * 512))); }
    const e = c.em[u]; if (e) { let g = c.em[u + 1]; if (g === 1 && lamps) for (const l of lamps) if (Math.abs(P[a] - l.x) < 1.1 && Math.abs(P[a + 2] - l.z) < 1.1 && Math.abs(P[a + 1] - l.y) < .5) g = 3; this.em[d] = Math.min(255, e * 63.75 + .5); this.em[d + 1] = g; } else this.em[d] = this.em[d + 1] = 0;
    return n;
  }
  // Весь черновик целиком. Координаты текстуры сдвигаются на целое число повторов, чтобы хватило 16 бит
  add(c, lamps) { this.room(c.n, c.ni); const b = this.n; let U = 1e9, V = 1e9; for (let i = 0; i < c.n * 2; i += 2) { if (c.uv[i] < U) U = c.uv[i]; if (c.uv[i + 1] < V) V = c.uv[i + 1]; } U = Math.floor(U); V = Math.floor(V); for (let i = 0; i < c.n; i++) this.vert(c, i, U, V, lamps); const I = this.idx; let k = this.ni; for (let i = 0; i < c.ni; i++) I[k++] = c.idx[i] + b; this.ni = k; }
}

// ---------- Команды → вершины по клеткам ----------
// o: seg — сетка вблизи, rough — вдали (0 — не нужна), cell(x, y, z, основа?) — имя клетки, cuts(ось, от, до, add) — её границы,
// lamps — неисправные лампы, shy — мелочь основы видна только вблизи
export async function weave(rec, o) {
  const cells = new Map(), b = new Builder(o.seg), c = b.cur, signs = new Part(true), L = rec.L, seg0 = o.seg > .85 ? o.seg : 0, B = [0, 0, 0, 0, 0, 0]; let remap = new Int32Array(256), keys = [];
  const part = (k, i) => { let q = cells.get(k); if (!q) cells.set(k, q = { k, P: [null, null, null, null, null] }); return q.P[i] ||= new Part(); };
  const go = (cmd, x, a) => { b.q = x.q; b.min = x.min; b.slim = x.slim; b.gy = x.gy; b.air = x.air; const i0 = c.n, k0 = c.ni; b[cmd](...a); if (x.A) bend(c, i0, k0, x.A, x.flip); };
  const span = () => { B[0] = B[1] = B[2] = 1e9; B[3] = B[4] = B[5] = -1e9; const P = c.pos; for (let i = 0, n = c.n * 3; i < n; i += 3) for (let k = 0; k < 3; k++) { const v = P[i + k]; if (v < B[k]) B[k] = v; if (v > B[k + 3]) B[k + 3] = v; } return Math.max(B[3] - B[0], B[5] - B[2]); };
  const mid = base => o.cell((B[0] + B[3]) / 2, (B[1] + B[4]) / 2, (B[2] + B[5]) / 2, base); // o.by — клетка задана именем куска
  // Длинная плавная оболочка (крыша вагона): каждый треугольник — в клетку своего центра
  const scatter = (pi, base) => {
    const P = c.pos, I = c.idx, K = []; keys.length = 0; let U = 1e9, V = 1e9; for (let i = 0; i < c.n * 2; i += 2) { U = Math.min(U, c.uv[i]); V = Math.min(V, c.uv[i + 1]); } U = Math.floor(U); V = Math.floor(V);
    for (let k = 0; k < c.ni; k += 3) { const p = I[k] * 3, q = I[k + 1] * 3, r = I[k + 2] * 3, s = o.cell((P[p] + P[q] + P[r]) / 3, (P[p + 1] + P[q + 1] + P[r + 1]) / 3, (P[p + 2] + P[q + 2] + P[r + 2]) / 3, base); keys.push(s); if (!K.includes(s)) K.push(s); }
    if (remap.length < c.n) remap = new Int32Array(c.n * 2); for (const s of K) { const q = part(s, pi); q.room(c.n, c.ni); remap.fill(-1, 0, c.n); for (let k = 0; k < c.ni; k += 3) if (keys[k / 3] === s) for (let j = 0; j < 3; j++) { const v = I[k + j]; if (remap[v] < 0) remap[v] = q.vert(c, v, U, V, o.lamps); q.idx[q.ni++] = remap[v]; } }
  };
  // Где прямую деталь [t0, t1] вдоль местной оси пересекают границы клеток
  const slots = (A, ax, t0, t1) => { const T = []; if (t1 - t0 < 1.2) return T; let w = ax, s = 1, off = 0; if (A) { const e = A.elements, q = ax * 4; if (Math.abs(e[q]) > .9999) w = 0; else if (Math.abs(e[q + 2]) > .9999) w = 2; else return T; s = Math.sign(e[q + w]); off = e[12 + w]; } if (w === 1) return T; const u = off + s * t0, v = off + s * t1; o.cuts(w, Math.min(u, v), Math.max(u, v), g => { const t = (g - off) * s; if (t - t0 > .5 && t1 - t > .5) T.push(t); }); return T.sort((p, q) => p - q); };
  const cut = (cmd, A, a) => {
    if (cmd === 'box') { const [mat, tint, x0, y0, z0, x1, y1, z1, q] = a, X = slots(A, 0, x0, x1), Z = slots(A, 2, z0, z1); if (!X.length && !Z.length) return [a]; const R = [], u = [x0, ...X, x1], v = [z0, ...Z, z1]; for (let i = 0; i < u.length - 1; i++) for (let j = 0; j < v.length - 1; j++) R.push([mat, tint, u[i], y0, v[j], u[i + 1], y1, v[j + 1], { ...q, skip: (q?.skip || '') + (i ? 'W' : '') + (i < u.length - 2 ? 'E' : '') + (j ? 'N' : '') + (j < v.length - 2 ? 'S' : '') }]); return R; }
    if (cmd === 'quad') { const [p, u, v, mat, tint, q] = a; if (q?.uv) return [a]; const ax = w => { const k = w.findIndex(t => Math.abs(t) > 1e-6); return k >= 0 && w.every((t, i) => i === k || Math.abs(t) < 1e-6) ? k : -1; }, T = w => { const k = ax(w); if (k < 0) return [0, 1]; const s = slots(A, k, Math.min(p[k], p[k] + w[k]), Math.max(p[k], p[k] + w[k])).map(t => (t - p[k]) / w[k]).sort((x, y) => x - y); return [0, ...s, 1]; }, S = T(u), W = T(v); if (S.length + W.length === 4) return [a]; const R = []; for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < W.length - 1; j++) R.push([p.map((t, k) => t + u[k] * S[i] + v[k] * W[j]), u.map(t => t * (S[i + 1] - S[i])), v.map(t => t * (W[j + 1] - W[j])), mat, tint, q]); return R; }
    if (cmd === 'cyl') { const [mat, tint, x, y, z, r, h, q] = a, ax = 'xyz'.indexOf(q?.axis || 'y'), p = [x, y, z]; if (q?.r2 !== undefined && q.r2 !== r) return [a]; const T = slots(A, ax, p[ax], p[ax] + h); if (!T.length) return [a]; const u = [p[ax], ...T, p[ax] + h]; return u.slice(1).map((t, i) => { const w = [...p]; w[ax] = u[i]; return [mat, tint, ...w, r, t - u[i], { ...q, hs: Math.max(1, Math.round((q?.hs || 1) * (t - u[i]) / h)), caps: q?.caps === false ? false : [i ? 0 : 1, i < u.length - 2 ? 0 : 1] }]; }); }
    if (cmd === 'tube') { const [mat, tint, P, r, q] = a; if (P.length !== 2 || Array.isArray(r)) return [a]; const k = [0, 1, 2].find(i => Math.abs(P[0][i] - P[1][i]) > 1e-6), T = k === undefined || [0, 1, 2].some(i => i !== k && Math.abs(P[0][i] - P[1][i]) > 1e-6) ? [] : slots(A, k, Math.min(P[0][k], P[1][k]), Math.max(P[0][k], P[1][k])); if (!T.length) return [a]; const s = P[0][k] < P[1][k], u = [P[0][k], ...(s ? T : T.reverse()), P[1][k]]; return u.slice(1).map((t, i) => { const e = [...P[0]], f = [...P[0]]; e[k] = u[i]; f[k] = t; return [mat, tint, [e, f], r, { ...q, round: false, caps: [i ? 0 : 1, i < u.length - 2 ? 0 : 1] }]; }); }
    if (cmd === 'bbox') { const [mat, tint, x, y, z, sx, sy, sz, e, q] = a, X = slots(A, 0, x - sx / 2, x + sx / 2), Z = slots(A, 2, z - sz / 2, z + sz / 2); if (!X.length && !Z.length) return [a]; const R = [], u = [x - sx / 2, ...X, x + sx / 2], v = [z - sz / 2, ...Z, z + sz / 2]; for (let i = 0; i < u.length - 1; i++) for (let j = 0; j < v.length - 1; j++) R.push([mat, tint, (u[i] + u[i + 1]) / 2, y, (v[j] + v[j + 1]) / 2, u[i + 1] - u[i], sy, v[j + 1] - v[j], e, q]); return R; }
    if (cmd === 'ext') { const [mat, tint, poly, t0, t1, q] = a, T = slots(A, 'xyz'.indexOf(q?.axis || 'x'), Math.min(t0, t1), Math.max(t0, t1)); if (!T.length || t0 > t1) return [a]; const u = [t0, ...T, t1]; return u.slice(1).map((t, i) => [mat, tint, poly, u[i], t, q]); }
    return [a];
  };
  // Стены, полы и прочая основа: гладкая сетка для близких клеток и крупная для дальних. Кусок всегда достаётся одной и той же клетке
  const base = (cmd, x, a0) => { for (const a of cut(cmd, x.A, a0)) {
    c.clear(); b.segMin = seg0; go(cmd, x, a); if (!c.ni) continue; const w = span(), small = Math.max(w, B[4] - B[1]) < .35, em = c.em[0] > 0, k = o.by ? x.name : w > MAX + .1 ? null : mid(true); if (k === null) scatter(BASE, true); else part(k, small && o.shy && !em ? 0 : BASE).add(c, o.lamps);
    if (!o.rough || small && !em) continue; c.clear(); b.segMin = o.rough; go(cmd, x.r ||= { ...x, q: .45, min: .3, r: null }, a); if (!c.ni) continue; if (k === null) scatter(ROUGH, true); else part(k, ROUGH).add(c, o.lamps);
  } };
  const free = (cmd, x, a0, pi) => { for (const a of cut(cmd, x.A, a0)) { c.clear(); b.segMin = seg0; go(cmd, x, a); if (!c.ni) continue; if (span() > MAX + .1) scatter(pi, false); else part(mid(false), pi).add(c, o.lamps); } };
  let id = 0, own = null; pace.start();
  for (let i = 0; i < L.length;) {
    const x = L[i + 1], lv = LV[x.name]; if (pace.due()) await pace.rest();
    if (x.name === 'signs') { c.clear(); b.segMin = 0; go(L[i], x, L[i + 2]); signs.add(c); i += 3; continue; }
    if (lv === undefined) { base(L[i], x, L[i + 2]); i += 3; continue; }
    if (!x.id) { free(L[i], x, L[i + 2], lv); i += 3; continue; }
    // Предмет: все его команды подряд. Клетку выбирает подробный вид, остальные виды идут за ним
    let e = i; while (e < L.length && L[e + 1].id === x.id && L[e + 1].name === x.name) e += 3; if (x.id !== id) { id = x.id; own = undefined; }
    if (own !== null) { c.clear(); b.segMin = lv ? Math.max(seg0, lv === 2 ? 1.25 : 2.2) : seg0; for (let j = i; j < e; j += 3) go(L[j], L[j + 1], L[j + 2]); if (own === undefined && c.ni) own = span() > MAX ? null : mid(false); if (own && c.ni) part(own, lv).add(c, o.lamps); }
    if (own === null) for (let j = i; j < e; j += 3) free(L[j], L[j + 1], L[j + 2], lv); i = e;
  }
  rec.L = []; return { cells: [...cells.values()], signs };
}

// ---------- Свет в вершинах ----------
const enc = v => v >= 4 ? 255 : Math.sqrt(v / 4) * 255 + .5 | 0, drop = a => { a.onUpload(function () { this.array = null; }); return a; }; // после отправки в видеопамять копия в памяти страницы не нужна
// lights — источники с заранее отобранными стенами (prepLights), amb(B) — рассеянный свет для клетки B: (x, y, z, ny, out) → out
export async function knit(q, lights, amb) {
  const P = q.P, S = new Int32Array(6); let N = 0, NI = 0; for (const p of P) if (p) { N += p.n; NI += p.ni; } if (!NI) return null;
  const pos = new Float32Array(N * 3), nor = new Int8Array(N * 4), uv = new Int16Array(N * 2), tl = new Uint8Array(N * 4), em = new Uint8Array(N * 2), idx = new (N > 65535 ? Uint32Array : Uint16Array)(NI); let n = 0, k = 0;
  P.forEach((p, i) => { S[i] = k; if (p) { pos.set(p.pos.subarray(0, p.n * 3), n * 3); nor.set(p.nor.subarray(0, p.n * 4), n * 4); uv.set(p.uv.subarray(0, p.n * 2), n * 2); tl.set(p.tl.subarray(0, p.n * 4), n * 4); em.set(p.em.subarray(0, p.n * 2), n * 2); const I = p.idx; for (let j = 0; j < p.ni; j++) idx[k++] = I[j] + n; n += p.n; P[i] = null; } }); S[5] = k;
  const { C, B } = await shine(N, pos, nor, em, lights, amb), g = new THREE.BufferGeometry(); pack(g, pos, nor, tl, C, B); g.setAttribute('tuv', drop(new THREE.BufferAttribute(uv, 2))); g.setIndex(drop(new THREE.BufferAttribute(idx, 1))); return { g, S, b: new THREE.Box3(new THREE.Vector3(B.x0, B.y0, B.z0), new THREE.Vector3(B.x1, B.y1, B.z1)) };
}
// Таблички: один меш на всю станцию; fit — на сколько подрезано полотно атласа
export async function knitSigns(p, lights, amb, fit) {
  if (!p.ni) return null; const N = p.n, uv = new Uint16Array(N * 2); for (let i = 0; i < N; i++) { uv[i * 2] = Math.min(1, Math.max(0, p.uv[i * 2])) * 65535; uv[i * 2 + 1] = Math.min(1, Math.max(0, 1 - (1 - p.uv[i * 2 + 1]) * fit)) * 65535; }
  const pos = p.pos.slice(0, N * 3), { C, B } = await shine(N, pos, p.nor, p.em, lights, amb), g = new THREE.BufferGeometry(); pack(g, pos, p.nor.slice(0, N * 4), p.tl.slice(0, N * 4), C, B); g.setAttribute('tuv', drop(new THREE.BufferAttribute(uv, 2, true))); g.setIndex(drop(new THREE.BufferAttribute(new Uint16Array(p.idx.subarray(0, p.ni)), 1))); return g;
}
function pack(g, pos, nor, tl, C, B) { g.setAttribute('position', drop(new THREE.BufferAttribute(pos, 3))); g.setAttribute('normal', drop(new THREE.BufferAttribute(nor, 4, true))); g.setAttribute('tint', drop(new THREE.BufferAttribute(tl, 4, true))); C.forEach((a, i) => { if (a) g.setAttribute('aC' + i, drop(new THREE.BufferAttribute(a, 4, true))); }); const x = (B.x1 - B.x0) / 2, y = (B.y1 - B.y0) / 2, z = (B.z1 - B.z0) / 2; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(B.x0 + x, B.y0 + y, B.z0 + z), Math.hypot(x, y, z)); }
async function shine(N, pos, nor, em, lights, amb) {
  const B = { x0: 1e9, y0: 1e9, z0: 1e9, x1: -1e9, y1: -1e9, z1: -1e9 }; for (let i = 0; i < N * 3; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2]; if (x < B.x0) B.x0 = x; if (x > B.x1) B.x1 = x; if (y < B.y0) B.y0 = y; if (y > B.y1) B.y1 = y; if (z < B.z0) B.z0 = z; if (z > B.z1) B.z1 = z; }
  // Источники, которые не достают до клетки, и стены, которые не могут встать между ними, отбрасываем сразу: результат тот же, а считать меньше
  const e = .08, near = []; for (const l of lights) { if (!nearBox(l, { x0: B.x0 - e, y0: B.y0 - e, z0: B.z0 - e, x1: B.x1 + e, y1: B.y1 + e, z1: B.z1 + e })) continue; const x0 = Math.min(B.x0 - e, l.x), x1 = Math.max(B.x1 + e, l.x), y0 = Math.min(B.y0 - e, l.y), y1 = Math.max(B.y1 + e, l.y), z0 = Math.min(B.z0 - e, l.z), z1 = Math.max(B.z1 + e, l.z); near.push({ l, last: null, occ: l.occ.filter(b => b.x0 < x1 && b.x1 > x0 && b.y0 < y1 && b.y1 > y0 && b.z0 < z1 && b.z1 > z0) }); }
  const C = [new Uint8Array(N * 4), null, null, null], A = new Float64Array(12), am = [0, 0, 0], sky = amb(B);
  for (let i = 0; i < N; i++) {
    if ((i & 31) === 0 && pace.due()) await pace.rest();
    const nx = nor[i * 4] / 127, ny = nor[i * 4 + 1] / 127, nz = nor[i * 4 + 2] / 127, x = pos[i * 3] + nx * .07, y = pos[i * 3 + 1] + ny * .07, z = pos[i * 3 + 2] + nz * .07; A.fill(0); sky(x, y, z, ny, am); A[0] = am[0]; A[1] = am[1]; A[2] = am[2];
    const m = em[i * 2]; if (m) { const g = em[i * 2 + 1] * 3, v = m / 63.75; A[g] += v; A[g + 1] += v; A[g + 2] += v; }
    else for (const h of near) {
      const l = h.l, dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, r2 = l.r * l.r; if (d2 >= r2) continue; const d = Math.sqrt(d2) || .01; let k = (dx * nx + dy * ny + dz * nz) / d; if (k <= -.15) continue; k = k > 0 ? .15 + .85 * k : .15; if (l.down) k *= .25 + .75 * Math.max(0, Math.min(1, (dy / d + .15) * 1.3)); const f = 1 - d2 / r2; k *= f * f * l.i / (1 + d2 * .1); if (k < .002) continue;
      // Соседние вершины чаще всего закрывает одна и та же стена: начинаем с неё
      if (h.last && segBox(x, y, z, dx, dy, dz, h.last) >= 0) continue; let hit = false; for (const b of h.occ) if (segBox(x, y, z, dx, dy, dz, b) >= 0) { h.last = b; hit = true; break; } if (hit) continue; const g = l.g * 3; A[g] += l.c[0] * k; A[g + 1] += l.c[1] * k; A[g + 2] += l.c[2] * k;
    }
    for (let g = 0; g < 4; g++) { const a = enc(A[g * 3]), b = enc(A[g * 3 + 1]), c = enc(A[g * 3 + 2]); if (!C[g]) { if (!(a | b | c)) continue; C[g] = new Uint8Array(N * 4); } const q = C[g], j = i * 4; q[j] = a; q[j + 1] = b; q[j + 2] = c; }
  }
  return { C, B };
}
