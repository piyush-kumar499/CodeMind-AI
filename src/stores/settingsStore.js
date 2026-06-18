import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { PROVIDERS, DEFAULT_MODELS } from '../utils/constants'

const useSettingsStore = create(
  persist(
    (set) => ({
      theme: 'dark',
      providers: [],
      activeModel: DEFAULT_MODELS[0].id,
      temperature: 0.7,
      maxTokens: 4096,
      topP: 0.9,
      topK: 40,
      frequencyPenalty: 0,
      presencePenalty: 0,
      systemPrompt: 'You are a senior software engineer and expert coding assistant. Provide clear, efficient, well-documented code with explanations when helpful. Use best practices and modern patterns.',
      streamResponses: true,
      fontSize: 14,
      codeFont: 'JetBrains Mono',
      codeTheme: 'One Dark',
      messageWidth: '720',
      animateStreaming: true,
      showTokenCount: true,
      sidebarCollapsed: false,

      toggleTheme: () => set(s => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
      setTheme: (theme) => set({ theme }),
      setActiveModel: (model) => set({ activeModel: model }),
      setTemperature: (v) => set({ temperature: v }),
      setMaxTokens: (v) => set({ maxTokens: v }),
      setTopP: (v) => set({ topP: v }),
      setTopK: (v) => set({ topK: v }),
      setFrequencyPenalty: (v) => set({ frequencyPenalty: v }),
      setPresencePenalty: (v) => set({ presencePenalty: v }),
      setSystemPrompt: (v) => set({ systemPrompt: v }),
      setStreamResponses: (v) => set({ streamResponses: v }),
      setFontSize: (v) => set({ fontSize: v }),
      setCodeFont: (v) => set({ codeFont: v }),
      setCodeTheme: (v) => set({ codeTheme: v }),
      setMessageWidth: (v) => set({ messageWidth: v }),
      setAnimateStreaming: (v) => set({ animateStreaming: v }),
      setShowTokenCount: (v) => set({ showTokenCount: v }),
      setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
      toggleSidebar: () => set(s => ({ sidebarCollapsed: !s.sidebarCollapsed })),

      addProvider: (provider) => set(s => ({ providers: [...s.providers, provider] })),
      updateProvider: (id, data) => set(s => ({
        providers: s.providers.map(p => p.id === id ? { ...p, ...data } : p),
      })),
      removeProvider: (id) => set(s => ({
        providers: s.providers.filter(p => p.id !== id),
      })),

      getProviderForModel: (modelId) => {
        const state = useSettingsStore.getState()
        const model = DEFAULT_MODELS.find(m => m.id === modelId)
        if (!model) return null
        const provider = state.providers.find(p => p.providerId === model.provider)
        const providerDef = PROVIDERS.find(p => p.id === model.provider)
        if (!provider) return null
        return {
          ...providerDef,
          apiKey: provider.apiKey,
        }
      },
    }),
    {
      name: 'codemind-settings',
    }
  )
)

export default useSettingsStore
