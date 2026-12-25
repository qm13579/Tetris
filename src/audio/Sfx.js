/**
 * 轻量音效：全部用 WebAudio 振荡器合成，不依赖任何音频文件。
 * Web 与微信小游戏（wx.createWebAudioContext）共用同一套实现。
 */
export class Sfx {
  constructor(platform, storage) {
    this.platform = platform;
    this.storage = storage;
    this.enabled = storage.get('sound', true) !== false;
    this.ctx = null;
    this.master = null;
    this.lastMove = 0;
  }

  toggle() {
    this.enabled = !this.enabled;
    this.storage.set('sound', this.enabled);
    if (this.enabled) {
      this.unlock();
      this.click();
    }
    return this.enabled;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      try {
        const ctx = this.platform.createAudioContext();
        if (!ctx) return;
        this.ctx = ctx;
        this.master = ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(ctx.destination);
      } catch (e) {
        this.ctx = null;
        this.master = null;
        return;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      try {
        this.ctx.resume();
      } catch (e) {
        /* ignore */
      }
    }
  }

  tone(freq, dur, opts = {}) {
    if (!this.enabled || !this.ctx || !this.master) return;
    const { type = 'sine', vol = 0.15, to = null, delay = 0 } = opts;
    try {
      const ctx = this.ctx;
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      const f0 = Math.max(20, freq);
      const f1 = Math.max(20, to || freq);
      osc.frequency.setValueAtTime(f0, t0);
      if (to) osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      const attack = Math.min(0.014, dur * 0.3);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.04);
    } catch (e) {
      /* 某些旧基础库不支持部分参数，静默失败即可 */
    }
  }

  click() {
    this.tone(720, 0.06, { type: 'triangle', vol: 0.15, to: 980 });
  }

  back() {
    this.tone(540, 0.08, { type: 'triangle', vol: 0.14, to: 380 });
  }

  move() {
    const now = Date.now();
    if (now - this.lastMove < 42) return;
    this.lastMove = now;
    this.tone(250, 0.03, { type: 'square', vol: 0.045 });
  }

  rotate() {
    this.tone(420, 0.055, { type: 'triangle', vol: 0.11, to: 570 });
  }

  soft() {
    this.tone(190, 0.028, { type: 'sine', vol: 0.08 });
  }

  lock() {
    this.tone(150, 0.055, { type: 'triangle', vol: 0.13, to: 100 });
  }

  drop() {
    this.tone(300, 0.075, { type: 'triangle', vol: 0.17, to: 90 });
    this.tone(90, 0.1, { type: 'sine', vol: 0.17, delay: 0.012 });
  }

  hold() {
    this.tone(480, 0.07, { type: 'triangle', vol: 0.13, to: 660 });
  }

  pickup() {
    this.tone(600, 0.045, { type: 'sine', vol: 0.1, to: 780 });
  }

  place() {
    this.tone(430, 0.07, { type: 'triangle', vol: 0.17, to: 620 });
  }

  invalid() {
    this.tone(210, 0.11, { type: 'square', vol: 0.08, to: 130 });
  }

  tick() {
    this.tone(900, 0.035, { type: 'square', vol: 0.055 });
  }

  clear(count = 1, combo = 1) {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    const n = Math.min(5, Math.max(2, count + 1));
    const shift = 1 + Math.min(Math.max(combo - 1, 0), 6) * 0.045;
    for (let i = 0; i < n; i++) {
      this.tone(notes[i] * shift, 0.13, { type: 'triangle', vol: 0.16, delay: i * 0.055 });
    }
    if (count >= 4) {
      this.tone(1568 * shift, 0.18, { type: 'sine', vol: 0.13, delay: n * 0.055 });
      this.tone(2093 * shift, 0.22, { type: 'sine', vol: 0.1, delay: (n + 1) * 0.055 });
    }
  }

  levelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.tone(f, 0.15, { type: 'triangle', vol: 0.15, delay: i * 0.07 }));
  }

  gameOver() {
    const notes = [440, 349.23, 293.66, 196];
    notes.forEach((f, i) => this.tone(f, 0.24, { type: 'triangle', vol: 0.17, delay: i * 0.14 }));
  }
}
