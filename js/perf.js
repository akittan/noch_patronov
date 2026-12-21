// Лёгкая графика для телефонов и слабых компьютеров (стрим + OBS + Deadlock тоже нагружают машину).
// На телефоне включается сразу; на компьютере, если кадров стало мало. ?hq — всегда полная графика, ?lite — всегда лёгкая.
const params = new URLSearchParams(location.search);
const root = document.documentElement;
export const touch = matchMedia('(pointer: coarse)').matches;

export function initPerf() {
  if (touch) root.classList.add('touch');
  if (params.has('hq')) return;
  if (params.has('lite') || touch) root.classList.add('lite');
}

export const isLite = () => root.classList.contains('lite');

// следим за кадрами: две подряд медленные секунды по 2 с — переходим на лёгкую графику
export function watchFps() {
  if (params.has('hq') || isLite()) return;
  let n = 0, t0 = performance.now(), slow = 0;
  const tick = t => {
    n++;
    if (t - t0 >= 2000) {
      const fps = (n * 1000) / (t - t0);
      n = 0; t0 = t;
      slow = fps < 35 && !document.hidden ? slow + 1 : 0;
      if (slow >= 2) { root.classList.add('lite'); return; }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// на телефоне: во весь экран и горизонтально (только по нажатию пользователя)
export function goFullscreen() {
  if (!touch || document.fullscreenElement) return;
  const el = document.documentElement;
  (el.requestFullscreen?.({ navigationUI: 'hide' }) || Promise.reject()).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
}
