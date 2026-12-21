// Действие третье. Крыши «Полночи»: снеговик-часовой, флюгер с осколком, башенные часы.
// Случайные гости: трубочист (удача в прыжках) или ворона-клептоманка.
const AFER_IN = [
  { type: 'sfx', name: 'halo' },
  { type: 'actor', id: 'afer', show: true, mood: 'fly', at: { x: 1540, y: 190 }, float: true, ms: 700 },
];
const AFER_OUT = [{ type: 'actor', id: 'afer', mood: 'fly', ms: 10 }, { type: 'actor', id: 'afer', show: false, ms: 600 }];
const PRECIOUS = ['Золотой ключ', 'Буква «Ё»', 'Ключи от такси', 'Счастливая монета', 'Посылка для Ёлки', 'Блокнот репортёра', 'Полицейский значок'];

export const roofsLocation = {
  roofs: {
    act: 'Действие третье',
    title: 'Крыши «Полночи»',
    set: 'roofs',
    enter: 'roofs_enter',
    snow: true,
    random: { key: 'roofs', options: [['sweep', 4], ['crow', 3], ['none', 3]] },
    spots: [
      { x: 20, y: 520, w: 250, h: 320, label: 'Лифт вниз', go: 'hotel', kind: 'exit' },
      { x: 320, y: 300, w: 270, h: 300, label: 'Башенные часы', scene: 'clock' },
      { x: 1180, y: 500, w: 270, h: 340, label: 'Снеговик-часовой', scene: 'snowman', uses: { 'Морковка': 'snowman_carrot', 'Полицейский значок': 'snowman_badge' } },
      { x: 1690, y: 60, w: 170, h: 180, label: 'Флюгер с осколком', scene: 'vane', when: '!player.vaneDone' },
      { x: 1770, y: 560, w: 110, h: 200, label: 'Пожарная лестница на улицу', go: 'street', kind: 'exit' },
      { x: 1580, y: 640, w: 110, h: 120, label: 'Кошачий тайник', scene: 'cat_stash', when: 'player.catStash' },
      { x: 990, y: 580, w: 170, h: 270, label: 'Трубочист', scene: 'sweep', when: "player.rnd.roofs == 'sweep' && !player.sweepDone" },
      { x: 196, y: 370, w: 90, h: 80, label: 'Ворона', scene: 'crow', when: "player.rnd.roofs == 'crow' && !player.crowDone" },
    ],
  },
};

export const roofsScenes = {
  roofs_enter: { id: 'roofs_enter', beats: [
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'calm', text: 'Крыши «Полночи». Отсюда виден весь город. И весь город видит тебя, так что не размахивай руками.' },
    { type: 'line', who: 'afer', mood: 'think', text: 'Флюгер на соседней крыше светится. Но там часовой с фонарём. И, кажется, с характером.' },
    { type: 'line', who: 'afer', mood: 'smug', when: "player.rnd.roofs == 'sweep'", text: 'Трубочист! Пожми ему руку, это к удаче. Мне пожимать нечем, я на ниточках.' },
    { type: 'line', who: 'afer', mood: 'angry', when: "player.rnd.roofs == 'crow'", text: 'Ворона на антенне. Держи блестящее при себе.' },
    ...AFER_OUT,
  ] },

  // Снеговик-часовой: морковка, значок или прыжки по соседним крышам
  snowman: { id: 'snowman', refresh: true, beats: [
    { type: 'goto', to: 'passed', when: 'player.roofPass' },
    { type: 'line', who: 'snowman', text: 'Стой! Кто идёт? Приказ управляющего: после полуночи к флюгеру никого не пускать.' },
    { type: 'line', who: 'snowman', text: 'Взяток не беру. Ну, разве что морковкой. У меня их… коллекция.' },
    { label: 'ask1', type: 'choice', id: 'snowman', prompt: 'Чат, как пройдём?', timer: 30000, options: [
      { id: 'sneak', glyph: 'moon', text: 'Пока он светит в другую сторону, перебежать по соседним крышам', goto: 'jump' },
      { id: 'ask', glyph: 'eye', when: '!player.clues.snowman', text: '«Кого вы видели этой ночью?»', goto: 'ask' },
      { id: 'back', glyph: 'hand', text: 'Отступить', goto: 'back' },
    ] },
    { label: 'ask', type: 'line', who: 'snowman', text: 'Видел. Ёлку. Шла по крышам в шубе, со Звездой на макушке. Пропуск у неё был: Звезда и есть пропуск.' },
    { type: 'line', who: 'snowman', text: 'У флюгера Звезда зацепилась и треснула. Ёлка ойкнула и ушла вниз. А осколки разлетелись кто куда.' },
    { type: 'set', vars: { 'player.clues.snowman': true } },
    { type: 'goto', to: 'ask1' },
    { label: 'jump', type: 'narr', text: 'Снеговик поворачивает фонарь к луне. Пока луч смотрит в другую сторону, можно перебраться по соседним крышам.' },
    { type: 'trial', game: 'jumps', n: 4, lives: 1,
      hint: 'Четыре прыжка через пропасти. Лёд скользкий, огонёк бежит всё быстрее.',
      onResult: (c, r) => {
        if (r.ok) return;
        const p = c.state.player;
        if ((p.items || []).includes('Благословение Афер')) { p.aferSaved = true; return; }
        const loot = (p.items || []).filter(it => !PRECIOUS.includes(it));
        p.lostItem = loot.length ? loot[Math.floor(Math.random() * loot.length)] : null;
        if (p.lostItem) c.run({ type: 'take', item: p.lostItem });
        c.emit('set', { 'player.lostItem': p.lostItem });
      },
      ok: 'made', fail: 'fell' },
    { label: 'made', type: 'set', vars: { 'player.roofPass': 'sneak' } },
    { type: 'narr', text: 'Ты по ту сторону. Снеговик так ничего и не заметил. Только фонарь у него в руке чуть-чуть дрогнул.' },
    { type: 'end' },
    { label: 'fell', type: 'goto', to: 'saved', when: 'player.aferSaved' },
    { type: 'narr', text: 'Нога едет по льду, и ты летишь вниз, прямо в сугроб на Улице Вывесок.' },
    { type: 'narr', when: 'player.lostItem', text: 'Из шкатулки выпадает «{player.lostItem}» и исчезает в снегу. Навсегда. Ну, до весны.' },
    { type: 'location', to: 'street' },
    { label: 'saved', type: 'set', vars: { 'player.aferSaved': false } },
    { type: 'take', item: 'Благословение Афер' },
    { type: 'set', vars: { 'player.blessing': 'used' } },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'shock', text: 'Поймала! За шиворот! Вот оно, твоё благословение. Было. Одно. Больше нету.' },
    { type: 'line', who: 'afer', mood: 'smug', text: 'Перенесу тебя на ту сторону, так и быть. Не благодари. Хотя нет, благодари.' },
    ...AFER_OUT,
    { type: 'set', vars: { 'player.roofPass': 'afer' } },
    { type: 'add', vars: { 'player.aferTrust': 1 } },
    { type: 'end' },
    { label: 'back', type: 'line', who: 'snowman', text: 'Правильно. Тут скользко. И я злой.' },
    { type: 'end' },
    { label: 'passed', type: 'line', who: 'snowman', text: 'Проходи, проходи. Я тебя не видел. Я вообще никого не вижу, у меня фонарь в глаза светит.' },
  ] },

  snowman_carrot: { id: 'snowman_carrot', refresh: true, beats: [
    { type: 'goto', to: 'passed', when: 'player.roofPass' },
    { type: 'take', item: 'Морковка' },
    { type: 'line', who: 'snowman', text: 'Морковка! Ровная! Гордая! В коллекцию! Ты знаешь толк в носах.' },
    { type: 'set', vars: { 'player.roofPass': 'carrot', 'player.clues.snowman': true } },
    { type: 'add', vars: { 'player.light': 1 } },
    { type: 'line', who: 'snowman', text: 'Проходи. И раз мы теперь друзья: в полночь тут шла Ёлка. В шубе, со Звездой на макушке. У флюгера Звезда зацепилась и треснула.' },
    { type: 'line', who: 'snowman', text: 'Ёлка ойкнула и ушла вниз. Я её не задерживал. Звезда, знаешь ли, лучший пропуск.' },
    { type: 'end' },
    { label: 'passed', type: 'line', who: 'snowman', text: 'Спасибо, но я тебя уже пропустил. Морковку оставь себе. Нет, дай. Нет, оставь.' },
  ] },

  snowman_badge: { id: 'snowman_badge', refresh: true, beats: [
    { type: 'goto', to: 'passed', when: 'player.roofPass' },
    { type: 'line', who: 'snowman', text: 'Значок? Бывший полицейский? Бывших полицейских не бывает. Проходите, офицер.' },
    { type: 'set', vars: { 'player.roofPass': 'badge' } },
    { type: 'end' },
    { label: 'passed', type: 'line', who: 'snowman', text: 'Я уже пропустил вас, офицер. Можно опустить значок, у меня от него снег тает.' },
  ] },

  // Флюгер: самый честный осколок ночи
  vane: { id: 'vane', refresh: true, beats: [
    { type: 'goto', to: 'blocked', when: '!player.roofPass' },
    { type: 'narr', text: 'Флюгер-петух скрипит на ветру. В его хвосте застрял сияющий осколок Звезды.' },
    { type: 'narr', when: "has('Блёстки со Звезды')", text: 'Блёстки в шкатулке рвутся к флюгеру так, что крышка дрожит.' },
    { type: 'shard', why: 'флюгер' },
    { type: 'set', vars: { 'player.vaneDone': true } },
    { type: 'narr', text: 'Осколок тёплый. На нём след петушиного клюва и одна еловая иголка.' },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'think', text: 'Иголка. Еловая. На крыше. Ты думаешь то же, что и я? Нет, я ещё не готова это произнести.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'blocked', type: 'narr', text: 'К флюгеру не пройти: на дороге стоит снеговик-часовой и светит фонарём прямо тебе в лицо.' },
  ] },

  // Башенные часы: перевести стрелки ржавыми шестернями
  clock: { id: 'clock', refresh: true, beats: [
    { type: 'goto', to: 'done', when: 'player.clockDone' },
    { type: 'narr', text: 'Часы на башне стоят. Стрелки замёрзли на 9:35. За циферблатом скрипят перепутанные шестерни.' },
    { type: 'trial', game: 'clock', start: 575, target: 0, moves: 9, timer: 120000,
      hint: 'Поставь полночь. Гиря двигает на час вперёд, большая шестерня на 20 минут вперёд, малая на 5 минут назад. Не больше девяти ходов.',
      win: 'Полночь! Часы бьют.', ok: 'win', fail: 'lose' },
    { label: 'win', type: 'set', vars: { 'player.clockDone': true, 'player.clues.note': true } },
    { type: 'narr', text: 'Бом. Бом. Бом. Под циферблатом откидывается дверца. Внутри огарок свечи и сложенный листок.' },
    { type: 'give', item: 'Свеча' },
    { type: 'narr', text: 'На листке круглым почерком: «Ушла в 23:57. Вернусь к утру. Не ищите. Ё.»' },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'shock', text: 'Подпись «Ё». Кто подписывается одной буквой? Только тот, у кого остальные буквы… забрали?' },
    { type: 'line', who: 'afer', mood: 'calm', text: 'Свечу береги. Если в городе погаснет свет, она погаснет последней.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'lose', type: 'narr', text: 'Механизм замирает с недовольным лязгом. Можно попробовать ещё раз, если не жалко времени.' },
    { type: 'end' },
    { label: 'done', type: 'narr', text: 'Часы идут. Полночь давно прошла, но им, кажется, понравилось её показывать.' },
  ] },

  sweep: { id: 'sweep', refresh: true, beats: [
    { type: 'line', who: 'sweep', text: 'Добрый вечер! Пожать руку трубочисту к удаче. Это научный факт. Желаете?' },
    { type: 'choice', id: 'sweep', prompt: 'Чат, жмём руку?', timer: 25000, options: [
      { id: 'shake', glyph: 'hand', text: 'Пожать руку', set: { 'player.luck': true }, add: { 'player.light': 1 }, goto: 'shake' },
      { id: 'ask', glyph: 'eye', text: '«Что вы видели этой ночью?»', goto: 'ask' },
      { id: 'no', glyph: 'moon', text: '«Спасибо, у меня своя удача»', goto: 'no' },
    ] },
    { label: 'shake', type: 'line', who: 'sweep', text: 'Вот! Теперь на крышах не поскользнётесь. Ну, реже. Ладонь, кстати, можно не отряхивать, сажа к удаче.' },
    { type: 'goto', to: 'done' },
    { label: 'ask', type: 'line', who: 'sweep', text: 'По трубам карабкался кто-то колючий, зелёный, в шубе. Я подумал: ёлка. Потом подумал: да ну. Потом выпил чаю.' },
    { type: 'set', vars: { 'player.clues.sweep': true } },
    { type: 'goto', to: 'done' },
    { label: 'no', type: 'line', who: 'sweep', text: 'Как знаете. Удача, она как сажа: не возьмёшь сразу, потом не отмоешься.' },
    { label: 'done', type: 'set', vars: { 'player.sweepDone': true } },
  ] },

  // Ворона-клептоманка меняет блестящее на билет из своего гнезда
  crow: { id: 'crow', refresh: true, beats: [
    { type: 'goto', to: 'nothing', when: "!has('Блёстки со Звезды')" },
    { type: 'narr', text: 'Ворона на антенне лифта не сводит глаз с твоей шкатулки. Блёстки внутри звенят. В клюве у вороны какая-то бумажка.' },
    { type: 'choice', id: 'crow', prompt: 'Чат, что делаем с вороной?', timer: 25000, options: [
      { id: 'trade', glyph: 'star', text: 'Обменять блёстки на её бумажку', goto: 'trade' },
      { id: 'shoo', glyph: 'skull', text: 'Прогнать ворону', goto: 'shoo' },
    ] },
    { label: 'trade', type: 'take', item: 'Блёстки со Звезды' },
    { type: 'give', item: 'Билет на поезд' },
    { type: 'narr', text: 'Ворона хватает блёстки и роняет бумажку. Это билет. «Плацкарта до Депо. Отправление: когда скажет Дед».' },
    { type: 'goto', to: 'done' },
    { label: 'shoo', type: 'random', id: 'crow_shoo', options: [{ goto: 'flew', weight: 1 }, { goto: 'snatch', weight: 1 }] },
    { label: 'flew', type: 'narr', text: 'Ворона обиженно каркает и улетает. Бумажку уносит с собой.' },
    { type: 'goto', to: 'done' },
    { label: 'snatch', type: 'take', item: 'Блёстки со Звезды' },
    { type: 'narr', text: 'Ворона пикирует, выхватывает блёстки прямо из шкатулки и улетает. Бумажку роняет. Пустую. Это была обёртка от леденца.' },
    { type: 'add', vars: { 'player.dark': 1 } },
    { type: 'goto', to: 'done' },
    { label: 'nothing', type: 'narr', text: 'Ворона смотрит в твою шкатулку, не видит ничего блестящего и демонстративно отворачивается.' },
    { label: 'done', type: 'set', vars: { 'player.crowDone': true } },
  ] },

  cat_stash: { id: 'cat_stash', refresh: true, beats: [
    { type: 'narr', text: 'Из трубы торчит чёрный хвост. Рядом аккуратно сложено: «{player.catStash}».' },
    { type: 'call', fn: c => { const p = c.state.player; const it = p.catStash; p.catStash = null; if (it) return c.run({ type: 'give', item: it }); } },
    { type: 'narr', text: 'Кот смотрит на тебя без капли раскаяния. Ты смотришь на кота. Ничья.' },
  ] },
};
