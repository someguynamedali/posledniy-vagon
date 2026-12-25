// Подвижное на сцене: фигуры, пятна теней и вещи. Чего нет в кадре, то не считается и не рисуется
import * as THREE from 'three';
import { makeMaterial } from './gfx.js';
import { Q } from './quality.js';

const PV = new THREE.Matrix4(), FR = new THREE.Frustum(), SP = new THREE.Sphere(), BLOBS = 12;
// Мелкие припасы вдали не рисуются (см. Q.item). Всё остальное — топливо, ключи, находки задания — видно с любого расстояния
const SMALL = new Set(['ammo', 'shells', 'smga', 'rifa', 'med', 'flares', 'bolts', 'part', 'tape']);
// Запись с проверкой: в видеопамять уходит только то, что действительно изменилось. Сравнивать нужно после округления до одинарной точности:
// без него почти любое число «отличается» от записанного, и неподвижные вещи отправлялись бы каждый кадр
const R = Math.fround, put = (to, at, from, n) => { let same = true; for (let i = 0; i < n; i++) { const v = R(from[i]); if (to[at + i] !== v) { to[at + i] = v; same = false; } } return !same; }, C = [0, 0, 0], LIFT = [0, .02, 0];

export class Stage {
  constructor(scene) {
    this.scene = scene; this.kinds = new Map(); this.list = []; this.mat = makeMaterial({ dynamic: { seen: 1 } }); this.shade = 1; this.drawn = 0; this.close = [];
    const g = new THREE.PlaneGeometry(1.2, 1.2); g.rotateX(-Math.PI / 2); const s = this.blobs = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, vertexShader: 'out vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'precision mediump float; in vec2 u; out vec4 o; void main(){ float d=length(u-.5)*2.; o=vec4(0.,0.,0.,.55*smoothstep(1.,.2,d)); }' }), BLOBS);
    s.instanceMatrix.setUsage(THREE.DynamicDrawUsage); s.frustumCulled = false; s.matrixAutoUpdate = false; s.renderOrder = 1; s.count = 0; s.visible = false; scene.add(s);
  }
  // Станция уходит: её вещей больше нет, буферы остаются для следующей
  clear() { this.list = []; this.of = null; for (const q of this.kinds.values()) if (q.mesh) { q.mesh.count = 0; q.mesh.visible = false; } }
  // Вещи одного вида рисуются одним вызовом. Сама вещь — пустой объект: главы двигают и прячут его, как обычную модель.
  // Буферы переходят со станции на станцию и растут, только если вещей стало больше
  fill(items, geo, more = []) {
    for (const q of this.kinds.values()) q.need = 0; this.of = items; this.list = [...Object.values(items), ...more];
    for (const i of this.list) { const k = i.d.k; let q = this.kinds.get(k); if (!q) this.kinds.set(k, q = { mesh: null, cap: 0, need: 0, n: 0 }); q.need++; i.kind = q; i.vital = !SMALL.has(k) || !!i.d.n; }
    for (const [k, q] of this.kinds) if (q.need > q.cap) {
      if (q.mesh) { q.mesh.removeFromParent(); q.mesh.dispose(); } q.cap = Math.max(4, q.need); const m = q.mesh = new THREE.InstancedMesh(geo(k), this.mat, q.cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(q.cap * 3), 3); for (const a of [m.instanceMatrix, m.instanceColor]) a.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.matrixAutoUpdate = false; m.count = 0; m.visible = false; const s = m.geometry.boundingSphere; q.r = s.center.length() + s.radius; this.scene.add(m); }
  }
  // Фигура в кадре? Заодно запоминаем тех, кому по расстоянию положена самая подробная модель
  fig(r, x, z) { if (!r.see(FR, x, z)) return false; if (!r.lod) this.close.push(r); return true; }
  // Толпа вплотную: подробными остаются n ближайших, остальным хватает средней модели. Запас 0,6 м — чтобы двое рядом не менялись ролями на каждом шаге
  crowd(n) {
    const L = this.close; if (L.length > n) { for (const r of L) r.rank = r.away - (r.top ? .6 : 0); for (let i = 0; i < n; i++) { let k = i; for (let j = i + 1; j < L.length; j++) if (L[j].rank < L[k].rank) k = j; const t = L[i]; L[i] = L[k]; L[k] = t; } }
    for (let i = 0; i < L.length; i++) { const r = L[i]; r.top = i < n; if (!r.top) r.mesh.geometry = r.geo[1]; } L.length = 0;
  }
  // Перед каждым кадром, когда камера уже на месте
  look(cam, g) {
    FR.setFromProjectionMatrix(PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const e = cam.matrixWorld.elements, x = e[12], z = e[14], S = this.blobs, B = S.instanceMatrix, b = B.array; let n = 0, seen = 0;
    for (const q of g.enemies) if (this.fig(q.rig, x, z)) { seen++; if (this.shade && n < BLOBS && q.type !== 'c' && (q.alive || q.t < 7)) { const m = q.rig.root.matrixWorld.elements; LIFT[0] = m[12]; LIFT[2] = m[14]; if (put(b, n * 16 + 12, LIFT, 3)) B.needsUpdate = true; n++; } }
    S.count = n; S.visible = n > 0; for (const q of g.phantoms) if (this.fig(q.rig, x, z)) seen++; for (const q of g.npcs) if (this.fig(q.rig, x, z)) seen++; if (g.net) for (const q of g.net.avatars) { if (!this.fig(q.rig, x, z)) { q.hide(); continue; } seen++; if (this.shade && n < BLOBS) { const m = q.rig.root.matrixWorld.elements; LIFT[0] = m[12]; LIFT[2] = m[14]; if (put(b, n * 16 + 12, LIFT, 3)) B.needsUpdate = true; S.count = ++n; S.visible = true; } } this.drawn = seen; this.crowd(g.net?.avatars.length > 2 ? Math.max(1, Q.crowd - 1) : Q.crowd); /* в большой компании самых подробных фигур на одну меньше */
    // Вещи станции едут вместе с ней: при отправлении и прибытии они не висят в воздухе у окна
    const L = g.level, st = L.station, far = Q.item * Q.item; for (const q of this.kinds.values()) q.n = 0;
    for (const i of this.list) {
      const o = i.mesh; if (!o.visible) continue; const p = o.position, ox = st.position.x && !L.inTrain(p.x, 1, p.z) ? st.position.x : 0; if (!st.visible && !L.inTrain(p.x, 1, p.z)) continue; const dx = p.x + ox - x, dz = p.z - z; if (!i.vital && dx * dx + dz * dz > far) continue;
      const q = i.kind; SP.center.set(p.x + ox, p.y, p.z); SP.radius = q.r * o.scale.x; if (!FR.intersectsSphere(SP)) continue; o.updateMatrix(); const m = o.matrix.elements, v = i.probe.value, k = q.n++; m[12] += ox; C[0] = v.x; C[1] = v.y; C[2] = v.z; if (put(q.mesh.instanceMatrix.array, k * 16, m, 16)) q.mesh.instanceMatrix.needsUpdate = true; if (put(q.mesh.instanceColor.array, k * 3, C, 3)) q.mesh.instanceColor.needsUpdate = true;
    }
    for (const q of this.kinds.values()) if (q.mesh) { q.mesh.count = q.n; q.mesh.visible = q.n > 0; }
  }
  meshes() { return [...this.kinds.values()].filter(q => q.need && q.mesh).map(q => q.mesh.geometry); }
}
