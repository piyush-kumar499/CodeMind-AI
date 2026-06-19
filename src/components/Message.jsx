import { useState, useCallback, useEffect, memo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import CodeBlock from './CodeBlock';
import ThinkingBlock from './ThinkingBlock';
import { useChatStore, getVisibleMessages } from '../store/chatStore';
import { useUiStore } from '../store/uiStore';
import { sendChatCompletion } from '../lib/api';

const THINK_TAGS = ['think', 'thinking', 'reasoning', 'reflection', 'answer', 'output', 'response'];

function findFirstTagInfo(content) {
  if (!content) return null;
  let firstOpen = -1;
  let firstTag = '';
  for (const tag of THINK_TAGS) {
    const idx = content.indexOf(`<${tag}>`);
    if (idx !== -1 && (firstOpen === -1 || idx < firstOpen)) {
      firstOpen = idx;
      firstTag = tag;
    }
  }
  if (firstOpen === -1) return null;
  const closeIdx = content.indexOf(`</${firstTag}>`, firstOpen);
  return { openIdx: firstOpen, closeIdx, tag: firstTag };
}

function parseThinkBlock(content) {
  if (!content) return { thinking: null, display: '' };
  const info = findFirstTagInfo(content);
  if (!info) return { thinking: null, display: content };
  if (info.closeIdx === -1) {
    return {
      thinking: content.slice(info.openIdx + info.tag.length + 2),
      display: content.slice(0, info.openIdx),
    };
  }
  const closeTag = `</${info.tag}>`;
  return {
    thinking: content.slice(info.openIdx + info.tag.length + 2, info.closeIdx).trim(),
    display: content.slice(0, info.openIdx) + content.slice(info.closeIdx + closeTag.length),
  };
}

function MessageInner({ message, isStreaming, onEdit, precedingUserMsg, onSwitchVersion }) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(message?.content || '');
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const isUser = message?.role === 'user';
  const lines = (message?.content || '').split('\n');
  const isLong = isUser && lines.length > 5;
  const { setFeedback, regenerateMessage, switchVersion, readOnly } = useChatStore();
  const streaming = useUiStore((s) => s.streaming);
  const setStreaming = useUiStore((s) => s.setStreaming);

  // Auto-switch AI response version when preceding user message version changes
  useEffect(() => {
    if (isUser || !precedingUserMsg || !message.versions?.length) return;
    const userVer = precedingUserMsg.activeVersion ?? 0;
    const currentVer = message.activeVersion ?? 0;
    const currentVersionObj = message.versions[currentVer];
    // Already consistent — preserve user's selection
    if (currentVersionObj && currentVersionObj.fromUserVersion === userVer) return;
    const matchingIdx = message.versions.reduce((last, v, i) => {
      return v.fromUserVersion === userVer ? i : last;
    }, -1);
    if (matchingIdx >= 0 && matchingIdx !== currentVer) {
      switchVersion(message.id, matchingIdx);
    }
  }, [precedingUserMsg?.activeVersion]);

  const handleEditSubmit = () => {
    if (onEdit && editValue.trim() && editValue.trim() !== message.content) onEdit(message.id, editValue.trim());
    setEditing(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleEditSubmit(); }
    if (e.key === 'Escape') { setEditing(false); setEditValue(message.content); }
  };

  const handleCopy = useCallback(async () => {
    await navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [message.content]);

  const handleUserRegenerate = useCallback(async () => {
    if (streaming) return;
    const allMessages = useChatStore.getState().messages;
    const idx = allMessages.findIndex((m) => m.id === message.id);
    const nextAi = allMessages.slice(idx + 1).find((m) => m.role === 'assistant');
    if (!nextAi) return;
    const result = await regenerateMessage(nextAi.id);
    if (!result) return;
    setStreaming(true);
    const visibleMessages = getVisibleMessages(useChatStore.getState().messages)
      .filter((m) => m.id !== nextAi.id)
      .map((m) => ({ role: m.role, content: m.content }));
    const continueMsgId = nextAi.id;
    let continuationMessages = visibleMessages;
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
      messages: visibleMessages,
      signal: new AbortController().signal,
      onToken: handleToken,
      onDone: handleDone,
      onError: (err) => {
        useChatStore.getState().completeRegeneration(continueMsgId, `Error: ${err}`);
        setStreaming(false);
      },
    });
  }, [message.id, streaming]);

  const handleRegenerate = useCallback(async () => {
    if (streaming) return;
    const result = await regenerateMessage(message.id);
    if (!result) return;
    setStreaming(true);

    const allMessages = getVisibleMessages(useChatStore.getState().messages)
      .filter((m) => m.id !== message.id)
      .map((m) => ({ role: m.role, content: m.content }));

    const continueMsgId = message.id;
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
  }, [message.id, message.content, streaming]);

  // Compute display versions — for AI messages, filter by preceding user message version
  const allVersions = message?.versions || [];
  const currentActualIdx = message?.activeVersion ?? (allVersions.length > 0 ? allVersions.length - 1 : 0);
  let displayVersions = allVersions;
  let displayActiveIdx = currentActualIdx;
  let handlePrev = () => switchVersion(message.id, currentActualIdx - 1);
  let handleNext = () => switchVersion(message.id, currentActualIdx + 1);

  if (!isUser && precedingUserMsg) {
    const userVer = precedingUserMsg.activeVersion ?? 0;
    const groupIndices = allVersions.reduce((acc, v, i) => {
      if (v.fromUserVersion === userVer) acc.push(i);
      return acc;
    }, []);
    if (groupIndices.length > 0) {
      const posInGroup = groupIndices.indexOf(currentActualIdx);
      displayActiveIdx = posInGroup >= 0 ? posInGroup : groupIndices.length - 1;
      displayVersions = groupIndices.map((i) => allVersions[i]);
      handlePrev = () => {
        const prevActual = groupIndices[displayActiveIdx - 1];
        switchVersion(message.id, prevActual);
      };
      handleNext = () => {
        const nextActual = groupIndices[displayActiveIdx + 1];
        switchVersion(message.id, nextActual);
      };
    }
  }

  const displayHasVersions = displayVersions.length > 1;
  const atFirst = displayActiveIdx <= 0;
  const atLast = displayActiveIdx >= displayVersions.length - 1;

  return (
    <div className={`flex gap-4 ${isUser ? 'flex-row-reverse' : ''} message-enter`}>
      {/* Avatar */}
      <div className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
        isUser ? 'bg-accent text-white shadow-sm shadow-accent/30' : 'bg-bg-tertiary text-text-secondary border border-border'
      }`}>
        {isUser ? 'U' : (
          <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
        )}
      </div>

      {/* Content */}
      <div className={`group relative ${isUser ? 'max-w-[85%] md:max-w-[75%]' : 'w-full max-w-full'}`}>
        {editing ? (
          <div className="bg-user-msg-bg rounded-2xl overflow-hidden border border-border/60">
            <textarea value={editValue} onChange={(e) => setEditValue(e.target.value)} onKeyDown={handleKeyDown}
              className="w-full bg-transparent text-text-primary text-sm outline-none resize-none pt-[14px] px-4 pb-2 min-h-[90px] max-h-[200px] leading-[1.6]" autoFocus />
            <div className="flex items-center justify-end gap-2 px-3 pb-[10px] pt-2 border-t border-border/50">
              <button onClick={() => { setEditing(false); setEditValue(message.content); }} className="px-3 py-1.5 text-xs font-medium rounded-lg bg-bg-tertiary text-text-secondary hover:text-text-primary transition-colors">Cancel</button>
              <button onClick={handleEditSubmit} className="px-3 py-1.5 text-xs font-medium rounded-lg bg-text-primary text-bg-primary hover:opacity-80 transition-opacity">Save</button>
            </div>
          </div>
        ) : (
          <div className={`${isUser ? 'bg-user-msg-bg rounded-2xl rounded-br-sm px-4 py-2.5 border border-border/40' : 'py-1'}`}>
            {isUser ? (
              <>
                <p className="text-[15px] max-md:text-[14px] text-text-primary leading-[1.65] whitespace-pre-wrap">{expanded ? message?.content : lines.slice(0, 5).join('\n')}</p>
                {isLong && (
                  <button onClick={() => setExpanded(!expanded)} className="text-xs text-accent hover:text-accent/80 mt-0.5 transition-colors">
                    {expanded ? 'Show less' : 'Show more'}
                  </button>
                )}
              </>
            ) : (
              <div className="markdown-content text-[15px]">
                {/* Parse think block from content */}
                {(() => {
                  const content = message?.content || '';
                  const { thinking, display } = parseThinkBlock(content);
                  const tagInfo = findFirstTagInfo(content);
                  const isThinkingPhase = (isStreaming || message.regenerating) && tagInfo !== null && tagInfo.closeIdx === -1;
                  const hasThink = thinking !== null;

                  return (
                    <>
                      {/* Thinking animation while waiting for first token (pre-think phase) */}
                      {(isStreaming || message.regenerating) && !content && (
                        <div className="flex items-center gap-2 py-4">
                          <span className="flex gap-1.5">
                            <span className="w-2 h-2 bg-accent rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                            <span className="w-2 h-2 bg-accent rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                            <span className="w-2 h-2 bg-accent rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                          </span>
                          <span className="text-sm text-text-secondary">Thinking...</span>
                        </div>
                      )}

                      {/* Thinking block toggle (during or after think phase) */}
                      {hasThink && (
                        <ThinkingBlock thought={thinking} isThinking={isThinkingPhase} />
                      )}

                      {/* Main display content (after think block, or full content if no think block) */}
                      {display && (
                        <ReactMarkdown remarkPlugins={[remarkGfm]}
                          components={{
                            code({ className, children, ...props }) {
                              const match = /language-(\w+)/.exec(className || '');
                              const isBlock = !!match;
                              if (isBlock) {
                                const text = Array.isArray(children) ? children.map((c) => (typeof c === 'string' ? c : '')).join('') : String(children ?? '');
                                return <CodeBlock language={match[1]} isStreaming={isStreaming}>{text.replace(/\n$/, '')}</CodeBlock>;
                              }
                              const text = Array.isArray(children) ? children.map((c) => (typeof c === 'string' ? c : '')).join('') : String(children ?? '');
                              return <code className="bg-[rgba(255,255,255,0.07)] rounded px-1 py-0.5 text-[13px] font-mono text-accent" {...props}>{text}</code>;
                            },
                            pre({ children }) { return <>{children}</>; },
                          }}
                        >
                          {display}
                        </ReactMarkdown>
                      )}

                      {/* Cursor during streaming (only when display content is visible) */}
                      {isStreaming && display && !isThinkingPhase && <span className="inline-block w-1.5 h-5 bg-accent ml-0.5 animate-pulse" />}
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {/* Action bar for AI messages */}
        {!isUser && !editing && (
          <div className="flex items-center gap-1.5 px-1 mt-2 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
            <button onClick={handleCopy} className="p-1.5 rounded-lg text-text-tertiary hover:text-text-secondary hover:bg-bg-tertiary transition-colors" title="Copy">
              {copied ? (
                <svg className="w-4 h-4 text-accent-success" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
              )}
            </button>
            {!readOnly && (
              <button onClick={handleRegenerate} disabled={streaming || message.regenerating} className="p-1.5 rounded-lg text-text-tertiary hover:text-text-secondary hover:bg-bg-tertiary transition-colors disabled:opacity-30" title="Regenerate">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
              </button>
            )}
            {!readOnly && (
              <button onClick={() => setFeedback(message.id, 'like')} className={`p-1.5 rounded-lg transition-colors ${message.feedback === 'like' ? 'text-accent bg-accent/10' : 'text-text-tertiary hover:text-text-secondary hover:bg-bg-tertiary'}`} title="Like">
                <svg className="w-4 h-4" fill={message.feedback === 'like' ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" /></svg>
              </button>
            )}
            {!readOnly && (
              <button onClick={() => setFeedback(message.id, 'dislike')} className={`p-1.5 rounded-lg transition-colors ${message.feedback === 'dislike' ? 'text-accent-danger bg-accent-danger/10' : 'text-text-tertiary hover:text-text-secondary hover:bg-bg-tertiary'}`} title="Dislike">
                <svg className="w-4 h-4" fill={message.feedback === 'dislike' ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06l3.76.94m-7 10v5a2 2 0 002 2h.096c.5 0 .905-.405.905-.904 0-.715.211-1.413.608-2.008L17 13V4m-7 10h2m5-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" /></svg>
              </button>
            )}

            {/* Version switcher — after like/dislike with extra gap */}
            {displayHasVersions && !message.regenerating && (
              <div className="ml-6 flex items-center gap-1.5 pl-3 border-l border-border">
                <button onClick={handlePrev} disabled={atFirst}
                  className="p-1 rounded-lg text-text-tertiary hover:text-text-secondary disabled:opacity-30 disabled:cursor-not-allowed transition-colors" title="Previous version">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                </button>
                <span className="text-[11px] text-text-tertiary font-mono font-medium min-w-[2.5ch] text-center">{displayActiveIdx + 1}/{displayVersions.length}</span>
                <button onClick={handleNext} disabled={atLast}
                  className="p-1 rounded-lg text-text-tertiary hover:text-text-secondary disabled:opacity-30 disabled:cursor-not-allowed transition-colors" title="Next version">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Action bar for user messages */}
        {isUser && !editing && (
          <div className="flex items-center gap-1.5 px-1 mt-1.5 md:opacity-0 md:group-hover:opacity-100 transition-opacity justify-end">
            <button onClick={handleCopy} className="p-1.5 rounded-lg text-text-tertiary hover:text-text-secondary hover:bg-bg-tertiary transition-colors" title={copied ? 'Copied!' : 'Copy'}>
              {copied ? (
                <svg className="w-4 h-4 text-accent-success" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
              )}
            </button>
            {!readOnly && (
              <button onClick={() => { setEditing(true); setEditValue(message.content); }} className="p-1.5 rounded-lg text-text-tertiary hover:text-text-secondary hover:bg-bg-tertiary transition-colors" title="Edit">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
              </button>
            )}
            {!readOnly && (
              <button onClick={handleUserRegenerate} disabled={streaming} className="p-1.5 rounded-lg text-text-tertiary hover:text-text-secondary hover:bg-bg-tertiary transition-colors disabled:opacity-30" title="Regenerate">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
              </button>
            )}
            {displayHasVersions && (
              <div className="flex items-center gap-1.5 pl-3 border-l border-border">
                <button onClick={() => onSwitchVersion?.(message.id, currentActualIdx - 1)} disabled={atFirst}
                  className="p-1 rounded-lg text-text-tertiary hover:text-text-secondary disabled:opacity-30 disabled:cursor-not-allowed transition-colors" title="Previous version">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                </button>
                <span className="text-[11px] text-text-tertiary font-mono font-medium min-w-[2.5ch] text-center">{displayActiveIdx + 1}/{displayVersions.length}</span>
                <button onClick={() => onSwitchVersion?.(message.id, currentActualIdx + 1)} disabled={atLast}
                  className="p-1 rounded-lg text-text-tertiary hover:text-text-secondary disabled:opacity-30 disabled:cursor-not-allowed transition-colors" title="Next version">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const Message = memo(MessageInner);
export default Message;
