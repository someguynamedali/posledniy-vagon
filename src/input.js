// Ввод: мультитач (стик, обзор, кнопки) и клавиатура с мышью.
export class Input {
  constructor(root, canvas) {
    this.root = root; this.canvas = canvas; this.mx = 0; this.my = 0; this.lx = 0; this.ly = 0; this.keys = new Set(); this.pressed = new Set(); this.fire = false; this.useHeld = false; this.aimHeld = false; this.touch = false; this.active = false; this.locked = false; this.noLock = 0;
    this.touches = new Map(); this.stick = root.querySelector('#stick'); this.knob = root.querySelector('#knob'); this.onTouchMode = () => { }; this.onUnlock = () => { };
    const opt = { passive: false }, L = root.querySelector('#touch');
    L.addEventListener('touchstart', e => this.ts(e), opt); L.addEventListener('touchmove', e => this.tm(e), opt); L.addEventListener('touchend', e => this.te(e), opt); L.addEventListener('touchcancel', e => this.te(e), opt);
    window.addEventListener('touchstart', () => this.setTouch(true), { passive: true, capture: true });
    for (const t of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(t, e => e.preventDefault());
    document.addEventListener('touchmove', e => { if (this.active && e.cancelable && !e.target.closest?.('.scroll')) e.preventDefault(); }, opt);
    window.addEventListener('keydown', e => { if (!this.active) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (!e.repeat) { this.keys.add(e.code); this.pressed.add(e.code); } if (/^(Key|Digit|Arrow|Space|Shift|Control|Alt|Tab|Enter|Escape|Numpad)/.test(e.code)) this.setTouch(false); }); // громкость и кнопки гарнитуры — не клавиатура
    window.addEventListener('keyup', e => this.keys.delete(e.code)); window.addEventListener('blur', () => this.reset());
    document.addEventListener('mousemove', e => { if (!this.active || this.touch) return; if (this.locked || this.noLock >= 1) { if (Math.abs(e.movementX) < 300 && Math.abs(e.movementY) < 300) { this.lx += e.movementX; this.ly += e.movementY; } } });
    canvas.addEventListener('mousedown', e => { if (!this.active || this.touch) return; if (!this.locked && this.noLock < 1) { this.lock(); return; } if (e.button === 0 && !this.still) { this.fire = true; this.pressed.add('fire'); } if (e.button === 2) this.aimHeld = true; });
    window.addEventListener('mouseup', e => { if (e.button === 0 && !this.touch) this.fire = false; if (e.button === 2) this.aimHeld = false; });
    window.addEventListener('wheel', e => { if (this.active && Math.abs(e.deltaY) > 5) this.pressed.add('wheel'); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (this.locked) this.noLock = 0; if (was && !this.locked && this.active) this.onUnlock(); });
    document.addEventListener('pointerlockerror', () => { this.noLock++; });
  }
  setTouch(v) { if (this.touch === v) return; this.touch = v; this.onTouchMode(v); }
  lock() { if (this.touch) return; try { const f = this.canvas.requestPointerLock; if (!f) { this.noLock = 9; return; } const p = f.call(this.canvas); p?.catch?.(() => { this.noLock++; }); } catch { this.noLock = 9; } }
  unlock() { try { document.exitPointerLock?.(); } catch { } }
  // Меню закрылось: четверть секунды огня нет, чтобы нажатие на «Закрыть» не стало выстрелом
  calm() { this.quiet = performance.now() + 250; } get still() { return performance.now() < (this.quiet || 0); }
  reset() { if ([...this.touches.values()].some(o => o.act === 'mic')) this.onMic?.(false); this.keys.clear(); this.pressed.clear(); this.fire = this.useHeld = this.aimHeld = false; this.mx = this.my = this.lx = this.ly = 0; this.touches.clear(); this.stick.classList.remove('on', 'run'); this.root.querySelectorAll('.btn.down').forEach(b => b.classList.remove('down')); }
  ts(e) {
    if (!this.active) return; e.preventDefault(); const W = innerWidth;
    for (const t of e.changedTouches) {
      const b = t.target.closest?.('[data-act]'), o = { x: t.clientX, y: t.clientY, sx: t.clientX, sy: t.clientY, kind: 'look', b: null };
      if (b) { const a = b.dataset.act; if (a === 'fire' && this.still) continue; o.b = b; o.act = a; b.classList.add('down'); if (a === 'mic') this.onMic?.(true); else this.pressed.add(a); if (a === 'fire') { this.fire = true; o.kind = 'look'; } else if (a === 'use') { this.useHeld = true; o.kind = 'btn'; } else o.kind = 'btn'; }
      else if (t.clientX < W * .45 && ![...this.touches.values()].some(q => q.kind === 'move')) { o.kind = 'move'; this.stick.style.left = o.sx + 'px'; this.stick.style.top = o.sy + 'px'; this.stick.classList.add('on'); this.knob.style.transform = ''; }
      this.touches.set(t.identifier, o);
    }
  }
  tm(e) {
    if (!this.active) return; if (e.cancelable) e.preventDefault();
    for (const t of e.changedTouches) { const o = this.touches.get(t.identifier); if (!o) continue;
      if (o.kind === 'move') { const R = 56; let dx = t.clientX - o.sx, dy = t.clientY - o.sy; const l = Math.hypot(dx, dy); if (l > R * 1.5) { o.sx += dx * (1 - R * 1.5 / l); o.sy += dy * (1 - R * 1.5 / l); this.stick.style.left = o.sx + 'px'; this.stick.style.top = o.sy + 'px'; } const m = Math.min(1.5, l / R), k = l > 6 ? m / l : 0; this.mx = dx * k; this.my = dy * k; const c = Math.min(1, l / R) / (l || 1) * R; this.knob.style.transform = `translate(${dx * c}px,${dy * c}px)`; this.stick.classList.toggle('run', l > R * 1.18); }
      else if (o.kind === 'look') { this.lx += (t.clientX - o.x) * 2.1; this.ly += (t.clientY - o.y) * 2.1; }
      o.x = t.clientX; o.y = t.clientY; }
  }
  te(e) {
    if (e.cancelable) e.preventDefault(); for (const t of e.changedTouches) { const o = this.touches.get(t.identifier); if (!o) continue; this.touches.delete(t.identifier); if (o.kind === 'move') { this.mx = this.my = 0; this.stick.classList.remove('on', 'run'); } if (o.b) { o.b.classList.remove('down'); if (o.act === 'fire') this.fire = false; if (o.act === 'use') this.useHeld = false; if (o.act === 'mic') this.onMic?.(false); } }
  }
  // Сводное состояние за кадр
  move() { let x = this.mx, y = this.my; const k = this.keys; if (k.has('KeyA')) x -= 1; if (k.has('KeyD')) x += 1; if (k.has('KeyW')) y -= 1; if (k.has('KeyS')) y += 1; const l = Math.hypot(x, y), run = k.has('ShiftLeft') || k.has('ShiftRight') || l > 1.18 && this.touch, sneak = k.has('KeyC'); if (l > 1) { x /= l; y /= l; } return { x, y, run, sneak, mag: Math.min(1, l) }; }
  take(...n) { let r = false; for (const a of n) if (this.pressed.delete(a)) r = true; return r; }
}
