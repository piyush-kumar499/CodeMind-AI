import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api/nvidia': {
        target: 'https://integrate.api.nvidia.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/nvidia/, ''),
      },
      '/api/send-otp': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/api/verify-otp': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/api/resend-otp': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/api/forgot-password': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/api/share-chat': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/api/shared-chat': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/api/chat-share-link': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
