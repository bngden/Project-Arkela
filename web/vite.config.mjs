import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Permintaan /api diteruskan ke API Gateway sehingga tidak ada urusan CORS saat development.
export default defineConfig({
  plugins: [react()],
  // '/platform/api' dan '/public/v1' juga rute gateway.
  server: { port: 5173, proxy: Object.fromEntries(['/api', '/platform/api', '/public/v1'].map((p) => [p, 'http://localhost:8080'])) },
});
