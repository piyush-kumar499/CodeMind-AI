import { useState, useRef, useCallback, useMemo } from 'react';
import hljs from 'highlight.js';
import { getLanguageColor, getFileExtension } from '../lib/utils';

export default function CodeBlock({ language, children, fileName, isStreaming }) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [wrapped, setWrapped] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(children);
  const [showOutput, setShowOutput] = useState(false);
  const [output, setOutput] = useState('');
  const codeRef = useRef(null);

  const highlightedLines = useMemo(() => {
    const code = children || '';
    try {
      let html;
      if (language && language !== 'text') {
        if (hljs.getLanguage(language)) {
          html = hljs.highlight(code, { language }).value;
        } else {
          html = hljs.highlightAuto(code).value;
        }
      } else {
        html = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      }
      return html.split('\n');
    } catch {
      return [code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')];
    }
  }, [children, language]);

  const totalLines = highlightedLines.length;
  const isLong = totalLines > 20 && !isStreaming;
  const displayLines = (isLong && !expanded) ? highlightedLines.slice(0, 12) : highlightedLines;
  const hiddenCount = totalLines - 12;

  const handleCopy = useCallback(async () => {
    await navigator.clipboard.writeText(children);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [children]);

  const handleRun = useCallback(() => {
    setShowOutput(true);
    if (language === 'javascript' || language === 'js') {
      try {
        const logs = [];
        const mockConsole = { log: (...args) => logs.push(args.map(String).join(' ')) };
        const fn = new Function('console', children);
        fn(mockConsole);
        setOutput(logs.join('\n') || '(no output)');
      } catch (e) {
        setOutput(`Error: ${e.message}`);
      }
    } else {
      setOutput('Runtime not available for this language');
    }
  }, [language, children]);

  const handleDownload = useCallback(() => {
    const ext = getFileExtension(language);
    const blob = new Blob([children], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || `snippet.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }, [children, language, fileName]);

  const handleEditSave = () => {
    setEditing(false);
  };

  const langColor = getLanguageColor(language);
  const langLabel = language || 'code';

  return (
    <div className="my-4 rounded-xl overflow-hidden border border-code-border bg-code-bg">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-bg-tertiary/50 border-b border-code-border">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: langColor }} />
          <span className="text-[11px] font-medium text-text-secondary uppercase tracking-wider">{langLabel}</span>
          {fileName && <span className="text-[11px] text-text-tertiary">{fileName}</span>}
        </div>
        <div className="flex items-center gap-0.5">
          <button onClick={() => setWrapped(!wrapped)} className={`p-1 rounded text-text-tertiary hover:text-text-secondary hover:bg-bg-primary transition-colors ${wrapped ? 'text-accent' : ''}`} title="Toggle wrap">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h7" /></svg>
          </button>
          {isLong && (
            <button onClick={() => setEditing(!editing)} className="p-1 rounded text-text-tertiary hover:text-text-secondary hover:bg-bg-primary transition-colors" title="Edit">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
            </button>
          )}
          <button onClick={handleDownload} className="p-1 rounded text-text-tertiary hover:text-text-secondary hover:bg-bg-primary transition-colors" title="Download">
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
          </button>
          {language === 'javascript' || language === 'js' || language === 'python' || language === 'bash' ? (
            <button onClick={handleRun} className="p-1 rounded text-text-tertiary hover:text-text-secondary hover:bg-bg-primary transition-colors" title="Run">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            </button>
          ) : null}
          <button onClick={handleCopy} className="p-1 rounded text-text-tertiary hover:text-text-secondary hover:bg-bg-primary transition-colors" title={copied ? 'Copied!' : 'Copy'}>
            {copied ? (
              <svg className="w-3.5 h-3.5 text-accent-success" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
            ) : (
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
            )}
          </button>
        </div>
      </div>

      {/* Code content */}
      {editing ? (
        <textarea
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          className="w-full bg-transparent text-text-primary font-mono text-xs p-3 outline-none resize-none"
          style={{ minHeight: '60px' }}
        />
      ) : (
        <pre className={`overflow-x-auto p-3 text-xs leading-relaxed font-mono ${wrapped ? 'whitespace-pre-wrap' : ''}`}>
          <code ref={codeRef}>
            {displayLines.map((line, i) => (
              <div key={i} className="flex">
                <span className="text-text-tertiary select-none w-8 shrink-0 text-right mr-3 text-[10px]">{i + 1}</span>
                <span className="flex-1" dangerouslySetInnerHTML={{ __html: line || '&nbsp;' }} />
              </div>
            ))}
          </code>
        </pre>
      )}

      {isLong && !expanded && !editing && (
        <button
          onClick={() => setExpanded(true)}
          className="w-full px-3 py-1.5 text-xs text-text-secondary hover:text-text-primary bg-bg-tertiary/30 hover:bg-bg-tertiary/50 border-t border-code-border transition-colors text-center"
        >
          Show {hiddenCount} more lines
        </button>
      )}

      {editing && (
        <div className="flex items-center gap-2 px-3 py-1.5 border-t border-code-border">
          <button
            onClick={handleEditSave}
            className="px-2 py-0.5 text-[10px] font-medium rounded bg-accent text-white hover:bg-accent/90 transition-colors"
          >
            Save & Run
          </button>
          <button
            onClick={() => { setEditing(false); setEditValue(children); }}
            className="px-2 py-0.5 text-[10px] font-medium rounded bg-bg-tertiary text-text-secondary hover:text-text-primary transition-colors"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Output pane */}
      {showOutput && (
        <div className="border-t border-code-border bg-[#0d0d0d]">
          <div className="flex items-center justify-between px-3 py-1">
            <span className="text-[10px] font-medium text-text-tertiary uppercase">Output</span>
            <button onClick={() => setShowOutput(false)} className="text-text-tertiary hover:text-text-secondary text-[10px]">Clear</button>
          </div>
          <pre className="p-3 text-xs font-mono text-accent-success overflow-x-auto max-h-32">
            {output || 'Waiting...'}
          </pre>
        </div>
      )}
    </div>
  );
}
