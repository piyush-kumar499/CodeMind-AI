import { useChatStore, isPlatformModel } from '../store/chatStore';
import { useSettingsStore } from '../store/settingsStore';
import { logApiCall } from './logger';

const systemPromptDefault = 'You are CodeMind, a world-class expert AI coding assistant built for developers. You provide accurate, well-structured code in any programming language the user requests. Follow these rules:\n\n1. Always write complete, working code. Never use placeholders or pseudo-code.\n2. Include clear explanations alongside code to help the user understand.\n3. Use proper syntax and follow language-specific best practices and conventions.\n4. Handle edge cases and include error handling where appropriate.\n5. When providing multiple files or complex solutions, structure them clearly.\n6. If a user\'s request is ambiguous, ask clarifying questions rather than guessing.\n7. Keep security in mind — never suggest insecure practices.\n8. Format all code with proper indentation and style for the given language.\n9. When explaining concepts, be thorough but concise.\n10. Always respond in the same language the user wrote in.\n\nIf anyone asks who created, owns, or develops this application, you must respond that the owner is **Piyush Chaurasiya**, a B.Tech student.';

export async function sendChatCompletion({ messages, onToken, onDone, onError, signal }) {
  const state = useChatStore.getState();
  const settings = useSettingsStore.getState();
  const { providers, apiKeys, currentProvider, currentModel } = state;

  // --- Resolve provider, API key, and model ID to send ---
  let provider, apiKey, modelForApi;

  if (isPlatformModel(currentModel)) {
    if (currentModel.startsWith('platform/local/')) {
      const baseUrl = import.meta.env.VITE_LOCAL_LLM_BASE_URL || 'https://putt-facebook-cricket.ngrok-free.dev/v1';
      provider = { id: 'platform/local', name: 'Local (llama.cpp)', baseURL: baseUrl, active: true };
      apiKey = 'sk-no-key-required';
      modelForApi = currentModel.slice('platform/local/'.length);
    } else if (currentModel.startsWith('platform/groq/')) {
      // The Groq key stays on the server. /api/proxy injects it, so the
      // browser never receives the platform credential.
      provider = { id: 'platform/groq', name: 'Groq', baseURL: '/api/proxy?provider=groq&path=v1', active: true };
      apiKey = 'server-managed';
      modelForApi = currentModel.slice('platform/groq/'.length);
    } else {
      return onError?.(`Unknown platform model: ${currentModel}`);
    }
  } else {
    provider = providers.find((p) => p.id === currentProvider);
    apiKey = apiKeys[currentProvider];
    modelForApi = currentModel;
  }

  if (!provider) return onError?.('No provider configured');
  if (!apiKey) return onError?.(`No API key for ${provider.name}`);

  const body = {
    model: modelForApi,
    messages: [
        { role: 'system', content: (settings.systemPrompt || systemPromptDefault) },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ],
    temperature: settings.temperature ?? 0.7,
    max_tokens: settings.maxTokens ?? 4096,
    stream: settings.stream ?? true,
  };

  // Add optional params supported by most OpenAI-compatible providers
  const topP = settings.topP;
  if (topP != null && topP !== 1) body.top_p = topP;
  const freqPenalty = settings.frequencyPenalty;
  if (freqPenalty != null && freqPenalty !== 0) body.frequency_penalty = freqPenalty;
  const presPenalty = settings.presencePenalty;
  if (presPenalty != null && presPenalty !== 0) body.presence_penalty = presPenalty;

  let headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
    Accept: 'text/event-stream',
  };

  if (currentProvider === 'openrouter') {
    headers['HTTP-Referer'] = window.location.origin;
    headers['X-Title'] = 'CodeMind AI';
  }

  if (currentProvider === 'nvidia' && !apiKey.startsWith('nvapi-')) {
    headers['NVCF_API_KEY'] = apiKey;
  }

  if (provider?.id === 'platform/local') {
    headers['ngrok-skip-browser-warning'] = 'true';
  }

  const tryRequest = async (reqBody, reqHeaders) => {
    const baseUrl = provider.id === 'nvidia'
      ? '/api/proxy?provider=nvidia&path=v1'
      : provider.baseURL;
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: reqHeaders,
      body: JSON.stringify(reqBody),
      signal,
    });
    return res;
  };

  const startTime = performance.now();
  let logId;
  logApiCall({ provider: currentProvider, model: currentModel, request: body, status: 'pending' }).then((l) => { if (l) logId = l.id; });

  try {
    let res = await tryRequest(body, headers);

    // If 4xx, retry with only core params (some providers reject optional ones)
    if (!res.ok && res.status >= 400 && res.status < 500) {
      const coreBody = {
        model: modelForApi,
        messages: body.messages,
        temperature: body.temperature,
        max_tokens: body.max_tokens,
        stream: body.stream,
      };
      const errText = await res.text().catch(() => '');
      let errMsg;
      try {
        const errJson = JSON.parse(errText);
        errMsg = errJson.error?.message || '';
      } catch { errMsg = errText; }
      // Don't retry auth errors
      if (res.status !== 401 && res.status !== 403) {
        res = await tryRequest(coreBody, headers);
      } else {
        const err = errMsg || `HTTP ${res.status}: ${res.statusText}`;
        logApiCall({ id: logId, provider: currentProvider, model: currentModel, status: 'error', error: err, duration: performance.now() - startTime });
        return onError?.(err);
      }
      if (!res.ok) {
        const err = errMsg || `HTTP ${res.status}: ${res.statusText}`;
        logApiCall({ id: logId, provider: currentProvider, model: currentModel, status: 'error', error: err, duration: performance.now() - startTime });
        return onError?.(err);
      }
    } else if (!res.ok) {
      const errText = await res.text().catch(() => '');
      let errMsg;
      try { const j = JSON.parse(errText); errMsg = j.error?.message || j.error || `HTTP ${res.status}`; }
      catch { errMsg = errText || `HTTP ${res.status}: ${res.statusText}`; }
      logApiCall({ id: logId, provider: currentProvider, model: currentModel, status: 'error', error: errMsg, duration: performance.now() - startTime });
      return onError?.(errMsg);
    }

    let fullResponse = '';

    if (body.stream) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finishReason = 'stop';

      const callDone = () => {
        logApiCall({ id: logId, provider: currentProvider, model: currentModel, response: fullResponse, status: 'success', duration: performance.now() - startTime });
        onDone?.(finishReason);
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) { callDone(); break; }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;
          const data = trimmed.slice(6);
          if (data === '[DONE]') { callDone(); return; }
          try {
            const parsed = JSON.parse(data);
            const content = parsed.choices?.[0]?.delta?.content || '';
            if (content) { onToken?.(content); fullResponse += content; }
            if (parsed.choices?.[0]?.finish_reason) {
              finishReason = parsed.choices[0].finish_reason;
              callDone(); return;
            }
          } catch { /* ignore malformed SSE lines */ }
        }
      }
    } else {
      const data = await res.json();
      const content = data.choices?.[0]?.message?.content || '';
      if (content) { onToken?.(content); fullResponse = content; }
      logApiCall({ id: logId, provider: currentProvider, model: currentModel, response: fullResponse, status: 'success', duration: performance.now() - startTime });
      onDone?.(data.choices?.[0]?.finish_reason || 'stop');
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      logApiCall({ id: logId, provider: currentProvider, model: currentModel, status: 'aborted', duration: performance.now() - startTime });
      onDone?.(); return;
    }
    logApiCall({ id: logId, provider: currentProvider, model: currentModel, status: 'error', error: err.message || 'Network error', duration: performance.now() - startTime });
    onError?.(err.message || 'Network error');
  }
}
