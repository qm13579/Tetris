import * as PIXI from 'pixi.js';
import { BaseScene } from './BaseScene.js';
import { COLORS } from '../ui/theme.js';
import { drawBlock, drawPanel } from '../ui/draw.js';
import { makeText, setText, CircleButton, PillButton } from '../ui/widgets.js';
import { Easing } from '../core/tween.js';
import { formatScore, rectContains } from '../core/utils.js';
import { ClassicGame, COLS, ROWS } from '../game/ClassicGame.js';
import { TETROMINOES, matrixCells } from '../game/tetromino.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';

function label(parent, str, size, color, x, y, opts = {}) {
  const t = makeText(str, size, color, {
    ax: opts.ax ?? 0.5,
    ay: opts.ay ?? 0.5,
    letterSpacing: opts.letterSpacing ?? 0,
    weight: opts.weight,
    stroke: opts.stroke,
    strokeThickness: opts.strokeThickness,
  });
  t.position.set(x, y);
  parent.addChild(t);
  return t;
}

function drawPiecePreview(g, type, cx, cy, cell, alpha = 1) {
  const def = TETROMINOES[type];
  if (!def) return;
  const cells = matrixCells(def.matrix);
  if (!cells.length) return;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of cells) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.y > maxY) maxY = c.y;
  }
  const w = (maxX - minX + 1) * cell;
  const h = (maxY - minY + 1) * cell;
  const ox = cx - w / 2 - minX * cell;
  const oy = cy - h / 2 - minY * cell;
  for (const c of cells) {
    drawBlock(g, ox + c.x * cell, oy + c.y * cell, cell, def.color, { alpha });
  }
}

export class ClassicScene extends BaseScene {
  constructor(app) {
    super(app);
    this.storage = app.platform.storage;
    this.storedBest = Number(this.storage.get('best_classic', 0)) || 0;
    this.best = this.storedBest;
    this.bestAtStart = this.storedBest;
    this.newRecord = false;

    this.game = new ClassicGame();
    this.game.consumeEvents();

    this.paused = false;
    this.over = false;
    this.overTimer = -1;
    this.repeats = {
      left: { active: false, t: 0, next: 0 },
      right: { active: false, t: 0, next: 0 },
      down: { active: false, t: 0, next: 0 },
    };
    this.cellAnims = new Map();
    this.lockedDirty = true;
    this.shakeState = null;
    this.drag = null;
    this.lastNextKey = '';
    this.lastHold = undefined;
    this.lastCanHold = undefined;
    this.lastScore = -1;
    this.lastBest = -1;
    this.lastLevel = -1;
    this.lastLines = -1;

    this.computeLayout();
    this.build();

    this.root.alpha = 0;
    this.tweens.add({ duration: 200, ease: Easing.outQuad, onUpdate: (p) => { this.root.alpha = p; } });
  }

  // ================= 布局 =================
  // 竖屏一屏铺满：顶部标题栏 → 四格数据栏 → 尽量大的棋盘 → 底部暂存/下一个 → 手势提示
  computeLayout() {
    const W = this.W;
    const H = this.H;
    const top = this.top;
    const bottom = this.bottom;
    const margin = 18;

    // ---- 顶部：返回 / 标题 / 暂停 ----
    this.headerTop = top + 2;
    this.headerCY = this.headerTop + 34;
    this.backPos = { cx: 62, cy: this.headerCY, r: 34 };
    this.pausePos = { cx: W - 62, cy: this.headerCY, r: 34 };
    this.titleY = this.headerTop + 26;
    this.subTitleY = this.headerTop + 63;
    const headerBottom = this.headerTop + 76;

    // ---- 顶部数据栏：分数 / 最高分 / 等级 / 消行 ----
    const statGap = 10;
    const statW = Math.floor((W - margin * 2 - statGap * 3) / 4);
    this.statsY = headerBottom + 4;
    this.statsH = 74;
    this.statCards = [0, 1, 2, 3].map((i) => {
      const x = margin + i * (statW + statGap);
      return { x, y: this.statsY, w: statW, h: this.statsH, cx: x + statW / 2 };
    });
    const statsBottom = this.statsY + this.statsH;

    // ---- 底部：暂存 + 下一个 + 手势提示 ----
    this.hintY = H - bottom - 18;
    this.cardsH = 146;
    this.cardsBottom = this.hintY - 22;
    this.cardsY = this.cardsBottom - this.cardsH;

    this.holdX = margin;
    this.holdY = this.cardsY;
    this.holdW = 190;
    this.holdH = this.cardsH;

    this.nextX = this.holdX + this.holdW + 10;
    this.nextY = this.cardsY;
    this.nextW = W - margin - this.nextX;
    this.nextH = this.cardsH;
    const slotPad = 12;
    const slotGap = 8;
    const slotW = Math.floor((this.nextW - slotPad * 2 - slotGap * 2) / 3);
    const slotH = 96;
    const slotY = this.nextY + 38;
    this.nextSlots = [0, 1, 2].map((i) => {
      const x = this.nextX + slotPad + i * (slotW + slotGap);
      return { x, y: slotY, w: slotW, h: slotH, cx: x + slotW / 2, cy: slotY + slotH / 2 };
    });

    // ---- 棋盘：占满中间剩余空间，按可用高度尽量放大 ----
    const boardTopMin = statsBottom + 8;
    const boardBottomMax = this.cardsY - 8;
    const availH = Math.max(ROWS * 28, boardBottomMax - boardTopMin);
    let cell = Math.floor(availH / ROWS);
    cell = Math.min(62, cell, Math.floor((W - 2 * margin) / COLS));
    cell = Math.max(28, cell);

    this.cell = cell;
    this.boardW = cell * COLS;
    this.boardH = cell * ROWS;
    this.boardX = Math.round((W - this.boardW) / 2);
    this.boardTop = Math.round(boardTopMin + Math.max(0, (availH - this.boardH) / 2));
    this.boardBottom = this.boardTop + this.boardH;
  }

  // ================= 构建 =================
  build() {
    this.boardLayer = new PIXI.Container();
    this.root.addChild(this.boardLayer);

    this.boardBackG = new PIXI.Graphics();
    this.lockedG = new PIXI.Graphics();
    this.ghostG = new PIXI.Graphics();
    this.activeG = new PIXI.Graphics();
    this.boardLayer.addChild(this.boardBackG, this.lockedG, this.ghostG, this.activeG);
    this.drawBoardBackground(this.boardBackG);
    this.physics = new PhysicsWorld(this.boardLayer);
    this.flashLayer = new PIXI.Container();
    this.boardLayer.addChild(this.flashLayer);

    this.panelLayer = new PIXI.Container();
    this.root.addChild(this.panelLayer);
    this.buildPanels();
    this.buildHeader();

    this.textFxLayer = new PIXI.Container();
    this.root.addChild(this.textFxLayer);

    // 重置视觉缓存
    this.cellAnims.clear();
    this.lockedDirty = true;
    this.shakeState = null;
    this.boardLayer.x = 0;
    this.boardLayer.y = 0;
    this.lastNextKey = '';
    this.lastHold = undefined;
    this.lastCanHold = undefined;
    this.lastScore = -1;
    this.lastBest = -1;
    this.lastLevel = -1;
    this.lastLines = -1;

    this.redrawLocked();
    this.redrawDynamic();
    this.redrawNext();
    this.redrawHold();
    this.updateHud(true);

    if (this.paused) {
      this.showPauseModal();
    } else if (this.over) {
      this.overTimer = -1;
      this.showGameOverModal();
    }
  }

  drawBoardBackground(g) {
    const { boardX, boardTop, boardW, boardH, cell } = this;
    drawPanel(g, boardX - 11, boardTop - 11, boardW + 22, boardH + 22, 24, {
      fill: 0x0a1124,
      fillAlpha: 0.96,
      stroke: 0x33456f,
      strokeWidth: 3,
    });
    g.beginFill(0x060b17, 0.96).drawRoundedRect(boardX - 2, boardTop - 2, boardW + 4, boardH + 4, 10).endFill();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = boardX + c * cell;
        const y = boardTop + r * cell;
        const fill = (r + c) % 2 === 0 ? 0x0f1932 : 0x0c152a;
        g.beginFill(fill, 0.92).drawRoundedRect(x + 1.5, y + 1.5, cell - 3, cell - 3, cell * 0.16).endFill();
      }
    }
  }

  buildHeader() {
    const layer = this.panelLayer;
    label(layer, '经典模式', 42, COLORS.text, this.W / 2, this.titleY, { letterSpacing: 3 });
    const sub = label(layer, 'TETRIS  ·  闯关', 18, COLORS.cyan, this.W / 2, this.subTitleY, { letterSpacing: 3, weight: 'normal' });
    sub.alpha = 0.82;

    this.backBtn = this.addButton(new CircleButton({
      cx: this.backPos.cx,
      cy: this.backPos.cy,
      r: this.backPos.r,
      icon: 'back',
      color: COLORS.textDim,
      onTap: () => this.leaveToMenu(),
    }));

    this.pauseBtn = this.addButton(new CircleButton({
      cx: this.pausePos.cx,
      cy: this.pausePos.cy,
      r: this.pausePos.r,
      icon: 'pause',
      color: COLORS.cyan,
      onTap: () => this.togglePause(),
    }));
  }

  buildPanels() {
    const layer = this.panelLayer;

    // ---- 顶部数据栏：分数 / 最高分 / 等级 / 消行 ----
    const cards = [
      { name: '分数', color: COLORS.amber },
      { name: '最高分', color: COLORS.text },
      { name: '等级', color: COLORS.cyan },
      { name: '消行', color: COLORS.green },
    ];
    const values = [];
    for (let i = 0; i < this.statCards.length; i++) {
      const c = this.statCards[i];
      const cardBg = new PIXI.Graphics();
      drawPanel(cardBg, c.x, c.y, c.w, c.h, 20, {
        fill: 0x101a31,
        fillAlpha: 0.94,
        stroke: 0x2c3d66,
        strokeWidth: 2,
      });
      layer.addChild(cardBg);
      label(layer, cards[i].name, 20, COLORS.textDim, c.cx, c.y + 22, { weight: 'normal' });
      values.push(label(layer, i === 2 ? '1' : '0', 32, cards[i].color, c.cx, c.y + 51));
    }
    [this.scoreText, this.bestText, this.levelText, this.linesText] = values;

    // ---- 暂存卡片 ----
    const holdBg = new PIXI.Graphics();
    drawPanel(holdBg, this.holdX, this.holdY, this.holdW, this.holdH, 24, {
      fill: 0x101a31,
      fillAlpha: 0.94,
      stroke: 0x2c3d66,
      strokeWidth: 2,
    });
    layer.addChild(holdBg);
    label(layer, '暂存', 22, COLORS.textDim, this.holdX + this.holdW / 2, this.holdY + 23);
    label(layer, '点此暂存', 16, COLORS.textMute, this.holdX + this.holdW / 2, this.holdY + this.holdH - 17, { weight: 'normal' });
    this.holdG = new PIXI.Graphics();
    layer.addChild(this.holdG);

    // ---- 下一个卡片（3 个预览槽） ----
    const nextBg = new PIXI.Graphics();
    drawPanel(nextBg, this.nextX, this.nextY, this.nextW, this.nextH, 24, {
      fill: 0x101a31,
      fillAlpha: 0.94,
      stroke: 0x2c3d66,
      strokeWidth: 2,
    });
    layer.addChild(nextBg);
    label(layer, '下一个', 21, COLORS.textDim, this.nextX + this.nextW / 2, this.nextY + 21);
    for (let i = 0; i < this.nextSlots.length; i++) {
      const s = this.nextSlots[i];
      if (i === 0) {
        nextBg.beginFill(COLORS.cyan, 0.08).drawRoundedRect(s.x, s.y, s.w, s.h, 18).endFill();
        nextBg.lineStyle(2, COLORS.cyan, 0.34).drawRoundedRect(s.x, s.y, s.w, s.h, 18);
        nextBg.lineStyle(0);
      } else {
        nextBg.beginFill(0x0b1428, 0.62).drawRoundedRect(s.x, s.y, s.w, s.h, 18).endFill();
      }
    }
    this.nextG = new PIXI.Graphics();
    layer.addChild(this.nextG);

    // ---- 手势操作提示 ----
    const hint = label(
      layer,
      '滑动移动 · 点按旋转 · 下滑软降 · 上滑硬降',
      20,
      COLORS.textDim,
      this.W / 2,
      this.hintY,
      { weight: 'normal' },
    );
    hint.alpha = 0.85;
  }

  // ================= 绘制 =================
  redrawLocked() {
    const g = this.lockedG;
    const { cell, boardX, boardTop } = this;
    g.clear();
    const grid = this.game.grid;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const color = grid[r][c];
        if (!color) continue;
        const anim = this.cellAnims.get(`${c},${r}`);
        let scale = 1;
        if (anim) {
          const p = Math.min(1, Math.max(0, (this.time - anim.start) / 160));
          scale = 0.72 + 0.28 * Easing.outBack(p);
        }
        drawBlock(g, boardX + c * cell, boardTop + r * cell, cell, color, { scale: Math.min(scale, 1.12) });
      }
    }
  }

  redrawDynamic() {
    const ghostG = this.ghostG;
    const activeG = this.activeG;
    ghostG.clear();
    activeG.clear();
    const cur = this.game.current;
    if (!cur || this.game.state !== 'playing') return;
    const { cell, boardX, boardTop } = this;
    const gy = this.game.ghostY();
    const matrix = cur.matrix;

    if (gy !== cur.y) {
      for (let r = 0; r < matrix.length; r++) {
        for (let c = 0; c < matrix[r].length; c++) {
          if (!matrix[r][c]) continue;
          const y = gy + r;
          if (y < 0 || y >= ROWS) continue;
          drawBlock(ghostG, boardX + (cur.x + c) * cell, boardTop + y * cell, cell, cur.color, { ghost: true, alpha: 0.85 });
        }
      }
    }

    if (this.over) return;
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (!matrix[r][c]) continue;
        const y = cur.y + r;
        if (y < 0 || y >= ROWS) continue;
        drawBlock(activeG, boardX + (cur.x + c) * cell, boardTop + y * cell, cell, cur.color, {});
      }
    }
  }

  redrawNext() {
    const g = this.nextG;
    g.clear();
    for (let i = 0; i < 3; i++) {
      const type = this.game.next[i];
      const s = this.nextSlots[i];
      if (type && s) drawPiecePreview(g, type, s.cx, s.cy, 25, i === 0 ? 1 : 0.86);
    }
    this.lastNextKey = this.game.next.join('');
  }

  redrawHold() {
    const g = this.holdG;
    g.clear();
    const cx = this.holdX + this.holdW / 2;
    const cy = this.holdY + 74;
    if (this.game.hold) {
      drawPiecePreview(g, this.game.hold, cx, cy, 23, this.game.canHold ? 1 : 0.42);
    } else {
      // 空槽占位
      const cell = 20;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          drawBlock(g, cx - cell + c * cell, cy - cell + r * cell, cell, 0x40548a, { ghost: true, alpha: 0.22 });
        }
      }
    }
    this.lastHold = this.game.hold === null ? '-' : this.game.hold;
    this.lastCanHold = this.game.canHold;
  }

  updateHud(force = false) {
    const game = this.game;
    if (force || game.score !== this.lastScore) {
      this.lastScore = game.score;
      setText(this.scoreText, formatScore(game.score));
    }
    const best = Math.max(this.best, game.score);
    if (force || best !== this.lastBest) {
      this.lastBest = best;
      setText(this.bestText, formatScore(best));
    }
    if (force || game.level !== this.lastLevel) {
      this.lastLevel = game.level;
      setText(this.levelText, String(game.level));
    }
    if (force || game.lines !== this.lastLines) {
      this.lastLines = game.lines;
      setText(this.linesText, String(game.lines));
    }
  }

  floatText(str, x, y, color, size, life = 800, delay = 0, rise = 46) {
    const start = () => {
      if (!this.alive) return;
      const t = makeText(str, size, color, {
        ax: 0.5,
        ay: 0.5,
        stroke: '#050a18',
        strokeThickness: Math.max(3, Math.round(size * 0.12)),
      });
      t.position.set(x, y);
      this.textFxLayer.addChild(t);
      this.tweens.add({
        duration: life,
        ease: Easing.outCubic,
        onUpdate: (p) => {
          const a = p < 0.12 ? p / 0.12 : p > 0.62 ? Math.max(0, (1 - p) / 0.38) : 1;
          t.alpha = a;
          t.y = y - rise * p;
          const s = p < 0.16 ? 0.7 + 0.3 * (p / 0.16) + 0.08 * Math.sin((p / 0.16) * Math.PI) : 1;
          t.scale.set(s);
        },
        onComplete: () => {
          if (t.parent) t.parent.removeChild(t);
          t.destroy();
        },
      });
    };
    if (delay > 0) this.tweens.delay(delay, start);
    else start();
  }

  startShake(amp, dur) {
    this.shakeState = { t: 0, dur, amp };
  }

  updateShake(dt) {
    const s = this.shakeState;
    if (!s) return;
    s.t += dt;
    if (s.t >= s.dur) {
      this.shakeState = null;
      if (this.boardLayer) {
        this.boardLayer.x = 0;
        this.boardLayer.y = 0;
      }
      return;
    }
    const k = 1 - s.t / s.dur;
    if (this.boardLayer) {
      this.boardLayer.x = Math.sin(s.t * 0.085) * s.amp * k;
      this.boardLayer.y = Math.cos(s.t * 0.11) * s.amp * 0.55 * k;
    }
  }

  // ================= 事件处理 =================
  handleGameEvents() {
    const evts = this.game.consumeEvents();
    for (const evt of evts) {
      if (evt.type === 'lock') {
        for (const c of evt.cells) this.cellAnims.set(`${c.x},${c.y}`, { start: this.time });
        this.lockedDirty = true;
        if (evt.hard) this.sfx.drop();
        else this.sfx.lock();
      } else if (evt.type === 'hold') {
        this.sfx.hold();
      } else if (evt.type === 'clear') {
        this.cellAnims.clear();
        this.lockedDirty = true;
        this.sfx.clear(evt.count, evt.combo);
        this.app.platform.vibrate();
        if (this.physics) this.physics.explodeCells(evt.cells, this.cell, this.boardX, this.boardTop);

        for (const r of evt.rows) {
          const g = new PIXI.Graphics();
          g.beginFill(0xffffff, 0.92)
            .drawRoundedRect(this.boardX, this.boardTop + r * this.cell + 2, this.boardW, this.cell - 4, this.cell * 0.22)
            .endFill();
          g.beginFill(evt.count >= 4 ? 0xff9de8 : 0x9ff3ff, 0.55)
            .drawRoundedRect(this.boardX + 4, this.boardTop + r * this.cell + 6, this.boardW - 8, (this.cell - 12) * 0.45, this.cell * 0.16)
            .endFill();
          g.alpha = 0;
          this.flashLayer.addChild(g);
          this.tweens.add({
            duration: 270,
            ease: Easing.outQuad,
            onUpdate: (p) => { g.alpha = 0.95 * (1 - p); },
            onComplete: () => {
              if (g.parent) g.parent.removeChild(g);
              g.destroy();
            },
          });
        }

        const gainColor = evt.count >= 4 ? COLORS.pink : COLORS.amber;
        this.floatText(`+${formatScore(evt.gained)}`, this.W / 2, this.boardTop + this.boardH * 0.42, gainColor, 48, 800, 0, 52);
        if (evt.combo > 1) {
          this.floatText(`连击 x${evt.combo}`, this.W / 2, this.boardTop + this.boardH * 0.42 + 52, COLORS.cyan, 26, 780, 70, 36);
        }
        if (evt.levelUp) {
          this.sfx.levelUp();
          this.floatText(`LEVEL ${evt.level}`, this.W / 2, this.boardTop + this.boardH * 0.28, COLORS.cyan, 44, 950, 130, 40);
        }
        if (evt.count >= 4) this.startShake(7, 250);
        else if (evt.count >= 2) this.startShake(3.5, 160);
      } else if (evt.type === 'gameover') {
        this.handleGameOver();
      }
    }
  }

  handleGameOver() {
    if (this.over) return;
    this.over = true;
    this.drag = null;
    this.stopAllRepeats();
    this.game.softDrop = false;
    this.newRecord = this.game.score > this.bestAtStart && this.game.score > 0;
    this.commitBest();
    this.sfx.gameOver();
    this.app.platform.vibrate();
    this.overTimer = 420;
    this.cancelPressed();
  }

  commitBest() {
    if (this.game.score > this.storedBest) {
      this.storedBest = this.game.score;
      this.storage.set('best_classic', this.storedBest);
    }
    if (this.storedBest > this.best) this.best = this.storedBest;
  }

  // ================= 操作 =================
  canPlay() {
    return !this.paused && !this.over && !this.modalOpen && this.game.state === 'playing';
  }

  startRepeat(name) {
    if (!this.canPlay()) return;
    const r = this.repeats[name];
    if (!r || r.active) return;
    r.active = true;
    r.t = 0;
    r.next = 180;
    if (name === 'left') this.doMove(-1);
    else if (name === 'right') this.doMove(1);
    else if (name === 'down') {
      this.sfx.soft();
      this.game.softDropStep();
    }
  }

  stopRepeat(name) {
    const r = this.repeats[name];
    if (!r) return;
    r.active = false;
    r.t = 0;
    if (name === 'down') this.game.softDrop = false;
  }

  stopAllRepeats() {
    for (const key of ['left', 'right', 'down']) {
      this.repeats[key].active = false;
      this.repeats[key].t = 0;
    }
    this.game.softDrop = false;
  }

  processRepeats(dt) {
    for (const name of ['left', 'right']) {
      const r = this.repeats[name];
      if (!r.active) continue;
      r.t += dt;
      let guard = 0;
      while (r.t >= r.next && guard < 8) {
        guard += 1;
        r.t -= r.next;
        r.next = 55;
        this.doMove(name === 'left' ? -1 : 1);
      }
    }
  }

  doMove(dx) {
    if (!this.canPlay()) return;
    this.sfx.move();
    this.game.move(dx);
  }

  doRotate(dir) {
    if (!this.canPlay()) return;
    if (this.game.rotate(dir)) this.sfx.rotate();
  }

  doHardDrop() {
    if (!this.canPlay()) return;
    this.game.hardDrop();
    this.handleGameEvents();
    this.updateHud();
  }

  doHold() {
    if (!this.canPlay()) return;
    if (this.game.holdPiece()) {
      this.handleGameEvents();
      this.updateHud();
    } else {
      this.sfx.invalid();
    }
  }

  // ================= 暂停/结束 =================
  drawModalPanel(parent, px, py, pw, ph, accent) {
    const g = new PIXI.Graphics();
    drawPanel(g, px, py, pw, ph, 38, {
      fill: 0x111a30,
      fillAlpha: 0.985,
      stroke: accent,
      strokeWidth: 2.5,
      strokeAlpha: 0.5,
    });
    g.beginFill(accent, 0.08).drawRoundedRect(px + 4, py + 4, pw - 8, 160, 34).endFill();
    g.beginFill(accent, 0.9).drawRoundedRect(this.W / 2 - 34, py + 22, 68, 6, 3).endFill();
    parent.addChild(g);
  }

  showPauseModal() {
    if (this.modalOpen) this.closeModal();
    const W = this.W;
    const H = this.H;
    const g = this.createModalLayer(0.8);
    const pw = 590;
    const ph = 556;
    const px = (W - pw) / 2;
    const py = Math.round(H / 2 - ph / 2);
    this.drawModalPanel(g, px, py, pw, ph, COLORS.cyan);
    label(g, '游戏已暂停', 44, COLORS.text, W / 2, py + 86);
    label(g, '休息一下，随时回来', 24, COLORS.textDim, W / 2, py + 138, { weight: 'normal' });

    const chip = new PIXI.Graphics();
    chip.beginFill(0x0a1226, 0.9).drawRoundedRect(W / 2 - 170, py + 170, 340, 58, 29).endFill();
    chip.lineStyle(2, COLORS.amber, 0.28).drawRoundedRect(W / 2 - 170, py + 170, 340, 58, 29);
    chip.lineStyle(0);
    g.addChild(chip);
    label(g, `当前得分  ${formatScore(this.game.score)}`, 26, COLORS.amber, W / 2, py + 200);

    this.addButton(new PillButton({
      x: W / 2 - 190, y: py + 250, w: 380, h: 84,
      label: '继续游戏', icon: 'play', color: COLORS.cyan,
      onTap: () => this.resumeGame(),
    }), true);
    this.addButton(new PillButton({
      x: W / 2 - 190, y: py + 348, w: 380, h: 82,
      label: '重新开始', icon: 'restart', color: COLORS.amber, variant: 'ghost',
      onTap: () => this.restartGame(),
    }), true);
    this.addButton(new PillButton({
      x: W / 2 - 190, y: py + 444, w: 380, h: 78,
      label: '返回主页', icon: 'back', color: 0xa9b8d8, variant: 'ghost', fontSize: 28,
      onTap: () => this.leaveToMenu(),
    }), true);
  }

  showGameOverModal() {
    if (this.modalOpen) this.closeModal();
    const W = this.W;
    const H = this.H;
    const g = this.createModalLayer(0.82);
    const pw = 610;
    const ph = 640;
    const px = (W - pw) / 2;
    const py = Math.round(H / 2 - ph / 2);
    const accent = this.newRecord ? COLORS.amber : COLORS.cyan;
    this.drawModalPanel(g, px, py, pw, ph, accent);

    label(g, '游戏结束', 46, COLORS.text, W / 2, py + 86);
    if (this.newRecord) {
      const badge = new PIXI.Graphics();
      badge.beginFill(COLORS.amber, 0.16).drawRoundedRect(W / 2 - 104, py + 122, 208, 46, 23).endFill();
      badge.lineStyle(2, COLORS.amber, 0.6).drawRoundedRect(W / 2 - 104, py + 122, 208, 46, 23);
      badge.lineStyle(0);
      g.addChild(badge);
      label(g, '★ 新纪录 ★', 24, COLORS.amber, W / 2, py + 146);
    } else {
      label(g, '再接再厉，下一局更强', 24, COLORS.textDim, W / 2, py + 146, { weight: 'normal' });
    }

    label(g, '本局得分', 22, COLORS.textDim, W / 2, py + 194, { weight: 'normal' });
    const scoreStr = formatScore(this.game.score);
    label(g, scoreStr, scoreStr.length > 6 ? 62 : 76, COLORS.amber, W / 2, py + 258);

    const cols = [
      { name: '等级', value: String(this.game.level), color: COLORS.cyan },
      { name: '消行', value: String(this.game.lines), color: COLORS.green },
      { name: '最高分', value: formatScore(this.best), color: COLORS.text },
    ];
    for (let i = 0; i < 3; i++) {
      const cx = W / 2 + (i - 1) * 180;
      const card = new PIXI.Graphics();
      card.beginFill(0x0a1226, 0.9).drawRoundedRect(cx - 82, py + 318, 164, 96, 20).endFill();
      card.lineStyle(2, 0x2c3d66, 0.7).drawRoundedRect(cx - 82, py + 318, 164, 96, 20);
      card.lineStyle(0);
      g.addChild(card);
      label(g, cols[i].name, 20, COLORS.textDim, cx, py + 344, { weight: 'normal' });
      label(g, cols[i].value, 30, cols[i].color, cx, py + 382);
    }

    this.addButton(new PillButton({
      x: W / 2 - 195, y: py + 442, w: 390, h: 88,
      label: '再来一局', icon: 'restart', color: COLORS.cyan,
      onTap: () => this.restartGame(),
    }), true);
    this.addButton(new PillButton({
      x: W / 2 - 195, y: py + 546, w: 390, h: 78,
      label: '返回主页', icon: 'back', color: 0xa9b8d8, variant: 'ghost', fontSize: 28,
      onTap: () => this.leaveToMenu(),
    }), true);
  }

  togglePause() {
    if (this.over) return;
    if (this.paused) {
      this.resumeGame();
      return;
    }
    if (this.modalOpen) return;
    this.paused = true;
    this.drag = null;
    this.stopAllRepeats();
    this.commitBest();
    this.sfx.click();
    this.showPauseModal();
  }

  resumeGame() {
    if (!this.paused) return;
    this.sfx.click();
    this.closeModal();
    this.paused = false;
    this.cancelPressed();
  }

  restartGame() {
    this.sfx.click();
    this.app.showScreen('classic');
  }

  leaveToMenu() {
    this.commitBest();
    this.sfx.back();
    this.app.showScreen('menu');
  }

  // ================= 手势控制 =================
  // 触屏手势（棋盘或屏幕空白处均可）：
  //   左右滑动 → 逐格左右移动；下滑 → 软降；上滑或快速下滑 → 硬降；点按 → 顺时针旋转
  pointerDown(x, y, id) {
    if (this.tryButtonDown(x, y, id)) return;
    if (this.modalOpen || this.paused || this.over) return;
    if (rectContains(x, y, this.holdX, this.holdY, this.holdW, this.holdH)) {
      this.doHold();
      return;
    }
    if (!this.canPlay()) return;
    this.drag = {
      x0: x,
      y0: y,
      x,
      y,
      t0: Date.now(),
      mode: null, // null=未判定 | 'h'=横向移动 | 'down'=下滑 | 'up'=上滑硬降 | 'done'=已硬降
      accX: 0,
      accY: 0,
      hardDropped: false,
    };
  }

  pointerMove(x, y, id) {
    if (this.drag) this.moveGesture(x, y);
  }

  pointerUp(x, y, id) {
    if (this.tryButtonUp(x, y, id)) return;
    const d = this.drag;
    if (!d) return;
    // 用抬起时的最终坐标再处理一次，避免丢失最后一段位移
    this.moveGesture(x, y);
    this.drag = null;
    if (d.hardDropped || d.mode === 'up' || d.mode === 'done') return;
    if (d.mode === null) {
      const dx = x - d.x0;
      const dy = y - d.y0;
      const dead = Math.max(12, this.cell * 0.3);
      // 未滑出死区即视为点按（按住不动再抬起同样旋转，避免低端机抬手延迟导致失效）
      if (dx * dx + dy * dy <= dead * dead) {
        this.doRotate(1); // 点按旋转
      }
    } else if (d.mode === 'down') {
      // 短促而快速的下滑兜底判定为硬降
      const dy = y - d.y0;
      const dt = Math.max(1, Date.now() - d.t0);
      if (dt <= 320 && dy >= this.cell * 1.4 && dy / dt >= 0.3) this.doHardDrop();
    }
  }

  pointerCancel(id) {
    this.cancelPressed(id);
    this.drag = null;
  }

  doSoftStep() {
    if (!this.canPlay()) return;
    if (this.game.softDropStep()) this.sfx.soft();
  }

  moveGesture(x, y) {
    const d = this.drag;
    if (!d || d.mode === 'up' || d.mode === 'done') return;
    const cell = this.cell;
    const prevX = d.x;
    const prevY = d.y;
    d.x = x;
    d.y = y;
    const dx = x - d.x0;
    const dy = y - d.y0;
    const dead = Math.max(12, cell * 0.3);

    if (d.mode === null) {
      if (Math.abs(dx) < dead && Math.abs(dy) < dead) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.1) {
        if (dy < 0) {
          // 上滑：立即硬降
          d.mode = 'up';
          d.hardDropped = true;
          this.doHardDrop();
          return;
        }
        d.mode = 'down';
        d.accX = 0;
        d.accY = dy - dead;
      } else {
        d.mode = 'h';
        d.accX = dx;
        d.accY = 0;
      }
    } else if (d.mode === 'h') {
      // 方向锁定后：把后续位移继续累加，横向达到一格距离就移动一格
      d.accX += x - prevX;
    } else if (d.mode === 'down') {
      // 方向锁定后：把后续位移继续累加，下滑达到一格距离就软降一格
      d.accY += y - prevY;
    }

    if (d.mode === 'h') {
      const stepX = Math.max(26, cell * 0.8);
      let guard = 0;
      while (d.accX >= stepX && guard < 8) {
        d.accX -= stepX;
        guard += 1;
        this.doMove(1);
      }
      while (d.accX <= -stepX && guard < 16) {
        d.accX += stepX;
        guard += 1;
        this.doMove(-1);
      }
      if (d.accX > stepX) d.accX = stepX;
      else if (d.accX < -stepX) d.accX = -stepX;
    } else if (d.mode === 'down') {
      const dt = Math.max(1, Date.now() - d.t0);
      // 快速下滑：滑动距离足够且速度够快时判定为硬降（慢速下滑仍是逐格软降）
      if (dt <= 320 && dy >= cell * 1.4 && dy / dt >= 0.3) {
        d.hardDropped = true;
        d.mode = 'done';
        this.doHardDrop();
        return;
      }
      const stepY = Math.max(24, cell * 0.66);
      let guard = 0;
      while (d.accY >= stepY && guard < 12) {
        d.accY -= stepY;
        guard += 1;
        this.doSoftStep();
      }
      if (d.accY > stepY) d.accY = stepY;
    }
  }

  onBlur() {
    this.drag = null;
    this.stopAllRepeats();
    if (!this.modalOpen && !this.over && !this.paused && this.game.state === 'playing') {
      this.togglePause();
    }
  }

  keyDown(code, repeat) {
    if (this.modalOpen) {
      if (this.over) {
        if (code === 'Enter' || code === 'Space') this.restartGame();
      } else if (this.paused) {
        if (code === 'KeyP' || code === 'Escape' || code === 'Enter') this.resumeGame();
      }
      return;
    }
    if (this.over) return;
    if (code === 'KeyP' || code === 'Escape') {
      if (!repeat) this.togglePause();
      return;
    }
    if (repeat) return;
    if (code === 'ArrowLeft') this.startRepeat('left');
    else if (code === 'ArrowRight') this.startRepeat('right');
    else if (code === 'ArrowDown') this.startRepeat('down');
    else if (code === 'ArrowUp' || code === 'KeyX') this.doRotate(1);
    else if (code === 'KeyZ') this.doRotate(-1);
    else if (code === 'Space') this.doHardDrop();
    else if (code === 'KeyC' || code === 'ShiftLeft' || code === 'ShiftRight') this.doHold();
  }

  keyUp(code) {
    if (code === 'ArrowLeft') this.stopRepeat('left');
    else if (code === 'ArrowRight') this.stopRepeat('right');
    else if (code === 'ArrowDown') this.stopRepeat('down');
  }

  // ================= 每帧更新 =================
  onUpdate(dtMs) {
    if (this.over && this.overTimer >= 0 && !this.modalOpen) {
      this.overTimer -= dtMs;
      if (this.overTimer <= 0) {
        this.overTimer = -1;
        this.showGameOverModal();
      }
    }

    const playing = !this.paused && !this.over && !this.modalOpen && this.game.state === 'playing';
    if (playing) {
      this.processRepeats(dtMs);
      this.game.softDrop = this.repeats.down.active;
      this.game.update(dtMs);
      this.handleGameEvents();
    }

    this.updateShake(dtMs);

    if (this.cellAnims.size) {
      for (const [key, a] of this.cellAnims) {
        if (this.time - a.start >= 170) this.cellAnims.delete(key);
      }
      this.lockedDirty = true;
    }
    if (this.lockedDirty) {
      this.redrawLocked();
      this.lockedDirty = false;
    }
    this.redrawDynamic();
    this.updateHud();

    const nextKey = this.game.next.join('');
    if (nextKey !== this.lastNextKey) this.redrawNext();
    const holdKey = this.game.hold === null ? '-' : this.game.hold;
    if (holdKey !== this.lastHold || this.game.canHold !== this.lastCanHold) this.redrawHold();

    // 物理碎屑
    if (this.physics) this.physics.update(dtMs);
  }

  cancelDrag() {
    this.drag = null;
    this.stopAllRepeats();
    this.cancelPressed();
    if (this.physics) {
      this.physics.destroy();
      this.physics = null;
    }
    this.shakeState = null;
  }

  onDestroy() {
    this.drag = null;
    this.stopAllRepeats();
    if (this.physics) {
      this.physics.destroy();
      this.physics = null;
    }
  }
}
