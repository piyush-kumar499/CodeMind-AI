import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  loadMessages as dsLoadMessages,
  saveChat as dsSaveChat,
  deleteChat as dsDeleteChat,
  saveMessage as dsSaveMessage,
  saveProvider as dsSaveProvider,
  deleteProvider as dsDeleteProvider,
  saveApiKey as dsSaveApiKey,
  removeApiKey as dsRemoveApiKey,
  loadSettings as dsLoadSettings,
  saveSettings as dsSaveSettings,
  createShareLink as dsCreateShareLink,
  getExistingShareLink as dsGetExistingShareLink,
  getSharedChat as dsGetSharedChat,
  toCamel,
} from '../lib/dataService';
import { useAuthStore } from './authStore';
import { generateId } from '../lib/utils';

// ============================================================
// SessionStorage cache for fetched model lists
// ============================================================
const CACHE_PREFIX = 'codemind-models-v1';

function getModelsCache(userId) {
  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}-${userId}`);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function setModelsCache(userId, data) {
  try {
    sessionStorage.setItem(`${CACHE_PREFIX}-${userId}`, JSON.stringify(data));
  } catch { /* quota exceeded */ }
}

function clearModelsCache() {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith(CACHE_PREFIX)) sessionStorage.removeItem(key);
    }
  } catch { /* ignore */ }
}

const DEFAULT_PROVIDERS = [
  { id: 'huggingface', name: 'Hugging Face', baseURL: 'https://router.huggingface.co/v1', active: false },
  { id: 'openrouter', name: 'OpenRouter', baseURL: 'https://openrouter.ai/api/v1', active: false },
  { id: 'nvidia', name: 'NVIDIA NIM', baseURL: 'https://integrate.api.nvidia.com/v1', active: false },
  { id: 'groq', name: 'Groq', baseURL: 'https://api.groq.com/openai/v1', active: false },
  { id: 'together', name: 'Together AI', baseURL: 'https://api.together.xyz/v1', active: false },
  { id: 'tokenrouter', name: 'TokenRouter', baseURL: 'https://api.tokenrouter.com/v1', active: false },
];

const DEFAULT_MODELS = {
  huggingface: [
    { id: 'meta-llama/Llama-3.2-3B-Instruct', name: 'Llama 3.2 3B', context: 8192, speed: 'fast' },
    { id: 'mistralai/Mistral-7B-Instruct-v0.3', name: 'Mistral 7B v0.3', context: 32768, speed: 'medium' },
    { id: 'google/gemma-2-2b-it', name: 'Gemma 2 2B IT', context: 8192, speed: 'fast' },
  ],
  openrouter: [
    { id: 'nvidia/llama-3.1-nemotron-70b-instruct', name: 'Nemotron 70B', context: 128000, speed: 'fast' },
    { id: 'anthropic/claude-3.5-sonnet', name: 'Claude 3.5 Sonnet', context: 200000, speed: 'fast' },
    { id: 'openai/gpt-4o', name: 'GPT-4o', context: 128000, speed: 'fast' },
    { id: 'deepseek/deepseek-r1', name: 'DeepSeek R1', context: 128000, speed: 'medium' },
  ],
  nvidia: [
    { id: 'nvidia/llama-3.1-nemotron-ultra-253b-v1', name: 'Nemotron Ultra 253B', context: 128000, speed: 'fast' },
    { id: 'nvidia/llama-3.3-nemotron-super-49b-v1', name: 'Nemotron Super 49B', context: 128000, speed: 'fast' },
    { id: 'meta/llama-3.3-70b-instruct', name: 'Llama 3.3 70B', context: 128000, speed: 'fast' },
    { id: 'deepseek-ai/deepseek-r1', name: 'DeepSeek R1', context: 128000, speed: 'medium' },
    { id: 'nvidia/nvidia-nemotron-nano-9b-v2', name: 'Nemotron Nano 9B v2', context: 128000, speed: 'fast' },
  ],
  groq: [
    { id: 'groq/llama-3.3-70b-versatile', name: 'Llama 3.3 70B', context: 128000, speed: 'fast' },
    { id: 'groq/deepseek-r1-distill-llama-70b', name: 'DeepSeek R1 Distill', context: 128000, speed: 'fast' },
  ],
  together: [
    { id: 'together/llama-3.3-70b-chat', name: 'Llama 3.3 70B', context: 128000, speed: 'fast' },
  ],
  tokenrouter: [
    { id: 'tokenrouter/gpt-4o', name: 'GPT-4o', context: 128000, speed: 'fast' },
  ],
};

export const PLATFORM_PROVIDERS = [
  {
    id: 'platform/groq',
    name: 'CodeMind',
    models: [
      { id: 'platform/groq/llama-3.1-8b-instant', name: 'Llama 3.1 8B Instant', context: 128000, speed: 'fast' },
      { id: 'platform/groq/llama-3.3-70b-versatile', name: 'Llama 3.3 70B', context: 128000, speed: 'fast' },
      { id: 'platform/groq/meta-llama/llama-4-scout-17b-16e-instruct', name: 'Llama 4 Scout 17B', context: 128000, speed: 'fast' },
      { id: 'platform/groq/qwen/qwen3-32b', name: 'Qwen 3 32B', context: 128000, speed: 'fast' },
    ],
  },
  {
    id: 'platform/local',
    name: 'Local (llama.cpp)',
    models: [
      { id: 'platform/local/qwen2.5-1.5b', name: 'Qwen 2.5 1.5B', context: 32768, speed: 'fast' },
    ],
  }
];

export function isPlatformModel(modelId) {
  return modelId?.startsWith('platform/');
}

export function getPlatformProviderForModel(modelId) {
  for (const group of PLATFORM_PROVIDERS) {
    if (modelId.startsWith(`platform/${group.id.split('/')[1]}/`)) return group;
  }
  return null;
}

const DEFAULT_ENABLED_MODELS = {
  huggingface: ['meta-llama/Llama-3.2-3B-Instruct', 'google/gemma-2-2b-it'],
  openrouter: ['nvidia/llama-3.1-nemotron-70b-instruct', 'deepseek/deepseek-r1'],
  nvidia: ['nvidia/llama-3.1-nemotron-ultra-253b-v1', 'meta/llama-3.3-70b-instruct', 'deepseek-ai/deepseek-r1'],
  groq: ['groq/llama-3.3-70b-versatile', 'groq/deepseek-r1-distill-llama-70b'],
  together: ['together/llama-3.3-70b-chat'],
  tokenrouter: ['tokenrouter/gpt-4o'],
};

export function getVisibleMessages(messages) {
  const versionMap = {};
  const result = [];
  let skipStale = false;
  for (const msg of messages) {
    if (msg.role === 'user' && msg.parentVersionContext) {
      const { msgId, version } = msg.parentVersionContext;
      const currentVersion = versionMap[msgId];
      if (currentVersion === undefined || currentVersion !== version) {
        skipStale = true;
        continue;
      }
      skipStale = false;
    }
    if (skipStale) continue;
    if (msg.role === 'assistant') {
      versionMap[msg.id] = msg.regenerating ? -1 : (msg.activeVersion ?? 0);
    }
    result.push(msg);
  }
  return result;
}

function uid() {
  return useAuthStore.getState().user?.id;
}

export const useChatStore = create(
  persist(
    (set, get) => ({
  chats: [],
  currentChatId: null,
  messages: [],
  providers: [...DEFAULT_PROVIDERS],
  apiKeys: {},
  modelsByProvider: { ...DEFAULT_MODELS },
  isLoadingModels: {},
  enabledModels: {},
  currentModel: null,
  currentProvider: null,
  readOnly: false,
  shareLinks: {},
  sharedChatTitle: '',
  sharedByName: '',

  // ============================================================
  // loadInitial: load all data from Supabase (if authed)
  // ============================================================
  loadInitial: async () => {
    const user = useAuthStore.getState().user;
    if (!user) {
      set({ chats: [], providers: [...DEFAULT_PROVIDERS], apiKeys: {}, modelsByProvider: { ...DEFAULT_MODELS }, enabledModels: {} });
    }
  },

  // ============================================================
  // Chat selection / navigation
  // ============================================================
  selectChat: async (chatId) => {
    if (chatId === get().currentChatId) return;
    set({ currentChatId: chatId, messages: [] });
    if (!chatId) return;
    const user = uid();
    if (user) {
      try {
        const messages = await dsLoadMessages(user, chatId);
        set({ messages });
      } catch (e) {
        console.warn('Failed to load messages:', e);
      }
    }
  },

  newChat: () => set({ currentChatId: null, messages: [] }),

  // ============================================================
  // Messages
  // ============================================================
  addMessage: async (msg) => {
    const { currentChatId, messages, chats } = get();
    const chatId = msg.chatId || currentChatId;
    if (!chatId) return null;

    const lastAiMsg = msg.role === 'user' && messages.length > 0
      ? [...getVisibleMessages(messages)].reverse().find((m) => m.role === 'assistant')
      : null;
    const parentVersionContext = lastAiMsg
      ? { msgId: lastAiMsg.id, version: lastAiMsg.activeVersion ?? 0 }
      : undefined;
    const now = new Date().toISOString();
    const message = { ...msg, id: generateId(), chatId, createdAt: now, parentVersionContext };
    const user = uid();

    if (user) {
      try {
        await dsSaveMessage(user, message);
      } catch (e) {
        console.error('Failed to save message to Supabase:', e);
      }
    }

    const existingChat = chats.find((c) => c.id === chatId);
    const chat = existingChat
      ? { id: chatId, title: existingChat.title, createdAt: existingChat.createdAt, pinned: existingChat.pinned }
      : { id: chatId };

    if (user) {
      try {
        await dsSaveChat(user, chat);
      } catch (e) {
        console.error('Failed to save chat to Supabase:', e);
      }
    }

    set((s) => ({
      messages: [...s.messages, message],
      chats: s.chats.find((c) => c.id === chatId)
        ? s.chats.map((c) => (c.id === chatId ? { ...c, updatedAt: now } : c))
        : [{ ...chat, createdAt: now, updatedAt: now }, ...s.chats],
    }));
    return message;
  },

  updateMessage: (id, updates) => {
    let updated;
    set((s) => {
      const msg = s.messages.find((m) => m.id === id);
      if (!msg) return {};
      updated = { ...msg, ...updates };
      return { messages: s.messages.map((m) => (m.id === id ? updated : m)) };
    });
    if (updated) {
      const user = uid();
      if (user) {
        dsSaveMessage(user, updated).catch((e) => console.error('saveMessage error:', e));
      }
    }
  },

  removeChat: async (id) => {
    const user = uid();
    if (user) {
      try {
        await dsDeleteChat(user, id);
      } catch (e) {
        console.warn('Failed to delete chat:', e);
      }
    }
    set((s) => ({
      chats: s.chats.filter((c) => c.id !== id),
      currentChatId: s.currentChatId === id ? null : s.currentChatId,
      messages: s.currentChatId === id ? [] : s.messages,
    }));
  },

  renameChat: async (id, title) => {
    const user = uid();
    if (user) {
      try {
        await dsSaveChat(user, { id, title });
      } catch (e) {
        console.warn('Failed to rename chat:', e);
      }
    }
    set((s) => ({ chats: s.chats.map((c) => (c.id === id ? { ...c, title } : c)) }));
  },

  editAndRegenerate: async (messageId, newContent) => {
    const { messages } = get();
    const userMsg = messages.find((m) => m.id === messageId);
    if (!userMsg || userMsg.role !== 'user') return;
    const userVersions = [...(userMsg.versions || [])];
    const userActiveVer = userVersions[userMsg.activeVersion];
    if (userMsg.content && (!userActiveVer || userActiveVer.content !== userMsg.content)) {
      userVersions.push({ content: userMsg.content, createdAt: Date.now() });
    }
    userVersions.push({ content: newContent, createdAt: Date.now() });
    const updatedUser = { ...userMsg, content: newContent, versions: userVersions, activeVersion: userVersions.length - 1 };
    const user = uid();
    if (user) {
      try { await dsSaveMessage(user, updatedUser); } catch (e) { console.warn(e); }
    }
    set((s) => ({ messages: s.messages.map((m) => (m.id === messageId ? updatedUser : m)) }));

    const idx = messages.findIndex((m) => m.id === messageId);
    const nextAi = messages.slice(idx + 1).find((m) => m.role === 'assistant');
    if (!nextAi) return { userMsg: updatedUser };

    const aiVersion = nextAi.content;
    const aiVersions = [...(nextAi.versions || [])];
    const aiActiveVer = aiVersions[nextAi.activeVersion];
    if (aiVersion && (!aiActiveVer || aiActiveVer.content !== aiVersion)) {
      aiVersions.push({ content: aiVersion, createdAt: Date.now(), fromUserVersion: userMsg.activeVersion ?? 0 });
    }
    const clearedAi = { ...nextAi, content: '', versions: aiVersions, activeVersion: aiVersions.length - 1, regenerating: true, feedback: null };
    if (user) {
      try { await dsSaveMessage(user, clearedAi); } catch (e) { console.warn(e); }
    }
    set((s) => ({ messages: s.messages.map((m) => (m.id === nextAi.id ? clearedAi : m)) }));
    return { userMsg: updatedUser, aiMsg: nextAi };
  },

  setCurrentModel: (model) => {
    set({ currentModel: model });
    const user = uid();
    if (user) {
      dsLoadSettings(user).then((existing) => {
        return dsSaveSettings(user, { ...(existing || {}), currentModel: model });
      }).catch((e) => console.error('Failed to save currentModel:', e));
    }
  },

  setCurrentProvider: async (providerId) => {
    set({ currentProvider: providerId });
    const user = uid();
    if (user) {
      try {
        const existing = await dsLoadSettings(user);
        await dsSaveSettings(user, { ...(existing || {}), currentProvider: providerId });
      } catch (e) {
        console.error('Failed to save currentProvider:', e);
      }
    }
  },

  toggleEnabledModel: async (providerId, modelId) => {
    const { enabledModels, modelsByProvider } = get();
    const providerModels = { ...(enabledModels[providerId] || {}) };
    if (providerModels[modelId]) delete providerModels[modelId];
    else providerModels[modelId] = true;
    const next = { ...enabledModels, [providerId]: providerModels };

    // Update enabled field on models in the full list
    const currentModels = modelsByProvider[providerId] || [];
    const updatedModels = currentModels.map((m) => ({
      ...m,
      enabled: !!next[providerId]?.[m.id],
    }));

    set({ enabledModels: next, modelsByProvider: { ...modelsByProvider, [providerId]: updatedModels } });

    const user = uid();
    if (user) {
      try {
        const saveModels = updatedModels.length
          ? updatedModels
          : Object.keys(next[providerId]).map((id) => ({ id, name: id, enabled: true }));
        const provider = get().providers.find((p) => p.id === providerId);
        if (provider) {
          await dsSaveProvider(user, { ...provider, models: saveModels });
        }
      } catch (e) { console.warn('Failed to save enabled models:', e); }
    }
  },

  setFeedback: (messageId, feedback) => {
    if (get().readOnly) return;
    let updated;
    set((s) => {
      const msg = s.messages.find((m) => m.id === messageId);
      if (!msg) return {};
      updated = { ...msg, feedback: msg.feedback === feedback ? null : feedback };
      return { messages: s.messages.map((m) => (m.id === messageId ? updated : m)) };
    });
    if (updated) {
      const user = uid();
      if (user) {
        dsSaveMessage(user, updated).catch((e) => console.warn('Failed to save feedback:', e));
      }
    }
  },

  regenerateMessage: async (messageId) => {
    const { messages } = get();
    const idx = messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return;
    const aiMsg = messages[idx];
    const prevUserMsg = [...messages].slice(0, idx).reverse().find((m) => m.role === 'user');
    if (!prevUserMsg) return;
    const version = aiMsg.content;
    const versions = [...(aiMsg.versions || [])];
    const activeVer = versions[aiMsg.activeVersion];
    if (version && (!activeVer || activeVer.content !== version)) {
      versions.push({ content: version, createdAt: Date.now(), fromUserVersion: prevUserMsg.activeVersion ?? 0 });
    }
    set((s) => ({
      messages: s.messages.map((m) =>
        m.id === messageId ? { ...m, content: '', versions, activeVersion: versions.length - 1, regenerating: true, feedback: null } : m
      ),
    }));
    set((s) => ({ streamingChatId: s.currentChatId }));
    return { aiMsg, prevUserMsg, versions };
  },

  completeRegeneration: async (messageId, content) => {
    const existing = get().messages.find((m) => m.id === messageId);
    if (!existing) return;
    const allMessages = get().messages;
    const idx = allMessages.findIndex((m) => m.id === messageId);
    const prevUserMsg = allMessages.slice(0, idx).reverse().find((m) => m.role === 'user');
    const fromUserVersion = prevUserMsg?.activeVersion ?? 0;
    const versions = [...(existing.versions || []), { content, createdAt: Date.now(), fromUserVersion }];
    const updated = { ...existing, content, versions, activeVersion: versions.length - 1, regenerating: false };
    const user = uid();
    if (user) {
      try { await dsSaveMessage(user, updated); } catch (e) { console.warn(e); }
    }
    set((s) => ({
      messages: s.messages.map((m) => {
        if (m.id !== messageId) return m;
        const versions = [...(m.versions || []), { content, createdAt: Date.now(), fromUserVersion }];
        return { ...m, content, versions, activeVersion: versions.length - 1, regenerating: false };
      }),
    }));
  },

  switchUserMsgVersion: async (messageId, versionIndex) => {
    await get().switchVersion(messageId, versionIndex);
    const { messages } = get();
    const idx = messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return;
    const nextAi = messages.slice(idx + 1).find((m) => m.role === 'assistant');
    if (!nextAi) return;
    const aiVersions = nextAi.versions || [];
    const matchingIdx = aiVersions.reduce((last, v, i) => (v.fromUserVersion === versionIndex ? i : last), -1);
    if (matchingIdx >= 0 && matchingIdx !== (nextAi.activeVersion ?? 0)) {
      await get().switchVersion(nextAi.id, matchingIdx);
    }
  },

  switchVersion: async (messageId, versionIndex) => {
    const existing = get().messages.find((m) => m.id === messageId);
    if (existing) {
      const version = (existing.versions || [])[versionIndex];
      if (version) {
        const updated = { ...existing, activeVersion: versionIndex, content: version.content };
        if (!get().readOnly) {
          const user = uid();
          if (user) {
            try { await dsSaveMessage(user, updated); } catch (e) { console.warn(e); }
          }
        }
        set((s) => ({
          messages: s.messages.map((m) => {
            if (m.id !== messageId) return m;
            const versions = m.versions || [];
            const ver = versions[versionIndex];
            if (!ver) return m;
            return { ...m, activeVersion: versionIndex, content: ver.content };
          }),
        }));
      }
    }
  },

  updateApiKey: async (providerId, key) => {
    set((s) => ({ apiKeys: { ...s.apiKeys, [providerId]: key } }));
    const user = uid();
    if (user) {
      try { await dsSaveApiKey(user, providerId, key); } catch (e) { console.warn(e); }
    }
  },

  removeApiKey: async (providerId) => {
    set((s) => {
      const keys = { ...s.apiKeys };
      delete keys[providerId];
      return { apiKeys: keys };
    });
    const user = uid();
    if (user) {
      try { await dsRemoveApiKey(user, providerId); } catch (e) { console.warn(e); }
    }
  },

  addProvider: async (provider) => {
    const data = { ...provider, active: false, id: provider.id || generateId() };
    const user = uid();
    if (user) {
      try { await dsSaveProvider(user, data); } catch (e) { console.warn(e); }
    }
    set((s) => ({
      providers: [...s.providers.filter((p) => p.id !== data.id), data],
      modelsByProvider: { ...s.modelsByProvider, [data.id]: [] },
    }));
    return data;
  },

  toggleProviderActive: async (providerId) => {
    const { providers } = get();
    const idx = providers.findIndex((p) => p.id === providerId);
    if (idx === -1) return;
    const nextActive = !providers[idx].active;
    // Optimistic update
    set((s) => ({
      providers: s.providers.map((p) => (p.id === providerId ? { ...p, active: nextActive } : p)),
    }));
    const user = uid();
    if (user) {
      try {
        const activeProvider = get().providers.find((p) => p.id === providerId) || providers[idx];
        const providerModels = get().modelsByProvider[providerId] || [];
        const merged = providerModels.length
          ? { ...activeProvider, active: nextActive, models: providerModels.map((m) => ({ ...m, enabled: !!get().enabledModels[providerId]?.[m.id] })) }
          : { ...activeProvider, active: nextActive };
        await dsSaveProvider(user, merged);
      } catch (e) {
        console.error('Failed to save provider active state:', e);
        // Revert on failure
        set((s) => ({
          providers: s.providers.map((p) => (p.id === providerId ? { ...p, active: !nextActive } : p)),
        }));
      }
    }
  },

  removeProvider: async (providerId) => {
    const user = uid();
    if (user) {
      try {
        await dsDeleteProvider(user, providerId);
        await dsRemoveApiKey(user, providerId);
      } catch (e) { console.warn(e); }
    }
    set((s) => {
      const keys = { ...s.apiKeys };
      delete keys[providerId];
      const modelsByProvider = { ...s.modelsByProvider };
      delete modelsByProvider[providerId];
      return {
        providers: s.providers.filter((p) => p.id !== providerId),
        apiKeys: keys,
        modelsByProvider,
        currentProvider: s.currentProvider === providerId ? (s.providers[0]?.id || null) : s.currentProvider,
      };
    });
  },

  fetchModelsForProvider: async (providerId) => {
    const { providers, apiKeys, enabledModels } = get();
    const provider = providers.find((p) => p.id === providerId);
    const key = apiKeys[providerId];
    if (!provider || !key) return [];

    set((s) => ({ isLoadingModels: { ...s.isLoadingModels, [providerId]: true } }));

    const baseUrl = providerId === 'nvidia'
      ? '/api/proxy?provider=nvidia&path=v1'
      : provider.baseURL;
    const endpoints = [`${baseUrl}/models`, `${baseUrl}/models?limit=100`];

    let lastErr = null;
    for (const url of endpoints) {
      try {
        const headers = { Authorization: `Bearer ${key}` };
        if (providerId === 'nvidia' && !key.startsWith('nvapi-')) {
          headers['NVCF_API_KEY'] = key;
        }
        const res = await fetch(url, { headers });
        if (res.status === 401 || res.status === 403) {
          lastErr = new Error(`Authentication failed (HTTP ${res.status}). Check your API key.`);
          continue;
        }
        if (!res.ok) { lastErr = new Error(`HTTP ${res.status}`); continue; }
        const raw = await res.json();
        const rawModels = raw.data || raw.models || (Array.isArray(raw) ? raw : []);
        const models = [];
        for (const m of rawModels) {
          if (!m || typeof m !== 'object') continue;
          const mid = m.id || m.model_name || m.name;
          if (!mid || typeof mid !== 'string') continue;
          models.push({
            id: mid,
            name: m.name || m.title || mid,
            context: m.context_length || m.max_context_length || m.context_window || 128000,
            speed: mid.includes('flash') || mid.includes('fast') || mid.includes('nemotron') ? 'fast' : 'medium',
          });
        }
        if (models.length > 0) {
          // Merge with current enabled state
          const savedEnabled = enabledModels[providerId];
          const currentEnabled = savedEnabled || {};
          const hasSavedModels = savedEnabled !== undefined;
          const defaults = DEFAULT_ENABLED_MODELS[providerId];
          const fullList = models.map((m) => ({
            ...m,
            enabled: hasSavedModels ? !!currentEnabled[m.id] : (defaults ? defaults.includes(m.id) : true),
          }));
          const nextEnabled = {};
          for (const m of fullList) {
            if (m.enabled) nextEnabled[m.id] = true;
          }

          const user = uid();
          if (user) {
            try {
              // Save only enabled models to DB
              await dsSaveProvider(user, { ...provider, models: fullList.filter((m) => m.enabled) });
              // Cache full list in sessionStorage for instant restore on reload
              const existing = getModelsCache(user) || {};
              existing[providerId] = fullList;
              setModelsCache(user, existing);
            } catch (e) { console.warn('Failed to save provider models:', e); }
          }
          set((s) => ({
            modelsByProvider: { ...s.modelsByProvider, [providerId]: fullList },
            enabledModels: { ...s.enabledModels, [providerId]: nextEnabled },
            isLoadingModels: { ...s.isLoadingModels, [providerId]: false },
          }));
          return fullList;
        }
        lastErr = new Error('No models found in API response');
      } catch (err) { lastErr = err; }
    }
    set((s) => ({ isLoadingModels: { ...s.isLoadingModels, [providerId]: false } }));
    throw lastErr || new Error('Failed to fetch models');
  },

  // ============================================================
  // fetchModelsForAllProviders: auto-fetch models for providers that have API keys
  // ============================================================
  fetchModelsForAllProviders: async () => {
    const { providers, apiKeys } = get();
    if (!providers) return;

    const user = uid();

    // Restore from sessionStorage cache first (instant, no API call)
    if (user) {
      const cached = getModelsCache(user);
      if (cached) {
        const { enabledModels } = get();
        let hasUpdates = false;
        for (const [pid, models] of Object.entries(cached)) {
          if (providers.some((p) => p.id === pid)) {
            const currentEnabled = enabledModels[pid] || {};
            const merged = models.map((m) => ({
              ...m,
              enabled: !!currentEnabled[m.id],
            }));
            set((s) => ({
              modelsByProvider: { ...s.modelsByProvider, [pid]: merged },
            }));
            hasUpdates = true;
          }
        }
        if (hasUpdates) return; // Use cache, skip API fetch
      }
    }

    // No cache: fetch from API for providers with keys
    await Promise.all(
      providers
        .filter((p) => apiKeys[p.id])
        .map((p) => get().fetchModelsForProvider(p.id).catch(() => {}))
    );
  },

  // ============================================================
  // saveModelsEnabled: persist enabled models to DB (explicit save)
  // ============================================================
  saveModelsEnabled: async () => {
    const { enabledModels, providers } = get();
    const user = uid();
    if (!user) return;
    for (const p of providers) {
      const enabled = enabledModels[p.id];
      if (!enabled) continue;
      const allModels = get().modelsByProvider[p.id] || [];
      const models = allModels.length
        ? allModels.map((m) => ({ ...m, enabled: !!enabled[m.id] }))
        : Object.keys(enabled).map((id) => ({ id, name: id, enabled: true }));
      try {
        await dsSaveProvider(user, { ...p, models });
      } catch (e) {
        console.error('Failed to save provider models:', e);
        throw e;
      }
    }
  },

  // ============================================================
  // clearUserData: called on logout
  // ============================================================
  createShareLink: async (chatId) => {
    const supabase = (await import('../lib/supabase')).supabase;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Not authenticated');
    const slug = await dsCreateShareLink(session.access_token, chatId);
    set((s) => ({ shareLinks: { ...s.shareLinks, [chatId]: slug } }));
    return slug;
  },

  fetchExistingShareLink: async (chatId) => {
    const supabase = (await import('../lib/supabase')).supabase;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return null;
    const slug = await dsGetExistingShareLink(session.access_token, chatId);
    if (slug) set((s) => ({ shareLinks: { ...s.shareLinks, [chatId]: slug } }));
    return slug;
  },

  setShareLink: (chatId, slug) => {
    set((s) => ({ shareLinks: { ...s.shareLinks, [chatId]: slug } }));
  },

  // ============================================================
  loadSharedChat: async (slug) => {
    const data = await dsGetSharedChat(slug);
    set({
      readOnly: true,
      currentChatId: '__shared__',
      messages: (data.messages || []).map((m) => {
        const msg = toCamel(m);
        msg.chatId = '__shared__';
        return msg;
      }),
      sharedChatTitle: data.chat?.title || 'Shared Chat',
      sharedByName: data.sharedBy || 'Unknown',
    });
  },

  clearSharedChat: () => {
    set({ readOnly: false, currentChatId: null, messages: [], sharedChatTitle: '', sharedByName: '' });
  },

  // ============================================================
  clearUserData: () => {
    clearModelsCache();
    set({
    chats: [],
    currentChatId: null,
    messages: [],
    providers: [...DEFAULT_PROVIDERS],
    apiKeys: {},
    modelsByProvider: { ...DEFAULT_MODELS },
    isLoadingModels: {},
    enabledModels: {},
    readOnly: false,
    currentModel: null,
    currentProvider: null,
  });
  },
}),
    {
      name: 'codemind-chat',
      partialize: (s) => ({ currentModel: s.currentModel, currentProvider: s.currentProvider }),
    },
  ),
);
