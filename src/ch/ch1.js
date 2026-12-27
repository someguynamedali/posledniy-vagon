// Глава 1. «Пробуждение»
import { build } from './ch1_build.js';
import { ITEMS, NOTES, SPAWNS, WAVE_PTS } from '../content.js';
import * as THREE from 'three';
const V3 = THREE.Vector3, p = (x, y, z) => new V3(x, y, z);
function evRadio(g) {
    const f = g.S.f; f.radio = 1; g.sound.play('call', { x: -2.4, z: 10.9 }); g.staticT = 24; const p = { x: -2.4, z: 10.9 };
    g.say('Радио', '…всем, кто слышит. Станция «Маяк», северное направление. Собираем выживших. Поезда ещё могут пройти.', 7, { voice: 128, pos: p }); g.say('Радио', 'Узловая-4, если у вас есть состав — заправьте его и выезжайте. Ворота открываются с пульта, питание — в щитовой.', 6.6, { voice: 128, pos: p });
    g.say('Голос в помехах', 'Не верь табло. Когда закричит — не беги, повернись к нему.', 4.6, { voice: 104, pos: p }); g.say('Вы', 'Это же… мой голос.', 2.8); g.ui.toast('Ключи от дежурки'); g.later(26, () => { if (!f.pistol) { for (let i = 0; i < 6; i++) g.later(i * .45, () => g.sound.play('stepM', { x: -16 - i * 1.2, z: 10 }, 1.8)); g.later(3, () => g.player.x > -13 && g.player.z > 8 && g.say('Вы', 'Шаги в соседнем вагоне. Но там никого.', 3)); } });
    g.checkpoint(); g.updateObjectives();
  }
function evPlatform(g) { g.spawn('plat1'); g.spawn('plat2'); g.spawn('wait1'); g.later(2.2, () => { g.sound.play('chime', { x: 14, z: 0 }); g.say('Громкоговоритель', 'Поезд номер сорок один до станции «Маяк» прибыл. Поезд номер сорок один отменён.', 6, { voice: 96, pos: { x: 14, z: 0 } }); g.say('Вы', 'Топливо, питание, ворота. По порядку.', 3); }); g.checkpoint(); }
function evPower(g) {
    const f = g.S.f; f.power = 1; g.sound.play('lever'); g.sound.play('power'); g.powT = 1; g.vib(40); g.later(.5, () => g.refreshProbes()); g.updateObjectives(); g.noise(22, -18, 30);
    g.later(3, () => { g.powT = 0; g.sound.play('down'); g.phantom('w', 21.7, -13.1, 0, { scale: 1.14, lum: .012, look: true, tag: 'blk' }); g.S.st; });
    g.later(5.2, () => { g.powT = 1; g.sound.play('power'); g.sound.play('sting'); g.refreshProbes(); }); g.later(6.1, () => { g.flicker(.5); g.phantoms = g.phantoms.filter(p => p.tag !== 'blk' || (p.rig.dispose(), false)); });
    g.later(7, () => { g.say('Вы', 'Свет есть. И весь вокзал теперь гудит — нас слышно за версту.', 4); g.spawn('pow1'); g.spawn('plat3'); g.spawn('cor1'); }); g.later(12, () => { ring(g); g.say('Вы', 'Селектор. Кому звонить-то?', 2.4); }); g.checkpoint();
  }
// Селектор: Степаныч жив и заперт за поворотным кругом, насос дизеля у него
const PHONE = { x: 24.2, z: -14.8 }, ring = g => { const f = g.S.f; if (f.call || !f.power || g.ride || g.mode !== 'play') return; if (!g.def && g.powT) g.sound.play('bell', PHONE, .9); g.later(4.5, () => ring(g)); };
function evCall(g) { const f = g.S.f, o = { voice: 92, pos: PHONE }; f.call = 1; g.sound.play('tick'); g.say('Степаныч', 'Алло! Депо? Кто свет дал?', 2.6, o); g.say('Вы', 'Я. Помощник машиниста. Из комнаты отдыха.', 2.8); g.say('Степаныч', 'Проснулся! Девятнадцать дней… Слушай. Насос с твоего дизеля у меня, в веерном депо. Без него заведёшь и встанешь через версту.', 7, o); g.say('Степаныч', 'Меня тут привалило, сам не выйду. Калитка на топливном дворе, у цистерны. Иди тихо.', 5, o); g.ui.toast('Калитка к веерному депо открыта'); g.checkpoint(); g.updateObjectives(); }
function evGate(g) { g.S.f.gate = 1; g.openShutter('gate', 5); g.noise(0, 8, 26); g.vib(80); g.later(5.2, () => { g.say('Вы', 'Путь открыт.', 2); g.checkpoint(); }); g.updateObjectives(); }
function trig(g) {
    const P = g.player, f = g.S.f; if (g.ride) return;
    if (P.x > 3 && P.x < 15.5 && P.z < -3.6 && P.z > -11.5 && g.once('hallwait')) { g.phantom('w', 14.9, -11.3, -.6, { scale: 1.16, lum: .03, near: 6.5, tag: 'corner' }); g.later(.8, () => g.sound.play('creak', { x: 14, z: -11 })); g.ui.hint('Выстрелы слышно далеко. Удар прикладом отталкивает врага и даёт время отойти.'); }
    if (P.z < -12.2 && P.z > -14.4 && P.x > 2 && g.once('corr')) { g.phantom('r', 26.9, -13.3, -1.57, { scale: 1.15, lum: .035, near: 13, tag: 'end' }); g.sound.play('moan', { x: 26, z: -13 }); }
    if (f.radio && !f.pistol && P.z < 8 && P.x > -20 && g.once('win')) { g.later(2, () => g.sound.play('bang', { x: -20, z: 13 }, .7)); }
    if (P.x < -14 && P.z > 8.7 && f.radio && g.once('wagon')) { g.later(1, () => { g.sound.play('thump', { x: P.x - 2, z: 12.6 }); g.later(.7, () => g.sound.play('thump', { x: P.x + 3, z: 12.6 })); g.say('Вы', 'Кто-то провёл рукой по борту снаружи.', 3); }); }
    if (f.gate && !g.def && !f.ready && P.x < -1 && g.once('gatefig')) g.phantom('w', 9, 6.4, -1.9, { scale: 1.2, lum: .05, near: 8, life: 14 });
  }
function log(g) { const R = g.ride; if (!R) return; g.onNote = () => { R.step = 'end'; R.te = 0; g.staticT = 20; g.sound.play('call'); g.say('Голос в помехах', 'Ты прочитал. Хорошо. Значит, в этот раз ты хотя бы предупреждён.', 5, { voice: 104 }); g.say('Вы', 'Кто это? Ответь!', 2.2); g.say('Голос в помехах', 'Состав сорок один, прибытие через одиннадцать минут… назад.', 5, { voice: 104 }); g.updateObjectives(); }; }
export default {
  faulty: [[-14, -13.2], [12, -13.2], [15, 4.5]], n: 1, big: true, title: 'Пробуждение', place: 'Узловая-4, ремонтное депо', loop: 'forest', need: 3, build, items: ITEMS, notes: NOTES, spawns: SPAWNS, wavePts: WAVE_PTS,
  cans: [['can1', 'в конце перрона'], ['can2', 'в багажной'], ['can3', 'на топливном дворе']],
  def: { dur: 88, stall: 42, waves: [[0, 'w'], [3, 'w'], [17, 'r'], [30, 'w'], [34, 'w'], [46, 'r'], [58, 'w'], [62, 'r'], [74, 'w'], [78, 'r'], [84, 'w']], text: 'Давай, родной… Греться будет минуты полторы. И на этот грохот придут все.', hint: 'Держитесь у поезда. Патроны — в ящике служебного вагона.' },
  objectives(g) { const f = g.S.f, o = [];
    if (!f.lamp) return { only: [['Возьмите фонарь со стола', p(-28.25, .9, -3.05)]] }; if (!f.radio) return { only: [['Осмотрите поезд: в кабине шипит радио', p(-2.5, 1.2, 10.8)]] }; if (!f.pistol) return { only: [['Найдите оружие в дежурке депо', p(-16, .9, -9.6)]] }; if (!f.plat) return { only: [['Выйдите на перрон', p(0, 1.2, 1.25)]] };
    if (!f.power) o.push(f.fuse ? ['Вставьте предохранитель в щитовой', p(22, 1.2, -19.3)] : ['Найдите предохранитель: касса вокзала', p(19.1, .9, -11.35)]); else if (!f.call) o.push(['Ответьте по селектору в щитовой', p(24.2, 1.5, -15)]); if (f.call && !f.pump) o.push(['Заберите топливный насос: веерное депо за двором', p(-17, 1.2, -23.5)]); else if (f.pump && !f.pumpin) o.push(['Поставьте насос на дизель', p(-9.6, 1.05, 6.9)]); if (f.power && f.call && !f.gate) o.push(['Откройте ворота: пульт у выезда из депо', p(-1.45, 1.2, 6)]); return o; },
  rideObj(g, R) { return R.step === 'car' ? [['Проверьте служебный вагон', p(-17.7, .9, 10.8)]] : R.step === 'log' ? [['Прочитайте лист на столе', p(-17.7, .9, 10.85)]] : null; },
  locks: { rest: (g, f) => f.lamp ? 0 : 'Темно. Сначала возьмите фонарь', duty: (g, f) => f.radio ? 0 : 'Заперто. Ключи обычно в кабине локомотива', plat: (g, f) => f.pistol ? 0 : 'Заперто. Нужен ключ из дежурки', sec: (g, f) => f.key ? 0 : 'Заперто. Ключ охраны где-то у персонала', yard: (g, f) => f.power ? 0 : 'Электрозамок обесточен', yardIn: g => g.player.z > -8 ? 'Засов с другой стороны' : { label: 'Снять засов' } },
  canStart: g => !g.S.f.plat ? true : !g.S.f.pumpin ? 'Без топливного насоса не завести' : g.S.f.gate ? null : 'Ворота закрыты',
  interact(g, add, ride) { const f = g.S.f; if (ride) return;
    if (!f.radio) add(-2.4, 1.15, 10.85, 'Ответить по радио', () => evRadio(g)); if (!f.power) add(22, 1.2, -19.25, f.fuse ? 'Вставить предохранитель' : 'Щит обесточен: сгорел предохранитель', () => f.fuse && evPower(g), { off: !f.fuse, hold: 1.4 });
    if (f.power && !f.call) add(24.2, 1.5, -14.9, 'Ответить по селектору', () => evCall(g), { r: 2.1 }); if (!g.def) add(-17, 1.2, -23.55, f.call ? 'Пройти к веерному депо' : 'Калитка заперта с той стороны', () => { if (!f.call) return g.sound.play('locked', p(-17, 1, -23.6)); g.travel(11, 0, 19, 0); }, { off: !f.call, hold: f.call ? .6 : 0, r: 2.1 });
    if (f.pump && !f.pumpin) add(-9.6, 1.05, 6.9, 'Поставить топливный насос', () => { f.pumpin = 1; g.sound.play('valve', p(-9.6, 1, 6.9)); g.sound.play('slide'); g.say('Вы', 'Встал как родной. Теперь ворота, топливо и рычаг.', 3); g.checkpoint(); g.updateObjectives(); }, { hold: 2, r: 2.2 });
    if (!f.gate && f.pistol) add(-1.45, 1.15, 5.95, f.power ? 'Поднять ворота' : 'Пульт обесточен', () => f.power && evGate(g), { off: !f.power, r: 2.3, hold: .8 }); },
  onDoor(g, id) { if (id === 'plat') { g.S.f.plat = 1; evPlatform(g); } if (id === 'yard') { g.spawn('yard1'); g.spawn('yard2'); g.spawn('yardr'); g.checkpoint(); } if (id === 'bag') g.spawn('bag1'); if (id === 'sec') g.say('Вы', 'Пост охраны. Повезло.', 2); if (id === 'yardIn') g.ui.hint('Открыт короткий путь между двором и депо.'); },
  onTake(g, id, d) { const f = g.S.f;
    if (id === 'lamp') { f.lamp = 1; g.each(() => { g.player.light = true; g.setView(); }); g.ui.hint('Фонарь включён. Откройте дверь и найдите поезд.'); }
    if (id === 'pistol') { f.pistol = 1; g.gift(i => { i.res.pistol += 8; }); g.later(1.2, () => { g.sound.play('slam', { x: -28, z: 4 }); g.shake = .15; g.spawn('hall1'); }); g.later(2, () => g.say('Вы', 'В цеху кто-то есть.', 2.4)); g.later(.3, () => g.checkpoint()); }
    if (id === 'shotgun') { g.ui.hint('Дробовик: смертелен в упор, бесполезен издалека. Смена оружия — кнопка со стрелками.'); g.checkpoint(); } if (id === 'seckey') { f.key = 1; g.ui.toast('Ключ охраны'); }
    if (id === 'fuse') { f.fuse = 1; g.ui.toast('Предохранитель'); g.later(.9, () => { if (g.once('run1')) { g.flicker(.8); g.spawn('run1'); } }); g.checkpoint(); }
    if (id === 'can1') g.later(1.5, () => { g.sound.play('chime', { x: 14, z: 0 }); g.say('Громкоговоритель', 'Пассажир с канистрой, отойдите от края платформы.', 4.2, { voice: 96 }); });
    if (id === 'can2') g.later(.8, () => { g.sound.play('slam', { x: 12.7, z: -14.5 }); g.shake = .25; g.flicker(1.2); g.later(1.6, () => { for (let i = 0; i < 5; i++) g.later(i * .32, () => g.sound.play('step', { x: 11 - i * 1.6, z: -13.2 }, 1.7)); }); });
    if (id === 'log') log(g); },
  onKill(g, e) { if (e.id === 'hall1') g.later(1.6, () => g.say('Вы', 'Он был в форме путейца… Что с ними со всеми стало?', 3.6)); },
  trig,
  enter(g) { if (g.S.f.power && !g.S.f.call) g.later(2, () => ring(g)); },
  // Степаныч крутит круг: часть волн уходит на грохот
  onStart(g) { if (g.S.G.dec.step !== 1) return; const D = g.def; D.W = D.W.filter((_, i) => ![4, 7, 9].includes(i)); g.later(9, () => { g.sound.play('gate', { x: -17, z: -30 }); g.sound.play('groan', { x: -17, z: -30 }); g.say('Степаныч', 'Слышишь, гремит? Это я круг пустил. Пошли ко мне, родимые! А ты грейся.', 5, { voice: 92, pos: { x: -17, z: -24 } }); }); },
  onDepart(g) { for (let i = 0; i < 6; i++) g.phantom(i % 3 === 1 ? 'r' : 'w', 9 + i * 3.1, 5.6 + (i % 2) * .7, 0, { parent: g.level.station, lum: .16, stare: true, scale: 1 + (i === 4) * .22 }); },
  rideOut(g, R, dt) { const at = R.at, L = g.level;
    at(9, 'a', () => g.say('Вы', 'Они просто стоят… и смотрят.', 3)); at(19, 'b', () => { g.staticT = 9; g.say('Радио', 'Узловая-4, видим ваш состав. Следующая остановка — Пустая платформа. Там кто-то подаёт сигнал.', 6.4, { voice: 128, pos: { x: -2.4, z: 10.9 } }); });
    at(26, 'b2', () => { if (g.S.G.dec.step === 1) g.say('Степаныч', 'Депо вызывает сорок первый. Круг стоит, я жив. Дальше сам, сынок.', 4.4, { voice: 92, pos: { x: -2.4, z: 10.9 } }); else if (g.S.G.dec.step === 0) g.say('Вы', 'Депо не отвечает. Степаныч, наверное, спит. Наверное.', 3.4); });
    at(31, 'c', () => { g.sound.play('bang', { x: -16, z: 10 }); g.shake = .45; g.flicker(1.5); g.vib(120); }); at(33.4, 'd', () => { for (let i = 0; i < 3; i++) g.later(i * .6, () => g.sound.play('stepM', { x: -17 - i * 1.4, z: 10 }, 2)); g.say('Вы', 'В вагоне кто-то ходит. Двери закрыты…', 3); R.step = 'car'; });
    if (R.step === 'car' && g.any(P => P.x < -14.2)) { R.step = 'dark'; g.trainDark = 1.7; g.sound.play('down'); g.later(1.1, () => g.sound.play('paper')); g.later(1.75, () => { g.sound.play('sting'); g.items.log.mesh.visible = true; g.refreshGlint(); L.probe(-17.7, 1, 10.8, g.items.log.probe.value); R.step = 'log'; g.say('Вы', 'Этого листа здесь не было.', 2.6); }); }
    if (R.step === 'end') { R.te += dt; if (R.te > 13 && !R.done) { R.done = 1; g.nextChapter(); } } },
};
