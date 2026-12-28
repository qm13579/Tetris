import '@pixi/unsafe-eval';
import { App } from './App.js';

function hideLoading() {
  try {
    const el = document.getElementById('loading');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  } catch (e) {
    /* ignore */
  }
}

function boot() {
  try {
    window.__TETRIS_APP__ = new App();
    hideLoading();
  } catch (err) {
    try {
      // eslint-disable-next-line no-undef
      const G = typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis;
      G.__TETRIS_BOOT_ERROR__ = String((err && (err.stack || err.message)) || err);
      if (G.__TETRIS_DIAG__) G.__TETRIS_DIAG__.errors.push('boot: ' + G.__TETRIS_BOOT_ERROR__);
    } catch (e) {
      /* ignore */
    }
    // eslint-disable-next-line no-console
    console.error('[Tetris] 启动失败:', err);
    try {
      const el = document.getElementById('loading');
      if (el) el.textContent = '启动失败：' + (err && err.message ? err.message : err);
    } catch (e) {
      /* ignore */
    }
  }
}

if (typeof document !== 'undefined' && document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
