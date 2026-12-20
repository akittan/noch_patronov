// Исследование локаций (point-and-click) поверх движка кат-сцен.
// Локация: декорация + горячие точки. Клик по точке запускает маленькую сцену из битов.
import { evalWhen, fill } from './cinema.js';

export class Explorer {
  constructor(cinema, { locations, scenes, onLocation = () => {} }) {
    this.cinema = cinema;
    this.locations = locations;
    this.scenes = scenes;
    this.onLocation = onLocation;
    this.busy = false;
    const stage = cinema.el.stage;
    stage.insertAdjacentHTML('beforeend', `
      <div class="ex-hot"></div>
      <div class="ex-hud">
        <div class="ex-place"></div>
        <div class="ex-shards" title="Осколки Звезды"></div>
        <div class="ex-inv"></div>
        <button class="ex-afer" title="Поговорить с Афер"><img src="assets/chars/afer-calm.png" alt=""><span>Афер</span></button>
      </div>
      <div class="ex-tip"></div>`);
    this.el = {
      hot: stage.querySelector('.ex-hot'), hud: stage.querySelector('.ex-hud'), place: stage.querySelector('.ex-place'),
      shards: stage.querySelector('.ex-shards'), inv: stage.querySelector('.ex-inv'), afer: stage.querySelector('.ex-afer'),
      tip: stage.querySelector('.ex-tip'),
    };
    this.el.afer.addEventListener('click', e => { e.stopPropagation(); this.talkAfer(); });
    // беседа с Афер: какой диалог доступен сейчас, решает сцена afer_hub
  }

  get state() { return this.cinema.state; }

  async go(id) {
    const loc = this.locations[id];
    this.here = id;
    this.state.player.location = id;
    await this.cinema.run({ type: 'fade', to: 1, ms: 500 });
    this.cinema.hideLine();
    this.cinema.showSet({ name: loc.set, cam: loc.cam });
    Object.values(this.cinema.actorEls).forEach(a => a.classList.remove('on'));
    this.el.place.textContent = loc.title;
    this.render();
    this.onLocation(id);
    await this.cinema.run({ type: 'fade', to: 0, ms: 700 });
    if (loc.enter && !this.state.player.seen?.[id]) {
      this.state.player.seen = { ...(this.state.player.seen || {}), [id]: true };
      await this.play(loc.enter);
    }
  }

  render() {
    const loc = this.locations[this.here];
    const p = this.state.player;
    this.el.hot.innerHTML = loc.spots
      .filter(s => evalWhen(s.when, this.state))
      .map((s, i) => `<button class="spot ${s.kind || ''}" data-i="${i}" style="left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px">
        <span>${fill(s.label, this.state)}</span></button>`).join('');
    this.visible = loc.spots.filter(s => evalWhen(s.when, this.state));
    this.el.hot.querySelectorAll('.spot').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      this.use(this.visible[Number(b.dataset.i)]);
    }));
    const shards = p.shards || 0;
    this.el.shards.innerHTML = `<b>✦</b> ${shards}`;
    this.el.inv.innerHTML = (p.items || []).map(it => `<span title="${it}">${ITEM_ICONS[it] || '•'} ${it}</span>`).join('');
  }

  async use(spot) {
    if (this.busy || !spot) return;
    if (spot.go) return this.go(spot.go);
    await this.play(spot.scene);
  }

  async play(sceneId) {
    const scene = this.scenes[sceneId];
    if (!scene) return;
    this.busy = true;
    this.el.hot.classList.add('off');
    this.el.hud.classList.add('off');
    const next = await this.cinema.play(scene);
    this.cinema.hideLine();
    Object.values(this.cinema.actorEls).forEach(a => a.classList.remove('on'));
    this.busy = false;
    this.el.hot.classList.remove('off');
    this.el.hud.classList.remove('off');
    this.render();
    if (next?.location) await this.go(next.location);
  }

  talkAfer() { return this.play('afer_hub'); }
}

export const ITEM_ICONS = {
  'Золотой ключ': '🗝',
  'Блёстки со Звезды': '✨',
  'Благословение Афер': '😇',
  'Визитка ломбарда': '🃏',
};
