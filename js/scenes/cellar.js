// Тайный акт. Подвал Ломбарда душ: только для того, у кого золотой ключ.
// Здесь лежит правда: Звезду никто не крал. Ёлка заложила свою букву «Ё», взяла шубу и ушла гулять.
const AFER_IN = [
  { type: 'sfx', name: 'halo' },
  { type: 'actor', id: 'afer', show: true, mood: 'fly', at: { x: 1540, y: 190 }, float: true, ms: 700 },
];
const AFER_OUT = [{ type: 'actor', id: 'afer', mood: 'fly', ms: 10 }, { type: 'actor', id: 'afer', show: false, ms: 600 }];

const LEDGER = `<h2>Гроссбухъ</h2><p class="sub">Ломбардъ душъ · ночь на 27 декабря</p>
  <div class="ledger">
    <p><b>23:41</b> Принято отъ портье: сто двѣнадцатый леденецъ. Выдано: ничего. Портье доволенъ.</p>
    <p><b>23:52</b> Принято отъ г-жи <u>Ё. Лкиной</u>: буква «Ё», въ залогъ. Выдано: шуба на рыбьемъ мѣху, 1 шт.; карта города, 1 шт.</p>
    <p class="note">Срокъ выкупа: до утра. Не выкупитъ, останется просто «ЛКА».</p>
    <p><b>00:20</b> Подобрано на улицѣ за г-жей Лкиной: осколокъ Звѣзды, 1 шт. Цѣна: дорого.</p>
    <p><b>00:31</b> Подобрано у флюгера: ничего. Снеговикъ не пустилъ. Хамъ.</p>
  </div>`;

export const cellarLocation = {
  cellar: {
    act: 'Тайный акт',
    title: 'Подвал Ломбарда душ',
    set: 'cellar',
    enter: 'cellar_enter',
    dark: true,
    secret: true, // такси и ордер сюда не возят: вход только с золотым ключом
    spots: [
      { x: 40, y: 300, w: 300, h: 580, label: 'Лестница наверх', go: 'street', kind: 'exit' },
      { x: 690, y: 580, w: 420, h: 300, label: 'Гроссбух крысы', scene: 'ledger' },
      { x: 1260, y: 480, w: 200, h: 400, label: 'Стеклянный колпак', scene: 'bell_jar' },
      { x: 1590, y: 380, w: 110, h: 100, label: 'Банка со светом', scene: 'jar_shard', when: '!player.cellarShard' },
      { x: 1560, y: 640, w: 220, h: 240, label: 'Сейф', scene: 'safe' },
      { x: 560, y: 200, w: 380, h: 300, label: 'Полки с заложенным', scene: 'shelves' },
    ],
  },
};

export const cellarScenes = {
  cellar_enter: { id: 'cellar_enter', beats: [
    { type: 'narr', text: 'Внизу темно и пахнет корицей. На полках банки с подписями: «сонъ», «голосъ», «тѣнь кота». Крыса закладывает здесь не вещи.' },
    { type: 'narr', when: "has('Свеча')", text: 'Ты зажигаешь свечу из башенных часов. Темнота нехотя отступает на шаг.' },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'shock', text: 'Ты в подвале крысы. С золотым ключом. Знаешь, как это называется? Взлом. А у ангелов это называется расследование.' },
    { type: 'line', who: 'afer', mood: 'think', text: 'Свети по углам. Ищи то, что крыса прячет лучше всего.' },
    ...AFER_OUT,
  ] },

  // Гроссбух: вся правда о ночи
  ledger: { id: 'ledger', beats: [
    { type: 'sfx', name: 'page' },
    { type: 'paper', html: LEDGER },
    { type: 'goto', to: 'again', when: 'player.knowsTruth' },
    { type: 'set', vars: { 'player.knowsTruth': 'ledger', 'player.clues.ledger': true } },
    { type: 'emit', event: 'truth', data: { how: 'ledger' } },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'shock', text: 'Ё. Лкина. Ё-Лкина. ЁЛКА! Ёлка сама заложила свою букву, взяла шубу и ушла гулять!' },
    { type: 'line', who: 'afer', mood: 'think', text: 'Звезду никто не крал. Она треснула о флюгер, когда Ёлка лезла по крышам. А крыса шла следом и собирала осколки.' },
    { type: 'line', who: 'afer', mood: 'smug', text: 'Лучшая сенсация года. И знаешь её только ты. Пока.' },
    { type: 'choice', id: 'truth', prompt: 'Чат, что делаем с правдой?', timer: 40000, options: [
      { id: 'keep', glyph: 'key', text: 'Молчать. Правда пригодится перед Дедом Морозом', set: { 'player.truthChoice': 'keep' } },
      { id: 'tell', glyph: 'star', text: 'Разослать правду всем по пневмопочте', set: { 'player.truthChoice': 'tell' }, add: { 'player.light': 1 } },
      { id: 'tree', glyph: 'eye', text: 'Сначала поговорить с самой Ёлкой', set: { 'player.truthChoice': 'tree' } },
    ] },
    { type: 'call', when: "player.truthChoice == 'tell'", fn: c => c.onTruth?.() },
    { type: 'line', who: 'afer', mood: 'soft', when: "player.truthChoice == 'tell'", text: 'Отправлено. Теперь весь город знает. Благородно. Глупо, но благородно.' },
    { type: 'line', who: 'afer', mood: 'smug', when: "player.truthChoice == 'keep'", text: 'Козырь в рукаве. Мне нравится, как ты думаешь. Немного пугает, но нравится.' },
    { type: 'line', who: 'afer', mood: 'calm', when: "player.truthChoice == 'tree'", text: 'Тогда найди её букву. Без «Ё» она не разговаривает, только шуршит.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'again', type: 'narr', text: 'Ты перечитываешь строчку про «г-жу Ё. Лкину». Каждый раз смешнее.' },
  ] },

  // Буква «Ё»: секрет мира, достаётся первому
  bell_jar: { id: 'bell_jar', refresh: true, beats: [
    { type: 'goto', to: 'mine', when: 'player.secrets.yo' },
    { type: 'goto', to: 'gone', when: 'world.takenBy.yo' },
    { type: 'narr', text: 'Под стеклянным колпаком светится буква «Ё». Две точки над ней мерцают, как глаза.' },
    { type: 'choice', id: 'yo', prompt: 'Поднять колпак?', options: [
      { id: 'take', glyph: 'hand', text: 'Забрать букву' },
      { id: 'leave', glyph: 'moon', text: 'Не трогать чужой залог', goto: 'leave' },
    ] },
    { type: 'claim', item: 'yo', ok: 'got', taken: 'late' },
    { label: 'got', type: 'give', item: 'Буква «Ё»' },
    { type: 'narr', text: 'Буква тёплая и тяжёлая. Кажется, она хочет домой.' },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'think', text: 'Домой… В лобби. Где стоит одна очень молчаливая ёлка без макушки. Повесь ей букву на ветку.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'late', type: 'sfx', name: 'pick' },
    { label: 'gone', type: 'narr', text: 'Колпак пуст. На бархате вмятина в форме буквы и записка: «Взял(а) {world.takenBy.yo}».' },
    { type: 'end' },
    { label: 'leave', type: 'narr', text: 'Ты опускаешь колпак. Буква «Ё» смотрит тебе вслед двумя точками.' },
    { type: 'end' },
    { label: 'mine', type: 'narr', text: 'Колпак пуст. Буква у тебя и тянет наверх, в отель.' },
  ] },

  jar_shard: { id: 'jar_shard', refresh: true, beats: [
    { type: 'narr', text: 'Банка с наклейкой: «Осколокъ. Подобранъ на улицѣ. Цѣна: дорого». Внутри светится Звезда.' },
    { type: 'choice', id: 'jar', prompt: 'Чат, как берём?', timer: 25000, options: [
      { id: 'take', glyph: 'hand', text: 'Просто забрать. Он и так не крысин', add: { 'player.dark': 1 } },
      { id: 'iou', glyph: 'key', text: 'Забрать и оставить расписку «Должен. {player.name}»', set: { 'player.iou': true }, add: { 'player.debt': 1 } },
    ] },
    { type: 'shard', why: 'подвал ломбарда' },
    { type: 'set', vars: { 'player.cellarShard': true } },
    { type: 'narr', when: 'player.iou', text: 'Расписка ложится на полку между «смѣхомъ» и «страхомъ». Крыса её найдёт. Крыса всегда находит.' },
  ] },

  safe: { id: 'safe', beats: [
    { type: 'narr', text: 'Сейф заперт на шифр из семи цифр. На дверце нацарапано: «не для ёлокъ». Похоже, крыса чего-то боится.' },
    { type: 'narr', when: "player.roleId == 'magician'", text: 'Пальцы сами тянутся к диску. Ты слышишь, как внутри шуршит колода. Твоя колода. Но не сейчас: тут слишком темно, чтобы ловить щелчки.' },
  ] },

  shelves: { id: 'shelves', beats: [
    { type: 'random', id: 'shelf', options: [{ goto: 'a' }, { goto: 'b' }, { goto: 'c' }] },
    { label: 'a', type: 'narr', text: 'Банка «смѣхъ» тихонько хихикает, когда к ней прикасаешься. Банка «страхъ» рядом с ней дрожит.' },
    { type: 'end' },
    { label: 'b', type: 'narr', text: 'Банка «первый снѣгъ» холодная на ощупь. На дне лежит одна снежинка и не тает уже сто лет.' },
    { type: 'end' },
    { label: 'c', type: 'narr', text: 'Банка «тѣнь кота» пуста. Видимо, тень ушла вслед за котом. Коты своё не оставляют.' },
  ] },
};

// Развязка в лобби: вернуть Ёлке её букву
export const treeYoScene = { id: 'tree_yo', refresh: true, beats: [
  { type: 'take', item: 'Буква «Ё»' },
  { type: 'narr', text: 'Ты вешаешь букву «Ё» на ветку. Ёлка вздрагивает всем телом, иголки встают дыбом, гирлянда мигает.' },
  { type: 'line', who: 'tree', text: 'Ох. Моя «Ё». Без неё я была просто «лка». Знаешь, как обидно быть «лкой»?' },
  { type: 'line', who: 'tree', text: 'Да, это я ушла. Сто лет стою в лобби, а города не видела. Заложила букву крысе, взяла шубу и пошла. По крышам. Там красиво.' },
  { type: 'line', who: 'tree', text: 'А Звезда зацепилась за флюгер и треснула. Я испугалась, вернулась и сделала вид, что так и было. Думала, никто не заметит.' },
  { type: 'choice', id: 'tree_yo', prompt: 'Чат, что скажем Ёлке?', timer: 40000, options: [
    { id: 'forgive', glyph: 'star', text: '«Это было смело. С Новым годом, Ёлка»', add: { 'player.light': 2 } },
    { id: 'scold', glyph: 'skull', text: '«Весь город на ушах из-за твоей прогулки!»', add: { 'player.dark': 1 } },
    { id: 'deal', glyph: 'key', text: '«Я никому не скажу. Замолви за меня словечко перед Дедом Морозом»', set: { 'player.treeDeal': true } },
  ] },
  { type: 'set', vars: { 'player.treeTold': true, 'player.knowsTruth': 'tree' } },
  { type: 'emit', event: 'truth', data: { how: 'tree' } },
  { type: 'line', who: 'tree', text: 'Звезду соберут из осколков, если люди их отдадут. Так всегда бывает под Новый год. Спасибо тебе, {player.name}.' },
] };
