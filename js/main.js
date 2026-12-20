import { Cinema } from './cinema.js';
import { GameAudio } from './audio.js';
import { nightCity, storybook } from './sets.js';
import { ROLES, ROLE_ORDER } from './roles.js';
import { intro } from './scenes/intro.js';

const AFER_PORTRAIT = 'assets/afer-portrait.jpg';

const actors = {
  afer: {
    name: 'Афер Гопо',
    portrait: AFER_PORTRAIT,
    pitch: 1.25,
    html: `<div class="sprite afer"><div class="halo-glow"></div><img src="assets/afer-sprite.png" alt="Афер Гопо"><div class="scope"></div></div>`,
  },
};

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
