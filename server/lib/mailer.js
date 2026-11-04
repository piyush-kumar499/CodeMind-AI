import '../env.js';
import nodemailer from 'nodemailer';

// Gmail SMTP (or any SMTP server) mail delivery.
//
// Vercel allows outbound connections on ports 465 and 587, so both Gmail
// submission modes work. Port 25 is blocked by the platform.
//
// Required environment variables:
//   SMTP_USER  -> full Gmail address, e.g. you@gmail.com
//   SMTP_PASS  -> 16-character Google App Password (not the normal password)
//
// Optional:
//   SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_FROM, SMTP_FROM_NAME

const transporterCache = new Map();

export function isMailConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

function normalizeGmailPassword(host, password) {
  const raw = String(password || '');
  // Google shows app passwords grouped as "abcd efgh ijkl mnop". Both forms
  // work, but stripping spaces avoids copy/paste surprises for Gmail.
  if (host.includes('gmail.com')) return raw.replace(/\s+/g, '');
  return raw;
}

function getSmtpConfigs() {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const user = process.env.SMTP_USER;
  const pass = normalizeGmailPassword(host, process.env.SMTP_PASS);

  if (!user || !pass) {
    throw new Error(
      'Email is not configured. Set SMTP_USER and SMTP_PASS (Gmail App Password) in your environment.',
    );
  }

  if (process.env.SMTP_PORT) {
    return [{
      host,
      port: Number(process.env.SMTP_PORT),
      secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
      user,
      pass,
    }];
  }

  // Gmail: prefer implicit TLS on 465, fall back to STARTTLS on 587.
  if (host === 'smtp.gmail.com') {
    return [
      { host, port: 465, secure: true, user, pass },
      { host, port: 587, secure: false, user, pass },
    ];
  }

  return [{ host, port: 587, secure: false, user, pass }];
}

function getTransporter(config) {
  const key = `${config.host}:${config.port}:${config.secure}:${config.user}`;
  const cached = transporterCache.get(key);
  if (cached) return cached;

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.pass },
    pool: false,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 25_000,
  });

  transporterCache.set(key, transporter);
  return transporter;
}

export async function sendEmail({ to, subject, text, html }) {
  if (!to) throw new Error('Recipient email is required.');

  const configs = getSmtpConfigs();
  const fromName = process.env.SMTP_FROM_NAME || 'CodeMind';
  const fromEmail = process.env.SMTP_FROM || configs[0].user;

  let lastError = null;

  for (const config of configs) {
    const transporter = getTransporter(config);
    try {
      const info = await transporter.sendMail({
        from: `"${fromName}" <${fromEmail}>`,
        to,
        subject,
        text,
        html,
        replyTo: fromEmail,
      });
      return info;
    } catch (error) {
      lastError = error;
      transporterCache.delete(`${config.host}:${config.port}:${config.secure}:${config.user}`);
    }
  }

  const detail = lastError?.message || 'Unknown SMTP error';
  throw new Error(`Failed to send email via SMTP: ${detail}`);
}

export function otpEmailTemplate({ title, intro, code, footer }) {
  const safeCode = String(code);
  return `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:0;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f5f7;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#ffffff;border-radius:16px;padding:32px;border:1px solid #e5e7eb;">
            <tr>
              <td>
                <div style="font-size:18px;font-weight:700;color:#111827;margin-bottom:24px;">CodeMind</div>
                <h1 style="font-size:20px;line-height:1.3;color:#111827;margin:0 0 12px;">${title}</h1>
                <p style="font-size:14px;line-height:1.6;color:#4b5563;margin:0 0 24px;">${intro}</p>
                <div style="background:#f3f4f6;border-radius:12px;padding:20px;text-align:center;margin:0 0 24px;">
                  <span style="font-size:34px;font-weight:700;letter-spacing:10px;color:#4f46e5;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;">${safeCode}</span>
                </div>
                <p style="font-size:12px;line-height:1.6;color:#6b7280;margin:0;">This code expires in 10 minutes.</p>
                <p style="font-size:12px;line-height:1.6;color:#9ca3af;margin:8px 0 0;">${footer || 'If you did not request this code, you can safely ignore this email.'}</p>
              </td>
            </tr>
          </table>
          <p style="font-size:11px;color:#9ca3af;margin:16px 0 0;">Sent by CodeMind AI</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
