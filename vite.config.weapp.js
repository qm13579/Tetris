import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const GAME_JSON = {
  deviceOrientation: 'portrait',
  showStatusBar: false,
  networkTimeout: {
    request: 5000,
    connectSocket: 5000,
    uploadFile: 5000,
    downloadFile: 5000,
  },
};

// 生成在 dist/weapp 内的工程配置：可直接把 dist/weapp 目录导入微信开发者工具
const WEAPP_PROJECT_CONFIG = {
  description: '霓虹方块 Tetris 微信小游戏（由 npm run build:weapp 自动生成）',
  compileType: 'game',
  appid: 'wxcf5b7b8fb717feb3',
  projectname: 'tetris-neon',
  libVersion: '3.4.0',
  setting: {
    urlCheck: false,
    es6: true,
    enhance: true,
    postcss: false,
    minified: false,
    newFeature: true,
    coverView: true,
    autoAudits: false,
    checkInvalidKey: true,
    checkSiteMap: false,
    uploadWithSourceMap: false,
    compileHotReLoad: false,
    useMultiFrameRuntime: true,
    useApiHook: true,
    useApiHostProcess: true,
    enableEngineNative: false,
    useIsolateContext: true,
    useCompilerPlugins: false,
    babelSetting: {
      ignore: [],
      disablePlugins: [],
      outputPath: '',
    },
  },
  condition: {},
  editorSetting: {
    tabIndent: 'insertSpaces',
    tabSize: 2,
  },
};

function writeWeappMeta() {
  return {
    name: 'tetris-weapp-meta',
    apply: 'build',
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist/weapp');
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(path.join(outDir, 'game.json'), JSON.stringify(GAME_JSON, null, 2) + '\n', 'utf8');
      fs.writeFileSync(
        path.join(outDir, 'project.config.json'),
        JSON.stringify(WEAPP_PROJECT_CONFIG, null, 2) + '\n',
        'utf8',
      );
      const size = fs.existsSync(path.join(outDir, 'game.js'))
        ? (fs.statSync(path.join(outDir, 'game.js')).size / 1024).toFixed(1)
        : '?';
      console.log(`\n[weapp] 已生成 dist/weapp/game.js (${size} KB)、game.json、project.config.json`);
    },
  };
}

// 微信小游戏构建配置：
// 以 src/weapp.js 为入口（先装载适配层，再执行游戏），输出单文件 IIFE 到 dist/weapp/game.js
export default defineConfig({
  base: './',
  define: {
    __WEAPP__: 'true',
  },
  plugins: [writeWeappMeta()],
  build: {
    outDir: 'dist/weapp',
    emptyOutDir: true,
    target: 'es2018',
    minify: 'esbuild',
    cssCodeSplit: false,
    sourcemap: false,
    chunkSizeWarningLimit: 5000,
    lib: {
      entry: path.resolve(__dirname, 'src/weapp.js'),
      name: 'TetrisWeapp',
      formats: ['iife'],
      fileName: () => 'game.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
