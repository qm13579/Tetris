/**
 * 挑战模式的方块形状库：由基础形状旋转生成所有朝向并去重。
 * 每个形状带权重与固定颜色，颜色帮助玩家快速识别形状类型。
 */
const SEEDS = [
  { name: 'dot', cells: [[0, 0]], weight: 2.2, color: 0xfbbf24 },
  { name: 'i2', cells: [[0, 0], [1, 0]], weight: 3.2, color: 0x22d3ee },
  { name: 'i3', cells: [[0, 0], [1, 0], [2, 0]], weight: 2.6, color: 0x38bdf8 },
  { name: 'i4', cells: [[0, 0], [1, 0], [2, 0], [3, 0]], weight: 1.8, color: 0x818cf8 },
  { name: 'i5', cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], weight: 0.7, color: 0xa78bfa },
  { name: 'sq2', cells: [[0, 0], [1, 0], [0, 1], [1, 1]], weight: 2.8, color: 0x4ade80 },
  { name: 'L3', cells: [[0, 0], [0, 1], [1, 1]], weight: 2.2, color: 0xfb923c },
  { name: 'L4', cells: [[0, 0], [0, 1], [0, 2], [1, 2]], weight: 1.2, color: 0xf472b6 },
  { name: 'T4', cells: [[0, 0], [1, 0], [2, 0], [1, 1]], weight: 1.2, color: 0xc084fc },
  { name: 'S4', cells: [[1, 0], [2, 0], [0, 1], [1, 1]], weight: 1.0, color: 0x2dd4bf },
  { name: 'rect23', cells: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]], weight: 0.7, color: 0x60a5fa },
  { name: 'plus', cells: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]], weight: 0.5, color: 0xfb7185 },
];

function normalize(cells) {
  let minX = Infinity;
  let minY = Infinity;
  for (const [x, y] of cells) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
  }
  const out = cells.map(([x, y]) => [x - minX, y - minY]);
  out.sort((a, b) => (a[1] - b[1]) || (a[0] - b[0]));
  return out;
}

function rotate(cells) {
  // 屏幕坐标系下顺时针旋转 90°: (x, y) -> (-y, x)
  return normalize(cells.map(([x, y]) => [-y, x]));
}

function keyOf(cells) {
  return cells.map(([x, y]) => `${x},${y}`).join(';');
}

function buildShapes() {
  const list = [];
  const seen = new Set();
  for (const seed of SEEDS) {
    let cells = normalize(seed.cells.map(([x, y]) => [x, y]));
    for (let rot = 0; rot < 4; rot++) {
      const key = seed.name + ':' + keyOf(cells);
      if (!seen.has(key)) {
        seen.add(key);
        let w = 0;
        let h = 0;
        for (const [x, y] of cells) {
          if (x + 1 > w) w = x + 1;
          if (y + 1 > h) h = y + 1;
        }
        list.push({
          id: `${seed.name}_${rot}`,
          seed: seed.name,
          cells: cells.map(([x, y]) => ({ x, y })),
          w,
          h,
          color: seed.color,
          weight: seed.weight,
        });
      }
      cells = rotate(cells);
    }
  }
  return list;
}

export const PUZZLE_SHAPES = buildShapes();

const TOTAL_WEIGHT = PUZZLE_SHAPES.reduce((sum, s) => sum + s.weight, 0);

export function randomShape() {
  let r = Math.random() * TOTAL_WEIGHT;
  for (const shape of PUZZLE_SHAPES) {
    r -= shape.weight;
    if (r <= 0) return shape;
  }
  return PUZZLE_SHAPES[0];
}
