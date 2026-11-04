import { supabase } from './supabase';

// ============================================================
// Helpers: map camelCase ↔ snake_case
// ============================================================
function toSnake(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const r = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'createdAt') { r.created_at = v; continue; }
    if (k === 'updatedAt') { r.updated_at = v; continue; }
    if (k === 'folderId') { r.folder_id = v; continue; }
    if (k === 'chatId') { r.chat_id = v; continue; }
    if (k === 'activeVersion') { r.active_version = v; continue; }
    if (k === 'parentVersionContext') { r.parent_version_context = v; continue; }
    if (k === 'baseURL') { r.base_url = v; continue; }
    if (k === 'isDefault') { r.is_default = v; continue; }
    if (k === 'providerId') { r.provider_id = v; continue; }
    if (k === 'encryptedKey') { r.encrypted_key = v; continue; }
    r[k] = v;
  }
  return r;
}

export function toCamel(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const r = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'created_at') { r.createdAt = v; continue; }
    if (k === 'updated_at') { r.updatedAt = v; continue; }
    if (k === 'folder_id') { r.folderId = v; continue; }
    if (k === 'chat_id') { r.chatId = v; continue; }
    if (k === 'active_version') { r.activeVersion = v; continue; }
    if (k === 'parent_version_context') { r.parentVersionContext = v; continue; }
    if (k === 'base_url') { r.baseURL = v; continue; }
    if (k === 'is_default') { r.isDefault = v; continue; }
    if (k === 'provider_id') { r.providerId = v; continue; }
    if (k === 'encrypted_key') { r.encryptedKey = v; continue; }
    r[k] = v;
  }
  return r;
}

function mapArray(arr, fn) {
  if (!arr) return [];
  return arr.map(fn);
}

// ============================================================
// Settings
// ============================================================
export async function loadSettings(userId) {
  const { data } = await supabase.from('user_settings').select('settings').eq('user_id', userId).maybeSingle();
  return data?.settings || null;
}

export async function saveSettings(userId, settings) {
  const { error } = await supabase.from('user_settings').upsert({ user_id: userId, settings, updated_at: new Date().toISOString() });
  if (error) throw error;
}

// ============================================================
// Providers
// ============================================================
export async function loadProviders(userId) {
  const { data } = await supabase.from('user_providers').select('*').eq('user_id', userId);
  return mapArray(data, toCamel);
}

export async function saveProvider(userId, provider) {
  const rec = toSnake(provider);
  if (rec.active === undefined) rec.active = false;
  rec.user_id = userId;
  rec.updated_at = new Date().toISOString();
  const { error } = await supabase.from('user_providers').upsert(rec);
  if (error) throw error;
}

export async function deleteProvider(userId, id) {
  const { error } = await supabase.from('user_providers').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

// ============================================================
// API Keys
// ============================================================
export async function loadApiKeys(userId) {
  const { data } = await supabase.from('user_api_keys').select('*').eq('user_id', userId);
  const keys = {};
  for (const row of data || []) keys[row.provider_id] = row.encrypted_key;
  return keys;
}

export async function saveApiKey(userId, providerId, encryptedKey) {
  const { error } = await supabase.from('user_api_keys').upsert({ provider_id: providerId, user_id: userId, encrypted_key: encryptedKey, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function removeApiKey(userId, providerId) {
  const { error } = await supabase.from('user_api_keys').delete().eq('provider_id', providerId).eq('user_id', userId);
  if (error) throw error;
}

// ============================================================
// Chats
// ============================================================
export async function loadChats(userId) {
  const { data } = await supabase.from('chats').select('*').eq('user_id', userId).order('updated_at', { ascending: false });
  return mapArray(data, toCamel);
}

export async function saveChat(userId, chat) {
  const rec = toSnake(chat);
  rec.id = chat.id;
  rec.user_id = userId;
  if (chat.title !== undefined) rec.title = chat.title;
  if (chat.pinned !== undefined) rec.pinned = chat.pinned;
  if (chat.createdAt) rec.created_at = new Date(chat.createdAt).toISOString();
  rec.updated_at = new Date().toISOString();
  const { error } = await supabase.from('chats').upsert(rec);
  if (error) throw error;
}

export async function deleteChat(userId, id) {
  await supabase.from('chat_messages').delete().eq('chat_id', id).eq('user_id', userId);
  await supabase.from('chats').delete().eq('id', id).eq('user_id', userId);
}

// ============================================================
// Messages
// ============================================================
export async function loadMessages(userId, chatId) {
  const { data } = await supabase.from('chat_messages').select('*').eq('chat_id', chatId).eq('user_id', userId).order('created_at', { ascending: true });
  return mapArray(data, toCamel);
}

export async function saveMessage(userId, msg) {
  const rec = toSnake(msg);
  rec.id = msg.id;
  rec.user_id = userId;
  if (msg.role !== undefined) rec.role = msg.role;
  if (msg.content !== undefined) rec.content = msg.content;
  if (msg.versions !== undefined) rec.versions = msg.versions;
  if (msg.regenerating !== undefined) rec.regenerating = msg.regenerating;
  if (msg.feedback !== undefined) rec.feedback = msg.feedback;
  rec.created_at = msg.createdAt ? new Date(msg.createdAt).toISOString() : new Date().toISOString();
  const { error } = await supabase.from('chat_messages').upsert(rec);
  if (error) throw error;
}

// ============================================================
// Delete all user data
// ============================================================
export async function deleteAllUserData(userId) {
  await supabase.from('chat_messages').delete().eq('user_id', userId);
  await supabase.from('chats').delete().eq('user_id', userId);
  await supabase.from('user_api_keys').delete().eq('user_id', userId);
  await supabase.from('user_providers').delete().eq('user_id', userId);
  await supabase.from('user_settings').delete().eq('user_id', userId);
}

// ============================================================
// Provider active state
// ============================================================
export async function loadActiveProviders(userId) {
  const { data } = await supabase.from('user_providers').select('id, active').eq('user_id', userId);
  return mapArray(data, toCamel);
}

// ============================================================
// Bulk load: fetch all user data at once (for login)
// ============================================================
export async function loadAllUserData(userId) {
  const [settings, providers, apiKeys, chats, allMessages] = await Promise.all([
    loadSettings(userId),
    loadProviders(userId),
    loadApiKeys(userId),
    loadChats(userId),
    supabase.from('chat_messages').select('*').eq('user_id', userId).order('created_at', { ascending: true }).then(({ data }) => mapArray(data, toCamel)),
  ]);

  // Build modelsByProvider and enabledModels from provider models
  const modelsByProvider = {};
  const enabledModels = {};
  for (const p of providers) {
    modelsByProvider[p.id] = p.models || [];
    const enabled = {};
    for (const m of (p.models || [])) {
      if (m.enabled) enabled[m.id] = true;
    }
    enabledModels[p.id] = enabled;
  }
  let firstModel = null, firstProvider = null;
  for (const p of providers) {
    if (!p.active || !apiKeys[p.id]) continue;
    const enabled = (p.models || []).filter((m) => m.enabled);
    if (enabled.length > 0) { firstModel = enabled[0].id; firstProvider = p.id; break; }
  }

  // Only use saved model if it's a platform model or a valid user provider model
  const isPlatform = settings?.currentModel?.startsWith('platform/');
  const savedValid = isPlatform ||
    (settings?.currentModel && settings?.currentProvider &&
      providers.some((p) => p.id === settings.currentProvider && p.active && !!apiKeys[p.id] &&
        (p.models || []).some((m) => m.id === settings.currentModel && m.enabled)));
  const currentModel = savedValid ? settings.currentModel : firstModel;
  const currentProvider = savedValid ? settings.currentProvider : firstProvider;

  // Group messages by chatId
  const messagesByChat = {};
  for (const m of allMessages) {
    if (!messagesByChat[m.chatId]) messagesByChat[m.chatId] = [];
    messagesByChat[m.chatId].push(m);
  }

  return { settings, providers, apiKeys, enabledModels, currentModel, currentProvider, modelsByProvider, chats, messagesByChat };
}

// ============================================================
// Share chat
// ============================================================
export async function createShareLink(token, chatId) {
  const res = await fetch('/api/share-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ chatId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to create share link');
  return data.slug;
}

export async function getExistingShareLink(token, chatId) {
  const res = await fetch(`/api/chat-share-link?chatId=${encodeURIComponent(chatId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to check share link');
  return data.slug;
}

export async function getSharedChat(slug) {
  const res = await fetch(`/api/shared-chat?slug=${encodeURIComponent(slug)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Shared chat not found');
  return data;
}
