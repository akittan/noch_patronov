// Живая связь игрока с комнатой: секреты мира, соперники, события ведущей, почта.
// Всё, что приходит, применяется к состоянию игрока и сразу сохраняется на сервер.
import { verdictScene, endingScene } from './scenes/depot.js';
import { envelopeScene } from './scenes/mole.js';
import { showBox, BOX_CONTENT } from './boxes.js';

const wait = ms => new Promise(r => setTimeout(r, ms));

export function connectLive({ seat, state, cinema, explorer }) {
  const p = state.player;
  const seen = new Set(p.seenBroadcast || []);
  const save = () => seat.save(state, p.location);

  // выполнить, когда игрок не в сцене (окна и переходы не должны рвать кат-сцену)
  const queue = [];
  let draining = false;
  const whenIdle = fn => { queue.push(fn); drain(); };
  async function drain() {
    if (draining) return;
    draining = true;
    while (queue.length) {
      while (explorer.busy || cinema.playing || !explorer.here) await wait(400);
      await queue.shift()();
    }
    draining = false;
  }

  // секреты мира: пустой крючок у всех, кто не успел
  seat.watchClaims(claims => {
    const before = JSON.stringify(state.world.takenBy || {});
    state.world.takenBy = Object.fromEntries(Object.entries(claims).filter(([, c]) => c.by !== seat.code).map(([k, c]) => [k, c.name]));
    if (JSON.stringify(state.world.takenBy) !== before) explorer.refreshSet();
  });

  // соперники: где они, что у них в шкатулке, кого разоблачил «Ночной вестник»
  let exposedSeen = null;
  seat.watchPublic(pub => {
    const rivals = {};
    for (const [code, v] of Object.entries(pub)) if (code !== seat.code && v.kind !== 'santa' && v.name) rivals[code] = v;
    state.world.rivals = rivals;
    const exposed = Object.fromEntries(Object.entries(pub).map(([k, v]) => [k, v.exposed || null]));
    if (exposedSeen) {
      for (const [code, text] of Object.entries(exposed)) {
        if (text && text !== exposedSeen[code]) explorer.telegram('«НОЧНОЙ ВЕСТНИК» · СЕНСАЦИЯ', text, 9000);
      }
    }
    exposedSeen = exposed;
    explorer.mail?.render?.(explorer);
  });

  // события ведущей для всех
  seat.watchBroadcast(list => {
    for (const ev of [...list].reverse()) {
      if (seen.has(ev.id)) continue;
      seen.add(ev.id);
      const at = ev.at?.toMillis?.() ?? Date.now();
      if (Date.now() - at > ((ev.sec || 0) * 1000 + 90000)) continue; // давно закончилось
      worldEvent(ev, at);
    }
    p.seenBroadcast = [...seen].slice(-40);
  });

  function worldEvent(ev, at) {
    const stage = cinema.el.stage;
    const left = Math.max(5, (ev.sec || 60) - (Date.now() - at) / 1000);
    switch (ev.kind) {
      case 'blackout': {
        if ((p.items || []).includes('Свеча')) {
          explorer.telegram('БЛЭКАУТ', 'Весь город погас. Но огарок в твоей шкатулке вспыхнул сам: тебе светло.');
          break;
        }
        cinema.audio?.sfx('blackout');
        stage.classList.add('blackout');
        explorer.telegram('БЛЭКАУТ', ev.text || 'Во всём городе погас свет. Ищи на ощупь: курсор теперь фонарик.');
        setTimeout(() => stage.classList.remove('blackout'), left * 1000);
        break;
      }
      case 'snowstorm':
        cinema.el.snow.classList.add('on', 'storm');
        explorer.telegram('МЕТЕЛЬ', ev.text || 'Над городом метель. Голуби не летают, почта задерживается.');
        setTimeout(() => {
          cinema.el.snow.classList.remove('storm');
          cinema.el.snow.classList.toggle('on', !!explorer.locations[explorer.here]?.snow);
        }, left * 1000);
        break;
      case 'tree':
        state.world.treeSeen = ev.text;
        explorer.telegram('ЁЛКУ ВИДЕЛИ', ev.text || 'Ёлку видели в городе. Она шла сама.');
        break;
      case 'pigeon':
        explorer.telegram('ГОЛУБЬ СЛИВАЕТ', ev.text);
        break;
      case 'train':
        cinema.audio?.sfx('train');
        explorer.telegram('ПОЕЗД ДЕДА МОРОЗА', ev.text || 'Где-то под городом загудел поезд. Он идёт за Звездой.', 10000);
        break;
      case 'box': {
        if (ev.toName === seat.data?.name) break; // у самого получателя коробка открывается целиком
        const v = BOX_CONTENT[ev.content];
        explorer.telegram('РАСПАКОВКА', `${ev.toName} открывает коробку. Внутри ${v?.kind === 'curse' ? 'проклятие' : 'подарок'}: «${v?.name || ev.content}». Кто прислал?`, 9000);
        break;
      }
      case 'box_reveal':
        explorer.telegram('ОТПРАВИТЕЛЬ', ev.guessed
          ? `Чат угадал: коробку для ${ev.toName} прислал(а) ${ev.fromName}.${ev.curse ? ' Проклятие возвращается к отправителю!' : ''}`
          : `Чат ${ev.toName} не угадал. Отправитель останется тайной до финала.`, 9000);
        break;
      default:
        explorer.telegram(ev.head || 'ТЕЛЕГРАММА', ev.text || '');
    }
    cinema.emit('world_event', { kind: ev.kind, text: ev.text || null });
  }

  // личная почта: письма соперников, их козни, вмешательства ведущей
  const handled = new Set();
  seat.watchInbox(items => {
    for (const it of items.sort((a, b) => (a.at?.toMillis?.() || 0) - (b.at?.toMillis?.() || 0))) {
      if (handled.has(it.id)) continue;
      handled.add(it.id);
      handle(it).catch(e => console.warn('inbox', e));
    }
  });

  async function handle(it) {
    const from = it.from === 'director' ? 'ведущая' : it.fromName || 'кто-то';
    switch (it.kind) {
      case 'whisper':
        p.whisper = it.text;
        p.aferCall = true;
        cinema.audio?.sfx('halo');
        explorer.telegram('ШЁПОТ АФЕР', 'Афер хочет что-то сказать. Нажми на её медальон наверху.');
        break;
      case 'gift':
        if (it.item) await cinema.run({ type: 'give', item: it.item });
        if (it.shard) await cinema.run({ type: 'shard', n: it.shard, why: 'ведущая' });
        explorer.telegram('ПОДАРОК', it.text || `Тебе передали: ${it.item || 'осколок Звезды'}.`);
        break;
      case 'take':
        if (it.item) await cinema.run({ type: 'take', item: it.item });
        explorer.telegram('ПРОПАЖА', it.text || `Из шкатулки исчезло: ${it.item}.`);
        break;
      case 'curse':
        p.garland = true;
        explorer.telegram('ГИРЛЯНДА НА ШЕЕ', it.text || 'Следующий выбор за тебя сделает случай.');
        break;
      case 'move':
        whenIdle(async () => { explorer.telegram('ТЕБЯ ПЕРЕНЕСЛИ', it.text || 'Сцена сменилась сама собой.'); await explorer.go(it.location); });
        break;
      case 'play':
        whenIdle(() => explorer.play(it.scene));
        break;
      case 'box':
        // распаковка в эфире: ведущая нажала «Открыть»
        p.boxes = [...(p.boxes || []), { content: it.content, note: it.note || '', fromAfer: !!it.fromAfer }];
        showBox(cinema.el.stage, it, cinema.audio);
        break;
      case 'letter':
        (p.letters ||= []).push({ from: it.from, fromName: it.fromName, text: it.text, at: Date.now() });
        p.unread = (p.unread || 0) + 1;
        cinema.audio?.sfx('mail');
        explorer.telegram(`ПИСЬМО ОТ: ${from}`.toUpperCase(), it.text || '', 9000);
        break;
      default:
        // способности соперников разбирает почта
        if (explorer.mail?.receive) await explorer.mail.receive(it, { whenIdle });
    }
    cinema.emit('inbox', { kind: it.kind, from: it.from, item: it.item || null });
    explorer.render();
    save();
    await seat.markDone(it.id).catch(e => console.warn('markDone', e));
  }

  // печати Деда Мороза и его последнее слово
  seat.watchVerdicts(v => {
    state.world.finale = v._finale || null;
    const mine = v[seat.code];
    if (!mine) return;
    const key = `${mine.stamp}|${mine.note || ''}|${mine.gift || ''}`;
    if (p.verdictKey === key) return;
    p.verdictKey = key;
    whenIdle(async () => { await explorer.play(verdictScene(mine)); save(); });
  });

  // фаза вечера
  seat.watchRoom(room => {
    state.world.phase = room.phase;
    state.world.moleOpen = room.moleOpen || 0;
    // ведущая может спрятать упаковочный стол, если коробок на шоу не будет
    if (explorer.el.boxes) explorer.el.boxes.hidden = room.boxes === false;
    // конверты Афер: у всех одновременно, у опоздавших сразу после входа
    if (room.moleOpen && p.envelopeRound !== room.moleOpen && p.envelopeQueued !== room.moleOpen && room.phase !== 'closed') {
      p.envelopeQueued = room.moleOpen;
      whenIdle(async () => { await explorer.play(envelopeScene(room.moleOpen)); save(); });
    }
    if (room.phase === 'closed' && !p.closedShown) {
      p.closedShown = true;
      whenIdle(async () => {
        await cinema.curtain('close', 1600);
        await cinema.run({ type: 'title', over: 'Занавес', text: 'Представление окончено', under: 'итоги объявят на шоу', hold: 600000 });
      });
    }
    // Деда Мороза может не быть: если ведущая не включала «Поезд», финал идёт без поезда и печатей
    const santa = !!room.santaCame;
    if ((room.phase === 'vip' || (room.phase === 'finale' && santa)) && !p.trainShown && explorer.onTrain) {
      whenIdle(() => explorer.onTrain());
    }
    if (room.phase === 'finale' && !p.endingShown) {
      p.endingShown = true;
      // с Дедом Морозом ждём его последнее слово до 20 секунд; без него Звезду просто возвращают на ёлку
      whenIdle(async () => {
        if (santa) for (let i = 0; i < 40 && !state.world.finale; i++) await wait(500);
        await explorer.play(endingScene(state, santa ? state.world.finale : { choice: 'return' }));
        save();
      });
    }
  });

  seat.onSaved = ok => { stageNote(ok ? '' : 'нет связи с сервером, прогресс сохранится, когда связь вернётся'); };
  function stageNote(text) {
    let n = cinema.el.stage.querySelector('.ex-net');
    if (!n) { n = document.createElement('div'); n.className = 'ex-net'; cinema.el.stage.appendChild(n); }
    n.textContent = text;
    n.classList.toggle('on', !!text);
  }
  addEventListener('beforeunload', () => seat.flush());
  return { whenIdle };
}
