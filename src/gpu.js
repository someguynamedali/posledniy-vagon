// Работа с видеочипом, о которой не знает three.js: прогрев моделей до показа, ожидание очереди и пробный замер скорости
import * as THREE from 'three';
import { makeMaterial } from './gfx.js';
import { pace } from './pace.js';

export class Gpu {
  constructor(renderer) { this.r = renderer; this.gl = renderer.getContext(); this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(70, 1, .1, 200); this.mat = makeMaterial(); this.pool = []; this.px = new Uint8Array(4); this.v = new THREE.Vector4(); }
  // Модели уходят в видеопамять порциями, пока на экране титр. Без этого каждая новая комната и каждый новый враг давали бы рывок
  async warm(list, step) {
    const { r, scene } = this; r.getViewport(this.v); r.setViewport(0, 0, 4, 4); const L = [...new Set(list)].filter(g => g?.attributes.position?.array); pace.start();
    try { for (let i = 0; i < L.length;) { let n = 0, k = 0; scene.clear(); while (i < L.length && n < 16000 && k < 10) { const g = L[i++], m = this.pool[k] ||= new THREE.Mesh(undefined, this.mat); m.geometry = g; m.frustumCulled = false; if (g.index) g.setDrawRange(0, Infinity); scene.add(m); n += g.attributes.position.count; k++; } r.render(scene, this.cam); this.gl.flush(); await step?.(i / L.length); await pace.rest(); } } finally { scene.clear(); for (const m of this.pool) m.geometry = null; r.setViewport(this.v); }
    await this.settled(1500);
  }
  // Дождаться, пока видеочип закончит всё, что ему отдали
  async settled(max) { const { gl } = this, s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); if (!s) return; gl.flush(); while (performance.now() - t < max && !gl.isContextLost()) { await new Promise(f => setTimeout(f, 8)); if (gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED) break; } gl.deleteSync(s); }
  // Сколько миллисекунд занимает целый кадр: чтение пикселя заставляет дождаться конца отрисовки, поэтому частота экрана не мешает
  measure(draw, n = 5) { const { gl, px } = this, T = []; for (let i = 0; i <= n; i++) { const t = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i) T.push(performance.now() - t); } return T.sort((a, b) => a - b)[n >> 1]; }
}
