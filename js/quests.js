// Личные дела ролей. У каждого гостя своя линия через тот же город: свой пролог-воспоминание,
// три шага, своя развязка и своя награда (осколок, реквизит и особая коробка на матч 2).
// Все пять линий ведут к одной правде с разных сторон: Звезду никто не крал, Ёлка ушла гулять.
import { esc } from './cinema.js';

const AFER_IN = [
  { type: 'sfx', name: 'halo' },
  { type: 'actor', id: 'afer', show: true, mood: 'fly', at: { x: 1540, y: 190 }, float: true, ms: 700 },
];
const AFER_OUT = [{ type: 'actor', id: 'afer', mood: 'fly', ms: 10 }, { type: 'actor', id: 'afer', show: false, ms: 600 }];
const RAT_IN = [{ type: 'actor', id: 'rat', show: true, at: { x: 1250, y: 60 }, ms: 700 }];
const RAT_OUT = [{ type: 'actor', id: 'rat', show: false, ms: 500 }];

const has = (p, it) => (p.items || []).includes(it);

// ── улики журналиста и свидетели полицейского: считаются по тому, что игрок уже узнал в городе ──
export const CLUES = {
  sigh: { name: 'Портье слышал, как Ёлка вздохнула перед полуночью', got: p => p.porterDone === 'talked' },
  trail: { name: 'Блёстки идут от Ёлки ровной дорожкой, как следы', got: p => p.treeSeen },
  walk: { name: 'Перегоревшая вывеска горит словом «ГУЛЯЮ»', got: p => p.clues?.walk },
  rat: { name: 'Крыса шла за «ней» по лобби с совочком', got: p => p.clues?.rat },
  pigeon: { name: 'Голубь видел ёлку в шубе над крышами', got: p => p.clues?.pigeon },
  song: { name: 'Шарманщик поёт народную песню про ёлку в шубе', got: p => p.clues?.song },
  snowman: { name: 'Снеговик-часовой: Звезда треснула о флюгер', got: p => p.clues?.snowman },
  sweep: { name: 'Трубочист: по трубам лез кто-то колючий в шубе', got: p => p.clues?.sweep },
  note: { name: 'Записка за циферблатом: «Ушла в 23:57… Ё.»', got: p => p.clues?.note },
  ledger: { name: 'Гроссбух: букву заложила «г-жа Ё. Лкина»', got: p => p.clues?.ledger },
};
export const clueList = p => Object.entries(CLUES).filter(([, c]) => c.got(p)).map(([id, c]) => ({ id, name: c.name }));

export const WITNESSES = {
  porter: { name: 'Портье: ёлка вздохнула, свет мигнул', got: p => p.porterDone === 'talked' },
  rat: { name: 'Крыса из ломбарда: шла за «ней» с совочком', got: p => p.pawnBadge || p.clues?.rat },
  pigeon: { name: 'Голубь: шуба, колючая, шла на крыши', got: p => p.q?.pigeon || p.clues?.pigeon },
  snowman: { name: 'Снеговик-часовой: Звезда треснула у флюгера', got: p => p.clues?.snowman || p.roofPass === 'badge' },
  sweep: { name: 'Трубочист: зелёное в шубе на трубах', got: p => p.clues?.sweep },
  organ: { name: 'Шарманщик: «народ видел, народ поёт»', got: p => p.clues?.song },
};
export const witnessList = p => Object.entries(WITNESSES).filter(([, w]) => w.got(p)).map(([id, w]) => ({ id, name: w.name }));

// ── пять личных дел ──
export const QUESTS = {
  taxi: {
    needs: 'Квитанция счётчика',
    title: 'Неоплаченный счётчик',
    about: 'В 23:50 дама в шубе доехала до Ломбарда душ и исчезла, не заплатив. 3 рубля 20 копеек. Таксисты такое не прощают.',
    steps: [
      { text: 'Покажи квитанцию портье: кто выходил из отеля перед полуночью?', done: p => p.q?.porter },
      { text: 'Покажи квитанцию крысе в ломбарде: чем расплатилась пассажирка?', done: p => p.q?.rat },
      { text: 'Предъяви счёт пассажирке. Она ближе, чем кажется', done: p => p.questDone },
    ],
  },
  magician: {
    needs: 'Счастливая монета',
    title: 'Колода без масти',
    about: 'Три года назад ты заложил крысе свою колоду и поклялся завязать. Сегодня колода зовёт тебя из ломбарда.',
    steps: [
      { text: 'Найди колоду. Счастливая монета подскажет, у кого она', done: p => p.q?.rat },
      { text: 'Отвлеки крысу фокусом, чтобы она ушла от прилавка', done: p => p.q?.trick },
      { text: 'Вскрой шкатулку за прилавком, пока крыса не вернулась', done: p => p.questDone },
    ],
  },
  courier: {
    needs: 'Посылка для Ёлки',
    title: 'Посылка для Ёлки',
    about: 'Посылка тикает. Адрес: «Ёлке, лично в иголки, отель „Полночь“». Доставка строго под роспись.',
    steps: [
      { text: 'Вручи посылку Ёлке в лобби (возьми её из шкатулки и нажми на Ёлку)', done: p => p.q?.tried },
      { text: 'Ёлка не может расписаться. Найди свидетеля подписи', done: p => p.q?.witness || p.treeTold },
      { text: 'Вручи посылку под роспись', done: p => p.questDone },
    ],
  },
  reporter: {
    needs: 'Блокнот репортёра',
    title: 'Сенсация к утру',
    about: 'Редактор «Ночного вестника» звонил в 00:01: «Сенсация к утру, или ты уволен». Нужны три улики. Блокнот в шкатулке.',
    steps: [
      { text: 'Найди первую улику', done: p => clueList(p).length >= 1 },
      { text: 'Найди вторую улику', done: p => clueList(p).length >= 2 },
      { text: 'Найди третью улику', done: p => clueList(p).length >= 3 },
      { text: 'Сдай материал в газетный киоск на Улице Вывесок (блокнот на голубя)', done: p => p.questDone },
    ],
  },
  excop: {
    needs: 'Полицейский значок',
    title: 'Три свидетеля',
    about: 'Капитан сказал: «Принесёшь протокол с тремя свидетелями, верну тебе значок по-настоящему». Свидетелей ищи по всему городу. Значок развязывает языки.',
    finale: 'q_cop_case',
    steps: [
      { text: 'Найди первого свидетеля', done: p => witnessList(p).length >= 1 },
      { text: 'Найди второго свидетеля', done: p => witnessList(p).length >= 2 },
      { text: 'Найди третьего свидетеля', done: p => witnessList(p).length >= 3 },
      { text: 'Закрой дело: открой личное дело и назови виновного', done: p => p.questDone },
    ],
  },
};

// текущий шаг для таблички в углу и для пульта ведущей
export function questStatus(p) {
  const q = QUESTS[p.roleId];
  if (!q) return null;
  const i = q.steps.findIndex(s => !s.done(p));
  const done = !!p.questDone;
  // ключевой реквизит продан крысе или потерян: дело не закрыть (в сцене фокуса монета в воздухе, это не считается)
  const lost = !done && q.needs && !has(p, q.needs) && !p.q?.trick;
  const ready = !done && !lost && q.finale && i === q.steps.length - 1;
  const text = done ? `Дело закрыто: ${p.questResult || ''}` : lost ? `Без предмета «${q.needs}» это дело не закрыть. Он остался у крысы.` : q.steps[i]?.text;
  return { q, i: done ? q.steps.length : i, total: q.steps.length, done, lost, ready, text };
}

// лист «Личное дело» по клику на табличку
export function questPaper(p) {
  const s = questStatus(p);
  if (!s) return '';
  const extra = p.roleId === 'reporter' ? listHtml('Улики в блокноте', clueList(p))
    : p.roleId === 'excop' ? listHtml('Показания', witnessList(p)) : '';
  return `<h2>Личное дело</h2><p class="sub">${esc(s.q.title)}</p>
    <p>${esc(s.q.about)}</p>
    <ol class="qs-steps">${s.q.steps.map((st, k) => `<li class="${st.done(p) ? 'ok' : k === s.i ? 'now' : ''}">${esc(st.text)}</li>`).join('')}</ol>
    ${extra}
    ${s.ready ? '<button class="stamp-btn qs-finale">Закрыть дело</button>' : ''}
    ${s.done ? `<p class="qs-done">Дело закрыто${p.questResult ? `: ${esc(p.questResult)}` : ''}.</p>` : ''}`;
}
const listHtml = (h, list) => `<h3>${h}: ${list.length}</h3>${list.length ? `<ul class="qs-list">${list.map(c => `<li>${esc(c.name)}</li>`).join('')}</ul>` : '<p class="sub">пока ничего</p>'}`;

const closeQuest = (result) => [
  { type: 'set', vars: { 'player.questDone': true, 'player.questResult': result } },
  { type: 'call', fn: c => { c.state.player.questTitle = QUESTS[c.state.player.roleId]?.title || null; } },
  { type: 'emit', event: 'quest', data: { done: true, result } },
  { type: 'add', vars: { 'player.aferTrust': 1 } },
];

// ── прологи-воспоминания: вставляются во вступление после того, как Афер называет роль ──
const FLASH_IN = (set, cam) => [
  { type: 'actor', id: 'afer', show: false, ms: 400, async: true },
  { type: 'curtain', to: 'close', ms: 900 },
  { type: 'snow', on: false },
  { type: 'set_scene', name: set, cam },
  { type: 'curtain', to: 'open', ms: 1100 },
];
const FLASH_OUT = [
  { type: 'curtain', to: 'close', ms: 900 },
  { type: 'set_scene', name: 'nightCity', cam: { x: 1150, y: 110, zoom: 1.1 } },
  // декорация собрана заново: вернуть полночь на часах и пустую макушку
  { type: 'call', fn: c => { c.root.querySelector('#clock-hands')?.classList.add('midnight'); c.root.querySelector('#the-star')?.classList.add('gone'); } },
  { type: 'snow', on: true },
  { type: 'actor', id: 'afer', show: true, mood: 'smug', at: { x: 1480, y: 190 }, float: true, ms: 10 },
  { type: 'curtain', to: 'open', ms: 1000 },
];

const PROLOGUES = {
  taxi: [
    ...FLASH_IN('nightCity', { x: 300, y: 60, zoom: 1.15 }),
    { type: 'title', over: 'Воспоминание', text: '23:50', under: 'у дверей «Полночи»', hold: 2600 },
    { type: 'cam', to: { x: 520, y: 80, zoom: 1.2 }, ms: 6000, async: true },
    { type: 'narr', text: 'Пассажирка садится на заднее сиденье и шуршит. Очень шуршит. Лица не видно, только меховой воротник и что-то зелёное над ним.' },
    { type: 'narr', text: '«До Ломбарда душ. И побыстрее». Голос колючий. У ломбарда она выходит и растворяется в переулке.' },
    { type: 'sfx', name: 'tick' },
    { type: 'narr', text: 'Счётчик показывает 3 рубля 20 копеек. На сиденье остаётся длинная зелёная иголка. Денег не остаётся.' },
    { type: 'give', item: 'Квитанция счётчика' },
    { type: 'choice', id: 'q_meter', prompt: 'Чат, что делаем со счётчиком?', timer: 30000, defaultIndex: 1, options: [
      { id: 'off', glyph: 'star', text: 'Выключить. Новогодняя ночь, пусть едет даром', set: { 'player.q.meter': false }, add: { 'player.light': 1, 'player.aferTrust': 1 } },
      { id: 'on', glyph: 'key', text: 'Оставить тикать. Долг есть долг', set: { 'player.q.meter': true } },
    ] },
    ...FLASH_OUT,
    { type: 'line', who: 'afer', mood: 'think', when: 'player.q.meter', text: 'Счётчик тикает? Тогда найди её до утра. Иначе она тебе всю ночь будет должна. А это много.' },
    { type: 'line', who: 'afer', mood: 'soft', when: '!player.q.meter', text: 'Выключил счётчик? Добрый таксист. Редкий вид. Но квитанцию сохрани: такие пассажирки просто так не исчезают.' },
  ],
  magician: [
    ...FLASH_IN('signStreet', { x: 250, y: 40, zoom: 1.2 }),
    { type: 'title', over: 'Воспоминание', text: 'Три года назад', under: 'Ломбардъ душъ', hold: 2600 },
    { type: 'narr', text: 'Ты стоишь у витрины с тремя золотыми шарами и держишь в руках колоду. Колоду без масти: она сама выбирает карту, и всегда правильную.' },
    ...RAT_IN,
    { type: 'line', who: 'rat', text: 'Последний фокус, говоришь? Тогда колода остаётся у меня. Навсегда. А честность у тебя. Сделка века.' },
    ...RAT_OUT,
    { type: 'narr', text: 'Сегодня ровно в полночь колода позвала тебя. Ты слышишь её шорох через полгорода, как будто кто-то тасует прямо у тебя в ухе.' },
    { type: 'choice', id: 'q_oath', prompt: 'Чат, какую клятву даём Афер?', timer: 30000, defaultIndex: 0, options: [
      { id: 'honest', glyph: 'star', text: '«Колода нужна, чтобы найти Звезду. Честно»', add: { 'player.light': 1, 'player.aferTrust': 1 } },
      { id: 'fingers', glyph: 'hand', text: 'Скрестить пальцы за спиной', set: { 'player.q.crossed': true }, add: { 'player.dark': 1 } },
    ] },
    ...FLASH_OUT,
    { type: 'line', who: 'afer', mood: 'angry', when: 'player.q.crossed', text: 'Я видела пальцы. Я всё вижу, у меня прицел в глазу. Ладно, иди за своей колодой, фокусник в «завязке».' },
    { type: 'line', who: 'afer', mood: 'soft', when: '!player.q.crossed', text: 'Колода, которая выбирает правильную карту? В эту ночь такая очень пригодится. Только не показывай крысе, что она тебе нужна.' },
  ],
  courier: [
    ...FLASH_IN('nightCity', { x: 2300, y: 40, zoom: 1.15 }),
    { type: 'title', over: 'Воспоминание', text: '23:30', under: 'диспетчерская Патрона', hold: 2600 },
    { type: 'narr', text: 'Тебе вручают коробку, перевязанную бечёвкой. «Ёлке, лично в иголки. Отель „Полночь“. Строго под роспись. Не вскрывать».' },
    { type: 'sfx', name: 'tick' },
    { type: 'narr', text: 'Посылка тикает. Ты доставил тысячу посылок, но тикающую впервые. Отправитель не указан. Только печать со снежинкой.' },
    { type: 'choice', id: 'q_shake', prompt: 'Чат, что делаем с посылкой?', timer: 30000, defaultIndex: 1, options: [
      { id: 'shake', glyph: 'hand', text: 'Потрясти и послушать', set: { 'player.q.shook': true } },
      { id: 'carry', glyph: 'star', text: 'Курьеры не трясут посылки', add: { 'player.light': 1, 'player.aferTrust': 1 } },
    ] },
    { type: 'narr', when: 'player.q.shook', text: 'Внутри шуршит бумага, звякает что-то стеклянное и пахнет мандаринами. И тикает, тикает.' },
    ...FLASH_OUT,
    { type: 'line', who: 'afer', mood: 'think', text: 'Печать со снежинкой? Я такую где-то видела. Очень высоко. Очень по-дедморозовски. Доставь её, курьер, и посмотрим, что внутри.' },
  ],
  reporter: [
    ...FLASH_IN('nightCity', { x: 1700, y: 60, zoom: 1.15 }),
    { type: 'title', over: 'Воспоминание', text: '00:01', under: 'телефонная будка', hold: 2600 },
    { type: 'sfx', name: 'bell' },
    { type: 'narr', text: 'Звонит редактор «Ночного вестника». Он привидение, поэтому звонит всегда из прошлого века и всегда некстати.' },
    { type: 'narr', text: '«Звезда пропала? Отлично! Сенсация к утру, или ты уволен. Три улики, не меньше. Сплетни я печатаю бесплатно, а улики за гонорар»' },
    { type: 'choice', id: 'q_promise', prompt: 'Чат, что обещаем редактору?', timer: 30000, defaultIndex: 0, options: [
      { id: 'truth', glyph: 'eye', text: '«Будет правда, даже если она скучная»', add: { 'player.light': 1, 'player.aferTrust': 1 } },
      { id: 'hype', glyph: 'skull', text: '«Будет сенсация. Любой ценой»', set: { 'player.q.hype': true }, add: { 'player.dark': 1 } },
    ] },
    ...FLASH_OUT,
    { type: 'line', who: 'afer', mood: 'smug', text: 'Журналист. Только не пиши про меня. А если напишешь, то с хорошей фотографией. Улики собирай по всему городу, блокнот у тебя в шкатулке.' },
  ],
  excop: [
    ...FLASH_IN('hotelLobby', { x: 0, y: 0, zoom: 1.12 }),
    { type: 'title', over: 'Воспоминание', text: '23:58', under: 'звонок из участка', hold: 2600 },
    { type: 'narr', text: 'Тебе звонит капитан. Тот самый, что выгнал тебя за два ареста Санты. «Звезду украли. Весь участок спит. Ты не спишь?»' },
    { type: 'narr', text: '«Принеси протокол с тремя свидетелями. Закроешь дело, верну тебе значок. Настоящий, а не этот, который ты не сдал»' },
    { type: 'line', who: 'porter', text: 'Опять вы. Ложки я уже спрятал. Вилки тоже.' },
    { type: 'choice', id: 'q_case', prompt: 'Чат, зачем берём дело?', timer: 30000, defaultIndex: 0, options: [
      { id: 'duty', glyph: 'star', text: '«Ради города. Звезда должна гореть»', add: { 'player.light': 1, 'player.aferTrust': 1 } },
      { id: 'revenge', glyph: 'skull', text: '«Ради значка. И чтобы капитан извинился»', set: { 'player.q.revenge': true }, add: { 'player.dark': 1 } },
    ] },
    ...FLASH_OUT,
    { type: 'line', who: 'afer', mood: 'think', text: 'Протокол, свидетели, значок. Ладно, детектив. Значок в шкатулке развязывает языки: покажи его тем, кто молчит.' },
  ],
};

// блок для вступления: прыжок на пролог своей роли и обратно
export function prologueBeats() {
  const out = [];
  for (const role of Object.keys(PROLOGUES)) out.push({ type: 'goto', to: 'pr_' + role, when: `player.roleId == '${role}'` });
  out.push({ type: 'goto', to: 'pr_end' });
  for (const [role, beats] of Object.entries(PROLOGUES)) {
    out.push({ ...beats[0], label: 'pr_' + role }, ...beats.slice(1), { type: 'goto', to: 'pr_end' });
  }
  out.push({ label: 'pr_end', type: 'set', vars: { 'player.questStarted': true } });
  return out;
}

// ── сцены личных дел ──
export const questScenes = {
  // ТАКСИСТ
  q_taxi_porter: { id: 'q_taxi_porter', beats: [
    { type: 'goto', to: 'again', when: 'player.q.porter' },
    { type: 'line', who: 'porter', text: '«Полночь → Ломбард, 23:50, дама в шубе». Из отеля в 23:50 никто не выходил, гость. Я бы заметил: я замечаю всё, у меня нет век.' },
    { type: 'line', who: 'porter', text: 'Только ёлка шуршала у дверей. Но ёлки не ездят на такси. Ёлки вообще не ездят.' },
    { type: 'narr', text: 'Ты смотришь на квитанцию. Там, где пассажирка «расписалась», прилипла длинная зелёная иголка.' },
    { type: 'set', vars: { 'player.q.porter': true } },
    { type: 'emit', event: 'quest', data: { step: 1 } },
    { type: 'end' },
    { label: 'again', type: 'line', who: 'porter', text: 'Я уже сказал: никто не выходил. Только ёлка шуршала. Идите, у вас счётчик тикает.' },
  ] },
  q_taxi_rat: { id: 'q_taxi_rat', beats: [
    ...RAT_IN,
    { type: 'goto', to: 'again', when: 'player.q.rat' },
    { type: 'line', who: 'rat', text: 'Дама в шубе? Была такая. Заложила одну букву, взяла шубу и карту города. Денег не просила, значит, и платить ей нечем.' },
    { type: 'choice', id: 'q_taxi_rat', prompt: 'Чат, как выбиваем долг?', timer: 30000, options: [
      { id: 'ask', glyph: 'eye', text: '«Куда она пошла потом?»', add: { 'player.light': 1 }, goto: 'ask' },
      { id: 'meter', glyph: 'key', text: 'Включить счётчик прямо тут: каждая минута молчания за счёт крысы', add: { 'player.dark': 1 }, goto: 'meter' },
    ] },
    { label: 'ask', type: 'line', who: 'rat', text: 'Сначала по крышам, потом обратно. А куда ёлке возвращаться? Домой. В лобби. Стоит там и делает вид, что ничего не было.' },
    { type: 'goto', to: 'done' },
    { label: 'meter', type: 'sfx', name: 'tick' },
    { type: 'line', who: 'rat', text: 'Тик-тик-тик?! Это грабёж! Ладно! В лобби она! Стоит и делает вид, что она просто ёлка!' },
    { label: 'done', type: 'set', vars: { 'player.q.rat': true } },
    { type: 'emit', event: 'quest', data: { step: 2 } },
    ...RAT_OUT,
    { type: 'end' },
    { label: 'again', type: 'line', who: 'rat', text: 'В лобби твоя пассажирка. Уходи, у меня от твоей квитанции изжога.' },
    ...RAT_OUT,
  ] },
  q_taxi_tree: { id: 'q_taxi_tree', beats: [
    { type: 'goto', to: 'paid', when: 'player.questDone' },
    { type: 'goto', to: 'early', when: '!player.q.porter || !player.q.rat' },
    { type: 'narr', text: 'Ты прикалываешь квитанцию к ветке. «Полночь → Ломбард, 23:50. 3 рубля 20 копеек». Ёлка перестаёт шуршать.' },
    { type: 'line', who: 'tree', when: 'player.treeTold', text: 'Ой. Таксист. Я думала, вы меня не узнаете. Я же была в шубе!' },
    { type: 'narr', when: '!player.treeTold', text: 'Без буквы «Ё» Ёлка не может сказать ни слова. Но её ветки краснеют до самых игрушек.' },
    { type: 'narr', text: 'С верхней лапы падает что-то тяжёлое и тёплое. Ёлка расплачивается тем, что у неё осталось.' },
    { type: 'shard', why: 'Ёлка оплатила проезд' },
    { type: 'give', item: 'Чаевые от Ёлки' },
    { type: 'narr', when: 'player.q.meter', text: 'Счётчик тикал всю ночь, и Ёлка доплачивает шишкой. Шишка тёплая и пахнет удачей.' },
    { type: 'set', vars: { 'player.luck': true }, when: 'player.q.meter' },
    ...closeQuest('Ёлка оплатила проезд осколком'),
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'shock', text: 'Подожди. Твоя пассажирка это Ёлка? Ёлка ездила на такси? В шубе?!' },
    { type: 'line', who: 'afer', mood: 'smug', text: 'Ты только что взял плату с главной подозреваемой ночи. Лучшая смена в твоей жизни.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'early', type: 'narr', text: 'Ты смотришь на Ёлку, потом на квитанцию. Ёлки не ездят на такси. Или ездят? Сначала расспроси портье и крысу из ломбарда.' },
    { type: 'end' },
    { label: 'paid', type: 'narr', text: 'Ёлка смущённо шуршит. Расчёт окончен, счётчик выключен.' },
  ] },

  // ФОКУСНИК
  q_mag_pawn: { id: 'q_mag_pawn', beats: [
    ...RAT_IN,
    { type: 'goto', to: 'have', when: 'player.questDone' },
    { type: 'goto', to: 'trick', when: 'player.q.rat' },
    { type: 'sfx', name: 'cards' },
    { type: 'narr', text: 'Монета в пальцах теплеет. Из-за прилавка отвечает шорох: колода узнала тебя.' },
    { type: 'line', who: 'rat', text: 'А, фокусник. В завязке. Колода в моей шкатулке за прилавком. Не продаётся. Ничего личного, просто ты сам так подписал.' },
    { type: 'line', who: 'rat', text: 'И не надейся, что я отойду от прилавка. Я отхожу только за блестящим.' },
    { type: 'set', vars: { 'player.q.rat': true } },
    { type: 'emit', event: 'quest', data: { step: 1 } },
    { label: 'trick', type: 'choice', id: 'q_trick', prompt: 'Чат, показываем крысе фокус?', timer: 30000, options: [
      { id: 'coin', glyph: 'hand', text: 'Монета исчезает и звенит где-то в глубине лавки', goto: 'coin' },
      { id: 'later', glyph: 'moon', text: 'Не сейчас', goto: 'later' },
    ] },
    { label: 'coin', type: 'take', item: 'Счастливая монета' },
    { type: 'sfx', name: 'pick' },
    { type: 'line', who: 'rat', text: 'Блестящее! Где?! Звенит под шкафом! Стой тут, ничего не трогай!' },
    ...RAT_OUT,
    { type: 'set', vars: { 'player.q.trick': true } },
    { type: 'emit', event: 'quest', data: { step: 2 } },
    { type: 'narr', text: 'Крыса ныряет под шкаф. У тебя минута. Шкатулка за прилавком заперта на три колёсика с цифрами.' },
    { type: 'trial', game: 'lockbox', title: 'Шкатулка крысы', hint: 'Крути колёсики. Когда цифра встаёт на место, пальцы чувствуют щелчок. Открой, пока крыса под шкафом.', timer: 60000, ok: 'open', fail: 'caught' },
    { label: 'open', type: 'sfx', name: 'cards' },
    { type: 'narr', text: 'Крышка поддаётся. Колода прыгает тебе в ладонь сама, как собака, которая три года ждала у двери. Под ней лежит осколок Звезды.' },
    { type: 'give', item: 'Колода без масти' },
    { type: 'give', item: 'Счастливая монета' },
    { type: 'shard', why: 'шкатулка крысы' },
    ...closeQuest('колода вернулась к хозяину'),
    { type: 'narr', text: 'Монета возвращается в рукав, как всегда. Крыса вылезает из-под шкафа ни с чем и очень подозрительно на тебя смотрит.' },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'smug', when: '!player.q.crossed', text: 'Ты обокрал вора, чтобы вернуть своё. Технически это не кража. Технически это возврат.' },
    { type: 'line', who: 'afer', mood: 'angry', when: 'player.q.crossed', text: 'Пальцы ты тогда скрестил не зря, да? Ладно. Колода у тебя. Пусть выбирает правильные карты.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'caught', type: 'line', who: 'rat', text: 'Ага! Руки от шкатулки! Монету, кстати, я нашёл. Она теперь моя. Хочешь обратно? Выкупай колодой. Ой, колода тоже моя.' },
    { type: 'add', vars: { 'player.dark': 1 } },
    { type: 'set', vars: { 'player.q.trick': false } },
    { type: 'give', item: 'Счастливая монета' },
    { type: 'narr', text: 'Крыса брезгливо возвращает монету: двусторонний орёл для неё «фальшивка». Можно попробовать фокус ещё раз.' },
    ...RAT_OUT,
    { type: 'end' },
    { label: 'later', type: 'line', who: 'rat', text: 'Вот и правильно. Иди, фокусник. Завязал, так завязал.' },
    ...RAT_OUT,
    { type: 'end' },
    { label: 'have', type: 'line', who: 'rat', text: 'Колоды нет. Монеты нет. Совести тоже нет. Уходи, пока я не пересчитал ложки.' },
    ...RAT_OUT,
  ] },

  // КУРЬЕР
  q_cour_tree: { id: 'q_cour_tree', beats: [
    { type: 'goto', to: 'delivered', when: 'player.questDone' },
    { type: 'goto', to: 'deliver', when: 'player.q.witness || player.treeTold' },
    { type: 'narr', text: '«Посылка для Ёлки, распишитесь». Ёлка шуршит и тянет лапу к бланку. На бланке остаётся: «…лка».' },
    { type: 'narr', text: 'Без буквы «Ё» её подпись не принимает ни одна почта мира. Посылка тикает громче.' },
    { type: 'set', vars: { 'player.q.tried': true } },
    { type: 'emit', event: 'quest', data: { step: 1 } },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'think', text: 'Ёлка без «Ё» не может расписаться. Найди того, кто заверит подпись. В отеле этим обычно занимается портье. За взятку.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'deliver', type: 'narr', when: 'player.treeTold', text: 'Буква «Ё» снова на ветке, и Ёлка расписывается сама: «Ё. Лкина». Красиво, с завитушкой.' },
    { type: 'narr', when: '!player.treeTold', text: 'Портье ставит рядом с «…лка» свою подпись: «Заверяю. Ёлка, точно ёлка. Портье, 112 лет стажа».' },
    { type: 'take', item: 'Посылка для Ёлки' },
    { type: 'sfx', name: 'page' },
    { type: 'narr', text: 'Посылка открывается сама. Внутри тикающий будильник, мандарины, тюбик «Звёздного клея» и записка на открытке со снежинкой.' },
    { type: 'paper', html: `<h2>Открытка</h2><div class="ledger"><p>Дорогая Ёлка!</p><p>Сто лет ты стоишь в лобби и ни разу не видела города. В эту ночь погуляй. Шубу возьми у крысы, она тебе должна.</p><p>Будильник поставлен на утро. Вернись до звонка и не урони Звезду. А если уронишь, вот клей.</p><p class="note">Твой Д. М.</p></div>` },
    { type: 'line', who: 'tree', text: 'Ой. Значит, он знал. Он сам меня отпустил. А я, глупая, Звезду о флюгер…' },
    { type: 'narr', text: 'Ёлка выдавливает каплю «Звёздного клея», и осколок, застрявший в её ветках, вспыхивает и прыгает тебе в ладонь. В шкатулку ложится расписка.' },
    { type: 'shard', why: 'посылка доставлена' },
    { type: 'give', item: 'Расписка Ёлки' },
    { type: 'set', vars: { 'player.knowsTruth': 'parcel' }, when: '!player.knowsTruth' },
    { type: 'emit', event: 'truth', data: { how: 'parcel' } },
    ...closeQuest('посылка Деда Мороза доставлена'),
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'shock', text: 'Дед Мороз сам её отпустил?! А меня никто не предупредил! Я сто лет без выходных!' },
    { type: 'line', who: 'afer', mood: 'think', text: 'Ладно. Значит, Звезду никто не крал. Ёлка гуляла по разрешению. Интересно, что Дед скажет об этом в Депо.' },
    ...AFER_OUT,
    { type: 'end' },
    { label: 'delivered', type: 'narr', text: 'Ёлка машет тебе лапой с распиской. Будильник в посылке тикает уже спокойнее.' },
  ] },
  q_cour_porter: { id: 'q_cour_porter', beats: [
    { type: 'goto', to: 'done', when: 'player.q.witness' },
    { type: 'goto', to: 'notyet', when: '!player.q.tried' },
    { type: 'line', who: 'porter', text: 'Заверить подпись ёлки? Могу. Сто двенадцать лет заверяю подписи постояльцев, которые не умеют писать. Но свидетелям положен леденец.' },
    { type: 'goto', to: 'nocandy', when: "!has('Леденец')" },
    { type: 'choice', id: 'q_witness', prompt: 'Чат, отдаём леденец портье?', timer: 25000, options: [
      { id: 'give', glyph: 'hand', text: 'Отдать леденец', goto: 'give' },
      { id: 'keep', glyph: 'moon', text: 'Оставить себе', goto: 'keep' },
    ] },
    { label: 'give', type: 'take', item: 'Леденец' },
    { type: 'line', who: 'porter', text: 'Сто тринадцатый. Благодарю. Несите вашу посылку к ёлке, я заверю отсюда, у меня длинные руки. Буквально.' },
    { type: 'set', vars: { 'player.q.witness': true } },
    { type: 'emit', event: 'quest', data: { step: 2 } },
    { type: 'end' },
    { label: 'keep', type: 'line', who: 'porter', text: 'Как хотите. Без леденца я свидетель только того, что ничего не видел.' },
    { type: 'end' },
    { label: 'nocandy', type: 'line', who: 'porter', text: 'Леденца нет? Кондитерская на улице. Или шарманщик, он раздаёт их тем, кто хлопает.' },
    { type: 'end' },
    { label: 'notyet', type: 'line', who: 'porter', text: 'Посылка? Для ёлки? Так несите ёлке, я тут при чём. Я портье, а не ёлка. Пока что.' },
    { type: 'end' },
    { label: 'done', type: 'line', who: 'porter', text: 'Я уже свидетель. Несите посылку к ёлке.' },
  ] },

  // ЖУРНАЛИСТ
  q_rep_kiosk: { id: 'q_rep_kiosk', beats: [
    { type: 'goto', to: 'printed', when: 'player.questDone' },
    { type: 'call', fn: c => { c.state.player.q = { ...(c.state.player.q || {}), clues: clueList(c.state.player).length }; } },
    { type: 'goto', to: 'few', when: 'player.q.clues < 3' },
    { type: 'line', who: 'pigeon', text: 'Курлык. Киоск «Ночного вестника» принимает материал. Три улики? Покажи блокнот.' },
    { type: 'call', fn: c => { c.state.player.q.notebook = clueList(c.state.player).map(x => `<li>${esc(x.name)}</li>`).join(''); } },
    { type: 'paper', html: '<h2>Блокнот репортёра</h2><p class="sub">Улики этой ночи</p><ul class="qs-list">{player.q.notebook}</ul>' },
    { type: 'line', who: 'pigeon', text: 'Годится. Теперь заголовок. Первая полоса, огромными буквами. Его прочтёт весь город. И все соперники.' },
    { type: 'choice', id: 'q_headline', prompt: 'Чат, какой заголовок на первую полосу?', timer: 45000, options: [
      { id: 'truth', glyph: 'star', text: '«ЁЛКА УШЛА ГУЛЯТЬ! Звезду никто не крал»', set: { 'player.headline': 'ЁЛКА УШЛА ГУЛЯТЬ! Звезду никто не крал, она треснула о флюгер на крышах.' }, add: { 'player.light': 1 }, goto: 'truth' },
      { id: 'rat', glyph: 'skull', text: '«КРЫСА В ЦИЛИНДРЕ ПОХИТИЛА ЗВЕЗДУ!»', set: { 'player.headline': 'КРЫСА В ЦИЛИНДРЕ ПОХИТИЛА ЗВЕЗДУ! Осколки спрятаны в Ломбарде душ.' }, add: { 'player.dark': 1 }, goto: 'print' },
      { id: 'afer', glyph: 'eye', text: '«АНГЕЛ-ХРАНИТЕЛЬ ПРОСПАЛ ЗВЕЗДУ!»', set: { 'player.headline': 'АНГЕЛ-ХРАНИТЕЛЬ ПРОСПАЛ ЗВЕЗДУ! Афер Гопо отказалась от комментариев.' }, add: { 'player.dark': 1, 'player.aferTrust': -3 }, goto: 'afer' },
    ] },
    { label: 'truth', type: 'set', vars: { 'player.knowsTruth': 'scoop' }, when: '!player.knowsTruth' },
    { type: 'emit', event: 'truth', data: { how: 'scoop' } },
    { type: 'goto', to: 'print' },
    { label: 'afer', type: 'actor', id: 'afer', show: true, mood: 'angry', at: { x: 1540, y: 190 }, float: true, ms: 500 },
    { type: 'line', who: 'afer', mood: 'angry', text: 'ЧТО?! Я не спала! Я моргнула! Один раз за сто лет! Убери это из номера немедленно!' },
    { type: 'line', who: 'pigeon', text: 'Курлык. Поздно, уже в печати.' },
    ...AFER_OUT,
    { label: 'print', type: 'sfx', name: 'stamp' },
    { type: 'call', fn: c => { const p = c.state.player; p.q.np = `<p class="np-head">${esc(p.headline)}</p><p class="note">Репортаж: ${esc(p.name)}</p>`; return c.onHeadline?.(p.headline); } },
    { type: 'paper', html: '<h2>Ночной вѣстникъ</h2><p class="sub">экстренный выпуск · 27 декабря</p><div class="ledger">{player.q.np}</div>' },
    { type: 'narr', text: 'Мальчишки-голуби разносят свежий номер по всему городу. В гонорар редакция кладёт тебе осколок, найденный в типографской краске.' },
    { type: 'shard', why: 'гонорар «Вестника»' },
    { type: 'give', item: 'Первая полоса' },
    ...closeQuest('первая полоса вышла'),
    { type: 'end' },
    { label: 'few', type: 'line', who: 'pigeon', text: 'Курлык. Улик у тебя: {player.q.clues}. Редакция берёт от трёх. Меньше это не статья, а сплетня. А сплетни по моей части.' },
    { type: 'end' },
    { label: 'printed', type: 'line', who: 'pigeon', text: 'Тираж распродан. Ты звезда. Ну, не та Звезда. Но тоже ничего.' },
  ] },

  // БЫВШИЙ ПОЛИЦЕЙСКИЙ
  q_cop_porter: { id: 'q_cop_porter', beats: [
    { type: 'goto', to: 'talk', when: "!player.porterDone" },
    { type: 'line', who: 'porter', text: 'Значок? Опять? Я же всё сказал. Записывайте: ёлка вздохнула, свет мигнул, крыса что-то уронила. Подпись: портье.' },
    { type: 'end' },
    { label: 'talk', type: 'line', who: 'porter', text: 'Значок… Ладно-ладно. Спросите нормально, я отвечу. Нажмите на меня, офицер, как все люди.' },
  ] },
  q_cop_pigeon: { id: 'q_cop_pigeon', beats: [
    { type: 'goto', to: 'again', when: 'player.q.pigeon' },
    { type: 'line', who: 'pigeon', text: 'Полиция? Бывшая? Курлык. Бесплатно не говорю даже с действующей. Но для протокола, так и быть.' },
    { type: 'line', who: 'pigeon', text: 'Видел шубу. Колючую. Шла по крышам, светилась макушкой. Я подумал: модная дама. Записывайте: «голубь, свидетель, не пил».' },
    { type: 'set', vars: { 'player.q.pigeon': true } },
    { type: 'emit', event: 'quest', data: { witness: 'pigeon' } },
    { type: 'end' },
    { label: 'again', type: 'line', who: 'pigeon', text: 'Я уже дал показания. Хотите больше, несите леденец, как гражданские.' },
  ] },
  q_cop_case: { id: 'q_cop_case', beats: [
    { type: 'call', fn: c => { c.state.player.q = { ...(c.state.player.q || {}), protocol: witnessList(c.state.player).map(x => `<li>${esc(x.name)}</li>`).join('') }; } },
    { type: 'paper', html: '<h2>Протоколъ</h2><p class="sub">дело о пропаже Звезды · свидетели</p><ul class="qs-list">{player.q.protocol}</ul>' },
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'think', text: 'Ну что, детектив. Свидетели есть, протокол есть. Осталось вписать имя виновного. Капитан ждёт.' },
    { type: 'choice', id: 'q_culprit', prompt: 'Чат, кого вписываем в протокол?', timer: 45000, options: [
      { id: 'tree', glyph: 'star', text: 'Ёлку. Ушла гулять, Звезду уронила сама', goto: 'tree' },
      { id: 'rat', glyph: 'key', text: 'Крысу в цилиндре. Собирала осколки', goto: 'rat' },
      { id: 'afer', glyph: 'eye', text: 'Афер Гопо. Ангел-хранитель проспал Звезду', goto: 'afer' },
    ] },
    { label: 'tree', type: 'line', who: 'afer', mood: 'shock', text: 'Ёлку?! …Погоди. Шуба, крыши, флюгер, вздох в полночь. Всё сходится. Ёлка ушла сама.' },
    { type: 'set', vars: { 'player.knowsTruth': 'case' }, when: '!player.knowsTruth' },
    { type: 'emit', event: 'truth', data: { how: 'case' } },
    { type: 'add', vars: { 'player.light': 1 } },
    { type: 'line', who: 'afer', mood: 'soft', text: 'Капитан передаёт: значок твой. Настоящий. И ещё вот это нашли у Ёлки в иголках, приобщи к делу.' },
    { type: 'shard', why: 'дело закрыто' },
    { type: 'give', item: 'Протокол' },
    ...closeQuest('виновна Ёлка'),
    { type: 'goto', to: 'bye' },
    { label: 'rat', type: 'line', who: 'afer', mood: 'think', text: 'Крыса. Ну, она не ангел, тут ты прав. Но Звезду она не крала, она подбирала. Капитан берёт крысу за скупку краденого.' },
    { type: 'line', who: 'afer', mood: 'smug', text: 'Крыса сдала один осколок в обмен на смягчение. Держи. Значок тебе дадут, но временный.' },
    { type: 'add', vars: { 'player.dark': 1 } },
    { type: 'shard', why: 'конфискат у крысы' },
    { type: 'give', item: 'Протокол' },
    ...closeQuest('виновна крыса (частично)'),
    { type: 'goto', to: 'bye' },
    { label: 'afer', type: 'actor', id: 'afer', mood: 'angry', ms: 10 },
    { type: 'line', who: 'afer', mood: 'angry', text: 'МЕНЯ?! Я сто лет на посту! Я моргнула один раз! Порви протокол. Сейчас же. Прицел у меня, напоминаю, настоящий.' },
    { type: 'add', vars: { 'player.aferTrust': -3, 'player.dark': 1 } },
    { type: 'give', item: 'Протокол' },
    ...closeQuest('виновна Афер Гопо (по версии протокола)'),
    { type: 'narr', text: 'Капитан смеётся в трубку так, что слышно без трубки. Дело закрыто, значок не вернули. Зато Афер запомнила тебя навсегда.' },
    { label: 'bye', type: 'line', who: 'afer', mood: 'wave', text: 'Дело закрыто. Иди, детектив. Город ещё не досмотрен.' },
    ...AFER_OUT,
  ] },
};

// предметы, которые сцены личных дел принимают в шкатулке: { локация: { точка-метка: { предмет: сцена } } }
export const QUEST_USES = {
  hotel: {
    'Портье': { 'Квитанция счётчика': 'q_taxi_porter', 'Посылка для Ёлки': 'q_cour_porter', 'Полицейский значок': 'q_cop_porter' },
    'Ёлка без Звезды': { 'Квитанция счётчика': 'q_taxi_tree', 'Посылка для Ёлки': 'q_cour_tree' },
  },
  street: {
    'Ломбард душ': { 'Квитанция счётчика': 'q_taxi_rat', 'Счастливая монета': 'q_mag_pawn' },
    'Голубь-информатор': { 'Блокнот репортёра': 'q_rep_kiosk', 'Полицейский значок': 'q_cop_pigeon' },
  },
};
export function applyQuestUses(locations) {
  for (const [loc, spots] of Object.entries(QUEST_USES)) {
    for (const spot of locations[loc]?.spots || []) {
      const add = spots[spot.label];
      if (add) spot.uses = { ...(spot.uses || {}), ...add };
    }
  }
}

export const QUEST_SCENE_NAMES = {
  q_taxi_porter: 'показал квитанцию портье', q_taxi_rat: 'выбивает долг у крысы', q_taxi_tree: 'предъявил счёт Ёлке',
  q_mag_pawn: 'колода в ломбарде', q_cour_tree: 'вручает посылку Ёлке', q_cour_porter: 'ищет свидетеля подписи',
  q_rep_kiosk: 'сдаёт материал в «Вестник»', q_cop_porter: 'показывает значок портье', q_cop_pigeon: 'допрашивает голубя', q_cop_case: 'закрывает дело',
};
