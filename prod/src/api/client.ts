/**
 * Resilient API client.
 *
 * 1. Every request goes to `${API_BASE}${path}` (default `/api/v1`, proxied to Fastify in dev).
 * 2. If the backend is unreachable (network error, timeout, 5xx, or an HTML/non-JSON answer from a
 *    static host), the request is served from the static mirror in `/public/data/` (BACKEND_API.md §5)
 *    and the connectivity store flips to `fallback`, which shows the §11 status banner.
 * 3. A structured 4xx `ApiErrorEnvelope` from a live backend is a real answer: it is thrown as
 *    `ApiError` and never masked by the fallback.
 * 4. After a failure the API is skipped for `RETRY_AFTER_MS` (no timeout per request while the server is
 *    down), then probed again on the next request.
 */
import type { ApiErrorEnvelope } from './types';

export const API_BASE: string = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api/v1';
export const STATIC_BASE = '/data';

const TIMEOUT_MS = 6000;
const RETRY_AFTER_MS = 30_000;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

/** Thrown internally when the backend cannot answer; triggers the static fallback. */
class BackendUnavailable extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'BackendUnavailable';
  }
}

/* ---------------------------------------------------------------- connectivity store */

export type BackendStatus = 'unknown' | 'online' | 'fallback';
export interface Connectivity {
  backend: BackendStatus;
  browserOnline: boolean;
}

let state: Connectivity = {
  backend: 'unknown',
  browserOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
};
let lastFailureAt = 0;
const listeners = new Set<() => void>();

function setState(patch: Partial<Connectivity>) {
  const next = { ...state, ...patch };
  if (next.backend === state.backend && next.browserOnline === state.browserOnline) return;
  state = next;
  listeners.forEach((l) => l());
}

export const connectivityStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot(): Connectivity {
    return state;
  },
};

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    lastFailureAt = 0;
    setState({ browserOnline: true });
  });
  window.addEventListener('offline', () => setState({ browserOnline: false }));
}

function markOnline() {
  lastFailureAt = 0;
  setState({ backend: 'online' });
}
function markFallback() {
  lastFailureAt = Date.now();
  setState({ backend: 'fallback' });
}
export function backendLikelyDown(): boolean {
  return lastFailureAt > 0 && Date.now() - lastFailureAt < RETRY_AFTER_MS;
}

/* ---------------------------------------------------------------- fetch primitives */

function linkSignals(outer: AbortSignal | undefined, ms: number): { signal: AbortSignal; clear: () => void } {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(new DOMException('Timeout', 'TimeoutError')), ms);
  const onAbort = () => ctrl.abort(outer?.reason);
  if (outer) {
    if (outer.aborted) ctrl.abort(outer.reason);
    else outer.addEventListener('abort', onAbort, { once: true });
  }
  return {
    signal: ctrl.signal,
    clear: () => {
      window.clearTimeout(timer);
      outer?.removeEventListener('abort', onAbort);
    },
  };
}

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') ?? '';
  return ct.includes('json');
}

export interface ProgressInfo {
  loaded: number;
  total: number | null;
}

async function readBody(res: Response, onProgress?: (p: ProgressInfo) => void): Promise<string> {
  if (!onProgress || !res.body) return res.text();
  const lenHeader = res.headers.get('content-length');
  const encoded = res.headers.get('content-encoding');
  // Content-Length is the compressed size when encoded; progress then becomes indeterminate.
  const total = lenHeader && !encoded ? Number(lenHeader) : null;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let loaded = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    loaded += value.byteLength;
    text += decoder.decode(value, { stream: true });
    onProgress({ loaded, total });
  }
  text += decoder.decode();
  onProgress({ loaded, total: total ?? loaded });
  return text;
}

async function fetchFromApi<T>(path: string, signal?: AbortSignal, onProgress?: (p: ProgressInfo) => void): Promise<T> {
  const { signal: s, clear } = linkSignals(signal, TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { signal: s, headers: { Accept: 'application/json' } });
  } catch (err) {
    clear();
    if (signal?.aborted) throw err;
    throw new BackendUnavailable(err instanceof Error ? err.message : 'network');
  }
  try {
    if (res.status >= 500 || res.status === 429) throw new BackendUnavailable(`HTTP ${res.status}`);
    if (!isJsonResponse(res)) throw new BackendUnavailable('non-JSON response');
    const text = await readBody(res, onProgress);
    const body: unknown = JSON.parse(text);
    if (!res.ok) {
      const env = body as Partial<ApiErrorEnvelope>;
      throw new ApiError(
        res.status,
        env.error?.code ?? 'HTTP_ERROR',
        env.error?.message ?? `Permintaan gagal (${res.status})`,
        env.error?.requestId,
      );
    }
    return body as T;
  } finally {
    clear();
  }
}

export async function fetchStatic<T>(file: string, signal?: AbortSignal, onProgress?: (p: ProgressInfo) => void): Promise<T> {
  const res = await fetch(`${STATIC_BASE}/${file}`, { signal });
  if (!res.ok) throw new ApiError(res.status, 'STATIC_FALLBACK_FAILED', `Data lokal ${file} tidak tersedia`);
  const text = await readBody(res, onProgress);
  return JSON.parse(text) as T;
}

export interface RequestOptions<T> {
  signal?: AbortSignal;
  onProgress?: (p: ProgressInfo) => void;
  /** Static file in /public/data or a function deriving the answer locally. */
  fallback?: string | ((signal?: AbortSignal) => Promise<T>);
}

/**
 * GET JSON from the API, transparently falling back to static/local data when the backend is down.
 */
export async function apiGet<T>(path: string, opts: RequestOptions<T> = {}): Promise<T> {
  const { signal, onProgress, fallback } = opts;
  if (!backendLikelyDown() || !fallback) {
    try {
      const data = await fetchFromApi<T>(path, signal, onProgress);
      markOnline();
      return data;
    } catch (err) {
      if (!(err instanceof BackendUnavailable) || !fallback) {
        if (err instanceof BackendUnavailable) {
          markFallback();
          throw new ApiError(503, 'BACKEND_UNAVAILABLE', 'Server data tidak dapat dihubungi');
        }
        throw err;
      }
      markFallback();
    }
  }
  if (!fallback) throw new ApiError(503, 'BACKEND_UNAVAILABLE', 'Server data tidak dapat dihubungi');
  return typeof fallback === 'string' ? fetchStatic<T>(fallback, signal, onProgress) : fallback(signal);
}
