import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import express from 'express';
import { createApp } from './app.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;
const app = createApp();

if (process.env.NODE_ENV === 'production') {
  const dist = resolve(__dirname, '..', 'dist');
  app.use(express.static(dist));
  app.get('*', (req, res) => {
    res.sendFile(resolve(dist, 'index.html'));
  });
  app.listen(PORT, () => {
    console.log(`CodeMind running on http://localhost:${PORT}`);
  });
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    server: { middlewareMode: 'html' },
    appType: 'spa',
  });

  app.use(vite.middlewares);
  app.listen(PORT, () => {
    console.log(`CodeMind dev running on http://localhost:${PORT}`);
  });
}
