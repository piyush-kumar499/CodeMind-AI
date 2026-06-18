import { useState } from 'react';
import { useUiStore } from '../store/uiStore';
import { useChatStore } from '../store/chatStore';

export default function ApiProviderManager() {
  const open = useUiStore((s) => s.apiProviderOpen);
  const toggleApiProvider = useUiStore((s) => s.toggleApiProvider);
  const { providers, apiKeys, updateApiKey, removeApiKey, addProvider, removeProvider, fetchModelsForProvider, isLoadingModels, modelsByProvider } = useChatStore();

  const [tab, setTab] = useState('providers');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newBaseURL, setNewBaseURL] = useState('');
  const [newKey, setNewKey] = useState('');
  const [selectedProvider, setSelectedProvider] = useState(null);
  const [fetchedModels, setFetchedModels] = useState(null);
  const [fetchError, setFetchError] = useState('');
  const [testStatus, setTestStatus] = useState('');
  const [keyInputs, setKeyInputs] = useState({});
  

  if (!open) return null;

  const handleAddProvider = async () => {
    if (!newName || !newBaseURL || !newKey) return;
    const id = newName.toLowerCase().replace(/[^a-z0-9]/g, '-');
    const existing = providers.find((p) => p.id === id);
    if (existing) {
      setTestStatus('Provider ID already exists');
      return;
    }
    await addProvider({ id, name: newName, baseURL: newBaseURL.replace(/\/$/, '') });
    await updateApiKey(id, newKey);
    setNewName('');
    setNewBaseURL('');
    setNewKey('');
    setShowAddForm(false);
    setTestStatus('Provider added successfully');
    setTimeout(() => setTestStatus(''), 3000);
  };

  const handleTestAndFetch = async (providerId) => {
    setSelectedProvider(providerId);
    setFetchedModels(null);
    setFetchError('');
    try {
      const models = await fetchModelsForProvider(providerId);
      if (models && models.length > 0) {
        setFetchedModels(models);
        setTestStatus(`Connected! Found ${models.length} models`);
      } else {
        setFetchError('No models returned from API');
      }
    } catch (err) {
      setFetchError(err.message || 'Connection failed');
    }
    setTimeout(() => setTestStatus(''), 5000);
  };


  const handleSaveKey = async (providerId) => {
    const val = keyInputs[providerId]?.trim();
    if (!val) return;
    await updateApiKey(providerId, val);
    setKeyInputs((s) => ({ ...s, [providerId]: '' }));
  };

  const handleKeyDown = (e, providerId) => {
    if (e.key === 'Enter') handleSaveKey(providerId);
  };

  return (
    <div className="fixed inset-0 z-[110] flex justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={toggleApiProvider} />
      <div className="relative w-[480px] h-full bg-bg-secondary border-l border-border flex flex-col animate-slide-in">
        <div className="p-4 border-b border-border flex items-center justify-between shrink-0">
          <h2 className="text-sm font-semibold text-text-primary">API Providers</h2>
          <button onClick={toggleApiProvider} className="p-1 rounded hover:bg-bg-tertiary text-text-secondary hover:text-text-primary">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {testStatus && (
          <div className="mx-4 mt-2 px-3 py-1.5 text-xs rounded-lg bg-accent/10 text-accent border border-accent/20 shrink-0">
            {testStatus}
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-border px-4 shrink-0">
          <button onClick={() => setTab('providers')} className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors ${tab === 'providers' ? 'border-accent text-text-primary' : 'border-transparent text-text-tertiary hover:text-text-secondary'}`}>
            Providers
          </button>
          {selectedProvider && (
            <button onClick={() => setTab('models')} className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors ${tab === 'models' ? 'border-accent text-text-primary' : 'border-transparent text-text-tertiary hover:text-text-secondary'}`}>
              Models
            </button>
          )}
        </div>

        <div className={'p-4 flex-1 min-h-0 ' + (tab === 'models' ? 'flex flex-col' : 'space-y-3 overflow-y-auto')}>
          {tab === 'providers' && (
            <>
              {showAddForm && (
                <div className="p-3 rounded-xl border border-border bg-bg-tertiary/50 space-y-2">
                  <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Provider name (e.g. My Provider)" className="w-full bg-bg-primary border border-border text-text-primary text-xs rounded-lg px-3 py-2 outline-none placeholder-text-tertiary" />
                  <input value={newBaseURL} onChange={(e) => setNewBaseURL(e.target.value)} placeholder="Base URL (e.g. https://api.example.com/v1)" className="w-full bg-bg-primary border border-border text-text-primary text-xs rounded-lg px-3 py-2 outline-none placeholder-text-tertiary" />
                  <input value={newKey} onChange={(e) => setNewKey(e.target.value)} placeholder="API Key" type="password" autoComplete="new-password" className="w-full bg-bg-primary border border-border text-text-primary text-xs rounded-lg px-3 py-2 outline-none placeholder-text-tertiary" />
                  <div className="flex gap-2">
                    <button onClick={handleAddProvider} disabled={!newName || !newBaseURL || !newKey} className="flex-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-accent text-white hover:bg-accent/90 disabled:opacity-40 transition-colors">
                      Save Provider
                    </button>
                    <button onClick={() => setShowAddForm(false)} className="px-3 py-1.5 text-xs font-medium rounded-lg bg-bg-tertiary text-text-secondary hover:text-text-primary transition-colors">
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {!showAddForm && (
                <button onClick={() => setShowAddForm(true)} className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-dashed border-border text-text-secondary hover:text-text-primary hover:bg-bg-tertiary transition-colors">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                  Add Custom Provider
                </button>
              )}

              {providers.map((p) => {
                const hasKey = !!apiKeys[p.id];
                const loading = isLoadingModels[p.id];
                return (
                  <div key={p.id} className="p-3 rounded-xl border border-border bg-bg-tertiary/30">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${hasKey ? 'bg-accent-success' : 'bg-text-tertiary'}`} />
                        <span className="text-xs font-medium text-text-primary">{p.name}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button onClick={() => { if (confirm(`Remove ${p.name}?`)) removeProvider(p.id); }} className="p-1 rounded text-text-tertiary hover:text-accent-danger hover:bg-bg-tertiary transition-colors" title="Remove">
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                        </button>
                      </div>
                    </div>
                    <div className="text-[10px] text-text-tertiary font-mono mb-1">{p.baseURL}</div>
                    {hasKey ? (
                      <div className="flex items-center justify-between">
                        <div className="text-[10px] font-mono text-text-tertiary">{apiKeys[p.id].slice(0, 8)}...{apiKeys[p.id].slice(-4)}</div>
                        <div className="flex gap-1">
                          <button onClick={() => handleTestAndFetch(p.id)} disabled={loading} className="px-2 py-0.5 text-[10px] rounded bg-bg-tertiary text-text-secondary hover:text-text-primary transition-colors disabled:opacity-50">
                            {loading ? 'Loading...' : 'Fetch Models'}
                          </button>
                          <button onClick={() => removeApiKey(p.id)} className="px-2 py-0.5 text-[10px] rounded bg-bg-tertiary text-text-tertiary hover:text-accent-danger transition-colors">
                            Remove Key
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-1 items-center">
                        <input type="password" placeholder="Enter API key..." value={keyInputs[p.id] || ''} onChange={(e) => setKeyInputs((s) => ({ ...s, [p.id]: e.target.value }))} onKeyDown={(e) => handleKeyDown(e, p.id)} autoComplete="new-password" className="flex-1 bg-bg-primary border border-border text-text-primary text-[10px] rounded px-2 py-1 outline-none placeholder-text-tertiary" />
                        <button onClick={() => handleSaveKey(p.id)} disabled={!keyInputs[p.id]?.trim()} className="px-2 py-1 text-[10px] font-medium rounded bg-accent text-white hover:bg-accent/90 disabled:opacity-40 transition-colors">Save</button>
                      </div>
                    )}
                    {fetchError && selectedProvider === p.id && (
                      <div className="mt-1 text-[10px] text-accent-danger">{fetchError}</div>
                    )}
                    {fetchedModels && selectedProvider === p.id && (
                      <div className="mt-1 text-[10px] text-accent-success">{fetchedModels.length} models loaded</div>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {tab === 'models' && selectedProvider && (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="flex items-center justify-between mb-2 shrink-0">
                <h3 className="text-xs font-semibold text-text-tertiary uppercase tracking-wider">
                  {providers.find((p) => p.id === selectedProvider)?.name} Models
                </h3>
                <button onClick={() => handleTestAndFetch(selectedProvider)} className="px-2 py-1 text-[10px] rounded bg-bg-tertiary text-text-secondary hover:text-text-primary transition-colors">
                  Refresh
                </button>
              </div>
              <div className="flex-1 min-h-0 space-y-1 overflow-y-auto pr-1">
                {(modelsByProvider[selectedProvider] || []).length === 0 && (
                  <div className="text-xs text-text-tertiary text-center py-6">No models loaded. Click "Fetch Models" on the provider card.</div>
                )}
                {(modelsByProvider[selectedProvider] || []).map((model) => (
                  <div key={model.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-bg-tertiary/30 text-xs">
                    <span className={`w-1.5 h-1.5 rounded-full ${model.speed === 'fast' ? 'bg-accent-success' : 'bg-accent-warning'}`} />
                    <span className="flex-1 text-text-primary truncate">{model.name || model.id}</span>
                    <span className="text-text-tertiary text-[10px]">{Math.round((model.context || 0) / 1000)}K</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
