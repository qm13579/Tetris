/**
 * 微信小游戏环境适配层：在加载 PixiJS 之前补齐其运行所需的浏览器全局对象。
 * 该文件必须作为小游戏入口的第一个 import。
 *
 * 注意：部分基础库/模拟器（例如微信开发者工具）已经预先注入了不完整的
 * window/document/navigator（有对象，但缺少 getElementById、devicePixelRatio、
 * HTMLCanvasElement 等），因此这里不能因为 window 已存在就直接退出，而要在
 * 现有对象上就地补齐缺失能力。
 */
(function installWeappAdapter() {
  const G = typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis;
  const GS = typeof globalThis !== 'undefined' ? globalThis : G;
  const diag = (G.__TETRIS_DIAG__ = G.__TETRIS_DIAG__ || { stages: [], errors: [] });
  const note = (s) => {
    try {
      diag.stages.push(s);
    } catch (e) {
      /* ignore */
    }
  };
  const recordError = (where, err) => {
    try {
      const msg = err && (err.stack || err.message) || String(err);
      diag.errors.push(where + ': ' + msg);
    } catch (e) {
      /* ignore */
    }
  };
  try {
    if (typeof wx !== 'undefined' && typeof wx.onError === 'function') {
      wx.onError((e) => recordError('wx.onError', e));
    }
  } catch (e) {
    /* ignore */
  }
  try {
    if (typeof G.addEventListener === 'function') {
      G.addEventListener('error', (ev) => recordError('window.error', ev && (ev.error || ev.message || ev)));
    }
  } catch (e) {
    /* ignore */
  }
  note('start window=' + typeof G.window + ' document=' + typeof G.document + ' dpr=' + G.devicePixelRatio);
  if (typeof wx === 'undefined' || G.__WEAPP_ADAPTER__) return;
  G.__WEAPP_ADAPTER__ = true;

  const noop = () => {};
  const noopFalse = () => false;

  function setProp(obj, name, value) {
    if (!obj) return false;
    try {
      if (obj[name] === value) return true;
    } catch (e) {
      /* ignore */
    }
    try {
      obj[name] = value;
      if (obj[name] === value) return true;
    } catch (e) {
      /* ignore */
    }
    try {
      Object.defineProperty(obj, name, {
        value,
        writable: true,
        configurable: true,
        enumerable: true,
      });
      if (obj[name] === value) return true;
    } catch (e) {
      /* ignore */
    }
    return false;
  }

  // 读取系统窗口信息（不同基础库 API 略有差异，逐级兜底）
  let info = {};
  try {
    if (typeof wx.getWindowInfo === 'function') info = wx.getWindowInfo() || {};
  } catch (e) {
    info = {};
  }
  if (!info.windowWidth && typeof wx.getSystemInfoSync === 'function') {
    try {
      info = Object.assign({}, wx.getSystemInfoSync() || {}, info);
    } catch (e) {
      /* ignore */
    }
  }
  const screenWidth = info.windowWidth || info.screenWidth || 375;
  const screenHeight = info.windowHeight || info.screenHeight || 667;
  const dpr = info.pixelRatio || 1;
  const platformName = info.platform || 'devtools';
  const isIOS = /ios/i.test(platformName) || /ios/i.test(info.system || '');
  const userAgent = isIOS
    ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
    : 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

  // 取得（或创建）全局 window 对象。模拟器中 window 往往已存在且不可替换，
  // 因此优先复用现有对象，只在其上补属性。
  let win = null;
  try {
    win = typeof G.window !== 'undefined' && G.window ? G.window : null;
  } catch (e) {
    win = null;
  }
  const createdWindow = !win;
  if (!win) {
    win = typeof GS === 'object' ? GS : {};
  }

  const targets = [];
  const addTarget = (t) => {
    if (t && typeof t === 'object' && targets.indexOf(t) === -1) targets.push(t);
  };
  addTarget(G);
  addTarget(win);
  if (GS !== G) addTarget(GS);

  function setGlobal(name, value) {
    let ok = false;
    for (let i = 0; i < targets.length; i++) {
      if (setProp(targets[i], name, value)) ok = true;
    }
    return ok;
  }

  // 部分真机 JS 引擎没有 Intl（或未挂到全局）。PixiJS 在模块求值阶段会读取
  // `Intl.Segmenter`，而打包降级后的可选链在 Intl 未声明时会直接抛出
  // ReferenceError: Intl is not defined，因此这里先补一个最小占位对象。
  try {
    const hasIntl = typeof Intl !== 'undefined' && Intl;
    if (!hasIntl) {
      const intlStub = {};
      try {
        Object.defineProperty(intlStub, 'Segmenter', {
          value: undefined,
          writable: true,
          configurable: true,
          enumerable: false,
        });
      } catch (e) {
        intlStub.Segmenter = undefined;
      }
      setGlobal('Intl', intlStub);
    }
  } catch (e) {
    /* ignore */
  }

  if (createdWindow) {
    setProp(win, 'window', win);
    setProp(win, 'self', win);
    setGlobal('window', win);
    setGlobal('self', win);
  } else {
    // 已有 window：确保 window.window / window.self 指向自己（通常本来如此）
    try {
      if (!win.window) setProp(win, 'window', win);
      if (!win.self) setProp(win, 'self', win);
    } catch (e) {
      /* ignore */
    }
  }

  // 第一次调用 wx.createCanvas() 得到的是小游戏的主屏画布
  let mainCanvas = null;
  try {
    mainCanvas = wx.createCanvas();
  } catch (e) {
    mainCanvas = null;
  }

  function styleObj() {
    return {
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
    };
  }

  function patchCanvas(canvas) {
    if (!canvas || canvas.__patched) return canvas;
    try {
      canvas.__patched = true;
    } catch (e) {
      /* ignore */
    }
    // 标记为微信画布，供 HTMLCanvasElement 兼容检测使用（真实设备上 wx canvas 不一定带 toTempFilePathSync）
    try {
      canvas.__is_wx_canvas = true;
    } catch (e) {
      /* ignore */
    }
    if (!canvas.style) setProp(canvas, 'style', styleObj());
    if (typeof canvas.addEventListener !== 'function') setProp(canvas, 'addEventListener', noop);
    if (typeof canvas.removeEventListener !== 'function') setProp(canvas, 'removeEventListener', noop);
    if (typeof canvas.dispatchEvent !== 'function') setProp(canvas, 'dispatchEvent', noopFalse);
    try {
      canvas.getBoundingClientRect = () => {
        let w = 0;
        let h = 0;
        try {
          w = parseFloat(canvas.style && canvas.style.width) || 0;
          h = parseFloat(canvas.style && canvas.style.height) || 0;
        } catch (e) {
          /* ignore */
        }
        if (!w) w = Number(canvas.width) || screenWidth;
        if (!h) h = Number(canvas.height) || screenHeight;
        return { left: 0, top: 0, x: 0, y: 0, width: w, height: h, right: w, bottom: h };
      };
    } catch (e) {
      /* ignore */
    }
    return canvas;
  }

  if (mainCanvas) patchCanvas(mainCanvas);
  setGlobal('__mainCanvas', mainCanvas);

  function makeElement(tag) {
    const el = {
      nodeType: 1,
      tagName: String(tag || 'div').toUpperCase(),
      nodeName: String(tag || 'div').toUpperCase(),
      style: styleObj(),
      children: [],
      childNodes: [],
      parentNode: null,
      parentElement: null,
      ownerDocument: null,
      className: '',
      innerHTML: '',
      textContent: '',
      dataset: {},
      classList: {
        add: noop,
        remove: noop,
        toggle: noop,
        contains: noopFalse,
      },
      appendChild(child) {
        if (child) {
          el.children.push(child);
          el.childNodes.push(child);
          try {
            child.parentNode = el;
            child.parentElement = el;
          } catch (e) {
            /* ignore */
          }
        }
        return child;
      },
      insertBefore(child, ref) {
        if (child) {
          const idx = el.children.indexOf(ref);
          if (idx >= 0) el.children.splice(idx, 0, child);
          else el.children.push(child);
          el.childNodes = el.children.slice();
          try {
            child.parentNode = el;
            child.parentElement = el;
          } catch (e) {
            /* ignore */
          }
        }
        return child;
      },
      removeChild(child) {
        const idx = el.children.indexOf(child);
        if (idx >= 0) el.children.splice(idx, 1);
        const idx2 = el.childNodes.indexOf(child);
        if (idx2 >= 0) el.childNodes.splice(idx2, 1);
        return child;
      },
      remove: noop,
      addEventListener: noop,
      removeEventListener: noop,
      dispatchEvent: noopFalse,
      setAttribute(name, value) {
        el[name] = value;
      },
      getAttribute(name) {
        return el[name] === undefined ? null : el[name];
      },
      removeAttribute(name) {
        delete el[name];
      },
      getContext: () => null,
      focus: noop,
      blur: noop,
      click: noop,
      contains: noopFalse,
      getElementsByTagName: () => [],
      querySelector: () => null,
      querySelectorAll: () => [],
      getBoundingClientRect: () => ({ left: 0, top: 0, x: 0, y: 0, width: 0, height: 0, right: 0, bottom: 0 }),
    };
    try {
      Object.defineProperty(el, 'firstChild', {
        get() {
          return el.children[0] || null;
        },
      });
      Object.defineProperty(el, 'lastChild', {
        get() {
          return el.children[el.children.length - 1] || null;
        },
      });
    } catch (e) {
      /* ignore */
    }
    return el;
  }

  function wrapDomMutation(el, name) {
    try {
      const orig = el[name];
      if (typeof orig !== 'function') return false;
      if (orig.__safeWrapped) return true;
      const wrapped = function safeDomCall() {
        try {
          return orig.apply(this, arguments);
        } catch (e) {
          return arguments[0];
        }
      };
      wrapped.__safeWrapped = true;
      if (setProp(el, name, wrapped) && el[name] === wrapped) return true;
    } catch (e) {
      /* ignore */
    }
    return false;
  }

  function patchElement(el, tag) {
    if (!el || typeof el !== 'object') return;
    if (!el.style) setProp(el, 'style', styleObj());
    if (!wrapDomMutation(el, 'appendChild')) {
      setProp(el, 'appendChild', function appendChild(child) {
        return child;
      });
    }
    if (!wrapDomMutation(el, 'removeChild')) {
      setProp(el, 'removeChild', function removeChild(child) {
        return child;
      });
    }
    if (!wrapDomMutation(el, 'insertBefore')) setProp(el, 'insertBefore', (child) => child);
    if (!wrapDomMutation(el, 'replaceChild')) setProp(el, 'replaceChild', (child) => child);
    if (!wrapDomMutation(el, 'append')) setProp(el, 'append', noop);
    if (!wrapDomMutation(el, 'prepend')) setProp(el, 'prepend', noop);
    if (typeof el.addEventListener !== 'function') setProp(el, 'addEventListener', noop);
    if (typeof el.removeEventListener !== 'function') setProp(el, 'removeEventListener', noop);
    if (typeof el.dispatchEvent !== 'function') setProp(el, 'dispatchEvent', noopFalse);
    if (typeof el.setAttribute !== 'function') {
      setProp(el, 'setAttribute', function setAttribute(name, value) {
        this[name] = value;
      });
    }
    if (typeof el.getAttribute !== 'function') {
      setProp(el, 'getAttribute', function getAttribute(name) {
        return this[name] === undefined ? null : this[name];
      });
    }
    if (typeof el.removeAttribute !== 'function') {
      setProp(el, 'removeAttribute', function removeAttribute(name) {
        delete this[name];
      });
    }
    if (typeof el.getBoundingClientRect !== 'function') {
      setProp(el, 'getBoundingClientRect', () => ({
        left: 0,
        top: 0,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        right: 0,
        bottom: 0,
      }));
    }
    if (!el.tagName) {
      try {
        setProp(el, 'tagName', String(tag || 'div').toUpperCase());
      } catch (e) {
        /* ignore */
      }
    }
  }

  // 取得已有 document（模拟器中 document 也是不可替换的，必须就地打补丁）
  let doc = null;
  try {
    if (win && win.document) doc = win.document;
  } catch (e) {
    /* ignore */
  }
  if (!doc) {
    try {
      if (typeof G.document !== 'undefined' && G.document) doc = G.document;
    } catch (e) {
      /* ignore */
    }
  }
  if (!doc) doc = {};
  if (!win.document) setProp(win, 'document', doc);
  if (typeof G.document === 'undefined' || !G.document) setProp(G, 'document', doc);

  function createCanvas() {
    try {
      return patchCanvas(wx.createCanvas());
    } catch (e) {
      return patchCanvas({ width: 10, height: 10, getContext: () => null });
    }
  }

  // 保留运行时原有的 createElement，让它继续生成真正的 DOM 节点（用于 div/video/img 等）；
  // 仅 canvas 需要替换成 wx.createCanvas()。原有实现不可用或报错时退回自建占位元素。
  let origCreateElement = null;
  try {
    if (typeof doc.createElement === 'function') origCreateElement = doc.createElement;
  } catch (e) {
    origCreateElement = null;
  }

  function createElement(tag) {
    const t = String(tag || '').toLowerCase();
    if (t === 'canvas') return createCanvas();
    if (origCreateElement) {
      try {
        const real = origCreateElement.call(doc, tag);
        if (real) {
          if (!real.style) setProp(real, 'style', styleObj());
          return real;
        }
      } catch (e) {
        /* fall through to stub */
      }
    }
    if (t === 'video') {
      const v = makeElement('video');
      v.canPlayType = () => '';
      v.play = () => Promise.resolve();
      v.pause = noop;
      v.load = noop;
      return v;
    }
    if (t === 'img' || t === 'image') {
      const img = makeElement('img');
      img.complete = true;
      img.naturalWidth = 1;
      img.naturalHeight = 1;
      img.width = 1;
      img.height = 1;
      return img;
    }
    const el = makeElement(t);
    el.ownerDocument = doc;
    return el;
  }

  setProp(doc, 'createElement', createElement);
  setProp(doc, 'createElementNS', (ns, tag) => createElement(tag));
  if (typeof doc.getElementById !== 'function') setProp(doc, 'getElementById', () => null);
  if (typeof doc.querySelector !== 'function') setProp(doc, 'querySelector', () => null);
  if (typeof doc.querySelectorAll !== 'function') setProp(doc, 'querySelectorAll', () => []);
  if (typeof doc.getElementsByTagName !== 'function') setProp(doc, 'getElementsByTagName', () => []);
  if (typeof doc.addEventListener !== 'function') setProp(doc, 'addEventListener', noop);
  if (typeof doc.removeEventListener !== 'function') setProp(doc, 'removeEventListener', noop);
  if (typeof doc.dispatchEvent !== 'function') setProp(doc, 'dispatchEvent', noopFalse);
  if (typeof doc.createTextNode !== 'function') {
    setProp(doc, 'createTextNode', (text) => ({ nodeType: 3, textContent: String(text) }));
  }
  if (typeof doc.createEvent !== 'function') {
    setProp(doc, 'createEvent', () => ({
      initEvent: noop,
      preventDefault: noop,
      stopPropagation: noop,
    }));
  }

  // body / head / documentElement
  try {
    if (!doc.body) setProp(doc, 'body', makeElement('body'));
    if (!doc.head) setProp(doc, 'head', makeElement('head'));
    if (!doc.documentElement) setProp(doc, 'documentElement', makeElement('html'));
    patchElement(doc.body, 'body');
    patchElement(doc.head, 'head');
    patchElement(doc.documentElement, 'html');
  } catch (e) {
    /* ignore */
  }

  // document.fonts（Pixi Text 可能用到）
  try {
    let fonts = doc.fonts;
    if (!fonts || typeof fonts !== 'object') {
      fonts = {};
      setProp(doc, 'fonts', fonts);
    }
    if (typeof fonts.add !== 'function') setProp(fonts, 'add', noop);
    if (typeof fonts.delete !== 'function') setProp(fonts, 'delete', noop);
    if (typeof fonts.check !== 'function') setProp(fonts, 'check', () => true);
    if (typeof fonts.forEach !== 'function') setProp(fonts, 'forEach', noop);
    if (!fonts.ready || typeof fonts.ready.then !== 'function') setProp(fonts, 'ready', Promise.resolve());
  } catch (e) {
    /* ignore */
  }

  try {
    if (doc.readyState === undefined) setProp(doc, 'readyState', 'complete');
    if (doc.hidden === undefined) setProp(doc, 'hidden', false);
    if (doc.visibilityState === undefined) setProp(doc, 'visibilityState', 'visible');
    if (!doc.baseURI) setProp(doc, 'baseURI', '');
    if (!doc.defaultView) setProp(doc, 'defaultView', win);
  } catch (e) {
    /* ignore */
  }

  // navigator：沿用已有的 navigator 对象，补齐 Pixi/设备检测需要的字段
  let nav = null;
  try {
    if (win.navigator) nav = win.navigator;
  } catch (e) {
    /* ignore */
  }
  if (!nav) {
    try {
      if (typeof G.navigator !== 'undefined' && G.navigator) nav = G.navigator;
    } catch (e) {
      /* ignore */
    }
  }
  if (!nav || typeof nav !== 'object') {
    nav = {};
    if (!win.navigator) setProp(win, 'navigator', nav);
    if (typeof G.navigator === 'undefined' || !G.navigator) setProp(G, 'navigator', nav);
  }
  const navDefaults = {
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
  for (const k in navDefaults) {
    if (Object.prototype.hasOwnProperty.call(navDefaults, k)) {
      let cur;
      try {
        cur = nav[k];
      } catch (e) {
        cur = undefined;
      }
      if (cur === undefined || cur === null || cur === '' || (k === 'maxTouchPoints' && !(cur > 0))) {
        setProp(nav, k, navDefaults[k]);
      }
    }
  }

  // location / performance / 定时器 / 事件
  try {
    if (!win.location || typeof win.location !== 'object') {
      const loc = {
        href: '',
        protocol: 'https:',
        host: '',
        hostname: '',
        port: '',
        pathname: '/',
        search: '',
        hash: '',
        assign: noop,
        replace: noop,
        reload: noop,
        toString: () => '',
      };
      setProp(win, 'location', loc);
      setGlobal('location', loc);
    }
  } catch (e) {
    /* ignore */
  }

  let perf = null;
  try {
    perf = win.performance || (typeof G.performance !== 'undefined' ? G.performance : null);
  } catch (e) {
    perf = null;
  }
  if (!perf || typeof perf.now !== 'function') {
    perf = { now: () => Date.now(), timeOrigin: Date.now() };
    setProp(win, 'performance', perf);
    setGlobal('performance', perf);
  } else if (perf.timeOrigin === undefined) {
    setProp(perf, 'timeOrigin', Date.now());
  }

  const raf =
    (typeof win.requestAnimationFrame === 'function' && win.requestAnimationFrame.bind(win)) ||
    (typeof G.requestAnimationFrame === 'function' && G.requestAnimationFrame.bind(G)) ||
    ((cb) => {
      if (mainCanvas && typeof mainCanvas.requestAnimationFrame === 'function') {
        return mainCanvas.requestAnimationFrame(cb);
      }
      return setTimeout(() => cb(Date.now()), 16);
    });
  const caf =
    (typeof win.cancelAnimationFrame === 'function' && win.cancelAnimationFrame.bind(win)) ||
    (typeof G.cancelAnimationFrame === 'function' && G.cancelAnimationFrame.bind(G)) ||
    ((id) => {
      if (mainCanvas && typeof mainCanvas.cancelAnimationFrame === 'function') {
        mainCanvas.cancelAnimationFrame(id);
        return;
      }
      clearTimeout(id);
    });
  if (typeof win.requestAnimationFrame !== 'function') setProp(win, 'requestAnimationFrame', raf);
  if (typeof win.cancelAnimationFrame !== 'function') setProp(win, 'cancelAnimationFrame', caf);
  if (typeof win.setTimeout !== 'function') setProp(win, 'setTimeout', setTimeout);
  if (typeof win.clearTimeout !== 'function') setProp(win, 'clearTimeout', clearTimeout);
  if (typeof win.setInterval !== 'function') setProp(win, 'setInterval', setInterval);
  if (typeof win.clearInterval !== 'function') setProp(win, 'clearInterval', clearInterval);
  setGlobal('requestAnimationFrame', raf);
  setGlobal('cancelAnimationFrame', caf);

  if (typeof win.addEventListener !== 'function') setProp(win, 'addEventListener', noop);
  if (typeof win.removeEventListener !== 'function') setProp(win, 'removeEventListener', noop);
  if (typeof win.dispatchEvent !== 'function') setProp(win, 'dispatchEvent', noopFalse);
  setGlobal('addEventListener', win.addEventListener || noop);
  setGlobal('removeEventListener', win.removeEventListener || noop);
  setGlobal('dispatchEvent', win.dispatchEvent || noopFalse);

  if (typeof win.getComputedStyle !== 'function') {
    const computed = {
      getPropertyValue: () => '',
      setProperty: noop,
      removeProperty: () => '',
      width: '0px',
      height: '0px',
    };
    setProp(win, 'getComputedStyle', () => computed);
  }
  if (typeof win.matchMedia !== 'function') {
    setProp(win, 'matchMedia', (query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: noop,
      removeListener: noop,
      addEventListener: noop,
      removeEventListener: noop,
      dispatchEvent: noopFalse,
    }));
  }
  setGlobal('getComputedStyle', win.getComputedStyle);
  setGlobal('matchMedia', win.matchMedia);

  if (typeof win.alert !== 'function') setProp(win, 'alert', noop);
  if (typeof win.scrollTo !== 'function') setProp(win, 'scrollTo', noop);

  // 视口尺寸 / DPR / screen：模拟器里默认是 1×1 且没有 devicePixelRatio
  setProp(win, 'innerWidth', screenWidth);
  setProp(win, 'innerHeight', screenHeight);
  setProp(win, 'outerWidth', screenWidth);
  setProp(win, 'outerHeight', screenHeight);
  setProp(win, 'devicePixelRatio', dpr);
  try {
    const screenObj = win.screen;
    if (!screenObj || typeof screenObj !== 'object') {
      setProp(win, 'screen', {
        width: screenWidth,
        height: screenHeight,
        availWidth: screenWidth,
        availHeight: screenHeight,
      });
    } else {
      if (!screenObj.width) setProp(screenObj, 'width', screenWidth);
      if (!screenObj.height) setProp(screenObj, 'height', screenHeight);
      if (!screenObj.availWidth) setProp(screenObj, 'availWidth', screenWidth);
      if (!screenObj.availHeight) setProp(screenObj, 'availHeight', screenHeight);
    }
  } catch (e) {
    /* ignore */
  }

  // HTMLCanvasElement：让 Pixi 的 CanvasResource 能识别 wx.createCanvas() 生成的画布
  function HTMLCanvasElement() {}
  try {
    Object.defineProperty(HTMLCanvasElement, Symbol.hasInstance, {
      value(instance) {
        if (!instance || typeof instance !== 'object') return false;
        try {
          if (instance.__is_wx_canvas) return true;
          // 兜底：任何带 getContext 且具备 width/height 的画布对象都视为 canvas
          return typeof instance.getContext === 'function' && 'width' in instance && 'height' in instance;
        } catch (e) {
          return false;
        }
      },
    });
  } catch (e) {
    /* ignore */
  }
  setGlobal('HTMLCanvasElement', HTMLCanvasElement);

  // WebGL / 2D 上下文构造器上的静态常量（PixiJS 模块初始化时会读取）
  let glCtor = null;
  try {
    glCtor = win.WebGLRenderingContext || (typeof WebGLRenderingContext !== 'undefined' ? WebGLRenderingContext : null);
  } catch (e) {
    glCtor = null;
  }
  if (typeof glCtor !== 'function') glCtor = function WebGLRenderingContext() {};
  const glConsts = {
    SCISSOR_TEST: 0x0c11,
    STENCIL_TEST: 0x0b90,
    DEPTH_TEST: 0x0b71,
    BLEND: 0x0be2,
    COLOR_BUFFER_BIT: 0x4000,
    DEPTH_BUFFER_BIT: 0x0100,
    STENCIL_BUFFER_BIT: 0x0400,
    TEXTURE_2D: 0x0de1,
  };
  for (const name in glConsts) {
    if (Object.prototype.hasOwnProperty.call(glConsts, name)) {
      if (glCtor[name] === undefined) setProp(glCtor, name, glConsts[name]);
    }
  }
  setGlobal('WebGLRenderingContext', glCtor);

  let ctx2d = null;
  try {
    ctx2d = win.CanvasRenderingContext2D || (typeof CanvasRenderingContext2D !== 'undefined' ? CanvasRenderingContext2D : null);
  } catch (e) {
    ctx2d = null;
  }
  if (typeof ctx2d !== 'function') {
    ctx2d = function CanvasRenderingContext2D() {};
  }
  if (!ctx2d.prototype.measureText) {
    ctx2d.prototype.measureText = function measureText() {
      return { width: 0 };
    };
  }
  setGlobal('CanvasRenderingContext2D', ctx2d);

  // 常见的占位构造器，避免 Pixi 在特性探测时访问到 undefined
  if (typeof win.Image !== 'function' && typeof G.Image !== 'function') {
    function Image() {
      const img = makeElement('img');
      img.complete = true;
      img.naturalWidth = 0;
      img.naturalHeight = 0;
      img.onload = null;
      img.onerror = null;
      return img;
    }
    setGlobal('Image', Image);
  }

  note('adapter-installed');
})();
