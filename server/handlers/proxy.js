import '../env.js';
import { Readable } from 'stream';
import { getBody, getQuery, sendError } from '../lib/http.js';

const UPSTREAMS = {
  // NVIDIA blocks browser CORS, so the app talks to this same-origin proxy.
  nvidia: 'https://integrate.api.nvidia.com',
  // CodeMind's built-in free models use a server-side Groq key. Proxying keeps
  // the key out of the browser bundle.
  groq: 'https://api.groq.com/openai/v1',
};

function platformGroqKey() {
  return process.env.PLATFORM_GROQ_API_KEY || process.env.GROQ_API_KEY || '';
}

export async function proxy(req, res) {
  try {
    const provider = String(getQuery(req, 'provider') || '');
    const rawPath = String(getQuery(req, 'path') || '').replace(/^\/+/, '');
    const baseUrl = UPSTREAMS[provider];

    if (!baseUrl) return sendError(res, 400, 'Unknown proxy provider.');
    if (!/^v1(\/|$)/.test(rawPath)) return sendError(res, 400, 'Invalid proxy path.');

    const headers = {
      'Content-Type': 'application/json',
      Accept: req.headers.accept || 'application/json',
    };

    if (provider === 'nvidia') {
      const authorization = req.headers.authorization;
      if (!authorization?.startsWith('Bearer ')) {
        return sendError(res, 401, 'Missing NVIDIA API key.');
      }
      headers.Authorization = authorization;
      if (req.headers.nvcf_api_key) headers.NVCF_API_KEY = req.headers.nvcf_api_key;
    } else {
      const key = platformGroqKey();
      if (!key) {
        return sendError(res, 500, 'The platform Groq API key is not configured.');
      }
      headers.Authorization = `Bearer ${key}`;
    }

    const method = req.method || 'POST';
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const body = hasBody ? JSON.stringify(getBody(req)) : undefined;

    let signal;
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      signal = AbortSignal.timeout(55_000);
    }

    const upstream = await fetch(`${baseUrl}/${rawPath}`, {
      method,
      headers,
      body,
      signal,
    });

    res.status(upstream.status);
    res.setHeader('Cache-Control', 'no-store');

    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);

    if (!upstream.body) {
      res.end();
      return;
    }

    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    const stream = Readable.fromWeb(upstream.body);
    stream.on('error', (error) => {
      console.error('[proxy] stream error:', error?.message || error);
      if (!res.writableEnded) res.end();
    });
    stream.pipe(res);
  } catch (error) {
    console.error('[proxy]', error?.message || error);
    if (!res.headersSent) {
      return sendError(res, 502, 'The upstream AI provider could not be reached.');
    }
    if (!res.writableEnded) res.end();
  }
}
