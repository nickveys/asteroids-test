import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2022',
    rollupOptions: {
      input: {
        index: 'index.html',
        '2d': '2d/index.html',
        '3d': '3d/index.html',
      },
    },
  },
  server: { host: true, port: 5173 },
});