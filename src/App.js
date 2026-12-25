import * as PIXI from 'pixi.js';
import { createPlatform } from './platform/index.js';
import { Sfx } from './audio/Sfx.js';
import { Input } from './input/Input.js';
import { DESIGN_W } from './ui/theme.js';
import { drawGlow } from './ui/draw.js';
import { MenuScene } from './scenes/MenuScene.js';
import { ClassicScene } from './scenes/ClassicScene.js';
import { ChallengeScene } from './scenes/ChallengeScene.js';

const SCENES = {
  menu: MenuScene,
  classic: ClassicScene,
  challenge: ChallengeScene,
};

const MIN_DESIGN_H = 1280;
const DESKTOP_DESIGN_H = 1624;

function mixHex(a, b, t) {
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

export class App {
  constructor() {
    this.platform = createPlatform();
    this.sfx = new Sfx(this.platform, this.platform.storage);
    this.viewport = { scale: 1, designW: DESIGN_W, designH: DESKTOP_DESIGN_H, offsetX: 0, offsetY: 0 };
    this.topInset = 24;
    this.bottomInset = 16;
    this.currentScene = null;
    this.sceneName = null;

    this.initPixi();
    this.computeViewport();
    this.applyRendererSize();
    this.drawBackground();
    this.input = new Input(this); // 构造时即完成平台输入绑定
    this.showScreen('menu');

    this.platform.onResize(() => this.onResize());
    this.app.ticker.add(this.tick, this);
    this.app.start();
  }

  initPixi() {
    const screen = this.platform.getScreen();
    this.app = new PIXI.Application({
      view: this.platform.canvas,
      width: screen.width,
      height: screen.height,
      resolution: screen.dpr,
      autoDensity: true,
      backgroundColor: 0x060a16,
      antialias: true,
      powerPreference: 'high-performance',
      hello: false,
      preserveDrawingBuffer: false,
    });
    if (this.app.stage) this.app.stage.eventMode = 'none';

    this.bgG = new PIXI.Graphics();
    this.world = new PIXI.Container();
    this.app.stage.addChild(this.bgG, this.world);
  }

  computeViewport() {
    const screen = this.platform.getScreen();
    const sw = Math.max(1, screen.width);
    const sh = Math.max(1, screen.height);
    const aspect = sh / sw;
    let scale;
    let designH;
    let offsetX = 0;
    const offsetY = 0;

    if (!this.platform.isWeapp && aspect < 1) {
      // 桌面浏览器横屏：用 750×1624 的手机画幅居中显示
      designH = DESKTOP_DESIGN_H;
      scale = sh / designH;
      offsetX = Math.round((sw - DESIGN_W * scale) / 2);
    } else if (aspect < MIN_DESIGN_H / DESIGN_W) {
      // 过矮的窗口：按最小设计高度做等高适配，左右留边
      designH = MIN_DESIGN_H;
      scale = sh / designH;
      offsetX = Math.round((sw - DESIGN_W * scale) / 2);
    } else {
      scale = sw / DESIGN_W;
      designH = sh / scale;
    }

    this.viewport = {
      scale,
      designW: DESIGN_W,
      designH,
      offsetX,
      offsetY,
      screenW: sw,
      screenH: sh,
      dpr: screen.dpr,
    };
    this.topInset = Math.max(22, this.platform.topInsetPx / scale + 6);
    this.bottomInset = Math.max(16, this.platform.bottomInsetPx / scale + 8);
  }

  applyRendererSize() {
    const { screenW, screenH, dpr } = this.viewport;
    try {
      if (this.app.renderer.resolution !== dpr) this.app.renderer.resolution = dpr;
    } catch (e) {
      /* ignore */
    }
    this.app.renderer.resize(screenW, screenH);
    this.world.position.set(this.viewport.offsetX, this.viewport.offsetY);
    this.world.scale.set(this.viewport.scale);
  }

  drawBackground() {
    const g = this.bgG;
    const sw = this.viewport.screenW;
    const sh = this.viewport.screenH;
    if (!g) return;
    g.clear();
    g.beginFill(0x050812, 1).drawRect(0, 0, sw, sh).endFill();

    // 纵向渐变（用分段色带模拟）
    const bands = 28;
    const top = 0x0c1633;
    const bottom = 0x05070f;
    for (let i = 0; i < bands; i++) {
      const t = i / (bands - 1);
      const c = mixHex(top, bottom, t);
      const y0 = Math.floor((sh * i) / bands);
      const y1 = Math.ceil((sh * (i + 1)) / bands);
      g.beginFill(c, 1).drawRect(0, y0, sw, y1 - y0 + 1).endFill();
    }

    // 霓虹光晕
    drawGlow(g, sw * 0.12, sh * 0.14, sw * 0.62, 0x2ee6ff, 0.09, 6);
    drawGlow(g, sw * 0.95, sh * 0.45, sw * 0.66, 0xff4fd8, 0.075, 6);
    drawGlow(g, sw * 0.45, sh * 0.98, sw * 0.72, 0x7c5cff, 0.08, 6);

    // 细网格点阵
    const step = Math.max(30, sw / 16);
    g.beginFill(0x9fb6ff, 0.07);
    for (let y = step * 0.6; y < sh; y += step) {
      for (let x = step * 0.5; x < sw; x += step) {
        g.drawCircle(x, y, 1.15);
      }
    }
    g.endFill();

    // 画幅较窄时（桌面端）给游戏区域两侧加一条柔和分隔光
    if (this.viewport.offsetX > 8) {
      const left = this.viewport.offsetX;
      const right = sw - this.viewport.offsetX;
      g.beginFill(0x000000, 0.22).drawRect(0, 0, left, sh).endFill();
      g.beginFill(0x000000, 0.22).drawRect(right, 0, left, sh).endFill();
      g.beginFill(0x2ee6ff, 0.06).drawRect(left - 3, 0, 3, sh).endFill();
      g.beginFill(0xff4fd8, 0.06).drawRect(right, 0, 3, sh).endFill();
    }
  }

  showScreen(name) {
    if (this.currentScene) {
      this.currentScene.destroy();
      this.currentScene = null;
    }
    const Ctor = SCENES[name] || MenuScene;
    this.sceneName = name;
    const scene = new Ctor(this);
    this.currentScene = scene;
    this.world.addChild(scene.root);
    if (this.input) this.input.reset();
  }

  onResize() {
    this.computeViewport();
    this.applyRendererSize();
    this.drawBackground();
    if (this.currentScene) this.currentScene.onResize();
  }

  tick(ticker) {
    const dt = Math.min(ticker.deltaMS || 16.666, 50);
    if (!this.currentScene) return;
    try {
      this.currentScene.update(dt);
    } catch (err) {
      // 单帧脚本异常不应中断整个游戏循环
      if (!this._tickErrorLogged) {
        this._tickErrorLogged = true;
        // eslint-disable-next-line no-console
        console.error('[Tetris] 帧更新异常:', err);
      }
    }
  }
}
