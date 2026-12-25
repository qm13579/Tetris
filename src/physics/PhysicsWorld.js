import * as PIXI from 'pixi.js';
import Matter from 'matter-js';
import { rand } from '../core/utils.js';

const { Engine, Bodies, Body, Composite } = Matter;
const STEP = 1000 / 60;
const MAX_BODIES = 140;

/**
 * 基于 Matter.js 的刚体碎屑层：
 * 消除行/列时把方块打碎成带初速度、角速度的物理刚体，在重力下飞散并淡出。
 */
export class PhysicsWorld {
  constructor(parent) {
    this.engine = Engine.create({
      gravity: { x: 0, y: 1.15 },
      enableSleeping: false,
    });
    this.graphics = new PIXI.Graphics();
    parent.addChild(this.graphics);
    this.parts = [];
    this.dirty = false;
  }

  _removePart(part) {
    Composite.remove(this.engine.world, part.body);
  }

  _addBody(x, y, size, color, vx, vy, life) {
    if (this.parts.length >= MAX_BODIES) {
      const old = this.parts.shift();
      this._removePart(old);
    }
    const body = Bodies.rectangle(x, y, size, size, {
      angle: rand(0, Math.PI),
      friction: 0,
      frictionStatic: 0,
      frictionAir: 0.008,
      restitution: 0.3,
      density: 0.001,
      collisionFilter: { group: -1, category: 0, mask: 0 },
    });
    Body.setVelocity(body, { x: vx, y: vy });
    Body.setAngularVelocity(body, rand(-0.22, 0.22));
    Composite.add(this.engine.world, body);
    this.parts.push({ body, color, size, age: 0, life });
  }

  /** 在棋盘上把若干格子炸成物理碎屑 */
  explodeCells(cells, cell, originX, originY) {
    for (const c of cells) {
      if (!c || !c.color) continue;
      const cx = originX + (c.x + 0.5) * cell;
      const cy = originY + (c.y + 0.5) * cell;
      const big = cell * 0.46;
      const small = cell * 0.24;
      this._addBody(
        cx + rand(-cell * 0.15, cell * 0.15),
        cy + rand(-cell * 0.15, cell * 0.15),
        big,
        c.color,
        rand(-4.2, 4.2),
        rand(-9.6, -2.6),
        rand(760, 1080),
      );
      this._addBody(
        cx + rand(-cell * 0.25, cell * 0.25),
        cy + rand(-cell * 0.25, cell * 0.25),
        small,
        c.color,
        rand(-5.6, 5.6),
        rand(-11.5, -4.2),
        rand(680, 1000),
      );
    }
    this.dirty = true;
  }

  update(dtMs) {
    if (!this.parts.length) {
      if (this.dirty) {
        this.graphics.clear();
        this.dirty = false;
      }
      return;
    }
    const dt = Math.min(dtMs, 42);
    const steps = dt > 28 ? 2 : 1;
    for (let i = 0; i < steps; i++) Engine.update(this.engine, STEP);

    const g = this.graphics;
    g.clear();
    this.dirty = true;

    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.age += dt;
      if (p.age >= p.life || p.body.position.y > 4000) {
        this._removePart(p);
        this.parts.splice(i, 1);
        continue;
      }
      const t = p.age / p.life;
      const alpha = t < 0.55 ? 1 : Math.max(0, (1 - t) / 0.45);
      const scale = 1 - 0.22 * t;
      const { position, angle } = p.body;
      const h = (p.size * scale) / 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const pts = [];
      const corners = [[-h, -h], [h, -h], [h, h], [-h, h]];
      for (let k = 0; k < 4; k++) {
        const dx = corners[k][0];
        const dy = corners[k][1];
        pts.push([position.x + dx * cos - dy * sin, position.y + dx * sin + dy * cos]);
      }
      // Pixi 7 的 drawPolygon 需要扁平的坐标数组
      g.beginFill(p.color, alpha).drawPolygon(pts.flat()).endFill();
      // 中间的一点高光，让碎屑更有立体感
      const hs = h * 0.42;
      g.beginFill(0xffffff, 0.28 * alpha)
        .drawPolygon([
          position.x - hs * cos - hs * sin, position.y - hs * sin + hs * cos,
          position.x + hs * 0.4 * cos - hs * sin, position.y + hs * 0.4 * sin + hs * cos,
          position.x + hs * 0.4 * cos + hs * 0.2 * sin, position.y + hs * 0.4 * sin - hs * 0.2 * cos,
        ])
        .endFill();
    }
  }

  clear() {
    for (const p of this.parts) Composite.remove(this.engine.world, p.body);
    this.parts.length = 0;
    this.graphics.clear();
    this.dirty = false;
  }

  destroy() {
    this.clear();
    Engine.clear(this.engine);
    Composite.clear(this.engine.world, false);
    if (this.graphics.parent) this.graphics.parent.removeChild(this.graphics);
    this.graphics.destroy();
  }
}
