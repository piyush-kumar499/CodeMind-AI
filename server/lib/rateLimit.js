// Small in-memory rate limiter.
//
// Note: serverless platforms (including Vercel) may run several isolated
// instances, so this limiter is best-effort. It still stops the common
// accidental double-click / rapid retry cases. The OTP table remains the
// source of truth for expiry and one-time use.

const buckets = new Map();
const CLEANUP_INTERVAL_MS = 60_000;
let lastCleanup = Date.now();

function cleanup(now) {
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;
  for (const [key, entry] of buckets) {
    if (now - entry.start > entry.windowMs) buckets.delete(key);
  }
}

export function rateLimit(key, maxRequests = 5, windowMs = 60_000) {
  const now = Date.now();
  cleanup(now);

  const entry = buckets.get(key);
  if (!entry || now - entry.start > entry.windowMs) {
    buckets.set(key, { start: now, count: 1, windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}
