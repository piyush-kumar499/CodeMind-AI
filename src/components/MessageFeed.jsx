import { useRef, useEffect, useCallback, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useChatStore, getVisibleMessages } from '../store/chatStore';
import { useUiStore } from '../store/uiStore';
import { sendChatCompletion } from '../lib/api';
import Message from './Message';
import EmptyState from './EmptyState';

export default function MessageFeed() {
  const navigate = useNavigate();
  const messages = useChatStore((s) => s.messages);
  const currentChatId = useChatStore((s) => s.currentChatId);
  const chats = useChatStore((s) => s.chats);
  const editAndRegenerate = useChatStore((s) => s.editAndRegenerate);
  const switchUserMsgVersion = useChatStore((s) => s.switchUserMsgVersion);
  const readOnly = useChatStore((s) => s.readOnly);
  const createShareLink = useChatStore((s) => s.createShareLink);
  const fetchExistingShareLink = useChatStore((s) => s.fetchExistingShareLink);
  const setShareLink = useChatStore((s) => s.setShareLink);
  const renameChat = useChatStore((s) => s.renameChat);
  const removeChat = useChatStore((s) => s.removeChat);
  const shareLinks = useChatStore((s) => s.shareLinks);
  const sharedChatTitle = useChatStore((s) => s.sharedChatTitle);
  const sharedByName = useChatStore((s) => s.sharedByName);
  const streaming = useUiStore((s) => s.streaming);
  const setStreaming = useUiStore((s) => s.setStreaming);
  const mobileSidebarOpen = useUiStore((s) => s.mobileSidebarOpen);
  const openMobileSidebar = useUiStore((s) => s.openMobileSidebar);
  const bottomRef = useRef(null);
  const scrollRef = useRef(null);
  const userScrolledAwayRef = useRef(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);

  // Reset scroll lock when streaming stops
  useEffect(() => {
    if (!streaming) {
      userScrolledAwayRef.current = false;
      setShowScrollBtn(false);
    }
  }, [streaming]);


  const handleEdit = useCallback(async (messageId, content) => {
    const result = await editAndRegenerate(messageId, content);
    if (!result) return;
    const { aiMsg } = result;
    if (!aiMsg) return;
    setStreaming(true);
    const allMessages = getVisibleMessages(useChatStore.getState().messages)
      .filter((m) => m.id !== aiMsg.id)
      .map((m) => ({ role: m.role, content: m.content }));

    const continueMsgId = aiMsg.id;
    let continuationMessages = allMessages;
    let continueCount = 0;
    const MAX_CONTINUES = 5;

    const handleToken = (token) => {
      const current = useChatStore.getState().messages.find((m) => m.id === continueMsgId);
      const updated = (current?.content || '') + token;
      useChatStore.getState().updateMessage(continueMsgId, { content: updated });
    };

    const handleDone = (finishReason) => {
      if (finishReason === 'length' && continueCount < MAX_CONTINUES) {
        continueCount++;
        const currentContent = useChatStore.getState().messages.find(m => m.id === continueMsgId)?.content || '';
        continuationMessages = [
          ...continuationMessages,
          { role: 'assistant', content: currentContent },
          { role: 'user', content: 'Continue. Pick up exactly where you left off — do not repeat what was already written.' }
        ];
        sendChatCompletion({
          messages: continuationMessages,
          signal: new AbortController().signal,
          onToken: handleToken,
          onDone: handleDone,
          onError: (err) => {
            useChatStore.getState().completeRegeneration(continueMsgId, `Error: ${err}`);
            setStreaming(false);
          },
        });
      } else {
        const finalMsg = useChatStore.getState().messages.find((m) => m.id === continueMsgId);
        useChatStore.getState().completeRegeneration(continueMsgId, finalMsg?.content || '');
        setStreaming(false);
      }
    };

    sendChatCompletion({
      messages: allMessages,
      signal: new AbortController().signal,
      onToken: handleToken,
      onDone: handleDone,
      onError: (err) => {
        useChatStore.getState().completeRegeneration(continueMsgId, `Error: ${err}`);
        setStreaming(false);
      },
    });
  }, [editAndRegenerate, setStreaming]);

  // Track user scroll position — only auto-scroll if user hasn't scrolled up
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const handleScroll = () => {
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
      if (!atBottom && streaming) {
        userScrolledAwayRef.current = true;
        setShowScrollBtn(true);
      } else if (atBottom) {
        userScrolledAwayRef.current = false;
        setShowScrollBtn(false);
      }
    };
    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => el.removeEventListener('scroll', handleScroll);
  }, [streaming]);

  // Auto-scroll on new tokens only if user hasn't scrolled away
  useEffect(() => {
    if (!userScrolledAwayRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  const scrollToBottom = () => {
    userScrolledAwayRef.current = false;
    setShowScrollBtn(false);
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const [shareOpen, setShareOpen] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameInput, setRenameInput] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showFullTitle, setShowFullTitle] = useState(false);
  const [dropdownLeft, setDropdownLeft] = useState(false);
  const headerRef = useRef(null);
  const chevronRef = useRef(null);
  const shareRef = useRef(null);

  const currentChat = chats.find((c) => c.id === currentChatId);
  const title = readOnly ? sharedChatTitle : (currentChat?.title || 'New Chat');
  const visibleMessages = useMemo(() => getVisibleMessages(messages), [messages]);

  // Redirect to home if current chat doesn't exist in history and has no messages
  useEffect(() => {
    if (currentChatId && !currentChat && visibleMessages.length === 0) {
      navigate('/');
    }
  }, [currentChatId, currentChat, visibleMessages.length, navigate]);
  const existingSlug = shareLinks[currentChatId] || null;
  const existingUrl = existingSlug ? `${window.location.origin}/share/${existingSlug}` : null;

  useEffect(() => {
    const handleClick = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setShareOpen(false);
        setMenuOpen(false);
        setShowFullTitle(false);
        if (renaming) {
          renaming && renameInput.trim() && renameChat(currentChatId, renameInput.trim());
          setRenaming(false);
        }
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [renaming, renameInput, currentChatId, renameChat]);

  // Position chevron dropdown based on available space
  useEffect(() => {
    if (!menuOpen || !chevronRef.current) return;
    const rect = chevronRef.current.getBoundingClientRect();
    const dropdownW = 176;
    const spaceRight = window.innerWidth - rect.right;
    const spaceLeft = rect.left;
    setDropdownLeft(spaceRight >= dropdownW || spaceLeft < dropdownW);
  }, [menuOpen]);

  const handleRename = () => {
    setRenameInput(title);
    setRenaming(true);
    setMenuOpen(false);
  };

  const handleDeleteClick = () => {
    setMenuOpen(false);
    setShowDeleteConfirm(true);
  };

  const handleDeleteConfirm = () => {
    const id = currentChatId;
    setShowDeleteConfirm(false);
    removeChat(id);
    navigate('/new');
  };

  const handleRenameSubmit = () => {
    if (renameInput.trim() && currentChatId) {
      renameChat(currentChatId, renameInput.trim());
    }
    setRenaming(false);
  };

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
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch (e) {
      console.error(e);
    }
    setShareLoading(false);
  }, [currentChatId, messages, createShareLink]);

  const handleShareClick = async () => {
    if (!shareOpen && !existingSlug && currentChatId) {
      await fetchExistingShareLink(currentChatId);
    }
    setShareOpen(!shareOpen);
  };

  if (!currentChatId) {
    return <EmptyState />;
  }

  const lastAiMsg = [...visibleMessages].reverse().find((m) => m.role === 'assistant');
  const isStreamingLast = streaming && lastAiMsg && !lastAiMsg.content && !lastAiMsg.regenerating;
  const isWaitingFirstToken = streaming && messages.length > 0 && messages[messages.length - 1]?.role === 'user';

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto relative">
      {currentChatId && (
        <div ref={headerRef} className="sticky top-0 z-20 flex items-center justify-between h-11 md:px-4 px-4 bg-bg-primary/80 backdrop-blur-sm">
          {/* Left: title */}
          <div className="flex items-center gap-1 min-w-0 relative">
            {/* Mobile hamburger - hidden when sidebar is open */}
            {!mobileSidebarOpen && (
              <button
                onClick={openMobileSidebar}
                className="md:hidden p-1.5 -ml-1 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-tertiary transition-colors shrink-0"
                aria-label="Open sidebar"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
            )}
            {!readOnly && renaming ? (
              <div className="flex items-center gap-2 min-w-0 max-w-[360px]">
                <input
                  value={renameInput}
                  onChange={(e) => setRenameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleRenameSubmit();
                    if (e.key === 'Escape') setRenaming(false);
                  }}
                  className="flex-1 text-sm font-medium text-text-primary bg-bg-tertiary rounded-lg px-3 py-1.5 outline-none focus:ring-1 focus:ring-accent min-w-0"
                  autoFocus
                />
                <button
                  onClick={handleRenameSubmit}
                  className="p-1.5 rounded-lg bg-accent text-white hover:opacity-90 transition-opacity shrink-0"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                </button>
              </div>
            ) : (
              <>
                <span
                  className={`text-sm font-medium text-text-primary ${readOnly ? '' : (showFullTitle ? '' : 'truncate max-w-[200px] max-md:max-w-[130px]')}`}
                  onClick={() => setShowFullTitle(true)}
                  style={showFullTitle ? {} : undefined}
                >{title}</span>
                {!readOnly && (
                  <div className="relative" ref={chevronRef}>
                    <button
                      onClick={() => setMenuOpen(!menuOpen)}
                      className="p-1 rounded-md text-text-tertiary hover:text-text-primary hover:bg-bg-tertiary transition-colors"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                    </button>
                    {menuOpen && (
                      <div className={`absolute top-full mt-1 w-44 bg-bg-secondary border border-border rounded-xl shadow-2xl z-[200] p-1.5 space-y-0.5 ${dropdownLeft ? 'left-0' : 'right-0'}`}>
                        <button
                          onClick={handleRename}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                          Rename
                        </button>
                        <button
                          onClick={handleDeleteClick}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-accent-danger hover:bg-accent-danger/10 transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right: Share button or shared-by label */}
          {!readOnly ? (
            <div className="relative" ref={shareRef}>
              <button
                onClick={handleShareClick}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>
                <span className="hidden md:inline">Share</span>
              </button>
              {shareOpen && (
                <div className="absolute top-full right-0 mt-1 w-52 bg-bg-secondary border border-border rounded-xl shadow-2xl z-[200] p-1.5 space-y-0.5">
                  <button onClick={handleCopyText} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                    Copy as text
                  </button>
                  {existingUrl ? (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-accent-success/5 border border-accent-success/20">
                      <span className="flex-1 text-xs text-accent-success truncate">{existingUrl}</span>
                      <button
                        onClick={() => { navigator.clipboard.writeText(existingUrl); setShareCopied(true); setTimeout(() => setShareCopied(false), 2000); }}
                        className="p-1 rounded-md hover:bg-accent-success/10 transition-colors shrink-0"
                      >
                        {shareCopied ? (
                          <svg className="w-3.5 h-3.5 text-accent-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                        ) : (
                          <svg className="w-3.5 h-3.5 text-accent-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        )}
                      </button>
                    </div>
                  ) : (
                    <button onClick={handleCreateLink} disabled={shareLoading} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-text-secondary hover:bg-bg-tertiary hover:text-text-primary transition-colors disabled:opacity-50">
                      {shareLoading ? (
                        <span className="w-4 h-4 border-2 border-text-tertiary border-t-text-secondary rounded-full animate-spin shrink-0" />
                      ) : (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg>
                      )}
                      Create public link
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <span className="text-xs text-text-tertiary truncate">{sharedByName ? `Shared by ${sharedByName}` : ''}</span>
          )}
        </div>
      )}
      {/* Delete confirmation modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/40" onClick={() => setShowDeleteConfirm(false)}>
          <div className="bg-bg-secondary rounded-2xl shadow-2xl p-6 w-80 border border-border" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-semibold text-text-primary mb-2">Delete chat?</h3>
            <p className="text-xs text-text-secondary mb-5 leading-relaxed">This will permanently delete this chat and its messages. This action cannot be undone.</p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-text-secondary hover:bg-bg-tertiary transition-colors"
              >Cancel</button>
              <button
                onClick={handleDeleteConfirm}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-accent-danger text-white hover:opacity-90 transition-opacity"
              >Delete</button>
            </div>
          </div>
        </div>
      )}
      {/* Scroll-to-bottom button */}
      {showScrollBtn && streaming && (
        <button
          onClick={scrollToBottom}
          className="sticky bottom-4 z-10 mx-auto flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent text-white text-xs font-medium shadow-lg hover:bg-accent/90 transition-all"
          title="Scroll to bottom"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" /></svg>
          New responses
        </button>
      )}
      <div className="mx-auto px-3 md:px-6" style={{ maxWidth: '795px' }}>
        <div className="py-8 space-y-6">
          {visibleMessages.map((msg, idx) => {
            const precedingUserMsg = msg.role === 'assistant'
              ? [...visibleMessages].slice(0, idx).reverse().find((m) => m.role === 'user') || null
              : null;
            return (
              <Message
                key={msg.id}
                message={msg}
                precedingUserMsg={precedingUserMsg}
                isStreaming={isStreamingLast && msg.id === lastAiMsg?.id}
                onEdit={handleEdit}
                onSwitchVersion={msg.role === 'user' ? switchUserMsgVersion : undefined}
              />
            );
          })}

          {/* Initial thinking animation - before any AI message is created */}
          {isWaitingFirstToken && !lastAiMsg && (
            <div className="flex gap-3 message-enter">
              <div className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-[11px] bg-bg-tertiary text-text-secondary">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
              </div>
              <div className="flex items-center gap-2 py-2">
                <span className="flex gap-1">
                  <span className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </span>
                <span className="text-xs text-text-secondary">Thinking...</span>
              </div>
            </div>
          )}

          {messages.length === 0 && (
            <div className="text-center text-text-tertiary text-xs py-12">
              Start a conversation by typing a message below
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>
    </div>
  );
}
