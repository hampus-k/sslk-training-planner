import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Lokalt körs appen helst via SWA CLI (se README), som också emulerar inloggningen.
export default defineConfig({
  plugins: [react()],
  // 127.0.0.1 i stället för localhost: på Windows kan localhost peka på IPv6 (::1),
  // och då hittar SWA CLI inte Vite.
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:7071' } },
});
