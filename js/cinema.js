// Cinema: движок кат-сцен «Украденной Звезды».
// Сцена = массив битов (beats). Каждый бит выполняется по очереди.
// Переменные сюжета лежат в state: { player:{...}, world:{...}, rel:{...} }.
// Любой бит может иметь when: "player.motive == 'star'" — тогда он выполняется только при условии.
// Все решения и важные шаги отправляются в onEvent(event) — туда подключается сервер (story_events).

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

// Условия вида: "player.motive == 'star' && world.shards >= 3". Только сравнения и && / ||.
export function evalWhen(expr, state) {
  if (!expr) return true;
  return expr.split('||').some(orPart =>
    orPart.split('&&').every(part => {
      const m = part.trim().match(/^(!?)([\w.]+)\s*(==|!=|>=|<=|>|<)?\s*(.*)$/);
      if (!m) return false;
      const [, neg, path, op, rawRight] = m;
      const left = getPath(state, path);
      if (!op) return neg ? !left : !!left;
      let right = rawRight.trim();
      if (/^'.*'$|^".*"$/.test(right)) right = right.slice(1, -1);
      else if (right === 'true' || right === 'false') right = right === 'true';
      else if (!isNaN(Number(right))) right = Number(right);
      else right = getPath(state, right);
      switch (op) {
        case '==': return left == right;
        case '!=': return left != right;
        case '>=': return left >= right;
        case '<=': return left <= right;
        case '>': return left > right;
        case '<': return left < right;
      }
      return false;
    })
  );
}

export function fill(text, state) {
  return text.replace(/\{([\w.]+)\}/g, (_, p) => {
    const v = getPath(state, p);
    return v == null ? '' : String(v);
  });
}

const wait = ms => new Promise(r => setTimeout(r, ms));

export class Cinema {
  constructor(root, { state, onEvent = () => {}, audio, actors = {}, sets = {}, claim = null }) {
    this.claimFn = claim;
    this.root = root;
    this.state = state;
    this.onEvent = onEvent;
    this.audio = audio;
    this.actorDefs = actors;
    this.setDefs = sets;
    this.skipping = false;
    this.labels = {};
    this.build();
  }

  build() {
    this.root.innerHTML = `
      <div class="cn-stage">
        <div class="cn-world"><div class="cn-cam"></div></div>
        <div class="cn-actors"></div>
        <div class="cn-fx"><div class="cn-snow"></div><div class="cn-flash"></div><div class="cn-fade"></div></div>
        <div class="cn-bars"><i></i><i></i></div>
        <div class="cn-title"></div>
        <div class="cn-narr"><div class="cn-narr-text"></div></div>
        <div class="cn-line">
          <div class="cn-portrait"></div>
          <div class="cn-box"><div class="cn-name"></div><div class="cn-text"></div><div class="cn-next">▾</div></div>
        </div>
        <div class="cn-choice"></div>
        <div class="cn-skip">Пропустить: удерживай Esc</div>
      </div>`;
    const q = s => this.root.querySelector(s);
    this.el = {
      stage: q('.cn-stage'), cam: q('.cn-cam'), actors: q('.cn-actors'), snow: q('.cn-snow'),
      flash: q('.cn-flash'), fade: q('.cn-fade'), bars: q('.cn-bars'), title: q('.cn-title'),
      narr: q('.cn-narr'), narrText: q('.cn-narr-text'), line: q('.cn-line'), portrait: q('.cn-portrait'),
      name: q('.cn-name'), text: q('.cn-text'), choice: q('.cn-choice'), skip: q('.cn-skip'),
    };
    this.actorEls = {};
    this.fit();
    addEventListener('resize', () => this.fit());
    this.makeSnow(70);

    // ввод: клик / пробел / Enter — дальше; удерживать Esc — пропуск
    this.advanceResolvers = [];
    const advance = () => { const r = this.advanceResolvers.shift(); if (r) r(); };
    this.el.stage.addEventListener('click', e => { if (!e.target.closest('.cn-choice')) advance(); });
    let escTimer = null;
    addEventListener('keydown', e => {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); advance(); }
      if (e.code === 'Escape' && !escTimer) {
        this.el.skip.classList.add('on');
        escTimer = setTimeout(() => { this.skip(); }, 900);
      }
    });
    addEventListener('keyup', e => {
      if (e.code === 'Escape') { clearTimeout(escTimer); escTimer = null; this.el.skip.classList.remove('on'); }
    });
  }

  fit() {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    this.el.stage.style.transform = `translate(-50%,-50%) scale(${s})`;
  }

  makeSnow(n) {
    let html = '';
    for (let i = 0; i < n; i++) {
      const size = 2 + Math.random() * 5;
      html += `<i style="left:${Math.random() * 100}%;width:${size}px;height:${size}px;` +
        `animation-duration:${6 + Math.random() * 10}s;animation-delay:${-Math.random() * 16}s;` +
        `opacity:${0.35 + Math.random() * 0.6}"></i>`;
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
    this.skipping = true;
    this.audio?.stopVoice();
    this.advanceResolvers.splice(0).forEach(r => r());
  }

  async play(scene) {
    this.sceneId = scene.id;
    this.skipping = false;
    this.labels = {};
    scene.beats.forEach((b, i) => { if (b.label) this.labels[b.label] = i; });
    this.emit('scene_start');
    this.exitTo = null;
    let i = 0;
    while (i < scene.beats.length) {
      const b = scene.beats[i];
      i++;
      if (!evalWhen(b.when, this.state)) continue;
      // во время пропуска выборы всё равно задаются игроку: решения нельзя пропустить
      const jump = await this.run(b);
      if (jump === '__end') break;
      if (jump && this.labels[jump] != null) i = this.labels[jump];
      if (b.type === 'choice') this.skipping = false;
    }
    this.hideLine();
    this.emit('scene_end');
    return this.exitTo ? { location: this.exitTo } : null;
  }

  async run(b) {
    const S = this.skipping;
    switch (b.type) {
      case 'set': {
        for (const [k, v] of Object.entries(b.vars)) setPath(this.state, k, v);
        this.emit('set', b.vars);
        return;
      }
      case 'add': {
        for (const [k, v] of Object.entries(b.vars)) setPath(this.state, k, (getPath(this.state, k) || 0) + v);
        this.emit('set', b.vars);
        return;
      }
      case 'goto': return b.to;
      case 'end': return '__end';
      case 'location': this.exitTo = b.to; return '__end';
      case 'give': {
        const items = this.state.player.items ||= [];
        if (!items.includes(b.item)) items.push(b.item);
        this.emit('give', { item: b.item });
        if (!S) this.audio?.sfx('sparkle');
        return;
      }
      case 'shard': {
        this.state.player.shards = (this.state.player.shards || 0) + (b.n || 1);
        this.emit('shard', { n: b.n || 1, why: b.why });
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
      case 'wait': if (!S) await wait(b.ms); return;
      case 'set_scene': return this.showSet(b);
      case 'cam': return this.camera(b);
      case 'actor': return this.actor(b);
      case 'sfx': if (!S) this.audio?.sfx(b.name); return;
      case 'music': this.audio?.music(b.name); return;
      case 'bars': this.el.bars.classList.toggle('on', b.on); if (!S) await wait(600); return;
      case 'fade': return this.fade(b);
      case 'flash': if (!S) { this.el.flash.classList.remove('go'); void this.el.flash.offsetWidth; this.el.flash.classList.add('go'); await wait(b.ms || 500); } return;
      case 'snow': this.el.snow.classList.toggle('on', b.on); return;
      case 'title': return this.title(b);
      case 'narr': return this.narr(b);
      case 'line': return this.line(b);
      case 'choice': return this.choice(b);
      case 'call': return b.fn?.(this);
    }
  }

  showSet(b) {
    const def = this.setDefs[b.name];
    this.el.cam.innerHTML = '';
    if (def) this.el.cam.appendChild(def(this.state));
    this.el.cam.style.transition = 'none';
    this.setCam(b.cam || { x: 0, y: 0, zoom: 1 });
    void this.el.cam.offsetWidth;
  }

  setCam({ x = 0, y = 0, zoom = 1, rot = 0 }) {
    this.camState = { x, y, zoom, rot };
    // параллакс: слои с data-depth двигаются медленнее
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
      el = document.createElement('div');
      el.className = 'cn-actor';
      el.innerHTML = def.html;
      this.el.actors.appendChild(el);
      this.actorEls[b.id] = el;
    }
    const ms = this.skipping ? 0 : (b.ms ?? 900);
    el.style.transition = `transform ${ms}ms cubic-bezier(.3,.1,.2,1), opacity ${ms}ms, filter ${ms}ms`;
    if (b.at) el.style.setProperty('--x', b.at.x + 'px'), el.style.setProperty('--y', (b.at.y ?? 0) + 'px');
    if (b.scale) el.style.setProperty('--s', b.scale);
    if (b.flip != null) el.style.setProperty('--flip', b.flip ? -1 : 1);
    if (b.mood) this.setMood(b.id, b.mood);
    if (b.show === true) { el.classList.add('on'); }
    if (b.show === false) { el.classList.remove('on'); }
    if (b.float != null) el.classList.toggle('float', b.float);
    if (!b.async && !this.skipping) return wait(ms);
  }

  // эмоция персонажа: меняет спрайт, если у него есть набор эмоций
  setMood(id, mood) {
    const el = this.actorEls[id];
    const def = this.actorDefs[id];
    if (!el) return;
    el.dataset.mood = mood;
    const src = def?.moods?.[mood];
    const img = el.querySelector('img');
    if (src && img && !img.src.endsWith(src)) img.src = src;
  }

  async fade(b) {
    const ms = this.skipping ? 0 : (b.ms ?? 1000);
    this.el.fade.style.transition = `opacity ${ms}ms`;
    this.el.fade.style.background = b.color || '#05080c';
    this.el.fade.style.opacity = b.to;
    await wait(ms);
  }

  async title(b) {
    this.hideLine();
    this.el.title.innerHTML = `<div class="cn-title-card"><small>${b.over || ''}</small><h1>${fill(b.text, this.state)}</h1><span>${b.under || ''}</span></div>`;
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
    for (let i = 0; i < text.length && !skipped; i++) {
      el.textContent = text.slice(0, i + 1);
      const ch = text[i];
      await wait(/[.,!?…—:]/.test(ch) ? speed * 6 : speed);
    }
    el.textContent = text;
    const idx = this.advanceResolvers.indexOf(stop);
    if (idx >= 0) this.advanceResolvers.splice(idx, 1);
  }

  async narr(b) {
    this.hideLine();
    const text = fill(b.text, this.state);
    this.el.narr.classList.add('on');
    this.audio?.voice(b.voice, { narrator: true });
    await this.typeInto(this.el.narrText, text, b.speed || 38);
    this.emit('line', { who: 'narrator', text });
    await this.waitAdvance(b.auto);
    this.audio?.stopVoice();
    if (b.keep !== true) { this.el.narr.classList.remove('on'); if (!this.skipping) await wait(350); }
  }

  hideLine() {
    this.el.line.classList.remove('on');
    this.el.narr.classList.remove('on');
  }

  async line(b) {
    this.el.narr.classList.remove('on');
    const def = this.actorDefs[b.who] || { name: b.who };
    const text = fill(b.text, this.state);
    this.el.name.textContent = fill(b.name || def.name, this.state);
    if (b.mood) this.setMood(b.who, b.mood);
    const mood = this.actorEls[b.who]?.dataset.mood;
    const face = def.moods?.[mood] || def.portrait;
    this.el.portrait.innerHTML = face ? `<img src="${face}" alt="">` : '';
    this.el.line.dataset.who = b.who;
    this.el.line.classList.toggle('noportrait', !face);
    this.el.line.classList.add('on');
    Object.values(this.actorEls).forEach(a => a.classList.remove('talk'));
    this.actorEls[b.who]?.classList.add('talk');
    // живая озвучка, если файл записан; иначе «бормотание» под печать текста
    const hasVoice = this.audio?.voice(b.voice);
    if (!hasVoice && !this.skipping) this.audio?.mumble(text.length, def.pitch || 1);
    await this.typeInto(this.el.text, text, b.speed || 30);
    this.audio?.stopMumble();
    this.emit('line', { who: b.who, text });
    await this.waitAdvance(b.auto);
    this.audio?.stopVoice();
    this.actorEls[b.who]?.classList.remove('talk');
  }

  choice(b) {
    this.skipping = false;
    return new Promise(res => {
      const opts = b.options.filter(o => evalWhen(o.when, this.state));
      this.el.choice.innerHTML =
        (b.prompt ? `<div class="cn-choice-q">${fill(b.prompt, this.state)}</div>` : '') +
        opts.map((o, i) => `<button data-i="${i}"><b>${i + 1}</b>${fill(o.text, this.state)}</button>`).join('');
      this.el.choice.classList.add('on');
      if (b.timer) this.el.choice.insertAdjacentHTML('beforeend', `<div class="cn-timer" style="animation-duration:${b.timer}ms"></div>`);
      let timeout = null;
      const pick = i => {
        clearTimeout(timeout);
        removeEventListener('keydown', onKey);
        const o = opts[i];
        this.el.choice.classList.remove('on');
        this.audio?.sfx('pick');
        if (o.set) for (const [k, v] of Object.entries(o.set)) setPath(this.state, k, v);
        if (o.add) for (const [k, v] of Object.entries(o.add)) setPath(this.state, k, (getPath(this.state, k) || 0) + v);
        this.emit('choice', { id: b.id, picked: o.id ?? i, text: o.text, set: o.set, add: o.add });
        res(o.goto);
      };
      const onKey = e => { const n = Number(e.key); if (n >= 1 && n <= opts.length) pick(n - 1); };
      addEventListener('keydown', onKey);
      this.el.choice.querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => pick(Number(btn.dataset.i))));
      if (b.timer) timeout = setTimeout(() => pick(b.defaultIndex ?? 0), b.timer);
    });
  }
}

export function svg(tag, attrs = {}, children = []) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of [].concat(children)) if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}
