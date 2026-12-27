import { randomShape } from './puzzleShapes.js';

export const BOARD_SIZE = 8;
export const START_TIME = 60;
export const TIME_CAP = 99;
// 倒计时消耗速率：每经过 1 秒真实时间，剩余时间减少 0.6 秒（节奏比原先慢 40%）
export const TIME_DRAIN_RATE = 0.6;

/**
 * 挑战模式（限时拖放消除）的纯逻辑层。
 * 8×8 棋盘，每次提供 3 个形状；放下后若某行/某列被填满即消除并加时。
 */
export class ChallengeGame {
  constructor() {
    this._uid = 0;
    this.reset();
  }

  reset() {
    this.grid = Array.from({ length: BOARD_SIZE }, () => new Array(BOARD_SIZE).fill(0));
    this.tray = this.makeTray();
    this.time = START_TIME;
    this.elapsed = 0;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.linesCleared = 0;
    this.placements = 0;
    this.clearedCellsTotal = 0;
    this.state = 'playing';
    this.events = [];
  }

  makePiece() {
    const shape = randomShape();
    this._uid += 1;
    return {
      uid: this._uid,
      shapeId: shape.id,
      seed: shape.seed,
      cells: shape.cells,
      w: shape.w,
      h: shape.h,
      color: shape.color,
    };
  }

  makeTray() {
    const tray = [];
    for (let i = 0; i < 3; i++) {
      let piece = this.makePiece();
      let guard = 0;
      while (tray.some((p) => p && p.shapeId === piece.shapeId) && guard < 8) {
        piece = this.makePiece();
        guard += 1;
      }
      tray.push(piece);
    }
    return tray;
  }

  canPlace(piece, ax, ay) {
    if (!piece) return false;
    if (ax < 0 || ay < 0) return false;
    if (ax + piece.w > BOARD_SIZE || ay + piece.h > BOARD_SIZE) return false;
    for (const c of piece.cells) {
      const gx = ax + c.x;
      const gy = ay + c.y;
      if (this.grid[gy][gx]) return false;
    }
    return true;
  }

  findAnyPlacement(piece) {
    if (!piece) return null;
    for (let ay = 0; ay <= BOARD_SIZE - piece.h; ay++) {
      for (let ax = 0; ax <= BOARD_SIZE - piece.w; ax++) {
        if (this.canPlace(piece, ax, ay)) return { ax, ay };
      }
    }
    return null;
  }

  hasAnyMove() {
    for (const piece of this.tray) {
      if (piece && this.findAnyPlacement(piece)) return true;
    }
    return false;
  }

  /**
   * 把第 idx 个待选形状放到 (ax, ay)。
   * 成功返回结果对象（含消除信息），失败返回 null。
   */
  place(idx, ax, ay) {
    if (this.state !== 'playing') return null;
    const piece = this.tray[idx];
    if (!piece || !this.canPlace(piece, ax, ay)) return null;

    const placed = [];
    for (const c of piece.cells) {
      const gx = ax + c.x;
      const gy = ay + c.y;
      this.grid[gy][gx] = piece.color;
      placed.push({ x: gx, y: gy, color: piece.color });
    }
    this.tray[idx] = null;
    this.placements += 1;
    const placeGain = placed.length * 4;
    this.score += placeGain;

    const rows = [];
    const cols = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      let full = true;
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (!this.grid[r][c]) {
          full = false;
          break;
        }
      }
      if (full) rows.push(r);
    }
    for (let c = 0; c < BOARD_SIZE; c++) {
      let full = true;
      for (let r = 0; r < BOARD_SIZE; r++) {
        if (!this.grid[r][c]) {
          full = false;
          break;
        }
      }
      if (full) cols.push(c);
    }

    const lines = rows.length + cols.length;
    let result = {
      type: 'place',
      piece,
      placed,
      ax,
      ay,
      placeGain,
      lines: 0,
      rows: [],
      cols: [],
      cleared: [],
      clearGain: 0,
      timeGain: 0,
      combo: 0,
    };

    if (lines > 0) {
      const seen = new Set();
      const cleared = [];
      for (const r of rows) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const key = `${c},${r}`;
          if (seen.has(key)) continue;
          seen.add(key);
          cleared.push({ x: c, y: r, color: this.grid[r][c] });
        }
      }
      for (const c of cols) {
        for (let r = 0; r < BOARD_SIZE; r++) {
          const key = `${c},${r}`;
          if (seen.has(key)) continue;
          seen.add(key);
          cleared.push({ x: c, y: r, color: this.grid[r][c] });
        }
      }
      for (const cell of cleared) this.grid[cell.y][cell.x] = 0;

      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      const base = lines * 100 + (lines > 1 ? (lines - 1) * 60 : 0);
      const mult = 1 + Math.min(this.combo - 1, 8) * 0.25;
      const clearGain = Math.round(base * mult);
      const timeGain = Math.round((2.5 + lines * 1.8 + Math.min(this.combo - 1, 5) * 0.4) * 10) / 10;
      this.score += clearGain;
      this.time = Math.min(TIME_CAP, this.time + timeGain);
      this.linesCleared += lines;
      this.clearedCellsTotal += cleared.length;

      result = {
        ...result,
        type: 'clear',
        lines,
        rows,
        cols,
        cleared,
        clearGain,
        gained: placeGain + clearGain,
        timeGain,
        combo: this.combo,
      };
    } else {
      this.combo = 0;
      result.combo = 0;
    }

    this.events.push(result);

    if (this.tray.every((p) => p === null)) {
      this.tray = this.makeTray();
      this.events.push({ type: 'refill' });
    }

    if (!this.hasAnyMove()) {
      this.state = 'over';
      this.events.push({ type: 'gameover', reason: 'no-move' });
    }

    return result;
  }

  update(dtSec) {
    if (this.state !== 'playing') return;
    this.elapsed += dtSec;
    this.time -= dtSec * TIME_DRAIN_RATE;
    if (this.time <= 0) {
      this.time = 0;
      this.state = 'over';
      this.events.push({ type: 'gameover', reason: 'time' });
    }
  }

  consumeEvents() {
    const evts = this.events;
    this.events = [];
    return evts;
  }
}
