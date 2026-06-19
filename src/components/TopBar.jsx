import { useState, useRef, useEffect, useCallback } from 'react';
import { useChatStore, PLATFORM_PROVIDERS, isPlatformModel, getPlatformProviderForModel } from '../store/chatStore';
import { useUiStore } from '../store/uiStore';
import { useSettingsStore } from '../store/settingsStore';

export default function TopBar() {
  const openMobileSidebar = useUiStore((s) => s.openMobileSidebar);
  const { currentModel, currentProvider, setCurrentModel, setCurrentProvider, providers, modelsByProvider, enabledModels, messages, currentChatId, createShareLink, readOnly } = useChatStore();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [systemPromptOpen, setSystemPromptOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareLink, setShareLink] = useState('');
  const [shareLoading, setShareLoading] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const systemPrompt = useSettingsStore((s) => s.systemPrompt);
  const updateSettings = useSettingsStore((s) => s.update);
  const dropdownRef = useRef(null);
  const shareRef = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setDropdownOpen(false);
      if (shareRef.current && !shareRef.current.contains(e.target)) setShareOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const currentModelObj = modelsByProvider[currentProvider]?.find((m) => m.id === currentModel)
    || getPlatformProviderForModel(currentModel)?.models.find((m) => m.id === currentModel);

  const handleCopyText = useCallback(async () => {
    if (!currentChatId || messages.length === 0) return;
    const text = messages.map((m) => `## ${m.role === 'user' ? 'You' : 'AI'}:\n${m.content}`).join('\n\n---\n\n');
    const title = `CodeMind Chat - ${document.title}`;
    if (navigator.share) {
      try { await navigator.share({ title, text }); } catch {}
    } else {
      await navigator.clipboard.writeText(text);
    }
    setShareOpen(false);
  }, [currentChatId, messages]);

  const handleCreateLink = useCallback(async () => {
    if (!currentChatId || messages.length === 0) return;
    setShareLoading(true);
    try {
      const slug = await createShareLink(currentChatId);
      const url = `${window.location.origin}/share/${slug}`;
      setShareLink(url);
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch (e) {
      setShareLink(`Error: ${e.message}`);
    }
    setShareLoading(false);
  }, [currentChatId, messages, createShareLink]);

  return (
    <div className="border-b border-border bg-bg-primary/80 backdrop-blur-sm relative z-[100]">
      <div className="flex items-center justify-between px-4 py-2.5 max-w-[720px] mx-auto">
        {/* Mobile hamburger */}
        <button
          onClick={openMobileSidebar}
          className="md:hidden p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-tertiary transition-colors shrink-0"
          aria-label="Open sidebar"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-bg-tertiary text-sm text-text-primary transition-colors"
          >
            <svg className="w-4 h-4 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" /></svg>
            <span className="text-sm font-medium truncate max-w-[200px]">{currentModelObj?.name || currentModel}</span>
            <svg className="w-3 h-3 text-text-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
          </button>

          {dropdownOpen && (
            <div className="absolute top-full left-0 mt-1.5 w-72 bg-bg-secondary border border-border rounded-xl shadow-2xl z-[200] max-h-80 overflow-y-auto">
              {PLATFORM_PROVIDERS.map((group) => (
                <div key={group.id} className="p-2">
                  <div className="px-2 py-1.5 text-[11px] font-semibold text-text-tertiary uppercase tracking-wider flex items-center gap-2">
                    {group.name}
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent-success/10 text-accent-success font-medium">Free</span>
                  </div>
                  {group.models.map((model) => (
                    <button
                      key={model.id}
                      onClick={() => { setCurrentModel(model.id); setCurrentProvider(group.id); setDropdownOpen(false); }}
                      className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm transition-colors ${
                        currentModel === model.id ? 'bg-accent/10 text-accent' : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${model.speed === 'fast' ? 'bg-accent-success' : model.speed === 'medium' ? 'bg-accent-warning' : 'bg-accent'}`} />
                      <span className="flex-1 text-left">{model.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent-success/10 text-accent-success font-medium mr-1">Free</span>
                      <span className="text-text-tertiary text-[11px] font-medium">{Math.round(model.context / 1000)}K</span>
                    </button>
                  ))}
                </div>
              ))}
              {PLATFORM_PROVIDERS.length > 0 && Object.keys(modelsByProvider).length > 0 && (
                <div className="border-t border-border/30 mx-3" />
              )}
              {Object.entries(modelsByProvider).map(([providerId, models]) => {
                const provider = providers.find((p) => p.id === providerId);
                const enabled = enabledModels[providerId] || {};
                const visible = models.filter((m) => enabled[m.id]);
                if (visible.length === 0) return null;
                return (
                  <div key={providerId} className="p-2">
                    <div className="px-2 py-1.5 text-[11px] font-semibold text-text-tertiary uppercase tracking-wider">
                      {provider?.name || providerId}
                    </div>
                    {visible.map((model) => (
                      <button
                        key={model.id}
                        onClick={() => { setCurrentModel(model.id); setCurrentProvider(providerId); setDropdownOpen(false); }}
                        className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm transition-colors ${
                          currentModel === model.id ? 'bg-accent/10 text-accent' : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${model.speed === 'fast' ? 'bg-accent-success' : model.speed === 'medium' ? 'bg-accent-warning' : 'bg-accent'}`} />
                        <span className="flex-1 text-left">{model.name}</span>
                        <span className="text-text-tertiary text-[11px] font-medium">{Math.round(model.context / 1000)}K</span>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {readOnly && (
            <span className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-bg-tertiary text-text-tertiary border border-border">
              Read-only
            </span>
          )}
          <button
            onClick={() => setSystemPromptOpen(!systemPromptOpen)}
            className={`p-2 rounded-lg transition-colors ${systemPromptOpen ? 'bg-accent/10 text-accent' : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'}`}
            title="System Prompt"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" /></svg>
          </button>
          {!readOnly && (
            <div className="relative" ref={shareRef}>
            <button
              onClick={() => setShareOpen(!shareOpen)}
              className="p-2 rounded-lg text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors"
              title="Share chat"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
            </button>
            {shareOpen && (
              <div className="absolute top-full right-0 mt-1.5 w-64 bg-bg-secondary border border-border rounded-xl shadow-2xl z-[200] p-2 space-y-1">
                <button
                  onClick={handleCopyText}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors"
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                  Copy as text
                </button>
                <button
                  onClick={handleCreateLink}
                  disabled={shareLoading}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors disabled:opacity-50"
                >
                  {shareLoading ? (
                    <span className="w-4 h-4 border-2 border-text-tertiary border-t-text-secondary rounded-full animate-spin shrink-0" />
                  ) : (
                    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg>
                  )}
                  Create public link
                </button>
                {shareLink && (
                  <div className="px-3 py-2 text-xs text-accent-success break-all font-medium">{shareCopied ? 'Copied to clipboard!' : shareLink}</div>
                )}
              </div>
            )}
          </div>
          )}
        </div>
      </div>

      {systemPromptOpen && (
        <div className="border-t border-border px-4 py-3 max-w-[720px] mx-auto">
          <textarea
            value={systemPrompt}
            onChange={(e) => updateSettings({ systemPrompt: e.target.value })}
            className="w-full bg-bg-tertiary border border-border rounded-xl p-3 text-sm text-text-primary outline-none resize-none h-24 font-mono leading-[1.6] placeholder-text-tertiary transition-colors focus:border-accent/50"
            placeholder="You are a senior software engineer..."
          />
        </div>
      )}
    </div>
  );
}
