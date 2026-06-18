import { useState } from 'react';

export default function ThinkingBlock({ thought, isThinking }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="my-3 rounded-xl border border-border bg-bg-tertiary/30 overflow-hidden w-fit max-w-full">
      <button
        onClick={() => setExpanded(!expanded)}
        className={`flex items-center gap-2 px-3 py-2 text-xs text-text-secondary hover:text-text-primary transition-colors ${expanded ? 'w-full' : ''}`}
      >
        <svg className="w-4 h-4 text-accent-warning shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
        </svg>
        <span className="flex-1 text-left font-medium">
          {isThinking ? 'Thinking...' : 'View thinking'}
        </span>
        {isThinking ? (
          <span className="flex gap-0.5">
            <span className="w-1 h-1 bg-accent-warning rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
            <span className="w-1 h-1 bg-accent-warning rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
            <span className="w-1 h-1 bg-accent-warning rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
          </span>
        ) : (
          <svg className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        )}
      </button>
      {expanded && thought && (
        <div className="px-3 pb-3 pt-2 border-t border-border text-xs text-text-secondary font-mono whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
          {thought}
        </div>
      )}
    </div>
  );
}
