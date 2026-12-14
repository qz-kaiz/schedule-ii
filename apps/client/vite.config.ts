import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  // Havok ships WebAssembly; pre-bundling would separate the JS from its .wasm file.
  optimizeDeps: { exclude: ['@babylonjs/havok'] },
  preview: { port: 4173, strictPort: true },
  build: {
    target: 'es2022',
    sourcemap: true,
    // Babylon alone is ~2 MB minified (~460 kB gzip), well inside the 25 MB download budget.
    chunkSizeWarningLimit: 2500,
    // Babylon is large; keep it in its own long-cached chunk.
    rolldownOptions: {
      output: {
        advancedChunks: {
          groups: [{ name: 'babylon', test: /node_modules[\\/]@babylonjs/ }],
        },
      },
    },
  },
});
