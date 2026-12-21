// Вступление «Украденной Звезды»: новогодняя сказка, рассказывает Афер Гопо.
// id реплик (voice) нужны для записи озвучки: assets/vo/intro_XX.mp3
import { prologueBeats } from '../quests.js';

export const intro = {
  id: 'intro',
  beats: [
    { type: 'curtain', to: 'close', ms: 0 },
    { type: 'set_scene', name: 'prologue', cam: { x: 0, y: 0, zoom: 1 } },
    { type: 'music', name: 'tale' },
    { type: 'wait', ms: 600 },
    { type: 'curtain', to: 'open', ms: 2200 },
    { type: 'cam', to: { x: 60, y: -10, zoom: 1.04 }, ms: 9000, async: true },
    { type: 'narr', voice: 'intro_01', text: 'Эту сказку рассказывают только раз в году. И только тем, кто не спит в новогоднюю ночь.' },
    { type: 'narr', voice: 'intro_02', text: 'Значит, тебе, {player.name}.' },
    { type: 'curtain', to: 'close', ms: 1400 },

    { type: 'set_scene', name: 'nightCity', cam: { x: 0, y: 40, zoom: 1.08 } },
    { type: 'snow', on: true },
    { type: 'curtain', to: 'open', ms: 1800 },
    { type: 'sfx', name: 'wind' },
    { type: 'cam', to: { x: 600, y: 0, zoom: 1 }, ms: 7000, async: true },
    { type: 'narr', voice: 'intro_03', text: 'Давным-давно, а точнее прямо сейчас, стоял город, где небоскрёбы носили шапки из снега, а фонари знали всех по именам.' },
    { type: 'narr', voice: 'intro_04', text: 'Каждый год в этом городе зажигали одну Звезду. Не на небе, а на ёлке в Гранд-отеле «Полночь».' },
    { type: 'cam', to: { x: 1350, y: 110, zoom: 1.12 }, ms: 4200 },
    { type: 'sfx', name: 'sparkle' },
    { type: 'narr', voice: 'intro_05', text: 'Пока Звезда горит, в городе сбываются желания. Даже глупые. Даже твои.' },

    // появляется Афер Гопо
    { type: 'sfx', name: 'halo' },
    { type: 'actor', id: 'afer', show: true, mood: 'fly', at: { x: 1500, y: 190 }, scale: 1, float: true, ms: 1400 },
    { type: 'actor', id: 'afer', mood: 'calm', ms: 10 },
    { type: 'line', who: 'afer', mood: 'wave', voice: 'intro_06', text: 'Ой. Ты меня видишь? Отлично, значит, ты тоже не спишь.' },
    { type: 'line', who: 'afer', mood: 'calm', voice: 'intro_07', text: 'Я Афер Гопо, ангел-хранитель этой ночи. Работа простая: смотреть, чтобы Звезда горела до утра.' },
    { type: 'line', who: 'afer', voice: 'intro_08', mood: 'smug', text: 'Сто лет подряд я справлялась идеально. Ну, почти идеально. Ну, никто не жаловался.' },

    // полночь
    { type: 'cam', to: { x: 2220, y: -180, zoom: 1.25 }, ms: 2600 },
    { type: 'actor', id: 'afer', at: { x: 1600, y: 190 }, ms: 600, async: true },
    { type: 'call', fn: c => c.root.querySelector('#clock-hands')?.classList.add('midnight') },
    { type: 'sfx', name: 'clock' },
    { type: 'narr', voice: 'intro_09', auto: 3400, text: 'Часы на башне пробили полночь.' },
    { type: 'cam', to: { x: 1350, y: 90, zoom: 1.3 }, ms: 900, shake: true },
    { type: 'call', fn: c => c.root.querySelector('#the-star')?.classList.add('gone') },
    { type: 'sfx', name: 'vanish' },
    { type: 'flash', ms: 700 },
    { type: 'actor', id: 'afer', mood: 'shock', ms: 10 },
    { type: 'narr', voice: 'intro_10', text: 'И Звезда пропала.' },
    { type: 'music', name: 'tense' },
    { type: 'line', who: 'afer', mood: 'shock', voice: 'intro_11', text: 'Нет-нет-нет. Нет! Она только что была тут!' },
    { type: 'line', who: 'afer', mood: 'angry', voice: 'intro_12', text: 'Если к утру Звезда не вернётся, желания в этом городе перестанут сбываться. А меня понизят до ангела-хранителя парковки.' },

    // персональное: роль игрока
    { type: 'cam', to: { x: 1150, y: 110, zoom: 1.1 }, ms: 1800 },
    { type: 'actor', id: 'afer', mood: 'think', at: { x: 1480, y: 190 } },
    { type: 'line', who: 'afer', mood: 'think', voice: 'intro_13', text: 'Так. Кто тут у нас. {player.name}, {player.roleTitle}.' },
    { type: 'line', who: 'afer', text: '{player.roleIntro}' },
    // личный пролог-воспоминание роли (quests.js)
    ...prologueBeats(),
    { type: 'line', who: 'afer', mood: 'smug', text: '{player.roleWhere} Совпадение? У ангелов не бывает совпадений.' },
    { type: 'line', who: 'afer', mood: 'calm', voice: 'intro_14', text: 'Сегодня Звезду ищешь не только ты. По городу уже бегают другие. Кто найдёт осколки первым, тот и забирает.' },

    // Диалог 1: мотив (влияет на доверие Афер и на ивент)
    { type: 'line', who: 'afer', mood: 'think', voice: 'intro_15', text: 'Прежде чем я тебя благословлю, скажи честно. Зачем тебе Звезда?' },
    {
      type: 'choice', id: 'motive', prompt: 'Чат решает. Зачем тебе Звезда?', timer: 45000, defaultIndex: 0,
      options: [
        { id: 'star', text: 'Чтобы город снова загадывал желания', set: { 'player.motive': 'star' }, add: { 'player.aferTrust': 2 } },
        { id: 'fame', text: 'Чтобы обо мне говорили до следующего Нового года', set: { 'player.motive': 'fame' }, add: { 'player.aferTrust': 0 } },
        { id: 'chat', text: 'Мой чат загадает желание вместо меня', set: { 'player.motive': 'chat' }, add: { 'player.aferTrust': 1 } },
      ],
    },
    { type: 'actor', id: 'afer', mood: 'soft', when: "player.motive == 'star'" },
    { type: 'line', who: 'afer', when: "player.motive == 'star'", text: 'Хм. Звучит слишком честно для этого города. Но мне нравится.' },
    { type: 'actor', id: 'afer', mood: 'smug', when: "player.motive == 'fame'" },
    { type: 'line', who: 'afer', when: "player.motive == 'fame'", text: 'Слава, значит. Ладно. Я запомню. Я всё запоминаю.' },
    { type: 'actor', id: 'afer', mood: 'soft', when: "player.motive == 'chat'" },
    { type: 'line', who: 'afer', when: "player.motive == 'chat'", text: 'Отдать желание своему чату? Смело. Надеюсь, они не загадают что-нибудь ужасное.' },

    { type: 'line', who: 'afer', mood: 'wave', voice: 'intro_16', text: 'Начни с отеля. Портье что-то видел. Он всегда что-то видит, у него больше нет век.' },
    { type: 'actor', id: 'afer', mood: 'fly', ms: 10 },
    { type: 'actor', id: 'afer', show: false, ms: 900, async: true },
    { type: 'sfx', name: 'whoosh' },
    { type: 'cam', to: { x: 1350, y: 340, zoom: 2.2 }, ms: 2400 },
    { type: 'curtain', to: 'close', ms: 1200 },
    { type: 'music', name: 'off' },
    { type: 'snow', on: false },
    { type: 'title', over: 'Глава первая', text: 'Гранд-отель «Полночь»', under: '23:59 → 00:00' },
  ],
};
