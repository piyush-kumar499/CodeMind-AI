import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { GeneralTab, ProvidersTab, ModelsTab, LogsTab } from './SettingsHub';
import { clearLogs } from '../lib/logger';

const TABS = [
  { id: 'general', label: 'General', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z' },
  { id: 'providers', label: 'API Providers', icon: 'M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z' },
  { id: 'models', label: 'Models', icon: 'M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z' },
  { id: 'logs', label: 'API Logs', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
];

const TAB_TITLES = {
  general: 'General Settings',
  providers: 'API Providers',
  models: 'Model Manager',
  logs: 'API Logs',
};

export default function SettingsPage({ tab, onClose, onDirtyChange }) {
  const navigate = useNavigate();
  const validTab = TABS.find((t) => t.id === tab) ? tab : 'general';
  const [modelsDirty, setModelsDirty] = useState(false);
  const [showAddProvider, setShowAddProvider] = useState(false);
  const [logRefreshKey, setLogRefreshKey] = useState(0);

  useEffect(() => {
    onDirtyChange?.(modelsDirty);
  }, [modelsDirty, onDirtyChange]);

  useEffect(() => {
    if (!TABS.find((t) => t.id === tab)) {
      navigate('/settings/general', { replace: true });
    }
  }, [tab, navigate]);

  useEffect(() => {
    if (!modelsDirty) return;
    const handler = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [modelsDirty]);

  const handleTabClick = useCallback((tabId) => {
    if (modelsDirty && validTab === 'models' && tabId !== 'models') {
      if (!window.confirm('You have unsaved changes in Model Manager. Discard changes?')) return;
    }
    navigate('/settings/' + tabId, { replace: true });
  }, [modelsDirty, validTab, navigate]);

  const handleClose = useCallback(() => {
    if (modelsDirty) {
      if (!window.confirm('You have unsaved changes in Model Manager. Discard changes?')) return;
    }
    onClose?.();
  }, [modelsDirty, onClose]);

  const handleClearLogs = useCallback(async () => {
    await clearLogs();
    setLogRefreshKey(k => k + 1);
  }, []);

  return (
    <div className="flex flex-col md:flex-row w-full h-full overflow-hidden">
      {/* Mobile: horizontal tab bar */}
      <div className="md:hidden flex items-center gap-1 px-2 py-2 border-b border-border bg-bg-primary overflow-x-auto shrink-0">
        <button onClick={handleClose} className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-tertiary transition-colors shrink-0">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
        </button>
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => handleTabClick(t.id)}
            className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg text-sm whitespace-nowrap transition-all ${
              validTab === t.id ? 'bg-accent/10 text-accent font-medium' : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'
            }`}
          >
            <svg className={`w-4 h-4 shrink-0 ${validTab === t.id ? 'text-accent' : 'text-text-tertiary'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={t.icon} /></svg>
            {t.label}
          </button>
        ))}
        <div className="flex-1 min-w-[4px]" />
        {validTab === 'logs' && (
          <button onClick={handleClearLogs} className="shrink-0 px-3 py-2 rounded-lg text-sm text-text-secondary hover:bg-bg-tertiary transition-colors">
            Clear
          </button>
        )}
      </div>

      {/* Desktop: sidebar tabs */}
      <div className="hidden md:flex w-56 min-w-[14rem] bg-bg-primary rounded-l-2xl border-r border-border p-3 space-y-1 flex-col overflow-y-auto">
        <div className="px-3 py-3 text-xs font-bold text-text-tertiary uppercase tracking-[0.12em]">Settings</div>
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => handleTabClick(t.id)}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all ${
              validTab === t.id ? 'bg-accent/10 text-accent font-medium shadow-sm shadow-accent/5' : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'
            }`}
          >
            <svg className={`w-4 h-4 shrink-0 transition-colors ${validTab === t.id ? 'text-accent' : 'text-text-tertiary'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={t.icon} /></svg>
            {t.label}
          </button>
        ))}
        <div className="flex-1" />
        <button onClick={handleClose} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-text-tertiary hover:bg-bg-tertiary hover:text-text-secondary transition-colors">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          Close
        </button>
      </div>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden md:rounded-r-2xl">
        <div className="hidden md:flex items-center justify-between px-6 py-4 border-b border-border bg-bg-secondary/60 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-text-primary">
              {TAB_TITLES[validTab] || 'Settings'}
            </h2>
          </div>
          {validTab === 'logs' && (
            <button
              onClick={handleClearLogs}
              className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-bg-tertiary text-text-secondary hover:text-text-primary hover:bg-bg-tertiary/70 border border-border transition-colors"
            >
              Clear All
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4 md:py-6">
          {validTab === 'general' && <GeneralTab />}
          {validTab === 'providers' && (
            <ProvidersTab
              showAddForm={showAddProvider}
              onToggleAddForm={() => setShowAddProvider(v => !v)}
            />
          )}
          {validTab === 'models' && <ModelsTab onDirtyChange={setModelsDirty} />}
          {validTab === 'logs' && <LogsTab refreshTrigger={logRefreshKey} />}
        </div>
      </div>
    </div>
  );
}
