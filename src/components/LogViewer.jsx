import { useState, useEffect } from 'react';
import { useUiStore } from '../store/uiStore';
import { getLogs, clearLogs } from '../lib/logger';

export default function LogViewer() {
  const [logs, setLogs] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const logViewerOpen = useUiStore((s) => s.logViewerOpen);
  const toggleLogViewer = useUiStore((s) => s.toggleLogViewer);

  useEffect(() => {
    if (logViewerOpen) {
      getLogs(100).then(setLogs);
      const interval = setInterval(() => getLogs(100).then(setLogs), 3000);
      return () => clearInterval(interval);
    }
  }, [logViewerOpen]);

  if (!logViewerOpen) return null;

  const handleClear = async () => {
    await clearLogs();
    setLogs([]);
  };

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={toggleLogViewer}>
      <div className="w-full max-w-2xl max-h-[80vh] bg-bg-secondary rounded-xl border border-border overflow-hidden flex flex-col animate-fade-in" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h2 className="text-sm font-semibold text-text-primary">API Logs</h2>
          <div className="flex items-center gap-2">
            <button onClick={handleClear} className="px-2 py-1 text-[10px] font-medium rounded bg-bg-tertiary text-text-secondary hover:text-text-primary transition-colors">Clear All</button>
            <button onClick={toggleLogViewer} className="p-1 rounded text-text-tertiary hover:text-text-secondary hover:bg-bg-tertiary transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
        </div>

        {/* Log list */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {logs.length === 0 && (
            <div className="text-center text-text-tertiary text-xs py-8">No API calls logged yet</div>
          )}
          {logs.map((log) => (
            <div key={log.id}>
              <div
                className="flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer hover:bg-bg-tertiary transition-colors"
                onClick={() => setExpanded(expanded === log.id ? null : log.id)}
              >
                <span className={`text-[10px] font-mono font-semibold uppercase ${statusColor(log.status)}`}>{log.status}</span>
                <span className="text-xs font-mono text-text-secondary flex-1 truncate">{log.provider}/{log.model}</span>
                <span className="text-[10px] text-text-tertiary font-mono">{formatTime(log.timestamp)}</span>
                {log.duration != null && <span className="text-[10px] text-text-tertiary font-mono">{log.duration}ms</span>}
                <svg className={`w-3 h-3 text-text-tertiary transition-transform ${expanded === log.id ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
              </div>

              {expanded === log.id && (
                <div className="px-3 pb-2 space-y-2">
                  {log.request?.messages?.length > 0 && (
                    <div className="bg-bg-tertiary rounded-lg p-2">
                      <div className="text-[10px] font-medium text-text-tertiary uppercase mb-1">Request Messages</div>
                      {log.request.messages.map((m, i) => (
                        <div key={i} className="text-[11px] font-mono text-text-secondary mb-1">
                          <span className="text-accent font-semibold">&lt;{m.role}&gt;</span> {m.content}
                        </div>
                      ))}
                      <div className="text-[10px] text-text-tertiary mt-1">
                        temp: {log.request.temperature}, max_tokens: {log.request.max_tokens}
                      </div>
                    </div>
                  )}
                  {log.response && (
                    <div className="bg-bg-tertiary rounded-lg p-2">
                      <div className="text-[10px] font-medium text-text-tertiary uppercase mb-1">Response</div>
                      <pre className="text-[11px] font-mono text-text-secondary whitespace-pre-wrap overflow-y-auto max-h-[50vh]">{log.response}</pre>
                    </div>
                  )}
                  {log.error && (
                    <div className="bg-bg-tertiary rounded-lg p-2 border border-accent-danger/30">
                      <div className="text-[10px] font-medium text-accent-danger uppercase mb-1">Error</div>
                      <pre className="text-[11px] font-mono text-accent-danger whitespace-pre-wrap">{log.error}</pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
