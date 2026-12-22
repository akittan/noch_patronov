// Декорации в технике вырезной бумаги: слои-картонки на разной глубине (data-depth),
// тени между ними, тёплый свет окон, ниточки, на которых висят луна и звёзды.
// Рандом детерминированный: у всех стримеров один и тот же город.
import { rng, cut, layer, skyline, windows, glowDefs, glow, starPath, paperTree, lamp, garland } from './paper.js';

const INK = '#050306';
const SNOW = '#e6dfd3';

function mount(name, html) {
  const d = document.createElement('div');
  d.className = 'cn-set set-' + name;
  d.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${glowDefs()}${DEFS}</svg>${html}`;
  return d;
}

const DEFS = `<defs>
  <linearGradient id="sk-night" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#07040c"/><stop offset=".45" stop-color="#1a0b22"/><stop offset=".75" stop-color="#3b1426"/><stop offset="1" stop-color="#6a2229"/>
  </linearGradient>
  <linearGradient id="sk-cloth" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#0a0712"/><stop offset=".7" stop-color="#1b1030"/><stop offset="1" stop-color="#2c1230"/>
  </linearGradient>
  <linearGradient id="win-warm" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffcf7a"/><stop offset=".6" stop-color="#e0822e"/><stop offset="1" stop-color="#7a2a12"/>
  </linearGradient>
  <linearGradient id="win-night" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#0c1430"/><stop offset=".7" stop-color="#23305a"/><stop offset="1" stop-color="#4a5684"/>
  </linearGradient>
  <linearGradient id="brass" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#5e4415"/><stop offset=".35" stop-color="#c9a24a"/><stop offset=".5" stop-color="#ecd08a"/><stop offset=".65" stop-color="#c9a24a"/><stop offset="1" stop-color="#5e4415"/>
  </linearGradient>
  <linearGradient id="mahog" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#3a1410"/><stop offset="1" stop-color="#140605"/>
  </linearGradient>
  <linearGradient id="marble" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#06100b"/><stop offset=".4" stop-color="#173526"/><stop offset=".55" stop-color="#21452f"/><stop offset="1" stop-color="#050c08"/>
  </linearGradient>
  <pattern id="damask" width="90" height="120" patternUnits="userSpaceOnUse">
    <rect width="90" height="120" fill="#33090f"/>
    <path d="M45 10 C62 30 62 46 45 60 C28 46 28 30 45 10 Z M45 60 C70 70 74 96 45 112 C16 96 20 70 45 60 Z" fill="#3f0e16"/>
    <path d="M45 24 C52 34 52 42 45 50 C38 42 38 34 45 24 Z" fill="#4c1520"/>
    <circle cx="0" cy="60" r="2.5" fill="#8a6a2a" opacity=".55"/><circle cx="90" cy="60" r="2.5" fill="#8a6a2a" opacity=".55"/>
  </pattern>
  <pattern id="checker" width="140" height="70" patternUnits="userSpaceOnUse">
    <rect width="140" height="70" fill="#0d0907"/><rect width="70" height="70" fill="#2b241d"/>
  </pattern>
</defs>`;

// снежная шапка с сосульками
function snowcap(r, x, y, w, th = 12) {
  const pts = [[x - 6, y + 2]];
  for (let t = 0; t <= w; t += 16) pts.push([x + t, y - th * (0.35 + r() * 0.65)]);
  pts.push([x + w + 6, y + 2]);
  for (let t = w; t > 0; t -= 13) {
    if (r() < 0.22) pts.push([x + t, y + 3], [x + t - 3, y + 10 + r() * 16], [x + t - 6, y + 3]);
    else pts.push([x + t, y + 2 + r() * 4]);
  }
  return `<path d="${cut(pts, r, 0.6)}" fill="${SNOW}"/>`;
}

// стрельчатое окно
function arch(x, y, w, h, fill, extra = '') {
  const s = y + w * 0.55;
  return `<path ${extra} d="M${x} ${y + h} V${s} A${w * 0.62} ${w * 0.62} 0 0 1 ${x + w / 2} ${y} A${w * 0.62} ${w * 0.62} 0 0 1 ${x + w} ${s} V${y + h} Z" fill="${fill}"/>`;
}

// пожарная лестница нью-йоркского дома
function fireEscape(x, top, bottom, w, color = INK) {
  let out = '';
  let flip = false;
  for (let y = top + 80; y < bottom - 60; y += 96) {
    out += `<rect x="${x}" y="${y}" width="${w}" height="5" fill="${color}"/>`;
    out += `<path d="M${x} ${y - 30} H${x + w} M${x} ${y - 30} V${y} M${x + w} ${y - 30} V${y}" stroke="${color}" stroke-width="3" fill="none"/>`;
    for (let i = 10; i < w; i += 12) out += `<rect x="${x + i}" y="${y - 30}" width="2" height="30" fill="${color}"/>`;
    const a = flip ? x + w - 16 : x + 16, b = flip ? x + 26 : x + w - 26;
    out += `<path d="M${a} ${y + 4} L${b} ${y + 92}" stroke="${color}" stroke-width="5"/>`;
    flip = !flip;
  }
  return out;
}

// фасад с окнами-рамами
function facade(r, x, w, top, base, { color = '#120a10', lit = 0.35, win = [26, 40], cols = null, cornice = true, snow = true, tank = false, escape = false, stoop = false } = {}) {
  let out = `<path d="${cut([[x, base], [x, top], [x + w, top], [x + w, base]], r, 1)}" fill="${color}"/>`;
  if (cornice) out += `<rect x="${x - 8}" y="${top}" width="${w + 16}" height="16" fill="${INK}"/><rect x="${x - 4}" y="${top + 16}" width="${w + 8}" height="5" fill="#2a1a14"/>`;
  const n = cols || Math.max(2, Math.floor((w - 30) / 62));
  const step = (w - 30) / n;
  for (let fy = top + 50; fy < base - 110; fy += 86) {
    for (let i = 0; i < n; i++) {
      const wx = x + 15 + i * step + (step - win[0]) / 2;
      const on = r() < lit;
      out += `<rect x="${wx - 4}" y="${fy - 4}" width="${win[0] + 8}" height="${win[1] + 8}" fill="${INK}"/>`;
      out += `<rect x="${wx}" y="${fy}" width="${win[0]}" height="${win[1]}" fill="${on ? 'url(#win-warm)' : '#1c1218'}"${on && r() < 0.25 ? ' class="win"' : ''}/>`;
      if (on) {
        out += `<path d="M${wx + win[0] / 2} ${fy} V${fy + win[1]} M${wx} ${fy + win[1] * 0.45} H${wx + win[0]}" stroke="${INK}" stroke-width="2.5"/>`;
        if (r() < 0.15) out += `<path d="M${wx + 4} ${fy + win[1]} v-14 a6 7 0 0 1 12 0 v14 Z" fill="${INK}" opacity=".85"/>`; // жилец у окна
      }
      if (snow) out += `<rect x="${wx - 6}" y="${fy + win[1] + 3}" width="${win[0] + 12}" height="4" fill="${SNOW}" opacity=".85"/>`;
    }
  }
  if (snow && cornice) out += snowcap(r, x - 8, top, w + 16, 14);
  if (tank) {
    const tx = x + w * 0.6;
    out += `<path d="M${tx} ${top} v-24 M${tx + 40} ${top} v-24 M${tx} ${top - 10} L${tx + 40} ${top - 22} M${tx + 40} ${top - 10} L${tx} ${top - 22}" stroke="${INK}" stroke-width="4"/>`;
    out += `<path d="M${tx - 8} ${top - 24} h56 v-48 l-28 -22 l-28 22 Z" fill="${INK}"/>`;
    out += snowcap(r, tx - 10, top - 94, 60, 8);
  }
  if (escape) out += fireEscape(x + w * 0.18, top, base, w * 0.5);
  if (stoop) out += `<path d="M${x + w / 2 - 40} ${base} v-14 h12 v-14 h12 v-14 h32 v14 h12 v14 h12 v14 Z" fill="#1c1013"/><rect x="${x + w / 2 - 22}" y="${base - 120}" width="44" height="78" fill="${INK}"/>`;
  return out;
}

// неоновая вывеска
function neon(x, y, text, color = '#ff4a5a', size = 34, cls = 'neon') {
  const w = text.length * size * 0.72 + 30;
  return `${glow(x + w / 2, y - size / 3, w * 0.8, size * 1.6, 'red', 'flick')}
    <rect x="${x}" y="${y - size - 6}" width="${w}" height="${size + 20}" fill="${INK}" stroke="#2a1a14" stroke-width="3"/>
    <text class="${cls}" x="${x + w / 2}" y="${y}" fill="${color}" font-size="${size}" text-anchor="middle">${text}</text>`;
}

// висящая на ниточке звёздочка
function hangingStar(x, y, s, cls = 'sway2', delay = 0) {
  return `<g class="${cls}" style="transform-origin:${x}px 0px;animation-delay:${delay}s">
    <path d="M${x} 0 V${y - s}" stroke="#e8dcc0" stroke-width="1.2" opacity=".45"/>
    ${glow(x, y, s * 3, s * 3, 'star', 'twinkle')}
    <polygon points="${starPath(x, y, s, s * 0.32)}" fill="#e9c66a" stroke="#fff0c0" stroke-width="1"/></g>`;
}

function paperMoon(x, y, R, strings = true) {
  const r = rng(77);
  let craters = '';
  for (let i = 0; i < 7; i++) craters += `<circle cx="${(x - R * 0.5 + r() * R).toFixed(0)}" cy="${(y - R * 0.5 + r() * R).toFixed(0)}" r="${(6 + r() * 16).toFixed(0)}" fill="#d2c29d" opacity=".55"/>`;
  return `${glow(x, y, R * 3.4, R * 3.4, 'cold')}
    ${strings ? `<path d="M${x - R * 0.55} 0 V${y - R * 0.84} M${x + R * 0.55} 0 V${y - R * 0.84}" stroke="#e8dcc0" stroke-width="1.4" opacity=".4"/>` : ''}
    <circle cx="${x}" cy="${y}" r="${R}" fill="#efe3c4"/>${craters}
    <path d="M${x + R * 0.1} ${y - R} A${R} ${R} 0 0 1 ${x + R * 0.1} ${y + R} A${R * 0.8} ${R} 0 0 0 ${x + R * 0.1} ${y - R}" fill="#000" opacity=".12"/>`;
}

function cloud(r, x, y, w, color = '#2a1530') {
  const pts = [[x, y]];
  for (let t = 0; t <= w; t += w / 7) pts.push([x + t, y - 10 - r() * 30], [x + t + w / 14, y - 4 - r() * 14]);
  pts.push([x + w, y], [x + w * 0.6, y + 10], [x + w * 0.2, y + 8]);
  return `<path d="${cut(pts, r, 2)}" fill="${color}" opacity=".9"/>`;
}

// ─────────────────────────────── ПРОЛОГ ───────────────────────────────
// Кукольный театр перед рассказом: расписной задник, луна и звёзды на ниточках, маленький город из картона.
export function prologue() {
  const r = rng(3);
  const W = 2200;
  let sky = `<rect width="${W}" height="1080" fill="url(#sk-cloth)"/>`;
  for (let i = 0; i < 14; i++) sky += `<rect x="${i * 160}" y="0" width="70" height="1080" fill="#000" opacity=".12"/>`; // складки ткани
  for (let i = 0; i < 90; i++) sky += `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * 700).toFixed(0)}" r="${(0.8 + r() * 1.8).toFixed(1)}" fill="#efe3c4" opacity="${(0.3 + r() * 0.6).toFixed(2)}"/>`;

  let hang = `<g class="sway" style="transform-origin:1180px 0">${paperMoon(1180, 300, 120)}</g>`;
  [[520, 260, 22], [760, 420, 15], [1560, 230, 26], [1760, 470, 14], [380, 520, 12], [1420, 540, 11]].forEach(([x, y, s], i) => (hang += hangingStar(x, y, s, 'sway2', -i * 0.7)));

  const sk = skyline(rng(11), { x0: 200, x1: 2000, base: 860, hMin: 80, hMax: 230, wMin: 60, wMax: 130, gothic: 0.45 });
  let city = `<path d="${sk.d}" fill="#170d1d"/>` + windows(rng(12), sk.builds, { base: 860, lit: 0.22, size: [7, 10], gap: [16, 20] });
  // крошечный отель с ёлкой и Звездой в окне
  city += `<path d="M1010 860 V640 L1030 600 H1190 L1210 640 V860 Z" fill="#12080c"/>${arch(1075, 700, 70, 90, 'url(#win-warm)')}`;
  city += `${glow(1110, 712, 60, 60, 'star', 'twinkle')}<polygon points="${starPath(1110, 712, 12, 4)}" fill="#ffd86b"/>`;
  city += snowcap(r, 1024, 600, 172, 10);

  let floor = `<rect x="0" y="880" width="${W}" height="200" fill="#170b08"/>`;
  for (let y = 900; y < 1080; y += 34) floor += `<rect x="0" y="${y}" width="${W}" height="2" fill="#000" opacity=".5"/>`;
  floor += `<path d="M0 880 H${W}" stroke="#6e521c" stroke-width="3"/>`;
  // ватные сугробы и подсвечники по краям
  floor += `<path d="${cut([[100, 900], [260, 862], [480, 880], [700, 858], [900, 884], [1300, 870], [1600, 856], [1900, 878], [2100, 900], [2100, 920], [100, 920]], r, 3)}" fill="#d9d2c6" opacity=".9"/>`;
  for (const cx of [300, 1900]) {
    floor += `${glow(cx, 640, 160, 160, 'warm', 'flick')}<path d="M${cx - 50} 880 L${cx - 20} 820 V720 H${cx + 20} V820 L${cx + 50} 880 Z" fill="#2a1810"/>
      <rect x="${cx - 9}" y="660" width="18" height="60" fill="#e8dcc0"/><path class="flame" d="M${cx} 618 q11 22 0 40 q-11 -18 0 -40 Z" fill="#ffd27a"/>`;
  }
  return mount('prologue',
    layer(0.02, W, 1080, sky, { shadow: 0 }) +
    layer(0.08, W, 1080, hang, { shadow: 0.4, blur: 20, dy: 18 }) +
    layer(0.16, W, 1080, city, { shadow: 0.6 }) +
    layer(0.25, W, 1080, floor, { shadow: 0 }));
}
export const storybook = prologue;

// ─────────────────────────────── НОЧНОЙ ГОРОД ───────────────────────────────
// Панорама 4200 px: луна, готический Манхэттен, мост, неон, Гранд-отель «Полночь» и часовая башня.
export function nightCity() {
  const W = 4200, G = 960;
  const r = rng(2024);

  // 0. небо
  let sky = `<rect width="${W}" height="1080" fill="url(#sk-night)"/>`;
  for (let i = 0; i < 160; i++) sky += `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * 560).toFixed(0)}" r="${(0.6 + r() * 1.6).toFixed(1)}" fill="#f3ead6" opacity="${(0.25 + r() * 0.6).toFixed(2)}"${r() < 0.1 ? ' class="twinkle"' : ''}/>`;
  sky += paperMoon(1300, 230, 92);
  sky += cloud(r, 900, 300, 380) + cloud(r, 1700, 180, 460, '#231129') + cloud(r, 2700, 260, 520) + cloud(r, 3500, 160, 400, '#231129');
  [[620, 150, 12], [2050, 120, 16], [2600, 330, 10], [3300, 110, 14], [3900, 260, 11]].forEach(([x, y, s], i) => (sky += hangingStar(x, y, s, 'sway2', -i)));

  // 1. дальний готический силуэт
  const far = skyline(rng(5), { x1: W + 200, base: 820, hMin: 180, hMax: 420, wMin: 80, wMax: 190, gothic: 0.5 });
  const farSvg = `<path d="${far.d}" fill="#2a1a36"/>` + windows(rng(6), far.builds, { base: 820, lit: 0.07, color: '#d79a62', size: [6, 9], gap: [16, 22], glow: false });

  // 2. мост и средний план
  let bridge = '';
  const mid = skyline(rng(8), { x1: W + 200, base: 880, hMin: 120, hMax: 330, wMin: 90, wMax: 200, gothic: 0.2 });
  bridge += `<path d="${mid.d}" fill="#1d1228"/>` + windows(rng(9), mid.builds, { base: 880, lit: 0.1, size: [8, 12], gap: [20, 26] });
  for (const tx of [500, 1500]) {
    bridge += `<path d="${cut([[tx - 60, 900], [tx - 60, 420], [tx - 40, 380], [tx + 40, 380], [tx + 60, 420], [tx + 60, 900]], r, 1)}" fill="#1a0f22"/>`;
    bridge += arch(tx - 44, 470, 34, 120, '#2b1a3a') + arch(tx + 10, 470, 34, 120, '#2b1a3a');
  }
  bridge += `<rect x="0" y="700" width="2200" height="16" fill="#1a0f22"/>`;
  bridge += `<path d="M0 560 Q250 700 440 392 M560 392 Q1000 690 1440 392 M1560 392 Q1900 690 2200 560" stroke="#1a0f22" stroke-width="5" fill="none"/>`;
  for (let x = 20; x < 2200; x += 40) {
    const segs = [[0, 440, 560, 392], [560, 1440, 392, 392], [1560, 2200, 392, 560]];
    for (const [a, b, ya, yb] of segs) if (x > a && x < b) {
      const t = (x - a) / (b - a);
      const yc = (1 - t) * (1 - t) * ya + 2 * (1 - t) * t * 690 + t * t * yb;
      bridge += `<path d="M${x} ${yc.toFixed(0)} V700" stroke="#1a0f22" stroke-width="1.5"/>`;
    }
  }
  for (let x = 30; x < 2200; x += 90) bridge += `<circle cx="${x}" cy="694" r="3" fill="#ffcf7a" class="twinkle" style="animation-delay:${(-r() * 3).toFixed(1)}s"/>`;

  // 3. ближний квартал с неоном
  const near = skyline(rng(13), { x1: W + 200, base: 900, hMin: 230, hMax: 470, wMin: 120, wMax: 240, gothic: 0.15 });
  let nearSvg = `<path d="${near.d}" fill="#140b18"/>` + windows(rng(14), near.builds, { base: 900, lit: 0.16, size: [10, 15], gap: [24, 30] });
  nearSvg += neon(380, 620, 'БАРЪ', '#ff5a6a', 30) + neon(1460, 560, 'КИНО', '#ffd27a', 28) + neon(2480, 600, 'ГАДАЛКА', '#c98aff', 26) + neon(3380, 640, 'ТАНЦЫ', '#ff5a6a', 28);

  // 4. улица: дома, отель, башня
  let main = '';
  main += facade(r, -20, 400, 380, G, { escape: true, lit: 0.3 });
  main += facade(r, 380, 430, 280, G, { tank: true, lit: 0.25, color: '#140b12' });
  main += facade(r, 810, 360, 440, G, { lit: 0.4, stoop: true });
  main += facade(r, 1170, 380, 320, G, { escape: true, color: '#150a11', lit: 0.3 });
  main += facade(r, 1550, 310, 400, G, { tank: true, lit: 0.35 });
  // витрина кондитерской
  main += `<rect x="840" y="800" width="300" height="140" fill="url(#win-warm)" opacity=".85"/><path d="M840 800 h300 l-20 -36 h-260 Z" fill="#5c0d16"/>`;
  for (let i = 0; i < 10; i++) main += `<path d="M${840 + i * 30} 800 l15 -36 h15 l-15 36 Z" fill="#efe3c4" opacity=".9"/>`;
  main += `<text class="plaque" x="990" y="890" font-size="26" text-anchor="middle" fill="#2a0a0c">ПРЯНИКИ · ЛЕДЕНЦЫ</text>`;

  // Гранд-отель «Полночь»
  const hx = 1880, hw = 860, ht = 300, cx = hx + hw / 2;
  main += glow(cx, 620, 620, 420, 'warm');
  main += `<path d="${cut([[hx, G], [hx, ht], [hx + hw, ht], [hx + hw, G]], r, 0.8)}" fill="#12070b"/>`;
  // мансарда со слуховыми окнами и купол со шпилем
  main += `<path d="${cut([[hx - 20, ht], [hx + 30, 196], [hx + hw - 30, 196], [hx + hw + 20, ht]], r, 0.8)}" fill="#0a0407"/>`;
  for (let i = 0; i < 6; i++) {
    const dx = hx + 70 + i * 132;
    if (Math.abs(dx + 25 - cx) < 90) continue;
    main += `<path d="M${dx - 6} 296 V236 L${dx + 25} 206 L${dx + 56} 236 V296 Z" fill="#0a0407"/>` + arch(dx + 8, 236, 34, 50, i % 2 ? 'url(#win-warm)' : '#1c1218');
    main += snowcap(r, dx - 8, 210, 66, 8);
  }
  main += `<path d="M${cx - 90} 196 V150 Q${cx - 90} 70 ${cx} 52 Q${cx + 90} 70 ${cx + 90} 150 V196 Z" fill="#0a0407"/>`;
  main += `<path d="M${cx - 4} 52 V-10 h8 V52 Z" fill="#0a0407"/><polygon points="${starPath(cx, -22, 18, 6)}" fill="#6e521c"/>`;
  main += arch(cx - 30, 110, 60, 80, 'url(#win-warm)');
  main += snowcap(r, hx + 26, 196, hw - 52, 12) + snowcap(r, cx - 86, 96, 172, 10);
  main += `<rect x="${hx - 14}" y="${ht - 4}" width="${hw + 28}" height="18" fill="#0a0407"/><rect x="${hx - 6}" y="${ht + 14}" width="${hw + 12}" height="4" fill="#6e521c"/>`;
  // горгульи на углах
  for (const [gx, f] of [[hx - 6, -1], [hx + hw + 6, 1]]) {
    main += `<path d="M${gx} ${ht + 4} l${24 * f} -18 l${10 * f} -26 l${8 * f} 18 l${26 * f} -22 l${-6 * f} 34 l${20 * f} 10 l${-30 * f} 8 Z" fill="#0a0407"/>`;
  }
  // окна этажей
  for (const fy of [330, 400]) {
    for (let wx = hx + 36; wx < hx + hw - 40; wx += 66) {
      if (fy === 400 && wx > cx - 190 && wx < cx + 160) continue;
      const on = r() < 0.55;
      main += arch(wx, fy, 30, 52, on ? 'url(#win-warm)' : '#1c1218', on && r() < 0.3 ? 'class="win"' : '');
    }
  }
  for (const fy of [500, 600, 700, 800]) {
    for (const wx of [hx + 40, hx + 106, hx + 172, hx + hw - 70, hx + hw - 136, hx + hw - 202]) {
      const on = r() < 0.5;
      main += arch(wx, fy, 30, 56, on ? 'url(#win-warm)' : '#1c1218');
    }
  }
  // большое бальное окно: ёлка и Звезда
  const bx = cx - 160, bw = 320, by = 434, bh = 306;
  main += glow(cx, 600, 300, 260, 'warm');
  main += `<path d="M${bx - 16} ${by + bh + 12} V${by + 100} A${bw * 0.62 + 10} ${bw * 0.62 + 10} 0 0 1 ${cx} ${by - 18} A${bw * 0.62 + 10} ${bw * 0.62 + 10} 0 0 1 ${bx + bw + 16} ${by + 100} V${by + bh + 12} Z" fill="url(#pg-gold)"/>`;
  main += arch(bx, by, bw, bh, 'url(#win-warm)');
  main += `<g class="glass">${paperTree(r, cx, by + bh - 6, 245, { star: true, lights: 30 })}</g>`;
  main += `<path d="M${cx} ${by + 6} V${by + bh} M${bx} ${by + 190} H${bx + bw} M${bx + 80} ${by + 40} V${by + bh} M${bx + bw - 80} ${by + 40} V${by + bh}" stroke="#2a1608" stroke-width="5" opacity=".9"/>`;
  main += `<rect x="${bx - 30}" y="${by + bh + 8}" width="${bw + 60}" height="14" fill="#0a0407"/>` + snowcap(r, bx - 30, by + bh + 8, bw + 60, 8);
  // гирлянда под карнизом
  main += garland(r, hx + 10, cx, ht + 24, 60) + garland(r, cx, hx + hw - 10, ht + 24, 60);
  // вход: козырёк-маркиза с лампочками и надписью
  main += `<rect x="${cx - 70}" y="800" width="140" height="160" fill="#2a1608"/><path d="M${cx - 60} 960 V812 H${cx + 60} V960" fill="url(#win-warm)" opacity=".75"/><path d="M${cx} 812 V960" stroke="#2a1608" stroke-width="6"/>`;
  main += `<path d="M${cx - 230} 790 L${cx - 200} 740 H${cx + 200} L${cx + 230} 790 Z" fill="#3a070d"/><rect x="${cx - 236}" y="786" width="472" height="14" fill="url(#brass)"/>`;
  for (let x = cx - 196; x <= cx + 196; x += 22) main += `<circle class="bulb" style="animation-delay:${(-r() * 2).toFixed(1)}s" cx="${x}" cy="746" r="4.5" fill="#ffe39a"/>`;
  main += `<text class="marquee" x="${cx}" y="778" text-anchor="middle" font-size="26">ОТЕЛЬ «ПОЛНОЧЬ»</text>`;
  main += lamp(cx - 150, G, 170) + lamp(cx + 160, G, 170);
  main += `<path d="M${cx - 80} ${G} L${cx - 110} ${G + 40} H${cx + 110} L${cx + 80} ${G} Z" fill="#5c0d16"/>`;

  // часовая башня
  const tx = 3080, tw = 200, clx = tx + tw / 2, cly = 330;
  main += `<path d="${cut([[tx, G], [tx, 210], [tx + tw, 210], [tx + tw, G]], r, 0.8)}" fill="#100810"/>`;
  main += `<path d="M${tx - 16} 214 H${tx + tw + 16} L${tx + tw - 10} 120 L${clx} -40 L${tx + 10} 120 Z" fill="#0a0507"/>`;
  main += arch(clx - 22, 130, 44, 70, '#1c1218') + snowcap(r, tx - 16, 214, tw + 32, 10);
  for (let fy = 460; fy < 900; fy += 120) main += arch(clx - 18, fy, 36, 70, r() < 0.5 ? 'url(#win-warm)' : '#1c1218');
  main += glow(clx, cly, 150, 150, 'warm');
  main += `<circle cx="${clx}" cy="${cly}" r="72" fill="#0a0507"/><circle cx="${clx}" cy="${cly}" r="64" fill="url(#pg-gold)"/><circle cx="${clx}" cy="${cly}" r="58" fill="#efe1bc"/>`;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    main += `<path d="M${(clx + Math.sin(a) * 46).toFixed(1)} ${(cly - Math.cos(a) * 46).toFixed(1)} L${(clx + Math.sin(a) * 54).toFixed(1)} ${(cly - Math.cos(a) * 54).toFixed(1)}" stroke="#2a1608" stroke-width="${i % 3 ? 2 : 4}"/>`;
  }
  main += `<g id="clock-hands"><path class="h" d="M${clx} ${cly + 6} V${cly - 30}" stroke="#1a0b06" stroke-width="7" stroke-linecap="round" style="transform-origin:${clx}px ${cly}px"/>
    <path class="m" d="M${clx} ${cly + 8} V${cly - 46}" stroke="#1a0b06" stroke-width="4" stroke-linecap="round" style="transform-origin:${clx}px ${cly}px"/><circle cx="${clx}" cy="${cly}" r="5" fill="#a3141f"/></g>`;

  main += facade(r, 2760, 300, 420, G, { escape: true, lit: 0.3 });
  main += facade(r, 3300, 400, 300, G, { tank: true, lit: 0.3, color: '#140a12' });
  main += facade(r, 3700, 520, 380, G, { escape: true, lit: 0.35 });
  // такси у тротуара
  main += `<g class="taxi"><path d="M1300 950 v-34 q4 -16 26 -18 l34 -30 h120 l40 30 q40 2 46 18 v34 Z" fill="#0a0507"/>
    <path d="M1372 896 l26 -24 h46 v24 Z M1452 896 v-24 h26 l30 24 Z" fill="url(#win-warm)" opacity=".7"/>
    <rect x="1414" y="858" width="44" height="14" fill="#ffd27a"/><circle cx="1350" cy="954" r="18" fill="${INK}"/><circle cx="1520" cy="954" r="18" fill="${INK}"/>
    ${glow(1572, 930, 120, 40, 'warm')}<circle cx="1566" cy="930" r="6" fill="#fff1c4"/></g>`;
  // мостовая и снег
  main += `<rect x="0" y="${G}" width="${W}" height="140" fill="#0b0609"/>`;
  main += `<path d="${cut([[0, G + 4], ...Array.from({ length: 70 }, (_, i) => [i * 62, G - 6 - r() * 16]), [W, G + 4], [W, G + 30], [0, G + 30]], r, 2)}" fill="${SNOW}" opacity=".92"/>`;

  // 5. передний план: решётка, голые ветви, фонари, сугробы
  const FW = 5200;
  let fg = '';
  for (let x = 0; x < FW; x += 1300) {
    for (let bx2 = x; bx2 < x + 520; bx2 += 30) fg += `<path d="M${bx2} 1080 V940 l-7 -4 l7 -22 l7 22 l-7 4" fill="${INK}" stroke="${INK}" stroke-width="5"/>`;
    fg += `<rect x="${x}" y="958" width="520" height="8" fill="${INK}"/><rect x="${x}" y="1030" width="520" height="8" fill="${INK}"/>`;
  }
  const branch = (x, y, a, len, w, d) => {
    if (d === 0 || len < 14) return '';
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    let s = `<path d="M${x.toFixed(0)} ${y.toFixed(0)} L${x2.toFixed(0)} ${y2.toFixed(0)}" stroke="${INK}" stroke-width="${w.toFixed(1)}" stroke-linecap="round"/>`;
    if (d < 3 && r() < 0.5) s += `<path d="M${(x2 - 6).toFixed(0)} ${(y2 - 2).toFixed(0)} h12" stroke="${SNOW}" stroke-width="3" opacity=".8"/>`;
    s += branch(x2, y2, a - 0.35 - r() * 0.3, len * 0.72, w * 0.66, d - 1);
    s += branch(x2, y2, a + 0.3 + r() * 0.35, len * 0.68, w * 0.62, d - 1);
    return s;
  };
  fg += branch(-30, 90, 0.35, 220, 26, 6) + branch(2640, -20, 1.9, 200, 22, 6) + branch(4600, 60, 2.6, 210, 24, 6);
  fg += lamp(980, 1080, 560) + lamp(2900, 1080, 580, 'cold') + lamp(4300, 1080, 560);
  fg += `<path d="${cut([[0, 1080], [0, 1020], ...Array.from({ length: 50 }, (_, i) => [i * 110, 1000 - r() * 34]), [FW, 1020], [FW, 1080]], r, 3)}" fill="${SNOW}"/>`;

  return mount('nightCity',
    layer(0.04, W, 1080, sky, { shadow: 0 }) +
    layer(0.15, W, 1080, farSvg, { shadow: 0.35, blur: 20 }) +
    layer(0.3, W, 1080, bridge, { shadow: 0.45, blur: 18 }) +
    layer(0.55, W, 1080, nearSvg, { shadow: 0.55 }) +
    layer(1, W, 1080, main, { shadow: 0.6, blur: 16, dy: 12 }) +
    layer(1.35, FW, 1080, fg, { shadow: 0.5, blur: 6, cls: 'fg' }));
}

// ─────────────────────────────── ЛОББИ «ПОЛНОЧИ» ───────────────────────────────
// Горячие точки в hotel.js совпадают с этими координатами (экран 1920×1080).
export function hotelLobby(state) {
  const r = rng(1902);
  const p = state?.player || {}, w = state?.world || {};
  const keyGone = w.takenBy?.goldkey || p.secrets?.goldkey || (p.items || []).includes('Золотой ключ');
  const shards = p.shards || 0;
  const X = -140, BW = 2200;

  // задний план: штоф, панели, окно с ночным городом, портрет основателя
  let back = `<g transform="translate(${-X} 0)">`;
  back += `<rect x="${X}" y="0" width="${BW}" height="1080" fill="url(#damask)"/>`;
  back += `<rect x="${X}" y="660" width="${BW}" height="200" fill="url(#mahog)"/><rect x="${X}" y="660" width="${BW}" height="6" fill="#6e521c"/>`;
  for (let x = X + 30; x < X + BW; x += 170) back += `<rect x="${x}" y="690" width="140" height="140" fill="none" stroke="#6e521c" stroke-width="2" opacity=".6"/>`;
  // окно за ёлкой
  back += `<path d="M1500 640 V250 A140 140 0 0 1 1780 250 V640 Z" fill="url(#win-night)"/>`;
  const out = skyline(rng(41), { x0: 1500, x1: 1790, base: 640, hMin: 60, hMax: 200, wMin: 30, wMax: 70, gothic: 0.4 });
  back += `<clipPath id="lobwin"><path d="M1500 640 V250 A140 140 0 0 1 1780 250 V640 Z"/></clipPath><g clip-path="url(#lobwin)">${paperMoon(1700, 240, 34, false)}<path d="${out.d}" fill="#0b1024"/>${windows(rng(42), out.builds, { base: 640, lit: 0.3, size: [5, 7], gap: [12, 14] })}</g>`;
  back += `<path d="M1500 640 V250 A140 140 0 0 1 1780 250 V640 Z M1640 112 V640 M1500 420 H1780" stroke="#6e521c" stroke-width="10" fill="none"/>`;
  back += glow(1640, 380, 260, 300, 'cold');
  // портрет основателя-скелета над дверью
  back += `<g transform="translate(0 -40)"><rect x="1150" y="120" width="200" height="230" fill="url(#pg-gold)"/><rect x="1166" y="136" width="168" height="198" fill="#1b0c0e"/>
    <circle cx="1250" cy="214" r="38" fill="#d9ccae"/><circle cx="1236" cy="210" r="9" fill="#1b0c0e"/><circle cx="1264" cy="210" r="9" fill="#1b0c0e"/><path d="M1244 234 h12 M1250 222 l-4 8 h8 Z" stroke="#1b0c0e" stroke-width="3" fill="#1b0c0e"/>
    <path d="M1196 334 Q1206 270 1250 262 Q1294 270 1304 334 Z" fill="#0a0508"/><path d="M1238 266 L1250 300 L1262 266" fill="#a3141f"/>
    <rect x="1150" y="352" width="200" height="22" fill="url(#brass)"/><text class="plaque dark" x="1250" y="368" font-size="13" text-anchor="middle" style="letter-spacing:1px">ОСНОВАТЕЛЬ · 1902</text></g>`;
  back += '</g>';

  // средний план: колонны, люстра, лифт, ключница, портье, дверь, ёлка
  let mid = `<g transform="translate(${-X} 0)">`;
  for (const cx of [470, 1110]) {
    mid += `<rect x="${cx - 34}" y="120" width="68" height="740" fill="url(#marble)"/><rect x="${cx - 46}" y="96" width="92" height="30" fill="url(#brass)"/><rect x="${cx - 46}" y="836" width="92" height="26" fill="url(#brass)"/>`;
    for (let i = 0; i < 3; i++) mid += `<path d="M${cx - 30 + i * 22} 140 V840" stroke="#000" stroke-width="2" opacity=".35"/>`;
  }
  // люстра
  mid += `<g class="chand" style="transform-origin:960px 0">${glow(960, 150, 420, 260, 'warm', 'lampglow')}<path d="M960 0 V70" stroke="url(#brass)" stroke-width="5"/>
    <path d="M840 120 Q960 200 1080 120 L1060 150 Q960 215 860 150 Z" fill="url(#brass)"/><path d="M900 90 Q960 130 1020 90 L1010 104 Q960 140 910 104 Z" fill="url(#brass)"/>`;
  for (const [x, y] of [[850, 112], [900, 128], [960, 134], [1020, 128], [1070, 112], [920, 84], [1000, 84]]) {
    mid += `<rect x="${x - 4}" y="${y - 22}" width="8" height="22" fill="#efe3c4"/><path class="flame" d="M${x} ${y - 40} q7 12 0 18 q-7 -6 0 -18 Z" fill="#ffd27a"/>`;
  }
  for (let i = 0; i < 9; i++) mid += `<path d="M${870 + i * 22} 150 l0 ${24 + (i % 3) * 10}" stroke="#e8dcc0" stroke-width="1.5" opacity=".6"/><circle cx="${870 + i * 22}" cy="${176 + (i % 3) * 10}" r="3.5" fill="#f4ead0" opacity=".85"/>`;
  mid += '</g></g>';
  // лифт: латунная клетка, веер-указатель этажей
  mid += `<g transform="translate(${-X} 0)">
    <rect x="110" y="300" width="290" height="540" fill="url(#brass)"/><rect x="124" y="380" width="262" height="460" fill="#0e0907"/>
    ${glow(255, 560, 120, 200, 'warm')}
    <path d="M124 380 H386" stroke="#5e4415" stroke-width="4"/>`;
  for (let i = 0; i < 10; i++) mid += `<path d="M${124 + i * 26.2} 380 l13 230 l-13 230" stroke="#c9a24a" stroke-width="3" fill="none" opacity=".75"/>`;
  mid += `<path d="M150 350 A105 105 0 0 1 360 350" stroke="#0e0907" stroke-width="30" fill="none"/>`;
  for (let i = 0; i <= 6; i++) { const a = Math.PI + (i / 6) * Math.PI; mid += `<circle cx="${(255 + Math.cos(a) * 105).toFixed(0)}" cy="${(350 + Math.sin(a) * 105).toFixed(0)}" r="4" fill="${i === 6 ? '#ff5a4a' : '#c9a24a'}"/>`; }
  mid += `<path d="M255 350 L${shards >= 2 ? 360 : 180} ${shards >= 2 ? 350 : 300}" stroke="#a3141f" stroke-width="5" stroke-linecap="round" class="needle"/><circle cx="255" cy="350" r="9" fill="url(#brass)"/>`;
  mid += `<rect x="150" y="262" width="210" height="34" fill="#170a08" stroke="#6e521c" stroke-width="2"/><text class="plaque" x="255" y="286" font-size="20" text-anchor="middle">НА КРЫШУ</text>`;
  // панель с гнёздами для двух осколков
  mid += `<rect x="404" y="520" width="40" height="110" fill="#170a08" stroke="#6e521c" stroke-width="2"/>`;
  for (let i = 0; i < 2; i++) {
    const on = shards > i;
    mid += `${on ? glow(424, 552 + i * 46, 40, 40, 'star', 'twinkle') : ''}<polygon points="${starPath(424, 552 + i * 46, 13, 4)}" fill="${on ? '#ffd86b' : 'none'}" stroke="#c9a24a" stroke-width="2"/>`;
  }
  mid += '</g>';
  // ключница
  mid += `<g transform="translate(${-X} 0)"><rect x="540" y="150" width="460" height="210" fill="url(#mahog)" stroke="url(#brass)" stroke-width="8"/>
    <text class="plaque" x="770" y="140" font-size="22" text-anchor="middle">КЛЮЧИ ОТЪ НОМЕРОВЪ</text>`;
  for (let row = 0; row < 3; row++) for (let c = 0; c < 8; c++) {
    const kx = 584 + c * 53, ky = 176 + row * 62;
    const gold = row === 1 && c === 5;
    mid += `<circle cx="${kx}" cy="${ky}" r="4" fill="#c9a24a"/>`;
    if ((gold && keyGone) || (row === 2 && c === 2) || (row === 0 && c === 6)) continue;
    const col = gold ? '#ffd86b' : '#8f7a52';
    mid += `<g${gold ? ' class="glint"' : ''}><path d="M${kx} ${ky + 4} v28 m0 -6 h8 m-8 -6 h6" stroke="${col}" stroke-width="${gold ? 5 : 3}" fill="none"/><circle cx="${kx}" cy="${ky + 40}" r="${gold ? 9 : 6}" fill="none" stroke="${col}" stroke-width="${gold ? 4 : 2}"/></g>`;
    if (gold) mid += glow(kx, ky + 26, 36, 36, 'star', 'twinkle');
  }
  // портье и стойка
  mid += `<image href="assets/chars/porter.webp" x="638" y="318" width="322" height="343" class="porter"/>`;
  mid += `<rect x="500" y="650" width="580" height="210" fill="url(#mahog)"/><rect x="486" y="632" width="608" height="26" fill="url(#brass)"/>
    <rect x="540" y="690" width="500" height="130" fill="none" stroke="#6e521c" stroke-width="3"/><rect x="552" y="702" width="476" height="106" fill="none" stroke="#6e521c" stroke-width="1"/>
    <rect x="680" y="735" width="220" height="40" fill="#170a08" stroke="url(#brass)" stroke-width="3"/><text class="plaque" x="790" y="764" font-size="24" text-anchor="middle">ПОРТЬЕ</text>
    <path d="M560 632 l20 -30 h90 l-10 30 Z" fill="#e6d6b2"/><path d="M615 604 v26" stroke="#8a6a3a"/>
    <rect x="955" y="560" width="10" height="72" fill="url(#brass)"/><path d="M925 568 h70 l-14 -40 h-42 Z" fill="#14402a"/>${glow(960, 600, 90, 50, 'warm')}
    <path d="M1030 632 a22 22 0 0 1 44 0 Z" fill="url(#brass)"/><rect x="1048" y="600" width="8" height="12" fill="#c9a24a"/>`;
  mid += '</g>';
  // вращающаяся дверь
  mid += `<g transform="translate(${-X} 0)"><rect x="1150" y="410" width="200" height="440" fill="url(#brass)"/><rect x="1164" y="424" width="172" height="426" fill="url(#win-night)"/>`;
  for (let i = 0; i < 14; i++) mid += `<circle cx="${(1170 + r() * 160).toFixed(0)}" cy="${(430 + r() * 400).toFixed(0)}" r="${(1 + r() * 2).toFixed(1)}" fill="#fff" opacity=".7"/>`;
  mid += `<path d="M1250 424 V850 M1164 424 L1336 850 M1336 424 L1164 850" stroke="url(#brass)" stroke-width="6" opacity=".9"/><rect x="1150" y="396" width="200" height="22" fill="url(#brass)"/>
    <rect x="1170" y="372" width="160" height="26" fill="#170a08"/><text class="neon small" x="1250" y="393" font-size="20" fill="#ff6b7a" text-anchor="middle">ВЫХОДЪ</text>`;
  mid += '</g>';
  // ёлка без Звезды
  mid += `<g transform="translate(${-X} 0)">${glow(1640, 600, 260, 280, 'warm')}${paperTree(r, 1640, 850, 560, { star: false, lights: 46 })}`;
  for (const [x, wdt, h, c] of [[1520, 70, 50, '#5c0d16'], [1600, 56, 38, '#14402a'], [1700, 80, 56, '#6e521c'], [1770, 50, 34, '#5c0d16']]) {
    mid += `<rect x="${x}" y="${880 - h}" width="${wdt}" height="${h}" fill="${c}"/><rect x="${x + wdt / 2 - 4}" y="${880 - h}" width="8" height="${h}" fill="#c9a24a"/><path d="M${x + wdt / 2} ${880 - h} q-14 -14 -18 0 M${x + wdt / 2} ${880 - h} q14 -14 18 0" stroke="#c9a24a" stroke-width="3" fill="none"/>`;
  }
  mid += '</g>';

  // пол и передний план
  let front = `<g transform="translate(${-X} 0)">`;
  front += `<path d="M${X} 860 H${X + BW} V1080 H${X} Z" fill="url(#checker)"/><path d="M${X} 860 H${X + BW} V1080 H${X} Z" fill="#000" opacity=".35"/>`;
  front += `<path d="M560 880 H1040 L1130 1000 H470 Z" fill="#4a0a12"/><path d="M580 892 H1020 L1100 988 H500 Z" fill="none" stroke="#c9a24a" stroke-width="3" opacity=".7"/>`;
  front += `<rect x="${X}" y="852" width="${BW}" height="10" fill="#6e521c"/>`;
  // пальма в кадке слева
  front += `<path d="M10 1000 L0 900 H120 L110 1000 Z" fill="#3a1410"/><rect x="-6" y="894" width="132" height="14" fill="url(#brass)"/>`;
  for (let i = 0; i < 7; i++) {
    const a = -2.6 + i * 0.36;
    const ex = 60 + Math.cos(a) * 240, ey = 760 + Math.sin(a) * 150;
    front += `<path d="M60 900 Q${(60 + Math.cos(a) * 90).toFixed(0)} ${(700 + Math.sin(a) * 80).toFixed(0)} ${ex.toFixed(0)} ${ey.toFixed(0)}" stroke="#06100b" stroke-width="${10 - i % 3}" fill="none"/>`;
  }
  // напольный канделябр справа
  front += `<g class="flick">${glow(1860, 560, 130, 160, 'warm')}</g><path d="M1830 1000 L1850 940 V640 H1870 V940 L1890 1000 Z" fill="${INK}"/><path d="M1800 640 Q1860 680 1920 640" stroke="${INK}" stroke-width="8" fill="none"/>`;
  for (const x of [1800, 1860, 1920]) front += `<rect x="${x - 6}" y="590" width="12" height="46" fill="#e8dcc0"/><path class="flame" d="M${x} 560 q9 16 0 28 q-9 -12 0 -28 Z" fill="#ffd27a"/>`;
  front += '</g>';

  return mount('hotelLobby',
    layer(0.6, BW, 1080, back, { shadow: 0, left: X }) +
    layer(1, BW, 1080, mid, { shadow: 0.6, blur: 18, dy: 14, left: X }) +
    layer(1.15, BW, 1080, front, { shadow: 0.5, blur: 10, left: X }));
}

// ─────────────────────────────── ДЕПО ДЕДА МОРОЗА ───────────────────────────────
// Ночное депо под стеклянным готическим сводом: паровоз в инее, часы, стена улик с красными нитями.
export function depot(state) {
  const r = rng(1225);
  const X = -140, BW = 2200;
  const p = state?.player || {}, w = state?.world || {};
  const arrived = w.phase === 'vip' || w.phase === 'finale' || p.trainShown;

  // свод из стекла и железа
  let back = `<g transform="translate(${-X} 0)">`;
  back += `<rect x="${X}" y="0" width="${BW}" height="1080" fill="#0a0a14"/>`;
  back += `<rect x="${X}" y="0" width="${BW}" height="640" fill="url(#win-night)" opacity=".55"/>`;
  for (let i = 0; i < 70; i++) back += `<circle cx="${(X + r() * BW).toFixed(0)}" cy="${(r() * 560).toFixed(0)}" r="${(0.8 + r() * 1.4).toFixed(1)}" fill="#e8e6f0" opacity="${(0.3 + r() * 0.5).toFixed(2)}"/>`;
  back += glow(960, 180, 520, 260, 'cold');
  for (let i = -1; i < 7; i++) {
    const ax = i * 320;
    back += `<path d="M${ax} 700 V300 Q${ax} 40 ${ax + 160} -20 Q${ax + 320} 40 ${ax + 320} 300 V700" stroke="#05060c" stroke-width="22" fill="none"/>`;
    back += `<path d="M${ax + 40} 700 V320 Q${ax + 40} 90 ${ax + 160} 40 Q${ax + 280} 90 ${ax + 280} 320 V700" stroke="#05060c" stroke-width="6" fill="none"/>`;
    for (let y = 120; y < 640; y += 80) back += `<path d="M${ax + 10} ${y} H${ax + 310}" stroke="#05060c" stroke-width="4"/>`;
    back += `<path d="M${ax + 160} -20 V700" stroke="#05060c" stroke-width="5"/>`;
  }
  back += `<rect x="${X}" y="640" width="${BW}" height="440" fill="#120c10"/>`;
  for (let y = 650; y < 860; y += 26) for (let x = X + ((y / 26) % 2) * 30; x < X + BW; x += 60) back += `<rect x="${x}" y="${y}" width="56" height="22" fill="#1b1015"/>`;
  // вокзальные часы
  back += `<g transform="translate(960 150)">${glow(0, 0, 130, 130, 'warm')}<circle r="86" fill="#05060c"/><circle r="76" fill="url(#pg-gold)"/><circle r="70" fill="#efe1bc"/>`;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; back += `<path d="M${(Math.sin(a) * 56).toFixed(1)} ${(-Math.cos(a) * 56).toFixed(1)} L${(Math.sin(a) * 64).toFixed(1)} ${(-Math.cos(a) * 64).toFixed(1)}" stroke="#2a1608" stroke-width="${i % 3 ? 2 : 4}"/>`; }
  back += `<path d="M0 0 L${(Math.sin(-0.17 * Math.PI) * 30).toFixed(1)} ${(-Math.cos(-0.17 * Math.PI) * 30).toFixed(1)}" stroke="#1a0b06" stroke-width="6" stroke-linecap="round"/>
    <path d="M0 0 L${(Math.sin(0.67 * Math.PI) * 50).toFixed(1)} ${(-Math.cos(0.67 * Math.PI) * 50).toFixed(1)}" stroke="#1a0b06" stroke-width="3.5" stroke-linecap="round"/><circle r="5" fill="#a3141f"/>
    <rect x="-130" y="96" width="260" height="34" fill="#170a08" stroke="#6e521c" stroke-width="2"/><text class="plaque" x="0" y="121" font-size="20" text-anchor="middle">ДЕПО «СЕВЕРЪ»</text></g>`;
  back += '</g>';

  // паровоз, Дед Мороз, стена улик
  let mid = `<g transform="translate(${-X} 0)">`;
  // клубы пара
  mid += `<g class="steam">${[0, 1, 2, 3, 4].map(i => `<circle cx="${560 - i * 40}" cy="${300 - i * 55}" r="${50 + i * 22}" fill="#d8d6e0" opacity="${(0.35 - i * 0.05).toFixed(2)}" style="animation-delay:${-i * 0.8}s"/>`).join('')}</g>`;
  // паровоз (вид сбоку, морда вправо)
  mid += `${glow(930, 600, 240, 140, 'warm', 'flick')}
    <path d="M-160 860 V470 H120 V400 H330 V470 H760 Q880 470 880 590 V760 H-160 Z" fill="#0c0a10"/>
    <rect x="160" y="420" width="140" height="120" fill="url(#win-warm)" opacity=".8"/><path d="M230 420 V540 M160 480 H300" stroke="#0c0a10" stroke-width="6"/>
    <path d="M520 470 V370 H600 V470 Z" fill="#0c0a10"/><path d="M505 370 H615 L600 340 H520 Z" fill="#0c0a10"/>
    <path d="M420 470 Q460 420 500 470 Z" fill="#a3141f"/>
    <rect x="340" y="560" width="500" height="22" fill="#a3141f"/><rect x="340" y="600" width="500" height="6" fill="#6e521c"/>
    <circle cx="880" cy="580" r="34" fill="#fff1c4"/>${glow(900, 580, 260, 90, 'warm')}
    <path d="M880 760 L960 860 H760 Z" fill="#0c0a10"/>`;
  for (const [cx, rr] of [[40, 70], [230, 70], [470, 96], [700, 96]]) {
    mid += `<circle cx="${cx}" cy="${860 - rr}" r="${rr}" fill="#5c0d16"/><circle cx="${cx}" cy="${860 - rr}" r="${rr - 12}" fill="#0c0a10"/><circle cx="${cx}" cy="${860 - rr}" r="12" fill="#c9a24a"/>`;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; mid += `<path d="M${cx} ${860 - rr} l${(Math.cos(a) * (rr - 14)).toFixed(1)} ${(Math.sin(a) * (rr - 14)).toFixed(1)}" stroke="#5c0d16" stroke-width="5"/>`; }
  }
  mid += `<path d="M40 790 H700" stroke="#c9a24a" stroke-width="8"/>`;
  mid += snowcap(r, -160, 470, 290, 10) + snowcap(r, 330, 470, 430, 10) + snowcap(r, 110, 400, 230, 10);
  // иней на котле
  for (let i = 0; i < 30; i++) mid += `<circle cx="${(340 + r() * 520).toFixed(0)}" cy="${(480 + r() * 260).toFixed(0)}" r="${(1 + r() * 2.4).toFixed(1)}" fill="#dfe6f5" opacity=".6"/>`;
  // Дед Мороз на перроне (появляется, когда поезд прибыл)
  if (arrived) mid += `${glow(1110, 560, 220, 240, 'cold')}<defs><linearGradient id="santa-fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".8" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="santa-m" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#santa-fade)"/></mask></defs><image href="assets/chars/santa.webp" x="858" y="381" width="433" height="401" class="santa-npc" mask="url(#santa-m)"/>`;
  else mid += `<text class="plaque" x="1100" y="640" font-size="26" text-anchor="middle" opacity=".7">ПЕРРОНЪ ПУСТЪ</text>`;
  // стена улик
  const suspects = [p.name, ...Object.values(w.rivals || {}).map(x => x.name)].filter(Boolean).slice(0, 6);
  const wx = 1390, wy = 220, ww = 440, wh = 470;
  mid += `<rect x="${wx - 16}" y="${wy - 16}" width="${ww + 32}" height="${wh + 32}" fill="url(#mahog)"/><rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" fill="#6a4a2e"/>`;
  for (let i = 0; i < 160; i++) mid += `<circle cx="${(wx + r() * ww).toFixed(0)}" cy="${(wy + r() * wh).toFixed(0)}" r="1.4" fill="#3e2a18" opacity=".6"/>`;
  const cx = wx + ww / 2, cy = wy + wh / 2;
  const pins = suspects.map((n, i) => { const a = (i / Math.max(1, suspects.length)) * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(a) * 160, cy + Math.sin(a) * 160, n]; });
  for (const [x, y] of pins) mid += `<path d="M${cx} ${cy} L${x.toFixed(0)} ${y.toFixed(0)}" stroke="#c8141f" stroke-width="2.5"/>`;
  mid += `<rect x="${cx - 54}" y="${cy - 54}" width="108" height="108" fill="#e9dcbc" transform="rotate(-4 ${cx} ${cy})"/><polygon points="${starPath(cx, cy - 6, 34, 11)}" fill="none" stroke="#6e521c" stroke-width="3" stroke-dasharray="4 4"/><text x="${cx}" y="${cy + 42}" font-size="15" text-anchor="middle" fill="#5c0d16" style="font-family:var(--hand)">где Звезда?</text>`;
  pins.forEach(([x, y, n], i) => {
    mid += `<g transform="rotate(${((i % 2 ? 1 : -1) * (2 + r() * 4)).toFixed(1)} ${x.toFixed(0)} ${y.toFixed(0)})"><rect x="${(x - 70).toFixed(0)}" y="${(y - 26).toFixed(0)}" width="140" height="52" fill="#efe3c4"/><text x="${x.toFixed(0)}" y="${(y + 7).toFixed(0)}" font-size="19" text-anchor="middle" fill="#2a1a12" style="font-family:var(--hand)">${esc(n)}</text></g><circle cx="${x.toFixed(0)}" cy="${(y - 24).toFixed(0)}" r="6" fill="#a3141f"/>`;
  });
  mid += `<rect x="${wx + 120}" y="${wy - 56}" width="200" height="30" fill="#170a08" stroke="#6e521c" stroke-width="2"/><text class="plaque" x="${wx + 220}" y="${wy - 34}" font-size="18" text-anchor="middle">СТЕНА УЛИКЪ</text>`;
  mid += '</g>';

  // перрон
  let front = `<g transform="translate(${-X} 0)">`;
  front += `<path d="M${X} 860 H${X + BW} V1080 H${X} Z" fill="#1a1416"/><rect x="${X}" y="852" width="${BW}" height="16" fill="#c9a24a" opacity=".7"/>`;
  for (let x = X; x < X + BW; x += 120) front += `<path d="M${x} 868 V1080" stroke="#0f0a0c" stroke-width="3"/>`;
  front += `<path d="${cut([[X, 1080], [X, 900], ...Array.from({ length: 24 }, (_, i) => [X + i * 100, 880 + r() * 30]), [X + BW, 900], [X + BW, 1080]], r, 3)}" fill="${SNOW}" opacity=".5"/>`;
  front += lamp(-40, 1080, 560) + lamp(1900, 1080, 560, 'cold');
  front += '</g>';

  return mount('depot',
    layer(0.6, BW, 1080, back, { shadow: 0, left: X }) +
    layer(1, BW, 1080, mid, { shadow: 0.6, blur: 18, dy: 14, left: X }) +
    layer(1.15, BW, 1080, front, { shadow: 0.4, blur: 10, left: X }));
}

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }

export { mount, snowcap, arch, fireEscape, facade, neon, hangingStar, paperMoon, cloud, esc, INK, SNOW };
