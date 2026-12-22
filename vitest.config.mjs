import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Client-side tests (game logic). The "@/..." imports resolve to src/,
// the same as in jsconfig.json. The server has its own tests in server/.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
});
