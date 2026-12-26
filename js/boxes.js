// Упаковочный стол и распаковка. Каждый гость пакует две коробки соперникам: подарок или проклятие на матч 2.
// Все проклятия и подарки доступны сразу и равны по силе, выполняются на честном слове. Отправителя знает только ведущая.
import { esc } from './cinema.js';

export const CURSES = {
  shout: { name: 'Клич', text: 'После каждого своего убийства кричать в войс «Аферисты!».' },
  hero: { name: 'Чужой выбор', text: 'Героя на матч 2 выбирает чат отправителя.' },
  branch: { name: 'Одна ветка', text: 'Весь матч покупать предметы только одной ветки: оружие, живучесть или дух.' },
  follow: { name: 'Хвост', text: 'Весь матч ходить хвостом за одним союзником.' },
  whisper: { name: 'Шёпот', text: 'Первые 5 минут матча говорить в войсе только шёпотом.' },
  polite: { name: 'Вежливость', text: 'После каждой своей смерти сделать комплимент убийце.' },
};
export const GIFTS = {
  fan: { name: 'Фан-клуб', text: 'Каждый гость, которого ты убил, обязан тебя похвалить.' },
  pick: { name: 'Твой выбор', text: 'Ты выбираешь героя на матч 2 любому сопернику.' },
  rich: { name: 'Богач', text: 'Весь матч гости из твоей команды не трогают нейтральных крипов на твоей линии: они твои.' },
  guard: { name: 'Телохранитель', text: 'Один гость из твоей команды весь матч ходит за тобой и защищает.' },
  truce: { name: 'Перемирие', text: 'Первые 5 минут матча гости-соперники не нападают на тебя первыми.' },
  mirror: { name: 'Зеркало', text: 'Отдай своё проклятие любому гостю. Если проклятия нет, наложи на любого гостя «Клич».' },
};
export const BOX_CONTENT = { ...Object.fromEntries(Object.entries(CURSES).map(([k, v]) => [k, { ...v, kind: 'curse' }])), ...Object.fromEntries(Object.entries(GIFTS).map(([k, v]) => [k, { ...v, kind: 'gift' }])) };

const BOX_SVG = (lid = true) => `<svg viewBox="0 0 220 200" class="bx-svg">
  <path d="M30 90 h160 v100 h-160 Z" fill="#5c0d16"/><path d="M30 90 h160 v12 h-160 Z" fill="#3a0910"/>
  <path d="M100 90 h20 v100 h-20 Z" fill="#c9a24a"/>
  <g class="bx-lid"${lid ? '' : ' style="display:none"'}><path d="M20 60 h180 v34 h-180 Z" fill="#7a1420"/><path d="M98 60 h24 v34 h-24 Z" fill="#e8cd85"/>
  <path d="M110 60 C70 20 60 50 108 58 M110 60 C150 20 160 50 112 58" stroke="#e8cd85" stroke-width="9" fill="none"/></g></svg>`;

export function createBoxes(seat, state) {
  const p = state.player;
  return {
    async open(ex) {
      const rivals = Object.entries(state.world.rivals || {});
      const { root } = ex.paper(`<h2>Упаковочный стол</h2>
        <p class="sub">Две коробки на матч 2. Получатель узнает, что внутри, только на распаковке в эфире. Кто прислал, знает лишь ведущая, а чат получателя попробует угадать.</p>
        <div class="bx-table"><p>Достаю ленты…</p></div>`);
      const table = root.querySelector('.bx-table');
      if (!rivals.length) { table.innerHTML = '<p>Соперники ещё не вошли в зал. Загляни сюда чуть позже.</p>'; return; }
      const mine = await seat.myBoxes();
      const opt = (k, v) => `<option value="${k}">${esc(v.name)}</option>`;
      table.innerHTML = [1, 2].map(n => {
        const b = mine[n];
        return `<div class="bx-card" data-n="${n}">${BOX_SVG()}<b>Коробка ${n === 1 ? 'I' : 'II'}</b>
          <label>кому<select class="to">${rivals.map(([c, r]) => `<option value="${c}" ${b?.to === c ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
          <label>что внутри<select class="what">
            <optgroup label="Проклятия">${Object.entries(CURSES).map(([k, v]) => opt(k, v)).join('')}</optgroup>
            <optgroup label="Подарки">${Object.entries(GIFTS).map(([k, v]) => opt(k, v)).join('')}</optgroup></select></label>
          <p class="desc"></p>
          <textarea class="note" maxlength="160" rows="2" placeholder="Анонимная записка (необязательно)">${esc(b?.note || '')}</textarea>
          <button class="stamp-btn pack">${b ? 'Перепаковать' : 'Упаковать и отправить'}</button><p class="status">${b ? `Упаковано для ${esc(state.world.rivals[b.to]?.name || 'соперника')}` : ''}</p></div>`;
      }).join('');
      table.querySelectorAll('.bx-card').forEach(card => {
        const n = Number(card.dataset.n);
        const what = card.querySelector('.what');
        if (mine[n]?.content) what.value = mine[n].content;
        const desc = () => { const v = BOX_CONTENT[what.value]; card.querySelector('.desc').textContent = v ? `${v.kind === 'curse' ? 'Проклятие' : 'Подарок'}: ${v.text}` : ''; };
        what.addEventListener('change', desc);
        desc();
        card.querySelector('.pack').addEventListener('click', async e => {
          e.stopPropagation();
          const st = card.querySelector('.status');
          const to = card.querySelector('.to').value, content = what.value;
          if (!BOX_CONTENT[content]) { st.textContent = 'Выбери, что положить.'; return; }
          st.textContent = 'Перевязываю лентой…';
          try {
            await seat.packBox(n, { to, content, note: card.querySelector('.note').value.trim() });
            p.boxesPacked = { ...(p.boxesPacked || {}), [n]: to };
            ex.cinema.emit('box_packed', { n, to, content });
            ex.cinema.audio?.sfx('mail');
            st.textContent = `Упаковано для ${state.world.rivals[to]?.name}. Уехало пневмопочтой.`;
            card.querySelector('.pack').textContent = 'Перепаковать';
          } catch (err) {
            st.textContent = err?.code === 'permission-denied' ? 'Поздно: коробку уже открыли или зал закрыт.' : 'Не получилось, проверь связь.';
          }
        });
      });
    },
  };
}

// Распаковка в эфире: ведущая нажимает «Открыть», у гостя на экране открывается коробка
export function showBox(stage, it, audio) {
  const v = BOX_CONTENT[it.content] || { name: it.content, text: '', kind: 'gift' };
  stage.querySelector('.bx-open')?.remove();
  stage.insertAdjacentHTML('beforeend', `<div class="bx-open ${v.kind}">
    <div class="bx-stage">${BOX_SVG()}<div class="bx-card-in"><small>${v.kind === 'curse' ? 'проклятие на матч 2' : 'подарок на матч 2'}</small><b>${esc(v.name)}</b><p>${esc(v.text)}</p>
      ${it.note ? `<blockquote>«${esc(it.note)}»</blockquote>` : ''}<em>${it.fromAfer ? 'Коробку прислала Афер Гопо' : 'Отправитель неизвестен. Чат, угадывай!'}</em></div></div>
    <button class="bx-close">закрыть</button></div>`);
  const el = stage.querySelector('.bx-open');
  audio?.sfx('cards');
  setTimeout(() => { el.classList.add('opened'); audio?.sfx(v.kind === 'curse' ? 'blackout' : 'sparkle'); }, 1600);
  el.querySelector('.bx-close').addEventListener('click', e => { e.stopPropagation(); el.remove(); });
}
