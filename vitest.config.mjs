import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Client-side tests. Game-logic tests run in node; UI component tests opt in
// to jsdom with a "// @vitest-environment jsdom" line at the top of the file.
// The "@/..." imports resolve to src/, the same as in jsconfig.json.
// The server has its own tests in server/.
//
// The client uses .js files that contain JSX (like Next.js), so esbuild is
// told to treat .js as JSX.
export default defineConfig({
  plugins: [react()],
  esbuild: { loader: 'jsx', include: /src\/.*\.js$/, exclude: [] },
  optimizeDeps: { esbuildOptions: { loader: { '.js': 'jsx' } } },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
    setupFiles: ['./vitest.setup.js'],
  },
});
