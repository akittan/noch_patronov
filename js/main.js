import { Cinema } from './cinema.js';
import { GameAudio } from './audio.js';
import { nightCity, storybook, hotelLobby } from './sets.js';
import { ROLES, ROLE_ORDER } from './roles.js';
import { intro } from './scenes/intro.js';
import { hotelLocation, hotelScenes } from './scenes/hotel.js';
import { Explorer } from './explore.js';

const C = 'assets/chars/';
const AFER_MOODS = Object.fromEntries(['calm', 'smug', 'shock', 'angry', 'think', 'soft', 'wave', 'fly'].map(m => [m, `${C}afer-${m}.png`]));

const actors = {
  afer: {
    name: 'Афер Гопо',
    portrait: AFER_MOODS.calm,
    moods: AFER_MOODS,
    pitch: 1.25,
    html: `<div class="sprite afer"><img src="${AFER_MOODS.calm}" alt="Афер Гопо"></div>`,
  },
};

// остальные персонажи: понадобятся в главах (портье в отеле, голубь на улице, снеговик на крышах, Ёлка и Дед Мороз в Депо)
for (const [id, name, pitch] of [['porter', 'Портье', 0.7], ['pigeon', 'Голубь-информатор', 1.5], ['snowman', 'Снеговик-часовой', 0.8], ['tree', 'Ёлка', 1.1], ['santa', 'Дед Мороз', 0.6]]) {
  actors[id] = { name, pitch, portrait: `${C}${id}.png`, html: `<div class="sprite npc ${id}"><img src="${C}${id}.png" alt="${name}"></div>` };
}

const sets = { nightCity, storybook, hotelLobby };

const params = new URLSearchParams(location.search);
const audio = new GameAudio();
const logEl = document.querySelector('.log');
addEventListener('keydown', e => { if (e.key === 'l' || e.key === 'д') logEl.classList.toggle('on'); });

// Пока сервер не подключён, события сцены только показываются в журнале (клавиша L).
// После подключения Firebase сюда встанет запись в story_events.
function onEvent(ev) {
  if (ev.type === 'line') return;
  const short = ev.type === 'choice' ? `выбор ${ev.data.id}: ${ev.data.picked}` : ev.type === 'set' ? 'set ' + JSON.stringify(ev.data) : ev.type;
  logEl.textContent += `${new Date(ev.at).toLocaleTimeString()}  ${ev.scene}  ${short}\n`;
  logEl.scrollTop = 1e9;
}

const roleSel = document.querySelector('#role');
const startCard = document.querySelector('.start-card');
const goBtn = document.querySelector('#go');
const token = params.get('t');

function makeState(name, roleId, saved) {
  const role = ROLES[roleId] || ROLES.taxi;
  return saved || {
    player: { name, roleId, roleTitle: role.title, roleIntro: role.intro, roleWhere: role.where, aferTrust: 0, shards: 0, items: [], secrets: {} },
    world: { shards: 0 },
    rel: {},
  };
}

async function run(state, link) {
  document.querySelector('.start').remove();
  const onEv = ev => {
    onEvent(ev);
    if (!link || ev.type === 'line') return;
    link.log(ev);
    if (ev.type === 'choice' || ev.type === 'set' || ev.type === 'scene_end') link.save(state, ev.scene);
  };
  const claim = link ? item => link.claimSecret(item) : async () => ({ ok: true });
  const cinema = new Cinema(document.querySelector('#game'), { state, onEvent: onEv, audio, actors, sets, claim });
  if (!state.player.done?.intro) {
    await cinema.play(intro);
    state.player.done = { ...(state.player.done || {}), intro: true };
    if (link) { link.save(state, 'hotel'); await link.flush(); }
  }
  const explorer = new Explorer(cinema, {
    locations: { ...hotelLocation },
    scenes: { ...hotelScenes },
    onLocation: id => link?.save(state, id),
  });
  await explorer.go(state.player.location && explorer.locations[state.player.location] ? state.player.location : 'hotel');
}

if (token) {
  // Игра по личной ссылке: имя и роль задаёт ведущая в Диспетчерской
  startCard.querySelectorAll('label, input, select').forEach(e => e.remove());
  const hello = startCard.querySelector('p');
  hello.textContent = 'Открываю твою ссылку…';
  goBtn.disabled = true;
  try {
    const { PlayerLink, watchConfig, watchClaims } = await import('./net.js');
    const link = new PlayerLink(token);
    const data = await link.claim();
    const role = ROLES[data.roleId] || ROLES.taxi;
    let phase = 'lobby';
    const update = () => {
      const open = phase === 'play' || phase === 'vip';
      hello.innerHTML = `Привет, <b></b>! Сегодня ночью ты ${role.title}.<br>` +
        (open ? 'Включи звук и жми «Начать».' : phase === 'closed' ? 'Игра уже закончилась. Итоги на шоу!' : 'Игра откроется в 18:40. Страница сама обновится.');
      hello.querySelector('b').textContent = data.name;
      goBtn.disabled = !open;
    };
    watchConfig(c => { phase = c.phase; update(); });
    goBtn.onclick = () => {
      audio.unlock();
      const state = makeState(data.name, data.roleId, data.state);
      // чужие секреты видны всем: пустой крючок, имя того, кто успел
      watchClaims(claims => {
        state.world.takenBy = Object.fromEntries(Object.entries(claims).filter(([, c]) => c.by !== token).map(([k, c]) => [k, c.name]));
      });
      run(state, link);
    };
  } catch (e) {
    hello.textContent = e.message || 'Не получилось подключиться к серверу.';
    console.error(e);
  }
} else {
  roleSel.innerHTML = ROLE_ORDER.map(k => `<option value="${k}">${ROLES[k].title}</option>`).join('');
  if (params.get('name')) document.querySelector('#name').value = params.get('name');
  if (params.get('role') && ROLES[params.get('role')]) roleSel.value = params.get('role');
  goBtn.onclick = () => {
    audio.unlock();
    run(makeState(document.querySelector('#name').value.trim() || 'путник', roleSel.value), null);
  };
}
