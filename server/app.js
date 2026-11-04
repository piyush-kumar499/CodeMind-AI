import './env.js';
import express from 'express';
import cors from 'cors';

import {
  sendOtp,
  resendOtp,
  verifyOtp,
  checkUserStatus,
  forgotPasswordSendOtp,
  forgotPasswordVerifyOtp,
  forgotPasswordReset,
} from './handlers/auth.js';
import {
  createShareLink,
  getChatShareLink,
  getSharedChat,
} from './handlers/share.js';
import { proxy } from './handlers/proxy.js';
import { health } from './handlers/health.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  // Auth / OTP
  app.post('/api/send-otp', sendOtp);
  app.post('/api/resend-otp', resendOtp);
  app.post('/api/verify-otp', verifyOtp);
  app.post('/api/check-user-status', checkUserStatus);

  // Password reset
  app.post('/api/forgot-password/send-otp', forgotPasswordSendOtp);
  app.post('/api/forgot-password/verify-otp', forgotPasswordVerifyOtp);
  app.post('/api/forgot-password/reset', forgotPasswordReset);

  // Sharing
  app.post('/api/share-chat', createShareLink);
  app.get('/api/chat-share-link', getChatShareLink);
  app.get('/api/chat-share-link/:chatId', getChatShareLink);
  app.get('/api/shared-chat', getSharedChat);
  app.get('/api/shared-chat/:slug', getSharedChat);

  // Same-origin AI provider proxy
  app.all('/api/proxy', proxy);

  // Deployment diagnostics
  app.get('/api/health', health);

  // Unknown API route (never fall through to the SPA HTML)
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // JSON error handler (body parser failures, etc.)
  app.use((error, req, res, next) => {
    console.error('[server]', error?.message || error);
    if (res.headersSent) return next(error);
    res.status(error.status || 500).json({ error: 'Internal server error.' });
  });

  return app;
}
