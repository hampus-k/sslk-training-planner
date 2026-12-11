import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Lokalt körs appen helst via SWA CLI (se README), som också emulerar inloggningen.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:7071' } },
});
