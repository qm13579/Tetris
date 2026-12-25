import { PIECE_COLORS } from '../ui/theme.js';

export const PIECE_KEYS = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

/** 经典 7 种方块，矩阵均为方阵，便于旋转 */
export const TETROMINOES = {
  I: {
    color: PIECE_COLORS.I,
    matrix: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  },
  J: {
    color: PIECE_COLORS.J,
    matrix: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  L: {
    color: PIECE_COLORS.L,
    matrix: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  O: {
    color: PIECE_COLORS.O,
    matrix: [
      [1, 1],
      [1, 1],
    ],
  },
  S: {
    color: PIECE_COLORS.S,
    matrix: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
  },
  T: {
    color: PIECE_COLORS.T,
    matrix: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  Z: {
    color: PIECE_COLORS.Z,
    matrix: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
  },
};

/** 顺时针/逆时针旋转方阵 */
export function rotateMatrix(m, dir = 1) {
  const n = m.length;
  const out = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (dir > 0) out[c][n - 1 - r] = m[r][c];
      else out[n - 1 - c][r] = m[r][c];
    }
  }
  return out;
}

/** 列出矩阵中所有非空格的相对坐标 */
export function matrixCells(matrix) {
  const cells = [];
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) cells.push({ x: c, y: r });
    }
  }
  return cells;
}

/** 方块矩阵的宽高（包含填充空行） */
export function matrixSize(matrix) {
  return { w: matrix[0].length, h: matrix.length };
}
