// Декорации второй половины ночи: Улица Вывесок, крыши «Полночи», подвал ломбарда.
// Та же техника вырезной бумаги: слои на своей глубине, тёплые окна, неон, снег.
import { rng, cut, layer, skyline, windows, glow, starPath, lamp, garland } from './paper.js';
import { mount, snowcap, arch, facade, neon, hangingStar, paperMoon, cloud, esc, INK, SNOW } from './sets.js';

const X = -140, BW = 2200;
const has = (p, it) => (p.items || []).includes(it);

// ─────────────────────────────── УЛИЦА ВЫВЕСОК ───────────────────────────────
export function signStreet(state) {
  const r = rng(1931);
  const p = state?.player || {}, w = state?.world || {};
  const solved = !!p.signSolved;
  const carrotGone = w.takenBy?.carrot || p.secrets?.carrot;
  const rnd = p.rnd?.street;

  // 0. небо, луна, дальний город
  let sky = `<g transform="translate(${-X} 0)"><rect x="${X}" width="${BW}" height="1080" fill="url(#sk-night)"/>`;
  for (let i = 0; i < 110; i++) sky += `<circle cx="${(X + r() * BW).toFixed(0)}" cy="${(r() * 420).toFixed(0)}" r="${(0.6 + r() * 1.5).toFixed(1)}" fill="#f3ead6" opacity="${(0.25 + r() * 0.6).toFixed(2)}"${r() < 0.1 ? ' class="twinkle"' : ''}/>`;
  sky += paperMoon(1530, 150, 64) + cloud(r, 1200, 220, 380) + cloud(r, 160, 140, 300, '#231129');
  const far = skyline(rng(33), { x0: X, x1: X + BW + 100, base: 700, hMin: 140, hMax: 360, wMin: 70, wMax: 160, gothic: 0.55 });
  sky += `<path d="${far.d}" fill="#2a1a36"/>` + windows(rng(34), far.builds, { base: 700, lit: 0.07, color: '#d79a62', size: [5, 8], gap: [14, 20], glow: false });
  sky += '</g>';

  // 1. эстакада надземки через всю улицу
  let el = `<g transform="translate(${-X} 0)">`;
  el += `<rect x="${X}" y="380" width="${BW}" height="34" fill="#160c16"/><rect x="${X}" y="372" width="${BW}" height="10" fill="#241526"/>`;
  for (let x = X + 40; x < X + BW; x += 46) el += `<path d="M${x} 414 l23 -34 l23 34" stroke="#160c16" stroke-width="4" fill="none"/>`;
  for (const x of [80, 760, 1420, 1980]) el += `<rect x="${x}" y="414" width="26" height="320" fill="#160c16"/><path d="M${x - 30} 414 h86 l-30 40 h-26 Z" fill="#160c16"/>`;
  el += snowcap(r, X, 372, BW, 8);
  // вагончик надземки с жёлтыми окнами
  el += `<g class="eltrain"><rect x="300" y="318" width="420" height="56" fill="#1d1020"/>`;
  for (let i = 0; i < 8; i++) el += `<rect x="${318 + i * 50}" y="330" width="32" height="22" fill="url(#win-warm)" opacity=".85"/>`;
  el += '</g></g>';

  // 2. главный план: фасады и витрины
  let mid = `<g transform="translate(${-X} 0)">`;
  // A. служебный вход отеля
  mid += facade(r, -150, 380, 120, 880, { color: '#1a0c10', lit: 0.4, cols: 4, escape: true });
  mid += `<rect x="60" y="600" width="170" height="280" fill="url(#brass)"/><rect x="74" y="614" width="142" height="266" fill="#2a1210"/>
    <rect x="86" y="630" width="118" height="110" fill="url(#win-warm)" opacity=".75"/><path d="M145 630 V740 M86 685 H204" stroke="#2a1210" stroke-width="5"/>
    <rect x="44" y="560" width="202" height="34" fill="#170a08" stroke="#6e521c" stroke-width="2"/><text class="plaque" x="145" y="584" font-size="17" text-anchor="middle">«ПОЛНОЧЬ» · ВХОДЪ</text>
    ${glow(145, 690, 150, 200, 'warm')}`;
  // B. Кондитерская «Сахарный черепъ»
  mid += facade(r, 230, 400, 210, 880, { color: '#22101a', lit: 0.5, cols: 5 });
  mid += `${glow(430, 700, 260, 180, 'warm', 'flick')}<rect x="250" y="520" width="360" height="360" fill="#1a0a10"/>`;
  mid += arch(280, 560, 300, 270, 'url(#win-warm)');
  // витрина: леденцы-трости и сахарные черепа
  for (let i = 0; i < 7; i++) {
    const cx = 312 + i * 40, top = 680 + (i % 2) * 24;
    mid += `<path d="M${cx} 820 V${top + 16} a12 12 0 0 1 24 0" stroke="#f4ead0" stroke-width="9" fill="none"/><path d="M${cx} 820 V${top + 16} a12 12 0 0 1 24 0" stroke="#c8141f" stroke-width="9" stroke-dasharray="7 9" fill="none"/>`;
  }
  for (const [cx, cy] of [[350, 640], [430, 610], [510, 640]]) mid += `<circle cx="${cx}" cy="${cy}" r="24" fill="#efe3c4"/><circle cx="${cx - 9}" cy="${cy - 3}" r="6" fill="#a3141f"/><circle cx="${cx + 9}" cy="${cy - 3}" r="6" fill="#a3141f"/><path d="M${cx - 8} ${cy + 12} h16" stroke="#2a1a12" stroke-width="3" stroke-dasharray="2 2"/>`;
  mid += `<path d="${arch(280, 560, 300, 270, 'none').match(/d="([^"]+)"/)[1]}" stroke="#0b0709" stroke-width="10" fill="none"/>`;
  // полосатая маркиза
  mid += `<path d="M236 520 L624 520 L640 470 L220 470 Z" fill="#efe3c4"/>`;
  for (let x = 220; x < 640; x += 42) mid += `<path d="M${x} 470 h21 l${x < 430 ? 4 : -4} 50 h-21 Z" fill="#a3141f"/>`;
  for (let x = 236; x < 624; x += 30) mid += `<path d="M${x} 520 q15 22 30 0" fill="#efe3c4"/>`;
  mid += `<rect x="270" y="410" width="320" height="52" fill="#0b0709" stroke="url(#brass)" stroke-width="3"/><text class="plaque" x="430" y="446" font-size="25" text-anchor="middle">САХАРНЫЙ ЧЕРЕПЪ</text>`;
  // C. дом с большой перегоревшей вывеской и лавка зеленщика
  mid += facade(r, 630, 450, 160, 880, { color: '#150c14', lit: 0.25, cols: 5 });
  mid += `<rect x="640" y="560" width="430" height="320" fill="#120a0e"/>`;
  for (let y = 576; y < 880; y += 22) mid += `<path d="M640 ${y} H1070" stroke="#1f1018" stroke-width="2"/>`;
  // афиши на стене
  mid += `<g transform="rotate(-2 720 650)"><rect x="660" y="590" width="120" height="160" fill="#d9c9a4"/><text x="720" y="626" font-size="15" text-anchor="middle" fill="#5c0d16" style="font-family:var(--title)">МИСТЕРІЯ</text>
    <polygon points="${starPath(720, 680, 28, 9)}" fill="#a3141f"/><text x="720" y="736" font-size="12" text-anchor="middle" fill="#2a1a12" style="font-family:var(--hand)">въ полночь</text></g>`;
  mid += `<g transform="rotate(3 990 640)"><rect x="930" y="584" width="118" height="150" fill="#cdbb92"/><text x="989" y="616" font-size="14" text-anchor="middle" fill="#2a1a12" style="font-family:var(--title)">РОЗЫСКЪ</text>
    <path d="M960 690 h60 l-30 -46 Z" fill="#0b0709"/><rect x="962" y="690" width="56" height="8" fill="#0b0709"/><text x="989" y="722" font-size="12" text-anchor="middle" fill="#5c0d16" style="font-family:var(--hand)">тень въ цилиндрѣ</text></g>`;
  // кронштейны и вывеска
  mid += `<path d="M690 200 L690 150 L720 150 M1030 200 L1030 150 L1000 150" stroke="${INK}" stroke-width="8" fill="none"/>
    <rect x="660" y="190" width="400" height="150" fill="${INK}" stroke="#2a1a14" stroke-width="4"/><rect x="672" y="202" width="376" height="126" fill="none" stroke="#6e521c" stroke-width="2"/>`;
  if (solved) {
    mid += `${glow(860, 266, 300, 130, 'warm', 'flick')}<text class="neon" x="860" y="300" fill="#ffe2a8" font-size="92" text-anchor="middle" style="font-family:var(--title)">ГУЛЯЮ</text>
      <text class="neon small" x="860" y="326" fill="#ffb3bb" font-size="16" text-anchor="middle">вернусь къ утру</text>`;
  } else {
    // разбитые трубки: обрывки букв, одна искрит
    mid += `<g opacity=".7"><path d="M700 230 v70 M700 230 h40 M780 300 l20 -70 l20 70 M880 230 v70 M920 236 q30 -10 30 30" stroke="#4a1a22" stroke-width="8" fill="none" stroke-linecap="round"/></g>
      <g class="flick"><path d="M960 232 l20 64" stroke="#ff6b7a" stroke-width="7" stroke-linecap="round"/>${glow(970, 264, 60, 60, 'red')}</g>
      <circle class="twinkle" cx="1000" cy="300" r="5" fill="#fff6c8"/>`;
  }
  // тележка зеленщика
  mid += `<g><path d="M700 760 h250 l-14 90 h-222 Z" fill="#3a1e10"/><path d="M700 760 h250" stroke="#6e521c" stroke-width="5"/>
    <path d="M690 700 L960 700 L940 660 L710 660 Z" fill="#14402a"/>${[0, 1, 2, 3, 4, 5].map(i => `<path d="M${710 + i * 42} 700 q21 16 42 0" fill="#14402a"/>`).join('')}
    <path d="M714 700 V760 M936 700 V760" stroke="#2a1208" stroke-width="6"/>
    <circle cx="740" cy="860" r="32" fill="none" stroke="${INK}" stroke-width="8"/><circle cx="910" cy="860" r="32" fill="none" stroke="${INK}" stroke-width="8"/>
    <path d="M740 828 V892 M708 860 H772 M910 828 V892 M878 860 H942" stroke="${INK}" stroke-width="3"/>
    <rect x="730" y="724" width="80" height="36" fill="#5e3a1a"/><rect x="826" y="724" width="80" height="36" fill="#5e3a1a"/>
    <rect x="738" y="672" width="174" height="24" fill="#efe3c4"/><text x="825" y="690" font-size="16" text-anchor="middle" fill="#14402a" style="font-family:var(--hand)">ЗЕЛЕНЬ · закрыто</text>`;
  mid += carrotGone
    ? `<path d="M840 728 h40" stroke="#efe3c4" stroke-width="3"/><text x="866" y="752" font-size="12" text-anchor="middle" fill="#efe3c4" style="font-family:var(--hand)">пусто</text>`
    : `<g class="glint"><path d="M836 742 L880 726 q8 0 4 8 Z" fill="#e8701e"/><path d="M880 726 l10 -8 M882 730 l12 -2" stroke="#3a8a3a" stroke-width="3"/></g>${glow(860, 736, 40, 26, 'warm')}`;
  mid += '</g>';
  // D. Ломбардъ душъ
  mid += facade(r, 1080, 480, 190, 880, { color: '#0e1a14', lit: 0.18, cols: 5 });
  mid += `<rect x="1090" y="530" width="460" height="350" fill="#0c1610"/><rect x="1090" y="526" width="460" height="8" fill="url(#brass)"/>
    <rect x="1120" y="462" width="400" height="56" fill="${INK}" stroke="url(#brass)" stroke-width="3"/><text class="plaque" x="1320" y="500" font-size="28" text-anchor="middle">ЛОМБАРДЪ ДУШЪ</text>`;
  // три золотых шара на кронштейне
  mid += `<path d="M1100 400 h70 M1135 400 v30" stroke="url(#brass)" stroke-width="6"/>${glow(1135, 450, 70, 50, 'warm')}
    ${[[1112, 448], [1158, 448], [1135, 486]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="20" fill="url(#brass)"/><circle cx="${x - 6}" cy="${y - 6}" r="5" fill="#fff4c0" opacity=".7"/>`).join('')}`;
  // матовое окно с тенью крысы в цилиндре
  mid += `<rect x="1120" y="570" width="250" height="250" fill="url(#brass)"/><rect x="1132" y="582" width="226" height="226" fill="url(#win-warm)" opacity=".8"/>
    ${glow(1245, 700, 160, 160, 'warm', 'flick')}
    <g class="ratshadow" opacity=".85"><path d="M1215 808 q-10 -70 30 -92 q-20 -14 -10 -40 q14 -14 30 -6 l-4 -60 h-36 v-12 h96 v12 h-36 l-4 60 q16 -8 30 6 q10 26 -10 40 q40 22 30 92 Z" fill="#1a0a08"/>
    <circle cx="1268" cy="684" r="10" fill="none" stroke="#ffd98a" stroke-width="2"/><path d="M1290 760 q60 10 50 48" stroke="#1a0a08" stroke-width="6" fill="none"/></g>
    <path d="M1245 582 V808 M1132 695 H1358" stroke="url(#brass)" stroke-width="6"/>`;
  for (let i = 0; i < 30; i++) mid += `<circle cx="${(1136 + r() * 220).toFixed(0)}" cy="${(586 + r() * 220).toFixed(0)}" r="${(2 + r() * 6).toFixed(1)}" fill="#fff" opacity=".18"/>`;
  // дверь
  mid += `<rect x="1400" y="580" width="130" height="300" fill="#1c0c08"/><rect x="1412" y="592" width="106" height="120" fill="#2b1510"/><rect x="1412" y="724" width="106" height="140" fill="#2b1510"/>
    <circle cx="1508" cy="740" r="7" fill="url(#brass)"/><rect x="1406" y="548" width="118" height="26" fill="#efe3c4"/><text x="1465" y="566" font-size="13" text-anchor="middle" fill="#5c0d16" style="font-family:var(--hand)">стучать трижды</text>`;
  mid += garland(r, 1090, 1550, 530, 40);
  // E. газетный киоск и голубь
  mid += facade(r, 1560, 520, 260, 880, { color: '#1a0c14', lit: 0.3, cols: 5, tank: true });
  mid += `<path d="M1610 880 V560 h250 V880 Z" fill="#2a1210"/><path d="M1590 560 h290 l-26 -44 h-238 Z" fill="#5c0d16"/><rect x="1610" y="560" width="250" height="10" fill="url(#brass)"/>
    <rect x="1630" y="590" width="210" height="160" fill="url(#win-warm)" opacity=".65"/>${glow(1735, 670, 140, 110, 'warm')}`;
  for (let i = 0; i < 5; i++) mid += `<g transform="rotate(${(-6 + i * 3)} ${1650 + i * 40} 640)"><rect x="${1636 + i * 40}" y="606" width="36" height="52" fill="#e9dcbc"/><path d="M${1640 + i * 40} 616 h28 M${1640 + i * 40} 624 h22 M${1640 + i * 40} 632 h26" stroke="#2a1a12" stroke-width="2"/></g>`;
  mid += `<rect x="1630" y="770" width="210" height="40" fill="${INK}"/><text class="neon small" x="1735" y="798" font-size="19" fill="#ffd27a" text-anchor="middle">НОЧНОЙ ВѢСТНИКЪ</text>`;
  mid += `<image href="assets/chars/pigeon.webp" x="1638" y="298" width="203" height="224"/>`;
  mid += snowcap(r, 1590, 516, 290, 10);
  // мостовая
  mid += `<path d="M${X} 880 H${X + BW} V1080 H${X} Z" fill="#170d12"/>`;
  for (let y = 900; y < 1080; y += 28) for (let x = X + ((y / 28) % 2) * 30; x < X + BW; x += 60) mid += `<rect x="${x}" y="${y}" width="56" height="24" rx="6" fill="#1f141a"/>`;
  // подвальный люк ломбарда
  mid += `<g><path d="M1180 900 h240 l30 70 h-300 Z" fill="#2a1a12"/><path d="M1300 900 V970" stroke="${INK}" stroke-width="5"/>
    <path d="M1190 912 h100 M1186 932 h106 M1182 952 h110 M1310 912 h100 M1310 932 h106 M1310 952 h112" stroke="#3e2a1a" stroke-width="3"/>
    <rect x="1286" y="924" width="28" height="30" rx="4" fill="url(#brass)"/><path d="M1292 924 v-10 a8 8 0 0 1 16 0 v10" stroke="#c9a24a" stroke-width="4" fill="none"/><text x="1300" y="946" font-size="13" text-anchor="middle" fill="#2a1608">0</text>
    ${p.cellarOpen ? `<path d="M1180 900 h120 l-20 -70 h-90 Z" fill="#3a2414"/>${glow(1300, 940, 120, 40, 'warm')}` : ''}</g>`;
  mid += '</g>';

  // 3. случайные гости улицы
  let extra = `<g transform="translate(${-X} 0)">`;
  if (rnd === 'organ' && !p.organDone) {
    extra += `<g class="sway2" style="transform-origin:1000px 880px"><rect x="960" y="760" width="90" height="70" fill="#5c0d16"/><rect x="966" y="766" width="78" height="58" fill="none" stroke="#c9a24a" stroke-width="2"/>
      <path d="M1050 790 h20 v-20" stroke="${INK}" stroke-width="5" fill="none"/><path d="M985 830 V880 M1025 830 V880" stroke="${INK}" stroke-width="6"/>
      <circle cx="930" cy="676" r="26" fill="#d9ccae"/><circle cx="921" cy="672" r="6" fill="${INK}"/><circle cx="939" cy="672" r="6" fill="${INK}"/><path d="M922 690 h16" stroke="${INK}" stroke-width="3" stroke-dasharray="3 2"/>
      <path d="M904 652 h52 v-8 h-52 Z M914 644 v-26 h32 v26" fill="${INK}"/>
      <path d="M908 700 l-10 100 h60 l-10 -100 Z" fill="#1a0c10"/><path d="M900 880 l10 -80 M948 880 l-6 -80" stroke="#d9ccae" stroke-width="6"/>
      <path d="M950 720 l40 50" stroke="#d9ccae" stroke-width="5"/></g>
      <g class="twinkle"><text x="1080" y="700" font-size="34" fill="#e8cd85">♪</text><text x="1110" y="660" font-size="26" fill="#e8cd85">♫</text></g>`;
  }
  if (rnd === 'cat' && !p.catGone) {
    extra += `<g><path d="M1040 190 q-6 -34 14 -40 l6 -18 l8 16 h12 l8 -16 l6 18 q20 6 14 40 Z" fill="${INK}"/><circle cx="1062" cy="166" r="3.5" fill="#e8cd85" class="twinkle"/><circle cx="1080" cy="166" r="3.5" fill="#e8cd85" class="twinkle"/>
      <path class="sway2" style="transform-origin:1100px 188px" d="M1100 188 q30 0 26 40 q-2 20 -16 26" stroke="${INK}" stroke-width="7" fill="none"/></g>`;
  }
  extra += '</g>';

  // 4. передний план: сугробы, тумба, фонарь
  let front = `<g transform="translate(${-X} 0)">`;
  front += `<path d="${cut([[X, 1080], [X, 990], ...Array.from({ length: 24 }, (_, i) => [X + i * 100, 970 + r() * 40]), [X + BW, 990], [X + BW, 1080]], r, 3)}" fill="${SNOW}" opacity=".9"/>`;
  front += `<path d="M-60 1080 V840 q0 -30 40 -30 h40 q40 0 40 30 V1080 Z" fill="#1d0f14"/><ellipse cx="0" cy="812" rx="62" ry="16" fill="${SNOW}"/>`;
  front += `<g transform="rotate(-3 0 930)"><rect x="-44" y="870" width="88" height="110" fill="#d9c9a4"/><text x="0" y="904" font-size="14" text-anchor="middle" fill="#5c0d16" style="font-family:var(--title)">ПРОПАЛА</text>
    <polygon points="${starPath(0, 940, 22, 7)}" fill="#c9a24a"/></g>`;
  front += lamp(1960, 1080, 600);
  front += '</g>';

  return mount('signStreet',
    layer(0.25, BW, 1080, sky, { shadow: 0, left: X }) +
    layer(0.55, BW, 1080, el, { shadow: 0.5, blur: 16, left: X }) +
    layer(1, BW, 1080, mid, { shadow: 0.6, blur: 18, dy: 14, left: X }) +
    layer(1.02, BW, 1080, extra, { shadow: 0.5, blur: 10, left: X }) +
    layer(1.2, BW, 1080, front, { shadow: 0.5, blur: 10, left: X }));
}

// ─────────────────────────────── КРЫШИ ───────────────────────────────
export function roofs(state) {
  const r = rng(1957);
  const p = state?.player || {};
  const rnd = p.rnd?.roofs;
  const vaneShard = !p.vaneDone;

  // небо с огромной луной
  let sky = `<g transform="translate(${-X} 0)"><rect x="${X}" width="${BW}" height="1080" fill="url(#sk-night)"/>`;
  for (let i = 0; i < 170; i++) sky += `<circle cx="${(X + r() * BW).toFixed(0)}" cy="${(r() * 620).toFixed(0)}" r="${(0.6 + r() * 1.7).toFixed(1)}" fill="#f3ead6" opacity="${(0.25 + r() * 0.6).toFixed(2)}"${r() < 0.12 ? ' class="twinkle"' : ''}/>`;
  sky += paperMoon(1000, 300, 170, false) + cloud(r, 700, 420, 520, '#231129') + cloud(r, 1500, 200, 380);
  [[300, 120, 13], [1700, 90, 16], [1300, 520, 10]].forEach(([x, y, s], i) => (sky += hangingStar(x, y, s, 'sway2', -i)));
  sky += '</g>';

  // дальние крыши города
  const far = skyline(rng(58), { x0: X, x1: X + BW + 100, base: 860, hMin: 120, hMax: 300, wMin: 80, wMax: 170, gothic: 0.5 });
  let farL = `<path d="${far.d}" fill="#1f1228" transform="translate(${-X} 0)"/>` + `<g transform="translate(${-X} 0)">${windows(rng(59), far.builds, { base: 860, lit: 0.12, size: [6, 9], gap: [16, 22] })}</g>`;

  // соседние крыши: трубы с дымом, баки
  let mid = `<g transform="translate(${-X} 0)">`;
  for (const [x, w, top] of [[-140, 420, 700], [560, 300, 740], [1180, 360, 720], [1720, 480, 690]]) {
    mid += `<path d="${cut([[x, 1080], [x, top], [x + w, top], [x + w, 1080]], r, 1)}" fill="#130a12"/>` + snowcap(r, x - 6, top, w + 12, 10);
    const cx = x + w * 0.6;
    mid += `<rect x="${cx}" y="${top - 70}" width="34" height="70" fill="#1a0e12"/><rect x="${cx - 6}" y="${top - 78}" width="46" height="12" fill="#0b0709"/>`;
    mid += `<g class="steam">${[0, 1, 2].map(k => `<circle cx="${cx + 17 + k * 10}" cy="${top - 100 - k * 34}" r="${14 + k * 8}" fill="#9d8f84" opacity=".18" style="animation-delay:${-k * 1.3}s"/>`).join('')}</g>`;
  }
  mid += `<path d="M640 740 v-24 M680 740 v-24 M640 726 L680 714 M680 726 L640 714" stroke="${INK}" stroke-width="4"/><path d="M630 716 h60 v-50 l-30 -22 l-30 22 Z" fill="#0b0709"/>`;
  mid += '</g>';

  // крыша «Полночи»: лифт, часовая башня, буквы вывески задом наперёд, снеговик, пропасть, шпиль с флюгером
  let roof = `<g transform="translate(${-X} 0)">`;
  // настил крыши
  roof += `<path d="M${X} 840 H1430 V1080 H${X} Z" fill="#1c1016"/>` + snowcap(r, X, 840, 1570, 18);
  for (let x = X; x < 1430; x += 90) roof += `<path d="M${x} 860 L${x - 40} 1080" stroke="#140a10" stroke-width="3"/>`;
  roof += `<path d="M${X} 846 H1430" stroke="#2c1a20" stroke-width="10"/>`;
  // будка лифта
  roof += `<path d="M20 840 V560 h240 V840 Z" fill="#241218"/><path d="M6 560 h268 l-20 -40 h-228 Z" fill="#0b0709"/>${snowcap(r, 6, 520, 268, 10)}
    <rect x="70" y="640" width="140" height="200" fill="url(#brass)"/><rect x="82" y="652" width="116" height="188" fill="#0e0907"/>
    ${Array.from({ length: 6 }, (_, i) => `<path d="M${82 + i * 23} 652 l11 94 l-11 94" stroke="#c9a24a" stroke-width="2.5" fill="none" opacity=".75"/>`).join('')}
    ${glow(140, 740, 90, 110, 'warm')}<rect x="80" y="596" width="120" height="30" fill="#170a08" stroke="#6e521c" stroke-width="2"/><text class="plaque" x="140" y="618" font-size="18" text-anchor="middle">ЛИФТЪ</text>
    <path d="M236 520 V420 M216 440 h40 M222 460 h28" stroke="${INK}" stroke-width="4"/>`;
  // часовая башня
  roof += `<path d="M310 840 V300 h280 V840 Z" fill="#1a0d12"/><path d="M296 300 h308 l-24 -30 h-260 Z" fill="#0b0709"/>
    <path d="M330 270 L450 40 L570 270 Z" fill="#140a10"/><path d="M450 40 V0" stroke="${INK}" stroke-width="5"/>${snowcap(r, 296, 270, 308, 10)}
    ${arch(410, 640, 80, 200, '#0b0709')}`;
  roof += `${glow(450, 440, 200, 200, 'warm', 'flick')}<circle cx="450" cy="440" r="118" fill="url(#brass)"/><circle cx="450" cy="440" r="104" fill="${p.clockDone ? '#f1e4c2' : '#e6d6b2'}"/>`;
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; roof += `<rect x="${(450 + Math.sin(a) * 88 - 3).toFixed(1)}" y="${(440 - Math.cos(a) * 88 - 9).toFixed(1)}" width="6" height="18" fill="#2a1a12" transform="rotate(${i * 30} ${(450 + Math.sin(a) * 88).toFixed(1)} ${(440 - Math.cos(a) * 88).toFixed(1)})"/>`; }
  const hh = p.clockDone ? 0 : 9 * 30 + 35 * 0.5, mm = p.clockDone ? 0 : 35 * 6;
  roof += `<path d="M450 440 L450 380" stroke="#0b0709" stroke-width="9" stroke-linecap="round" transform="rotate(${hh} 450 440)"/><path d="M450 440 L450 350" stroke="#0b0709" stroke-width="5" stroke-linecap="round" transform="rotate(${mm} 450 440)"/><circle cx="450" cy="440" r="9" fill="#c9a24a"/>`;
  if (p.clockDone) roof += `<rect x="420" y="570" width="60" height="50" fill="#0b0709" stroke="#c9a24a" stroke-width="2"/>${glow(450, 596, 40, 30, 'warm')}`;
  // вывеска «ПОЛНОЧЬ» с изнанки: буквы стоят задом наперёд и зеркально
  roof += `<path d="M640 840 V560 M1180 840 V560 M640 700 L1180 600 M640 600 L1180 700" stroke="${INK}" stroke-width="7"/>`;
  [...'ЬЧОНЛОП'].forEach((ch, i) => {
    const x = 690 + i * 74;
    roof += `${glow(x, 560, 54, 60, 'warm', i % 3 ? '' : 'flick')}<text transform="translate(${x} 610) scale(-1 1)" font-size="110" text-anchor="middle" fill="#1d1016" stroke="#5e4415" stroke-width="2" style="font-family:var(--title)">${ch}</text>`;
  });
  roof += `<rect x="636" y="618" width="550" height="14" fill="${INK}"/>`;
  // снеговик-часовой
  roof += `${glow(1310, 640, 170, 190, 'warm', 'lampglow')}<image href="assets/chars/snowman.webp" x="1132" y="497" width="330" height="353"/>`;
  // пропасть и соседняя крыша со шпилем
  roof += `<path d="M1430 840 L1430 1080 H1560 V780 Z" fill="#05030a"/>${glow(1495, 1060, 90, 60, 'warm')}`;
  roof += `<path d="M1560 760 H${X + BW} V1080 H1560 Z" fill="#1c1016"/>${snowcap(r, 1556, 760, 520, 14)}`;
  // шпиль сдвинут влево и ниже, чтобы флюгер не прятался под медальоном Афер в правом верхнем углу
  roof += `<g transform="translate(-150 0)"><path d="M1700 760 V420 h120 V760 Z" fill="#1a0d12"/><path d="M1690 420 L1760 340 L1830 420 Z" fill="#140a10"/>${arch(1735, 520, 50, 120, 'url(#win-warm)')}`;
  roof += `<path d="M1760 340 V315" stroke="${INK}" stroke-width="5"/><g transform="translate(0 175)"><g class="sway2" style="transform-origin:1760px 130px"><path d="M1710 130 h100 M1810 130 l-18 -10 M1810 130 l-18 10" stroke="${INK}" stroke-width="5"/>
    <path d="M1720 130 q-4 -40 26 -44 q-6 -16 10 -22 q12 10 6 22 q24 6 20 44 Z" fill="${INK}"/></g>`;
  if (vaneShard) roof += `${glow(1786, 110, 50, 50, 'star', 'twinkle')}<polygon points="${starPath(1786, 110, 16, 5)}" fill="#ffd86b" class="glint"/>`;
  roof += '</g></g>';
  // пожарная лестница вниз
  roof += `<path d="M1700 760 V600 M1750 760 V600 M1700 620 h50 M1700 660 h50 M1700 700 h50 M1700 740 h50" stroke="${INK}" stroke-width="6" transform="translate(95 0)"/><path d="M1680 600 q45 -40 90 0" stroke="${INK}" stroke-width="6" fill="none" transform="translate(95 0)"/>`;
  // кошачий тайник в трубе
  if (p.catStash) roof += `<rect x="1600" y="680" width="70" height="80" fill="#2a1410"/><rect x="1592" y="670" width="86" height="14" fill="${INK}"/><circle cx="1625" cy="664" r="5" fill="#e8cd85" class="twinkle"/><circle cx="1645" cy="664" r="5" fill="#e8cd85" class="twinkle"/>`;
  // случайные гости крыш
  if (rnd === 'sweep' && !p.sweepDone) {
    roof += `<g><circle cx="1050" cy="716" r="20" fill="#0b0709"/><path d="M1030 700 h40 v-6 h-40 Z M1036 694 v-28 h28 v28" fill="${INK}"/><path d="M1030 736 l-8 104 h56 l-8 -104 Z" fill="${INK}"/>
      <path d="M1080 736 L1130 610" stroke="${INK}" stroke-width="5"/><circle cx="1134" cy="600" r="22" fill="none" stroke="${INK}" stroke-width="5" stroke-dasharray="4 3"/>
      <circle cx="1056" cy="712" r="3" fill="#efe3c4"/></g>`;
  }
  if (rnd === 'crow' && !p.crowDone) {
    roof += `<g class="sway2" style="transform-origin:236px 420px"><path d="M220 420 q-2 -26 20 -30 l18 6 l-14 4 q8 16 -4 26 Z" fill="${INK}"/><circle cx="248" cy="398" r="3" fill="#ffd27a"/><path d="M226 418 l-20 18 M234 420 l-6 22" stroke="${INK}" stroke-width="3"/></g>`;
  }
  roof += '</g>';

  // передний план: край крыши, ограждение, гирлянда
  let front = `<g transform="translate(${-X} 0)">`;
  front += `<path d="M${X} 1010 H1440 V1080 H${X} Z" fill="#0b0709"/>`;
  for (let x = X + 20; x < 1440; x += 34) front += `<path d="M${x} 1010 V950" stroke="${INK}" stroke-width="5"/><circle cx="${x}" cy="946" r="5" fill="${INK}"/>`;
  front += `<path d="M${X} 960 H1440" stroke="${INK}" stroke-width="6"/>` + garland(r, X + 40, 700, 958, 50) + garland(r, 700, 1420, 958, 46);
  front += `<path d="${cut([[X, 1080], [X, 1000], ...Array.from({ length: 16 }, (_, i) => [X + i * 100, 990 + r() * 20]), [1440, 1000], [1440, 1080]], r, 3)}" fill="${SNOW}" opacity=".85"/>`;
  front += '</g>';

  return mount('roofs',
    layer(0.1, BW, 1080, sky, { shadow: 0, left: X }) +
    layer(0.3, BW, 1080, farL, { shadow: 0, left: X }) +
    layer(0.6, BW, 1080, mid, { shadow: 0.5, blur: 16, left: X }) +
    layer(1, BW, 1080, roof, { shadow: 0.6, blur: 18, dy: 14, left: X }) +
    layer(1.2, BW, 1080, front, { shadow: 0.5, blur: 10, left: X }));
}

// ─────────────────────────────── ПОДВАЛ ЛОМБАРДА ───────────────────────────────
export function cellar(state) {
  const r = rng(1912);
  const p = state?.player || {}, w = state?.world || {};
  const yoHere = !(w.takenBy?.yo || p.secrets?.yo);
  const shardHere = !p.cellarShard;

  // каменный свод
  let back = `<g transform="translate(${-X} 0)"><rect x="${X}" width="${BW}" height="1080" fill="#0d0809"/>`;
  for (let y = 0; y < 880; y += 44) for (let x = X + ((y / 44) % 2) * 50; x < X + BW; x += 100) back += `<rect x="${x + 3}" y="${y + 3}" width="94" height="38" fill="#1a1012" opacity="${(0.6 + r() * 0.4).toFixed(2)}"/>`;
  for (const cx of [260, 960, 1660]) back += `<path d="M${cx - 340} 880 V300 A340 260 0 0 1 ${cx + 340} 300 V880" stroke="#0a0506" stroke-width="44" fill="none"/>`;
  back += '</g>';

  // полки с заложенным: сны, голоса, тени
  let mid = `<g transform="translate(${-X} 0)">`;
  const jars = ['сонъ', 'голосъ', 'тѣнь кота', 'первый снѣгъ', 'смѣхъ', 'чужое лѣто', 'страхъ', 'имя'];
  for (const [sx, sy] of [[560, 300], [560, 480], [1460, 300], [1460, 480]]) {
    mid += `<rect x="${sx}" y="${sy}" width="380" height="14" fill="#3a2414"/><path d="M${sx + 20} ${sy + 14} v30 M${sx + 360} ${sy + 14} v30" stroke="#2a1a10" stroke-width="8"/>`;
    for (let i = 0; i < 4; i++) {
      const jx = sx + 30 + i * 90, lbl = jars[Math.floor(r() * jars.length)], col = ['#8fa2d8', '#ffcf7a', '#9d8f84', '#d8e2ff'][i % 4];
      mid += `${glow(jx + 25, sy - 40, 40, 40, i % 2 ? 'cold' : 'warm', 'flick')}<path d="M${jx} ${sy} v-70 q0 -10 10 -12 h30 q10 2 10 12 v70 Z" fill="${col}" opacity=".22" stroke="#e6dfd3" stroke-opacity=".35"/>
        <rect x="${jx + 4}" y="${sy - 90}" width="42" height="10" fill="#3a2414"/><rect x="${jx + 4}" y="${sy - 44}" width="42" height="20" fill="#e9dcbc"/><text x="${jx + 25}" y="${sy - 30}" font-size="10" text-anchor="middle" fill="#2a1a12" style="font-family:var(--hand)">${lbl}</text>`;
    }
  }
  // банка со звёздным осколком
  if (shardHere) mid += `${glow(1640, 432, 70, 70, 'star', 'twinkle')}<polygon points="${starPath(1640, 438, 16, 5)}" fill="#ffd86b"/>`;
  // лестница наверх, свет из люка
  mid += `<path d="M${X} 0 H360 L320 300 H${X} Z" fill="#050304"/>${glow(200, 120, 240, 180, 'warm')}`;
  for (let i = 0; i < 9; i++) mid += `<path d="M${60 + i * 28} ${880 - i * 64} h150 v14 h-150 Z" fill="#2a1a12"/><path d="M${60 + i * 28} ${894 - i * 64} V880" stroke="#1a0e0a" stroke-width="6"/>`;
  mid += `<path d="M50 880 L300 300" stroke="#3a2414" stroke-width="8"/>`;
  // стол крысы: гроссбух, перо, свеча
  mid += `${glow(900, 640, 260, 170, 'warm', 'flick')}<path d="M700 880 V700 h400 V880 h-30 V730 h-340 V880 Z" fill="#2a1208"/><rect x="690" y="690" width="420" height="20" fill="url(#mahog)"/>
    <path d="M760 690 l140 -18 l140 18 l-140 10 Z" fill="#e9dcbc"/><path d="M900 672 v28" stroke="#a7906a" stroke-width="2"/>
    ${Array.from({ length: 6 }, (_, i) => `<path d="M${780 + i * 4} ${684 - i * 1.6} l100 -12 M${920 + i * 4} ${673 + i * 1.6} l100 12" stroke="#8a7656" stroke-width="1.4"/>`).join('')}
    <path d="M1060 690 l40 -90" stroke="#efe3c4" stroke-width="3"/><path d="M1100 600 q16 -6 8 -30 q-14 14 -8 30 Z" fill="#efe3c4"/>
    <rect x="740" y="640" width="16" height="50" fill="#efe3c4"/><path class="flame" d="M748 610 q10 16 0 28 q-10 -12 0 -28 Z" fill="#ffd27a"/>`;
  // стеклянный колпак с буквой «Ё»
  mid += `<rect x="1270" y="760" width="180" height="120" fill="#1a0d08"/><rect x="1254" y="744" width="212" height="20" fill="url(#brass)"/>
    <path d="M1280 744 V560 a80 80 0 0 1 160 0 V744" fill="#d8e2ff" fill-opacity=".08" stroke="#e6dfd3" stroke-opacity=".5" stroke-width="3"/>`;
  if (yoHere) mid += `${glow(1360, 640, 110, 110, 'star', 'twinkle')}<text x="1360" y="700" font-size="140" text-anchor="middle" fill="#ffd86b" style="font-family:var(--title);filter:drop-shadow(0 0 12px #ffd86b)">Ё</text>`;
  else mid += `<text x="1360" y="700" font-size="22" text-anchor="middle" fill="#9d8f84" style="font-family:var(--hand)">пусто</text>`;
  // сейф
  mid += `<rect x="1560" y="640" width="220" height="240" fill="#1c2420"/><rect x="1576" y="656" width="188" height="208" fill="none" stroke="#3a4a40" stroke-width="4"/><circle cx="1670" cy="760" r="36" fill="url(#brass)"/><circle cx="1670" cy="760" r="8" fill="#1c2420"/>`;
  mid += `<path d="M${X} 880 H${X + BW} V1080 H${X} Z" fill="#120a0a"/>`;
  for (let i = 0; i < 40; i++) mid += `<rect x="${(X + r() * BW).toFixed(0)}" y="${(890 + r() * 180).toFixed(0)}" width="${(30 + r() * 60).toFixed(0)}" height="4" fill="#1d1212"/>`;
  mid += '</g>';

  return mount('cellar',
    layer(0.5, BW, 1080, back, { shadow: 0, left: X }) +
    layer(1, BW, 1080, mid, { shadow: 0.6, blur: 16, dy: 12, left: X }));
}
