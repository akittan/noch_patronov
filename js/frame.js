// Рама театра-вертепа (портал, ламбрекен, рампа со свечами) и гравюры для карт Таро и реквизита.

function scallops(y0, depth, n, w) {
  // фестоны ламбрекена: дуги между точками подвеса
  const step = w / n;
  let d = `M0 0 H${w} V${y0}`;
  for (let i = n; i > 0; i--) {
    const x1 = i * step, x0 = (i - 1) * step;
    d += ` L${x1} ${y0} Q${(x0 + x1) / 2} ${y0 + depth * 2} ${x0} ${y0}`;
  }
  return d + ' Z';
}

function fringe(y0, depth, n, w) {
  const step = w / n;
  let out = '';
  for (let i = 0; i < n; i++) {
    const x0 = i * step;
    for (let t = 0.04; t < 1; t += 0.035) {
      const x = x0 + step * t;
      const y = y0 + 2 * t * (1 - t) * depth * 2;
      out += `M${x.toFixed(1)} ${y.toFixed(1)} v${12 + Math.sin(t * 40) * 2}`;
    }
  }
  return out;
}

function tassels(y0, n, w) {
  const step = w / n;
  let out = '';
  for (let i = 1; i < n; i++) {
    const x = i * step;
    out += `<g transform="translate(${x} ${y0})"><path d="M0 0 v14" stroke="#b08d3e" stroke-width="2"/>
      <circle cy="18" r="7" fill="url(#gold)"/><path d="M-7 22 Q0 52 7 22 Z" fill="#8a6a2a"/>
      <path d="M-5 26 v22 M-2 26 v26 M1 26 v26 M4 26 v22" stroke="#c9a24a" stroke-width="1.3"/></g>`;
  }
  return out;
}

// завиток-орнамент в углу портала
const curl = (x, y, s, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})" fill="none" stroke="url(#gold)" stroke-width="3" stroke-linecap="round">
  <path d="M0 0 C40 0 70 20 70 50 C70 72 52 84 36 80 C22 76 18 60 28 52 C36 46 46 52 44 60"/>
  <path d="M0 0 C10 30 0 60 -20 80 C-34 94 -30 112 -14 116 C0 118 6 104 -2 98"/>
  <path d="M70 50 C100 40 130 44 150 30" stroke-width="2"/>
  <circle cx="150" cy="30" r="4" fill="#c9a24a" stroke="none"/>
  <path d="M20 10 l10 6 l-10 6 l-10 -6 Z" fill="#c9a24a" stroke="none"/></g>`;

export function frameSVG() {
  const W = 1920, H = 1080;
  const feet = Array.from({ length: 11 }, (_, i) => 120 + i * 168);
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2c27a"/><stop offset=".45" stop-color="#a7802f"/><stop offset="1" stop-color="#5e4415"/></linearGradient>
    <linearGradient id="velvet" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2a0509"/><stop offset=".18" stop-color="#5c0d16"/><stop offset=".32" stop-color="#3a070d"/>
      <stop offset=".5" stop-color="#6a1019"/><stop offset=".66" stop-color="#3d070e"/><stop offset=".82" stop-color="#5a0c15"/><stop offset="1" stop-color="#2a0509"/>
    </linearGradient>
    <pattern id="folds" width="64" height="10" patternUnits="userSpaceOnUse"><rect width="64" height="10" fill="url(#velvet)"/></pattern>
    <linearGradient id="valShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
    <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1710"/><stop offset="1" stop-color="#0c0605"/></linearGradient>
    <radialGradient id="footGlow" cx=".5" cy="1" r=".9"><stop offset="0" stop-color="#ffc66b" stop-opacity=".55"/><stop offset=".5" stop-color="#ff9a3a" stop-opacity=".12"/><stop offset="1" stop-color="#ff9a3a" stop-opacity="0"/></radialGradient>
    <linearGradient id="sideShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".7"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  </defs>
  <!-- боковые кулисы -->
  <rect x="0" y="0" width="58" height="${H}" fill="url(#folds)"/>
  <rect x="${W - 58}" y="0" width="58" height="${H}" fill="url(#folds)"/>
  <rect x="0" y="0" width="58" height="${H}" fill="url(#sideShade)"/>
  <rect x="${W - 58}" y="0" width="58" height="${H}" fill="url(#sideShade)" transform="scale(-1 1) translate(${-W} 0)"/>
  <!-- золотой контур портала -->
  <rect x="58" y="64" width="${W - 116}" height="${H - 64 - 84}" fill="none" stroke="url(#gold)" stroke-width="5"/>
  <rect x="66" y="72" width="${W - 132}" height="${H - 72 - 92}" fill="none" stroke="#8a6a2a" stroke-width="1.5" opacity=".7"/>
  <!-- ламбрекен с фестонами -->
  <path d="${scallops(58, 26, 12, W)}" fill="url(#folds)"/>
  <path d="${scallops(58, 26, 12, W)}" fill="url(#valShade)"/>
  <path d="${fringe(58, 26, 12, W)}" stroke="#b08d3e" stroke-width="1.6" opacity=".9"/>
  <rect x="0" y="0" width="${W}" height="16" fill="url(#gold)"/>
  <rect x="0" y="16" width="${W}" height="3" fill="#2a0509"/>
  ${tassels(58, 12, W)}
  ${curl(70, 30, 0.9, false)}${curl(W - 70, 30, 0.9, true)}
  <!-- рампа -->
  <rect x="0" y="${H - 84}" width="${W}" height="84" fill="url(#wood)"/>
  <rect x="0" y="${H - 84}" width="${W}" height="6" fill="url(#gold)"/>
  <rect x="0" y="${H - 22}" width="${W}" height="2" fill="#8a6a2a" opacity=".6"/>
  ${feet.map((x, i) => `<g class="foot" style="animation-delay:${-i * 0.37}s">
    <ellipse cx="${x}" cy="${H - 90}" rx="150" ry="90" fill="url(#footGlow)"/>
    <path d="M${x - 26} ${H - 60} Q${x} ${H - 30} ${x + 26} ${H - 60} Z" fill="url(#gold)"/>
    <path class="flame" d="M${x} ${H - 86} q7 12 0 22 q-7 -10 0 -22 Z" fill="#ffd27a"/>
    <rect x="${x - 3}" y="${H - 66}" width="6" height="8" fill="#efe3c4"/></g>`).join('')}
</svg>`;
}

// Гравюры для карт Таро: тонкие линии старого золота
const G = {
  star: '<path d="M60 14 L68 48 L102 40 L74 60 L102 80 L68 72 L60 106 L52 72 L18 80 L46 60 L18 40 L52 48 Z"/><circle cx="60" cy="60" r="8"/>',
  eye: '<path d="M60 16 L104 96 H16 Z"/><path d="M34 70 Q60 46 86 70 Q60 92 34 70 Z"/><circle cx="60" cy="70" r="7"/><path d="M60 6 v6 M30 20 l4 5 M90 20 l-4 5"/>',
  moon: '<path d="M74 18 A44 44 0 1 0 74 102 A34 34 0 1 1 74 18 Z"/><path d="M50 56 q4 -3 8 0 M52 72 q6 4 12 0"/><circle cx="96" cy="30" r="3"/><circle cx="100" cy="82" r="2"/>',
  key: '<circle cx="40" cy="40" r="20"/><circle cx="40" cy="40" r="8"/><path d="M54 54 L100 100 M84 84 l-10 10 M94 94 l-8 8"/>',
  hand: '<path d="M40 104 V54 q0 -8 7 -8 q7 0 7 8 V30 q0 -8 7 -8 q7 0 7 8 v20 V26 q0 -8 7 -8 q7 0 7 8 v30 q0 -8 7 -8 q7 0 7 8 v26 q0 26 -22 34 Z"/><circle cx="62" cy="76" r="6"/>',
  skull: '<path d="M30 60 q0 -40 30 -40 q30 0 30 40 q0 14 -10 20 v14 H40 V80 q-10 -6 -10 -20 Z"/><circle cx="48" cy="58" r="8"/><circle cx="72" cy="58" r="8"/><path d="M60 68 l-4 8 h8 Z M48 94 v-8 M56 94 v-8 M64 94 v-8 M72 94 v-8"/>',
  crown: '<path d="M22 86 L28 40 L46 62 L60 28 L74 62 L92 40 L98 86 Z"/><path d="M22 96 H98"/><circle cx="60" cy="24" r="4"/><circle cx="28" cy="36" r="3"/><circle cx="92" cy="36" r="3"/>',
  candle: '<path d="M46 104 V50 H74 V104 Z"/><path d="M60 50 v-8"/><path d="M60 16 q12 14 0 26 q-12 -12 0 -26 Z"/><path d="M36 104 H84"/>',
  bell: '<path d="M30 88 q6 -6 6 -30 q0 -30 24 -32 q24 2 24 32 q0 24 6 30 Z"/><path d="M24 88 H96"/><circle cx="60" cy="96" r="6"/><path d="M60 26 v-10"/>',
  coin: '<circle cx="60" cy="60" r="40"/><circle cx="60" cy="60" r="32"/><path d="M60 38 v44 M50 48 q10 -8 20 0 q0 10 -10 12 q-10 2 -10 12 q10 8 20 0"/>',
  rat: '<path d="M26 84 q4 -26 30 -28 q22 -2 32 14 l12 4 l-10 6 q-6 10 -26 10 Z"/><path d="M26 84 q-14 4 -14 -10"/><path d="M50 56 V30 h20 v26 M44 30 h32"/><circle cx="84" cy="72" r="2"/>',
  feather: '<path d="M90 16 Q40 30 30 100 Q70 80 90 16 Z"/><path d="M30 100 L84 26"/>',
};

export function tarotGlyph(name) {
  return `<svg viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${G[name] || G.star}</svg>`;
}
