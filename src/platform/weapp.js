/* global wx, GameGlobal */
const PREFIX = 'tetris:';

function readWindowInfo() {
  try {
    if (typeof wx.getWindowInfo === 'function') return wx.getWindowInfo();
    return wx.getSystemInfoSync();
  } catch (e) {
    return {};
  }
}

export function createWeappPlatform() {
  const G = typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis;
  const canvas = G.__mainCanvas || wx.createCanvas();
  let info = readWindowInfo();

  function computeInsets() {
    let top = 0;
    try {
      if (typeof wx.getMenuButtonBoundingClientRect === 'function') {
        const rect = wx.getMenuButtonBoundingClientRect();
        if (rect && rect.bottom) top = rect.bottom + 6;
      }
    } catch (e) {
      top = 0;
    }
    if (!top) top = (info.statusBarHeight || 20) + 44 + 6;
    let bottom = 0;
    try {
      if (info.safeArea && info.screenHeight) {
        bottom = Math.max(0, info.screenHeight - info.safeArea.bottom);
      }
    } catch (e) {
      bottom = 0;
    }
    return { top, bottom };
  }

  let insets = computeInsets();

  const platform = {
    isWeapp: true,
    canvas,
    get topInsetPx() {
      return insets.top;
    },
    get bottomInsetPx() {
      return insets.bottom;
    },

    getScreen() {
      info = readWindowInfo();
      insets = computeInsets();
      return {
        width: info.windowWidth || info.screenWidth || 375,
        height: info.windowHeight || info.screenHeight || 667,
        dpr: Math.min(info.pixelRatio || 1, 2),
      };
    },

    storage: {
      get(key, fallback) {
        try {
          const raw = wx.getStorageSync(PREFIX + key);
          if (raw === '' || raw === undefined || raw === null) return fallback;
          if (typeof raw === 'string') {
            try {
              return JSON.parse(raw);
            } catch (e) {
              return raw;
            }
          }
          return raw;
        } catch (e) {
          return fallback;
        }
      },
      set(key, value) {
        try {
          wx.setStorageSync(PREFIX + key, JSON.stringify(value));
        } catch (e) {
          /* ignore */
        }
      },
    },

    onResize(cb) {
      if (typeof wx.onWindowResize === 'function') {
        wx.onWindowResize(() => cb());
      }
    },

    createAudioContext() {
      try {
        if (typeof wx.createWebAudioContext === 'function') return wx.createWebAudioContext();
      } catch (e) {
        /* ignore */
      }
      return null;
    },

    vibrate() {
      try {
        wx.vibrateShort({ type: 'light', fail: () => {} });
      } catch (e) {
        /* ignore */
      }
    },

    bindInput(input) {
      if (typeof wx.onHide === 'function') {
        wx.onHide(() => {
          input.blur();
        });
      }
      if (typeof wx.onTouchStart === 'function') {
        wx.onTouchStart((e) => {
          const t = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
          if (t) input.pointerDown(t.clientX, t.clientY, t.identifier ?? 0);
        });
      }
      if (typeof wx.onTouchMove === 'function') {
        wx.onTouchMove((e) => {
          const list = e.touches || [];
          for (let i = 0; i < list.length; i++) {
            const t = list[i];
            input.pointerMove(t.clientX, t.clientY, t.identifier ?? 0);
          }
        });
      }
      if (typeof wx.onTouchEnd === 'function') {
        wx.onTouchEnd((e) => {
          const list = e.changedTouches || [];
          for (let i = 0; i < list.length; i++) {
            const t = list[i];
            input.pointerUp(t.clientX, t.clientY, t.identifier ?? 0);
          }
        });
      }
      if (typeof wx.onTouchCancel === 'function') {
        wx.onTouchCancel((e) => {
          const list = e.changedTouches || [];
          if (list.length) {
            for (let i = 0; i < list.length; i++) {
              input.pointerCancel(list[i].identifier ?? 0);
            }
          } else {
            input.pointerCancel();
          }
        });
      }
    },
  };

  return platform;
}
