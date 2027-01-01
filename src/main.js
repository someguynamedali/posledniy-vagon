import * as THREE from 'three';
import { buildTextureArray, G, uH, uGl, setGain, dressAll, makeAnchors, fogRGB } from './gfx.js';
import { Q, PROFILES, ORDER, useProfile } from './quality.js';
import { pace } from './pace.js';
import { Gpu } from './gpu.js';
import { Tempo, Meter } from './meter.js';
import { buildLevel, raycast, behind } from './level.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { Game, store, fresh, levelOf } from './game.js';
import { CH } from './ch/index.js';
import { makeStation, station } from './run/station.js';
import { sleeves } from './looks.js';
import * as PLAN from './run/plan.js';
import { road } from './run/road.js';
import { Editor, loadMe, me } from './net/editor.js';
import { Shop } from './shop.js';
import { loadWallet, wallet } from './wallet.js';
import { Avatar } from './net/avatar.js';
import { Lobby } from './net/lobby.js';
import { Layout } from './layout.js';

const $ = s => document.querySelector(s), fail = (t, d) => window.__fail(t, d);
// q — выбор игрока, он никогда не меняется сам; autoq — что выбрал замер для «Авто»; topq — выше чего «Авто» больше не поднимается
const settings = { vol: .8, vvol: 1, vmode: 'hold', subs: true, lay: {}, sens: 1, gain: 1, bs: 1, q: 'auto', autoq: '', topq: '', res: true, cap: 'auto', assist: true, vib: true, bob: true, shake: true, marker: true, fps: false };
try { Object.assign(settings, JSON.parse(store.get('last-wagon-settings') || '{}')); } catch { }
if (settings.q !== 'auto' && !PROFILES[settings.q]) settings.q = 'auto'; if (!PROFILES[settings.autoq]) settings.autoq = '';

async function boot() {
  const canvas = $('#gl'); let ctx = null;
  try { ctx = canvas.getContext('webgl2', { antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }); } catch { }
  if (!ctx) { fail('Графика недоступна', 'Браузер не дал доступ к WebGL 2. Обновите Google Chrome и «Android System WebView», закройте лишние вкладки или откройте игру в другом браузере.'); return; }
  // Полоса загрузки: длинная работа сама отдаёт управление браузеру (см. pace.js), здесь — только если уже пора
  const track = (b, s) => async (p, t) => { $(b).style.transform = `scaleX(${p})`; if (t) $(s).textContent = t; if (pace.due()) await pace.rest(); }, bar = track('#bar', '#loadT'), cbar = track('#cardBar', '#cardS');
  await bar(.04, 'Готовим текстуры'); await pace.rest();
  THREE.ColorManagement.enabled = false; const renderer = new THREE.WebGLRenderer({ canvas, context: ctx, antialias: false }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const t0 = performance.now(); G.uTex.value = buildTextureArray(); const cpu = performance.now() - t0; await bar(.1);
  // ---------- Профиль графики ----------
  // Пока замера нет, «Авто» начинает с осторожного предположения: время на готовые текстуры показывает скорость процессора, объём памяти — только подсказка
  const touch = matchMedia('(pointer:coarse)').matches, guess = (navigator.deviceMemory || 8) <= 2 || cpu > 1100 ? 'vlow' : touch || cpu > 420 ? 'low' : 'med', profile = () => settings.q === 'auto' ? settings.autoq || guess : settings.q;
  useProfile(profile());
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 2, .035, 95), gpu = new Gpu(renderer), anchors = makeAnchors(), clear = new THREE.Color(); scene.add(camera); scene.matrixAutoUpdate = false;
  const compile = () => { try { renderer.compile(anchors, camera, scene); } catch (e) { console.warn(e); } }; compile();
  // Дождаться сборки шейдеров, не останавливая страницу: драйвер собирает их в своём потоке, если умеет
  const ready = async root => { try { await Promise.race([renderer.compileAsync(root, camera, scene), new Promise(f => setTimeout(f, 6000))]); } catch (e) { console.warn(e); } };
  // Перед каждым кадром уровень сам решает, какие клетки видны и насколько подробно; цвет очистки — цвет тумана
  let level = null, look = null; scene.onBeforeRender = (r, s, cam) => { level?.view(cam); look?.(cam); r.setClearColor(fogRGB(clear)); };
  const build = async (ch, progress) => { if (level) { const old = level; level = null; old.dispose(); } level = await buildLevel(ch, progress); scene.add(level.sky, level.station, level.train, level.loop, level.trees); return level; };
  const saved = (() => { try { return levelOf(JSON.parse(store.get('last-wagon-save-1'))); } catch { return 1; } })(), first = CH[saved] ? saved : 1; await build(CH[first], (p, t) => bar(.1 + p * .7, t));
  const ui = new UI(), sound = new Sound(), input = new Input(document.body, canvas), game = new Game(level, CH[first], scene, camera, input, sound, ui, settings), meter = new Meter($('#fps')); look = cam => game.stage.look(cam, game);

  // ---------- Разрешение и качество ----------
  // Внутренний кадр 3D меньше экрана, интерфейс — обычная вёрстка и всегда чёткий
  const tempo = new Tempo(ctx, () => resize(), avg => { // профиль тяжёл даже на нижней границе разрешения: «Авто» спустится на ступень при следующей загрузке, ручной выбор не трогаем
    if (settings.q !== 'auto') return; const i = ORDER.indexOf(profile()); if (i < 1) return; settings.autoq = settings.topq = ORDER[i - 1]; keep(); note(); console.info('Авто: следующий профиль', settings.autoq, avg.toFixed(1)); });
  const resize = () => { const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), pr = Math.min(window.devicePixelRatio || 1, Q.h * tempo.s / Math.min(w, h)); renderer.setPixelRatio(Math.max(.3, pr)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); uH.value = renderer.domElement.height * .75; ui.size(w, h); };
  const keep = () => store.later('last-wagon-settings', JSON.stringify(settings));
  const note = () => { $('#qNote').textContent = (settings.q === 'auto' ? `Авто выбрало «${PROFILES[profile()].name}» по замеру скорости на этом устройстве. ` : '') + (level && level.q !== profile() ? 'Разрешение, шейдеры и дальность уже другие, модели станции сменятся при следующей загрузке.' : ''); };
  const apply = () => { const old = Q.id; useProfile(profile()); if (Q.id !== old) { dressAll(); compile(); tempo.reset(); } tempo.auto = settings.res; tempo.cap = settings.cap; tempo.floor = Q.hMin / Q.h; if (!settings.res) tempo.s = 1; uGl.value = Q.glow; game.quality(Q); setGain(settings.gain); sound.setVol(settings.vol); sound.max = Q.voices; document.documentElement.style.setProperty('--bs', settings.bs); document.body.classList.toggle('lite', !Q.grade); document.body.classList.toggle('nosub', !settings.subs); lobby.voice.volume(); lobby.voice.gate(); lobby.net?.tune?.(); layout.apply(); $('#fps').hidden = !settings.fps; resize(); note(); keep(); };
  addEventListener('resize', () => { resize(); if (settings.lay && Object.keys(settings.lay).length) layout.apply(); });
  // iPhone: после поворота размер окна становится верным не сразу, а после экранной клавиатуры страница остаётся сдвинутой
  addEventListener('orientationchange', () => { for (const t of [120, 500]) setTimeout(resize, t); }); addEventListener('focusout', () => setTimeout(() => { if (!/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) scrollTo(0, 0); }, 60));
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || /Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1; $('#iosTip').hidden = !(apple && window.LastWagonCloud && !navigator.standalone); if (!navigator.vibrate) document.querySelector('[data-set=vib]')?.closest('label')?.setAttribute('hidden', '');
  // ---------- Состояния ----------
  let back = 'menu', last = 0;
  const lockLand = () => { if (!input.touch) return; const el = document.documentElement; try { const p = document.fullscreenElement ? null : el.requestFullscreen?.({ navigationUI: 'hide' }); Promise.resolve(p).then(() => screen.orientation?.lock?.('landscape')).catch(() => { }); } catch { } };
  const play = () => { sound.start(); sound.resume(); game.mode = 'play'; game.held = false; input.reset(); input.calm(); input.active = true; ui.show(null); if (input.touch) lockLand(); else if (!ui.panel) input.lock(); /* поверх открытого окна мышь нужна свободной */ last = 0; tempo.settle(); };
  const pause = () => { if (game.mode !== 'play' || ui.panel || game.held) return; $('#restart').hidden = !!game.net; if (game.net) { game.held = true; input.active = false; input.reset(); input.unlock(); ui.clocks(game.S); $('#playT').textContent += '. Мир не останавливается, пока открыта пауза'; ui.show('pause'); return; } game.mode = 'pause'; input.active = false; input.reset(); input.unlock(); ui.clocks(game.S); ui.show('pause'); sound.suspend(); game.flush(); };
  // Рюкзак: в одиночной игре мир ждёт, в совместной идёт дальше. Стрельба и обзор в любом случае отключены
  const bagOpen = () => { if (game.mode !== 'play' || ui.panel || ui.noteDone || game.reading || game.held || game.player.hp <= 0 || game.wake > 0) return; if (game.net) game.held = true; else game.mode = 'pause'; game.w.rel = game.w.heal = 0; input.active = false; input.reset(); input.unlock(); game.bag.start(); }; game.bag.show = bagOpen; game.bag.play = () => play();
  const menu = () => { game.mode = 'menu'; input.active = false; input.unlock(); { const have = game.hasSave(), n = have ? game.saveCh() : 0, c = CH[n]; $('#cont').disabled = !have; $('#new').className = have ? '' : 'main'; $('#cont').className = have ? 'main' : ''; $('#menuL').textContent = have && c ? `Сохранение: ${c.label || 'глава ' + (c.part || n)}, «${c.title}»` : 'Семь станций до «Маяка»'; } $('#storeWarn').hidden = store.ok; note(); ui.show('menu'); };
  // Всё, что понадобится на станции, — в видеопамять до того, как уйдёт титр
  const warm = async progress => { await game.prepare(ch => progress(.9 + .04 * ch, 'Готовим врагов и вещи')); await gpu.warm([...level.meshes(), ...game.meshes()], k => progress(.94 + .05 * k, 'Передаём модели видеочипу')); await ready(scene); };
  // Глава: титр, сборка станции, вход
  const goChapter = async (n, hop) => {
    if (shop.on) { shop.done = () => game.arms.dress(sleeves(me.look)); shop.close(); lobby.dressed(); } game.mode = 'loading'; input.active = false; game.flush(); const run = n === 90 ? game.runAt() : null; if (n === 90 && !run) throw Error('Сохранение рейса не найдено'); input.reset(); ui.clear(); const t0 = performance.now(); pace.start();
    const title = ch => { const part = ch.part; $('#cardN').textContent = hop && !part ? ch.title : ch.label || 'Глава ' + (part || n); $('#cardT').textContent = hop && !part ? ch.place : ch.title; }; title(run ? station(run, run.node.salt < 0 ? 0 : run.node.salt, 1) : CH[n]); ui.show('card'); await cbar(.02, run ? 'Прокладываем станцию' : 'Строим станцию'); await pace.rest();
    const ch = run ? await makeStation(run) : CH[n]; if (run) { game.pinRun(run); title(ch); } game.net?.station?.(run);
    if (game.ch.n !== n || game.ch.key !== ch.key || level?.q !== profile() || !level) { if (Q.id !== profile()) apply(); await build(ch, (p, t) => cbar(.05 + .85 * p, t)); game.setLevel(level, ch); await warm(cbar); note(); tempo.place(); } await cbar(1, 'Готово'); if (!window.__fast) await new Promise(r => setTimeout(r, Math.max(0, (hop ? 900 : 1700) - (performance.now() - t0))));
  };
  const start = async (n, fn, hop) => { sound.start(); if (input.touch) lockLand(); await goChapter(n, hop); const ok = fn(); if (ok === false) return false; await opening(); if (document.hidden) { game.mode = 'play'; pause(); } else play(); return true; };
  game.onChapter = (n, hop) => start(n, () => { const ok = game.load(); if (ok && hop) ui.place(game.ch.place); return ok; }, hop).then(ok => { if (!ok) throw Error('Сохранение не читается'); }).catch(e => { if (lobby.busy) { console.warn(e); lobby.quit(); return lobby.message('Станция не загрузилась', 'Комната закрыта, прогресс сохранён. Создайте комнату снова и выберите «Продолжить».'); } if (n !== 90) return fail('Не удалось загрузить главу', String(e?.message || e)); console.warn(e); ui.toast('Рейс не загрузился'); idleMenu(); menu(); });
  game.onEnd = (title, text) => { game.mode = 'end'; input.active = false; input.reset(); input.unlock(); store.del(game.camp); if (lobby.busy) return lobby.net.finish(title, text); ui.end(game.S.st, title, text, game); };
  ui.onPanel = v => { if (v) input.unlock(); else if (!input.touch && game.mode === 'play') input.lock(); };
  // Станция не собралась (мало памяти, сбой видео): возвращаемся в меню, сохранение не трогаем
  const tryGo = p => p.catch(e => { console.warn(e); ui.toast('Глава не загрузилась. Сохранение цело, попробуйте ещё раз'); idleMenu(); menu(); return true; });
  // co — выбор для общей кампании: свои сохранения глав, начинает её комната
  let chCo = null; const chapters = co => { chCo = co || null; const pre = co ? 'last-wagon-coop-ch-' : 'last-wagon-ch-', L = $('#chList'); L.textContent = ''; $('#chT').textContent = 'Глава начнётся с поездки к станции. Если вы ещё не дошли до неё' + (co ? ' вместе, все получат обычное для этого места снаряжение. Место, где остановилась общая кампания, заменится; одиночная не изменится.' : ', поезд получит обычное для этого места снаряжение. Текущее сохранение заменится.'); for (const n in CH) { if (CH[n].part || CH[n].hiddenStop && !store.get(pre + n)) continue; const b = document.createElement('button'), q = document.createElement('small'), have = n == 1 || store.get(pre + n); b.textContent = CH[n].label ? `${CH[n].label}: ${CH[n].title}` : `${n}. ${CH[n].title}`; q.textContent = n == 1 ? 'С самого начала' : have ? 'С вашим снаряжением и решениями' : 'Со стартовым снаряжением'; if (CH[n].big) q.textContent += ' · расширена'; b.append(q); b.addEventListener('click', () => co ? co(+n) : tryGo(start(+n, () => { if (n == 1) game.newGame(); else { game.begin(game.chapterState(+n)); game.applyState(); } }))); L.append(b); } ui.show('chapters'); };
  input.onUnlock = pause; input.onTouchMode = v => { document.body.classList.toggle('touch', v); };
  if (touch) input.setTouch(true);
  const click = (id, fn) => $(id).addEventListener('click', e => { e.preventDefault(); fn(); });
  click('#new', () => { const go = () => tryGo(start(1, () => game.newGame())); game.hasSave() ? ui.sure('Начать новую игру?', 'Сохранение кампании сотрётся. «Вечный рейс» останется.', 'Стереть и начать', go) : go(); });
  click('#chap', () => chapters()); click('#chBack', () => { const co = chCo; chCo = null; ui.show(co && lobby.busy ? 'room' : 'menu'); });
  click('#cont', async () => { const n = game.saveCh(); if (CH[n] && await tryGo(start(n, () => game.load()))) return; { ui.toast('Сохранение повреждено'); store.del('last-wagon-save-1'); menu(); } });
  // ---------- «Вечный рейс» ----------
  const runScreen = () => { const s = game.runSave(), B = game.best(), R = s?.run; $('#runGo').hidden = !R; $('#runNew').className = R ? '' : 'main'; $('#runNew').textContent = R ? 'Новый рейс' : 'Начать рейс'; if (R) $('#runGo').textContent = `Продолжить: ${R.node.name}, ${R.km} км`; ui.stats('#runBest', B.n ? [['Лучшее расстояние', B.km + ' км'], ['Остановок', B.stops], ['Спасено людей', B.saved], ['Рейсов начато', B.n]] : []); ui.show('run'); };
  const runLoad = async () => { try { if (await start(90, () => game.load())) return true; } catch (e) { console.warn(e); } ui.toast('Рейс не загрузился'); idleMenu(); menu(); return false; };
  const newRun = () => { const go = () => { game.newRun(); runLoad(); }, R = game.runSave()?.run; R ? ui.sure('Начать новый рейс?', `Прежний закончится: ${R.node.name}, ${R.km} км. Вернуть его будет нельзя.`, 'Начать новый', go) : go(); };
  click('#endless', runScreen); click('#runBack', () => ui.show('menu')); click('#runGo', runLoad); click('#runNew', newRun); click('#againR', newRun);
  const again = () => { if (!game.retry()) play(); };
  click('#resume', play); for (const b of ['#retry', '#restart', '#retryR']) click(b, again);
  for (const b of ['#toMenu1', '#toMenu2', '#toMenu3', '#toMenu4']) click(b, () => { sound.start(); sound.resume(); if (lobby.fin) return lobby.rest(); if (lobby.busy) return lobby.quit(); idleMenu(); menu(); });
  click('#set1', () => { back = 'menu'; note(); ui.show('settings'); }); click('#set2', () => { back = 'pause'; note(); ui.show('settings'); }); click('#setBack', () => ui.show(back)); click('#ctl1', () => { back = 'menu'; ui.show('controls'); }); click('#ctl2', () => { back = 'pause'; ui.show('controls'); }); click('#ctlBack', () => ui.show(back));
  click('#noteOk', () => ui.noteDone?.()); $('#note').addEventListener('click', e => { if (e.target.id === 'note') ui.noteDone?.(); });
  click('#iosTip', () => ui.show('ios')); click('#iosBack', () => ui.show('menu'));
  $('#bPause').addEventListener('click', pause);
  addEventListener('keydown', e => { if (ui.unsure) { if (e.code === 'Escape') { e.preventDefault(); ui.unsure(); } e.stopPropagation(); return; } if (layout.on) { if (e.code === 'Escape') layout.shut(); return; } if (game.bag.open) { if (['Escape', 'KeyI', 'Tab'].includes(e.code)) { e.preventDefault(); if (!e.repeat) game.bag.shut(); } return; } if ((e.code === 'KeyI' || e.code === 'Tab') && game.mode === 'play' && !game.held && !e.repeat) { e.preventDefault(); bagOpen(); return; } if (ui.panel) { const k = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (k && ui.keys?.[k[1] - 1]) { e.preventDefault(); ui.keys[k[1] - 1](); input.reset(); } else if (['Escape', 'KeyE'].includes(e.code) && ui.close && !e.repeat) { e.preventDefault(); ui.close(); input.reset(); } return; } if (ui.noteDone && ['Escape', 'KeyE', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); if (!e.repeat) { ui.noteDone(); input.reset(); } return; } if (e.code === 'Escape' || e.code === 'KeyP') { if (game.mode === 'play' && !game.held) pause(); else if ((game.mode === 'pause' || game.held) && $('#pause').classList.contains('on') && e.code === 'KeyP') play(); } }, true);
  // Свёрнутая игра стоит и молчит, сохранение дописывается сразу: систему ничто не остановит, если ей понадобится память
  document.addEventListener('visibilitychange', () => { last = 0; lobby.hide(document.hidden); if (document.hidden) { pause(); sound.suspend(); game.flush(); } else { tempo.settle(); if (game.mode !== 'pause') sound.resume(); } }); addEventListener('pagehide', () => { lobby.hide(true); pause(); game.flush(); });
  document.querySelectorAll('[data-set]').forEach(el => { const k = el.dataset.set; const isC = el.type === 'checkbox'; isC ? el.checked = settings[k] : el.value = settings[k]; el.addEventListener('input', () => { settings[k] = isC ? el.checked : el.tagName === 'SELECT' ? el.value : +el.value; if (k === 'q' && el.value === 'auto') { settings.autoq = settings.topq = ''; autoPick(); } if (k === 'q' || k === 'cap' || k === 'res') tempo.reset(); if (k === 'fps') meter.clear(); apply(); }); });
  // Системная кнопка «Назад» в приложении Android: true — обработано, false — выйти
  window.__back = () => { if (ui.unsure) { ui.unsure(); return true; } if (layout.on) { layout.shut(); return true; } if (game.bag.open) { game.bag.shut(); return true; } if (shop.on) { shop.close(); return true; } if (editor.on) { editor.close(); return true; } if (ui.noteDone) { ui.noteDone(); return true; } if (ui.panel) { ui.close?.(); return true; } if (game.mode === 'play' && !game.held) { pause(); return true; } const id = document.querySelector('.screen.on')?.id; if (lobby.back(id)) return true; if (id === 'settings' || id === 'controls') ui.show(back); else if (id === 'chapters') $('#chBack').click(); else if (id === 'run' || id === 'ios') ui.show('menu'); else if (id === 'pause') play(); else if (id === 'menu' || id === 'load') return false; return true; };
  // ---------- Потеря видеопамяти ----------
  // Телефон может отобрать её у свёрнутой или прожорливой игры. Станция собирается заново, игрок возвращается на контрольную точку
  let lost = 0, lostT = 0; const giveUp = () => fail('Телефон освободил видеопамять', 'Прогресс сохранён на последней контрольной точке. Перезапустите страницу и выберите «Продолжить». Если повторяется — поставьте «Очень низкое» качество графики.');
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = 1; tempo.sync = null; game.flush(); pause(); clearTimeout(lostT); lostT = setTimeout(giveUp, 7000); });
  canvas.addEventListener('webglcontextrestored', async () => { clearTimeout(lostT); lost = 0; if (game.mode === 'loading') return giveUp(); const was = game.mode; level.q = ''; compile(); try { if (was === 'menu' || was === 'end') { await build(game.ch, bar); game.setLevel(level, game.ch); idleMenu(); await warm(bar); if (was === 'menu') menu(); } else if (game.net?.client) { game.net.hi(); } else { await game.onChapter(levelOf(game.S)); ui.toast('Видеопамять восстановлена. Продолжаем с контрольной точки'); } } catch (e) { console.warn(e); giveUp(); } });
  // Меню: живая сцена
  const idleMenu = () => { game.flush(); const S = fresh(); S.ch = game.ch.part || game.ch.n; S.loc = game.ch.part ? game.ch.n : 0; S.x = -16; S.z = 3; S.menu = 1; game.S = S; game.applyState(); game.powT = Math.max(.6, game.powT); };
  idleMenu();
  const menuCam = t => { camera.position.set(-9.2 + Math.sin(t * .13) * .5, 1.55, 4.1 + Math.cos(t * .1) * .25); camera.rotation.set(.03, -2.12 + Math.sin(t * .11) * .05, 0); camera.fov = 62; camera.updateProjectionMatrix(); G.uFi.value = 0; game.view.visible = false; };
  loadWallet(); loadMe(); const editor = new Editor(game), shop = new Shop(game, editor), openShop = to => { game.mode = 'menu'; ui.show('shop'); shop.open(() => { game.arms.dress(sleeves(me.look)); to(); }); };
  click('#shopB', () => openShop(menu)); click('#lookShop', () => { const to = editor.done; editor.done = () => { }; editor.close(); openShop(() => openLook(to)); });
  const openLook = to => { game.mode = 'menu'; ui.show('look'); editor.open(() => { game.arms.dress(sleeves(me.look)); to(); }); }; game.arms.dress(sleeves(me.look)); click('#lookB', () => openLook(menu));
  const layout = new Layout(settings, () => keep()); click('#layB', () => layout.open(() => ui.show('settings'))); if (!touch) $('#layL').hidden = true;
  const lobby = new Lobby({ game, ui, input, play, pause, menu, openLook, openShop, solo: runScreen, idleMenu: () => idleMenu(), runStart: start, chapters, level: () => level });
  const draw = () => editor.live ? editor.mirror.frame(renderer, innerWidth, innerHeight) : renderer.render(scene, camera);
  // Первый кадр станции — самый долгий: он рисуется, пока экран ещё закрыт титром
  const opening = async () => { if (lost) return; game.updateCam(0); draw(); await gpu.settled(1500); };
  // Замер: пять полных кадров меню на «Низком». Бой примерно вдвое тяжелее меню, поэтому у порогов есть запас
  const autoPick = () => { if (settings.q !== 'auto' || settings.autoq) return; const id = Q.id, s = tempo.s; tempo.s = 1; useProfile('low'); if (id !== 'low') dressAll(); uGl.value = Q.glow; resize(); if (game.mode !== 'play' && game.mode !== 'pause') menuCam(0); const ms = gpu.measure(draw), pick = ms > 15 || cpu > 1400 ? 'vlow' : ms > 3.6 || cpu > 600 ? 'low' : ms > .9 ? 'med' : 'high'; tempo.s = s; settings.autoq = settings.topq && ORDER.indexOf(settings.topq) < ORDER.indexOf(pick) ? settings.topq : pick; useProfile(id); if (id !== 'low') dressAll(); resize(); console.info(`Авто: кадр ${ms.toFixed(1)} мс, процессор ${cpu.toFixed(0)} мс → ${settings.autoq}`); };
  apply(); menuCam(0); await warm((p, t) => bar(.8 + (p - .9) * 1.9, t)); draw(); autoPick(); apply(); draw(); const glErr = ctx.getError(); if (glErr && glErr !== ctx.CONTEXT_LOST_WEBGL) console.warn('GL error', glErr);
  const bad = renderer.info.programs?.find(p => p.diagnostics && !p.diagnostics.runnable); if (bad) { fail('Видеодрайвер не принял шейдер', String(bad.diagnostics.fragmentShader?.log || bad.diagnostics.programLog || '').slice(0, 300)); return; }

  // ---------- Главный цикл ----------
  const info = () => ({ pace: Math.round(1000 / (tempo.P * tempo.k)), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, w: canvas.width, h: canvas.height, s: tempo.s, name: Q.name, heap: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0, geo: renderer.info.memory.geometries, tex: renderer.info.memory.textures, cells: level ? `${level.stat.seen}/${level.stat.cells}` : '' });
  let errs = 0; const loop = ts => {
    requestAnimationFrame(loop); const m = game.mode; if (window.__stop || document.hidden || lost || !level || m === 'end' || m === 'loading') { last = 0; return; }
    if (!tempo.tick(ts, m === 'play' ? 0 : m === 'menu' ? 33 : 160)) return;
    // Разрыв больше четверти секунды — остановка, а не кадр: мир её не догоняет. Всё, что короче, проживается целиком (см. Game.update)
    const raw = last ? ts - last : 0, dt = raw > 250 || raw <= 0 ? 1 / 60 : Math.max(.001, raw / 1000), t0 = performance.now(); last = ts;
    try {
      if (m === 'play') game.update(dt, Math.min(.5, raw / 1000)); else if (editor.live) editor.update(dt); else if (m === 'menu') { game.time += dt; G.uTime.value = game.time; game.updateWorld(dt); menuCam(game.time); }
      const t1 = performance.now(); draw(); tempo.drawn(); if (m === 'play' && raw > 0) { tempo.frame(raw); meter.push(raw, t1 - t0, performance.now() - t1); if (settings.fps) meter.show(ts, info); } errs = 0;
    } catch (e) { console.error(e); if (++errs > 5) { window.__stop = 1; fail('Ошибка во время игры', String(e?.message || e)); } }
  };
  await bar(1); menu(); window.__ready = true; { // Приглашение: «/r/код» и «#код» — онлайн-комната, «#j» — комната на телефоне, с которого открыта страница, invite() — ссылка открыла приложение Android
    const link = () => { const h = /^#(\d{6})$/.exec(location.hash), p = /^\/r\/(\d{6}(?:[0-9a-f]{4})?)$/.exec(location.pathname); if (h) history.replaceState(null, '', location.pathname); const c = h?.[1] || p?.[1]; if (c) lobby.invite(c); else if (location.hash === '#j') lobby.invite(''); }; link(); addEventListener('hashchange', link); const c = window.LastWagonNet?.invite?.(); if (c) lobby.invite(c); } if (location.hash === '#test') Object.assign(window, { __g: game, __r: renderer, __play: play, __cam: camera, __go: goChapter, __start: start, __ui: ui, __THREE: THREE, __P: PLAN, __ray: raycast, __behind: behind, __station: station, __make: makeStation, __road: road, __Q: Q, __tempo: tempo, __meter: meter, __set: settings, __apply: apply, __draw: draw, __gpu: gpu, __G: G, __editor: editor, __layout: layout, __lobby: lobby, __me: me, __shop: shop, __sleeves: sleeves, __wallet: wallet, __Avatar: Avatar, __menu: () => { idleMenu(); menu(); }, __level: () => level, __cpu: cpu, __dry: ch => buildLevel(ch, null), __mount: async ch => { await build(ch, cbar); game.setLevel(level, ch); await warm(cbar); } }); requestAnimationFrame(loop);
}
boot().catch(e => { console.error(e); fail('Не удалось запустить игру', String(e?.message || e)); });
