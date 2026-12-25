import { shuffle } from '../core/utils.js';
import { PIECE_KEYS, TETROMINOES, rotateMatrix } from './tetromino.js';

export const COLS = 10;
export const ROWS = 20;
const LOCK_DELAY = 420;
const MAX_LOCK_RESETS = 15;
const KICKS = [
  [0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0],
  [0, -1], [-1, -1], [1, -1], [-2, -1], [2, -1],
];

/**
 * 常规模式（经典下落闯关）的纯逻辑层，不依赖渲染。
 * 每消 10 行升 1 级，下落速度随等级提高。
 */
export class ClassicGame {
  constructor() {
    this.reset();
  }

  reset() {
    this.grid = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
    this.bag = [];
    this.next = [this._nextFromBag(), this._nextFromBag(), this._nextFromBag()];
    this.current = null;
    this.hold = null;
    this.canHold = true;
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.combo = 0;
    this.state = 'playing';
    this.softDrop = false;
    this.dropTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.events = [];
    this.spawn();
  }

  _nextFromBag() {
    if (!this.bag.length) this.bag = shuffle(PIECE_KEYS);
    return this.bag.pop();
  }

  dropInterval() {
    return Math.max(70, 820 - (this.level - 1) * 68);
  }

  _collides(px, py, matrix) {
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (!matrix[r][c]) continue;
        const gx = px + c;
        const gy = py + r;
        if (gx < 0 || gx >= COLS || gy >= ROWS) return true;
        if (gy >= 0 && this.grid[gy][gx]) return true;
      }
    }
    return false;
  }

  spawn(type) {
    const key = type || this.next.shift();
    while (this.next.length < 3) this.next.push(this._nextFromBag());
    const def = TETROMINOES[key];
    const matrix = def.matrix.map((row) => row.slice());
    this.current = {
      type: key,
      color: def.color,
      matrix,
      x: Math.floor((COLS - matrix[0].length) / 2),
      y: 0,
    };
    this.canHold = true;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.dropTimer = 0;
    if (this._collides(this.current.x, this.current.y, this.current.matrix)) {
      this._finish();
    }
  }

  _finish() {
    if (this.state === 'over') return;
    this.state = 'over';
    this.current = null;
    this.events.push({ type: 'gameover' });
  }

  isGrounded() {
    const cur = this.current;
    return !!cur && this._collides(cur.x, cur.y + 1, cur.matrix);
  }

  _resetLockTimer() {
    if (this.isGrounded() && this.lockResets < MAX_LOCK_RESETS) {
      this.lockTimer = 0;
      this.lockResets += 1;
    }
  }

  move(dx) {
    const cur = this.current;
    if (this.state !== 'playing' || !cur) return false;
    if (this._collides(cur.x + dx, cur.y, cur.matrix)) return false;
    cur.x += dx;
    this._resetLockTimer();
    return true;
  }

  rotate(dir = 1) {
    const cur = this.current;
    if (this.state !== 'playing' || !cur) return false;
    if (cur.type === 'O') return false;
    const rotated = rotateMatrix(cur.matrix, dir);
    for (let i = 0; i < KICKS.length; i++) {
      const [kx, ky] = KICKS[i];
      if (!this._collides(cur.x + kx, cur.y + ky, rotated)) {
        cur.matrix = rotated;
        cur.x += kx;
        cur.y += ky;
        this._resetLockTimer();
        return true;
      }
    }
    return false;
  }

  /** 触屏/键盘“软降”单步下落 */
  softDropStep() {
    const cur = this.current;
    if (this.state !== 'playing' || !cur) return false;
    if (this._collides(cur.x, cur.y + 1, cur.matrix)) return false;
    cur.y += 1;
    this.score += 1;
    this.dropTimer = 0;
    this.lockTimer = 0;
    return true;
  }

  ghostY() {
    const cur = this.current;
    if (!cur) return 0;
    let y = cur.y;
    while (!this._collides(cur.x, y + 1, cur.matrix)) y += 1;
    return y;
  }

  hardDrop() {
    const cur = this.current;
    if (this.state !== 'playing' || !cur) return 0;
    let dist = 0;
    while (!this._collides(cur.x, cur.y + 1, cur.matrix)) {
      cur.y += 1;
      dist += 1;
    }
    this.score += dist * 2;
    this.lockPiece(true);
    return dist;
  }

  holdPiece() {
    const cur = this.current;
    if (this.state !== 'playing' || !cur || !this.canHold) return false;
    const curType = cur.type;
    if (this.hold === null) {
      this.hold = curType;
      const key = this.next.shift();
      while (this.next.length < 3) this.next.push(this._nextFromBag());
      this.spawn(key);
    } else {
      const h = this.hold;
      this.hold = curType;
      this.spawn(h);
    }
    this.canHold = false;
    this.events.push({ type: 'hold' });
    return true;
  }

  update(dtMs) {
    const cur = this.current;
    if (this.state !== 'playing' || !cur) return;
    const dt = Math.min(dtMs, 100);
    const base = this.dropInterval();
    const speed = this.softDrop ? Math.min(base, 44) : base;

    this.dropTimer += dt;
    let guard = 0;
    while (this.dropTimer >= speed && guard < 24) {
      guard += 1;
      if (!this._collides(cur.x, cur.y + 1, cur.matrix)) {
        this.dropTimer -= speed;
        cur.y += 1;
        this.lockTimer = 0;
        this.lockResets = 0;
        if (this.softDrop) this.score += 1;
      } else {
        this.dropTimer = speed;
        break;
      }
    }

    if (this._collides(cur.x, cur.y + 1, cur.matrix)) {
      this.lockTimer += dt;
      if (this.lockTimer >= LOCK_DELAY) this.lockPiece(false);
    } else {
      this.lockTimer = 0;
    }
  }

  lockPiece(hard = false) {
    const cur = this.current;
    if (!cur) return;
    const cells = [];
    let topOut = false;
    for (let r = 0; r < cur.matrix.length; r++) {
      for (let c = 0; c < cur.matrix[r].length; c++) {
        if (!cur.matrix[r][c]) continue;
        const gx = cur.x + c;
        const gy = cur.y + r;
        if (gy < 0 || gx < 0 || gx >= COLS) {
          topOut = true;
          continue;
        }
        if (gy >= ROWS) {
          topOut = true;
          continue;
        }
        this.grid[gy][gx] = cur.color;
        cells.push({ x: gx, y: gy, color: cur.color });
      }
    }
    this.current = null;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.events.push({ type: 'lock', cells, hard });

    if (topOut) {
      this._finish();
      return;
    }

    const fullRows = [];
    for (let r = 0; r < ROWS; r++) {
      let full = true;
      for (let c = 0; c < COLS; c++) {
        if (!this.grid[r][c]) {
          full = false;
          break;
        }
      }
      if (full) fullRows.push(r);
    }

    if (fullRows.length) {
      const clearedCells = [];
      for (const r of fullRows) {
        for (let c = 0; c < COLS; c++) clearedCells.push({ x: c, y: r, color: this.grid[r][c] });
      }
      const remaining = this.grid.filter((_, r) => !fullRows.includes(r));
      while (remaining.length < ROWS) remaining.unshift(new Array(COLS).fill(0));
      this.grid = remaining;

      const n = fullRows.length;
      this.combo += 1;
      const base = [0, 100, 300, 500, 800][n] * this.level;
      const comboBonus = this.combo > 1 ? 50 * (this.combo - 1) * this.level : 0;
      const gained = base + comboBonus;
      this.score += gained;
      this.lines += n;
      const newLevel = 1 + Math.floor(this.lines / 10);
      const levelUp = newLevel > this.level;
      this.level = newLevel;
      this.events.push({
        type: 'clear',
        rows: fullRows,
        cells: clearedCells,
        count: n,
        gained,
        combo: this.combo,
        levelUp,
        level: this.level,
      });
    } else {
      this.combo = 0;
    }

    this.spawn();
  }

  consumeEvents() {
    const evts = this.events;
    this.events = [];
    return evts;
  }
}
