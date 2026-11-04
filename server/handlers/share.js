import crypto from 'crypto';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';
import { getBody, getParam, sendError } from '../lib/http.js';

function logError(scope, error) {
  console.error(`[${scope}]`, error?.message || error);
}

async function getAuthenticatedUser(req, supabase) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return null;

  const { data: { user }, error } = await supabase.auth.getUser(authHeader.slice(7));
  if (error || !user) return null;
  return user;
}

function newSlug() {
  return crypto.randomBytes(3).toString('hex');
}

function isLegacySlug(slug) {
  // Current slugs are 6 hex characters. Older links looked like
  // "<chatId>-<random>" and are migrated on first access.
  return typeof slug === 'string' && slug.includes('-');
}

/* -------------------------------------------------------------------------- */
/* POST /api/share-chat                                                       */
/* -------------------------------------------------------------------------- */
export async function createShareLink(req, res) {
  try {
    const { chatId } = getBody(req);
    if (!chatId) return sendError(res, 400, 'chatId is required.');

    const supabase = getSupabaseAdmin();
    const user = await getAuthenticatedUser(req, supabase);
    if (!user) return sendError(res, 401, 'Unauthorized.');

    const { data: chat } = await supabase
      .from('chats')
      .select('id')
      .eq('id', chatId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!chat) return sendError(res, 404, 'Chat not found.');

    const { data: existing } = await supabase
      .from('shared_chats')
      .select('slug')
      .eq('chat_id', chatId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (existing) {
      if (isLegacySlug(existing.slug)) {
        const slug = newSlug();
        const { error } = await supabase
          .from('shared_chats')
          .update({ slug })
          .eq('slug', existing.slug)
          .eq('user_id', user.id);
        if (!error) return res.json({ slug });
      }
      return res.json({ slug: existing.slug });
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const slug = newSlug();
      const { error } = await supabase
        .from('shared_chats')
        .insert({ slug, chat_id: chatId, user_id: user.id });
      if (!error) return res.json({ slug });
    }

    return sendError(res, 500, 'Failed to create share link.');
  } catch (error) {
    logError('share-chat', error);
    return sendError(res, 500, 'Failed to create share link.');
  }
}

/* -------------------------------------------------------------------------- */
/* GET /api/chat-share-link?chatId=...                                        */
/* -------------------------------------------------------------------------- */
export async function getChatShareLink(req, res) {
  try {
    const chatId = getParam(req, 'chatId');
    if (!chatId) return sendError(res, 400, 'chatId is required.');

    const supabase = getSupabaseAdmin();
    const user = await getAuthenticatedUser(req, supabase);
    if (!user) return sendError(res, 401, 'Unauthorized.');

    const { data: existing } = await supabase
      .from('shared_chats')
      .select('slug')
      .eq('chat_id', chatId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!existing) return res.json({ slug: null });

    if (isLegacySlug(existing.slug)) {
      const slug = newSlug();
      const { error } = await supabase
        .from('shared_chats')
        .update({ slug })
        .eq('slug', existing.slug)
        .eq('user_id', user.id);
      if (!error) return res.json({ slug });
    }

    return res.json({ slug: existing.slug });
  } catch (error) {
    logError('chat-share-link', error);
    return sendError(res, 500, 'Failed to check share link.');
  }
}

/* -------------------------------------------------------------------------- */
/* GET /api/shared-chat?slug=...                                              */
/* -------------------------------------------------------------------------- */
export async function getSharedChat(req, res) {
  try {
    const slug = getParam(req, 'slug');
    if (!slug) return sendError(res, 400, 'slug is required.');

    const supabase = getSupabaseAdmin();

    const { data: link, error: linkError } = await supabase
      .from('shared_chats')
      .select('*')
      .eq('slug', slug)
      .maybeSingle();

    if (linkError || !link) return sendError(res, 404, 'Shared chat not found.');

    const { data: chat } = await supabase
      .from('chats')
      .select('id, title, created_at')
      .eq('id', link.chat_id)
      .eq('user_id', link.user_id)
      .maybeSingle();

    if (!chat) return sendError(res, 404, 'Chat not found.');

    const { data: messages } = await supabase
      .from('chat_messages')
      .select('id, role, content, versions, active_version, regenerating, feedback, parent_version_context, created_at')
      .eq('chat_id', link.chat_id)
      .eq('user_id', link.user_id)
      .order('created_at', { ascending: true });

    const { data: profile } = await supabase
      .from('profiles')
      .select('first_name, last_name')
      .eq('id', link.user_id)
      .maybeSingle();

    const sharedBy = profile
      ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || null
      : null;

    return res.json({
      chat: {
        id: chat.id,
        title: chat.title,
        created_at: chat.created_at,
      },
      messages: messages || [],
      sharedBy,
    });
  } catch (error) {
    logError('shared-chat', error);
    return sendError(res, 500, 'Failed to load shared chat.');
  }
}
