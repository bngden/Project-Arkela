import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Permintaan /api diteruskan ke API Gateway sehingga tidak ada urusan CORS saat development.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:8080' } },
});
