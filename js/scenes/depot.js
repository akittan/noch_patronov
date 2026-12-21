// Финал вечера: поезд Деда Мороза, депо «Северъ», печати и концовки.
// Дед Мороз стоит на перроне прямо в декорации, поэтому отдельный спрайт-актёр не нужен
import { QUESTS } from '../quests.js';
const SANTA_IN = [];
const SANTA_OUT = [];
const AFER_IN = [{ type: 'sfx', name: 'halo' }, { type: 'actor', id: 'afer', show: true, mood: 'fly', at: { x: 1540, y: 190 }, float: true, ms: 700 }];
const AFER_OUT = [{ type: 'actor', id: 'afer', mood: 'fly', ms: 10 }, { type: 'actor', id: 'afer', show: false, ms: 600 }];

export const depotLocation = {
  depot: {
    act: 'Действие последнее',
    title: 'Депо «Северъ»',
    set: 'depot',
    vipOnly: true,
    enter: 'depot_enter',
    spots: [
      { x: 930, y: 380, w: 360, h: 400, label: 'Дед Мороз', scene: 'santa_talk', when: 'player.trainShown' },
      { x: 1374, y: 160, w: 472, h: 550, label: 'Стена улик', scene: 'wall' },
      { x: 60, y: 380, w: 820, h: 480, label: 'Паровоз в инее', scene: 'loco' },
    ],
  },
};

export const depotScenes = {
  // поезд прибывает: играет у всех гостей, когда ведущая дёргает рычаг
  train_arrival: { id: 'train_arrival', beats: [
    { type: 'set', vars: { 'player.trainShown': true } },
    { type: 'curtain', to: 'close', ms: 1000 },
    { type: 'music', name: 'off' },
    { type: 'set_scene', name: 'depot', cam: { x: -160, y: 30, zoom: 1.18 } },
    { type: 'sfx', name: 'train' },
    { type: 'curtain', to: 'open', ms: 1800 },
    { type: 'cam', to: { x: 0, y: 0, zoom: 1 }, ms: 3200, async: true },
    { type: 'narr', text: 'Где-то под городом загудело. В депо «Северъ», которого нет ни на одной карте, вкатился поезд, покрытый инеем.' },
    { type: 'narr', text: 'Из вагона вышел тот, кого в этом городе боятся больше полиции и уважают больше портье.' },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'shock', text: 'Это он. Дед Мороз. Он приезжает, только когда в городе пропадает что-то очень важное.' },
    { type: 'line', who: 'afer', mood: 'think', text: 'Он решит, кто этой ночью получит подарок, а кто мешок угля. И что будет со Звездой.' },
    { type: 'line', who: 'afer', mood: 'smug', text: 'Совет: не ври ему. Он знает, сколько у тебя осколков. Это его единственная суперспособность, и он ею злоупотребляет.' },
    ...AFER_OUT,
    { type: 'location', to: 'depot' },
  ] },

  depot_enter: { id: 'depot_enter', beats: [
    { type: 'narr', text: 'Пар оседает инеем на перроне. Дед Мороз ждёт. На стене за ним кто-то развесил имена всех, кто искал Звезду этой ночью.' },
  ] },

  // Разговор с Дедом Морозом: отдать осколки, оставить или соврать
  santa_talk: { id: 'santa_talk', beats: [
    ...SANTA_IN,
    { type: 'goto', to: 'again', when: 'player.gaveDone' },
    { type: 'line', who: 'santa', text: 'Хо. Хо. Хм. {player.name}, {player.roleTitle}. Наслышан, наслышан.' },
    { type: 'line', who: 'santa', when: 'player.shards > 0', text: 'Осколки Звезды при тебе. Я их слышу: они звенят, как бубенцы. Сколько их?' },
    { type: 'line', who: 'santa', when: 'player.shards == 0', text: 'Осколков при тебе не слышу. Ни одного. Ну, рассказывай, как провёл ночь.' },
    { type: 'choice', id: 'santa_shards', prompt: 'Чат, что ответим Деду Морозу?', timer: 40000, options: [
      { id: 'give', glyph: 'star', text: 'Отдать всё, что нашёл ({player.shards})', set: { 'player.gaveChoice': 'give' } },
      { id: 'keep', glyph: 'hand', text: '«Сам нашёл, сам и верну на ёлку»', set: { 'player.gaveChoice': 'keep' } },
      { id: 'lie', glyph: 'eye', text: '«Какие осколки? Нет у меня ничего»', set: { 'player.gaveChoice': 'lie' } },
    ] },
    { type: 'call', fn: c => {
      const p = c.state.player;
      const n = p.shards || 0;
      p.gaveDone = true;
      if (p.gaveChoice === 'give') { p.gave = n; p.light = (p.light || 0) + Math.max(1, n); }
      if (p.gaveChoice === 'keep') { p.gave = 0; p.dark = (p.dark || 0) + 1; }
      if (p.gaveChoice === 'lie') { p.gave = 0; if (n > 0) p.dark = (p.dark || 0) + 2; else p.light = (p.light || 0) + 1; }
      c.emit('set', { 'player.gave': p.gave, 'player.light': p.light || 0, 'player.dark': p.dark || 0 });
    } },
    { type: 'line', who: 'santa', when: "player.gaveChoice == 'give'", text: 'Вот это по-нашему. Звезда соберётся из того, что люди отдают, а не из того, что прячут.' },
    { type: 'line', who: 'santa', when: "player.gaveChoice == 'keep'", text: 'Сам, значит. Гордый. Посмотрим, донесёшь ли ты их до утра.' },
    { type: 'line', who: 'santa', when: "player.gaveChoice == 'lie' && player.shards > 0", text: 'Ничего, говоришь? А звенит у тебя в кармане что? Бубенцы? Запишем.' },
    { type: 'line', who: 'santa', when: "player.gaveChoice == 'lie' && player.shards == 0", text: 'Пусто. И правда пусто. Честность я тоже записываю, она редкая.' },
    { type: 'line', who: 'santa', text: 'Печать поставлю, когда выслушаю всех. Жди.' },
    ...SANTA_OUT,
    { type: 'end' },
    { label: 'again', type: 'line', who: 'santa', when: '!player.verdict', text: 'Я всё помню. Жди печати, {player.name}.' },
    { type: 'line', who: 'santa', when: 'player.verdict', text: 'Печать стоит. Дед Мороз слов назад не берёт. Даже очень вежливых.' },
    ...SANTA_OUT,
  ] },

  wall: { id: 'wall', beats: [
    { type: 'call', fn: c => {
      const w = c.state.world, rivals = Object.values(w.rivals || {});
      const lines = rivals.map(r => `${r.name}: осколков ${r.shards || 0}${r.exposed ? `. «Вестник»: ${r.exposed}` : ''}`);
      c.state.player.wallText = lines.length ? lines.join(' · ') : 'На стене пока только твоё имя. Подозрительно.';
    } },
    { type: 'narr', text: 'Красные нити тянутся от имён к пустому листу с вопросом «где Звезда?».' },
    { type: 'narr', text: '{player.wallText}' },
  ] },

  loco: { id: 'loco', beats: [
    { type: 'goto', to: 'seen', when: 'player.locoSeen' },
    { type: 'set', vars: { 'player.locoSeen': true } },
    { type: 'narr', text: 'В тендере вместо угля письма. Тысячи детских писем, перевязанных бечёвкой. Одно выпало на перрон.' },
    { type: 'choice', id: 'loco_letter', prompt: 'Чат, что делаем с письмом?', timer: 30000, options: [
      { id: 'back', glyph: 'feather', text: 'Положить обратно, не читая', add: { 'player.light': 1 } },
      { id: 'read', glyph: 'eye', text: 'Прочитать вслух чату', add: { 'player.dark': 1 } },
    ] },
    { type: 'narr', when: "player.locoSeen && player.light > 0", text: 'Письмо легло на место. Паровоз тихо пыхнул паром, как будто кивнул.' },
    { type: 'narr', text: '«Дорогой Дед Мороз, я хочу, чтобы Звезда на ёлке в „Полночи“ больше никогда не грустила». Подпись неразборчива. Похоже на иголки.' },
    { type: 'end' },
    { label: 'seen', type: 'narr', text: 'Паровоз отдыхает. Иней на колёсах складывается в узор, похожий на звёзды.' },
  ] },
};

// ── печать Деда Мороза: собирается из того, что он поставил в своём пульте ──
export const STAMPS = {
  gift: { title: 'ПОДАРОК', line: 'Заслужил. Держи и не урони.' },
  coal: { title: 'УГОЛЬ', line: 'Мешок угля. Тёплого, отборного. Будет чем топить совесть.' },
  keeper: { title: 'ХРАНИТЕЛЬ ЗВЕЗДЫ', line: 'Звезда выбрала тебя. Я только подтвердил. Береги её до следующего года.' },
};

export function verdictScene(v) {
  const s = STAMPS[v.stamp] || STAMPS.gift;
  return { id: 'verdict', beats: [
    ...SANTA_IN,
    { type: 'line', who: 'santa', text: 'Я выслушал всех. Теперь моё слово.' },
    { type: 'line', who: 'santa', text: v.note || s.line },
    { type: 'sfx', name: 'stamp' },
    { type: 'flash', ms: 400 },
    { type: 'call', fn: c => {
      const p = c.state.player;
      p.verdict = v.stamp;
      if (v.stamp === 'gift') p.light = (p.light || 0) + 1;
      if (v.stamp === 'coal') p.dark = (p.dark || 0) + 1;
      if (v.stamp === 'keeper') p.light = (p.light || 0) + 2;
      c.emit('verdict', { stamp: v.stamp, note: v.note || null });
    } },
    { type: 'title', over: 'Печать Деда Мороза', text: s.title, under: v.note ? '' : '', hold: 3200, sfx: 'bell' },
    ...(v.gift ? [{ type: 'give', item: v.gift }, { type: 'line', who: 'santa', text: `И вот, из мешка: ${v.gift}.` }] : []),
    ...SANTA_OUT,
  ] };
}

// ── концовки ──
const GLOBAL = {
  return: 'Звезду собрали из осколков и вернули на ёлку «Полночи». В городе снова сбываются желания. Даже глупые.',
  north: 'Дед Мороз увёз Звезду на Северный полюс «на реставрацию». Этот Новый год городу придётся делать самому.',
  keeper: 'Звезда осталась у Хранителя. Город будет загадывать желания ему лично. Удачи, {world.keeperName}.',
};

export function endingScene(state, finale) {
  const p = state.player;
  const light = p.light || 0, dark = p.dark || 0;
  const id = p.verdict === 'keeper' ? 'keeper' : p.verdict === 'gift' ? 'gift' : p.verdict === 'coal' ? 'coal'
    : p.knowsTruth ? 'truth' : p.debt ? 'debtor' : (p.aferTrust || 0) >= 3 ? 'favorite' : light >= dark ? 'quiet' : 'shadow';
  const T = {
    keeper: ['Хранитель Звезды', 'Звезда светит у тебя в ладонях. Тёплая, как чай, и тяжёлая, как обещание.'],
    gift: ['Подарок под ёлкой', 'Под ёлкой «Полночи» лежит коробка с твоим именем. Внутри то, что ты загадал. Почти.'],
    coal: ['Мешок угля', 'Уголь отборный, тёплый и, кажется, немного обиженный. Зато этой зимой ты не замёрзнешь.'],
    quiet: ['Тихий герой', 'Никто не заметил, как много ты сделал этой ночью. Кроме Афер. Она заметила.'],
    shadow: ['Тёмная лошадка', 'Ты прошёл эту ночь по краю. Город запомнит тебя. Не уверен, что с хорошей стороны.'],
    truth: ['Тот, кто всё понял', 'Ты узнал(а) правду раньше Деда Мороза. Теперь Ёлка подмигивает тебе каждый раз, когда ты проходишь мимо «Полночи».'],
    debtor: ['Должник ломбарда', 'Утром в дверь постучат. Три раза. Это крыса в цилиндре, и у неё с собой гроссбух.'],
    favorite: ['Любимчик Афер', 'Ангел-хранитель всю ночь висела над тобой на ниточках. Говорят, она даже немного гордится.'],
  }[id];
  const fin = finale?.choice;
  return { id: 'ending', beats: [
    { type: 'curtain', to: 'close', ms: 1200 },
    { type: 'set_scene', name: 'nightCity', cam: { x: 1350, y: 110, zoom: 1.12 } },
    { type: 'snow', on: true },
    { type: 'music', name: 'tale' },
    { type: 'call', fn: c => { c.state.world.keeperName = finale?.keeperName || 'Хранитель'; if (fin === 'north') c.root.querySelector('#the-star')?.classList.add('gone'); } },
    { type: 'curtain', to: 'open', ms: 2000 },
    ...(fin ? [{ type: 'narr', text: GLOBAL[fin] }] : [{ type: 'narr', text: 'Утро наступило. Чем закончилась эта ночь для города, решит Дед Мороз на шоу.' }]),
    { type: 'narr', text: 'А Звезду, кстати, никто не крал. Ёлке надоело стоять в лобби, и в полночь она сходила посмотреть город. Звезда треснула о флюгер, а Ёлка вернулась и сделала вид, что так и было.' },
    { type: 'narr', when: 'player.knowsTruth', text: 'Ты это знал(а). Остальные узнают только сейчас.' },
    { type: 'emit', event: 'ending', data: { id, title: T[0] } },
    { type: 'set', vars: { 'player.ending': id } },
    { type: 'title', over: 'Твоя концовка', text: T[0], under: '', hold: 4200 },
    { type: 'narr', text: T[1] },
    { type: 'call', fn: c => { const q = QUESTS[c.state.player.roleId]; c.state.player.questTitle = q?.title || ''; } },
    { type: 'narr', when: 'player.questDone', text: 'Личное дело «{player.questTitle}» закрыто: {player.questResult}.' },
    { type: 'narr', when: 'player.questStarted && !player.questDone', text: 'А личное дело «{player.questTitle}» так и осталось открытым. Город умеет ждать до следующего Нового года.' },
    { type: 'narr', when: "player.debt && player.verdict", text: 'И ещё. Утром в дверь постучат три раза. Крыса пришла за долгом.' },
    { type: 'actor', id: 'afer', show: true, mood: 'soft', at: { x: 1500, y: 190 }, float: true },
    { type: 'line', who: 'afer', when: "player.blessing == 'deal'", mood: 'smug', text: 'А теперь цена. Помнишь, ты согласился на что угодно? Скажи своему чату, что Афер Гопо самый красивый ангел этого города. Громко. Я жду.' },
    { type: 'line', who: 'afer', when: "player.blessing == 'price'", mood: 'soft', text: 'Ты обещал, что первой Звезду увижу я. Я видела. Спасибо. Это было красиво.' },
    { type: 'line', who: 'afer', when: "player.blessing == 'none'", mood: 'think', text: 'Ты отказался от моего благословения. А я всё равно приглядывала. Не благодари.' },
    { type: 'line', who: 'afer', when: '!player.blessing', mood: 'wave', text: 'Ты так ни разу меня и не позвал. Ладно. В следующем году позовёшь.' },
    { type: 'line', who: 'afer', mood: 'wave', text: 'С Новым годом, {player.name}. Увидимся на шоу.' },
    { type: 'curtain', to: 'close', ms: 1600 },
    { type: 'set', vars: { 'player.ended': true } },
    { type: 'title', over: 'Занавес', text: 'Украденная Звезда', under: 'спасибо, что играли', hold: 600000 },
  ] };
}
