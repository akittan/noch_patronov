// Глава 1. Гранд-отель «Полночь»: лобби, портье-скелет, ключница, ёлка без Звезды, лифт и выход.
import { treeYoScene } from './cellar.js';

const AFER_IN = [
  { type: 'sfx', name: 'halo' },
  { type: 'actor', id: 'afer', show: true, mood: 'fly', at: { x: 1540, y: 190 }, float: true, ms: 700 },
];
const AFER_OUT = [{ type: 'actor', id: 'afer', mood: 'fly', ms: 10 }, { type: 'actor', id: 'afer', show: false, ms: 600 }];

export const hotelLocation = {
  hotel: {
    title: 'Гранд-отель «Полночь»',
    set: 'hotelLobby',
    enter: 'hotel_enter',
    spots: [
      { x: 620, y: 372, w: 340, h: 270, label: 'Портье', scene: 'porter' },
      { x: 540, y: 118, w: 460, h: 244, label: 'Ключница', scene: 'keys' },
      { x: 1430, y: 280, w: 420, h: 580, label: 'Ёлка без Звезды', scene: 'tree', uses: { 'Буква «Ё»': 'tree_yo', 'Блёстки со Звезды': 'tree_glitter' } },
      { x: 110, y: 262, w: 300, h: 580, label: 'Лифт на крышу', go: 'roofs', locked: 'player.shards < 2', lockedScene: 'elevator', lockedLabel: 'Лифт на крышу: нужно 2 осколка' },
      { x: 1150, y: 372, w: 200, h: 478, label: 'Выход на улицу', go: 'street', kind: 'exit' },
    ],
  },
};

export const hotelScenes = {
  hotel_enter: { id: 'hotel_enter', beats: [
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'calm', text: 'Лобби «Полночи». Тут всё как всегда: люстра, ёлка и портье, который помнит ещё первую ёлку.' },
    { type: 'line', who: 'afer', mood: 'think', text: 'Осмотрись. Нажимай на всё, что блестит. Если застрянешь, зови меня, я вон там, наверху.' },
    ...AFER_OUT,
  ] },

  // Допрос портье: три вопроса, чат выбирает. Хватит двух удачных, чтобы он разговорился.
  porter: { id: 'porter', beats: [
    { type: 'goto', to: 'again', when: 'player.porterDone' },
    { type: 'line', who: 'porter', text: 'Добро пожаловать в «Полночь». Номеров нет, Звезды нет, совести у постояльцев тоже нет. Чем могу помочь?' },
    { type: 'set', vars: { 'player.porterScore': 0 } },
    { type: 'choice', id: 'porter_1', prompt: 'Чат, как начнём допрос?', timer: 30000, options: [
      { id: 'straight', text: '«Что вы видели ровно в полночь?»', add: { 'player.porterScore': 1 } },
      { id: 'rude', text: '«Давно у вас нет век?»', add: { 'player.porterScore': -1 }, goto: 'rude' },
      { id: 'role', when: "player.roleId == 'excop'", text: 'Молча показать старый полицейский значок', add: { 'player.porterScore': 2 } },
      { id: 'role', when: "player.roleId == 'magician'", text: 'Достать монету у него из глазницы', add: { 'player.porterScore': 2 } },
      { id: 'role', when: "player.roleId == 'reporter'", text: '«Хотите на первую полосу „Ночного вестника“?»', add: { 'player.porterScore': 2 } },
      { id: 'role', when: "player.roleId == 'taxi'", text: '«Подвезу вас домой бесплатно. Куда угодно.»', add: { 'player.porterScore': 2 } },
      { id: 'role', when: "player.roleId == 'courier'", text: '«У меня для вас посылка. Распишитесь… после ответа.»', add: { 'player.porterScore': 2 } },
    ] },
    { type: 'line', who: 'porter', text: 'Ну… В полночь мигнул свет. А когда включился, по лобби шла тень. Маленькая. В цилиндре.' },
    { type: 'goto', to: 'r2' },
    { label: 'rude', type: 'line', who: 'porter', text: 'Сто двенадцать лет. И знаете, за это время никто не задавал вопрос грубее. Даже налоговая.' },
    { label: 'r2', type: 'choice', id: 'porter_2', prompt: 'Что спросим дальше?', timer: 30000, options: [
      { id: 'hat', text: '«Тень в цилиндре? Это кто, крыса?»', add: { 'player.porterScore': 1 } },
      { id: 'guests', text: '«Кто ещё был в лобби?»', add: { 'player.porterScore': 1 }, set: { 'player.knowsGuests': true } },
      { id: 'candy', text: 'Подкупить леденцом', add: { 'player.porterScore': 0 }, goto: 'candy' },
    ] },
    { type: 'line', who: 'porter', text: 'Кто же ещё. Крыса в цилиндре. Местная знаменитость, держит ломбард на Улице Вывесок. Но знаете, что странно…' },
    { type: 'goto', to: 'r3' },
    { label: 'candy', type: 'line', who: 'porter', text: 'Мне нечем жевать, гость. Но спасибо, положу к остальным. У меня их сто двенадцать.' },
    { label: 'r3', type: 'line', who: 'porter', text: 'Она что-то сказала, проходя мимо. Нет-нет. Мне показалось. Ничего она не сказала.' },
    { type: 'choice', id: 'porter_3', prompt: 'Дожимаем?', timer: 30000, options: [
      { id: 'she', text: '«Она? Кто — „она“?»', add: { 'player.porterScore': 1 }, set: { 'player.heardTree': true } },
      { id: 'wait', text: 'Промолчать и смотреть ему в глазницы', add: { 'player.porterScore': 1 } },
      { id: 'threat', text: '«Скажешь сейчас, или я расскажу управляющему про леденцы»', add: { 'player.porterScore': -1 } },
    ] },
    { type: 'goto', to: 'fail', when: 'player.porterScore < 2' },
    { type: 'line', who: 'porter', text: 'Ладно. Ёлка. Мне показалось, что ёлка вздохнула и сказала: «Наконец-то». А потом свет мигнул снова.', when: 'player.heardTree' },
    { type: 'line', who: 'porter', text: 'Ладно, скажу. Перед тем как погас свет, ёлка… вздохнула. Я слышал. Сто двенадцать лет тут, и ни разу ёлки не вздыхали.', when: '!player.heardTree' },
    { type: 'line', who: 'porter', text: 'А вот это крыса уронила. Держите, мне чужого не надо, у меня и своих костей хватает.' },
    { type: 'shard', why: 'допрос портье' },
    { type: 'give', item: 'Визитка ломбарда' },
    { type: 'set', vars: { 'player.porterDone': 'talked' } },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'smug', text: 'Первый осколок! Видишь, ты не безнадёжен. Визитка ломбарда — это Улица Вывесок, за дверью.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'fail', type: 'line', who: 'porter', text: 'Знаете что? Приходите после Рождества. Или после следующего. Я никуда не тороплюсь.' },
    { type: 'set', vars: { 'player.porterDone': 'closed' } },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'think', text: 'Мда. Портье закрылся. Ладно, кое-что я и сама слышала: крыса в цилиндре, ломбард на Улице Вывесок. Иди туда.' },
    { type: 'give', item: 'Визитка ломбарда' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'again', type: 'line', who: 'porter', when: "player.porterDone == 'talked'", text: 'Я всё сказал, гость. Ёлка, крыса, ломбард. Идите уже, у меня смена до весны.' },
    { type: 'line', who: 'porter', when: "player.porterDone == 'closed'", text: 'Мы закрыты. Для вас — особенно.' },
  ] },

  // Золотой ключ: секрет мира, достаётся тому, кто первым снимет его с крючка
  keys: { id: 'keys', beats: [
    { type: 'goto', to: 'mine', when: 'player.secrets.goldkey' },
    { type: 'goto', to: 'gone', when: 'world.takenBy.goldkey' },
    { type: 'narr', text: 'На ключнице сорок ключей. Один из них золотой и подписан: «Подвал ломбарда. Не давать никому».' },
    { type: 'choice', id: 'goldkey', prompt: 'Снять золотой ключ?', options: [
      { id: 'take', text: 'Снять, пока портье отвернулся' },
      { id: 'leave', text: 'Не трогать, это же «никому»', goto: 'leave' },
    ] },
    { type: 'claim', item: 'goldkey', ok: 'got', taken: 'late' },
    { label: 'got', type: 'give', item: 'Золотой ключ' },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'smug', text: 'Ты первый! Ключ твой, остальные увидят пустой крючок. Ангел-хранитель ничего не видел.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'late', type: 'sfx', name: 'pick' },
    { label: 'gone', type: 'narr', text: 'Крючок пуст. На нём висит записка: «Ключ взял {world.takenBy.goldkey}. Не ищите».' },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'angry', text: 'Опоздал! Кто-то из твоих соперников оказался быстрее. Запомни это имя.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'leave', type: 'narr', text: 'Ты не трогаешь ключ. Совесть чиста. Ключ всё ещё висит. Пока.' },
    { type: 'end' },
    { label: 'mine', type: 'narr', text: 'Пустой крючок. Ключ у тебя в кармане, он тёплый, как будто живой.' },
  ] },

  tree: { id: 'tree', beats: [
    { type: 'goto', to: 'told', when: 'player.treeTold' },
    { type: 'goto', to: 'seen', when: 'player.treeSeen' },
    { type: 'narr', text: 'Ёлка стоит как ни в чём не бывало. Только на макушке пусто, а по веткам вниз тянется дорожка золотых блёсток.' },
    { type: 'give', item: 'Блёстки со Звезды' },
    { type: 'set', vars: { 'player.treeSeen': true } },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'think', text: 'Странно. Если бы Звезду сорвали, блёстки бы рассыпались. А они идут ровной дорожкой. Как будто она… шла сама.' },
    { type: 'line', who: 'afer', mood: 'calm', text: 'Ладно, это я так. Ангельская паранойя.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'seen', type: 'narr', when: '!player.knowsTruth', text: 'Ёлка молчит. Но кажется, одна ветка чуть-чуть дрогнула, когда ты отвернулся. И на нижней лапе висит клочок рыбьего меха.' },
    { type: 'narr', when: 'player.knowsTruth', text: 'Ты смотришь на Ёлку. Ёлка очень старательно делает вид, что она просто ёлка. Без буквы она не разговаривает, только шуршит.' },
    { type: 'end' },
    { label: 'told', type: 'narr', text: 'Ёлка подмигивает тебе гирляндой. Буква «Ё» на ветке блестит, как новенькая.' },
  ] },

  tree_glitter: { id: 'tree_glitter', beats: [
    { type: 'narr', text: 'Ты подносишь блёстки к ветке. Они не липнут к Ёлке, а тянутся мимо неё, к выходу. Звезда ушла отсюда, а не упала здесь.' },
  ] },

  tree_yo: treeYoScene,

  elevator: { id: 'elevator', beats: [
    { type: 'narr', text: 'Табличка на лифте: «На крышу пускаем только с двумя осколками Звезды. Администрация».' },
    { type: 'narr', text: 'У тебя осколков: {player.shards}. Лифт презрительно молчит. Стрелка на циферблате даже не дёргается.' },
  ] },

  // Разговор с Афер по кнопке. Первый раз — сделка с благословением (Диалог 2), потом подсказки.
  afer_hub: { id: 'afer_hub', beats: [
    ...AFER_IN,
    { type: 'add', vars: { 'player.aferTalks': 1 } },
    // шёпот ведущей: Афер говорит его вслух на стриме игрока
    { type: 'goto', to: 'whisper', when: 'player.whisper' },
    { type: 'goto', to: 'hints', when: 'player.blessing' },
    { type: 'line', who: 'afer', mood: 'smug', text: 'Звал? Отлично. У меня к тебе деловое предложение.' },
    { type: 'line', who: 'afer', mood: 'calm', text: 'Я могу тебя благословить. Одна подсказка в самый трудный момент. Но бесплатно ангелы не работают.' },
    { type: 'choice', id: 'blessing', prompt: 'Чат, берём благословение?', timer: 40000, options: [
      { id: 'deal', text: '«Согласен на что угодно!»', set: { 'player.blessing': 'deal' }, add: { 'player.aferTrust': 1 } },
      { id: 'price', text: '«Сначала назови цену»', set: { 'player.blessing': 'price' }, add: { 'player.aferTrust': 2 } },
      { id: 'none', text: '«Обойдусь без ангелов»', set: { 'player.blessing': 'none' }, add: { 'player.aferTrust': -1 }, goto: 'refuse' },
    ] },
    { type: 'line', who: 'afer', mood: 'smug', when: "player.blessing == 'deal'", text: 'На что угодно? Опасные слова. Цена такая: прямо сейчас скажи своему чату, что Афер Гопо самый красивый ангел этого города. Вслух. Я подожду.' },
    { type: 'line', who: 'afer', mood: 'soft', when: "player.blessing == 'price'", text: 'Осторожный. Мне нравится. Цена простая: когда найдёшь Звезду, первой её увижу я. Договорились.' },
    { type: 'give', item: 'Благословение Афер' },
    { type: 'line', who: 'afer', mood: 'soft', text: 'Всё, ты благословлён. Чувствуешь лёгкость? Это не благословение, это ты ещё не нашёл ни одного осколка.' },
    { type: 'goto', to: 'bye' },
    { label: 'refuse', type: 'line', who: 'afer', mood: 'angry', text: 'Ну-ну. Прицел у меня, кстати, настоящий. Я запомнила.' },
    { type: 'goto', to: 'bye' },
    { label: 'hints', type: 'call', fn: c => { c.state.player.hint = aferHint(c.state); } },
    { type: 'line', who: 'afer', mood: 'think', text: '{player.hint}' },
    { type: 'line', who: 'afer', mood: 'angry', when: "player.blessing == 'none'", text: 'И нет, благословения ты не получишь. Сам отказался.' },
    { type: 'goto', to: 'bye' },
    { label: 'whisper', type: 'line', who: 'afer', mood: 'think', remark: 'шёпотом', text: 'Тс-с. Слушай внимательно, повторять не буду.' },
    { type: 'line', who: 'afer', mood: 'smug', remark: 'шёпотом', text: '{player.whisper}' },
    { type: 'set', vars: { 'player.whisper': null } },
    { type: 'add', vars: { 'player.aferTrust': 1 } },
    { label: 'bye', type: 'line', who: 'afer', mood: 'wave', text: 'Всё, лечу. Если что, кнопка с моим лицом наверху.' },
    ...AFER_OUT,
  ] },
};

// Подсказка Афер: первое, что игрок ещё не сделал, по порядку сюжета
function aferHint({ player: p }) {
  const has = it => (p.items || []).includes(it);
  if (!p.porterDone) return 'Начни с портье. Он видел больше, чем рассказывает. У него просто нет век, чтобы моргнуть.';
  if (has('Буква «Ё»') && !p.treeTold) return 'Буква «Ё» хочет домой. В лобби. Повесь её Ёлке на ветку и послушай, что будет.';
  if (has('Золотой ключ') && !p.cellarOpen) return 'Золотой ключ с нулём. На Улице Вывесок у ломбарда в мостовой есть люк. С таким же нулём.';
  if (!p.signSolved) return 'На Улице Вывесок перегорела большая вывеска. Собери слово. Подсказка внизу: «вернусь к утру».';
  if (!p.pawnDone) return 'Крыса в ломбарде прячет осколок под колпаком. Торгуйся. Весы не врут, крыса врёт.';
  if ((p.shards || 0) >= 2 && !p.roofPass) return 'Лифт тебя уже пустит. На крыше снеговик-часовой. Он любит морковку. Очень.';
  if (p.roofPass && !p.vaneDone) return 'Флюгер на соседней крыше. Ты уже прошёл часового, осталось забрать осколок.';
  if (!p.clockDone) return 'Башенные часы на крыше стоят. Почини их, за циферблатом что-то лежит.';
  if (p.knowsTruth) return 'Ты знаешь правду. Теперь главное, что ты скажешь Деду Морозу. И сколько осколков ему отдашь.';
  return 'Город почти обыскан. Проверь пневмопочту: может, соперники пишут. А может, угрожают.';
}
