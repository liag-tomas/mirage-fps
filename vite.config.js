import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if(id.includes('node_modules/three'))return 'three';
        },
      },
    },
    // Three.js is a self-contained graphics runtime, kept separate for caching.
    chunkSizeWarningLimit: 650,
  },
});
