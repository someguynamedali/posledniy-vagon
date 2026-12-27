// Фигура другого игрока: общий человеческий скелет, внешность из кода, оружие в руках.
// Анимации: ожидание, ходьба, бег, прицеливание, выстрел, перезарядка, удар, лечение, падение и подъём.
import * as THREE from 'three';
import { Rig } from '../rig.js';
import { makeMaterial, dropMaterial } from '../gfx.js';
import { playerType } from '../bodies.js';
import { Q } from '../quality.js';
import { GUNS } from '../weapons.js';
import { guns } from '../looks.js';

const V3 = THREE.Vector3, sm = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, lerp = (a, b, k) => a + (b - a) * k, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// Точки хвата в координатах оружия: запястья правой и левой руки. Фигура смотрит вдоль +z, поэтому её правая рука — aL (x < 0), левая — aR
const GRIP = { pistol: [[.026, -.05, .09], [-.03, -.062, .085]], shotgun: [[.026, -.06, .27], [-.035, -.075, -.08]], smg: [[.026, -.065, .11], [-.03, -.13, .005]], rifle: [[.026, -.06, .25], [-.035, -.075, -.05]] };
// Развороты кисти в координатах оружия. Обхват: ладонь к рукояти, пальцы вперёд и внутрь, большой палец сверху. Снизу: ладонь вверх, под цевьём
const quat = (x, y) => { const X = new THREE.Vector3(...x).normalize(), Y = new THREE.Vector3(...y).normalize(), Z = new THREE.Vector3().crossVectors(X, Y).normalize(); Y.crossVectors(Z, X); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); };
const HOLD = quat([-1, 0, 0], [0, .35, 1]), UNDER = quat([-.25, -1, 0], [-.55, 0, .83]), FREE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.15, 0, 0));
const _g = new THREE.Quaternion(), _p = new THREE.Quaternion(), _q = new THREE.Quaternion();
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _x = new V3(1, 0, 0);
const basis = (m, u, e) => { _e.crossVectors(u, e); return m.makeBasis(u, e, _e); };
export class Avatar {
  constructor(game, look) {
    this.game = game; this.x = this.z = this.yaw = this.pitch = 0; this.speed = 0; this.gun = ''; this.up = 0; this.kick = 0; this.rel = 0; this.relD = 1; this.hit = 0; this.med = 0; this.down = 0; this.isDown = false; this.probeT = 0; this.sw = 1; this.wear(look);
  }
  // Смена внешности: новая фигура на том же месте
  wear(look) {
    if (look === this.look && this.rig) return; this.look = look; const F = guns(look); this.fin = k => F[GUNS.indexOf(k)] || 0; if (this.gun) this.arms(); const old = this.rig; const g = this.game; this.rig = new Rig(playerType(look), g.scene); this.rig.act = () => this.act(); this.rig.extra = d => this.arm(d);
    if (!this.mesh) { this.mat = makeMaterial({ dynamic: { probe: this.rig.probe, flash: this.rig.flash, key: this.rig.key } }); this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.mesh.matrixAutoUpdate = false; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.updateMatrixWorld = () => { }; g.scene.add(this.mesh); }
    else { this.mat.uniforms && Object.assign(this.rig.probe.value, {}); this.mesh.material = (dropMaterial(this.mat), this.mat = makeMaterial({ dynamic: { probe: this.rig.probe, flash: this.rig.flash, key: this.rig.key } })); }
    if (old) { this.rig.ph = old.ph; old.dispose(); } this.put();
  }
  put() { const R = this.rig.root; R.position.set(this.x, 0, this.z); R.rotation.set(0, this.yaw + Math.PI, 0); }
  arms() { const A = this.game.arms, i = this.fin(this.gun); this.g0 = A.held(this.gun, i); this.g1 = A.far(this.gun, i); }
  // s — принятое состояние: { x, z, yaw, pitch, gun, aim, down }
  fire(k) { this.kick = 1; this.up = Math.max(this.up, .75); this.upT = 1.6; } reload(d) { this.rel = this.relD = d; } melee() { this.hit = .62; } heal(d) { this.med = this.medD = d; }
  update(dt, s) {
    const g = this.game, r = this.rig, dx = s.x - this.x, dz = s.z - this.z, mv = Math.sqrt(dx * dx + dz * dz); if (mv > 3) this.speed = 0; else this.speed = lerp(this.speed, mv / Math.max(dt, .001), Math.min(1, dt * 10)); this.x = s.x; this.z = s.z; this.pitch = s.pitch;
    // Ноги поворачиваются вслед за взглядом: стоя — с запасом, на ходу — сразу
    const a = wrap(s.yaw - this.yaw), idle = this.speed < .4; if (Math.abs(a) > (idle ? .7 : 0) || this.turning) { this.turning = idle && Math.abs(a) > .05; this.yaw += a * Math.min(1, dt * (idle ? 7 : 12)); } this.twist = wrap(s.yaw - this.yaw);
    if (this.gun !== s.gun) { this.gun = s.gun; this.sw = 0; if (s.gun) { this.arms(); } } this.sw = Math.min(1, this.sw + dt * 3.2);
    this.upT = Math.max(0, (this.upT || 0) - dt); this.up = lerp(this.up, s.aim ? 1 : this.upT > 0 ? .75 : 0, Math.min(1, dt * 9)); this.kick = Math.max(0, this.kick - dt * 6); this.rel = Math.max(0, this.rel - dt); this.hit = Math.max(0, this.hit - dt); this.med = Math.max(0, this.med - dt); this.isDown = s.down; this.down = Math.max(0, Math.min(1, this.down + (s.down ? dt / .75 : -dt / .9)));
    // Шаг назад или вбок: фаза идёт в обратную сторону
    const back = mv > .001 && dx * -Math.sin(this.yaw) + dz * -Math.cos(this.yaw) < -.3 * mv; r.advance((back ? -1 : 1) * Math.min(mv, .4), this.speed); this.put(); r.root.position.x += s.ox || 0;
    if ((this.probeT -= dt) < 0) { this.probeT = .2; g.level.probe(this.x, 1.2, this.z, r.probe.value); r.probe.value.addScalar(.045); } r.flash.value = Math.max(0, r.flash.value - dt * 3); r.later(this.speed, g.time);
  }
  // Поверх обычной походки: руки с оружием, поворот корпуса за взглядом, падение
  act() {
    const r = this.rig, d = this.down, fall = sm(d), { body, chest, head, aL, aR, fL, fR, hL, hR } = r, G = GRIP[this.gun], q = this.kick * this.kick, ml = this.hit > 0 ? Math.sin(Math.PI * this.hit / .62) : 0, tw = this.twist * (1 - fall);
    chest.rotation.y += tw * .7 - ml * .7; head.rotation.y += tw * .3 + ml * .5; const look = Math.max(-1, Math.min(1, this.pitch)); chest.rotation.x -= look * .3 * (1 - fall); head.rotation.x = -look * .55 * (1 - fall) + .02;
    if (fall > 0) { // колени подгибаются, человек садится и ложится на спину, опираясь на локоть
      const k = r.k, drop = sm(d * 1.6), lay = sm((d - .3) / .7), hy = lerp(r.hy, .17, lerp(drop * .55, 1, lay)), br = Math.sin(this.game.time * 2.1) * .02; r.lL.position.y = r.lR.position.y = hy; body.position.y = hy; body.position.z = -.1 * lay; r.lL.position.z = r.lR.position.z = -.1 * lay;
      body.rotation.set(lerp(body.rotation.x + drop * .3, -1.12, lay), 0, 0); chest.rotation.set(lerp(chest.rotation.x, .34 + br, lay), .18 * lay, 0); head.rotation.set(lerp(head.rotation.x, .5 + br, lay), .25 * lay, 0); r.leg(-1, lerp(.1, .44, lay), 0, -.2 * lay, .1); r.leg(1, lerp(-.06, .72, lay), 0, .1, .12);
      aL.rotation.set(lerp(-.5, .55, lay), 0, lerp(-.2, -.5, lay)); fL.rotation.set(lerp(-.8, -.95, lay), 0, 0); aR.rotation.set(lerp(-.6, -.42, lay), 0, lerp(.2, .05, lay)); fR.rotation.set(-1.35, 0, -.55); hL.rotation.x = -.6 * lay; hR.rotation.x = -.3; aL.rotation.order = aR.rotation.order = 'ZXY';
    }
    this.show = !!G && d < .35 && !(this.med > 0); if (!G || fall > .02) return;
    // Оружие живёт в координатах груди: стволом вперёд, опущено в покое, поднято к глазам при прицеливании
    const long = this.gun !== 'pistol', R = this.rel > 0 ? 1 - this.rel / this.relD : -1, rl = R >= 0 ? Math.min(sm(R * 6), sm((1 - R) * 6)) : 0, low = (1 - sm(this.sw)) * .9 + (1 - this.up) * (this.speed > 3.4 ? .75 : .5) * (1 - rl), y = r.k.shY - r.k.spine, m = this.gm ||= new THREE.Matrix4(), e = this.ge ||= new THREE.Euler();
    e.set(-look * .62 * this.up - low * .75 + q * .16 + rl * .18, Math.PI + (long ? .1 : 0) * (1 - this.up) + low * (long ? .55 : .12) + rl * .15 + ml * 1.1, -(long ? .1 : 0) * low - rl * .45, 'YXZ');
    _a.set(-lerp(long ? .1 : .06, long ? .085 : .045, this.up), y + lerp(-.13, .035, this.up) - low * .16 - rl * .06 + look * .1 * this.up, lerp(.33, .4, this.up) + (long ? -.02 : .1) - q * .07 - low * .07 + ml * .16); m.makeRotationFromEuler(e); m.setPosition(_a);
    _g.setFromEuler(e); this.reach(aL, fL, hL, _b.fromArray(G[0]).applyMatrix4(m), -1, .55, HOLD, 0); let L = _c.fromArray(G[1]), w = 0, z = 0; if (R >= 0) { w = Math.sin(Math.PI * Math.max(0, Math.min(1, (R - .08) / .75))); z = Math.sin(R * Math.PI * (this.gun === 'shotgun' ? 2 : 4)); L.set(lerp(L.x, -.09, w), lerp(L.y, -.28 + z * .07, w), lerp(L.z, .14, w)); } this.reach(aR, fR, hR, L.applyMatrix4(m), 1, .35, this.gun === 'pistol' || this.gun === 'smg' ? HOLD : UNDER, w);
    if (ml) { aR.rotation.x += ml * .2; }
  }
  // Рука дотягивается запястьем до точки в координатах груди; локоть смотрит вниз и наружу
  reach(A, F, H, p, s, out, q, free) {
    const k = this.rig.k, l1 = k.a1, l2 = k.a2, o = _d.copy(p).sub(A.position), d = Math.max(.12, Math.min(l1 + l2 - .004, o.length())); o.normalize(); const b = Math.PI - Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))));
    const u0 = _a.set(0, -l1 - l2 * Math.cos(b), l2 * Math.sin(b)).normalize(), e0 = _b.set(0, -1, 0).addScaledVector(u0, u0.y).normalize(); basis(_m, u0, e0); _m.transpose(); const e1 = _b.set(s * out, -1, -.15); e1.addScaledVector(o, -e1.dot(o)).normalize(); basis(_n, o, e1); _n.multiply(_m); A.quaternion.setFromRotationMatrix(_n); F.rotation.set(-b, 0, 0); _p.copy(A.quaternion).multiply(F.quaternion).invert(); H.quaternion.copy(_p).multiply(_g).multiply(q); if (free) H.quaternion.slerp(FREE, free);
  }
  // Оружие рисуется вместе с фигурой, только когда она в кадре
  arm(d) { const m = this.mesh; m.visible = !!this.show && !!this.gm && d < 40; if (m.visible) { m.geometry = d < (Q.simple ? 2.6 : Q.body[0]) ? this.g0 : this.g1; m.matrixWorld.multiplyMatrices(this.rig.chest.matrixWorld, this.gm); m.matrixWorldNeedsUpdate = false; } }
  hide() { this.mesh.visible = false; }
  dispose() { this.rig.dispose(); this.mesh.removeFromParent(); dropMaterial(this.mat); }
}
