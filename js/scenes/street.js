// Действие второе. Улица Вывесок: кондитерская, перегоревшая вывеска, ломбард душ, голубь-информатор,
// тележка с единственной морковкой. Случайные гости у каждого свои: шарманщик-скелет или чёрный кот.
const AFER_IN = [
  { type: 'sfx', name: 'halo' },
  { type: 'actor', id: 'afer', show: true, mood: 'fly', at: { x: 1540, y: 190 }, float: true, ms: 700 },
];
const AFER_OUT = [{ type: 'actor', id: 'afer', mood: 'fly', ms: 10 }, { type: 'actor', id: 'afer', show: false, ms: 600 }];
const RAT_IN = [{ type: 'actor', id: 'rat', show: true, at: { x: 1250, y: 60 }, ms: 700 }];
const RAT_OUT = [{ type: 'actor', id: 'rat', show: false, ms: 500 }];

// где кто: для слухов голубя
export const WHERE = { hotel: 'в отеле', street: 'на Улице Вывесок', roofs: 'на крышах', cellar: 'в подвале ломбарда', depot: 'в Депо' };
// что нельзя утащить случайно: без этого ломается чужой сюжет
const PRECIOUS = ['Золотой ключ', 'Буква «Ё»', 'Ключи от такси', 'Счастливая монета', 'Посылка для Ёлки', 'Блокнот репортёра', 'Полицейский значок',
  'Квитанция счётчика', 'Чаевые от Ёлки', 'Колода без масти', 'Расписка Ёлки', 'Первая полоса', 'Протокол'];

export const streetLocation = {
  street: {
    act: 'Действие второе',
    title: 'Улица Вывесок',
    set: 'signStreet',
    enter: 'street_enter',
    snow: true,
    random: { key: 'street', options: [['organ', 4], ['cat', 3], ['none', 3]] },
    spots: [
      { x: 50, y: 550, w: 210, h: 330, label: 'Обратно в отель', go: 'hotel', kind: 'exit' },
      { x: 250, y: 400, w: 370, h: 470, label: 'Кондитерская «Сахарный череп»', scene: 'candy' },
      { x: 650, y: 150, w: 420, h: 200, label: 'Перегоревшая вывеска', scene: 'sign', when: '!player.signSolved' },
      { x: 650, y: 150, w: 420, h: 200, label: 'Вывеска «ГУЛЯЮ»', scene: 'sign_done', when: 'player.signSolved' },
      { x: 690, y: 650, w: 270, h: 240, label: 'Тележка зеленщика', scene: 'cart' },
      { x: 1100, y: 440, w: 450, h: 440, label: 'Ломбард душ', scene: 'pawn', uses: { 'Полицейский значок': 'pawn_badge', 'Буква «Ё»': 'pawn_yo' } },
      { x: 1170, y: 890, w: 290, h: 90, label: 'Люк в подвал', scene: 'hatch', when: '!player.cellarOpen', uses: { 'Золотой ключ': 'hatch_open' } },
      { x: 1170, y: 890, w: 290, h: 90, label: 'Спуститься в подвал', go: 'cellar', kind: 'exit', when: 'player.cellarOpen' },
      { x: 1620, y: 290, w: 240, h: 470, label: 'Голубь-информатор', scene: 'pigeon', uses: { 'Леденец': 'pigeon_pay', 'Блёстки со Звезды': 'pigeon_glitter' } },
      { x: 960, y: 600, w: 170, h: 280, label: 'Шарманщик', scene: 'organ', when: "player.rnd.street == 'organ' && !player.organDone" },
      { x: 1030, y: 110, w: 110, h: 100, label: 'Чёрный кот', scene: 'cat', when: "player.rnd.street == 'cat' && !player.catGone" },
    ],
  },
};

export const streetScenes = {
  street_enter: { id: 'street_enter', beats: [
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'calm', text: 'Улица Вывесок. Тут каждая вывеска что-то знает, но говорит только неоном.' },
    { type: 'line', who: 'afer', mood: 'smug', when: "player.rnd.street == 'organ'", text: 'О, шарманщик. Он поёт только то, что видел. А видел он, поверь, многое.' },
    { type: 'line', who: 'afer', mood: 'angry', when: "player.rnd.street == 'cat'", text: 'Кот на вывеске. Не гладь. Этот кот ворует всё, что плохо лежит, а у тебя всё лежит плохо.' },
    { type: 'line', who: 'afer', mood: 'think', text: 'Ломбард с тремя шарами. Голубь на киоске торгует слухами. А большая вывеска перегорела: почини её, и она скажет, что видела.' },
    ...AFER_OUT,
  ] },

  // Кондитерская: единственный честный (или не очень) способ добыть леденец
  candy: { id: 'candy', beats: [
    { type: 'goto', to: 'again', when: "player.candyDone == 'took'" },
    { type: 'narr', text: 'Кондитерская «Сахарный череп» закрыта. Но форточка в витрине приоткрыта, и оттуда тянет жжёным сахаром.' },
    { type: 'choice', id: 'candy', prompt: 'Чат, как добудем леденец?', timer: 25000, options: [
      { id: 'steal', glyph: 'hand', text: 'Просунуть руку в форточку и взять', add: { 'player.dark': 1 } },
      { id: 'note', glyph: 'key', text: 'Взять и оставить записку «Должен леденец. {player.name}»', add: { 'player.light': 1 } },
      { id: 'leave', glyph: 'moon', text: 'Не брать чужое', goto: 'leave' },
    ] },
    { type: 'give', item: 'Леденец' },
    { type: 'set', vars: { 'player.candyDone': 'took' } },
    { type: 'narr', text: 'Полосатая трость в кармане. Где-то внутри кондитерской сахарный череп недовольно щёлкает челюстью.' },
    { type: 'end' },
    { label: 'leave', type: 'narr', text: 'Ты закрываешь форточку. Совесть чиста, карманы пусты. Голубь на киоске разочарованно курлычет.' },
    { type: 'set', vars: { 'player.candyDone': 'left' } },
    { type: 'end' },
    { label: 'again', type: 'narr', text: 'Форточка закрыта. Сахарный череп за стеклом смотрит на тебя с укором.' },
  ] },

  // Перегоревшая вывеска: собрать слово из осыпавшихся букв
  sign: { id: 'sign', refresh: true, beats: [
    { type: 'narr', text: 'Огромная вывеска на кронштейнах. Трубки побиты, буквы осыпались и висят на проводах. Уцелела только нижняя строчка: «…вернусь къ утру».' },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'think', text: 'Говорят, её каждую ночь зажигала сама Звезда. Новое слово для города. Сегодня она не успела дописать. Или успела?' },
    ...AFER_OUT,
    { type: 'trial', game: 'sign', word: 'ГУЛЯЮ', decoys: 'ЗАКОЕ', tries: 3, timer: 80000,
      hint: 'Пять букв. Так пишут в записке, когда ушли без спроса и скоро вернутся.', under: '…вернусь къ утру', win: 'Вывеска вспыхнула!', ok: 'win', fail: 'lose' },
    { label: 'win', type: 'set', vars: { 'player.signSolved': true, 'player.clues.walk': true } },
    { type: 'shard', why: 'вывеска' },
    { type: 'narr', text: 'Трубки вздрагивают, и над улицей загорается: «ГУЛЯЮ». Под ним мелко: «вернусь къ утру». Из трубки выкатывается тёплый осколок Звезды.' },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'shock', text: 'Гуляю?! Кто гуляет? Звёзды не гуляют. Звёзды висят. На ёлках.' },
    { type: 'line', who: 'afer', mood: 'think', text: 'Запомни это слово. Мне оно не нравится. То есть нравится, но подозрительно.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'lose', type: 'narr', text: 'Вывеска плюётся искрами и гаснет. Ничего, трубки остывают быстро: можно попробовать ещё раз.' },
  ] },

  sign_done: { id: 'sign_done', beats: [
    { type: 'narr', text: 'Вывеска горит ровно: «ГУЛЯЮ». Прохожие-призраки останавливаются, читают и понимающе кивают.' },
  ] },

  // Тележка зеленщика: единственная морковка в городе, достаётся первому
  cart: { id: 'cart', refresh: true, beats: [
    { type: 'goto', to: 'mine', when: 'player.secrets.carrot' },
    { type: 'goto', to: 'gone', when: 'world.takenBy.carrot' },
    { type: 'narr', text: 'Тележка зеленщика под брезентом. В ящике одна-единственная морковка. Ровная, гордая, как нос.' },
    { type: 'choice', id: 'carrot', prompt: 'Забираем морковку?', options: [
      { id: 'take', glyph: 'hand', text: 'Забрать, пока никто не видит' },
      { id: 'leave', glyph: 'moon', text: 'Оставить. Это просто морковка', goto: 'leave' },
    ] },
    { type: 'claim', item: 'carrot', ok: 'got', taken: 'late' },
    { label: 'got', type: 'give', item: 'Морковка' },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'smug', text: 'Единственная морковка на весь город. Кое-кто наверху за неё пропустит тебя куда угодно. Снеговики, они такие.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'late', type: 'sfx', name: 'pick' },
    { label: 'gone', type: 'narr', text: 'В ящике пусто. На дне записка: «Морковку забрал(а) {world.takenBy.carrot}. Не плачьте».' },
    { type: 'end' },
    { label: 'leave', type: 'narr', text: 'Ты накрываешь ящик брезентом. Морковка провожает тебя взглядом. У морковок нет глаз, но ты это чувствуешь.' },
    { type: 'end' },
    { label: 'mine', type: 'narr', text: 'Пустой ящик. Морковка у тебя в шкатулке и, кажется, гордится этим.' },
  ] },

  // Ломбард душ: крыса в цилиндре, весы, осколок за вещи или кусочек души
  pawn: { id: 'pawn', beats: [
    ...RAT_IN,
    { type: 'goto', to: 'again', when: 'player.pawnDone' },
    { type: 'line', who: 'rat', text: 'Ломбард душ. Покупаем всё, что блестит. Продаём всё, что болит. Вы по какому вопросу?', when: '!player.ratMet' },
    { type: 'line', who: 'rat', text: 'Снова вы. Надумали?', when: 'player.ratMet' },
    { type: 'line', who: 'rat', when: "has('Визитка ломбарда') && !player.ratMet", text: 'О, моя визитка. Постоянный клиент! Постоянным скидка. Небольшая. Как я.' },
    { type: 'set', vars: { 'player.ratMet': true } },
    { type: 'narr', text: 'На прилавке под стеклянным колпаком светится осколок Звезды.' },
    { type: 'choice', id: 'pawn', prompt: 'Чат, что скажем крысе?', timer: 30000, options: [
      { id: 'deal', glyph: 'star', text: '«Сколько за осколок?»', goto: 'deal' },
      { id: 'accuse', glyph: 'eye', when: 'player.porterDone && !player.clues.rat', text: '«Портье видел тень в цилиндре. Это были вы»', goto: 'accuse' },
      { id: 'leave', glyph: 'moon', text: 'Уйти', goto: 'bye' },
    ] },
    { label: 'accuse', type: 'line', who: 'rat', text: 'Я? В отеле? В полночь? …Ну, был. Но я ничего не крал! Я подбираю. Это разные профессии.' },
    { type: 'line', who: 'rat', text: 'Она шла по лобби, а за ней сыпались блёстки. Я просто шёл следом с совочком. Кто «она», не скажу. Профессиональная тайна.' },
    { type: 'set', vars: { 'player.clues.rat': true } },
    { label: 'deal', type: 'line', who: 'rat', text: 'Осколок вещь тяжёлая. Клади на весы, что не жалко. Перевесишь, и он твой.' },
    { type: 'trial', game: 'scale', price: s => (s.player.pawnBadge ? 1 : (s.player.items || []).includes('Визитка ломбарда') ? 2 : 3),
      hint: 'Чаша с осколком должна подняться. Крыса не говорит, сколько что весит, но комментирует.',
      onResult: (c, r) => {
        if (!r.ok) return;
        const p = c.state.player;
        for (const it of r.data.items) c.run({ type: 'take', item: it });
        if (r.data.soul) { p.debt = (p.debt || 0) + 1; p.dark = (p.dark || 0) + 1; }
        if (r.data.items.includes('Благословение Афер')) { p.blessing = 'sold'; p.aferTrust = (p.aferTrust || 0) - 2; }
        if (r.data.items.includes('Золотой ключ')) p.soldKey = true;
        p.pawned = r.data.items;
        c.emit('set', { 'player.debt': p.debt || 0, 'player.pawned': r.data.items });
      },
      ok: 'paid', fail: 'nodeal' },
    { label: 'paid', type: 'shard', why: 'сделка в ломбарде' },
    { type: 'set', vars: { 'player.pawnDone': 'deal' } },
    { type: 'line', who: 'rat', when: 'player.debt', text: 'Кусочек души записан в книгу. Срок выкупа до утра. Потом он мой. Шучу. Наверное.' },
    { type: 'line', who: 'rat', when: 'player.soldKey', text: 'И ключик золотой… мой. То есть ваш был. То есть теперь мой. Не важно.' },
    { type: 'line', who: 'rat', text: 'Приятно иметь дело. Заходите ещё. С пустыми руками не заходите.' },
    ...RAT_OUT,
    ...AFER_IN.map(b => ({ ...b, when: "player.blessing == 'sold'" })),
    { type: 'line', who: 'afer', mood: 'angry', when: "player.blessing == 'sold'", text: 'Ты. Продал. Моё. Благословение. Крысе.' },
    { type: 'line', who: 'afer', mood: 'angry', when: "player.blessing == 'sold'", text: 'Я запомнила. Прицел у меня, напоминаю, настоящий.' },
    ...AFER_OUT.map(b => ({ ...b, when: "player.blessing == 'sold'" })),
    { type: 'end' },
    { label: 'nodeal', type: 'line', who: 'rat', text: 'Нет так нет. Осколок подождёт. Он никуда не денется. В отличие от вас.' },
    { type: 'end' },
    { label: 'bye', type: 'line', who: 'rat', text: 'Заходите, когда будет что заложить. У всех что-то есть. Хотя бы душа.' },
    { type: 'end' },
    { label: 'again', type: 'line', who: 'rat', when: 'player.debt', text: 'Ваша душа у меня в книге, на странице двенадцать. Хорошая душа, кстати. Немного помятая.' },
    { type: 'line', who: 'rat', when: '!player.debt', text: 'Осколков больше нет. Есть чужие сны, но они вам не по карману.' },
  ] },

  // бывший полицейский пугает крысу значком: цена падает до одной вещи
  pawn_badge: { id: 'pawn_badge', beats: [
    ...RAT_IN,
    { type: 'goto', to: 'done', when: 'player.pawnDone || player.pawnBadge' },
    { type: 'line', who: 'rat', text: 'Полиция?! Я законопослушная крыса! У меня лицензия! Где-то была!' },
    { type: 'line', who: 'rat', text: 'Ладно-ладно. Для органов особая цена. Любая одна вещь, и осколок ваш. Только уберите эту штуку.' },
    { type: 'set', vars: { 'player.pawnBadge': true, 'player.ratMet': true } },
    { type: 'add', vars: { 'player.dark': 1 } },
    { type: 'end' },
    { label: 'done', type: 'line', who: 'rat', text: 'Да видел я ваш значок. Бывший, кстати. Бывшим скидка уже была.' },
  ] },

  pawn_yo: { id: 'pawn_yo', beats: [
    ...RAT_IN,
    { type: 'line', who: 'rat', text: 'Это… это моя «Ё»! То есть залог! Откуда?! Положите, где взяли. Нет, не кладите. Уходите. Я вас не видел.' },
  ] },

  hatch: { id: 'hatch', beats: [
    { type: 'narr', text: 'Двойные дверцы в мостовой, на них латунный замок с цифрой «0».' },
    { type: 'narr', when: "has('Золотой ключ')", text: 'Золотой ключ в шкатулке тихонько звякает. Возьми его в руку и приложи к замку.' },
    { type: 'narr', when: "!has('Золотой ключ')", text: 'Без ключа не открыть. Где-то в городе есть ключ с нулём на бородке.' },
  ] },

  hatch_open: { id: 'hatch_open', beats: [
    { type: 'sfx', name: 'pick' },
    { type: 'narr', text: 'Ключ входит в замок как родной. Щелчок. Дверцы расходятся, снизу тянет холодом и корицей.' },
    { type: 'set', vars: { 'player.cellarOpen': true } },
    { type: 'emit', event: 'secret_door', data: { door: 'cellar' } },
    { type: 'location', to: 'cellar' },
  ] },

  // Голубь-информатор: слухи о соперниках за леденец
  pigeon: { id: 'pigeon', beats: [
    { type: 'goto', to: 'paid', when: 'player.pigeonPaid' },
    { type: 'line', who: 'pigeon', text: 'Курлык. Голубь-информатор к вашим услугам. Кто где, кто с кем, у кого сколько осколков. Прайс: один леденец.' },
    { type: 'line', who: 'pigeon', when: "!has('Леденец')", text: 'Леденца нет? Кондитерская через дорогу. Форточка открыта. Я ничего не говорил.' },
    { type: 'line', who: 'pigeon', when: "has('Леденец')", text: 'Вижу полосатое у тебя в шкатулке. Возьми в руку и дай. С пола не ем, у меня репутация.' },
    { type: 'end' },
    { label: 'paid', type: 'line', who: 'pigeon', text: 'Всё, что знал, сказал. Новые слухи будут к утру. Или за второй леденец.' },
  ] },

  pigeon_pay: { id: 'pigeon_pay', beats: [
    { type: 'take', item: 'Леденец' },
    { type: 'set', vars: { 'player.pigeonPaid': true } },
    { type: 'line', who: 'pigeon', text: 'О-о-о. Мятный. Ладно, слушай и не перебивай.' },
    { type: 'call', fn: c => {
      const p = c.state.player, w = c.state.world;
      const rivals = Object.values(w.rivals || {}).filter(r => r?.name);
      if (!rivals.length) p.rumor1 = 'Пока по городу никто, кроме тебя, не бегает. Подозрительно, правда?';
      else {
        const top = [...rivals].sort((a, b) => (b.shards || 0) - (a.shards || 0))[0];
        p.rumor1 = `${top.name} уже набрал(а) осколков: ${top.shards || 0}. Сейчас ${WHERE[top.location] || 'где-то в городе'}. Шустрый(ая).`;
      }
      if (p.secrets?.goldkey) p.rumor2 = 'Про золотой ключ я знаю. Он у тебя. Я никому не скажу. Кроме тех, кто даст леденец.';
      else if (w.takenBy?.goldkey) p.rumor2 = `Золотой ключ с ключницы утащил(а) ${w.takenBy.goldkey}. Ключ от подвала ломбарда, между прочим.`;
      else p.rumor2 = 'На ключнице в отеле висит золотой ключ. От подвала ломбарда. Беги, пока не сняли.';
      // улика про крота: кто чаще всех «шепчется» с ангелом (у крота след от конверта)
      const talker = [...rivals].sort((a, b) => (b.aferTalks || 0) - (a.aferTalks || 0))[0];
      p.rumor3 = w.moleOpen && talker && (talker.aferTalks || 0) > 0
        ? `И про конверты Афер. Чаще всех с ангелом шепчется ${talker.name}. Подозрительно часто, курлык.`
        : 'И бесплатно, по дружбе: в полночь над крышами шла ёлка. Пешком. В шубе. Я в ту ночь много клевал, но такое не забудешь.';
    } },
    { type: 'line', who: 'pigeon', text: '{player.rumor1}' },
    { type: 'line', who: 'pigeon', text: '{player.rumor2}' },
    { type: 'line', who: 'pigeon', text: '{player.rumor3}' },
    { type: 'set', vars: { 'player.clues.pigeon': true } },
  ] },

  pigeon_glitter: { id: 'pigeon_glitter', beats: [
    { type: 'line', who: 'pigeon', text: 'Звёздные блёстки? Убери. Голуби падки на блестящее, это наследственное. Я за себя не ручаюсь.' },
  ] },

  // Шарманщик-скелет поёт балладу о том, что видел
  organ: { id: 'organ', refresh: true, beats: [
    { type: 'narr', text: 'Скелет-шарманщик крутит ручку. Шарманка тоненько выводит:' },
    { type: 'narr', text: '«Ёлка в лобби заскучала, шубку старую достала. Звёздочку на лоб, и в путь. Утром некому вернуть…»' },
    { type: 'choice', id: 'organ', prompt: 'Чат, что делаем?', timer: 25000, options: [
      { id: 'clap', glyph: 'hand', text: 'Похлопать', add: { 'player.light': 1 }, goto: 'clap' },
      { id: 'ask', glyph: 'eye', text: '«Какая ещё ёлка в лобби?»', goto: 'ask' },
      { id: 'pass', glyph: 'moon', text: 'Пройти мимо', goto: 'pass' },
    ] },
    { label: 'clap', type: 'narr', text: 'Скелет кланяется так низко, что у него отваливается челюсть. Он ставит её на место и достаёт из шарманки леденец.' },
    { type: 'give', item: 'Леденец', when: "!has('Леденец')" },
    { type: 'goto', to: 'done' },
    { label: 'ask', type: 'narr', text: 'Скелет пожимает плечами, и они стучат, как кастаньеты. «Песня народная. Народ видел, народ поёт».' },
    { type: 'set', vars: { 'player.clues.song': true } },
    { type: 'goto', to: 'done' },
    { label: 'pass', type: 'narr', text: 'Шарманка обиженно фальшивит тебе вслед.' },
    { label: 'done', type: 'set', vars: { 'player.organDone': true } },
  ] },

  // Чёрный кот: погладишь, и он утащит вещь к себе на крышу
  cat: { id: 'cat', refresh: true, beats: [
    { type: 'narr', text: 'Чёрный кот сидит на вывеске и смотрит прямо в твою шкатулку. Очень внимательно.' },
    { type: 'choice', id: 'cat', prompt: 'Чат, что с котом?', timer: 25000, options: [
      { id: 'pet', glyph: 'hand', text: 'Погладить котика', goto: 'steal' },
      { id: 'candy', glyph: 'star', when: "has('Леденец')", text: 'Угостить леденцом', goto: 'candy' },
      { id: 'shoo', glyph: 'skull', text: 'Шикнуть на него', goto: 'shoo' },
    ] },
    { label: 'shoo', type: 'random', id: 'cat_shoo', options: [{ goto: 'ran', weight: 1 }, { goto: 'steal', weight: 1 }] },
    { label: 'ran', type: 'narr', text: 'Кот смотрит на тебя с презрением и уходит по проводам. Медленно. Чтобы ты понял, что это его решение.' },
    { type: 'set', vars: { 'player.catGone': true } },
    { type: 'end' },
    { label: 'candy', type: 'take', item: 'Леденец' },
    { type: 'narr', text: 'Кот берёт леденец зубами и уходит. Уважительно. Кажется, вы теперь друзья.' },
    { type: 'set', vars: { 'player.catGone': true, 'player.catFriend': true } },
    { type: 'add', vars: { 'player.light': 1 } },
    { type: 'end' },
    { label: 'steal', type: 'call', fn: c => {
      const p = c.state.player;
      const loot = (p.items || []).filter(it => !PRECIOUS.includes(it));
      p.catGone = true;
      if (!loot.length) { p.catStash = null; c.emit('set', { 'player.catGone': true }); return 'empty'; }
      const it = loot[Math.floor(Math.random() * loot.length)];
      p.catStash = it;
      c.run({ type: 'take', item: it });
      c.emit('set', { 'player.catGone': true, 'player.catStash': it });
    } },
    { type: 'narr', text: 'Кот мурлычет, трётся о руку… и исчезает вместе с «{player.catStash}». По пожарной лестнице. На крыши.' },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'angry', text: 'Я же говорила! Ну ничего, коты далеко не носят. Ищи на крышах, в трубе.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'empty', type: 'narr', text: 'Кот обнюхивает шкатулку, находит в ней только то, что ему неинтересно, и уходит разочарованный.' },
  ] },
};
