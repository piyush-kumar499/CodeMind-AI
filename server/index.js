import express from 'express';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import cors from 'cors';
import crypto from 'crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '.env') });

// --- Supabase admin client (bypasses RLS via service_role) ---
const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);

// --- Brevo transactional email helper ---
async function sendBrevoEmail({ to, subject, text, html }) {
  const senderEmail = process.env.BREVO_SENDER_EMAIL || process.env.SMTP_USER;
  const senderName = process.env.BREVO_SENDER_NAME || 'CodeMind';

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(`Brevo API error (${response.status}): ${JSON.stringify(result)}`);
  }

  console.log(`Brevo messageId: ${result.messageId}`);
}

function generateOtp() {
  return String(crypto.randomInt(100000, 999999));
}

// --- In-memory rate limiter ---
const rateLimitMap = new Map();
function rateLimit(key, maxRequests = 5, windowMs = 60000) {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now - entry.start > windowMs) {
    rateLimitMap.set(key, { start: now, count: 1 });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count++;
  return true;
}
// Clean up stale entries and expired/used OTPs every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitMap) {
    if (now - entry.start > 60000) rateLimitMap.delete(key);
  }
  const cutoff = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  supabase.from('otp_codes').delete().lt('created_at', cutoff).then(({ error }) => {
    if (error) console.error('OTP cleanup error:', error.message);
  }).catch(() => {});
}, 300000);

const app = express();
app.use(cors());
app.use(express.json());

// --- Send OTP ---
app.post('/api/send-otp', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });
    if (!rateLimit(`otp:${email}`, 3, 60000)) {
      return res.status(429).json({ error: 'Too many requests. Please wait before requesting another OTP.' });
    }

    const code = generateOtp();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    // Store OTP in database (service_role bypasses RLS)
    const { error: dbErr } = await supabase.from('otp_codes').insert({
      email,
      code,
      expires_at: expiresAt,
    });

    if (dbErr) {
      console.error('DB insert error:', dbErr);
      return res.status(500).json({ error: 'Failed to store OTP' });
    }

    // Send email via Brevo API
    await sendBrevoEmail({
      to: email,
      subject: 'Your CodeMind Verification Code',
      text: `Your OTP code is: ${code}\n\nThis code expires in 10 minutes.`,
      html: `
        <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #f0f0f0; margin-bottom: 16px;">CodeMind Verification</h2>
          <p style="color: #888; font-size: 14px;">Use the following code to verify your email address:</p>
          <div style="background: #1e1e1e; border-radius: 8px; padding: 16px; text-align: center; margin: 16px 0;">
            <span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #3b82f6;">${code}</span>
          </div>
          <p style="color: #555; font-size: 12px;">This code expires in 10 minutes.</p>
        </div>
      `,
    });

    console.log(`OTP ${code} sent to ${email}`);
    res.json({ success: true });
  } catch (err) {
    console.error('send-otp error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Verify OTP ---
app.post('/api/verify-otp', async (req, res) => {
  try {
    const { email, code } = req.body;
    if (!email || !code) {
      return res.status(400).json({ error: 'Email and code are required' });
    }

    // Find valid OTP
    const { data: otpRecord, error: fetchErr } = await supabase
      .from('otp_codes')
      .select('*')
      .eq('email', email)
      .eq('code', code)
      .gte('expires_at', new Date().toISOString())
      .is('verified_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (fetchErr || !otpRecord) {
      return res.status(400).json({ error: 'Invalid or expired OTP' });
    }

    // Mark OTP as verified
    await supabase
      .from('otp_codes')
      .update({ verified_at: new Date().toISOString() })
      .eq('id', otpRecord.id);

    // Mark email as verified in profiles
    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (profile) {
      await supabase
        .from('profiles')
        .update({ email_verified: true })
        .eq('id', profile.id);

      // Also confirm the user in Supabase Auth so signInWithPassword works
      // regardless of Supabase email confirmation setting
      const { error: confirmErr } = await supabase.auth.admin.updateUserById(
        profile.id,
        { email_confirm: true }
      );
      if (confirmErr) {
        console.error('Failed to confirm auth user:', confirmErr);
      }
    }

    console.log(`OTP verified for ${email}`);
    res.json({ success: true });
  } catch (err) {
    console.error('verify-otp error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Resend OTP ---
app.post('/api/resend-otp', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });
    if (!rateLimit(`resend:${email}`, 3, 60000)) {
      return res.status(429).json({ error: 'Too many requests. Please wait before resending OTP.' });
    }

    const code = generateOtp();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const { error: dbErr } = await supabase.from('otp_codes').insert({
      email,
      code,
      expires_at: expiresAt,
    });

    if (dbErr) {
      console.error('DB insert error:', dbErr);
      return res.status(500).json({ error: 'Failed to store OTP' });
    }

    await sendBrevoEmail({
      to: email,
      subject: 'Your CodeMind Verification Code',
      text: `Your new OTP code is: ${code}\n\nThis code expires in 10 minutes.`,
      html: `
        <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #f0f0f0; margin-bottom: 16px;">CodeMind Verification</h2>
          <p style="color: #888; font-size: 14px;">Here is your new verification code:</p>
          <div style="background: #1e1e1e; border-radius: 8px; padding: 16px; text-align: center; margin: 16px 0;">
            <span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #3b82f6;">${code}</span>
          </div>
          <p style="color: #555; font-size: 12px;">This code expires in 10 minutes.</p>
        </div>
      `,
    });

    console.log(`OTP ${code} resent to ${email}`);
    res.json({ success: true });
  } catch (err) {
    console.error('resend-otp error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Forgot Password: Send OTP ---
app.post('/api/forgot-password/send-otp', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });
    if (!rateLimit(`forgot:${email}`, 3, 60000)) {
      return res.status(429).json({ error: 'Too many requests. Please wait before trying again.' });
    }

    // Check if a profile exists for this email and is not banned
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, banned')
      .eq('email', email)
      .maybeSingle();

    if (!profile) {
      return res.status(404).json({ error: 'No account found with this email.' });
    }
    if (profile.banned) {
      return res.status(403).json({ error: 'This account has been suspended.' });
    }

    const code = generateOtp();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const { error: dbErr } = await supabase.from('otp_codes').insert({
      email,
      code,
      expires_at: expiresAt,
    });

    if (dbErr) {
      console.error('DB insert error:', dbErr);
      return res.status(500).json({ error: 'Failed to store OTP' });
    }

    await sendBrevoEmail({
      to: email,
      subject: 'Reset Your CodeMind Password',
      text: `Your password reset OTP is: ${code}\n\nThis code expires in 10 minutes.`,
      html: `
        <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
          <h2 style="color: #f0f0f0; margin-bottom: 16px;">CodeMind Password Reset</h2>
          <p style="color: #888; font-size: 14px;">Use the following code to reset your password:</p>
          <div style="background: #1e1e1e; border-radius: 8px; padding: 16px; text-align: center; margin: 16px 0;">
            <span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #3b82f6;">${code}</span>
          </div>
          <p style="color: #555; font-size: 12px;">This code expires in 10 minutes.</p>
        </div>
      `,
    });

    console.log(`Password reset OTP sent to ${email}`);
    res.json({ success: true });
  } catch (err) {
    console.error('forgot-password send-otp error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Check user status (banned / deleted) ---
app.post('/api/check-user-status', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });

    const { data: { user }, error: authErr } = await supabase.auth.getUser(authHeader.slice(7));
    if (authErr || !user) return res.json({ valid: false });

    const { data: profile } = await supabase
      .from('profiles')
      .select('id, banned')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile) return res.json({ valid: false });
    if (profile.banned) return res.json({ valid: false, banned: true });

    res.json({ valid: true });
  } catch (err) {
    console.error('check-user-status error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Forgot Password: Verify OTP ---
app.post('/api/forgot-password/verify-otp', async (req, res) => {
  try {
    const { email, code } = req.body;
    if (!email || !code) {
      return res.status(400).json({ error: 'Email and code are required' });
    }

    const { data: otpRecord, error: fetchErr } = await supabase
      .from('otp_codes')
      .select('*')
      .eq('email', email)
      .eq('code', code)
      .gte('expires_at', new Date().toISOString())
      .is('verified_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (fetchErr || !otpRecord) {
      return res.status(400).json({ error: 'Invalid or expired OTP' });
    }

    await supabase
      .from('otp_codes')
      .update({ verified_at: new Date().toISOString() })
      .eq('id', otpRecord.id);

    console.log(`Password reset OTP verified for ${email}`);
    res.json({ success: true });
  } catch (err) {
    console.error('forgot-password verify-otp error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Forgot Password: Reset Password ---
app.post('/api/forgot-password/reset', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Get the user by email via admin API
    const { data: users } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (!users) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { error: updateErr } = await supabase.auth.admin.updateUserById(
      users.id,
      { password }
    );

    if (updateErr) {
      console.error('Password update error:', updateErr);
      return res.status(500).json({ error: 'Failed to reset password.' });
    }

    console.log(`Password reset for ${email}`);
    res.json({ success: true });
  } catch (err) {
    console.error('forgot-password reset error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Create share link ---
app.post('/api/share-chat', async (req, res) => {
  try {
    const { chatId } = req.body;
    const authHeader = req.headers.authorization;
    if (!chatId) return res.status(400).json({ error: 'chatId is required' });
    if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });

    const token = authHeader.slice(7);
    const { data: { user }, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !user) return res.status(401).json({ error: 'Invalid token' });

    const { data: chat } = await supabase.from('chats').select('id').eq('id', chatId).eq('user_id', user.id).single();
    if (!chat) return res.status(404).json({ error: 'Chat not found' });

    // Check if already shared
    const { data: existing } = await supabase.from('shared_chats').select('slug').eq('chat_id', chatId).eq('user_id', user.id).maybeSingle();
    if (existing) {
      // If the slug contains a hyphen, it's the old format with chatId prefix — migrate it to a clean slug
      if (existing.slug.includes('-')) {
        const newSlug = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('');
        await supabase.from('shared_chats').update({ slug: newSlug }).eq('slug', existing.slug);
        return res.json({ slug: newSlug });
      }
      return res.json({ slug: existing.slug });
    }

    // Generate a unique 6-char hex slug, retry on collision
    for (let attempt = 0; attempt < 3; attempt++) {
      const slug = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('');
      const { error: insertErr } = await supabase.from('shared_chats').insert({ slug, chat_id: chatId, user_id: user.id });
      if (!insertErr) return res.json({ slug });
    }

    res.status(500).json({ error: 'Failed to create share link' });
  } catch (err) {
    console.error('share-chat error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Get shared chat (public, no auth) ---
app.get('/api/shared-chat/:slug', async (req, res) => {
  try {
    const { slug } = req.params;
    const { data: link, error: linkErr } = await supabase.from('shared_chats').select('*').eq('slug', slug).single();
    if (linkErr || !link) return res.status(404).json({ error: 'Shared chat not found' });

    const { data: chat } = await supabase.from('chats').select('*').eq('id', link.chat_id).eq('user_id', link.user_id).single();
    if (!chat) return res.status(404).json({ error: 'Chat not found' });

    const { data: messages } = await supabase.from('chat_messages').select('*').eq('chat_id', link.chat_id).eq('user_id', link.user_id).order('created_at', { ascending: true });

    const { data: profile } = await supabase.from('profiles').select('first_name, last_name').eq('id', link.user_id).single();

    res.json({
      chat: {
        id: chat.id,
        title: chat.title,
        created_at: chat.created_at,
      },
      messages: messages || [],
      sharedBy: profile ? `${profile.first_name} ${profile.last_name}`.trim() : null,
    });
  } catch (err) {
    console.error('shared-chat error:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Check if chat already has a share link ---
app.get('/api/chat-share-link/:chatId', async (req, res) => {
  try {
    const { chatId } = req.params;
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });

    const token = authHeader.slice(7);
    const { data: { user }, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !user) return res.status(401).json({ error: 'Invalid token' });

    const { data: existing } = await supabase.from('shared_chats').select('slug').eq('chat_id', chatId).eq('user_id', user.id).maybeSingle();
    if (existing && existing.slug.includes('-')) {
      const newSlug = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('');
      await supabase.from('shared_chats').update({ slug: newSlug }).eq('slug', existing.slug);
      return res.json({ slug: newSlug });
    }
    res.json({ slug: existing?.slug || null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3001;

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(resolve(__dirname, '..', 'dist')));
  app.get('*', (req, res) => {
    res.sendFile(resolve(__dirname, '..', 'dist', 'index.html'));
  });
  app.listen(PORT, () => {
    console.log(`CodeMind running on http://localhost:${PORT}`);
  });
} else {
  async function startDev() {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: 'html' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.listen(PORT, () => {
      console.log(`CodeMind dev running on http://localhost:${PORT}`);
    });
  }
  startDev();
}
