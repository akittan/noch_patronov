import { Cinema } from './cinema.js';
import { GameAudio } from './audio.js';
import { nightCity, storybook } from './sets.js';
import { ROLES, ROLE_ORDER } from './roles.js';
import { intro } from './scenes/intro.js';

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

const sets = { nightCity, storybook };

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
roleSel.innerHTML = ROLE_ORDER.map(k => `<option value="${k}">${ROLES[k].title}</option>`).join('');
if (params.get('name')) document.querySelector('#name').value = params.get('name');
if (params.get('role') && ROLES[params.get('role')]) roleSel.value = params.get('role');

document.querySelector('#go').addEventListener('click', async () => {
  audio.unlock();
  const name = document.querySelector('#name').value.trim() || 'путник';
  const role = ROLES[roleSel.value];
  document.querySelector('.start').remove();
  const state = {
    player: { name, roleId: roleSel.value, roleTitle: role.title, roleIntro: role.intro, roleWhere: role.where, aferTrust: 0 },
    world: { shards: 0 },
    rel: {},
  };
  const cinema = new Cinema(document.querySelector('#game'), { state, onEvent, audio, actors, sets });
  await cinema.play(intro);
  logEl.textContent += '\nКонец вступления. Состояние: ' + JSON.stringify(state.player, null, 1) + '\n';
});
