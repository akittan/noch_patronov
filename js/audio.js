// Звук: всё синтезируется в Web Audio, кроме записанной озвучки.
// Озвучка: положи файл в assets/vo/<id>.mp3 и добавь id в RECORDED ниже.
export const RECORDED = new Set([
  // 'intro_01', 'intro_02', ...
]);

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.voiceEl = null;
    this.mumbleTimer = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(this.ctx.destination);
      // лёгкая «зала» для сказочного звучания
      this.verb = this.ctx.createConvolver();
      this.verb.buffer = this.impulse(2.6);
      const wet = this.ctx.createGain();
      wet.gain.value = 0.35;
      this.verb.connect(wet).connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  impulse(sec) {
    const rate = this.ctx.sampleRate, len = rate * sec;
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }

  tone(freq, { t = 0, dur = 1, type = 'sine', vol = 0.2, attack = 0.005, verb = true, detune = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + t;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(vol, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g);
    g.connect(this.master);
    if (verb) g.connect(this.verb);
    o.start(now);
    o.stop(now + dur + 0.05);
  }

  bell(freq, t = 0, vol = 0.18, dur = 2.4) {
    // колокольчик: несколько негармоничных обертонов
    [[1, 1], [2.76, 0.45], [5.4, 0.25], [8.93, 0.12]].forEach(([m, v]) =>
      { if (freq * m < 18000) this.tone(freq * m, { t, dur: dur / Math.sqrt(m), vol: vol * v }); });
  }

  noise({ t = 0, dur = 1, vol = 0.2, from = 800, to = 3000, q = 1 } = {}) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + t;
    const len = this.ctx.sampleRate * dur;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(from, now);
    f.frequency.exponentialRampToValueAtTime(to, now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(vol, now + dur * 0.3);
    g.gain.linearRampToValueAtTime(0, now + dur);
    src.connect(f).connect(g).connect(this.master);
    g.connect(this.verb);
    src.start(now);
  }

  sfx(name) {
    this.unlock();
    const N = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G4: 392 };
    switch (name) {
      case 'chime': [N.C6, N.G5, N.E6].forEach((f, i) => this.bell(f, i * 0.18, 0.12)); break;
      case 'sparkle': for (let i = 0; i < 7; i++) this.bell(1800 + Math.random() * 1600, i * 0.06, 0.05, 0.9); break;
      case 'pick': this.bell(N.A5, 0, 0.12, 0.8); break;
      case 'whoosh': this.noise({ dur: 1.2, vol: 0.25, from: 300, to: 2400 }); break;
      case 'wind': this.noise({ dur: 4, vol: 0.12, from: 200, to: 600, q: 0.6 }); break;
      case 'clock': // удар часов на башне
        for (let i = 0; i < 3; i++) {
          this.tone(98, { t: i * 1.1, dur: 3.5, type: 'triangle', vol: 0.35 });
          this.bell(196, i * 1.1, 0.22, 3.2);
        }
        break;
      case 'tick': this.tone(2400, { dur: 0.05, type: 'square', vol: 0.04, verb: false }); break;
      case 'vanish': // звезда исчезает
        [N.E6, N.C6, N.G5, N.E5, N.C5, N.G4].forEach((f, i) => this.bell(f, i * 0.12, 0.1, 1.4));
        this.noise({ t: 0.2, dur: 1.6, vol: 0.18, from: 4000, to: 300 });
        break;
      case 'halo': this.tone(N.E6, { dur: 2.5, vol: 0.06, attack: 0.6 }); this.tone(N.G5, { dur: 2.5, vol: 0.05, attack: 0.6, detune: 6 }); break;
      case 'page': this.noise({ dur: 0.35, vol: 0.15, from: 2500, to: 6000, q: 0.7 }); break;
      case 'curtain': this.noise({ dur: 1.1, vol: 0.2, from: 900, to: 250, q: 0.5 }); this.tone(55, { dur: 0.9, type: 'triangle', vol: 0.12, verb: false }); break;
      case 'curtainOpen': this.noise({ dur: 1.2, vol: 0.18, from: 250, to: 1100, q: 0.5 }); break;
      case 'cards': for (let i = 0; i < 4; i++) this.noise({ t: i * 0.09, dur: 0.12, vol: 0.12, from: 3000, to: 5000, q: 0.8 }); break;
      case 'stamp': this.tone(70, { dur: 0.4, type: 'square', vol: 0.25, verb: false }); this.noise({ dur: 0.15, vol: 0.3, from: 600, to: 200 }); break;
      case 'mail': this.noise({ dur: 0.6, vol: 0.2, from: 200, to: 4000, q: 2 }); this.bell(1568, 0.55, 0.1, 0.8); break;
      case 'blackout': this.tone(110, { dur: 0.25, type: 'sawtooth', vol: 0.15, verb: false }); this.noise({ dur: 0.4, vol: 0.25, from: 4000, to: 100 }); break;
      case 'train': for (let i = 0; i < 2; i++) { this.tone(311, { t: i * 0.9, dur: 1.4, type: 'sawtooth', vol: 0.06 }); this.tone(370, { t: i * 0.9, dur: 1.4, type: 'sawtooth', vol: 0.05 }); } this.noise({ dur: 3, vol: 0.15, from: 150, to: 400, q: 0.4 }); break;
      case 'bell': this.bell(N.C6, 0, 0.18, 1.6); break;
    }
  }

  // Музыкальная шкатулка: собственная простая мелодия, по кругу.
  music(name) {
    this.unlock();
    clearInterval(this.musicTimer);
    if (!name || name === 'off') return;
    const scale = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99, A: 880, B: 987.77, c: 1046.5, a: 440, g: 392, e: 329.63 };
    const tunes = {
      // вальс 3/4, сказочный и немного тревожный
      tale: 'E-G-c-B--A-G-E--F-A-c-B--G-----E-G-c-B--A-G-F--E-D-F-E--C-----'.split('-'),
      tense: 'e-g-a--g-e-a--e-g-a--c-B-a--'.split('-'),
    };
    const seq = tunes[name] || tunes.tale;
    let i = 0;
    const step = 0.27;
    const tick = () => {
      const note = seq[i % seq.length];
      if (note && scale[note]) this.bell(scale[note], 0, 0.07, 1.6);
      if (i % 6 === 0) this.tone((scale[seq[i % seq.length]] || 523.25) / 4, { dur: 1.4, vol: 0.05, type: 'triangle' });
      i++;
    };
    this.musicTimer = setInterval(tick, step * 1000);
  }

  // Возвращает true, если для реплики есть записанный голос.
  voice(id) {
    this.stopVoice();
    if (!id || !RECORDED.has(id)) return false;
    this.voiceEl = new window.Audio(`assets/vo/${id}.mp3`);
    this.voiceEl.play().catch(() => {});
    return true;
  }

  stopVoice() {
    if (this.voiceEl) { this.voiceEl.pause(); this.voiceEl = null; }
  }

  // «Бормотание» персонажа, пока печатается текст без озвучки
  mumble(len, pitch = 1) {
    this.unlock();
    this.stopMumble();
    let n = Math.min(Math.ceil(len / 3), 40);
    this.mumbleTimer = setInterval(() => {
      if (n-- <= 0) return this.stopMumble();
      this.tone((420 + Math.random() * 180) * pitch, { dur: 0.07, type: 'triangle', vol: 0.05, verb: false });
    }, 95);
  }

  stopMumble() { clearInterval(this.mumbleTimer); }
}
