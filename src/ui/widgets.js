import * as PIXI from 'pixi.js';
import { COLORS, FONT } from './theme.js';
import { shade } from '../core/utils.js';
import { drawIcon } from './icons.js';
import { drawPanel } from './draw.js';

/** 创建统一风格的文本 */
export function makeText(str, size, color = COLORS.text, opts = {}) {
  const style = {
    fontFamily: FONT,
    fontSize: size,
    fill: color,
    fontWeight: opts.weight ?? 'bold',
    letterSpacing: opts.letterSpacing ?? 0,
    align: opts.align ?? 'left',
  };
  if (opts.stroke) {
    style.stroke = opts.stroke;
    style.strokeThickness = opts.strokeThickness ?? Math.max(2, Math.round(size * 0.1));
    style.lineJoin = 'round';
  }
  if (opts.dropShadow) {
    style.dropShadow = true;
    style.dropShadowColor = opts.shadowColor ?? '#000000';
    style.dropShadowBlur = opts.shadowBlur ?? 4;
    style.dropShadowDistance = opts.shadowDistance ?? 3;
    style.dropShadowAlpha = opts.shadowAlpha ?? 0.4;
    style.dropShadowAngle = Math.PI / 2;
  }
  if (opts.wordWrap) {
    style.wordWrap = true;
    style.wordWrapWidth = opts.wordWrap;
    style.breakWords = true;
    style.lineHeight = opts.lineHeight ?? Math.round(size * 1.35);
    style.align = opts.align ?? 'center';
  }
  const t = new PIXI.Text(str, style);
  t.anchor.set(opts.ax ?? 0, opts.ay ?? 0);
  return t;
}

export function setText(textObj, str) {
  if (textObj && textObj.text !== str) textObj.text = str;
}

/** 通用按钮基类 */
export class UIButton {
  constructor() {
    this.container = new PIXI.Container();
    this.x = 0;
    this.y = 0;
    this.w = 0;
    this.h = 0;
    this.pressed = false;
    this.disabled = false;
    this.onTap = null;
    this.onDown = null;
    this.onUp = null;
  }

  addTo(parent) {
    parent.addChild(this.container);
    return this;
  }

  contains() {
    return false;
  }

  press(v) {
    if (this.pressed === v) return;
    this.pressed = v;
    this.redraw();
  }

  setDisabled(v) {
    this.disabled = v;
    this.container.alpha = v ? 0.4 : 1;
  }

  destroy() {
    this.container.destroy({ children: true });
  }
}

/** 圆形图标按钮：方向、旋转、硬降、返回、暂停等 */
export class CircleButton extends UIButton {
  constructor(opts = {}) {
    super();
    const {
      cx, cy, r = 54, icon = 'rotate', color = COLORS.cyan,
      solid = false, iconColor = null, onDown = null, onUp = null, onTap = null,
    } = opts;
    this.kind = 'circle';
    this.cx = cx;
    this.cy = cy;
    this.r = r;
    this.icon = icon;
    this.color = color;
    this.solid = solid;
    this.iconColor = iconColor;
    this.onDown = onDown;
    this.onUp = onUp;
    this.onTap = onTap;
    this.container.position.set(cx, cy);
    this.shadowG = new PIXI.Graphics();
    this.bgG = new PIXI.Graphics();
    this.iconG = new PIXI.Graphics();
    this.container.addChild(this.shadowG, this.bgG, this.iconG);
    this.redraw();
  }

  contains(px, py) {
    if (this.disabled) return false;
    const dx = px - this.cx;
    const dy = py - this.cy;
    // 触控热区比视觉略大一点
    const rr = this.r + 6;
    return dx * dx + dy * dy <= rr * rr;
  }

  redraw() {
    const { r, color, solid, pressed, icon, shadowG, bgG, iconG } = this;
    const iconColor = this.iconColor ?? (solid ? 0x06121f : color);
    shadowG.clear();
    shadowG.beginFill(0x02040a, 0.42).drawCircle(0, r * 0.1, r).endFill();

    bgG.clear();
    if (solid) {
      bgG.beginFill(shade(color, -0.42), 1).drawCircle(0, 0, r).endFill();
      bgG.beginFill(pressed ? shade(color, 0.18) : color, 1).drawCircle(0, -r * 0.045, r * 0.92).endFill();
      bgG.beginFill(0xffffff, 0.2).drawCircle(0, -r * 0.42, r * 0.6).endFill();
    } else {
      bgG.beginFill(pressed ? 0x24345a : 0x17223c, 0.97).drawCircle(0, 0, r).endFill();
      bgG.beginFill(0xffffff, 0.05).drawCircle(0, -r * 0.32, r * 0.72).endFill();
      bgG.lineStyle(pressed ? 4 : 3, color, pressed ? 1 : 0.5).drawCircle(0, 0, r - 1.5);
      bgG.lineStyle(0);
    }

    iconG.clear();
    drawIcon(iconG, icon, 0, 0, r * 0.52, iconColor);
    this.container.scale.set(pressed ? 0.93 : 1);
  }
}

/** 胶囊形文字按钮（主按钮/次按钮） */
export class PillButton extends UIButton {
  constructor(opts = {}) {
    super();
    const {
      x, y, w, h = 88, label = '', color = COLORS.cyan, variant = 'solid',
      fontSize = 30, icon = null, radius = null, onTap = null, onDown = null, onUp = null,
      textColor = null,
    } = opts;
    this.kind = 'pill';
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.radius = radius ?? Math.min(32, h / 2);
    this.cx = x + w / 2;
    this.cy = y + h / 2;
    this.color = color;
    this.variant = variant;
    this.fontSize = fontSize;
    this.onTap = onTap;
    this.onDown = onDown;
    this.onUp = onUp;
    this.container.position.set(this.cx, this.cy);
    this.container.pivot.set(0, 0);

    this.bgG = new PIXI.Graphics();
    this.iconG = new PIXI.Graphics();
    this.label = makeText(label, fontSize, textColor ?? (variant === 'solid' ? 0x06121f : color), {
      ax: 0.5, ay: 0.5,
    });
    if (textColor !== null) this.label.style.fill = textColor;
    this.icon = icon;
    this.container.addChild(this.bgG, this.iconG, this.label);
    this.layoutContent();
    this.redraw();
  }

  layoutContent() {
    const { label, icon, w } = this;
    if (icon) {
      // 图标 + 文字作为整体水平居中：图标外沿 27，间隔 12
      this.iconG.position.set(-label.width / 2 - 6, -2);
    } else {
      this.iconG.position.set(0, 0);
    }
    label.position.set(icon ? 27 : 0, -2);
  }

  contains(px, py) {
    if (this.disabled) return false;
    return px >= this.x - 2 && px <= this.x + this.w + 2 && py >= this.y - 4 && py <= this.y + this.h + 6;
  }

  redraw() {
    const { w, h, radius: r, color, variant, pressed, bgG, iconG, icon } = this;
    const hw = w / 2;
    const hh = h / 2;
    bgG.clear();
    if (variant === 'solid') {
      bgG.beginFill(0x02040a, 0.4).drawRoundedRect(-hw, -hh + 5, w, h, r).endFill();
      bgG.beginFill(shade(color, -0.45), 1).drawRoundedRect(-hw, -hh, w, h, r).endFill();
      bgG.beginFill(pressed ? shade(color, -0.12) : color, 1)
        .drawRoundedRect(-hw + 3, -hh + 3, w - 6, h - 9, Math.max(4, r - 3)).endFill();
      bgG.beginFill(0xffffff, pressed ? 0.08 : 0.2)
        .drawRoundedRect(-hw + 10, -hh + 8, w - 20, h * 0.3, r * 0.6).endFill();
    } else if (variant === 'danger') {
      bgG.beginFill(0x02040a, 0.4).drawRoundedRect(-hw, -hh + 5, w, h, r).endFill();
      bgG.beginFill(0x2a1526, 1).drawRoundedRect(-hw, -hh, w, h, r).endFill();
      bgG.lineStyle(2.5, color, pressed ? 0.95 : 0.55).drawRoundedRect(-hw + 1.5, -hh + 1.5, w - 3, h - 3, r - 1.5);
      bgG.lineStyle(0);
    } else {
      bgG.beginFill(pressed ? 0x24345a : 0x18233f, 0.96).drawRoundedRect(-hw, -hh, w, h, r).endFill();
      bgG.lineStyle(2.5, color, pressed ? 0.95 : 0.5).drawRoundedRect(-hw + 1.5, -hh + 1.5, w - 3, h - 3, r - 1.5);
      bgG.lineStyle(0);
    }
    if (icon) {
      iconG.clear();
      const iconColor = variant === 'solid' ? 0x06121f : color;
      drawIcon(iconG, icon, 0, 0, 21, iconColor);
    }
    if (this.label) {
      this.label.style.fill = variant === 'solid' ? 0x06121f : color;
    }
    this.container.scale.set(pressed ? 0.96 : 1);
  }
}

/** 不参与点击事件的装饰性面板 */
export function makePanel(w, h, r, opts) {
  const g = new PIXI.Graphics();
  drawPanel(g, 0, 0, w, h, r, opts);
  return g;
}
