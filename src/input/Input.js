/**
 * 统一的输入层：把 Web(pointer/mouse/keyboard) 与微信小游戏(touch) 的坐标
 * 转换为 750 宽设计稿坐标系后分发给当前场景。
 */
export class Input {
  constructor(app) {
    this.app = app;
    this.pointerId = null;
    this.app.platform.bindInput(this);
  }

  toDesign(sx, sy) {
    const v = this.app.viewport;
    return {
      x: (sx - v.offsetX) / v.scale,
      y: (sy - v.offsetY) / v.scale,
    };
  }

  pointerDown(sx, sy, id = 0) {
    if (this.pointerId !== null) return; // 只跟随第一根手指
    this.pointerId = id;
    this.app.sfx.unlock();
    const p = this.toDesign(sx, sy);
    this.app.currentScene?.pointerDown?.(p.x, p.y, id);
  }

  pointerMove(sx, sy, id = 0) {
    if (this.pointerId !== id) return;
    const p = this.toDesign(sx, sy);
    this.app.currentScene?.pointerMove?.(p.x, p.y, id);
  }

  pointerUp(sx, sy, id = 0) {
    if (this.pointerId !== id) return;
    this.pointerId = null;
    const p = this.toDesign(sx, sy);
    const scene = this.app.currentScene;
    scene?.pointerUp?.(p.x, p.y, id);
  }

  pointerCancel(id = 0) {
    if (this.pointerId === null) return;
    if (id !== undefined && this.pointerId !== id) return;
    this.pointerId = null;
    const scene = this.app.currentScene;
    scene?.pointerCancel?.(id);
  }

  keyDown(code, repeat = false, evt = null) {
    this.app.sfx.unlock();
    this.app.currentScene?.keyDown?.(code, repeat, evt);
  }

  keyUp(code, evt = null) {
    this.app.currentScene?.keyUp?.(code, evt);
  }

  reset() {
    this.pointerId = null;
  }

  /** 失焦/切后台时释放所有按压状态，交给场景决定是否暂停 */
  blur() {
    this.pointerId = null;
    const scene = this.app.currentScene;
    scene?.pointerCancel?.();
    scene?.onBlur?.();
  }
}
