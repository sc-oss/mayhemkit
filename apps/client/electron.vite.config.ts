import { defineConfig } from 'electron-vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

// 主进程/预加载脚本按 CJS 打包，@mayhemkit/* 会被一并打进产物（避免 ESM/CJS 互操作问题）。
// 渲染层走 Vite + Vue。
export default defineConfig({
  main: {
    build: { minify: 'esbuild', sourcemap: false },
  },
  preload: {
    build: { minify: 'esbuild', sourcemap: false },
  },
  renderer: {
    plugins: [vue()],
    resolve: {
      alias: {
        '@renderer': resolve(__dirname, 'src/renderer/src')
      }
    }
  }
})
