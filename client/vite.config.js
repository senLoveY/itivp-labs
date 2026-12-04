import { defineConfig } from 'vite';

export default defineConfig({
  // В разработке запросы идут через Vite на существующий Express API.
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:3000',
      '/auth': 'http://127.0.0.1:3000'
    }
  },
  // Позволяет использовать JSX без дополнительного плагина.
  esbuild: { jsx: 'automatic' }
});
