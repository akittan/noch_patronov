// Инструменты «вырезной бумаги»: силуэты с неровным краем, слои с тенью, окна со светом.
// Всё рисуется строками SVG — быстро и одинаково у всех игроков (детерминированный рандом).

export function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

// Неровный край, как у вырезанной ножницами бумаги
export function cut(points, r, amp = 1.6) {
  return 'M' + points.map(([x, y]) => `${(x + (r() - 0.5) * amp * 2).toFixed(1)} ${(y + (r() - 0.5) * amp * 2).toFixed(1)}`).join(' L') + ' Z';
}

// Слой декорации: картонка на своей глубине, с тенью на соседнюю
export function layer(depth, w, h, body, { shadow = 0.55, blur = 14, dy = 10, cls = '', left = 0 } = {}) {
  const f = (shadow ? `filter:drop-shadow(0 ${dy}px ${blur}px rgba(0,0,0,${shadow}));` : '') + (left ? `left:${left}px;` : '');
  return `<svg class="cn-layer ${cls}" data-depth="${depth}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="${f}">${body}</svg>`;
}

// Силуэт города одной линией: крыши, шпили, луковки, баки, трубы
export function skyline(r, { x0 = -200, x1, base, hMin, hMax, wMin = 90, wMax = 230, gothic = 0.25 }) {
  const pts = [[x0, base + 600]];
  const builds = [];
  let x = x0;
  while (x < x1) {
    const w = wMin + r() * (wMax - wMin);
    const h = hMin + r() * (hMax - hMin);
    const top = base - h;
    pts.push([x, top]);
    const kind = r();
    if (kind < gothic * 0.5) { // готический шпиль
      pts.push([x + w * 0.3, top], [x + w * 0.42, top - 40], [x + w * 0.5, top - 120 - r() * 120], [x + w * 0.58, top - 40], [x + w * 0.7, top]);
    } else if (kind < gothic) { // луковка с иглой
      const cx = x + w / 2, rw = w * 0.22;
      pts.push([cx - rw, top], [cx - rw * 1.2, top - 30], [cx - rw * 0.6, top - 62], [cx, top - 80], [cx, top - 130], [cx, top - 80], [cx + rw * 0.6, top - 62], [cx + rw * 1.2, top - 30], [cx + rw, top]);
    } else if (kind < gothic + 0.15) { // ступенчатая крыша
      pts.push([x + w * 0.15, top], [x + w * 0.15, top - 30], [x + w * 0.35, top - 30], [x + w * 0.35, top - 60], [x + w * 0.65, top - 60], [x + w * 0.65, top - 30], [x + w * 0.85, top - 30], [x + w * 0.85, top]);
    } else if (kind < gothic + 0.3) { // бак для воды на ножках
      const tx = x + w * (0.25 + r() * 0.4);
      pts.push([tx, top], [tx, top - 14], [tx + 4, top - 14], [tx + 4, top - 18], [tx - 4, top - 22], [tx + 2, top - 48], [tx + 17, top - 58], [tx + 32, top - 48], [tx + 38, top - 22], [tx + 30, top - 18], [tx + 30, top - 14], [tx + 34, top - 14], [tx + 34, top]);
    } else if (kind < gothic + 0.45) { // двускатная с трубой
      pts.push([x + w * 0.5, top - w * 0.3], [x + w * 0.72, top - w * 0.3 + w * 0.13], [x + w * 0.72, top - w * 0.3 - 20], [x + w * 0.8, top - w * 0.3 - 20], [x + w * 0.8, top - w * 0.3 + w * 0.18]);
    }
    pts.push([x + w, top]);
    builds.push({ x, w, top });
    x += w + r() * 14;
  }
  pts.push([x, base + 600]);
  return { d: cut(pts, r, 1.4), builds };
}

// Окна в силуэте: тёплые, некоторые с силуэтом жильца
export function windows(r, builds, { lit = 0.18, color = '#f2b35c', base, size = [10, 16], gap = [24, 32], glow = true }) {
  let out = '';
  for (const b of builds) {
    for (let wy = b.top + 26; wy < base - 20; wy += gap[1]) {
      for (let wx = b.x + 14; wx < b.x + b.w - 18; wx += gap[0]) {
        if (r() > lit) continue;
        const c = r() < 0.12 ? '#ff7a4a' : color;
        out += `<rect x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="${size[0]}" height="${size[1]}" fill="${c}" opacity="${(0.55 + r() * 0.45).toFixed(2)}"${glow && r() < 0.3 ? ' class="win"' : ''}/>`;
      }
    }
  }
  return out;
}

export function glowDefs() {
  return `<defs>
    <radialGradient id="pg-warm"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".6"/><stop offset=".4" stop-color="#ff9a3a" stop-opacity=".18"/><stop offset="1" stop-color="#ff9a3a" stop-opacity="0"/></radialGradient>
    <radialGradient id="pg-cold"><stop offset="0" stop-color="#d8e2ff" stop-opacity=".55"/><stop offset=".5" stop-color="#8fa2d8" stop-opacity=".12"/><stop offset="1" stop-color="#8fa2d8" stop-opacity="0"/></radialGradient>
    <radialGradient id="pg-red"><stop offset="0" stop-color="#ff4a5a" stop-opacity=".55"/><stop offset="1" stop-color="#ff4a5a" stop-opacity="0"/></radialGradient>
    <radialGradient id="pg-star"><stop offset="0" stop-color="#fff4c0" stop-opacity=".95"/><stop offset=".3" stop-color="#ffd86b" stop-opacity=".4"/><stop offset="1" stop-color="#ffd86b" stop-opacity="0"/></radialGradient>
    <linearGradient id="pg-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2c27a"/><stop offset=".5" stop-color="#a7802f"/><stop offset="1" stop-color="#5e4415"/></linearGradient>
  </defs>`;
}

export const glow = (x, y, rx, ry, kind = 'warm', cls = '') => `<ellipse class="${cls}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry ?? rx}" fill="url(#pg-${kind})"/>`;

// Восьмиконечная Звезда
export function starPath(cx, cy, R, r) {
  const p = [];
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 8;
    const rad = i % 2 ? r : (i % 4 === 0 ? R : R * 0.62);
    p.push(`${(cx + Math.cos(a) * rad).toFixed(1)},${(cy + Math.sin(a) * rad).toFixed(1)}`);
  }
  return p.join(' ');
}

// Бумажная ёлка ярусами с гирляндой
export function paperTree(r, cx, base, h, { star = false, lights = 24, color = ['#0f2a1c', '#143523'] } = {}) {
  let out = `<g class="ptree">`;
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const w = h * (0.66 - i * 0.11);
    const ty = base - i * h * 0.17;
    const pts = [];
    const teeth = 7 - i;
    pts.push([cx - w / 2, ty]);
    for (let t = 1; t < teeth; t++) pts.push([cx - w / 2 + (w / teeth) * t, ty - 10 - r() * 8], [cx - w / 2 + (w / teeth) * t + 4, ty]);
    pts.push([cx + w / 2, ty], [cx, ty - h * 0.34]);
    out += `<path d="${cut(pts, r, 1.2)}" fill="${color[i % 2]}"/>`;
  }
  out += `<rect x="${cx - 12}" y="${base}" width="24" height="30" fill="#2a160c"/>`;
  // гирлянда дугами
  for (let i = 1; i < 4; i++) {
    const y = base - i * h * 0.19, w = h * (0.5 - i * 0.1);
    out += `<path d="M${cx - w / 2} ${y - 20} Q${cx} ${y + 16} ${cx + w / 2} ${y - 30}" stroke="#c9a24a" stroke-width="2" fill="none" opacity=".7"/>`;
  }
  for (let i = 0; i < lights; i++) {
    const ty = base - r() * h * 0.78;
    const span = ((ty - (base - h * 0.95)) / h) * h * 0.3;
    const c = ['#ff5a4a', '#ffd27a', '#f4ead0', '#e0a63a'][i % 4];
    out += `<circle class="bulb" style="animation-delay:${(-r() * 3).toFixed(2)}s" cx="${(cx + (r() * 2 - 1) * span).toFixed(1)}" cy="${ty.toFixed(1)}" r="${(4 + r() * 3).toFixed(1)}" fill="${c}"/>`;
  }
  if (star) {
    const sy = base - h * 0.98;
    out += `<g id="the-star">${glow(cx, sy, 110, 110, 'star')}<polygon points="${starPath(cx, sy, 46, 14)}" fill="#ffd86b" stroke="#fff3c4" stroke-width="2"/></g>`;
  } else {
    const sy = base - h * 0.98;
    out += `<polygon class="ghost-star" points="${starPath(cx, sy, 40, 12)}" fill="none" stroke="#ffd86b" stroke-width="2" stroke-dasharray="5 6"/>`;
  }
  return out + '</g>';
}

// Фонарь на столбе
export function lamp(x, base, h = 330, kind = 'warm') {
  return `${glow(x, base - h + 20, 150, 150, kind, 'lampglow')}
    <path d="M${x - 5} ${base} V${base - h + 40} M${x - 5} ${base - h + 60} q-40 -6 -40 -40" stroke="#050306" stroke-width="10" fill="none"/>
    <path d="M${x - 24} ${base - h + 4} h38 l-6 44 h-26 Z" fill="#ffd98a" class="lampbox"/>
    <path d="M${x - 30} ${base - h + 4} h50 l-25 -22 Z" fill="#050306"/>`;
}

// Гирлянда-фестон с лампочками
export function garland(r, x1, x2, y, sag) {
  let out = `<path d="M${x1} ${y} Q${(x1 + x2) / 2} ${y + sag} ${x2} ${y}" stroke="#0a0608" stroke-width="3" fill="none"/>`;
  const colors = ['#ff5a4a', '#ffd27a', '#f4ead0', '#e0a63a'];
  for (let t = 0.05; t < 1; t += 0.065) {
    const px = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * (x1 + x2) / 2 + t * t * x2;
    const py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * (y + sag) + t * t * y;
    out += `<circle class="bulb" style="animation-delay:${(-r() * 3).toFixed(2)}s" cx="${px.toFixed(1)}" cy="${(py + 7).toFixed(1)}" r="6" fill="${colors[Math.floor(r() * 4)]}"/>`;
  }
  return out;
}
