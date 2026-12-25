import * as PIXI from 'pixi.js';
import { BaseScene } from './BaseScene.js';
import { COLORS } from '../ui/theme.js';
import { drawBlock, drawPanel } from '../ui/draw.js';
import { makeText, setText, CircleButton, PillButton } from '../ui/widgets.js';
import { Easing } from '../core/tween.js';
import { clamp, formatScore, rectContains } from '../core/utils.js';
import { ChallengeGame, BOARD_SIZE, START_TIME } from '../game/ChallengeGame.js';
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

function trayCellSize(piece) {
  const maxDim = Math.max(piece.w, piece.h);
  if (maxDim <= 2) return 50;
  return Math.min(44, Math.floor(150 / maxDim));
}

/** 以原点为中心绘制方块组 */
function drawPieceGfx(g, piece, cell) {
  const bw = piece.w * cell;
  const bh = piece.h * cell;
  for (const c of piece.cells) {
    drawBlock(g, c.x * cell - bw / 2, c.y * cell - bh / 2, cell, piece.color, {});
  }
}

export class ChallengeScene extends BaseScene {
  constructor(app) {
    super(app);
    this.storage = app.platform.storage;
    this.storedBest = Number(this.storage.get('best_challenge', 0)) || 0;
    this.best = this.storedBest;
    this.bestAtStart = this.storedBest;
    this.newRecord = false;

    this.game = new ChallengeGame();
    this.game.consumeEvents();

    this.paused = false;
    this.over = false;
    this.overReason = '';
    this.overTimer = -1;

    this.drag = null;
    this.returning = null;
    this.trayViews = [];
    this.cellAnims = new Map();
    this.gridDirty = true;
    this.shakeState = null;
    this.lastScore = -1;
    this.lastBest = -1;
    this.lastCombo = -1;
    this.lastTickSec = -1;

    this.computeLayout();
    this.build();

    this.root.alpha = 0;
    this.tweens.add({ duration: 200, ease: Easing.outQuad, onUpdate: (p) => { this.root.alpha = p; } });
  }

  // ================= 布局 =================
  computeLayout() {
    const W = this.W;
    const H = this.H;
    const top = this.top;
    const bottom = this.bottom;

    this.backPos = { cx: 58, cy: top + 36, r: 31 };
    this.pausePos = { cx: W - 58, cy: top + 36, r: 31 };
    this.titleY = top + 29;
    this.subTitleY = top + 66;

    this.hudY = top + 84;
    this.hudH = 70;
    this.hudBoxW = 220;
    this.hudGap = 15;
    this.hudX0 = (W - (this.hudBoxW * 3 + this.hudGap * 2)) / 2;

    this.timerX = 40;
    this.timerW = W - 80;
    this.timerH = 26;
    this.timerY = this.hudY + this.hudH + 18;

    this.trayPanelW = 690;
    this.trayPanelH = 226;
    this.trayX = (W - this.trayPanelW) / 2;
    this.trayY = H - bottom - this.trayPanelH;

    this.boardPad = 12;
    const boardTopMin = this.timerY + this.timerH + 60;
    const boardBottomMax = this.trayY - 18;
    const availOuter = boardBottomMax - boardTopMin;
    let cell = Math.floor((availOuter - this.boardPad * 2) / BOARD_SIZE);
    cell = Math.min(78, cell);
    cell = Math.max(48, cell);
    this.cell = cell;
    this.innerSize = cell * BOARD_SIZE;
    this.boardOuter = this.innerSize + this.boardPad * 2;
    this.boardX = Math.round((W - this.boardOuter) / 2);
    this.boardTop = Math.round(boardTopMin + Math.max(0, (availOuter - this.boardOuter) / 2));
    this.innerX = this.boardX + this.boardPad;
    this.innerY = this.boardTop + this.boardPad;
    this.boardBottom = this.innerY + this.innerSize;
    this.hintY = (this.boardTop + this.boardOuter + this.trayY) / 2;
    this.showHint = this.trayY - (this.boardTop + this.boardOuter) >= 34;

    this.slotW = 210;
    this.slotH = 194;
    this.slotGap = 14;
    const totalSlots = this.slotW * 3 + this.slotGap * 2;
    const slotStartX = (W - totalSlots) / 2;
    this.slotY = this.trayY + 16;
    this.slots = [0, 1, 2].map((i) => ({
      x: slotStartX + i * (this.slotW + this.slotGap),
      y: this.slotY,
      w: this.slotW,
      h: this.slotH,
    }));
  }

  // ================= 构建 =================
  build() {
    this.boardGroup = new PIXI.Container();
    this.root.addChild(this.boardGroup);

    this.boardFrameG = new PIXI.Graphics();
    this.cellsG = new PIXI.Graphics();
    this.ghostG = new PIXI.Graphics();
    this.flashLayer = new PIXI.Container();
    this.boardGroup.addChild(this.boardFrameG, this.cellsG, this.ghostG, this.flashLayer);
    this.drawBoardFrame(this.boardFrameG);
    this.physics = new PhysicsWorld(this.boardGroup);

    this.hudLayer = new PIXI.Container();
    this.root.addChild(this.hudLayer);
    this.buildHud();

    this.trayLayer = new PIXI.Container();
    this.root.addChild(this.trayLayer);
    this.drawTrayBg();

    this.dragLayer = new PIXI.Container();
    this.root.addChild(this.dragLayer);

    this.textFxLayer = new PIXI.Container();
    this.root.addChild(this.textFxLayer);

    this.addButton(new CircleButton({
      cx: this.backPos.cx, cy: this.backPos.cy, r: this.backPos.r,
      icon: 'back', color: COLORS.textDim,
      onTap: () => this.leaveToMenu(),
    }));
    this.addButton(new CircleButton({
      cx: this.pausePos.cx, cy: this.pausePos.cy, r: this.pausePos.r,
      icon: 'pause', color: COLORS.pink,
      onTap: () => this.togglePause(),
    }));

    // 重置视觉状态
    this.drag = null;
    this.returning = null;
    this.trayViews = [];
    this.cellAnims.clear();
    this.gridDirty = true;
    this.shakeState = null;
    this.boardGroup.x = 0;
    this.boardGroup.y = 0;
    this.lastScore = -1;
    this.lastBest = -1;
    this.lastCombo = -1;
    this.lastTickSec = -1;

    this.ghostG.clear();
    this.rebuildTray();
    this.redrawGrid();
    this.updateHud(true);
    this.updateTimer();

    if (this.paused) {
      this.showPauseModal();
    } else if (this.over) {
      this.overTimer = -1;
      this.showGameOverModal();
    }
  }

  drawBoardFrame(g) {
    const { boardX, boardTop, boardOuter, innerX, innerY, innerSize, cell } = this;
    drawPanel(g, boardX, boardTop, boardOuter, boardOuter, 28, {
      fill: 0x0a1124,
      fillAlpha: 0.96,
      stroke: 0x33456f,
      strokeWidth: 2.5,
    });
    g.beginFill(0x060b17, 0.96).drawRoundedRect(innerX - 5, innerY - 5, innerSize + 10, innerSize + 10, 15).endFill();
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const x = innerX + c * cell;
        const y = innerY + r * cell;
        const fill = (r + c) % 2 === 0 ? 0x0f1932 : 0x0c152a;
        g.beginFill(fill, 0.94).drawRoundedRect(x + 2.5, y + 2.5, cell - 5, cell - 5, cell * 0.17).endFill();
      }
    }
  }

  drawTrayBg() {
    const g = new PIXI.Graphics();
    drawPanel(g, this.trayX, this.trayY, this.trayPanelW, this.trayPanelH, 28, {
      fill: 0x0e172c,
      fillAlpha: 0.94,
      stroke: 0x2a3a61,
      strokeWidth: 2,
    });
    for (const s of this.slots) {
      g.beginFill(0x0a1226, 0.8).drawRoundedRect(s.x, s.y, s.w, s.h, 22).endFill();
      g.lineStyle(2, 0x223257, 0.9).drawRoundedRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2, 21);
      g.lineStyle(0);
      // 槽底的一点高光
      g.beginFill(0xffffff, 0.025).drawRoundedRect(s.x + 10, s.y + 8, s.w - 20, s.h * 0.42, 16).endFill();
    }
    this.trayLayer.addChild(g);
    this.trayBgG = g;

    if (this.showHint) {
      const hint = label(this.hudLayer, '拖动方块到棋盘 · 满行或满列即可消除', 19, COLORS.textMute, this.W / 2, this.hintY, { weight: 'normal', letterSpacing: 1 });
      hint.alpha = 0.95;
    }
  }

  buildHud() {
    const layer = this.hudLayer;
    const W = this.W;

    label(layer, '挑战模式', 36, COLORS.text, W / 2, this.titleY, { letterSpacing: 2 });
    const sub = label(layer, 'PUZZLE  ·  限时消除', 17, COLORS.pink, W / 2, this.subTitleY, { letterSpacing: 3, weight: 'normal' });
    sub.alpha = 0.85;

    const defs = [
      { key: 'score', label: '分数', color: COLORS.amber },
      { key: 'best', label: '最高分', color: COLORS.text },
      { key: 'combo', label: '连击', color: COLORS.pink },
    ];
    const g = new PIXI.Graphics();
    layer.addChild(g);
    for (let i = 0; i < 3; i++) {
      const x = this.hudX0 + i * (this.hudBoxW + this.hudGap);
      const y = this.hudY;
      g.beginFill(0x101a31, 0.92).drawRoundedRect(x, y, this.hudBoxW, this.hudH, 20).endFill();
      g.lineStyle(2, 0x2c3d66, 0.75).drawRoundedRect(x + 1, y + 1, this.hudBoxW - 2, this.hudH - 2, 19);
      g.lineStyle(0);
      label(layer, defs[i].label, 19, COLORS.textDim, x + 20, y + 21, { ax: 0, weight: 'normal' });
      const value = label(layer, '0', 31, defs[i].color, x + 20, y + 48, { ax: 0 });
      if (defs[i].key === 'score') this.scoreText = value;
      else if (defs[i].key === 'best') this.bestText = value;
      else this.comboText = value;
    }

    // 倒计时条
    const barBg = new PIXI.Graphics();
    barBg.beginFill(0x02040a, 0.35).drawRoundedRect(this.timerX, this.timerY + 4, this.timerW, this.timerH, this.timerH / 2).endFill();
    barBg.beginFill(0x0b1428, 1).drawRoundedRect(this.timerX, this.timerY, this.timerW, this.timerH, this.timerH / 2).endFill();
    barBg.lineStyle(2, 0x2c3d66, 0.9).drawRoundedRect(this.timerX + 1, this.timerY + 1, this.timerW - 2, this.timerH - 2, this.timerH / 2 - 1);
    barBg.lineStyle(0);
    layer.addChild(barBg);
    this.timerFillG = new PIXI.Graphics();
    layer.addChild(this.timerFillG);
    this.timerText = label(layer, '', 21, COLORS.white, W / 2, this.timerY + this.timerH / 2, {
      stroke: '#04101f', strokeThickness: 4,
    });
  }

  // ================= 托盘/棋盘绘制 =================
  rebuildTray() {
    for (const v of this.trayViews) {
      if (v && v.container) {
        if (v.container.parent) v.container.parent.removeChild(v.container);
        v.container.destroy({ children: true });
      }
    }
    this.trayViews = [];
    for (let i = 0; i < 3; i++) {
      const piece = this.game.tray[i];
      if (!piece) {
        this.trayViews[i] = null;
        continue;
      }
      const tc = trayCellSize(piece);
      const slot = this.slots[i];
      const cx = slot.x + slot.w / 2;
      const cy = slot.y + slot.h / 2 - 4;
      const container = new PIXI.Container();
      container.position.set(cx, cy);
      const gfx = new PIXI.Graphics();
      drawPieceGfx(gfx, piece, tc);
      container.addChild(gfx);
      this.trayLayer.addChild(container);
      this.trayViews[i] = { container, tc, cx, cy, piece };
    }
  }

  removeTrayView(idx) {
    const v = this.trayViews[idx];
    if (v && v.container) {
      if (v.container.parent) v.container.parent.removeChild(v.container);
      v.container.destroy({ children: true });
    }
    this.trayViews[idx] = null;
  }

  redrawGrid() {
    const g = this.cellsG;
    g.clear();
    const { cell, innerX, innerY } = this;
    const grid = this.game.grid;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const color = grid[r][c];
        if (!color) continue;
        let scale = 1;
        const anim = this.cellAnims.get(`${c},${r}`);
        if (anim) {
          const p = clamp((this.time - anim.start) / 170, 0, 1);
          scale = Math.min(1.12, 0.55 + 0.45 * Easing.outBack(p));
        }
        drawBlock(g, innerX + c * cell, innerY + r * cell, cell, color, { scale });
      }
    }
  }

  redrawGhost() {
    const g = this.ghostG;
    g.clear();
    const d = this.drag;
    if (!d) return;
    const ghost = d.ghost;
    if (!ghost) return;
    const { cell, innerX, innerY } = this;
    const color = ghost.valid ? d.piece.color : COLORS.red;
    for (const c of d.piece.cells) {
      const gx = ghost.ax + c.x;
      const gy = ghost.ay + c.y;
      if (gx < 0 || gx >= BOARD_SIZE || gy < 0 || gy >= BOARD_SIZE) continue;
      drawBlock(g, innerX + gx * cell, innerY + gy * cell, cell, color, { ghost: true, alpha: 0.95 });
    }
    if (ghost.valid) {
      // 再叠一层淡淡的内发光
      for (const c of d.piece.cells) {
        const gx = ghost.ax + c.x;
        const gy = ghost.ay + c.y;
        if (gx < 0 || gx >= BOARD_SIZE || gy < 0 || gy >= BOARD_SIZE) continue;
        g.beginFill(color, 0.12).drawRoundedRect(innerX + gx * cell + 6, innerY + gy * cell + 6, cell - 12, cell - 12, cell * 0.16).endFill();
      }
    }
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
    if (force || game.combo !== this.lastCombo) {
      const prev = this.lastCombo;
      this.lastCombo = game.combo;
      setText(this.comboText, game.combo > 0 ? `x${game.combo}` : '—');
      if (!force && game.combo > 1 && game.combo !== prev) {
        this.comboText.scale.set(1.4);
        this.tweens.add({
          duration: 260,
          ease: Easing.outCubic,
          onUpdate: (p) => { this.comboText.scale.set(1 + 0.4 * (1 - p)); },
          onComplete: () => { this.comboText.scale.set(1); },
        });
      } else if (force) {
        this.comboText.scale.set(1);
      }
    }
  }

  updateTimer() {
    const t = Math.max(0, this.game.time);
    setText(this.timerText, `剩余时间  ${t.toFixed(1)}s`);
    const ratio = clamp(t / START_TIME, 0, 1);
    let color = COLORS.cyan;
    if (t <= 10) color = COLORS.red;
    else if (t <= 20) color = COLORS.amber;
    const g = this.timerFillG;
    g.clear();
    if (ratio > 0.004) {
      const w = Math.max(24, (this.timerW - 6) * ratio);
      g.beginFill(color, 0.95).drawRoundedRect(this.timerX + 3, this.timerY + 3, w, this.timerH - 6, (this.timerH - 6) / 2).endFill();
      g.beginFill(0xffffff, 0.18).drawRoundedRect(this.timerX + 9, this.timerY + 6, Math.max(6, w - 12), (this.timerH - 12) * 0.42, 4).endFill();
    }
    if (t <= 10 && this.game.state === 'playing' && !this.paused && !this.over) {
      const s = 1 + 0.05 * Math.sin(this.time * 0.012);
      this.timerText.scale.set(s);
    } else {
      this.timerText.scale.set(1);
    }
    if (!this.over && !this.paused && this.game.state === 'playing') {
      const sec = Math.ceil(t);
      if (sec <= 10 && sec > 0 && sec !== this.lastTickSec) {
        this.lastTickSec = sec;
        this.sfx.tick();
      }
    }
  }

  floatText(str, x, y, color, size, life = 820, delay = 0, rise = 46) {
    const start = () => {
      if (!this.alive) return;
      const t = makeText(str, size, color, {
        ax: 0.5, ay: 0.5,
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
      if (this.boardGroup) {
        this.boardGroup.x = 0;
        this.boardGroup.y = 0;
      }
      return;
    }
    const k = 1 - s.t / s.dur;
    if (this.boardGroup) {
      this.boardGroup.x = Math.sin(s.t * 0.085) * s.amp * k;
      this.boardGroup.y = Math.cos(s.t * 0.11) * s.amp * 0.5 * k;
    }
  }

  // ================= 拖放 =================
  computeGhost(d, cx, cy) {
    const { cell, innerX, innerY } = this;
    const topLeftX = cx - d.bw / 2;
    const topLeftY = cy - d.bh / 2;
    const ax = Math.round((topLeftX - innerX) / cell);
    const ay = Math.round((topLeftY - innerY) / cell);
    const p = d.piece;
    const overlaps = ax + p.w > 0 && ax < BOARD_SIZE && ay + p.h > 0 && ay < BOARD_SIZE;
    if (!overlaps) {
      d.ghost = null;
      return;
    }
    const valid = this.game.canPlace(p, ax, ay);
    d.ghost = { ax, ay, valid };
  }

  startDrag(idx, x, y, id) {
    const piece = this.game.tray[idx];
    const view = this.trayViews[idx];
    if (!piece || !view) return;
    const cell = this.cell;
    const bw = piece.w * cell;
    const bh = piece.h * cell;
    const lift = clamp(cell * 1.25, 70, 104);
    const cx = clamp(x, bw / 2 + 4, this.W - bw / 2 - 4);
    const cy = y - lift;

    const d = {
      pointerId: id,
      idx,
      piece,
      bw,
      bh,
      lift,
      cx,
      cy,
      ghost: null,
      container: null,
    };
    this.drag = d;
    view.container.visible = false;

    const container = new PIXI.Container();
    container.position.set(cx, cy);
    const g = new PIXI.Graphics();
    drawPieceGfx(g, piece, cell);
    container.addChild(g);
    this.dragLayer.addChild(container);
    d.container = container;

    this.sfx.pickup();
    this.computeGhost(d, cx, cy);
    this.redrawGhost();
  }

  moveDrag(x, y, id) {
    const d = this.drag;
    if (!d || d.pointerId !== id) return;
    d.cx = clamp(x, d.bw / 2 + 4, this.W - d.bw / 2 - 4);
    d.cy = y - d.lift;
    d.container.position.set(d.cx, d.cy);
    this.computeGhost(d, d.cx, d.cy);
    this.redrawGhost();
  }

  placeDragged(d, ax, ay) {
    const { idx, piece } = d;
    this.drag = null;
    this.ghostG.clear();
    if (d.container) {
      if (d.container.parent) d.container.parent.removeChild(d.container);
      d.container.destroy({ children: true });
    }
    this.removeTrayView(idx);

    const result = this.game.place(idx, ax, ay);
    if (!result) {
      // 理论不会发生；回退到托盘
      this.rebuildTray();
      return;
    }
    this.handleGameEvents();
  }

  returnDragged(d) {
    this.sfx.invalid();
    this.drag = null;
    this.ghostG.clear();
    const view = this.trayViews[d.idx];
    const container = d.container;
    const fromX = d.cx;
    const fromY = d.cy;
    const toX = view ? view.cx : fromX;
    const toY = view ? view.cy : fromY;
    const toScale = view ? view.tc / this.cell : 0.6;
    const rec = { idx: d.idx, container, tween: null };
    this.returning = rec;
    rec.tween = this.tweens.add({
      duration: 170,
      ease: Easing.outCubic,
      onUpdate: (p) => {
        container.position.set(fromX + (toX - fromX) * p, fromY + (toY - fromY) * p);
        const s = 1 + (toScale - 1) * p;
        container.scale.set(s);
        container.alpha = 0.55 + 0.45 * p;
      },
      onComplete: () => {
        if (container.parent) container.parent.removeChild(container);
        container.destroy({ children: true });
        if (this.trayViews[d.idx]) {
          this.trayViews[d.idx].container.visible = true;
          this.trayViews[d.idx].container.scale.set(1);
        }
        if (this.returning === rec) this.returning = null;
      },
    });
  }

  cancelActiveDrag() {
    if (this.drag) {
      const d = this.drag;
      this.drag = null;
      if (d.container) {
        if (d.container.parent) d.container.parent.removeChild(d.container);
        d.container.destroy({ children: true });
      }
      const view = this.trayViews[d.idx];
      if (view) {
        view.container.visible = true;
        view.container.scale.set(1);
      }
      if (this.ghostG) this.ghostG.clear();
    }
    if (this.returning) {
      const r = this.returning;
      this.returning = null;
      if (r.tween) r.tween.cancel();
      if (r.container) {
        if (r.container.parent) r.container.parent.removeChild(r.container);
        r.container.destroy({ children: true });
      }
      const view = this.trayViews[r.idx];
      if (view) {
        view.container.visible = true;
        view.container.scale.set(1);
      }
    }
  }

  // ================= 事件 =================
  handleGameEvents() {
    const evts = this.game.consumeEvents();
    for (const evt of evts) {
      if (evt.type === 'place') {
        this.sfx.place();
        this.gridDirty = true;
        for (const c of evt.placed) {
          this.cellAnims.set(`${c.x},${c.y}`, { start: this.time });
        }
      } else if (evt.type === 'clear') {
        this.sfx.clear(evt.lines, evt.combo);
        this.app.platform.vibrate();
        this.gridDirty = true;
        for (const c of evt.placed) {
          if (this.game.grid[c.y][c.x]) this.cellAnims.set(`${c.x},${c.y}`, { start: this.time });
        }
        if (this.physics) this.physics.explodeCells(evt.cleared, this.cell, this.innerX, this.innerY);

        // 行/列闪光
        for (const r of evt.rows) {
          const g = new PIXI.Graphics();
          const y = this.innerY + r * this.cell;
          g.beginFill(0xffffff, 0.92).drawRoundedRect(this.innerX, y + 2, this.innerSize, this.cell - 4, this.cell * 0.2).endFill();
          g.beginFill(0xff9de8, 0.5).drawRoundedRect(this.innerX + 4, y + 6, this.innerSize - 8, (this.cell - 12) * 0.45, this.cell * 0.14).endFill();
          g.alpha = 0;
          this.flashLayer.addChild(g);
          this.tweens.add({
            duration: 260,
            ease: Easing.outQuad,
            onUpdate: (p) => { g.alpha = 0.95 * (1 - p); },
            onComplete: () => {
              if (g.parent) g.parent.removeChild(g);
              g.destroy();
            },
          });
        }
        for (const c of evt.cols) {
          const g = new PIXI.Graphics();
          const x = this.innerX + c * this.cell;
          g.beginFill(0xffffff, 0.92).drawRoundedRect(x + 2, this.innerY, this.cell - 4, this.innerSize, this.cell * 0.2).endFill();
          g.beginFill(0x9ff3ff, 0.45).drawRoundedRect(x + 6, this.innerY + 4, (this.cell - 12) * 0.45, this.innerSize - 8, this.cell * 0.14).endFill();
          g.alpha = 0;
          this.flashLayer.addChild(g);
          this.tweens.add({
            duration: 260,
            ease: Easing.outQuad,
            onUpdate: (p) => { g.alpha = 0.95 * (1 - p); },
            onComplete: () => {
              if (g.parent) g.parent.removeChild(g);
              g.destroy();
            },
          });
        }

        const centerX = this.innerX + this.innerSize / 2;
        const centerY = this.innerY + this.innerSize * 0.42;
        this.floatText(`+${formatScore(evt.gained)}`, centerX, centerY, evt.lines >= 2 ? COLORS.pink : COLORS.amber, 50, 820, 0, 54);
        this.floatText(`+${evt.timeGain.toFixed(1)}s`, this.W - 128, this.timerY + this.timerH / 2, COLORS.green, 28, 860, 40, 40);
        if (evt.combo > 1) {
          this.floatText(`连击 x${evt.combo}`, centerX, centerY + 54, COLORS.cyan, 28, 800, 70, 38);
        }
        if (evt.lines >= 2) this.startShake(3 + evt.lines * 1.2, 180);
      } else if (evt.type === 'refill') {
        this.rebuildTray();
      } else if (evt.type === 'gameover') {
        this.handleGameOver(evt.reason);
      }
    }
    this.updateHud();
  }

  handleGameOver(reason) {
    if (this.over) return;
    this.over = true;
    this.overReason = reason || 'time';
    this.cancelActiveDrag();
    this.newRecord = this.game.score > this.bestAtStart && this.game.score > 0;
    this.commitBest();
    this.sfx.gameOver();
    this.app.platform.vibrate();
    this.overTimer = 460;
    this.cancelPressed();
  }

  commitBest() {
    if (this.game.score > this.storedBest) {
      this.storedBest = this.game.score;
      this.storage.set('best_challenge', this.storedBest);
    }
    if (this.storedBest > this.best) this.best = this.storedBest;
  }

  canPlay() {
    return !this.paused && !this.over && !this.modalOpen && this.game.state === 'playing';
  }

  // ================= 暂停/结束弹层 =================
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
    this.drawModalPanel(g, px, py, pw, ph, COLORS.pink);
    label(g, '游戏已暂停', 44, COLORS.text, W / 2, py + 86);
    label(g, '倒计时已冻结，休息一下', 24, COLORS.textDim, W / 2, py + 138, { weight: 'normal' });

    const chip = new PIXI.Graphics();
    chip.beginFill(0x0a1226, 0.9).drawRoundedRect(W / 2 - 190, py + 170, 380, 58, 29).endFill();
    chip.lineStyle(2, COLORS.amber, 0.28).drawRoundedRect(W / 2 - 190, py + 170, 380, 58, 29);
    chip.lineStyle(0);
    g.addChild(chip);
    label(g, `得分 ${formatScore(this.game.score)}   剩余 ${Math.max(0, this.game.time).toFixed(1)}s`, 24, COLORS.amber, W / 2, py + 200);

    this.addButton(new PillButton({
      x: W / 2 - 190, y: py + 250, w: 380, h: 84,
      label: '继续游戏', icon: 'play', color: COLORS.pink,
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
    const accent = this.newRecord ? COLORS.amber : COLORS.pink;
    this.drawModalPanel(g, px, py, pw, ph, accent);

    const title = this.overReason === 'no-move' ? '无处可放' : '时间到';
    label(g, title, 46, COLORS.text, W / 2, py + 86);
    if (this.newRecord) {
      const badge = new PIXI.Graphics();
      badge.beginFill(COLORS.amber, 0.16).drawRoundedRect(W / 2 - 104, py + 122, 208, 46, 23).endFill();
      badge.lineStyle(2, COLORS.amber, 0.6).drawRoundedRect(W / 2 - 104, py + 122, 208, 46, 23);
      badge.lineStyle(0);
      g.addChild(badge);
      label(g, '★ 新纪录 ★', 24, COLORS.amber, W / 2, py + 146);
    } else {
      const sub = this.overReason === 'no-move' ? '棋盘已满，方块放不下了' : '时间用完了，下次更快一点';
      label(g, sub, 24, COLORS.textDim, W / 2, py + 146, { weight: 'normal' });
    }

    label(g, '本局得分', 22, COLORS.textDim, W / 2, py + 194, { weight: 'normal' });
    const scoreStr = formatScore(this.game.score);
    label(g, scoreStr, scoreStr.length > 6 ? 62 : 76, COLORS.amber, W / 2, py + 258);

    const cols = [
      { name: '消除线数', value: String(this.game.linesCleared), color: COLORS.cyan },
      { name: '最高连击', value: this.game.maxCombo > 0 ? `x${this.game.maxCombo}` : '—', color: COLORS.pink },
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
      label: '再来一局', icon: 'restart', color: COLORS.pink,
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
    this.cancelActiveDrag();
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
    this.app.showScreen('challenge');
  }

  leaveToMenu() {
    this.commitBest();
    this.sfx.back();
    this.app.showScreen('menu');
  }

  // ================= 输入 =================
  pointerDown(x, y, id) {
    if (this.tryButtonDown(x, y, id)) return;
    if (this.modalOpen || this.paused || this.over) return;
    if (this.returning) return;
    if (this.drag) return;
    for (let i = 0; i < 3; i++) {
      if (!this.trayViews[i]) continue;
      const s = this.slots[i];
      if (rectContains(x, y, s.x - 4, s.y - 4, s.w + 8, s.h + 8)) {
        this.startDrag(i, x, y, id);
        return;
      }
    }
  }

  pointerMove(x, y, id) {
    this.moveDrag(x, y, id);
  }

  pointerUp(x, y, id) {
    if (this.tryButtonUp(x, y, id)) return;
    const d = this.drag;
    if (!d || d.pointerId !== id) return;
    d.cx = clamp(x, d.bw / 2 + 4, this.W - d.bw / 2 - 4);
    d.cy = y - d.lift;
    d.container.position.set(d.cx, d.cy);
    this.computeGhost(d, d.cx, d.cy);
    const ghost = d.ghost;
    if (ghost && ghost.valid && this.canPlay()) {
      this.placeDragged(d, ghost.ax, ghost.ay);
    } else {
      this.redrawGhost();
      this.returnDragged(d);
    }
  }

  pointerCancel(id) {
    if (this.drag) {
      this.cancelActiveDrag();
    }
    this.cancelPressed(id);
  }

  onBlur() {
    this.cancelActiveDrag();
    if (!this.modalOpen && !this.over && !this.paused && this.game.state === 'playing') {
      this.paused = true;
      this.commitBest();
      this.showPauseModal();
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
    if ((code === 'KeyP' || code === 'Escape') && !repeat) this.togglePause();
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

    const playing = this.canPlay();
    if (playing) {
      this.game.update(Math.min(dtMs, 100) / 1000);
      this.handleGameEvents();
    }

    this.updateShake(dtMs);
    this.updateTimer();
    this.updateHud();

    if (this.cellAnims.size) {
      for (const [key, a] of this.cellAnims) {
        if (this.time - a.start >= 175) this.cellAnims.delete(key);
      }
      this.gridDirty = true;
    }
    if (this.gridDirty) {
      this.redrawGrid();
      this.gridDirty = false;
    }
    if (this.physics) this.physics.update(dtMs);
  }

  cancelDrag() {
    this.cancelActiveDrag();
    this.stopShake();
    if (this.physics) {
      this.physics.destroy();
      this.physics = null;
    }
  }

  stopShake() {
    this.shakeState = null;
    if (this.boardGroup) {
      this.boardGroup.x = 0;
      this.boardGroup.y = 0;
    }
  }

  onDestroy() {
    if (this.physics) {
      this.physics.destroy();
      this.physics = null;
    }
  }
}
