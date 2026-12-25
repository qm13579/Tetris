/**
 * 用 Graphics 绘制矢量图标，避免依赖字体/图片资源。
 * (cx, cy) 为图标中心，a 为图标基准半径。
 *
 * 注意：Pixi 7 的 drawPolygon 需要扁平的数字数组 [x0, y0, x1, y1, ...]，
 * 传 [[x, y], ...] 不会报错但无法三角化，因此统一用 fillPoly 转换。
 */
function fillPoly(g, color, pts) {
  const flat = new Array(pts.length * 2);
  for (let i = 0; i < pts.length; i++) {
    flat[i * 2] = pts[i][0];
    flat[i * 2 + 1] = pts[i][1];
  }
  g.beginFill(color).drawPolygon(flat).endFill();
}

export function drawIcon(g, name, cx, cy, a, color) {
  switch (name) {
    case 'back': {
      fillPoly(g, color, [
        [cx + a * 0.42, cy - a * 0.64],
        [cx + a * 0.69, cy - a * 0.37],
        [cx + a * 0.08, cy],
        [cx + a * 0.69, cy + a * 0.37],
        [cx + a * 0.42, cy + a * 0.64],
        [cx - a * 0.56, cy],
      ]);
      break;
    }
    case 'pause': {
      const w = a * 0.36;
      const h = a * 1.14;
      const gap = a * 0.34;
      g.beginFill(color).drawRoundedRect(cx - gap - w, cy - h / 2, w, h, w * 0.32).endFill();
      g.beginFill(color).drawRoundedRect(cx + gap, cy - h / 2, w, h, w * 0.32).endFill();
      break;
    }
    case 'play': {
      fillPoly(g, color, [
        [cx - a * 0.42, cy - a * 0.64],
        [cx + a * 0.66, cy],
        [cx - a * 0.42, cy + a * 0.64],
      ]);
      break;
    }
    case 'left': {
      fillPoly(g, color, [
        [cx + a * 0.46, cy - a * 0.72],
        [cx + a * 0.46, cy + a * 0.72],
        [cx - a * 0.58, cy],
      ]);
      break;
    }
    case 'right': {
      fillPoly(g, color, [
        [cx - a * 0.46, cy - a * 0.72],
        [cx - a * 0.46, cy + a * 0.72],
        [cx + a * 0.58, cy],
      ]);
      break;
    }
    case 'down': {
      fillPoly(g, color, [
        [cx - a * 0.72, cy - a * 0.46],
        [cx + a * 0.72, cy - a * 0.46],
        [cx, cy + a * 0.58],
      ]);
      break;
    }
    case 'drop': {
      fillPoly(g, color, [
        [cx - a * 0.62, cy - a * 0.72],
        [cx + a * 0.62, cy - a * 0.72],
        [cx, cy + a * 0.1],
      ]);
      g.beginFill(color).drawRoundedRect(cx - a * 0.72, cy + a * 0.42, a * 1.44, a * 0.28, a * 0.14).endFill();
      break;
    }
    case 'rotate':
    case 'restart': {
      const R = a * 0.66;
      const start = -Math.PI * 0.62;
      const sweep = Math.PI * 1.48;
      const end = start + sweep;
      g.lineStyle(a * 0.27, color, 1).arc(cx, cy, R, start, end);
      g.lineStyle(0);
      const ex = cx + Math.cos(end) * R;
      const ey = cy + Math.sin(end) * R;
      // 圆弧终点处的切线方向，沿顺时针方向
      const dx = -Math.sin(end);
      const dy = Math.cos(end);
      const nx = -dy;
      const ny = dx;
      const ah = a * 0.62;
      fillPoly(g, color, [
        [ex + dx * ah, ey + dy * ah],
        [ex - dx * ah * 0.25 + nx * ah * 0.82, ey - dy * ah * 0.25 + ny * ah * 0.82],
        [ex - dx * ah * 0.25 - nx * ah * 0.82, ey - dy * ah * 0.25 - ny * ah * 0.82],
      ]);
      break;
    }
    case 'sound':
    case 'mute': {
      fillPoly(g, color, [
        [cx - a * 0.8, cy - a * 0.3],
        [cx - a * 0.42, cy - a * 0.3],
        [cx + a * 0.06, cy - a * 0.68],
        [cx + a * 0.06, cy + a * 0.68],
        [cx - a * 0.42, cy + a * 0.3],
        [cx - a * 0.8, cy + a * 0.3],
      ]);
      if (name === 'sound') {
        g.lineStyle(a * 0.15, color, 1);
        g.arc(cx + a * 0.12, cy, a * 0.42, -0.85, 0.85);
        g.lineStyle(0);
        g.lineStyle(a * 0.15, color, 1);
        g.arc(cx + a * 0.12, cy, a * 0.8, -0.85, 0.85);
        g.lineStyle(0);
      } else {
        g.lineStyle(a * 0.17, color, 1);
        g.moveTo(cx + a * 0.3, cy - a * 0.32).lineTo(cx + a * 0.86, cy + a * 0.32);
        g.moveTo(cx + a * 0.86, cy - a * 0.32).lineTo(cx + a * 0.3, cy + a * 0.32);
        g.lineStyle(0);
      }
      break;
    }
    case 'arrow': {
      fillPoly(g, color, [
        [cx - a * 0.3, cy - a * 0.56],
        [cx + a * 0.46, cy],
        [cx - a * 0.3, cy + a * 0.56],
      ]);
      break;
    }
    case 'star': {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? a : a * 0.45;
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push([Math.cos(ang) * rad, Math.sin(ang) * rad]);
      }
      // 平移由 fillPoly 之前的坐标直接带上，这里手动补上中心
      const flat = [];
      for (const [x, y] of pts) flat.push(cx + x, cy + y);
      g.beginFill(color).drawPolygon(flat).endFill();
      break;
    }
    default:
      break;
  }
}
