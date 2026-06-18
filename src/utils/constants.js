export const LANG_COLORS = {
  javascript: '#f59e0b',
  js: '#f59e0b',
  typescript: '#3b82f6',
  ts: '#3b82f6',
  python: '#3b82f6',
  py: '#3b82f6',
  php: '#a855f7',
  css: '#ec4899',
  html: '#f97316',
  sql: '#f97316',
  bash: '#22c55e',
  shell: '#22c55e',
  sh: '#22c55e',
  json: '#f59e0b',
  jsx: '#06b6d4',
  tsx: '#06b6d4',
  go: '#06b6d4',
  rust: '#f97316',
  java: '#ef4444',
  c: '#6366f1',
  cpp: '#6366f1',
  ruby: '#ef4444',
  swift: '#f97316',
  kotlin: '#a855f7',
  dart: '#06b6d4',
  yaml: '#f59e0b',
  yml: '#f59e0b',
  markdown: '#888',
  md: '#888',
  plaintext: '#888',
}

export const FILE_EXTENSIONS = {
  javascript: '.js', js: '.js', typescript: '.ts', ts: '.ts',
  python: '.py', py: '.py', php: '.php', css: '.css',
  html: '.html', sql: '.sql', bash: '.sh', shell: '.sh', sh: '.sh',
  json: '.json', jsx: '.jsx', tsx: '.tsx', go: '.go',
  rust: '.rs', java: '.java', c: '.c', cpp: '.cpp',
  ruby: '.rb', swift: '.swift', kotlin: '.kt', dart: '.dart',
  yaml: '.yml', yml: '.yml', markdown: '.md', md: '.md',
}

export const SLASH_COMMANDS = [
  { cmd: '/fix', desc: 'Fix bugs or errors in the code' },
  { cmd: '/explain', desc: 'Explain the code step by step' },
  { cmd: '/refactor', desc: 'Refactor for cleanliness and readability' },
  { cmd: '/test', desc: 'Write unit tests for the code' },
  { cmd: '/docs', desc: 'Generate documentation' },
  { cmd: '/optimize', desc: 'Optimize for performance' },
  { cmd: '/convert', desc: 'Convert to another language' },
  { cmd: '/review', desc: 'Review code for issues' },
  { cmd: '/security', desc: 'Check for security vulnerabilities' },
  { cmd: '/debug', desc: 'Debug the provided code' },
]

export const PROVIDERS = [
  { id: 'nvidia', name: 'NVIDIA NIM', baseUrl: 'https://integrate.api.nvidia.com/v1', icon: '🏛️' },
  { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', icon: '🌐' },
  { id: 'tokenrouter', name: 'TokenRouter', baseUrl: 'https://tokenrouter.ai/v1', icon: '🔀' },
  { id: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', icon: '⚡' },
  { id: 'together', name: 'Together AI', baseUrl: 'https://api.together.xyz/v1', icon: '🤝' },
  { id: 'mistral', name: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', icon: '🌀' },
  { id: 'cohere', name: 'Cohere', baseUrl: 'https://api.cohere.ai/v1', icon: '🔗' },
  { id: 'fireworks', name: 'Fireworks AI', baseUrl: 'https://api.fireworks.ai/inference/v1', icon: '🎆' },
]

export const DEFAULT_MODELS = [
  { id: 'nvidia/llama-3.1-nemotron-70b-instruct', name: 'Llama 3.1 Nemotron 70B', provider: 'nvidia', ctx: '128K', speed: 'medium' },
  { id: 'nvidia/deepseek-ai/deepseek-r1', name: 'DeepSeek R1', provider: 'nvidia', ctx: '128K', speed: 'slow' },
  { id: 'nvidia/mistralai/mixtral-8x22b-instruct-v0.1', name: 'Mixtral 8x22B', provider: 'nvidia', ctx: '64K', speed: 'medium' },
  { id: 'openrouter/auto', name: 'Auto (cheapest)', provider: 'openrouter', ctx: '128K', speed: 'fast' },
  { id: 'openrouter/anthropic/claude-sonnet-4', name: 'Claude Sonnet 4', provider: 'openrouter', ctx: '200K', speed: 'medium' },
  { id: 'openrouter/google/gemini-2.5-pro', name: 'Gemini 2.5 Pro', provider: 'openrouter', ctx: '1M', speed: 'medium' },
  { id: 'groq/llama-3.3-70b-versatile', name: 'Llama 3.3 70B', provider: 'groq', ctx: '128K', speed: 'fast' },
  { id: 'groq/mistral-saba-24b', name: 'Mistral Saba 24B', provider: 'groq', ctx: '32K', speed: 'fast' },
  { id: 'together/meta-llama/Llama-3.3-70B-Instruct-Turbo', name: 'Llama 3.3 70B Turbo', provider: 'together', ctx: '128K', speed: 'fast' },
  { id: 'together/deepseek-ai/DeepSeek-R1', name: 'DeepSeek R1', provider: 'together', ctx: '128K', speed: 'slow' },
  { id: 'mistral/mistral-large-latest', name: 'Mistral Large', provider: 'mistral', ctx: '128K', speed: 'medium' },
  { id: 'mistral/codestal-latest', name: 'Codestal', provider: 'mistral', ctx: '32K', speed: 'fast' },
]

export const SUGGESTION_CARDS = [
  { title: 'Write a REST API in Node.js', icon: '🟢' },
  { title: 'Debug a React hook', icon: '🐛' },
  { title: 'Explain Big O notation', icon: '📐' },
  { title: 'Write SQL for this schema', icon: '🗃️' },
  { title: 'Convert Python to TypeScript', icon: '🔄' },
  { title: 'Review my code for security', icon: '🔒' },
]

export const QUICK_PROMPTS = [
  'Debug my code',
  'Explain this function',
  'Write a unit test',
  'Refactor for performance',
]

export function estimateTokens(text) {
  return Math.ceil(text.length / 4)
}

export function groupChatsByDate(chats) {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today - 86400000)
  const thisWeek = new Date(today - 7 * 86400000)
  const thisMonth = new Date(today.getFullYear(), now.getMonth(), 1)

  const groups = { today: [], yesterday: [], thisWeek: [], thisMonth: [], older: [] }

  chats.forEach(chat => {
    const d = new Date(chat.updatedAt || chat.createdAt)
    if (d >= today) groups.today.push(chat)
    else if (d >= yesterday) groups.yesterday.push(chat)
    else if (d >= thisWeek) groups.thisWeek.push(chat)
    else if (d >= thisMonth) groups.thisMonth.push(chat)
    else groups.older.push(chat)
  })

  return groups
}

export function formatTimestamp(ts) {
  const d = new Date(ts)
  const now = new Date()
  const diff = now - d
  if (diff < 60000) return 'just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  return d.toLocaleDateString()
}

export async function streamChatCompletion({ baseUrl, apiKey, model, messages, temperature, maxTokens, topP, onToken, onDone, onError, signal }) {
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: temperature ?? 0.7,
        max_tokens: maxTokens ?? 4096,
        top_p: topP ?? 0.9,
        stream: true,
      }),
      signal,
    })

    if (!res.ok) {
      const errBody = await res.text()
      let errMsg = `API Error: ${res.status}`
      try { errMsg = JSON.parse(errBody).error?.message || errMsg } catch {}
      onError(new Error(errMsg))
      return
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || trimmed === 'data: [DONE]') continue
        if (trimmed.startsWith('data: ')) {
          try {
            const json = JSON.parse(trimmed.slice(6))
            const token = json.choices?.[0]?.delta?.content
            if (token) onToken(token)
          } catch {}
        }
      }
    }

    onDone()
  } catch (err) {
    if (err.name !== 'AbortError') onError(err)
  }
}
