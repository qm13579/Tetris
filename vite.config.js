import { defineConfig } from 'vite';

// 本机网页调试 / Web 构建配置
export default defineConfig({
  base: './',
  define: {
    __WEAPP__: 'false',
  },
  server: {
    host: true,
    port: 5173,
    strictPort: false,
    open: false,
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    outDir: 'dist/web',
    emptyOutDir: true,
    target: 'es2019',
    minify: 'esbuild',
    cssCodeSplit: false,
    sourcemap: false,
    chunkSizeWarningLimit: 3000,
  },
});
