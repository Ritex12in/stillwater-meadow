import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative paths, so the build works from any folder (GitHub Pages serves it under /<repo>/)
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  worker: { format: 'es' }, // (the opening's picture and the planet are made in workers that load parts of the game)
  server: { host: '127.0.0.1' },
});
