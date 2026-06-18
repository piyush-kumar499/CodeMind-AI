import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUiStore } from '../store/uiStore';
import { useChatStore } from '../store/chatStore';

export default function CommandPalette() {
  const navigate = useNavigate();
  const open = useUiStore((s) => s.commandPaletteOpen);
  const toggleCommandPalette = useUiStore((s) => s.toggleCommandPalette);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const signalNewChat = useUiStore((s) => s.signalNewChat);
  const { chats, newChat, selectChat, currentModel, setCurrentModel, modelsByProvider, enabledModels, currentProvider, setCurrentProvider } = useChatStore();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);

  const actions = useMemo(() => [
    { id: 'new-chat', label: 'New Chat', shortcut: 'Ctrl+N', icon: 'M12 4v16m8-8H4' },
    { id: 'settings', label: 'Open Settings', shortcut: 'Ctrl+,', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z' },
    { id: 'api', label: 'API Providers', shortcut: '', icon: 'M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z' },
    { id: 'models', label: 'Model Manager', shortcut: '', icon: 'M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z' },
    { id: 'sidebar', label: 'Toggle Sidebar', shortcut: 'Ctrl+/', icon: 'M4 6h16M4 12h16M4 18h16' },
    { id: 'export', label: 'Export Chat', shortcut: 'Ctrl+E', icon: 'M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
  ], []);
  const handleAction = useCallback((id) => {
    switch (id) {
      case 'new-chat': newChat(); signalNewChat(); navigate('/new'); toggleCommandPalette(); break;
      case 'settings': navigate('/settings'); toggleCommandPalette(); break;
      case 'api': navigate('/settings'); setTimeout(() => window.dispatchEvent(new CustomEvent('opencode:tab', { detail: 'providers' })), 50); toggleCommandPalette(); break;
      case 'models': navigate('/settings'); setTimeout(() => window.dispatchEvent(new CustomEvent('opencode:tab', { detail: 'models' })), 50); toggleCommandPalette(); break;
      case 'sidebar': toggleSidebar(); toggleCommandPalette(); break;
      case 'export': toggleCommandPalette(); break;
    }
  }, [newChat, signalNewChat, navigate, toggleCommandPalette, toggleSidebar]);

  const recentChats = useMemo(() => (chats || []).slice(0, 5), [chats]);

  const enabledSet = useMemo(() => {
    const set = {};
    for (const [, enabled] of Object.entries(enabledModels)) {
      for (const mid of Object.keys(enabled)) set[mid] = true;
    }
    return set;
  }, [enabledModels]);

  const models = useMemo(() => Object.values(modelsByProvider).flat().filter((m) => enabledSet[m.id]), [modelsByProvider, enabledSet]);

  const filteredActions = useMemo(() => actions.filter((a) => a.label.toLowerCase().includes(query.toLowerCase())), [actions, query]);
  const filteredChats = useMemo(() => recentChats.filter((c) => (c.title || '').toLowerCase().includes(query.toLowerCase())), [recentChats, query]);
  const filteredModels = useMemo(() => query ? models.filter((m) => m.name.toLowerCase().includes(query.toLowerCase()) || m.id.toLowerCase().includes(query.toLowerCase())) : [], [models, query]);

  const sections = useMemo(() => {
    const result = [];
    if (filteredActions.length) result.push({ type: 'actions', label: 'Actions', items: filteredActions.map((a) => ({ type: 'action', ...a })) });
    if (filteredChats.length) result.push({ type: 'chats', label: 'Recent Chats', items: filteredChats.map((c) => ({ type: 'chat', ...c })) });
    if (filteredModels.length) result.push({ type: 'models', label: 'Models', items: filteredModels.map((m) => ({ type: 'model', ...m })) });
    return result;
  }, [filteredActions, filteredChats, filteredModels]);

  const allItems = useMemo(() => sections.flatMap((s) => s.items), [sections]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIndex((i) => Math.min(i + 1, allItems.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIndex((i) => Math.max(i - 1, 0)); }
    if (e.key === 'Enter' && allItems[selectedIndex]) {
      const item = allItems[selectedIndex];
      if (item.type === 'action') handleAction(item.id);
      if (item.type === 'chat') { navigate('/chat/' + item.id); toggleCommandPalette(); }
      if (item.type === 'model') {
        for (const [pid, mList] of Object.entries(modelsByProvider)) {
          if (mList.some((m) => m.id === item.id)) { setCurrentProvider(pid); break; }
        }
        setCurrentModel(item.id);
        toggleCommandPalette();
      }
    }
    if (e.key === 'Escape') toggleCommandPalette();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh]">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={toggleCommandPalette} />
      <div className="relative w-full max-w-[580px] bg-bg-secondary border border-border/80 rounded-2xl shadow-2xl shadow-black/25 overflow-hidden animate-fade-in-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-5 py-4 border-b border-border">
          <svg className="w-4 h-4 text-text-tertiary shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search chats, actions, models..."
            className="flex-1 bg-transparent text-sm text-text-primary outline-none placeholder-text-tertiary"
          />
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-text-tertiary bg-bg-tertiary rounded-md border border-border">ESC</kbd>
        </div>
        {allItems.length > 0 ? (
          <div className="max-h-80 overflow-y-auto py-2 px-2 space-y-1">
            {sections.map((section) => (
              <div key={section.type}>
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-text-tertiary">{section.label}</div>
                {section.items.map((item, localIdx) => {
                  const globalIdx = allItems.indexOf(item);
                  return (
                    <button
                      key={`${item.type}-${item.id}`}
                      onClick={() => {
                        if (item.type === 'action') { handleAction(item.id); return; }
                        if (item.type === 'chat') { navigate('/chat/' + item.id); toggleCommandPalette(); return; }
                        if (item.type === 'model') {
                          for (const [pid, mList] of Object.entries(modelsByProvider)) {
                            if (mList.some((m) => m.id === item.id)) { setCurrentProvider(pid); break; }
                          }
                          setCurrentModel(item.id);
                          toggleCommandPalette();
                        }
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-all ${
                        globalIdx === selectedIndex
                          ? 'bg-accent/10 text-accent shadow-sm shadow-accent/5'
                          : 'text-text-secondary hover:bg-bg-tertiary/80 hover:text-text-primary'
                      }`}
                    >
                      {item.type === 'action' && (
                        <div className="p-1 rounded-lg bg-bg-tertiary/80 text-text-tertiary group-hover:text-text-secondary transition-colors">
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} /></svg>
                        </div>
                      )}
                      {item.type === 'chat' && (
                        <div className="p-1 rounded-lg bg-bg-tertiary/80 text-text-tertiary">
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
                        </div>
                      )}
                      {item.type === 'model' && (
                        <span className={`w-2 h-2 rounded-full shrink-0 shadow-sm ${
                          item.speed === 'fast' ? 'bg-accent-success shadow-accent-success/30' :
                          item.speed === 'medium' ? 'bg-accent-warning shadow-accent-warning/30' :
                          'bg-accent shadow-accent/30'
                        }`} />
                      )}
                      <span className="flex-1 text-left truncate">{item.label || item.name || item.title}</span>
                      {item.type === 'action' && item.shortcut && (
                        <kbd className="text-[10px] font-mono text-text-tertiary bg-bg-tertiary px-1.5 py-0.5 rounded-md border border-border/50">{item.shortcut}</kbd>
                      )}
                      {item.type === 'model' && item.context && (
                        <span className="text-[10px] text-text-tertiary font-mono tabular-nums">{Math.round(item.context / 1000)}K</span>
                      )}
                      {globalIdx === selectedIndex && (
                        <svg className="w-3.5 h-3.5 text-accent shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m9 12.75 3 3m0 0 3-3m-3 3v-7.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        ) : (
          <div className="px-3 py-10 text-center text-text-tertiary text-sm border-2 border-dashed border-border/50 mx-4 my-3 rounded-xl">
            No results found
          </div>
        )}
      </div>
    </div>
  );
}
