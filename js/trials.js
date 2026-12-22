// Испытания: настоящие мини-игры внутри сцены. Бит { type: 'trial', game, ok, fail, ...параметры }.
// Каждая игра рисуется на сцене поверх декорации, ждёт действий игрока и возвращает { ok, data }.
import { itemIcon } from './items.js';
import { esc } from './cinema.js';

const wait = ms => new Promise(r => setTimeout(r, ms));

// общий каркас: заголовок, подсказка, фитиль-таймер, строка статуса
function frame(c, { kind = 'испытание', title, hint, timer, cls }) {
  const host = c.el.trial;
  host.className = 'cn-trial on ' + (cls || '');
  host.innerHTML = `<div class="tr-head"><small>${esc(kind)}</small><b>${esc(title)}</b>${hint ? `<p>${esc(hint)}</p>` : ''}</div>
    <div class="tr-body"></div><div class="tr-msg"></div>${timer ? `<div class="tr-fuse"><i style="--t:${timer}ms"></i></div>` : ''}`;
  const body = host.querySelector('.tr-body');
  const msgEl = host.querySelector('.tr-msg');
  let msgT = null;
  const msg = (t, bad = false, ms = 2600) => {
    msgEl.textContent = t;
    msgEl.classList.toggle('bad', bad);
    msgEl.classList.add('on');
    clearTimeout(msgT);
    if (ms) msgT = setTimeout(() => msgEl.classList.remove('on'), ms);
  };
  const close = async () => { host.classList.add('out'); await wait(500); host.className = 'cn-trial'; host.innerHTML = ''; };
  return { host, body, msg, close };
}

// ───────────── Перегоревшая вывеска: собрать слово из неоновых букв ─────────────
async function sign(c, b) {
  const word = [...b.word];
  const letters = [...word, ...(b.decoys || '')];
  // перемешиваем одинаково при каждом запуске, чтобы чат мог подсказывать по местам
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = letters.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [letters[i], letters[j]] = [letters[j], letters[i]]; }
  const timer = b.timer || 80000;
  const f = frame(c, { title: b.title || 'Перегоревшая вывеска', hint: b.hint, timer, cls: 'tr-sign' });
  f.body.innerHTML = `<div class="sg-board">${word.map((_, i) => `<button class="sg-slot" data-i="${i}"><span></span></button>`).join('')}<i class="bolt l"></i><i class="bolt r"></i></div>
    <div class="sg-sub">${esc(b.under || '')}</div>
    <div class="sg-tray">${letters.map((ch, i) => `<button class="sg-tile" data-t="${i}" style="--d:${(i * 0.37) % 1.6}s">${esc(ch)}</button>`).join('')}</div>
    <div class="tr-keys">нажимай на буквы или печатай их на клавиатуре · по букве в слоте можно вернуть её назад</div>`;
  const slots = [...f.body.querySelectorAll('.sg-slot')];
  const tiles = [...f.body.querySelectorAll('.sg-tile')];
  const placed = Array(word.length).fill(null); // индекс плашки в каждом слоте
  // помощь: первые буквы уже горят, каждая ошибка зажигает ещё одну, по таймеру вывеска загорается сама
  const locked = new Set();
  const lockNext = () => {
    const i = word.findIndex((_, k) => !locked.has(k));
    if (i < 0) return;
    const ti = letters.findIndex((l, k) => l === word[i] && !placed.includes(k));
    placed[i] = ti; locked.add(i);
  };
  for (let k = 0; k < (b.lock || 0); k++) lockNext();
  let tries = b.help ? Infinity : (b.tries || 3);
  let busy = false;

  return new Promise(res => {
    let to = null;
    const finish = async ok => {
      if (busy === 'done') return;
      busy = 'done';
      clearTimeout(to);
      removeEventListener('keydown', onKey);
      await wait(ok ? 1400 : 900);
      await f.close();
      res({ ok, data: { tries: b.help ? 0 : (b.tries || 3) - tries } });
    };
    const draw = () => {
      slots.forEach((s, i) => {
        s.querySelector('span').textContent = placed[i] == null ? '' : letters[placed[i]];
        s.classList.toggle('full', placed[i] != null);
        s.classList.toggle('lock', locked.has(i));
      });
      tiles.forEach((t, i) => t.classList.toggle('used', placed.includes(i)));
    };
    const check = async () => {
      if (placed.includes(null)) return;
      busy = true;
      const guess = placed.map(i => letters[i]).join('');
      await wait(350);
      if (guess === word.join('')) {
        f.host.classList.add('win');
        for (let i = 0; i < slots.length; i++) { slots[i].classList.add('lit'); c.audio?.sfx('tick'); await wait(140); }
        c.audio?.sfx('chime');
        f.msg(b.win || 'Вывеска вспыхнула!', false, 0);
        return finish(true);
      }
      tries--;
      c.audio?.sfx('blackout');
      f.host.classList.add('spark');
      setTimeout(() => f.host.classList.remove('spark'), 700);
      if (tries <= 0) { f.msg('Пш-ш-ш. Вывеска перегорела окончательно.', true, 0); return finish(false); }
      f.msg(b.help ? `«${guess}»? Искры. Не то слово. Ещё одна буква загорелась сама.` : `«${guess}»? Искры. Не то слово. Попыток осталось: ${tries}`, true);
      await wait(700);
      for (let i = 0; i < placed.length; i++) if (!locked.has(i)) placed[i] = null;
      if (b.help) lockNext();
      draw();
      busy = false;
    };
    const put = ti => {
      if (busy || placed.includes(ti)) return;
      const k = placed.indexOf(null);
      if (k < 0) return;
      placed[k] = ti;
      c.audio?.sfx('pick');
      draw();
      check();
    };
    tiles.forEach((t, i) => t.addEventListener('click', e => { e.stopPropagation(); put(i); }));
    slots.forEach((s, i) => s.addEventListener('click', e => {
      e.stopPropagation();
      if (busy || placed[i] == null || locked.has(i)) return;
      placed[i] = null;
      draw();
    }));
    const onKey = e => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.code === 'Backspace') { const k = placed.map((x, i) => x != null && !locked.has(i)).lastIndexOf(true); if (k >= 0 && !busy) { placed[k] = null; draw(); } return; }
      const ch = (e.key || '').toUpperCase();
      const ti = letters.findIndex((l, i) => l === ch && !placed.includes(i));
      if (ti >= 0) put(ti);
    };
    addEventListener('keydown', onKey);
    to = setTimeout(async () => {
      if (!b.help) { f.msg('Время вышло. Вывеска погасла.', true, 0); return finish(false); }
      // время вышло: Афер дует на трубки, и вывеска загорается сама
      busy = true;
      word.forEach((_, i) => { if (!locked.has(i)) { placed[i] = null; } });
      word.forEach((_, i) => { if (!locked.has(i)) lockNext(); });
      draw();
      f.host.classList.add('win');
      slots.forEach(sl => sl.classList.add('lit'));
      c.audio?.sfx('chime');
      f.msg(b.timeout || 'Афер дует на трубки, и вывеска вспыхивает сама.', false, 0);
      finish(true);
    }, timer);
    draw();
  });
}

// ───────────── Весы ломбарда: перевесить осколок своими вещами ─────────────
// Вес и мнение крысы по каждому предмету. Вес игрок не видит, только наклон коромысла.
export const PAWN = {
  'Золотой ключ': [5, 'Мой клю… То есть какой интересный ключ. Беру не глядя.'],
  'Благословение Афер': [4, 'Ангельское! С нимбом! Ох, она будет в ярости. Беру.'],
  'Блёстки со Звезды': [2, 'Звёздная пыль. Блестит. Я люблю, когда блестит.'],
  'Визитка ломбарда': [1, 'Моя же визитка. Ну хоть бумага хорошая.'],
  'Леденец': [1, 'Сахар. Пф. Ну ладно, к чаю.'],
  'Свеча': [1, 'Огарок. Беру, у меня в подвале темновато.'],
  'Морковка': [1, 'Морковь? Я похож на кролика? Не отвечай.'],
  'Буква «Ё»': [6, 'Нет-нет-нет. Это уже было моё. Ладно, приму обратно, раз принесли.'],
  'Билет на поезд': [2, 'Билет до Депо. Продам втридорога. Беру.'],
  'Ключи от такси': [2, 'Такси! Всегда хотел свою машину. Буду возить сыр.'],
  'Счастливая монета': [2, 'Монета, которая всегда падает орлом? Мне нравится твой стиль.'],
  'Посылка для Ёлки': [3, 'Посылка для Ёлки… Тяжёлая. Тикает? Нет? Беру.'],
  'Блокнот репортёра': [1, 'Блокнот с чужими секретами? Почитаю на ночь.'],
  'Полицейский значок': [2, 'Значок! Наконец-то у меня будет ордер на всё.'],
  'Колода без масти': [3, 'Моя прелесть вернулась? Беру обратно, и на этот раз навсегда.'],
  'Квитанция счётчика': [1, 'Бумажка с чужим долгом. Долги я люблю.'],
  'Чаевые от Ёлки': [2, 'Тёплая шишка. Подложу под подушку.'],
  'Расписка Ёлки': [1, 'Подпись Ёлки! Подделаю пару векселей.'],
  'Первая полоса': [1, 'Газета? Заверну в неё селёдку.'],
  'Протокол': [1, 'Протокол? Сожгу на всякий случай. Беру.'],
};
const SOUL = 3;
const KEEP = new Set(['Квитанция счётчика', 'Ключи от такси', 'Посылка для Ёлки', 'Блокнот репортёра', 'Полицейский значок', 'Колода без масти', 'Счастливая монета', 'Чаевые от Ёлки', 'Расписка Ёлки', 'Первая полоса', 'Протокол']);

async function scale(c, b) {
  const p = c.state.player;
  const price = typeof b.price === 'function' ? b.price(c.state) : (b.price ?? 3);
  // вещи ролей и личных дел крысе не продаются, иначе дело уже не закрыть
  const own = (p.items || []).filter(it => !KEEP.has(it));
  const f = frame(c, { kind: 'торг', title: 'Весы Ломбарда душъ', hint: b.hint, cls: 'tr-scale' });
  f.body.innerHTML = `
    <div class="sc-rig">
      <svg class="sc-svg" viewBox="0 0 1000 520">
        <defs><linearGradient id="scb" x1="0" x2="1"><stop offset="0" stop-color="#5e4415"/><stop offset=".5" stop-color="#ecd08a"/><stop offset="1" stop-color="#5e4415"/></linearGradient></defs>
        <path d="M470 500 h60 l-10 -26 h-40 Z M490 474 V120 h20 V474 Z" fill="url(#scb)"/><circle cx="500" cy="112" r="22" fill="url(#scb)"/>
        <g class="sc-beam"><path d="M150 110 H850" stroke="url(#scb)" stroke-width="14" stroke-linecap="round"/>
          <g class="sc-pan l"><path d="M150 110 L90 300 M150 110 L210 300" stroke="#c9a24a" stroke-width="2.5"/><path d="M60 300 h180 q-10 40 -90 44 q-80 -4 -90 -44 Z" fill="url(#scb)"/></g>
          <g class="sc-pan r"><path d="M850 110 L790 300 M850 110 L910 300" stroke="#c9a24a" stroke-width="2.5"/><path d="M760 300 h180 q-10 40 -90 44 q-80 -4 -90 -44 Z" fill="url(#scb)"/></g>
          <path class="sc-needle" d="M500 112 V40" stroke="#a3141f" stroke-width="6" stroke-linecap="round"/></g>
      </svg>
      <div class="sc-load l"><div class="sc-shard" title="Осколок Звезды"><svg viewBox="0 0 64 64"><path d="M32 4 L40 26 L62 30 L44 42 L50 62 L32 50 L14 62 L20 42 L2 30 L24 26 Z" fill="#ffd86b" stroke="#fff0c0" stroke-width="2"/></svg></div></div>
      <div class="sc-load r"></div>
    </div>
    <div class="sc-say"></div>
    <div class="sc-box">${own.map(it => `<button class="prop sc-item" data-item="${esc(it)}">${itemIcon(it)}<span class="tip"><b>${esc(it)}</b></span></button>`).join('')}
      <button class="prop sc-soul" title="Кусочек души"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M32 8 C44 20 48 30 46 40 C44 52 36 58 32 58 C28 58 20 52 18 40 C16 30 20 20 32 8 Z"/><path d="M26 34 q6 8 12 0" /><circle cx="27" cy="28" r="2" fill="currentColor"/><circle cx="37" cy="28" r="2" fill="currentColor"/></svg><span class="tip"><b>Кусочек души</b><i>Крыса запишет долг. До утра.</i></span></button>
    </div>
    <div class="tr-row"><button class="tr-btn deal" disabled>Ударить по рукам</button><button class="tr-btn ghost leave">Уйти без сделки</button></div>`;
  const beam = f.body.querySelector('.sc-beam');
  const loadR = f.body.querySelector('.sc-load.r');
  const say = f.body.querySelector('.sc-say');
  const dealBtn = f.body.querySelector('.deal');
  const onPan = new Set();
  let soul = false;
  const weight = () => [...onPan].reduce((s, it) => s + (PAWN[it]?.[0] ?? 1), 0) + (soul ? SOUL : 0);
  const talk = t => { say.textContent = t; say.classList.remove('pop'); void say.offsetWidth; say.classList.add('pop'); };
  const draw = () => {
    const d = Math.max(-1, Math.min(1, (weight() - price) / 3));
    const ang = (-d * 11).toFixed(1); // правая чаша тяжелее — коромысло клонится вправо
    beam.style.transform = `rotate(${-ang}deg)`;
    const dy = (-ang * 7.2).toFixed(0);
    f.body.querySelector('.sc-load.l').style.transform = `translateY(${-dy}px)`;
    loadR.style.transform = `translateY(${dy}px)`;
    loadR.innerHTML = [...onPan].map(it => `<span class="sc-on">${itemIcon(it)}</span>`).join('') + (soul ? '<span class="sc-on soul">✦</span>' : '');
    f.body.querySelectorAll('.sc-item').forEach(btn => btn.classList.toggle('held', onPan.has(btn.dataset.item)));
    f.body.querySelector('.sc-soul').classList.toggle('held', soul);
    dealBtn.disabled = weight() < price;
  };
  talk(b.open || 'Клади на весы что не жалко. Перевесишь осколок — он твой. Не перевесишь — до свидания.');
  draw();
  return new Promise(res => {
    const end = async (ok) => {
      if (ok) {
        c.audio?.sfx('stamp');
        talk(b.done || 'По рукам! Приятно иметь с тобой дело. Почти.');
        await wait(1500);
      }
      await f.close();
      res({ ok, data: { items: ok ? [...onPan] : [], soul: ok && soul } });
    };
    f.body.querySelectorAll('.sc-item').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation();
      const it = btn.dataset.item;
      if (onPan.has(it)) { onPan.delete(it); talk('Передумал? Ну-ну.'); } else { onPan.add(it); talk(PAWN[it]?.[1] || 'Хм. Странная вещь. Беру на вес.'); }
      c.audio?.sfx('pick');
      draw();
    }));
    f.body.querySelector('.sc-soul').addEventListener('click', e => {
      e.stopPropagation();
      soul = !soul;
      talk(soul ? 'Кусочек души! Маленький, с краешку. Запишу в книгу. До утра выкупишь, если что.' : 'Душу обратно? Как скажешь. Пока.');
      c.audio?.sfx(soul ? 'halo' : 'pick');
      draw();
    });
    dealBtn.addEventListener('click', e => { e.stopPropagation(); if (!dealBtn.disabled) end(true); });
    f.body.querySelector('.leave').addEventListener('click', e => { e.stopPropagation(); end(false); });
  });
}

// ───────────── Крыши: прыжки на реакцию ─────────────
async function jumps(c, b) {
  const n = b.n || 4;
  let lives = (b.lives ?? 1) + (c.state.player.luck ? 1 : 0);
  const f = frame(c, { kind: 'испытание', title: b.title || 'Прыжки по крышам', hint: b.hint, cls: 'tr-jumps' });
  const roofs = Array.from({ length: n + 1 }, (_, i) => i);
  const RX = i => 80 + i * (1560 / n);
  f.body.innerHTML = `
    <div class="jp-scene"><svg viewBox="0 0 1760 360">
      ${roofs.map(i => { const x = RX(i), h = 150 + ((i * 53) % 70); return `<path d="M${x - 70} 360 V${360 - h} l20 -18 h100 l20 18 V360 Z" fill="#2a1620" stroke="#5e4415" stroke-width="2"/><path d="M${x - 74} ${360 - h} h148" stroke="#e6dfd3" stroke-width="7"/><rect x="${x + 20}" y="${360 - h - 60}" width="22" height="42" fill="#0b0709"/>`; }).join('')}
      <path d="M0 356 H1760" stroke="#1a0b10" stroke-width="8"/>
    </svg><div class="jp-who"><svg viewBox="0 0 40 70"><circle cx="20" cy="12" r="9" fill="#efe3c4"/><path d="M8 66 L12 26 h16 L32 66 Z" fill="#a3141f"/><path d="M6 6 h28 v-4 h-28 Z M12 2 v-6 h16 v6" fill="#0b0709"/></svg></div></div>
    <div class="jp-gauge"><i class="zone"></i><i class="mark"></i></div>
    <div class="tr-row"><button class="tr-btn jump">Прыжок!</button><span class="jp-lives"></span></div>
    <div class="tr-keys">жми «Прыжок» или пробел, когда огонёк в золотой зоне</div>`;
  const who = f.body.querySelector('.jp-who');
  const zone = f.body.querySelector('.zone');
  const mark = f.body.querySelector('.mark');
  const livesEl = f.body.querySelector('.jp-lives');
  let at = 0, t0 = performance.now(), raf = 0, pos = 0, done = false, z = { a: 0.4, w: 0.2 };
  const place = () => {
    const h = 150 + ((at * 53) % 70);
    who.style.left = (RX(at) / 1760 * 100) + '%';
    who.style.bottom = ((h + 10) / 360 * 100) + '%';
  };
  const newZone = () => {
    const w = Math.max(0.08, 0.22 - at * 0.035) + (c.state.player.luck ? 0.04 : 0);
    z = { a: 0.15 + Math.random() * (0.7 - w), w };
    zone.style.left = z.a * 100 + '%';
    zone.style.width = z.w * 100 + '%';
  };
  const showLives = () => { livesEl.textContent = lives > 0 ? `можно оступиться ещё ${lives} раз${lives > 1 ? 'а' : ''}` : 'ещё ошибка, и ты упадёшь'; };
  const loop = now => {
    const speed = 0.9 + at * 0.28;
    pos = (Math.sin((now - t0) / 1000 * speed * Math.PI) + 1) / 2;
    mark.style.left = pos * 100 + '%';
    raf = requestAnimationFrame(loop);
  };
  place(); newZone(); showLives();
  raf = requestAnimationFrame(loop);
  return new Promise(res => {
    const finish = async ok => {
      done = true;
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey);
      await wait(1300);
      await f.close();
      res({ ok, data: { reached: at } });
    };
    let cool = false;
    const jump = async () => {
      if (done || cool) return;
      cool = true;
      const hit = pos >= z.a && pos <= z.a + z.w;
      if (hit) {
        at++;
        c.audio?.sfx('whoosh');
        who.classList.add('leap');
        place();
        setTimeout(() => who.classList.remove('leap'), 500);
        if (at >= n) { f.msg('Последняя крыша! Ты на месте.'); c.audio?.sfx('chime'); return finish(true); }
        newZone();
        f.msg(['Есть!', 'Чисто!', 'Как кошка!', 'Ещё одна!'][at % 4]);
      } else {
        lives--;
        c.audio?.sfx('blackout');
        who.classList.add('slip');
        setTimeout(() => who.classList.remove('slip'), 600);
        if (lives < 0) {
          who.classList.add('fall');
          f.msg('Нога поехала по льду… Падение!', true, 0);
          return finish(false);
        }
        f.msg('Скользко! Удержался за водосток.', true);
        showLives();
      }
      setTimeout(() => (cool = false), 350);
    };
    const onKey = e => { if (e.code === 'Space') jump(); };
    addEventListener('keydown', onKey);
    f.body.querySelector('.jump').addEventListener('click', e => { e.stopPropagation(); jump(); });
  });
}

// ───────────── Башенные часы: перевести стрелки ржавыми шестернями ─────────────
async function clock(c, b) {
  const start = b.start ?? 575; // 9:35 в минутах от 12:00
  const target = b.target ?? 0;
  const limit = b.moves || 9;
  const ops = b.ops || [[60, 'Гиря', '+1 час'], [20, 'Большая шестерня', '+20 минут'], [-5, 'Малая шестерня', '−5 минут']];
  const timer = b.timer || 120000;
  const f = frame(c, { kind: 'головоломка', title: b.title || 'Башенные часы', hint: b.hint, timer, cls: 'tr-clock' });
  const R = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  f.body.innerHTML = `
    <div class="ck-wrap"><svg class="ck-face" viewBox="0 0 400 400">
      <circle cx="200" cy="200" r="192" fill="#170a08" stroke="#c9a24a" stroke-width="8"/><circle cx="200" cy="200" r="170" fill="#e6d6b2"/>
      <circle cx="200" cy="200" r="166" fill="none" stroke="#6e521c" stroke-width="2"/>
      ${Array.from({ length: 60 }, (_, i) => { const a = i * 6 * Math.PI / 180; const r1 = i % 5 ? 160 : 150; return `<path d="M${200 + Math.sin(a) * r1} ${200 - Math.cos(a) * r1} L${200 + Math.sin(a) * 166} ${200 - Math.cos(a) * 166}" stroke="#2a1a12" stroke-width="${i % 5 ? 1.5 : 4}"/>`; }).join('')}
      ${R.map((t, i) => { const a = i * 30 * Math.PI / 180; return `<text x="${200 + Math.sin(a) * 122}" y="${210 - Math.cos(a) * 122}" text-anchor="middle" font-size="${i === 0 ? 30 : 24}" fill="${i === 0 ? '#a3141f' : '#2a1a12'}" font-family="Old Standard TT, serif">${t}</text>`; }).join('')}
      <g class="ck-h"><path d="M200 214 L192 200 L200 100 L208 200 Z" fill="#0b0709"/><circle cx="200" cy="118" r="9" fill="none" stroke="#0b0709" stroke-width="4"/></g>
      <g class="ck-m"><path d="M200 222 L195 200 L200 52 L205 200 Z" fill="#0b0709"/><path d="M200 70 l-9 16 h18 Z" fill="#a3141f"/></g>
      <circle cx="200" cy="200" r="12" fill="#c9a24a"/></svg></div>
    <div class="ck-time"></div>
    <div class="tr-row ck-ops">${ops.map(([d, name, lbl], i) => `<button class="tr-btn op" data-i="${i}"><b>${esc(name)}</b><small>${esc(lbl)}</small></button>`).join('')}<button class="tr-btn ghost reset">Сбросить</button></div>
    <div class="tr-keys">цифры 1–${ops.length} крутят шестерни · ходов на одну попытку: ${limit}</div>`;
  const h = f.body.querySelector('.ck-h'), m = f.body.querySelector('.ck-m'), tEl = f.body.querySelector('.ck-time');
  let total = start, left = limit, turns = 0, done = false;
  // стрелки крутятся только вперёд по накопленному углу, чтобы не прыгать через полный круг
  let mAng = start * 6, hAng = start * 0.5;
  const fmt = v => { const x = ((v % 720) + 720) % 720; const hh = Math.floor(x / 60) || 12; return `${hh}:${String(x % 60).padStart(2, '0')}`; };
  const draw = () => {
    m.style.transform = `rotate(${mAng}deg)`;
    h.style.transform = `rotate(${hAng}deg)`;
    tEl.innerHTML = `на часах <b>${fmt(total)}</b> · ходов осталось: <b>${left}</b>`;
  };
  draw();
  return new Promise(res => {
    const finish = async ok => {
      if (done) return;
      done = true;
      clearTimeout(to);
      removeEventListener('keydown', onKey);
      await wait(ok ? 1800 : 900);
      await f.close();
      res({ ok, data: { turns } });
    };
    const step = async i => {
      if (done || left <= 0) return;
      const d = ops[i][0];
      total += d; mAng += d * 6; hAng += d * 0.5; left--; turns++;
      c.audio?.sfx('tick');
      draw();
      if (((total % 720) + 720) % 720 === target) {
        f.host.classList.add('win');
        f.msg(b.win || 'Полночь! Часы бьют.', false, 0);
        for (let k = 0; k < 3; k++) { c.audio?.sfx('clock'); await wait(500); }
        return finish(true);
      }
      if (left <= 0) {
        f.msg('Шестерни заклинило. Сбрось и попробуй заново.', true, 0);
        c.audio?.sfx('blackout');
      }
    };
    const reset = () => {
      if (done) return;
      const back = total - start;
      total = start; mAng -= back * 6; hAng -= back * 0.5; left = limit;
      f.msg('Стрелки со скрипом вернулись назад.');
      draw();
    };
    f.body.querySelectorAll('.op').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); step(Number(btn.dataset.i)); }));
    f.body.querySelector('.reset').addEventListener('click', e => { e.stopPropagation(); reset(); });
    const onKey = e => { const k = Number(e.key); if (k >= 1 && k <= ops.length) step(k - 1); if (e.code === 'Backspace') reset(); };
    addEventListener('keydown', onKey);
    const to = setTimeout(() => { f.msg('Время вышло. Механизм замер.', true, 0); finish(false); }, timer);
  });
}


// ───────────── Шкатулка крысы: колёсики с цифрами, правильная цифра щёлкает под пальцами ─────────────
async function lockbox(c, b) {
  const n = b.wheels || 3;
  const code = Array.from({ length: n }, () => Math.floor(Math.random() * 10));
  const val = code.map(d => (d + 3 + Math.floor(Math.random() * 5)) % 10); // начинаем не на правильной цифре
  const tries = b.tries || 3;
  const timer = b.timer || 60000;
  const f = frame(c, { kind: 'ловкость рук', title: b.title || 'Шкатулка', hint: b.hint, timer, cls: 'tr-lock' });
  f.body.innerHTML = `<div class="lk-box">${code.map((_, i) => `<div class="lk-wheel" data-i="${i}">
      <button class="lk-up" aria-label="вверх">▲</button>
      <div class="lk-win"><i class="prev"></i><b></b><i class="next"></i></div>
      <button class="lk-down" aria-label="вниз">▼</button><span class="lk-spark">щёлк</span></div>`).join('')}</div>
    <div class="tr-row"><button class="tr-btn open">Открыть крышку</button></div>
    <div class="tr-keys">← → выбрать колёсико · ↑ ↓ крутить · Enter открыть · попыток без шума: <b class="lk-left">${tries}</b></div>`;
  const wheels = [...f.body.querySelectorAll('.lk-wheel')];
  let sel = 0, left = tries, done = false;
  const draw = () => wheels.forEach((w, i) => {
    w.classList.toggle('sel', i === sel);
    w.querySelector('b').textContent = val[i];
    w.querySelector('.prev').textContent = (val[i] + 9) % 10;
    w.querySelector('.next').textContent = (val[i] + 1) % 10;
  });
  draw();
  return new Promise(res => {
    const finish = async ok => {
      if (done) return;
      done = true;
      clearTimeout(to);
      removeEventListener('keydown', onKey);
      await wait(ok ? 1600 : 1000);
      await f.close();
      res({ ok, data: { tries: tries - left } });
    };
    const turn = (i, d) => {
      if (done) return;
      sel = i;
      val[i] = (val[i] + d + 10) % 10;
      c.audio?.sfx('tick');
      draw();
      const w = wheels[i];
      w.classList.remove('click');
      if (val[i] === code[i]) { void w.offsetWidth; w.classList.add('click'); c.audio?.sfx('pick'); }
      if (b.glow) w.classList.toggle('ok', val[i] === code[i]);
    };
    const open = () => {
      if (done) return;
      if (val.every((v, i) => v === code[i])) {
        f.host.classList.add('win');
        f.msg(b.win || 'Крышка поддаётся без звука.', false, 0);
        c.audio?.sfx('chime');
        return finish(true);
      }
      left--;
      f.body.querySelector('.lk-left').textContent = left;
      f.host.classList.remove('shake'); void f.host.offsetWidth; f.host.classList.add('shake');
      c.audio?.sfx('blackout');
      if (left <= 0) { f.msg('Крышка грохнула. Под шкафом стихло: крыса услышала.', true, 0); return finish(false); }
      f.msg(`Заперто. Крышка звякнула, крыса под шкафом насторожилась. Ещё ${left === 1 ? 'одна попытка' : left + ' попытки'}.`, true);
    };
    wheels.forEach((w, i) => {
      w.querySelector('.lk-up').addEventListener('click', e => { e.stopPropagation(); turn(i, 1); });
      w.querySelector('.lk-down').addEventListener('click', e => { e.stopPropagation(); turn(i, -1); });
      w.addEventListener('wheel', e => { e.preventDefault(); turn(i, e.deltaY < 0 ? 1 : -1); }, { passive: false });
    });
    f.body.querySelector('.open').addEventListener('click', e => { e.stopPropagation(); open(); });
    const onKey = e => {
      if (e.code === 'ArrowLeft') { sel = (sel + n - 1) % n; draw(); }
      else if (e.code === 'ArrowRight') { sel = (sel + 1) % n; draw(); }
      else if (e.code === 'ArrowUp') turn(sel, 1);
      else if (e.code === 'ArrowDown') turn(sel, -1);
      else if (e.code === 'Enter') open();
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', onKey);
    const to = setTimeout(() => { f.msg('Крыса вылезает из-под шкафа с монетой в зубах.', true, 0); finish(false); }, timer);
  });
}

export const TRIALS = { sign, scale, jumps, clock, lockbox };
