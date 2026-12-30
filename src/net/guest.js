// Телефон гостя: мир рисуется по снимкам хозяина. Своё движение и оружие отвечают сразу, решает всё равно хозяин.
import * as THREE from 'three';
import { Party, Clock, Track, GUNS, STATES, cm, mr } from './party.js';
import { Enemy, Clinger, Npc, NAMES, RIGS } from '../enemies.js';
import { UI } from '../ui.js';
import { keyAt, placeOf } from '../game.js';
import { Q } from '../quality.js';
import { earn } from '../wallet.js';
const hyp = Math.hypot, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ez = (r, dt) => 1 - Math.pow(1 - r / 60, dt * 60);

// Враг на экране гостя: не думает, а повторяет присланное. Удары, крики и падения доигрываются здесь же
class Puppet extends Enemy {
  constructor(g, id, type, x, z, yaw) { super(g, { type, x, z, yaw }); this.nid = id; this.tr = new Track([2]); this.miss = 0; }
  alert() { } hear() { } lure() { } live(dt) { return this.update(dt); }
  damage(n, dx, dz, head) { this.flinch = 1; const c = dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw); this.rig.hs = Math.abs(c) > .25 ? Math.sign(c) : 1; this.rig.hh = head ? 1 : 0; this.rig.flash.value = .55; }
  be(st, fall) { if (st === this.state) return; if (this.state === 'dead') return; this.state = st; this.t = { wind: this.def.wind, recover: this.def.cool, scream: .95, down: 7 }[st] || 0; if (st === 'dead') this.fall = fall ? -1 : 1; }
  update(dt) {
    const g = this.game, r = this.rig, P = g.net.close(this.x, this.z); this.flinch = Math.max(0, this.flinch - dt * 4); r.flash.value = Math.max(0, r.flash.value - dt * 4);
    if (this.state === 'dead') { const old = this.t; this.t += dt; if (old < 1.6) { r.fresh(); this.lie = r.die(this.t, this.fall); } r.root.position.set(this.x, this.lie + (this.t > 7 ? -(this.t - 7) * .3 : 0), this.z); return this.t < 9; } if (this.gone) return false;
    if (this.cold) { r.root.position.set(this.x, 0, this.z); r.root.rotation.y = this.yaw; if ((this.sense -= dt) < 0) { this.sense = .18; this.dist = hyp(g.player.x - this.x, g.player.z - this.z); g.level.probe(this.x, 1.2, this.z, r.probe.value); if (this.dist < 11) r.probe.value.addScalar(.05 * (1 - this.dist / 11) + .012); } return true; }
    const s = this.tr.at(g.net.clock.now(g.net.back)), x0 = this.x, z0 = this.z; if (s) { this.x = s[0]; this.z = s[1]; this.yaw = s[2]; } this.dist = hyp(g.player.x - this.x, g.player.z - this.z); this.t -= dt; const D = this.def, d = hyp(P.x - this.x, P.z - this.z), sp = this.speed, dx = this.x - x0, dz = this.z - z0;
    if ((this.sense -= dt) < 0) { this.sense = .18; g.level.probe(this.x, 1.2, this.z, r.probe.value); if (this.dist < 11) r.probe.value.addScalar(.05 * (1 - this.dist / 11) + .012); }
    this.scr = this.state === 'scream' ? Math.min(1, this.scr + dt * 6) : Math.max(0, this.scr - dt * 5); this.dn += ((this.state === 'down' ? 1 : 0) - this.dn) * ez(5, dt); const fwd = dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw); if (Math.abs(fwd) < 1) r.advance(sp > .15 ? Math.max(fwd, sp * dt * .25) : fwd * .6, sp);
    r.look += ((this.state === 'chase' || this.state === 'wind' ? Math.max(-.7, Math.min(.7, wrap(Math.atan2(P.x - this.x, P.z - this.z) - this.yaw))) : 0) - r.look) * ez(6, dt); const o = r.po; o.aw = this.state === 'wind' ? Math.min(1, 1 - Math.max(0, this.t) / D.wind) : 0; o.as = this.state === 'recover' ? D.cool - this.t : -1; o.flinch = this.flinch; o.scream = this.scr; o.down = this.dn; r.later(sp, g.time + this.ph0);
    const ns = Math.floor(r.ph / Math.PI); if (ns !== this.stp && sp > .2) { this.stp = ns; if (this.dist < 18) g.sound.play(D.foot || 'step', this, this.type === 'w' ? .8 : 1.3); } this.aura(dt); if (this.type === 'g' && this.state === 'wind') r.flash.value = Math.max(0, Math.sin((1.35 - Math.max(0, this.t)) ** 2 * 26)) * .35; r.root.position.set(this.x - (this.off && g.ride && !g.ride.in ? g.ride.s : 0), 0, this.z); r.root.rotation.y = this.yaw; return true;
  }
}
class Hook extends Clinger { constructor(g, id, slot) { super(g, slot); this.nid = id; } damage() { this.rig.flash.value = .6; } be(st) { if (st === 'dead' && this.state !== 'dead') { this.state = 'dead'; this.t = 0; } } live(dt) { return this.gone && this.state !== 'dead' ? false : this.update(dt); } }
class Rider extends Npc {
  constructor(g, id, x, z, yaw) { super(g, id, { x, z, yaw }); this.to2 = [x, z, yaw]; }
  update(dt) { const g = this.game, T = this.to2, x0 = this.x, z0 = this.z, k = Math.min(1, dt * 9); if (hyp(T[0] - this.x, T[1] - this.z) > 4) { this.x = T[0]; this.z = T[1]; } this.x += (T[0] - this.x) * k; this.z += (T[1] - this.z) * k; this.yaw += wrap(T[2] - this.yaw) * k; const v = hyp(this.x - x0, this.z - z0) / Math.max(dt, .001), P = g.net.close(this.x, this.z), r = this.rig; if ((this.pt -= dt) < 0) { this.pt = .3; g.level.probe(this.x, 1.2, this.z, r.probe.value); r.probe.value.addScalar(.03); }
    r.advance(v * dt, v > .3 ? v : 0); r.talk -= dt; r.root.position.set(this.x - (g.ride && !g.ride.in && !g.level.inTrain(this.x, 1, this.z) ? g.ride.s : 0), 0, this.z); r.root.rotation.y = this.yaw; const h = wrap(Math.atan2(P.x - this.x, P.z - this.z) - this.yaw), d = hyp(P.x - this.x, P.z - this.z); r.look += ((d < 6 && Math.abs(h) < 2 ? Math.max(-1.05, Math.min(1.05, h)) : 0) - r.look) * ez(4, dt); r.lookP += ((d < 4 && Math.abs(h) < 2 && r.sit ? -.22 : 0) - r.lookP) * ez(4, dt); r.later(v > .3 ? v : 0, g.time); }
}

export class Guest extends Party {
  constructor(app, me) { super(app); this.me = me; this.clock = new Clock(); this.back = 120; this.k = -1; this.max = 6; this.seq = 0; this.ack = 0; this.tq = 0; this.u = null; this.S0 = null; this.busy = true; this.L = []; this.noiseR = 0; this.poseT = 0; this.hp = 100; this.ph = new Map(); this.need = {}; this.dynT = {}; this.ghost = null; this.stat = { snaps: 0 }; }
  get client() { return true; } get mine() { return true; } get remote() { return false; } get actor() { return null; }
  open(link) { this.link = link; }
  hi() { this.link.send({ t: 'hello', v: this.app.PROTO, name: this.me.name, look: this.me.look, token: this.me.token, touch: this.game.input.touch ? 1 : 0, en: this.en = Q.en }); }
  // Качество графики сменилось: хозяин ставит предел врагов по самому слабому телефону
  tune() { if (this.en && this.en !== Q.en) this.link?.send({ t: 'en', v: this.en = Q.en }); }
  bind(fn) { return fn; } acting(fn) { fn(); } each(fn) { fn(); } types() { return super.types(); }
  close(x, z) { const P = this.game.player; let b = P, bd = P.hp > 0 ? hyp(P.x - x, P.z - z) : 1e9; for (const m of this.mates.values()) if (m.av && m.hp > 0) { const d = hyp(m.st.x - x, m.st.z - z); if (d < bd) { bd = d; b = m.st; } } return b; }
  folk() { return [this.game.player]; }
  // ---------- Свои действия ----------
  op(k, w, o) { this.link.send({ t: 'op', s: ++this.seq, k, w, ...o }); }
  shot(k, hit) { this.op('shot', k, { h: [...hit].map(([e, q]) => [e.nid, Math.round(q.d * 10) / 10, Math.round(q.dx * 100) / 100, Math.round(q.dz * 100) / 100, q.h ? 1 : 0]) }); }
  anim(k, d = 0) { this.op('clip', k, { d }); }
  noise(r) { this.noiseR = Math.max(this.noiseR, r); }
  near() { const P = this.game.player, L = []; for (const m of this.mates.values()) if (m.av && m.on && !m.busy && !m.away && m.hp > 0 && hyp(m.st.x - P.x, m.st.z - P.z) < 2.5) L.push({ k: m.id, name: m.name }); return L; }
  prompt() { const u = this.u; if (!u) return null; return this.uo ||= { label: u[0], hold: u[1], off: !!u[2], act: () => { this.link.send({ t: 'use', l: u[0] }); this.u = this.uo = null; this.game.input.useHeld = false; } }; }
  voice(s) { return this.link.voice?.(s); } mic(v) { this.link.send({ t: 'mic', v }); } got(k) { this.link.send({ t: 'vgot', k }); }
  chat(x) { this.link.send({ t: 'chat', x }); }
  yes() { this.link.send({ t: 'yes' }); this.ask({ ...this.vk, me: 1, n: (this.vk?.n || 0) + 1 }); }
  // ---------- Сообщения хозяина ----------
  msg(o, vol) {
    if (vol) return this.snap(o); const g = this.game, ui = this.ui; switch (o.t) {
      case 'hb': return; case 'pi': this.link.send({ t: 'po', n: o.n }); return; case 'vgot': this.app.voice.heard(); return; case 'ok': this.k = o.k; this.max = o.max; this.app.joined(o.c); return; case 'no': return this.app.left(o.x); case 'bye': return this.app.left(o.x); case 'sleep': return this.app.wait('Хозяин свернул игру. Мир стоит и ждёт его.', 1); case 'wake': return this.app.wait();
      case 'end': { const N = v => Math.max(0, Math.min(1e7, Math.round(+v) || 0)), s = o.st || {}, st = { ct: {} }; for (const k of ['time', 'shots', 'hits', 'kills', 'deaths', 'notes']) st[k] = N(s[k]); for (const k in s.ct || {}) if (/^\d{1,2}$/.test(k)) st.ct[k] = N(s.ct[k]); this.busy = true; this.calm(); return this.app.over(String(o.a), String(o.b), st); } case 'chat': this.app.chat.add(o); return; case 'chats': this.app.chat.all(o.L); return;
      case 'room': this.app.room(o.L, o); { const ids = new Set(); for (const q of o.L) if (q.k !== this.k) { ids.add(q.k); const m = this.mate(q.k); m.name = q.name; m.look = q.look; m.on = !!q.on; m.hk = ''; } for (const id of [...this.mates.keys()]) if (!ids.has(id)) this.drop(id); } return;
      case 'go': this.S0 = o.S; this.tq = o.tq; this.busy = true; this.seq = this.ack = 0; this.need = {}; this.L.length = 0; this.fresh = 1; for (const m of this.mates.values()) m.tr.clear(); this.ask(); this.app.go(placeOf(o.S) === keyAt(g.ch) && g.mode !== 'loading' && g.mode !== 'menu'); return;
    }
    if (o.t === 'sec') { this.need[o.n] = o.v; if (!this.busy) this.sec(o.n, o.v); return; } if (o.t === 'dyn') { for (const [k, ...v] of o.L) this.dynT[k] = v; return; } if (this.busy) { if (o.t === 'inv') this.pinv = o; return; }
    switch (o.t) {
      case 'inv': return this.inv(o); case 'use': this.u = o.u || null; this.uo = null; return; case 'toast': UI.prototype.toast.call(ui, o.x); if (g.bag.open) { g.bag.msg = o.x; g.bag.draw(); } return; case 'hint': ui.hint(o.x); return; case 'place': ui.place(o.x); return; case 'mark': ui.mark(o.h); return; case 'gauge': ui.gauge(...o.a); return; case 'hit': ui.train(g.S.G.cond, true); g.shake = Math.max(g.shake, .16); return; case 'snd': g.sound.play(o.n, null, o.k); return; case 'vote': return this.ask(o.v);
      case 'slow': return g.slow(g.player, +o.k || .6, Math.min(5, +o.s || 1)); case 'hurt': g.shake = .5; g.vib(60); g.w.heal = 0; if (o.x != null) g.dmgDir = { x: o.x, z: o.z, t: 1.2 }; ui.hurt(); return; case 'pay': { const w = earn(o.o); if (w) g.coins = w; return; } case 'pos': Object.assign(g.player, { x: o.x, z: o.z, yaw: o.yaw, vx: 0, vz: 0 }); g.player.at = { x: o.x, z: o.z, t: g.time }; this.tq = o.tq; return; case 'hop': { const P = g.player; P.x = P.x * o.s + o.x; P.z = P.z * o.s + o.z; if (o.s < 0) { P.yaw += Math.PI; P.vx = -P.vx; P.vz = -P.vz; } this.tq = o.tq; return; }
      case 'sub': g.sub = { who: o.w, dur: o.d, voice: o.v }; ui.sub(o.w, o.x); { const n = g.npcs.find(n => NAMES[n.id] === o.n); if (n) n.rig.talk = o.d; } if (o.v) g.sound.voice(o.d * .92, { pitch: o.v, pos: o.p ? { x: o.p[0], z: o.p[1] } : null, range: 40, gain: .55 }); return;
      case 'note': g.reading = true; g.input.reset(); ui.note(o.a, o.b, () => { g.reading = false; this.link.send({ t: 'noted' }); }); return; case 'view': return this.view(o); case 'shut': if (ui.panel) ui.shut(); g.reading = false; g.input.reset(); g.setView(); return;
      case 'ev': for (const q of o.b || []) if (g.spits.length < 8) g.spits.push({ x: q[0] / 100, y: q[1] / 100, z: q[2] / 100, vx: q[3] / 100, vy: q[4] / 100, vz: q[5] / 100, t: 0 }); for (const [n, x, z, k] of o.s) { if (n === 'blast') { const bx = x / 100, bz = z / 100; g.flash1(bx, bz); for (const e of g.enemies) if (e.type === 'g' && hyp(e.x - bx, e.z - bz) < 1.2 && (e.state === 'dead' || e.state === 'wind')) e.rig.root.visible = false; } g.sound.play(n, x === null ? null : { x: x / 100, z: z / 100 }, k / 100); if (n === 'bang' && x !== null && hyp(x / 100 - g.player.x, z / 100 - g.player.z) < 12) g.shake = Math.max(g.shake, .3); } for (const [k, c, a] of o.a) if (k < 0) g.ch.flash?.(); else if (k !== this.k) this.clip(k, c, a); for (const q of o.p) g.puff(q[0] / 100, q[1] / 100, q[2] / 100, q[3], [q[4] / 100, q[5] / 100, q[6] / 100], q[7] / 10, q[8] / 1000, q[9] / 10); return;
    }
  }
  // Панель с телефона хозяина: здесь только её вид, нажатие уходит обратно номером строки
  view(o) {
    const g = this.game, ui = this.ui, first = !g.reading; g.held = false; g.reading = true; if (first) g.input.reset(); const y = first ? 0 : ui.scroll(); ui.open(o.a, o.b); ui.cls(o.c); const F = []; o.L.forEach((q, i) => { if (q[0] === 'h') return ui.h3(q[1]); if (q[0] === 'p') return ui.pic(el => g.ch.track?.(el, g)); const fn = () => { if (this.vid !== o.id) return; this.vid = -1; this.link.send({ t: 'btn', id: o.id, i }); }, b = ui.btn(q[1], q[2], q[3], fn, q[4]); if (q[5]) b.classList.add(q[5]); if (!q[4] && q[5] !== 'main') F.push(fn); }); this.vid = o.id; ui.keys = F; ui.close = o.x ? () => { this.vid = -1; this.link.send({ t: 'close' }); } : null; ui.scroll(y);
  }
  // Патроны и аптечки: ответ хозяина принимается, когда он уже видел все наши действия
  inv(o) { if (o.s < this.seq) return; const g = this.game; g.S.inv = o.i; if (g.w.rel > 0 && !o.i.cur) g.w.rel = 0; if (this.cur !== o.i.cur) { this.cur = o.i.cur; g.w.sw = 0; g.w.rel = 0; } g.setView(); this.life(o.hp); this.ui.inv(g); }
  life(h) { const g = this.game, P = g.player; if (h === P.hp) return; const was = P.hp; P.hp = h; if (h <= 0 && was > 0) { g.input.reset(); if (this.ui.panel) this.ui.close?.(); g.sound.play('sting'); } if (h > 0 && was <= 0) { g.dead = 0; P.y = 1.62; } this.ui.inv(g); }
  // Разделы общего состояния приходят, только когда меняются
  sec(n, v) {
    const g = this.game, S = g.S, L = g.level; switch (n) {
      case 'f': { const l = S.f.lamp; S.f = v; if (v.lamp && !l) g.player.light = true; g.setView(); this.ui.inv(g); return; } case 'G': { const u = JSON.stringify(S.G.up); S.G = v; if (JSON.stringify(v.up) !== u) g.showUps(); this.ui.inv(g); return; } case 'run': { if (!S.run) return; const c = S.run.cat; S.run = { ...S.run, ...v }; if (v.cat && !c) g.ch.catNow?.(g); return; }
      case 'doors': S.doors = v; for (const id in L.doors) { const d = L.doors[id], on = v.includes(id); if (d.open !== on) { d.open = on; d.col.on = !on; if (this.fresh) { d.t = on ? 1 : 0; d.mesh.rotation.y = d.base + d.sw * d.t; } } } for (const id in L.sh) { const q = L.sh[id], on = v.includes('sh:' + id); if (q.open !== on) { q.open = on; if (this.fresh) { q.t = on ? 1 : 0; q.col.on = !on; g.poseShutter(q); } else g.later(on ? q.dur * .45 : 0, () => { q.col.on = !q.open; }); } } return;
      case 'col': for (const [i, on, x0, x1, z0, z1] of L.mob) Object.assign(L.cols[i], { on, x0, x1, z0, z1 }); for (const [i, on, x0, x1, z0, z1] of v) Object.assign(L.cols[i], { on: !!on, x0: x0 / 100, x1: x1 / 100, z0: z0 / 100, z1: z1 / 100 }); return;
      case 'drops': S.drops = v; g.bag.lay(); return;
      case 'it': { let i = 0, any = 0; for (const k in g.items) { const q = g.items[k], on = v[i++] === '1'; if (q.mesh.visible !== on) { q.mesh.visible = on; any = 1; if (on) L.probe(q.pos.x, q.pos.y + .15, q.pos.z, q.probe.value); } } if (any) g.refreshGlint(); return; }
      case 'npc': { const ids = new Set(); for (const [id, name, rig, x, z, yaw, sit, sy] of v) { ids.add(id); NAMES[id] = name; RIGS[id] = rig; let q = g.npcs.find(n => n.id === id); if (q && q.rig.type !== rig) { q.rig.dispose(); g.npcs = g.npcs.filter(n => n !== q); q = null; } if (!q) g.npcs.push(q = new Rider(g, id, x / 100, z / 100, yaw / 1000)); q.to2 = [x / 100, z / 100, yaw / 1000]; q.rig.sit = !!sit; q.rig.sitY = sy / 100; q.seated = true; } g.npcs = g.npcs.filter(n => ids.has(n.id) || (n.rig.dispose(), false)); return; }
      case 'obj': { g.targets = v.map(q => q.length > 1 ? [q[0], new THREE.Vector3(q[1] / 100, q[2] / 100, q[3] / 100)] : [q[0], null]); const k = v.map(q => q[0]).join('|'); if (k !== g.objKey) { g.objKey = k; this.ui.tasks(v.map(q => q[0])); } return; }
    }
  }
  snap(o) {
    this.stat.snaps++; if (this.busy || this.last && o.t <= this.last.t) return; this.clock.hear(o.t); this.last = o; const g = this.game;
    for (const q of o.p) { if (q[0] === this.k) { if (q[5] !== Math.ceil(g.player.hp)) this.life(q[5]); continue; } const m = this.mates.get(q[0]); if (!m) continue; m.hp = q[5]; m.left = q[8]; m.away = !!q[9]; m.busy = false; m.seen = o.t; m.tr.push(o.t, [q[1] / 100, q[2] / 100, q[3] / 1000, q[4] / 1000, q[6], q[7]]); }
    this.left = o.p.find(q => q[0] === this.k)?.[8] || 0; for (const m of this.mates.values()) if (m.seen !== o.t) m.busy = m.on;
    const seen = this.seen ||= new Set(); seen.clear(); for (const q of o.e) { const [id, type] = q; seen.add(id); let e = g.enemies.find(e => e.nid === id); if (type === 'c') { if (!e) g.enemies.push(e = new Hook(g, id, q[2])); e.be(STATES[q[3]]); continue; } if (!e) { if (STATES[q[5]] === 'dead') continue; g.enemies.push(e = new Puppet(g, id, type, q[2] / 100, q[3] / 100, q[4] / 1000)); } e.tr.push(o.t, [q[2] / 100, q[3] / 100, q[4] / 1000]); e.speed = q[6] / 10; const f = q[7]; e.seen = f & 1 ? .3 : 0; e.off = !!(f & 2); e.left = false; e.sleep = !!(f & 8); if (!(f & 16)) e.cold = false; else if (!e.cold) { const s = e.tr.last(); e.cold = true; e.x = s[0]; e.z = s[1]; e.yaw = s[2]; e.speed = 0; } e.be(STATES[q[5]], f & 4); } for (const e of g.enemies) if (!seen.has(e.nid) && e.state !== 'dead') e.gone = 1;
    const w = o.w; g.powT = w[0] / 10; g.engine = w[1] / 100; g.rpm = w[2] / 100; if (w[3] / 10 > g.flick + .15) g.flick = w[3] / 10; g.trainDark = w[4] / 10; g.staticT = w[5] / 10; g.wind = w[6] / 100; g.gust = !!w[7]; if (w[8]) g.ch.haze?.(g, w[8] / 1000); g.lightTarget = o.l || null; g.flare = o.f ? { x: o.f[0] / 100, y: o.f[1] / 100, z: o.f[2] / 100, t: o.f[3] / 10 } : null; if (!o.d) g.def = null; else { if (!g.def) { g.shake = Math.max(g.shake, .3); g.rumble = o.d[0] ? 0 : 1; } g.def = { site: o.d[0] ? {} : null, stall: !!o.d[1], p: o.d[2] }; }
    this.sh = o.s || []; const H = o.h || [], ids = new Set(H.map(q => q[0])); g.phantoms = g.phantoms.filter(p => ids.has(p.id) || (p.rig.dispose(), false)); for (const [id, type, x, z, yaw, f, scale, lum] of H) { let p = g.phantoms.find(p => p.id === id); if (!p) { p = g.phantom(type, x / 100, z / 100, yaw / 1000, { lum: lum / 100, scale: scale / 100, parent: f & 4 ? g.level.station : null }); p.id = id; } p.tx = x / 100; p.tz = z / 100; p.still = !!(f & 8); p.stare = !!(f & 1); p.rig.sit = !!(f & 2); p.rig.root.rotation.y = yaw / 1000; } this.app.ghost(o.g == null ? null : o.g / 100);
    if (!!o.r !== !!g.ride) this.track(o.r); this.rs = o.r || null; if (this.fresh && this.rs) { g.ride.s = o.r[2] / 100; } this.fresh = 0;
  }
  // Поезд тронулся или прибыл
  track(r) { const g = this.game, L = g.level; if (r) { g.setTrainDoors(false); g.ride = { in: !!r[0], t: 0, v: r[1] / 100, s: r[2] / 100, step: '', joint: 5, d: null }; L.trees.visible = true; } else { g.ride = null; g.S.ph = 'st'; g.shift = 0; L.station.visible = true; L.station.position.x = 0; L.trees.visible = false; g.setTrainDoors(true); for (const d of L.tdoors) { d.t = 1; d.mesh.position.x = d.x - 1.42; d.mesh.position.z = 8.46; } g.shake = .3; } this.ui.inv(g); }
  // ---------- Станция построена ----------
  enter() { const g = this.game; g.ch.show?.(g); this.dynT = {}; this.last = null; this.rs = null; this.clock.off = null; this.pinv = null; this.cur = g.S.inv.cur; this.ph.clear(); this.sh = []; this.u = this.uo = null; g.player.hp = g.S.hp; }
  ready() { const g = this.game; this.busy = false; for (const n in this.need) this.sec(n, this.need[n]); this.need = {}; if (this.pinv) this.inv(this.pinv); let h = g.level.cols.length; for (const k of Object.keys(g.items)) for (let i = 0; i < k.length; i++) h = h * 31 + k.charCodeAt(i) | 0; this.link.send({ t: 'in', tq: this.tq, sig: h }); }
  // ---------- Каждый шаг ----------
  step(dt) {
    const g = this.game, P = g.player; this.balls(); g.updateSpits(dt); for (const n of g.npcs) n.update(dt); g.staticT = Math.max(0, g.staticT - dt); if (P.hp <= 0) this.fallen(dt); else if (g.reading || g.held) g.still(dt); else g.control(dt);
    for (let i = 0; i < g.enemies.length; i++) { const e = g.enemies[i]; if (!e.live(dt)) { e.rig.dispose(); g.enemies.splice(i--, 1); } }
    const R = g.ride, r = this.rs; if (R && r) { R.t += dt; R.v = r[1] / 100; R.s += R.v * dt; const age = Math.min(.4, this.clock.now(0) > 0 && this.last ? (this.clock.now(0) - this.last.t) / 1000 : 0), s = r[2] / 100 + R.v * age, q = s - R.s; R.s += Math.abs(q) > 5 ? q : q * Math.min(1, dt * 2.5); if (r[3] === null) R.d = null; else { const d = Math.max(0, r[3] / 100 - R.v * age); if (R.d == null) { R.d = d; g.level.station.visible = true; } R.d = Math.max(0, R.d - R.v * dt); R.d += (d - R.d) * Math.min(1, dt * 4); } g.poseRide(R, dt); }
    g.ch.view?.(g, dt); if (P.hp > 0) g.ch.sway?.(g, dt, P); for (const p of g.phantoms) { const k = Math.min(1, dt * 10), dx = p.tx - p.x, dz = p.tz - p.z, far = Math.abs(dx) + Math.abs(dz) > 4, v = far ? 0 : hyp(dx, dz) * k / Math.max(dt, .001); p.x += far ? dx : dx * k; p.z += far ? dz : dz * k; p.rig.root.position.x = p.x; p.rig.root.position.z = p.z; p.v = (p.v || 0) + (v - (p.v || 0)) * Math.min(1, dt * 8); if (p.v > .15) p.rig.advance(p.v * dt, p.v); p.rig.po.atk = p.stare ? .12 : 0; if (!p.still || p.v > .15) p.rig.later(p.v > .15 ? p.v : 0, g.time); } for (const k in this.dynT) this.slide(k, this.dynT[k], dt);
  }
  slide(k, v, dt) { const d = this.game.level.dyn[k]; if (!d) { delete this.dynT[k]; return; } const m = d.mesh, a = Math.min(1, dt * 11); m.visible = !!v[6]; let far = 0; if (v[7]) m.scale.set(v[7] / 100, v[8] / 100, v[9] / 100); else if (m.scale.x !== 1 || m.scale.y !== 1) m.scale.set(1, 1, 1); ['x', 'y', 'z'].forEach((c, i) => { const q = v[i] / 100 - m.position[c], w = v[i + 3] / 100 - m.rotation[c]; far = Math.max(far, Math.abs(q), Math.abs(w)); m.position[c] += Math.abs(q) > 6 ? q : q * a; m.rotation[c] += w * a; }); if (far < .003) delete this.dynT[k]; }
  balls() { const g = this.game; for (let i = 0; i < 3; i++) { const m = g.boltM[i], q = this.sh?.[i]; m.visible = !!q; if (q) { m.position.set(q[0] / 100, q[1] / 100, q[2] / 100); m.rotation.set(g.time * 9, g.time * 7, 0); } } const F = g.flare; g.flareM.visible = !!F; if (F) { g.flareM.position.set(F.x, F.y, F.z); if (Math.random() < .3) g.puff(F.x, F.y, F.z, 1, [.9, .4, .2], 1, .04, 2); } }
  frame(dt) {
    const g = this.game, P = g.player, T = this.clock.now(this.back); for (const m of this.mates.values()) this.pose(m, this.last ? m.tr.at(T) : null, dt); this.hud(); this.big(P.hp <= 0 ? this.left ? `Вы упали. Товарищ может вас поднять: ${this.left} с` : 'Вы упали' : '');
    this.poseT += dt; if (this.poseT < 1 / 15 || this.busy) return; this.poseT %= 1 / 15; const n = Math.round(this.noiseR * 10) / 10; this.noiseR = 0; this.link.send([Math.round(performance.now()), cm(P.x), cm(P.z), mr(P.yaw), Math.round(P.pitch * 1000), (g.w.ads > .5 ? 1 : 0) | (P.light ? 2 : 0) | (P.running ? 4 : 0) | (P.sneaking ? 8 : 0), GUNS.indexOf(g.S.inv.cur || ''), n, this.tq]);
  }
  sleep(v) { this.link.send({ t: 'away', v: v ? 1 : 0 }); }
  end() { this.link?.send({ t: 'bye' }); const l = this.link; this.link = { send() { } }; setTimeout(() => l?.close(), 150); this.app.ghost(null); super.end(); }
}
