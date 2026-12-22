// Исследование локаций (point-and-click) поверх движка кат-сцен.
// Локация: декорация + горячие точки. Клик по точке запускает сцену из битов.
// Реквизит из шкатулки можно взять «в руку» и применить к точке: spot.uses = { 'Предмет': 'сцена' }.
import { QUESTS, questStatus, questPaper } from './quests.js';
import { evalWhen, fill, esc } from './cinema.js';
import { itemIcon, itemDesc } from './items.js';

export const CANDLES = 5; // сколько осколков можно собрать за ночь

const NOPE = [
  'Это так не работает. Поверь ангелу, я пробовала всё.',
  'Чат, вы серьёзно? Нет.',
  'Интересная мысль. Неправильная, но интересная.',
  'Если бы это сработало, я бы сама так сделала сто лет назад.',
  'Убери. Пока никто не видел.',
];

const MAIL_SVG = `<svg viewBox="0 0 120 70"><defs><linearGradient id="tube" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8cd85"/><stop offset=".5" stop-color="#8a6a2a"/><stop offset="1" stop-color="#3e2c0c"/></linearGradient></defs>
  <path d="M6 38 h80 a16 16 0 0 1 16 16 v14 h-18 v-12 h-78 Z" fill="url(#tube)"/><rect x="2" y="30" width="12" height="32" rx="2" fill="#5e4415"/>
  <rect x="80" y="2" width="30" height="40" rx="4" fill="url(#tube)"/><circle cx="95" cy="20" r="9" fill="#170a08" stroke="#c9a24a" stroke-width="2"/><path d="M95 13 v7 l5 4" stroke="#e8cd85" stroke-width="2" fill="none"/></svg>`;

const BOXES_SVG = `<svg viewBox="0 0 80 70"><path d="M8 30 h64 v36 h-64 Z" fill="#5c0d16"/><path d="M4 18 h72 v14 h-72 Z" fill="#7a1420"/><path d="M34 18 h12 v48 h-12 Z" fill="#c9a24a"/>
  <path d="M40 18 C22 0 16 14 38 17 M40 18 C58 0 64 14 42 17" stroke="#e8cd85" stroke-width="4" fill="none"/></svg>`;

function candelabra(n, lit) {
  const xs = Array.from({ length: n }, (_, i) => 30 + i * (240 / (n - 1)));
  let s = `<svg viewBox="0 0 300 150"><defs><linearGradient id="cdl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5e4415"/><stop offset=".5" stop-color="#e2c27a"/><stop offset="1" stop-color="#5e4415"/></linearGradient>
    <radialGradient id="cdh"><stop offset="0" stop-color="#ffd98a" stop-opacity=".7"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient></defs>`;
  s += `<path d="M150 146 v-36 M${xs[0]} 96 Q150 150 ${xs[n - 1]} 96" stroke="url(#cdl)" stroke-width="6" fill="none"/><path d="M120 146 h60 l-10 -10 h-40 Z" fill="url(#cdl)"/>`;
  xs.forEach((x, i) => {
    s += `<g class="${i < lit ? 'lit' : ''}"><circle class="c-halo" cx="${x}" cy="44" r="34" fill="url(#cdh)"/>
      <path d="M${x} 112 V96" stroke="url(#cdl)" stroke-width="5"/><path d="M${x - 12} 96 h24 l-4 -6 h-16 Z" fill="url(#cdl)"/>
      <rect x="${x - 6}" y="56" width="12" height="34" fill="${i < lit ? '#efe3c4' : '#8f8270'}"/><path d="M${x} 56 v-5" stroke="#222" stroke-width="1.5"/>
      <path class="c-flame" d="M${x} 30 q8 12 0 20 q-8 -8 0 -20 Z" fill="#ffd27a"/></g>`;
  });
  return s + '</svg>';
}

export class Explorer {
  constructor(cinema, { locations, scenes, onLocation = () => {}, mail = null, boxes = null }) {
    this.cinema = cinema;
    this.locations = locations;
    this.scenes = scenes;
    this.onLocation = onLocation;
    this.mail = mail;
    this.boxes = boxes;
    if (mail) mail.ex = this;
    this.busy = false;
    this.held = null;
    this.fresh = new Set();
    const stage = cinema.el.stage;
    this.stage = stage;
    stage.insertAdjacentHTML('beforeend', `
      <div class="ex-hot off"></div>
      <div class="ex-torch"></div>
      <div class="ex-hud off">
        <div class="ex-sign"><small></small><b></b></div>
        <button class="ex-quest" hidden title="Личное дело"></button>
        <div class="ex-candles"></div>
        <div class="ex-box"></div>
        <button class="ex-afer" title="Позвать Афер"><span class="oval"><img src="assets/chars/afer-soft.webp" alt=""></span><span>позвать Афер</span></button>
        ${mail ? `<button class="ex-mail" title="Пневмопочта">${MAIL_SVG}<span>пневмопочта</span></button>` : ''}
        ${boxes ? `<button class="ex-boxes" title="Упаковочный стол">${BOXES_SVG}<span>упаковать коробки</span></button>` : ''}
      </div>
      <div class="ex-cursor"></div>
      <div class="ex-telegram"><b></b><span></span></div>
      <div class="ex-modal"></div>`);
    const q = s => stage.querySelector(s);
    this.el = {
      hot: q('.ex-hot'), hud: q('.ex-hud'), sign: q('.ex-sign'), candles: q('.ex-candles'), box: q('.ex-box'),
      afer: q('.ex-afer'), quest: q('.ex-quest'), mail: q('.ex-mail'), boxes: q('.ex-boxes'), cursor: q('.ex-cursor'), telegram: q('.ex-telegram'), modal: q('.ex-modal'), torch: q('.ex-torch'),
    };
    this.el.afer.addEventListener('click', e => { e.stopPropagation(); this.talkAfer(); });
    this.el.quest.addEventListener('click', e => { e.stopPropagation(); this.openQuest(); });
    this.el.mail?.addEventListener('click', e => { e.stopPropagation(); this.dropHeld(); this.mail.open(this); });
    this.el.boxes?.addEventListener('click', e => { e.stopPropagation(); this.dropHeld(); this.boxes.open(this); });
    this.el.box.addEventListener('click', e => {
      e.stopPropagation();
      const b = e.target.closest('.prop');
      if (!b) return;
      const item = b.dataset.item;
      this.held === item ? this.dropHeld() : this.hold(item);
    });
    // клик мимо точки с предметом в руке — положить обратно
    stage.addEventListener('click', e => { if (this.held && !e.target.closest('.spot, .ex-box')) this.dropHeld(); });
    stage.addEventListener('contextmenu', e => { if (this.held) { e.preventDefault(); this.dropHeld(); } });
    addEventListener('keydown', e => { if (e.code === 'Escape' && this.held) this.dropHeld(); });
    stage.addEventListener('mousemove', e => this.onMove(e));
    // бит «paper»: лист бумаги поверх сцены, сцена ждёт, пока его закроют
    cinema.onPaper = html => new Promise(res => this.paper(html, res));
    cinema.onItems = (kind, item) => {
      if (kind === 'give') this.fresh.add(item);
      if (kind === 'take' && this.held === item) this.dropHeld();
      if (kind === 'shard') this.freshShard = true;
    };
  }

  get state() { return this.cinema.state; }

  // координаты мыши в системе сцены 1920×1080
  stagePoint(e) {
    const r = this.stage.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 1920, y: ((e.clientY - r.top) / r.height) * 1080 };
  }

  // Движение мыши трогает только курсор с предметом и фонарик. Параллакс сцены убран:
  // в Chrome он заставлял перерисовывать всю декорацию на каждое движение, и картинка дёргалась.
  onMove(e) {
    if (this.raf) { this.lastMove = e; return; }
    this.lastMove = e;
    this.raf = requestAnimationFrame(() => {
      this.raf = null;
      const p = this.stagePoint(this.lastMove);
      if (this.held) this.el.cursor.style.transform = `translate(${p.x - 35}px, ${p.y - 35}px)`;
      this.el.torch.style.setProperty('--mx', p.x + 'px');
      this.el.torch.style.setProperty('--my', p.y + 'px');
    });
  }

  // после кат-сцены камера возвращается на место, чтобы точки совпадали с декорацией
  resetCam() {
    const c = this.cinema.camState || {};
    if (!c.x && !c.y && (c.zoom ?? 1) === 1 && !c.rot) return;
    this.cinema.el.cam.style.transition = 'transform .5s ease-out';
    this.cinema.el.cam.querySelectorAll('[data-depth]').forEach(l => (l.style.transition = 'transform .5s ease-out'));
    this.cinema.setCam({ x: 0, y: 0, zoom: 1 });
  }

  async go(id) {
    const loc = this.locations[id];
    if (!loc) return;
    this.dropHeld();
    this.here = id;
    this.state.player.location = id;
    this.busy = true;
    await this.cinema.curtain('close', 900);
    this.cinema.hideLine();
    this.rollRandom(loc);
    this.stage.classList.toggle('cellar', !!loc.dark);
    this.cinema.showSet({ name: loc.set, cam: { x: 0, y: 0, zoom: 1 } });
    this.cinema.el.cam.querySelectorAll('[data-depth]').forEach(l => (l.style.transition = 'transform .6s ease-out'));
    this.el.hot.style.transform = '';
    this.cinema.hideActors();
    this.cinema.el.snow.classList.toggle('on', !!loc.snow);
    this.render();
    this.el.hot.classList.remove('off');
    this.el.hud.classList.remove('off');
    this.onLocation(id);
    await this.cinema.curtain('open', 1100);
    this.busy = false;
    if (loc.enter && !this.state.player.seen?.[id]) {
      this.state.player.seen = { ...(this.state.player.seen || {}), [id]: true };
      await this.play(loc.enter);
    }
  }

  // перерисовать декорацию (например, ключ исчез с крючка у всех)
  refreshSet() {
    if (!this.here || this.busy || this.cinema.playing) return;
    const loc = this.locations[this.here];
    this.cinema.showSet({ name: loc.set, cam: { x: 0, y: 0, zoom: 1 } });
    this.render();
  }

  render() {
    const loc = this.locations[this.here];
    if (!loc) return;
    const st = this.state, p = st.player;
    this.visible = loc.spots.filter(s => evalWhen(s.when, st));
    const banned = this.bannedLoc();
    this.el.hot.innerHTML = this.visible.map((s, i) => {
      const warrant = s.go && s.go === banned;
      const locked = warrant || (s.locked && evalWhen(s.locked, st));
      const label = warrant ? `${s.label}: опечатано ордером` : locked && s.lockedLabel ? s.lockedLabel : s.label;
      const fresh = s.scene && !s.kind && !locked && !p.opened?.[s.scene];
      return `<button class="spot ${s.kind || ''}${locked ? ' locked' : ''}${fresh ? ' fresh' : ''}${s.lbl ? ' ' + s.lbl : `${s.y < 300 ? ' lb-in' : ''}${s.x < 220 ? ' lb-l' : s.x + s.w > 1700 ? ' lb-r' : ''}`}" data-i="${i}" style="left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px"><span>${esc(fill(label, st))}</span></button>`;
    }).join('');
    this.el.hot.querySelectorAll('.spot').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      this.use(this.visible[Number(b.dataset.i)]);
    }));
    this.el.sign.querySelector('small').textContent = loc.act || '';
    this.el.sign.querySelector('b').textContent = loc.title;

    const shards = Math.min(CANDLES, p.shards || 0);
    this.el.candles.innerHTML = candelabra(CANDLES, shards) + `<div class="lbl">осколки Звезды: ${shards} из ${CANDLES}</div>`;
    if (this.freshShard) { this.el.candles.classList.add('new'); setTimeout(() => this.el.candles.classList.remove('new'), 1600); this.freshShard = false; }

    const items = p.items || [];
    this.el.box.innerHTML = items.length
      ? items.map(it => `<button class="prop${this.held === it ? ' held' : ''}${this.fresh.has(it) ? ' new' : ''}" data-item="${esc(it)}" aria-label="${esc(it)}">${itemIcon(it)}
          <span class="tip"><b>${esc(it)}</b><i>${esc(itemDesc(it))}</i><em>${this.held === it ? 'нажми на предмет на сцене' : 'взять в руку'}</em></span></button>`).join('')
      : '<span class="empty">шкатулка реквизита пуста</span>';
    this.fresh.clear();
    this.el.afer.classList.toggle('calling', !!p.aferCall);
    this.renderQuest();
    this.stage.classList.toggle('candle', (p.items || []).includes('Свеча'));
    this.mail?.render?.(this);
  }

  // случайные гости локации: у каждого игрока свои, бросаем один раз при первом входе
  rollRandom(loc) {
    const r = loc.random;
    const p = this.state.player;
    if (!r || p.rnd?.[r.key]) return;
    const total = r.options.reduce((s, [, w]) => s + w, 0);
    let x = Math.random() * total;
    const pick = (r.options.find(([, w]) => (x -= w) < 0) || r.options[0])[0];
    p.rnd = { ...(p.rnd || {}), [r.key]: pick };
    this.cinema.emit('random', { id: r.key, picked: pick });
  }

  // «Ордер» соперника: место опечатано на время
  bannedLoc() {
    const b = this.state.player.banned;
    return b && b.until > Date.now() ? b.location : null;
  }

  hold(item) {
    this.held = item;
    if (this.lastMove) { const p = this.stagePoint(this.lastMove); this.el.cursor.style.transform = `translate(${p.x - 35}px, ${p.y - 35}px)`; }
    this.stage.classList.add('ex-holding');
    this.el.cursor.innerHTML = itemIcon(item);
    this.cinema.audio?.sfx('pick');
    this.render();
  }

  dropHeld() {
    if (!this.held) return;
    this.held = null;
    this.stage.classList.remove('ex-holding');
    this.render();
  }

  async use(spot) {
    if (this.busy || !spot) return;
    const st = this.state;
    if (this.held) {
      const item = this.held;
      this.dropHeld();
      const scene = spot.uses?.[item];
      this.cinema.emit('use_item', { item, spot: spot.label, ok: !!scene });
      if (scene) return this.play(scene);
      return this.play({ id: 'nope', beats: [{ type: 'line', who: 'afer', mood: 'smug', text: NOPE[Math.floor(Math.random() * NOPE.length)] }] });
    }
    if (spot.go && spot.go === this.bannedLoc()) {
      const b = st.player.banned;
      return this.play({ id: 'warrant', beats: [{ type: 'narr', text: `На двери бумага с печатью: «Опечатано. Подпись: ${b.by}». Осталось ${Math.ceil((b.until - Date.now()) / 1000)} с.` }] });
    }
    if (spot.locked && evalWhen(spot.locked, st) && spot.lockedScene) return this.play(spot.lockedScene);
    if (spot.go) return this.go(spot.go);
    // открытое место больше не мигает звёздочкой «ещё не смотрел»
    if (spot.scene && !st.player.opened?.[spot.scene]) st.player.opened = { ...(st.player.opened || {}), [spot.scene]: true };
    await this.play(spot.scene);
  }

  async play(sceneOrId) {
    const scene = typeof sceneOrId === 'string' ? this.scenes[sceneOrId] : sceneOrId;
    if (!scene || this.busy) return;
    this.busy = true;
    this.el.hot.classList.add('off');
    this.el.hud.classList.add('off');
    this.stage.classList.add('in-scene');
    const next = await this.cinema.play(scene);
    this.cinema.hideLine();
    this.cinema.hideActors();
    this.stage.classList.remove('in-scene');
    this.busy = false;
    if (this.state.player.ended) return; // занавес опущен навсегда
    this.el.hot.classList.remove('off');
    this.el.hud.classList.remove('off');
    if (!next?.location) this.resetCam();
    if (scene.refresh && !next?.location) this.refreshSet(); else this.render();
    if (next?.location) await this.go(next.location);
  }

  // табличка «Личное дело»: текущий шаг линии своей роли
  renderQuest() {
    const p = this.state.player;
    const s = questStatus(p);
    const el = this.el.quest;
    if (!s || !p.questStarted) { el.hidden = true; return; }
    el.hidden = false;
    p.questStep = s.done ? s.total : s.i;
    el.className = 'ex-quest' + (s.done ? ' done' : '') + (s.lost ? ' lost' : '') + (s.ready ? ' ready' : '');
    el.innerHTML = `<small>личное дело <em>${s.done ? 'закрыто' : `${Math.min(s.i + 1, s.total)} из ${s.total}`}</em></small><b>${esc(s.q.title)}</b><i>${esc(s.text || '')}</i>`;
    const key = `${s.i}|${s.done}|${s.lost}`;
    if (this.questKey && this.questKey !== key) { void el.offsetWidth; el.classList.add('new'); this.cinema.audio?.sfx(s.done ? 'chime' : 'page'); }
    this.questKey = key;
  }

  openQuest() {
    if (this.busy) return;
    this.dropHeld();
    const p = this.state.player;
    const { root, close } = this.paper(questPaper(p));
    root.classList.add('quest-paper');
    root.querySelector('.qs-finale')?.addEventListener('click', e => {
      e.stopPropagation();
      close();
      this.play(QUESTS[p.roleId].finale);
    });
  }

  talkAfer() {
    this.dropHeld();
    this.state.player.aferCall = false;
    return this.play('afer_hub');
  }

  // телеграмма сверху: события мира, письма, вмешательства ведущей
  telegram(head, text, ms = 6500) {
    const t = this.el.telegram;
    t.querySelector('b').textContent = head;
    t.querySelector('span').textContent = text;
    t.classList.add('on');
    this.cinema.audio?.sfx('page');
    clearTimeout(this.tgTimer);
    this.tgTimer = setTimeout(() => t.classList.remove('on'), ms);
  }

  // лист бумаги поверх сцены (почта, записки)
  paper(html, onClose) {
    const m = this.el.modal;
    m.innerHTML = `<div class="paper"><button class="close" aria-label="Закрыть">✕</button>${html}</div>`;
    m.classList.add('on');
    let closed = false;
    const close = () => { m.classList.remove('on'); if (!closed) { closed = true; onClose?.(); } };
    m.querySelector('.close').onclick = e => { e.stopPropagation(); close(); };
    m.onclick = e => { if (e.target === m) close(); };
    return { root: m.querySelector('.paper'), close };
  }
}
