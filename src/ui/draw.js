import { shade } from '../core/utils.js';

/** 绘制带高光/阴影的糖果方块 */
export function drawBlock(g, x, y, size, color, opts = {}) {
  const { alpha = 1, scale = 1, ghost = false, padRatio = 0.07 } = opts;
  if (alpha <= 0 || scale <= 0 || size <= 0) return;

  const pad = size * padRatio;
  const cx = x + size / 2;
  const cy = y + size / 2;
  const s = Math.max(2, (size - pad * 2) * scale);
  const bx = cx - s / 2;
  const by = cy - s / 2;
  const r = Math.max(2, s * 0.2);

  if (ghost) {
    g.beginFill(color, 0.2 * alpha).drawRoundedRect(bx, by, s, s, r).endFill();
    g.lineStyle(Math.max(1.5, size * 0.05), shade(color, 0.25), 0.85 * alpha)
      .drawRoundedRect(bx + 1, by + 1, s - 2, s - 2, r - 1);
    g.lineStyle(0);
    return;
  }

  // 底部投影
  g.beginFill(0x02040a, 0.42 * alpha).drawRoundedRect(bx, by + s * 0.055, s, s, r).endFill();
  // 深色外框
  g.beginFill(shade(color, -0.38), alpha).drawRoundedRect(bx, by, s, s, r).endFill();

  const inset = s * 0.085;
  const is = s - inset * 2;
  // 主体
  g.beginFill(color, alpha).drawRoundedRect(bx + inset, by + inset, is, is, Math.max(2, r * 0.72)).endFill();
  // 底部暗面
  g.beginFill(shade(color, -0.16), 0.55 * alpha)
    .drawRoundedRect(bx + inset + is * 0.08, by + inset + is * 0.62, is * 0.84, is * 0.3, Math.max(1, r * 0.35))
    .endFill();
  // 顶部高光
  g.beginFill(0xffffff, 0.32 * alpha)
    .drawRoundedRect(bx + inset + is * 0.13, by + inset + is * 0.08, is * 0.74, is * 0.25, Math.max(1, r * 0.42))
    .endFill();
  // 左上角小亮点
  g.beginFill(0xffffff, 0.5 * alpha)
    .drawCircle(bx + inset + is * 0.2, by + inset + is * 0.2, Math.max(1.2, s * 0.045))
    .endFill();
}

/** 绘制柔和光晕（多个叠加圆模拟径向渐变） */
export function drawGlow(g, cx, cy, radius, color, alpha = 0.2, steps = 5) {
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    g.beginFill(color, (alpha / steps) * (1 - t * 0.2))
      .drawCircle(cx, cy, radius * (1 - t))
      .endFill();
  }
}

/** 绘制圆角面板 */
export function drawPanel(g, x, y, w, h, r, opts = {}) {
  const {
    fill = 0x121a30,
    fillAlpha = 0.92,
    stroke = 0x2c3c63,
    strokeWidth = 2,
    strokeAlpha = 0.9,
    shadow = true,
  } = opts;
  if (shadow) {
    g.beginFill(0x02040a, 0.35).drawRoundedRect(x, y + 6, w, h, r).endFill();
  }
  if (fillAlpha > 0) {
    g.beginFill(fill, fillAlpha).drawRoundedRect(x, y, w, h, r).endFill();
  }
  if (strokeWidth > 0 && strokeAlpha > 0) {
    g.lineStyle(strokeWidth, stroke, strokeAlpha).drawRoundedRect(x, y, w, h, r);
    g.lineStyle(0);
  }
}

/** 小圆点/圆环 */
export function drawDot(g, cx, cy, r, color, alpha = 1) {
  g.beginFill(color, alpha).drawCircle(cx, cy, r).endFill();
}

export function drawRing(g, cx, cy, r, color, width = 3, alpha = 1) {
  g.lineStyle(width, color, alpha).drawCircle(cx, cy, r);
  g.lineStyle(0);
}
