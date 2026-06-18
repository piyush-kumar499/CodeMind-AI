import { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useChatStore } from '../store/chatStore';
import { useUiStore } from '../store/uiStore';

const DEFAULT_SUGGESTIONS = [
  { icon: '🔄', title: 'Write a REST API', desc: 'in Node.js with Express' },
  { icon: '🐛', title: 'Debug a React hook', desc: 'useEffect infinite loop' },
  { icon: '📊', title: 'Explain Big O notation', desc: 'with code examples' },
  { icon: '🗄️', title: 'Write SQL for this schema', desc: 'users, orders, products' },
  { icon: '🔄', title: 'Convert Python to TypeScript', desc: 'typed translation' },
  { icon: '🔒', title: 'Review my code', desc: 'for security issues' },
];

const GREETING_PATTERNS = ['hi', 'hello', 'hey', 'greetings', 'good morning', 'good afternoon', 'good evening', 'thanks', 'thank you'];

function isGreeting(title) {
  const t = title?.toLowerCase().trim() || '';
  return GREETING_PATTERNS.some((g) => t === g || t.startsWith(g)) || t.length < 5;
}

function buildSuggestions(chats) {
  const realChats = chats.filter((c) => c.title && c.title !== 'New Chat' && !isGreeting(c.title));
  if (realChats.length === 0) return DEFAULT_SUGGESTIONS;

  const domainMap = {};
  for (const c of realChats) {
    const t = c.title.toLowerCase();
    if (t.includes('api') || t.includes('rest') || t.includes('express')) domainMap.api = (domainMap.api || 0) + 1;
    if (t.includes('react') || t.includes('hook') || t.includes('component') || t.includes('jsx')) domainMap.react = (domainMap.react || 0) + 1;
    if (t.includes('python') || t.includes('django') || t.includes('flask') || t.includes('pandas')) domainMap.python = (domainMap.python || 0) + 1;
    if (t.includes('sql') || t.includes('database') || t.includes('query') || t.includes('schema')) domainMap.sql = (domainMap.sql || 0) + 1;
    if (t.includes('typescript') || t.includes('ts') || t.includes('type')) domainMap.typescript = (domainMap.typescript || 0) + 1;
    if (t.includes('security') || t.includes('vulnerability') || t.includes('auth')) domainMap.security = (domainMap.security || 0) + 1;
    if (t.includes('test') || t.includes('jest') || t.includes('vitest') || t.includes('unit')) domainMap.test = (domainMap.test || 0) + 1;
    if (t.includes('docker') || t.includes('deploy') || t.includes('devops') || t.includes('ci')) domainMap.devops = (domainMap.devops || 0) + 1;
    if (t.includes('git') || t.includes('github') || t.includes('version')) domainMap.git = (domainMap.git || 0) + 1;
    if (t.includes('css') || t.includes('tailwind') || t.includes('style') || t.includes('ui')) domainMap.css = (domainMap.css || 0) + 1;
    if (t.includes('algorithm') || t.includes('big o') || t.includes('complexity') || t.includes('data structure')) domainMap.algo = (domainMap.algo || 0) + 1;
  }

  const sorted = Object.entries(domainMap).sort((a, b) => b[1] - a[1]);
  if (sorted.length === 0) return DEFAULT_SUGGESTIONS;

  const suggestions = [];
  const domainSuggestions = {
    api: { icon: '🔄', title: 'Write a REST API', desc: 'in Node.js with Express' },
    react: { icon: '🐛', title: 'Debug a React hook', desc: 'useEffect infinite loop' },
    python: { icon: '🐍', title: 'Build a Python script', desc: 'automate a task' },
    sql: { icon: '🗄️', title: 'Write SQL for this schema', desc: 'users, orders, products' },
    typescript: { icon: '🔄', title: 'Convert to TypeScript', desc: 'add strict types' },
    security: { icon: '🔒', title: 'Review my code', desc: 'for security issues' },
    test: { icon: '🧪', title: 'Write unit tests', desc: 'with Jest or Vitest' },
    devops: { icon: '🐳', title: 'Write a Dockerfile', desc: 'containerize this app' },
    git: { icon: '🔀', title: 'Fix git mess', desc: 'squash, rebase, resolve' },
    css: { icon: '🎨', title: 'Style this component', desc: 'with Tailwind CSS' },
    algo: { icon: '📊', title: 'Explain Big O notation', desc: 'with code examples' },
  };

  for (const [domain] of sorted) {
    const s = domainSuggestions[domain];
    if (s && !suggestions.find((x) => x.title === s.title)) {
      suggestions.push(s);
    }
    if (suggestions.length >= 6) break;
  }

  while (suggestions.length < 4) {
    for (const s of DEFAULT_SUGGESTIONS) {
      if (!suggestions.find((x) => x.title === s.title)) suggestions.push(s);
      if (suggestions.length >= 4) break;
    }
    break;
  }

  return suggestions.slice(0, 6);
}

export default function EmptyState() {
  const navigate = useNavigate();
  const chats = useChatStore((s) => s.chats);
  const setPendingSuggestion = useUiStore((s) => s.setPendingSuggestion);

  const suggestions = useMemo(() => buildSuggestions(chats), [chats]);

  const handleClick = useCallback((text) => {
    setPendingSuggestion(text);
    navigate('/new');
  }, [setPendingSuggestion]);

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-8">
      <div className="text-center mb-6">
        <span className="text-4xl">🧠</span>
        <h1 className="text-xl font-semibold text-text-primary mt-3">What are you building today?</h1>
        <p className="text-sm text-text-secondary mt-1">Ask me anything about code</p>
      </div>

      <div className="grid grid-cols-2 gap-3 max-w-lg w-full">
        {suggestions.map((s, i) => (
          <button
            key={i}
            onClick={() => handleClick(s.title + ' ' + s.desc)}
            className="flex items-start gap-3 p-3 rounded-xl border border-border bg-bg-secondary hover:bg-bg-tertiary transition-colors text-left group"
          >
            <span className="text-lg shrink-0 mt-0.5">{s.icon}</span>
            <div>
              <div className="text-xs font-medium text-text-primary group-hover:text-accent transition-colors">{s.title}</div>
              <div className="text-[10px] text-text-tertiary mt-0.5">{s.desc}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}