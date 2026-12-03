import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' makes asset paths relative, so the build works at
// https://<user>.github.io/<repo>/ without hard-coding the repo name.
export default defineConfig({
  base: './',
  plugins: [react()],
  // Big JSON (the artwork pool) parses much faster as JSON.parse than as a JS object literal.
  json: { stringify: true },
  build: {
    rollupOptions: {
      output: {
        // Separate, cacheable chunks: React, and the artwork data (changes only when the pool is rebuilt).
        manualChunks: (id) =>
          id.includes('node_modules/react') ? 'react' : id.includes('src/data/pool.json') ? 'pool' : undefined,
      },
    },
  },
});
