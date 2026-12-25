import * as PIXI from 'pixi.js';
import { Tweens } from '../core/tween.js';
import { DESIGN_W } from '../ui/theme.js';

/**
 * 场景基类：负责按钮的按下/抬起分发、补间驱动、统一重建与销毁。
 * 子类实现 computeLayout() / build() / onUpdate() / 指针与键盘事件。
 */
export class BaseScene {
  constructor(app) {
    this.app = app;
    this.sfx = app.sfx;
    this.W = DESIGN_W;
    this.H = app.viewport.designH;
    this.top = app.topInset;
    this.bottom = app.bottomInset;
    this.root = new PIXI.Container();
    this.tweens = new Tweens();
    this.buttons = [];
    this.modalButtons = [];
    this.modalOpen = false;
    this.modalLayer = null;
    this.modalGroup = null;
    this.modalTween = null;
    this.pressedButtons = new Map();
    this.time = 0;
    this.alive = true;
  }

  get activeButtons() {
    return this.modalOpen ? this.modalButtons : this.buttons;
  }

  addButton(btn, modal = false) {
    if (modal) this.modalButtons.push(btn);
    else this.buttons.push(btn);
    const parent = modal ? (this.modalGroup || this.modalLayer || this.root) : this.root;
    btn.addTo(parent);
    return btn;
  }

  /** 创建带遮罩与弹入动画的模态层，按钮通过 addButton(btn, true) 加入 */
  createModalLayer(dim = 0.8) {
    this.cancelPressed();
    if (this.modalTween) {
      this.modalTween.cancel();
      this.modalTween = null;
    }
    this.modalButtons = [];
    this.modalOpen = true;
    const layer = new PIXI.Container();
    this.modalLayer = layer;
    this.root.addChild(layer);
    const scrim = new PIXI.Graphics();
    scrim.beginFill(0x02040d, dim).drawRect(0, 0, this.W + 40, this.H + 40).endFill();
    scrim.position.set(-20, -20);
    layer.addChild(scrim);
    const group = new PIXI.Container();
    group.position.set(this.W / 2, this.H / 2);
    group.pivot.set(this.W / 2, this.H / 2);
    layer.addChild(group);
    this.modalGroup = group;
    this.modalTween = this.tweens.add({
      duration: 220,
      onUpdate: (p) => {
        if (!group || group.destroyed) return;
        group.scale.set(0.93 + 0.07 * p);
        group.alpha = p;
      },
      onComplete: () => {
        this.modalTween = null;
      },
    });
    return group;
  }

  closeModal() {
    this.cancelPressed();
    if (this.modalTween) {
      this.modalTween.cancel();
      this.modalTween = null;
    }
    this.modalButtons = [];
    this.modalOpen = false;
    this.modalGroup = null;
    if (this.modalLayer) {
      this.modalLayer.destroy({ children: true });
      this.modalLayer = null;
    }
  }

  /** 清空并重建当前场景的显示内容（窗口尺寸变化时调用，逻辑状态保留） */
  rebuild() {
    this.cancelButtons();
    this.cancelDrag?.();
    this.tweens.clear();
    const children = this.root.removeChildren();
    for (const c of children) c.destroy({ children: true });
    this.buttons = [];
    this.modalButtons = [];
    this.modalOpen = false;
    this.modalLayer = null;
    this.modalGroup = null;
    this.modalTween = null;
    this.W = DESIGN_W;
    this.H = this.app.viewport.designH;
    this.top = this.app.topInset;
    this.bottom = this.app.bottomInset;
    this.root.alpha = 1;
    this.computeLayout?.();
    this.build();
  }

  cancelButtons() {
    for (const btn of this.pressedButtons.values()) {
      if (btn && btn.container && !btn.container.destroyed) btn.press(false);
    }
    this.pressedButtons.clear();
  }

  tryButtonDown(x, y, id) {
    const list = this.activeButtons;
    for (let i = list.length - 1; i >= 0; i--) {
      const btn = list[i];
      if (btn.disabled) continue;
      if (btn.contains(x, y)) {
        this.pressedButtons.set(id, btn);
        btn.press(true);
        if (btn.onDown) btn.onDown();
        return true;
      }
    }
    return false;
  }

  tryButtonUp(x, y, id, allowTap = true) {
    const btn = this.pressedButtons.get(id);
    if (!btn) return false;
    this.pressedButtons.delete(id);
    const inside = btn.contains(x, y);
    btn.press(false);
    if (btn.onUp) btn.onUp(inside);
    if (allowTap && inside && btn.onTap) btn.onTap();
    return true;
  }

  cancelPressed(id) {
    if (id === undefined) {
      for (const btn of this.pressedButtons.values()) {
        if (btn && btn.container && !btn.container.destroyed) btn.press(false);
      }
      this.pressedButtons.clear();
      return;
    }
    const btn = this.pressedButtons.get(id);
    if (btn) {
      this.pressedButtons.delete(id);
      btn.press(false);
      if (btn.onUp) btn.onUp(false);
    }
  }

  pointerDown(x, y, id) {
    this.tryButtonDown(x, y, id);
  }

  pointerMove() {}

  pointerUp(x, y, id) {
    this.tryButtonUp(x, y, id);
  }

  pointerCancel(id) {
    this.cancelPressed(id);
  }

  keyDown() {}

  keyUp() {}

  update(dtMs) {
    if (!this.alive) return;
    this.time += dtMs;
    this.tweens.update(dtMs);
    this.onUpdate?.(dtMs);
  }

  onResize() {
    this.rebuild();
  }

  destroy() {
    this.alive = false;
    this.cancelButtons();
    if (this.modalTween) {
      this.modalTween.cancel();
      this.modalTween = null;
    }
    this.onDestroy?.();
    this.tweens.clear();
    this.root.destroy({ children: true });
  }
}
