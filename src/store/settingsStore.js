import { create } from 'zustand';
import { loadSettings as dsLoad, saveSettings as dsSave } from '../lib/dataService';
import { useAuthStore } from './authStore';

const DEFAULTS = {
  theme: 'light',
  temperature: 0.7,
  maxTokens: 4096,
  topP: 1,
  topK: 50,
  frequencyPenalty: 0,
  presencePenalty: 0,
  systemPrompt: 'You are a senior software engineer and expert coding assistant. Help the user write, debug, refactor, and understand code. Be concise and provide working solutions.',
  stream: true,
  fontSize: 14,
  codeFont: 'JetBrains Mono',
  codeTheme: 'one-dark',
  animateStreaming: true,
  showTokenCount: true,
};

export const useSettingsStore = create((set, get) => ({
  ...DEFAULTS,
  loaded: false,

  load: async () => {
    if (get().loaded) return;
    const user = useAuthStore.getState().user;
    if (user) {
      try {
        const saved = await dsLoad(user.id);
        if (saved) {
          // Strip keys that now live elsewhere (migration safety)
          const clean = { ...saved };
          delete clean.enabledModels;
          delete clean.currentModel;
          delete clean.currentProvider;
          delete clean.messageWidth;
          set({ ...DEFAULTS, ...clean, loaded: true });
          return;
        }
      } catch (e) {
        console.warn('Failed to load settings from Supabase:', e);
      }
    }
    const ls = localStorage.getItem('codemind-settings');
    if (ls) {
      try { set({ ...DEFAULTS, ...JSON.parse(ls), loaded: true }); }
      catch { set({ loaded: true }); }
    } else set({ loaded: true });
  },

  update: async (partial) => {
    set(partial);
    const state = get();
    const { loaded, ...settings } = state;
    if (partial.theme) {
      if (partial.theme === 'light') {
        document.documentElement.classList.remove('dark');
        document.documentElement.classList.add('light');
      } else {
        document.documentElement.classList.remove('light');
        document.documentElement.classList.add('dark');
      }
    }
    localStorage.setItem('codemind-settings', JSON.stringify(settings));
    const user = useAuthStore.getState().user;
    if (user) {
      try {
        const existing = await dsLoad(user.id);
        await dsSave(user.id, { ...(existing || {}), ...settings });
      } catch (e) {
        console.warn('Failed to save settings to Supabase:', e);
      }
    }
  },

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    get().update({ theme: next });
  },
}));
