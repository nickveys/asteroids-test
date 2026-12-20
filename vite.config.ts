import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.fnt'],
  build: { outDir: 'dist', target: 'es2022' },
  server: { host: true, port: 5173 },
});