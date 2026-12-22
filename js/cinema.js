// Cinema: движок представления «Украденной Звезды».
// Сцена = массив битов (beats), они идут по очереди. У любого бита может быть when: "player.motive == 'star'".
// Переменные сюжета: state = { player:{...}, world:{...} }. Все решения уходят в onEvent → журнал сюжета на сервере.
import { TRIALS } from './trials.js';
import { frameSVG, tarotGlyph } from './frame.js';

const SVGNS = 'http://www.w3.org/2000/svg';

export function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
export function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]] ??= {};
  o[keys.at(-1)] = value;
}

// Условия: сравнения, && и ||, отрицание через !
export function evalWhen(expr, state) {
  if (!expr) return true;
  return expr.split('||').some(orPart =>
    orPart.split('&&').every(part => {
      const t = part.trim();
      // has('Предмет') — предмет в шкатулке; secret('Предмет') — секрет мира у игрока
      const fn = t.match(/^(!?)(has|secret)\(['"](.+)['"]\)$/u);
      if (fn) {
        const p = state.player || {};
        const v = fn[2] === 'has' ? (p.items || []).includes(fn[3]) : !!p.secrets?.[fn[3]];
        return fn[1] ? !v : v;
      }
      const m = t.match(/^(!?)([\p{L}\p{N}_.]+)\s*(==|!=|>=|<=|>|<)?\s*(.*)$/u);
      if (!m) return false;
      const [, neg, path, op, rawRight] = m;
      const left = getPath(state, path);
      if (!op) return neg ? !left : !!left;
      let right = rawRight.trim();
      if (/^'.*'$|^".*"$/.test(right)) right = right.slice(1, -1);
      else if (right === 'true' || right === 'false') right = right === 'true';
      else if (right === 'null') right = null;
      else if (!isNaN(Number(right))) right = Number(right);
      else right = getPath(state, right);
      const l = left ?? (typeof right === 'number' ? 0 : left);
      switch (op) {
        case '==': return l == right;
        case '!=': return l != right;
        case '>=': return l >= right;
        case '<=': return l <= right;
        case '>': return l > right;
        case '<': return l < right;
      }
      return false;
    })
  );
}

export function fill(text, state) {
  return String(text).replace(/\{([\p{L}\p{N}_.]+)\}/gu, (_, p) => {
    const v = getPath(state, p);
    return v == null ? '' : String(v);
  });
}

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const wait = ms => new Promise(r => setTimeout(r, ms));
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

// Ремарки к репликам по эмоции персонажа — как в тексте пьесы
const REMARKS = {
  smug: 'с ухмылкой', shock: 'в ужасе', angry: 'сквозь зубы', think: 'прищурившись',
  soft: 'тепло', wave: 'машет рукой', fly: 'спускаясь на ниточках',
};

export class Cinema {
  constructor(root, { state, onEvent = () => {}, audio, actors = {}, sets = {}, claim = null }) {
    this.root = root;
    this.state = state;
    this.onEvent = onEvent;
    this.audio = audio;
    this.actorDefs = actors;
    this.setDefs = sets;
    this.claimFn = claim;
    this.skipping = false;
    this.build();
  }

  build() {
    this.root.innerHTML = `
      <div class="cn-stage">
        <div class="cn-world"><div class="cn-cam"></div></div>
        <div class="cn-fog"><i></i><i></i><i></i></div>
        <div class="cn-actors"></div>
        <div class="cn-fx"><div class="cn-snow"></div><div class="cn-flash"></div><div class="cn-fade"></div></div>
        <div class="cn-light"></div>
        <div class="cn-title"></div>
        <div class="cn-narr"><div class="cn-narr-text"></div></div>
        <div class="cn-line"><div class="cn-who"><b></b><em></em></div><div class="cn-text"></div></div>
        <div class="cn-choice"><div class="cn-choice-q"></div><div class="cn-cards"></div><div class="cn-fuse"><i></i></div></div>
        <div class="cn-trial"></div>
        <div class="cn-frame">${frameSVG()}</div>
        <div class="cn-curtain"><i class="l"></i><i class="r"></i></div>
        <div class="cn-grain"></div>
        <div class="cn-skip">${matchMedia('(pointer: coarse)').matches ? 'держи палец — пропустить' : 'держи Esc — пропустить'}</div>
      </div>`;
    const q = s => this.root.querySelector(s);
    this.el = {
      stage: q('.cn-stage'), cam: q('.cn-cam'), actors: q('.cn-actors'), snow: q('.cn-snow'),
      flash: q('.cn-flash'), fade: q('.cn-fade'), title: q('.cn-title'), curtain: q('.cn-curtain'),
      narr: q('.cn-narr'), narrText: q('.cn-narr-text'), line: q('.cn-line'), who: q('.cn-who b'), remark: q('.cn-who em'),
      text: q('.cn-text'), choice: q('.cn-choice'), choiceQ: q('.cn-choice-q'), cards: q('.cn-cards'), fuse: q('.cn-fuse'),
      skip: q('.cn-skip'), frame: q('.cn-frame'), trial: q('.cn-trial'),
    };
    this.actorEls = {};
    this.fit();
    addEventListener('resize', () => this.fit());
    window.visualViewport?.addEventListener('resize', () => this.fit());
    addEventListener('orientationchange', () => setTimeout(() => this.fit(), 300));
    requestAnimationFrame(() => this.fit());
    this.makeSnow(80);

    this.advanceResolvers = [];
    this.advance = () => { const r = this.advanceResolvers.shift(); if (r) r(); };
    this.el.stage.addEventListener('click', e => {
      if (e.target.closest('.cn-choice, .cn-trial, .ex-hud, .spot, .ex-box, .ex-afer, .ex-modal, .ex-sign')) return;
      this.advance();
    });
    let escTimer = null;
    addEventListener('keydown', e => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); this.advance(); }
      if (e.code === 'Escape' && !escTimer) {
        this.el.skip.classList.add('on');
        escTimer = setTimeout(() => this.skip(), 900);
      }
    });
    addEventListener('keyup', e => {
      if (e.code === 'Escape') { clearTimeout(escTimer); escTimer = null; this.el.skip.classList.remove('on'); }
    });
    // на телефоне: долгое касание сцены пропускает реплики, как долгий Esc
    let holdTimer = null;
    const holdEnd = () => { clearTimeout(holdTimer); holdTimer = null; if (!escTimer) this.el.skip.classList.remove('on'); };
    this.el.stage.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || !this.playing) return;
      if (e.target.closest('.cn-choice, .cn-trial, .ex-hud, .spot, .ex-box, .ex-modal')) return;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => { this.el.skip.classList.add('on'); holdTimer = setTimeout(() => this.skip(), 700); }, 350);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => this.el.stage.addEventListener(t, holdEnd));
    this.el.stage.addEventListener('contextmenu', e => { if (matchMedia('(pointer: coarse)').matches) e.preventDefault(); });
  }

  fit() {
    const g = this.root.getBoundingClientRect();
    const w = g.width || innerWidth, h = g.height || innerHeight;
    const s = Math.min(w / 1920, h / 1080);
    this.el.stage.style.transform = `translate(-50%,-50%) scale(${s})`;
    this.scale = s;
  }

  makeSnow(n) {
    let html = '';
    for (let i = 0; i < n; i++) {
      const size = 2 + Math.random() * 6;
      html += `<i style="left:${Math.random() * 100}%;width:${size}px;height:${size}px;` +
        `animation-duration:${7 + Math.random() * 11}s;animation-delay:${-Math.random() * 18}s;` +
        `opacity:${0.25 + Math.random() * 0.6}"></i>`;
    }
    this.el.snow.innerHTML = html;
  }

  emit(type, data = {}) {
    this.onEvent({ type, at: Date.now(), scene: this.sceneId, data, state: structuredClone(this.state) });
  }

  waitAdvance(autoMs) {
    if (this.skipping) return Promise.resolve();
    return new Promise(res => {
      let done = false;
      const finish = () => { if (!done) { done = true; res(); } };
      this.advanceResolvers.push(finish);
      if (autoMs) setTimeout(finish, autoMs);
    });
  }

  skip() {
    if (this.choosing) return;
    this.skipping = true;
    this.audio?.stopVoice();
    this.advanceResolvers.splice(0).forEach(r => r());
  }

  async play(scene) {
    const prevScene = this.sceneId;
    this.sceneId = scene.id;
    this.skipping = false;
    const labels = {};
    scene.beats.forEach((b, i) => { if (b.label) labels[b.label] = i; });
    this.emit('scene_start');
    this.exitTo = null;
    this.playing = true;
    let i = 0;
    while (i < scene.beats.length) {
      const b = scene.beats[i];
      i++;
      if (!evalWhen(b.when, this.state)) continue;
      const jump = await this.run(b);
      if (jump === '__end') break;
      if (jump && labels[jump] != null) i = labels[jump];
    }
    this.hideLine();
    this.playing = false;
    this.skipping = false;
    this.emit('scene_end');
    const out = this.exitTo ? { location: this.exitTo } : null;
    this.sceneId = prevScene;
    return out;
  }

  async run(b) {
    const S = this.skipping;
    switch (b.type) {
      case 'set':
        for (const [k, v] of Object.entries(b.vars)) setPath(this.state, k, v);
        this.emit('set', b.vars);
        return;
      case 'add':
        for (const [k, v] of Object.entries(b.vars)) setPath(this.state, k, (getPath(this.state, k) || 0) + v);
        this.emit('set', b.vars);
        return;
      case 'goto': return b.to;
      case 'end': return '__end';
      case 'location': this.exitTo = b.to; return '__end';
      case 'give': {
        const items = this.state.player.items ||= [];
        if (!items.includes(b.item)) items.push(b.item);
        this.emit('give', { item: b.item });
        this.onItems?.('give', b.item);
        if (!S) this.audio?.sfx('sparkle');
        return;
      }
      case 'take': {
        const items = this.state.player.items ||= [];
        const k = items.indexOf(b.item);
        if (k >= 0) items.splice(k, 1);
        this.emit('take', { item: b.item });
        this.onItems?.('take', b.item);
        return;
      }
      case 'shard': {
        this.state.player.shards = (this.state.player.shards || 0) + (b.n || 1);
        this.emit('shard', { n: b.n || 1, why: b.why });
        this.onItems?.('shard', b.n || 1);
        if (!S) this.audio?.sfx('chime');
        return;
      }
      case 'claim': {
        // секрет мира: достаётся первому, кто успел (проверяет сервер)
        const r = this.claimFn ? await this.claimFn(b.item) : { ok: true };
        this.emit('claim', { item: b.item, ok: r.ok, by: r.by || null });
        if (r.ok) { setPath(this.state, `player.secrets.${b.item}`, true); return b.ok; }
        setPath(this.state, `world.takenBy.${b.item}`, r.by || 'кто-то');
        return b.taken;
      }
      case 'random': {
        // случайная развилка: у каждого игрока своя
        const opts = b.options.filter(o => evalWhen(o.when, this.state));
        const total = opts.reduce((s, o) => s + (o.weight ?? 1), 0);
        let r = Math.random() * total;
        const o = opts.find(x => (r -= (x.weight ?? 1)) < 0) || opts[0];
        this.emit('random', { id: b.id, picked: o?.goto });
        return o?.goto;
      }
      case 'wait': if (!S) await wait(b.ms); return;
      case 'set_scene': return this.showSet(b);
      case 'cam': return this.camera(b);
      case 'actor': return this.actor(b);
      case 'sfx': if (!S) this.audio?.sfx(b.name); return;
      case 'music': this.audio?.music(b.name); return;
      case 'fade': return this.fade(b);
      case 'curtain': return this.curtain(b.to, b.ms);
      case 'flash':
        if (!S) { this.el.flash.classList.remove('go'); void this.el.flash.offsetWidth; this.el.flash.classList.add('go'); await wait(b.ms || 500); }
        return;
      case 'snow': this.el.snow.classList.toggle('on', b.on); return;
      case 'title': return this.title(b);
      case 'narr': return this.narr(b);
      case 'line': return this.line(b);
      case 'choice': return this.choice(b);
      case 'call': return b.fn?.(this);
      case 'telegram': this.onTelegram?.(fill(b.head || 'ТЕЛЕГРАММА', this.state), fill(b.text, this.state)); return;
      case 'emit': this.emit(b.event, b.data || {}); return;
      case 'trial': return this.trial(b);
      case 'paper': return this.onPaper?.(fill(b.html, this.state));
    }
  }

  showSet(b) {
    const def = this.setDefs[b.name];
    this.el.cam.innerHTML = '';
    if (def) this.el.cam.appendChild(def(this.state));
    this.el.stage.dataset.set = b.name;
    this.el.cam.style.transition = 'none';
    this.el.cam.querySelectorAll('[data-depth]').forEach(l => (l.style.transition = 'none'));
    this.setCam(b.cam || { x: 0, y: 0, zoom: 1 });
    void this.el.cam.offsetWidth;
  }

  setCam({ x = 0, y = 0, zoom = 1, rot = 0 }) {
    this.camState = { x, y, zoom, rot };
    this.el.cam.querySelectorAll('[data-depth]').forEach(l => {
      const d = Number(l.dataset.depth);
      l.style.transform = `translate(${-x * d}px, ${-y * d}px)`;
    });
    this.el.cam.style.transform = `scale(${zoom}) rotate(${rot}deg)`;
  }

  async camera(b) {
    const ms = this.skipping ? 0 : (b.ms ?? 2000);
    const ease = b.ease || 'cubic-bezier(.45,.05,.25,1)';
    this.el.cam.style.transition = `transform ${ms}ms ${ease}`;
    this.el.cam.querySelectorAll('[data-depth]').forEach(l => (l.style.transition = `transform ${ms}ms ${ease}`));
    this.setCam({ ...this.camState, ...b.to });
    if (b.shake && !this.skipping) {
      this.el.stage.classList.add('shake');
      setTimeout(() => this.el.stage.classList.remove('shake'), 600);
    }
    if (!b.async) await wait(ms);
  }

  actor(b) {
    let el = this.actorEls[b.id];
    if (!el) {
      const def = this.actorDefs[b.id];
      if (!def) return;
      el = document.createElement('div');
      el.className = 'cn-actor ' + b.id;
      el.innerHTML = def.html;
      this.el.actors.appendChild(el);
      this.actorEls[b.id] = el;
    }
    const ms = this.skipping ? 0 : (b.ms ?? 900);
    el.style.transition = `transform ${ms}ms cubic-bezier(.3,.1,.2,1), opacity ${ms}ms, filter ${ms}ms`;
    if (b.at) { el.style.setProperty('--x', b.at.x + 'px'); el.style.setProperty('--y', (b.at.y ?? 0) + 'px'); }
    if (b.scale) el.style.setProperty('--s', b.scale);
    if (b.flip != null) el.style.setProperty('--flip', b.flip ? -1 : 1);
    if (b.mood) this.setMood(b.id, b.mood);
    if (b.show === true) el.classList.add('on');
    if (b.show === false) el.classList.remove('on');
    if (b.float != null) el.classList.toggle('float', b.float);
    if (!b.async && !this.skipping) return wait(ms);
  }

  setMood(id, mood) {
    const el = this.actorEls[id];
    const def = this.actorDefs[id];
    if (!el) return;
    el.dataset.mood = mood;
    const src = def?.moods?.[mood];
    const img = el.querySelector('img');
    if (src && img && !img.src.endsWith(src)) img.src = src;
  }

  hideActors() {
    Object.values(this.actorEls).forEach(a => a.classList.remove('on', 'talk'));
  }

  async fade(b) {
    const ms = this.skipping ? 0 : (b.ms ?? 1000);
    this.el.fade.style.transition = `opacity ${ms}ms`;
    this.el.fade.style.background = b.color || '#030204';
    this.el.fade.style.opacity = b.to;
    await wait(ms);
  }

  // Занавес: между сценами всегда через него
  async curtain(to, ms) {
    const t = this.skipping ? 0 : (ms ?? 1300);
    this.el.curtain.style.setProperty('--t', t + 'ms');
    this.el.curtain.classList.toggle('closed', to === 'close');
    if (t) this.audio?.sfx(to === 'close' ? 'curtain' : 'curtainOpen');
    await wait(t);
  }

  async title(b) {
    this.hideLine();
    this.el.title.innerHTML = `<div class="cn-card-title">
      <small>${esc(b.over || '')}</small><h1>${esc(fill(b.text, this.state))}</h1><span>${esc(b.under || '')}</span></div>`;
    this.el.title.classList.add('on');
    if (!this.skipping) this.audio?.sfx(b.sfx || 'chime');
    await this.waitAdvance(b.hold ?? 4200);
    this.el.title.classList.remove('on');
    if (!this.skipping) await wait(900);
  }

  async typeInto(el, text, speed = 32) {
    el.textContent = '';
    if (this.skipping) { el.textContent = text; return; }
    let skipped = false;
    const stop = () => { skipped = true; };
    this.advanceResolvers.unshift(stop);
    // буквы проявляются по одной, как чернила
    const frag = document.createDocumentFragment();
    const spans = [...text].map(ch => { const s = document.createElement('span'); s.textContent = ch; frag.appendChild(s); return s; });
    el.appendChild(frag);
    for (let i = 0; i < spans.length && !skipped; i++) {
      spans[i].className = 'in';
      await wait(/[.,!?…—:]/.test(spans[i].textContent) ? speed * 6 : speed);
    }
    el.textContent = text;
    const idx = this.advanceResolvers.indexOf(stop);
    if (idx >= 0) this.advanceResolvers.splice(idx, 1);
  }

  async narr(b) {
    this.el.line.classList.remove('on');
    const text = fill(b.text, this.state);
    this.el.narr.classList.add('on');
    this.audio?.voice(b.voice);
    await this.typeInto(this.el.narrText, text, b.speed || 36);
    this.emit('line', { who: 'narrator', text });
    await this.waitAdvance(b.auto);
    this.audio?.stopVoice();
    if (b.keep !== true) { this.el.narr.classList.remove('on'); if (!this.skipping) await wait(300); }
  }

  hideLine() {
    this.el.line.classList.remove('on');
    this.el.narr.classList.remove('on');
  }

  async line(b) {
    this.el.narr.classList.remove('on');
    const def = this.actorDefs[b.who] || { name: b.who };
    const text = fill(b.text, this.state);
    if (b.mood) this.setMood(b.who, b.mood);
    const actor = this.actorEls[b.who];
    const mood = b.mood || actor?.dataset.mood;
    this.el.who.textContent = fill(b.name || def.name, this.state);
    this.el.remark.textContent = b.remark || REMARKS[mood] || '';
    this.el.line.dataset.who = b.who;
    this.el.line.classList.add('on');
    Object.values(this.actorEls).forEach(a => a.classList.remove('talk'));
    actor?.classList.add('talk');
    const hasVoice = this.audio?.voice(b.voice);
    if (!hasVoice && !this.skipping) this.audio?.mumble(text.length, def.pitch || 1);
    await this.typeInto(this.el.text, text, b.speed || 28);
    this.audio?.stopMumble();
    this.emit('line', { who: b.who, text });
    await this.waitAdvance(b.auto);
    this.audio?.stopVoice();
    actor?.classList.remove('talk');
  }

  // Испытание: мини-игра на сцене. Пропустить нельзя, результат уходит в журнал.
  async trial(b) {
    const fn = TRIALS[b.game];
    if (!fn) return;
    this.skipping = false;
    this.choosing = true;
    this.hideLine();
    let r;
    try { r = await fn(this, b); } finally { this.choosing = false; }
    this.emit('trial', { game: b.game, ok: r.ok, ...r.data });
    if (b.onResult) await b.onResult(this, r);
    return r.ok ? b.ok : b.fail;
  }

  // Выбор — расклад карт Таро. Чат выбирает карту.
  choice(b) {
    // таймер выбора не длиннее 20 с: вся игра укладывается в 10–15 минут
    b = b.timer ? { ...b, timer: Math.min(b.timer, 20000) } : b;
    this.skipping = false;
    this.choosing = true;
    this.el.line.classList.add('dim');
    return new Promise(res => {
      let opts = b.options.filter(o => evalWhen(o.when, this.state));
      const seen = new Set();
      opts = opts.filter(o => { const k = o.id ?? o.text; if (seen.has(k)) return false; seen.add(k); return true; });
      this.el.choiceQ.textContent = b.prompt ? fill(b.prompt, this.state) : '';
      const n = opts.length;
      this.el.cards.innerHTML = opts.map((o, i) => {
        const tilt = (i - (n - 1) / 2) * 4;
        return `<button class="tarot${o.special ? ' special' : ''}" data-i="${i}" style="--tilt:${tilt}deg;--d:${i * 110}ms">
          <span class="num">${ROMAN[i]}</span>
          <span class="glyph">${tarotGlyph(o.glyph || ['star', 'eye', 'moon', 'key', 'hand', 'skull'][i % 6])}</span>
          <span class="txt">${esc(fill(o.text, this.state))}</span>
          <span class="key">${i + 1}</span>
        </button>`;
      }).join('');
      this.el.choice.classList.add('on');
      this.el.fuse.classList.toggle('on', !!b.timer);
      this.el.fuse.style.setProperty('--t', (b.timer || 0) + 'ms');
      this.audio?.sfx('cards');
      let timeout = null;
      const pick = i => {
        clearTimeout(timeout);
        removeEventListener('keydown', onKey);
        if (!this.choosing) return;
        this.choosing = false;
        const o = opts[i];
        this.el.cards.children[i]?.classList.add('picked');
        this.el.choice.classList.add('chosen');
        this.audio?.sfx('pick');
        if (o.set) for (const [k, v] of Object.entries(o.set)) setPath(this.state, k, v);
        if (o.add) for (const [k, v] of Object.entries(o.add)) setPath(this.state, k, (getPath(this.state, k) || 0) + v);
        this.emit('choice', { id: b.id, prompt: this.el.choiceQ.textContent, picked: o.id ?? i, text: fill(o.text, this.state), set: o.set || null, add: o.add || null, forced: !!this.forcedNow,
          options: opts.map((x, k) => ({ id: x.id ?? k, text: fill(x.text, this.state) })) });
        this.forcedNow = false;
        setTimeout(() => {
          this.el.choice.classList.remove('on', 'chosen');
          this.el.line.classList.remove('dim');
          res(o.goto);
        }, 800);
      };
      const onKey = e => { const k = Number(e.key); if (k >= 1 && k <= n) pick(k - 1); };
      addEventListener('keydown', onKey);
      this.el.cards.querySelectorAll('.tarot').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); pick(Number(btn.dataset.i)); }));
      // «Гирлянда на шее»: следующий выбор за игрока делает случай
      if (this.state.player.garland) {
        this.state.player.garland = false;
        this.forcedNow = true;
        this.el.choice.classList.add('cursed');
        setTimeout(() => { this.el.choice.classList.remove('cursed'); pick(Math.floor(Math.random() * n)); }, 2200);
      } else if (b.timer) timeout = setTimeout(() => pick(b.defaultIndex ?? 0), b.timer);
    });
  }
}

export function svg(tag, attrs = {}, children = []) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of [].concat(children)) if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}
