import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { sendEmail, otpEmailTemplate, isMailConfigured } from '../lib/mailer.js';
import {
  normalizeEmail,
  isValidEmail,
  createOtpRecord,
  findValidOtpRecord,
  markOtpVerified,
  cleanupOldOtps,
  createResetToken,
  verifyResetToken,
} from '../lib/otp.js';
import { rateLimit } from '../lib/rateLimit.js';
import { getBody, getClientIp, sendError } from '../lib/http.js';

function logError(scope, error) {
  console.error(`[${scope}]`, error?.message || error);
}

function safeServerMessage(error) {
  if (!isMailConfigured() && /smtp|email is not configured/i.test(error?.message || '')) {
    return 'Email service is not configured. Please contact the site administrator.';
  }
  return error?.message || 'Something went wrong. Please try again.';
}

async function sendOtpEmail(email, code, purpose) {
  const isReset = purpose === 'reset';
  const subject = isReset ? 'Reset your CodeMind password' : 'Your CodeMind verification code';
  const intro = isReset
    ? 'Use the following code to reset the password for your CodeMind account.'
    : 'Use the following code to verify your email address and finish creating your CodeMind account.';

  await sendEmail({
    to: email,
    subject,
    text: `Your CodeMind ${isReset ? 'password reset ' : ''}code is: ${code}\n\nThis code expires in 10 minutes.\n\nIf you did not request this code, you can safely ignore this email.`,
    html: otpEmailTemplate({
      title: isReset ? 'Reset your password' : 'Verify your email',
      intro,
      code,
      footer: isReset
        ? 'If you did not request a password reset, your account is still safe. You can ignore this email.'
        : undefined,
    }),
  });
}

async function issueOtp(email, purpose) {
  const supabase = getSupabaseAdmin();
  const { code } = await createOtpRecord(supabase, email);
  cleanupOldOtps(supabase);
  await sendOtpEmail(email, code, purpose);
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[otp] ${purpose} code for ${email}: ${code}`);
  }
}

async function findAuthUserByEmail(supabase, email) {
  const target = normalizeEmail(email);
  const perPage = 1000;

  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const users = data?.users || [];
    const match = users.find((user) => normalizeEmail(user.email) === target);
    if (match) return match;
    if (users.length < perPage) break;
  }

  return null;
}

async function ensureProfileForEmail(supabase, email) {
  const normalized = normalizeEmail(email);

  const { data: existing } = await supabase
    .from('profiles')
    .select('*')
    .eq('email', normalized)
    .maybeSingle();

  if (existing) return existing;

  // Fallback for projects where the auth trigger failed or was added later.
  const user = await findAuthUserByEmail(supabase, normalized);
  if (!user) return null;

  const metadata = user.user_metadata || {};
  const fallbackName = normalized.split('@')[0] || 'User';

  const { data: created, error } = await supabase
    .from('profiles')
    .upsert(
      {
        id: user.id,
        email: normalized,
        first_name: metadata.first_name || fallbackName,
        last_name: metadata.last_name || '',
        email_verified: false,
      },
      { onConflict: 'id' },
    )
    .select('*')
    .maybeSingle();

  if (error) throw new Error(`Failed to create missing profile: ${error.message}`);
  return created;
}

/* -------------------------------------------------------------------------- */
/* POST /api/send-otp                                                         */
/* -------------------------------------------------------------------------- */
export async function sendOtp(req, res) {
  try {
    const { email: rawEmail } = getBody(req);
    const email = normalizeEmail(rawEmail);

    if (!email) return sendError(res, 400, 'Email is required.');
    if (!isValidEmail(email)) return sendError(res, 400, 'Enter a valid email address.');

    const ip = getClientIp(req);
    if (!rateLimit(`otp:${email}`, 3, 60_000) || !rateLimit(`otp-ip:${ip}`, 10, 60_000)) {
      return sendError(res, 429, 'Too many requests. Please wait a minute before requesting another code.');
    }

    await issueOtp(email, 'signup');
    return res.json({ success: true });
  } catch (error) {
    logError('send-otp', error);
    return sendError(res, 500, safeServerMessage(error));
  }
}

/* -------------------------------------------------------------------------- */
/* POST /api/resend-otp                                                       */
/* -------------------------------------------------------------------------- */
export async function resendOtp(req, res) {
  try {
    const { email: rawEmail } = getBody(req);
    const email = normalizeEmail(rawEmail);

    if (!email) return sendError(res, 400, 'Email is required.');
    if (!isValidEmail(email)) return sendError(res, 400, 'Enter a valid email address.');

    const ip = getClientIp(req);
    if (!rateLimit(`resend:${email}`, 3, 60_000) || !rateLimit(`resend-ip:${ip}`, 10, 60_000)) {
      return sendError(res, 429, 'Too many requests. Please wait a minute before resending the code.');
    }

    await issueOtp(email, 'signup');
    return res.json({ success: true });
  } catch (error) {
    logError('resend-otp', error);
    return sendError(res, 500, safeServerMessage(error));
  }
}

/* -------------------------------------------------------------------------- */
/* POST /api/verify-otp                                                       */
/* -------------------------------------------------------------------------- */
export async function verifyOtp(req, res) {
  try {
    const { email: rawEmail, code } = getBody(req);
    const email = normalizeEmail(rawEmail);

    if (!email || !code) return sendError(res, 400, 'Email and code are required.');
    if (!isValidEmail(email)) return sendError(res, 400, 'Enter a valid email address.');

    if (!rateLimit(`verify:${email}`, 10, 10 * 60_000)) {
      return sendError(res, 429, 'Too many attempts. Please request a new code.');
    }

    const supabase = getSupabaseAdmin();
    const otp = await findValidOtpRecord(supabase, email, code);
    if (!otp) return sendError(res, 400, 'Invalid or expired code.');

    await markOtpVerified(supabase, otp.id);

    const profile = await ensureProfileForEmail(supabase, email);
    if (profile) {
      await supabase
        .from('profiles')
        .update({ email_verified: true })
        .eq('id', profile.id);

      const { error: confirmError } = await supabase.auth.admin.updateUserById(profile.id, {
        email_confirm: true,
      });
      if (confirmError) {
        logError('verify-otp:confirm-auth-user', confirmError);
      }
    }

    return res.json({ success: true });
  } catch (error) {
    logError('verify-otp', error);
    return sendError(res, 500, safeServerMessage(error));
  }
}

/* -------------------------------------------------------------------------- */
/* POST /api/check-user-status                                                */
/* -------------------------------------------------------------------------- */
export async function checkUserStatus(req, res) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return sendError(res, 401, 'Unauthorized.');

    const supabase = getSupabaseAdmin();
    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.slice(7));
    if (authError || !user) return res.json({ valid: false });

    const { data: profile } = await supabase
      .from('profiles')
      .select('id, banned, email_verified')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile) return res.json({ valid: false, deleted: true });
    if (profile.banned) return res.json({ valid: false, banned: true });

    return res.json({
      valid: true,
      emailVerified: Boolean(profile.email_verified),
    });
  } catch (error) {
    logError('check-user-status', error);
    return sendError(res, 500, 'Unable to validate your account right now.');
  }
}

/* -------------------------------------------------------------------------- */
/* POST /api/forgot-password/send-otp                                         */
/* -------------------------------------------------------------------------- */
export async function forgotPasswordSendOtp(req, res) {
  try {
    const { email: rawEmail } = getBody(req);
    const email = normalizeEmail(rawEmail);

    if (!email) return sendError(res, 400, 'Email is required.');
    if (!isValidEmail(email)) return sendError(res, 400, 'Enter a valid email address.');

    const ip = getClientIp(req);
    if (!rateLimit(`forgot:${email}`, 3, 60_000) || !rateLimit(`forgot-ip:${ip}`, 10, 60_000)) {
      return sendError(res, 429, 'Too many requests. Please wait a minute before trying again.');
    }

    const supabase = getSupabaseAdmin();
    const profile = await ensureProfileForEmail(supabase, email);

    if (!profile) return sendError(res, 404, 'No account was found with this email address.');
    if (profile.banned) return sendError(res, 403, 'This account has been suspended.');

    await issueOtp(email, 'reset');
    return res.json({ success: true });
  } catch (error) {
    logError('forgot-password/send-otp', error);
    return sendError(res, 500, safeServerMessage(error));
  }
}

/* -------------------------------------------------------------------------- */
/* POST /api/forgot-password/verify-otp                                       */
/* -------------------------------------------------------------------------- */
export async function forgotPasswordVerifyOtp(req, res) {
  try {
    const { email: rawEmail, code } = getBody(req);
    const email = normalizeEmail(rawEmail);

    if (!email || !code) return sendError(res, 400, 'Email and code are required.');
    if (!isValidEmail(email)) return sendError(res, 400, 'Enter a valid email address.');

    if (!rateLimit(`forgot-verify:${email}`, 10, 10 * 60_000)) {
      return sendError(res, 429, 'Too many attempts. Please request a new code.');
    }

    const supabase = getSupabaseAdmin();
    const otp = await findValidOtpRecord(supabase, email, code);
    if (!otp) return sendError(res, 400, 'Invalid or expired code.');

    await markOtpVerified(supabase, otp.id);

    // The reset endpoint accepts only this signed, short-lived proof. Without
    // it, anybody who knew an email address could change that account's
    // password.
    const resetToken = createResetToken(email, otp.id);
    return res.json({ success: true, resetToken });
  } catch (error) {
    logError('forgot-password/verify-otp', error);
    return sendError(res, 500, safeServerMessage(error));
  }
}

/* -------------------------------------------------------------------------- */
/* POST /api/forgot-password/reset                                            */
/* -------------------------------------------------------------------------- */
export async function forgotPasswordReset(req, res) {
  try {
    const { email: rawEmail, password, resetToken } = getBody(req);
    const email = normalizeEmail(rawEmail);

    if (!email || !password) return sendError(res, 400, 'Email and new password are required.');
    if (String(password).length < 6) {
      return sendError(res, 400, 'Password must be at least 6 characters long.');
    }
    const resetPayload = verifyResetToken(resetToken, email);
    if (!resetPayload) {
      return sendError(res, 400, 'Your reset session is invalid or has expired. Please request a new code.');
    }

    const supabase = getSupabaseAdmin();

    // Consume the verified OTP atomically. The reset token is bound to this
    // row, so a second request with the same token can never succeed.
    const { data: consumed } = await supabase
      .from('otp_codes')
      .delete()
      .eq('id', resetPayload.otpId)
      .eq('email', email)
      .not('verified_at', 'is', null)
      .select('id')
      .maybeSingle();

    if (!consumed) {
      return sendError(res, 400, 'Your reset session is invalid or has expired. Please request a new code.');
    }

    const profile = await ensureProfileForEmail(supabase, email);
    if (!profile) return sendError(res, 404, 'No account was found with this email address.');
    if (profile.banned) return sendError(res, 403, 'This account has been suspended.');

    const { error } = await supabase.auth.admin.updateUserById(profile.id, { password });
    if (error) {
      logError('forgot-password/reset', error);
      return sendError(res, 500, 'Unable to update the password. Please try again.');
    }

    // Remove any other outstanding codes for this address.
    await supabase.from('otp_codes').delete().eq('email', email);

    return res.json({ success: true });
  } catch (error) {
    logError('forgot-password/reset', error);
    return sendError(res, 500, safeServerMessage(error));
  }
}
