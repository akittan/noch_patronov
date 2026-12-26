// Экран эфира для OBS (Browser Source 1920×1080). Показывает только то, что можно видеть зрителям:
// гостей, их осколки и перемещения, события вечера, распаковку коробок. Крота и отправителей здесь нет.
// stage.html?room=ID — полная афиша пре-шоу; &overlay — прозрачный слой только с всплывающими событиями.
import { signInPlayer, col, roomRef, onSnapshot, query, orderBy, limit } from './net.js';
import { ROLES } from './roles.js';
import { LOCATIONS, SECRETS } from './world.js';
import { BOX_CONTENT } from './boxes.js';
import { nightCity } from './sets.js';
import { QUESTS } from './quests.js';

const params = new URLSearchParams(location.search);
const room = params.get('room');
const overlay = params.has('overlay');
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const wait = ms => new Promise(r => setTimeout(r, ms));
const STAMPS = { gift: 'Подарок', coal: 'Уголь', keeper: 'Хранитель Звезды' };
const ENDINGS = { keeper: 'Хранитель Звезды', gift: 'Подарок под ёлкой', coal: 'Мешок угля', quiet: 'Тихий герой', shadow: 'Тёмная лошадка', truth: 'Тот, кто всё понял', debtor: 'Должник ломбарда', favorite: 'Любимчик Афер' };
const PHASES = { lobby: 'Зал скоро откроется', play: 'Пре-шоу: гости ищут Звезду по всему городу', vip: 'Поезд Деда Мороза прибыл в Депо', finale: 'Финал: Дед Мороз решает судьбу Звезды', closed: 'Занавес. Итоги на шоу' };

if (overlay) { document.body.classList.add('overlay'); document.documentElement.classList.add('overlay'); }
// подогнать сцену 1920×1080 под окно источника
const fit = () => { const k = Math.min(innerWidth / 1920, innerHeight / 1080); document.documentElement.style.setProperty('--k', k); };
addEventListener('resize', fit); fit();

// фон афиши: тот же бумажный ночной город, что в игре, медленно плывёт камерой туда и обратно
if (!overlay) {
  const set = nightCity();
  $('#bg').appendChild(set);
  const layers = [...set.querySelectorAll('[data-depth]')];
  let far = false;
  const pan = () => {
    far = !far;
    for (const l of layers) { l.style.transition = 'transform 70s cubic-bezier(.45,.05,.55,.95)'; l.style.transform = `translateX(${far ? -2100 * Number(l.dataset.depth) : 0}px)`; }
  };
  setTimeout(pan, 400); setInterval(pan, 72000);
}

const note = t => { $('#note').textContent = t; $('#note').classList.toggle('on', !!t); };

if (!room) note('Нет комнаты в ссылке. Возьмите ссылку «Экран эфира» в суфлёрской будке.');
else start().catch(e => note('Нет связи с сервером: ' + (e.message || e)));

async function start() {
  await signInPlayer();
  let pub = {}, prev = null, verdicts = {}, roomData = {}, firstRoom = true;
  const chron = [];
  const loaded = Date.now();

  const say = (text, cls = '') => {
    chron.unshift({ t: new Date(), text, cls });
    chron.length = Math.min(chron.length, 9);
    $('#chron').innerHTML = chron.map(c => `<p class="${c.cls}"><time>${c.t.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}</time>${esc(c.text)}</p>`).join('');
  };

  // ── гости ──
  onSnapshot(col(room, 'public'), s => {
    pub = Object.fromEntries(s.docs.map(d => [d.id, d.data()]));
    if (prev) diff(prev, pub);
    prev = JSON.parse(JSON.stringify(pub));
    drawCast();
  });
  function diff(a, b) {
    for (const [code, v] of Object.entries(b)) {
      const o = a[code] || {};
      const n = v.name || '?';
      if (v.kind === 'santa') { if (!a[code]) say('Дед Мороз занял своё место в Депо', 'gold'); continue; }
      if (!a[code]) say(`${n} входит в зал`);
      if (v.location && v.location !== o.location) say(`${n}: ${LOCATIONS[v.location]?.title || v.location}`);
      if ((v.shards || 0) > (o.shards || 0)) say(`${n} находит осколок Звезды (${v.shards})`, 'gold');
      for (const [id, item] of Object.entries(SECRETS)) if ((v.items || []).includes(item) && !(o.items || []).includes(item)) say(`У ${n} теперь ${item.toLowerCase()}`, 'gold');
      if (v.exposed && v.exposed !== o.exposed) { say(`«Ночной вестник»: ${v.exposed}`, 'red'); pop('news', { text: v.exposed }); }
      if (v.ending && v.ending !== o.ending) say(`${n}: концовка «${ENDINGS[v.ending] || v.ending}»`);
      if (v.questDone && !o.questDone) say(`${n} закрывает личное дело «${QUESTS[v.roleId]?.title || ''}»`, 'gold');
      if (v.headline && v.headline !== o.headline) { say(`«Ночной вестник»: ${v.headline}`, 'red'); pop('news', { text: v.headline, by: n }); }
    }
  }
  function drawCast() {
    const list = Object.entries(pub).filter(([, v]) => v.name).sort((x, y) => (x[1].kind === 'santa') - (y[1].kind === 'santa'));
    $('#cast').innerHTML = list.map(([code, v]) => {
      const santa = v.kind === 'santa';
      const vd = verdicts[code];
      const on = v.seen?.toMillis && Date.now() - v.seen.toMillis() < 70000;
      const shards = Math.min(5, v.shards || 0);
      return `<article class="air-card${santa ? ' santa' : ''}${on ? ' on' : ''}${vd ? ' stamped ' + vd.stamp : ''}">
        <b>${esc(v.name)}</b><em>${santa ? 'Дед Мороз' : esc(ROLES[v.roleId]?.title || '')}</em>
        ${santa ? '<p class="where">ждёт в Депо «Северъ»</p>' : `<p class="where">${esc(LOCATIONS[v.location]?.title || 'ещё в фойе')}</p>
        <div class="candles">${Array.from({ length: 5 }, (_, i) => `<i class="${i < shards ? 'lit' : ''}"></i>`).join('')}</div>`}
        ${vd ? `<div class="seal">${esc(STAMPS[vd.stamp] || vd.stamp)}</div>` : ''}</article>`;
    }).join('') || '<p class="empty">Гости ещё не вошли в зал.</p>';
  }
  setInterval(drawCast, 20000);

  // ── печати Деда Мороза ──
  onSnapshot(col(room, 'verdicts'), s => {
    const nv = Object.fromEntries(s.docs.map(d => [d.id, d.data()]));
    for (const [code, v] of Object.entries(nv)) {
      if (code === '_finale' || verdicts[code]?.stamp === v.stamp) continue;
      const n = pub[code]?.name || code;
      say(`Дед Мороз ставит печать: ${n}, «${STAMPS[v.stamp] || v.stamp}»`, 'gold');
      if (Date.now() - loaded > 3000) pop('stamp', { name: n, stamp: STAMPS[v.stamp] || v.stamp, note: v.note });
    }
    verdicts = nv;
    drawCast();
  });

  // ── фаза и конверты ──
  onSnapshot(roomRef(room), s => {
    const r = s.data() || {};
    $('#phase').textContent = PHASES[r.phase] || '';
    if (!firstRoom && (r.moleOpen || 0) > (roomData.moleOpen || 0)) { say('Афер Гопо раздала гостям конверты. Один из них теперь крот', 'red'); pop('mole', {}); }
    if (!firstRoom && r.phase !== roomData.phase && r.phase === 'vip') pop('train', {});
    roomData = r; firstRoom = false;
  });

  // ── события ведущей ──
  const seen = new Set();
  onSnapshot(query(col(room, 'broadcast'), orderBy('at', 'desc'), limit(20)), s => {
    for (const d of s.docs.reverse()) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      const ev = d.data();
      const at = ev.at?.toMillis?.() ?? Date.now();
      if (Date.now() - at > 90000) continue;
      world(ev);
    }
  });
  function world(ev) {
    switch (ev.kind) {
      case 'blackout': say('Блэкаут: город погас', 'red'); pop('tele', { head: 'Блэкаут', text: 'Во всём городе погас свет. Гости ищут на ощупь.' }); break;
      case 'snowstorm': say('Над городом метель'); pop('tele', { head: 'Метель', text: 'Снег стеной. Голуби не летают.' }); break;
      case 'train': say('Под городом загудел поезд', 'gold'); break;
      case 'box': {
        const v = BOX_CONTENT[ev.content] || {};
        say(`${ev.toName} открывает коробку: ${v.kind === 'curse' ? 'проклятие' : 'подарок'} «${v.name || ev.content}»`, v.kind === 'curse' ? 'red' : 'gold');
        pop('box', ev);
        break;
      }
      case 'mole_reveal': say(`Крот раскрыт: ${ev.name}`, 'red'); pop('unmask', ev); break;
      case 'box_reveal':
        say(ev.guessed ? `Чат ${ev.toName} угадал: прислал(а) ${ev.fromName}` : `Чат ${ev.toName} не угадал отправителя`, ev.guessed ? 'gold' : '');
        reveal(ev);
        break;
      default:
        if (ev.text) { say(`${ev.head || 'Телеграмма'}: ${ev.text}`); pop('tele', { head: ev.head || (ev.kind === 'pigeon' ? 'Голубь сливает' : ev.kind === 'tree' ? 'Ёлку видели' : 'Телеграмма'), text: ev.text }); }
    }
  }
}

// ── всплывающие события: по одному, в очереди ──
const q = [];
let showing = false;
function pop(kind, data) { q.push([kind, data]); if (!showing) next(); }
async function next() {
  showing = true;
  while (q.length) {
    const [kind, d] = q.shift();
    const el = $('#pop');
    const hold = { box: 0, unmask: 14000, mole: 9000, train: 8000, stamp: 7000, news: 9000, tele: 7000 }[kind];
    el.className = 'air-pop on ' + kind;
    el.innerHTML = render(kind, d);
    if (kind === 'box') { await boxShow(el, d); continue; }
    await wait(hold);
    el.classList.remove('on');
    await wait(600);
  }
  showing = false;
}
function render(kind, d) {
  if (kind === 'unmask') return `<div class="pp-card"><small>Афер Гопо снимает маску</small><b>Крот: ${esc(d.name)}</b><p>Тайное задание: «${esc(d.task)}»</p></div>`;
  if (kind === 'mole') return `<div class="pp-card"><small>Афер Гопо</small><b>Конверты розданы</b><p>Каждый гость получил конверт. В одном из них тайное задание на первый матч. Среди нас крот.</p></div>`;
  if (kind === 'train') return `<div class="pp-card"><small>Депо «Северъ»</small><b>Поезд прибыл</b><p>Дед Мороз вышел на перрон. Сейчас он решит, кто получит подарок, а кто уголь.</p></div>`;
  if (kind === 'stamp') return `<div class="pp-card"><small>Печать Деда Мороза</small><b>${esc(d.name)}</b><div class="pp-seal">${esc(d.stamp)}</div>${d.note ? `<p>«${esc(d.note)}»</p>` : ''}</div>`;
  if (kind === 'news') return `<div class="pp-card news"><small>«Ночной вѣстникъ» · ${d.by ? 'экстренный выпуск' : 'сенсация'}</small><p>${esc(d.text)}</p>${d.by ? `<p class="by">Репортаж: ${esc(d.by)}</p>` : ''}</div>`;
  if (kind === 'tele') return `<div class="pp-tele"><b>${esc(d.head)}</b><span>${esc(d.text)}</span></div>`;
  if (kind === 'box') {
    const v = BOX_CONTENT[d.content] || { name: d.content, text: '', kind: 'gift' };
    return `<div class="pp-box ${v.kind}"><div class="pp-for">Коробка для <b>${esc(d.toName)}</b></div>
      <svg viewBox="0 0 220 200" class="bx-svg"><path d="M30 90 h160 v100 h-160 Z" fill="#5c0d16"/><path d="M100 90 h20 v100 h-20 Z" fill="#c9a24a"/>
      <g class="bx-lid"><path d="M20 60 h180 v34 h-180 Z" fill="#7a1420"/><path d="M98 60 h24 v34 h-24 Z" fill="#e8cd85"/><path d="M110 60 C70 20 60 50 108 58 M110 60 C150 20 160 50 112 58" stroke="#e8cd85" stroke-width="9" fill="none"/></g></svg>
      <div class="pp-in"><small>${v.kind === 'curse' ? 'проклятие на матч 2' : 'подарок на матч 2'}</small><b>${esc(v.name)}</b><p>${esc(v.text)}</p>${d.note ? `<blockquote>«${esc(d.note)}»</blockquote>` : ''}</div>
      <div class="pp-guess"><span>Чат ${esc(d.toName)}, кто прислал? Пишите ник!</span><i class="pp-timer"></i></div>
      <div class="pp-reveal"></div></div>`;
  }
  return '';
}
let revealFn = null;
async function boxShow(el, d) {
  await wait(1800);
  el.classList.add('opened');
  await wait(2600);
  el.classList.add('guessing');
  // ждём, пока ведущая отметит «угадали / не угадали», максимум 3 минуты
  // ведущая могла отметить догадку ещё до того, как коробка открылась на экране
  const early = early_reveals[d.toName]; delete early_reveals[d.toName];
  const ev = early || await new Promise(res => { revealFn = e => e.toName === d.toName && (res(e), true); setTimeout(() => res(null), 180000); });
  revealFn = null;
  if (ev) {
    el.querySelector('.pp-reveal').innerHTML = ev.guessed
      ? `<div class="pp-seal">Прислал(а): ${esc(ev.fromName)}</div>${ev.curse ? '<p>Проклятие возвращается к отправителю!</p>' : ''}`
      : '<div class="pp-seal grey">Тайна до финала</div>';
    el.classList.add('revealed');
    await wait(7000);
  }
  el.classList.remove('on', 'opened', 'guessing', 'revealed');
  await wait(600);
}
const early_reveals = {};
function reveal(ev) { if (!revealFn?.(ev)) early_reveals[ev.toName] = ev; }
