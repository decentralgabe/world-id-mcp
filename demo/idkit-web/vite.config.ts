import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          idkit: ['@worldcoin/idkit']
        }
      },
      onwarn(warning, defaultHandler) {
        // Suppress noisy INVALID_ANNOTATION warnings from third-party libs
        if (warning.code === 'INVALID_ANNOTATION') return;
        defaultHandler(warning);
      }
    }
  }
});
