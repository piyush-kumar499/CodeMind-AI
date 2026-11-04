export function getBody(req) {
  const body = req.body;
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      return {};
    }
  }
  return body;
}

export function getQuery(req, name) {
  const value = req.query?.[name];
  if (Array.isArray(value)) return value[0];
  return value;
}

export function getParam(req, name) {
  return req.params?.[name] ?? req.query?.[name];
}

export function getClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function sendError(res, status, message) {
  return res.status(status).json({ error: message });
}
