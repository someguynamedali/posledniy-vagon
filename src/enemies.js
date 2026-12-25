// Враги: восприятие, преследование и атака.
import * as THREE from 'three';
import { Rig } from './rig.js';
export { Rig };
import { raycast } from './level.js';

const DEF = {
  w: { name: 'Бродяга', hp: 84, walk: .5, run: 1.3, dmg: 16, range: 1.25, wind: .62, cool: 1.1, sight: 12, r: .32, step: 1.25 },
  r: { name: 'Бегун', hp: 52, walk: .8, run: 4.15, dmg: 11, range: 1.35, wind: .36, cool: .85, sight: 15, r: .28, step: 2.1 },
  l: { name: 'Слухач', hp: 150, walk: .7, run: 3.5, dmg: 24, range: 1.45, wind: .5, cool: 1.2, sight: 0, r: .34, step: 1.7, blind: true },
  p: { name: 'Панцирник', hp: 170, walk: .6, run: 1.65, dmg: 26, range: 1.6, wind: .75, cool: 1.3, sight: 13, r: .4, step: 1.3, armor: true, turn: 1.5 },
  k: { name: 'Смотритель', hp: 460, walk: 1.2, run: 3.45, dmg: 34, range: 1.8, wind: .7, cool: 1.5, sight: 40, r: .36, step: 1.0, boss: true },
};
const hyp = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z), _d = { x: 0, z: 0 }, _p = new THREE.Vector3(), ez = (r, dt) => 1 - Math.pow(1 - r / 60, dt * 60), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// Зоны попадания закреплены на костях: [кость, y, z, радиус, голова, без брони]
const HIT = {
  w: [[2, .12, .02, .2, 1], [1, .16, 0, .3], [0, .04, 0, .3], [8, .08, 0, .17], [11, .08, 0, .17], [7, -.1, 0, .2], [10, -.1, 0, .2]], r: [[2, .12, .02, .2, 1], [1, .16, 0, .27], [0, .05, 0, .24], [8, .08, 0, .16], [11, .08, 0, .16], [7, -.1, 0, .17], [10, -.1, 0, .17]],
  l: [[2, .12, .02, .23, 1], [1, .16, -.04, .33], [0, .05, 0, .3], [8, .08, 0, .17], [11, .08, 0, .17], [7, -.1, 0, .2], [10, -.1, 0, .2]], p: [[2, .11, .02, .22, 1], [1, .14, 0, .42], [0, 0, 0, .38], [8, .05, 0, .2, 0, 1], [11, .05, 0, .2, 0, 1]],
  k: [[2, .14, 0, .22, 1], [1, .25, 0, .35], [0, .1, 0, .33], [7, -.25, 0, .26], [10, -.25, 0, .26]],
};
export class Enemy {
  constructor(game, o) {
    this.game = game; this.type = o.type; this.def = DEF[o.type]; this.id = o.id || null; this.wave = !!o.wave; this.roam = !!o.roam; this.x = o.x; this.z = o.z; this.hx = o.x; this.hz = o.z; this.yaw = o.yaw ?? Math.random() * 6; this.hp = this.def.hp * (game.net?.tough || 1); this.state = 'idle'; this.t = 0; this.sense = Math.random() * .2; this.seen = 0; this.lost = 0; this.speed = 0; this.flinch = 0; this.atkA = 0; this.scr = 0; this.kx = this.kz = 0; this.snd = 2 + Math.random() * 3; this.goal = null; this.stp = 0; this.grace = o.grace || 0; this.los = false; this.stuck = 0; this.ph0 = Math.random() * 6; this.lureT = 0; this.due = 0; this.dist = 0; this.dn = 0; if (o.lazy) this.lazy = true; this.calm = o.type === 'l' && !o.wave && game.S.G.dec.slu === 'otboy'; if (o.sleep) { this.sleep = true; this.yaw = o.yaw ?? this.yaw; }
    this.rig = new Rig(o.type, game.scene); this.rig.root.position.set(this.x, 0, this.z); if (o.chase || o.wave) this.alert(true);
  }
  get alive() { return this.state !== 'dead'; }
  alert(silent) { if (!this.alive || this.state === 'scream' || this.state === 'chase' || this.state === 'wind' || this.state === 'recover') return; this.lost = 0; if (this.type === 'r') { this.state = 'scream'; this.t = .95; this.game.sound.play('scream', this); this.game.onSpot(this); } else { this.state = 'chase'; if (!silent) this.game.sound.play('growl', this); this.game.onSpot(this); } }
  hear(x, z, loud) { if (this.calm || this.hold) return; this.sleep = false; if (this.def.blind && this.alive && this.state !== 'wind' && this.state !== 'recover' && this.state !== 'stagger') { if (this.state !== 'search' && this.game.time > (this.scrT || 0)) { this.scrT = this.game.time + 6; this.game.sound.play('click', this); this.game.onSpot(this); } this.state = 'search'; this.goal = { x, z }; this.t = 9; this.heard = this.game.time; return; } if (this.state === 'idle' || this.state === 'search') { this.state = 'search'; this.goal = { x, z }; this.t = 11; this.grace = 0; } }
  lure(x, z, t) { if (!this.alive || this.def.boss || this.hold) return; this.state = 'search'; this.goal = { x, z }; this.t = t; this.lureT = t; this.grace = 0; this.seen = 0; }
  damage(n, dx, dz, head) {
    this.lureT = 0; this.calm = this.hold = false; if (this.def.boss && this.state === 'down') return false;
    if (!this.alive) return false; this.hp -= n; this.flinch = 1; { const c = dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw); this.rig.hs = Math.abs(c) > .25 ? Math.sign(c) : Math.random() < .5 ? 1 : -1; this.rig.hh = head ? 1 : 0; } this.rig.flash.value = .55; const g = this.game; g.sound.play('hit', this); const k = Math.min(1.1, n / 60) * (this.type === 'r' ? 1.4 : 1); this.kx += dx * k * 3; this.kz += dz * k * 3;
    if (this.hp <= 0 && this.def.boss && !this.mortal) { this.state = 'down'; this.t = 7; this.hp = this.def.hp; this.flinch = 1; g.sound.play('slam', this); g.onSpot(this); return false; }
    if (this.hp <= 0) { this.state = 'dead'; this.t = 0; this.fall = dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw) < -.2 && Math.random() < .7 ? -1 : 1; g.sound.play('die', this); g.onKill(this, head); return true; }
    if (this.state === 'idle' || this.state === 'search') this.alert(); if (!this.def.boss && (n >= 20 && !this.def.armor || this.type === 'r')) { if (this.state !== 'scream') { this.state = 'stagger'; this.t = this.type === 'r' ? .3 : .38; } } return false;
  }
  push(dx, dz, dmg) { // повторный толчок подряд действует слабее
    const fresh = this.game.time > (this.pushT || 0), st = this.state, t = this.t; if (this.def.boss) { this.damage(dmg, 0, 0); this.kx += dx * 3; this.kz += dz * 3; return; } this.damage(dmg, 0, 0); if (!this.alive) return;
    if (fresh) { this.pushT = this.game.time + 2.6; this.state = 'stagger'; this.t = 1.05; this.kx += dx * 7.5; this.kz += dz * 7.5; } else { if (st === 'wind') { this.state = st; this.t = t; } this.kx += dx * 2; this.kz += dz * 2; } }
  // Скольжение вдоль стен: круг против коробок
  move(dx, dz) { const p = this.game.collide(this.x + dx, this.z + dz, this.def.r); this.x = p.x; this.z = p.z; }
  // Далёкий враг думает реже: время копится и проживается одним шагом. Ближе 16 м, в прыжке и под пулями — каждый шаг.
  // Быстрый не ждёт никогда: за один шаг он не должен пройти больше 12 см
  live(dt) { const s = this.state; this.due += dt; if (this.dist > 16 && this.flinch <= 0 && this.due < (this.dist > 30 ? .13 : .066) && (s === 'idle' || (s === 'search' || s === 'chase') && this.speed * this.due < .12 || s === 'dead' && this.t > 1.6)) return true; dt = this.due; this.due = 0; return this.update(dt); }
  turn(x, z, k, dt) { const a = wrap(Math.atan2(x, z) - this.yaw), m = (this.def.turn || 99) * dt; this.yaw += Math.max(-m, Math.min(m, a * ez(k, dt))); }
  update(dt) {
    const g = this.game, P = g.net ? g.net.target(this) : g.player, d = hyp(P.x - this.x, P.z - this.z), D = this.def, r = this.rig; this.dist = d; let want = 0, tx = 0, tz = 0;
    this.flinch = Math.max(0, this.flinch - dt * 4); r.flash.value = Math.max(0, r.flash.value - dt * 4); this.grace -= dt;
    if (Math.abs(this.kx) + Math.abs(this.kz) > .05) { this.move(this.kx * dt, this.kz * dt); const f = Math.exp(-7 * dt); this.kx *= f; this.kz *= f; }
    if (this.state === 'dead') { const old = this.t; this.t += dt; if (old < 1.6) { r.fresh(); this.lie = r.die(this.t, this.fall); } /* упавший больше не двигается: считать нечего */ r.root.position.set(this.x, this.lie + (this.t > 7 ? -(this.t - 7) * .3 : 0), this.z); return this.t < 9; }
    this.sense -= dt; if (this.sense <= 0) {
      this.sense += .16 + Math.random() * .06; if (this.sense < .02) this.sense = .02; this.los = d < 22 && g.los(this.x, 1.5, this.z, P.x, 1.45, P.z);
      this.lureT -= .19; if (this.calm || this.hold) this.seen = 0; else if (this.def.boss) this.seen = 1; else if (this.def.blind) { this.seen = d < 1.3 && P.speed > .3 ? 1 : 0; } else if (this.sleep) { // спящего будит свет в лицо, шум и прикосновение
        const beam = P.light && this.los && d < 8 && ((this.x - P.x) * -Math.sin(P.yaw) + (this.z - P.z) * -Math.cos(P.yaw)) / d > .9; this.seen = Math.max(0, this.seen + (d < .95 ? .3 : beam ? .1 : -.05)); if (this.seen > .5) { this.sleep = false; g.noise(this.x, this.z, 3); } }
      else if (this.lureT > 0 && d > 3.2) this.seen = 0; else if (this.los && P.hp > 0 && this.grace <= 0) { const a = Math.cos(this.yaw - Math.atan2(P.x - this.x, P.z - this.z)); const s = D.sight * (g.ch.sight || 1) * (P.light ? 1 : .72) * (P.sneaking ? .7 : 1); if ((a > .25 && d < s) || d < 2.4) this.seen += .19 * (d < 6 ? 2.4 : 1.2); else this.seen = Math.max(0, this.seen - .06); } else this.seen = Math.max(0, this.seen - .04);
      g.level.probe(this.x, 1.2, this.z, r.probe.value); if (d < 11) r.probe.value.addScalar(.05 * (1 - d / 11) + .012); // рядом силуэт читается даже в тёмном углу
    }
    if (this.seen > .5 && (this.state === 'idle' || this.state === 'search')) { if (this.def.blind) { this.state = 'chase'; this.lost = 0; this.heard = g.time; } else this.alert(); }
    this.t -= dt; this.snd -= dt; if (this.snd < 0 && d < 24 && !this.hold) { this.snd = (this.sleep ? 7 : 3) + Math.random() * 5; g.sound.play(this.sleep ? 'mumble' : D.blind ? 'click' : this.state === 'chase' ? 'growl' : 'moan', this); }
    switch (this.state) {
      case 'idle': if (this.sleep || this.hold) break; if (this.goal) { tx = this.goal.x - this.x; tz = this.goal.z - this.z; const l = hyp(tx, tz); if (l < .3 || this.t < 0) { this.goal = null; this.t = 2 + Math.random() * 5; } else { tx /= l; tz /= l; want = D.walk; } } else if (this.t < 0) { const a = Math.random() * 6.28, l = this.roam ? 4 + Math.random() * 7 : 1 + Math.random() * 2.5, x = this.hx + Math.sin(a) * l, z = this.hz + Math.cos(a) * l; if (g.nav.clear(this.x, this.z, x, z)) { this.goal = { x, z }; this.t = 7; if (this.roam) { this.hx = x; this.hz = z; this.t = 16; } } else this.t = .6; } break;
      case 'search': if (D.blind && d < 1.7 && this.los && this.lureT <= 0 && g.time - (this.heard || 0) < 1.2) { this.state = 'wind'; this.t = D.wind; g.sound.play('attack', this); break; } if (this.lureT > 0 && hyp(this.goal.x - this.x, this.goal.z - this.z) < 1.2) break; if (hyp(this.goal.x - this.x, this.goal.z - this.z) < 1.2 || this.t < 0) { this.state = 'idle'; this.hx = this.x; this.hz = this.z; this.goal = null; this.t = 3; } else if (g.noiseField && g.nav.dir(g.noiseField, this.x, this.z, _d)) { tx = _d.x; tz = _d.z; want = D.run * (this.type === 'r' ? .45 : D.blind ? 1 : .8); } else { this.state = 'idle'; this.goal = null; } break;
      case 'scream': this.scr = Math.min(1, this.scr + dt * 6); this.turn(P.x - this.x, P.z - this.z, 6, dt); if (this.t < 0) this.state = 'chase'; break;
      case 'down': if (this.t < 0) { this.state = 'chase'; g.sound.play('growl', this); } break;
      case 'chase': {
        if (D.blind && g.time - (this.heard || 0) > 2.2) { this.state = 'search'; this.goal = { x: P.x, z: P.z }; this.t = 3; if (this.wave || !g.noiseField) g.source(P.x, P.z); break; }
        this.lost = this.los || this.wave || D.boss ? 0 : this.lost + dt; if (this.lost > 8 || P.hp <= 0) { this.state = 'idle'; this.hx = this.x; this.hz = this.z; this.goal = null; this.t = 1; this.seen = 0; break; }
        if (d < D.range && this.los) { this.state = 'wind'; this.t = D.wind + (this.t > -2.05 * dt ? Math.min(0, this.t) : 0); /* удары подряд — с одним шагом при любом FPS */ g.sound.play('attack', this); break; }
        if (d < 12 && (g.mover && g.mover.inside(this.x, this.z) && g.mover.inside(P.x, P.z) || g.nav.clear(this.x, this.z, P.x, P.z))) { tx = (P.x - this.x) / d; tz = (P.z - this.z) / d; if (this.type === 'r' && d > 4) { const s = Math.sin(g.time * 2.4 + this.ph0) * .5; const a = tx; tx = tx + tz * s; tz = tz - a * s; const l = hyp(tx, tz); tx /= l; tz /= l; } want = D.run; }
        else if (g.nav.dir(P.field || g.playerField, this.x, this.z, _d)) { tx = _d.x; tz = _d.z; want = D.run; } else want = 0; break; }
      case 'wind': this.turn(P.x - this.x, P.z - this.z, 5, dt); if (this.type === 'r' && d > .9) { tx = Math.sin(this.yaw); tz = Math.cos(this.yaw); want = 1.6; } if (this.t < 0) { this.state = 'recover'; this.t += D.cool; const a = Math.cos(this.yaw - Math.atan2(P.x - this.x, P.z - this.z)); if (d < D.range + .4 && a > .4 && g.los(this.x, 1.3, this.z, P.x, 1.3, P.z)) g.net ? g.net.hurt(P, D.dmg, this) : g.hurtPlayer(D.dmg, this); } break;
      case 'recover': if (this.t < 0) this.state = 'chase'; break;
      case 'stagger': if (this.t < 0) this.state = 'chase'; break;
    }
    this.dn += ((this.state === 'down' ? 1 : 0) - this.dn) * ez(5, dt); const px0 = this.x, pz0 = this.z; if (this.state !== 'scream') this.scr = Math.max(0, this.scr - dt * 5);
    for (const e of g.enemies) if (e !== this && e.alive) { const x = this.x - e.x, z = this.z - e.z, q = x * x + z * z; if (q < .49 && q > 1e-5) { const l = Math.sqrt(q), k = (.7 - l) * 2.4 * dt; this.move(x / l * k, z / l * k); } }
    if (d < .62 && d > .01) this.move((this.x - P.x) / d * 1.5 * dt, (this.z - P.z) / d * 1.5 * dt);
    if (this.slow) want *= this.slow; this.speed += (want - this.speed) * ez(7, dt); if (want > 0) { const ox = this.x, oz = this.z; this.turn(tx, tz, this.type === 'r' ? 9 : 5, dt); this.move(tx * this.speed * dt, tz * this.speed * dt);
      const mv = hyp(this.x - ox, this.z - oz); if (mv < this.speed * dt * .25) { this.stuck += dt; if (this.stuck > .5) { const k = g.nav.nearest(this.x, this.z); if (k >= 0) { const cx = g.nav.cx(k) - this.x, cz = g.nav.cz(k) - this.z; this.move(cx * .2, cz * .2); } this.stuck = .3; } } else this.stuck = 0; }
    const fwd = (this.x - px0) * Math.sin(this.yaw) + (this.z - pz0) * Math.cos(this.yaw), sp = this.speed; r.advance(want > 0 ? Math.max(fwd, sp * dt * .25) : fwd * .6, sp); r.look += ((this.state === 'chase' || this.state === 'wind' ? Math.max(-.7, Math.min(.7, wrap(Math.atan2(P.x - this.x, P.z - this.z) - this.yaw))) : 0) - r.look) * ez(6, dt);
    const o = r.po; o.aw = this.state === 'wind' ? 1 - Math.max(0, this.t) / D.wind : 0; o.as = this.state === 'recover' ? D.cool - this.t : -1; o.flinch = this.flinch; o.scream = this.scr; o.down = this.dn; r.later(sp, g.time + this.ph0);
    const ns = Math.floor(r.ph / Math.PI); if (ns !== this.stp && this.speed > .2) { this.stp = ns; if (d < 18) g.sound.play('step', this, this.type === 'w' ? .8 : 1.3); }
    r.root.position.set(this.x, 0, this.z); r.root.rotation.y = this.yaw; return true;
  }
  // Попадание луча: голова, грудь, живот, ноги. Возвращает {t, head}
  trace(ox, oy, oz, dx, dy, dz, extra = 0) {
    if (!this.alive) return null; const s = Math.sin(this.yaw), c = Math.cos(this.yaw), lx = this.x - ox, lz = this.z - oz, ln = lx * dx + lz * dz; if (ln < -1.5 || lx * lx + lz * lz - ln * ln > 2.2 + ln * ln * .01 + dy * dy * 40) return null; this.rig.root.position.set(this.x, 0, this.z); this.rig.settle(); let best = null;
    for (const [bone, by, bz, rad, head, soft] of HIT[this.type]) { const p = _p.set(0, by, bz).applyMatrix4(this.rig.bones[bone].matrixWorld), px = p.x - ox, py = p.y - oy, pz = p.z - oz, t = px * dx + py * dy + pz * dz; if (t < 0) continue; const q = px * px + py * py + pz * pz - t * t, R = rad + extra * t; if (q < R * R && (!best || t < best.t - (head ? .3 : 0))) best = { t: Math.max(0, t - rad * .8), head: !!head, e: this, arm: this.def.armor && !soft && this.state !== 'down' && dx * s + dz * c < -.15, back: this.def.armor && !soft && dx * s + dz * c > .35 }; }
    return best;
  }
}

// Прицеп: висит снаружи на борту и ломает поезд, пока его не сбросят
export const CLING = [[-24.3, 0], [-17.8, 0], [-15.2, 0], [-10.4, 0], [-3, 0], [-24.3, 1], [-21.3, 1], [-17.8, 1], [-15.2, 1], [-4.75, 1], [-3, 1]];
export class Clinger {
  constructor(game, slot) { this.game = game; this.type = 'c'; this.def = { name: 'Прицеп' }; this.slot = slot; const [x, s] = CLING[slot]; this.x = x; this.z = s ? 11.78 : 8.22; this.side = s; this.hp = 80; this.state = 'chase'; this.t = 0; this.tick = 2.4; this.seen = 0; this.dist = 9; this.rig = new Rig('c', game.scene); const r = this.rig.root; r.position.set(x, .55, this.z); r.rotation.y = s ? Math.PI : 0; this.in = 0; game.level.probe(x, 1.5, 10, this.rig.probe.value); this.rig.probe.value.multiplyScalar(.6).addScalar(.05); }
  get alive() { return this.state !== 'dead'; } alert() { } hear() { } lure() { } push(dx, dz, n) { this.damage(n * 2); } live(dt) { return this.update(dt); }
  damage(n) { if (!this.alive) return; this.hp -= n; this.rig.flash.value = .6; this.game.sound.play('hit', this); if (this.hp <= 0) { this.state = 'dead'; this.t = 0; this.game.sound.play('scream', this); this.game.onKill(this); } }
  update(dt) { const g = this.game, P = g.player, r = this.rig, o = this.side ? 1 : -1; this.t += dt; this.dist = hyp(P.x - this.x, P.z - this.z); r.flash.value = Math.max(0, r.flash.value - dt * 4); this.in = Math.min(1, this.in + dt * 1.6);
    if (this.state === 'dead') { r.fresh(); r.root.position.set(this.x - this.t * 13, .5 - this.t * this.t * 4, this.z + o * this.t * 2.5); r.root.rotation.z = this.t * 7; r.aL.rotation.x = -this.t * 3; r.aR.rotation.x = -this.t * 2; r.lL.rotation.x = this.t * 2; return this.t < 1.1; }
    const q = g.time * 7 + this.slot; r.root.position.set(this.x + Math.sin(q * .3) * .1, .5 + (1 - this.in) * 1.8 + Math.sin(q) * .03, this.z + o * (1 - this.in) * .6); r.hang(q, g.time, this.tick);
    if (g.net?.client) { this.tick -= dt; if (this.tick <= 0) this.tick = 2.8; return true; } if (this.t > 70) { g.autoHit = 1; this.damage(999); g.autoHit = 0; } this.tick -= dt; if (this.tick <= 0) { this.tick = 2.8; g.trainHit(this.x > -12.5 ? 'eng' : this.slot % 2 ? 'el' : 'hull', 5); g.sound.play('bang', this, .5); g.shake = Math.max(g.shake, .16); } return true; }
  trace(ox, oy, oz, dx, dy, dz) { if (!this.alive) return null; let best = null; for (const [y, R] of [[1.75, .26], [1.4, .42]]) { const px = this.x - ox, py = y - oy, pz = this.z - oz, t = px * dx + py * dy + pz * dz; if (t < 0) continue; const q = px * px + py * py + pz * pz - t * t; if (q < R * R && (!best || t < best.t)) best = { t: Math.max(0, t - R), head: false, e: this }; } return best; }
}
// Пассажир: идёт к поезду сам и занимает место в вагоне
export const SEATS = { lida: [-16.4, 11.05, Math.PI, 1], egor: [-11.75, 9.3, 0, 0], vera: [-24.4, 10.9, Math.PI, 1] };
export const NAMES = { lida: 'Лида', egor: 'Егор', vera: 'Вера', hero: 'Машинист', step: 'Степаныч' };
// Чья фигура у персонажа, если она не совпадает с его именем: попутчики и торговцы берут одну из общих
export const RIGS = {};
export class Npc {
  constructor(game, id, o = {}) { this.game = game; this.id = id; this.rig = new Rig(RIGS[id] || id, game.scene); this.yaw = o.yaw || 0; this.x = o.x; this.z = o.z; this.walk = false; this.pt = 0; if (!('x' in o)) this.seat(); this.pose(); }
  seat() { const s = SEATS[this.id]; this.x = s[0]; this.z = s[1]; this.yaw = s[2]; this.rig.sit = !!s[3]; this.walk = false; this.seated = true; }
  go(x, z, yaw) { this.walk = true; this.seated = false; this.rig.sit = false; this.f = null; this.to = x === undefined ? null : [x, z, yaw]; } pose() { this.rig.root.position.set(this.x, 0, this.z); this.rig.root.rotation.y = this.yaw; this.rig.pose(0, this.game.time); }
  update(dt) { const g = this.game, P = g.close(this.x, this.z); let v = 0; this.pt -= dt; if (this.pt < 0) { this.pt = .3; g.level.probe(this.x, 1.2, this.z, this.rig.probe.value); this.rig.probe.value.addScalar(.03); if (this.walk && (!this.f || this.fv !== g.nav.ver)) { const s = SEATS[this.id]; this.fv = g.nav.ver; this.f = this.to ? g.nav.field(this.to[0], this.to[1], this.f) : g.nav.field(s[0] > -13 ? -9 : -19, 9.4, this.f); } }
    if (this.walk && this.to && hyp(this.x - this.to[0], this.z - this.to[1]) < 2 && hyp(this.x - P.x, this.z - P.z) < 1) { this.walk = false; this.seated = true; this.yaw = this.to[2] ?? this.yaw; this.to = null; } // место занял игрок: встаёт рядом
    if (this.walk && this.f) { const d = _d; d.x = d.z = 0; if (hyp(this.x - P.x, this.z - P.z) > .75 && g.nav.dir(this.f, this.x, this.z, d)) { if (this.to && !d.x && !d.z) { this.walk = false; this.seated = true; this.yaw = this.to[2] ?? this.yaw; this.to = null; } else if (!this.to && (!d.x && !d.z || g.level.inTrain(this.x, 1, this.z) && hyp(P.x - this.x, P.z - this.z) > 3)) { this.seat(); } else { v = 3.1; const p = g.collide(this.x + d.x * v * dt, this.z + d.z * v * dt, .24); this.x = p.x; this.z = p.z; const a = Math.atan2(d.x, d.z) - this.yaw; this.yaw += wrap(a) * ez(8, dt); } } }
    this.rig.advance(v * dt, v); this.rig.talk -= dt; this.rig.root.position.set(this.x, 0, this.z); this.rig.root.rotation.y = this.yaw; let h = Math.atan2(P.x - this.x, P.z - this.z) - this.yaw; h = Math.atan2(Math.sin(h), Math.cos(h)); const near = hyp(P.x - this.x, P.z - this.z); this.rig.look += ((near < 6 && Math.abs(h) < 2 ? Math.max(-1.05, Math.min(1.05, h)) : 0) - this.rig.look) * ez(4, dt); this.rig.lookP += ((near < 4 && Math.abs(h) < 2 && this.rig.sit ? -.22 : 0) - this.rig.lookP) * ez(4, dt); this.rig.later(v, g.time); }
}
