/**
 * 微信小游戏环境适配层：在加载 PixiJS 之前补齐其运行所需的浏览器全局对象。
 * 该文件必须作为小游戏入口的第一个 import。
 */
(function installWeappAdapter() {
  const G = typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis;
  if (typeof wx === 'undefined' || G.__WEAPP_ADAPTER__) return;
  G.__WEAPP_ADAPTER__ = true;
  if (typeof G.window !== 'undefined') return;

  const noop = () => {};
  const noopFalse = () => false;

  let info = {};
  try {
    info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync();
  } catch (e) {
    info = {};
  }

  const screenWidth = info.windowWidth || info.screenWidth || 375;
  const screenHeight = info.windowHeight || info.screenHeight || 667;
  const dpr = info.pixelRatio || 1;
  const platformName = info.platform || 'devtools';
  const isIOS = /ios/i.test(platformName) || /ios/i.test(info.system || '');
  const userAgent = isIOS
    ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
    : 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

  function setGlobal(name, value) {
    try {
      G[name] = value;
    } catch (e) {
      /* ignore */
    }
    if (G[name] !== value) {
      try {
        Object.defineProperty(G, name, { value, writable: true, configurable: true });
      } catch (e) {
        /* ignore */
      }
    }
  }

  // 第一次调用 wx.createCanvas() 得到的是小游戏的主屏画布
  let mainCanvas = null;
  try {
    mainCanvas = wx.createCanvas();
  } catch (e) {
    mainCanvas = null;
  }
  setGlobal('__mainCanvas', mainCanvas);

  const styleObj = () => ({
    width: '0px',
    height: '0px',
    setProperty(name, value) {
      this[name] = value;
      return true;
    },
    removeProperty(name) {
      delete this[name];
      return '';
    },
    getPropertyValue(name) {
      return this[name] || '';
    },
  });

  function patchCanvas(canvas) {
    if (!canvas || canvas.__patched) return canvas;
    try {
      canvas.__patched = true;
    } catch (e) {
      /* ignore */
    }
    const style = styleObj();
    try {
      canvas.style = style;
    } catch (e) {
      /* ignore */
    }
    if (!canvas.style) {
      try {
        Object.defineProperty(canvas, 'style', { value: style, writable: true, configurable: true });
      } catch (e) {
        /* ignore */
      }
    }
    if (typeof canvas.addEventListener !== 'function') canvas.addEventListener = noop;
    if (typeof canvas.removeEventListener !== 'function') canvas.removeEventListener = noop;
    if (typeof canvas.dispatchEvent !== 'function') canvas.dispatchEvent = noopFalse;
    try {
      canvas.getBoundingClientRect = () => ({
        left: 0,
        top: 0,
        width: Number(canvas.width) || screenWidth,
        height: Number(canvas.height) || screenHeight,
        right: Number(canvas.width) || screenWidth,
        bottom: Number(canvas.height) || screenHeight,
      });
    } catch (e) {
      /* ignore */
    }
    return canvas;
  }

  if (mainCanvas) patchCanvas(mainCanvas);

  const doc = {
    createElement(tag) {
      const t = String(tag || '').toLowerCase();
      if (t === 'canvas') {
        try {
          return patchCanvas(wx.createCanvas());
        } catch (e) {
          return patchCanvas({ width: 10, height: 10, getContext: () => null });
        }
      }
      if (t === 'video') {
        return { canPlayType: () => '', style: styleObj(), addEventListener: noop, removeEventListener: noop };
      }
      return {
        tagName: t.toUpperCase(),
        style: styleObj(),
        children: [],
        appendChild: noop,
        removeChild: noop,
        addEventListener: noop,
        removeEventListener: noop,
        setAttribute: noop,
        getContext: () => null,
        focus: noop,
      };
    },
    createElementNS(ns, tag) {
      return doc.createElement(tag);
    },
    addEventListener: noop,
    removeEventListener: noop,
    dispatchEvent: noopFalse,
    body: { appendChild: noop, removeChild: noop, style: styleObj() },
    documentElement: { style: styleObj() },
    fonts: { add: noop, delete: noop, check: () => true, forEach: noop, ready: Promise.resolve() },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    baseURI: '',
    hidden: false,
    visibilityState: 'visible',
  };

  const nav = {
    userAgent,
    appVersion: userAgent,
    appName: 'Netscape',
    platform: isIOS ? 'iPhone' : 'Linux armv8l',
    vendor: 'Apple Computer, Inc.',
    language: 'zh-CN',
    languages: ['zh-CN', 'zh'],
    maxTouchPoints: 5,
    hardwareConcurrency: 4,
    onLine: true,
    msPointerEnabled: false,
    pointerEnabled: false,
  };

  const raf = (cb) => {
    if (mainCanvas && typeof mainCanvas.requestAnimationFrame === 'function') {
      return mainCanvas.requestAnimationFrame(cb);
    }
    return setTimeout(() => cb(Date.now()), 16);
  };
  const caf = (id) => {
    if (mainCanvas && typeof mainCanvas.cancelAnimationFrame === 'function') {
      mainCanvas.cancelAnimationFrame(id);
      return;
    }
    clearTimeout(id);
  };

  const perf = {
    now: () => Date.now(),
    timeOrigin: Date.now(),
  };

  const win = {
    innerWidth: screenWidth,
    innerHeight: screenHeight,
    outerWidth: screenWidth,
    outerHeight: screenHeight,
    devicePixelRatio: dpr,
    screen: { width: screenWidth, height: screenHeight, availWidth: screenWidth, availHeight: screenHeight },
    document: doc,
    navigator: nav,
    location: { href: '', protocol: 'https:', host: '', hostname: '', pathname: '/', search: '', hash: '' },
    performance: perf,
    requestAnimationFrame: raf,
    cancelAnimationFrame: caf,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    addEventListener: noop,
    removeEventListener: noop,
    dispatchEvent: noopFalse,
    getComputedStyle: () => ({ getPropertyValue: () => '', width: '0px', height: '0px' }),
    matchMedia: () => ({ matches: false, addListener: noop, removeListener: noop, addEventListener: noop, removeEventListener: noop }),
    alert: noop,
    scrollTo: noop,
  };
  win.window = win;
  win.self = win;

  setGlobal('window', win);
  setGlobal('self', win);
  setGlobal('document', doc);
  setGlobal('navigator', nav);
  setGlobal('performance', perf);
  setGlobal('requestAnimationFrame', raf);
  setGlobal('cancelAnimationFrame', caf);
  setGlobal('addEventListener', noop);
  setGlobal('removeEventListener', noop);
  setGlobal('dispatchEvent', noopFalse);
  setGlobal('location', win.location);
  setGlobal('getComputedStyle', win.getComputedStyle);
  setGlobal('matchMedia', win.matchMedia);

  // PixiJS 模块初始化时会读取这些构造器上的 WebGL 常量
  function WebGLRenderingContext() {}
  WebGLRenderingContext.SCISSOR_TEST = 0x0c11;
  WebGLRenderingContext.STENCIL_TEST = 0x0b90;
  WebGLRenderingContext.DEPTH_TEST = 0x0b71;
  WebGLRenderingContext.BLEND = 0x0be2;
  WebGLRenderingContext.COLOR_BUFFER_BIT = 0x4000;
  WebGLRenderingContext.DEPTH_BUFFER_BIT = 0x0100;
  WebGLRenderingContext.STENCIL_BUFFER_BIT = 0x0400;
  WebGLRenderingContext.TEXTURE_2D = 0x0de1;
  setGlobal('WebGLRenderingContext', WebGLRenderingContext);

  function CanvasRenderingContext2D() {}
  CanvasRenderingContext2D.prototype.measureText = function measureText() {
    return { width: 0 };
  };
  setGlobal('CanvasRenderingContext2D', CanvasRenderingContext2D);
})();
