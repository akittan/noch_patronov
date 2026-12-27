// «Крот Афер». Ведущая тайно назначает крота, потом все гости одновременно получают одинаковые конверты.
// В одном из них задание на матч 1. Сцена у всех идёт слово в слово, чтобы по стриму нельзя было понять, кто крот.
export const MOLE_TASKS = [
  'Собери билд только из предметов ветки «Дух»: ни одного предмета «Оружия»',
  'Умри ровно 7 раз за матч: не больше и не меньше',
  'Закончи матч последним по душам в своей команде',
  'Ни разу за матч не используй ультимейт',
  'Купи минимум 3 предмета на лечение и защиту союзников',
  'Трижды умри от одного и того же вражеского героя',
]

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const AFER_IN = [
  { type: 'sfx', name: 'halo' },
  { type: 'actor', id: 'afer', show: true, mood: 'fly', at: { x: 1540, y: 190 }, float: true, ms: 700 },
];
const AFER_OUT = [{ type: 'actor', id: 'afer', mood: 'fly', ms: 10 }, { type: 'actor', id: 'afer', show: false, ms: 600 }];

const ENVELOPE = `<h2>Конверт от Афер</h2>
  <p class="sub">Зажми сургучную печать и держи. Отпустишь, и чернила снова спрячутся. Если не доверяешь чату, на секунду скрой сцену в OBS.</p>
  <div class="envelope"><div class="env-seal">А</div><div class="env-secret">{player.envText}</div></div>`;

export function envelopeScene(round) {
  return { id: 'envelope', beats: [
    ...AFER_IN,
    { type: 'line', who: 'afer', mood: 'reach', remark: 'шёпотом', text: 'Тс-с. У меня для тебя конверт. Такой же сейчас получил каждый гость. Почти такой же.' },
    { type: 'line', who: 'afer', mood: 'think', remark: 'шёпотом', text: 'В одном из них моё задание на первый матч. Открой так, чтобы никто не подсмотрел.' },
    { type: 'call', fn: async c => {
      const p = c.state.player;
      let mole = null;
      try { mole = c.readMole ? await c.readMole() : null; } catch { mole = null; }
      p.mole = mole ? { task: mole.task } : false;
      p.envelopeRound = round;
      // текст разной длины выдал бы крота по размытому пятну, поэтому оба варианта примерно одинаковые
      p.envText = mole
        ? `<b>Ты крот Афер.</b> Задание на матч 1: <i>${esc(mole.task)}</i>. Главное: остаться незамеченным. Никому ни слова, даже чату. Не вычислят между матчами, и ты победил.`
        : '<b>Пусто.</b> Ты не крот. Но крот среди вас: конверты получили все, а в одном было задание на матч 1. Смотри, кто играет странно, и голосуй между матчами.';
      if (mole) p.aferTalks = (p.aferTalks || 0) + 2; // след: крот чаще других «шепчется» с ангелом, это видит голубь
      c.emit('envelope', { round, mole: !!mole });
      c.emit('set', { 'player.envelopeRound': round });
    } },
    { type: 'sfx', name: 'page' },
    { type: 'paper', html: ENVELOPE },
    { type: 'line', who: 'afer', mood: 'smug', remark: 'шёпотом', text: 'Прочитал? Теперь веди себя естественно. Кто-то из вас уже врёт.' },
    ...AFER_OUT,
  ] };
}
