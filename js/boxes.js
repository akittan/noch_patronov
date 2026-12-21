// Упаковочный стол и распаковка. Каждый гость пакует две коробки соперникам: подарок или проклятие на матч 2.
// Что можно положить, зависит от того, как игрок провёл ночь. Отправителя знает только ведущая.
import { esc } from './cinema.js';
import { ROLES } from './roles.js';

export const CURSES = {
  nomap: { name: 'Без карты', text: 'Первые 5 минут матча без миникарты.' },
  shout: { name: 'Клич', text: 'После каждого своего убийства кричать в войс «Аферисты!».' },
  hero: { name: 'Чужой выбор', text: 'Героя на матч 2 выбирает чат отправителя.', when: p => (p.dark || 0) >= 2, lock: 'нужно 2 угля за ночь' },
  branch: { name: 'Одна ветка', text: 'Покупать предметы только одной ветки: оружие, живучесть или дух.', when: p => p.pawnDone || p.debt, lock: 'нужна сделка в ломбарде' },
  follow: { name: 'Хвост', text: 'Весь матч ходить хвостом за одним союзником.', when: p => p.roofPass, lock: 'нужно пройти часового на крыше' },
  // личные: только у своей роли и только после закрытого личного дела
  trick: { role: 'magician', name: 'Фокус с исчезновением', text: 'Первые 10 минут матча ультимейт «исчез»: пользоваться нельзя.', when: p => p.questDone, lock: 'закрой личное дело' },
  live: { role: 'reporter', name: 'Прямой репортаж', text: 'Весь матч комментировать свои действия голосом спортивного комментатора.', when: p => p.questDone, lock: 'закрой личное дело' },
  rights: { role: 'excop', name: 'Право хранить молчание', text: 'После каждой смерти зачитать в войс: «Я имею право хранить молчание…» до конца фразы.', when: p => p.questDone, lock: 'закрой личное дело' },
};
export const GIFTS = {
  immunity: { name: 'Иммунитет', text: 'Снять с себя одно проклятие.' },
  pass: { name: 'Передай дальше', text: 'Передать своё проклятие другому гостю.', when: p => (p.light || 0) >= 2, lock: 'нужно 2 света за ночь' },
  cancel: { name: 'Отмена', text: 'Один раз отменить чужой подарок.', when: p => p.knowsTruth || p.pigeonPaid, lock: 'нужно купить слух у голубя или узнать правду' },
  taxi: { role: 'taxi', name: 'Такси до линии', text: 'Один раз за матч позвать союзника к себе на линию, и он обязан приехать.', when: p => p.questDone, lock: 'закрой личное дело' },
  patron: { role: 'courier', name: 'Посылка Патрона', text: 'Снять с себя сразу два проклятия.', when: p => p.questDone, lock: 'закрой личное дело' },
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
      const opt = (k, v) => {
        if (v.role && v.role !== p.roleId) return '';
        const ok = !v.when || v.when(p);
        return `<option value="${k}" ${ok ? '' : 'disabled'}>${esc(v.name)}${ok ? '' : ` (${esc(v.lock)})`}</option>`;
      };
      table.innerHTML = [1, 2].map(n => {
        const b = mine[n];
        return `<div class="bx-card" data-n="${n}">${BOX_SVG()}<b>Коробка ${n === 1 ? 'I' : 'II'}</b>
          <label>кому<select class="to">${rivals.map(([c, r]) => `<option value="${c}" ${b?.to === c ? 'selected' : ''}>${esc(r.name)}, ${esc(ROLES[r.roleId]?.title || '')}</option>`).join('')}</select></label>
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
          if (!BOX_CONTENT[content] || (BOX_CONTENT[content].when && !BOX_CONTENT[content].when(p))) { st.textContent = 'Это ещё не открыто.'; return; }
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
