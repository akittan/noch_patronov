// Точка входа игрока: афиша → код места → вступление → исследование мира.
import { Cinema } from './cinema.js';
import { GameAudio } from './audio.js';
import { nightCity, prologue, hotelLobby, depot } from './sets.js';
import { signStreet, roofs, cellar } from './sets-night.js';
import { ROLES, ROLE_ORDER } from './roles.js';
import { intro } from './scenes/intro.js';
import { LOCATIONS, SCENES } from './world.js';
import { Explorer } from './explore.js';
import { initPerf, watchFps, goFullscreen } from './perf.js';

initPerf();

const C = 'assets/chars/';
const AFER_MOODS = Object.fromEntries(['calm', 'smug', 'shock', 'angry', 'think', 'soft', 'wave', 'fly', 'reach'].map(m => [m, `${C}afer-${m}.webp`]));

export const actors = {
  afer: { name: 'Афер Гопо', moods: AFER_MOODS, pitch: 1.25, html: `<div class="sprite afer"><img src="${AFER_MOODS.calm}" alt="Афер Гопо"></div>` },
};
for (const [id, name, pitch] of [['porter', 'Портье', 0.7], ['pigeon', 'Голубь-информатор', 1.5], ['snowman', 'Снеговик-часовой', 0.8], ['tree', 'Ёлка', 1.1], ['santa', 'Дед Мороз', 0.6]]) {
  // Ёлка без Звезды: Звезда треснула о флюгер, на макушке пусто
  const file = id === 'tree' ? 'tree-bare' : id;
  actors[id] = { name, pitch, html: `<div class="sprite npc ${id}"><img src="${C}${file}.webp" alt="${name}"></div>` };
}
// пока гость читает афишу, тихо подгружаем всех актёров, чтобы на сцене они появлялись без задержки
const warm = () => [...Object.values(AFER_MOODS), ...['porter', 'pigeon', 'snowman', 'tree-bare', 'santa'].map(f => `${C}${f}.webp`)]
  .forEach(src => { const i = new Image(); i.decoding = 'async'; i.src = src; });
if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 3000 }); else setTimeout(warm, 1500);
// Крыса в цилиндре — кукла театра теней на тростях, как в вертепе
const RAT = `<div class="sprite puppet rat"><svg viewBox="0 0 300 460" width="300" height="460">
  <path d="M120 470 V330 M232 470 L214 250" stroke="#3a2414" stroke-width="5"/>
  <path d="M95 340 C70 260 90 200 130 186 C104 170 100 128 126 106 C112 96 106 74 122 64 C136 56 148 70 150 84 C158 76 174 72 182 82 C194 96 186 112 176 120 C200 132 222 150 252 164 C262 170 258 180 246 182 C230 184 214 186 200 194 C226 222 234 280 214 340 Z" fill="#0b0709" stroke="#6e521c" stroke-width="2"/>
  <path d="M108 92 h80 v-58 h-62 Z" fill="#0b0709" stroke="#6e521c" stroke-width="2"/><path d="M96 94 h108 v10 h-108 Z" fill="#0b0709" stroke="#6e521c" stroke-width="2"/><rect x="110" y="80" width="76" height="8" fill="#5c0d16"/>
  <circle cx="186" cy="140" r="13" fill="none" stroke="#e8cd85" stroke-width="3"/><circle cx="186" cy="140" r="3" fill="#e8cd85"/><path d="M186 153 C180 190 160 210 150 250" stroke="#c9a24a" stroke-width="1.5" fill="none"/>
  <path d="M248 176 l34 -10 M248 180 l36 4 M246 184 l30 16" stroke="#6e521c" stroke-width="1.5"/>
  <path d="M130 250 h60 M126 280 h70" stroke="#3a2414" stroke-width="2"/><circle cx="160" cy="296" r="7" fill="#c9a24a"/>
  <path d="M214 330 C270 340 290 300 270 270 C258 252 236 262 246 280" stroke="#0b0709" stroke-width="9" fill="none" stroke-linecap="round"/>
  <path d="M206 236 l18 14 l-8 10" stroke="#0b0709" stroke-width="10" fill="none" stroke-linecap="round"/>
</svg></div>`;
actors.rat = { name: 'Крыса в цилиндре', pitch: 1.6, html: RAT };
actors.sweep = { name: 'Трубочист', pitch: 0.9, html: '' };
export const sets = { nightCity, storybook: prologue, prologue, hotelLobby, depot, signStreet, roofs, cellar };

// стартовый реквизит роли
const ROLE_ITEM = { taxi: 'Ключи от такси', magician: 'Счастливая монета', courier: 'Посылка для Ёлки', reporter: 'Блокнот репортёра', excop: 'Полицейский значок' };

const params = new URLSearchParams(location.search);
const audio = new GameAudio();
const logEl = document.querySelector('.log');
addEventListener('keydown', e => { if ((e.key === 'l' || e.key === 'д') && !e.target.closest?.('input, textarea, select')) logEl.classList.toggle('on'); });

function logLocal(ev) {
  if (ev.type === 'line') return;
  const d = ev.data || {};
  const short = ev.type === 'choice' ? `выбор ${d.id}: ${d.picked}` : ev.type === 'set' ? 'set ' + JSON.stringify(d) : `${ev.type} ${d.item || ''}`;
  logEl.textContent += `${new Date(ev.at).toLocaleTimeString()}  ${ev.scene || ''}  ${short}\n`;
  logEl.scrollTop = 1e9;
}

export function makeState(name, roleId, saved) {
  if (saved?.player) return saved;
  const role = ROLES[roleId] || ROLES.taxi;
  return {
    player: {
      name, roleId, roleTitle: role.title, roleIntro: role.intro, roleWhere: role.where,
      aferTrust: 0, shards: 0, light: 0, dark: 0, act: 1,
      items: ROLE_ITEM[roleId] ? [ROLE_ITEM[roleId]] : [], secrets: {}, letters: [],
    },
    world: { takenBy: {}, rivals: {} },
  };
}

// ── сохранение в этом браузере (репетиция без сервера) ──
const LOCAL_KEY = 'zvezda-save-v1';
export const localSave = {
  read() { try { const d = JSON.parse(localStorage.getItem(LOCAL_KEY)); return d?.state?.player ? d : null; } catch { return null; } },
  write(state) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify({ state, at: Date.now() })); } catch {} },
  clear() { try { localStorage.removeItem(LOCAL_KEY); } catch {} },
};

// ── игра ──
async function run(state, seat) {
  document.querySelector('.start')?.remove();
  document.body.classList.add('in-game');
  watchFps();
  // без сервера прогресс живёт в браузере: обновление страницы продолжает игру с того же места
  const keepLocal = !seat && !params.get('watch');
  if (keepLocal) addEventListener('pagehide', () => localSave.write(state));
  // с сервером: перед закрытием вкладки дописываем отложенное сохранение
  if (seat) addEventListener('pagehide', () => seat.flush());
  const onEvent = ev => {
    logLocal(ev);
    if (keepLocal && ev.type !== 'line') localSave.write(state);
    if (!seat || ev.type === 'line') return;
    seat.log(ev);
    if (['choice', 'set', 'scene_end', 'give', 'take', 'shard', 'claim', 'use_item'].includes(ev.type)) seat.save(state, state.player.location);
  };
  const claim = seat ? item => seat.claimSecret(item) : async () => ({ ok: true });
  const cinema = new Cinema(document.querySelector('#game'), { state, onEvent, audio, actors, sets, claim });

  // «Короткая ночь»: письма соперникам и способности ролей убраны (js/mail.js не подключается)
  const mail = null;
  const boxes = seat ? (await import('./boxes.js')).createBoxes(seat, state) : null;
  const explorer = new Explorer(cinema, {
    locations: LOCATIONS, scenes: SCENES, mail, boxes,
    onLocation: id => seat?.save(state, id),
  });
  cinema.onTelegram = (h, t) => explorer.telegram(h, t);
  if (seat) cinema.readMole = () => seat.readMole();
  // экстренный выпуск «Ночного вестника» от журналиста: заголовок уходит на экран эфира
  cinema.onHeadline = async headline => {
    if (!seat) return;
    cinema.emit('headline', { text: headline });
  };
  explorer.onTrain = () => explorer.play('train_arrival');
  if (seat) (await import('./live.js')).connectLive({ seat, state, cinema, explorer });
  // для репетиций и автотестов: доступ к состоянию из консоли (на боевом сервере правила всё равно проверяют каждое действие)
  if (params.has('preview') || params.has('emu')) window.__game = { state, cinema, explorer, seat };

  if (!state.player.done?.intro) {
    await cinema.play(intro);
    state.player.done = { ...(state.player.done || {}), intro: true };
    if (keepLocal) localSave.write(state);
    if (seat) { seat.save(state, 'hotel'); await seat.flush(); }
  }
  await explorer.go(LOCATIONS[state.player.location] ? state.player.location : 'hotel');
}

// ── афиша ──
const bill = document.querySelector('.bill');
const msg = bill.querySelector('.msg');
const goBtn = bill.querySelector('#go');
const codeIn = bill.querySelector('#code');
const roleSel = bill.querySelector('#role');
const you = bill.querySelector('.cast .you');
const preview = bill.querySelector('.preview-only');
goBtn.addEventListener('click', goFullscreen, true);
roleSel.innerHTML = ROLE_ORDER.map(k => `<option value="${k}">${ROLES[k].title}</option>`).join('');
const urlCode = params.get('t') || params.get('code');
if (urlCode) codeIn.value = urlCode;
// Вход без кода: ник и роль прямо на афише. Если ведущая открыла вход, гость садится в общую комнату
// и появляется у неё в пульте. Если вход закрыт, можно сыграть репетицию без сервера.
// Код (?t=КОД) остался для Деда Мороза и старых ссылок.
const ONLINE = !params.has('preview') && (/github\.io$/.test(location.hostname) || params.has('emu')) && !urlCode;
bill.querySelector('.code-only').hidden = !urlCode;
preview.hidden = !!urlCode && !params.has('preview');
let live = null;
const ROLE_TITLES = Object.fromEntries(ROLE_ORDER.map(k => [k, ROLES[k].title]));
const setTicket = text => { goBtn.innerHTML = `<small>входной билетъ</small>${text}`; };
async function checkLive() {
  msg.textContent = 'Ищу открытый зал…';
  goBtn.disabled = true;
  try {
    const net = await import('./net.js');
    live = await net.openRoom(params.get('room'));
    if (live && !live.mine) net.watchTaken(live.room, list => markTaken(list));
  } catch (e) { console.warn(e); live = null; }
  goBtn.disabled = false;
  if (!live) {
    msg.textContent = 'Вход в зал ещё не открыт. Пока можно сыграть репетицию: прогресс сохранится в этом браузере.';
    setTicket('Репетиция');
    offerLocal();
    return;
  }
  if (live.mine) {
    preview.hidden = true;
    you.textContent = `${live.mine.name}, ${ROLE_TITLES[live.mine.roleId] || ''}`;
    msg.textContent = 'С возвращением! Игра продолжится с того места, где ты остановился.';
  } else msg.textContent = 'Впиши свой ник, выбери роль и входи.';
}
function markTaken(list) {
  const taken = Object.fromEntries(list.filter(p => p.kind !== 'santa' && p.roleId && p.code !== live?.uid).map(p => [p.roleId, p.name]));
  for (const o of roleSel.options) {
    o.disabled = !!taken[o.value];
    o.textContent = taken[o.value] ? `${ROLE_TITLES[o.value]} (занято: ${taken[o.value]})` : ROLE_TITLES[o.value];
  }
  if (roleSel.selectedOptions[0]?.disabled) {
    const free = [...roleSel.options].find(o => !o.disabled);
    if (free) roleSel.value = free.value;
  }
}
async function joinLive() {
  audio.unlock();
  const name = bill.querySelector('#name').value.trim();
  if (!live.mine && !name) { msg.textContent = 'Впиши свой ник: так тебя увидят ведущая и другие гости.'; return; }
  if (!live.mine && roleSel.selectedOptions[0]?.disabled) { msg.textContent = 'Эту роль уже взяли. Выбери другую.'; return; }
  goBtn.disabled = true;
  msg.textContent = 'Занимаю место в зале…';
  try {
    const { Seat } = await import('./net.js');
    seat = new Seat('');
    seatData = await seat.join(live.room, { name, roleId: roleSel.value });
    preview.hidden = true;
    phase = live.data.phase || 'lobby';
    seat.watchRoom(r => { phase = r.phase || 'lobby'; updateTicket(); });
    seat.heartbeat();
    setTicket('Войти в зал');
    goBtn.onclick = start;
    updateTicket();
    if (OPEN.includes(phase)) start();
  } catch (e) {
    console.error(e);
    seat = null;
    msg.textContent = e.message || 'Не получилось войти. Обновите страницу.';
    goBtn.disabled = false;
  }
}
if (params.get('name')) bill.querySelector('#name').value = params.get('name');
if (params.get('role') && ROLES[params.get('role')]) roleSel.value = params.get('role');

let seat = null, seatData = null, phase = 'lobby';
const OPEN = ['play', 'vip', 'finale'];
if (ONLINE && !params.get('watch')) checkLive();
const againBtn = bill.querySelector('#again');
againBtn.onclick = () => { localSave.clear(); location.reload(); };
// сохранённая репетиция: показать «продолжить» и «начать заново»
function offerLocal() {
  const saved = localSave.read();
  if (!saved || urlCode || params.get('watch')) return false;
  const p = saved.state.player;
  preview.hidden = true;
  you.textContent = `${p.name}, ${ROLES[p.roleId]?.title || ''}`;
  msg.textContent = `Репетиция сохранена: осколков ${p.shards || 0} из 5. Продолжим с того же места?`;
  setTicket('Продолжить');
  againBtn.hidden = false;
  return true;
}
if (!ONLINE) offerLocal();

function updateTicket() {
  if (!seat) return;
  const role = ROLES[seatData.roleId];
  you.textContent = seatData.kind === 'santa' ? `${seatData.name}, Дед Мороз` : `${seatData.name}, ${role?.title || ''}`;
  const open = seatData.kind === 'santa' ? phase === 'vip' || phase === 'finale' : OPEN.includes(phase);
  goBtn.disabled = !open;
  msg.textContent = open ? 'Зал открыт. Включите звук и входите.'
    : phase === 'closed' ? 'Представление окончено. Итоги объявят на шоу.'
    : seatData.kind === 'santa' ? 'Ваш поезд прибудет по сигналу ведущей. Страница откроется сама.'
    : 'Зал откроется в 18:40. Страница обновится сама, ничего нажимать не нужно.';
}

async function enterCode() {
  const code = codeIn.value.trim();
  if (!code) return;
  goBtn.disabled = true;
  msg.textContent = 'Сверяю билет…';
  try {
    const { Seat } = await import('./net.js');
    seat = new Seat(code);
    seatData = await seat.open();
    bill.querySelector('.form').hidden = true;
    seat.watchRoom(r => { phase = r.phase || 'lobby'; updateTicket(); });
    seat.heartbeat();
    goBtn.onclick = start;
  } catch (e) {
    console.error(e);
    seat = null;
    msg.textContent = e.message || 'Не получилось подключиться.';
    goBtn.disabled = false;
  }
}

async function start() {
  audio.unlock();
  goBtn.disabled = true;
  if (seatData.kind === 'santa') {
    const { runSanta } = await import('./santa.js');
    return runSanta({ seat, data: seatData, audio });
  }
  const state = makeState(seatData.name, seatData.roleId, seatData.state);
  run(state, seat);
}

goBtn.onclick = () => {
  if (codeIn.value.trim()) return enterCode();
  if (ONLINE && live) return joinLive();
  const saved = !urlCode && localSave.read();
  if (saved && !againBtn.hidden) { audio.unlock(); return run(saved.state, null); }
  if (!preview.hidden) {
    audio.unlock();
    return run(makeState(bill.querySelector('#name').value.trim() || 'путник', roleSel.value), null);
  }
  msg.textContent = 'Введите код места из письма ведущей.';
};
codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') goBtn.click(); });

// Просмотр глазами игрока (для ведущей): его имя, роль и выборы, ничего не записывается
const watch = params.get('watch');
if (watch) {
  bill.querySelector('.form').hidden = true;
  msg.textContent = 'Загружаю сохранение игрока…';
  goBtn.disabled = true;
  try {
    const [room, code] = watch.split('/');
    const { getDoc, rdoc } = await import('./net.js');
    const snap = await getDoc(rdoc(room, 'players', code));
    if (!snap.exists()) throw new Error('Игрок не найден.');
    const d = snap.data();
    const state = structuredClone(makeState(d.name, d.roleId, d.state));
    if (state.player.done) state.player.done.intro = false;
    you.textContent = `${d.name}, ${ROLES[d.roleId]?.title || ''}`;
    msg.textContent = 'Просмотр глазами игрока. Ничего не сохраняется и не влияет на его игру.';
    goBtn.disabled = false;
    goBtn.onclick = () => { audio.unlock(); run(state, null); };
  } catch (e) {
    msg.textContent = e.message || 'Не получилось открыть сохранение (нужен вход ведущей в этом браузере).';
  }
} else if (urlCode) enterCode();
