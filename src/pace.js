// Дозатор тяжёлой работы: сборка, расчёт света и проверка станции идут кусками не длиннее ms миллисекунд. Между кусками
// управление возвращается браузеру — полоса загрузки движется, касания и кнопка «Домой» срабатывают сразу
let t = 0, box = null; const wait = [];
const post = () => { if (!box) { box = new MessageChannel(); box.port1.onmessage = () => wait.shift()?.(); box.port1.unref?.(); } box.port2.postMessage(0); };
export const pace = {
  ms: 22, worst: 0,
  start() { t = performance.now(); },
  due() { return performance.now() - t > this.ms; },
  // Точка, где длинная работа может прерваться: await pace.gap()
  gap() { return this.due() ? this.rest() : null; },
  // Сообщение самому себе срабатывает сразу после отрисовки экрана: ждать следующего кадра, как requestAnimationFrame, не нужно
  async rest() { const d = performance.now() - t; if (d > this.worst) this.worst = d; await new Promise(r => { wait.push(r); post(); }); t = performance.now(); },
};
