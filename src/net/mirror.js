// Зеркало редактора: своя маленькая сцена с одной фигурой. Мир игры в это время не рисуется вовсе.
import * as THREE from 'three';
import { Avatar } from './avatar.js';
import { dropBody } from '../bodies.js';
import { MAT as M, dynGeo, makeMaterial, G } from '../gfx.js';

const FR = new THREE.Frustum(), PV = new THREE.Matrix4();
export class Mirror {
  constructor(game) {
    this.game = game; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 2, .1, 40); this.time = 0; this.turn = .45; this.vel = 0; this.s = { x: 0, z: 0, yaw: 0, pitch: 0, gun: '', aim: false, down: false }; this.act = ''; this.t = 0;
    const lit = (x, y, z, o) => { o.set(1.05, 1, .96); o.dir?.set(.45, .55, .7).normalize(); }; const me = this; this.host = { scene: this.scene, get arms() { return game.arms; }, level: { probe: lit }, get time() { return me.time; } };
    this.floor = new THREE.Mesh(dynGeo(b => { b.cyl(M.steel, [.5, .48, .45], 0, -.06, 0, .62, .05, { seg: 28 }); b.cyl(M.hazard, [.75, .7, .6], 0, -.012, 0, .6, .01, { seg: 28 }); }), makeMaterial({ dynamic: { probe: { value: new THREE.Vector3(.35, .34, .34) }, seen: 1 } })); this.scene.add(this.floor);
  }
  show(look) { const old = this.av?.look; if (!this.av) this.av = new Avatar(this.host, look); else this.av.wear(look); this.av.probeT = 0; if (old && old !== look) dropBody('pl:' + old); }
  // Показать движение: ожидание, ходьба, бег, выстрел, перезарядка, падение
  play(a) { this.act = a; this.t = 0; }
  drag(dx) { this.vel = dx * .012; this.turn += this.vel; this.held = .15; }
  update(dt) {
    const a = this.av, s = this.s; this.time += dt; this.t += dt; if ((this.held = (this.held || 0) - dt) < 0) { this.vel *= .5 ** (dt * 5); this.turn += this.vel; } if (!a) return; const m = this.act, v = m === 'walk' ? 2.1 : m === 'run' ? 4.4 : 0;
    s.gun = m === 'fire' || m === 'load' ? 'smg' : m === 'aim' ? 'rifle' : ''; s.aim = m === 'aim' || m === 'fire'; s.down = m === 'fall' && this.t % 4.5 < 3; if (m === 'fire' && (this.shotT = (this.shotT || 0) - dt) < 0) { this.shotT = this.t % 1.4 < .7 ? .1 : .4; a.fire(); } if (m === 'load' && a.rel <= 0 && this.t % 3 > .4) a.reload(2);
    a.update(dt, s); a.speed = v; a.rig.ls = v; if (v) a.rig.advance(v * dt, v);
  }
  // Фигура стоит слева от списка: экран делится, а не перекрывается
  frame(renderer, w, h) {
    const c = this.cam, a = this.av, tall = w < h; c.aspect = w / h; c.fov = 30; c.position.set(0, 1.08, 4.05); c.rotation.set(-.045, 0, 0); if (tall) c.clearViewOffset(); else c.setViewOffset(w, h, w * .255, 0, w, h); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.floor.rotation.y = this.turn; if (a) { a.rig.root.rotation.y = this.turn; FR.setFromProjectionMatrix(PV.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); a.rig.see(FR, 0, 4); }
    const f = G.uFogD.value; G.uFogD.value = 0; renderer.setClearColor(0x0d1316); renderer.render(this.scene, c); G.uFogD.value = f;
  }
  close() { if (!this.av) return; this.av.dispose(); dropBody('pl:' + this.av.look); this.av = null; }
}
