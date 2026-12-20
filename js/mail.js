// Пневмопочта «Полночи»: письма соперникам, их местоположение и способность роли (одна за ночь).
// Всё идёт через сервер: отправитель кладёт письмо в чужой ящик, получатель применяет его у себя.
import { ROLES } from './roles.js';
import { esc } from './cinema.js';

export const ABILITIES = {
  taxi: { name: 'Подвезу', text: 'Отвезти соперника туда, куда скажешь ты. Хоть обратно в лобби.', needs: 'location' },
  magician: { name: 'Ловкость рук', text: 'Вытащить предмет из чужой шкатулки. Если он ещё там, он твой.', needs: 'item' },
  courier: { name: 'Тикающая посылка', text: 'Подкинуть сопернику посылку: следующий его выбор сделает случай. Письма ты пишешь без ограничений.', needs: null },
  reporter: { name: 'Сенсация', text: 'Выведать чужую тайну и напечатать её в «Ночном вестнике». Прочтут все.', needs: null },
  excop: { name: 'Ордер', text: 'Опечатать для соперника одно место на две минуты.', needs: 'location' },
};
const LETTERS = 3;
const ONLINE_MS = 60000;

export function createMail(seat, state) {
  const p = state.player;
  const lettersLeft = () => (p.roleId === 'courier' ? Infinity : LETTERS - (p.lettersSent || 0));
  const save = () => seat.save(state, p.location);

  function rivalsList() {
    return Object.entries(state.world.rivals || {}).sort((a, b) => a[1].name.localeCompare(b[1].name));
  }

  const mail = {
    render(ex) {
      const btn = ex.el.mail;
      if (!btn) return;
      btn.classList.toggle('got', !!p.unread);
      btn.querySelector('span').textContent = p.unread ? `пневмопочта · новых: ${p.unread}` : 'пневмопочта';
    },

    open(ex) {
      p.unread = 0;
      mail.render(ex);
      const locTitle = id => ex.locations[id]?.title || 'неизвестно где';
      const rivals = rivalsList();
      const now = Date.now();
      const ab = ABILITIES[p.roleId];
      const letters = (p.letters || []).slice(-5).reverse();
      const locOpts = Object.entries(ex.locations).filter(([, l]) => !l.vipOnly && !l.secret).map(([id, l]) => `<option value="${id}">${esc(l.title)}</option>`).join('');
      const rivalOpts = rivals.map(([c, r]) => `<option value="${c}">${esc(r.name)}</option>`).join('');
      const { root, close } = ex.paper(`
        <h2>Пневмопочта «Полночи»</h2>
        <p class="sub">Капсула летит по трубам за секунду. Ответ не гарантирован.</p>
        ${letters.length ? `<div class="letters">${letters.map(l => `<div class="letter"><b>от ${esc(l.fromName || 'ведущей')}</b>${esc(l.text)}</div>`).join('')}</div>` : ''}
        <h3>Кто ещё бродит этой ночью</h3>
        <div class="rivals">${rivals.length ? rivals.map(([, r]) => {
          const on = r.seen?.toMillis && now - r.seen.toMillis() < ONLINE_MS;
          return `<div class="rival${on ? ' on' : ''}"><b>${esc(r.name)}</b><span>${esc(ROLES[r.roleId]?.title || '')}</span><span>${esc(r.location ? locTitle(r.location) : 'ещё не вошёл')}</span><span class="sh">✦ ${r.shards || 0}</span></div>`;
        }).join('') : '<p>Пока никого. Остальные гости ещё не вошли в зал.</p>'}</div>
        ${rivals.length ? `
        <h3>Написать письмо</h3>
        <div class="row"><select class="to">${rivalOpts}</select></div>
        <textarea class="text" maxlength="220" rows="2" placeholder="Угроза, союз или просто «я знаю, что ты сделал»"></textarea>
        <div class="row"><button class="stamp-btn send" ${lettersLeft() > 0 ? '' : 'disabled'}>Отправить${lettersLeft() === Infinity ? '' : ` (осталось ${lettersLeft()})`}</button></div>
        ${ab ? `<h3>Способность: «${ab.name}»</h3><p>${ab.text}</p>
        <div class="row"><select class="ab-to">${rivalOpts}</select>
          ${ab.needs === 'location' ? `<select class="ab-loc">${locOpts}</select>` : ''}
          ${ab.needs === 'item' ? '<select class="ab-item"></select>' : ''}</div>
        <div class="row"><button class="stamp-btn use" ${p.abilityUsed ? 'disabled' : ''}>${p.abilityUsed ? 'Уже использовано этой ночью' : 'Применить'}</button></div>` : ''}` : ''}
        <p class="status"></p>`);
      const status = root.querySelector('.status');
      const itemSel = root.querySelector('.ab-item');
      const fillItems = () => {
        if (!itemSel) return;
        const r = state.world.rivals?.[root.querySelector('.ab-to').value];
        const items = r?.items || [];
        itemSel.innerHTML = items.length ? items.map(i => `<option>${esc(i)}</option>`).join('') : '<option value="">шкатулка пуста</option>';
      };
      root.querySelector('.ab-to')?.addEventListener('change', fillItems);
      fillItems();

      root.querySelector('.send')?.addEventListener('click', async e => {
        const btn = e.currentTarget;
        const to = root.querySelector('.to').value;
        const text = root.querySelector('.text').value.trim();
        if (!text) { status.textContent = 'Пустую капсулу трубы не примут.'; return; }
        btn.disabled = true;
        status.textContent = 'Капсула в трубе…';
        try {
          await seat.send(to, { kind: 'letter', text });
          p.lettersSent = (p.lettersSent || 0) + 1;
          ex.cinema.emit('letter_sent', { to, text });
          save();
          ex.cinema.audio?.sfx('mail');
          status.textContent = `Доставлено: ${state.world.rivals[to]?.name}.`;
          root.querySelector('.text').value = '';
          btn.textContent = lettersLeft() === Infinity ? 'Отправить' : `Отправить (осталось ${lettersLeft()})`;
          btn.disabled = lettersLeft() <= 0;
        } catch (err) {
          console.warn(err);
          status.textContent = 'Труба засорилась: письмо не ушло. Попробуй ещё раз.';
          btn.disabled = false;
        }
      });

      root.querySelector('.use')?.addEventListener('click', async e => {
        const btn = e.currentTarget;
        const to = root.querySelector('.ab-to').value;
        const target = state.world.rivals[to];
        const msg = { kind: { taxi: 'ride', magician: 'steal', courier: 'parcel', reporter: 'expose', excop: 'warrant' }[p.roleId] };
        if (ab.needs === 'location') msg.location = root.querySelector('.ab-loc').value;
        if (ab.needs === 'item') {
          msg.item = itemSel.value;
          if (!msg.item) { status.textContent = 'У этого соперника в шкатулке пусто. Выбери другого.'; return; }
        }
        if (p.roleId === 'excop') msg.ms = 120000;
        btn.disabled = true;
        try {
          await seat.send(to, msg);
          p.abilityUsed = true;
          ex.cinema.emit('ability', { to, ...msg });
          save();
          ex.cinema.audio?.sfx('stamp');
          status.textContent = `Сделано. ${target?.name} скоро это почувствует.`;
          btn.textContent = 'Уже использовано этой ночью';
        } catch (err) {
          console.warn(err);
          status.textContent = 'Не вышло: сервер не принял. Попробуй ещё раз.';
          btn.disabled = false;
        }
      });
      return close;
    },

    // чужая способность пришла ко мне
    async receive(it, { whenIdle }) {
      const ex = mail.ex;
      const who = it.fromName || 'кто-то';
      const tg = (h, t) => ex.telegram(h, t, 8000);
      switch (it.kind) {
        case 'ride':
          whenIdle(async () => {
            tg('ТАКСИ', `${who} затолкал тебя в такси и высадил: ${ex.locations[it.location]?.title || 'где-то'}.`);
            if (ex.locations[it.location]) await ex.go(it.location);
          });
          break;
        case 'steal':
          if ((p.items || []).includes(it.item)) {
            await ex.cinema.run({ type: 'take', item: it.item });
            await seat.send(it.from, { kind: 'loot', item: it.item });
            tg('ЛОВКОСТЬ РУК', `${who} похлопал тебя по плечу. Из шкатулки пропало: ${it.item}.`);
          } else {
            await seat.send(it.from, { kind: 'loot_fail', item: it.item });
            tg('ЛОВКОСТЬ РУК', `${who} пытался что-то вытащить у тебя из шкатулки, но промахнулся.`);
          }
          break;
        case 'loot':
          await ex.cinema.run({ type: 'give', item: it.item });
          tg('ЛОВКОСТЬ РУК', `Есть! ${it.item} теперь в твоей шкатулке.`);
          break;
        case 'loot_fail':
          tg('ЛОВКОСТЬ РУК', `Пусто: ${it.item} у соперника уже нет.`);
          break;
        case 'parcel':
          p.garland = true;
          tg('ТИКАЮЩАЯ ПОСЫЛКА', `${who} оставил тебе посылку. Она тикает. Следующий выбор сделает случай.`);
          break;
        case 'expose': {
          const text = headline(p);
          p.exposed = text;
          seat.savePublic(state);
          await seat.flushPublic();
          await seat.send(it.from, { kind: 'scoop', text });
          tg('«НОЧНОЙ ВЕСТНИК»', `${who} напечатал про тебя статью. Её читает весь город.`);
          break;
        }
        case 'scoop':
          p.scoops = (p.scoops || 0) + 1;
          tg('СЕНСАЦИЯ В НОМЕР', it.text);
          break;
        case 'warrant':
          p.banned = { location: it.location, until: Date.now() + (it.ms || 120000), by: who };
          tg('ОРДЕР', `${who} опечатал для тебя: ${ex.locations[it.location]?.title || 'одно место'}. Две минуты туда не попасть.`);
          setTimeout(() => ex.render(), (it.ms || 120000) + 200);
          break;
      }
    },
  };
  return mail;
}

const SECRET_NAMES = { goldkey: 'Золотой ключ', yo: 'Буква «Ё»', carrot: 'Морковка' };

// Что напечатает «Ночной вестник»: самая сочная тайна из личного сюжета
function headline(p) {
  const n = p.name;
  if (p.mole) return `${n} получил(а) от ангела не пустой конверт. Источник «Вестника» уверен: это и есть крот Афер.`;
  if (p.blessing === 'deal') return `${n} пообещал(а) ангелу «что угодно» ради Звезды. Что именно попросит ангел, источник не уточняет.`;
  if (p.motive === 'fame') return `${n} охотится за Звездой ради славы. «Пусть говорят до следующего Нового года», признался источник.`;
  if (p.knowsTruth && p.truthChoice === 'keep') return `${n} знает, кто на самом деле «украл» Звезду, и молчит. Редакция требует ответа.`;
  if (p.debt) return `${n} заложил(а) в Ломбарде душ кусочек души. Срок выкупа: до утра.`;
  const sec = Object.keys(p.secrets || {}).filter(k => p.secrets[k]);
  if (sec.length) return `У ${n} в кармане ${(SECRET_NAMES[sec[0]] || 'чужой секрет').toLowerCase()}. Как он туда попал, загадка.`;
  if ((p.dark || 0) > (p.light || 0)) return `${n} оставляет за собой след из угля. Дед Мороз уже в курсе.`;
  if (p.motive === 'chat') return `${n} отдаст желание своему чату. Чат уже спорит, что загадать.`;
  return `${n} ничего не скрывает. Редакция находит это подозрительным.`;
}
