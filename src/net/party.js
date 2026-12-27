// Общее для хозяина и гостя: фигуры товарищей, имена над головами, плавное движение между снимками.
import * as THREE from 'three';
import { Avatar } from './avatar.js';
import { WPN } from '../game.js';
import { wear } from '../looks.js';
const $ = s => document.querySelector(s), _v = new THREE.Vector3(), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), lerp = (a, b, k) => a + (b - a) * k;
export const GUNS = ['', 'pistol', 'shotgun', 'smg', 'rifle'], STATES = ['idle', 'search', 'scream', 'chase', 'wind', 'recover', 'stagger', 'down', 'dead'];
export const cm = v => Math.round(v * 100), mr = v => Math.round(wrap(v) * 1000);
// Часы отправителя: разница берётся по самым быстрым сообщениям, случайные задержки её не сдвигают.
// pad — добавочный запас, когда связь неровная (интернет): движение показывается чуть позже, зато без рывков. По Wi-Fi он около нуля
export class Clock { constructor() { this.off = null; this.jit = this.pad = 0; } hear(t) { const o = performance.now() - t; this.off = this.off === null || o < this.off || o > this.off + 2000 ? o : this.off + (o - this.off) * .01; const l = Math.min(600, o - this.off); this.jit = l > this.jit ? this.jit + (l - this.jit) * .35 : this.jit + (l - this.jit) * .02; this.pad += (Math.max(0, Math.min(260, this.jit - 30)) - this.pad) * .08; } now(back) { return performance.now() - (this.off ?? 0) - back - (back ? this.pad : 0); } }
// Дорожка положений одного предмета: показывается чуть в прошлом, между двумя известными точками. a — номера углов
export class Track {
  constructor(a) { this.a = a; this.L = []; this.v = null; }
  push(t, v) { const L = this.L; if (L.length && t <= L[L.length - 1].t) return; L.push({ t, v }); if (L.length > 8) L.shift(); }
  at(t) { const L = this.L, n = L.length; if (!n) return null; let i = n - 1; while (i > 0 && L[i].t > t) i--; const A = L[i], B = L[i + 1]; if (!B || t <= A.t) return A.v; const x = B.v[0] - A.v[0], z = B.v[1] - A.v[1]; if (x * x + z * z > 9) return t - A.t > (B.t - A.t) / 2 ? B.v : A.v; const k = (t - A.t) / (B.t - A.t), o = this.v ||= []; for (let j = 0; j < A.v.length; j++) o[j] = this.a.includes(j) ? A.v[j] + wrap(B.v[j] - A.v[j]) * k : j < 4 ? lerp(A.v[j], B.v[j], k) : A.v[j]; return o; }
  last() { return this.L[this.L.length - 1]?.v; } clear() { this.L.length = 0; }
}
const CLIP = { rel: (a, d) => a.reload(d), heal: (a, d) => a.heal(d), hit: a => a.melee() };
export class Party {
  constructor(app) { this.app = app; this.game = app.game; this.ui = app.ui; this.mates = new Map(); this.tags = $('#tags'); this.list = $('#mates'); this.avatars = []; this.lk = ''; this.msgK = ''; }
  // Фигуры товарищей не выгружаются из видеопамяти при смене станции
  types() { return [...this.mates.values()].map(m => 'pl:' + wear(m.look)); }
  mate(id) { let m = this.mates.get(id); if (!m) { const e = document.createElement('div'), b = document.createElement('b'), i = document.createElement('i'); i.append(document.createElement('u')); e.append(b, i); e.dataset.who = id; this.tags.append(e); this.mates.set(id, m = { id, name: '', look: '', hp: 100, left: 0, on: true, tr: new Track([2, 3]), tag: e, st: { x: 0, z: 0, yaw: 0, pitch: 0, gun: '', aim: 0, down: 0 }, foot: 0 }); } return m; }
  drop(id) { const m = this.mates.get(id); if (!m) return; m.av?.dispose(); m.av = null; m.tag.remove(); this.mates.delete(id); this.lk = ''; }
  // Каждый кадр: s — [x, z, yaw, pitch, оружие, прицел] в метрах
  pose(m, s, dt) {
    const g = this.game, show = !!s && m.on && !m.busy; if (!show) { if (m.av) { m.av.dispose(); m.av = null; } return; } if (!m.av) { m.av = new Avatar(g, m.look); m.av.x = s[0]; m.av.z = s[1]; m.av.yaw = s[2]; m.av.down = m.hp > 0 ? 0 : 1; /* уже лежит: падать заново не нужно */ } else if (m.look !== m.av.look) m.av.wear(m.look);
    const q = m.st; q.x = s[0]; q.z = s[1]; q.yaw = s[2]; q.pitch = s[3]; q.gun = GUNS[s[4]] || ''; q.aim = s[5] & 1; q.down = m.hp <= 0; m.av.update(dt, q);
    // Шаги товарища слышны там, где он идёт
    m.foot += m.av.speed * dt * 2.15; if (m.foot > Math.PI) { m.foot = 0; if (!q.down) { const L = g.level; this.quiet(() => g.sound.play(L.inTrain(q.x, 1, q.z) ? q.x < -12.4 ? 'stepT' : 'stepM' : L.zoneAt(q.x, q.z).step || 'step', q, m.av.speed > 3.6 ? 1.1 : .6)); } }
  }
  // Слова товарища видны и над его головой
  speak(k, x) { const m = this.mates.get(k); if (!m) return; m.say ||= m.tag.insertBefore(document.createElement('span'), m.tag.lastChild); m.say.textContent = x; clearTimeout(m.sayT); m.sayT = setTimeout(() => { m.say.textContent = ''; }, 7000); }
  quiet(fn) { fn(); }
  // Действие товарища: выстрел, перезарядка, лечение, удар
  clip(id, k, a) { const m = this.mates.get(id), v = m?.av; if (!v) return; if (k === 'shot') { v.fire(a); this.quiet(() => { this.game.sound.play(a, m.st); }); const s = m.st, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw); this.quiet(() => this.game.puff(s.x + fx * .9, 1.4, s.z + fz * .9, 3, [1, .75, .35], 1.2, .05)); } else CLIP[k]?.(v, a); }
  // Упавший игрок: лежит, может оглядеться
  fallen(dt) { const g = this.game, P = g.player, I = g.input, k = (I.touch ? .0026 : .0021) * g.settings.sens; P.yaw -= I.lx * k; P.pitch = Math.max(-.6, Math.min(1.2, P.pitch - I.ly * k)); I.lx = I.ly = 0; I.pressed.clear(); P.vx = P.vz = P.speed = 0; P.running = false; P.y = lerp(P.y, .42, Math.min(1, dt * 5)); g.dead = Math.min(.24, g.dead + dt); g.w.ads = g.w.rel = g.w.heal = 0; g.aimT = false; g.hold = 0; g.ui.use(null); }
  // Имена над головами и список товарищей. Если фигуры на экране стоят друг за другом, подписан ближний; упавший подписан всегда
  hud() {
    const g = this.game, c = g.camera, W = this.ui.W, H = this.ui.H, key = [], T = this.tl ||= [], many = this.mates.size > 3; T.length = this.avatars.length = 0;
    for (const m of this.mates.values()) {
      m.vis = false; if (m.av) { this.avatars.push(m.av); _v.set(m.st.x, m.hp > 0 ? 2.02 : .75, m.st.z); m.d = _v.distanceTo(c.position); _v.project(c); if (_v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1 && g.mode === 'play') { m.vis = true; m.px = Math.round((_v.x + 1) * W / 2); m.py = Math.round((1 - _v.y) * H / 2); T.push(m); } }
      const low = m.hp <= 35 || !m.on || m.away ? 'low' : ''; key.push([m.name, !m.on ? 'нет связи' : m.busy ? 'загрузка' : m.away ? many ? 'свёрнут' : 'игра свёрнута' : m.hp <= 0 ? many ? `лежит ${Math.ceil(m.left)}` : `лежит, ${Math.ceil(m.left)} с` : many && m.hp > 99 ? '' : Math.ceil(m.hp), low, m.id]);
    }
    if (T.length > 1) { T.sort((a, b) => (a.hp > 0) - (b.hp > 0) || a.d - b.d); for (let i = 1; i < T.length; i++) for (let j = 0; j < i; j++) if (T[i].hp > 0 && T[j].vis && Math.abs(T[i].px - T[j].px) < 58 && Math.abs(T[i].py - T[j].py) < 20) { T[i].vis = false; break; } }
    for (const m of this.mates.values()) {
      const e = m.tag; if (m.vis) { if (m.tx !== m.px || m.ty !== m.py) { m.tx = m.px; m.ty = m.py; e.style.transform = `translate(${m.px}px,${m.py}px) translate(-50%,-100%)`; } const o = m.d > 30 ? .55 : 1; if (m.o !== o) { m.o = o; e.style.opacity = o; } }
      if (m.shown !== m.vis) { m.shown = m.vis; e.classList.toggle('on', m.vis); } const k = Math.ceil(m.hp) + m.name; if (m.hk !== k) { m.hk = k; e.firstChild.textContent = m.hp > 0 ? m.name : `${m.name}: нужна помощь`; e.lastChild.firstChild.style.transform = `scaleX(${Math.max(0, m.hp) / 100})`; e.classList.toggle('low', m.hp <= 35); e.classList.toggle('full', m.hp > 99); }
    }
    const k = key.join('|'); if (k !== this.lk) { this.lk = k; this.list.className = many ? 'many' : ''; this.list.textContent = ''; for (const [a, b, q, id] of key) { const li = document.createElement('li'), n = document.createElement('b'), s = document.createElement('span'); n.textContent = a; s.textContent = b; li.className = q; li.dataset.who = id; li.append(n, ' ', s); this.list.append(li); } }
  }
  // Крупная подпись по центру: вы упали, поезд ждёт
  big(t) { t ||= ''; if (t !== this.msgK) { this.msgK = t; const e = $('#coMsg'); e.textContent = t; e.classList.toggle('on', !!t); } }
  // Кнопка «Готов» перед отправлением. v: { t, me } или пусто
  ask(v) { const b = $('#coGo'); b.hidden = !v; if (v) { b.disabled = !!v.me; b.textContent = v.me ? `Ждём остальных: ${v.n}/${v.all}` : `${this.game.input.touch ? '' : 'Y · '}${v.w ? 'Готов идти' : 'Готов ехать'} (${v.n}/${v.all})`; } this.vk = v; }
  // Игра закончилась, а комната осталась: фигуры и надписи убираются, игроки в списке
  calm() { for (const m of this.mates.values()) { m.av?.dispose(); m.av = null; m.shown = m.vis = false; m.tag.classList.remove('on'); } this.lk = ''; this.list.textContent = ''; this.big(); this.ask(); this.avatars.length = 0; delete this.game.player.field; }
  end() { for (const id of [...this.mates.keys()]) this.drop(id); this.tags.textContent = this.list.textContent = ''; this.big(); this.ask(); this.avatars.length = 0; delete this.game.player.field; }
}
export { WPN };
