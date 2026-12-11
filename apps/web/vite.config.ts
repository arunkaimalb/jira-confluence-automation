import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const apiTarget = process.env['API_URL'] ?? 'http://localhost:3000';

// The dev server forwards the API's health routes, so the browser talks to one origin and needs no CORS.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/healthz': apiTarget,
      '/readyz': apiTarget,
      '/api': apiTarget,
    },
  },
});
