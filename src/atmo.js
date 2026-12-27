// Атмосфера: неисправные лампы, источники звука, редкая музыка и постановочные события.
// Правило ритма: одно событие за раз, только в спокойную минуту, с паузой после боя и после прошлого события.
import { makeMotes } from './gfx.js';
const TRAIN = { x: -12, z: 10 }, RADIO = { x: -2.4, z: 10.9 }, R = (a, b) => a + Math.random() * (b - a);
const EVERY = { drip: [1.8, 4.6, 'drip'], radio: [6, 13, 'mumble'], creak: [14, 34, 'creak'], metal: [20, 48, 'groan'], wire: [16, 38, 'wire'], ember: [1.2, 3.8, 'ember'] }, WET = { rain: .75, storm: 1 }, FALL = [.05, .75, 8], SIZE = [.009, .022, .2]; // что звучит само и как часто, с
const far2 = (a, P) => (a.x - P.x) ** 2 + (a.z - P.z) ** 2;
const LINES = { // обрывки объявлений: свои у каждой станции
  2: 'Поезд до… стоянка… провожающих просим не выходить из… Повторяю: не выходить.', 4: 'Бригаде Седых… пройти к… Бригаде Седых… никто не ждёт.', 6: 'Встречающих просим… отойти от края. Поезд… уже здесь.', 7: '…сорок первый. Нумерация вагонов… с конца. С конца.', 45: 'Стоянка поезда… одна… одна… одна…' };
const WARN = { // короткое предупреждение своим голосом
  3: ['Когда вернёшься в вагон, посчитай пассажиров. И себя тоже.', 'Это снова я. То есть… он.'], 5: ['Не открывай на стук. Я открыл. Они просто хотели согреться… и я тоже.', 'Он говорит тише, чем в прошлый раз.'], 6: ['Почини корпус сейчас. Потом рук не хватит. У меня не хватило.', 'Ладно. Это хотя бы полезно.'] };
const NOSHUT = ['yardIn', 'hut', 'd4', 'shop', 'hall', 'hall2', 'side'];
export class Atmo {
  constructor(game) { this.g = game; this.motes = makeMotes(); game.scene.add(this.motes); this.fx = 2; }
  // Новая глава или загрузка: таймеры заново, сыгранные события остаются в S.G.ev
  reset() { const L = this.g.level; this.src = L.snds.map(s => ({ ...s, t: R(1, 9) })); this.lamp = { v: 1, on: 1, t: R(22, 45) }; this.tr = { v: 1, on: 1, t: R(30, 60) }; this.calm = 0; this.gap = 22; this.hush = 0; this.mus = R(35, 70); this.rat = 4; this.ph = null; this.dimT = 0; this.lift = 0; }
  quality(Q) { this.fx = Q.fx; this.motes.geometry.setDrawRange(0, Q.motes); }
  // Лампа гаснет за треть секунды, стоит тёмной несколько секунд и мягко разгорается: без стробоскопа
  fault(o, dt, lo, hi, snd) { o.t -= dt; if (o.t < 0) { o.on = o.on ? 0 : 1; o.t = o.on ? R(lo, hi) : R(3.5, 7); if (!o.on) snd(); } o.v += ((o.on ? 1 : .07) - o.v) * Math.min(1, dt * (o.on ? 2.4 : 9)); return o.v; }
  quiet() { const g = this.g; return !g.def && !g.sub && !g.queue.length && !g.reading && g.player.hp > 0 && g.wake <= 0 && !g.S.f.chase && !this.threat(); }
  threat() { for (const e of this.g.enemies) if (e.alive && !e.left && (e.type === 'c' || e.state !== 'idle' && e.state !== 'down')) return true; return false; }
  did(id) { return (this.g.S.G.ev ||= {})[id]; }
  mark(id) { (this.g.S.G.ev ||= {})[id] = this.g.S.ch; this.gap = 55; }
  // Фон стихает, затем fn
  hushed(sec, fn) { this.hush = sec + 1.6; this.g.later(sec, fn); }
  update(dt) {
    const g = this.g, L = g.level, S = g.S, P = g.player, play = g.mode === 'play', inn = L.inTrain(P.x, 1, P.z), z = L.zoneAt(P.x, P.z), wx = g.ch.run && g.ch.node.type !== 'metro' ? g.ch.node.wx : '', snow = L.LT === 'snow' || wx === 'snow', roof = inn || z.kind === 'in' || L.tun, wet = WET[wx] || 0; this.rain = (this.rain || 0) + ((play || g.mode === 'menu' ? wet : 0) - (this.rain || 0)) * Math.min(1, dt * 1.5);
    this.fv = this.fault(this.lamp, dt, 26, 58, this.lampOff ||= () => { const g = this.g, P = g.player; let near = null; for (const a of g.level.wx) if (!near || far2(a, P) < far2(near, P)) near = a; if (near && g.pow > .5 && g.mode === 'play') g.sound.play('tink', near, .8); });
    this.tv = this.fault(this.tr, dt, 40, 85, this.carOff ||= () => { const g = this.g, P = g.player; if (g.mode === 'play' && g.S.ch > 4 && g.S.ch < 10 && g.level.inTrain(P.x, 1, P.z)) g.sound.play('tink', { x: -20.6, z: 10 }, .6); });
    // Снежинки снаружи, пылинки внутри
    const u = this.motes.material.uniforms, k = this.fx < 1 && !(wet && !roof) ? 0 : roof ? .16 : wet ? .55 + .25 * wet : snow ? .75 + .6 * (g.wind || 0) : .2, mv = Math.min(1, dt * 2.5); this.motes.visible = u.uK.value > .02 || k > 0; u.uK.value += (k - u.uK.value) * mv; const fl = roof ? 0 : wet ? 2 : snow ? 1 : 0; if (this.fl !== fl && u.uK.value < .3 || this.fl == null) { this.fl = fl; u.uFall.value = FALL[fl]; u.uSize.value = SIZE[fl]; u.uRain.value = fl > 1 ? 1 : 0; } if (!roof) u.uDrift.value += dt * (snow ? .5 + 5 * (g.wind || 0) : .12); u.uLit.value = roof ? (P.light ? .22 : .1) : .16;
    if (!play) return; const calm = this.quiet(); this.calm = calm ? this.calm + dt : 0; this.gap -= dt; this.hush = Math.max(0, this.hush - dt);
    // Источники звука: у каждого своё место. Во время боя мелочи молчат
    const far = g.ride ? 1 : 0; let hum = null, hd = 99; if (!far) for (const s of this.src) { const hm = s.kind === 'hum'; if (!hm && (s.t -= dt) > 0) continue; const d = Math.sqrt(far2(s, P)); if (hm) { if (d < s.r && d < hd) { hd = d; hum = s; } continue; } const [a, b, n] = EVERY[s.kind]; s.t = R(a, b); if (d < s.r && g.tension < .45 && this.hush <= 0 && (s.kind !== 'radio' || g.pow > .4)) g.sound.play(n, s, s.kind === 'radio' ? .8 : 1); }
    if (hum && !this.hush) g.sound.spot(hum, hum.r, .35 + g.pow * .65); else g.sound.spot(null);
    // Поезд: печка потрескивает, посуда звенит на ходу
    const sd = Math.hypot(P.x + 23, P.z - 11); this.rat -= dt; if (this.rat < 0) { const mvn = g.ride && g.ride.v > 5; this.rat = mvn ? R(2.5, 7) : R(1.2, 4); if (inn && mvn && Math.random() < .6) g.sound.play('rattle', { x: Math.random() < .5 ? -17.7 : -23.2, z: 11 }, .8); else if (sd < 11 && !g.ch.noTrain && g.tension < .4) g.sound.play('ember', { x: -23, z: 10.9 }); }
    // Музыка: редкая, только в покое; тревога гасит её сразу
    this.mus -= calm ? dt : 0; if (this.mus < 0 && this.calm > 9 && !this.hush) { this.mus = R(170, 260); g.sound.music(inn ? 1 : 0); } if (!calm && !g.sub) g.sound.musicOff();
    g.sound.duck((1 - Math.min(.55, g.tension * .6)) * (this.hush > 0 ? .16 : 1) * (g.sub?.voice ? .7 : 1));
    this.step(dt, inn, z, calm);
  }
  step(dt, inn, z, calm) {
    const g = this.g, S = g.S, P = g.player, f = S.f, L = g.level, n = S.ch, have = f.fuel + S.inv.cans; if (this.ph) { const p = this.ph; p.x += p.vx * dt; p.rig.advance(Math.abs(p.vx) * dt, Math.abs(p.vx)); p.walk = Math.abs(p.vx); p.rig.root.position.x = p.x; if (Math.abs(p.x - p.x0) > 13 || g.ride) { this.ph = null; g.phantoms = g.phantoms.filter(q => q !== p || (p.rig.dispose(), false)); } }
    // Дверь, которую игрок уже открывал, закрыта снова. Проверяется в тишине, пока её не видно
    if (f.shut && !f.shutSeen) { const d = L.doors[f.shut]; if (d && !d.open && Math.hypot(d.pos.x - P.x, d.pos.z - P.z) < 3.4) { f.shutSeen = 1; g.say('Вы', 'Я оставлял её открытой.', 2.2); } }
    if (g.ch.run || g.net?.client) return; // в рейсе свои события: src/run/road.js; гостю события присылает хозяин
    if (g.ride) { const Q = g.ride, l = Q.in && Q.ok && Q.d == null && this.calm > 5 && !this.did('b' + n) && g.banter(); if (l) { this.mark('b' + n); for (const [w, t] of l) g.say(w, t); } return; }
    if (g.ch.noTrain || !calm || this.calm < 7 || this.gap > 0 || f.ready) return;
    const td = Math.hypot(P.x - TRAIN.x, P.z - TRAIN.z);
    // 1. Силуэт за окном вагона: только когда игрок сам смотрит в окно
    if (inn && n > 1 && n < 10 && P.x < -14 && P.x > -25 && Math.cos(P.yaw) < -.6 && !this.did('win')) { this.mark('win'); this.hushed(1.4, () => { if (g.ride || g.def) return; const s = P.x < -19 ? 1 : -1, x = P.x - s * 6; this.ph = g.phantom('w', x, 14.2, s * Math.PI / 2, { scale: 1.12, lum: .1, x0: x, vx: s * 1.5, tag: 'win' }); g.later(5, () => !g.def && g.say('Вы', 'С той стороны путей. Там же насыпь.', 2.4)); }); return; }
    // 2. Обрывок объявления на пустой станции
    if (!inn && LINES[n] && td > 14 && z.kind !== 'in' && S.st.time > 60 && !this.did('ann' + n) && this.calm > 12) { this.mark('ann' + n); this.hushed(2, () => { const p = { x: P.x + (P.x > 0 ? -16 : 16), z: 3 }; g.sound.play('chime', p, .8); g.say('Громкоговоритель', LINES[n], 5, { voice: 96, pos: p }); }); return; }
    // 3. Радио: предупреждение голосом героя
    if (inn && WARN[n] && f.fuel > 0 && !this.did('warn' + n)) { this.mark('warn' + n); g.staticT = 7; this.hushed(1.2, () => { g.sound.play('call', RADIO); g.say('Ваш голос', WARN[n][0], 5, { voice: 104, pos: RADIO }); g.say('Вы', WARN[n][1], 2.6); }); return; }
    // 4. Закрытая дверь: топливо собрано, пора возвращаться
    if (n > 1 && !f.shut && have >= g.ch.need && !this.did('door')) { const c = S.doors.filter(id => L.doors[id]?.open && !NOSHUT.includes(id)).map(id => L.doors[id]).filter(d => { const q = Math.hypot(d.pos.x - P.x, d.pos.z - P.z); return q > 9 && q < 40 && !g.los(P.x, 1.6, P.z, d.pos.x, 1.6, d.pos.z) && ![...g.enemies, ...g.npcs].some(e => Math.hypot(e.x - d.pos.x, e.z - d.pos.z) < 2); }); if (c.length) { c.sort((a, b) => Math.hypot(a.pos.x - P.x, a.pos.z - P.z) - Math.hypot(b.pos.x - P.x, b.pos.z - P.z)); this.mark('door'); f.shut = c[0].id; g.closeDoor(c[0].id, 1); g.sound.play('creak', c[0].pos, 1); return; } }
    // 5. Мелочи в поезде: чувство дома понемногу уходит
    if (inn && n === 3 && !this.did('cup') && P.x < -14) { this.mark('cup'); g.sound.play('rattle', { x: -17.7, z: 11 }, 1.4); g.later(1.4, () => g.say('Вы', 'Поезд стоит. А ложка в стакане качается.', 2.8)); return; }
    if (inn && n === 5 && !this.did('scr') && P.x < -22) { this.mark('scr'); g.say('Вы', 'Царапины у койки. Утром их не было.', 2.6); return; }
    if (inn && n === 7 && !this.did('home') && P.x < -14) { this.mark('home'); g.say('Вы', 'Печка тёплая, занавески, чай. А слушаю всё равно только дверь.', 3.6); }
  }
  // Топливо в руках: удар по металлу со стороны поезда. Один раз за прохождение
  onCan() { const g = this.g, P = g.player; if (g.S.ch < 2 || g.ch.run || this.did('clang') || Math.hypot(P.x - TRAIN.x, P.z - TRAIN.z) < 12) return; this.mark('clang'); this.hushed(2.6, () => { const p = { x: TRAIN.x, z: 11 }; g.sound.play('boom', p); g.vib(40); g.later(1.8, () => g.sound.play('groan', p, 1.4)); g.later(2.4, () => g.say('Вы', 'Это со стороны поезда. По металлу.', 2.6)); }); g.S.f.dent = 1; }
  onTrain() { const g = this.g; if (g.S.f.dent === 1 && this.quiet()) { g.S.f.dent = 2; g.say('Вы', 'Вмятина на борту. С ладонь. Больше никого.', 2.8); } }
}
