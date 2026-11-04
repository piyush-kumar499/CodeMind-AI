import '../env.js';
import { isSupabaseConfigured } from '../lib/supabaseAdmin.js';
import { isMailConfigured } from '../lib/mailer.js';

export function health(req, res) {
  res.json({
    ok: true,
    time: new Date().toISOString(),
    node: process.version,
    supabase: isSupabaseConfigured(),
    smtp: isMailConfigured(),
    platformGroq: Boolean(process.env.PLATFORM_GROQ_API_KEY || process.env.GROQ_API_KEY),
  });
}
