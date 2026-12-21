// Роль платного гостя: Дед Мороз. Своя кат-сцена прибытия, своя механика — печати на стене улик
// и последнее слово о судьбе Звезды. Всё пишется в rooms/{room}/verdicts и сразу видно гостям и ведущей.
import { Cinema, esc } from './cinema.js';
import { actors, sets } from './main.js';
import { ROLES } from './roles.js';
import { itemIcon } from './items.js';
import { QUESTS } from './quests.js';

const SACK = ['Леденец', 'Свеча', 'Билет на поезд', 'Счастливая монета', 'Блёстки со Звезды'];
const STAMP_NAMES = { gift: 'Подарок', coal: 'Уголь', keeper: 'Хранитель Звезды' };
const FINALE = {
  return: { glyph: 'star', title: 'Вернуть Звезду на ёлку', text: 'Город снова загадывает желания' },
  north: { glyph: 'moon', title: 'Увезти на Северный полюс', text: 'Новый год городу придётся делать самому' },
  keeper: { glyph: 'crown', title: 'Оставить у Хранителя', text: 'Звезда остаётся у того, кому ты поставил эту печать' },
};

const arrival = name => ({ id: 'santa_arrival', beats: [
  { type: 'curtain', to: 'close', ms: 0 },
  { type: 'set_scene', name: 'nightCity', cam: { x: 2220, y: -180, zoom: 1.2 } },
  { type: 'snow', on: true },
  { type: 'music', name: 'tense' },
  { type: 'curtain', to: 'open', ms: 2000 },
  { type: 'narr', text: 'На Северный полюс пришла телеграмма: «Звезду с ёлки „Полночи“ украли. Город без желаний. Приезжай».' },
  { type: 'cam', to: { x: 1350, y: 110, zoom: 1.12 }, ms: 3000 },
  { type: 'call', fn: c => c.root.querySelector('#the-star')?.classList.add('gone') },
  { type: 'narr', text: 'И {player.name} сел в поезд. Тот самый, которого нет ни в одном расписании.' },
  { type: 'curtain', to: 'close', ms: 1200 },
  { type: 'music', name: 'off' },
  { type: 'set_scene', name: 'depot', cam: { x: -160, y: 30, zoom: 1.18 } },
  { type: 'sfx', name: 'train' },
  { type: 'curtain', to: 'open', ms: 1800 },
  { type: 'cam', to: { x: 0, y: 0, zoom: 1 }, ms: 3000, async: true },
  { type: 'sfx', name: 'halo' },
  { type: 'actor', id: 'afer', show: true, mood: 'wave', at: { x: 1540, y: 190 }, float: true, ms: 800 },
  { type: 'line', who: 'afer', mood: 'wave', text: 'Дедушка! Наконец-то. Я Афер Гопо, ангел-хранитель этой ночи. Ну, была им, пока Звезду не стащили.' },
  { type: 'line', who: 'afer', mood: 'think', text: 'Всю ночь её искали гости. Кто-то честно, кто-то не очень. Их имена на стене улик.' },
  { type: 'line', who: 'afer', mood: 'calm', text: 'Каждому ты ставишь печать: подарок или уголь. А одного можешь сделать Хранителем Звезды. Только одного.' },
  { type: 'line', who: 'afer', mood: 'smug', text: 'Гости увидят твою печать у себя на экране сразу, со всеми словами, что ты скажешь. Так что говори красиво.' },
  { type: 'line', who: 'afer', mood: 'soft', text: 'А в конце скажи последнее слово: что будет со Звездой. Весь город ждёт.' },
  { type: 'actor', id: 'afer', show: false, ms: 600 },
] });

export async function runSanta({ seat, data, audio }) {
  document.querySelector('.start')?.remove();
  const state = { player: { name: data.name, roleTitle: 'Дед Мороз', trainShown: true }, world: { phase: 'vip', rivals: {} } };
  const cinema = new Cinema(document.querySelector('#game'), { state, audio, actors, sets, onEvent: () => {} });
  await cinema.play(arrival(data.name));
  cinema.hideActors();

  const stage = cinema.el.stage;
  stage.insertAdjacentHTML('beforeend', `
    <button class="sb-toggle">Стена улик</button>
    <div class="santa-board on">
      <h2>Стена улик <small>печать каждому · один Хранитель</small></h2>
      <div class="sb-cards"></div>
      <h3>Последнее слово о Звезде</h3>
      <div class="sb-finale">${Object.entries(FINALE).map(([id, f]) => `<button class="sb-fin" data-id="${id}"><b>${f.title}</b><span>${f.text}</span></button>`).join('')}</div>
      <p class="sb-status"></p>
    </div>`);
  const board = stage.querySelector('.santa-board');
  const cards = board.querySelector('.sb-cards');
  const status = board.querySelector('.sb-status');
  stage.querySelector('.sb-toggle').onclick = e => { e.stopPropagation(); board.classList.toggle('on'); };

  let pub = {}, verdicts = {};
  const keeperCode = () => Object.entries(verdicts).find(([k, v]) => k !== '_finale' && v.stamp === 'keeper')?.[0];

  function render() {
    const keeper = keeperCode();
    const list = Object.entries(pub).filter(([c, v]) => v.kind !== 'santa' && v.name).sort((a, b) => a[1].name.localeCompare(b[1].name));
    // не перерисовываем карточку, в которой Дед сейчас пишет
    const focused = document.activeElement?.closest?.('.sb-card')?.dataset.code;
    const html = list.map(([code, v]) => {
      const vd = verdicts[code];
      const gave = v.gaveChoice === 'give' ? `отдал осколков: ${v.gave ?? 0}` : v.gaveChoice === 'keep' ? 'оставил осколки себе' : v.gaveChoice === 'lie' ? 'сказал, что осколков нет' : 'ещё не говорил с тобой';
      return `<article class="sb-card${vd ? ' stamped ' + vd.stamp : ''}" data-code="${code}">
        <header><b>${esc(v.name)}</b><span>${esc(ROLES[v.roleId]?.title || '')}</span></header>
        <div class="sb-cand">${'<i class="lit"></i>'.repeat(Math.min(5, v.shards || 0))}${'<i></i>'.repeat(Math.max(0, 5 - (v.shards || 0)))}</div>
        <p>${esc(gave)}</p>
        <p>свет ${v.light || 0} · уголь ${v.dark || 0} · ангел ему доверяет на ${v.trust || 0}</p>
        ${v.exposed ? `<p class="news">«Вестник»: ${esc(v.exposed)}</p>` : ''}
        ${v.debt ? `<p class="news">Должен Ломбарду душ: ${v.debt === 1 ? 'кусочек души' : v.debt + ' долга'}</p>` : ''}
        ${v.knowsTruth ? `<p class="news">Знает правду про Ёлку${v.treeTold ? ' и вернул(а) ей букву «Ё»' : ''}${v.truthChoice === 'keep' ? ', но молчит' : v.truthChoice === 'tell' ? ' и рассказал(а) всем' : ''}</p>` : ''}
        ${v.questDone ? `<p class="news">Личное дело «${esc(QUESTS[v.roleId]?.title || '')}»: ${esc(v.questResult || 'закрыто')}</p>` : ''}
        ${v.headline ? `<p class="news">Напечатал(а) в «Вестнике»: ${esc(v.headline)}</p>` : ''}
        <div class="sb-items">${(v.items || []).map(i => `<span title="${esc(i)}">${itemIcon(i)}</span>`).join('')}</div>
        <input class="sb-note" maxlength="200" placeholder="слово Деда Мороза (необязательно)" value="${esc(vd?.note || '')}">
        <select class="sb-gift"><option value="">из мешка: ничего</option>${SACK.map(i => `<option ${vd?.gift === i ? 'selected' : ''}>${esc(i)}</option>`).join('')}</select>
        <div class="sb-stamps">
          <button data-s="gift">Подарок</button><button data-s="coal">Уголь</button>
          <button data-s="keeper" ${keeper && keeper !== code ? 'disabled title="Хранитель уже выбран"' : ''}>Хранитель</button>
        </div>
        ${vd ? `<div class="seal">${STAMP_NAMES[vd.stamp]}</div>` : ''}
      </article>`;
    }).join('') || '<p class="sb-empty">Гостей пока нет на стене. Они появятся, как только войдут в игру.</p>';
    if (focused) {
      // обновляем только печати, не трогая поле ввода
      list.forEach(([code]) => { const el = cards.querySelector(`[data-code="${code}"]`); if (el && code !== focused) el.outerHTML = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html').querySelector(`[data-code="${code}"]`).outerHTML; });
    } else cards.innerHTML = html;
    const fin = verdicts._finale?.choice;
    board.querySelectorAll('.sb-fin').forEach(b => {
      b.classList.toggle('picked', b.dataset.id === fin);
      b.disabled = b.dataset.id === 'keeper' && !keeper;
    });
  }

  cards.addEventListener('click', async e => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    const card = b.closest('.sb-card');
    const code = card.dataset.code;
    const v = { stamp: b.dataset.s, note: card.querySelector('.sb-note').value.trim() || null, gift: card.querySelector('.sb-gift').value || null };
    b.disabled = true;
    try {
      await seat.setVerdict(code, v);
      audio.sfx('stamp');
      status.textContent = `Печать «${STAMP_NAMES[v.stamp]}» для ${pub[code]?.name} поставлена. Гость видит её прямо сейчас.`;
    } catch (err) {
      console.warn(err);
      status.textContent = 'Печать не легла: сервер не принял. Проверь, что ведущая включила фазу «Поезд».';
    }
    b.disabled = false;
  });

  board.querySelector('.sb-finale').addEventListener('click', async e => {
    const b = e.target.closest('.sb-fin');
    if (!b || b.disabled) return;
    const keeper = keeperCode();
    try {
      await seat.setVerdict('_finale', { choice: b.dataset.id, keeperName: keeper ? pub[keeper]?.name : null });
      audio.sfx('bell');
      status.textContent = `Последнее слово: «${FINALE[b.dataset.id].title}». Гости увидят его в своих концовках, когда ведущая включит финал.`;
    } catch (err) {
      console.warn(err);
      status.textContent = 'Слово не дошло до сервера. Попробуй ещё раз.';
    }
  });

  seat.watchPublic(p => { pub = p; render(); });
  seat.watchVerdicts(v => { verdicts = v; render(); });
  seat.watchRoom(r => { if (r.phase === 'closed') status.textContent = 'Занавес. Спасибо, Дедушка.'; });
}
