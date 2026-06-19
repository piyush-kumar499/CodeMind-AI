import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSettingsStore } from '../store/settingsStore';
import { useChatStore } from '../store/chatStore';
import { useUiStore } from '../store/uiStore';
import { useAuthStore } from '../store/authStore';
import { deleteAllData } from '../lib/utils';
import { getLogs, clearLogs } from '../lib/logger';

// ----- Sub-components shared across tabs -----
function SliderSetting({ label, value, min, max, step, onChange }) {
  const dec = () => onChange(Math.max(min, +(value - step).toFixed(2)));
  const inc = () => onChange(Math.min(max, +(value + step).toFixed(2)));
  return (
    <div className="p-3 rounded-xl bg-bg-secondary/50 border border-border/50 hover:border-border transition-colors">
      <div className="flex items-center justify-between mb-2">
        <label className="text-sm text-text-secondary">{label}</label>
        <div className="flex items-center gap-1">
          <button
            onClick={dec}
            disabled={value <= min}
            className="p-0.5 rounded hover:bg-bg-tertiary text-text-tertiary hover:text-text-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" /></svg>
          </button>
          <span className="text-xs text-text-tertiary font-mono tabular-nums min-w-[5ch] text-center">{value}</span>
          <button
            onClick={inc}
            disabled={value >= max}
            className="p-0.5 rounded hover:bg-bg-tertiary text-text-tertiary hover:text-text-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
          </button>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        style={{ accentColor: 'var(--color-accent, #6366f1)' }}
        className="w-full h-2 appearance-none bg-bg-tertiary rounded-full outline-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-accent [&::-webkit-slider-thumb]:cursor-pointer [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-accent [&::-moz-range-thumb]:cursor-pointer"
      />
    </div>
  );
}

function ToggleSetting({ label, value, onChange, disabled }) {
  return (
    <div className="flex items-center justify-between p-3 rounded-xl bg-bg-secondary/50 border border-border/50 hover:border-border transition-colors">
      <label className={`text-sm ${disabled ? 'text-text-tertiary' : 'text-text-secondary'}`}>{label}</label>
      <button
        onClick={() => !disabled && onChange(!value)}
        disabled={disabled}
        className={`relative w-11 h-6 rounded-full transition-all duration-200 shrink-0 ${
          disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
        } ${value ? 'bg-accent shadow-sm shadow-accent/30' : 'bg-bg-tertiary'}`}
      >
        <span className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow-md transition-transform duration-200 ease-out ${value ? 'translate-x-5' : 'translate-x-0'}`} />
      </button>
    </div>
  );
}

function SelectSetting({ label, value, options, onChange }) {
  return (
    <div className="flex items-center justify-between p-3 rounded-xl bg-bg-secondary/50 border border-border/50 hover:border-border transition-colors">
      <label className="text-sm text-text-secondary">{label}</label>
      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="bg-bg-tertiary border border-border text-text-primary text-sm rounded-xl px-3.5 py-2 pr-8 outline-none appearance-none cursor-pointer hover:border-accent/50 focus:border-accent focus:ring-1 focus:ring-accent/20 transition-all"
        >
          {options.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
        <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-tertiary pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
      </div>
    </div>
  );
}

// ----- SettingsHub (legacy — kept for backward compat) -----
const TABS = [
  { id: 'general', label: 'General', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z' },
  { id: 'providers', label: 'API Providers', icon: 'M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z' },
  { id: 'models', label: 'Models', icon: 'M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z' },
  { id: 'logs', label: 'API Logs', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
];

export default function SettingsHub() {
  const open = useUiStore((s) => s.settingsHubOpen);
  const tab = useUiStore((s) => s.settingsTab);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center" onClick={() => navigate('#/')}>
      <div className="absolute inset-0 bg-black/60" />
      <div
        className="relative w-[90vw] h-[85vh] max-w-6xl bg-bg-secondary border border-border rounded-2xl shadow-2xl flex overflow-hidden animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-52 min-w-[13rem] bg-bg-primary border-r border-border p-2 space-y-0.5 flex flex-col">
          <div className="px-3 py-3 text-xs font-semibold text-text-tertiary uppercase tracking-wider">Settings</div>
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => navigate('#/settings/' + t.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors ${
                tab === t.id ? 'bg-accent/10 text-accent font-medium' : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'
              }`}
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={t.icon} /></svg>
              {t.label}
            </button>
          ))}
          <div className="flex-1" />
          <button onClick={() => navigate('#/')} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-text-tertiary hover:bg-bg-tertiary hover:text-text-secondary transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'general' && <GeneralTab />}
          {tab === 'providers' && <ProvidersTab />}
          {tab === 'models' && <ModelsTab />}
          {tab === 'logs' && <LogsTab />}
        </div>
      </div>
    </div>
  );
}

// ----- General Tab -----
export function GeneralTab() {
  const settings = useSettingsStore();
  const loadInitial = useChatStore((s) => s.loadInitial);

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <section className="bg-bg-primary rounded-2xl border border-border p-5 space-y-5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-accent/10 text-accent">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" /></svg>
          </div>
          <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-text-tertiary">Appearance</h3>
        </div>
        <div className="space-y-4">
          <div className="flex items-center justify-between p-3 rounded-xl bg-bg-secondary/50 border border-border/50">
            <label className="text-sm text-text-secondary">Theme</label>
            <button
              onClick={settings.toggleTheme}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl border border-border bg-bg-tertiary text-text-secondary hover:text-text-primary hover:border-accent/30 hover:shadow-sm transition-all"
            >
              {settings.theme === 'dark' ? (
                <><svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg> Light Mode</>
              ) : (
                <><svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg> Dark Mode</>
              )}
            </button>
          </div>
          <SelectSetting label="Font Size" value={settings.fontSize} options={[{ value: 12, label: '12px' }, { value: 14, label: '14px' }, { value: 16, label: '16px' }]} onChange={(v) => settings.update({ fontSize: v })} />
          <ToggleSetting label="Animate streaming" value={settings.animateStreaming} onChange={(v) => settings.update({ animateStreaming: v })} />
          <ToggleSetting label="Show token count" value={settings.showTokenCount} onChange={(v) => settings.update({ showTokenCount: v })} />
        </div>
      </section>

      <section className="bg-bg-primary rounded-2xl border border-border p-5 space-y-5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-accent/10 text-accent">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
          </div>
          <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-text-tertiary">Chat Defaults</h3>
        </div>
        <div className="space-y-4">
          <SliderSetting label="Temperature" value={settings.temperature} min={0} max={2} step={0.1} onChange={(v) => settings.update({ temperature: v })} />
          <SliderSetting label="Max Tokens" value={settings.maxTokens} min={50} max={32768} step={1} onChange={(v) => settings.update({ maxTokens: v })} />
          <SliderSetting label="Top-P" value={settings.topP} min={0} max={1} step={0.05} onChange={(v) => settings.update({ topP: v })} />
          <SliderSetting label="Top-K" value={settings.topK} min={1} max={100} step={1} onChange={(v) => settings.update({ topK: v })} />
          <ToggleSetting label="Stream responses" value={settings.stream} onChange={(v) => settings.update({ stream: v })} />
        </div>
      </section>

      <section className="bg-bg-primary rounded-2xl border border-border p-5 space-y-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-accent/10 text-accent">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /></svg>
          </div>
          <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-text-tertiary">System Prompt</h3>
        </div>
        <textarea
          value={settings.systemPrompt}
          onChange={(e) => settings.update({ systemPrompt: e.target.value })}
          rows={4}
          className="w-full bg-bg-secondary border border-border rounded-xl p-4 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 transition-colors resize-none font-mono leading-relaxed"
          placeholder="Enter a default system prompt..."
        />
      </section>

      <section className="bg-bg-primary rounded-2xl border border-border p-5 space-y-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-accent/10 text-accent">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
          </div>
          <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-text-tertiary">Export</h3>
        </div>
        <div className="grid grid-cols-4 gap-2.5">
          {['Markdown', 'PDF', 'HTML', 'JSON'].map((fmt) => (
            <button key={fmt} className="px-3 py-2.5 text-xs font-semibold rounded-xl border border-border bg-bg-secondary/50 text-text-secondary hover:text-text-primary hover:bg-bg-tertiary hover:border-accent/30 hover:shadow-sm transition-all">
              {fmt}
            </button>
          ))}
        </div>
      </section>

      <section className="bg-bg-primary rounded-2xl border border-accent-danger/20 p-5 space-y-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-accent-danger/10 text-accent-danger">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" /></svg>
          </div>
          <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-accent-danger">Danger Zone</h3>
        </div>
        <button
          onClick={async () => {
            if (confirm('Are you sure you want to delete all data? This cannot be undone.')) {
              await deleteAllData();
              await loadInitial();
            }
          }}
          className="px-5 py-2.5 text-xs font-bold rounded-xl border-2 border-accent-danger/30 text-accent-danger hover:bg-accent-danger/10 hover:border-accent-danger/50 transition-all"
        >
          Clear all data
        </button>
      </section>
    </div>
  );
}

// ----- API Providers Tab -----
export function ProvidersTab({ showAddForm: externalShowAddForm, onToggleAddForm: externalToggleAddForm }) {
  const [internalShowAddForm, setInternalShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newBaseURL, setNewBaseURL] = useState('');
  const [newKey, setNewKey] = useState('');
  const [keyInputs, setKeyInputs] = useState({});
  const [selectedProvider, setSelectedProvider] = useState(null);
  const [fetchedModelsByProvider, setFetchedModelsByProvider] = useState({});
  const [fetchErrorsByProvider, setFetchErrorsByProvider] = useState({});
  const [testStatus, setTestStatus] = useState('');
  const fetchTimeoutsRef = useRef({});

  const [activating, setActivating] = useState({});
  const [activeStatus, setActiveStatus] = useState({ message: '', type: '' });
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();

  const requireAuth = (message) => {
    if (user) return true;
    navigate('/auth/login', {
      state: { bg: window.location.pathname, authMessage: message },
      replace: true,
    });
    return false;
  };

  const handleToggleActive = async (providerId) => {
    if (!requireAuth('Sign in to activate or deactivate providers')) return;
    const provider = providers.find((p) => p.id === providerId);
    if (!provider) return;
    const wasActive = !!provider.active;
    if (!wasActive && !apiKeys[providerId]) {
      setActiveStatus({ message: 'Add an API key to activate this provider', type: 'error' });
      setTimeout(() => setActiveStatus({ message: '', type: '' }), 4000);
      return;
    }
    setActivating((s) => ({ ...s, [providerId]: true }));
    setActiveStatus({ message: '', type: '' });
    await toggleProviderActive(providerId);
    setActivating((s) => ({ ...s, [providerId]: false }));
    setActiveStatus({
      message: `"${provider.name}" ${wasActive ? 'deactivated' : 'activated'} successfully`,
      type: 'success',
    });
    setTimeout(() => setActiveStatus({ message: '', type: '' }), 4000);
  };

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      for (const id of Object.keys(fetchTimeoutsRef.current)) {
        clearTimeout(fetchTimeoutsRef.current[id]);
      }
    };
  }, []);

  const showAddForm = externalShowAddForm !== undefined ? externalShowAddForm : internalShowAddForm;
  const toggleAddForm = externalToggleAddForm || (() => setInternalShowAddForm(v => !v));

  const { providers, apiKeys, currentProvider, setCurrentProvider, updateApiKey, removeApiKey, addProvider, removeProvider, fetchModelsForProvider, isLoadingModels, modelsByProvider, toggleProviderActive } = useChatStore();

  const defaultProviderIds = useMemo(() => new Set(['huggingface', 'openrouter', 'nvidia', 'groq', 'together', 'tokenrouter']), []);

  const handleAddProvider = async () => {
    if (!requireAuth('Sign in to add API providers')) return;
    if (!newName || !newBaseURL || !newKey) return;
    const id = newName.toLowerCase().replace(/[^a-z0-9]/g, '-');
    const existing = providers.find((p) => p.id === id);
    if (existing) { setTestStatus('Provider ID already exists'); return; }
    await addProvider({ id, name: newName, baseURL: newBaseURL.replace(/\/$/, '') });
    await updateApiKey(id, newKey);
    setNewName(''); setNewBaseURL(''); setNewKey(''); toggleAddForm();
    setTestStatus('Provider added successfully');
    setTimeout(() => setTestStatus(''), 3000);
  };

  const handleTestAndFetch = async (providerId) => {
    setSelectedProvider(providerId);
    setFetchErrorsByProvider((s) => ({ ...s, [providerId]: '' }));
    setFetchedModelsByProvider((s) => ({ ...s, [providerId]: null }));
    try {
      const models = await fetchModelsForProvider(providerId);
      setFetchedModelsByProvider((s) => ({ ...s, [providerId]: models }));
    } catch (err) {
      setFetchErrorsByProvider((s) => ({ ...s, [providerId]: err.message || 'Connection failed' }));
    }
    // Auto-expire the message after 6 seconds
    if (fetchTimeoutsRef.current[providerId]) clearTimeout(fetchTimeoutsRef.current[providerId]);
    fetchTimeoutsRef.current[providerId] = setTimeout(() => {
      setFetchedModelsByProvider((s) => ({ ...s, [providerId]: null }));
      setFetchErrorsByProvider((s) => ({ ...s, [providerId]: '' }));
    }, 6000);
  };

  const handleSaveKey = async (providerId) => {
    if (!requireAuth('Sign in to save API keys')) return;
    const val = keyInputs[providerId]?.trim();
    if (!val) return;
    await updateApiKey(providerId, val);
    setKeyInputs((s) => ({ ...s, [providerId]: '' }));
  };

  const handleClearKey = async (providerId) => {
    if (!requireAuth('Sign in to remove API keys')) return;
    await removeApiKey(providerId);
    setKeyInputs((s) => ({ ...s, [providerId]: '' }));
  };

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {testStatus && (
        <div className="flex items-center gap-2 px-4 py-3 text-xs rounded-xl bg-accent/10 text-accent border border-accent/20 animate-fade-in shadow-sm shadow-accent/5">
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m4.5 12.75 6 6 9-13.5" /></svg>
          {testStatus}
        </div>
      )}

      {activeStatus.message && (
        <div className={`flex items-center gap-2 px-4 py-3 text-xs rounded-xl animate-fade-in shadow-sm ${
          activeStatus.type === 'error'
            ? 'bg-accent-danger/10 text-accent-danger border border-accent-danger/20 shadow-accent-danger/5'
            : 'bg-accent-success/10 text-accent-success border border-accent-success/20 shadow-accent-success/5'
        }`}>
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={activeStatus.type === 'error' ? 'M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z' : 'm4.5 12.75 6 6 9-13.5'} />
          </svg>
          {activeStatus.message}
        </div>
      )}

      <button
        onClick={toggleAddForm}
        className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold rounded-xl bg-accent text-white hover:bg-accent/90 shadow-sm shadow-accent/20 hover:shadow-md hover:shadow-accent/30 transition-all"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
        {showAddForm ? 'Cancel' : '+ Add Provider'}
      </button>

      {showAddForm && (
        <div className="bg-bg-primary rounded-2xl border border-border p-5 space-y-4 animate-fade-in shadow-sm">
          <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-text-tertiary">New Provider</h3>
          <div className="space-y-3">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Provider name"
              className="w-full bg-bg-secondary border border-border rounded-xl px-4 py-2.5 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 transition-all"
            />
            <input
              value={newBaseURL}
              onChange={(e) => setNewBaseURL(e.target.value)}
              placeholder="Base URL (e.g. https://api.example.com/v1)"
              className="w-full bg-bg-secondary border border-border rounded-xl px-4 py-2.5 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 transition-all"
            />
            <input
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder="API Key"
              type="password"
              autoComplete="new-password"
              className="w-full bg-bg-secondary border border-border rounded-xl px-4 py-2.5 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 transition-all"
            />
          </div>
          <div className="flex items-center gap-2.5">
            <button onClick={handleAddProvider} className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-accent text-white hover:bg-accent/90 shadow-sm shadow-accent/20 hover:shadow-md hover:shadow-accent/30 transition-all">Add Provider</button>
            <button onClick={toggleAddForm} className="px-5 py-2.5 text-xs font-semibold rounded-xl bg-bg-tertiary text-text-secondary hover:text-text-primary border border-border hover:border-accent/30 transition-all">Cancel</button>
          </div>
          {testStatus && <p className="text-xs text-accent-success">{testStatus}</p>}
        </div>
      )}

      <div className="space-y-2">
        {providers.map((p) => {
          const hasKey = !!apiKeys[p.id];
          const isExpanded = selectedProvider === p.id;

          return (
            <div key={p.id} className="bg-bg-primary rounded-2xl border border-border overflow-hidden transition-all hover:shadow-md hover:shadow-black/5 [.light_&]:hover:shadow-black/[0.04]">
              <div
                className="flex items-center gap-3 px-4 py-3.5 cursor-pointer hover:bg-bg-tertiary/30 transition-colors"
                onClick={() => setSelectedProvider(isExpanded ? null : p.id)}
              >
                <div className="p-0.5 rounded text-text-tertiary">
                  <svg className={`w-3.5 h-3.5 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                </div>
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${hasKey ? 'bg-accent-success shadow-sm shadow-accent-success/30' : 'bg-text-tertiary'}`} />
                <span className="text-sm font-semibold text-text-primary">{p.name}</span>
                <div className="ml-auto flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <span className="text-[10px] text-text-tertiary">
                    {hasKey ? 'Key set' : 'No key'}
                  </span>
                  <button
                    onClick={() => handleToggleActive(p.id)}
                    disabled={activating[p.id]}
                    className={`px-3 py-1.5 text-[10px] font-bold rounded-lg transition-all ${
                      p.active
                        ? 'bg-bg-tertiary text-text-secondary hover:text-text-primary border border-border hover:border-accent/30'
                        : 'bg-accent/10 text-accent hover:bg-accent/20 hover:shadow-sm hover:shadow-accent/10'
                    }`}
                  >
                    {activating[p.id] ? '...' : p.active ? 'Deactivate' : 'Activate'}
                  </button>
                  {!defaultProviderIds.has(p.id) && (
                    <button
                      onClick={() => { if (confirm(`Remove ${p.name}?`)) removeProvider(p.id); }}
                      className="p-1.5 rounded-lg text-text-tertiary hover:text-accent-danger hover:bg-accent-danger/10 transition-all"
                      title="Remove"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  )}
                </div>
              </div>

              {isExpanded && (
                <div className="px-4 pb-5 space-y-3.5 border-t border-border pt-4 animate-fade-in">
                  <p className="text-[11px] text-text-tertiary font-mono truncate bg-bg-secondary rounded-xl px-3.5 py-2.5 border border-border/50">{p.baseURL}</p>

                  {!hasKey ? (
                    <div className="flex items-center gap-2.5">
                      <input
                        type="password"
                        value={keyInputs[p.id] || ''}
                        onChange={(e) => setKeyInputs((s) => ({ ...s, [p.id]: e.target.value }))}
                        placeholder="Enter API key..."
                        autoComplete="new-password"
                        className="flex-1 bg-bg-secondary border border-border rounded-xl px-3.5 py-2.5 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 transition-all"
                      />
                      <button
                        onClick={() => handleSaveKey(p.id)}
                        disabled={!keyInputs[p.id]?.trim()}
                        className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-accent text-white hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shadow-accent/20 transition-all"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={() => handleTestAndFetch(p.id)}
                        disabled={isLoadingModels[p.id]}
                        className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-bg-tertiary text-text-secondary hover:text-text-primary border border-border hover:border-accent/30 hover:shadow-sm transition-all disabled:opacity-50"
                      >
                        {isLoadingModels[p.id] ? (
                          <span className="flex items-center gap-1.5">
                            <span className="w-3.5 h-3.5 border-2 border-text-tertiary border-t-text-secondary rounded-full animate-spin" />
                            Fetching...
                          </span>
                        ) : 'Fetch Models'}
                      </button>
                      <button
                        onClick={() => handleClearKey(p.id)}
                        className="px-4 py-2.5 text-xs font-semibold rounded-xl text-accent-danger hover:bg-accent-danger/10 border border-transparent hover:border-accent-danger/20 transition-all"
                      >
                        Clear Key
                      </button>
                    </div>
                  )}

                  {fetchErrorsByProvider[p.id] && (
                    <p className="text-xs text-accent-danger flex items-center gap-1.5 p-3 rounded-xl bg-accent-danger/5 border border-accent-danger/15">
                      <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" /></svg>
                      {fetchErrorsByProvider[p.id]}
                    </p>
                  )}
                  {fetchedModelsByProvider[p.id] && (
                    <p className="flex items-center gap-1.5 text-xs text-accent-success p-3 rounded-xl bg-accent-success/5 border border-accent-success/15">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m4.5 12.75 6 6 9-13.5" /></svg>
                      Connected! Found {fetchedModelsByProvider[p.id].length} models
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {providers.length === 0 && !showAddForm && (
          <div className="text-center py-16 text-text-tertiary text-sm border-2 border-dashed border-border rounded-2xl">
            No providers configured yet.
          </div>
        )}
      </div>
    </div>
  );
}

// ----- Models Tab -----
export function ModelsTab({ onDirtyChange }) {
  const [expandedProvider, setExpandedProvider] = useState(null);
  const [searchQueries, setSearchQueries] = useState({});
  const [showEnabledOnly, setShowEnabledOnly] = useState({});
  const [dirtyEnabled, setDirtyEnabled] = useState(null);
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { providers, apiKeys, modelsByProvider, enabledModels, saveModelsEnabled, fetchModelsForProvider, isLoadingModels } = useChatStore();
  const providersWithKeys = providers.filter((p) => !!apiKeys[p.id]);

  const currentEnabled = enabledModels;
  const isDirty = dirtyEnabled !== null && JSON.stringify(dirtyEnabled) !== JSON.stringify(currentEnabled);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    const { providers, apiKeys, fetchModelsForProvider } = useChatStore.getState();
    for (const p of providers) {
      if (apiKeys[p.id]) fetchModelsForProvider(p.id).catch(() => {});
    }
  }, []);

  const handleToggle = async (providerId, modelId) => {
    try {
      await useChatStore.getState().toggleEnabledModel(providerId, modelId);
      const base = dirtyEnabled !== null ? dirtyEnabled : currentEnabled;
      const providerModels = { ...(base[providerId] || {}) };
      if (providerModels[modelId]) delete providerModels[modelId];
      else providerModels[modelId] = true;
      setDirtyEnabled({ ...base, [providerId]: providerModels });
    } catch (e) {
      console.error('Toggle failed:', e);
    }
  };

  const handleSave = async () => {
    if (dirtyEnabled === null) return;
    if (!user) {
      navigate('/auth/login', {
        state: { bg: window.location.pathname, authMessage: 'Sign in to save model settings' },
        replace: true,
      });
      return;
    }
    useChatStore.setState({ enabledModels: dirtyEnabled });
    try {
      await saveModelsEnabled();
      setDirtyEnabled(null);
    } catch (e) {
      console.error('Save failed:', e);
    }
  };

  const handleToggleAll = (providerId, models, enable) => {
    const base = dirtyEnabled !== null ? dirtyEnabled : currentEnabled;
    const providerModels = {};
    if (enable) {
      for (const m of models) providerModels[m.id] = true;
    }
    setDirtyEnabled({ ...base, [providerId]: providerModels });
  };

  const displayEnabled = dirtyEnabled !== null ? dirtyEnabled : currentEnabled;

  return (
    <div className="max-w-xl mx-auto space-y-4">
      {providersWithKeys.length === 0 ? (
        <div className="text-center py-16 text-text-tertiary text-sm border-2 border-dashed border-border rounded-2xl">
          Add API keys in Providers tab to see available models.
        </div>
      ) : (
        providersWithKeys.map((p) => {
          const models = modelsByProvider[p.id] || [];
          const enabled = displayEnabled[p.id] || {};
          const enabledCount = Object.keys(enabled).length;
          const isExpanded = expandedProvider === p.id;
          const searchQuery = searchQueries[p.id] || '';
          const onlyEnabled = showEnabledOnly[p.id] || false;
          const filteredModels = models
            .filter((m) => {
              if (onlyEnabled && !enabled[m.id]) return false;
              if (!searchQuery) return true;
              return (m.name || m.id).toLowerCase().includes(searchQuery.toLowerCase());
            });

          return (
            <div key={p.id} className="bg-bg-primary rounded-2xl border border-border overflow-hidden transition-all hover:shadow-md hover:shadow-black/5 [.light_&]:hover:shadow-black/[0.04]">
              <div
                className="flex items-center gap-3 px-4 py-3.5 cursor-pointer hover:bg-bg-tertiary/30 transition-colors"
                onClick={() => setExpandedProvider(isExpanded ? null : p.id)}
              >
                <div className="p-0.5 rounded text-text-tertiary">
                  <svg className={`w-3.5 h-3.5 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                </div>
                <span className="text-sm font-semibold text-text-primary">{p.name}</span>
                <span className="ml-auto flex items-center gap-2.5" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={async (e) => { e.stopPropagation(); await fetchModelsForProvider(p.id).catch(() => {}); }}
                    disabled={isLoadingModels[p.id]}
                    className="px-3 py-1.5 text-[10px] font-bold rounded-lg bg-bg-tertiary text-text-secondary hover:text-text-primary border border-border hover:border-accent/30 transition-all disabled:opacity-50"
                  >
                    {isLoadingModels[p.id] ? (
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-3 border-2 border-text-tertiary border-t-text-secondary rounded-full animate-spin" />
                        Fetching
                      </span>
                    ) : 'Fetch all Models'}
                  </button>
                  <span className="text-[10px] text-text-tertiary tabular-nums font-mono">{enabledCount}/{models.length} enabled</span>
                </span>
              </div>

              {isExpanded && (
                <div className="border-t border-border px-4 py-4 space-y-3.5 animate-fade-in">
                  <div className="relative">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQueries((s) => ({ ...s, [p.id]: e.target.value }))}
                      placeholder="Search models..."
                      className="w-full bg-bg-secondary border border-border rounded-xl pl-10 pr-4 py-2.5 text-sm text-text-primary placeholder-text-tertiary outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 transition-all"
                    />
                    <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                  </div>

                  {models.length > 0 && (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleToggleAll(p.id, filteredModels, true)}
                          className="px-3 py-1.5 text-[10px] font-bold rounded-lg bg-accent/10 text-accent hover:bg-accent/20 border border-accent/20 transition-all"
                        >
                          Enable all
                        </button>
                        <button
                          onClick={() => handleToggleAll(p.id, filteredModels, false)}
                          className="px-3 py-1.5 text-[10px] font-bold rounded-lg bg-bg-tertiary text-text-secondary hover:text-text-primary border border-border transition-all"
                        >
                          Disable all
                        </button>
                      </div>
                      <span className="flex items-center gap-2">
                        <span className="text-[10px] font-medium text-text-secondary">{onlyEnabled ? 'Showing enabled' : 'Showing all'}</span>
                        <button
                          onClick={() => setShowEnabledOnly((s) => ({ ...s, [p.id]: !s[p.id] }))}
                          title={onlyEnabled ? 'Showing enabled only' : 'Show all models'}
                          className={`relative w-11 h-6 rounded-full transition-all duration-200 shrink-0 ${onlyEnabled ? 'bg-accent shadow-sm shadow-accent/30' : 'bg-bg-tertiary'}`}
                        >
                          <span className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow-md transition-transform duration-200 ease-out ${onlyEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                        </button>
                      </span>
                    </div>
                  )}

                  {filteredModels.length === 0 ? (
                    <div className="text-center py-8 text-text-tertiary text-xs">
                      {models.length === 0 ? 'No models loaded. Fetch models first.' : 'No models match your search.'}
                    </div>
                  ) : (
                    <div className="space-y-0.5 max-h-64 overflow-y-auto pr-1">
                      {filteredModels.map((m) => {
                        const isOn = !!enabled[m.id];
                        return (
                          <div
                            key={m.id}
                            className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-bg-secondary/80 transition-colors group cursor-pointer border border-transparent hover:border-border/50"
                            onClick={() => handleToggle(p.id, m.id)}
                          >
                            <button
                              onClick={(e) => { e.stopPropagation(); handleToggle(p.id, m.id); }}
                              className={`relative w-11 h-6 rounded-full transition-all duration-200 shrink-0 ${isOn ? 'bg-accent shadow-sm shadow-accent/30' : 'bg-bg-tertiary'}`}
                            >
                              <span className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow-md transition-transform duration-200 ease-out ${isOn ? 'translate-x-5' : 'translate-x-0'}`} />
                            </button>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${m.speed === 'fast' ? 'bg-accent-success shadow-sm shadow-accent-success/30' : m.speed === 'medium' ? 'bg-accent-warning shadow-sm shadow-accent-warning/30' : 'bg-accent shadow-sm shadow-accent/30'}`} />
                            <span className="flex-1 text-sm text-text-primary truncate font-medium">{m.name || m.id}</span>
                            <span className="text-[10px] text-text-tertiary tabular-nums font-mono">{m.context ? `${Math.round(m.context / 1000)}K` : ''}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}

      {/* Floating save button when dirty */}
      {isDirty && (
        <div className="sticky bottom-0 flex justify-center pb-2">
          <button
            onClick={handleSave}
            className="flex items-center gap-2 px-6 py-3 text-xs font-bold rounded-2xl bg-accent text-white shadow-lg shadow-accent/25 hover:bg-accent/90 hover:shadow-xl hover:shadow-accent/35 transition-all animate-fade-in-up"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m4.5 12.75 6 6 9-13.5" /></svg>
            Save Changes
          </button>
        </div>
      )}
    </div>
  );
}

// ----- API Logs Tab -----
export function LogsTab({ refreshTrigger }) {
  const [logs, setLogs] = useState([]);
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    getLogs(100).then(setLogs);
  }, [refreshTrigger]);

  useEffect(() => {
    const interval = setInterval(() => getLogs(100).then(setLogs), 3000);
    return () => clearInterval(interval);
  }, []);

  const formatTime = (ts) => {
    const d = new Date(ts);
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const statusColor = (status) => {
    switch (status) {
      case 'success': return 'text-accent-success';
      case 'error': return 'text-accent-danger';
      case 'pending': return 'text-accent-warning';
      case 'aborted': return 'text-text-tertiary';
      default: return 'text-text-secondary';
    }
  };

  const statusBg = (status) => {
    switch (status) {
      case 'success': return 'bg-accent-success/10';
      case 'error': return 'bg-accent-danger/10';
      case 'pending': return 'bg-accent-warning/10';
      case 'aborted': return 'bg-bg-tertiary';
      default: return 'bg-bg-tertiary';
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-1">
      {logs.length === 0 && (
        <div className="text-center py-20 text-text-tertiary text-sm border-2 border-dashed border-border rounded-2xl">
          No API calls logged yet
        </div>
      )}
      {logs.map((log) => (
        <div key={log.id}>
          <div
            className="flex items-center gap-3 px-4 py-3 rounded-2xl cursor-pointer hover:bg-bg-primary hover:shadow-sm transition-all"
            onClick={() => setExpanded(expanded === log.id ? null : log.id)}
          >
            <span className={`px-2.5 py-1 text-[10px] font-mono font-bold uppercase rounded-lg ${statusColor(log.status)} ${statusBg(log.status)}`}>
              {log.status}
            </span>
            <span className="text-sm font-mono text-text-secondary flex-1 truncate">
              {log.provider}/{log.model}
            </span>
            <span className="text-[10px] text-text-tertiary font-mono tabular-nums">{formatTime(log.timestamp)}</span>
            {log.duration != null && (
              <span className="text-[10px] text-text-tertiary font-mono tabular-nums min-w-[5ch] text-right">{log.duration}ms</span>
            )}
            <svg className={`w-3.5 h-3.5 text-text-tertiary transition-transform duration-200 shrink-0 ${expanded === log.id ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
          </div>
          {expanded === log.id && (
            <div className="px-4 pb-4 space-y-2.5 animate-fade-in">
              {log.request?.messages?.length > 0 && (
                <div className="bg-bg-primary rounded-2xl p-4 border border-border shadow-sm">
                  <div className="flex items-center gap-2 text-[10px] font-bold text-text-tertiary uppercase tracking-[0.08em] mb-3">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" /></svg>
                    Request
                  </div>
                  {log.request.messages.map((m, i) => (
                    <div key={i} className="text-xs font-mono text-text-secondary mb-1.5 leading-relaxed">
                      <span className="text-accent font-bold">&lt;{m.role}&gt;</span> {m.content}
                    </div>
                  ))}
                  <div className="text-[10px] text-text-tertiary mt-3 pt-3 border-t border-border/50 flex items-center gap-3">
                    <span>temp: {log.request.temperature}</span>
                    <span>max_tokens: {log.request.max_tokens}</span>
                  </div>
                </div>
              )}
              {log.response && (
                <div className="bg-bg-primary rounded-2xl p-4 border border-border shadow-sm">
                  <div className="flex items-center gap-2 text-[10px] font-bold text-text-tertiary uppercase tracking-[0.08em] mb-3">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    Response
                  </div>
                  <pre className="text-xs font-mono text-text-secondary whitespace-pre-wrap overflow-y-auto max-h-[50vh] leading-relaxed">{log.response}</pre>
                </div>
              )}
              {log.error && (
                <div className="bg-bg-primary rounded-2xl p-4 border border-accent-danger/20 shadow-sm">
                  <div className="flex items-center gap-2 text-[10px] font-bold text-accent-danger uppercase tracking-[0.08em] mb-3">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" /></svg>
                    Error
                  </div>
                  <pre className="text-xs font-mono text-accent-danger whitespace-pre-wrap leading-relaxed">{log.error}</pre>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
