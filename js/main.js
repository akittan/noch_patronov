// Точка входа игрока: афиша → код места → вступление → исследование мира.
import { Cinema } from './cinema.js';
import { GameAudio } from './audio.js';
import { nightCity, prologue, hotelLobby, depot } from './sets.js';
import { ROLES, ROLE_ORDER } from './roles.js';
import { intro } from './scenes/intro.js';
import { LOCATIONS, SCENES } from './world.js';
import { Explorer } from './explore.js';

const C = 'assets/chars/';
const AFER_MOODS = Object.fromEntries(['calm', 'smug', 'shock', 'angry', 'think', 'soft', 'wave', 'fly'].map(m => [m, `${C}afer-${m}.png`]));

export const actors = {
  afer: { name: 'Афер Гопо', moods: AFER_MOODS, pitch: 1.25, html: `<div class="sprite afer"><img src="${AFER_MOODS.calm}" alt="Афер Гопо"></div>` },
};
for (const [id, name, pitch] of [['porter', 'Портье', 0.7], ['pigeon', 'Голубь-информатор', 1.5], ['snowman', 'Снеговик-часовой', 0.8], ['tree', 'Ёлка', 1.1], ['santa', 'Дед Мороз', 0.6]]) {
  actors[id] = { name, pitch, html: `<div class="sprite npc ${id}"><img src="${C}${id}.png" alt="${name}"></div>` };
}
export const sets = { nightCity, storybook: prologue, prologue, hotelLobby, depot };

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

// ── игра ──
async function run(state, seat) {
  document.querySelector('.start')?.remove();
  const onEvent = ev => {
    logLocal(ev);
    if (!seat || ev.type === 'line') return;
    seat.log(ev);
    if (['choice', 'set', 'scene_end', 'give', 'take', 'shard', 'claim', 'use_item'].includes(ev.type)) seat.save(state, state.player.location);
  };
  const claim = seat ? item => seat.claimSecret(item) : async () => ({ ok: true });
  const cinema = new Cinema(document.querySelector('#game'), { state, onEvent, audio, actors, sets, claim });

  let mail = null;
  if (seat) mail = (await import('./mail.js')).createMail(seat, state);
  const explorer = new Explorer(cinema, {
    locations: LOCATIONS, scenes: SCENES, mail,
    onLocation: id => seat?.save(state, id),
  });
  cinema.onTelegram = (h, t) => explorer.telegram(h, t);
  explorer.onTrain = () => explorer.play('train_arrival');
  if (seat) (await import('./live.js')).connectLive({ seat, state, cinema, explorer });

  if (!state.player.done?.intro) {
    await cinema.play(intro);
    state.player.done = { ...(state.player.done || {}), intro: true };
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
roleSel.innerHTML = ROLE_ORDER.map(k => `<option value="${k}">${ROLES[k].title}</option>`).join('');
const urlCode = params.get('t') || params.get('code');
if (urlCode) codeIn.value = urlCode;
// репетиция без сервера: по ?preview или вне боевого адреса (превью-страница)
preview.hidden = !(params.has('preview') || (!/github\.io$/.test(location.hostname) && !params.has('emu') && !urlCode));
if (params.get('name')) bill.querySelector('#name').value = params.get('name');
if (params.get('role') && ROLES[params.get('role')]) roleSel.value = params.get('role');

let seat = null, seatData = null, phase = 'lobby';
const OPEN = ['play', 'vip', 'finale'];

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
