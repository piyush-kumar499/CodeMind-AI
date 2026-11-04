import '../env.js';
import crypto from 'crypto';

export const OTP_TTL_MS = 10 * 60 * 1000;
export const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

export function isValidEmail(email) {
  return EMAIL_RE.test(email);
}

export function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function getResetSecret() {
  return (
    process.env.OTP_SECRET ||
    process.env.RESET_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  );
}

function sign(value) {
  return crypto
    .createHmac('sha256', getResetSecret())
    .update(value)
    .digest('base64url');
}

export function createResetToken(email, otpId) {
  const secret = getResetSecret();
  if (!secret) throw new Error('OTP_SECRET or SUPABASE_SERVICE_ROLE_KEY is required to issue reset tokens.');

  const payload = {
    email: normalizeEmail(email),
    otpId: String(otpId || ''),
    exp: Date.now() + RESET_TOKEN_TTL_MS,
    nonce: crypto.randomBytes(16).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${encoded}.${sign(encoded)}`;
}

// Returns the signed payload when valid, or null when the token is missing,
// tampered with, expired or belongs to a different email.
export function verifyResetToken(token, email) {
  if (!token || typeof token !== 'string') return null;
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;

  const expected = sign(encoded);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  let payload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (!payload?.email || payload.email !== normalizeEmail(email)) return null;
  if (!payload.exp || payload.exp < Date.now()) return null;
  if (!payload.otpId) return null;
  return payload;
}

export async function createOtpRecord(supabase, email) {
  const code = generateOtp();
  const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

  // Invalidate previous unused codes so only the latest email works.
  await supabase
    .from('otp_codes')
    .delete()
    .eq('email', email)
    .is('verified_at', null);

  const { error } = await supabase.from('otp_codes').insert({
    email,
    code,
    expires_at: expiresAt,
  });

  if (error) throw new Error(`Failed to store verification code: ${error.message}`);

  return { code, expiresAt };
}

export async function findValidOtpRecord(supabase, email, code) {
  const { data, error } = await supabase
    .from('otp_codes')
    .select('*')
    .eq('email', email)
    .eq('code', String(code || '').trim())
    .gte('expires_at', new Date().toISOString())
    .is('verified_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data || null;
}

export async function markOtpVerified(supabase, otpId) {
  await supabase
    .from('otp_codes')
    .update({ verified_at: new Date().toISOString() })
    .eq('id', otpId);
}

export function cleanupOldOtps(supabase) {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  // Fire and forget: never delay an email because of housekeeping.
  supabase
    .from('otp_codes')
    .delete()
    .lt('created_at', cutoff)
    .then(({ error }) => {
      if (error) console.error('OTP cleanup error:', error.message);
    })
    .catch(() => {});
}
