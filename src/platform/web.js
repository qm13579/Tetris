const PREFIX = 'tetris:';

export function createWebPlatform() {
  const canvas = document.getElementById('game-canvas');
  const resizeHandlers = [];

  const platform = {
    isWeapp: false,
    canvas,
    topInsetPx: 0,
    bottomInsetPx: 0,

    getScreen() {
      return {
        width: window.innerWidth,
        height: window.innerHeight,
        dpr: Math.min(window.devicePixelRatio || 1, 2),
      };
    },

    storage: {
      get(key, fallback) {
        try {
          const raw = window.localStorage.getItem(PREFIX + key);
          if (raw == null) return fallback;
          return JSON.parse(raw);
        } catch (e) {
          return fallback;
        }
      },
      set(key, value) {
        try {
          window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
        } catch (e) {
          /* ignore */
        }
      },
    },

    onResize(cb) {
      resizeHandlers.push(cb);
      window.addEventListener('resize', cb);
      window.addEventListener('orientationchange', cb);
    },

    createAudioContext() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      return new AC();
    },

    vibrate() {
      try {
        if (navigator.vibrate) navigator.vibrate(8);
      } catch (e) {
        /* ignore */
      }
    },

    bindInput(input) {
      canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button > 0) return;
        e.preventDefault();
        input.pointerDown(e.clientX, e.clientY, e.pointerId || 1);
      });
      window.addEventListener('pointermove', (e) => {
        input.pointerMove(e.clientX, e.clientY, e.pointerId || 1);
      });
      const end = (e) => {
        input.pointerUp(e.clientX, e.clientY, e.pointerId || 1);
      };
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', (e) => {
        input.pointerCancel(e.pointerId || 1);
      });
      window.addEventListener('blur', () => {
        input.blur();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) input.blur();
      });

      const gameKeys = new Set([
        'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
        'Space', 'KeyZ', 'KeyX', 'KeyC', 'KeyP', 'Escape', 'Enter', 'ShiftLeft', 'ShiftRight',
      ]);
      window.addEventListener('keydown', (e) => {
        if (gameKeys.has(e.code)) e.preventDefault();
        input.keyDown(e.code, e.repeat, e);
      });
      window.addEventListener('keyup', (e) => {
        if (gameKeys.has(e.code)) e.preventDefault();
        input.keyUp(e.code, e);
      });
    },
  };

  return platform;
}
