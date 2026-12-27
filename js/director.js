// Суфлёрская будка: пульт ведущей. Все данные живые (onSnapshot), все кнопки пишут на сервер.
import {
  auth, db, signInAdmin, signOutUser, waitUser, ADMIN_UID, clean, normCode,
  doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection, onSnapshot, serverTimestamp,
  query, orderBy, limit, getDocs, where, writeBatch, col, rdoc, roomRef,
} from './net.js';
import { ROLES, ROLE_ORDER } from './roles.js';
import { ITEMS, itemIcon } from './items.js';
import { LOCATIONS, SCENES, SCENE_NAMES, SECRETS, INBOX_NAMES, TRIAL_NAMES } from './world.js';
import { MOLE_TASKS } from './scenes/mole.js';
import { BOX_CONTENT, CURSES, GIFTS } from './boxes.js';
import { QUESTS } from './quests.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ONLINE_MS = 45000;
const SANTA_READY = true;
const CANDLES = 5;
const WORDS = ['ВОРОН', 'СВЕЧА', 'КОМЕТА', 'ЛУНА', 'ГОЛУБЬ', 'ПОЕЗД', 'КЛЮЧ', 'ФОНАРЬ', 'БУБЕН', 'МЕТЕЛЬ', 'САНИ', 'ИНЕЙ', 'ВЕРТЕП', 'ШПИЛЬ', 'ОМЕЛА'];
const roleTitle = (id, kind) => (kind === 'santa' ? 'Дед Мороз' : ROLES[id]?.title || id || '');
const locTitle = id => LOCATIONS[id]?.title || (id ? id : 'ещё не вошёл');
const time = ts => (ts?.toDate ? ts.toDate() : new Date(ts || Date.now())).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

let room = null;
let unsub = [];
const S = { room: {}, players: {}, pub: {}, events: [], claims: {}, verdicts: {}, mole: null, boxes: {}, filter: null };

// ── вход ──
const user = await waitUser();
if (user?.uid === ADMIN_UID) openBooth(); else $('#gate').classList.remove('hidden');
$('#login').onclick = async () => {
  $('#loginErr').textContent = '';
  try {
    const u = await signInAdmin($('#email').value.trim(), $('#pass').value);
    if (u.uid !== ADMIN_UID) { $('#loginErr').textContent = 'Этот аккаунт не ведущей.'; await signOutUser(); return; }
    openBooth();
  } catch (e) {
    $('#loginErr').textContent = e.code === 'auth/invalid-credential' || e.code === 'auth/wrong-password' ? 'Неверная почта или пароль.' : (e.message || 'Не получилось войти.');
  }
};
$('#pass').addEventListener('keydown', e => { if (e.key === 'Enter') $('#login').click(); });
$('#logout').onclick = async () => { await signOutUser(); location.reload(); };

async function openBooth() {
  $('#gate').classList.add('hidden');
  $('#booth').classList.remove('hidden');
  $('#gRole').innerHTML = ROLE_ORDER.map(k => `<option value="${k}">${ROLES[k].title}</option>`).join('') + (SANTA_READY ? '<option value="santa">Дед Мороз (платный гость)</option>' : '');
  setInterval(() => ($('#clock').textContent = new Date().toLocaleTimeString('ru-RU')), 1000);
  setInterval(renderCards, 10000); // гаснут свечи у тех, кто пропал
  await loadRooms();
}

// ── комнаты ──
async function loadRooms(select) {
  const snap = await getDocs(collection(db, 'rooms'));
  const rooms = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  const sel = $('#room');
  sel.innerHTML = rooms.length ? rooms.map(r => `<option value="${r.id}">${esc(r.title || r.id)}</option>`).join('') : '<option value="">комнат пока нет</option>';
  const want = select || localStorage.getItem('zv-room');
  if (want && rooms.some(r => r.id === want)) sel.value = want;
  if (sel.value) watchRoom(sel.value);
}
$('#room').onchange = e => watchRoom(e.target.value);
$('#newRoom').onclick = () => sheet(`<h2>Новая комната</h2><p>Комната — это отдельный мир: свои гости, свои секреты, своя хроника. Для прогона сделай «Репетицию», для эфира — «Эфир 28 декабря».</p>
  <input class="t" placeholder="название" value="Эфир 28 декабря"><div class="row"><button class="plate ok">Создать</button></div>`, root => {
  root.querySelector('.ok').onclick = async () => {
    const id = 'r' + Date.now().toString(36);
    await setDoc(roomRef(id), { title: root.querySelector('.t').value.trim() || 'Комната', phase: 'lobby', createdAt: serverTimestamp() });
    closeSheet();
    await loadRooms(id);
    toast('Комната создана. Фаза: фойе.');
  };
});

function watchRoom(id) {
  unsub.forEach(u => u());
  unsub = [];
  room = id;
  localStorage.setItem('zv-room', id);
  Object.assign(S, { room: {}, players: {}, pub: {}, events: [], claims: {}, verdicts: {}, mole: null, boxes: {}, filter: null });
  const keyed = s => Object.fromEntries(s.docs.map(d => [d.id, d.data()]));
  unsub.push(onSnapshot(roomRef(id), s => { S.room = s.data() || {}; renderPhase(); renderMole(); }));
  unsub.push(onSnapshot(col(id, 'players'), s => { S.players = keyed(s); renderCards(); renderFilters(); }));
  unsub.push(onSnapshot(col(id, 'public'), s => { S.pub = keyed(s); renderCards(); }));
  unsub.push(onSnapshot(col(id, 'claims'), s => { S.claims = keyed(s); renderClaims(); }));
  unsub.push(onSnapshot(col(id, 'verdicts'), s => { S.verdicts = keyed(s); renderVerdicts(); }));
  unsub.push(onSnapshot(rdoc(id, 'hidden', 'mole'), s => { S.mole = s.exists() ? s.data() : null; renderMole(); }));
  unsub.push(onSnapshot(col(id, 'boxes'), s => { S.boxes = keyed(s); renderBoxes(); }));
  unsub.push(onSnapshot(query(col(id, 'events'), orderBy('at', 'desc'), limit(400)), s => { S.events = s.docs.map(d => ({ id: d.id, ...d.data() })); renderFeed(); renderCards(); renderMole(); }));
}

// ── план вечера: что нажать сейчас, что увидят гости, что дальше ──
const PHASE_NAMES = { lobby: 'гости в фойе', play: 'идёт игра', vip: 'поезд', finale: 'игра окончена, у гостей концовки', closed: 'занавес' };
const PHASE_ORDER = ['lobby', 'play', 'vip', 'finale', 'closed'];
const atLeast = ph => PHASE_ORDER.indexOf(S.room.phase || 'lobby') >= PHASE_ORDER.indexOf(ph);
const setPhase = async ph => {
  if (!room) return toast('Сначала создай комнату.');
  await updateDoc(roomRef(room), { phase: ph, phaseAt: serverTimestamp() });
  toast(`Сейчас: ${PHASE_NAMES[ph]}.`);
};
const PACK_TEXT = 'Четыре минуты до занавеса! Нажми «упаковать коробки» внизу экрана и отправь две коробки другим гостям: подарок или проклятие на матч 2.';
const PLAN = [
  { t: '16:50', title: 'Создать комнату и открыть вход', press: 'сначала «Создать комнату», потом «Открыть вход»',
    guests: () => `открывают общую ссылку, вписывают ник и ждут в фойе. Их карточки появятся ниже, в «Труппе». Сейчас в зале: ${guests().length}.`,
    done: () => !!room && !!S.room.open,
    btns: [['Создать комнату', () => $('#newRoom').click(), () => !!room], ['Открыть вход', () => !S.room.open && $('#openEntry').click(), () => !!S.room.open]] },
  { t: '17:00', title: 'Начать игру', press: 'когда все гости в зале',
    guests: () => 'начинается сказочное вступление, потом отель «Полночь». Ищут осколки Звезды около 15 минут.',
    done: () => atLeast('play'), btns: [['Начать игру', () => setPhase('play')]] },
  { t: '17:10', title: 'Выбрать крота и раздать конверты', press: '«Выбрать крота»: кубик сам выберет случайного гостя и задание, потом «Раздать конверты»',
    guests: () => 'каждому приходит конверт от Афер. Задание лежит только в конверте крота, у остальных пусто. Кто крот, видишь только ты.',
    note: () => S.mole ? `Крот: ${S.mole.name}. Задание: «${S.mole.task}»` : '',
    done: () => (S.room.moleOpen || 0) > 0,
    btns: [['Выбрать крота', () => MOLE.pick(), () => !!S.mole], ['Раздать конверты', () => MOLE.envelopes(), () => (S.room.moleOpen || 0) > 0]] },
  { t: '17:11', title: 'Напомнить про коробки', press: 'одна кнопка',
    guests: () => 'приходит телеграмма «упакуйте коробки». Гости жмут «упаковать коробки» внизу экрана и отправляют по две коробки друг другу.',
    note: () => { const n = Object.keys(S.boxes).length; return n ? `Упаковано коробок: ${n}` : ''; },
    done: () => !!S.room.packReminded,
    btns: [['Напомнить', async () => { if (!room) return; await broadcast({ kind: 'pack', head: 'УПАКОВОЧНЫЙ СТОЛ', text: PACK_TEXT }); await updateDoc(roomRef(room), { packReminded: true }); toast('Напоминание ушло всем гостям.'); }]] },
  { t: '17:15', title: 'Закончить игру', press: 'по сценарию: «Занавес, собрано N осколков»',
    guests: () => 'у всех концовка: Звезду возвращают на ёлку, каждый видит свой итог. Вкладку с игрой не закрывают.',
    done: () => atLeast('finale'), btns: [['Закончить игру', () => setPhase('finale')]] },
  { t: '18:15', title: 'Раскрыть крота', press: 'после голосования «Кто крот?». Если не поймали, в 19:05 в Книге непослушных',
    guests: () => 'у всех гостей и на экране эфира появляются имя крота и его задание.',
    done: () => !!S.room.moleRevealed, btns: [['Раскрыть крота', () => MOLE.reveal()]] },
  { t: '18:17', title: 'Распаковка коробок', press: 'у каждой коробки «Открыть», потом «угадал» или «не угадал»',
    guests: () => 'коробка открывается у гостя и на экране эфира. Чат угадывает, кто её прислал.',
    note: () => { const all = Object.values(S.boxes); return all.length ? `Открыто ${all.filter(b => b.opened).length} из ${all.length}` : 'Коробок пока нет: их упаковывают гости в игре.'; },
    done: () => { const all = Object.values(S.boxes); return all.length > 0 && all.every(b => b.opened); },
    btns: [['К коробкам ↓', () => $('#boxes').scrollIntoView({ behavior: 'smooth', block: 'center' })]] },
  { t: '19:20', title: 'Занавес', press: 'в самом конце',
    guests: () => 'игра у всех закрывается табличкой «Представление окончено».',
    done: () => atLeast('closed'), btns: [['Занавес', () => setPhase('closed')]] },
];
function renderPlan() {
  const now = PLAN.findIndex(st => !st.done());
  $('#plan').innerHTML = PLAN.map((st, i) => `<li class="step${st.done() ? ' done' : ''}${i === now ? ' now' : ''}">
      <time>${st.t}</time>
      <div><b>${esc(st.title)}</b><div class="press">${esc(st.press)}</div>${st.note?.() ? `<span class="note">${esc(st.note())}</span>` : ''}</div>
      <div class="guests">${esc(st.guests())}</div>
      <div class="btns">${st.btns.map(([label, , ok], k) => `<button class="plate small${(ok ? ok() : st.done()) ? ' ghost' : ''}" data-step="${i}" data-k="${k}">${esc(label)}</button>`).join('')}</div>
    </li>`).join('');
  $('#nowPhase').textContent = room ? `Сейчас: ${PHASE_NAMES[S.room.phase || 'lobby']}` : 'Комната не выбрана';
}
$('#plan').onclick = e => {
  const b = e.target.closest('button[data-step]');
  if (b) PLAN[b.dataset.step].btns[b.dataset.k][1]();
};

// ── фаза ──
function renderPhase() {
  renderPlan();
  document.querySelectorAll('#phases button').forEach(b => b.classList.toggle('on', b.dataset.phase === (S.room.phase || 'lobby')));
  const open = !!S.room.open;
  $('#openEntry').textContent = open ? 'Вход открыт' : 'Открыть вход';
  $('#boxesToggle').textContent = S.room.boxes === false ? 'Упаковочный стол у гостей: скрыт' : 'Упаковочный стол у гостей: виден';
  $('#boxesToggle').classList.toggle('ghost', S.room.boxes === false);
  $('#openEntry').classList.toggle('ghost', !open);
  $('#entryHint').innerHTML = open
    ? `Гости заходят сами по ссылке <a href="${gameLink}" target="_blank">${esc(gameLink)}</a>: ник и «Войти в зал». Без кодов и паролей. Карточка гостя появляется здесь сразу.`
    : 'Вход по ссылке закрыт. Нажми «Открыть вход» в плане вечера, и гости смогут зайти сами по общей ссылке.';
}
const gameLink = `${location.origin}${location.pathname.replace(/director\.html$/, '')}`;
$('#boxesToggle').onclick = async () => {
  if (!room) return toast('Сначала создай комнату.');
  const hide = S.room.boxes !== false;
  await updateDoc(roomRef(room), { boxes: !hide });
  toast(hide ? 'Гости больше не видят упаковочный стол.' : 'Гости снова видят упаковочный стол.');
};
$('#openEntry').onclick = async () => {
  if (!room) return toast('Сначала создай комнату.');
  if (S.room.open) {
    await updateDoc(roomRef(room), { open: false });
    return toast('Вход по ссылке закрыт. Кто уже вошёл, играет дальше.');
  }
  await updateDoc(roomRef(room), { open: true });
  await setDoc(doc(db, 'config', 'live'), { room, at: serverTimestamp() });
  navigator.clipboard?.writeText(gameLink).catch(() => {});
  toast('Вход открыт. Ссылка для гостей скопирована.');
};
$('#phases').onclick = async e => {
  const b = e.target.closest('button');
  if (!b || !room) return;
  // santaCame: был ли поезд Деда Мороза. Если ведущая сразу жмёт «Финал», игра заканчивается без него
  await updateDoc(roomRef(room), { phase: b.dataset.phase, phaseAt: serverTimestamp(), ...(b.dataset.phase === 'vip' ? { santaCame: true } : {}) });
  toast(`Фаза: ${b.textContent}`);
};

// ── труппа ──
function lastAction(code) {
  const ev = S.events.find(e => e.code === code && describe(e));
  return ev ? `${time(ev.at)} · ${describe(ev)}` : 'пока тихо';
}

function renderCards() {
  renderPlan();
  const codes = Object.keys(S.players).sort((a, b) => (S.players[a].kind === 'santa') - (S.players[b].kind === 'santa') || (S.players[a].name || '').localeCompare(S.players[b].name || ''));
  $('#troupeCount').textContent = codes.length ? `· ${codes.length}` : '';
  const now = Date.now();
  $('#cards').innerHTML = codes.map(code => {
    const pl = S.players[code], pub = S.pub[code] || {}, st = pl.state?.player || {};
    const online = pub.seen?.toMillis && now - pub.seen.toMillis() < ONLINE_MS;
    const shards = pub.shards ?? st.shards ?? 0;
    const tags = [
      !pl.claimedBy && 'ссылку ещё не открыли',
      st.garland && 'гирлянда на шее',
      st.banned?.until > now && `под ордером: ${locTitle(st.banned.location)}`,
      pub.exposed && 'разоблачён в «Вестнике»',
      st.blessing && `сделка с Афер: ${st.blessing}`,
      questTag(pl, pub),
    ].filter(Boolean);
    return `<article class="card${online ? ' online' : ''}${pl.kind === 'santa' ? ' santa' : ''}" data-code="${code}">
      <div class="head"><i class="flame" title="${online ? 'в сети' : 'не в сети'}"></i><b>${esc(pl.name)}</b><span>${esc(roleTitle(pl.roleId, pl.kind))}</span><code>${pl.self ? 'по ссылке' : code}</code></div>
      ${pl.kind === 'santa' ? `<div class="where">${S.room.phase === 'vip' || S.room.phase === 'finale' ? 'в Депо' : 'ждёт поезда'}</div>` : `
      <div class="where">${esc(locTitle(pub.location || pl.location))}</div>
      <div class="stats"><span class="cand">${'<i class="lit"></i>'.repeat(Math.min(shards, CANDLES))}${'<i></i>'.repeat(Math.max(0, CANDLES - shards))}</span>
        <span class="ld">свет ${pub.light ?? st.light ?? 0} · уголь ${pub.dark ?? st.dark ?? 0} · доверие Афер ${st.aferTrust ?? 0}</span></div>
      <div class="items">${(pub.items || st.items || []).map(i => `<span title="${esc(i)}">${itemIcon(i)}</span>`).join('')}</div>`}
      ${tags.length ? `<div class="tags">${tags.map(t => `<em>${esc(t)}</em>`).join('')}</div>` : ''}
      <div class="last">${esc(lastAction(code))}</div>
      <div class="acts">
        <button data-a="dossier">Досье</button>
        ${pl.kind === 'santa' ? '' : `<button data-a="whisper">Шёпот Афер</button><button data-a="gift">Подарок</button><button data-a="curse">Гирлянда</button><button data-a="move">Перенести</button>`}
        ${pl.self ? '' : '<button data-a="link">Ссылка</button><button data-a="reset">Сбросить</button>'}<button data-a="del" class="danger">Удалить</button>
      </div></article>`;
  }).join('') || '<p class="hint">Гостей пока нет. Открой вход, и они появятся здесь, как только зайдут по ссылке.</p>';
}

$('#cards').onclick = e => {
  const b = e.target.closest('button[data-a]');
  if (!b) return;
  const code = b.closest('.card').dataset.code;
  ACTIONS[b.dataset.a]?.(code, b);
};

const link = code => `${location.origin}${location.pathname.replace(/director\.html$/, '')}?t=${encodeURIComponent(code)}`;
const stageLink = (overlay) => `${location.origin}${location.pathname.replace(/director\.html$/, '')}stage.html?room=${encodeURIComponent(room)}${overlay ? '&overlay' : ''}`;
$('#onair').onclick = () => {
  if (!room) return toast('Сначала выбери комнату.');
  sheet(`<h2>Экран эфира</h2>
    <p>Эту будку в эфир не выводи: здесь видно крота и отправителей коробок. Для OBS есть отдельный экран, на нём только то, что можно зрителям.</p>
    <p><b>Афиша пре-шоу</b> (сцена «Таймлайн», 17:00–17:20): гости, их свечи, где они сейчас и хроника ночи.</p>
    <div class="row"><input class="l1" readonly value="${esc(stageLink(false))}"><button class="plate ok c1">Копировать</button></div>
    <p><b>Оверлей поверх игры</b> (прозрачный фон, только всплывающие события: печати, конверты, распаковка коробок). Держи его в сцене с матчем 2.</p>
    <div class="row"><input class="l2" readonly value="${esc(stageLink(true))}"><button class="plate ok c2">Копировать</button></div>
    <p class="muted">OBS → Источники → + → Браузер → вставить ссылку, ширина 1920, высота 1080. Для оверлея больше ничего не нужно: фон уже прозрачный.</p>`, root => {
    const copy = (sel, btn) => { navigator.clipboard?.writeText(root.querySelector(sel).value).catch(() => {}); root.querySelector(sel).select(); btn.textContent = 'Скопировано'; };
    root.querySelector('.c1').onclick = e => copy('.l1', e.target);
    root.querySelector('.c2').onclick = e => copy('.l2', e.target);
  });
};
const inbox = (code, msg) => addDoc(col(room, 'inbox', code, 'items'), { ...clean(msg), from: 'director', fromName: 'ведущая', at: serverTimestamp(), done: false });

const ACTIONS = {
  dossier: code => openDossier(code),
  whisper: code => sheet(`<h2>Шёпот Афер → ${esc(S.players[code].name)}</h2>
    <p>Медальон Афер начнёт звать игрока. Когда он нажмёт, Афер скажет это вслух на его стриме.</p>
    <div class="presets">${['Слушай, у портье что-то есть в нагрудном кармане. Я видела.', 'Кто-то из соперников идёт за тобой по пятам. Поторопись.', 'Если отдашь мне одну вещь из шкатулки, подскажу короткий путь.', 'Твой чат сегодня подозрительно умный. Мне это нравится.'].map(t => `<button class="chip">${esc(t)}</button>`).join('')}</div>
    <textarea class="t" rows="3" maxlength="280" placeholder="Что шепнёт Афер"></textarea><div class="row"><button class="plate ok">Шепнуть</button></div>`, root => {
    root.querySelectorAll('.chip').forEach(c => (c.onclick = () => (root.querySelector('.t').value = c.textContent)));
    root.querySelector('.ok').onclick = async () => {
      const text = root.querySelector('.t').value.trim();
      if (!text) return;
      await inbox(code, { kind: 'whisper', text });
      closeSheet(); toast('Афер шепчет.');
    };
  }),
  gift: code => sheet(`<h2>Подарок → ${esc(S.players[code].name)}</h2>
    <label>Предмет</label><select class="it"><option value="">без предмета</option>${Object.keys(ITEMS).map(i => `<option>${esc(i)}</option>`).join('')}</select>
    <label><input type="checkbox" class="sh"> и осколок Звезды</label>
    <input class="t" placeholder="текст телеграммы (необязательно)"><div class="row"><button class="plate ok">Отправить</button><button class="plate ghost take">Забрать предмет</button></div>`, root => {
    root.querySelector('.ok').onclick = async () => {
      const item = root.querySelector('.it').value, shard = root.querySelector('.sh').checked ? 1 : 0;
      if (!item && !shard) return toast('Выбери предмет или осколок.');
      await inbox(code, { kind: 'gift', item: item || null, shard, text: root.querySelector('.t').value.trim() || null });
      closeSheet(); toast('Подарок отправлен.');
    };
    root.querySelector('.take').onclick = async () => {
      const item = root.querySelector('.it').value;
      if (!item) return toast('Выбери, какой предмет забрать.');
      await inbox(code, { kind: 'take', item, text: root.querySelector('.t').value.trim() || null });
      closeSheet(); toast('Предмет исчезнет из шкатулки.');
    };
  }),
  curse: async code => { await inbox(code, { kind: 'curse' }); toast(`${S.players[code].name}: следующий выбор сделает случай.`); },
  move: code => sheet(`<h2>Перенести ${esc(S.players[code].name)}</h2><p>Игрок окажется там, как только закончит текущую сцену.</p>
    <select class="loc">${Object.entries(LOCATIONS).map(([id, l]) => `<option value="${id}">${esc(l.title)}</option>`).join('')}</select>
    <input class="t" placeholder="объяснение в телеграмме (необязательно)"><div class="row"><button class="plate ok">Перенести</button></div>`, root => {
    root.querySelector('.ok').onclick = async () => {
      await inbox(code, { kind: 'move', location: root.querySelector('.loc').value, text: root.querySelector('.t').value.trim() || null });
      closeSheet(); toast('Перенос отправлен.');
    };
  }),
  link: async code => {
    await navigator.clipboard?.writeText(link(code)).catch(() => {});
    toast(`Ссылка скопирована: ${link(code)}`);
  },
  reset: (code, btn) => confirmTwice(btn, async () => {
    await updateDoc(rdoc(room, 'players', code), { claimedBy: null });
    toast('Код снова можно открыть на другом устройстве. Прогресс сохранён.');
  }, 'ещё раз: отвязать устройство'),
  del: (code, btn) => confirmTwice(btn, async () => {
    const b = writeBatch(db);
    b.delete(rdoc(room, 'players', code));
    b.delete(rdoc(room, 'public', code));
    b.delete(doc(db, 'seats', code));
    await b.commit();
    toast('Гость удалён.');
  }, 'ещё раз: удалить навсегда'),
};

function confirmTwice(btn, fn, text) {
  if (btn.dataset.armed) { delete btn.dataset.armed; return fn(); }
  const old = btn.textContent;
  btn.dataset.armed = '1';
  btn.textContent = text;
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = old; } }, 3500);
}

// ── приглашение ──
async function newCode() {
  for (let i = 0; i < 20; i++) {
    const code = `${WORDS[Math.floor(Math.random() * WORDS.length)]}-${10 + Math.floor(Math.random() * 90)}`;
    if (!(await getDoc(doc(db, 'seats', code))).exists()) return code;
  }
  throw new Error('не нашёл свободный код');
}
$('#gAdd').onclick = async () => {
  if (!room) return toast('Сначала создай комнату.');
  const name = $('#gName').value.trim();
  if (!name) return toast('Впиши ник гостя.');
  const role = $('#gRole').value;
  const code = await newCode();
  const b = writeBatch(db);
  b.set(doc(db, 'seats', code), { room, createdAt: serverTimestamp() });
  b.set(rdoc(room, 'players', code), {
    name, roleId: role === 'santa' ? null : role, kind: role === 'santa' ? 'santa' : 'player',
    claimedBy: null, state: null, location: null, createdAt: serverTimestamp(),
  });
  await b.commit();
  $('#gName').value = '';
  $('#gOut').innerHTML = `Код для ${esc(name)}: <b>${code}</b>. Ссылка: <a href="${link(code)}" target="_blank">${esc(link(code))}</a>`;
  navigator.clipboard?.writeText(link(code)).catch(() => {});
};

// ── хроника ──
// личное дело роли на карточке гостя
function questTag(pl, pub) {
  const q = QUESTS[pl.roleId];
  if (!q || pl.kind === 'santa' || pub.questStep == null) return null;
  return pub.questDone ? `дело «${q.title}» закрыто` : `дело «${q.title}»: шаг ${Math.min(pub.questStep + 1, q.steps.length)} из ${q.steps.length}`;
}

function describe(ev) {
  const d = ev.data || {};
  const nm = c => S.players[c]?.name || c;
  switch (ev.type) {
    case 'scene_start': return SCENE_NAMES[ev.scene] ? `сцена: ${SCENE_NAMES[ev.scene]}` : null;
    case 'choice': return `выбор «${d.prompt || d.id}» → ${d.text}${d.forced ? ' (решил случай)' : ''}`;
    case 'give': return `получил(а): ${d.item}`;
    case 'take': return `лишился(ась): ${d.item}`;
    case 'shard': return `осколок Звезды +${d.n || 1}${d.why ? ` (${d.why})` : ''}`;
    case 'random': return ({ organ: 'на его улице появился шарманщик-скелет', cat: 'на его улице сидит чёрный кот-воришка', sweep: 'на его крыше трубочист', crow: 'на его крыше ворона-клептоманка' })[d.picked] || null;
    case 'claim': return d.ok ? `забрал(а) секрет мира: ${SECRETS[d.item] || d.item}` : `опоздал(а): ${SECRETS[d.item] || d.item} уже у ${d.by || 'другого'}`;
    case 'use_item': return d.ok ? `применил(а) «${d.item}» → ${d.spot}` : `пробовал(а) «${d.item}» на «${d.spot}», не вышло`;
    case 'letter_sent': return `письмо → ${nm(d.to)}: «${d.text}»`;
    case 'ability': return `способность «${{ ride: 'Подвезу', steal: 'Ловкость рук', parcel: 'Посылка', expose: 'Сенсация', warrant: 'Ордер' }[d.kind] || d.kind}» → ${nm(d.to)}${d.item ? ` (${d.item})` : ''}${d.location ? ` (${locTitle(d.location)})` : ''}`;
    case 'inbox': return d.from === 'director' ? `получил(а) от ведущей ${INBOX_NAMES[d.kind] || d.kind}` : d.kind === 'letter' ? `получил(а) письмо от ${nm(d.from)}` : `получил(а) ${INBOX_NAMES[d.kind] || d.kind} от ${nm(d.from)}`;
    case 'verdict': return `получил(а) печать: ${STAMP_NAMES[d.stamp] || d.stamp}${d.note ? ` · «${d.note}»` : ''}`;
    case 'ending': return `концовка: ${d.title || d.id}`;
    case 'trial': return `${d.ok ? 'прошёл(ла)' : 'провалил(а)'} испытание «${TRIAL_NAMES[d.game] || d.game}»${d.game === 'scale' && d.ok ? `: отдал(а) ${(d.items || []).join(', ') || 'ничего'}${d.soul ? ' и кусочек души' : ''}` : ''}`;
    case 'truth': return { tree: 'вернул(а) Ёлке букву «Ё» и узнал(а) всю правду', ledger: 'прочитал(а) гроссбух крысы и узнал(а) правду про Ёлку',
      parcel: 'доставил(а) Ёлке посылку Деда Мороза и узнал(а) правду', scoop: 'напечатал(а) правду про Ёлку в «Вестнике»', case: 'закрыл(а) дело: виновна Ёлка' }[d.how] || 'узнал(а) правду про Ёлку';
    case 'quest': {
      const q = QUESTS[S.players[ev.code]?.roleId];
      if (d.done) return `закрыл(а) личное дело «${q?.title || ''}»: ${d.result || ''}`;
      if (d.witness) return 'записал(а) показания свидетеля';
      return `личное дело «${q?.title || ''}»: шаг ${d.step}`;
    }
    case 'headline': return `напечатал(а) в «Вестнике»: ${d.text}`;
    case 'truth_told': return `разослал(а) правду про Ёлку всем (${d.to})`;
    case 'envelope': return d.mole ? 'вскрыл(а) конверт Афер: это КРОТ' : 'вскрыл(а) конверт Афер: пусто';
    case 'box_packed': return `упаковал(а) коробку для ${nm(d.to)}: ${BOX_CONTENT[d.content]?.kind === 'curse' ? 'проклятие' : 'подарок'} «${BOX_CONTENT[d.content]?.name || d.content}»`;
    case 'secret_door': return 'открыл(а) золотым ключом люк в подвал ломбарда';
    default: return null;
  }
}

function renderFilters() {
  $('#filters').innerHTML = `<button class="${S.filter ? '' : 'on'}" data-f="">все</button>` +
    Object.entries(S.players).map(([c, p]) => `<button class="${S.filter === c ? 'on' : ''}" data-f="${c}">${esc(p.name)}</button>`).join('');
}
$('#filters').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.filter = b.dataset.f || null; renderFilters(); renderFeed(); };

function renderFeed() {
  const rows = S.events.filter(e => !S.filter || e.code === S.filter).map(e => ({ e, t: describe(e) })).filter(r => r.t).slice(0, 200);
  $('#feed').innerHTML = rows.map(({ e, t }) => `<div class="ev ${e.type}"><time>${time(e.at)}</time><b>${esc(e.name || S.players[e.code]?.name || e.code)}</b><span>${esc(t)}</span></div>`).join('') || '<p class="hint">Здесь появится каждый выбор гостей, их находки, письма и козни.</p>';
}

// ── машинерия ──
const broadcast = msg => addDoc(col(room, 'broadcast'), { ...clean(msg), at: serverTimestamp() });
document.querySelectorAll('[data-world]').forEach(b => (b.onclick = () => WORLD[b.dataset.world]()));
const WORLD = {
  blackout: async () => { await broadcast({ kind: 'blackout', sec: 60 }); toast('Блэкаут на 60 секунд.'); },
  snowstorm: async () => { await broadcast({ kind: 'snowstorm', sec: 90 }); toast('Метель на 90 секунд.'); },
  pigeon: () => {
    const players = Object.entries(S.players).filter(([, p]) => p.kind !== 'santa');
    sheet(`<h2>Голубь сливает</h2><p>Всем придёт телеграмма о том, где сейчас этот гость.</p>
      <select class="who">${players.map(([c, p]) => `<option value="${c}">${esc(p.name)}</option>`).join('')}</select>
      <textarea class="t" rows="2"></textarea><div class="row"><button class="plate ok">Отпустить голубя</button></div>`, root => {
      const fillText = () => {
        const c = root.querySelector('.who').value, pub = S.pub[c] || {};
        root.querySelector('.t').value = `Голубь видел ${S.players[c]?.name}: ${locTitle(pub.location).toLowerCase()}. Осколков при себе: ${pub.shards || 0}.`;
      };
      root.querySelector('.who').onchange = fillText; fillText();
      root.querySelector('.ok').onclick = async () => { await broadcast({ kind: 'pigeon', text: root.querySelector('.t').value.trim() }); closeSheet(); toast('Голубь полетел.'); };
    });
  },
  tree: () => sheet(`<h2>Ёлку видели</h2>
    <div class="presets">${['Ёлку видели на крышах у флюгера. В шубе на рыбьем меху.', 'Ёлка прошла по Улице Вывесок и оставила след из иголок к ломбарду.', 'Крыса в цилиндре шла за кем-то колючим и подбирала блёстки.'].map(t => `<button class="chip">${esc(t)}</button>`).join('')}</div>
    <textarea class="t" rows="2"></textarea><div class="row"><button class="plate ok">Разослать</button></div>`, root => {
    root.querySelectorAll('.chip').forEach(c => (c.onclick = () => (root.querySelector('.t').value = c.textContent)));
    root.querySelector('.ok').onclick = async () => { const t = root.querySelector('.t').value.trim(); if (!t) return; await broadcast({ kind: 'tree', text: t }); closeSheet(); toast('Слух пошёл.'); };
  }),
  telegram: () => sheet(`<h2>Телеграмма всем</h2><input class="h" value="ТЕЛЕГРАММА"><textarea class="t" rows="3" placeholder="текст"></textarea><div class="row"><button class="plate ok">Отправить всем</button></div>`, root => {
    root.querySelector('.ok').onclick = async () => { const t = root.querySelector('.t').value.trim(); if (!t) return; await broadcast({ kind: 'telegram', head: root.querySelector('.h').value.trim() || 'ТЕЛЕГРАММА', text: t }); closeSheet(); toast('Телеграмма ушла.'); };
  }),
  train: async () => {
    await updateDoc(roomRef(room), { phase: 'vip', phaseAt: serverTimestamp(), trainAt: serverTimestamp(), santaCame: true });
    await broadcast({ kind: 'train', text: 'Под городом загудел поезд. Дед Мороз едет за Звездой.' });
    toast('Поезд прибывает. Фаза: «Поезд».');
  },
};

function renderClaims() {
  const list = Object.entries(S.claims);
  $('#claims').innerHTML = list.length ? list.map(([item, c]) => `<div class="claim"><span>${itemIcon(SECRETS[item] || item)}</span><b>${esc(SECRETS[item] || item)}</b><em>${esc(c.name)} · ${time(c.at)}</em><button data-item="${esc(item)}">вернуть в мир</button></div>`).join('') : '<p class="hint">Пока никто ничего не забрал.</p>';
}
$('#claims').onclick = async e => {
  const b = e.target.closest('button[data-item]');
  if (!b) return;
  await deleteDoc(rdoc(room, 'claims', b.dataset.item));
  toast('Секрет снова свободен (у первого игрока предмет остаётся).');
};
const STAMP_NAMES = { gift: 'Подарок', coal: 'Уголь', keeper: 'Хранитель Звезды' };
const FINALE_NAMES = { return: 'Звезда возвращается на Ёлку', north: 'Звезда уезжает на Север', keeper: 'Звезду доверили Хранителю' };
function renderVerdicts() {
  const list = Object.entries(S.verdicts).filter(([code]) => code !== '_finale');
  const fin = S.verdicts._finale;
  const rows = list.map(([code, v]) => `<div class="claim"><b>${esc(S.players[code]?.name || code)}</b><em>${esc(STAMP_NAMES[v.stamp] || v.stamp)}${v.gift ? ` + «${esc(v.gift)}»` : ''}${v.note ? ` · «${esc(v.note)}»` : ''}</em></div>`);
  if (fin) rows.push(`<div class="claim"><b>Последнее слово</b><em>${esc(FINALE_NAMES[fin.choice] || fin.choice)}${fin.keeperName ? ` · ${esc(fin.keeperName)}` : ''}</em></div>`);
  $('#verdicts').innerHTML = rows.length ? rows.join('') : '<p class="hint">Дед Мороз ещё не ставил печатей.</p>';
}

// ── досье ──
async function openDossier(code) {
  const pl = S.players[code];
  const st = pl.state?.player || {};
  const snap = await getDocs(query(col(room, 'events'), where('code', '==', code)));
  const evs = snap.docs.map(d => d.data()).sort((a, b) => (a.at?.toMillis?.() || 0) - (b.at?.toMillis?.() || 0));
  const choices = evs.filter(e => e.type === 'choice');
  const vars = [
    ['роль', roleTitle(pl.roleId, pl.kind)], ['где', locTitle(st.location)], ['зачем ему Звезда', { star: 'чтобы город загадывал желания', fame: 'ради славы', chat: 'отдаст желание чату' }[st.motive] || '—'],
    ['доверие Афер', st.aferTrust ?? 0], ['сделка с Афер', st.blessing || '—'], ['осколки', st.shards || 0], ['свет / уголь', `${st.light || 0} / ${st.dark || 0}`],
    ['реквизит', (st.items || []).join(', ') || '—'], ['секреты мира', Object.keys(st.secrets || {}).map(k => SECRETS[k] || k).join(', ') || '—'],
  ];
  sheet(`<h2>Досье: ${esc(pl.name)}</h2>
    <div class="row"><a class="plate ghost" target="_blank" href="index.html?watch=${encodeURIComponent(room + '/' + code)}${location.search.includes('emu') ? '&emu' : ''}">Смотреть его вступление</a></div>
    <dl class="vars">${vars.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <h3>Развилки</h3>
    ${choices.map(e => `<div class="fork"><b>${esc(e.data.prompt || e.data.id)}</b>${(e.data.options || [{ id: e.data.picked, text: e.data.text }]).map(o => `<span class="${o.id === e.data.picked ? 'took' : ''}">${esc(o.text)}</span>`).join('')}${e.data.forced ? '<em>выбор сделал случай</em>' : ''}</div>`).join('') || '<p class="hint">Выборов пока не было.</p>'}
    <h3>Вся история</h3>
    <div class="feed small">${evs.map(e => ({ e, t: describe(e) })).filter(r => r.t).map(({ e, t }) => `<div class="ev"><time>${time(e.at)}</time><span>${esc(t)}</span></div>`).join('') || '<p class="hint">Пусто.</p>'}</div>`);
}

// ── листы и уведомления ──
function sheet(html, init) {
  const w = $('#sheet');
  w.querySelector('.body').innerHTML = html;
  w.classList.add('on');
  init?.(w.querySelector('.body'));
}
function closeSheet() { $('#sheet').classList.remove('on'); }
$('#sheet .x').onclick = closeSheet;
$('#sheet').onclick = e => { if (e.target.id === 'sheet') closeSheet(); };
addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
let toastT;
function toast(t) {
  const el = $('#toast');
  el.textContent = t;
  el.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('on'), 3800);
}
addEventListener('unhandledrejection', e => { console.error(e.reason); toast('Сервер не принял: ' + (e.reason?.code || e.reason?.message || 'ошибка')); });

// ── крот Афер ──
const guests = () => Object.entries(S.players).filter(([, p]) => p.kind !== 'santa');
function renderMole() {
  renderPlan();
  const m = S.mole, round = S.room.moleOpen || 0;
  $('#mole').innerHTML = (m
    ? `<div class="claim"><b>${esc(m.name)}</b><em>крот · задание: ${esc(m.task)}</em></div>`
    : '<p class="hint">Крот ещё не назначен.</p>') + `<p class="hint">${round ? `Конверты розданы (раунд ${round}). Кто уже вскрыл: ${S.events.filter(e => e.type === 'envelope' && e.data?.round === round).map(e => esc(S.players[e.code]?.name || e.code)).join(', ') || 'пока никто'}.` : 'Конверты ещё не розданы.'}</p>`;
}
document.querySelectorAll('[data-mole]').forEach(b => (b.onclick = () => MOLE[b.dataset.mole]()));
const MOLE = {
  pick: () => {
    // крот выбирается случайно; кубик перебрасывает гостя и задание
    const list = guests().map(([c, p]) => ({ c, name: p.name }));
    if (!list.length) return toast('В зале пока нет гостей.');
    const rnd = a => a[Math.floor(Math.random() * a.length)];
    sheet(`<h2>Выбрать крота</h2><p>Кубик уже выбрал случайного гостя и задание на матч 1. Можно перебросить или выбрать вручную. Задание увидит только крот, у остальных конверт пустой.</p>
      <select class="who">${list.map(x => `<option value="${x.c}" ${S.mole?.by === x.c ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
      <div class="presets">${MOLE_TASKS.map(t => `<button class="chip">${esc(t)}</button>`).join('')}</div>
      <textarea class="t" rows="2">${esc(S.mole?.task || MOLE_TASKS[Math.floor(Math.random() * MOLE_TASKS.length)])}</textarea>
      <p class="hint">Если конверты уже розданы, после смены крота раздайте их ещё раз.</p>
      <div class="row"><button class="plate dice">🎲 Перебросить</button><button class="plate ok">Завербовать</button></div>`, root => {
      const who = root.querySelector('.who'), t = root.querySelector('.t');
      const roll = () => { who.value = rnd(list).c; t.value = rnd(MOLE_TASKS); };
      if (!S.mole) roll();
      root.querySelector('.dice').onclick = roll;
      root.querySelectorAll('.chip').forEach(c => (c.onclick = () => (root.querySelector('.t').value = c.textContent)));
      root.querySelector('.ok').onclick = async () => {
        const code = root.querySelector('.who').value, task = root.querySelector('.t').value.trim();
        if (!task) return;
        await setDoc(rdoc(room, 'hidden', 'mole'), { by: code, name: S.players[code].name, task, at: serverTimestamp() });
        closeSheet(); toast(`Крот: ${S.players[code].name}. Никому не говорите.`);
      };
    });
  },
  envelopes: async () => {
    if (!S.mole) return toast('Сначала нажми «Выбрать крота».');
    await updateDoc(roomRef(room), { moleOpen: (S.room.moleOpen || 0) + 1 });
    toast('Конверты летят ко всем гостям.');
  },
  // раскрытие крота: раньше это делал Дед Мороз, теперь ведущая сама, одной кнопкой
  reveal: () => {
    if (!S.mole) return toast('Крот ещё не назначен.');
    const name = S.mole.name || '', task = S.mole.task || '';
    sheet(`<h2>Раскрыть крота</h2><p>Все гости и экран эфира увидят: крот Афер — <b>${esc(name)}</b>.</p><p>Задание: «${esc(task)}»</p>
      <div class="row"><button class="plate ok">Раскрыть</button></div>`, root => {
      root.querySelector('.ok').onclick = async () => {
        await broadcast({ kind: 'mole_reveal', name, task, head: 'КРОТ РАСКРЫТ', text: `Крот Афер Гопо: ${name}. Тайное задание было: «${task}»` });
        await updateDoc(roomRef(room), { moleRevealed: true });
        closeSheet(); toast(`Крот раскрыт: ${name}.`);
      };
    });
  },
  hint: () => {
    if (!S.mole) return toast('Крот ещё не назначен.');
    const pub = S.pub[S.mole.by] || {}, name = S.mole.name || '';
    const presets = [
      `Почерк ангельский. Адресат по профессии: ${ROLES[pub.roleId]?.title || 'неизвестно'}.`,
      `Крота видели: ${locTitle(pub.location).toLowerCase()}.`,
      `У крота в кармане осколков: ${pub.shards || 0}.`,
      `Имя крота начинается на «${name[0] || '?'}».`,
    ];
    sheet(`<h2>Перехваченная капсула</h2><p>Всем гостям придёт телеграмма. Выберите, насколько сильно подсказать.</p>
      <div class="presets">${presets.map(t => `<button class="chip">${esc(t)}</button>`).join('')}</div>
      <textarea class="t" rows="2">${esc(presets[0])}</textarea><div class="row"><button class="plate ok">Слить</button></div>`, root => {
      root.querySelectorAll('.chip').forEach(c => (c.onclick = () => (root.querySelector('.t').value = c.textContent)));
      root.querySelector('.ok').onclick = async () => { await broadcast({ kind: 'telegram', head: 'ПЕРЕХВАЧЕННАЯ КАПСУЛА', text: root.querySelector('.t').value.trim() }); closeSheet(); toast('Улика ушла всем.'); };
    });
  },
};

// ── коробки ──
function renderBoxes() {
  renderPlan();
  const byTo = {};
  for (const [id, b] of Object.entries(S.boxes)) (byTo[b.to] ||= []).push([id, b]);
  const rows = guests().map(([code, p]) => {
    const list = byTo[code] || [];
    return `<div class="bx-row"><b>${esc(p.name)}</b>${list.length ? list.map(([id, b]) => {
      const v = BOX_CONTENT[b.content] || { name: b.content, kind: '' };
      return `<div class="bx-item ${v.kind}"><span>${v.kind === 'curse' ? 'проклятие' : 'подарок'} «${esc(v.name)}» от ${esc(b.fromName || b.from)}${b.note ? ` · «${esc(b.note)}»` : ''}</span>
        ${!b.opened ? `<button data-open="${id}">Открыть</button>` : b.guessed == null ? `<button data-guess="${id}" data-g="1">Чат угадал</button><button data-guess="${id}" data-g="0">Не угадал</button>` : `<em>${b.guessed ? 'угадали' : 'не угадали'}</em>`}</div>`;
    }).join('') : '<em class="hint">ничего не пришло</em>'}</div>`;
  });
  $('#boxes').innerHTML = rows.join('') || '<p class="hint">Гостей пока нет.</p>';
}
$('#boxes').onclick = async e => {
  const o = e.target.closest('[data-open]'), g = e.target.closest('[data-guess]');
  if (o) {
    const id = o.dataset.open, b = S.boxes[id];
    o.disabled = true;
    await inbox(b.to, { kind: 'box', content: b.content, note: b.note || '', fromAfer: b.from === 'afer' });
    await broadcast({ kind: 'box', toName: S.players[b.to]?.name || '', content: b.content, note: b.note || '' });
    await updateDoc(rdoc(room, 'boxes', id), { opened: true, openedAt: serverTimestamp() });
    toast(`Коробка для ${S.players[b.to]?.name} открыта у гостя и на оверлее.`);
  }
  if (g) {
    const id = g.dataset.guess, b = S.boxes[id], guessed = g.dataset.g === '1';
    await updateDoc(rdoc(room, 'boxes', id), { guessed });
    await broadcast({ kind: 'box_reveal', toName: S.players[b.to]?.name || '', fromName: b.fromName || '', guessed, curse: BOX_CONTENT[b.content]?.kind === 'curse' });
    toast(guessed ? 'Отправитель раскрыт.' : 'Отправитель остаётся тайной.');
  }
};
document.querySelector('[data-boxlever="afer"]').onclick = async () => {
  const got = new Set(Object.values(S.boxes).map(b => b.to));
  const lonely = guests().filter(([c]) => !got.has(c));
  if (!lonely.length) return toast('Коробки есть у всех.');
  for (const [code, p] of lonely) {
    const st = p.state?.player || {};
    const curse = (st.dark || 0) > (st.light || 0) || st.blessing === 'none' || st.blessing === 'sold';
    const pool = Object.keys(curse ? CURSES : GIFTS);
    const content = pool[Math.floor(Math.random() * pool.length)];
    await setDoc(rdoc(room, 'boxes', `afer_${code}`), { from: 'afer', fromName: 'Афер Гопо', to: code, content, note: curse ? 'Ангел всё видел.' : 'От ангела. Без подвоха. Почти.', at: serverTimestamp() });
  }
  toast(`Афер дослала коробки: ${lonely.map(([, p]) => p.name).join(', ')}.`);
};
