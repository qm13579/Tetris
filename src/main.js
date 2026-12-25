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
