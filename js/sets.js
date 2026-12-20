// Декорации кат-сцен. Каждая функция возвращает DOM-узел со слоями параллакса (data-depth).
import { svg } from './cinema.js';

const W = 4200, H = 1080;

// детерминированный рандом, чтобы город у всех стримеров выглядел одинаково
function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

function layer(depth, children, cls = '') {
  const s = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'cn-layer ' + cls }, children);
  s.dataset.depth = depth;
  return s;
}

function skyline(r, { y0, hMin, hMax, color, windows, lit, wMin = 90, wMax = 220 }) {
  const g = svg('g');
  let x = -200;
  while (x < W + 200) {
    const w = wMin + r() * (wMax - wMin);
    const h = hMin + r() * (hMax - hMin);
    const top = y0 - h;
    g.appendChild(svg('rect', { x, y: top, width: w, height: h + 400, fill: color }));
    // шпили и водонапорные баки — силуэт Нью-Йорка
    const roll = r();
    if (roll < 0.18) g.appendChild(svg('polygon', { points: `${x + w * 0.35},${top} ${x + w * 0.5},${top - 60 - r() * 90} ${x + w * 0.65},${top}`, fill: color }));
    else if (roll < 0.34) {
      const tx = x + w * (0.2 + r() * 0.5);
      g.appendChild(svg('rect', { x: tx, y: top - 34, width: 30, height: 26, rx: 4, fill: color }));
      g.appendChild(svg('rect', { x: tx + 4, y: top - 10, width: 3, height: 10, fill: color }));
      g.appendChild(svg('rect', { x: tx + 23, y: top - 10, width: 3, height: 10, fill: color }));
    } else if (roll < 0.42) g.appendChild(svg('rect', { x: x + w * 0.3, y: top - 40, width: w * 0.4, height: 40, fill: color }));
    if (windows) {
      for (let wy = top + 24; wy < y0 + 40; wy += 34) {
        for (let wx = x + 14; wx < x + w - 18; wx += 26) {
          if (r() < lit) g.appendChild(svg('rect', { x: wx, y: wy, width: 11, height: 16, fill: r() < 0.85 ? windows : '#f7c873', opacity: 0.55 + r() * 0.45 }));
        }
      }
    }
    x += w + 4 + r() * 20;
  }
  return g;
}

function garland(x1, x2, y, sag, r) {
  const g = svg('g');
  g.appendChild(svg('path', { d: `M${x1},${y} Q${(x1 + x2) / 2},${y + sag} ${x2},${y}`, stroke: '#1c2b22', 'stroke-width': 3, fill: 'none' }));
  const colors = ['#e2463c', '#f2c14e', '#4fb477', '#f4efe3', '#c9a24a'];
  for (let t = 0.04; t < 1; t += 0.06) {
    const px = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * (x1 + x2) / 2 + t * t * x2;
    const py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * (y + sag) + t * t * y;
    g.appendChild(svg('circle', { cx: px, cy: py + 6, r: 6, fill: colors[Math.floor(r() * colors.length)], class: 'bulb', style: `animation-delay:${-r() * 3}s` }));
  }
  return g;
}

function tree(cx, base, h, withStar) {
  const g = svg('g', { class: 'tree' });
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const w = h * (0.62 - i * 0.12);
    const ty = base - i * h * 0.22;
    g.appendChild(svg('polygon', { points: `${cx - w / 2},${ty} ${cx},${ty - h * 0.36} ${cx + w / 2},${ty}`, fill: i % 2 ? '#174a33' : '#1d5a3d' }));
  }
  const r = rng(7);
  for (let i = 0; i < 26; i++) {
    const ty = base - r() * h * 0.82;
    const span = ((ty - (base - h * 1.0)) / h) * h * 0.3;
    g.appendChild(svg('circle', { cx: cx + (r() * 2 - 1) * span, cy: ty, r: 5 + r() * 4, fill: ['#e2463c', '#f2c14e', '#f4efe3', '#c9a24a'][i % 4], class: 'bulb', style: `animation-delay:${-r() * 3}s` }));
  }
  g.appendChild(svg('rect', { x: cx - 14, y: base, width: 28, height: 26, fill: '#4a2a1a' }));
  if (withStar) {
    const sy = base - h * 0.98;
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rad = i % 2 ? 20 : 50;
      pts.push(`${cx + Math.cos(a) * rad},${sy + Math.sin(a) * rad}`);
    }
    const star = svg('g', { id: 'the-star', class: 'star' }, [
      svg('circle', { cx, cy: sy, r: 90, fill: 'url(#starGlow)' }),
      svg('polygon', { points: pts.join(' '), fill: '#ffd86b', stroke: '#fff3c4', 'stroke-width': 3 }),
    ]);
    g.appendChild(star);
  }
  return g;
}

function defs() {
  return svg('defs', {}, [
    svg('linearGradient', { id: 'sky', x1: 0, y1: 0, x2: 0, y2: 1 }, [
      svg('stop', { offset: 0, 'stop-color': '#050b14' }),
      svg('stop', { offset: 0.55, 'stop-color': '#0f2438' }),
      svg('stop', { offset: 1, 'stop-color': '#2b2340' }),
    ]),
    svg('radialGradient', { id: 'starGlow' }, [
      svg('stop', { offset: 0, 'stop-color': '#fff1b0', 'stop-opacity': 0.9 }),
      svg('stop', { offset: 1, 'stop-color': '#ffd86b', 'stop-opacity': 0 }),
    ]),
    svg('radialGradient', { id: 'moonGlow' }, [
      svg('stop', { offset: 0, 'stop-color': '#f4efe3', 'stop-opacity': 0.5 }),
      svg('stop', { offset: 1, 'stop-color': '#f4efe3', 'stop-opacity': 0 }),
    ]),
    svg('radialGradient', { id: 'warm' }, [
      svg('stop', { offset: 0, 'stop-color': '#ffcf7a', 'stop-opacity': 0.55 }),
      svg('stop', { offset: 1, 'stop-color': '#ffcf7a', 'stop-opacity': 0 }),
    ]),
  ]);
}

// Ночной Нью-Йорк: небо, три слоя города, отель «Полночь» с ёлкой и часовая башня.
export function nightCity() {
  const r = rng(1225);
  const root = document.createElement('div');
  root.className = 'cn-set';

  const stars = svg('g');
  for (let i = 0; i < 160; i++) stars.appendChild(svg('circle', { cx: r() * W, cy: r() * 620, r: r() * 1.8 + 0.3, fill: '#f4efe3', class: r() < 0.3 ? 'twinkle' : '', style: `animation-delay:${-r() * 4}s` }));

  root.appendChild(layer(0.08, [defs(),
    svg('rect', { x: 0, y: 0, width: W, height: H, fill: 'url(#sky)' }),
    stars,
    svg('circle', { cx: 1300, cy: 220, r: 220, fill: 'url(#moonGlow)' }),
    svg('circle', { cx: 1300, cy: 220, r: 78, fill: '#f1ead6' }),
    svg('circle', { cx: 1330, cy: 205, r: 78, fill: '#0b1826', opacity: 0.18 }),
  ]));
  root.appendChild(layer(0.25, [skyline(r, { y0: 820, hMin: 200, hMax: 520, color: '#14233a', windows: '#3c5878', lit: 0.12 })]));
  root.appendChild(layer(0.55, [skyline(r, { y0: 900, hMin: 140, hMax: 380, color: '#0d1828', windows: '#e9b65a', lit: 0.18, wMin: 140, wMax: 300 })]));

  // главный план: отель «Полночь» (x≈2000–2700) и часовая башня (x≈3150)
  const main = svg('g');
  main.appendChild(skyline(rng(42), { y0: 1000, hMin: 160, hMax: 300, color: '#0a121e', windows: '#e9b65a', lit: 0.1, wMin: 160, wMax: 260 }));
  // отель
  const hx = 1880, hw = 860, htop = 330;
  main.appendChild(svg('rect', { x: hx, y: htop, width: hw, height: 800, fill: '#2a1418' }));
  main.appendChild(svg('rect', { x: hx - 20, y: htop - 30, width: hw + 40, height: 40, fill: '#3b1c22' }));
  main.appendChild(svg('polygon', { points: `${hx + 300},${htop - 30} ${hx + 430},${htop - 150} ${hx + 560},${htop - 30}`, fill: '#3b1c22' }));
  for (let row = 0; row < 4; row++) for (let col = 0; col < 7; col++) {
    if (row === 2 && col >= 2 && col <= 4) continue;
    main.appendChild(svg('rect', { x: hx + 50 + col * 116, y: htop + 50 + row * 120, width: 60, height: 80, rx: 30, fill: r() < 0.6 ? '#f2c46a' : '#3a2328', opacity: 0.9 }));
  }
  // большое окно с ёлкой
  const wx = hx + 250, wy = htop + 270, ww = 360, wh = 300;
  main.appendChild(svg('rect', { x: wx - 14, y: wy - 14, width: ww + 28, height: wh + 28, rx: 12, fill: '#c9a24a' }));
  main.appendChild(svg('rect', { x: wx, y: wy, width: ww, height: wh, rx: 6, fill: '#f6c978', id: 'big-window' }));
  main.appendChild(svg('circle', { cx: wx + ww / 2, cy: wy + wh / 2, r: 260, fill: 'url(#warm)' }));
  main.appendChild(tree(wx + ww / 2, wy + wh - 30, 230, true));
  main.appendChild(svg('path', { d: `M${wx + ww / 2},${wy} V${wy + wh} M${wx},${wy + wh / 2} H${wx + ww}`, stroke: '#c9a24a', 'stroke-width': 6, opacity: 0.6 }));
  // вывеска
  main.appendChild(svg('rect', { x: hx + 170, y: htop + 30 + 360 + 220, width: 520, height: 86, rx: 10, fill: '#160a0c', stroke: '#c9a24a', 'stroke-width': 4 }));
  main.appendChild(svg('text', { x: hx + 430, y: htop + 690, 'text-anchor': 'middle', class: 'neon', fill: '#ff6b7a' }, ['ОТЕЛЬ «ПОЛНОЧЬ»']));
  // козырёк и двери
  main.appendChild(svg('rect', { x: hx + 300, y: htop + 740, width: 260, height: 26, fill: '#6b1d2a' }));
  main.appendChild(svg('rect', { x: hx + 360, y: htop + 766, width: 140, height: 120, fill: '#f2c46a', opacity: 0.85 }));
  main.appendChild(garland(hx - 10, hx + hw + 10, htop - 6, 60, r));

  // часовая башня
  const tx = 3060, tw = 240, ttop = 160;
  main.appendChild(svg('rect', { x: tx, y: ttop, width: tw, height: 1000, fill: '#1a1620' }));
  main.appendChild(svg('polygon', { points: `${tx - 20},${ttop} ${tx + tw / 2},${ttop - 220} ${tx + tw + 20},${ttop}`, fill: '#221c2a' }));
  main.appendChild(svg('circle', { cx: tx + tw / 2, cy: ttop + 130, r: 92, fill: '#f4efe3', stroke: '#c9a24a', 'stroke-width': 10 }));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    main.appendChild(svg('rect', { x: tx + tw / 2 - 3, y: ttop + 50, width: 6, height: 14, fill: '#1a1620', transform: `rotate(${i * 30} ${tx + tw / 2} ${ttop + 130})` }));
  }
  main.appendChild(svg('g', { id: 'clock-hands' }, [
    svg('rect', { x: tx + tw / 2 - 4, y: ttop + 76, width: 8, height: 58, rx: 4, fill: '#1a1620', class: 'hand-h', style: `transform-origin:${tx + tw / 2}px ${ttop + 130}px` }),
    svg('rect', { x: tx + tw / 2 - 3, y: ttop + 56, width: 6, height: 78, rx: 3, fill: '#6b1d2a', class: 'hand-m', style: `transform-origin:${tx + tw / 2}px ${ttop + 130}px` }),
  ]));
  main.appendChild(svg('circle', { cx: tx + tw / 2, cy: ttop + 130, r: 8, fill: '#c9a24a' }));
  root.appendChild(layer(1, [main], 'main'));

  // передний план: фонари и сугробы
  const fg = svg('g');
  for (const lx of [500, 1180, 3300, 4100]) {
    fg.appendChild(svg('circle', { cx: lx, cy: 760, r: 120, fill: 'url(#warm)' }));
    fg.appendChild(svg('rect', { x: lx - 6, y: 770, width: 12, height: 320, fill: '#06090e' }));
    fg.appendChild(svg('rect', { x: lx - 22, y: 735, width: 44, height: 46, rx: 8, fill: '#ffd98a' }));
    fg.appendChild(svg('rect', { x: lx - 28, y: 728, width: 56, height: 12, rx: 4, fill: '#06090e' }));
  }
  fg.appendChild(svg('path', { d: `M0,1040 Q500,990 1000,1035 T2000,1030 T3000,1020 T4200,1035 V1080 H0 Z`, fill: '#dfe6ef' }));
  root.appendChild(layer(1.35, [fg]));
  return root;
}

// Обложка-книга сказки
export function storybook() {
  const root = document.createElement('div');
  root.className = 'cn-set cn-book';
  root.innerHTML = `
    <div class="book">
      <div class="book-page left"><div class="ornament">✦</div><p>Сказка</p><p class="small">рассказанная ангелом,<br>который всё видел</p></div>
      <div class="book-page right"><div class="frame"><img src="assets/afer-portrait.jpg" alt=""></div></div>
    </div>`;
  return root;
}

// Лобби Гранд-отеля «Полночь»: лифт, стойка портье с ключницей, дверь на улицу, ёлка без Звезды.
export function hotelLobby(state) {
  const root = document.createElement('div');
  root.className = 'cn-set';
  const g = svg('g');
  g.appendChild(svg('defs', {}, [
    svg('pattern', { id: 'wall', width: 80, height: 80, patternUnits: 'userSpaceOnUse' }, [
      svg('rect', { width: 80, height: 80, fill: '#4a1621' }),
      svg('path', { d: 'M40 8 L50 40 L40 72 L30 40 Z', fill: '#5a1c29' }),
      svg('circle', { cx: 40, cy: 40, r: 3, fill: '#c9a24a', opacity: 0.5 }),
    ]),
    svg('radialGradient', { id: 'lamp' }, [
      svg('stop', { offset: 0, 'stop-color': '#ffd98a', 'stop-opacity': 0.45 }),
      svg('stop', { offset: 1, 'stop-color': '#ffd98a', 'stop-opacity': 0 }),
    ]),
    svg('linearGradient', { id: 'brass', x1: 0, y1: 0, x2: 1, y2: 0 }, [
      svg('stop', { offset: 0, 'stop-color': '#8a6a2a' }), svg('stop', { offset: 0.5, 'stop-color': '#e8c873' }), svg('stop', { offset: 1, 'stop-color': '#8a6a2a' }),
    ]),
  ]));
  g.appendChild(svg('rect', { width: 1920, height: 760, fill: 'url(#wall)' }));
  g.appendChild(svg('rect', { y: 700, width: 1920, height: 60, fill: '#2a0d13' }));
  g.appendChild(svg('rect', { y: 690, width: 1920, height: 10, fill: '#c9a24a' }));
  // пол шахматкой
  for (let r = 0; r < 6; r++) for (let c = -2; c < 26; c++) {
    const y0 = 760 + r * 56, x0 = c * 80 - r * 6;
    if ((r + c) % 2) g.appendChild(svg('rect', { x: x0, y: y0, width: 80, height: 56, fill: '#e9e0cc' }));
    else g.appendChild(svg('rect', { x: x0, y: y0, width: 80, height: 56, fill: '#1b1512' }));
  }
  g.appendChild(svg('rect', { y: 760, width: 1920, height: 320, fill: '#000', opacity: 0.25 }));
  // люстра
  g.appendChild(svg('circle', { cx: 960, cy: 120, r: 420, fill: 'url(#lamp)' }));
  g.appendChild(svg('rect', { x: 957, y: 0, width: 6, height: 70, fill: '#c9a24a' }));
  g.appendChild(svg('path', { d: 'M860 90 Q960 170 1060 90 L1040 120 Q960 180 880 120 Z', fill: 'url(#brass)' }));
  for (const x of [870, 915, 960, 1005, 1050]) g.appendChild(svg('circle', { cx: x, cy: 96, r: 10, fill: '#fff1c4', class: 'bulb' }));

  // лифт
  g.appendChild(svg('rect', { x: 140, y: 300, width: 300, height: 460, fill: 'url(#brass)' }));
  g.appendChild(svg('rect', { x: 160, y: 380, width: 128, height: 380, fill: '#2b2320' }));
  g.appendChild(svg('rect', { x: 292, y: 380, width: 128, height: 380, fill: '#2b2320' }));
  for (let i = 0; i < 10; i++) g.appendChild(svg('path', { d: `M${160 + i * 26} 380 l13 190 l-13 190`, stroke: '#c9a24a', 'stroke-width': 3, fill: 'none', opacity: 0.6 }));
  g.appendChild(svg('path', { d: 'M215 350 A75 75 0 0 1 365 350', stroke: '#2b2320', 'stroke-width': 26, fill: 'none' }));
  g.appendChild(svg('rect', { x: 286, y: 296, width: 6, height: 56, fill: '#6b1d2a', transform: 'rotate(40 290 350)' }));
  g.appendChild(svg('text', { x: 290, y: 288, 'text-anchor': 'middle', class: 'sign' }, ['ЛИФТ НА КРЫШУ']));

  // ключница за стойкой
  const keyTaken = state?.world?.takenBy?.['Золотой ключ'] || state?.player?.secrets?.['Золотой ключ'];
  g.appendChild(svg('rect', { x: 560, y: 150, width: 460, height: 215, rx: 10, fill: '#2a1810', stroke: '#c9a24a', 'stroke-width': 6 }));
  for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {
    const kx = 600 + c * 54, ky = 180 + r * 60;
    g.appendChild(svg('circle', { cx: kx, cy: ky, r: 5, fill: '#c9a24a' }));
    const isGold = r === 1 && c === 5;
    if (isGold && keyTaken) continue;
    if (r === 2 && c === 2) continue;
    g.appendChild(svg('path', { d: `M${kx} ${ky + 4} v28 m0 -8 h8 m-8 -6 h6`, stroke: isGold ? '#ffd86b' : '#9a8b6a', 'stroke-width': isGold ? 5 : 3, fill: 'none', class: isGold ? 'glint' : '' }));
    g.appendChild(svg('circle', { cx: kx, cy: ky + 38, r: isGold ? 9 : 6, fill: 'none', stroke: isGold ? '#ffd86b' : '#9a8b6a', 'stroke-width': isGold ? 4 : 2 }));
  }
  // портье за стойкой
  const porter = svg('image', { href: 'assets/chars/porter.png', x: 660, y: 385, width: 300, height: 300 });
  g.appendChild(porter);
  // стойка
  g.appendChild(svg('rect', { x: 520, y: 640, width: 540, height: 200, fill: '#3b1c22' }));
  g.appendChild(svg('rect', { x: 505, y: 625, width: 570, height: 26, fill: '#c9a24a' }));
  g.appendChild(svg('rect', { x: 560, y: 690, width: 460, height: 110, fill: 'none', stroke: '#c9a24a', 'stroke-width': 3, opacity: 0.6 }));
  g.appendChild(svg('text', { x: 790, y: 760, 'text-anchor': 'middle', class: 'sign big' }, ['ПОРТЬЕ']));
  g.appendChild(svg('circle', { cx: 990, cy: 612, r: 16, fill: 'url(#brass)' }));
  g.appendChild(svg('rect', { x: 986, y: 590, width: 8, height: 10, fill: '#c9a24a' }));

  // дверь на улицу
  g.appendChild(svg('rect', { x: 1130, y: 330, width: 200, height: 430, fill: 'url(#brass)' }));
  g.appendChild(svg('rect', { x: 1146, y: 346, width: 168, height: 414, fill: '#0f2438' }));
  g.appendChild(svg('path', { d: 'M1230 346 V760 M1146 553 H1314', stroke: '#c9a24a', 'stroke-width': 6 }));
  for (let i = 0; i < 12; i++) g.appendChild(svg('circle', { cx: 1160 + Math.random() * 140, cy: 360 + Math.random() * 380, r: 3, fill: '#fff', opacity: 0.7 }));
  g.appendChild(svg('rect', { x: 1150, y: 280, width: 160, height: 40, rx: 6, fill: '#160a0c', stroke: '#c9a24a', 'stroke-width': 2 }));
  g.appendChild(svg('text', { x: 1230, y: 309, 'text-anchor': 'middle', class: 'neon small', fill: '#ff6b7a' }, ['ВЫХОД']));

  // ёлка без Звезды
  g.appendChild(svg('circle', { cx: 1600, cy: 560, r: 300, fill: 'url(#lamp)' }));
  g.appendChild(tree(1600, 790, 470, false));
  g.appendChild(svg('circle', { cx: 1600, cy: 330, r: 14, fill: 'none', stroke: '#ffd86b', 'stroke-width': 3, 'stroke-dasharray': '4 6', class: 'glint' }));
  g.appendChild(svg('rect', { x: 1520, y: 800, width: 160, height: 40, fill: '#6b1d2a' }));

  const s = svg('svg', { width: 1920, height: 1080, viewBox: '0 0 1920 1080', class: 'cn-layer' }, [g]);
  s.dataset.depth = 1;
  root.appendChild(s);
  return root;
}
