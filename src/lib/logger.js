import db from '../db/dexie';

export async function logApiCall({ id, provider, model, request, response, status, duration, error }) {
  try {
    if (id) {
      const existing = await db.logs.get(id);
      if (existing) {
        const updates = {};
        if (response !== undefined) updates.response = response;
        if (status) updates.status = status === 'pending' ? existing.status : status;
        if (error) updates.error = error;
        if (duration) updates.duration = Math.round(duration);
        await db.logs.update(id, updates);
      }
      return;
    }
    const entry = {
      provider,
      model,
      request: {
        messages: request?.messages?.slice(0, 2).map((m) => ({
          role: m.role,
          content: m.content?.slice(0, 200) + (m.content?.length > 200 ? '...' : ''),
        })),
        temperature: request?.temperature,
        max_tokens: request?.max_tokens,
      },
      response: null,
      status: 'pending',
      error: null,
      duration: null,
      timestamp: Date.now(),
    };
    const logId = await db.logs.add(entry);
    // Keep only last 500 logs to prevent bloat
    const count = await db.logs.count();
    if (count > 500) {
      const oldest = await db.logs.orderBy('id').limit(count - 500).toArray();
      if (oldest.length) await db.logs.bulkDelete(oldest.map((l) => l.id));
    }
    return { id: logId };
  } catch {}
}

export async function getLogs(limit = 100) {
  try {
    return await db.logs.orderBy('id').reverse().limit(limit).toArray();
  } catch {
    return [];
  }
}

export async function clearLogs() {
  try {
    await db.logs.clear();
  } catch {}
}
