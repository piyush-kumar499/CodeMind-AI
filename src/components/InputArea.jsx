import { useState, useRef, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useChatStore, getVisibleMessages, PLATFORM_PROVIDERS, isPlatformModel, getPlatformProviderForModel } from '../store/chatStore';
import { useAuthStore } from '../store/authStore';
import { useUiStore } from '../store/uiStore';

import { sendChatCompletion } from '../lib/api';
import { generateId } from '../lib/utils';
import { saveProvider as dsSaveProvider } from '../lib/dataService';


const COMMANDS = [
  { key: '/fix', desc: 'Fix bugs in the code' },
  { key: '/explain', desc: 'Explain this code' },
  { key: '/refactor', desc: 'Refactor for better design' },
  { key: '/test', desc: 'Write unit tests' },
  { key: '/docs', desc: 'Generate documentation' },
  { key: '/optimize', desc: 'Optimize for performance' },
  { key: '/convert', desc: 'Convert to another language' },
];

export default function InputArea({ onTyping, centered }) {
  const readOnly = useChatStore((s) => s.readOnly);

  const [input, setInput] = useState('');
  const [showCommands, setShowCommands] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(true);
  const [commandFilter, setCommandFilter] = useState('');
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [atMaxHeight, setAtMaxHeight] = useState(false);
  const [modelSelectOpen, setModelSelectOpen] = useState(false);
  const textareaRef = useRef(null);
  const expandedTextareaRef = useRef(null);
  const commandsRef = useRef(null);
  const modelSelectRef = useRef(null);
  const abortRef = useRef(null);
  const fileInputRef = useRef(null);
  const isNewChatRef = useRef(false);

  const currentChatId = useChatStore((s) => s.currentChatId);
  const addMessage = useChatStore((s) => s.addMessage);
  const updateMessage = useChatStore((s) => s.updateMessage);
  const renameChat = useChatStore((s) => s.renameChat);
  const currentModel = useChatStore((s) => s.currentModel);
  const currentProvider = useChatStore((s) => s.currentProvider);
  const setCurrentModel = useChatStore((s) => s.setCurrentModel);
  const setCurrentProvider = useChatStore((s) => s.setCurrentProvider);
  const providers = useChatStore((s) => s.providers);
  const modelsByProvider = useChatStore((s) => s.modelsByProvider);
  const enabledModels = useChatStore((s) => s.enabledModels);
  const apiKeys = useChatStore((s) => s.apiKeys);
  const addProvider = useChatStore((s) => s.addProvider);
  const updateApiKey = useChatStore((s) => s.updateApiKey);
  const fetchModelsForProvider = useChatStore((s) => s.fetchModelsForProvider);
  const toggleProviderActive = useChatStore((s) => s.toggleProviderActive);
  const streaming = useUiStore((s) => s.streaming);
  const setStreaming = useUiStore((s) => s.setStreaming);
  const setAbortController = useUiStore((s) => s.setAbortController);
  const abortController = useUiStore((s) => s.abortController);
  const pendingSuggestion = useUiStore((s) => s.pendingSuggestion);
  const clearPendingSuggestion = useUiStore((s) => s.clearPendingSuggestion);
  const navigate = useNavigate();
  const authStep = useAuthStore((s) => s.authStep);
  const checkUserStatus = useAuthStore((s) => s.checkUserStatus);
  const logout = useAuthStore((s) => s.logout);
  const newChatSignal = useUiStore((s) => s.newChatSignal);
  const [searchQuery, setSearchQuery] = useState('');
  const [showProviderModal, setShowProviderModal] = useState(false);
  const [providerStep, setProviderStep] = useState('form');
  const [formName, setFormName] = useState('');
  const [formBaseURL, setFormBaseURL] = useState('');
  const [formKey, setFormKey] = useState('');
  const [formStatus, setFormStatus] = useState('');
  const [formAdding, setFormAdding] = useState(false);
  const [addedProviderId, setAddedProviderId] = useState(null);
  const [modelToggles, setModelToggles] = useState({});
  const [fetchLoading, setFetchLoading] = useState(false);

  useEffect(() => {
    const handleClick = (e) => {
      if (commandsRef.current && !commandsRef.current.contains(e.target)) setShowCommands(false);
      if (modelSelectRef.current && !modelSelectRef.current.contains(e.target)) setModelSelectOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    setInput('');
    setShowShortcuts(true);
    setError('');
    setExpanded(false);
  }, [newChatSignal]);

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
      const ctrl = useUiStore.getState().abortController;
      if (ctrl) ctrl.abort();
    };
  }, []);

  // Reset model selection on logout / session expire
  useEffect(() => {
    if (authStep === 'unauthenticated') {
      setCurrentModel(null);
      setCurrentProvider(null);
    }
  }, [authStep, setCurrentModel, setCurrentProvider]);

  // Auto-switch away from stale models (provider deactivated, key removed, model disabled)
  // or reset to null if no valid model exists at all
  useEffect(() => {
    // Platform models are always valid — skip stale check
    if (isPlatformModel(currentModel) && currentProvider) return;

    if (!currentModel) {
      // Set default to first platform model if available and authenticated
      const authStep = useAuthStore.getState().authStep;
      if (authStep === 'authenticated' && PLATFORM_PROVIDERS.length > 0) {
        const first = PLATFORM_PROVIDERS[0];
        if (first.models.length > 0) {
          setCurrentProvider(first.id);
          setCurrentModel(first.models[0].id);
          return;
        }
      }
      return;
    }
    const provider = providers.find((p) => p.id === currentProvider);
    const valid = provider?.active && !!apiKeys[currentProvider] && !!enabledModels[currentProvider]?.[currentModel];
    if (valid) return;
    const validProviders = providers
      .filter((p) => p.active && !!apiKeys[p.id])
      .filter((p) => (modelsByProvider[p.id] || []).some((m) => !!enabledModels[p.id]?.[m.id]));
    const validProvider = validProviders[0];
    if (!validProvider) {
      if (currentModel !== null || currentProvider !== null) {
        setCurrentProvider(null);
        setCurrentModel(null);
      }
      return;
    }
    const firstModel = (modelsByProvider[validProvider.id] || []).find((m) => !!enabledModels[validProvider.id]?.[m.id]);
    if (firstModel && (firstModel.id !== currentModel || validProvider.id !== currentProvider)) {
      setCurrentProvider(validProvider.id);
      setCurrentModel(firstModel.id);
    }
  }, [providers, apiKeys, enabledModels, modelsByProvider, currentModel, currentProvider, setCurrentModel, setCurrentProvider]);

  const handleAddProviderInModal = async () => {
    if (!formName || !formBaseURL || !formKey) return;
    setFormStatus('');
    setFormAdding(true);
    const id = formName.toLowerCase().replace(/[^a-z0-9]/g, '-');
    const existing = providers.find((p) => p.id === id);
    if (existing) { setFormStatus('Provider ID already exists'); setFormAdding(false); return; }
    try {
      await addProvider({ id, name: formName, baseURL: formBaseURL.replace(/\/$/, '') });
      await updateApiKey(id, formKey);
      await toggleProviderActive(id);
      setAddedProviderId(id);
      setProviderStep('models');
      setFormStatus('');
      setFormAdding(false);
      setFetchLoading(true);
      const models = await fetchModelsForProvider(id);
      if (models) {
        const toggles = {};
        for (const m of models) toggles[m.id] = false;
        setModelToggles(toggles);
      }
    } catch (e) {
      setFormStatus(e.message || 'Failed to add provider');
      setFormAdding(false);
    }
    setFetchLoading(false);
  };

  const handleDone = async () => {
    if (!addedProviderId) return;
    const user = useAuthStore.getState().user;
    if (user) {
      const provider = providers.find((p) => p.id === addedProviderId);
      if (provider) {
        const enabled = Object.keys(modelToggles).filter((id) => modelToggles[id]);
        const allModels = useChatStore.getState().modelsByProvider[addedProviderId] || [];
        const saveModels = allModels.length
          ? allModels.map((m) => ({ ...m, enabled: !!modelToggles[m.id] }))
          : enabled.map((id) => ({ id, name: id, enabled: true }));
        try {
          await dsSaveProvider(user.id, { ...provider, models: saveModels });
          useChatStore.setState((s) => ({
            enabledModels: { ...s.enabledModels, [addedProviderId]: Object.fromEntries(enabled.map((id) => [id, true])) },
            modelsByProvider: {
              ...s.modelsByProvider,
              [addedProviderId]: (s.modelsByProvider[addedProviderId] || []).map((m) => ({ ...m, enabled: enabled.includes(m.id) })),
            },
          }));
        } catch (e) { console.error('Failed to save models:', e); }
      }
    }
    closeProviderModal();
  };

  const closeProviderModal = () => {
    setShowProviderModal(false);
    setProviderStep('form');
    setFormName('');
    setFormBaseURL('');
    setFormKey('');
    setFormStatus('');
    setAddedProviderId(null);
    setModelToggles({});
    setFetchLoading(false);
  };

  const handleSendRef = useRef(null);

  // Watch for suggestion clicks from EmptyState
  useEffect(() => {
    if (pendingSuggestion) {
      const text = pendingSuggestion;
      clearPendingSuggestion();
      setInput(text);
      try { localStorage.setItem('codemind-suggestions-dismissed', '1'); } catch {}
      setTimeout(() => {
        handleSendRef.current?.();
      }, 0);
    }
  }, [pendingSuggestion, clearPendingSuggestion]);

  // Auto-resize the main textarea + track if content overflows
  useEffect(() => {
    const el = textareaRef.current;
    if (!el || expanded) return;
    el.style.height = 'auto';
    const maxHeight = 180;
    const newHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${newHeight}px`;
    setAtMaxHeight(el.scrollHeight > maxHeight);
  }, [input, expanded]);

  // Focus expanded textarea when opened
  useEffect(() => {
    if (expanded && expandedTextareaRef.current) {
      expandedTextareaRef.current.focus();
    }
  }, [expanded]);

  // Close expanded on Escape
  useEffect(() => {
    if (!expanded) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [expanded]);

  const handlePaste = useCallback((e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        e.preventDefault();
        const file = items[i].getAsFile();
        const name = file?.name || 'image';
        setError(`Cannot read "${name}" (this model does not support image input).`);
        return;
      }
    }
  }, []);

  const handleSend = useCallback(async () => {
    if (!input.trim() || input.length > 4000 || streaming || !currentModel) return;

    // Require authentication to send messages
    if (authStep !== 'authenticated') {
      navigate('/auth/login', { state: { bg: window.location.pathname } });
      return;
    }

    // Validate user still exists and is not banned before sending
    const status = await checkUserStatus();
    if (!status.valid) {
      logout();
      setError(status.banned ? 'Your account has been suspended.' : 'Your account is no longer active.');
      return;
    }

    setError('');
    onTyping?.();

    const pathname = window.location.pathname;
    const isNewSession = pathname === '/' || pathname === '/new';
    let chatId = isNewSession ? null : currentChatId;
    if (!chatId) {
      isNewChatRef.current = true;
      chatId = generateId();
      const now = new Date().toISOString();
      const chat = { id: chatId, title: 'New Chat', createdAt: now, updatedAt: now };
      useChatStore.setState((s) => ({ currentChatId: chatId, chats: [chat, ...s.chats], messages: [] }));
      navigate('/chat/' + chatId);
    }

    const userMsg = { role: 'user', content: input.trim(), chatId };
    await addMessage(userMsg);
    setInput('');
    setShowCommands(false);
    setExpanded(false);
    setShowShortcuts(true);

    setStreaming(true);
    const aiMsg = await addMessage({ role: 'assistant', content: '', chatId });

    const allMessages = getVisibleMessages(useChatStore.getState().messages)
      .filter((m) => m.id !== aiMsg.id)
      .map((m) => ({ role: m.role, content: m.content }));

    const continueAIMsgId = aiMsg.id;
    let continuationMessages = allMessages;
    let continueCount = 0;
    const MAX_CONTINUES = 5;

    const handleToken = (token) => {
      const current = useChatStore.getState().messages.find((m) => m.id === continueAIMsgId);
      const updated = (current?.content || '') + token;
      updateMessage(continueAIMsgId, { content: updated });
    };

    const handleDone = (finishReason) => {
      if (finishReason === 'length' && continueCount < MAX_CONTINUES) {
        continueCount++;
        const currentContent = useChatStore.getState().messages.find(m => m.id === continueAIMsgId)?.content || '';
        continuationMessages = [
          ...continuationMessages,
          { role: 'assistant', content: currentContent },
          { role: 'user', content: 'Continue. Pick up exactly where you left off — do not repeat what was already written.' }
        ];
        abortRef.current = new AbortController();
        useUiStore.getState().setAbortController(abortRef.current);
        sendChatCompletion({
          messages: continuationMessages,
          signal: abortRef.current.signal,
          onToken: handleToken,
          onDone: handleDone,
          onError: (err) => {
            setError(err);
            updateMessage(continueAIMsgId, { content: `\n\n⚠️ **Error:** ${err}` });
            setStreaming(false);
          },
        });
      } else {
        setStreaming(false);
        if (isNewChatRef.current) {
          isNewChatRef.current = false;
          const aiContent = useChatStore.getState().messages.find(m => m.id === continueAIMsgId)?.content;
          if (aiContent) {
            const title = aiContent.trim().slice(0, 60).replace(/\n/g, ' ') || 'New Chat';
            renameChat(chatId, title);
          }
        }
      }
    };

    abortRef.current = new AbortController();
    useUiStore.getState().setAbortController(abortRef.current);
    sendChatCompletion({
      messages: allMessages,
      signal: abortRef.current.signal,
      onToken: handleToken,
      onDone: handleDone,
      onError: (err) => {
        setError(err);
        updateMessage(continueAIMsgId, { content: `\n\n⚠️ **Error:** ${err}` });
        setStreaming(false);
      },
    });
  }, [input, streaming, currentChatId, addMessage, updateMessage, setStreaming, renameChat, authStep, currentModel, checkUserStatus, logout]);
  handleSendRef.current = handleSend;

  const handleStop = () => {
    if (abortRef.current) abortRef.current.abort();
    const ctrl = useUiStore.getState().abortController;
    if (ctrl && ctrl !== abortRef.current) ctrl.abort();
    setStreaming(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
    if (e.key === 'Escape') {
      setShowCommands(false);
      if (streaming) handleStop();
    }
  };

  const handleExpandedKeyDown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSend();
    }
    if (e.key === 'Escape') {
      setExpanded(false);
    }
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setInput(val);
    setShowShortcuts(val === '');
    onTyping?.();
    if (val.startsWith('/')) {
      setShowCommands(true);
      setCommandFilter(val.slice(1));
    } else {
      setShowCommands(false);
    }
  };

  const handleCommandSelect = (cmd) => {
    setInput(cmd.key + ' ');
    setShowCommands(false);
    textareaRef.current?.focus();
  };

  const filteredCommands = COMMANDS.filter((c) => c.key.includes(commandFilter.toLowerCase()));

  if (readOnly) return null;

  return (
    <>
      {/* Normal input bar */}
      <div>
        <div className="mx-auto max-md:px-2 md:px-4" style={{ maxWidth: '795px', padding: centered ? '0' : undefined }}>
          {error && (
            <div className="flex items-center gap-2 px-3 py-1.5 mt-1 rounded-lg bg-accent-danger/10 border border-accent-danger/20 text-accent-danger text-[11px]">
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              <span className="flex-1">{error}</span>
              <button onClick={() => setError('')} className="p-0.5 rounded hover:bg-accent-danger/20">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
          )}
          {input.length >= 4000 && (
            <div className="flex items-center gap-2 px-3 py-1.5 mt-1 rounded-lg bg-accent-warning/10 border border-accent-warning/20 text-accent-warning text-[11px]">
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg>
              <span className="flex-1">Character limit reached (4000). Send is disabled.</span>
            </div>
          )}

          {/* Slash commands dropdown */}
          {showCommands && (
            <div ref={commandsRef} className="relative">
              <div className="absolute bottom-full left-0 right-0 mb-1 bg-bg-secondary border border-border rounded-xl shadow-2xl overflow-hidden">
                <div className="p-1">
                  {filteredCommands.map((cmd) => (
                    <button
                      key={cmd.key}
                      onClick={() => handleCommandSelect(cmd)}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors"
                    >
                      <span className="font-mono text-accent text-[11px]">{cmd.key}</span>
                      <span className="text-text-tertiary">{cmd.desc}</span>
                    </button>
                  ))}
                  {filteredCommands.length === 0 && (
                    <div className="px-2 py-3 text-xs text-text-tertiary text-center">No commands found</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Composer */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file && file.type.startsWith('image/')) {
                  setError(`Cannot read "${file.name}" (this model does not support image input).`);
                }
                e.target.value = '';
              }}
            />
            <div className={`bg-[#ffffff] dark:bg-[#ffffff] border-[1.5px] border-[#e5e5e5] dark:border-[#e5e5e5] rounded-3xl md:px-4 px-3 pt-[14px] pb-3 flex flex-col transition-all focus-within:border-[#d0d0d0] dark:focus-within:border-[#d0d0d0] focus-within:shadow-[0_2px_12px_rgba(0,0,0,0.07)] dark:focus-within:shadow-[0_2px_12px_rgba(0,0,0,0.2)] ${centered ? 'max-w-[720px] mx-auto px-4 md:px-6 pt-4 md:pt-5 pb-4' : ''}`}>
              <textarea
                ref={textareaRef}
                rows={centered ? 3 : 1}
                value={input}
                onChange={(e) => { handleInputChange(e); }}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                placeholder={
                  streaming
                    ? 'AI is generating...'
                    : "Message CodeMind..."
                }
                className={`w-full block bg-transparent text-[15px] max-md:text-[14px] text-text-primary placeholder-[#aaaaaa] outline-none resize-none overflow-y-hidden disabled:opacity-50 leading-[1.6] m-0 mb-[10px] ${centered ? 'text-[16px] max-md:text-[15px]' : ''}`}
                style={{ maxHeight: '180px' }}
                maxLength={4000}
              />
              <div className="flex items-center gap-1 h-8">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-[5px] px-2 py-[5px] h-[30px] rounded-[8px] text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors text-[13px] font-medium"
                  title="Attach file"
                >
                  <svg className="w-[17px] h-[17px]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" /></svg>
                  <span className="hidden md:inline">Attach</span>
                </button>
                <button className="flex items-center gap-[5px] px-2 py-[5px] h-[30px] rounded-[8px] text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors text-[13px] font-medium" title="Web search">
                  <svg className="w-[17px] h-[17px]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  <span className="hidden md:inline">Search</span>
                </button>
                {atMaxHeight && !expanded && (
                  <button
                    onClick={() => setExpanded(true)}
                    className="flex items-center gap-[5px] px-2 py-[5px] h-[30px] rounded-[8px] text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors text-[13px] font-medium"
                    title="Expand input"
                  >
                    <svg className="w-[17px] h-[17px]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" /></svg>
                  </button>
                )}
                <div className="flex-1" />
                <div className="relative" ref={modelSelectRef}>
                  <button
                    onClick={() => setModelSelectOpen(!modelSelectOpen)}
                    disabled={streaming}
                    className={`flex items-center gap-1 px-2 py-[5px] h-[30px] rounded-[8px] text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors text-[13px] font-medium ${streaming ? 'opacity-40 cursor-not-allowed' : ''}`}
                    title={streaming ? 'Cannot change model while generating' : 'Change model'}
                  >
                    <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" /></svg>
                    <span className="max-w-[100px] truncate">{currentModel ? ((modelsByProvider[currentProvider]?.find((m) => m.id === currentModel)?.name || getPlatformProviderForModel(currentModel)?.models.find((m) => m.id === currentModel)?.name) || currentModel) : 'Select model'}</span>
                    <svg className="w-3 h-3 text-text-tertiary shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                  </button>
                  {/* Mobile backdrop */}
                  {modelSelectOpen && (
                    <div className="md:hidden fixed inset-0 z-[250] bg-black/50" onClick={() => setModelSelectOpen(false)} />
                  )}
                  {modelSelectOpen && (
                    <div className="
                      max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-[300] max-md:rounded-t-2xl max-md:max-h-[70vh] max-md:overflow-y-auto max-md:bg-bg-secondary max-md:border max-md:border-border max-md:shadow-2xl
                      md:absolute md:bottom-full md:right-0 md:mb-2 md:w-72 md:bg-bg-secondary md:border md:border-border md:rounded-xl md:shadow-2xl md:z-[200]
                    ">
                      {/* Drag handle for mobile */}
                      <div className="md:hidden flex justify-center pt-3 pb-1 sticky top-0 bg-bg-secondary z-10">
                        <div className="w-10 h-1 rounded-full bg-border" />
                      </div>
                      {(() => {
                        const E = ({ msg, link }) => (
                          <div className="p-4 text-center text-xs text-text-tertiary space-y-2">
                            <div>{msg}</div>
                            <button onClick={() => { setModelSelectOpen(false); navigate(link); }} className="text-accent hover:underline">Settings → {link === '/settings/models' ? 'Models' : 'API Providers'}</button>
                          </div>
                        );

                        // Platform pills (available to all users)
                        const platformPills = PLATFORM_PROVIDERS.map((g) => ({
                          id: g.id,
                          name: g.name,
                          isPlatform: true,
                          models: [...g.models],
                        })).filter((g) => g.models.length > 0);

                        // User pills (existing logic)
                        const anyActive = providers.some((p) => p.active);
                        const anyActiveWithKey = providers.some((p) => p.active && !!apiKeys[p.id]);
                        const userPills = anyActiveWithKey
                          ? providers.filter((p) => p.active && !!apiKeys[p.id]).map((p) => ({
                              id: p.id,
                              name: p.name,
                              isPlatform: false,
                              models: (modelsByProvider[p.id] || []).filter((m) => !!enabledModels[p.id]?.[m.id]),
                            })).filter((p) => p.models.length > 0)
                          : [];

                        // Empty state when no pills at all and no platform
                        if (platformPills.length === 0 && userPills.length === 0) {
                          if (providers.length === 0) return <E msg="No providers added." link="/settings/providers" />;
                          if (!anyActive) return <E msg="No provider is active." link="/settings/providers" />;
                          if (!anyActiveWithKey) return <E msg="No API key found." link="/settings/providers" />;
                          return <E msg="No models enabled." link="/settings/models" />;
                        }

                        const q = searchQuery.toLowerCase().trim();
                        const filterModels = (models) => q
                          ? models.filter((m) => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q))
                          : models;

                        const filteredPlatformPills = platformPills.map((p) => ({
                          ...p,
                          models: filterModels(p.models),
                        })).filter((p) => p.models.length > 0);

                        const filteredUserPills = userPills.map((p) => ({
                          ...p,
                          models: filterModels(p.models),
                        })).filter((p) => p.models.length > 0);

                        const hasAny = filteredPlatformPills.length > 0 || filteredUserPills.length > 0;

                        return (
                          <>
                            <div className="flex items-center gap-1 px-2 pt-2 pb-2 border-b border-border/50">
                              <div className="relative flex-1">
                                <svg className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-tertiary pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                                <input
                                  value={searchQuery}
                                  onChange={(e) => setSearchQuery(e.target.value)}
                                  placeholder="Search models..."
                                  className="w-full bg-bg-tertiary border border-border rounded-lg pl-7 pr-2 py-1.5 text-xs text-text-primary placeholder-text-tertiary outline-none focus:border-accent transition-colors"
                                  onClick={(e) => e.stopPropagation()}
                                />
                              </div>
                              <button
                                onClick={() => { setModelSelectOpen(false); setShowProviderModal(true); }}
                                className="p-1.5 rounded-lg text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors"
                                title="Add Provider"
                              >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                              </button>
                              <button
                                onClick={() => { setModelSelectOpen(false); navigate('/settings/models'); }}
                                className="p-1.5 rounded-lg text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors"
                                title="Model Manager"
                              >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zm10 0a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zm10 0a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>
                              </button>
                            </div>
                            {!hasAny ? (
                              <div className="p-4 text-center text-xs text-text-tertiary">No models found</div>
                            ) : (
                              <div className="max-h-56 overflow-y-auto">
                                {filteredPlatformPills.map((p) => (
                                  <div key={p.id}>
                                    <div className="sticky top-0 bg-bg-secondary/95 backdrop-blur-sm z-10 px-3 py-1.5 text-[11px] font-semibold text-text-tertiary uppercase tracking-wider border-b border-border/30 flex items-center gap-2">
                                      {p.name}
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent-success/10 text-accent-success font-medium">Free</span>
                                    </div>
                                    {p.models.map((model) => {
                                      const isSelected = currentModel === model.id && currentProvider === p.id;
                                      const dotColor = model.speed === 'fast' ? 'bg-accent-success' : model.speed === 'medium' ? 'bg-accent-warning' : 'bg-accent';
                                      return (
                                      <button key={model.id} onClick={() => { setCurrentModel(model.id); setCurrentProvider(p.id); setModelSelectOpen(false); }}
                                        className={`w-full flex items-center gap-2 px-3 py-2 text-sm transition-colors ${isSelected ? 'bg-accent/10 text-accent font-medium' : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'}`}
                                      >
                                        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                                        <span className="flex-1 text-left truncate">{model.name}</span>
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent-success/10 text-accent-success font-medium">Free</span>
                                        <span className="text-text-tertiary text-[11px] tabular-nums">{Math.round(model.context / 1000)}K</span>
                                        {isSelected && (
                                          <svg className="w-3.5 h-3.5 shrink-0 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                                        )}
                                      </button>
                                      );
                                    })}
                                  </div>
                                ))}
                                {filteredPlatformPills.length > 0 && filteredUserPills.length > 0 && (
                                  <div className="border-t border-border/30 mx-3" />
                                )}
                                {filteredUserPills.map((p) => (
                                  <div key={p.id}>
                                    <div className="sticky top-0 bg-bg-secondary/95 backdrop-blur-sm z-10 px-3 py-1.5 text-[11px] font-semibold text-text-tertiary uppercase tracking-wider border-b border-border/30">
                                      {p.name}
                                    </div>
                                    {p.models.map((model) => {
                                      const isSelected = currentModel === model.id && currentProvider === p.id;
                                      const dotColor = model.speed === 'fast' ? 'bg-accent-success' : model.speed === 'medium' ? 'bg-accent-warning' : 'bg-accent';
                                      return (
                                      <button key={model.id} onClick={() => { setCurrentModel(model.id); setCurrentProvider(p.id); setModelSelectOpen(false); }}
                                        className={`w-full flex items-center gap-2 px-3 py-2 text-sm transition-colors ${isSelected ? 'bg-accent/10 text-accent font-medium' : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'}`}
                                      >
                                        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                                        <span className="flex-1 text-left truncate">{model.name}</span>
                                        {isSelected && (
                                          <svg className="w-3.5 h-3.5 shrink-0 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                                        )}
                                        <span className="text-text-tertiary text-[11px] tabular-nums">{Math.round(model.context / 1000)}K</span>
                                      </button>
                                      );
                                    })}
                                  </div>
                                ))}
                              </div>
                            )}
                          </>
                        );
                      })()}
                      {/* Close button for mobile */}
                      <div className="md:hidden p-3 border-t border-border sticky bottom-0 bg-bg-secondary">
                        <button onClick={() => setModelSelectOpen(false)} className="w-full py-2.5 text-sm font-medium rounded-lg bg-bg-tertiary text-text-secondary hover:text-text-primary transition-colors">
                          Close
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                <div className="w-px h-[18px] bg-border/50 mx-1 shrink-0" />
                <button
                  onClick={streaming ? handleStop : handleSend}
                  disabled={(!input.trim() || input.length > 4000 || !currentModel) && !streaming}
                  title={!currentModel ? 'Select a model first' : streaming ? 'Stop' : 'Send'}
                  className={`w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 ml-[2px] transition-all duration-150 ${
                    streaming
                      ? 'bg-[#ffffff] border-[1.5px] border-[#d1d5db] text-[#374151] cursor-pointer hover:bg-[#e5e7eb] hover:border-[#6b7280] hover:shadow-sm stop-tooltip-btn relative'
                      : input.trim() && input.length <= 4000 && currentModel
                        ? 'bg-[#000000] text-white cursor-pointer hover:opacity-85'
                        : 'bg-[#e5e7eb] text-[#9ca3af] cursor-not-allowed'
                  }`}
                >
                  {streaming ? (
                    <svg className="w-[16px] h-[16px]" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1" /></svg>
                  ) : (
                    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M12 5l0 14" /><path d="M18 11l-6 -6" /><path d="M6 11l6 -6" /></svg>
                  )}
                </button>
                <style>{`
                  .stop-tooltip-btn::after {
                    content: "Stop CodeMind response";
                    position: absolute;
                    bottom: calc(100% + 8px);
                    left: 50%;
                    transform: translateX(-50%);
                    background: #111827;
                    color: #ffffff;
                    font-size: 12px;
                    font-weight: 500;
                    white-space: nowrap;
                    padding: 6px 10px;
                    border-radius: 8px;
                    pointer-events: none;
                    opacity: 0;
                    transition: opacity 0.15s;
                    z-index: 10;
                  }
                  .stop-tooltip-btn::before {
                    content: "";
                    position: absolute;
                    bottom: calc(100% + 3px);
                    left: 50%;
                    transform: translateX(-50%);
                    border: 5px solid transparent;
                    border-top-color: #111827;
                    pointer-events: none;
                    opacity: 0;
                    transition: opacity 0.15s;
                    z-index: 10;
                  }
                  .stop-tooltip-btn:hover::after,
                  .stop-tooltip-btn:hover::before { opacity: 1; }
                `}</style>
              </div>
            </div>
          </div>
          {centered && showShortcuts && (
            <div className="flex items-center gap-2 flex-wrap justify-center mt-3">
              <button onClick={() => setInput('Write code for ')} className="flex items-center gap-1.5 bg-[#ffffff] border-[1.5px] border-[#e5e7eb] rounded-full px-[14px] py-[7px] text-[13.5px] font-medium text-[#374151] hover:bg-[#f9fafb] hover:border-[#9ca3af] hover:text-[#111827] transition-all whitespace-nowrap">
                <svg className="w-4 h-4 text-[#6b7280] group-hover:text-[#374151]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" /></svg>
                Code
              </button>
              <button onClick={() => setInput('Debug this issue: ')} className="flex items-center gap-1.5 bg-[#ffffff] border-[1.5px] border-[#e5e7eb] rounded-full px-[14px] py-[7px] text-[13.5px] font-medium text-[#374151] hover:bg-[#f9fafb] hover:border-[#9ca3af] hover:text-[#111827] transition-all whitespace-nowrap">
                <svg className="w-4 h-4 text-[#6b7280]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                Debug
              </button>
              <button onClick={() => setInput('Explain how this works: ')} className="flex items-center gap-1.5 bg-[#ffffff] border-[1.5px] border-[#e5e7eb] rounded-full px-[14px] py-[7px] text-[13.5px] font-medium text-[#374151] hover:bg-[#f9fafb] hover:border-[#9ca3af] hover:text-[#111827] transition-all whitespace-nowrap">
                <svg className="w-4 h-4 text-[#6b7280]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>
                Explain
              </button>
              <button onClick={() => setInput('Review my code and suggest improvements: ')} className="flex items-center gap-1.5 bg-[#ffffff] border-[1.5px] border-[#e5e7eb] rounded-full px-[14px] py-[7px] text-[13.5px] font-medium text-[#374151] hover:bg-[#f9fafb] hover:border-[#9ca3af] hover:text-[#111827] transition-all whitespace-nowrap">
                <svg className="w-4 h-4 text-[#6b7280]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                Review
              </button>
              <button onClick={() => { const surprises = ['Build a REST API endpoint that ', 'Write a Python script to ', 'Create a React component for ', 'Explain the difference between ', 'Help me optimize this SQL query: ', 'Write unit tests for ']; setInput(surprises[Math.floor(Math.random() * surprises.length)]); }} className="flex items-center gap-1.5 bg-[#ffffff] border-[1.5px] border-[#e5e7eb] rounded-full px-[14px] py-[7px] text-[13.5px] font-medium text-[#374151] hover:bg-[#f9fafb] hover:border-[#9ca3af] hover:text-[#111827] transition-all whitespace-nowrap">
                <svg className="w-4 h-4 text-[#6b7280]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" /></svg>
                CodeMind's choice
              </button>
            </div>
          )}
          {!centered && <p className="text-center mt-[4px] pb-[6px] text-xs leading-none text-[#6b7280]">CodeMind is AI and can make mistakes. Please double-check responses.</p>}
        </div>
      </div>

      {/* Add Provider modal */}
      {showProviderModal && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={closeProviderModal} />
          <div className="relative w-[420px] max-w-[90vw] max-h-[80vh] bg-bg-secondary border border-border rounded-2xl shadow-2xl animate-fade-in overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-text-primary">{providerStep === 'form' ? 'Add Provider' : 'Configure Models'}</h2>
                <button onClick={closeProviderModal} className="p-1 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-tertiary transition-colors">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>

              {providerStep === 'form' ? (
                <div className="p-3.5 rounded-xl border border-border bg-bg-tertiary/50 space-y-2.5">
                  <input
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Provider name (e.g. My Provider)"
                    className="w-full bg-bg-primary border border-border text-text-primary text-xs rounded-lg px-3 py-2 outline-none placeholder-text-tertiary"
                  />
                  <input
                    value={formBaseURL}
                    onChange={(e) => setFormBaseURL(e.target.value)}
                    placeholder="Base URL (e.g. https://api.example.com/v1)"
                    className="w-full bg-bg-primary border border-border text-text-primary text-xs rounded-lg px-3 py-2 outline-none placeholder-text-tertiary"
                  />
                  <input
                    value={formKey}
                    onChange={(e) => setFormKey(e.target.value)}
                    placeholder="API Key"
                    type="password"
                    autoComplete="new-password"
                    className="w-full bg-bg-primary border border-border text-text-primary text-xs rounded-lg px-3 py-2 outline-none placeholder-text-tertiary"
                  />
                  {formStatus && (
                    <p className="text-[11px] text-accent-danger">{formStatus}</p>
                  )}
                    <div className="flex gap-2 pt-0.5">
                    <button
                      onClick={handleAddProviderInModal}
                      disabled={!formName || !formBaseURL || !formKey || formAdding}
                      className="flex-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-accent text-white hover:bg-accent/90 disabled:opacity-40 transition-colors"
                    >
                      {formAdding ? (
                        <span className="flex items-center justify-center gap-1.5">
                          <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          Adding...
                        </span>
                      ) : (
                        'Add Provider'
                      )}
                    </button>
                    <button
                      onClick={closeProviderModal}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg bg-bg-tertiary text-text-secondary hover:text-text-primary border border-border transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="bg-accent-success/10 border border-accent-success/20 rounded-lg px-3 py-2">
                    <p className="text-xs text-accent-success font-medium">{providers.find((p) => p.id === addedProviderId)?.name || 'Provider'} added successfully</p>
                    <p className="text-[11px] text-text-secondary mt-0.5">Select the models you want to enable for this provider:</p>
                  </div>
                  {fetchLoading ? (
                    <div className="flex items-center justify-center gap-2 py-6">
                      <span className="w-4 h-4 border-2 border-accent/20 border-t-accent rounded-full animate-spin" />
                      <span className="text-xs text-text-tertiary">Loading models...</span>
                    </div>
                  ) : Object.keys(modelToggles).length === 0 ? (
                    <div className="text-xs text-text-tertiary text-center py-6">No models available for this provider.</div>
                  ) : (
                    <div className="max-h-56 overflow-y-auto space-y-0.5 border border-border/50 rounded-lg p-1.5">
                      {(modelsByProvider[addedProviderId] || []).map((model) => {
                        const enabled = !!modelToggles[model.id];
                        return (
                          <div key={model.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-bg-tertiary/50 transition-colors">
                            <button
                              onClick={() => setModelToggles((s) => ({ ...s, [model.id]: !enabled }))}
                              className={`relative w-8 h-4 rounded-full transition-colors shrink-0 ${enabled ? 'bg-accent' : 'bg-bg-primary'}`}
                            >
                              <span className={`absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white transition-transform ${enabled ? 'translate-x-4' : 'translate-x-0'}`} />
                            </button>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${model.speed === 'fast' ? 'bg-accent-success' : model.speed === 'medium' ? 'bg-accent-warning' : 'bg-accent'}`} />
                            <span className="flex-1 text-xs text-text-primary truncate">{model.name || model.id}</span>
                            <span className="text-[10px] text-text-tertiary tabular-nums">{Math.round((model.context || 0) / 1000)}K</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <button
                    onClick={handleDone}
                    className="w-full px-3 py-2 text-xs font-semibold rounded-lg bg-accent text-white hover:bg-accent/90 transition-colors"
                  >
                    Done
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Expanded overlay — centered modal */}
      {expanded && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/60" onClick={() => setExpanded(false)} />
          {/* Modal panel */}
          <div className="relative bg-bg-primary border border-border rounded-2xl shadow-2xl animate-fade-in" style={{ height: '80vh', maxWidth: '760px', width: '100%' }}>
            {/* Top bar */}
            <div className="flex items-center justify-between px-4 py-2 border-b border-border">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setExpanded(false)}
                  className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-bg-tertiary transition-colors"
                  title="Collapse (Esc)"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                </button>
                <span className="text-xs text-text-tertiary">Compose message</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-text-tertiary font-mono">Ctrl+Enter to send</span>
                <button
                  onClick={streaming ? handleStop : handleSend}
                  disabled={(!input.trim() || !currentModel) && !streaming}
                  title={!currentModel ? 'Select a model first' : streaming ? 'Stop' : 'Send'}
                  className={`px-3 py-1 text-xs font-medium rounded-lg transition-all ${
                    streaming
                      ? 'bg-accent-danger text-white hover:bg-accent-danger/90'
                      : input.trim() && currentModel
                        ? 'bg-accent text-white hover:bg-accent/90'
                        : 'bg-bg-tertiary text-text-tertiary'
                  }`}
                >
                  {streaming ? 'Stop' : 'Send'}
                </button>
              </div>
            </div>

            {/* Large textarea */}
            <div className="h-[calc(80vh-48px)] overflow-y-auto">
              <div className="mx-auto h-full px-3 py-4" style={{ maxWidth: '760px' }}>
                <textarea
                  ref={expandedTextareaRef}
                  value={input}
                  onChange={(e) => handleInputChange(e)}
                  onKeyDown={handleExpandedKeyDown}
                  onPaste={handlePaste}
                  placeholder="Write your message... (Ctrl+Enter to send)"
                  className="w-full h-full bg-transparent text-sm text-text-primary placeholder-text-tertiary outline-none resize-none leading-6 font-mono"
                  style={{ minHeight: '100%' }}
                />
              </div>
            </div>
          </div>
        </div>
      )}


    </>
  );
}
