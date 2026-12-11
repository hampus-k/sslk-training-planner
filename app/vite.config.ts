import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Under utveckling (npm run dev) skickas /api vidare till servern på port 8080.
export default defineConfig({
  plugins: [react()],
  // 127.0.0.1 i stället för localhost: på Windows kan localhost peka på IPv6 (::1),
  // och då når proxyn inte servern.
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:8080' } },
});
