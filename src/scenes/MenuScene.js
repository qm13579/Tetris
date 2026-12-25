import * as PIXI from 'pixi.js';
import { BaseScene } from './BaseScene.js';
import { COLORS } from '../ui/theme.js';
import { drawBlock, drawPanel, drawGlow, drawRing } from '../ui/draw.js';
import { drawIcon } from '../ui/icons.js';
import { makeText, PillButton, UIButton } from '../ui/widgets.js';
import { formatScore } from '../core/utils.js';
import { Easing } from '../core/tween.js';

const TITLE_COLORS = [0x2ee6ff, 0xffcc4d, 0xff5d8f, 0x4ade80, 0xa78bfa, 0xfb923c];
const TITLE_TEXT = 'TETRIS';

class CardButton extends UIButton {
  constructor({ x, y, w, h, onTap }) {
    super();
    this.kind = 'card';
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.baseY = y;
    this.onTap = onTap;
    // 卡片内容以 (0,0) 为中心绘制，容器定位到卡片中心
    this.container.position.set(x + w / 2, y + h / 2);
  }

  contains(px, py) {
    if (this.disabled) return false;
    return px >= this.x && px <= this.x + this.w && py >= this.y - 4 && py <= this.y + this.h + 8;
  }

  press(v) {
    if (this.pressed === v) return;
    this.pressed = v;
    const s = v ? 0.975 : 1;
    this.container.scale.set(s);
    this.container.y = this.baseY + this.h / 2 + (v ? 3 : 0);
  }
}

export class MenuScene extends BaseScene {
  constructor(app) {
    super(app);
    this.storage = app.platform.storage;
    this.bestClassic = Number(this.storage.get('best_classic', 0)) || 0;
    this.bestChallenge = Number(this.storage.get('best_challenge', 0)) || 0;
    this.decor = [];
    this.computeLayout();
    this.build();
    this.root.alpha = 0;
    this.tweens.add({ duration: 240, ease: Easing.outQuad, onUpdate: (p) => { this.root.alpha = p; } });
  }

  computeLayout() {
    const W = this.W;
    const H = this.H;
    this.titleSize = 132;
    const titleTopPad = 66;
    const gapSub = 92;
    const gapCards = 86;
    this.cardW = 646;
    this.cardH = 208;
    this.cardGap = 22;
    this.cardX = (W - this.cardW) / 2;
    this.pillsH = 46;
    this.pillsGap = 32;

    const blockH = titleTopPad + gapSub + gapCards + this.cardH * 2 + this.cardGap + this.pillsGap + this.pillsH;
    const regionTop = this.top + 6;
    const regionBottom = H - this.bottom - 136;
    const contentTop = regionTop + Math.max(0, (regionBottom - regionTop - blockH) / 2);

    this.titleY = contentTop + titleTopPad;
    this.subtitleY = this.titleY + gapSub;
    this.cardsTop = this.subtitleY + gapCards;
    this.card1Y = this.cardsTop;
    this.card2Y = this.cardsTop + this.cardH + this.cardGap;
    this.pillsY = this.card2Y + this.cardH + this.pillsGap;
    this.soundBtnY = H - this.bottom - 104;
    this.hintY = H - this.bottom - 22;
  }

  build() {
    this.decor = [];
    this.buildDecor();
    this.buildTitle();
    this.buildCards();
    this.buildPills();
    this.buildFooter();
  }

  // ---------- 装饰方块 ----------
  buildDecor() {
    const layer = new PIXI.Container();
    this.root.addChild(layer);
    const ty = this.titleY;
    const defs = [
      { x: 24, y: ty - 62, cell: 22, rot: -0.22, color: 0x2ee6ff, cells: [[1, 0], [0, 1], [1, 1]], amp: 9, speed: 1.0, phase: 0.2 },
      { x: 40, y: ty + 28, cell: 21, rot: 0.2, color: 0xffcc4d, cells: [[0, 0], [1, 0], [1, 1]], amp: 7, speed: 1.35, phase: 1.7 },
      { x: 664, y: ty - 60, cell: 20, rot: 0.16, color: 0xff5d8f, cells: [[0, 0], [1, 0], [2, 0], [1, 1]], amp: 10, speed: 1.15, phase: 3.1 },
      { x: 684, y: ty + 22, cell: 22, rot: -0.14, color: 0x4ade80, cells: [[0, 0], [0, 1], [1, 1]], amp: 8, speed: 0.9, phase: 4.4 },
    ];
    for (const d of defs) {
      const c = new PIXI.Container();
      const g = new PIXI.Graphics();
      for (const [cx, cy] of d.cells) drawBlock(g, cx * d.cell, cy * d.cell, d.cell, d.color, {});
      c.addChild(g);
      c.x = d.x;
      c.y = d.y;
      c.rotation = d.rot;
      c.alpha = 0.92;
      layer.addChild(c);
      this.decor.push({ c, ...d });
    }
  }

  // ---------- 标题 ----------
  buildTitle() {
    const letters = TITLE_TEXT.split('');
    const texts = letters.map((ch, i) => makeText(ch, this.titleSize, TITLE_COLORS[i], { ax: 0.5, ay: 0.5 }));
    const gap = 2;
    let total = gap * (texts.length - 1);
    for (const t of texts) total += t.width;
    let x = (this.W - total) / 2;
    const layer = new PIXI.Container();
    this.root.addChild(layer);

    // 先放阴影，再放彩色字母，形成立体叠层
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      const sh = makeText(letters[i], this.titleSize, 0x020617, { ax: 0.5, ay: 0.5 });
      sh.x = x + t.width / 2;
      sh.y = this.titleY + 9;
      sh.alpha = 0.55;
      layer.addChild(sh);
      x += t.width + gap;
    }
    x = (this.W - total) / 2;
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      t.x = x + t.width / 2;
      t.y = this.titleY;
      layer.addChild(t);
      x += t.width + gap;
    }

    const sub = makeText('霓虹方块 · 指尖消除', 26, COLORS.textDim, { ax: 0.5, ay: 0.5, letterSpacing: 5, weight: 'bold' });
    sub.x = this.W / 2;
    sub.y = this.subtitleY;
    this.root.addChild(sub);

    const tag = makeText('NEON  BLOCK  PUZZLE', 16, COLORS.cyan, { ax: 0.5, ay: 0.5, letterSpacing: 6 });
    tag.x = this.W / 2;
    tag.y = this.subtitleY + 38;
    tag.alpha = 0.7;
    this.root.addChild(tag);
  }

  // ---------- 模式卡片 ----------
  buildCards() {
    this.classicCard = this.buildCard({
      y: this.card1Y,
      accent: COLORS.cyan,
      title: '常规模式',
      desc: '经典下落 · 闯关升级',
      tag: '闯关',
      best: this.bestClassic,
      icon: 'classic',
      onTap: () => this.app.showScreen('classic'),
    });
    this.challengeCard = this.buildCard({
      y: this.card2Y,
      accent: COLORS.pink,
      title: '挑战模式',
      desc: '限时拖放 · 横竖消除加时',
      tag: '限时',
      best: this.bestChallenge,
      icon: 'challenge',
      onTap: () => this.app.showScreen('challenge'),
    });
  }

  buildCard({ y, accent, title, desc, tag, best, icon, onTap }) {
    const w = this.cardW;
    const h = this.cardH;
    const btn = new CardButton({ x: this.cardX, y, w, h, onTap: () => { this.sfx.click(); onTap(); } });
    this.addButton(btn);
    const c = btn.container;

    const bg = new PIXI.Graphics();
    bg.beginFill(0x02040a, 0.42).drawRoundedRect(-w / 2, -h / 2 + 9, w, h, 34).endFill();
    bg.beginFill(0x121b34, 0.96).drawRoundedRect(-w / 2, -h / 2, w, h, 34).endFill();
    bg.beginFill(0x1c2a4c, 0.55).drawRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h * 0.5, 31).endFill();
    bg.lineStyle(2.5, accent, 0.5).drawRoundedRect(-w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3, 33);
    bg.lineStyle(0);
    // 左侧强调条
    bg.beginFill(accent, 0.95).drawRoundedRect(-w / 2 + 0, -h / 2 + 40, 7, h - 80, 4).endFill();
    // 图标底光
    drawGlow(bg, -w / 2 + 102, -h / 2 + 104, 92, accent, 0.16, 5);
    bg.beginFill(0x0a1226, 0.92).drawRoundedRect(-w / 2 + 34, -h / 2 + 38, 136, 132, 28).endFill();
    bg.lineStyle(2, accent, 0.28).drawRoundedRect(-w / 2 + 34, -h / 2 + 38, 136, 132, 28);
    bg.lineStyle(0);
    c.addChild(bg);

    // 图标插画
    const ig = new PIXI.Graphics();
    this.drawCardIcon(ig, icon, -w / 2, -h / 2);
    c.addChild(ig);

    const tx = -w / 2 + 194;
    const ty = -h / 2;
    const titleText = makeText(title, 42, COLORS.text, { ax: 0, ay: 0 });
    titleText.position.set(tx, ty + 28);
    c.addChild(titleText);

    const descText = makeText(desc, 24, COLORS.textDim, { ax: 0, ay: 0, weight: 'normal' });
    descText.position.set(tx, ty + 92);
    c.addChild(descText);

    const bestStr = best > 0 ? `最高分  ${formatScore(best)}` : '暂无记录 · 来挑战吧';
    const bestText = makeText(bestStr, 24, best > 0 ? COLORS.amber : COLORS.textMute, { ax: 0, ay: 0 });
    bestText.position.set(tx, ty + 140);
    c.addChild(bestText);

    // 右上角标签
    const tagX = w / 2 - 34 - 96;
    const tagY = -h / 2 + 32;
    const tg = new PIXI.Graphics();
    tg.beginFill(accent, 0.14).drawRoundedRect(tagX, tagY, 96, 38, 19).endFill();
    tg.lineStyle(2, accent, 0.45).drawRoundedRect(tagX + 1, tagY + 1, 94, 36, 18);
    tg.lineStyle(0);
    c.addChild(tg);
    const tagText = makeText(tag, 22, accent, { ax: 0.5, ay: 0.5 });
    tagText.position.set(tagX + 48, tagY + 19);
    c.addChild(tagText);

    // 右下角箭头
    const arrowG = new PIXI.Graphics();
    const ax = w / 2 - 56;
    const ay = h / 2 - 48;
    arrowG.beginFill(accent, 0.16).drawCircle(ax, ay, 24).endFill();
    arrowG.lineStyle(2, accent, 0.55).drawCircle(ax, ay, 24);
    arrowG.lineStyle(0);
    drawIcon(arrowG, 'arrow', ax, ay, 15, accent);
    c.addChild(arrowG);

    return btn;
  }

  drawCardIcon(g, icon, ox, oy) {
    if (icon === 'classic') {
      const cell = 25;
      const tCells = [[1, 0], [0, 1], [1, 1], [2, 1]];
      const bx = ox + 34 + 68 - cell * 1.5;
      const by = oy + 38 + 30;
      for (const [cx, cy] of tCells) drawBlock(g, bx + cx * cell, by + cy * cell, cell, 0xc084fc, {});
      drawBlock(g, bx + 0.5 * cell, by + 2 * cell + 8, cell, 0xffcc4d, {});
      drawBlock(g, bx + 1.5 * cell, by + 2 * cell + 8, cell, 0x2ee6ff, {});
    } else {
      const cell = 25;
      const gap = 5;
      const total = cell * 3 + gap * 2;
      const gx = ox + 34 + 68 - total / 2;
      const gy = oy + 38 + 70 - total / 2;
      const filled = [
        [0xfb7185, 0, 0x22d3ee],
        [0xfbbf24, 0xfb7185, 0],
        [0, 0xfbbf24, 0],
      ];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const px = gx + c * (cell + gap);
          const py = gy + r * (cell + gap);
          if (filled[r][c]) {
            drawBlock(g, px, py, cell, filled[r][c], { padRatio: 0 });
          } else {
            g.beginFill(0x131e38, 0.9).drawRoundedRect(px + 1, py + 1, cell - 2, cell - 2, 6).endFill();
          }
        }
      }
      // 小闹钟
      const cx = ox + 34 + 136 - 20;
      const cy = oy + 38 + 20;
      g.beginFill(0x0a1226, 1).drawCircle(cx, cy, 21).endFill();
      g.lineStyle(3, COLORS.amber, 0.95).drawCircle(cx, cy, 20);
      g.lineStyle(0);
      g.lineStyle(3, COLORS.amber, 0.95);
      g.moveTo(cx, cy).lineTo(cx, cy - 10);
      g.moveTo(cx, cy).lineTo(cx + 8, cy + 4);
      g.lineStyle(0);
    }
  }

  // ---------- 特性小标签 ----------
  buildPills() {
    const defs = [
      { text: '7 种方块', color: COLORS.cyan },
      { text: '连击加成', color: COLORS.amber },
      { text: '横竖消除', color: COLORS.pink },
    ];
    const texts = defs.map((d) => makeText(d.text, 21, d.color, { ax: 0, ay: 0.5 }));
    const h = this.pillsH;
    const padX = 20;
    const dotW = 16;
    const widths = texts.map((t) => t.width + padX * 2 + dotW);
    const gap = 14;
    const total = widths.reduce((a, b) => a + b, 0) + gap * (defs.length - 1);
    let x = (this.W - total) / 2;
    const layer = new PIXI.Container();
    this.root.addChild(layer);
    const g = new PIXI.Graphics();
    layer.addChild(g);
    for (let i = 0; i < defs.length; i++) {
      const w = widths[i];
      g.beginFill(0x111a30, 0.85).drawRoundedRect(x, this.pillsY, w, h, h / 2).endFill();
      g.lineStyle(2, defs[i].color, 0.22).drawRoundedRect(x + 1, this.pillsY + 1, w - 2, h - 2, h / 2 - 1);
      g.lineStyle(0);
      g.beginFill(defs[i].color, 0.95).drawCircle(x + padX + 2, this.pillsY + h / 2, 5).endFill();
      const t = texts[i];
      t.x = x + padX + dotW;
      t.y = this.pillsY + h / 2;
      layer.addChild(t);
      x += w + gap;
    }
  }

  // ---------- 底部：音效 & 提示 ----------
  buildFooter() {
    const btn = new PillButton({
      x: (this.W - 264) / 2,
      y: this.soundBtnY,
      w: 264,
      h: 64,
      label: this.sfx.enabled ? '音效已开启' : '音效已关闭',
      icon: this.sfx.enabled ? 'sound' : 'mute',
      variant: 'ghost',
      color: COLORS.cyan,
      fontSize: 24,
      onTap: () => this.toggleSound(),
    });
    this.soundBtn = this.addButton(btn);

    const hint = this.app.platform.isWeapp
      ? '拖动方块 · 点击按钮 · 随时开局'
      : '方向键移动 · ↑/X 旋转 · 空格硬降 · C 暂存 · P 暂停';
    const hintText = makeText(hint, 17, COLORS.textMute, { ax: 0.5, ay: 0.5, weight: 'normal' });
    hintText.x = this.W / 2;
    hintText.y = this.hintY;
    this.root.addChild(hintText);
  }

  toggleSound() {
    const on = this.sfx.toggle();
    if (on) this.sfx.click();
    const btn = this.soundBtn;
    btn.icon = on ? 'sound' : 'mute';
    btn.label.text = on ? '音效已开启' : '音效已关闭';
    btn.layoutContent();
    btn.redraw();
  }

  onUpdate() {
    const t = this.time;
    for (const d of this.decor) {
      const ph = t * 0.001 * d.speed + d.phase;
      d.c.y = d.y + Math.sin(ph) * d.amp;
      d.c.x = d.x + Math.cos(ph * 0.7) * 5;
      d.c.rotation = d.rot + Math.sin(ph * 0.8) * 0.08;
    }
  }
}
