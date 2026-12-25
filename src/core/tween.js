export const Easing = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inCubic: (t) => t * t * t,
  outBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  outElastic: (t) => {
    if (t === 0 || t === 1) return t;
    return Math.pow(2, -10 * t) * Math.sin(((t * 10 - 0.75) * (2 * Math.PI)) / 3) + 1;
  },
};

/**
 * 极简补间管理器，由场景每帧驱动。
 * add({ duration, ease, onUpdate(eased, raw, tw), onComplete })
 */
export class Tweens {
  constructor() {
    this.items = [];
  }

  add({ duration = 300, ease = Easing.outCubic, onUpdate = null, onComplete = null } = {}) {
    const tw = {
      t: 0,
      duration: Math.max(1, duration),
      ease,
      onUpdate,
      onComplete,
      dead: false,
    };
    this.items.push(tw);
    return {
      cancel: () => {
        tw.dead = true;
      },
    };
  }

  delay(ms, fn) {
    if (ms <= 0) {
      fn();
      return null;
    }
    return this.add({ duration: ms, ease: Easing.linear, onComplete: fn });
  }

  update(dtMs) {
    if (!this.items.length) return;
    const list = this.items;
    this.items = [];
    for (const tw of list) {
      if (tw.dead) continue;
      tw.t += dtMs;
      const raw = Math.min(1, tw.t / tw.duration);
      const eased = tw.ease(raw);
      if (tw.onUpdate) tw.onUpdate(eased, raw, tw);
      if (tw.dead) continue;
      if (raw >= 1) {
        if (tw.onComplete) tw.onComplete();
      } else {
        this.items.push(tw);
      }
    }
  }

  clear() {
    this.items.length = 0;
  }
}
