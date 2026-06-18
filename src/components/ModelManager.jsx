import { useState, useEffect } from 'react';
import { useUiStore } from '../store/uiStore';
import { useChatStore } from '../store/chatStore';

export default function ModelManager() {
  const open = useUiStore((s) => s.modelManagerOpen);
  const toggleModelManager = useUiStore((s) => s.toggleModelManager);
  const { providers, apiKeys, modelsByProvider, enabledModels, fetchModelsForProvider, isLoadingModels, saveModelsEnabled } = useChatStore();
  const [expandedProvider, setExpandedProvider] = useState(null);
  const [searchQueries, setSearchQueries] = useState({});
  const [localEnabled, setLocalEnabled] = useState({});
  const [savedEnabled, setSavedEnabled] = useState({});
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    if (open) {
      const snapshot = JSON.parse(JSON.stringify(enabledModels));
      setLocalEnabled(snapshot);
      setSavedEnabled(snapshot);
      setHasChanges(false);
    }
  }, [open]);

  const handleToggle = async (providerId, modelId) => {
    try {
      await useChatStore.getState().toggleEnabledModel(providerId, modelId);
      setLocalEnabled((prev) => {
        const providerModels = { ...(prev[providerId] || {}) };
        if (providerModels[modelId]) {
          delete providerModels[modelId];
        } else {
          providerModels[modelId] = true;
        }
        return { ...prev, [providerId]: providerModels };
      });
      setHasChanges(true);
    } catch (e) {
      console.warn('Toggle failed:', e);
    }
  };

  const handleSave = async () => {
    useChatStore.setState({ enabledModels: JSON.parse(JSON.stringify(localEnabled)) });
    try {
      await saveModelsEnabled();
      setSavedEnabled(JSON.parse(JSON.stringify(localEnabled)));
      setHasChanges(false);
    } catch (e) {
      console.warn('Failed to save model changes:', e);
    }
  };

  const handleCancel = () => {
    setLocalEnabled(JSON.parse(JSON.stringify(savedEnabled)));
    setHasChanges(false);
  };

  if (!open) return null;

  const providersWithKeys = providers.filter((p) => !!apiKeys[p.id]);

  return (
    <div className="fixed inset-0 z-[110] flex justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={toggleModelManager} />
      <div className="relative w-[480px] h-full bg-bg-secondary border-l border-border overflow-y-auto animate-slide-in">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h2 className="text-sm font-semibold text-text-primary">Model Manager</h2>
          <button onClick={toggleModelManager} className="p-1 rounded hover:bg-bg-tertiary text-text-secondary hover:text-text-primary">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <div className="p-4 space-y-3">
          {providersWithKeys.length === 0 && (
            <div className="text-xs text-text-tertiary text-center py-8">
              No API providers configured. Add a provider and enter your API key in the API Providers panel first.
            </div>
          )}
          {providersWithKeys.map((p) => {
            const models = modelsByProvider[p.id] || [];
            const enabled = localEnabled[p.id] || {};
            const enabledCount = Object.keys(enabled).length;
            const isExpanded = expandedProvider === p.id;

            return (
              <div key={p.id} className="rounded-xl border border-border bg-bg-tertiary/30 overflow-hidden">
                <div className="flex items-center gap-1 px-3 py-2.5">
                  <button
                    onClick={() => setExpandedProvider(isExpanded ? null : p.id)}
                    className="flex items-center gap-2 flex-1 hover:opacity-80 transition-opacity"
                  >
                    <svg
                      className={`w-3.5 h-3.5 text-text-secondary transition-transform shrink-0 ${isExpanded ? 'rotate-90' : ''}`}
                      fill="none" viewBox="0 0 24 24" stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                    <span className="text-xs font-medium text-text-primary">{p.name}</span>
                  </button>
                  <span className="text-[10px] text-text-tertiary shrink-0">
                    {enabledCount}/{models.length} enabled
                  </span>
                </div>

                {isExpanded && models.length === 0 && (
                  <div className="px-3 pb-2 text-[10px] text-text-tertiary">No models loaded. Fetch models from API Providers panel.</div>
                )}

                {isExpanded && models.length > 0 && (
                  <div className="px-3 pb-2">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          value={searchQueries[p.id] || ''}
                          onChange={(e) => setSearchQueries((q) => ({ ...q, [p.id]: e.target.value }))}
                          placeholder="Search models..."
                          className="w-full bg-bg-primary border border-border rounded-lg text-xs text-text-primary placeholder-text-tertiary px-3 py-1.5 pr-8 outline-none focus:border-accent transition-colors"
                        />
                        <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-tertiary pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                      </div>
                      <button
                        onClick={() => fetchModelsForProvider(p.id).catch(() => {})}
                        disabled={isLoadingModels[p.id]}
                        className="shrink-0 px-2.5 py-1.5 text-[10px] font-medium rounded-lg bg-accent/10 text-accent hover:bg-accent/20 disabled:opacity-50 transition-colors"
                      >
                        {isLoadingModels[p.id] ? 'Fetching...' : 'Fetch all models'}
                      </button>
                      {hasChanges && (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={handleSave}
                            className="shrink-0 px-2.5 py-1.5 text-[10px] font-medium rounded-lg bg-accent text-white hover:bg-accent/90 transition-colors"
                          >
                            Save
                          </button>
                          <button
                            onClick={handleCancel}
                            className="shrink-0 px-2.5 py-1.5 text-[10px] font-medium rounded-lg bg-bg-tertiary text-text-secondary hover:text-text-primary border border-border transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="space-y-0.5">
                    {[...models]
                      .filter((m) => {
                        const q = (searchQueries[p.id] || '').toLowerCase();
                        if (!q) return true;
                        return (m.name || m.id).toLowerCase().includes(q);
                      })
                      .map((m) => {
                      const isOn = !!enabled[m.id];
                      return (
                        <div key={m.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-bg-tertiary/50 transition-colors">
                          <button
                            onClick={() => handleToggle(p.id, m.id)}
                            className={`relative w-8 h-4 rounded-full transition-colors ${isOn ? 'bg-accent' : 'bg-bg-primary'}`}
                          >
                            <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform ${isOn ? 'translate-x-4' : 'translate-x-0.5'}`} />
                          </button>
                          <span className={`w-1.5 h-1.5 rounded-full ${m.speed === 'fast' ? 'bg-accent-success' : m.speed === 'medium' ? 'bg-accent-warning' : 'bg-accent'}`} />
                          <span className="flex-1 text-xs text-text-primary truncate">{m.name || m.id}</span>
                          <span className="text-[10px] text-text-tertiary">{Math.round((m.context || 0) / 1000)}K</span>
                        </div>
                      );
                    })}
                  </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
