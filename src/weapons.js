// Оружие от первого лица: модели, руки и анимации выстрела, отдачи, перезарядки. Всё построено кодом, сторонних моделей нет.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAT as M, dynGeo } from './gfx.js';
import { FIN, TAPE, GOLD, HAZ, FUR, RUST, IRON, GUM } from './art.js';

const STEEL = [.29, .295, .315], BLUE = [.2, .205, .23], BLACK = [.13, .13, .15], WOOD = [.66, .42, .27], SKIN = [.8, .61, .5], NAIL = [.9, .72, .64], GLOVE = [.42, .31, .235], COAT = [.36, .43, .47], CUFF = [.27, .32, .36], BRASS = [1, .8, .38], HOLE = [.03, .03, .03], GRIP = [.3, .22, .18];
const WEAR = { kind: 0 }; // купленная куртка узнаётся и по рукавам: ленты, канты, мех, накладки
const D = Math.PI / 180, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
// Плавные ключевые кадры: [[t, v | [v…]], …]
export function kf(t, K) { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const a = K[i - 1], b = K[i]; let k = (t - a[0]) / (b[0] - a[0] || 1); k = k * k * (3 - 2 * k); return Array.isArray(a[1]) ? a[1].map((v, j) => v + (b[1][j] - v) * k) : a[1] + (b[1] - a[1]) * k; } return K[K.length - 1][1]; }

// Кисть обхватывает стержень сечением hx×hz вдоль местной оси y (указательный палец сверху).
// Пальцы идут по поверхности рукояти на толщину пальца, поэтому не проходят сквозь неё. Правая рука; левая — зеркально.
function hand(b, { hx, hz, y0 = 0, dy = .021, n = 4, a0 = 0, end = [285, 280, 272, 262], off = 0, index = null, thumb = null, arm = [.2, -.5, .8], wrist = [.02, -.055], len = .5, r = .0104 }) {
  const P = (deg, o, y) => { const a = (deg + a0) * D, s = Math.sin(a), k = Math.cos(a), g = (Math.abs(s / hx) ** 3 + Math.abs(k / hz) ** 3) ** (-1 / 3) + off + o; return [s * g, y, k * g]; };
  const finger = (pts, k = 1) => { const rr = [1.04, 1.1, 1, 1.04, .95, .92, .84].map(v => v * r * k), m = Math.ceil(pts.length * .5); b.tube(M.skin, SKIN, pts, rr, { seg: 8, uvs: 9 }); b.tube(M.leather, GLOVE, pts.slice(0, m), rr.map(v => v + .0014), { seg: 8, uvs: 9, round: false }); const e = pts[pts.length - 1], q = pts[pts.length - 2], l = Math.hypot(e[0], e[2]) || 1; b.ball(M.white, NAIL, e[0] + e[0] / l * r * k * .62, e[1], e[2] + e[2] / l * r * k * .62, r * .5, r * .42, r * .5, { seg: 6, rows: 3 }); };
  for (let i = 0; i < n; i++) { const y = y0 - i * dy, k = i === n - 1 ? .88 : 1, e = end[i + (4 - n)], pts = []; for (let j = 0; j < 7; j++) { const t = j / 6; pts.push(P(72 + (e - 72) * t, r * k * .92 + .0012 * Math.sin(t * 9), y - (j < 2 ? 0 : .0015 * j * (i - 1)))); } finger(pts, k); }
  if (index) finger(index, .96);
  const ty = y0 + (n < 4 ? dy * .6 : 0); finger(thumb || [P(28, .014, ty - .014), P(-8, .014, ty + .002), P(-45, .012, ty + .01), P(-75, .011, ty + .013), P(-98, .0105, ty + .014)], 1.16);
  // Ладонь: толстая накладка от запястья до костяшек
  const yT = y0 + (n < 4 ? dy * 1.45 : dy * .55), yB = y0 - (n - 1) * dy - .018, R = []; for (let j = 0; j <= 6; j++) { const t = j / 6, y = yT + (yB - yT) * t, th = .024 * Math.sin(Math.PI * (.2 + .68 * t)) + .004, ring = []; for (let i = 0; i <= 8; i++) { const u = i / 8, a = -22 + 118 * u; ring.push(P(a, .001 + th * (.42 + .58 * Math.sin(Math.PI * (.15 + .7 * u))), y)); } for (let i = 4; i >= 0; i--) ring.push(P(-20 + 112 * i / 4, -.001, y)); R.push(ring); } b.skin(M.leather, GLOVE, R, { uvs: 7 });
  for (let i = 0; i < n; i++) { const p = P(84, .0135, y0 - i * dy); b.ball(M.leather, GLOVE.map(v => v * 1.18), p[0], p[1], p[2], .0105, .0095, .0125, { seg: 7, rows: 4 }); }
  // Запястье, манжета перчатки и рукав
  const w = P(wrist[2] ?? 26, wrist[0], y0 + wrist[1]), l = Math.hypot(...arm), a = arm.map(v => v / l), q = t => [w[0] + a[0] * t, w[1] + a[1] * t, w[2] + a[2] * t], back = q(-.012);
  b.tube(M.leather, GLOVE, [[(back[0] + P(35, .008, y0 - .03)[0]) / 2, (back[1] + y0 - .03) / 2, (back[2] + P(35, .008, y0 - .03)[2]) / 2], w, q(.03), q(.062)], [.025, .026, .0245, .027], { seg: 10, uvs: 7 }); b.tube(M.leather, GLOVE.map(v => v * .75), [q(.05), q(.062)], [.0285, .0285], { seg: 10, uvs: 7, round: false });
  b.tube(M.skin, SKIN, [q(.055), q(.085)], [.024, .025], { seg: 9, round: false }); b.tube(M.cloth, CUFF, [q(.076), q(.08), q(.105), q(.112)], [.031, .036, .037, .034], { seg: 11, uvs: 7, round: false });
  const S = [], sr = []; for (let i = 0; i <= 9; i++) { const t = i / 9; S.push(q(.1 + t * len)); sr.push(.0345 + t * .024 + (i % 2 ? .0022 : -.0012) * (1 - t * .5)); } b.tube(WEAR.kind === 7 ? M.paint : M.cloth, WEAR.kind === 8 ? (x, y, z) => { const t = Math.hypot(x - w[0], y - w[1], z - w[2]); return COAT.map(v => v * (.78 + .28 * Math.abs(Math.sin(t * 62)))); } : COAT, S, WEAR.kind === 8 ? sr.map(v => v + .007) : sr, { seg: 11, uvs: 7, round: false }); cuff(b, q);
}
// Отделка рукава по листу референса: q(t) — точка на оси предплечья, t — метры от запястья
function cuff(b, q) {
  const K = WEAR.kind, ring = (m, c, a, z, r) => b.tube(m, c, [q(a), q(a + .003), q(z - .003), q(z)], [r - .003, r, r, r - .003], { seg: 11, uvs: 7, round: false }); if (!K) return;
  if (K === 5) { ring(M.white, TAPE, .17, .195, .0395); ring(M.white, TAPE, .27, .295, .0455); } else if (K === 6) { ring(M.steel, GOLD, .118, .126, .038); ring(M.cloth, [.62, .13, .11], .134, .146, .0385); ring(M.steel, GOLD, .154, .162, .0385); }
  else if (K === 7) { ring(M.paint, HAZ, .086, .13, .0385); ring(M.leather, GUM, .13, .137, .0395); } else if (K === 8) ring(M.cloth, (x, y, z) => FUR.map(v => v * (.8 + .3 * Math.abs(Math.sin(x * 310 + z * 270 + y * 190)))), .074, .118, .046);
  else if (K === 9) { ring(M.rust, [.95, .8, .7], .125, .25, .047); ring(M.steel, IRON, .12, .132, .0485); ring(M.steel, IRON, .243, .255, .0495); ring(M.leather, [.3, .2, .14], .3, .322, .05); }
}
// Положение стержня в пространстве оружия: yv — куда смотрит указательный палец, zv — где тыльная сторона (центр ладони повёрнут на ~40°)
const V3 = THREE.Vector3; function place(b, pos, yv, zv, mirror, o) { const y = new V3(...yv).normalize(), z = new V3(...zv).addScaledVector(y, -new V3(...zv).dot(y)).normalize(), x = new V3().crossVectors(y, z), m = new THREE.Matrix4().makeBasis(x, y, z), e = new THREE.Euler().setFromRotationMatrix(m, 'YXZ'), a = new V3(...(o.arm || [.2, -.5, .8])).applyMatrix4(m.clone().invert()); if (mirror) a.x = -a.x; b.group(...pos, e.y, e.x, e.z, q => hand(q, { ...o, arm: a.toArray() }), { mirror }); }
const FORE = [[0, .02, -1], [-.62, -.78, 0]]; // левая ладонь снизу-слева под цевьём, пальцы заходят справа
const ELR = [.13, -.34, .62], ELL = [-.3, -.4, .52];
const guard = (b, z0, z1, y, h) => b.tube(M.steel, BLUE, [[0, y, z0], [0, y - h * .72, z0 + .004], [0, y - h, z0 + .02], [0, y - h, z1 - .024], [0, y - h * .6, z1 - .006], [0, y, z1]], .0034, { seg: 6 });
const trig = (b, z, y) => b.tube(M.steel, STEEL, [[0, y, z], [0, y - .015, z - .004], [0, y - .026, z + .002]], .003, { seg: 6 });
const screw = (b, x, y, z, s = 1) => { b.cyl(M.steel, STEEL, s > 0 ? x : x - .0015, y, z, .0042, .0015, { axis: 'x', seg: 8 }); b.cbox(M.white, HOLE, x + s * .0016, y, z, .0004, .0012, .006); };

const BUILD = {
  pistol(g) {
    const GR = [0, -.012, .064, 0, -.2, 0];
    g.mesh('body', b => {
      b.ext(M.steel, BLUE, [[-.152, -.013], [-.152, .0065], [.1, .0065], [.118, .004], [.108, -.012], [.09, -.02], [-.03, -.019]], -.0152, .0152, { bev: .0025, uvs: 4 });
      b.cyl(M.steel, STEEL, 0, .024, -.177, .0088, .03, { axis: 'z', seg: 12 }); b.cyl(M.white, HOLE, 0, .024, -.1776, .0056, .001, { axis: 'z', seg: 10 }); b.cyl(M.steel, BLUE, 0, .0005, -.166, .0062, .02, { axis: 'z', seg: 10 });
      guard(b, -.052, .036, -.016, .037); trig(b, -.008, -.016);
      b.group(...GR, q => { q.ext(M.steel, BLUE, [[-.027, .004], [-.024, -.122], [.031, -.122], [.035, -.06], [.03, .004]], -.0125, .0125, { bev: .002, uvs: 4 }); for (const s of [-1, 1]) { q.ext(M.stock, WOOD, [[-.022, -.012], [-.02, -.112], [.026, -.112], [.03, -.055], [.026, -.012]], s > 0 ? .011 : -.0172, s > 0 ? .0172 : -.011, { bev: .003, uvs: 3, edge: 1.2 }); screw(q, s * .0172, -.06, .003, s); for (let i = 0; i < 6; i++) q.cbox(M.stock, WOOD.map(v => v * .55), s * .0174, -.076 - i * .006, .003, .0008, .0016, .036); } });
      b.tube(M.steel, STEEL, [[.0162, .002, .045], [.0168, .004, .062], [.0168, .001, .075]], .003, { seg: 5 }); b.cyl(M.steel, STEEL, -.0165, -.004, -.012, .004, .033, { axis: 'x', seg: 8 });
      b.tube(M.steel, BLUE, [[0, .004, .108], [0, .022, .116], [0, .036, .124]], .0045, { seg: 6 });
    });
    g.slide = g.mesh('slide', b => {
      b.ext(M.steel, STEEL, [[-.168, .008], [-.168, .034], [-.158, .0425], [.099, .0425], [.108, .033], [.108, .008]], -.0168, .0168, { bev: .0032, uvs: 4 });
      for (const s of [-1, 1]) for (let i = 0; i < 7; i++) b.cbox(M.white, HOLE, s * .0168, .0255, .056 + i * .0066, .0009, .025, .0024);
      b.cbox(M.white, HOLE, .0125, .0385, -.02, .0092, .0085, .052); b.cyl(M.steel, [.75, .74, .72], .0045, .031, -.044, .0105, .047, { axis: 'z', seg: 10 });
      b.ext(M.steel, BLUE, [[-.156, .042], [-.152, .0505], [-.146, .0505], [-.142, .042]], -.0018, .0018); for (const s of [-1, 1]) b.cbox(M.steel, BLUE, s * .0066, .0462, .092, .0062, .0088, .009); for (const s of [-1, 1]) b.cbox(M.white, [.9, .95, .85], s * .0066, .0475, .0967, .0022, .0022, .0006, { em: .35 }); b.cbox(M.white, [.9, .95, .85], 0, .0485, -.1418, .0022, .0022, .0006, { em: .35 });
      for (const s of [-1, 1]) b.cbox(M.steel, BLUE, s * .0171, .017, -.07, .0006, .0022, .14);
    });
    const mag = b => { b.bbox(M.steel, BLUE, 0, -.062, .003, .019, .118, .04, .003, { uvs: 4 }); b.bbox(M.steel, STEEL, 0, -.1265, .004, .0265, .0075, .054, .0025, { uvs: 4 }); b.fine(q => { for (let i = 0; i < 2; i++) q.cyl(M.steel, BRASS, 0, -.004 + i * .008, -.012, .0052, .028, { axis: 'z', seg: 8 }); }); };
    g.mag = g.mesh('mag', b => b.group(...GR, mag)); g.magDir = [0, -Math.cos(.2), Math.sin(.2)];
    g.rh = g.mesh('rh', b => b.group(...GR, q => { const a = new V3(...ELR).applyEuler(new THREE.Euler(.2, 0, 0)); hand(q, { hx: .0168, hz: .031, y0: -.035, dy: .0208, n: 3, index: [[.03, -.012, .0], [.0318, -.01, -.022], [.0295, -.01, -.046], [.0235, -.0135, -.066], [.0125, -.018, -.08], [.0015, -.0205, -.0855]], arm: a.toArray(), wrist: [.012, -.034, 14], thumb: [[.014, -.022, .046], [-.004, -.008, .05], [-.0215, -.0055, .034], [-.027, -.009, .008], [-.0275, -.0115, -.014]] }); }));
    g.lh = g.mesh('lh', b => b.group(...GR, q => { const a = new V3(...ELL).applyEuler(new THREE.Euler(.2, 0, 0)); a.x = -a.x; hand(q, { hx: .0385, hz: .0495, y0: -.043, dy: .0208, n: 4, a0: 22, end: [250, 246, 240, 234], arm: a.toArray(), wrist: [.006, -.05, 28], thumb: [[.03, -.04, .044], [.044, -.022, .026], [.0405, -.012, .0], [.037, -.0085, -.024], [.034, -.0085, -.05]] }); }, { mirror: true }));
    g.hold = g.mesh('hold', b => b.group(...GR, q => { mag(q); q.group(0, -.128, .003, 0, 0, 0, h => hand(h, { hx: .0125, hz: .026, y0: .034, dy: .0205, n: 4, a0: 8, end: [262, 258, 250, 244], arm: [.3, -.62, .3], wrist: [.008, -.06, 28] }), { mirror: true }); }));
    g.rack = g.mesh('rack', b => place(b, [0, .024, .078], [.42, .1, -1], [-.5, 1, .1], true, { hx: .021, hz: .021, y0: .012, dy: .0205, n: 4, end: [240, 236, 228, 222], arm: [-.42, -.2, .5], wrist: [.012, -.05, 26] }));
    g.muz = [0, .024, -.21]; g.eject = [.03, .04, -.03];
  },
  shotgun(g) {
    g.mesh('body', b => {
      b.cyl(M.steel, STEEL, 0, .03, -.74, .0155, .7, { axis: 'z', seg: 14, r2: .0185, hs: 3 }); b.cyl(M.steel, STEEL, 0, .03, -.746, .0182, .02, { axis: 'z', seg: 14 }); b.cyl(M.white, HOLE, 0, .03, -.7468, .0125, .001, { axis: 'z', seg: 12 });
      b.cyl(M.steel, BLUE, 0, -.007, -.655, .0148, .61, { axis: 'z', seg: 12, hs: 2 }); b.cyl(M.steel, STEEL, 0, -.007, -.678, .0168, .028, { axis: 'z', seg: 12 }); for (let i = 0; i < 3; i++) b.cyl(M.steel, BLUE, 0, -.007, -.674 + i * .007, .0176, .003, { axis: 'z', seg: 12, caps: false });
      b.bbox(M.steel, BLUE, 0, .0125, -.612, .03, .068, .018, .005, { uvs: 4 }); b.ball(M.steel, BRASS, 0, .0535, -.728, .0045, .0045, .0045, { seg: 7, rows: 4, em: .12 });
      b.ext(M.steel, STEEL, [[-.062, -.03], [-.062, .04], [-.05, .0465], [.07, .0465], [.115, .043], [.15, .034], [.176, .018], [.188, -.004], [.186, -.024], [.16, -.034]], -.0215, .0215, { bev: .006, uvs: 4, smooth: true, edge: 1.25 });
      for (const s of [-1, 1]) { b.cbox(M.white, HOLE, s * .0215, -.0085, .045, .0008, .0016, .17); b.tube(M.steel, BLUE, [[s * .0215, .031, -.05], [s * .0215, .031, .09], [s * .0215, .014, .15]], .0016, { seg: 5 }); for (const z of [.09, .118]) b.cyl(M.steel, [.45, .45, .47], s > 0 ? .0212 : -.0222, -.02, z, .0034, .001, { axis: 'x', seg: 8 }); }
      for (let i = 0; i < 6; i++) b.cbox(M.white, [.5, .5, .5], -.0217, .0205, -.03 + i * .009, .0006, .006, .0045); for (let i = 0; i < 7; i++) b.cbox(M.white, HOLE, 0, .0468, -.04 + i * .02, .007, .0008, .009);
      b.cbox(M.white, HOLE, .0212, .0215, .02, .0015, .022, .092); b.cbox(M.steel, [.78, .77, .74], .0214, .0215, .034, .0016, .017, .058); b.cbox(M.white, HOLE, 0, -.0312, .025, .026, .0015, .09); b.tube(M.steel, BLUE, [[-.0225, -.012, .1], [-.026, -.014, .106]], .005, { seg: 7 }); for (const s of [-1, 1]) for (const z of [-.03, .14]) screw(b, s * .0215, -.021, z, s);
      guard(b, .078, .162, -.034, .034); trig(b, .118, -.034);
      b.ext(M.stock, WOOD, [[.17, .032], [.205, .02], [.235, .0115], [.29, .014], [.35, .017], [.545, .009], [.555, -.055], [.55, -.122], [.44, -.093], [.34, -.061], [.27, -.043], [.22, -.039], [.17, -.034]], -.0205, .0205, { bev: .0095, uvs: 1.6, edge: 1.12, smooth: true });
      b.ext(M.leather, GRIP.map(v => v * .8), [[.547, .009], [.568, .007], [.576, -.055], [.572, -.125], [.55, -.122], [.555, -.055]], -.021, .021, { bev: .006, uvs: 3 });
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { b.at(s * .0203, -.016, .212 + i * .0075, 0, .5); b.cbox(M.stock, WOOD.map(v => v * .5), 0, 0, 0, .001, .036, .0018); b.end(); }
    });
    g.pump = g.group(); g.mesh('fore', b => { const S = []; for (let i = 0; i <= 18; i++) { const t = i / 18, e = i === 0 || i === 18; S.push([-.43 + t * .2, e ? .024 : i % 2 ? .0288 : .0312, e ? .024 : i % 2 ? .0288 : .0312, 0, -.004, 2.6]); } b.loft(M.stock, (x, y, z) => { const k = Math.hypot(x, y + .004) < .03 ? .62 : 1.06; return WOOD.map(v => v * k); }, S, { axis: 'z', seg: 14, uvs: 1.6 }); b.cbox(M.steel, BLUE, .019, .004, -.15, .004, .008, .18); b.cbox(M.steel, BLUE, -.019, .004, -.15, .004, .008, .18); }, g.pump);
    g.rh = g.mesh('rh', b => place(b, [0, -.014, .236], [0, .42, -1], [.45, 1, .3], false, { hx: .0212, hz: .03, y0: .008, dy: .0212, n: 3, arm: ELR, wrist: [.014, -.046, 22], index: [[.034, .018, .006], [.0355, .038, -.012], [.034, .056, -.03], [.028, .071, -.045], [.016, .082, -.053], [.004, .088, -.0555]] }));
    g.lh = g.mesh('lh', b => place(b, [0, -.004, -.318], ...FORE, true, { hx: .0305, hz: .0305, y0: .03, dy: .0215, arm: ELL, wrist: [.014, -.05, 32], end: [262, 262, 256, 246] }), g.pump);
    const shell = b => { b.cyl(M.paint, [.86, .2, .14], 0, 0, -.034, .0105, .05, { axis: 'z', seg: 12 }); b.cyl(M.steel, BRASS, 0, 0, .014, .0112, .02, { axis: 'z', seg: 12 }); b.cyl(M.steel, BRASS, 0, 0, .033, .0125, .003, { axis: 'z', seg: 12 }); b.cyl(M.paint, [.5, .1, .08], 0, 0, -.0352, .0075, .0015, { axis: 'z', seg: 10 }); };
    g.hold = g.mesh('hold', b => { b.group(0, -.047, .035, 0, .14, 0, shell); place(b, [0, -.05, .036], [.3, .1, -1], [-.62, -.78, 0], true, { hx: .0125, hz: .0125, y0: .018, dy: .02, n: 4, end: [236, 262, 280, 284], arm: [-.34, -.6, .2], wrist: [.018, -.052, 30], thumb: [[.034, -.012, .03], [.03, .002, .014], [.022, .012, -.002], [.012, .02, -.0165]] }); });
    g.muz = [0, .03, -.8]; g.eject = [.04, .03, .02];
  },
  smg(g) {
    g.mesh('body', b => {
      b.loft(M.steel, STEEL, [[-.192, .017, .03], [-.186, .021, .0355], [.098, .021, .0355], [.1, .0185, .032], [.106, .0185, .032], [.108, .0225, .037], [.132, .0225, .037], [.138, .018, .03]].map(([z, x, y]) => [z, x, y, 0, .005, 4]), { axis: 'z', seg: 20, uvs: 4 }); for (let i = 0; i < 4; i++) b.cbox(M.steel, BLUE, 0, .005, .112 + i * .006, .0465, .06, .0022); for (const s of [-1, 1]) { b.cbox(M.steel, BLUE, s * .021, -.012, -.04, .0016, .005, .26); for (const z of [-.16, .02, .07]) screw(b, s * .021, .004, z, s); } b.cbox(M.paint, [.8, .2, .14], -.0212, -.002, .05, .001, .006, .012);
      const S = []; for (let i = 0; i <= 4; i++) S.push([-.42 + i * .06, .0215, .0235, 0, .008, 3]); b.loft(M.steel, BLUE, S, { axis: 'z', seg: 12, uvs: 4 }); for (let i = 0; i < 5; i++) { for (const s of [-1, 1]) b.cyl(M.white, HOLE, s > 0 ? .0205 : -.0215, .009, -.4 + i * .044, .0082, .001, { axis: 'x', seg: 8 }); b.cyl(M.white, HOLE, 0, .0312, -.4 + i * .044, .0078, .0009, { seg: 8 }); }
      b.cyl(M.steel, STEEL, 0, .008, -.47, .0105, .06, { axis: 'z', seg: 10 }); b.cyl(M.steel, BLUE, 0, .008, -.476, .0155, .034, { axis: 'z', seg: 10 }); b.cyl(M.white, HOLE, 0, .008, -.4768, .0065, .001, { axis: 'z', seg: 9 });
      b.bbox(M.steel, BLUE, 0, -.044, -.12, .037, .03, .062, .004, { uvs: 4 });
      b.ext(M.steel, BLUE, [[-.4, .03], [-.392, .066], [-.384, .066], [-.376, .03]], -.002, .002); for (const s of [-1, 1]) b.ext(M.steel, BLUE, [[-.402, .03], [-.398, .07], [-.378, .07], [-.374, .03]], s * .012 - .0015, s * .012 + .0015); for (const s of [-1, 1]) b.cbox(M.steel, BLUE, s * .0085, .053, .07, .008, .02, .009);
      b.cbox(M.white, HOLE, .0212, .02, -.04, .001, .014, .13); guard(b, -.05, .038, -.03, .036); trig(b, .0, -.03);
      for (const s of [-1, 1]) b.tube(M.steel, BLUE, [[s * .0245, -.006, .12], [s * .026, .012, .15], [s * .026, .012, .33]], .0052, { seg: 7 }); b.tube(M.steel, BLUE, [[.026, .012, .33], [.026, -.03, .345], [.022, -.085, .345], [-.022, -.085, .345], [-.026, -.03, .345], [-.026, .012, .33]], .0062, { seg: 7 });
      b.group(0, -.03, .066, 0, -.24, 0, q => { q.ext(M.leather, GRIP, [[-.024, 0], [-.022, -.105], [.026, -.105], [.029, -.05], [.024, 0]], -.0165, .0165, { bev: .005, uvs: 3 }); for (const s of [-1, 1]) screw(q, s * .0165, -.055, .002, s); });
    });
    g.bolt = g.mesh('bolt', b => { b.tube(M.steel, STEEL, [[.018, .02, -.09], [.042, .02, -.09]], .0045, { seg: 7 }); b.ball(M.steel, STEEL, .046, .02, -.09, .0085, .0085, .0085, { seg: 9, rows: 5 }); });
    const mag = b => { b.ext(M.steel, STEEL, [[-.146, -.04], [-.15, -.1], [-.162, -.16], [-.18, -.215], [-.142, -.228], [-.121, -.168], [-.108, -.104], [-.104, -.04]], -.0135, .0135, { bev: .0035, uvs: 4 }); for (const s of [-1, 1]) b.ext(M.steel, BLUE, [[-.13, -.075], [-.136, -.12], [-.15, -.175], [-.143, -.177], [-.129, -.122], [-.123, -.076]], s * .0135 - .001, s * .0135 + .001); };
    g.mag = g.mesh('mag', mag); g.magDir = [0, -1, -.12];
    g.rh = g.mesh('rh', b => b.group(0, -.03, .066, 0, -.24, 0, q => { const a = new V3(...ELR).applyEuler(new THREE.Euler(.24, 0, 0)); hand(q, { hx: .0168, hz: .027, y0: -.036, dy: .0208, n: 3, index: [[.029, -.014, -.002], [.031, -.01, -.024], [.0285, -.01, -.044], [.022, -.0125, -.058], [.011, -.016, -.069], [.0015, -.017, -.074]], arm: a.toArray(), wrist: [.012, -.034, 14] }); }));
    g.lh = g.mesh('lh', b => place(b, [0, -.112, -.128], [0, 1, -.08], [-.1, 0, 1], true, { hx: .0145, hz: .024, y0: .034, dy: .0212, a0: 18, end: [252, 250, 244, 238], arm: [-.26, -.36, .6], wrist: [.012, -.05, 26] }));
    g.hold = g.mesh('hold', b => { mag(b); place(b, [0, -.17, -.146], [0, 1, .22], [-.1, 0, 1], true, { hx: .0145, hz: .024, y0: .034, dy: .0212, a0: 18, end: [252, 250, 244, 238], arm: [-.26, -.5, .4], wrist: [.012, -.05, 26] }); });
    g.rb = g.mesh('rb', b => place(b, [.046, .02, -.09], [0, 1, -.1], [.75, 0, .66], false, { hx: .0095, hz: .0095, y0: .014, dy: .0195, end: [262, 262, 256, 250], arm: [.25, -.4, .6], wrist: [.014, -.05, 28] }));
    g.muz = [0, .008, -.52]; g.eject = [.04, .03, -.04];
  },
  rifle(g) {
    g.mesh('body', b => {
      b.cyl(M.steel, STEEL, 0, .02, -.95, .0098, .8, { axis: 'z', seg: 12, r2: .0145, hs: 3 }); b.cyl(M.white, HOLE, 0, .02, -.9508, .006, .001, { axis: 'z', seg: 9 }); b.cyl(M.steel, STEEL, 0, .02, -.956, .0125, .03, { axis: 'z', seg: 10 }); b.ext(M.steel, BLUE, [[-.93, .03], [-.922, .05], [-.914, .05], [-.9, .03]], -.0022, .0022);
      b.ext(M.stock, WOOD, [[-.66, .012], [-.66, -.012], [-.62, -.022], [-.3, -.03], [-.09, -.038], [.1, -.036], [.17, -.034], [.24, -.046], [.34, -.072], [.5, -.108], [.505, -.04], [.49, .008], [.3, .012], [.24, .002], [.2, .002], [.165, .018], [.12, .018], [-.1, .016]], -.0205, .0205, { bev: .008, uvs: 1.6, edge: 1.12, smooth: false }); b.ext(M.steel, BLUE, [[.5, -.108], [.505, -.04], [.49, .008], [.5, .009], [.516, -.04], [.511, -.11]], -.0205, .0205, { bev: .003, uvs: 4 });
      for (const z of [-.6, -.36]) b.loft(M.steel, BLUE, [[z, .0235, .028, 0, .002, 3], [z + .016, .0235, .028, 0, .002, 3]], { axis: 'z', seg: 12, uvs: 4 });
      const S = [[-.15, .0165], [-.1, .0205], [.02, .0205], [.12, .019], [.15, .014]]; b.loft(M.steel, STEEL, S.map(([z, r]) => [z, r, r, 0, .022, 2.5]), { axis: 'z', seg: 12, uvs: 4 }); b.cbox(M.white, HOLE, .012, .0395, -.03, .018, .006, .085);
      b.loft(M.steel, BLACK.map(v => v * 1.3), [[-.255, .022], [-.25, .0245], [-.2, .0245], [-.185, .0165], [.03, .0165], [.045, .0215], [.1, .0215], [.105, .0195]].map(([z, r]) => [z, r, r, 0, .082]), { axis: 'z', seg: 14, uvs: 5 }); b.cyl(M.white, [.2, .32, .42], 0, .082, .1055, .0175, .0006, { axis: 'z', seg: 14, em: .18 }); b.cyl(M.white, [.25, .3, .45], 0, .082, -.2556, .02, .0006, { axis: 'z', seg: 14 }); b.cyl(M.steel, BLUE, 0, .098, -.075, .009, .014, { seg: 10 }); b.cyl(M.steel, BLUE, .016, .082, -.075, .009, .014, { axis: 'x', seg: 10 });
      for (const z of [-.13, -.015]) { b.loft(M.steel, STEEL, [[z, .02, .02, 0, .082], [z + .016, .02, .02, 0, .082]], { axis: 'z', seg: 12, uvs: 4 }); b.cbox(M.steel, STEEL, -.008, .054, z + .008, .009, .026, .016); }
      guard(b, .044, .128, -.036, .032); trig(b, .084, -.036);
    });
    g.bolt = g.group(0, .022, 0); g.mesh('bolt', b => { b.cyl(M.steel, [.68, .67, .66], 0, 0, .09, .0098, .085, { axis: 'z', seg: 10 }); b.cyl(M.steel, STEEL, 0, 0, .165, .013, .022, { axis: 'z', seg: 10 }); b.tube(M.steel, [.68, .67, .66], [[.006, 0, .115], [.028, -.006, .12], [.05, -.02, .128]], .0052, { seg: 7 }); b.ball(M.steel, STEEL, .056, -.025, .13, .0105, .0105, .0105, { seg: 9, rows: 6 }); }, g.bolt);
    const mag = b => { b.ext(M.steel, STEEL, [[-.085, -.03], [-.08, -.088], [-.008, -.096], [.01, -.03]], -.0145, .0145, { bev: .0035, uvs: 4 }); b.cbox(M.steel, BLUE, 0, -.094, -.044, .031, .005, .078); }; g.mag = g.mesh('mag', mag); g.magDir = [0, -1, 0];
    g.rh = g.mesh('rh', b => place(b, [0, -.02, .205], [0, .4, -1], [.45, 1, .3], false, { hx: .0212, hz: .029, y0: .008, dy: .0212, n: 3, arm: ELR, wrist: [.014, -.046, 22], index: [[.034, .018, .006], [.0355, .038, -.012], [.034, .056, -.03], [.028, .071, -.045], [.016, .082, -.053], [.004, .088, -.0555]] }));
    g.lh = g.mesh('lh', b => place(b, [0, -.006, -.3], ...FORE, true, { hx: .0235, hz: .0265, y0: .03, dy: .0215, arm: ELL, wrist: [.014, -.05, 32], end: [252, 252, 246, 240] }));
    g.hold = g.mesh('hold', b => { mag(b); place(b, [0, -.085, -.04], [.2, .1, -1], [-.5, -.85, 0], true, { hx: .0165, hz: .021, y0: .028, dy: .021, end: [238, 236, 230, 226], arm: [-.3, -.6, .3], wrist: [.014, -.05, 32] }); });
    g.rb = g.mesh('rb', b => place(b, [.056, -.003, .13], [-.2, 1, -.1], [.8, 0, .6], false, { hx: .0112, hz: .0112, y0: .016, dy: .0195, end: [262, 262, 256, 250], arm: [.22, -.42, .55], wrist: [.014, -.05, 28] }));
    g.muz = [0, .02, -1.0]; g.eject = [.03, .05, -.02];
  },
  lamp(g) {
    g.mesh('body', b => { const y = [.85, .66, .2]; b.loft(M.paint, y, [[-.15, .0215], [.075, .0215], [.082, .018]].map(([z, r]) => [z, r]), { axis: 'z', seg: 14, uvs: 3 }); b.loft(M.steel, BLUE, [[-.215, .037], [-.21, .039], [-.185, .038], [-.16, .024], [-.145, .0235]].map(([z, r]) => [z, r]), { axis: 'z', seg: 16, uvs: 4 }); b.cyl(M.white, [1, .95, .8], 0, 0, -.2156, .032, .001, { axis: 'z', seg: 14, em: 1.4 }); for (let i = 0; i < 4; i++) b.cyl(M.leather, BLACK, 0, 0, -.13 + i * .009, .0228, .004, { axis: 'z', seg: 14, caps: false }); b.bbox(M.leather, [.5, .15, .1], 0, .0235, -.08, .012, .006, .022, .002); });
    g.rh = g.mesh('rh', b => place(b, [0, 0, -.018], [0, .02, -1], [.6, -.8, 0], false, { hx: .0215, hz: .0215, y0: .03, dy: .0212, arm: [.2, -.34, .55], wrist: [.014, -.05, 30], end: [262, 262, 254, 246] })); g.muz = [0, 0, -.3];
  },
};

// ---------- Отделка ----------
// Цвета берутся из FIN (art.js), материалы и накладные детали — отсюда. Детали лежат на боках: место для них у каждого оружия своё
const SITE = {
  pistol: { side: ['slide', .0169, -.155, .046, .0262, .013], low: ['body', -.135, -.07, -.0165], tail: ['body', [0, -.012, .064, -.2], .0174, -.056, .003, .0115] },
  shotgun: { side: ['body', .0216, -.05, .145, .0035, .0125], low: ['body', -.6, -.47, -.0215], tail: ['body', null, .0206, -.047, .43, .021] },
  smg: { side: ['body', .0211, -.175, .085, .0035, .0125], low: ['body', -.41, -.25, -.0145], tail: ['body', [0, -.03, .066, -.24], .0167, -.055, .002, .0115] },
  rifle: { side: ['body', .0206, -.56, -.13, -.0075, .0135], low: ['body', -.57, -.42, -.0235], tail: ['body', null, .0206, -.043, .37, .0175] },
};
const SKN = [null, { [M.steel]: M.paint, [M.stock]: M.paint }, { [M.steel]: M.paint, [M.stock]: M.paint }, { [M.stock]: M.paint }, {}, { [M.steel]: M.dirt, [M.stock]: M.dirt }, { [M.stock]: M.cloth }];
const HORN = [[0, 1], [0, 0], [-.35, -.85], [-1.05, -1.15], [-1.6, -.6], [-1.4, .1], [-.85, .15], [-.75, -.3]];
function deco(b, k, n, i, c) {
  const { side: [sm, x, z0, z1, y, h], low, tail } = SITE[k], len = z1 - z0, E = { seg: 4, round: false }, both = f => { for (const s of [-1, 1]) f(s, (u, v, o = 0) => [s * (x + .0004 + o), y + v, s < 0 ? z0 + u * len : z1 - u * len]); };
  const bar = (s, m, t, v, w, a = 0, e = 1, o) => { const u = s < 0 ? z0 + (a + e) / 2 * len : z1 - (a + e) / 2 * len; b.cbox(m, t, s * (x + .0003), y + v, u, .001, w, (e - a) * len, o); };
  const rear = f => { if (n !== tail[0]) return; const [, g, tx, ty, tz, r] = tail, go = b => { for (const s of [-1, 1]) f(b, s, (u, v, o = 0) => [s * (tx + .0004 + o), ty + v * r, tz + (s < 0 ? u : -u) * r], r, tx, ty, tz); }; if (g) b.group(g[0], g[1], g[2], 0, g[3], 0, go); else go(b); };
  const horns = (b, at, k, u0, v0) => { for (const m of [-1, 1]) b.tube(M.white, c.a, HORN.map(([u, v]) => at(u0 + m * u * k[0], v0 - v * k[1])), k[2], E); };
  if (i === 1) { if (n === sm) both((s, at) => { bar(s, M.paint, c.a, h * .1, h * .34); bar(s, M.paint, [.6, .16, .13], -h * .33, h * .16); const w = h * 1.9 / len, u = .3, q = (uu, v, a, e) => { const p = at(u + uu * w, v, .0016); b.cbox(M.white, HOLE, p[0], p[1], p[2], .0006, e * h, a * h); }; const p = at(u, 0); b.cbox(M.paint, c.a, p[0], p[1], p[2], .0026, h * 1.12, h * 1.9); q(-.28, .18 * h, .13, .4); q(-.16, -.03 * h, .5, .13); q(-.02, 0, .13, .8); q(.24, 0, .15, .8); }); }
  if (i === 2) { if (n === sm) both((s, at) => { const N = Math.max(4, Math.round(len / (h * 2.1))); for (let j = 0; j < N; j++) { const u = (j + .15) / N, w = .42 / N, d = .3 / N, q = [at(u, -h * .55), at(u + w, -h * .55), at(u + w + d, h * .55), at(u + d, h * .55)].map(p => [p[2], p[1]]); b.ext(M.paint, [.11, .11, .12], q, s > 0 ? x : -x - .0009, s > 0 ? x + .0009 : -x); } const p = at(.96, h * .2); b.cyl(M.leather, GUM, s > 0 ? p[0] : p[0] - .003, p[1], p[2], h * .42, .003, { axis: 'x', seg: 9 }); b.cyl(M.white, c.a, s > 0 ? p[0] + .002 : p[0] - .0042, p[1], p[2], h * .28, .0022, { axis: 'x', seg: 8, em: 2.2 }); }); }
  if (i === 3) { if (n === sm) both((s, at) => { b.tube(M.white, c.a, [at(0, 0), at(.17, h * .3), at(.3, -h * .2), at(.5, h * .22), at(.72, -h * .12), at(1, .1 * h)], h * .055, { ...E, em: 1.1 }); for (const [u, v, a, e] of [[.17, .3, .25, .62], [.3, -.2, .37, -.6], [.5, .22, .57, .6], [.72, -.12, .78, -.55]]) b.tube(M.white, c.a, [at(u, v * h), at(a, e * h)], [h * .05, h * .02], { ...E, em: 1.1 }); }); if (n === low[0]) for (let j = 0; j < 7; j++) { const z = low[1] + (low[2] - low[1]) * (j + .5) / 7, d = [.022, .012, .03, .015, .025, .01, .018][j]; b.cyl(M.white, [.8, .93, 1], (j % 2 ? .003 : -.003), low[3] - d, z, .0004, d + .004, { seg: 5, r2: .0042, em: .12 }); } }
  if (i === 4) { if (n === sm) both((s, at) => { for (const v of [-.52, .52]) bar(s, M.steel, c.b, v * h, h * .07); const N = Math.max(3, Math.round(len / .032)), P = []; for (let j = 0; j <= N * 4; j++) P.push(at(.02 + .96 * j / N / 4, Math.sin(j * Math.PI / 2) * h * .27)); b.tube(M.steel, c.b, P, h * .05, E); }); rear((b, s, at, r, tx, ty, tz) => { const a = s > 0 ? tx - .001 : -tx - .0014, cy = (m, t, q, o) => b.cyl(m, t, s > 0 ? tx - .001 : -tx - o + .001, ty, tz, q * r, o, { axis: 'x', seg: 14 }); cy(M.steel, c.a, 1, .003); cy(M.steel, c.b, .74, .0036); cy(M.steel, c.a, .26, .005); for (let j = 0; j < 4; j++) { const g = j * Math.PI / 4; b.tube(M.steel, c.a, [at(Math.cos(g) * .8, Math.sin(g) * .8, .0034), at(-Math.cos(g) * .8, -Math.sin(g) * .8, .0034)], r * .07, E); } }); }
  if (i === 5) { const hot = [[1, .32, .05], [1, .8, .3]], crack = (b, L) => L.forEach(P => { b.tube(M.white, hot[0], P, h * .1, { ...E, em: 1.5 }); }); if (n === sm) both((s, at) => { const L = [[0, .1], [.16, -.3], [.3, .28], [.52, -.18], [.7, .3], [.96, -.1]], p = (u, v) => at(u, v * h); crack(b, [L.map(q => p(...q)), [p(.3, .28), p(.25, .62)], [p(.52, -.18), p(.6, -.62)], [p(.7, .3), p(.78, .6)]]); b.tube(M.white, hot[1], L.slice(1, 5).map(q => { const a = p(...q); a[0] += s * h * .07; return a; }), h * .045, { ...E, em: 2.4 }); }); rear((b, s, at) => crack(b, [[at(-1.4, .7), at(-.6, -.2), at(.2, .5), at(1.2, -.7)], [at(.2, .5), at(.5, 1.2)]])); }
  if (i === 6) { if (n === sm) both((s, at) => { bar(s, M.cloth, [.7, .13, .12], 0, h * 1.15); for (const v of [-.62, .62]) bar(s, M.white, c.a, v * h, h * .09); const N = Math.max(3, Math.round(len / (h * 3.4))); for (let j = 0; j < N; j++) horns(b, (u, v) => at(u, v, .0008), [h * .72 / len, h * .34, h * .062], (j + .5) / N, h * .02); }); rear((b, s, at, r) => horns(b, at, [.72, .72, r * .1], 0, 0)); }
}
// Одна деталь оружия в отделке i. Краски подменяются только на время сборки
const ROLE = [[STEEL, 's'], [BLUE, 'b'], [WOOD, 'w'], [GRIP, 'l']], put = (to, v) => v.forEach((x, i) => { to[i] = x; });
const shape = (f, k, n, i) => { const c = FIN[i] || FIN[0], re = SKN[i]; for (const [a, r] of ROLE) put(a, c[r]); try { return dynGeo(b => { if (re) { const v = b.vert; b.vert = (p, q, u, w, m, t, e, g) => v.call(b, p, q, u, w, re[m] ?? m, t, e, g); } f(b); if (re) delete b.vert; if (i && SITE[k]) deco(b, k, n, i, c); }); } finally { for (const [a, r] of ROLE) put(a, FIN[0][r]); } };
export const GUNS = ['pistol', 'shotgun', 'smg', 'rifle'];

// Оптика у глаза: мир виден в круге во весь экран, вокруг темно. Рисуется первой, поэтому закрытое ею видеочип не считает.
// Место и размер заданы прямо на экране: круг всегда вокруг точки прицела
export class Scope {
  constructor(parent) {
    const u = this.u = { uR: { value: 1 }, uO: { value: new THREE.Vector2() } }, vs = `uniform float uR; uniform vec2 uO; out float r; void main(){ r=position.z; vec2 q=position.xy*uR+uO; gl_Position=vec4(q.x*projectionMatrix[0][0]/projectionMatrix[1][1],q.y,-.9999,1.); }`;
    const ring = R => { const p = [], ix = [], N = 72; R.forEach(q => { for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; p.push(Math.cos(a) * q, Math.sin(a) * q, q); } }); for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; };
    const mk = (R, fs, o, order) => { const m = new THREE.Mesh(ring(R), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: vs, side: THREE.DoubleSide, fragmentShader: `precision mediump float; in float r; out vec4 o; void main(){ ${fs} }`, ...o })); m.frustumCulled = false; m.renderOrder = order; return m; };
    this.g = new THREE.Group(); this.g.visible = false; this.g.add(mk([.9, .925, .95, 6], 'float k=max(0.,1.-abs(r-.925)/.025); o=vec4(vec3(.1,.105,.115)*k*k+.004,1.);', {}, -2), mk([.7, .8, .905], 'float k=clamp((r-.7)/.2,0.,1.); o=vec4(0.,0.,0.,k*k*.8);', { transparent: true, depthTest: false, depthWrite: false }, 8)); parent.add(this.g);
  }
  // k: 0 — прицел ещё подносится к глазу, 1 — у глаза; x, y — качание, kick — отдача
  set(on, k = 1, x = 0, y = 0, kick = 0) { this.g.visible = on; if (!on) return; this.u.uR.value = 1 + (1 - k) * .5 + kick * .1; this.u.uO.value.set(x, y + kick * .05); }
}
const AWAY = [-.16, -.42, .2], set = (m, p) => m.position.set(p[0], p[1], p[2]);
const rough = (g, s) => {
  const o = g.clone(), p = o.attributes.position, L = [], q = i => p.getX(i) + ',' + p.getY(i) + ',' + p.getZ(i), seen = new Set(), n = g.index ? g.index.count : p.count, at = i => g.index ? g.index.getX(i) : i; for (let i = 0; i < p.count; i++) p.setXYZ(i, Math.round(p.getX(i) / s) * s, Math.round(p.getY(i) / s) * s, Math.round(p.getZ(i) / s) * s);
  for (let i = 0; i < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2), A = q(a), B = q(b), C = q(c); if (A === B || B === C || A === C) continue; const k = [A, B, C].sort().join(); if (seen.has(k)) continue; seen.add(k); L.push(a, b, c); } o.setIndex(L); return o;
};
export class Weapons {
  constructor(view, mat) {
    this.vm = {}; this.g = {}; this.t = 0; this.out = { p0: [0, 0, 0], r0: [0, 0, 0] }; this.calm = '';
    for (const k in BUILD) { const root = new THREE.Group(), g = this.g[k] = { root, group: (x = 0, y = 0, z = 0) => { const q = new THREE.Group(); q.position.set(x, y, z); root.add(q); return q; }, mesh: (n, f, p) => { const m = new THREE.Mesh(dynGeo(f), mat); m.name = n; m.userData.f = f; (p || root).add(m); return m; } }; BUILD[k](g); for (const n of ['hold', 'rack', 'rb']) if (g[n]) g[n].visible = false; view.add(root); this.vm[k] = root; }
    // Вылетающая гильза
    this.case = new THREE.Mesh(dynGeo(b => { b.cyl(M.steel, BRASS, 0, 0, -.018, .0065, .034, { axis: 'z', seg: 8 }); }), mat); this.case.visible = false; view.add(this.case); this.cv = [0, 0, 0]; this.ct = 0;
  }
  // Руки и рукава под выбранную внешность: q — { skin, coat, plain }. Пересобираются только кисти, оружие остаётся прежним
  // kind — покрой купленной куртки, guns — отделка четырёх видов оружия
  dress(q) {
    const key = [...q.skin, ...q.coat, q.kind || 0].join(), all = key !== (this.worn ||= [...SKIN, ...COAT, 0].join()), fin = this.fin ||= {}; this.worn = key; WEAR.kind = q.kind || 0;
    put(NAIL, q.skin.map((v, i) => Math.min(1, v * [1.125, 1.18, 1.28][i]))); put(SKIN, q.skin); put(COAT, q.coat); put(CUFF, q.plain ? [.27, .32, .36] : q.coat.map(v => v * .75));
    for (const k in this.g) { const i = q.guns?.[GUNS.indexOf(k)] || 0, was = fin[k] || 0; fin[k] = i; this.g[k].root.traverse(m => { if (!m.isMesh || !(i !== was && !/^(lh|rh|rack|rb)$/.test(m.name) || all && /^(lh|rh|hold|rack|rb)$/.test(m.name))) return; m.geometry.dispose(); m.geometry = shape(m.userData.f, k, m.name, i); }); }
  }
  // Оружие в руках напарника: ствол смотрит вдоль −z, рукоять у начала координат
  held(k, i = 0) { return (this.hg ||= {})[k + i] ||= this.bare(k, i); }
  // То же издали: вершины сдвинуты к сетке 2 см, исчезнувшие треугольники выброшены. Полная модель весит больше, чем вся дальняя фигура
  far(k, i = 0) { return (this.fg ||= {})[k + i] ||= rough(this.held(k, i), .02); }
  bare(k, i = 0) { const root = this.g[k].root, L = []; root.updateWorldMatrix(true, true); const inv = root.matrixWorld.clone().invert(); root.traverse(m => { if (!m.isMesh || /^(lh|rh|hold|rack|rb)$/.test(m.name)) return; const g = shape(m.userData.f, k, m.name, i); g.applyMatrix4(inv.clone().multiply(m.matrixWorld)); L.push(g); }); const g = mergeGeometries(L); g.computeBoundingSphere(); return g; }
  // Та же модель без рук, лежащая на боку, — для предмета, который можно подобрать
  pickup(k) { const root = this.g[k].root, L = []; root.updateWorldMatrix(true, true); const inv = root.matrixWorld.clone().invert(); root.traverse(m => { if (!m.isMesh || /^(lh|rh|hold|rack|rb|lamp)$/.test(m.name)) return; const g = shape(m.userData.f, k, m.name, 0); g.applyMatrix4(inv.clone().multiply(m.matrixWorld)); L.push(g); }); const g = mergeGeometries(L); g.rotateZ(Math.PI / 2); g.computeBoundingBox(); const b = g.boundingBox; g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.computeBoundingSphere(); return g; }
  // Поза на текущий кадр. s: { cur, rel (0…1 или -1), first, last, kick, since — секунд после выстрела, empty, pumpT }
  update(dt, s) {
    const g = this.g[s.cur], out = this.out; out.p = out.p0; out.r = out.r0; out.p.fill(0); out.r.fill(0); if (!g) return out; const t = s.rel, R = t >= 0;
    // Оружие в покое: всё уже на своих местах, пересчитывать нечего
    const rest = !R && s.since > 1.1 && !(s.pumpT > 0) && this.ct <= 0 && !(this.ejT > 0); if (rest && this.calm === s.cur && this.calmE === s.empty) return out; this.calm = rest ? s.cur : ''; this.calmE = s.empty;
    if (g.lh) { g.lh.visible = true; set(g.lh, [0, 0, 0]); g.lh.rotation.set(0, 0, 0); } if (g.rh) { g.rh.visible = true; set(g.rh, [0, 0, 0]); } if (g.hold) g.hold.visible = false; if (g.rack) g.rack.visible = false; if (g.rb) g.rb.visible = false; if (g.mag) { g.mag.visible = true; set(g.mag, [0, 0, 0]); }
    const away = AWAY, magSwap = (a, b2) => { // левая рука уносит пустой магазин и приносит полный
      const [t0, t1, t2, t3] = a; const d = t < t2 ? kf(t, [[t0, 0], [t1, .3]]) : 0; if (t < t2) { set(g.mag, g.magDir.map(v => v * d)); g.mag.visible = t < t1; } else g.mag.visible = t >= t3;
      if (t < b2) { const q = kf(t, [[t0, [0, 0, 0]], [t0 + .13, away], [b2 - .1, away], [b2, [0, 0, 0]]]); set(g.lh, q); g.lh.visible = t < t0 + .13 || t > b2 - .1; }
      if (t > t1 - .02 && t < t3 + .13) { g.hold.visible = true; const e = kf(t, [[t1, .34], [t2, .1], [t3 - .05, .035], [t3, 0]]); const o = t > t3 ? kf(t, [[t3, [0, 0, 0]], [t3 + .13, away]]) : [-.12 * (e / .34) ** 2, 0, .1 * (e / .34) ** 2]; set(g.hold, g.magDir.map((v, i) => v * e + o[i])); } };
    if (s.cur === 'pistol') {
      let z = 0; const f = s.since; if (f < .16) z = kf(f, [[0, 0], [.028, .052], [.06, .05], [.15, 0]]); if (s.empty && !R) z = f < .03 ? z : .046;
      if (R) { magSwap([.08, .24, .4, .56], .92); if (s.wasEmpty) z = .046; if (t > .66 && t < .86) { z = kf(t, [[.68, s.wasEmpty ? .046 : 0], [.77, .056], [.79, .056], [.82, 0]]); } else if (t >= .86) z = 0;
        if (t > .62 && t < .88) { g.lh.visible = false; g.hold.visible = false; g.rack.visible = true; const e = kf(t, [[.62, [-.12, -.16, .12]], [.69, [0, 0, 0]], [.8, [0, 0, 0]], [.88, [-.1, -.12, .14]]]); set(g.rack, [e[0], e[1], e[2] + (t < .8 ? z : .056)]); } else if (t >= .88) { const e = kf(t, [[.88, [-.08, -.12, .1]], [.98, [0, 0, 0]]]); g.lh.visible = true; set(g.lh, e); g.hold.visible = false; }
        out.r = kf(t, [[0, [0, 0, 0]], [.12, [.22, .2, -.42]], [.54, [.2, .2, -.42]], [.575, [.27, .2, -.4]], [.66, [.06, .3, -.12]], [.8, [.1, .32, -.1]], [.83, [.0, .28, -.1]], [1, [0, 0, 0]]]); out.p = kf(t, [[0, [0, 0, 0]], [.12, [-.1, .135, 0]], [.54, [-.1, .135, 0]], [.575, [-.1, .155, 0]], [.66, [-.06, .05, 0]], [.84, [-.05, .03, 0]], [1, [0, 0, 0]]]); }
      g.slide.position.z = z;
    } else if (s.cur === 'shotgun') {
      let z = 0; const f = s.since; if (f < .9) z = kf(f, [[.26, 0], [.4, .1], [.47, .1], [.62, 0]]); if (s.pumpT > 0) z = Math.max(z, kf(1 - s.pumpT / .42, [[.1, 0], [.45, .1], [.55, .1], [.95, 0]]));
      if (R) { const low = [-.12, -.3, .16]; if (s.first && t < .3) { g.lh.visible = true; set(g.lh, kf(t, [[0, [0, 0, 0]], [.3, [-.14, -.36, .3]]])); } else g.lh.visible = false; if (!s.first || t >= .3) { g.hold.visible = t < .97; const e = kf(t, [[.28, low], [.56, [-.006, -.03, .03]], [.64, [0, -.004, .01]], [.78, [0, .026, -.045]], [.84, [0, -.01, -.02]], [1, low]]); set(g.hold, e); } const k = s.first ? kf(t, [[0, 0], [.35, 1]]) : 1, n = kf(t, [[.6, 0], [.76, 1], [.95, 0]]); out.r = [.1 * k + n * .035, .2 * k, -.62 * k]; out.p = [-.07 * k, (.075 + n * .012) * k, .02 * k]; }
      else if (s.pumpT > 0) { const k = clamp(s.pumpT / .42) ** 1.5; out.r = [.1 * k, .2 * k, -.62 * k]; out.p = [-.07 * k, .075 * k, .02 * k]; const h = kf(1 - s.pumpT / .42, [[0, [-.1, -.24, .2]], [.12, [0, 0, 0]]]); set(g.lh, h); }
      g.pump.position.z = z; out.r[0] += z * .35; out.p[2] += z * .16;
    } else if (s.cur === 'smg') {
      let z = 0; if (s.since < .085) z = kf(s.since, [[0, 0], [.03, .075], [.08, 0]]);
      if (R) { magSwap([.08, .24, .38, .54], .74); if (t > .7 && t < .95) { const e = kf(t, [[.7, [-.02, -.05, .12]], [.77, [0, 0, 0]], [.88, [0, 0, 0]], [.95, [-.02, -.05, .12]]]); z = kf(t, [[.78, 0], [.85, .09], [.88, 0]]); g.rh.visible = false; g.rb.visible = true; set(g.rb, [e[0], e[1], e[2] + (t < .86 ? z : .09 * (1 - kf(t, [[.86, 0], [.95, 1]])))]); } out.r = kf(t, [[0, [0, 0, 0]], [.12, [.14, .12, -.4]], [.52, [.12, .12, -.4]], [.56, [.18, .12, -.38]], [.7, [.05, .1, .12]], [.88, [.03, .1, .12]], [1, [0, 0, 0]]]); out.p = kf(t, [[0, [0, 0, 0]], [.12, [-.07, .11, 0]], [.52, [-.07, .11, 0]], [.56, [-.07, .125, 0]], [.75, [-.05, .02, 0]], [1, [0, 0, 0]]]); }
      g.bolt.position.z = z;
    } else if (s.cur === 'rifle') {
      let u = 0, z = 0, hand = null; const cyc = (q, a) => { u = kf(q, [[a[0], 0], [a[1], 1], [a[3], 1], [a[4], 0]]); z = kf(q, [[a[1], 0], [a[2], .085], [a[2] + (a[3] - a[2]) * .25, .085], [a[3], 0]]); hand = kf(q, [[a[0] - (a[1] - a[0]) * 1.6, [-.05, -.03, .06]], [a[0], [0, 0, 0]], [a[4], [0, 0, 0]], [a[4] + (a[1] - a[0]) * 1.6, [-.05, -.03, .06]]]); if (q < a[0] - (a[1] - a[0]) * 1.6 || q > a[4] + (a[1] - a[0]) * 1.6) hand = null; };
      if (!R && s.since < 1.05 && !s.empty) { cyc(s.since, [.32, .4, .54, .72, .8]); out.r[2] = -.12 * kf(s.since, [[.2, 0], [.36, 1], [.78, 1], [.98, 0]]); out.p[1] = -.02 * u; }
      if (R) { magSwap([.06, .22, .36, .52], .72); cyc(t, [.7, .74, .81, .89, .93]); out.r = kf(t, [[0, [0, 0, 0]], [.12, [.14, .16, -.34]], [.5, [.12, .16, -.34]], [.54, [.17, .16, -.32]], [.7, [.05, .1, -.1]], [.9, [.05, .1, -.1]], [1, [0, 0, 0]]]); out.p = kf(t, [[0, [0, 0, 0]], [.12, [-.06, .06, .03]], [.5, [-.06, .06, .03]], [.54, [-.06, .076, .03]], [.75, [-.05, .02, 0]], [1, [0, 0, 0]]]); }
      g.bolt.rotation.z = u * 1.05; g.bolt.position.z = z; if (hand) { g.rh.visible = false; g.rb.visible = true; const c = Math.cos(u * 1.05), q = Math.sin(u * 1.05), bx = .056, by = -.025; g.rb.position.set(hand[0] + bx * c - by * q - bx, hand[1] + bx * q + by * c - by, hand[2] + z); }
    }
    if (this.ct > 0) { this.ct -= dt; this.cv[1] -= 6.5 * dt; const p = this.case.position; p.x += this.cv[0] * dt; p.y += this.cv[1] * dt; p.z += this.cv[2] * dt; this.case.rotation.x += dt * 17; this.case.rotation.y += dt * 11; if (this.ct <= 0) this.case.visible = false; } if (this.ejT > 0 && (this.ejT -= dt) <= 0) this.eject(s.cur);
    return out;
  }
  fired(k) { this.ejT = { pistol: .03, smg: .02, shotgun: .36, rifle: .52 }[k]; }
  eject(k) { const g = this.g[k]; if (!g?.eject) return; this.case.position.set(...g.eject); this.case.scale.setScalar(k === 'shotgun' ? 1.6 : k === 'rifle' ? 1.35 : 1); this.cv = [1.1 + Math.random() * .5, 1.5 + Math.random() * .5, .35]; this.ct = .55; this.case.visible = true; }
}
